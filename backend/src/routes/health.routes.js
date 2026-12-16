import { Router } from "express";

const router = Router();

router.get("/", (_request, response) => {
  response.status(200).json({
    status: "ok",
    message: "Dairy Farm Management API is healthy.",
  });
});

export default router;

