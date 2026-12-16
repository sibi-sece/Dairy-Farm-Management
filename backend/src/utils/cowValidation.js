import mongoose from "mongoose";

const allowedOwnershipTypes = new Set(["Own Born", "Purchased"]);

function parseDate(value, fieldName) {
  if (!value) {
    return null;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw new Error(`${fieldName} must be a valid date.`);
  }

  return date;
}

function parsePurchaseDate(value) {
  if (value === "" || value === null || value === undefined) {
    throw new Error("Purchase date is required for purchased cows.");
  }
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error("Purchase date must be a valid date in YYYY-MM-DD format.");
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error("Purchase date must be a valid date.");
  }
  return date;
}

function parseNonNegativeNumber(value, fieldName) {
  if (value === "" || value === null || value === undefined) {
    return null;
  }

  const number = Number(value);

  if (!Number.isFinite(number) || number < 0) {
    throw new Error(`${fieldName} must be a valid non-negative number.`);
  }

  return number;
}

export function validateCowInput(input, { isUpdate = false } = {}) {
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const breed =
    typeof input.breed === "string" ? input.breed.trim() : "";

  if (!name) {
    throw new Error("Cow name is required.");
  }

  if (!breed) {
    throw new Error("Breed is required.");
  }

  if (!allowedOwnershipTypes.has(input.ownershipType)) {
    throw new Error("Ownership type must be Own Born or Purchased.");
  }

  const dateOfBirth = parseDate(input.dateOfBirth, "Date of birth");
  const today = new Date();
  today.setUTCHours(23, 59, 59, 999);

  if (dateOfBirth && dateOfBirth > today) {
    throw new Error("Date of birth cannot be in the future.");
  }

  const ageAtRegistration = parseNonNegativeNumber(
    input.ageAtRegistration,
    "Age at registration",
  );

  if (!dateOfBirth && ageAtRegistration === null) {
    throw new Error(
      "Age at registration is required when date of birth is unknown.",
    );
  }

  const previousCalfCount = parseNonNegativeNumber(
    input.previousCalfCount ?? 0,
    "Previous calf count",
  );

  if (!Number.isInteger(previousCalfCount)) {
    throw new Error("Previous calf count must be a whole number.");
  }

  const purchasePrice =
    input.ownershipType === "Purchased"
      ? parseNonNegativeNumber(input.purchasePrice, "Purchase price")
      : null;

  if (input.ownershipType === "Purchased" && purchasePrice === null) {
    throw new Error("Purchase price is required for purchased cows.");
  }
  const purchaseDate =
    input.ownershipType === "Purchased"
      ? parsePurchaseDate(input.purchaseDate)
      : null;

  if (input.ownershipType === "Purchased" && purchaseDate === null) {
    throw new Error("Purchase date is required for purchased cows.");
  }

  return {
    name,
    breed,
    dateOfBirth,
    ageAtRegistration: dateOfBirth ? null : ageAtRegistration,
    ageRecordedAt: dateOfBirth ? null : new Date(),
    ownershipType: input.ownershipType,
    purchasePrice,
    purchaseDate,
    previousCalfCount,
    ...(isUpdate ? {} : { registrationDate: new Date() }),
  };
}

export function isValidObjectId(id) {
  return mongoose.isValidObjectId(id);
}
