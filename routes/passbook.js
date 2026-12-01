import express from "express";
import { verifyToken, requireAdmin } from "../middleware/auth.js";
import {
  listPassbooks,
  getSheets,
  markPassbooks,
  setBaseline,
} from "../controllers/passbookController.js";

const router = express.Router();
router.get("/", verifyToken, requireAdmin, listPassbooks);
router.get("/sheets", verifyToken, requireAdmin, getSheets);
router.post("/mark", verifyToken, requireAdmin, markPassbooks);
router.post("/baseline", verifyToken, requireAdmin, setBaseline);

export default router;
