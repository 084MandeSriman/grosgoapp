import { Router } from "express";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { query, queryOne, withTransaction } from "../db.js";
import { bad, clamp, emailOk, HttpError, int, notFound, parseJson, str } from "../utils/http.js";

const r = Router();
const idOk = (id) => /^[1-9]\d{0,19}$/.test(String(id));
const escapeLike = (text) => `%${text.replace(/[\\%_]/g, "\\$&")}%`;
const customerFrom = `FROM users u
  LEFT JOIN customer_profiles cp ON cp.user_id = u.id
  LEFT JOIN customer_companies cc ON cc.id = cp.company_id
  LEFT JOIN newsletter_subscribers n ON n.email = u.email
  LEFT JOIN addresses a ON a.id = (
    SELECT id FROM addresses WHERE user_id = u.id ORDER BY is_default DESC, id LIMIT 1
  )
  LEFT JOIN orders recent ON recent.id = (
    SELECT id FROM orders WHERE user_id = u.id ORDER BY created_at DESC, id DESC LIMIT 1
  )
  LEFT JOIN (SELECT user_id, COUNT(*) AS orders,
    SUM(CASE WHEN status <> 'cancelled' THEN total ELSE 0 END) AS spent FROM orders GROUP BY user_id) sales ON sales.user_id = u.id`;
const CUSTOMER_SELECT = `SELECT u.id,u.name,u.email,u.phone,u.is_active,u.created_at,cp.details,cp.company_id,cc.name AS company,
  n.id IS NOT NULL AS subscribed,COALESCE(sales.orders,0) AS orders,COALESCE(sales.spent,0) AS spent,
  a.id AS address_id,a.label,a.line,a.city,a.postcode,COALESCE(a.city,recent.delivery_city,'') AS location ${customerFrom}`;

const customerOut = (row) => ({
  id: row.id, name: row.name, email: row.email, phone: row.phone, isActive: !!row.is_active,
  createdAt: row.created_at, orders: Number(row.orders), spent: Number(row.spent), subscribed: !!row.subscribed,
  location: row.location, company: row.company, companyId: row.company_id,
  address: row.address_id ? { label: row.label, line: row.line, city: row.city, postcode: row.postcode } : null,
  details: parseJson(row.details, {}),
});

const ORDERS = { newest: "u.created_at DESC, u.id DESC", name: "u.name, u.id", spent: "spent DESC, u.id DESC", orders: "orders DESC, u.id DESC" };
const LANGUAGES = ["en", "hi", "ta", "te", "gu", "ml", "kn", "bn", "pa", "ur"];
const TAX_SETTINGS = ["collect", "exempt"];

function filters(input = {}) {
  return {
    q: str(input.q, 150), tag: str(input.tag, 80),
    status: ["active", "inactive"].includes(input.status) ? input.status : "",
    email: ["subscribed", "not-subscribed"].includes(input.email) ? input.email : "",
    company: idOk(input.company) ? String(input.company) : "",
    minOrders: clamp(int(input.minOrders), 0, 1000000),
  };
}

async function customer(id) {
  if (!idOk(id)) throw notFound("Customer not found.");
  const row = await queryOne(`${CUSTOMER_SELECT} WHERE u.role = 'customer' AND u.id = ?`, [id]);
  if (!row) throw notFound("Customer not found.");
  return customerOut(row);
}

