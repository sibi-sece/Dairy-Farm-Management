import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import PageLayout from "../components/PageLayout.jsx";
import CowFinanceTabs from "../components/CowFinanceTabs.jsx";
import { useLanguage } from "../context/language-context.js";
import { cowExpenseApi } from "../services/api.js";
import {
  formatMilkCurrency,
  formatMilkDate,
} from "../utils/milk.js";
import {
  getCowExpenseDateRange,
  getIndiaDateKey,
} from "../utils/cowExpense.js";

const EMPTY_EXPENSE = {
  date: "",
  name: "",
  quantity: "",
  unit: "kg",
  amount: "",
  notes: "",
};

function toExpenseValues(record) {
  return {
    date: String(record.date).slice(0, 10),
    name: record.name,
    quantity: String(record.quantity),
    unit: record.unit,
    amount: String(record.amount),
    notes: record.notes ?? "",
  };
}

function toPayload(values) {
  return {
    ...values,
    quantity: Number(values.quantity),
    amount: Number(values.amount),
  };
}

export default function CowExpensesPage() {
  const { language, t } = useLanguage();
  const copy = t.cowExpense;
  const today = getIndiaDateKey();
  const [records, setRecords] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [historyError, setHistoryError] = useState("");
  const [summaryError, setSummaryError] = useState("");
  const [formError, setFormError] = useState("");
  const [success, setSuccess] = useState("");
  const [preset, setPreset] = useState("today");
  const [customFrom, setCustomFrom] = useState(today);
  const [customTo, setCustomTo] = useState(today);
  const [search, setSearch] = useState("");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [expense, setExpense] = useState({ ...EMPTY_EXPENSE, date: today });
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const deleteInProgress = useRef(false);
  const requestId = useRef(0);
  const summaryRequestId = useRef(0);
  const range = useMemo(
    () => getCowExpenseDateRange(preset, customFrom, customTo, today),
    [customFrom, customTo, preset, today],
  );
  const isRangeValid = Boolean(range.from && range.to && range.from <= range.to);

  const loadSummary = useCallback(async () => {
    const currentRequestId = ++summaryRequestId.current;
    setSummaryError("");
    if (!isRangeValid) {
      setSummary(null);
      setSummaryError(copy.invalidRange);
      setSummaryLoading(false);
      return;
    }

    setSummaryLoading(true);
    try {
      const result = await cowExpenseApi.summary({
        date: today,
        from: range.from,
        to: range.to,
      });
      if (currentRequestId === summaryRequestId.current) {
        setSummary(result);
      }
    } catch (error) {
      if (currentRequestId === summaryRequestId.current) {
        setSummary(null);
        setSummaryError(error.message);
      }
    } finally {
      if (currentRequestId === summaryRequestId.current) {
        setSummaryLoading(false);
      }
    }
  }, [copy.invalidRange, isRangeValid, range.from, range.to, today]);

  const loadRecords = useCallback(async () => {
    const currentRequestId = ++requestId.current;
    setHistoryError("");
    if (!isRangeValid) {
      setRecords([]);
      setHistoryError(copy.invalidRange);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const result = await cowExpenseApi.list({
        ...range,
        ...(search.trim() ? { search: search.trim() } : {}),
      });
      if (currentRequestId === requestId.current) {
        setRecords(result);
      }
    } catch (error) {
      if (currentRequestId === requestId.current) {
        setRecords([]);
        setHistoryError(error.message);
      }
    } finally {
      if (currentRequestId === requestId.current) {
        setLoading(false);
      }
    }
  }, [copy.invalidRange, isRangeValid, range, search]);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const startNewExpense = () => {
    setEditingId("");
    setExpense({ ...EMPTY_EXPENSE, date: today });
    setFormError("");
    setSuccess("");
    setIsFormOpen(true);
  };

  const startEditExpense = (record) => {
    setEditingId(record.id);
    setExpense(toExpenseValues(record));
    setFormError("");
    setSuccess("");
    setIsFormOpen(true);
  };

  const updateExpense = (event) => {
    const { name, value } = event.target;
    setExpense((current) => ({ ...current, [name]: value }));
    setFormError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!Number.isFinite(Number(expense.quantity)) || Number(expense.quantity) <= 0) {
      setFormError(copy.invalidQuantity);
      return;
    }
    setIsSaving(true);
    setFormError("");
    setSuccess("");
    try {
      if (editingId) {
        await cowExpenseApi.update(editingId, toPayload(expense));
        setSuccess(copy.updated);
      } else {
        await cowExpenseApi.create(toPayload(expense));
        setSuccess(copy.saved);
      }
      setIsFormOpen(false);
      setEditingId("");
      await Promise.all([loadRecords(), loadSummary()]);
    } catch (error) {
      setFormError(error.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (record) => {
    if (deleteInProgress.current) {
      return;
    }

    const isPurchaseExpense = Boolean(record.cowId || record.cowIdentifier);
    if (
      !window.confirm(
        isPurchaseExpense ? copy.confirmDeletePurchase : copy.confirmDelete,
      )
    ) {
      return;
    }
    deleteInProgress.current = true;
    setIsDeleting(true);
    setHistoryError("");
    setSuccess("");
    try {
      await cowExpenseApi.delete(record.id);
      setSuccess(copy.deleted);
      await Promise.all([loadRecords(), loadSummary()]);
    } catch (error) {
      setHistoryError(error.message);
    } finally {
      deleteInProgress.current = false;
      setIsDeleting(false);
    }
  };

  const changePreset = (event) => {
    setPreset(event.target.value);
    setSuccess("");
  };

  return (
    <PageLayout title={t.pages.finance}>
      <section className="cow-expense-page" aria-labelledby="cow-expense-title">
        <div className="milk-page-heading">
          <div>
            <p className="milk-eyebrow">{t.cowFinance.path}</p>
            <h2 id="cow-expense-title">{copy.title}</h2>
          </div>
          <button className="primary-button" type="button" onClick={startNewExpense}>
            {copy.addExpense}
          </button>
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
        {summaryLoading ? (
          <div className="state-inline" role="status">{copy.loadingSummary}</div>
        ) : summary ? (
          <div className="milk-summary-grid cow-expense-summary" aria-label={copy.summary}>
            <article className="milk-summary-card milk-summary-feature">
              <span>{copy.todayTotal}</span>
              <strong>{formatMilkCurrency(summary.dailyTotal, language)}</strong>
            </article>
            <article className="milk-summary-card">
              <span>{copy.weekTotal}</span>
              <strong>{formatMilkCurrency(summary.weeklyTotal, language)}</strong>
            </article>
            <article className="milk-summary-card">
              <span>{copy.monthTotal}</span>
              <strong>{formatMilkCurrency(summary.monthlyTotal, language)}</strong>
            </article>
            <article className="milk-summary-card">
              <span>{copy.rangeTotal}</span>
              <strong>{formatMilkCurrency(summary.rangeTotal, language)}</strong>
            </article>
          </div>
        ) : null}

        {success && <div className="form-success" role="status">{success}</div>}

        {isFormOpen && (
          <form className="milk-entry-form cow-expense-form" onSubmit={handleSubmit}>
            <h3>{editingId ? copy.editExpense : copy.addExpense}</h3>
            {formError && <div className="form-alert" role="alert">{formError}</div>}
            <div className="milk-form-grid">
              <label>
                {copy.date} <span aria-hidden="true">*</span>
                <input
                  name="date"
                  type="date"
                  value={expense.date}
                  onChange={updateExpense}
                  required
                />
                <small>{copy.dateFormat}</small>
              </label>
              <label>
                {copy.name} <span aria-hidden="true">*</span>
                <input
                  name="name"
                  type="text"
                  maxLength="100"
                  value={expense.name}
                  onChange={updateExpense}
                  required
                />
              </label>
              <label>
                {copy.quantity} <span aria-hidden="true">*</span>
                <input
                  name="quantity"
                  type="number"
                  min="0"
                  step="any"
                  value={expense.quantity}
                  onChange={updateExpense}
                  required
                />
              </label>
              <label>
                {copy.unit} <span aria-hidden="true">*</span>
                <select name="unit" value={expense.unit} onChange={updateExpense} required>
                  <option value="kg">{copy.kilogram}</option>
                  <option value="litre">{copy.litre}</option>
                  <option value="number">{copy.number}</option>
                  <option value="other">{copy.other}</option>
                </select>
              </label>
              <label>
                {copy.amount} <span aria-hidden="true">*</span>
                <input
                  name="amount"
                  type="number"
                  min="0"
                  step="any"
                  value={expense.amount}
                  onChange={updateExpense}
                  required
                />
              </label>
              <label className="milk-notes-field">
                {copy.notes}
                <textarea
                  name="notes"
                  rows="2"
                  maxLength="500"
                  value={expense.notes}
                  onChange={updateExpense}
                />
              </label>
            </div>
            <div className="milk-form-actions">
              <button className="primary-button" type="submit" disabled={isSaving}>
                {isSaving
                  ? copy.saving
                  : editingId
                    ? copy.updateExpense
                    : copy.saveExpense}
              </button>
              <button
                className="secondary-button"
                type="button"
                onClick={() => setIsFormOpen(false)}
              >
                {copy.cancel}
              </button>
            </div>
          </form>
        )}

        <section className="milk-history-section" aria-labelledby="cow-expense-history-title">
          <div className="milk-section-heading">
            <div>
              <h3 id="cow-expense-history-title">{copy.history}</h3>
              <p>{copy.historyDescription}</p>
            </div>
            <strong className="milk-range-total">
              {copy.rangeTotal}:{" "}
              {summaryLoading || !summary
                ? "—"
                : formatMilkCurrency(summary.rangeTotal, language)}
            </strong>
          </div>
          <div className="milk-filter-bar cow-expense-filter-bar">
            <label>
              {copy.dateFilter}
              <select value={preset} onChange={changePreset}>
                <option value="today">{copy.today}</option>
                <option value="week">{copy.thisWeek}</option>
                <option value="month">{copy.thisMonth}</option>
                <option value="custom">{copy.customRange}</option>
              </select>
            </label>
            {preset === "custom" && (
              <>
                <label>
                  {copy.from}
                  <input
                    type="date"
                    value={customFrom}
                    onChange={(event) => setCustomFrom(event.target.value)}
                    required
                  />
                </label>
                <label>
                  {copy.to}
                  <input
                    type="date"
                    value={customTo}
                    onChange={(event) => setCustomTo(event.target.value)}
                    required
                  />
                </label>
              </>
            )}
            <label className="cow-expense-search">
              {copy.search}
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={copy.searchPlaceholder}
              />
            </label>
          </div>
          {historyError && (
            <div className="form-alert" role="alert">
              {historyError}
              {!isFormOpen && (
                <button className="text-button" type="button" onClick={loadRecords}>
                  {copy.retry}
                </button>
              )}
            </div>
          )}
          {loading ? (
            <div className="state-panel" role="status">{copy.loadingRecords}</div>
          ) : historyError && records.length === 0 ? null : records.length === 0 ? (
            <div className="state-panel">{copy.noRecords}</div>
          ) : (
            <div className="cow-expense-list">
              {records.map((record) => (
                <article className="cow-expense-record" key={record.id}>
                  <strong className="cow-expense-record-date">
                    {formatMilkDate(record.date)}
                  </strong>
                  <dl>
                    <div><dt>{copy.name}</dt><dd>{record.name}</dd></div>
                    {record.cowIdentifier && (
                      <div>
                        <dt>{copy.cowReference}</dt>
                        <dd>{record.cowIdentifier} · {copy.automaticExpense}</dd>
                      </div>
                    )}
                    <div>
                      <dt>{copy.quantity}</dt>
                      <dd>{record.quantity} {copy[record.unit] ?? record.unit}</dd>
                    </div>
                    <div><dt>{copy.amount}</dt><dd>{formatMilkCurrency(record.amount, language)}</dd></div>
                    {record.notes && (
                      <div className="cow-expense-record-notes">
                        <dt>{copy.notes}</dt><dd>{record.notes}</dd>
                      </div>
                    )}
                  </dl>
                  {record.cowId || record.cowIdentifier ? (
                    <div className="record-actions">
                      <button
                        className="danger-button"
                        type="button"
                        disabled={isDeleting}
                        onClick={() => handleDelete(record)}
                      >
                        {copy.delete}
                      </button>
                    </div>
                  ) : (
                    <div className="record-actions">
                      <button
                        className="secondary-button"
                        type="button"
                        onClick={() => startEditExpense(record)}
                      >
                        {copy.edit}
                      </button>
                      <button
                        className="danger-button"
                        type="button"
                        disabled={isDeleting}
                        onClick={() => handleDelete(record)}
                      >
                        {copy.delete}
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </section>
    </PageLayout>
  );
}
