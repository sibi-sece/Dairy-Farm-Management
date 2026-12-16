import mongoose from "mongoose";

const semenColourMappingSchema = new mongoose.Schema(
  {
    tubeColour: {
      type: String,
      required: [true, "Semen tube colour is required."],
      trim: true,
      maxlength: [60, "Semen tube colour cannot exceed 60 characters."],
    },
    colourKey: {
      type: String,
      required: true,
      unique: true,
      select: false,
    },
    breed: {
      type: String,
      required: [true, "Breed is required."],
      trim: true,
      maxlength: [100, "Breed cannot exceed 100 characters."],
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform(_document, result) {
        delete result._id;
        delete result.__v;
        delete result.colourKey;
        return result;
      },
    },
  },
);

const SemenColourMapping = mongoose.model(
  "SemenColourMapping",
  semenColourMappingSchema,
);

export default SemenColourMapping;
