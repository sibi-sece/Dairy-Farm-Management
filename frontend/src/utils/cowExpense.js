import { getIndiaDateKey, getWeekStart } from "./milk.js";

function addDays(dateKey, days) {
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function getCowExpenseDateRange(preset, customFrom, customTo, today) {
  if (preset === "today") {
    return { from: today, to: today };
  }
  if (preset === "week") {
    const from = getWeekStart(today);
    return { from, to: addDays(from, 6) };
  }
  if (preset === "month") {
    const from = `${today.slice(0, 7)}-01`;
    const nextMonth = new Date(`${today.slice(0, 7)}-01T00:00:00.000Z`);
    nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
    return {
      from,
      to: addDays(nextMonth.toISOString().slice(0, 10), -1),
    };
  }
  return { from: customFrom, to: customTo };
}

export { getIndiaDateKey };
