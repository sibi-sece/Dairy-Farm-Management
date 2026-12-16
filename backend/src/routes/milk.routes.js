import { Router } from "express";
import {
  createMilkRecord,
  createMilkRecordsBulk,
  deleteMilkRecord,
  getMilkRecordById,
  getMilkRecords,
  getMilkSummary,
  updateMilkRecord,
} from "../controllers/milk.controller.js";
import {
  cancelMilkBillUpload,
  processMilkBillUpload,
  saveConfirmedMilkBillRecords,
} from "../controllers/milkBill.controller.js";
import { milkBillUpload } from "../middleware/milkBillUpload.middleware.js";

const router = Router();

router.post("/bill-uploads", milkBillUpload, processMilkBillUpload);
router.post(
  "/bill-uploads/:uploadId/confirm",
  saveConfirmedMilkBillRecords,
);
router.delete("/bill-uploads/:uploadId", cancelMilkBillUpload);
router.post("/bulk", createMilkRecordsBulk);
router.get("/summary", getMilkSummary);
router.post("/", createMilkRecord);
router.get("/", getMilkRecords);
router.get("/:id", getMilkRecordById);
router.put("/:id", updateMilkRecord);
router.delete("/:id", deleteMilkRecord);

export default router;
