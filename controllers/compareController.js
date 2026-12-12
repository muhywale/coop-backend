import pool from "../config/db.js";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const amountOf = (v) => Math.round(parseFloat(v) * 100) / 100;

// Everything the Payments Ledger holds for the chosen dates, in a compact form (read only)
export const getPaymentsForCompare = async (req, res) => {
  try {
    const coopId = req.user.cooperativeId;
    const from = DATE_RE.test(req.query.from || "") ? req.query.from : null;
    const to = DATE_RE.test(req.query.to || "") ? req.query.to : null;

    const [members, products, payments, repayments] = await Promise.all([
      pool.query(
        "SELECT id, full_name, member_number, status FROM members WHERE cooperative_id = $1",
        [coopId],
      ),
      pool.query(
        "SELECT id, name, category FROM products WHERE cooperative_id = $1 ORDER BY name",
        [coopId],
      ),
      pool.query(
        `SELECT id, member_id, product_id, amount, to_char(contribution_date, 'YYYY-MM-DD') AS date
         FROM contributions
         WHERE cooperative_id = $1 AND type IN ('savings', 'other')
           AND ($2::date IS NULL OR contribution_date >= $2::date)
           AND ($3::date IS NULL OR contribution_date <= $3::date)`,
        [coopId, from, to],
      ),
      pool.query(
        `SELECT r.id, l.member_id, l.product_id, r.amount, to_char(r.repayment_date, 'YYYY-MM-DD') AS date
         FROM loan_repayments r JOIN loans l ON l.id = r.loan_id
         WHERE r.cooperative_id = $1
           AND ($2::date IS NULL OR r.repayment_date >= $2::date)
           AND ($3::date IS NULL OR r.repayment_date <= $3::date)`,
        [coopId, from, to],
      ),
    ]);

    res.json({
      members: members.rows,
      products: products.rows,
      // [id, member_id, product_id, amount, date, kind]  kind: p = payment, r = loan repayment
      entries: [
        ...payments.rows.map((r) => [
          r.id,
          r.member_id,
          r.product_id,
          amountOf(r.amount),
          r.date,
          "p",
        ]),
        ...repayments.rows.map((r) => [
          r.id,
          r.member_id,
          r.product_id,
          amountOf(r.amount),
          r.date,
          "r",
        ]),
      ],
    });
  } catch (err) {
    console.error("getPaymentsForCompare failed:", err);
    res.status(500).json({ error: "Server error" });
  }
};
