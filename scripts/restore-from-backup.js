#!/usr/bin/env node
/*
  Rebuilds a cooperative database from the JSON file on the app's Backup page.

  Usage (from the backend folder):
    node scripts/restore-from-backup.js <backup.json> --target <postgres-url> [--apply] [--replace] [--logins <file.csv>]

  Without --apply it is a DRY RUN: everything is rehearsed inside a transaction and rolled back, so nothing changes.
  --replace deletes the backup's cooperative(s) from the target first. Use it to repair a cooperative in a database
  that still contains it. It is never needed for an empty database.
*/
import fs from "fs";
import readline from "readline";
import crypto from "crypto";
import pg from "pg";
import bcrypt from "bcrypt";

const { Client } = pg;

// Parents first. "core" tables must exist in the target; the others are skipped with a note if they don't.
const TABLES = [
  { name: "cooperatives", core: true },
  { name: "chart_of_accounts", core: true },
  { name: "settings" },
  { name: "products", core: true },
  { name: "members", core: true },
  { name: "users", core: true },
  { name: "member_aliases" },
  { name: "loans", core: true },
  { name: "contributions", core: true },
  { name: "loan_repayments", core: true },
  { name: "journal_entries", core: true },
  { name: "journal_lines", core: true },
  { name: "cooperative_rules", key: "cooperative_id" },
  { name: "member_dues" },
  { name: "loan_borrowing_rules" },
  { name: "loan_form_fees" },
  { name: "fine_rules" },
  { name: "loan_installment_overrides" },
  { name: "member_requests" },
  { name: "notices" },
  { name: "payment_layouts" }
  { name: "activity_log" },
];

const USAGE = `
Usage:
  node scripts/restore-from-backup.js <backup.json> --target <postgres-url> [--apply] [--replace] [--logins <file.csv>]

  (no --apply)  Dry run: rehearses everything, then rolls it back. Nothing is changed.
  --apply       Does it for real, after you type the target database name to confirm.
  --replace     Deletes the backup's cooperative(s) from the target first, then restores them.
  --logins      Where to write the new temporary passwords (default: restored-logins-<time>.csv).
`;

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const option = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};
const file = argv.find(
  (a, i) =>
    !a.startsWith("--") &&
    (i === 0 || !["--target", "--logins"].includes(argv[i - 1])),
);

const q = (id) => `"${String(id).replace(/"/g, '""')}"`;
const chunks = (rows, size) => {
  const out = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
};
const stamp = () => new Date().toISOString().replace(/[:T]/g, "-").slice(0, 19);
const fail = (message) => {
  console.error(`\n${message}\n`);
  process.exit(1);
};
const ask = (question) =>
  new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });

// Readable temporary password (no look-alike characters such as 0/O or 1/l)
const ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
const tempPassword = () => {
  let p;
  do {
    p = Array.from(
      { length: 10 },
      () => ALPHABET[crypto.randomInt(ALPHABET.length)],
    ).join("");
  } while (!/[A-Za-z]/.test(p) || !/\d/.test(p));
  return p;
};

const csvCell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;

