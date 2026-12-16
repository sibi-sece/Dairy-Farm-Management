import mongoose from "mongoose";

const cowExpenseSchema = new mongoose.Schema(
  {
    date: {
      type: Date,
      required: [true, "Expense date is required."],
    },
    name: {
      type: String,
      required: [true, "Expense name is required."],
      trim: true,
      maxlength: [100, "Expense name cannot exceed 100 characters."],
    },
    quantity: {
      type: Number,
      required: [true, "Quantity is required."],
      min: [Number.MIN_VALUE, "Quantity must be greater than zero."],
    },
    unit: {
      type: String,
      required: [true, "Unit is required."],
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
    cowId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Cow",
      default: undefined,
    },
    cowIdentifier: {
      type: String,
      trim: true,
      default: null,
    },
  },
  {
    timestamps: true,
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

cowExpenseSchema.index({ date: -1, createdAt: -1 });
cowExpenseSchema.index(
  { cowId: 1 },
  { unique: true, sparse: true, name: "unique_cow_purchase_expense" },
);

const CowExpense = mongoose.model("CowExpense", cowExpenseSchema);

export default CowExpense;
