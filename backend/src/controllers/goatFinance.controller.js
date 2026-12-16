import GoatExpense from "../models/GoatExpense.js";
import GoatIncome from "../models/GoatIncome.js";
import {
  getGoatFinanceDateRange,
  isValidGoatFinanceId,
  validateGoatExpenseInput,
  validateGoatIncomeInput,
} from "../utils/goatFinanceValidation.js";
import {
  adjustInventoryForSale,
  getOrCreateGoatCount,
} from "../utils/goatInventory.js";
import { withMongoTransaction } from "../utils/mongoTransactions.js";

function sendSuccess(response, statusCode, message, data) {
  response.status(statusCode).json({ success: true, message, data });
}

function createTransactionHandlers({ Model, label, validate }) {
  return {
    create: async (request, response, next) => {
      try {
        const record = await Model.create(validate(request.body));
        sendSuccess(response, 201, `${label} created successfully.`, record);
      } catch (error) {
        next(error);
      }
    },
    list: async (request, response, next) => {
      try {
        const range = getGoatFinanceDateRange(request.query);
        const records = await Model.find(
          range ? { date: { $gte: range.from, $lt: range.to } } : {},
        ).sort({ date: -1, createdAt: -1, _id: -1 });
        sendSuccess(response, 200, `${label}s retrieved successfully.`, records);
      } catch (error) {
        next(error);
      }
    },
    update: async (request, response, next) => {
      try {
        const { id } = request.params;
        if (!isValidGoatFinanceId(id)) {
          return response.status(400).json({
            success: false,
            message: `Invalid ${label} identifier.`,
          });
        }

        const record = await Model.findById(id);
        if (!record) {
          return response.status(404).json({
            success: false,
            message: `${label} not found.`,
          });
        }

        Object.assign(record, validate(request.body));
        await record.save();
        sendSuccess(response, 200, `${label} updated successfully.`, record);
      } catch (error) {
        next(error);
      }
    },
    remove: async (request, response, next) => {
      try {
        const { id } = request.params;
        if (!isValidGoatFinanceId(id)) {
          return response.status(400).json({
            success: false,
            message: `Invalid ${label} identifier.`,
          });
        }

        const record = await Model.findByIdAndDelete(id);
        if (!record) {
          return response.status(404).json({
            success: false,
            message: `${label} not found.`,
          });
        }
        sendSuccess(response, 200, `${label} deleted successfully.`, {
          id: record.id,
        });
      } catch (error) {
        next(error);
      }
    },
  };
}

const baseGoatIncomeHandlers = createTransactionHandlers({
  Model: GoatIncome,
  label: "Goat income",
  validate: validateGoatIncomeInput,
});

function getSaleAnimalType(category) {
  if (category === "Goat Sale") {
    return "adult";
  }
  if (category === "Kid Sale") {
    return "kid";
  }
  return null;
}

function isSaleCategory(category) {
  return getSaleAnimalType(category) !== null;
}

async function createGoatIncome(request, response, next) {
  try {
    const payload = validateGoatIncomeInput(request.body);
    const animalType = getSaleAnimalType(payload.category);
    if (!animalType) {
      const record = await GoatIncome.create(payload);
      sendSuccess(response, 201, "Goat income created successfully.", record);
      return;
    }

    const priorRequest = await GoatIncome.findOne({
      requestId: payload.requestId,
    });
    if (priorRequest) {
      sendSuccess(response, 200, "This sale request was already applied.", priorRequest);
      return;
    }
    await getOrCreateGoatCount();

    try {
      const record = await withMongoTransaction(async (session) => {
        const [sale] = await GoatIncome.create(
          [
            {
              ...payload,
              inventoryType: animalType,
              inventoryQuantity: payload.quantitySold,
              inventoryAdjusted: true,
            },
          ],
          { session },
        );
        await adjustInventoryForSale({
          animalType,
          quantitySold: payload.quantitySold,
          action: "sale",
          saleId: sale._id,
          operationId: `sale:${sale.id}:v0`,
          saleDate: payload.date,
          session,
        });
        return sale;
      });
      sendSuccess(response, 201, "Goat income created successfully.", record);
    } catch (error) {
      if (error?.code === 11000) {
        const appliedRequest = await GoatIncome.findOne({
          requestId: payload.requestId,
        });
        if (appliedRequest) {
          sendSuccess(response, 200, "This sale request was already applied.", appliedRequest);
          return;
        }
      }
      throw error;
    }
  } catch (error) {
    next(error);
  }
}

