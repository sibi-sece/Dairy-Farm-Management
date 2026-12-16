import mongoose from "mongoose";

function invalidInput(message) {
  return Object.assign(new Error(message), { statusCode: 400 });
}

export function parseGoatFinanceDate(value, fieldName = "Date") {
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

function validateOptionalText(value, fieldName, maxLength) {
  if (value === undefined) {
    return "";
  }
  if (typeof value !== "string") {
    throw invalidInput(`${fieldName} must be text.`);
  }
  const text = value.trim();
  if (text.length > maxLength) {
    throw invalidInput(`${fieldName} cannot exceed ${maxLength} characters.`);
  }
  return text;
}

function parseAmount(value, fieldName, { optional = false } = {}) {
  if (optional && (value === undefined || value === null || value === "")) {
    return undefined;
  }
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
  if (number < 0) {
    throw invalidInput(`${fieldName} cannot be negative.`);
  }
  return number;
}

function parseQuantity(value) {
  const quantity = parseAmount(value, "Quantity", { optional: true });
  if (quantity !== undefined && quantity <= 0) {
    throw invalidInput("Quantity must be greater than zero.");
  }
  return quantity;
}

function parseQuantitySold(value, category) {
  const isAnimalSale = category === "Goat Sale" || category === "Kid Sale";
  if (!isAnimalSale && value !== undefined && value !== null && value !== "") {
    throw invalidInput("Quantity sold is only valid for goat and kid sales.");
  }
  if (!isAnimalSale) {
    return undefined;
  }
  const quantitySold = parseAmount(value, "Quantity sold");
  if (!Number.isInteger(quantitySold) || quantitySold <= 0) {
    throw invalidInput("Quantity sold must be a positive whole number.");
  }
  return quantitySold;
}

function parseUnit(value) {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }
  if (!["kg", "litre", "number", "other"].includes(value)) {
    throw invalidInput("Unit must be kg, litre, number, or other.");
  }
  return value;
}

function getBody(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw invalidInput("Request body must be an object.");
  }
  return input;
}

export function validateGoatIncomeInput(input) {
  const body = getBody(input);
  const date = parseGoatFinanceDate(body.date, "Income date");
  if (typeof body.category !== "string" || body.category.trim() === "") {
    throw invalidInput("Income category is required.");
  }

  const category = body.category.trim();
  if (category.length > 100) {
    throw invalidInput("Income category cannot exceed 100 characters.");
  }
  const isAnimalSale = category === "Goat Sale" || category === "Kid Sale";
  const requestId =
    body.requestId === undefined || body.requestId === null
      ? ""
      : typeof body.requestId === "string"
        ? body.requestId.trim()
        : null;
  if (requestId === null) {
    throw invalidInput("Request identifier must be text.");
  }
  if (requestId.length > 100) {
    throw invalidInput("Request identifier cannot exceed 100 characters.");
  }
  if (isAnimalSale && !requestId) {
    throw invalidInput("A request identifier is required for animal sales.");
  }

  return {
    date,
    category,
    ...(isAnimalSale ? { requestId } : {}),
    description: validateOptionalText(body.description, "Description", 200),
    quantity: parseQuantity(body.quantity),
    quantitySold: parseQuantitySold(body.quantitySold, category),
    unit: parseUnit(body.unit),
    amount: parseAmount(body.amount, "Amount"),
    notes: validateOptionalText(body.notes, "Notes", 500),
  };
}

export function validateGoatExpenseInput(input) {
  const body = getBody(input);
  const date = parseGoatFinanceDate(body.date, "Expense date");
  if (typeof body.name !== "string" || body.name.trim() === "") {
    throw invalidInput("Expense name is required.");
  }

  const name = body.name.trim();
  if (name.length > 100) {
    throw invalidInput("Expense name cannot exceed 100 characters.");
  }

  return {
    date,
    name,
    quantity: parseQuantity(body.quantity),
    unit: parseUnit(body.unit),
    amount: parseAmount(body.amount, "Amount"),
    notes: validateOptionalText(body.notes, "Notes", 500),
  };
}

export function getGoatFinanceDateKey(value = new Date()) {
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

export function getGoatFinanceDateRange(query, { defaultToCurrentMonth = false } = {}) {
  if (query.from === undefined && query.to === undefined) {
    if (!defaultToCurrentMonth) {
      return null;
    }

    const today = getGoatFinanceDateKey();
    return {
      from: parseGoatFinanceDate(`${today.slice(0, 7)}-01`, "From date"),
      to: new Date(parseGoatFinanceDate(today, "To date").getTime() + 86400000),
      fromKey: `${today.slice(0, 7)}-01`,
      toKey: today,
    };
  }

  if (query.from === undefined || query.to === undefined) {
    throw invalidInput("Both from and to dates are required for a date range.");
  }

  const from = parseGoatFinanceDate(query.from, "From date");
  const to = parseGoatFinanceDate(query.to, "To date");
  if (from > to) {
    throw invalidInput("From date cannot be after to date.");
  }

  return {
    from,
    to: new Date(to.getTime() + 86400000),
    fromKey: query.from,
    toKey: query.to,
  };
}

export function isValidGoatFinanceId(id) {
  return (
    typeof id === "string" &&
    /^[a-fA-F0-9]{24}$/.test(id) &&
    mongoose.isValidObjectId(id)
  );
}
