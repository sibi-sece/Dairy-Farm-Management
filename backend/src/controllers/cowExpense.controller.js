import CowExpense from "../models/CowExpense.js";
import {
  getCowExpenseDateKey,
  isValidCowExpenseId,
  parseCowExpenseDate,
  validateCowExpenseInput,
} from "../utils/cowExpenseValidation.js";

function sendSuccess(response, statusCode, message, data) {
  response.status(statusCode).json({ success: true, message, data });
}

function getListDateRange(query) {
  if (query.from === undefined && query.to === undefined) {
    return null;
  }
  if (query.from === undefined || query.to === undefined) {
    throw Object.assign(
      new Error("Both from and to dates are required for a date range."),
      { statusCode: 400 },
    );
  }

  const from = parseCowExpenseDate(query.from, "From date");
  const to = parseCowExpenseDate(query.to, "To date");
  if (from > to) {
    throw Object.assign(new Error("From date cannot be after to date."), {
      statusCode: 400,
    });
  }

  return {
    $gte: from,
    $lt: new Date(to.getTime() + 24 * 60 * 60 * 1000),
  };
}

function getSearchFilter(search) {
  if (search === undefined) {
    return null;
  }
  if (typeof search !== "string" || search.length > 100) {
    throw Object.assign(new Error("Search text must be 100 characters or fewer."), {
      statusCode: 400,
    });
  }

  const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return escaped ? { name: { $regex: escaped, $options: "i" } } : null;
}

export async function createCowExpense(request, response, next) {
  try {
    const payload = validateCowExpenseInput(request.body);
    const record = await CowExpense.create(payload);
    sendSuccess(response, 201, "Cow expense created successfully.", record);
  } catch (error) {
    next(error);
  }
}

export async function getCowExpenses(request, response, next) {
  try {
    const dateRange = getListDateRange(request.query);
    const searchFilter = getSearchFilter(request.query.search);
    const filter = {
      ...(dateRange ? { date: dateRange } : {}),
      ...(searchFilter ?? {}),
    };
    const records = await CowExpense.find(filter).sort({
      date: -1,
      createdAt: -1,
      _id: -1,
    });
    sendSuccess(response, 200, "Cow expenses retrieved successfully.", records);
  } catch (error) {
    next(error);
  }
}

export async function getCowExpenseById(request, response, next) {
  try {
    const { id } = request.params;
    if (!isValidCowExpenseId(id)) {
      return response.status(400).json({
        success: false,
        message: "Invalid cow expense identifier.",
      });
    }

    const record = await CowExpense.findById(id);
    if (!record) {
      return response.status(404).json({
        success: false,
        message: "Cow expense not found.",
      });
    }
    sendSuccess(response, 200, "Cow expense retrieved successfully.", record);
  } catch (error) {
    next(error);
  }
}

export async function updateCowExpense(request, response, next) {
  try {
    const { id } = request.params;
    if (!isValidCowExpenseId(id)) {
      return response.status(400).json({
        success: false,
        message: "Invalid cow expense identifier.",
      });
    }

    const record = await CowExpense.findById(id);
    if (!record) {
      return response.status(404).json({
        success: false,
        message: "Cow expense not found.",
      });
    }

    if (record.cowId || record.cowIdentifier) {
      return response.status(409).json({
        success: false,
        message: "Cow purchase expenses are managed through the cow record.",
      });
    }

    const payload = validateCowExpenseInput(request.body);
    Object.assign(record, payload);
    await record.save();
    sendSuccess(response, 200, "Cow expense updated successfully.", record);
  } catch (error) {
    next(error);
  }
}

export async function deleteCowExpense(request, response, next) {
  try {
    const { id } = request.params;
    if (!isValidCowExpenseId(id)) {
      return response.status(400).json({
        success: false,
        message: "Invalid cow expense identifier.",
      });
    }

    const record = await CowExpense.findById(id);
    if (!record) {
      return response.status(404).json({
        success: false,
        message: "Cow expense not found.",
      });
    }
    await record.deleteOne();
    sendSuccess(response, 200, "Cow expense deleted successfully.", {
      id: record.id,
    });
  } catch (error) {
    next(error);
  }
}

export async function getCowExpenseSummary(request, response, next) {
  try {
    const dateKey =
      request.query.date === undefined
        ? getCowExpenseDateKey()
        : request.query.date;
    const selectedDate = parseCowExpenseDate(dateKey);
    const day = selectedDate.getUTCDay();
    const weekStart = new Date(selectedDate);
    weekStart.setUTCDate(weekStart.getUTCDate() - ((day + 6) % 7));
    const weekEnd = new Date(weekStart);
    weekEnd.setUTCDate(weekEnd.getUTCDate() + 7);
    const monthStart = new Date(
      Date.UTC(selectedDate.getUTCFullYear(), selectedDate.getUTCMonth(), 1),
    );
    const monthEnd = new Date(
      Date.UTC(selectedDate.getUTCFullYear(), selectedDate.getUTCMonth() + 1, 1),
    );
    const range = getListDateRange(request.query);
    const rangeStart = range?.$gte ?? selectedDate;
    const rangeEnd = range?.$lt ?? new Date(selectedDate.getTime() + 86400000);
    const matchStart = [weekStart, monthStart, rangeStart].reduce(
      (earliest, date) => (date < earliest ? date : earliest),
      weekStart,
    );
    const matchEnd = [weekEnd, monthEnd, rangeEnd].reduce(
      (latest, date) => (date > latest ? date : latest),
      weekEnd,
    );

    const [summary = {}] = await CowExpense.aggregate([
      { $match: { date: { $gte: matchStart, $lt: matchEnd } } },
      {
        $facet: {
          daily: [
            { $match: { date: selectedDate } },
            { $group: { _id: null, total: { $sum: "$amount" } } },
          ],
          weekly: [
            { $match: { date: { $gte: weekStart, $lt: weekEnd } } },
            { $group: { _id: null, total: { $sum: "$amount" } } },
          ],
          monthly: [
            { $match: { date: { $gte: monthStart, $lt: monthEnd } } },
            { $group: { _id: null, total: { $sum: "$amount" } } },
          ],
          range: [
            { $match: { date: { $gte: rangeStart, $lt: rangeEnd } } },
            { $group: { _id: null, total: { $sum: "$amount" } } },
          ],
        },
      },
    ]);

    const total = (entries) => entries[0]?.total ?? 0;
    sendSuccess(response, 200, "Cow expense summary retrieved successfully.", {
      date: dateKey,
      dailyTotal: total(summary.daily ?? []),
      weeklyTotal: total(summary.weekly ?? []),
      monthlyTotal: total(summary.monthly ?? []),
      rangeTotal: total(summary.range ?? []),
    });
  } catch (error) {
    next(error);
  }
}
