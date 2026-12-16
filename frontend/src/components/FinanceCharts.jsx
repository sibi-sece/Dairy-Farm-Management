import { formatMilkCurrency } from "../utils/milk.js";

function getMonthLabel(value, language) {
  return new Intl.DateTimeFormat(language === "ta" ? "ta-IN" : "en-IN", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  }).format(new Date(`${value}-01T00:00:00.000Z`));
}

function FinanceChart({ title, data, series, language, mode = "grouped" }) {
  const maximum = Math.max(
    1,
    ...data.flatMap((row) =>
      series.map((item) => Math.abs(row[item.key] ?? 0)),
    ),
  );

  return (
    <article className="finance-chart-card">
      <h3>{title}</h3>
      <div className="finance-chart-legend">
        {series.map((item) => (
          <span key={item.key}>
            <i className={`finance-chart-dot ${item.color}`} aria-hidden="true" />
            {item.label}
          </span>
        ))}
      </div>
      {data.length === 0 ? (
        <p className="finance-chart-empty">{title}</p>
      ) : (
        <div className="finance-chart-rows">
          {data.map((row) => (
            <div className="finance-chart-row" key={row.month}>
              <strong className="finance-chart-month">
                {getMonthLabel(row.month, language)}
              </strong>
              <div className="finance-chart-values">
                {series.map((item) => {
                  const value = row[item.key] ?? 0;
                  const width = `${Math.max((Math.abs(value) / maximum) * 100, value === 0 ? 0 : 1)}%`;
                  return (
                    <div className="finance-chart-value" key={item.key}>
                      <span className="finance-chart-value-label">
                        {formatMilkCurrency(value, language)}
                      </span>
                      <div
                        className={`finance-chart-track ${mode === "profit" && value < 0 ? "negative" : ""}`}
                        role="img"
                        aria-label={`${item.label}: ${formatMilkCurrency(value, language)}`}
                      >
                        <i
                          className={`finance-chart-bar ${item.color}`}
                          style={{ width }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </article>
  );
}

export default function FinanceCharts({ data, language, copy }) {
  return (
    <section className="finance-charts" aria-labelledby="finance-charts-title">
      <h2 id="finance-charts-title">{copy.charts}</h2>
      <div className="finance-chart-grid">
        <FinanceChart
          title={copy.incomeComparison}
          data={data}
          language={language}
          series={[
            { key: "cowIncome", label: copy.cow, color: "cow" },
            { key: "goatIncome", label: copy.goat, color: "goat" },
          ]}
        />
        <FinanceChart
          title={copy.expenseComparison}
          data={data}
          language={language}
          series={[
            { key: "cowExpenses", label: copy.cow, color: "cow" },
            { key: "goatExpenses", label: copy.goat, color: "goat" },
          ]}
        />
        <FinanceChart
          title={copy.monthlyIncomeExpenses}
          data={data}
          language={language}
          series={[
            { key: "totalIncome", label: copy.income, color: "income" },
            { key: "totalExpenses", label: copy.expenses, color: "expenses" },
          ]}
        />
        <FinanceChart
          title={copy.monthlyProfitLoss}
          data={data}
          language={language}
          mode="profit"
          series={[
            { key: "profitLoss", label: copy.profitLoss, color: "profit" },
          ]}
        />
      </div>
    </section>
  );
}
