import pool from "../config/db.js";

const MEMBER_ORDER = ["name", "number"];
const NUMBER_STYLE = ["combined", "separate", "none"];
const ENTER_MOVES = ["down", "right"];

// Returns { config } or { error }. Only known settings are kept, and column ids must belong to this cooperative.
const cleanConfig = async (db, coopId, raw) => {
  const input = raw && typeof raw === "object" ? raw : {};
  let columns = null;

  if (Array.isArray(input.columns)) {
    const ids = [
      ...new Set(
        input.columns.map(Number).filter((n) => Number.isInteger(n) && n > 0),
      ),
    ];
    if (ids.length === 0) return { error: "Choose at least one column" };
    if (ids.length > 200) return { error: "That's too many columns" };
    const found = await db.query(
      "SELECT id FROM products WHERE cooperative_id = $1 AND id = ANY($2::int[])",
      [coopId, ids],
    );
    const valid = new Set(found.rows.map((r) => r.id));
    columns = ids.filter((id) => valid.has(id));
    if (columns.length === 0) return { error: "Choose at least one column" };
  }

  return {
    config: {
      columns,
      member_order: MEMBER_ORDER.includes(input.member_order)
        ? input.member_order
        : "name",
      number_style: NUMBER_STYLE.includes(input.number_style)
        ? input.number_style
        : "combined",
      show_sn: !!input.show_sn,
      enter_moves: ENTER_MOVES.includes(input.enter_moves)
        ? input.enter_moves
        : "down",
    },
  };
};

const listFor = async (db, coopId) => {
  const result = await db.query(
    "SELECT id, name, config, is_default FROM payment_layouts WHERE cooperative_id = $1 ORDER BY name",
    [coopId],
  );
  return result.rows;
};

export const getPaymentLayouts = async (req, res) => {
  try {
    res.json(await listFor(pool, req.user.cooperativeId));
  } catch (err) {
    console.error("getPaymentLayouts failed:", err);
    res.status(500).json({ error: "Server error" });
  }
};

// Creates the layout, or updates it when one with that name already exists
export const savePaymentLayout = async (req, res) => {
  const client = await pool.connect();
  try {
    const coopId = req.user.cooperativeId;
    const name = String(req.body?.name || "")
      .trim()
      .replace(/\s+/g, " ");
    if (!name || name.length > 40)
      return res
        .status(400)
        .json({ error: "Give the layout a name of up to 40 characters" });

    const cleaned = await cleanConfig(client, coopId, req.body?.config);
    if (cleaned.error) return res.status(400).json({ error: cleaned.error });

    await client.query("BEGIN");
    const saved = await client.query(
      `INSERT INTO payment_layouts (cooperative_id, name, config) VALUES ($1, $2, $3::jsonb)
       ON CONFLICT (cooperative_id, name) DO UPDATE SET config = EXCLUDED.config
       RETURNING id`,
      [coopId, name, JSON.stringify(cleaned.config)],
    );
    if (req.body?.make_default) {
      await client.query(
        "UPDATE payment_layouts SET is_default = (id = $1) WHERE cooperative_id = $2",
        [saved.rows[0].id, coopId],
      );
    }
    await client.query("COMMIT");

    res.json({ id: saved.rows[0].id, layouts: await listFor(pool, coopId) });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("savePaymentLayout failed:", err);
    res.status(500).json({ error: "Server error" });
  } finally {
    client.release();
  }
};

export const deletePaymentLayout = async (req, res) => {
  try {
    const coopId = req.user.cooperativeId;
    const result = await pool.query(
      "DELETE FROM payment_layouts WHERE id = $1 AND cooperative_id = $2 RETURNING id",
      [Number(req.params.id) || 0, coopId],
    );
    if (result.rows.length === 0)
      return res.status(404).json({ error: "Layout not found" });
    res.json({ layouts: await listFor(pool, coopId) });
  } catch (err) {
    console.error("deletePaymentLayout failed:", err);
    res.status(500).json({ error: "Server error" });
  }
};

// PUT /api/payment-layouts/:id/default   (use "none" for the id to go back to the standard layout)
export const setDefaultPaymentLayout = async (req, res) => {
  try {
    const coopId = req.user.cooperativeId;
    if (req.params.id === "none") {
      await pool.query(
        "UPDATE payment_layouts SET is_default = false WHERE cooperative_id = $1",
        [coopId],
      );
    } else {
      const id = Number(req.params.id) || 0;
      const found = await pool.query(
        "SELECT id FROM payment_layouts WHERE id = $1 AND cooperative_id = $2",
        [id, coopId],
      );
      if (found.rows.length === 0)
        return res.status(404).json({ error: "Layout not found" });
      await pool.query(
        "UPDATE payment_layouts SET is_default = (id = $1) WHERE cooperative_id = $2",
        [id, coopId],
      );
    }
    res.json({ layouts: await listFor(pool, coopId) });
  } catch (err) {
    console.error("setDefaultPaymentLayout failed:", err);
    res.status(500).json({ error: "Server error" });
  }
};
