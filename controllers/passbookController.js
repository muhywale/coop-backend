import pool from "../config/db.js";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const round2 = (n) => Math.round(n * 100) / 100;

const localDate = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const todayStr = () => localDate(new Date());
const tomorrowStr = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return localDate(d);
};
const validDate = (s) =>
  DATE_RE.test(s || "") && !Number.isNaN(new Date(`${s}T00:00:00`).getTime());

const idList = (value) =>
  [
    ...new Set(
      (Array.isArray(value) ? value : String(value || "").split(","))
        .map(Number)
        .filter((n) => Number.isInteger(n) && n > 0),
    ),
  ].slice(0, 500);

const emptyAcc = () => ({ savings: new Map(), loans: new Map(), other: [] });

// ---------- Loading ----------

// All of a cooperative's money entries (or just some members'), grouped per member
const loadData = async (coopId, memberIds) => {
  const ids = memberIds && memberIds.length ? memberIds : null;
  const [
    members,
    products,
    rules,
    interestLines,
    contributions,
    loans,
    repayments,
  ] = await Promise.all([
    pool.query(
      `SELECT id, full_name, member_number, status,
              to_char(passbook_to, 'YYYY-MM-DD') AS passbook_to, passbook_savings, passbook_loans,
              to_char(passbook_updated_at AT TIME ZONE 'Africa/Lagos', 'YYYY-MM-DD') AS updated_on
       FROM members WHERE cooperative_id = $1 AND ($2::int[] IS NULL OR id = ANY($2))
       ORDER BY full_name`,
      [coopId, ids],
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
      `SELECT id, member_id, product_id, type, amount, to_char(contribution_date, 'YYYY-MM-DD') AS date
       FROM contributions WHERE cooperative_id = $1 AND ($2::int[] IS NULL OR member_id = ANY($2))`,
      [coopId, ids],
    ),
    pool.query(
      `SELECT id, member_id, product_id, principal, COALESCE(interest_amount, 0) AS interest, is_opening,
              to_char(date_issued, 'YYYY-MM-DD') AS date
       FROM loans WHERE cooperative_id = $1 AND ($2::int[] IS NULL OR member_id = ANY($2))`,
      [coopId, ids],
    ),
    pool.query(
      `SELECT r.id, l.member_id, l.product_id, r.amount, to_char(r.repayment_date, 'YYYY-MM-DD') AS date
       FROM loan_repayments r JOIN loans l ON l.id = r.loan_id
       WHERE r.cooperative_id = $1 AND ($2::int[] IS NULL OR l.member_id = ANY($2))`,
      [coopId, ids],
    ),
  ]);

  const productById = new Map(products.rows.map((p) => [p.id, p]));

  // Interest lines, fines and form amounts are payments received, not savings
  const notSavings = new Set(interestLines.rows.map((r) => r.id));
  if (rules.rows[0]?.fine_product_id)
    notSavings.add(rules.rows[0].fine_product_id);
  if (rules.rows[0]?.form_fee_product_id)
    notSavings.add(rules.rows[0].form_fee_product_id);

  const accounts = new Map();
  const accountFor = (memberId) => {
    if (!accounts.has(memberId)) accounts.set(memberId, emptyAcc());
    return accounts.get(memberId);
  };
  const push = (map, productId, entry) => {
    if (!map.has(productId)) map.set(productId, []);
    map.get(productId).push(entry);
  };

  // delta is what the entry does to the balance; order keeps same-day entries in a sensible order
  contributions.rows.forEach((c) => {
    const acc = accountFor(c.member_id);
    const product = productById.get(c.product_id);
    const amount = parseFloat(c.amount);
    const isSavings =
      product &&
      product.category === "savings" &&
      !notSavings.has(product.id) &&
      ["savings", "opening_balance", "withdrawal"].includes(c.type);

    if (isSavings) {
      const withdrawal = c.type === "withdrawal";
      push(acc.savings, product.id, {
        date: c.date,
        order: withdrawal ? 2 : 0,
        id: c.id,
        label:
          c.type === "opening_balance"
            ? "Balance brought forward"
            : withdrawal
              ? "Withdrawal"
              : "Deposit",
        delta: withdrawal ? -amount : amount,
      });
    } else if (c.type === "savings" || c.type === "other") {
      acc.other.push({
        date: c.date,
        id: c.id,
        product: product?.name || "Payment",
        amount,
      });
    }
  });

  loans.rows.forEach((l) => {
    const acc = accountFor(l.member_id);
    push(acc.loans, l.product_id, {
      date: l.date,
      order: 0,
      id: l.id,
      label: l.is_opening ? "Loan balance brought forward" : "Loan issued",
      delta: parseFloat(l.principal),
    });
    if (parseFloat(l.interest) > 0) {
      push(acc.loans, l.product_id, {
        date: l.date,
        order: 1,
        id: l.id,
        label: "Interest added to loan",
        delta: parseFloat(l.interest),
      });
    }
  });
  repayments.rows.forEach((r) => {
    push(accountFor(r.member_id).loans, r.product_id, {
      date: r.date,
      order: 2,
      id: r.id,
      label: "Repayment",
      delta: -parseFloat(r.amount),
    });
  });

  return { members: members.rows, accounts, productById };
};

