import pool from "../config/db.js";

// Fixed list, so nothing user-supplied ever reaches the SQL. Parents come before the tables that point at them.
const COOP_TABLES = [
  { name: "chart_of_accounts" },
  { name: "settings" },
  { name: "products" },
  { name: "members" },
  { name: "member_aliases" },
  { name: "loans" },
  { name: "contributions" },
  { name: "loan_repayments" },
  { name: "journal_entries" },
  { name: "journal_lines" },
  { name: "cooperative_rules", order: "cooperative_id" },
  { name: "member_dues" },
  { name: "loan_borrowing_rules" },
  { name: "loan_form_fees" },
  { name: "fine_rules" },
  { name: "loan_installment_overrides" },
  { name: "member_requests" },
  { name: "notices" },
  { name: "activity_log" },
  { name: "payment_layouts" },
];

// Postgres builds the JSON itself, so dates stay "2026-10-14" and amounts stay exact
const exportTable = async (table, coopId, { hide, order = "id" } = {}) => {
  const expr = hide ? `to_jsonb(t) - '${hide}'` : "to_jsonb(t)";
  const where = coopId ? "WHERE t.cooperative_id = $1" : "";
  const result = await pool.query(
    `SELECT COALESCE(jsonb_agg(${expr} ORDER BY t.${order}), '[]'::jsonb) AS rows FROM ${table} t ${where}`,
    coopId ? [coopId] : [],
  );
  return result.rows[0].rows;
};

export const exportBackup = async (req, res) => {
  try {
    const wantsAll = req.query.scope === "all";
    if (wantsAll && req.user.role !== "super_admin") {
      return res.status(403).json({
        error: "Only the platform admin can export every cooperative",
      });
    }
    const coopId = wantsAll ? null : req.user.cooperativeId;

    const tables = {};
    const warnings = [];

    const coops = await pool.query(
      `SELECT COALESCE(jsonb_agg(to_jsonb(c) ORDER BY c.id), '[]'::jsonb) AS rows
       FROM cooperatives c ${coopId ? "WHERE c.id = $1" : ""}`,
      coopId ? [coopId] : [],
    );
    tables.cooperatives = coops.rows[0].rows;

    for (const { name, order } of COOP_TABLES) {
      try {
        tables[name] = await exportTable(name, coopId, { order });
      } catch (err) {
        if (err.code === "42P01") {
          tables[name] = [];
          warnings.push(
            `Table "${name}" does not exist in this database, so it was skipped`,
          );
        } else {
          throw err;
        }
      }
    }
    // Logins without password hashes
    tables.users = await exportTable("users", coopId, {
      hide: "password_hash",
    });

    const counts = {};
    Object.entries(tables).forEach(([name, rows]) => {
      counts[name] = rows.length;
    });

    console.log(
      `[backup] user ${req.user.userId} exported ${wantsAll ? "ALL cooperatives" : `cooperative ${coopId}`}`,
    );

    res.json({
      meta: {
        format: 2,
        exported_at: new Date().toISOString(),
        scope: wantsAll ? "all" : "cooperative",
        cooperative_id: coopId,
        exported_by_user_id: req.user.userId,
        note: "Password hashes are not included. A restore gives every user a new temporary password.",
      },
      counts,
      warnings,
      tables,
    });
  } catch (err) {
    console.error("exportBackup failed:", err);
    res.status(500).json({ error: "Backup failed" });
  }
};
