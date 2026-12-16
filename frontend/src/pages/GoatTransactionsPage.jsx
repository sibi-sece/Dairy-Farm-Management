import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NavLink } from "react-router-dom";
import PageLayout from "../components/PageLayout.jsx";
import { useLanguage } from "../context/language-context.js";
import { goatCountApi, goatFinanceApi } from "../services/api.js";
import { getCowExpenseDateRange } from "../utils/cowExpense.js";
import {
  formatMilkCurrency,
  formatMilkDate,
  getIndiaDateKey,
} from "../utils/milk.js";

const EMPTY_TRANSACTION = {
  date: "",
  category: "",
  description: "",
  name: "",
  quantity: "",
  quantitySold: "",
  unit: "",
  amount: "",
  notes: "",
};

function createRequestId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function getValues(record) {
  return {
    ...EMPTY_TRANSACTION,
    date: String(record.date).slice(0, 10),
    category: record.category ?? "",
    description: record.description ?? "",
    name: record.name ?? "",
    quantity: record.quantity === undefined ? "" : String(record.quantity),
    quantitySold:
      record.quantitySold === undefined ? "" : String(record.quantitySold),
    unit: record.unit ?? "",
    amount: String(record.amount),
    notes: record.notes ?? "",
    requestId: record.requestId ?? "",
  };
}

function getPayload(values, type) {
  const payload = {
    date: values.date,
    quantity: values.quantity === "" ? undefined : Number(values.quantity),
    unit: values.unit || undefined,
    amount: Number(values.amount),
    notes: values.notes,
  };
  if (type === "income") {
    payload.category = values.category;
    payload.description = values.description;
    if (values.category === "Goat Sale" || values.category === "Kid Sale") {
      payload.quantitySold = Number(values.quantitySold);
      payload.requestId = values.requestId;
    }
  } else {
    payload.name = values.name;
  }
  return payload;
}