// ---------- Working out a sheet ----------

const sum = (entries, keep) =>
  entries.reduce((total, e) => (keep(e) ? total + e.delta : total), 0);
const byDate = (a, b) =>
  a.date < b.date ? -1 : a.date > b.date ? 1 : a.order - b.order || a.id - b.id;

// Savings and loan totals as at the end of a date
const totalsAt = (acc, date) => {
  let savings = 0;
  let loans = 0;
  acc.savings.forEach((entries) => {
    savings += sum(entries, (e) => e.date <= date);
  });
  acc.loans.forEach((entries) => {
    loans += sum(entries, (e) => e.date <= date);
  });
  return { savings: round2(savings), loans: round2(loans) };
};

const snapshot = (v) => (v === null || v === undefined ? null : parseFloat(v));

// What went into the member's accounts after `from` and up to `to`
const buildSheet = (member, acc, from, to, productById) => {
  const nameOf = (id) => productById.get(id)?.name || `Product ${id}`;

  const blocks = (map, savings) => {
    const result = [];
    map.forEach((entries, productId) => {
      const lines = entries
        .filter((e) => e.date > from && e.date <= to)
        .sort(byDate);
      if (lines.length === 0) return;
      const bf = round2(sum(entries, (e) => e.date <= from));
      let balance = bf;
      result.push({
        product: nameOf(productId),
        bf,
        lines: lines.map((e) => {
          balance = round2(balance + e.delta);
          return savings
            ? {
                date: e.date,
                label: e.label,
                paid_in: e.delta > 0 ? e.delta : 0,
                withdrawn: e.delta < 0 ? -e.delta : 0,
                balance,
              }
            : {
                date: e.date,
                label: e.label,
                debit: e.delta > 0 ? e.delta : 0,
                credit: e.delta < 0 ? -e.delta : 0,
                balance,
              };
        }),
        closing: balance,
      });
    });
    return result.sort((a, b) => a.product.localeCompare(b.product));
  };

  const balances = (map) => {
    const result = [];
    map.forEach((entries, productId) => {
      const balance = round2(sum(entries, (e) => e.date <= to));
      if (Math.abs(balance) > 0.005)
        result.push({ product: nameOf(productId), balance });
    });
    return result.sort((a, b) => a.product.localeCompare(b.product));
  };

  const savings = blocks(acc.savings, true);
  const loans = blocks(acc.loans, false);
  const other = acc.other
    .filter((e) => e.date > from && e.date <= to)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id))
    .map((e) => ({
      date: e.date,
      product: e.product,
      amount: round2(e.amount),
    }));

  const brought = totalsAt(acc, from);
  const savedSavings = snapshot(member.passbook_savings);
  const savedLoans = snapshot(member.passbook_loans);
  const bfChanged =
    savedSavings !== null &&
    savedLoans !== null &&
    (Math.abs(brought.savings - savedSavings) > 0.005 ||
      Math.abs(brought.loans - savedLoans) > 0.005);

  const savingsBalances = balances(acc.savings);
  const loanBalances = balances(acc.loans);

  return {
    member: {
      id: member.id,
      full_name: member.full_name,
      member_number: member.member_number,
    },
    from,
    to,
    savings,
    loans,
    other,
    summary: {
      savings: savingsBalances,
      savings_total: round2(savingsBalances.reduce((t, b) => t + b.balance, 0)),
      loans: loanBalances,
      loans_total: round2(loanBalances.reduce((t, b) => t + b.balance, 0)),
    },
    bf_changed: bfChanged,
    count:
      savings.reduce((n, b) => n + b.lines.length, 0) +
      loans.reduce((n, b) => n + b.lines.length, 0) +
      other.length,
    // Sent back when marking, to prove nothing changed between printing and marking
    expected: totalsAt(acc, to),
  };
};

// ---------- Routes ----------

