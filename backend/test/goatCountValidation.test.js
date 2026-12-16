import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateGoatCountChange,
  validateGoatUpdateInput,
  validateNonNegativeWholeNumber,
  validatePositiveWholeNumber,
} from "../src/utils/goatCountValidation.js";

test("accepts positive whole numbers and trims notes", () => {
  assert.equal(validatePositiveWholeNumber("5", "Goat count"), 5);
  assert.deepEqual(
    validateGoatUpdateInput(
      { count: "5", notes: "  Purchased goats  ", operationId: "add-1" },
      "change",
    ),
    { notes: "Purchased goats", operationId: "add-1", count: 5 },
  );
});

test("rejects empty, negative, decimal, and non-numeric values", () => {
  for (const value of ["", " ", -1, 1.5, "abc", null]) {
    assert.throws(
      () => validatePositiveWholeNumber(value, "Goat count"),
      /positive whole number/,
    );
  }
});

test("allows manual edit to zero but rejects negative or decimal counts", () => {
  assert.equal(validateNonNegativeWholeNumber("0", "Goat count"), 0);
  assert.throws(
    () => validateNonNegativeWholeNumber("-1", "Goat count"),
    /non-negative whole number/,
  );
  assert.throws(
    () => validateNonNegativeWholeNumber("2.5", "Goat count"),
    /non-negative whole number/,
  );
});

test("requires an operation identifier", () => {
  assert.throws(
    () => validateGoatUpdateInput({ count: 2 }, "change"),
    /operation identifier/,
  );
});

test("calculates add, decrease, and manual edit changes", () => {
  assert.deepEqual(calculateGoatCountChange(0, 5, "Add"), {
    previousCount: 0,
    newCount: 5,
    difference: 5,
  });
  assert.deepEqual(calculateGoatCountChange(5, 2, "Decrease"), {
    previousCount: 5,
    newCount: 3,
    difference: -2,
  });
  assert.deepEqual(calculateGoatCountChange(3, 8, "Manual Edit"), {
    previousCount: 3,
    newCount: 8,
    difference: 5,
  });
});

test("prevents decreasing a count below zero", () => {
  assert.throws(
    () => calculateGoatCountChange(1, 2, "Decrease"),
    /cannot become negative/,
  );
});
