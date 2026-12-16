import GoatCount from "../models/GoatCount.js";
import { calculateGoatCountChange } from "./goatCountValidation.js";

export function calculateInventoryAfterSale(
  currentCount,
  quantitySold,
  action = "sale",
  animalLabel = "goats",
) {
  if (!Number.isInteger(currentCount) || currentCount < 0) {
    throw Object.assign(new Error("Current goat inventory is invalid."), {
      statusCode: 400,
    });
  }
  if (!Number.isInteger(quantitySold) || quantitySold <= 0) {
    throw Object.assign(
      new Error("Quantity sold must be a positive whole number."),
      { statusCode: 400 },
    );
  }
  const newCount =
    action === "reversal"
      ? currentCount + quantitySold
      : currentCount - quantitySold;
  if (newCount < 0) {
    throw Object.assign(
      new Error(
        `Cannot sell ${quantitySold}; only ${currentCount} ${animalLabel} are available.`,
      ),
      { statusCode: 400 },
    );
  }
  return newCount;
}

export async function getOrCreateGoatCount(session) {
  let document;
  try {
    document = await GoatCount.findOneAndUpdate(
      { singletonKey: "farm-goat-count" },
      {
        $setOnInsert: {
          singletonKey: "farm-goat-count",
          currentCount: 0,
          history: [],
          adultGoatCount: 0,
          kidCount: 0,
          adultHistory: [],
          kidHistory: [],
        },
      },
      {
        upsert: true,
        returnDocument: "after",
        setDefaultsOnInsert: true,
        runValidators: true,
        ...(session ? { session } : {}),
      },
    );
  } catch (error) {
    if (error?.code !== 11000 || session) {
      throw error;
    }
    document = await GoatCount.findOne({ singletonKey: "farm-goat-count" });
    if (!document) {
      throw error;
    }
  }

  await GoatCount.updateOne(
    { _id: document._id, adultGoatCount: { $exists: false } },
    { $set: { adultGoatCount: 0 } },
    session ? { session } : {},
  );
  await GoatCount.updateOne(
    { _id: document._id, kidCount: { $exists: false } },
    { $set: { kidCount: 0 } },
    session ? { session } : {},
  );
  return GoatCount.findById(document._id, null, session ? { session } : {});
}

export async function applyManualInventoryChange({
  animalType,
  count,
  actionType,
  operationId,
  notes = "",
  session,
}) {
  const field = animalType === "adult" ? "adultGoatCount" : "kidCount";
  const historyField = animalType === "adult" ? "adultHistory" : "kidHistory";
  const document = await getOrCreateGoatCount(session);
  const priorOperation = document[historyField].find(
    (entry) => entry.operationId === operationId,
  );
  if (priorOperation) {
    return { document, alreadyApplied: true };
  }

  const { previousCount, newCount, difference } = calculateGoatCountChange(
    document[field],
    count,
    actionType,
  );
  const entry = {
    previousCount,
    newCount,
    difference,
    actionType,
    operationId,
    notes,
  };
  const updated = await GoatCount.findOneAndUpdate(
    {
      _id: document._id,
      [field]: previousCount,
      [`${historyField}.operationId`]: { $ne: operationId },
    },
    { $set: { [field]: newCount }, $push: { [historyField]: entry } },
    {
      returnDocument: "after",
      runValidators: true,
      ...(session ? { session } : {}),
    },
  );
  if (!updated) {
    const latest = await getOrCreateGoatCount(session);
    if (latest[historyField].some((item) => item.operationId === operationId)) {
      return { document: latest, alreadyApplied: true };
    }
    throw Object.assign(
      new Error("Goat inventory changed during this update. Reload and retry."),
      { statusCode: 409 },
    );
  }
  return { document: updated, alreadyApplied: false };
}

export async function adjustInventoryForSale({
  animalType,
  quantitySold,
  action,
  saleId,
  operationId,
  saleDate,
  session,
}) {
  const field = animalType === "adult" ? "adultGoatCount" : "kidCount";
  const historyField = animalType === "adult" ? "adultHistory" : "kidHistory";
  const document = await getOrCreateGoatCount(session);
  const previousCount = document[field];
  const newCount = calculateInventoryAfterSale(
    previousCount,
    quantitySold,
    action,
    animalType === "adult" ? "adult goats" : "kids",
  );

  const actionType =
    action === "sale"
      ? animalType === "adult"
        ? "Goat Sale"
        : "Kid Sale"
      : action === "edit"
        ? "Sale Edit"
        : "Sale Reversal";
  const entry = {
    previousCount,
    newCount,
    difference: newCount - previousCount,
    actionType,
    operationId,
    saleId: String(saleId),
    quantitySold,
    date: saleDate,
  };
  const updated = await GoatCount.findOneAndUpdate(
    {
      _id: document._id,
      [field]: previousCount,
      [`${historyField}.operationId`]: { $ne: operationId },
    },
    { $set: { [field]: newCount }, $push: { [historyField]: entry } },
    { returnDocument: "after", runValidators: true, session },
  );
  if (!updated) {
    const latest = await getOrCreateGoatCount(session);
    if (latest[historyField].some((item) => item.operationId === operationId)) {
      return latest;
    }
    throw Object.assign(
      new Error("Goat inventory changed during the sale. Reload and retry."),
      { statusCode: 409 },
    );
  }
  return updated;
}