function readCustomer(body, existing = {}) {
  const name = str(body?.name ?? existing.name, 120);
  const email = str(body?.email ?? existing.email, 190).toLowerCase();
  const raw = str(body?.phone ?? existing.phone, 40);
  const compact = raw.replace(/[ ().-]/g, "").replace(/^00/, "+");
  const phone = /^0\d{9,10}$/.test(compact) ? "+44" + compact.slice(1) : compact;
  if (!name || !emailOk(email)) throw bad("Enter a name and valid email address.");
  if (phone && !/^\+[1-9]\d{7,14}$/.test(phone)) throw bad("Enter a valid phone number with its country code.");
  const oldDetails = parseJson(existing.details, {}) || {};
  const samePhone = phone === (existing.phone ?? "");
  const input = body?.details ?? {};
  const language = input.language ?? oldDetails.language ?? "en";
  const taxSetting = input.taxSetting ?? oldDetails.taxSetting ?? "collect";
  if (!LANGUAGES.includes(language) || !TAX_SETTINGS.includes(taxSetting)) throw bad("Choose a valid language and tax setting.");
  for (const value of [body?.isActive, body?.emailConsent, input.smsConsent, input.whatsappConsent]) {
    if (value !== undefined && typeof value !== "boolean") throw bad("Consent and account status must be true or false.");
  }
  const details = {
    language, taxSetting, notes: str(input.notes ?? oldDetails.notes, 4000),
    tags: str(input.tags ?? oldDetails.tags, 500), vatNumber: str(input.vatNumber ?? oldDetails.vatNumber, 40),
    smsConsent: input.smsConsent ?? (samePhone && !!oldDetails.smsConsent),
    whatsappConsent: input.whatsappConsent ?? (samePhone && !!oldDetails.whatsappConsent),
  };
  if (!phone && (details.smsConsent || details.whatsappConsent)) throw bad("Add a phone number before recording mobile marketing consent.");
  const companyId = Object.hasOwn(body ?? {}, "companyId") ? body.companyId || null : existing.company_id ?? null;
  if (companyId !== null && !idOk(companyId)) throw bad("Choose a valid company.");
  let address;
  if (body?.address != null) {
    const { line, city, postcode, label } = body.address;
    address = [str(label, 60) || "Home", str(line, 255), str(city, 120), str(postcode, 20)];
    if (address.slice(1).some((value) => !value)) throw bad("Enter the street address, town or city and postcode.");
  }
  return { name, email, phone, details, companyId, address, isActive: body?.isActive ?? !!(existing.is_active ?? true),
    emailConsent: body?.emailConsent };
}

function duplicate(error) {
  if (error.code === "ER_DUP_ENTRY") throw new HttpError(409, "That email, mobile number or name is already in use.");
  if (error.code === "ER_NO_REFERENCED_ROW_2") throw bad("The selected company no longer exists.");
  throw error;
}

async function saveDetails(conn, id, record, oldEmail) {
  await conn.query(`INSERT INTO customer_profiles (user_id,company_id,details) VALUES (?,?,?)
    ON DUPLICATE KEY UPDATE company_id=VALUES(company_id),details=VALUES(details)`,
  [id, record.companyId, JSON.stringify(record.details)]);
  const [[auth]] = await conn.query("SELECT user_id FROM user_auth WHERE user_id=? FOR UPDATE", [id]);
  if (auth) await conn.query("UPDATE user_auth SET mobile=? WHERE user_id=?", [record.phone || null, id]);
  else await conn.query("INSERT INTO user_auth (user_id,mobile) VALUES (?,?)", [id, record.phone || null]);
  if (oldEmail && oldEmail !== record.email) {
    await conn.query("UPDATE user_auth SET session_version=session_version+1,reset_hash=NULL,reset_expires_at=NULL WHERE user_id=?", [id]);
  }
  if (record.emailConsent === true) await conn.query("INSERT IGNORE INTO newsletter_subscribers (email) VALUES (?)", [record.email]);
  if (record.emailConsent === false) await conn.query("DELETE FROM newsletter_subscribers WHERE email = ?", [record.email]);
  if (record.address) {
    const [[address]] = await conn.query("SELECT id FROM addresses WHERE user_id=? ORDER BY is_default DESC,id LIMIT 1 FOR UPDATE", [id]);
    await conn.query("UPDATE addresses SET is_default=0 WHERE user_id=? AND is_default=1", [id]);
    if (address) await conn.query("UPDATE addresses SET label=?,line=?,city=?,postcode=?,is_default=1 WHERE id=?", [...record.address, address.id]);
    else await conn.query("INSERT INTO addresses (user_id,label,line,city,postcode,is_default) VALUES (?,?,?,?,?,1)", [id, ...record.address]);
  }
}

