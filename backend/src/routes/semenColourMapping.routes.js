import { Router } from "express";
import {
  createSemenColourMapping,
  deleteSemenColourMapping,
  getSemenColourMappings,
  updateSemenColourMapping,
} from "../controllers/semenColourMapping.controller.js";

const router = Router();

router.get("/", getSemenColourMappings);
router.post("/", createSemenColourMapping);
router.put("/:id", updateSemenColourMapping);
router.delete("/:id", deleteSemenColourMapping);

export default router;
