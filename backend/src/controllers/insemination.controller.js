import Cow from "../models/Cow.js";
import Insemination from "../models/Insemination.js";
import SemenColourMapping from "../models/SemenColourMapping.js";
import {
  isValidObjectId,
} from "../utils/cowValidation.js";
import {
  normalizeColour,
  validateInseminationInput,
} from "../utils/inseminationValidation.js";

function sendSuccess(response, statusCode, message, data) {
  response.status(statusCode).json({
    success: true,
    message,
    data,
  });
}

async function ensureConfiguredBreedMatches(payload) {
  const mapping = await SemenColourMapping.findOne({
    colourKey: normalizeColour(payload.tubeColour),
  });

  if (mapping && mapping.breed !== payload.breed) {
    throw Object.assign(
      new Error(
        `Tube colour "${mapping.tubeColour}" is mapped to breed "${mapping.breed}".`,
      ),
      { statusCode: 400 },
    );
  }
}

export async function createInsemination(request, response, next) {
  try {
    const { cowId } = request.params;
    if (!isValidObjectId(cowId)) {
      return response.status(400).json({
        success: false,
        message: "Invalid cow identifier.",
      });
    }

    const cow = await Cow.findById(cowId);
    if (!cow) {
      return response.status(404).json({
        success: false,
        message: "Cow not found.",
      });
    }

    const payload = validateInseminationInput(request.body);
    await ensureConfiguredBreedMatches(payload);
    const record = await Insemination.create({ ...payload, cow: cow._id });

    sendSuccess(response, 201, "Insemination record created successfully.", record);
  } catch (error) {
    next(error);
  }
}

export async function getCowInseminations(request, response, next) {
  try {
    const { cowId } = request.params;
    if (!isValidObjectId(cowId)) {
      return response.status(400).json({
        success: false,
        message: "Invalid cow identifier.",
      });
    }

    const cowExists = await Cow.exists({ _id: cowId });
    if (!cowExists) {
      return response.status(404).json({
        success: false,
        message: "Cow not found.",
      });
    }

    const records = await Insemination.find({ cow: cowId }).sort({
      inseminationDate: -1,
      createdAt: -1,
    });
    sendSuccess(response, 200, "Insemination records retrieved successfully.", records);
  } catch (error) {
    next(error);
  }
}

export async function updateInsemination(request, response, next) {
  try {
    const { id } = request.params;
    if (!isValidObjectId(id)) {
      return response.status(400).json({
        success: false,
        message: "Invalid insemination identifier.",
      });
    }

    const record = await Insemination.findById(id);
    if (!record) {
      return response.status(404).json({
        success: false,
        message: "Insemination record not found.",
      });
    }

    const payload = validateInseminationInput(request.body);
    await ensureConfiguredBreedMatches(payload);
    Object.assign(record, payload);
    await record.save();
    sendSuccess(response, 200, "Insemination record updated successfully.", record);
  } catch (error) {
    next(error);
  }
}

export async function deleteInsemination(request, response, next) {
  try {
    const { id } = request.params;
    if (!isValidObjectId(id)) {
      return response.status(400).json({
        success: false,
        message: "Invalid insemination identifier.",
      });
    }

    const record = await Insemination.findByIdAndDelete(id);
    if (!record) {
      return response.status(404).json({
        success: false,
        message: "Insemination record not found.",
      });
    }

    sendSuccess(response, 200, "Insemination record deleted successfully.", {
      id: record.id,
    });
  } catch (error) {
    next(error);
  }
}
