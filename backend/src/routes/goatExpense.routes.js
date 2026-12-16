import { Router } from "express";
import { goatExpenseHandlers } from "../controllers/goatFinance.controller.js";

const router = Router();

router.post("/", goatExpenseHandlers.create);
router.get("/", goatExpenseHandlers.list);
router.put("/:id", goatExpenseHandlers.update);
router.delete("/:id", goatExpenseHandlers.remove);

export default router;
