import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import PageLayout from "../components/PageLayout.jsx";
import CowFinanceTabs from "../components/CowFinanceTabs.jsx";
import { useLanguage } from "../context/language-context.js";
import { milkApi } from "../services/api.js";
import {
  formatMilkCurrency,
  formatMilkDate,
  formatMilkQuantity,
  formatMilkRate,
  calculateMilkTotal,
  getIndiaDateKey,
  getMilkDateRange,
  getWeekDates,
} from "../utils/milk.js";

const EMPTY_ENTRY = {
  date: "",
  session: "Morning",
  litres: "",
  fat: "",
  snf: "",
  ratePerLitre: "",
  totalAmount: "",
  legacy: false,
  notes: "",
};

const SESSION_FIELDS = ["litres", "fat", "snf", "ratePerLitre"];
const BILL_NUMERIC_FIELDS = ["litres", "fat", "snf", "ratePerLitre"];

function isValidMilkDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function createBillReviewRow(record = {}) {
  const rowId =
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return {
    id: rowId,
    date: record.date ?? "",
    session: record.session ?? "",
    litres: record.litres ?? "",
    fat: record.fat ?? "",
    snf: record.snf ?? "",
    ratePerLitre: record.ratePerLitre ?? "",
    printedTotalAmount: record.printedTotalAmount ?? "",
    confidence: record.confidence ?? 0,
    uncertainFields: new Set(record.uncertainFields ?? []),
    status: "pending",
    serverError: "",
  };
}

function getBillRowIssue(row, rows, rowIndex, existingKeys, copy) {
  if (!isValidMilkDate(row.date) || !["Morning", "Evening"].includes(row.session)) {
    return copy.billRowMissing;
  }
  for (const field of BILL_NUMERIC_FIELDS) {
    if (row[field] === "" || !Number.isFinite(Number(row[field]))) {
      return copy.billRowMissing;
    }
  }
  if (
    row.printedTotalAmount !== "" &&
    (!Number.isFinite(Number(row.printedTotalAmount)) ||
      Number(row.printedTotalAmount) < 0)
  ) {
    return copy.billRowMissing;
  }
  if (Number(row.litres) <= 0 || Number(row.fat) < 0 || Number(row.snf) < 0 || Number(row.ratePerLitre) < 0) {
    return copy.billRowMissing;
  }

  const rowKey = getWeekKey(row.date, row.session);
  if (existingKeys.has(rowKey)) {
    return copy.billDuplicate;
  }
  if (
    rows.some(
      (candidate, index) =>
        index !== rowIndex &&
        candidate.date === row.date &&
        candidate.session === row.session,
    )
  ) {
    return copy.billDuplicate;
  }
  return "";
}

function toBillRecordPayload(row) {
  return {
    date: row.date,
    session: row.session,
    litres: Number(row.litres),
    fat: Number(row.fat),
    snf: Number(row.snf),
    ratePerLitre: Number(row.ratePerLitre),
    totalAmount:
      row.printedTotalAmount === "" ? null : Number(row.printedTotalAmount),
  };
}

function createEmptyWeek() {
  return {};
}

function getWeekKey(date, session) {
  return `${date}:${session}`;
}

function toEntryValues(record) {
  return {
    date: String(record.date).slice(0, 10),
    session: record.session,
    litres: String(record.litres),
    fat: String(record.fat),
    snf: String(record.snf),
    ratePerLitre:
      record.ratePerLitre === null || record.ratePerLitre === undefined
        ? ""
        : String(record.ratePerLitre),
    totalAmount: String(record.totalAmount ?? record.amount ?? ""),
    legacy: record.ratePerLitre === null || record.ratePerLitre === undefined,
    notes: record.notes ?? "",
  };
}

function formatDayName(date, language) {
  return new Intl.DateTimeFormat(language === "ta" ? "ta-IN" : "en-IN", {
    weekday: "long",
    timeZone: "Asia/Kolkata",
  }).format(new Date(`${date}T00:00:00.000Z`));
}

function toPayload(values) {
  return {
    date: values.date,
    session: values.session,
    litres: Number(values.litres),
    fat: Number(values.fat),
    snf: Number(values.snf),
    ratePerLitre:
      values.ratePerLitre === "" ? null : Number(values.ratePerLitre),
    notes: values.notes ?? "",
  };
}

function checkSession(values, copy, { allowMissingRate = false } = {}) {
  const provided = SESSION_FIELDS.some(
    (field) => values[field] !== undefined && values[field] !== "",
  );
  if (!provided) {
    return { provided: false, error: "" };
  }
  for (const field of SESSION_FIELDS) {
    if (values[field] === undefined || values[field] === "") {
      if (field === "ratePerLitre" && allowMissingRate) {
        continue;
      }
      return { provided: true, error: copy.requiredFields };
    }
    if (!Number.isFinite(Number(values[field]))) {
      return { provided: true, error: copy.validNumber };
    }
  }
  if (Number(values.litres) <= 0) {
    return { provided: true, error: copy.litresPositive };
  }
  if (Number(values.fat) < 0 || Number(values.snf) < 0) {
    return { provided: true, error: copy.percentageNonNegative };
  }
  if (
    values.ratePerLitre !== undefined &&
    values.ratePerLitre !== "" &&
    Number(values.ratePerLitre) < 0
  ) {
    return { provided: true, error: copy.rateNonNegative };
  }
  return { provided: true, error: "" };
}

