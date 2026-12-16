import { Router } from "express";
import {
  createCowExpense,
  deleteCowExpense,
  getCowExpenseById,
  getCowExpenseSummary,
  getCowExpenses,
  updateCowExpense,
} from "../controllers/cowExpense.controller.js";

const router = Router();

router.get("/summary", getCowExpenseSummary);
router.post("/", createCowExpense);
router.get("/", getCowExpenses);
router.get("/:id", getCowExpenseById);
router.put("/:id", updateCowExpense);
router.delete("/:id", deleteCowExpense);

export default router;
