import express from "express";
import { verifyToken, requireAdmin } from "../middleware/auth.js";
import {
  getPaymentLayouts,
  savePaymentLayout,
  deletePaymentLayout,
  setDefaultPaymentLayout,
} from "../controllers/paymentLayoutController.js";

const router = express.Router();
router.get("/", verifyToken, requireAdmin, getPaymentLayouts);
router.post("/", verifyToken, requireAdmin, savePaymentLayout);
router.put("/:id/default", verifyToken, requireAdmin, setDefaultPaymentLayout);
router.delete("/:id", verifyToken, requireAdmin, deletePaymentLayout);

export default router;
