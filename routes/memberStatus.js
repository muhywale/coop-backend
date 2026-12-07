import express from "express";
import { verifyToken, requireAdmin } from "../middleware/auth.js";
import { getMemberStatus } from "../controllers/memberStatusController.js";

const router = express.Router();
router.get("/:id", verifyToken, requireAdmin, getMemberStatus);

export default router;
