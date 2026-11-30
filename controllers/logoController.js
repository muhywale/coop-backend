import pool from "../config/db.js";

const MAX_BYTES = 72 * 1024;

// The first bytes of the file must really be that kind of picture
const looksLike = (type, buf) => {
  if (type === "image/png")
    return (
      buf.length > 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    );
  if (type === "image/jpeg")
    return (
      buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff
    );
  if (type === "image/webp") {
    return (
      buf.length > 12 &&
      buf.toString("ascii", 0, 4) === "RIFF" &&
      buf.toString("ascii", 8, 12) === "WEBP"
    );
  }
  return false;
};

// POST /api/cooperative-logo   body: { image: "data:image/png;base64,..." }
export const uploadLogo = async (req, res) => {
  const client = await pool.connect();
  try {
    const coopId = req.user.cooperativeId;
    const match =
      /^data:(image\/(?:png|webp|jpeg));base64,([A-Za-z0-9+/]+={0,2})$/.exec(
        String(req.body?.image || ""),
      );
    if (!match)
      return res
        .status(400)
        .json({ error: "Choose a PNG, JPG or WebP picture" });

    const type = match[1];
    const buffer = Buffer.from(match[2], "base64");
    if (buffer.length === 0 || buffer.length > MAX_BYTES) {
      return res
        .status(400)
        .json({
          error: "That picture is too large. Try a smaller or simpler one.",
        });
    }
    if (!looksLike(type, buffer))
      return res.status(400).json({ error: "That file isn't a real picture" });

    // The version in the address makes browsers fetch the new logo straight away
    const url = `/api/cooperative-logo/${coopId}?v=${Date.now()}`;

    await client.query("BEGIN");
    await client.query(
      `INSERT INTO cooperative_logos (cooperative_id, data, content_type, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (cooperative_id) DO UPDATE SET data = EXCLUDED.data, content_type = EXCLUDED.content_type, updated_at = NOW()`,
      [coopId, buffer, type],
    );
    await client.query("UPDATE cooperatives SET logo_url = $1 WHERE id = $2", [
      url,
      coopId,
    ]);
    await client.query("COMMIT");

    res.json({ logo_url: url, message: "Logo saved" });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("uploadLogo failed:", err);
    res.status(500).json({ error: "Couldn't save the logo" });
  } finally {
    client.release();
  }
};

// DELETE /api/cooperative-logo
export const deleteLogo = async (req, res) => {
  const client = await pool.connect();
  try {
    const coopId = req.user.cooperativeId;
    await client.query("BEGIN");
    await client.query(
      "DELETE FROM cooperative_logos WHERE cooperative_id = $1",
      [coopId],
    );
    await client.query(
      "UPDATE cooperatives SET logo_url = NULL WHERE id = $1",
      [coopId],
    );
    await client.query("COMMIT");
    res.json({ message: "Logo removed" });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("deleteLogo failed:", err);
    res.status(500).json({ error: "Couldn't remove the logo" });
  } finally {
    client.release();
  }
};

// GET /api/cooperative-logo/:id   (public: a logo isn't private, and an image tag can't send a login)
export const getLogo = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(404).end();

    const result = await pool.query(
      "SELECT data, content_type FROM cooperative_logos WHERE cooperative_id = $1",
      [id],
    );
    if (result.rows.length === 0) return res.status(404).end();

    res.set({
      "Content-Type": result.rows[0].content_type,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "cross-origin",
    });
    res.send(result.rows[0].data);
  } catch (err) {
    console.error("getLogo failed:", err);
    res.status(500).end();
  }
};
