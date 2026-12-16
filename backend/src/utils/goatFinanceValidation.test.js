import assert from "node:assert/strict";
import test from "node:test";
import {
  getGoatFinanceDateRange,
  isValidGoatFinanceId,
  parseGoatFinanceDate,
  validateGoatExpenseInput,
  validateGoatIncomeInput,
} from "./goatFinanceValidation.js";

const validIncome = {
  date: "2026-12-13",
  category: "Other Income",
  amount: 12500,
};

const validExpense = {
  date: "2026-12-13",
  name: "Goat Feed",
  amount: 500,
};

test("validates goat income with optional quantity, unit, description and notes", () => {
  const result = validateGoatIncomeInput(validIncome);
  assert.equal(result.date.toISOString(), "2026-12-13T00:00:00.000Z");
  assert.equal(result.category, "Other Income");
  assert.equal(result.amount, 12500);
  assert.equal(result.quantity, undefined);
  assert.equal(result.unit, undefined);
  assert.equal(result.description, "");
  assert.equal(result.notes, "");

  const detailed = validateGoatIncomeInput({
    ...validIncome,
    description: "Two goats",
    quantity: "2",
    unit: "number",
    notes: "  Sale recorded  ",
  });
  assert.equal(detailed.quantity, 2);
  assert.equal(detailed.unit, "number");
  assert.equal(detailed.notes, "Sale recorded");
});

test("requires positive whole quantities for goat and kid sales", () => {
  for (const [category, quantitySold] of [
    ["Goat Sale", 3],
    ["Kid Sale", "2"],
  ]) {
    assert.equal(
      validateGoatIncomeInput({
        ...validIncome,
        category,
        quantitySold,
        requestId: `request-${category}`,
      }).quantitySold,
      Number(quantitySold),
    );
  }

  for (const quantitySold of [0, -1, 1.5, "invalid", ""]) {
    assert.throws(() =>
      validateGoatIncomeInput({
        ...validIncome,
        category: "Goat Sale",
        quantitySold,
        requestId: "invalid-quantity",
      }),
    );
  }
  assert.throws(() =>
    validateGoatIncomeInput({
      ...validIncome,
      category: "Kid Sale",
      requestId: "missing-quantity",
    }),
  );
  assert.throws(() =>
    validateGoatIncomeInput({
      ...validIncome,
      category: "Goat Sale",
      quantitySold: 1,
    }),
  );
  assert.throws(() =>
    validateGoatIncomeInput({
      ...validIncome,
      category: "Other Income",
      quantitySold: 1,
    }),
  );
});

test("validates goat expenses with optional quantity and unit", () => {
  const result = validateGoatExpenseInput(validExpense);
  assert.equal(result.name, "Goat Feed");
  assert.equal(result.quantity, undefined);
  assert.equal(result.unit, undefined);

  assert.equal(
    validateGoatExpenseInput({
      ...validExpense,
      quantity: 20,
      unit: "kg",
    }).quantity,
    20,
  );
});

test("rejects invalid required values, dates, amounts, optional quantities and units", () => {
  for (const patch of [
    { date: "2026-02-30" },
    { date: "13-12-2026" },
    { category: " " },
    { amount: -1 },
    { amount: "NaN" },
    { amount: "" },
    { quantity: 0 },
    { quantity: -2 },
    { unit: "bag" },
    { description: 12 },
    { notes: "x".repeat(501) },
  ]) {
    assert.throws(() => validateGoatIncomeInput({ ...validIncome, ...patch }));
  }

  for (const patch of [
    { name: " " },
    { amount: -1 },
    { amount: "Infinity" },
    { quantity: 0 },
    { unit: "bag" },
  ]) {
    assert.throws(() => validateGoatExpenseInput({ ...validExpense, ...patch }));
  }
});

test("validates date ranges and MongoDB identifiers", () => {
  assert.equal(
    parseGoatFinanceDate("2026-12-13").toISOString(),
    "2026-12-13T00:00:00.000Z",
  );
  assert.throws(() => getGoatFinanceDateRange({ from: "2026-12-14", to: "2026-12-13" }));
  assert.throws(() => getGoatFinanceDateRange({ from: "2026-12-13" }));
  assert.equal(isValidGoatFinanceId("not-an-object-id"), false);
  assert.equal(isValidGoatFinanceId("abcdefghijkl"), false);
  assert.equal(isValidGoatFinanceId("507f1f77bcf86cd799439011"), true);
});