export default function GoatTransactionsPage({ type }) {
  const { language, t } = useLanguage();
  const copy = t.goatFinance;
  const isIncome = type === "income";
  const today = getIndiaDateKey();
  const [records, setRecords] = useState([]);
  const [goatInventory, setGoatInventory] = useState(null);
  const [loading, setLoading] = useState(true);
  const [historyError, setHistoryError] = useState("");
  const [formError, setFormError] = useState("");
  const [success, setSuccess] = useState("");
  const [preset, setPreset] = useState("month");
  const [customFrom, setCustomFrom] = useState(today);
  const [customTo, setCustomTo] = useState(today);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [transaction, setTransaction] = useState({
    ...EMPTY_TRANSACTION,
    date: today,
  });
  const [saving, setSaving] = useState(false);
  const requestId = useRef(0);
  const range = useMemo(
    () => getCowExpenseDateRange(preset, customFrom, customTo, today),
    [customFrom, customTo, preset, today],
  );
  const validRange = Boolean(range.from && range.to && range.from <= range.to);

  const loadRecords = useCallback(async () => {
    const currentRequestId = ++requestId.current;
    setHistoryError("");
    if (!validRange) {
      setRecords([]);
      setHistoryError(copy.invalidRange);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const [result, inventory] = await Promise.all([
        goatFinanceApi.list(type, range),
        isIncome ? goatCountApi.get() : Promise.resolve(null),
      ]);
      if (currentRequestId === requestId.current) {
        setRecords(result);
        if (inventory) {
          setGoatInventory(inventory);
        }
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
  }, [copy.invalidRange, isIncome, range, type, validRange]);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  const startNew = () => {
    setEditingId("");
    setTransaction({
      ...EMPTY_TRANSACTION,
      date: today,
      requestId: createRequestId(),
    });
    setFormError("");
    setSuccess("");
    setFormOpen(true);
  };

  const startEdit = (record) => {
    setEditingId(record.id);
    setTransaction({
      ...getValues(record),
      requestId: record.requestId ?? createRequestId(),
    });
    setFormError("");
    setSuccess("");
    setFormOpen(true);
  };

  const updateField = (event) => {
    const { name, value } = event.target;
    setTransaction((current) => ({ ...current, [name]: value }));
    setFormError("");
  };

  const getAvailableCount = (animalType) => {
    const currentCount =
      animalType === "adult"
        ? goatInventory?.adultGoatCount
        : goatInventory?.kidCount;
    const previousSale = records.find((record) => record.id === editingId);
    if (
      currentCount !== undefined &&
      previousSale?.inventoryAdjusted &&
      previousSale.inventoryType === animalType
    ) {
      return currentCount + previousSale.inventoryQuantity;
    }
    return currentCount;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const saleAnimalType =
      transaction.category === "Goat Sale"
        ? "adult"
        : transaction.category === "Kid Sale"
          ? "kid"
          : null;
    if (
      saleAnimalType &&
      (!Number.isInteger(Number(transaction.quantitySold)) ||
        Number(transaction.quantitySold) <= 0)
    ) {
      setFormError(copy.invalidSaleQuantity);
      return;
    }
    const availableCount = saleAnimalType
      ? getAvailableCount(saleAnimalType)
      : undefined;
    if (
      saleAnimalType &&
      availableCount !== undefined &&
      Number(transaction.quantitySold) > availableCount
    ) {
      setFormError(copy.exceedsStock.replace("{available}", String(availableCount)));
      return;
    }
    if (
      transaction.quantity !== "" &&
      (!Number.isFinite(Number(transaction.quantity)) ||
        Number(transaction.quantity) <= 0)
    ) {
      setFormError(copy.invalidQuantity);
      return;
    }
    if (!Number.isFinite(Number(transaction.amount)) || Number(transaction.amount) < 0) {
      setFormError(copy.invalidAmount);
      return;
    }
    if (
      editingId &&
      !window.confirm(isIncome ? copy.confirmUpdateIncome : copy.confirmUpdateExpense)
    ) {
      return;
    }
    if (!editingId && saleAnimalType && !window.confirm(copy.saleConfirmation)) {
      return;
    }

    setSaving(true);
    setFormError("");
    setSuccess("");
    try {
      const payload = getPayload(transaction, type);
      if (editingId) {
        await goatFinanceApi.update(type, editingId, payload);
        setSuccess(isIncome ? copy.incomeUpdated : copy.expenseUpdated);
      } else {
        await goatFinanceApi.create(type, payload);
        setSuccess(isIncome ? copy.incomeSaved : copy.expenseSaved);
      }
      setFormOpen(false);
      setEditingId("");
      await loadRecords();
    } catch (error) {
      setFormError(error.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (record) => {
    const isSale =
      record.category === "Goat Sale" || record.category === "Kid Sale";
    if (
      !window.confirm(
        isSale
          ? copy.confirmVoidSale
          : isIncome
            ? copy.confirmDeleteIncome
            : copy.confirmDeleteExpense,
      )
    ) {
      return;
    }
    setHistoryError("");
    setSuccess("");
    try {
      await goatFinanceApi.delete(type, record.id);
      setSuccess(isSale ? copy.saleVoided : isIncome ? copy.incomeDeleted : copy.expenseDeleted);
      await loadRecords();
    } catch (error) {
      setHistoryError(error.message);
    }
  };

  const title = isIncome ? copy.incomeTitle : copy.expenseTitle;
  const saleAnimalType =
    transaction.category === "Goat Sale"
      ? "adult"
      : transaction.category === "Kid Sale"
        ? "kid"
        : null;
  const availableCount = saleAnimalType
    ? getAvailableCount(saleAnimalType)
    : undefined;
  const saleQuantity = Number(transaction.quantitySold);
  const estimatedRemaining =
    saleAnimalType &&
    transaction.quantitySold !== "" &&
    Number.isInteger(saleQuantity) &&
    availableCount !== undefined
      ? availableCount - saleQuantity
      : null;

  return (
    <PageLayout title={t.pages.finance}>
      <section className="goat-finance-page" aria-labelledby="goat-finance-title">
        <div className="milk-page-heading">
          <div>
            <p className="milk-eyebrow">{copy.goatFinancePath}</p>
            <h2 id="goat-finance-title">{title}</h2>
          </div>
          <button className="primary-button" type="button" onClick={startNew}>
            {isIncome ? copy.addIncome : copy.addExpense}
          </button>
        </div>

        <nav className="cow-finance-tabs" aria-label={copy.goatNavigation}>
          <NavLink end to="/finance">{t.financePage.dashboardTitle}</NavLink>
          <NavLink to="/finance/goat/income">{copy.incomeTab}</NavLink>
          <NavLink to="/finance/goat/expenses">{copy.expenseTab}</NavLink>
        </nav>

        {success && <div className="form-success" role="status">{success}</div>}

        {formOpen && (
          <form className="milk-entry-form goat-transaction-form" onSubmit={handleSubmit}>
            <h3>
              {editingId
                ? isIncome
                  ? copy.editIncome
                  : copy.editExpense
                : isIncome
                  ? copy.addIncome
                  : copy.addExpense}
            </h3>
            {formError && <div className="form-alert" role="alert">{formError}</div>}
            <div className="milk-form-grid">
              <label>
                <span className="goat-field-title">
                  {copy.date} <span aria-hidden="true">*</span>
                </span>
                <input
                  name="date"
                  type="date"
                  value={transaction.date}
                  onChange={updateField}
                  required
                />
                <small>{copy.dateFormat}</small>
              </label>
              <label>
                <span className="goat-field-title">
                  {isIncome ? copy.category : copy.name}
                  <span aria-hidden="true">*</span>
                </span>
                {isIncome ? (
                  <select
                    name="category"
                    value={transaction.category}
                    onChange={updateField}
                    required
                  >
                    <option value="">{copy.selectCategory}</option>
                    {transaction.category &&
                      !["Goat Sale", "Kid Sale", "Manure Sale", "Other Income"].includes(transaction.category) && (
                        <option value={transaction.category}>{transaction.category}</option>
                      )}
                    <option value="Goat Sale">{copy.goatSale}</option>
                    <option value="Kid Sale">{copy.kidSale}</option>
                    <option value="Manure Sale">{copy.manureSale}</option>
                    <option value="Other Income">{copy.otherIncome}</option>
                  </select>
                ) : (
                  <>
                    <input
                      name="name"
                      type="text"
                      maxLength="100"
                      list="goat-expense-names"
                      value={transaction.name}
                      onChange={updateField}
                      required
                    />
                    <datalist id="goat-expense-names">
                      {copy.expenseNames.map((value) => (
                        <option key={value} value={value} />
                      ))}
                    </datalist>
                  </>
                )}
              </label>
              {isIncome && (
                <label>
                  <span className="goat-field-title">{copy.description}</span>
                  <input
                    name="description"
                    type="text"
                    maxLength="200"
                    value={transaction.description}
                    onChange={updateField}
                  />
                </label>
              )}
              {saleAnimalType && (
                <>
                  <div className="goat-sale-stock" role="status">
                    <strong>
                      {saleAnimalType === "adult" ? copy.availableAdults : copy.availableKids}
                    </strong>
                    <span>{availableCount ?? copy.loadingRecords}</span>
                  </div>
                  <label>
                    <span className="goat-field-title">
                      {copy.quantitySold} <span aria-hidden="true">*</span>
                    </span>
                    <input
                      name="quantitySold"
                      type="number"
                      min="1"
                      step="1"
                      value={transaction.quantitySold}
                      onChange={updateField}
                      required
                    />
                  </label>
                  {estimatedRemaining !== null && (
                    <div className={estimatedRemaining < 0 ? "form-alert" : "goat-sale-estimate"} role={estimatedRemaining < 0 ? "alert" : "status"}>
                      {estimatedRemaining < 0
                        ? copy.exceedsStock.replace("{available}", String(availableCount))
                        : `${copy.estimatedRemaining}: ${estimatedRemaining}`}
                    </div>
                  )}
                </>
              )}
              {(!isIncome || !saleAnimalType) && (
                <>
                  <label>
                    <span className="goat-field-title">{copy.quantity}</span>
                    <input
                      name="quantity"
                      type="number"
                      min="0"
                      step="any"
                      value={transaction.quantity}
                      onChange={updateField}
                    />
                  </label>
                  <label>
                    <span className="goat-field-title">{copy.unit}</span>
                    <select name="unit" value={transaction.unit} onChange={updateField}>
                      <option value="">{copy.selectUnit}</option>
                      <option value="kg">{copy.kilogram}</option>
                      <option value="litre">{copy.litre}</option>
                      <option value="number">{copy.number}</option>
                      <option value="other">{copy.other}</option>
                    </select>
                  </label>
                </>
              )}
              <label>
                <span className="goat-field-title">
                  {copy.amount} <span aria-hidden="true">*</span>
                </span>
                <input
                  name="amount"
                  type="number"
                  min="0"
                  step="any"
                  value={transaction.amount}
                  onChange={updateField}
                  required
                />
              </label>
              <label className="milk-notes-field">
                <span className="goat-field-title">{copy.notes}</span>
                <textarea
                  name="notes"
                  rows="2"
                  maxLength="500"
                  value={transaction.notes}
                  onChange={updateField}
                />
              </label>
            </div>
            <div className="milk-form-actions">
              <button className="primary-button" type="submit" disabled={saving}>
                {saving
                  ? copy.saving
                  : editingId
                    ? copy.update
                    : copy.save}
              </button>
              <button
                className="secondary-button"
                type="button"
                onClick={() => setFormOpen(false)}
                disabled={saving}
              >
                {copy.cancel}
              </button>
            </div>
          </form>
        )}

        <section className="milk-history-section" aria-labelledby="goat-history-title">
          <div className="milk-section-heading">
            <div>
              <h3 id="goat-history-title">{isIncome ? copy.incomeHistory : copy.expenseHistory}</h3>
              <p>{copy.newestFirst}</p>
            </div>
          </div>
          <div className="milk-filter-bar">
            <label>
              {copy.dateFilter}
              <select value={preset} onChange={(event) => setPreset(event.target.value)}>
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
          </div>
          {historyError && (
            <div className="form-alert" role="alert">
              {historyError}
              <button className="text-button" type="button" onClick={loadRecords}>
                {copy.retry}
              </button>
            </div>
          )}
          {loading ? (
            <div className="state-panel" role="status">{copy.loadingRecords}</div>
          ) : historyError && records.length === 0 ? null : records.length === 0 ? (
            <div className="state-panel">
              {isIncome ? copy.noIncome : copy.noExpenses}
            </div>
          ) : (
            <div className="cow-expense-list">
              {records.map((record) => (
                <article
                  className={`cow-expense-record goat-transaction-record${record.voidedAt ? " is-voided" : ""}`}
                  key={record.id}
                >
                  <strong className="cow-expense-record-date">
                    {formatMilkDate(record.date)}
                  </strong>
                  <dl>
                    <div>
                      <dt>{isIncome ? copy.category : copy.name}</dt>
                      <dd>{isIncome ? record.category : record.name}</dd>
                    </div>
                    {isIncome && record.description && (
                      <div><dt>{copy.description}</dt><dd>{record.description}</dd></div>
                    )}
                    {record.quantity !== undefined && (
                      <div>
                        <dt>{copy.quantity}</dt>
                        <dd>
                          {record.quantity}
                          {record.unit ? ` ${copy[record.unit] ?? record.unit}` : ""}
                        </dd>
                      </div>
                    )}
                    <div>
                      <dt>{copy.amount}</dt>
                      <dd>{formatMilkCurrency(record.amount, language)}</dd>
                    </div>
                    {record.quantitySold !== undefined && (
                      <div><dt>{copy.quantitySold}</dt><dd>{record.quantitySold}</dd></div>
                    )}
                    {record.voidedAt && (
                      <div><dt>{copy.status}</dt><dd>{copy.voided}</dd></div>
                    )}
                    {record.notes && (
                      <div className="cow-expense-record-notes">
                        <dt>{copy.notes}</dt><dd>{record.notes}</dd>
                      </div>
                    )}
                  </dl>
                  {!record.voidedAt && (
                    <div className="record-actions">
                      <button className="secondary-button" type="button" onClick={() => startEdit(record)}>
                        {copy.edit}
                      </button>
                      <button className="danger-button" type="button" onClick={() => handleDelete(record)}>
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
