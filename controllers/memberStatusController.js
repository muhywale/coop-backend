import pool from "../config/db.js";

const round2 = (n) => Math.round(n * 100) / 100;

export const getMemberStatus = async (req, res) => {
  try {
    const coopId = req.user.cooperativeId;
    const memberId = Number(req.params.id);
    if (!Number.isInteger(memberId) || memberId < 1)
      return res.status(404).json({ error: "Member not found" });

    const [
      member,
      products,
      rules,
      interestLines,
      contributions,
      loans,
      repayments,
    ] = await Promise.all([
      pool.query(
        "SELECT id, full_name, member_number, status FROM members WHERE id = $1 AND cooperative_id = $2",
        [memberId, coopId],
      ),
      pool.query(
        "SELECT id, name, category FROM products WHERE cooperative_id = $1",
        [coopId],
      ),
      pool
        .query(
          "SELECT fine_product_id, form_fee_product_id FROM cooperative_rules WHERE cooperative_id = $1",
          [coopId],
        )
        .catch(() => ({ rows: [] })),
      pool.query(
        "SELECT DISTINCT interest_product_id AS id FROM products WHERE cooperative_id = $1 AND interest_product_id IS NOT NULL",
        [coopId],
      ),
      pool.query(
        `SELECT id, product_id, type, amount, to_char(contribution_date, 'YYYY-MM-DD') AS date
         FROM contributions WHERE member_id = $1 AND cooperative_id = $2`,
        [memberId, coopId],
      ),
      pool.query(
        `SELECT id, product_id, principal, COALESCE(interest_amount, 0) AS interest, status,
                to_char(date_issued, 'YYYY-MM-DD') AS date_issued, duration_value, duration_unit
         FROM loans WHERE member_id = $1 AND cooperative_id = $2 ORDER BY date_issued, id`,
        [memberId, coopId],
      ),
      pool.query(
        `SELECT r.id, r.loan_id, r.amount, to_char(r.repayment_date, 'YYYY-MM-DD') AS date
         FROM loan_repayments r JOIN loans l ON l.id = r.loan_id
         WHERE l.member_id = $1 AND r.cooperative_id = $2`,
        [memberId, coopId],
      ),
    ]);
    if (member.rows.length === 0)
      return res.status(404).json({ error: "Member not found" });

    const productById = new Map(products.rows.map((p) => [p.id, p]));
    const nameOf = (id) => productById.get(id)?.name || "Payment";

    // Interest lines, fines and form amounts are payments received, not savings
    const notSavings = new Set(interestLines.rows.map((r) => r.id));
    if (rules.rows[0]?.fine_product_id)
      notSavings.add(rules.rows[0].fine_product_id);
    if (rules.rows[0]?.form_fee_product_id)
      notSavings.add(rules.rows[0].form_fee_product_id);

    // Keeps the most recent payment for a key; payments on the same day add up
    const latestOf = (map, key, entry) => {
      const current = map.get(key);
      if (!current || entry.date > current.date)
        map.set(key, { date: entry.date, amount: entry.amount });
      else if (entry.date === current.date)
        current.amount = round2(current.amount + entry.amount);
    };

    const events = [];
    const savingsBalance = new Map();
    const savingsLast = new Map();
    const otherLast = new Map();

    contributions.rows.forEach((c) => {
      const product = productById.get(c.product_id);
      const amount = parseFloat(c.amount);
      const isSavings =
        !!product &&
        product.category === "savings" &&
        !notSavings.has(product.id);

      if (
        isSavings &&
        ["savings", "opening_balance", "withdrawal"].includes(c.type)
      ) {
        savingsBalance.set(
          product.id,
          (savingsBalance.get(product.id) || 0) +
            (c.type === "withdrawal" ? -amount : amount),
        );
      }
      if (c.type === "savings" || c.type === "other") {
        latestOf(isSavings ? savingsLast : otherLast, c.product_id, {
          date: c.date,
          amount,
        });
        events.push({
          date: c.date,
          order: c.id,
          kind: "payment",
          product: nameOf(c.product_id),
          amount,
        });
      } else if (c.type === "withdrawal") {
        events.push({
          date: c.date,
          order: c.id,
          kind: "withdrawal",
          product: nameOf(c.product_id),
          amount,
        });
      }
    });

    const loanById = new Map(loans.rows.map((l) => [l.id, l]));
    const repaid = new Map();
    const repaymentLast = new Map();
    repayments.rows.forEach((r) => {
      const amount = parseFloat(r.amount);
      repaid.set(r.loan_id, (repaid.get(r.loan_id) || 0) + amount);
      latestOf(repaymentLast, r.loan_id, { date: r.date, amount });
      events.push({
        date: r.date,
        order: r.id,
        kind: "repayment",
        product: nameOf(loanById.get(r.loan_id)?.product_id),
        amount,
      });
    });

    const savings = products.rows
      .filter(
        (p) =>
          p.category === "savings" &&
          !notSavings.has(p.id) &&
          (savingsBalance.has(p.id) || savingsLast.has(p.id)),
      )
      .map((p) => ({
        product_id: p.id,
        name: p.name,
        balance: round2(savingsBalance.get(p.id) || 0),
        last_date: savingsLast.get(p.id)?.date || null,
        last_amount: savingsLast.get(p.id)?.amount || 0,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    const other = [...otherLast.entries()]
      .map(([productId, last]) => ({
        product_id: productId,
        name: nameOf(productId),
        last_date: last.date,
        last_amount: last.amount,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    const activeLoans = loans.rows
      .filter((l) => l.status === "active")
      .map((l) => {
        const owed = parseFloat(l.principal) + parseFloat(l.interest);
        const paid = repaid.get(l.id) || 0;
        return {
          id: l.id,
          product_id: l.product_id,
          product_name: nameOf(l.product_id),
          date_issued: l.date_issued,
          duration_value: l.duration_value,
          duration_unit: l.duration_unit,
          total_owed: round2(owed),
          repaid: round2(paid),
          outstanding: round2(Math.max(owed - paid, 0)),
          last_payment_date: repaymentLast.get(l.id)?.date || null,
          last_payment_amount: repaymentLast.get(l.id)?.amount || 0,
        };
      });

    // Newest first
    events.sort((a, b) =>
      a.date < b.date ? 1 : a.date > b.date ? -1 : b.order - a.order,
    );
    const received = events.filter((e) => e.kind !== "withdrawal");
    let lastPayment = null;
    if (received.length > 0) {
      const day = received[0].date;
      const sameDay = received.filter((e) => e.date === day);
      lastPayment = {
        date: day,
        total: round2(sameDay.reduce((sum, e) => sum + e.amount, 0)),
        items: sameDay.map((e) => ({
          product: e.product,
          amount: round2(e.amount),
        })),
      };
    }

    res.json({
      member: member.rows[0],
      savings,
      savings_total: round2(savings.reduce((sum, s) => sum + s.balance, 0)),
      other,
      loans: activeLoans,
      loans_total: round2(
        activeLoans.reduce((sum, l) => sum + l.outstanding, 0),
      ),
      last_payment: lastPayment,
      recent: events
        .slice(0, 10)
        .map((e) => ({
          date: e.date,
          kind: e.kind,
          product: e.product,
          amount: round2(e.amount),
        })),
    });
  } catch (err) {
    console.error("getMemberStatus failed:", err);
    res.status(500).json({ error: "Server error" });
  }
};
