import { uploadCowPhoto } from "../config/cloudinary.js";
import Cow from "../models/Cow.js";
import CowExpense from "../models/CowExpense.js";
import Insemination from "../models/Insemination.js";
import { withMongoTransactionOrFallback } from "../utils/mongoTransactions.js";
import { generateCowId } from "../utils/cowId.js";
import {
  isValidObjectId,
  validateCowInput,
} from "../utils/cowValidation.js";
import { hasSupportedImageSignature } from "../utils/imageValidation.js";

function sendSuccess(response, statusCode, message, data) {
  response.status(statusCode).json({
    success: true,
    message,
    data,
  });
}

function createCowDocument(payload, photoUrl) {
  return {
    ...payload,
    cowId: generateCowId(),
    photoUrl,
  };
}

async function createCowWithUniqueId(payload, photoUrl, session) {
  for (let attempt = 0; attempt < (session ? 1 : 5); attempt += 1) {
    try {
      if (session) {
        const [cow] = await Cow.create(
          [createCowDocument(payload, photoUrl)],
          { session },
        );
        return cow;
      }
      return await Cow.create(createCowDocument(payload, photoUrl));
    } catch (error) {
      if (error?.code !== 11000 || attempt === 4 || session) {
        throw error;
      }
    }
  }

  throw new Error("Unable to generate a unique Cow ID.");
}

function purchaseExpenseData(cow) {
  return {
    date: cow.purchaseDate,
    name: "Cow Purchase",
    quantity: 1,
    unit: "number",
    amount: cow.purchasePrice,
    notes: `Purchase expense for ${cow.cowId}.`,
    cowId: cow._id,
    cowIdentifier: cow.cowId,
  };
}

async function addPurchaseExpense(cow, session) {
  const data = purchaseExpenseData(cow);
  if (session) {
    const [expense] = await CowExpense.create([data], { session });
    return expense;
  }
  return CowExpense.create(data);
}

async function createCowAndPurchaseExpense(payload, photoUrl) {
  return withMongoTransactionOrFallback(
    async (session) => {
      const cow = await createCowWithUniqueId(payload, photoUrl, session);
      if (cow.ownershipType === "Purchased") {
        await addPurchaseExpense(cow, session);
      }
      return cow;
    },
    async () => {
      const cow = await createCowWithUniqueId(payload, photoUrl);
      if (cow.ownershipType !== "Purchased") {
        return cow;
      }
      try {
        await addPurchaseExpense(cow);
        return cow;
      } catch (error) {
        await cow.deleteOne();
        throw error;
      }
    },
  );
}

export async function createCow(request, response, next) {
  try {
    const payload = validateCowInput(request.body);

    if (
      request.file &&
      !hasSupportedImageSignature(request.file.buffer)
    ) {
      throw new Error("Cow photo content must be a valid JPG, JPEG, or PNG.");
    }

    const photoUrl = request.file
      ? await uploadCowPhoto(request.file.buffer)
      : null;
    const cow = await createCowAndPurchaseExpense(payload, photoUrl);

    sendSuccess(response, 201, "Cow registered successfully.", cow);
  } catch (error) {
    next(error);
  }
}

export async function getCows(_request, response, next) {
  try {
    const cows = await Cow.find().sort({ registrationDate: -1 });
    sendSuccess(response, 200, "Cows retrieved successfully.", cows);
  } catch (error) {
    next(error);
  }
}

export async function getCowById(request, response, next) {
  try {
    if (!isValidObjectId(request.params.id)) {
      return response.status(400).json({
        success: false,
        message: "Invalid cow identifier.",
      });
    }

    const cow = await Cow.findById(request.params.id);

    if (!cow) {
      return response.status(404).json({
        success: false,
        message: "Cow not found.",
      });
    }

    sendSuccess(response, 200, "Cow retrieved successfully.", cow);
  } catch (error) {
    next(error);
  }
}

