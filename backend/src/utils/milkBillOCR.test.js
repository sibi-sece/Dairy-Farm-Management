import assert from "node:assert/strict";
import test from "node:test";
import { parseMilkBillLines } from "./milkBillOCR.js";
import { hasSupportedMilkBillSignature } from "./milkBillImageValidation.js";

test("extracts labelled and ordered rows across dates and sessions", () => {
  const records = parseMilkBillLines([
    {
      text: "2026-12-13 Morning 8.5 4.2 8.6 41.18 350.03",
      confidence: 92,
    },
    {
      text: "14/12/2026 Evening Litres 5 Fat 3.5 SNF 8 Rate/L 40 Total 200",
      confidence: 88,
    },
  ]);

  assert.deepEqual(
    records.map(
      ({ date, session, litres, fat, snf, ratePerLitre, printedTotalAmount }) => ({
        date,
        session,
        litres,
        fat,
        snf,
        ratePerLitre,
        printedTotalAmount,
      }),
    ),
    [
      {
        date: "2026-12-13",
        session: "Morning",
        litres: 8.5,
        fat: 4.2,
        snf: 8.6,
        ratePerLitre: 41.18,
        printedTotalAmount: 350.03,
      },
      {
        date: "2026-12-14",
        session: "Evening",
        litres: 5,
        fat: 3.5,
        snf: 8,
        ratePerLitre: 40,
        printedTotalAmount: 200,
      },
    ],
  );
});

test("leaves unlabelled ambiguous numbers missing and flags missing session", () => {
  const [record] = parseMilkBillLines([
    { text: "2026-12-13 8.5 4.2 8.6 41 350 17", confidence: 90 },
  ]);

  assert.equal(record.session, "");
  assert.equal(record.litres, null);
  assert.equal(record.fat, null);
  assert.ok(record.uncertainFields.includes("session"));
  assert.ok(record.uncertainFields.includes("litres"));
});

test("keeps a likely row with a missing date visible for manual correction", () => {
  const [record] = parseMilkBillLines([
    { text: "Morning 8.5 4.2 8.6 41 350", confidence: 90 },
  ]);

  assert.equal(record.date, "");
  assert.equal(record.session, "Morning");
  assert.ok(record.uncertainFields.includes("date"));
});

test("marks low confidence values uncertain without claiming OCR certainty", () => {
  const [record] = parseMilkBillLines(
    [{ text: "2026-12-13 Morning 8.5 4.2 8.6 41 348.5", confidence: 40 }],
    40,
  );

  assert.equal(record.litres, 8.5);
  assert.ok(record.uncertainFields.includes("litres"));
  assert.ok(record.uncertainFields.includes("printedTotalAmount"));
});

test("validates JPEG, PNG and WebP signatures against their declared media type", () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const webp = Buffer.from("RIFF0000WEBP", "ascii");

  assert.equal(hasSupportedMilkBillSignature(jpeg, "image/jpeg"), true);
  assert.equal(hasSupportedMilkBillSignature(png, "image/png"), true);
  assert.equal(hasSupportedMilkBillSignature(webp, "image/webp"), true);
  assert.equal(hasSupportedMilkBillSignature(webp, "image/jpeg"), false);
  assert.equal(hasSupportedMilkBillSignature(Buffer.from("not an image"), "image/png"), false);
});
