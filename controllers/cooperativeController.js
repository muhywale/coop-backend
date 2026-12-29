import pool from "../config/db.js";

const FIELDS =
  "id, name, logo_url, primary_color, contact_phone, contact_whatsapp, payment_note, repayment_rounding, default_view, interest_due_day, interest_cycle, interest_first_period";
const ROUNDING_STEPS = [1, 10, 50, 100, 500, 1000];

export const getMyCooperative = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT ${FIELDS} FROM cooperatives WHERE id = $1`,
      [req.user.cooperativeId],
    );
    if (result.rows.length === 0)
      return res.status(404).json({ error: "Cooperative not found" });
    res.json(result.rows[0]);
  } catch (err) {
    console.error("getMyCooperative failed:", err);
    res.status(500).json({ error: "Server error" });
  }
};

export const updateMyCooperative = async (req, res) => {
  try {
    const coopId = req.user.cooperativeId;
    const name = String(req.body.name || "").trim();
    if (!name || name.length > 120)
      return res.status(400).json({ error: "Enter the cooperative's name" });

    // A logo uploaded through Settings lives at this cooperative's own address, and is kept as it is
    const logo = String(req.body.logo_url || "").trim();
    const ownPath = `/api/cooperative-logo/${coopId}`;
    const keepsUpload = logo === ownPath || logo.startsWith(`${ownPath}?`);
    if (logo && !keepsUpload && !/^https?:\/\//i.test(logo)) {
      return res.status(400).json({
        error: "The logo address must start with http:// or https://",
      });
    }

    const colour = /^#[0-9a-fA-F]{6}$/.test(req.body.primary_color || "")
      ? req.body.primary_color
      : "#2f7ed8";
    const phone =
      String(req.body.contact_phone || "")
        .trim()
        .slice(0, 30) || null;
    const whatsapp =
      String(req.body.contact_whatsapp || "")
        .trim()
        .slice(0, 30) || null;
    const note =
      String(req.body.payment_note || "")
        .trim()
        .slice(0, 200) || null;
    const rounding = ROUNDING_STEPS.includes(
      Number(req.body.repayment_rounding),
    )
      ? Number(req.body.repayment_rounding)
      : 1;

    // Settings the page didn't send are left as they are
    const defaultView = ["week", "month"].includes(req.body.default_view)
      ? req.body.default_view
      : null;
    const hasDay =
      req.body.interest_due_day !== undefined &&
      req.body.interest_due_day !== "";
    const dueDay = hasDay
      ? Math.min(28, Math.max(1, parseInt(req.body.interest_due_day, 10) || 1))
      : null;
    const cycle = ["month", "four_weeks"].includes(req.body.interest_cycle)
      ? req.body.interest_cycle
      : null;
    const firstPeriod = ["booking", "next"].includes(
      req.body.interest_first_period,
    )
      ? req.body.interest_first_period
      : null;
    const result = await pool.query(
      `UPDATE cooperatives
       SET name = $1, logo_url = $2, primary_color = $3, contact_phone = $4, contact_whatsapp = $5,
           payment_note = $6, repayment_rounding = $7,
           default_view = COALESCE($8, default_view), interest_due_day = COALESCE($9, interest_due_day),
           interest_cycle = COALESCE($11, interest_cycle), interest_first_period = COALESCE($12, interest_first_period)
       WHERE id = $10 RETURNING ${FIELDS}`,
      [
        name,
        logo || null,
        colour,
        phone,
        whatsapp,
        note,
        rounding,
        defaultView,
        dueDay,
        coopId,
        cycle,
        firstPeriod,
      ],
    );

    // Switching to a web address (or clearing the logo) removes the uploaded picture
    if (!keepsUpload) {
      try {
        await pool.query(
          "DELETE FROM cooperative_logos WHERE cooperative_id = $1",
          [coopId],
        );
      } catch (err) {
        if (err.code !== "42P01") throw err;
      }
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error("updateMyCooperative failed:", err);
    res.status(500).json({ error: "Server error" });
  }
};
