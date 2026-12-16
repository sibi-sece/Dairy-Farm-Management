import { randomUUID } from "node:crypto";
import path from "node:path";
import multer from "multer";
import {
  ensureMilkBillUploadDirectory,
  milkBillUploadDirectory,
} from "../config/milkBillStorage.js";

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const FILE_TYPES = new Map([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
]);

const storage = multer.diskStorage({
  destination(_request, _file, callback) {
    ensureMilkBillUploadDirectory()
      .then(() => callback(null, milkBillUploadDirectory))
      .catch(callback);
  },
  filename(_request, file, callback) {
    callback(null, `${randomUUID()}${FILE_TYPES.get(file.mimetype)}`);
  },
});

export const milkBillUpload = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1,
  },
  fileFilter(_request, file, callback) {
    if (!FILE_TYPES.has(file.mimetype)) {
      callback(
        new multer.MulterError("LIMIT_UNEXPECTED_FILE", "bill"),
      );
      return;
    }

    callback(null, true);
  },
}).single("bill");

export function getMilkBillToken(filePath) {
  return path.basename(filePath).replace(/\.(?:jpe?g|png|webp)$/i, "");
}
