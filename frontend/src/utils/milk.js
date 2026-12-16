export function getIndiaDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts
      .filter((part) => part.type !== "literal")
      .map(({ type, value }) => [type, value]),
  );
  return `${values.year}-${values.month}-${values.day}`;
}

export function getWeekStart(dateKey) {
  if (typeof dateKey !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    return "";
  }
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  const [year, month, day] = dateKey.split("-").map(Number);
  if (
    Number.isNaN(date.getTime()) ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return "";
  }
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

export function getWeekDates(dateKey) {
  const weekStart = getWeekStart(dateKey);
  if (!weekStart) {
    return [];
  }
  const start = new Date(`${weekStart}T00:00:00.000Z`);
  return Array.from({ length: 7 }, (_value, index) => {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + index);
    return date.toISOString().slice(0, 10);
  });
}

export function formatMilkDate(value) {
  const dateKey = String(value).slice(0, 10);
  const [year, month, day] = dateKey.split("-");
  return `${day}-${month}-${year}`;
}

export function formatMilkDateTime(value, language = "en") {
  const date = new Date(value);
  const time = new Intl.DateTimeFormat(language === "ta" ? "ta-IN" : "en-IN", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(date);
  return `${formatMilkDate(getIndiaDateKey(date))} ${time}`;
}

export function formatMilkCurrency(value, language = "en") {
  return new Intl.NumberFormat(language === "ta" ? "ta-IN" : "en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value ?? 0);
}

export function formatMilkRate(value, language = "en") {
  return new Intl.NumberFormat(language === "ta" ? "ta-IN" : "en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 4,
  }).format(value ?? 0);
}

function decimalParts(value) {
  const text = String(value).trim().toLowerCase();
  if (!text) {
    return null;
  }
  const [mantissa, exponentText] = text.split("e");
  const match = /^(\d+)(?:\.(\d*))?$/.exec(mantissa);
  if (!match || !Number.isFinite(Number(text)) || Number(text) < 0) {
    return null;
  }

  const fraction = match[2] ?? "";
  const exponent = exponentText === undefined ? 0 : Number(exponentText);
  if (!Number.isSafeInteger(exponent)) {
    return null;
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
  const quantity = decimalParts(litres);
  const rate = decimalParts(ratePerLitre);
  if (!quantity || !rate) {
    return null;
  }

  const numerator = quantity.integer * rate.integer * 100n;
  const denominator = 10n ** BigInt(quantity.scale + rate.scale);
  const wholePaise = numerator / denominator;
  const remainder = numerator % denominator;
  const roundedPaise =
    wholePaise + (remainder * 2n >= denominator ? 1n : 0n);
  if (roundedPaise > BigInt(Number.MAX_SAFE_INTEGER)) {
    return null;
  }
  const total = Number(roundedPaise) / 100;
  return Number.isFinite(total) ? total : null;
}

export function formatMilkQuantity(value) {
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 2,
  }).format(value ?? 0);
}

export function getMilkDateRange(preset, customFrom, customTo, today) {
  if (preset === "today") {
    return { from: today, to: today };
  }
  if (preset === "recent") {
    const from = new Date(`${today}T00:00:00.000Z`);
    from.setUTCDate(from.getUTCDate() - 29);
    return { from: from.toISOString().slice(0, 10), to: today };
  }
  if (preset === "week") {
    return { from: getWeekStart(today), to: today };
  }
  if (preset === "month") {
    return { from: `${today.slice(0, 7)}-01`, to: today };
  }
  return { from: customFrom, to: customTo };
}
