import assert from "node:assert/strict";
import test from "node:test";
import { validateCowInput } from "./cowValidation.js";

const baseCow = {
  name: "Daisy",
  breed: "Holstein",
  ageAtRegistration: "2",
  ownershipType: "Purchased",
  purchasePrice: "1200",
  purchaseDate: "2026-12-01",
  previousCalfCount: "0",
};

test("requires a purchase price and date for purchased cows", () => {
  const result = validateCowInput(baseCow);
  assert.equal(result.purchasePrice, 1200);
  assert.equal(result.purchaseDate.toISOString(), "2026-12-01T00:00:00.000Z");
  assert.throws(
    () => validateCowInput({ ...baseCow, purchaseDate: "" }),
    /Purchase date is required/,
  );
  assert.throws(
    () => validateCowInput({ ...baseCow, purchaseDate: "not-a-date" }),
    /Purchase date must be a valid date/,
  );
  assert.throws(
    () => validateCowInput({ ...baseCow, purchaseDate: "2026-02-30" }),
    /Purchase date must be a valid date/,
  );
  assert.throws(
    () => validateCowInput({ ...baseCow, purchasePrice: "" }),
    /Purchase price is required/,
  );
});

test("does not include a purchase price or date for own-born cows", () => {
  const result = validateCowInput({
    ...baseCow,
    ownershipType: "Own Born",
    purchasePrice: "1200",
    purchaseDate: "2026-12-01",
  });
  assert.equal(result.purchasePrice, null);
  assert.equal(result.purchaseDate, null);
});
