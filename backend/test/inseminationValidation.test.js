import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeColour,
  validateInseminationInput,
  validateSemenColourMappingInput,
} from "../src/utils/inseminationValidation.js";

const validRecord = {
  doctorName: "Dr. Kumar",
  tubeColour: "Unlisted Silver",
  breed: "User entered breed",
  inseminationDate: "2026-12-01",
  attemptNumber: 2,
};

test("allows a manually entered breed for an unmapped colour", () => {
  const record = validateInseminationInput(validRecord);

  assert.equal(record.doctorName, "Dr. Kumar");
  assert.equal(record.tubeColour, "Unlisted Silver");
  assert.equal(record.breed, "User entered breed");
  assert.equal(record.attemptNumber, 2);
});

test("rejects missing required fields, invalid dates, and invalid attempts", () => {
  assert.throws(
    () => validateInseminationInput({ ...validRecord, doctorName: " " }),
    /Doctor name is required/,
  );
  assert.throws(
    () => validateInseminationInput({ ...validRecord, breed: "" }),
    /Breed is required/,
  );
  assert.throws(
    () =>
      validateInseminationInput({
        ...validRecord,
        inseminationDate: "not-a-date",
      }),
    /valid date/,
  );
  assert.throws(
    () => validateInseminationInput({ ...validRecord, attemptNumber: 5 }),
    /Attempt number must be 1, 2, 3, or 4/,
  );
  assert.throws(
    () => validateInseminationInput({ ...validRecord, attemptNumber: true }),
    /Attempt number must be 1, 2, 3, or 4/,
  );
  assert.throws(() => validateInseminationInput(), /Doctor name is required/);
});

test("normalizes colour mappings for case-insensitive duplicate detection", () => {
  const first = validateSemenColourMappingInput({
    tubeColour: "  Blue  ",
    breed: "HF",
  });
  const equivalent = validateSemenColourMappingInput({
    tubeColour: "blue",
    breed: "Another breed",
  });

  assert.equal(first.colourKey, equivalent.colourKey);
  assert.equal(normalizeColour("  Dark   Blue "), "dark blue");
});

test("rejects a mapping without both a colour and a breed", () => {
  assert.throws(
    () => validateSemenColourMappingInput({ tubeColour: "Blue" }),
    /Breed is required/,
  );
  assert.throws(
    () => validateSemenColourMappingInput({ breed: "HF" }),
    /Semen tube colour is required/,
  );
});