async function insertCustomer(conn, record, passwordHash) {
  const [result] = await conn.query("INSERT INTO users (name,email,phone,password_hash,is_active,role) VALUES (?,?,?,?,?,'customer')",
    [record.name, record.email, record.phone, passwordHash, record.isActive]);
  await saveDetails(conn, result.insertId, record);
  return result.insertId;
}

r.get("/", async (req, res) => {
  const page = Math.max(1, int(req.query.page, 1));
  const pageSize = clamp(int(req.query.pageSize, 20), 1, 100);
  const f = filters(req.query);
  const conditions = ["u.role = 'customer'"], args = [];
  if (f.q) {
    conditions.push("(u.name LIKE ? OR u.email LIKE ? OR u.phone LIKE ? OR a.city LIKE ? OR cc.name LIKE ?)");
    args.push(...Array(5).fill(escapeLike(f.q)));
  }
  if (f.tag) { conditions.push("JSON_UNQUOTE(JSON_EXTRACT(cp.details, '$.tags')) LIKE ?"); args.push(escapeLike(f.tag)); }
  if (f.status) { conditions.push("u.is_active = ?"); args.push(f.status === "active" ? 1 : 0); }
  if (f.email) conditions.push(f.email === "subscribed" ? "n.id IS NOT NULL" : "n.id IS NULL");
  if (f.company) { conditions.push("cp.company_id = ?"); args.push(f.company); }
  if (f.minOrders) { conditions.push("COALESCE(sales.orders, 0) >= ?"); args.push(f.minOrders); }
  const where = " WHERE " + conditions.join(" AND ");
  const sort = Object.hasOwn(ORDERS, req.query.sort) ? ORDERS[req.query.sort] : ORDERS.newest;
  const [summary, rows] = await Promise.all([
    queryOne("SELECT COUNT(*) AS total " + customerFrom + where, args),
    query(`${CUSTOMER_SELECT}${where} ORDER BY ${sort} LIMIT ? OFFSET ?`, [...args, pageSize, (page - 1) * pageSize]),
  ]);
  res.json({ items: rows.map(customerOut), total: Number(summary.total), page, pageSize });
});

// A generated credential is never sent to the customer. Existing password reset sets their first password.
const unusedPassword = () => bcrypt.hash(randomBytes(32).toString("hex"), 10);

r.post("/", async (req, res) => {
  const record = readCustomer(req.body);
  const hash = await unusedPassword();
  const id = await withTransaction((conn) => insertCustomer(conn, record, hash)).catch(duplicate);
  res.status(201).json({ customer: await customer(id) });
});

r.post("/import", async (req, res) => {
  const rows = req.body?.customers;
  if (!Array.isArray(rows) || !rows.length || rows.length > 100) throw bad("Import 1 to 100 customers at a time.");
  const records = rows.map((row, index) => {
    try {
      return readCustomer({ ...row, companyId: null, emailConsent: undefined,
        details: { ...row?.details, smsConsent: false, whatsappConsent: false } });
    } catch (error) { throw bad(`Customer ${index + 1}: ${error.message}`); }
  });
  const hash = await unusedPassword();
  await withTransaction(async (conn) => {
    for (const record of records) await insertCustomer(conn, record, hash);
  }).catch(duplicate);
  res.status(201).json({ imported: records.length });
});

