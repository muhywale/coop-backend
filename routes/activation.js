import express from "express";
import rateLimit from "express-rate-limit";
import {
  checkActivation,
  completeActivation,
} from "../controllers/activationController.js";

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  message: { error: "Too many attempts. Please try again later." },
  standardHeaders: true,
  legacyHeaders: false,
});

const router = express.Router();
router.get("/:token", limiter, checkActivation);
router.post("/:token", limiter, completeActivation);

export default router;
