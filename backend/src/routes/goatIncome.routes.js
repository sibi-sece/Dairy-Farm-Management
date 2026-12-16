import { Router } from "express";
import { goatIncomeHandlers } from "../controllers/goatFinance.controller.js";

const router = Router();

router.post("/", goatIncomeHandlers.create);
router.get("/", goatIncomeHandlers.list);
router.put("/:id", goatIncomeHandlers.update);
router.delete("/:id", goatIncomeHandlers.remove);

export default router;
