import { Router } from "express";
import {
  getFinanceSummary,
  getFinanceTrends,
} from "../controllers/finance.controller.js";

const router = Router();

router.get("/summary", getFinanceSummary);
router.get("/trends", getFinanceTrends);

export default router;
