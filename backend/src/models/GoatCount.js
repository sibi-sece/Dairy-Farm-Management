import mongoose from "mongoose";

const goatCountHistorySchema = new mongoose.Schema(
  {
    previousCount: { type: Number, required: true, min: 0 },
    newCount: { type: Number, required: true, min: 0 },
    difference: { type: Number, required: true },
    actionType: {
      type: String,
      required: true,
      enum: [
        "Add",
        "Decrease",
        "Manual Edit",
        "Goat Sale",
        "Kid Sale",
        "Sale Reversal",
        "Sale Edit",
      ],
    },
    operationId: { type: String, required: true, maxlength: 100 },
    saleId: { type: String, default: null, maxlength: 100 },
    quantitySold: { type: Number, min: 1, default: null },
    date: { type: Date, default: null },
    notes: { type: String, trim: true, maxlength: 500, default: "" },
  },
  { timestamps: true },
);

const inventoryHistorySchema = new mongoose.Schema(
  {
    previousCount: { type: Number, required: true, min: 0 },
    newCount: { type: Number, required: true, min: 0 },
    difference: { type: Number, required: true },
    actionType: {
      type: String,
      required: true,
      enum: ["Add", "Decrease", "Manual Edit", "Goat Sale", "Kid Sale", "Sale Reversal", "Sale Edit"],
    },
    operationId: { type: String, required: true, maxlength: 100 },
    saleId: { type: String, default: null, maxlength: 100 },
    quantitySold: { type: Number, min: 1, default: null },
    date: { type: Date, default: null },
    notes: { type: String, trim: true, maxlength: 500, default: "" },
  },
  { timestamps: true },
);

const goatCountSchema = new mongoose.Schema(
  {
    singletonKey: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
      default: "farm-goat-count",
    },
    currentCount: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "Goat count must be a whole number.",
      },
      default: 0,
    },
    adultGoatCount: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "Adult goat count must be a whole number.",
      },
      default: 0,
    },
    kidCount: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "Kid count must be a whole number.",
      },
      default: 0,
    },
    history: {
      type: [goatCountHistorySchema],
      default: [],
    },
    adultHistory: {
      type: [inventoryHistorySchema],
      default: [],
    },
    kidHistory: {
      type: [inventoryHistorySchema],
      default: [],
    },
  },
  { timestamps: true },
);

export default mongoose.model("GoatCount", goatCountSchema);
