import Cow from "../models/Cow.js";
import { isValidObjectId } from "../utils/cowValidation.js";

function sendSuccess(response, statusCode, message, data) {
  response.status(statusCode).json({
    success: true,
    message,
    data,
  });
}

function relationshipError(statusCode, message) {
  return Object.assign(new Error(message), { statusCode });
}

async function findCow(id, role) {
  const cow = await Cow.findById(id);
  if (!cow) {
    throw relationshipError(404, `${role} cow not found.`);
  }
  return cow;
}

async function ensureNoCircularRelationship(mother, calf) {
  let ancestor = mother;
  const visited = new Set();

  while (ancestor) {
    if (ancestor._id.equals(calf._id)) {
      throw relationshipError(
        400,
        "This relationship would create a circular mother-calf link.",
      );
    }

    const ancestorId = ancestor._id.toString();
    if (visited.has(ancestorId)) {
      throw relationshipError(
        409,
        "An existing circular mother-calf relationship must be corrected first.",
      );
    }
    visited.add(ancestorId);

    ancestor = ancestor.mother
      ? await Cow.findById(ancestor.mother).select("_id mother")
      : null;
  }
}

export async function getCowRelationships(request, response, next) {
  try {
    const { id } = request.params;
    if (!isValidObjectId(id)) {
      return response.status(400).json({
        success: false,
        message: "Invalid cow identifier.",
      });
    }

    const cow = await Cow.findById(id).populate({
      path: "mother",
      select: "cowId name",
    });
    if (!cow) {
      return response.status(404).json({
        success: false,
        message: "Cow not found.",
      });
    }

    const calves = await Cow.find({ mother: cow._id }).sort({
      registrationDate: 1,
      cowId: 1,
    });
    const linkedCalfCount = calves.length;

    sendSuccess(response, 200, "Cow relationships retrieved successfully.", {
      mother: cow.mother
        ? {
            id: cow.mother._id.toString(),
            cowId: cow.mother.cowId,
            name: cow.mother.name,
          }
        : null,
      calves: calves.map((calf) => ({
        id: calf._id.toString(),
        cowId: calf.cowId,
        name: calf.name,
        breed: calf.breed,
        age: calf.age,
      })),
      previousCalfCount: cow.previousCalfCount,
      linkedCalfCount,
      totalCalfCount: cow.previousCalfCount + linkedCalfCount,
    });
  } catch (error) {
    next(error);
  }
}

export async function linkCalfToMother(request, response, next) {
  try {
    const { motherId } = request.params;
    const { calfId } = request.body ?? {};

    if (!isValidObjectId(motherId) || !isValidObjectId(calfId)) {
      return response.status(400).json({
        success: false,
        message: "Mother and calf identifiers must be valid Cow ObjectIds.",
      });
    }
    if (motherId === calfId) {
      return response.status(400).json({
        success: false,
        message: "A cow cannot be linked as its own mother.",
      });
    }

    const [mother, calf] = await Promise.all([
      findCow(motherId, "Mother"),
      findCow(calfId, "Calf"),
    ]);

    if (calf.mother) {
      const message = calf.mother.equals(mother._id)
        ? "This calf is already linked to this mother."
        : "This calf is already linked to another mother.";
      return response.status(409).json({
        success: false,
        message,
      });
    }

    await ensureNoCircularRelationship(mother, calf);

    const linkedCalf = await Cow.findOneAndUpdate(
      { _id: calf._id, mother: null },
      { $set: { mother: mother._id } },
      { new: true, runValidators: true },
    );

    if (!linkedCalf) {
      const currentCalf = await Cow.findById(calf._id);
      const message =
        currentCalf?.mother?.equals(mother._id)
          ? "This calf is already linked to this mother."
          : "This calf is already linked to another mother.";
      return response.status(409).json({
        success: false,
        message,
      });
    }

    sendSuccess(response, 201, "Calf linked to mother successfully.", linkedCalf);
  } catch (error) {
    next(error);
  }
}

export async function unlinkCalfFromMother(request, response, next) {
  try {
    const { motherId, calfId } = request.params;
    if (!isValidObjectId(motherId) || !isValidObjectId(calfId)) {
      return response.status(400).json({
        success: false,
        message: "Mother and calf identifiers must be valid Cow ObjectIds.",
      });
    }

    const [mother, calf] = await Promise.all([
      findCow(motherId, "Mother"),
      findCow(calfId, "Calf"),
    ]);

    if (!calf.mother?.equals(mother._id)) {
      return response.status(404).json({
        success: false,
        message: "This calf is not linked to the specified mother.",
      });
    }

    const unlinkedCalf = await Cow.findOneAndUpdate(
      { _id: calf._id, mother: mother._id },
      { $set: { mother: null } },
      { new: true, runValidators: true },
    );

    if (!unlinkedCalf) {
      return response.status(409).json({
        success: false,
        message: "The mother-calf relationship changed before it could be removed.",
      });
    }

    sendSuccess(response, 200, "Calf unlinked from mother successfully.", {
      motherId: mother.id,
      calf: unlinkedCalf,
    });
  } catch (error) {
    next(error);
  }
}
