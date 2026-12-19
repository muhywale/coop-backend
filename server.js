import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import rateLimit from "express-rate-limit";
import cookieParser from "cookie-parser";

import membersRoutes from "./routes/members.js";
import contributionsRoutes from "./routes/contributions.js";
import loansRoutes from "./routes/loans.js";
import authRoutes from "./routes/auth.js";
import productsRoutes from "./routes/products.js";
import dashboardRoutes from "./routes/dashboard.js";
import paymentsRoutes from "./routes/payments.js";
import journalRoutes from "./routes/journal.js";
import superAdminRoutes from "./routes/superAdmin.js";
import chartOfAccountsRoutes from "./routes/chartOfAccounts.js";
import scheduleRoutes from "./routes/schedule.js";
import cooperativeRoutes from "./routes/cooperative.js";
import bankImportRoutes from "./routes/bankImport.js";
import carryForwardRoutes from "./routes/carryForward.js";
import bulkPaymentRoutes from "./routes/bulkPayments.js";
import usersRoutes from "./routes/users.js";
import backupRoutes from "./routes/backup.js";
import statementRoutes from "./routes/statements.js";
import passwordRoutes from "./routes/password.js";
import memberPortalRoutes from "./routes/memberPortal.js";
import noticesRoutes from "./routes/notices.js";
import requestsRoutes from "./routes/requests.js";
import myRequestsRoutes from "./routes/myRequests.js";
import memberDuesRoutes from "./routes/memberDues.js";
import { activityLogger } from "./middleware/activityLogger.js";
import activityRoutes from "./routes/activity.js";
import yearEndRoutes from "./routes/yearEnd.js";
import fineRulesRoutes from "./routes/fineRules.js";
import loanFormFeeRoutes from "./routes/loanFormFees.js";
import memberProfileRoutes from "./routes/memberProfiles.js";
import cooperativeLogoRoutes from "./routes/cooperativeLogo.js";
import passbookRoutes from "./routes/passbook.js";
import memberStatusRoutes from "./routes/memberStatus.js";
import paymentLayoutRoutes from "./routes/paymentLayouts.js";
import compareRoutes from "./routes/compare.js";
import activationRoutes from "./routes/activation.js";

dotenv.config();

const app = express();
app.set("trust proxy", 2);

const allowedOrigins = [
  "http://localhost:3000",
  "https://coop-frontend-xi.vercel.app",
];
app.use(express.json({ limit: "10mb" }));
app.use(cookieParser());
app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  }),
);

app.use(activityLogger); // right after express.json() and cookieParser(), before any route
// ...with your other routes:
app.use("/api/activity", activityRoutes);

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  handler: (req, res) => {
    console.log("Rate limit triggered for:", req.ip);
    res.status(429).json({
      error: "Too many login attempts. Please try again in 15 minutes.",
    });
  },
});

const changePasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: { error: "Too many attempts. Please try again in 15 minutes." },
});

app.use("/api/auth/login", loginLimiter);
app.use("/api/auth", authRoutes);
app.use("/api/auth/change-password", changePasswordLimiter);

app.use("/api/members", membersRoutes);
app.use("/api/contributions", contributionsRoutes);
app.use("/api/loans", loansRoutes);
app.use("/api/products", productsRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/payments", paymentsRoutes);
app.use("/api/journal", journalRoutes);
app.use("/api/super-admin", superAdminRoutes);
app.use("/api/chart-of-accounts", chartOfAccountsRoutes);
app.use("/api/schedule", scheduleRoutes);
app.use("/api/cooperative", cooperativeRoutes);
app.use("/api/bank-import", bankImportRoutes);
app.use("/api/carry-forward", carryForwardRoutes);
app.use("/api/bulk-payments", bulkPaymentRoutes);
app.use("/api/users", usersRoutes);
app.use("/api/backup", backupRoutes);
app.use("/api/statements", statementRoutes);
app.use("/api/password", passwordRoutes);
app.use("/api/member-portal", memberPortalRoutes);
app.use("/api/notices", noticesRoutes);
app.use("/api/requests", requestsRoutes);
app.use("/api/my-requests", myRequestsRoutes);
app.use("/api/member-dues", memberDuesRoutes);
app.use("/api/year-end", yearEndRoutes);
app.use("/api/fine-rules", fineRulesRoutes);
app.use("/api/loan-form-fees", loanFormFeeRoutes);
app.use("/api/member-profiles", memberProfileRoutes);
app.use("/api/cooperative-logo", cooperativeLogoRoutes);
app.use("/api/passbook", passbookRoutes);
app.use("/api/member-status", memberStatusRoutes);
app.use("/api/payment-layouts", paymentLayoutRoutes);
app.use("/api/compare", compareRoutes);
app.use("/api/activation", activationRoutes);

app.use((req, res) => {
  res
    .status(404)
    .json({ error: `Not found: ${req.method} ${req.originalUrl}` });
});

app.use((err, req, res, next) => {
  console.error("Unhandled error:", err);
  res.status(500).json({ error: "Server error" });
});
//console.log("JWT_SECRET is", process.env.JWT_SECRET);

// eslint-disable-next-line no-undef
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
