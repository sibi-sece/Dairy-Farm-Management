import GoatCount from "../models/GoatCount.js";
import {
  applyManualInventoryChange,
  getOrCreateGoatCount,
} from "../utils/goatInventory.js";
import {
  calculateGoatCountChange,
  validateGoatUpdateInput,
} from "../utils/goatCountValidation.js";

function sendCount(response, statusCode, message, document) {
  response.status(statusCode).json({
    success: true,
    message,
    data: {
      id: document.id,
      currentCount: document.currentCount,
      adultGoatCount: document.adultGoatCount,
      kidCount: document.kidCount,
      totalGoatCount: document.adultGoatCount + document.kidCount,
      legacyCountUnassigned:
        document.currentCount > 0 &&
        document.adultGoatCount === 0 &&
        document.kidCount === 0 &&
        document.adultHistory.length === 0 &&
        document.kidHistory.length === 0,
    },
  });
}

function historyData(document) {
  return [...document.history]
    .sort(
      (left, right) =>
        new Date(right.createdAt ?? 0) - new Date(left.createdAt ?? 0),
    )
    .map((entry) => ({
      id: entry.id,
      previousCount: entry.previousCount,
      newCount: entry.newCount,
      difference: entry.difference,
      actionType: entry.actionType,
      saleId: entry.saleId,
      quantitySold: entry.quantitySold,
      date: entry.date,
      notes: entry.notes,
      createdAt: entry.createdAt,
    }));
}

export async function getGoatCount(_request, response, next) {
  try {
    const document = await getOrCreateGoatCount();
    sendCount(response, 200, "Goat count retrieved successfully.", document);
  } catch (error) {
    next(error);
  }
}

export async function getGoatCountHistory(_request, response, next) {
  try {
    const document = await getOrCreateGoatCount();
    response.status(200).json({
      success: true,
      message: "Goat count history retrieved successfully.",
      data: historyData(document),
    });
  } catch (error) {
    next(error);
  }
}

async function applyCountUpdate(request, response, next, actionType) {
  try {
    const countType = actionType === "Manual Edit" ? "edit" : "change";
    const values = validateGoatUpdateInput(request.body, countType);
    const document = await getOrCreateGoatCount();

    const duplicate = document.history.find(
      (entry) => entry.operationId === values.operationId,
    );
    if (duplicate) {
      sendCount(response, 200, "This goat count update was already applied.", document);
      return;
    }

    const { previousCount, newCount, difference } =
      calculateGoatCountChange(
        document.currentCount,
        values.count,
        actionType,
      );

    const historyEntry = {
      previousCount,
      newCount,
      difference,
      actionType,
      operationId: values.operationId,
      notes: values.notes,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const updated = await GoatCount.findOneAndUpdate(
      {
        singletonKey: "farm-goat-count",
        "history.operationId": { $ne: values.operationId },
      },
      {
        $set: { currentCount: newCount },
        $push: { history: historyEntry },
      },
      { new: true, runValidators: true },
    );

    if (!updated) {
      const existing = await getOrCreateGoatCount();
      sendCount(response, 200, "This goat count update was already applied.", existing);
      return;
    }

    sendCount(
      response,
      200,
      actionType === "Manual Edit"
        ? "Goat count updated successfully."
        : actionType === "Add"
          ? "Goats added successfully."
          : "Goats decreased successfully.",
      updated,
    );
  } catch (error) {
    next(error);
  }
}

export async function addGoats(request, response, next) {
  await applyCountUpdate(request, response, next, "Add");
}

export async function decreaseGoats(request, response, next) {
  await applyCountUpdate(request, response, next, "Decrease");
}

export async function editGoatCount(request, response, next) {
  await applyCountUpdate(request, response, next, "Manual Edit");
}

export async function getGoatInventoryHistory(request, response, next) {
  try {
    const animalType = request.params.animalType;
    if (!["adult", "kid"].includes(animalType)) {
      return response.status(400).json({
        success: false,
        message: "Inventory history type must be adult or kid.",
      });
    }
    const document = await getOrCreateGoatCount();
    const field = animalType === "adult" ? "adultHistory" : "kidHistory";
    response.status(200).json({
      success: true,
      message: "Goat inventory history retrieved successfully.",
      data: [...document[field]]
        .sort(
          (left, right) =>
            new Date(right.createdAt ?? 0) - new Date(left.createdAt ?? 0),
        )
        .map((entry) => ({
          id: entry.id,
          previousCount: entry.previousCount,
          newCount: entry.newCount,
          difference: entry.difference,
          actionType: entry.actionType,
          operationId: entry.operationId,
          saleId: entry.saleId,
          quantitySold: entry.quantitySold,
          date: entry.date,
          notes: entry.notes,
          createdAt: entry.createdAt,
        })),
    });
  } catch (error) {
    next(error);
  }
}

async function applyInventoryUpdate(request, response, next, animalType, actionType) {
  try {
    const countType = actionType === "Manual Edit" ? "edit" : "change";
    const values = validateGoatUpdateInput(request.body, countType);
    const result = await applyManualInventoryChange({
      animalType,
      count: values.count,
      actionType,
      operationId: values.operationId,
      notes: values.notes,
    });
    sendCount(
      response,
      200,
      result.alreadyApplied
        ? "This goat inventory update was already applied."
        : `${animalType === "adult" ? "Adult goat" : "Kid"} count updated successfully.`,
      result.document,
    );
  } catch (error) {
    next(error);
  }
}

export const addAdultGoats = (request, response, next) =>
  applyInventoryUpdate(request, response, next, "adult", "Add");

export const decreaseAdultGoats = (request, response, next) =>
  applyInventoryUpdate(request, response, next, "adult", "Decrease");

export const editAdultGoatCount = (request, response, next) =>
  applyInventoryUpdate(request, response, next, "adult", "Manual Edit");

export const addKids = (request, response, next) =>
  applyInventoryUpdate(request, response, next, "kid", "Add");

export const decreaseKids = (request, response, next) =>
  applyInventoryUpdate(request, response, next, "kid", "Decrease");

export const editKidCount = (request, response, next) =>
  applyInventoryUpdate(request, response, next, "kid", "Manual Edit");
