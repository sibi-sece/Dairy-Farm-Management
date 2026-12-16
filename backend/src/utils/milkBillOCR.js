import { createWorker } from "tesseract.js";

const DATE_PATTERN =
  /\b(?:\d{4}[./-]\d{1,2}[./-]\d{1,2}|\d{1,2}[./-]\d{1,2}[./-]\d{2,4})\b/;
const NUMBER_PATTERN = /\d+(?:[.,]\d+)?/g;
const NUMERIC_FIELDS = ["litres", "fat", "snf", "ratePerLitre"];
const MIN_CONFIDENCE = 65;

function normalizeDate(value) {
  const parts = value.split(/[./-]/).map(Number);
  let year;
  let month;
  let day;

  if (parts[0] >= 1000) {
    [year, month, day] = parts;
  } else {
    [day, month, year] = parts;
    if (year < 100) {
      year += 2000;
    }
  }

  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return "";
  }

  return date.toISOString().slice(0, 10);
}

function parseDecimal(value) {
  if (value.includes(",") && value.includes(".")) {
    return null;
  }
  const normalized = value.replace(",", ".");
  const result = Number(normalized);
  return Number.isFinite(result) ? result : null;
}

function readLabelValue(line, labels) {
  for (const label of labels) {
    const match = line.match(
      new RegExp(`(?:${label})\\s*[:=]?\\s*(\\d+(?:[.,]\\d+)?)`, "i"),
    );
    if (match) {
      return parseDecimal(match[1]);
    }
  }
  return null;
}

function parseLine(text, confidence) {
  const dateMatch = text.match(DATE_PATTERN);
  const date = dateMatch ? normalizeDate(dateMatch[0]) : "";

  const sessionMatch = text.match(/\b(morning|evening|a\.?m\.?|p\.?m\.?)\b/i);
  const session = sessionMatch
    ? /^(?:morning|a\.?m\.?)$/i.test(sessionMatch[1])
      ? "Morning"
      : "Evening"
    : "";
  const remainder = text
    .replace(dateMatch?.[0] ?? "", " ")
    .replace(sessionMatch?.[0] ?? "", " ");

  const fields = {
    litres: readLabelValue(remainder, ["litres?", "quantity", "qty"]),
    fat: readLabelValue(remainder, ["fat"]),
    snf: readLabelValue(remainder, ["snf"]),
    ratePerLitre: readLabelValue(
      remainder,
      ["rate\\s*(?:(?:per\\s*)|\\/)?(?:litre|l)", "rate"],
    ),
    printedTotalAmount: readLabelValue(remainder, ["total", "amount"]),
  };
  const foundLabels = Object.values(fields).some((value) => value !== null);
  const orderedValues = [...remainder.matchAll(NUMBER_PATTERN)].map((match) =>
    parseDecimal(match[0]),
  );

  if (!foundLabels) {
    if (orderedValues.length === 4 || orderedValues.length === 5) {
      NUMERIC_FIELDS.forEach((field, index) => {
        fields[field] = orderedValues[index];
      });
      fields.printedTotalAmount = orderedValues[4] ?? null;
    }
  }

  const identifiedFields = Object.values(fields).filter(
    (value) => value !== null,
  ).length;
  const rowHasEnoughEvidence =
    Boolean(dateMatch) ||
    (Boolean(session) &&
      (identifiedFields >= 2 ||
        orderedValues.length === 4 ||
        orderedValues.length === 5)) ||
    identifiedFields >= 3;
  if (!rowHasEnoughEvidence) {
    return null;
  }

  const uncertainFields = [];
  if (!date) {
    uncertainFields.push("date");
  }
  for (const field of [...NUMERIC_FIELDS, "printedTotalAmount"]) {
    if (fields[field] === null || confidence < MIN_CONFIDENCE) {
      uncertainFields.push(field);
    }
  }
  if (!session) {
    uncertainFields.push("session");
  }

  return {
    date,
    session,
    ...fields,
    confidence: Math.round(confidence),
    uncertainFields,
  };
}

export function parseMilkBillLines(lines, overallConfidence = 0) {
  const records = [];
  for (const line of lines) {
    const text = typeof line === "string" ? line : line?.text;
    if (!text?.trim()) {
      continue;
    }

    const confidence =
      typeof line === "object" && Number.isFinite(line.confidence)
        ? line.confidence
        : overallConfidence;
    const record = parseLine(text, confidence);
    if (record) {
      records.push(record);
    }
  }

  return records;
}

export async function extractMilkBillRecords(imagePath) {
  const workerOptions = process.env.TESSERACT_LANG_PATH
    ? { langPath: process.env.TESSERACT_LANG_PATH }
    : {};
  const worker = await createWorker("eng", undefined, workerOptions);
  try {
    const { data } = await worker.recognize(imagePath);
    const lines = data.lines?.length
      ? data.lines
      : data.text.split(/\r?\n/).map((text) => ({ text, confidence: data.confidence }));
    return parseMilkBillLines(lines, data.confidence);
  } finally {
    await worker.terminate();
  }
}