r.patch("/status", async (req, res) => {
  const { ids, isActive } = req.body ?? {};
  if (!Array.isArray(ids) || !ids.length || ids.length > 100 || ids.some((id) => !idOk(id)) || typeof isActive !== "boolean") {
    throw bad("Select up to 100 customers and choose an account status.");
  }
  await withTransaction(async (conn) => {
    const [rows] = await conn.query("SELECT id FROM users WHERE role='customer' AND id IN (?) AND is_active <> ? ORDER BY id FOR UPDATE", [ids, isActive]);
    if (!rows.length) return;
    const changed = rows.map(({ id }) => id);
    await conn.query("UPDATE users SET is_active=? WHERE id IN (?)", [isActive, changed]);
    if (!isActive) await conn.query(`INSERT INTO user_auth (user_id,session_version) VALUES ?
      ON DUPLICATE KEY UPDATE session_version=session_version+1,reset_hash=NULL,reset_expires_at=NULL`,
    [changed.map((id) => [id, 1])]);
  });
  res.json({ ok: true });
});

r.get("/segments", async (_req, res) => {
  const rows = await query("SELECT * FROM customer_segments ORDER BY name,id");
  res.json({ items: rows.map((row) => ({ ...row, filters: parseJson(row.filters, {}) })) });
});

r.get("/companies", async (_req, res) => {
  res.json({ items: await query(`SELECT c.*, (SELECT COUNT(*) FROM customer_profiles p WHERE p.company_id=c.id) AS customers
    FROM customer_companies c ORDER BY c.name,c.id`) });
});

for (const entity of ["segments", "companies"]) {
  const segment = entity === "segments";
  const table = segment ? "customer_segments" : "customer_companies";
  const fields = segment ? ["name", "filters"] : ["name", "email", "phone", "location"];
  const values = (body) => {
    const name = str(body?.name, segment ? 120 : 160);
    if (!name) throw bad("Enter a name.");
    if (segment) return [name, JSON.stringify(filters(body?.filters))];
    const email = str(body?.email, 190);
    if (email && !emailOk(email)) throw bad("Enter a valid company email.");
    return [name, email, str(body?.phone, 40), str(body?.location, 160)];
  };
  r.post(`/${entity}`, async (req, res) => {
    const result = await query(`INSERT INTO ${table} (${fields.join(",")}) VALUES (?)`, [values(req.body)]).catch(duplicate);
    res.status(201).json({ id: result.insertId });
  });
  r.put(`/${entity}/:id`, async (req, res) => {
    if (!idOk(req.params.id)) throw notFound();
    const result = await query(`UPDATE ${table} SET ${fields.map((field) => `${field}=?`).join(",")} WHERE id=?`,
      [...values(req.body), req.params.id]).catch(duplicate);
    if (!result.affectedRows) throw notFound();
    res.json({ ok: true });
  });
  r.delete(`/${entity}/:id`, async (req, res) => {
    if (!idOk(req.params.id)) throw notFound();
    const result = await query(`DELETE FROM ${table} WHERE id=?`, [req.params.id]);
    if (!result.affectedRows) throw notFound();
    res.json({ ok: true });
  });
}

r.get("/:id", async (req, res) => res.json({ customer: await customer(req.params.id) }));

r.put("/:id", async (req, res) => {
  const id = req.params.id;
  if (!idOk(id)) throw notFound("Customer not found.");
  await withTransaction(async (conn) => {
    const [[old]] = await conn.query(`SELECT u.*,p.company_id,p.details FROM users u LEFT JOIN customer_profiles p ON p.user_id=u.id
      WHERE u.id=? AND u.role='customer' FOR UPDATE`, [id]);
    if (!old) throw notFound("Customer not found.");
    const record = readCustomer(req.body, old);
    await conn.query("UPDATE users SET name=?,email=?,phone=? WHERE id=?", [record.name, record.email, record.phone, id]);
    if (record.email !== old.email) await conn.query("DELETE FROM admin_user_invites WHERE user_id=?", [id]);
    await saveDetails(conn, id, record, old.email);
  }).catch(duplicate);
  res.json({ customer: await customer(id) });
});

export default r;
