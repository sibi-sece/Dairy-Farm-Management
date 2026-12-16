import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateMilkTotal,
  parseMilkDate,
  validateMilkInput,
} from "./milkValidation.js";

const validRecord = {
  date: "2026-12-13",
  session: "Morning",
  litres: 8.5,
  fat: 4.2,
  snf: 8.6,
  ratePerLitre: 41.18,
};

test("validates milk entries and normalizes date to UTC midnight", () => {
  const result = validateMilkInput(validRecord);
  assert.equal(result.date.toISOString(), "2026-12-13T00:00:00.000Z");
  assert.equal(result.litres, 8.5);
  assert.equal(result.totalAmount, 350.03);
  assert.equal(result.notes, "");
});

test("calculates totals with decimal-safe paise rounding and ignores client totals", () => {
  assert.equal(calculateMilkTotal(0.1, 0.2), 0.02);
  assert.equal(calculateMilkTotal(0.3, 0.15), 0.05);
  assert.equal(
    validateMilkInput({ ...validRecord, totalAmount: 999999 }).totalAmount,
    350.03,
  );
});

test("preserves legacy totals when editing records without a saved rate", () => {
  const result = validateMilkInput(
    { ...validRecord, ratePerLitre: null, totalAmount: 1 },
    { allowLegacyRate: true, legacyTotalAmount: 350 },
  );
  assert.equal(result.ratePerLitre, null);
  assert.equal(result.totalAmount, 350);
  assert.throws(
    () => validateMilkInput({ ...validRecord, ratePerLitre: undefined }),
    /Rate per litre is required/,
  );
});

test("rejects invalid calendar dates and dates outside the required format", () => {
  assert.throws(() => parseMilkDate("2026-02-30"), /valid date/);
  assert.throws(() => parseMilkDate("13-12-2026"), /YYYY-MM-DD/);
});

test("rejects invalid quantities, percentages, amount, and session", () => {
  for (const [field, value] of [
    ["litres", 0],
    ["litres", -1],
    ["fat", -0.1],
    ["snf", Number.NaN],
    ["ratePerLitre", -1],
    ["ratePerLitre", Infinity],
    ["session", "Night"],
  ]) {
    assert.throws(
      () => validateMilkInput({ ...validRecord, [field]: value }),
      `${field}=${value} must be rejected`,
    );
  }
});
