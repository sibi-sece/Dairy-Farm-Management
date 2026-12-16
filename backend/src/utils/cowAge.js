function getCalendarAge(dateOfBirth, currentDate) {
  if (dateOfBirth > currentDate) {
    return { years: 0, months: 0, label: "Age" };
  }

  let years = currentDate.getUTCFullYear() - dateOfBirth.getUTCFullYear();
  let months = currentDate.getUTCMonth() - dateOfBirth.getUTCMonth();
  let days = currentDate.getUTCDate() - dateOfBirth.getUTCDate();

  if (days < 0) {
    months -= 1;
  }

  if (months < 0) {
    years -= 1;
    months += 12;
  }

  return {
    years,
    months,
    label: "Age",
  };
}

function getEstimatedAge(ageAtRegistration, ageRecordedAt, currentDate) {
  const startDate = new Date(ageRecordedAt);
  const baseMonths = Math.round(ageAtRegistration * 12);

  if (startDate > currentDate) {
    return {
      years: Math.floor(baseMonths / 12),
      months: baseMonths % 12,
      label: "Estimated age",
    };
  }

  let elapsedMonths =
    (currentDate.getUTCFullYear() - startDate.getUTCFullYear()) * 12 +
    currentDate.getUTCMonth() -
    startDate.getUTCMonth();

  if (currentDate.getUTCDate() < startDate.getUTCDate()) {
    elapsedMonths -= 1;
  }

  const totalMonths = baseMonths + Math.max(0, elapsedMonths);

  return {
    years: Math.floor(totalMonths / 12),
    months: totalMonths % 12,
    label: "Estimated age",
  };
}

export function calculateCowAge(cow, currentDate = new Date()) {
  if (cow.dateOfBirth) {
    return getCalendarAge(new Date(cow.dateOfBirth), currentDate);
  }

  return getEstimatedAge(
    cow.ageAtRegistration,
    cow.ageRecordedAt,
    currentDate,
  );
}
