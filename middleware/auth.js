import jwt from "jsonwebtoken";
import pool from "../config/db.js";

// Management is a view-only role: it can read, but never change anything
const READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
// The only change a view-only user may still make: their own password
const MANAGEMENT_MAY_POST = [
  "/api/password/change",
  "/api/auth/change-password",
];
// Admin areas that management cannot open at all, even to read
const MANAGEMENT_BLOCKED = [
  "/api/users",
  "/api/backup",
  "/api/activity",
  "/api/password",
  "/api/super-admin",
  "/api/requests",
];

const pathOf = (req) =>
  String(req.originalUrl || "")
    .split("?")[0]
    .replace(/\/+$/, "")
    .toLowerCase();

export const verifyToken = (req, res, next) => {
  const token = req.cookies?.token;
  if (!token) return res.status(401).json({ error: "No token provided" });

  jwt.verify(token, process.env.JWT_SECRET, async (err, decoded) => {
    if (err) return res.status(403).json({ error: "Invalid or expired token" });
    if (!decoded?.userId)
      return res.status(401).json({ error: "Please log in again" });

    try {
      // Re-check the account on every request so removed or demoted users lose access immediately
      const result = await pool.query(
        "SELECT role, cooperative_id, member_id, password_changed_at FROM users WHERE id = $1",
        [decoded.userId],
      );
      if (result.rows.length === 0) {
        return res.status(401).json({ error: "This account no longer exists" });
      }
      const user = result.rows[0];

      // A password change or reset ends every session that started before it
      if (
        user.password_changed_at &&
        decoded.iat <
          Math.floor(new Date(user.password_changed_at).getTime() / 1000)
      ) {
        return res
          .status(401)
          .json({ error: "Your password was changed. Please log in again." });
      }

      req.user = {
        ...decoded,
        role: user.role,
        cooperativeId: user.cooperative_id,
        memberId: user.member_id,
      };

      // View-only: reading is fine, changing anything is refused, whichever route is called
      if (user.role === "management" && !READ_METHODS.has(req.method)) {
        const allowed =
          req.method === "POST" && MANAGEMENT_MAY_POST.includes(pathOf(req));
        if (!allowed) {
          return res
            .status(403)
            .json({
              error: "View-only access: your role can't make changes.",
              code: "read_only",
            });
        }
      }
      next();
    } catch (e) {
      console.error("verifyToken failed:", e);
      res.status(500).json({ error: "Server error" });
    }
  });
};

export const requireAdmin = (req, res, next) => {
  const role = req.user.role;
  if (role === "admin" || role === "super_admin") return next();

  if (role === "management") {
    const path = pathOf(req);
    if (
      MANAGEMENT_BLOCKED.some((p) => path === p || path.startsWith(`${p}/`))
    ) {
      return res.status(403).json({ error: "Your role can't open this area" });
    }
    return next(); // changes were already refused in verifyToken
  }
  return res.status(403).json({ error: "Admin access required" });
};

export const requireSuperAdmin = (req, res, next) => {
  if (req.user.role !== "super_admin") {
    return res.status(403).json({ error: "Super admin access required" });
  }
  next();
};
