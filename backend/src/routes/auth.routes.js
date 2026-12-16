import { Router } from "express";
import {
  getSession,
  login,
  loginRateLimit,
  logout,
  setupAdmin,
  setupRateLimit,
} from "../controllers/auth.controller.js";
import {
  requireAdmin,
  requireCsrfToken,
  requireTrustedOrigin,
} from "../middleware/auth.middleware.js";

const router = Router();

router.use((_request, response, next) => {
  response.set("Cache-Control", "no-store");
  next();
});

router.get("/session", getSession);
router.post("/setup", requireTrustedOrigin, setupRateLimit, setupAdmin);
router.post("/login", requireTrustedOrigin, loginRateLimit, login);
router.post("/logout", requireAdmin, requireCsrfToken, logout);

export default router;
