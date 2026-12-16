import { useCallback, useEffect, useState } from "react";
import Icon from "../components/Icon.jsx";
import PageLayout from "../components/PageLayout.jsx";
import { useLanguage } from "../context/language-context.js";
import { goatCountApi } from "../services/api.js";
import { formatMilkDateTime } from "../utils/milk.js";

const COUNT_TYPES = [
  { key: "adult", field: "adultGoatCount" },
  { key: "kid", field: "kidCount" },
];

export default function GoatsPage() {
  const { language, t } = useLanguage();
  const copy = t.goatManagement;
  const [goatCount, setGoatCount] = useState(null);
  const [histories, setHistories] = useState({ adult: [], kid: [], legacy: [] });
  const [activeAction, setActiveAction] = useState(null);
  const [count, setCount] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [nextCount, adultHistory, kidHistory, legacyHistory] =
        await Promise.all([
          goatCountApi.get(),
          goatCountApi.inventoryHistory("adult"),
          goatCountApi.inventoryHistory("kid"),
          goatCountApi.history(),
        ]);
      setGoatCount(nextCount);
      setHistories({
        adult: adultHistory,
        kid: kidHistory,
        legacy: legacyHistory,
      });
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openAction = (animalType, action) => {
    const field = animalType === "adult" ? "adultGoatCount" : "kidCount";
    setActiveAction({ animalType, action });
    setCount(action === "edit" && goatCount ? String(goatCount[field]) : "");
    setNotes("");
    setError("");
    setSuccess("");
  };

  const closeAction = () => {
    setActiveAction(null);
    setCount("");
    setNotes("");
  };

  const validateInput = () => {
    if (count.trim() === "") {
      throw new Error(copy.required);
    }
    const number = Number(count);
    if (!Number.isInteger(number)) {
      throw new Error(copy.wholeNumber);
    }
    if (activeAction.action === "edit" ? number < 0 : number <= 0) {
      throw new Error(
        activeAction.action === "edit" ? copy.nonNegative : copy.positive,
      );
    }
    return number;
  };

  const handleAction = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    let number;
    try {
      number = validateInput();
    } catch (validationError) {
      setError(validationError.message);
      return;
    }

    const confirmMessage =
      activeAction.action === "add"
        ? copy.confirmAdd
        : activeAction.action === "decrease"
          ? copy.confirmDecrease
          : copy.confirmEdit;
    if (!window.confirm(confirmMessage)) {
      return;
    }

    setSaving(true);
    try {
      await goatCountApi.updateInventory(
        activeAction.animalType,
        activeAction.action,
        number,
        notes,
      );
      closeAction();
      await loadData();
      setSuccess(copy.success);
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  };

  const actionLabel = (actionType) =>
    ({
      Add: copy.add,
      Decrease: copy.decrease,
      "Manual Edit": copy.manualEdit,
      "Goat Sale": copy.goatSale,
      "Kid Sale": copy.kidSale,
      "Sale Reversal": copy.saleReversal,
      "Sale Edit": copy.saleEdit,
    })[actionType] ?? actionType;

  const renderHistory = (title, entries, historyId) => (
    <section className="goat-history" aria-labelledby={historyId}>
      <h2 id={historyId}>{title}</h2>
      {entries.length === 0 ? (
        <div className="state-panel">{copy.emptyHistory}</div>
      ) : (
        <div className="goat-history-list">
          {entries.map((entry) => (
            <article className="goat-history-entry" key={entry.id}>
              <div>
                <strong>{actionLabel(entry.actionType)}</strong>
                <time dateTime={entry.date ?? entry.createdAt}>
                  {formatMilkDateTime(entry.date ?? entry.createdAt, language)}
                </time>
              </div>
              <dl>
                <div><dt>{copy.previous}</dt><dd>{entry.previousCount}</dd></div>
                <div><dt>{copy.newCount}</dt><dd>{entry.newCount}</dd></div>
                <div>
                  <dt>{copy.difference}</dt>
                  <dd className={entry.difference >= 0 ? "difference-positive" : "difference-negative"}>
                    {entry.difference >= 0 ? "+" : ""}{entry.difference}
                  </dd>
                </div>
                {entry.quantitySold !== undefined && entry.quantitySold !== null && (
                  <div><dt>{copy.quantitySold}</dt><dd>{entry.quantitySold}</dd></div>
                )}
              </dl>
              {entry.saleId && <p>{copy.saleReference}: {entry.saleId}</p>}
              {entry.notes && <p>{entry.notes}</p>}
            </article>
          ))}
        </div>
      )}
    </section>
  );

  return (
    <PageLayout title={t.pages.goats}>
      {loading ? (
        <div className="state-panel" role="status">{copy.loading}</div>
      ) : (
        <>
          {error && <div className="form-alert" role="alert">{error}</div>}
          {success && <div className="form-success" role="status">{success}</div>}

          {goatCount?.legacyCountUnassigned && (
            <div className="form-alert" role="status">
              {copy.legacyCountNote} ({goatCount.currentCount})
            </div>
          )}

          <section className="goat-inventory-grid" aria-label={copy.inventory}>
            {COUNT_TYPES.map(({ key, field }) => (
              <article className="goat-count-card" key={key}>
                <div>
                  <p>{copy[`${key}Count`]}</p>
                  <strong>{goatCount?.[field] ?? 0}</strong>
                </div>
                <Icon name="goat" size={54} />
                <div className="goat-actions">
                  <button className="primary-button" type="button" onClick={() => openAction(key, "add")}>
                    {copy.addButton}
                  </button>
                  <button className="secondary-button" type="button" onClick={() => openAction(key, "decrease")}>
                    {copy.decreaseButton}
                  </button>
                  <button className="text-button" type="button" onClick={() => openAction(key, "edit")}>
                    {copy.editButton}
                  </button>
                </div>
              </article>
            ))}
            <article className="goat-count-card goat-total-card">
              <div>
                <p>{copy.totalCount}</p>
                <strong>{goatCount?.totalGoatCount ?? 0}</strong>
              </div>
              <Icon name="goat" size={54} />
            </article>
          </section>

          {activeAction && (
            <form className="goat-update-form" onSubmit={handleAction}>
              <h2>
                {copy[`${activeAction.animalType}Count`]} —{" "}
                {activeAction.action === "add"
                  ? copy.addButton
                  : activeAction.action === "decrease"
                    ? copy.decreaseButton
                    : copy.editButton}
              </h2>
              <label>
                {activeAction.action === "edit" ? copy.newCount : copy.enterCount}
                <input
                  type="number"
                  min={activeAction.action === "edit" ? "0" : "1"}
                  step="1"
                  value={count}
                  onChange={(event) => setCount(event.target.value)}
                  disabled={saving}
                />
              </label>
              <label>
                {copy.notes}
                <textarea
                  value={notes}
                  maxLength={500}
                  onChange={(event) => setNotes(event.target.value)}
                  disabled={saving}
                />
              </label>
              <div className="relationship-form-actions">
                <button className="primary-button" type="submit" disabled={saving}>
                  {saving ? copy.saving : copy.save}
                </button>
                <button className="secondary-button" type="button" onClick={closeAction} disabled={saving}>
                  {copy.cancel}
                </button>
              </div>
            </form>
          )}

          {renderHistory(copy.adultHistory, histories.adult, "adult-goat-history")}
          {renderHistory(copy.kidHistory, histories.kid, "kid-inventory-history")}
          {histories.legacy.length > 0 &&
            renderHistory(copy.legacyHistory, histories.legacy, "legacy-goat-history")}
        </>
      )}
    </PageLayout>
  );
}
