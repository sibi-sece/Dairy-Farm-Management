import { Link } from "react-router-dom";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import FinanceCharts from "../components/FinanceCharts.jsx";
import PageLayout from "../components/PageLayout.jsx";
import { useLanguage } from "../context/language-context.js";
import { financeApi } from "../services/api.js";
import {
  formatMilkCurrency,
  getIndiaDateKey,
} from "../utils/milk.js";
import { getCowExpenseDateRange } from "../utils/cowExpense.js";

function SummaryCard({ label, value, language, featured = false }) {
  return (
    <article
      className={`milk-summary-card${featured ? " milk-summary-feature" : ""}`}
    >
      <span>{label}</span>
      <strong>{formatMilkCurrency(value, language)}</strong>
    </article>
  );
}

export default function FinancePage() {
  const { language, t } = useLanguage();
  const copy = t.financePage;
  const today = getIndiaDateKey();
  const [preset, setPreset] = useState("month");
  const [customFrom, setCustomFrom] = useState(today);
  const [customTo, setCustomTo] = useState(today);
  const [summary, setSummary] = useState(null);
  const [trends, setTrends] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestId = useRef(0);
  const range = useMemo(
    () => getCowExpenseDateRange(preset, customFrom, customTo, today),
    [customFrom, customTo, preset, today],
  );
  const validRange = Boolean(range.from && range.to && range.from <= range.to);

  const loadFinance = useCallback(async () => {
    const currentRequestId = ++requestId.current;
    setError("");
    if (!validRange) {
      setSummary(null);
      setTrends([]);
      setError(copy.invalidRange);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const filters = { from: range.from, to: range.to };
      const [nextSummary, nextTrends] = await Promise.all([
        financeApi.summary(filters),
        financeApi.trends(filters),
      ]);
      if (currentRequestId === requestId.current) {
        setSummary(nextSummary);
        setTrends(nextTrends.months);
      }
    } catch (loadError) {
      if (currentRequestId === requestId.current) {
        setSummary(null);
        setTrends([]);
        setError(loadError.message);
      }
    } finally {
      if (currentRequestId === requestId.current) {
        setLoading(false);
      }
    }
  }, [copy.invalidRange, range.from, range.to, validRange]);

  useEffect(() => {
    loadFinance();
  }, [loadFinance]);

  return (
    <PageLayout title={t.pages.finance}>
      <section className="farm-finance-page" aria-labelledby="farm-finance-title">
        <div className="milk-page-heading">
          <div>
            <p className="milk-eyebrow">{copy.dashboardEyebrow}</p>
            <h2 id="farm-finance-title">{copy.dashboardTitle}</h2>
          </div>
        </div>

        <div className="milk-filter-bar finance-date-filter">
          <label>
            {copy.dateFilter}
            <select
              value={preset}
              onChange={(event) => setPreset(event.target.value)}
            >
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

        {error && (
          <div className="form-alert" role="alert">
            {error}
            <button className="text-button" type="button" onClick={loadFinance}>
              {copy.retry}
            </button>
          </div>
        )}

        {loading ? (
          <div className="state-panel" role="status">{copy.loading}</div>
        ) : summary && !error ? (
          summary.hasData ? (
            <>
              <section className="farm-finance-summary" aria-label={copy.summary}>
                <div className="farm-finance-group">
                  <h3>{copy.cow}</h3>
                  <div className="farm-finance-cards">
                    <SummaryCard
                      label={copy.milkIncome}
                      value={summary.cow.income}
                      language={language}
                    />
                    <SummaryCard
                      label={copy.cowExpenses}
                      value={summary.cow.expenses}
                      language={language}
                    />
                    <SummaryCard
                      label={copy.profitLoss}
                      value={summary.cow.profitLoss}
                      language={language}
                      featured
                    />
                  </div>
                </div>
                <div className="farm-finance-group">
                  <h3>{copy.goat}</h3>
                  <div className="farm-finance-cards">
                    <SummaryCard
                      label={copy.goatIncome}
                      value={summary.goat.income}
                      language={language}
                    />
                    <SummaryCard
                      label={copy.goatExpenses}
                      value={summary.goat.expenses}
                      language={language}
                    />
                    <SummaryCard
                      label={copy.profitLoss}
                      value={summary.goat.profitLoss}
                      language={language}
                      featured
                    />
                  </div>
                </div>
                <div className="farm-finance-group farm-overall-group">
                  <h3>{copy.overall}</h3>
                  <div className="farm-finance-cards">
                    <SummaryCard
                      label={copy.totalIncome}
                      value={summary.overall.income}
                      language={language}
                    />
                    <SummaryCard
                      label={copy.totalExpenses}
                      value={summary.overall.expenses}
                      language={language}
                    />
                    <SummaryCard
                      label={copy.profitLoss}
                      value={summary.overall.profitLoss}
                      language={language}
                      featured
                    />
                  </div>
                </div>
              </section>
              <FinanceCharts data={trends} language={language} copy={copy} />
            </>
          ) : (
            <div className="state-panel">{copy.empty}</div>
          )
        ) : null}

        <section className="finance-sections" aria-labelledby="finance-sections-title">
          <h2 id="finance-sections-title">{copy.sections}</h2>
          <Link className="finance-section-card" to="/finance/cow">
            <span className="finance-section-icon" aria-hidden="true">🥛</span>
            <span>
              <strong>{t.cowFinance.income} &amp; {t.cowFinance.expenses}</strong>
              <small>{copy.cowDescription}</small>
            </span>
            <span className="card-arrow" aria-hidden="true">→</span>
          </Link>
          <Link className="finance-section-card" to="/finance/goat/income">
            <span className="finance-section-icon" aria-hidden="true">🐐</span>
            <span>
              <strong>{copy.goatIncome} &amp; {copy.goatExpenses}</strong>
              <small>{copy.goatDescription}</small>
            </span>
            <span className="card-arrow" aria-hidden="true">→</span>
          </Link>
        </section>
      </section>
    </PageLayout>
  );
}
