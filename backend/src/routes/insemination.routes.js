import { Router } from "express";
import {
  deleteInsemination,
  updateInsemination,
} from "../controllers/insemination.controller.js";

const router = Router();

router.put("/:id", updateInsemination);
router.delete("/:id", deleteInsemination);

export default router;
