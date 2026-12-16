import mongoose from "mongoose";

const goatExpenseSchema = new mongoose.Schema(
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
      min: [Number.MIN_VALUE, "Quantity must be greater than zero."],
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

goatExpenseSchema.index({ date: -1, createdAt: -1 });

const GoatExpense = mongoose.model("GoatExpense", goatExpenseSchema);

export default GoatExpense;
