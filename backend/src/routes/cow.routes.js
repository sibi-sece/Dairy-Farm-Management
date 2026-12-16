import { Router } from "express";
import {
  createCow,
  deleteCow,
  getCowById,
  getCows,
  updateCow,
} from "../controllers/cow.controller.js";
import {
  createInsemination,
  getCowInseminations,
} from "../controllers/insemination.controller.js";
import {
  getCowRelationships,
  linkCalfToMother,
  unlinkCalfFromMother,
} from "../controllers/cowRelationship.controller.js";
import { cowPhotoUpload } from "../middleware/upload.middleware.js";

const router = Router();

router.post("/", cowPhotoUpload, createCow);
router.get("/", getCows);
router.post("/:cowId/inseminations", createInsemination);
router.get("/:cowId/inseminations", getCowInseminations);
router.get("/:id/relationships", getCowRelationships);
router.post("/:motherId/calves", linkCalfToMother);
router.delete("/:motherId/calves/:calfId", unlinkCalfFromMother);
router.get("/:id", getCowById);
router.put("/:id", cowPhotoUpload, updateCow);
router.delete("/:id", deleteCow);

export default router;