export async function updateCow(request, response, next) {
  try {
    if (!isValidObjectId(request.params.id)) {
      return response.status(400).json({
        success: false,
        message: "Invalid cow identifier.",
      });
    }

    const payload = validateCowInput(request.body, { isUpdate: true });

    if (request.file) {
      if (!hasSupportedImageSignature(request.file.buffer)) {
        throw new Error(
          "Cow photo content must be a valid JPG, JPEG, or PNG.",
        );
      }

      payload.photoUrl = await uploadCowPhoto(request.file.buffer);
    }

    const updatedCow = await withMongoTransactionOrFallback(
      async (session) => {
        const existingCow = await Cow.findById(request.params.id).session(session);
        if (!existingCow) {
          return null;
        }
        const expense = await CowExpense.findOne({ cowId: existingCow._id }).session(session);
        Object.assign(existingCow, payload);
        await existingCow.save({ session });

        if (existingCow.ownershipType === "Purchased") {
          if (expense) {
            Object.assign(expense, purchaseExpenseData(existingCow));
            await expense.save({ session });
          } else {
            await addPurchaseExpense(existingCow, session);
          }
        } else if (expense) {
          expense.cowIdentifier = existingCow.cowId;
          expense.cowId = undefined;
          await expense.save({ session });
        }
        return existingCow;
      },
      async () => {
        const existingCow = await Cow.findById(request.params.id);
        if (!existingCow) {
          return null;
        }
        const previousValues = existingCow.toObject();
        const expense = await CowExpense.findOne({ cowId: existingCow._id });
        const previousExpenseValues = expense?.toObject();
        let createdExpense;

        if (payload.ownershipType === "Purchased") {
          if (expense) {
            Object.assign(expense, {
              date: payload.purchaseDate,
              name: "Cow Purchase",
              quantity: 1,
              unit: "number",
              amount: payload.purchasePrice,
              cowIdentifier: existingCow.cowId,
            });
            await expense.save();
          } else {
            Object.assign(existingCow, payload);
            createdExpense = await addPurchaseExpense(existingCow);
          }
        } else if (expense) {
          expense.cowIdentifier = existingCow.cowId;
          expense.cowId = undefined;
          await expense.save();
        }

        Object.assign(existingCow, payload);
        try {
          await existingCow.save();
        } catch (error) {
          if (createdExpense) {
            await createdExpense.deleteOne();
          } else if (expense && previousExpenseValues) {
            for (const [key, value] of Object.entries(previousExpenseValues)) {
              if (!["_id", "__v", "createdAt", "updatedAt"].includes(key)) {
                expense.set(key, value);
              }
            }
            await expense.save();
          }
          for (const key of Object.keys(payload)) {
            existingCow.set(key, previousValues[key]);
          }
          throw error;
        }
        return existingCow;
      },
    );

    if (!updatedCow) {
      return response.status(404).json({
        success: false,
        message: "Cow not found.",
      });
    }
    sendSuccess(response, 200, "Cow updated successfully.", updatedCow);
  } catch (error) {
    next(error);
  }
}

export async function deleteCow(request, response, next) {
  try {
    if (!isValidObjectId(request.params.id)) {
      return response.status(400).json({
        success: false,
        message: "Invalid cow identifier.",
      });
    }

    const deletedCow = await withMongoTransactionOrFallback(
      async (session) => {
        const cow = await Cow.findById(request.params.id).session(session);
        if (!cow) {
          return null;
        }
        const expense = await CowExpense.findOne({ cowId: cow._id }).session(session);
        if (expense) {
          expense.cowIdentifier = cow.cowId;
          expense.cowId = undefined;
          await expense.save({ session });
        }
        await Insemination.updateMany(
          { cow: cow._id },
          {
            $set: {
              cow: null,
              cowIdentifier: cow.cowId,
              cowName: cow.name,
            },
          },
          { session },
        );
        await Cow.updateMany(
          { mother: cow._id },
          { $set: { mother: null } },
          { session },
        );
        await cow.deleteOne({ session });
        return cow;
      },
      async () => {
        const cow = await Cow.findById(request.params.id);
        if (!cow) {
          return null;
        }
        const expense = await CowExpense.findOne({ cowId: cow._id });
        const inseminations = await Insemination.find({ cow: cow._id });
        const children = await Cow.find({ mother: cow._id }).select("_id");
        const previousInseminationValues = inseminations.map((record) => ({
          record,
          cow: record.cow,
          cowIdentifier: record.cowIdentifier,
          cowName: record.cowName,
        }));
        let expenseDetached = false;
        const detachedInseminations = [];
        let childrenUnlinked = false;
        try {
          if (expense) {
            expense.cowIdentifier = cow.cowId;
            expense.cowId = undefined;
            await expense.save();
            expenseDetached = true;
          }
          for (const record of inseminations) {
            record.cow = null;
            record.cowIdentifier = cow.cowId;
            record.cowName = cow.name;
            await record.save();
            detachedInseminations.push(record);
          }
          await Cow.updateMany({ mother: cow._id }, { $set: { mother: null } });
          childrenUnlinked = true;
          await cow.deleteOne();
        } catch (error) {
          if (expense && expenseDetached) {
            expense.cowId = cow._id;
            await expense.save();
          }
          for (const { record, cow: previousCow, cowIdentifier, cowName } of
            previousInseminationValues) {
            if (!detachedInseminations.includes(record)) {
              continue;
            }
            record.cow = previousCow;
            record.cowIdentifier = cowIdentifier;
            record.cowName = cowName;
            await record.save();
          }
          if (childrenUnlinked && children.length) {
            await Cow.updateMany(
              { _id: { $in: children.map((child) => child._id) } },
              { $set: { mother: cow._id } },
            );
          }
          throw error;
        }
        return cow;
      },
    );
    if (!deletedCow) {
      return response.status(404).json({
        success: false,
        message: "Cow not found.",
      });
    }
    sendSuccess(response, 200, "Cow deleted successfully.", {
      id: deletedCow.id,
    });
  } catch (error) {
    next(error);
  }
}
