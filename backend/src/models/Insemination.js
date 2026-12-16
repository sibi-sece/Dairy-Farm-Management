import mongoose from "mongoose";

const inseminationSchema = new mongoose.Schema(
  {
    cow: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Cow",
      index: true,
      default: null,
    },
    cowIdentifier: {
      type: String,
      trim: true,
      default: null,
    },
    cowName: {
      type: String,
      trim: true,
      default: null,
    },
    doctorName: {
      type: String,
      required: [true, "Doctor name is required."],
      trim: true,
      maxlength: [120, "Doctor name cannot exceed 120 characters."],
    },
    tubeColour: {
      type: String,
      required: [true, "Semen tube colour is required."],
      trim: true,
      maxlength: [60, "Semen tube colour cannot exceed 60 characters."],
    },
    breed: {
      type: String,
      required: [true, "Breed is required."],
      trim: true,
      maxlength: [100, "Breed cannot exceed 100 characters."],
    },
    inseminationDate: {
      type: Date,
      required: [true, "Insemination date is required."],
    },
    attemptNumber: {
      type: Number,
      required: [true, "Attempt number is required."],
      enum: {
        values: [1, 2, 3, 4],
        message: "Attempt number must be between 1 and 4.",
      },
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [1000, "Notes cannot exceed 1000 characters."],
      default: "",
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

inseminationSchema.index({ cow: 1, inseminationDate: -1 });

const Insemination = mongoose.model("Insemination", inseminationSchema);

export default Insemination;
