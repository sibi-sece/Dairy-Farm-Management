import mongoose from "mongoose";

function invalidInput(message) {
  return Object.assign(new Error(message), { statusCode: 400 });
}

export function parseMilkDate(value, fieldName = "Date") {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw invalidInput(`${fieldName} must be a valid date in YYYY-MM-DD format.`);
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw invalidInput(`${fieldName} must be a valid date.`);
  }

  return date;
}

function parseNumber(value, fieldName, { min, exclusiveMin = false } = {}) {
  if (
    (typeof value !== "number" && typeof value !== "string") ||
    (typeof value === "string" && value.trim() === "")
  ) {
    throw invalidInput(`${fieldName} is required and must be a number.`);
  }

  const number = Number(value);
  if (!Number.isFinite(number)) {
    throw invalidInput(`${fieldName} must be a valid number.`);
  }
  if (exclusiveMin ? number <= min : number < min) {
    throw invalidInput(
      exclusiveMin
        ? `${fieldName} must be greater than zero.`
        : `${fieldName} cannot be negative.`,
    );
  }

  return number;
}

function decimalParts(value, fieldName) {
  const [mantissa, exponentText] = String(value).toLowerCase().split("e");
  const match = /^(\d+)(?:\.(\d*))?$/.exec(mantissa);
  if (!match) {
    throw invalidInput(`${fieldName} must be a valid decimal number.`);
  }

  const fraction = match[2] ?? "";
  const exponent = exponentText === undefined ? 0 : Number(exponentText);
  if (!Number.isSafeInteger(exponent)) {
    throw invalidInput(`${fieldName} is outside the supported numeric range.`);
  }

  let scale = fraction.length - exponent;
  let integer = BigInt(`${match[1]}${fraction}`);
  if (scale < 0) {
    integer *= 10n ** BigInt(-scale);
    scale = 0;
  }

  return { integer, scale };
}

export function calculateMilkTotal(litres, ratePerLitre) {
  const quantity = decimalParts(litres, "Milk quantity");
  const rate = decimalParts(ratePerLitre, "Rate per litre");
  const numerator = quantity.integer * rate.integer * 100n;
  const denominator = 10n ** BigInt(quantity.scale + rate.scale);
  const wholePaise = numerator / denominator;
  const remainder = numerator % denominator;
  const roundedPaise =
    wholePaise + (remainder * 2n >= denominator ? 1n : 0n);
  if (roundedPaise > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw invalidInput("Calculated total amount exceeds the supported precision.");
  }
  const totalAmount = Number(roundedPaise) / 100;

  if (!Number.isFinite(totalAmount)) {
    throw invalidInput("Calculated total amount is outside the supported range.");
  }
  return totalAmount;
}

export function validateMilkInput(
  input = {},
  { allowLegacyRate = false, legacyTotalAmount = null } = {},
) {
  const body =
    input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const date = parseMilkDate(body.date);
  const session = body.session;
  if (!["Morning", "Evening"].includes(session)) {
    throw invalidInput("Session must be Morning or Evening.");
  }

  const litres = parseNumber(body.litres, "Milk quantity", {
    min: 0,
    exclusiveMin: true,
  });
  const fat = parseNumber(body.fat, "Fat percentage", { min: 0 });
  const snf = parseNumber(body.snf, "SNF percentage", { min: 0 });
  const legacyRateMissing =
    body.ratePerLitre === undefined ||
    body.ratePerLitre === null ||
    body.ratePerLitre === "";
  let ratePerLitre;
  let totalAmount;
  if (allowLegacyRate && legacyRateMissing) {
    ratePerLitre = null;
    totalAmount = parseNumber(legacyTotalAmount, "Existing total amount", {
      min: 0,
    });
  } else {
    ratePerLitre = parseNumber(body.ratePerLitre, "Rate per litre", {
      min: 0,
    });
    totalAmount = calculateMilkTotal(litres, ratePerLitre);
  }
  const notes = body.notes === undefined ? "" : body.notes;
  if (typeof notes !== "string") {
    throw invalidInput("Notes must be text.");
  }
  if (notes.trim().length > 500) {
    throw invalidInput("Notes cannot exceed 500 characters.");
  }

  return {
    date,
    session,
    litres,
    fat,
    snf,
    ratePerLitre,
    totalAmount,
    notes: notes.trim(),
  };
}

export function getIndiaDateKey(value = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const dateParts = Object.fromEntries(
    parts.filter((part) => part.type !== "literal").map(({ type, value: partValue }) => [
      type,
      partValue,
    ]),
  );
  return `${dateParts.year}-${dateParts.month}-${dateParts.day}`;
}

export function isValidMilkRecordId(id) {
  return mongoose.isValidObjectId(id);
}
