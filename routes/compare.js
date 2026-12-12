import express from "express";
import { verifyToken, requireAdmin } from "../middleware/auth.js";
import { getPaymentsForCompare } from "../controllers/compareController.js";

const router = express.Router();
router.get("/payments", verifyToken, requireAdmin, getPaymentsForCompare);

export default router;
