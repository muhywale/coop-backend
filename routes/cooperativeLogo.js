import express from "express";
import rateLimit from "express-rate-limit";
import { verifyToken, requireAdmin } from "../middleware/auth.js";
import {
  uploadLogo,
  deleteLogo,
  getLogo,
} from "../controllers/logoController.js";

const changeLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  keyGenerator: (req) => `logo-${req.user.userId}`,
  message: { error: "Too many logo changes. Please try again later." },
  standardHeaders: true,
  legacyHeaders: false,
});

const router = express.Router();
router.get("/:id", getLogo);
router.post("/", verifyToken, requireAdmin, changeLimiter, uploadLogo);
router.delete("/", verifyToken, requireAdmin, changeLimiter, deleteLogo);

export default router;
