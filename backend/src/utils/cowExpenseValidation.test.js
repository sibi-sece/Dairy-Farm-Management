import assert from "node:assert/strict";
import test from "node:test";
import {
  getCowExpenseDateKey,
  isValidCowExpenseId,
  parseCowExpenseDate,
  validateCowExpenseInput,
} from "./cowExpenseValidation.js";

const validExpense = {
  date: "2026-12-13",
  name: "Green Fodder",
  quantity: 50,
  unit: "kg",
  amount: 500,
};

test("validates and normalizes cow expense fields and UTC calendar date", () => {
  const result = validateCowExpenseInput(validExpense);
  assert.equal(result.date.toISOString(), "2026-12-13T00:00:00.000Z");
  assert.equal(result.name, "Green Fodder");
  assert.equal(result.notes, "");
});

test("accepts zero amount and each supported unit", () => {
  for (const unit of ["kg", "litre", "number", "other"]) {
    assert.equal(
      validateCowExpenseInput({ ...validExpense, unit, amount: 0 }).unit,
      unit,
    );
  }
});

test("rejects invalid date, name, quantity, amount, unit, and notes", () => {
  for (const patch of [
    { date: "2026-02-30" },
    { date: "13-12-2026" },
    { name: " " },
    { name: "x".repeat(101) },
    { quantity: 0 },
    { quantity: -1 },
    { quantity: Infinity },
    { amount: -1 },
    { amount: "NaN" },
    { unit: "bag" },
    { notes: 42 },
    { notes: "x".repeat(501) },
  ]) {
    assert.throws(() => validateCowExpenseInput({ ...validExpense, ...patch }));
  }
});

test("rejects non-object payloads and invalid identifiers", () => {
  assert.throws(() => validateCowExpenseInput(null));
  assert.throws(() => parseCowExpenseDate("2026-00-01"));
  assert.equal(isValidCowExpenseId("not-an-object-id"), false);
  assert.equal(isValidCowExpenseId("abcdefghijkl"), false);
  assert.equal(isValidCowExpenseId("507f1f77bcf86cd799439011"), true);
});

test("uses the Asia/Kolkata calendar day for current date keys", () => {
  assert.equal(
    getCowExpenseDateKey(new Date("2026-12-13T19:00:00.000Z")),
    "2026-12-14",
  );
});
