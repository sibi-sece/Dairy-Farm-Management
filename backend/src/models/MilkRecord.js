import mongoose from "mongoose";

const milkRecordSchema = new mongoose.Schema(
  {
    date: {
      type: Date,
      required: [true, "Date is required."],
    },
    session: {
      type: String,
      required: [true, "Session is required."],
      enum: {
        values: ["Morning", "Evening"],
        message: "Session must be Morning or Evening.",
      },
    },
    litres: {
      type: Number,
      required: [true, "Milk quantity is required."],
      min: [Number.MIN_VALUE, "Milk quantity must be greater than zero."],
    },
    fat: {
      type: Number,
      required: [true, "Fat percentage is required."],
      min: [0, "Fat percentage cannot be negative."],
    },
    snf: {
      type: Number,
      required: [true, "SNF percentage is required."],
      min: [0, "SNF percentage cannot be negative."],
    },
    ratePerLitre: {
      type: Number,
      min: [0, "Rate per litre cannot be negative."],
      default: null,
    },
    totalAmount: {
      type: Number,
      required: [true, "Total amount is required."],
      min: [0, "Total amount cannot be negative."],
    },
    amount: {
      type: Number,
      min: [0, "Legacy amount cannot be negative."],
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
        if (result.totalAmount === undefined || result.totalAmount === null) {
          result.totalAmount = result.amount ?? null;
        }
        delete result._id;
        delete result.__v;
        delete result.amount;
        return result;
      },
    },
  },
);

milkRecordSchema.index({ date: 1, session: 1 }, { unique: true });

const MilkRecord = mongoose.model("MilkRecord", milkRecordSchema);

export default MilkRecord;
