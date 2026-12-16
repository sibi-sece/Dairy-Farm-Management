import { getIndiaDateKey, formatMilkDate } from "./milk.js";

export function formatAge(age, language = "en") {
  if (!age) {
    return language === "ta" ? "கிடைக்கவில்லை" : "Not available";
  }

  const years = age.years ?? 0;
  const months = age.months ?? 0;
  if (language === "ta") {
    return `${years} ஆண்டு ${months} மாதம்`;
  }

  const yearText = `${years} year${years === 1 ? "" : "s"}`;
  const monthText = `${months} month${months === 1 ? "" : "s"}`;

  return `${yearText} ${monthText}`;
}

export function formatDate(value, language = "en") {
  if (!value) {
    return language === "ta" ? "கிடைக்கவில்லை" : "Not available";
  }

  return formatMilkDate(getIndiaDateKey(new Date(value)));
}

export function toDateInputValue(value) {
  if (!value) {
    return "";
  }

  return new Date(value).toISOString().slice(0, 10);
}
