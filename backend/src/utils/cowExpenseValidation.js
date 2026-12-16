import mongoose from "mongoose";

function invalidInput(message) {
  return Object.assign(new Error(message), { statusCode: 400 });
}

export function parseCowExpenseDate(value, fieldName = "Expense date") {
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

export function validateCowExpenseInput(input = {}) {
  const body =
    input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const date = parseCowExpenseDate(body.date);
  if (typeof body.name !== "string" || body.name.trim() === "") {
    throw invalidInput("Expense name is required.");
  }
  const name = body.name.trim();
  if (name.length > 100) {
    throw invalidInput("Expense name cannot exceed 100 characters.");
  }

  const quantity = parseNumber(body.quantity, "Quantity", {
    min: 0,
    exclusiveMin: true,
  });
  if (!["kg", "litre", "number", "other"].includes(body.unit)) {
    throw invalidInput("Unit must be kg, litre, number, or other.");
  }
  const amount = parseNumber(body.amount, "Amount", { min: 0 });
  const notes = body.notes === undefined ? "" : body.notes;
  if (typeof notes !== "string") {
    throw invalidInput("Notes must be text.");
  }
  if (notes.trim().length > 500) {
    throw invalidInput("Notes cannot exceed 500 characters.");
  }

  return {
    date,
    name,
    quantity,
    unit: body.unit,
    amount,
    notes: notes.trim(),
  };
}

export function getCowExpenseDateKey(value = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const dateParts = Object.fromEntries(
    parts
      .filter((part) => part.type !== "literal")
      .map(({ type, value: partValue }) => [type, partValue]),
  );
  return `${dateParts.year}-${dateParts.month}-${dateParts.day}`;
}

export function isValidCowExpenseId(id) {
  return (
    typeof id === "string" &&
    /^[a-fA-F0-9]{24}$/.test(id) &&
    mongoose.isValidObjectId(id)
  );
}
