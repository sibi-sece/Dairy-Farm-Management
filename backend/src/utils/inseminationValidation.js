function invalidInput(message) {
  return Object.assign(new Error(message), { statusCode: 400 });
}

export function normalizeColour(value) {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase("en-US");
}

export function validateInseminationInput(input = {}) {
  const body =
    input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const doctorName =
    typeof body.doctorName === "string" ? body.doctorName.trim() : "";
  const tubeColour =
    typeof body.tubeColour === "string" ? body.tubeColour.trim() : "";
  const breed = typeof body.breed === "string" ? body.breed.trim() : "";
  const attemptNumber =
    typeof body.attemptNumber === "number" ||
    (typeof body.attemptNumber === "string" &&
      /^[1-4]$/.test(body.attemptNumber.trim()))
      ? Number(body.attemptNumber)
      : Number.NaN;
  const notes = typeof body.notes === "string" ? body.notes.trim() : "";
  const inseminationDate = new Date(body.inseminationDate);

  if (!doctorName) {
    throw invalidInput("Doctor name is required.");
  }
  if (doctorName.length > 120) {
    throw invalidInput("Doctor name cannot exceed 120 characters.");
  }
  if (!tubeColour) {
    throw invalidInput("Semen tube colour is required.");
  }
  if (tubeColour.length > 60) {
    throw invalidInput("Semen tube colour cannot exceed 60 characters.");
  }
  if (!breed) {
    throw invalidInput("Breed is required for the selected tube colour.");
  }
  if (breed.length > 100) {
    throw invalidInput("Breed cannot exceed 100 characters.");
  }
  if (!body.inseminationDate || Number.isNaN(inseminationDate.getTime())) {
    throw invalidInput("Insemination date must be a valid date.");
  }
  if (
    ![1, 2, 3, 4].includes(attemptNumber) ||
    !Number.isInteger(attemptNumber)
  ) {
    throw invalidInput("Attempt number must be 1, 2, 3, or 4.");
  }
  if (notes.length > 1000) {
    throw invalidInput("Notes cannot exceed 1000 characters.");
  }

  return {
    doctorName,
    tubeColour,
    breed,
    inseminationDate,
    attemptNumber,
    notes,
  };
}

export function validateSemenColourMappingInput(input = {}) {
  const body =
    input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const tubeColour =
    typeof body.tubeColour === "string" ? body.tubeColour.trim() : "";
  const breed = typeof body.breed === "string" ? body.breed.trim() : "";

  if (!tubeColour) {
    throw invalidInput("Semen tube colour is required.");
  }
  if (tubeColour.length > 60) {
    throw invalidInput("Semen tube colour cannot exceed 60 characters.");
  }
  if (!breed) {
    throw invalidInput("Breed is required.");
  }
  if (breed.length > 100) {
    throw invalidInput("Breed cannot exceed 100 characters.");
  }

  return {
    tubeColour,
    colourKey: normalizeColour(tubeColour),
    breed,
  };
}
