import CowExpense from "../models/CowExpense.js";
import GoatExpense from "../models/GoatExpense.js";
import GoatIncome from "../models/GoatIncome.js";
import MilkRecord from "../models/MilkRecord.js";
import { calculateFinanceSummary } from "../utils/financeSummary.js";
import { getGoatFinanceDateRange } from "../utils/goatFinanceValidation.js";

function sendSuccess(response, statusCode, message, data) {
  response.status(statusCode).json({ success: true, message, data });
}

async function getTotal(Model, dateRange, amountExpression = "$amount") {
  const [result] = await Model.aggregate([
    {
      $match: {
        date: { $gte: dateRange.from, $lt: dateRange.to },
        ...(Model === GoatIncome ? { voidedAt: null } : {}),
      },
    },
    {
      $group: {
        _id: null,
        total: { $sum: amountExpression },
        count: { $sum: 1 },
      },
    },
  ]);
  return { total: result?.total ?? 0, count: result?.count ?? 0 };
}

async function getMonthlyTotals(Model, dateRange, key, amountExpression = "$amount") {
  return Model.aggregate([
    {
      $match: {
        date: { $gte: dateRange.from, $lt: dateRange.to },
        ...(Model === GoatIncome ? { voidedAt: null } : {}),
      },
    },
    {
      $group: {
        _id: {
          $dateToString: {
            format: "%Y-%m",
            date: "$date",
            timezone: "Asia/Kolkata",
          },
        },
        [key]: { $sum: amountExpression },
      },
    },
  ]);
}

function getMonthKeys(fromKey, toKey) {
  const [fromYear, fromMonth] = fromKey.slice(0, 7).split("-").map(Number);
  const [toYear, toMonth] = toKey.slice(0, 7).split("-").map(Number);
  const months = [];
  for (let year = fromYear, month = fromMonth; year < toYear || (year === toYear && month <= toMonth);) {
    months.push(`${year}-${String(month).padStart(2, "0")}`);
    month += 1;
    if (month === 13) {
      year += 1;
      month = 1;
    }
  }
  return months;
}

async function getSummary(dateRange) {
  const [cowIncome, cowExpenses, goatIncome, goatExpenses] = await Promise.all([
    getTotal(MilkRecord, dateRange, { $ifNull: ["$totalAmount", "$amount"] }),
    getTotal(CowExpense, dateRange),
    getTotal(GoatIncome, dateRange),
    getTotal(GoatExpense, dateRange),
  ]);
  return calculateFinanceSummary({
    cowIncome,
    cowExpenses,
    goatIncome,
    goatExpenses,
  });
}

export async function getFinanceSummary(request, response, next) {
  try {
    const dateRange = getGoatFinanceDateRange(request.query, {
      defaultToCurrentMonth: true,
    });
    const summary = await getSummary(dateRange);
    sendSuccess(response, 200, "Farm financial summary retrieved successfully.", {
      from: dateRange.fromKey,
      to: dateRange.toKey,
      ...summary,
    });
  } catch (error) {
    next(error);
  }
}

export async function getFinanceTrends(request, response, next) {
  try {
    const dateRange = getGoatFinanceDateRange(request.query, {
      defaultToCurrentMonth: true,
    });
    const [cowIncome, cowExpenses, goatIncome, goatExpenses] = await Promise.all([
      getMonthlyTotals(
        MilkRecord,
        dateRange,
        "cowIncome",
        { $ifNull: ["$totalAmount", "$amount"] },
      ),
      getMonthlyTotals(CowExpense, dateRange, "cowExpenses"),
      getMonthlyTotals(GoatIncome, dateRange, "goatIncome"),
      getMonthlyTotals(GoatExpense, dateRange, "goatExpenses"),
    ]);

    const indexed = (entries, key) =>
      new Map(entries.map((entry) => [entry._id, entry[key]]));
    const cowIncomeByMonth = indexed(cowIncome, "cowIncome");
    const cowExpensesByMonth = indexed(cowExpenses, "cowExpenses");
    const goatIncomeByMonth = indexed(goatIncome, "goatIncome");
    const goatExpensesByMonth = indexed(goatExpenses, "goatExpenses");
    const months = getMonthKeys(dateRange.fromKey, dateRange.toKey).map((month) => {
      const current = {
        month,
        cowIncome: cowIncomeByMonth.get(month) ?? 0,
        goatIncome: goatIncomeByMonth.get(month) ?? 0,
        cowExpenses: cowExpensesByMonth.get(month) ?? 0,
        goatExpenses: goatExpensesByMonth.get(month) ?? 0,
      };
      current.totalIncome = current.cowIncome + current.goatIncome;
      current.totalExpenses = current.cowExpenses + current.goatExpenses;
      current.profitLoss = current.totalIncome - current.totalExpenses;
      return current;
    });

    sendSuccess(response, 200, "Farm financial trends retrieved successfully.", {
      from: dateRange.fromKey,
      to: dateRange.toKey,
      months,
    });
  } catch (error) {
    next(error);
  }
}