async function updateGoatIncome(request, response, next) {
  try {
    const { id } = request.params;
    if (!isValidGoatFinanceId(id)) {
      return response.status(400).json({
        success: false,
        message: "Invalid Goat income identifier.",
      });
    }

    const payload = validateGoatIncomeInput(request.body);
    const animalType = getSaleAnimalType(payload.category);
    const existing = await GoatIncome.findById(id);
    if (!existing) {
      return response.status(404).json({
        success: false,
        message: "Goat income not found.",
      });
    }
    if (existing.voidedAt) {
      return response.status(409).json({
        success: false,
        message: "A voided sale cannot be edited.",
      });
    }

    const needsInventoryTransaction =
      existing.inventoryAdjusted ||
      isSaleCategory(existing.category) ||
      Boolean(animalType);
    if (!needsInventoryTransaction) {
      Object.assign(existing, payload);
      await existing.save();
      sendSuccess(response, 200, "Goat income updated successfully.", existing);
      return;
    }
    await getOrCreateGoatCount();

    const updated = await withMongoTransaction(async (session) => {
      const record = await GoatIncome.findById(id).session(session);
      if (!record) {
        return null;
      }
      if (record.voidedAt) {
        throw Object.assign(new Error("A voided sale cannot be edited."), {
          statusCode: 409,
        });
      }
      const revision = record.__v + 1;
      if (record.inventoryAdjusted) {
        await adjustInventoryForSale({
          animalType: record.inventoryType,
          quantitySold: record.inventoryQuantity,
          action: "reversal",
          saleId: record._id,
          operationId: `sale:${record.id}:v${revision}:reverse`,
          saleDate: record.date,
          session,
        });
      }
      if (animalType) {
        await adjustInventoryForSale({
          animalType,
          quantitySold: payload.quantitySold,
          action: "edit",
          saleId: record._id,
          operationId: `sale:${record.id}:v${revision}:apply`,
          saleDate: payload.date,
          session,
        });
      }

      if (isSaleCategory(record.category) || animalType) {
        record.financialHistory.push({
          date: record.date,
          category: record.category,
          quantitySold: record.quantitySold ?? null,
          amount: record.amount,
          notes: record.notes,
          changedAt: new Date(),
        });
      }
      Object.assign(record, payload);
      record.inventoryAdjusted = Boolean(animalType);
      record.inventoryType = animalType ?? undefined;
      record.inventoryQuantity = animalType ? payload.quantitySold : undefined;
      await record.save({ session });
      return record;
    });
    if (!updated) {
      return response.status(404).json({
        success: false,
        message: "Goat income not found.",
      });
    }
    sendSuccess(response, 200, "Goat income updated successfully.", updated);
  } catch (error) {
    next(error);
  }
}

async function deleteGoatIncome(request, response, next) {
  try {
    const { id } = request.params;
    if (!isValidGoatFinanceId(id)) {
      return response.status(400).json({
        success: false,
        message: "Invalid Goat income identifier.",
      });
    }
    const existing = await GoatIncome.findById(id);
    if (!existing) {
      return response.status(404).json({
        success: false,
        message: "Goat income not found.",
      });
    }
    if (existing.voidedAt) {
      return response.status(409).json({
        success: false,
        message: "This sale has already been voided.",
      });
    }
    if (!existing.inventoryAdjusted && !isSaleCategory(existing.category)) {
      const deleted = await GoatIncome.findOneAndDelete({
        _id: existing._id,
        __v: existing.__v,
      });
      if (!deleted) {
        return response.status(409).json({
          success: false,
          message: "Goat income changed during deletion. Reload and retry.",
        });
      }
      sendSuccess(response, 200, "Goat income deleted successfully.", {
        id: existing.id,
      });
      return;
    }

    await getOrCreateGoatCount();
    await withMongoTransaction(async (session) => {
      const sale = await GoatIncome.findById(id).session(session);
      if (!sale) {
        return;
      }
      if (sale.voidedAt) {
        throw Object.assign(new Error("This sale has already been voided."), {
          statusCode: 409,
        });
      }
      if (sale.inventoryAdjusted) {
        await adjustInventoryForSale({
          animalType: sale.inventoryType,
          quantitySold: sale.inventoryQuantity,
          action: "reversal",
          saleId: sale._id,
          operationId: `sale:${sale.id}:v${sale.__v + 1}:void`,
          saleDate: sale.date,
          session,
        });
      }
      sale.voidedAt = new Date();
      sale.inventoryAdjusted = false;
      await sale.save({ session });
    });
    sendSuccess(response, 200, "Goat sale voided; its financial history was retained.", {
      id: existing.id,
    });
  } catch (error) {
    next(error);
  }
}

export const goatIncomeHandlers = {
  ...baseGoatIncomeHandlers,
  create: createGoatIncome,
  update: updateGoatIncome,
  remove: deleteGoatIncome,
};

export const goatExpenseHandlers = createTransactionHandlers({
  Model: GoatExpense,
  label: "Goat expense",
  validate: validateGoatExpenseInput,
});