export default function MilkManagementPage() {
  const { language, t } = useLanguage();
  const copy = t.milk;
  const today = getIndiaDateKey();
  const [records, setRecords] = useState([]);
  const recordsRequestId = useRef(0);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [summaryError, setSummaryError] = useState("");
  const [historyError, setHistoryError] = useState("");
  const [success, setSuccess] = useState("");
  const [isEntryOpen, setIsEntryOpen] = useState(false);
  const [entry, setEntry] = useState({ ...EMPTY_ENTRY, date: today });
  const [editingId, setEditingId] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [preset, setPreset] = useState("recent");
  const [customFrom, setCustomFrom] = useState(today);
  const [customTo, setCustomTo] = useState(today);
  const [weekDate, setWeekDate] = useState(today);
  const [weekEntries, setWeekEntries] = useState(createEmptyWeek);
  const [reviewRows, setReviewRows] = useState(null);
  const [isReviewing, setIsReviewing] = useState(false);
  const [isBulkSaving, setIsBulkSaving] = useState(false);
  const [bulkError, setBulkError] = useState("");
  const [bulkSuccess, setBulkSuccess] = useState("");
  const [isBillOpen, setIsBillOpen] = useState(false);
  const [billFile, setBillFile] = useState(null);
  const [billPreviewUrl, setBillPreviewUrl] = useState("");
  const [billUploadId, setBillUploadId] = useState("");
  const [billRows, setBillRows] = useState([]);
  const [billExistingKeys, setBillExistingKeys] = useState(new Set());
  const [billError, setBillError] = useState("");
  const [billSuccess, setBillSuccess] = useState("");
  const [isProcessingBill, setIsProcessingBill] = useState(false);
  const [isSavingBill, setIsSavingBill] = useState(false);
  const [billSaveAcknowledged, setBillSaveAcknowledged] = useState(false);
  const [billMismatchAcknowledged, setBillMismatchAcknowledged] = useState(false);
  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);

  const range = useMemo(
    () => getMilkDateRange(preset, customFrom, customTo, today),
    [customFrom, customTo, preset, today],
  );

  const loadSummary = useCallback(async () => {
    setSummaryError("");
    try {
      setSummary(await milkApi.summary(today));
    } catch (error) {
      setSummaryError(error.message);
    }
  }, [today]);

  const loadRecords = useCallback(async () => {
    const requestId = ++recordsRequestId.current;
    setLoading(true);
    setHistoryError("");
    if (
      preset === "custom" &&
      (!range.from || !range.to || range.from > range.to)
    ) {
      if (requestId === recordsRequestId.current) {
        setRecords([]);
        setHistoryError(copy.invalidRange);
        setLoading(false);
      }
      return;
    }
    try {
      const result = await milkApi.list(range);
      if (requestId === recordsRequestId.current) {
        setRecords(result);
      }
    } catch (error) {
      if (requestId === recordsRequestId.current) {
        setRecords([]);
        setHistoryError(error.message);
      }
    } finally {
      if (requestId === recordsRequestId.current) {
        setLoading(false);
      }
    }
  }, [copy.invalidRange, preset, range]);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    if (!billFile) {
      setBillPreviewUrl("");
      return undefined;
    }

    const previewUrl = URL.createObjectURL(billFile);
    setBillPreviewUrl(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [billFile]);

  const filteredAmount = useMemo(
    () =>
      records.reduce(
        (total, record) =>
          total + (record.totalAmount ?? record.amount ?? 0),
        0,
      ),
    [records],
  );

  const startNewEntry = () => {
    setEditingId("");
    setEntry({ ...EMPTY_ENTRY, date: today });
    setSuccess("");
    setHistoryError("");
    setIsEntryOpen(true);
  };

  const startEditEntry = (record) => {
    setEditingId(record.id);
    setEntry(toEntryValues(record));
    setSuccess("");
    setHistoryError("");
    setIsEntryOpen(true);
  };

  const updateEntry = (event) => {
    const { name, value } = event.target;
    setEntry((current) => ({ ...current, [name]: value }));
    setHistoryError("");
  };

  const handleEntrySubmit = async (event) => {
    event.preventDefault();
    const validation = checkSession(entry, copy, {
      allowMissingRate: Boolean(editingId && entry.legacy),
    });
    if (validation.error) {
      setHistoryError(validation.error);
      return;
    }
    setIsSaving(true);
    setHistoryError("");
    setSuccess("");
    try {
      const dateRecords = await milkApi.list({ date: entry.date });
      if (
        dateRecords.some(
          (record) =>
            record.session === entry.session && record.id !== editingId,
        )
      ) {
        setHistoryError(copy.duplicateRecord);
        return;
      }
      if (editingId) {
        await milkApi.update(editingId, toPayload(entry));
        setSuccess(copy.updated);
      } else {
        await milkApi.create(toPayload(entry));
        setSuccess(copy.saved);
      }
      setIsEntryOpen(false);
      setEditingId("");
      await Promise.all([loadRecords(), loadSummary()]);
    } catch (error) {
      setHistoryError(error.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (record) => {
    if (!window.confirm(copy.confirmDelete)) {
      return;
    }
    setHistoryError("");
    setSuccess("");
    try {
      await milkApi.delete(record.id);
      setSuccess(copy.deleted);
      await Promise.all([loadRecords(), loadSummary()]);
    } catch (error) {
      setHistoryError(error.message);
    }
  };

  const updateWeekEntry = (key, field, value) => {
    setWeekEntries((current) => ({
      ...current,
      [key]: { ...(current[key] ?? {}), [field]: value },
    }));
    setReviewRows(null);
    setBulkError("");
  };

  const weekDates = useMemo(() => getWeekDates(weekDate), [weekDate]);
  const calculatedEntryTotal = calculateMilkTotal(
    entry.litres,
    entry.ratePerLitre,
  );
  const visibleEntryTotal =
    calculatedEntryTotal ??
    (entry.legacy && entry.totalAmount !== ""
      ? Number(entry.totalAmount)
      : null);

  const prepareBulkReview = async () => {
    if (weekDates.length === 0) {
      setBulkError(copy.chooseValidWeek);
      return;
    }
    setIsReviewing(true);
    setBulkError("");
    setBulkSuccess("");
    setReviewRows(null);
    try {
      const existing = await milkApi.list({
        from: weekDates[0],
        to: weekDates[weekDates.length - 1],
      });
      const existingKeys = new Set(
        existing.map((record) => getWeekKey(String(record.date).slice(0, 10), record.session)),
      );
      const rows = [];
      for (const date of weekDates) {
        for (const session of ["Morning", "Evening"]) {
          const values = weekEntries[getWeekKey(date, session)] ?? {};
          const validation = checkSession(values, copy);
          if (!validation.provided) {
            continue;
          }
          const row = {
            date,
            session,
            key: getWeekKey(date, session),
            values,
            payload: { ...toPayload(values), date, session },
            totalAmount: calculateMilkTotal(
              values.litres,
              values.ratePerLitre,
            ),
            error: validation.error,
            status: "pending",
          };
          if (!row.error && existingKeys.has(row.key)) {
            row.error = copy.duplicateRecord;
          }
          rows.push(row);
        }
      }
      if (rows.length === 0) {
        setBulkError(copy.enterAtLeastOne);
        return;
      }
      setReviewRows(rows);
    } catch (error) {
      setBulkError(error.message);
    } finally {
      setIsReviewing(false);
    }
  };

  const saveReviewedBulk = async () => {
    const validRows = reviewRows.filter((row) => !row.error);
    if (validRows.length === 0) {
      setBulkError(copy.noValidRows);
      return;
    }
    setIsBulkSaving(true);
    setBulkError("");
    setBulkSuccess("");
    try {
      const result = await milkApi.bulk(validRows.map((row) => row.payload));
      const insertedCount = result.data?.inserted?.length ?? 0;
      const failures = result.data?.failures ?? [];
      const failureByIndex = new Map(
        failures.map((failure) => [failure.index, failure.message]),
      );
      let successIndex = 0;
      const nextRows = reviewRows.map((row) => {
        if (row.error) {
          return row;
        }
        const failure = failureByIndex.get(successIndex);
        const nextRow = failure
          ? { ...row, error: failure, status: "failed" }
          : { ...row, status: "saved" };
        successIndex += 1;
        return nextRow;
      });
      setReviewRows(nextRows);
      setBulkSuccess(
        `${insertedCount} ${copy.savedCount}; ${failures.length} ${copy.failedCount}`,
      );
      if (insertedCount > 0) {
        const savedKeys = new Set(
          nextRows.filter((row) => row.status === "saved").map((row) => row.key),
        );
        setWeekEntries((current) => {
          const remaining = { ...current };
          savedKeys.forEach((key) => delete remaining[key]);
          return remaining;
        });
        await Promise.all([loadRecords(), loadSummary()]);
      }
    } catch (error) {
      setBulkError(error.message);
    } finally {
      setIsBulkSaving(false);
    }
  };

  const changeWeekDate = (event) => {
    setWeekDate(event.target.value);
    setWeekEntries(createEmptyWeek());
    setReviewRows(null);
    setBulkError("");
    setBulkSuccess("");
  };

  const handleBillFileSelect = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setBillError(copy.invalidBillImageType);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setBillError(copy.billImageTooLarge);
      return;
    }

    setBillFile(file);
    setBillError("");
    setBillSuccess("");
    setBillRows([]);
    setBillUploadId("");
    setBillExistingKeys(new Set());
  };

  const processBillImage = async () => {
    if (!billFile) {
      setBillError(copy.invalidBillImageType);
      return;
    }

    setIsProcessingBill(true);
    setBillError("");
    setBillSuccess("");
    try {
      const result = await milkApi.processBill(billFile);
      const rows = result.records.map((record) => createBillReviewRow(record));
      setBillUploadId(result.uploadId);
      setBillRows(rows);
      setBillSaveAcknowledged(false);
      setBillMismatchAcknowledged(false);

      const dates = rows
        .map((row) => row.date)
        .filter(isValidMilkDate)
        .sort();
      if (dates.length > 0) {
        try {
          const existing = await milkApi.list({
            from: dates[0],
            to: dates[dates.length - 1],
          });
          setBillExistingKeys(
            new Set(
              existing.map((record) =>
                getWeekKey(String(record.date).slice(0, 10), record.session),
              ),
            ),
          );
        } catch (error) {
          setBillError(error.message);
        }
      } else {
        setBillExistingKeys(new Set());
      }
    } catch (error) {
      setBillError(error.message);
    } finally {
      setIsProcessingBill(false);
    }
  };

  const updateBillRow = (rowId, field, value) => {
    setBillRows((current) =>
      current.map((row) => {
        if (row.id !== rowId) {
          return row;
        }
        const uncertainFields = new Set(row.uncertainFields);
        uncertainFields.delete(field);
        return {
          ...row,
          [field]: value,
          uncertainFields,
          serverError: "",
          status: row.status === "saved" ? row.status : "pending",
        };
      }),
    );
    setBillSaveAcknowledged(false);
    setBillMismatchAcknowledged(false);
    setBillError("");
  };

  const addManualBillRow = () => {
    setBillRows((current) => [...current, createBillReviewRow()]);
    setBillSaveAcknowledged(false);
  };

  const cancelBillReview = async () => {
    setBillError("");
    if (billUploadId) {
      try {
        await milkApi.cancelBill(billUploadId);
      } catch (error) {
        setBillError(error.message);
        return;
      }
    }
    setBillFile(null);
    setBillUploadId("");
    setBillRows([]);
    setBillExistingKeys(new Set());
    setBillSaveAcknowledged(false);
    setBillMismatchAcknowledged(false);
    setBillSuccess(copy.billCancelled);
    setIsBillOpen(false);
  };

  const saveConfirmedBillRows = async () => {
    const validRows = billRows
      .map((row, index) => ({
        row,
        index,
        error: getBillRowIssue(row, billRows, index, billExistingKeys, copy),
      }))
      .filter(
        ({ row, error }) =>
          !error && !row.serverError && row.status !== "saved",
      );
    const hasMismatch = validRows.some(({ row }) => {
      const calculated = calculateMilkTotal(row.litres, row.ratePerLitre);
      return (
        row.printedTotalAmount !== "" &&
        calculated !== null &&
        Math.round(Number(row.printedTotalAmount) * 100) !==
          Math.round(calculated * 100)
      );
    });

    if (validRows.length === 0) {
      setBillError(copy.noValidRows);
      return;
    }
    if (!billSaveAcknowledged || (hasMismatch && !billMismatchAcknowledged)) {
      return;
    }

    setIsSavingBill(true);
    setBillError("");
    setBillSuccess("");
    try {
      const result = await milkApi.confirmBill(
        billUploadId,
        validRows.map(({ row }) => toBillRecordPayload(row)),
      );
      const failures = result.data?.failures ?? [];
      const failuresByIndex = new Map(
        failures.map((failure) => [failure.index, failure.message]),
      );
      const insertedCount = result.data?.inserted?.length ?? 0;
      setBillRows((current) =>
        current.map((row) => {
          const requestIndex = validRows.findIndex(
            ({ row: submittedRow }) => submittedRow.id === row.id,
          );
          if (requestIndex < 0) {
            return row;
          }
          const failure = failuresByIndex.get(requestIndex);
          return failure
            ? { ...row, serverError: failure, status: "failed" }
            : insertedCount > 0
              ? { ...row, serverError: "", status: "saved" }
              : { ...row, serverError: "", status: "pending" };
        }),
      );

      if (failures.length > 0) {
        setBillError(result.message || copy.billPartialSave);
        setBillSaveAcknowledged(false);
        const dates = validRows.map(({ row }) => row.date).sort();
        const refreshExistingKeys =
          dates.length > 0
            ? milkApi
                .list({ from: dates[0], to: dates[dates.length - 1] })
                .then((existing) => {
                  setBillExistingKeys(
                    new Set(
                      existing.map((record) =>
                        getWeekKey(
                          String(record.date).slice(0, 10),
                          record.session,
                        ),
                      ),
                    ),
                  );
                })
            : Promise.resolve();
        await Promise.all([
          loadRecords(),
          loadSummary(),
          refreshExistingKeys,
        ]);
        return;
      }

      setBillSuccess(
        result.data?.cleanupPending
          ? copy.temporaryCleanupPending
          : `${result.message} ${copy.billSaved}`,
      );
      setBillFile(null);
      setBillUploadId("");
      setBillRows([]);
      setBillExistingKeys(new Set());
      setBillSaveAcknowledged(false);
      setBillMismatchAcknowledged(false);
      setIsBillOpen(false);
      await Promise.all([loadRecords(), loadSummary()]);
    } catch (error) {
      setBillError(error.message);
    } finally {
      setIsSavingBill(false);
    }
  };

  const billRowIssues = billRows.map((row, index) =>
    row.serverError ||
    getBillRowIssue(row, billRows, index, billExistingKeys, copy),
  );
  const validBillRowCount = billRowIssues.filter((issue) => !issue).length;
  const invalidBillRowCount = billRowIssues.filter(Boolean).length;
  const savedBillRowCount = billRows.filter(
    (row) => row.status === "saved",
  ).length;
  const pendingBillRows = billRows.filter((row, index) => {
    const issues = getBillRowIssue(row, billRows, index, billExistingKeys, copy);
    const calculated = calculateMilkTotal(row.litres, row.ratePerLitre);
    return (
      !issues &&
      !row.serverError &&
      row.status !== "saved" &&
      row.printedTotalAmount !== "" &&
      calculated !== null &&
      Math.round(Number(row.printedTotalAmount) * 100) !==
        Math.round(calculated * 100)
    );
  });

  return (
    <PageLayout title={t.pages.finance}>
      <section className="milk-page" aria-labelledby="milk-page-title">
        <div className="milk-page-heading">
          <div>
            <p className="milk-eyebrow">{copy.financePath}</p>
            <h2 id="milk-page-title">{copy.title}</h2>
          </div>
          <div className="milk-page-actions">
            <button className="secondary-button" type="button" onClick={() => setIsBillOpen((current) => !current)}>
              {copy.uploadBill}
            </button>
            <button className="primary-button" type="button" onClick={startNewEntry}>
              {copy.addRecord}
            </button>
          </div>
        </div>

        <CowFinanceTabs />

        {summaryError && (
          <div className="form-alert" role="alert">
            {summaryError}
            <button className="text-button" type="button" onClick={loadSummary}>
              {copy.retry}
            </button>
          </div>
        )}
        {summary ? (
          <div className="milk-summary-grid" aria-label={copy.todaySummary}>
            <article className="milk-summary-card milk-summary-feature">
              <span>{copy.todayTotal}</span>
              <strong>{formatMilkQuantity(summary.dailyLitres)} L</strong>
              <small>{copy.dailyIncome}: {formatMilkCurrency(summary.dailyIncome, language)}</small>
            </article>
            <article className="milk-summary-card">
              <span>{copy.morningTotal}</span>
              <strong>{formatMilkQuantity(summary.morningLitres)} L</strong>
            </article>
            <article className="milk-summary-card">
              <span>{copy.eveningTotal}</span>
              <strong>{formatMilkQuantity(summary.eveningLitres)} L</strong>
            </article>
            <article className="milk-summary-card">
              <span>{copy.weekTotal}</span>
              <strong>{formatMilkQuantity(summary.weeklyLitres)} L</strong>
              <small>{formatMilkCurrency(summary.weeklyIncome, language)}</small>
            </article>
            <article className="milk-summary-card">
              <span>{copy.monthTotal}</span>
              <strong>{formatMilkQuantity(summary.monthlyLitres)} L</strong>
              <small>{formatMilkCurrency(summary.monthlyIncome, language)}</small>
            </article>
          </div>
        ) : !summaryError ? (
          <div className="state-inline" role="status">{copy.loadingSummary}</div>
        ) : null}

        {success && <div className="form-success" role="status">{success}</div>}
        {billSuccess && <div className="form-success" role="status">{billSuccess}</div>}
        {isBillOpen && (
          <section className="milk-bill-panel" aria-labelledby="milk-bill-title">
            <div className="milk-section-heading">
              <div>
                <h3 id="milk-bill-title">{copy.uploadBill}</h3>
                <p>{copy.uploadBillDescription}</p>
              </div>
            </div>
            {!billUploadId && (
              <>
                <p className="milk-bill-helper">{copy.supportedBillImages}</p>
                <input
                  ref={cameraInputRef}
                  className="milk-bill-hidden-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                  capture="environment"
                  onChange={handleBillFileSelect}
                />
                <input
                  ref={galleryInputRef}
                  className="milk-bill-hidden-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                  onChange={handleBillFileSelect}
                />
                <div className="milk-bill-actions">
                  <button className="secondary-button" type="button" onClick={() => cameraInputRef.current?.click()}>
                    {copy.takeBillPhoto}
                  </button>
                  <button className="secondary-button" type="button" onClick={() => galleryInputRef.current?.click()}>
                    {billFile ? copy.replaceBillImage : copy.chooseBillImage}
                  </button>
                  {billFile && (
                    <button className="text-button" type="button" onClick={() => setBillFile(null)}>
                      {copy.removeBillImage}
                    </button>
                  )}
                  <button
                    className="primary-button"
                    type="button"
                    onClick={processBillImage}
                    disabled={!billFile || isProcessingBill}
                  >
                    {isProcessingBill ? copy.processingBill : copy.processBill}
                  </button>
                  <button className="text-button" type="button" onClick={cancelBillReview} disabled={isProcessingBill}>
                    {copy.cancel}
                  </button>
                </div>
                {billFile && billPreviewUrl && (
                  <div className="milk-bill-preview">
                    <img src={billPreviewUrl} alt={copy.billImagePreview} />
                    <span>{billFile.name}</span>
                  </div>
                )}
              </>
            )}
            {isProcessingBill && (
              <div className="state-inline" role="status" aria-live="polite">
                {copy.processingBill}
              </div>
            )}
            {billError && <div className="form-alert" role="alert">{billError}</div>}
            {billUploadId && (
              <div className="milk-bill-review">
                <div className="milk-section-heading">
                  <div>
                    <h4>{copy.billReviewTitle}</h4>
                    <p>{copy.billReviewDescription}</p>
                  </div>
                  <button className="secondary-button" type="button" onClick={addManualBillRow}>
                    {copy.addBillRow}
                  </button>
                </div>
                {billFile && billPreviewUrl && (
                  <div className="milk-bill-preview milk-bill-preview-compact">
                    <img src={billPreviewUrl} alt={copy.billImagePreview} />
                    <span>{billFile.name}</span>
                  </div>
                )}
                <div className="milk-bill-summary" aria-live="polite">
                  <strong>{copy.billReviewSummary}</strong>
                  <span>{copy.validBillRows}: {validBillRowCount}</span>
                  <span>{copy.invalidBillRows}: {invalidBillRowCount}</span>
                  <span>{copy.savedBillRows}: {savedBillRowCount}</span>
                </div>
                {billRows.length === 0 && (
                  <p className="milk-bill-helper">{copy.billNoRows}</p>
                )}
                {billRows.length > 0 && (
                  <div className="milk-bill-table-wrap" role="region" aria-label={copy.billReviewTitle} tabIndex="0">
                    <table className="milk-bill-table">
                      <thead>
                        <tr>
                          <th scope="col">{copy.date}</th>
                          <th scope="col">{copy.session}</th>
                          <th scope="col">{copy.litres}</th>
                          <th scope="col">{copy.fat}</th>
                          <th scope="col">{copy.snf}</th>
                          <th scope="col">{copy.ratePerLitre}</th>
                          <th scope="col">{copy.totalAmount}</th>
                          <th scope="col"><span className="visually-hidden">{copy.removeBillRow}</span></th>
                        </tr>
                      </thead>
                      <tbody>
                        {billRows.map((row, index) => {
                          const calculated = calculateMilkTotal(row.litres, row.ratePerLitre);
                          const mismatch =
                            row.printedTotalAmount !== "" &&
                            Number.isFinite(Number(row.printedTotalAmount)) &&
                            calculated !== null &&
                            Math.round(Number(row.printedTotalAmount) * 100) !==
                              Math.round(calculated * 100);
                          const issue = billRowIssues[index];
                          const fieldInput = (field, type = "number", min = "0") => {
                            const uncertain =
                              row[field] === "" || row.uncertainFields.has(field);
                            return (
                              <label className="milk-bill-cell-label">
                                <span className="visually-hidden">{copy[field] ?? field}</span>
                                <input
                                  className={uncertain ? "milk-bill-uncertain" : ""}
                                  type={type}
                                  min={type === "number" ? min : undefined}
                                  step={type === "number" ? "any" : undefined}
                                  value={row[field]}
                                  onChange={(event) => updateBillRow(row.id, field, event.target.value)}
                                  aria-label={field === "printedTotalAmount" ? copy.totalAmount : copy[field] ?? field}
                                  aria-invalid={Boolean(issue)}
                                  disabled={row.status === "saved"}
                                />
                                {uncertain && <small>{copy.ocrUncertain}</small>}
                              </label>
                            );
                          };
                          return (
                            <tr className={issue ? "milk-bill-row-invalid" : mismatch ? "milk-bill-row-mismatch" : ""} key={row.id}>
                              <td>
                                {fieldInput("date", "date")}
                                {row.uncertainFields.has("date") && <small>{copy.ocrUncertain}</small>}
                                {issue && <small className="milk-bill-row-error">{issue}</small>}
                              </td>
                              <td>
                                <label className="milk-bill-cell-label">
                                  <span className="visually-hidden">{copy.session}</span>
                                  <select
                                    className={row.session === "" || row.uncertainFields.has("session") ? "milk-bill-uncertain" : ""}
                                    value={row.session}
                                    onChange={(event) => updateBillRow(row.id, "session", event.target.value)}
                                    aria-label={copy.session}
                                    aria-invalid={Boolean(issue)}
                                    disabled={row.status === "saved"}
                                  >
                                    <option value="">{copy.billManualSession}</option>
                                    <option value="Morning">{copy.morning}</option>
                                    <option value="Evening">{copy.evening}</option>
                                  </select>
                                  {(row.session === "" || row.uncertainFields.has("session")) && <small>{copy.ocrUncertain}</small>}
                                </label>
                              </td>
                              <td>{fieldInput("litres")}</td>
                              <td>{fieldInput("fat")}</td>
                              <td>{fieldInput("snf")}</td>
                              <td>{fieldInput("ratePerLitre")}</td>
                              <td>
                                {fieldInput("printedTotalAmount")}
                                <small className={mismatch ? "milk-bill-mismatch-text" : ""}>
                                  {copy.calculatedTotal}: {calculated === null ? "—" : formatMilkCurrency(calculated, language)}
                                </small>
                                {mismatch && <small className="milk-bill-mismatch-text">{copy.printedTotalMismatch}</small>}
                              </td>
                              <td>
                                <button
                                  className="text-button"
                                  type="button"
                                  disabled={row.status === "saved"}
                                  onClick={() => {
                                    setBillRows((current) => current.filter((candidate) => candidate.id !== row.id));
                                    setBillSaveAcknowledged(false);
                                    setBillMismatchAcknowledged(false);
                                  }}
                                >
                                  {copy.removeBillRow}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                {pendingBillRows.length > 0 && (
                  <label className="milk-bill-confirmation">
                    <input
                      type="checkbox"
                      checked={billMismatchAcknowledged}
                      onChange={(event) => setBillMismatchAcknowledged(event.target.checked)}
                    />
                    {copy.acknowledgeBillMismatch}
                  </label>
                )}
                {validBillRowCount > savedBillRowCount && (
                  <label className="milk-bill-confirmation">
                    <input
                      type="checkbox"
                      checked={billSaveAcknowledged}
                      onChange={(event) => setBillSaveAcknowledged(event.target.checked)}
                    />
                    {copy.confirmBillSave}
                  </label>
                )}
                <div className="milk-bill-actions">
                  <button
                    className="primary-button"
                    type="button"
                    onClick={saveConfirmedBillRows}
                    disabled={
                      isSavingBill ||
                      validBillRowCount <= savedBillRowCount ||
                      !billSaveAcknowledged ||
                      (pendingBillRows.length > 0 && !billMismatchAcknowledged)
                    }
                  >
                    {isSavingBill ? copy.saving : copy.saveConfirmedBillRows}
                  </button>
                  <button className="secondary-button" type="button" onClick={cancelBillReview} disabled={isSavingBill}>
                    {copy.cancelBill}
                  </button>
                </div>
              </div>
            )}
          </section>
        )}
        {isEntryOpen && (
          <form className="milk-entry-form" onSubmit={handleEntrySubmit}>
            <h3>{editingId ? copy.editRecord : copy.addRecord}</h3>
            {historyError && <div className="form-alert" role="alert">{historyError}</div>}
            <div className="milk-form-grid">
              <label>
                {copy.date} <span aria-hidden="true">*</span>
                <input name="date" type="date" value={entry.date} onChange={updateEntry} required />
                <small>{copy.dateFormat}</small>
              </label>
              <label>
                {copy.session} <span aria-hidden="true">*</span>
                <select name="session" value={entry.session} onChange={updateEntry} required>
                  <option value="Morning">{copy.morning}</option>
                  <option value="Evening">{copy.evening}</option>
                </select>
              </label>
              <label>
                {copy.litres} <span aria-hidden="true">*</span>
                <input name="litres" type="number" min="0" step="any" value={entry.litres} onChange={updateEntry} required />
              </label>
              <label>
                {copy.fat} <span aria-hidden="true">*</span>
                <input name="fat" type="number" min="0" step="any" value={entry.fat} onChange={updateEntry} required />
              </label>
              <label>
                {copy.snf} <span aria-hidden="true">*</span>
                <input name="snf" type="number" min="0" step="any" value={entry.snf} onChange={updateEntry} required />
              </label>
              <label>
                {copy.ratePerLitre}{" "}
                {!entry.legacy && <span aria-hidden="true">*</span>}
                <input
                  name="ratePerLitre"
                  type="number"
                  min="0"
                  step="any"
                  value={entry.ratePerLitre}
                  onChange={updateEntry}
                  required={!entry.legacy}
                />
                {entry.legacy && entry.ratePerLitre === "" && (
                  <small>{copy.legacyRateNote}</small>
                )}
              </label>
              <label className="milk-total-field">
                {copy.totalAmount}
                <input
                  type="text"
                  value={
                    visibleEntryTotal === null
                      ? ""
                      : formatMilkCurrency(visibleEntryTotal, language)
                  }
                  readOnly
                  aria-readonly="true"
                />
                <small>{copy.calculatedAmount}</small>
              </label>
              <label className="milk-notes-field">
                {copy.notes}
                <textarea name="notes" rows="2" maxLength="500" value={entry.notes} onChange={updateEntry} />
              </label>
            </div>
            <div className="milk-form-actions">
              <button className="primary-button" type="submit" disabled={isSaving}>
                {isSaving ? copy.saving : editingId ? copy.updateRecord : copy.saveRecord}
              </button>
              <button className="secondary-button" type="button" onClick={() => setIsEntryOpen(false)}>
                {copy.cancel}
              </button>
            </div>
          </form>
        )}

        <section className="weekly-entry-section" aria-labelledby="weekly-entry-title">
          <div className="milk-section-heading">
            <div>
              <h3 id="weekly-entry-title">{copy.weeklyEntry}</h3>
              <p>{copy.weeklyDescription}</p>
            </div>
            <label className="milk-week-picker">
              {copy.chooseWeek}
              <input type="date" value={weekDate} onChange={changeWeekDate} required />
            </label>
          </div>
          <div className="weekly-entry-days">
            {weekDates.map((date) => (
              <article className="weekly-day-card" key={date}>
                <h4>{formatDayName(date, language)} <span>{formatMilkDate(date)}</span></h4>
                {["Morning", "Evening"].map((session) => {
                  const key = getWeekKey(date, session);
                  const values = weekEntries[key] ?? {};
                  return (
                    <fieldset className="weekly-session-fields" key={session}>
                      <legend>{session === "Morning" ? copy.morning : copy.evening}</legend>
                      <label>{copy.litres}<input type="number" min="0" step="any" value={values.litres ?? ""} onChange={(event) => updateWeekEntry(key, "litres", event.target.value)} /></label>
                      <label>{copy.fat}<input type="number" min="0" step="any" value={values.fat ?? ""} onChange={(event) => updateWeekEntry(key, "fat", event.target.value)} /></label>
                      <label>{copy.snf}<input type="number" min="0" step="any" value={values.snf ?? ""} onChange={(event) => updateWeekEntry(key, "snf", event.target.value)} /></label>
                      <label>{copy.ratePerLitre}<input type="number" min="0" step="any" value={values.ratePerLitre ?? ""} onChange={(event) => updateWeekEntry(key, "ratePerLitre", event.target.value)} /></label>
                      <output className="weekly-session-total">
                        {copy.totalAmount}:{" "}
                        {calculateMilkTotal(values.litres, values.ratePerLitre) === null
                          ? "—"
                          : formatMilkCurrency(
                              calculateMilkTotal(values.litres, values.ratePerLitre),
                              language,
                            )}
                      </output>
                    </fieldset>
                  );
                })}
              </article>
            ))}
          </div>
          {bulkError && <div className="form-alert" role="alert">{bulkError}</div>}
          {bulkSuccess && <div className="form-success" role="status">{bulkSuccess}</div>}
          <button className="secondary-button" type="button" onClick={prepareBulkReview} disabled={isReviewing || isBulkSaving || weekDates.length === 0}>
            {isReviewing ? copy.checking : copy.reviewEntries}
          </button>
          {reviewRows && (
            <div className="milk-review-panel">
              <h4>{copy.reviewTitle}</h4>
              <p>{copy.reviewDescription}</p>
              {reviewRows.map((row) => (
                <div className={`milk-review-row ${row.error || row.status === "failed" ? "milk-review-failed" : row.status === "saved" ? "milk-review-saved" : ""}`} key={row.key}>
                  <span>{formatMilkDate(row.date)} · {row.session === "Morning" ? copy.morning : copy.evening}</span>
                  <span>{row.error || row.status === "failed" ? row.error : row.status === "saved" ? copy.rowSaved : `${row.payload.litres} L · ${formatMilkRate(row.payload.ratePerLitre, language)}/L · ${formatMilkCurrency(row.totalAmount, language)}`}</span>
                </div>
              ))}
              {reviewRows.some((row) => !row.error) && (
                <button className="primary-button" type="button" onClick={saveReviewedBulk} disabled={isBulkSaving}>
                  {isBulkSaving ? copy.saving : copy.saveValidRows}
                </button>
              )}
            </div>
          )}
        </section>

        <section className="milk-history-section" aria-labelledby="milk-history-title">
          <div className="milk-section-heading">
            <div>
              <h3 id="milk-history-title">{copy.history}</h3>
              <p>{copy.historyDescription}</p>
            </div>
            <strong className="milk-range-total">{copy.rangeAmount}: {formatMilkCurrency(filteredAmount, language)}</strong>
          </div>
          <div className="milk-filter-bar">
            <label>
              {copy.dateFilter}
              <select value={preset} onChange={(event) => setPreset(event.target.value)}>
                <option value="today">{copy.today}</option>
                <option value="week">{copy.thisWeek}</option>
                <option value="month">{copy.thisMonth}</option>
                <option value="recent">{copy.recent30Days}</option>
                <option value="custom">{copy.customRange}</option>
              </select>
            </label>
            {preset === "custom" && (
              <>
                <label>{copy.from}<input type="date" value={customFrom} onChange={(event) => setCustomFrom(event.target.value)} required /></label>
                <label>{copy.to}<input type="date" value={customTo} onChange={(event) => setCustomTo(event.target.value)} required /></label>
              </>
            )}
          </div>
          {historyError && !isEntryOpen && (
            <div className="form-alert" role="alert">
              {historyError}
              <button className="text-button" type="button" onClick={loadRecords}>{copy.retry}</button>
            </div>
          )}
          {loading ? (
            <div className="state-panel" role="status">{copy.loadingRecords}</div>
          ) : historyError && records.length === 0 ? null : records.length === 0 ? (
            <div className="state-panel">{copy.noRecords}</div>
          ) : (
            <div className="milk-history-list">
              {records.map((record) => (
                <article className="milk-history-record" key={record.id}>
                  <div className="milk-history-date">
                    <strong>{formatMilkDate(record.date)}</strong>
                    <span className={`milk-session-badge ${record.session === "Morning" ? "morning" : "evening"}`}>
                      {record.session === "Morning" ? copy.morning : copy.evening}
                    </span>
                  </div>
                  <dl>
                    <div><dt>{copy.litres}</dt><dd>{formatMilkQuantity(record.litres)} L</dd></div>
                    <div><dt>{copy.fat}</dt><dd>{formatMilkQuantity(record.fat)}%</dd></div>
                    <div><dt>{copy.snf}</dt><dd>{formatMilkQuantity(record.snf)}%</dd></div>
                    <div>
                      <dt>{copy.ratePerLitre}</dt>
                      <dd>
                        {record.ratePerLitre === null || record.ratePerLitre === undefined
                          ? copy.legacyRateUnavailable
                          : `${formatMilkRate(record.ratePerLitre, language)}/L`}
                      </dd>
                    </div>
                    <div><dt>{copy.totalAmount}</dt><dd>{formatMilkCurrency(record.totalAmount ?? record.amount, language)}</dd></div>
                    {record.notes && <div className="milk-record-notes"><dt>{copy.notes}</dt><dd>{record.notes}</dd></div>}
                  </dl>
                  <div className="record-actions">
                    <button className="secondary-button" type="button" onClick={() => startEditEntry(record)}>{copy.edit}</button>
                    <button className="danger-button" type="button" onClick={() => handleDelete(record)}>{copy.delete}</button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </section>
    </PageLayout>
  );
}
