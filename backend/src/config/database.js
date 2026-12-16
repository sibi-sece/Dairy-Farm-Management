import mongoose from "mongoose";

export async function connectToDatabase(MONGODB_URI) {
  if (!MONGODB_URI?.trim()) {
    throw new Error("MONGODB_URI is required.");
  }

  try {
    await mongoose.connect(MONGODB_URI);
    console.log("MongoDB connected successfully.");
  } catch (error) {
    console.error("MongoDB connection failed.", error);
    throw error;
  }
}

export async function disconnectFromDatabase() {
  await mongoose.disconnect();
  console.log("MongoDB disconnected.");
}

