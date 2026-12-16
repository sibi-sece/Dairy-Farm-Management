function invalidInput(message) {
  return Object.assign(new Error(message), { statusCode: 400 });
}

export function validatePositiveWholeNumber(value, fieldName = "Count") {
  const number =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim() !== ""
        ? Number(value)
        : Number.NaN;

  if (!Number.isInteger(number) || number <= 0) {
    throw invalidInput(`${fieldName} must be a positive whole number.`);
  }
  return number;
}

export function validateNonNegativeWholeNumber(value, fieldName = "Count") {
  const number =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim() !== ""
        ? Number(value)
        : Number.NaN;

  if (!Number.isInteger(number) || number < 0) {
    throw invalidInput(`${fieldName} must be a non-negative whole number.`);
  }
  return number;
}

export function validateGoatUpdateInput(input = {}, countType) {
  const body =
    input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const notes =
    typeof body.notes === "string" ? body.notes.trim().slice(0, 500) : "";
  const operationId =
    typeof body.operationId === "string" ? body.operationId.trim() : "";

  if (!operationId) {
    throw invalidInput("An operation identifier is required.");
  }
  if (operationId.length > 100) {
    throw invalidInput("Operation identifier cannot exceed 100 characters.");
  }

  return {
    notes,
    operationId,
    count:
      countType === "edit"
        ? validateNonNegativeWholeNumber(body.count, "Goat count")
        : validatePositiveWholeNumber(body.count, "Goat count"),
  };
}

export function calculateGoatCountChange(
  currentCount,
  count,
  actionType,
) {
  if (!Number.isInteger(currentCount) || currentCount < 0) {
    throw invalidInput("Current goat count is invalid.");
  }

  let newCount;
  if (actionType === "Add") {
    newCount = currentCount + count;
  } else if (actionType === "Decrease") {
    newCount = currentCount - count;
    if (newCount < 0) {
      throw invalidInput("Goat count cannot become negative.");
    }
  } else if (actionType === "Manual Edit") {
    newCount = count;
  } else {
    throw invalidInput("Goat count action is invalid.");
  }

  const difference =
    actionType === "Decrease"
      ? -count
      : actionType === "Add"
        ? count
        : newCount - currentCount;

  return { previousCount: currentCount, newCount, difference };
}