async function main() {
  const targetUrl = option("--target");
  if (flag("--help") || !file || !targetUrl) {
    console.log(USAGE);
    process.exit(file && targetUrl ? 0 : 1);
  }
  const apply = flag("--apply");
  const replace = flag("--replace");

  // 1. Read and check the backup file
  if (!fs.existsSync(file)) fail(`Can't find ${file}`);
  let backup;
  try {
    backup = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (err) {
    fail(`That file isn't valid JSON: ${err.message}`);
  }
  const tables = backup.tables;
  if (
    !tables ||
    !Array.isArray(tables.cooperatives) ||
    tables.cooperatives.length === 0
  ) {
    fail(
      "This doesn't look like a backup from the Backup page (no cooperatives found in it).",
    );
  }
  const coops = tables.cooperatives;
  const coopIds = coops.map((c) => c.id);

  console.log(
    `\nBackup taken ${backup.meta?.exported_at || "(unknown time)"}, scope: ${backup.meta?.scope || "?"}`,
  );
  console.log(
    `Cooperatives: ${coops.map((c) => `${c.name} (id ${c.id})`).join(", ")}`,
  );
  if (backup.meta?.format !== 2) {
    console.log(
      "Note: this backup was made before the latest additions, so newer settings tables may be missing from it.",
    );
  }

  // 2. Look at the target database
  let url;
  try {
    url = new URL(targetUrl);
  } catch {
    fail(
      "The --target address isn't a valid postgres URL. It should look like postgresql://user:password@host:5432/dbname",
    );
  }
  const dbName = decodeURIComponent(url.pathname.replace(/^\//, ""));
  const local = ["localhost", "127.0.0.1", "::1"].includes(url.hostname);
  const client = new Client({
    connectionString: targetUrl,
    ssl: local ? false : { rejectUnauthorized: false },
  });
  await client.connect();

  const columns = {};
  for (const t of TABLES) {
    const r = await client.query(
      "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1",
      [t.name],
    );
    columns[t.name] = new Set(r.rows.map((x) => x.column_name));
  }

  // 3. Work out what will be inserted, and what can't be
  const warnings = [];
  const conflicts = [];
  const plan = [];

  for (const t of TABLES) {
    const rows = tables[t.name] || [];
    if (rows.length === 0) continue;

    if (columns[t.name].size === 0) {
      if (t.core) {
        await client.end();
        fail(
          `The target database has no "${t.name}" table. Create the tables first by running schema.sql on it.`,
        );
      }
      warnings.push(
        `"${t.name}" doesn't exist in the target, so its ${rows.length} row(s) were skipped.`,
      );
      continue;
    }

    let keys = Object.keys(rows[0]);
    if (t.name === "users")
      keys = [
        ...new Set([
          ...keys,
          "password_hash",
          "must_change_password",
          "password_changed_at",
        ]),
      ];
    const cols = keys.filter((k) => columns[t.name].has(k));
    const dropped = keys.filter(
      (k) =>
        !columns[t.name].has(k) &&
        ![
          "password_hash",
          "must_change_password",
          "password_changed_at",
        ].includes(k),
    );
    if (dropped.length)
      warnings.push(
        `"${t.name}": these columns are in the backup but not in the target, so they were not restored: ${dropped.join(", ")}`,
      );

    if (!replace) {
      const keyCol = t.key || "id";
      const ids = rows
        .map((r) => r[keyCol])
        .filter((v) => v !== null && v !== undefined);
      if (ids.length && columns[t.name].has(keyCol)) {
        const c = await client.query(
          `SELECT COUNT(*)::int AS n FROM ${q(t.name)} WHERE ${q(keyCol)} = ANY($1::bigint[])`,
          [ids],
        );
        if (c.rows[0].n > 0)
          conflicts.push(
            `${t.name}: ${c.rows[0].n} row(s) already exist with the same ids`,
          );
      }
    }
    plan.push({ name: t.name, rows, cols });
  }

  console.log(`\nTarget: database "${dbName}" on ${url.hostname}`);
  console.log("\nRows to restore:");
  plan.forEach((p) =>
    console.log(`  ${p.name.padEnd(28)} ${String(p.rows.length).padStart(8)}`),
  );
  if (warnings.length) {
    console.log("\nNotes:");
    warnings.forEach((w) => console.log(`  - ${w}`));
  }

  if (conflicts.length) {
    await client.end();
    fail(
      `The target database already contains some of this data:\n  - ${conflicts.join("\n  - ")}\n\n` +
        "To restore into an empty database, create a new one and run schema.sql on it first.\n" +
        "To rebuild this cooperative inside the database that already has it, add --replace (after a pgAdmin backup).",
    );
  }

  // 4. Confirm, for a real run
  if (apply) {
    console.log(
      `\nAbout to write to database "${dbName}" on ${url.hostname}.` +
        (replace
          ? `\nThis will DELETE and rebuild the data of: ${coops.map((c) => c.name).join(", ")}.`
          : ""),
    );
    const answer = await ask(
      `Type the database name (${dbName}) to continue, or anything else to cancel: `,
    );
    if (answer !== dbName) {
      await client.end();
      fail("Cancelled. Nothing was changed.");
    }
  } else {
    console.log(
      "\nDRY RUN: everything below is rehearsed and then rolled back.",
    );
  }

  // 5. Restore, all in one transaction
  const logins = [];
  const prepareUsers = async (rows) => {
    const out = [];
    for (let i = 0; i < rows.length; i += 20) {
      const part = rows.slice(i, i + 20);
      const done = await Promise.all(
        part.map(async (u) => {
          const password = tempPassword();
          logins.push({ username: u.username, role: u.role, password });
          return {
            ...u,
            password_hash: apply ? await bcrypt.hash(password, 10) : "dry-run",
            must_change_password: true,
            password_changed_at: new Date().toISOString(), // also ends any old sessions
          };
        }),
      );
      out.push(...done);
    }
    return out;
  };

  try {
    await client.query("BEGIN");

    if (replace) {
      for (const t of [...TABLES].reverse()) {
        if (t.name === "cooperatives" || !columns[t.name].has("cooperative_id"))
          continue;
        const r = await client.query(
          `DELETE FROM ${q(t.name)} WHERE cooperative_id = ANY($1::int[])`,
          [coopIds],
        );
        if (r.rowCount)
          console.log(`  cleared ${r.rowCount} existing row(s) from ${t.name}`);
      }
    }

    for (const item of plan) {
      let rows = item.rows;
      if (item.name === "users") rows = await prepareUsers(rows);
      if (item.name === "cooperatives") {
        // An uploaded logo lives in a table that isn't in the backup, so the link would point at nothing
        rows = rows.map((c) => {
          if (
            typeof c.logo_url === "string" &&
            c.logo_url.startsWith("/api/cooperative-logo/")
          ) {
            warnings.push(
              `"${c.name}": its uploaded logo isn't in the backup. Upload it again on Cooperative Settings.`,
            );
            return { ...c, logo_url: null };
          }
          return c;
        });
      }

      const list = item.cols.map(q).join(", ");
      const upsert =
        item.name === "cooperatives"
          ? ` ON CONFLICT (id) DO UPDATE SET ${item.cols
              .filter((c) => c !== "id")
              .map((c) => `${q(c)} = EXCLUDED.${q(c)}`)
              .join(", ")}`
          : "";
      for (const part of chunks(rows, 1000)) {
        await client.query(
          `INSERT INTO ${q(item.name)} (${list}) SELECT ${list} FROM jsonb_populate_recordset(NULL::${q(item.name)}, $1::jsonb)${upsert}`,
          [JSON.stringify(part)],
        );
      }
      console.log(
        `  restored ${String(rows.length).padStart(7)}  ${item.name}`,
      );
    }

    // 6. Check the result against the backup
    for (const item of plan) {
      const where =
        item.name === "cooperatives"
          ? "id = ANY($1::int[])"
          : "cooperative_id = ANY($1::int[])";
      const r = await client.query(
        `SELECT COUNT(*)::int AS n FROM ${q(item.name)} WHERE ${where}`,
        [coopIds],
      );
      if (r.rows[0].n !== item.rows.length) {
        throw new Error(
          `${item.name}: the backup has ${item.rows.length} row(s) but the target ended up with ${r.rows[0].n}`,
        );
      }
    }

    if (columns.journal_lines.size) {
      const totals = await client.query(
        "SELECT COALESCE(SUM(debit),0) AS d, COALESCE(SUM(credit),0) AS c FROM journal_lines WHERE cooperative_id = ANY($1::int[])",
        [coopIds],
      );
      const unbalanced = await client.query(
        `SELECT COUNT(*)::int AS n FROM (
           SELECT journal_entry_id FROM journal_lines WHERE cooperative_id = ANY($1::int[])
           GROUP BY journal_entry_id HAVING ABS(SUM(debit) - SUM(credit)) > 0.005
         ) x`,
        [coopIds],
      );
      const d = parseFloat(totals.rows[0].d);
      const c = parseFloat(totals.rows[0].c);
      console.log(
        `\n  Ledger totals: debits ${d.toLocaleString()}, credits ${c.toLocaleString()}`,
      );
      if (Math.abs(d - c) > 0.005 || unbalanced.rows[0].n > 0) {
        console.log(
          `  WARNING: ${unbalanced.rows[0].n} ledger entr(ies) don't balance. If the live app showed the same imbalance, this copies it faithfully.`,
        );
      } else {
        console.log("  Every ledger entry balances.");
      }
    }

    if (apply) {
      // Make new rows get fresh ids instead of colliding with the restored ones
      for (const item of plan) {
        if (!columns[item.name].has("id")) continue;
        const seq = await client.query(
          "SELECT pg_get_serial_sequence($1, 'id') AS seq",
          [`public.${q(item.name)}`],
        );
        if (!seq.rows[0].seq) continue;
        await client.query(
          `SELECT setval($1::regclass, GREATEST((SELECT COALESCE(MAX(id), 0) FROM ${q(item.name)}), 1),
                         (SELECT COUNT(*) > 0 FROM ${q(item.name)}))`,
          [seq.rows[0].seq],
        );
      }

      // Written before COMMIT, so the passwords exist the moment the data does
      if (logins.length) {
        const out = option("--logins") || `restored-logins-${stamp()}.csv`;
        fs.writeFileSync(
          out,
          [
            "username,role,temporary_password",
            ...logins.map((l) =>
              [l.username, l.role, l.password].map(csvCell).join(","),
            ),
          ].join("\n"),
          { mode: 0o600 },
        );
        console.log(
          `\n  New temporary passwords for ${logins.length} login(s) saved to ${out}`,
        );
        console.log(
          "  Everyone must set their own at first login. Keep this file private and delete it once the passwords are handed out.",
        );
      }
      await client.query("COMMIT");
      console.log("\nDONE. The data is restored.");
      if (warnings.length) {
        console.log("\nRemember:");
        warnings.forEach((w) => console.log(`  - ${w}`));
      }
      console.log(
        "\nNext: point the backend's DATABASE_URL at this database, restart it, log in as an admin with a temporary password, and check the Trial Balance.",
      );
    } else {
      await client.query("ROLLBACK");
      console.log(
        "\nDRY RUN finished. Nothing was changed. If this all looks right, run the same command again with --apply.",
      );
    }
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error(`\nRESTORE FAILED, and nothing was changed: ${err.message}`);
    if (err.code === "23505")
      console.error(
        "Hint: a unique value (such as a username or member number) already exists in the target. Use an empty database, or --replace.",
      );
    if (err.code === "23503")
      console.error(
        "Hint: a row points at something that isn't there. The backup may be partial, or the target's tables differ from the original.",
      );
    if (err.code === "23502")
      console.error(
        "Hint: the target has a required column that the backup doesn't contain. Create the target from a schema.sql taken from the same version of the app.",
      );
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}

main().catch((err) => fail(err.message));