// GET /api/passbook?status=active|all
export const listPassbooks = async (req, res) => {
  try {
    const today = todayStr();
    const { members, accounts, productById } = await loadData(
      req.user.cooperativeId,
      null,
    );
    const activeOnly = req.query.status !== "all";

    const rows = members
      .filter((m) => !activeOnly || m.status === "active")
      .map((m) => {
        const base = {
          id: m.id,
          member_number: m.member_number,
          full_name: m.full_name,
          status: m.status,
        };
        if (!m.passbook_to)
          return { ...base, baseline: false, new_count: 0, bf_changed: false };
        const sheet = buildSheet(
          m,
          accounts.get(m.id) || emptyAcc(),
          m.passbook_to,
          today,
          productById,
        );
        return {
          ...base,
          baseline: true,
          passbook_to: m.passbook_to,
          updated_on: m.updated_on,
          new_count: sheet.count,
          bf_changed: sheet.bf_changed,
        };
      });

    res.json({ today, members: rows });
  } catch (err) {
    console.error("listPassbooks failed:", err);
    res.status(500).json({ error: "Server error" });
  }
};

// GET /api/passbook/sheets?ids=1,2,3&to=YYYY-MM-DD
export const getSheets = async (req, res) => {
  try {
    const ids = idList(req.query.ids);
    if (ids.length === 0)
      return res.status(400).json({ error: "Choose at least one member" });
    const to = validDate(req.query.to) ? req.query.to : todayStr();
    if (to > tomorrowStr())
      return res.status(400).json({ error: "The date can't be in the future" });

    const { members, accounts, productById } = await loadData(
      req.user.cooperativeId,
      ids,
    );
    const sheets = [];
    const skipped = [];
    members.forEach((m) => {
      if (!m.passbook_to) {
        skipped.push({ id: m.id, name: m.full_name });
        return;
      }
      sheets.push(
        buildSheet(
          m,
          accounts.get(m.id) || emptyAcc(),
          m.passbook_to,
          to,
          productById,
        ),
      );
    });
    res.json({ sheets, skipped });
  } catch (err) {
    console.error("getSheets failed:", err);
    res.status(500).json({ error: "Server error" });
  }
};

// POST /api/passbook/mark   body: { member_ids, to, expected: { [id]: { savings, loans } } }
export const markPassbooks = async (req, res) => {
  const client = await pool.connect();
  try {
    const ids = idList(req.body?.member_ids);
    const to = req.body?.to;
    if (ids.length === 0)
      return res.status(400).json({ error: "Choose at least one member" });
    if (!validDate(to) || to > tomorrowStr())
      return res.status(400).json({ error: "Choose a valid date" });
    const expected = req.body?.expected || {};

    const { members, accounts } = await loadData(req.user.cooperativeId, ids);
    const changed = [];
    let marked = 0;

    await client.query("BEGIN");
    for (const m of members) {
      const totals = totalsAt(accounts.get(m.id) || emptyAcc(), to);
      const exp = expected[m.id];
      // Entries were recorded after the sheet was printed, so the printed sheet is out of date
      if (
        exp &&
        (Math.abs(parseFloat(exp.savings) - totals.savings) > 0.005 ||
          Math.abs(parseFloat(exp.loans) - totals.loans) > 0.005)
      ) {
        changed.push(m.full_name);
        continue;
      }
      await client.query(
        `UPDATE members SET passbook_to = $1, passbook_savings = $2, passbook_loans = $3, passbook_updated_at = NOW()
         WHERE id = $4 AND cooperative_id = $5`,
        [to, totals.savings, totals.loans, m.id, req.user.cooperativeId],
      );
      marked++;
    }
    await client.query("COMMIT");
    res.json({ marked, changed });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("markPassbooks failed:", err);
    res.status(500).json({ error: "Server error" });
  } finally {
    client.release();
  }
};

// POST /api/passbook/baseline   body: { date, scope: "active" | "all" }
// Says "these passbooks already show everything up to this date", for members who have no starting point yet
export const setBaseline = async (req, res) => {
  const client = await pool.connect();
  try {
    const date = req.body?.date;
    if (!validDate(date) || date > tomorrowStr())
      return res.status(400).json({ error: "Choose a valid date" });
    const all = req.body?.scope === "all";

    const { members, accounts } = await loadData(req.user.cooperativeId, null);
    let count = 0;

    await client.query("BEGIN");
    for (const m of members) {
      if (m.passbook_to || (!all && m.status !== "active")) continue;
      const totals = totalsAt(accounts.get(m.id) || emptyAcc(), date);
      await client.query(
        `UPDATE members SET passbook_to = $1, passbook_savings = $2, passbook_loans = $3, passbook_updated_at = NOW()
         WHERE id = $4 AND cooperative_id = $5`,
        [date, totals.savings, totals.loans, m.id, req.user.cooperativeId],
      );
      count++;
    }
    await client.query("COMMIT");
    res.json({ set: count });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("setBaseline failed:", err);
    res.status(500).json({ error: "Server error" });
  } finally {
    client.release();
  }
};
