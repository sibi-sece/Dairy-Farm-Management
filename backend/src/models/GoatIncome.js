import mongoose from "mongoose";

const financialRevisionSchema = new mongoose.Schema(
  {
    date: { type: Date, required: true },
    category: { type: String, required: true },
    quantitySold: { type: Number, default: null },
    amount: { type: Number, required: true },
    notes: { type: String, default: "" },
    changedAt: { type: Date, required: true },
  },
  { _id: false },
);

const goatIncomeSchema = new mongoose.Schema(
  {
    date: {
      type: Date,
      required: [true, "Income date is required."],
    },
    category: {
      type: String,
      required: [true, "Income category is required."],
      trim: true,
      maxlength: [100, "Income category cannot exceed 100 characters."],
    },
    requestId: {
      type: String,
      trim: true,
      maxlength: [100, "Request identifier cannot exceed 100 characters."],
      default: undefined,
    },
    description: {
      type: String,
      trim: true,
      maxlength: [200, "Description cannot exceed 200 characters."],
      default: "",
    },
    quantity: {
      type: Number,
      min: [Number.MIN_VALUE, "Quantity must be greater than zero."],
    },
    quantitySold: {
      type: Number,
      min: [1, "Quantity sold must be a positive whole number."],
      validate: {
        validator(value) {
          return value === undefined || Number.isInteger(value);
        },
        message: "Quantity sold must be a positive whole number.",
      },
    },
    inventoryType: {
      type: String,
      enum: ["adult", "kid"],
      default: undefined,
    },
    inventoryQuantity: {
      type: Number,
      min: [1, "Inventory quantity must be a positive whole number."],
      validate: {
        validator(value) {
          return value === undefined || Number.isInteger(value);
        },
        message: "Inventory quantity must be a positive whole number.",
      },
    },
    inventoryAdjusted: {
      type: Boolean,
      default: false,
    },
    financialHistory: {
      type: [financialRevisionSchema],
      default: [],
    },
    voidedAt: {
      type: Date,
      default: null,
    },
    unit: {
      type: String,
      enum: {
        values: ["kg", "litre", "number", "other"],
        message: "Unit must be kg, litre, number, or other.",
      },
    },
    amount: {
      type: Number,
      required: [true, "Amount is required."],
      min: [0, "Amount cannot be negative."],
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [500, "Notes cannot exceed 500 characters."],
      default: "",
    },
  },
  {
    timestamps: true,
    optimisticConcurrency: true,
    toJSON: {
      virtuals: true,
      transform(_document, result) {
        result.id = result._id.toString();
        delete result._id;
        delete result.__v;
        return result;
      },
    },
  },
);

goatIncomeSchema.index({ date: -1, createdAt: -1 });
goatIncomeSchema.index(
  { requestId: 1 },
  { unique: true, sparse: true, name: "unique_goat_income_request" },
);

const GoatIncome = mongoose.model("GoatIncome", goatIncomeSchema);

export default GoatIncome;
