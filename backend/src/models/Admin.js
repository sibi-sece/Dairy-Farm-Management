import mongoose from "mongoose";

export const PRIMARY_ADMIN_ID = "primary-admin";

const adminSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: PRIMARY_ADMIN_ID,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    username: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 32,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

export default mongoose.model("Admin", adminSchema);
