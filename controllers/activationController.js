import crypto from "crypto";
import bcrypt from "bcrypt";
import pool from "../config/db.js";
import { validateNewPassword } from "./passwordController.js";

const LINK_HOURS = 72;
const hashToken = (token) =>
  crypto.createHash("sha256").update(token).digest("hex");

// A fresh single-use link. An earlier unused link for the same person is cancelled.
// The token itself is returned only here, never stored.
export const issueLoginLink = async (db, { userId, coopId, createdBy }) => {
  await db.query(
    "UPDATE login_links SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL",
    [userId],
  );
  const token = crypto.randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + LINK_HOURS * 3600 * 1000);
  await db.query(
    "INSERT INTO login_links (user_id, cooperative_id, token_hash, expires_at, created_by) VALUES ($1, $2, $3, $4, $5)",
    [userId, coopId, hashToken(token), expires, createdBy],
  );
  return { token, expires_at: expires.toISOString() };
};

// A password nobody knows, so the login can't be used until its link is opened
export const unusablePasswordHash = () =>
  bcrypt.hash(crypto.randomBytes(24).toString("hex"), 10);

const findLink = async (token) => {
  const result = await pool.query(
    `SELECT l.id, l.user_id, l.expires_at, l.used_at, u.username, c.name AS cooperative_name, m.full_name
     FROM login_links l
     JOIN users u ON u.id = l.user_id
     JOIN cooperatives c ON c.id = u.cooperative_id
     LEFT JOIN members m ON m.id = u.member_id
     WHERE l.token_hash = $1`,
    [hashToken(String(token || "").slice(0, 100))],
  );
  return result.rows[0] || null;
};

const problemWith = (link) => {
  if (!link)
    return {
      status: 404,
      error: "This link isn't valid. Ask your admin for a new one.",
    };
  if (link.used_at)
    return {
      status: 410,
      error:
        "This link has already been used. If you can't log in, ask your admin for a new one.",
    };
  if (new Date(link.expires_at) < new Date())
    return {
      status: 410,
      error: "This link has expired. Ask your admin for a new one.",
    };
  return null;
};

// GET /api/activation/:token  (public)
export const checkActivation = async (req, res) => {
  try {
    const link = await findLink(req.params.token);
    const problem = problemWith(link);
    if (problem)
      return res.status(problem.status).json({ error: problem.error });
    res.json({
      username: link.username,
      member_name: link.full_name || link.username,
      cooperative_name: link.cooperative_name,
    });
  } catch (err) {
    console.error("checkActivation failed:", err);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  }
};

// POST /api/activation/:token  body: { password }  (public)
export const completeActivation = async (req, res) => {
  const client = await pool.connect();
  try {
    const link = await findLink(req.params.token);
    const problem = problemWith(link);
    if (problem)
      return res.status(problem.status).json({ error: problem.error });

    const password = String(req.body?.password || "");
    const invalid = validateNewPassword(password, link.username);
    if (invalid) return res.status(400).json({ error: invalid });

    const hash = await bcrypt.hash(password, 10);
    await client.query("BEGIN");
    // Marking the link used first means two people opening it at once can't both succeed
    const claimed = await client.query(
      "UPDATE login_links SET used_at = NOW() WHERE id = $1 AND used_at IS NULL RETURNING id",
      [link.id],
    );
    if (claimed.rows.length === 0) {
      await client.query("ROLLBACK");
      return res
        .status(410)
        .json({ error: "This link has already been used." });
    }
    await client.query(
      "UPDATE users SET password_hash = $1, must_change_password = false, password_changed_at = $2 WHERE id = $3",
      [hash, new Date(), link.user_id],
    );
    await client.query("COMMIT");
    res.json({ message: "Your password is set.", username: link.username });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("completeActivation failed:", err);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  } finally {
    client.release();
  }
};
