import assert from "node:assert/strict";
import test from "node:test";
import { calculateFinanceSummary } from "./financeSummary.js";

test("calculates independent cow, goat, and overall totals", () => {
  assert.deepEqual(
    calculateFinanceSummary({
      cowIncome: { total: 1000, count: 2 },
      cowExpenses: { total: 300, count: 1 },
      goatIncome: { total: 500, count: 2 },
      goatExpenses: { total: 200, count: 1 },
    }),
    {
      hasData: true,
      cow: { income: 1000, expenses: 300, profitLoss: 700 },
      goat: { income: 500, expenses: 200, profitLoss: 300 },
      overall: { income: 1500, expenses: 500, profitLoss: 1000 },
    },
  );
});

test("reports financial data when stored transactions have zero amounts", () => {
  const summary = calculateFinanceSummary({
    cowIncome: { total: 0, count: 0 },
    cowExpenses: { total: 0, count: 0 },
    goatIncome: { total: 0, count: 1 },
    goatExpenses: { total: 0, count: 0 },
  });
  assert.equal(summary.hasData, true);
  assert.equal(summary.overall.profitLoss, 0);
});
