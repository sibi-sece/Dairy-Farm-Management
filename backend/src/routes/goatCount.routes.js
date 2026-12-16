import { Router } from "express";
import {
  addGoats,
  addAdultGoats,
  addKids,
  decreaseGoats,
  decreaseAdultGoats,
  decreaseKids,
  editAdultGoatCount,
  editKidCount,
  editGoatCount,
  getGoatCount,
  getGoatInventoryHistory,
  getGoatCountHistory,
} from "../controllers/goatCount.controller.js";

const router = Router();

router.get("/", getGoatCount);
router.get("/history", getGoatCountHistory);
router.get("/history/:animalType", getGoatInventoryHistory);
router.post("/adult/add", addAdultGoats);
router.post("/adult/decrease", decreaseAdultGoats);
router.put("/adult", editAdultGoatCount);
router.post("/kid/add", addKids);
router.post("/kid/decrease", decreaseKids);
router.put("/kid", editKidCount);
router.post("/add", addGoats);
router.post("/decrease", decreaseGoats);
router.put("/", editGoatCount);

export default router;
