import SemenColourMapping from "../models/SemenColourMapping.js";
import { isValidObjectId } from "../utils/cowValidation.js";
import { validateSemenColourMappingInput } from "../utils/inseminationValidation.js";

function sendSuccess(response, statusCode, message, data) {
  response.status(statusCode).json({
    success: true,
    message,
    data,
  });
}

export async function getSemenColourMappings(_request, response, next) {
  try {
    const mappings = await SemenColourMapping.find().sort({ tubeColour: 1 });
    sendSuccess(response, 200, "Semen colour mappings retrieved successfully.", mappings);
  } catch (error) {
    next(error);
  }
}

export async function createSemenColourMapping(request, response, next) {
  try {
    const payload = validateSemenColourMappingInput(request.body);
    const mapping = await SemenColourMapping.create(payload);
    sendSuccess(response, 201, "Semen colour mapping created successfully.", mapping);
  } catch (error) {
    next(error);
  }
}

export async function updateSemenColourMapping(request, response, next) {
  try {
    const { id } = request.params;
    if (!isValidObjectId(id)) {
      return response.status(400).json({
        success: false,
        message: "Invalid semen colour mapping identifier.",
      });
    }

    const mapping = await SemenColourMapping.findById(id);
    if (!mapping) {
      return response.status(404).json({
        success: false,
        message: "Semen colour mapping not found.",
      });
    }

    Object.assign(mapping, validateSemenColourMappingInput(request.body));
    await mapping.save();
    sendSuccess(response, 200, "Semen colour mapping updated successfully.", mapping);
  } catch (error) {
    next(error);
  }
}

export async function deleteSemenColourMapping(request, response, next) {
  try {
    const { id } = request.params;
    if (!isValidObjectId(id)) {
      return response.status(400).json({
        success: false,
        message: "Invalid semen colour mapping identifier.",
      });
    }

    const mapping = await SemenColourMapping.findByIdAndDelete(id);
    if (!mapping) {
      return response.status(404).json({
        success: false,
        message: "Semen colour mapping not found.",
      });
    }

    sendSuccess(response, 200, "Semen colour mapping deleted successfully.", {
      id: mapping.id,
    });
  } catch (error) {
    next(error);
  }
}
