import cors from "cors";
import express from "express";
import multer from "multer";
import authRoutes from "./routes/auth.routes.js";
import cowRoutes from "./routes/cow.routes.js";
import healthRoutes from "./routes/health.routes.js";
import inseminationRoutes from "./routes/insemination.routes.js";
import semenColourMappingRoutes from "./routes/semenColourMapping.routes.js";
import goatCountRoutes from "./routes/goatCount.routes.js";
import milkRoutes from "./routes/milk.routes.js";
import cowExpenseRoutes from "./routes/cowExpense.routes.js";
import goatIncomeRoutes from "./routes/goatIncome.routes.js";
import goatExpenseRoutes from "./routes/goatExpense.routes.js";
import financeRoutes from "./routes/finance.routes.js";
import { allowedOrigins } from "./config/origins.js";
import {
  requireAdmin,
  requireCsrfToken,
} from "./middleware/auth.middleware.js";

const app = express();

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
        return;
      }

      const error = new Error("Origin is not allowed by CORS.");
      error.statusCode = 403;
      callback(error);
    },
    credentials: true,
  }),
);
app.use(express.json({ limit: "1mb" }));

app.use("/api/health", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api", requireAdmin, requireCsrfToken);
app.use("/api/cows", cowRoutes);
app.use("/api/inseminations", inseminationRoutes);
app.use("/api/semen-colour-mappings", semenColourMappingRoutes);
app.use("/api/goat-count", goatCountRoutes);
app.use("/api/milk", milkRoutes);
app.use("/api/cow-expenses", cowExpenseRoutes);
app.use("/api/goat-income", goatIncomeRoutes);
app.use("/api/goat-expenses", goatExpenseRoutes);
app.use("/api/finance", financeRoutes);

app.use((_request, response) => {
  response.status(404).json({
    error: "Route not found.",
  });
});

app.use((error, request, response, _next) => {
  if (error instanceof multer.MulterError) {
    const isMilkBillUpload = request.path.startsWith("/api/milk/bill-uploads");
    const message =
      error.code === "LIMIT_FILE_SIZE"
        ? isMilkBillUpload
          ? "Milk bill image must be 5 MB or smaller."
          : "Cow photo must be 5 MB or smaller."
        : error.code === "LIMIT_UNEXPECTED_FILE"
          ? isMilkBillUpload
            ? "Only JPG, JPEG, PNG, and WebP images are allowed."
            : "Only JPG, JPEG, and PNG images are allowed."
          : error.message;

    return response.status(400).json({
      success: false,
      message,
    });
  }

  if (Number.isInteger(error?.statusCode)) {
    return response.status(error.statusCode).json({
      success: false,
      message: error.message,
    });
  }

  if (error?.name === "ValidationError") {
    const messages = Object.values(error.errors).map((item) => item.message);
    return response.status(400).json({
      success: false,
      message: messages.join(" "),
      errors: messages,
    });
  }

  if (error?.code === 11000) {
    return response.status(409).json({
      success: false,
      message: error.keyPattern?.colourKey
        ? "A mapping for this semen tube colour already exists."
        : "A cow with this Cow ID already exists.",
    });
  }

  if (
    error?.message?.includes("Cloudinary configuration is missing") ||
    error?.message?.includes("Cow name") ||
    error?.message?.includes("Breed") ||
    error?.message?.includes("Ownership") ||
    error?.message?.includes("Purchase price") ||
    error?.message?.includes("Purchase date") ||
    error?.message?.includes("Previous calf") ||
    error?.message?.includes("Age at registration") ||
    error?.message?.includes("Date of birth") ||
    error?.message?.includes("Cow photo")
  ) {
    return response.status(400).json({
      success: false,
      message: error.message,
    });
  }

  console.error(error);
  response.status(500).json({
    success: false,
    error: "An unexpected server error occurred.",
  });
});

export default app;

