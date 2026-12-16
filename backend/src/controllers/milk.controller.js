import MilkRecord from "../models/MilkRecord.js";
import {
  getIndiaDateKey,
  isValidMilkRecordId,
  parseMilkDate,
  validateMilkInput,
} from "../utils/milkValidation.js";

function sendSuccess(response, statusCode, message, data) {
  response.status(statusCode).json({ success: true, message, data });
}

function duplicateResponse(response) {
  return response.status(409).json({
    success: false,
    message: "A milk record already exists for this date and session.",
  });
}

function isDuplicateKey(error) {
  return error?.code === 11000;
}

function getListDateRange(query) {
  if (query.date !== undefined) {
    const date = parseMilkDate(query.date);
    return {
      $gte: date,
      $lt: new Date(date.getTime() + 24 * 60 * 60 * 1000),
    };
  }
  if (query.from === undefined && query.to === undefined) {
    return null;
  }
  if (query.from === undefined || query.to === undefined) {
    throw Object.assign(
      new Error("Both from and to dates are required for a date range."),
      { statusCode: 400 },
    );
  }

  const from = parseMilkDate(query.from, "From date");
  const to = parseMilkDate(query.to, "To date");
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

export async function createMilkRecord(request, response, next) {
  try {
    const payload = validateMilkInput(request.body);
    const record = await MilkRecord.create(payload);
    sendSuccess(response, 201, "Milk record created successfully.", record);
  } catch (error) {
    if (isDuplicateKey(error)) {
      return duplicateResponse(response);
    }
    next(error);
  }
}

export async function getMilkRecords(request, response, next) {
  try {
    const dateRange = getListDateRange(request.query);
    const filter = dateRange ? { date: dateRange } : {};
    const records = await MilkRecord.find(filter).sort({
      date: -1,
      session: 1,
      createdAt: -1,
    });
    sendSuccess(response, 200, "Milk records retrieved successfully.", records);
  } catch (error) {
    next(error);
  }
}

export async function getMilkRecordById(request, response, next) {
  try {
    const { id } = request.params;
    if (!isValidMilkRecordId(id)) {
      return response.status(400).json({
        success: false,
        message: "Invalid milk record identifier.",
      });
    }

    const record = await MilkRecord.findById(id);
    if (!record) {
      return response.status(404).json({
        success: false,
        message: "Milk record not found.",
      });
    }
    sendSuccess(response, 200, "Milk record retrieved successfully.", record);
  } catch (error) {
    next(error);
  }
}

export async function updateMilkRecord(request, response, next) {
  try {
    const { id } = request.params;
    if (!isValidMilkRecordId(id)) {
      return response.status(400).json({
        success: false,
        message: "Invalid milk record identifier.",
      });
    }

    const record = await MilkRecord.findById(id);
    if (!record) {
      return response.status(404).json({
        success: false,
        message: "Milk record not found.",
      });
    }

    const isLegacyRecord = record.ratePerLitre === null || record.ratePerLitre === undefined;
    const payload = validateMilkInput(request.body, {
      allowLegacyRate: isLegacyRecord,
      legacyTotalAmount: record.totalAmount ?? record.amount,
    });
    Object.assign(record, payload);
    if (payload.ratePerLitre !== null) {
      record.amount = undefined;
    }
    await record.save();
    sendSuccess(response, 200, "Milk record updated successfully.", record);
  } catch (error) {
    if (isDuplicateKey(error)) {
      return duplicateResponse(response);
    }
    next(error);
  }
}

export async function deleteMilkRecord(request, response, next) {
  try {
    const { id } = request.params;
    if (!isValidMilkRecordId(id)) {
      return response.status(400).json({
        success: false,
        message: "Invalid milk record identifier.",
      });
    }

    const record = await MilkRecord.findByIdAndDelete(id);
    if (!record) {
      return response.status(404).json({
        success: false,
        message: "Milk record not found.",
      });
    }
    sendSuccess(response, 200, "Milk record deleted successfully.", {
      id: record.id,
    });
  } catch (error) {
    next(error);
  }
}

export async function createMilkRecordsBulk(request, response, next) {
  try {
    const records = request.body?.records;
    if (!Array.isArray(records) || records.length === 0 || records.length > 14) {
      return response.status(400).json({
        success: false,
        message: "Provide between 1 and 14 milk records.",
      });
    }

    const results = [];
    const seen = new Set();
    for (const [index, input] of records.entries()) {
      let payload;
      try {
        payload = validateMilkInput(input);
      } catch (error) {
        results.push({
          index,
          date: input?.date ?? null,
          session: input?.session ?? null,
          success: false,
          message: error.message,
        });
        continue;
      }

      const uniqueKey = `${payload.date.toISOString()}:${payload.session}`;
      if (seen.has(uniqueKey)) {
        results.push({
          index,
          date: input.date,
          session: input.session,
          success: false,
          message: "This date and session appears more than once in this bulk entry.",
        });
        continue;
      }
      seen.add(uniqueKey);

      try {
        const record = await MilkRecord.create(payload);
        results.push({
          index,
          date: input.date,
          session: input.session,
          success: true,
          data: record,
        });
      } catch (error) {
        const validationFailure = error.name === "ValidationError";
        if (!isDuplicateKey(error) && !validationFailure) {
          console.error("Bulk milk record insert failed.", error);
        }
        results.push({
          index,
          date: input.date,
          session: input.session,
          success: false,
          message: isDuplicateKey(error)
            ? "A milk record already exists for this date and session."
            : validationFailure
              ? Object.values(error.errors)
                  .map((item) => item.message)
                  .join(" ")
              : "Unable to save this milk record due to a server error.",
        });
      }
    }

    const successful = results.filter((result) => result.success);
    const failed = results.filter((result) => !result.success);
    response.status(failed.length ? (successful.length ? 207 : 400) : 201).json({
      success: failed.length === 0,
      message: `${successful.length} record(s) saved; ${failed.length} record(s) failed.`,
      data: {
        inserted: successful.map((result) => result.data),
        failures: failed.map(({ index, date, session, message }) => ({
          index,
          date,
          session,
          message,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getMilkSummary(request, response, next) {
  try {
    const dateKey =
      request.query.date === undefined
        ? getIndiaDateKey()
        : request.query.date;
    const selectedDate = parseMilkDate(dateKey);
    const day = selectedDate.getUTCDay();
    const weekStart = new Date(selectedDate);
    weekStart.setUTCDate(weekStart.getUTCDate() - ((day + 6) % 7));
    const weekEnd = new Date(weekStart);
    weekEnd.setUTCDate(weekEnd.getUTCDate() + 7);
    const monthStart = new Date(
      Date.UTC(
        selectedDate.getUTCFullYear(),
        selectedDate.getUTCMonth(),
        1,
      ),
    );
    const monthEnd = new Date(
      Date.UTC(
        selectedDate.getUTCFullYear(),
        selectedDate.getUTCMonth() + 1,
        1,
      ),
    );
    const start = weekStart < monthStart ? weekStart : monthStart;
    const end = weekEnd > monthEnd ? weekEnd : monthEnd;

    const [summary] = await MilkRecord.aggregate([
      { $match: { date: { $gte: start, $lt: end } } },
      {
        $facet: {
          daily: [
            { $match: { date: selectedDate } },
            {
              $group: {
                _id: "$session",
                litres: { $sum: "$litres" },
                income: { $sum: { $ifNull: ["$totalAmount", "$amount"] } },
              },
            },
          ],
          weekly: [
            { $match: { date: { $gte: weekStart, $lt: weekEnd } } },
            {
              $group: {
                _id: null,
                litres: { $sum: "$litres" },
                income: { $sum: { $ifNull: ["$totalAmount", "$amount"] } },
              },
            },
          ],
          monthly: [
            { $match: { date: { $gte: monthStart, $lt: monthEnd } } },
            {
              $group: {
                _id: null,
                litres: { $sum: "$litres" },
                income: { $sum: { $ifNull: ["$totalAmount", "$amount"] } },
              },
            },
          ],
        },
      },
    ]);

    const dailyTotals = Object.fromEntries(
      summary.daily.map((entry) => [entry._id, entry]),
    );
    const weekly = summary.weekly[0] ?? { litres: 0, income: 0 };
    const monthly = summary.monthly[0] ?? { litres: 0, income: 0 };
    const morning = dailyTotals.Morning ?? { litres: 0, income: 0 };
    const evening = dailyTotals.Evening ?? { litres: 0, income: 0 };

    sendSuccess(response, 200, "Milk summary retrieved successfully.", {
      date: dateKey,
      dailyLitres: morning.litres + evening.litres,
      morningLitres: morning.litres,
      eveningLitres: evening.litres,
      dailyIncome: morning.income + evening.income,
      weeklyLitres: weekly.litres,
      weeklyIncome: weekly.income,
      monthlyLitres: monthly.litres,
      monthlyIncome: monthly.income,
    });
  } catch (error) {
    next(error);
  }
}
