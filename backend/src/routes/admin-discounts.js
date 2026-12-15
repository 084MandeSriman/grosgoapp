import { Router } from "express";
import { query, queryOne, withTransaction } from "../db.js";
import { bad, HttpError, notFound, parseJson } from "../utils/http.js";
import { readDiscount } from "../utils/discounts.js";

const r = Router();
const FIELDS = "title,code,kind,enabled,starts_at,ends_at,config";

function conflict(error) {
  if (error.code === "ER_DUP_ENTRY") throw new HttpError(409, "That discount code already exists.");
  throw error;
}

async function activity(conn, id, admin, action) {
  await conn.query("INSERT INTO discount_activity (discount_id,actor_id,action) VALUES (?,?,?)", [id, admin, action]);
}

r.param("id", (_req, _res, next, id) => {
  if (!/^[1-9]\d{0,19}$/.test(id)) throw notFound("Discount not found.");
  next();
});

r.get("/", async (_req, res) => {
  const rows = await query(`SELECT d.id,d.title,d.code,d.kind,d.enabled,d.config,
    DATE_FORMAT(d.starts_at,'%Y-%m-%dT%H:%i:%sZ') AS startsAt,
    DATE_FORMAT(d.ends_at,'%Y-%m-%dT%H:%i:%sZ') AS endsAt,
    CASE WHEN d.enabled=0 THEN 'Disabled'
      WHEN d.starts_at > UTC_TIMESTAMP() THEN 'Scheduled'
      WHEN d.ends_at <= UTC_TIMESTAMP() THEN 'Expired' ELSE 'Active' END AS status,
    (SELECT COUNT(*) FROM discount_redemptions r WHERE r.discount_id=d.id) AS used
    FROM discounts d WHERE d.archived_at IS NULL ORDER BY d.updated_at DESC,d.id DESC`);
  res.json({ items: rows.map((row) => ({ ...row, enabled: !!row.enabled, used: Number(row.used),
    method: row.code ? "code" : "automatic", config: parseJson(row.config, {}) })) });
});

r.get("/options", async (_req, res) => {
  const [products, collections, customers] = await Promise.all([
    query("SELECT id,name FROM products ORDER BY name,id"),
    query("SELECT id,title AS name FROM categories ORDER BY title,id"),
    query("SELECT id,CONCAT(name,' · ',email) AS name FROM users WHERE role='customer' ORDER BY name,id"),
  ]);
  res.json({ products, collections, customers });
});

r.post("/", async (req, res) => {
  const fields = readDiscount(req.body);
  const id = await withTransaction(async (conn) => {
    const [result] = await conn.query(`INSERT INTO discounts (${FIELDS}) VALUES (?)`, [fields]);
    await activity(conn, result.insertId, req.user.id, "Created");
    return result.insertId;
  }).catch(conflict);
  res.status(201).json({ id });
});

r.put("/:id", async (req, res) => {
  const fields = readDiscount(req.body);
  await withTransaction(async (conn) => {
    const [result] = await conn.query(`UPDATE discounts SET ${FIELDS.split(",").map((field) => field + "=?").join(",")}
      WHERE id=? AND archived_at IS NULL`, [...fields, req.params.id]);
    if (!result.affectedRows) throw notFound("Discount not found.");
    await activity(conn, req.params.id, req.user.id, "Updated");
  }).catch(conflict);
  res.json({ ok: true });
});

r.patch("/status", async (req, res) => {
  const { ids, enabled } = req.body ?? {};
  if (!Array.isArray(ids) || !ids.length || ids.length > 100 || ids.some((id) => !/^[1-9]\d{0,19}$/.test(String(id))) ||
    typeof enabled !== "boolean") throw bad("Select discounts and a status.");
  await withTransaction(async (conn) => {
    const [rows] = await conn.query("SELECT id FROM discounts WHERE id IN (?) AND archived_at IS NULL AND enabled <> ? ORDER BY id FOR UPDATE", [ids, enabled]);
    if (!rows.length) return;
    await conn.query("UPDATE discounts SET enabled=? WHERE id IN (?)", [enabled, rows.map((row) => row.id)]);
    for (const row of rows) await activity(conn, row.id, req.user.id, enabled ? "Enabled" : "Disabled");
  });
  res.json({ ok: true });
});

r.get("/:id/activity", async (req, res) => {
  const id = req.params.id;
  if (!(await queryOne("SELECT id FROM discounts WHERE id=?", [id]))) throw notFound("Discount not found.");
  const [changes, redemptions] = await Promise.all([
    query(`SELECT a.action,a.created_at AS createdAt,u.name AS actor FROM discount_activity a JOIN users u ON u.id=a.actor_id
      WHERE a.discount_id=? ORDER BY a.id DESC LIMIT 100`, [id]),
    query(`SELECT o.id AS orderId,o.number,r.amount,o.created_at AS createdAt,o.status FROM discount_redemptions r
      JOIN orders o ON o.id=r.order_id WHERE r.discount_id=? ORDER BY o.id DESC LIMIT 100`, [id]),
  ]);
  res.json({ changes, redemptions });
});

r.delete("/:id", async (req, res) => {
  await withTransaction(async (conn) => {
    const [result] = await conn.query("UPDATE discounts SET archived_at=UTC_TIMESTAMP(),enabled=0 WHERE id=? AND archived_at IS NULL", [req.params.id]);
    if (!result.affectedRows) throw notFound("Discount not found.");
    await activity(conn, req.params.id, req.user.id, "Archived");
  });
  res.json({ ok: true });
});

export default r;
