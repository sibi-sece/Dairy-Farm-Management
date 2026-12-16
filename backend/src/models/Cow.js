import mongoose from "mongoose";
import { calculateCowAge } from "../utils/cowAge.js";

const cowSchema = new mongoose.Schema(
  {
    cowId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    name: {
      type: String,
      required: [true, "Cow name is required."],
      trim: true,
      maxlength: [100, "Cow name cannot exceed 100 characters."],
    },
    photoUrl: {
      type: String,
      trim: true,
      default: null,
    },
    breed: {
      type: String,
      required: [true, "Breed is required."],
      trim: true,
      maxlength: [100, "Breed cannot exceed 100 characters."],
    },
    dateOfBirth: {
      type: Date,
      default: null,
    },
    ageAtRegistration: {
      type: Number,
      min: [0, "Age at registration cannot be negative."],
      default: null,
    },
    ageRecordedAt: {
      type: Date,
      default: null,
    },
    registrationDate: {
      type: Date,
      required: true,
      default: Date.now,
      immutable: true,
    },
    ownershipType: {
      type: String,
      required: [true, "Ownership type is required."],
      enum: {
        values: ["Own Born", "Purchased"],
        message: "Ownership type must be Own Born or Purchased.",
      },
    },
    purchasePrice: {
      type: Number,
      min: [0, "Purchase price cannot be negative."],
      default: null,
    },
    purchaseDate: {
      type: Date,
      default: null,
    },
    previousCalfCount: {
      type: Number,
      required: true,
      min: [0, "Previous calf count cannot be negative."],
      validate: {
        validator: Number.isInteger,
        message: "Previous calf count must be a whole number.",
      },
      default: 0,
    },
    mother: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Cow",
      default: null,
      index: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform(_document, result) {
        delete result._id;
        delete result.__v;
        return result;
      },
    },
  },
);

cowSchema.virtual("age").get(function getCowAge() {
  return calculateCowAge(this);
});

const Cow = mongoose.model("Cow", cowSchema);

export default Cow;
