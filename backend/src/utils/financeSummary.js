export function calculateFinanceSummary({
  cowIncome,
  cowExpenses,
  goatIncome,
  goatExpenses,
}) {
  const cowProfitLoss = cowIncome.total - cowExpenses.total;
  const goatProfitLoss = goatIncome.total - goatExpenses.total;
  const totalIncome = cowIncome.total + goatIncome.total;
  const totalExpenses = cowExpenses.total + goatExpenses.total;

  return {
    hasData:
      cowIncome.count + cowExpenses.count + goatIncome.count + goatExpenses.count > 0,
    cow: {
      income: cowIncome.total,
      expenses: cowExpenses.total,
      profitLoss: cowProfitLoss,
    },
    goat: {
      income: goatIncome.total,
      expenses: goatExpenses.total,
      profitLoss: goatProfitLoss,
    },
    overall: {
      income: totalIncome,
      expenses: totalExpenses,
      profitLoss: totalIncome - totalExpenses,
    },
  };
}
