/* Admin API - every route here requires an admin account */
import { Router } from "express";
import { pool, query, queryOne } from "../db.js";
import { requireAdmin } from "../middleware/auth.js";
import { imageUpload, removeUpload } from "../middleware/upload.js";
import { bad, notFound, str, int, clamp, money, slugify, isHexColor, parseJson, HttpError } from "../utils/http.js";
import { categoryOut, productOut, orderOut, ORDER_STATUSES } from "../utils/serialize.js";
import { PRODUCT_SELECT } from "./catalog.js";
import { ordersWithItems } from "./orders.js";

const r = Router();
r.use(requireAdmin);

const page = (req, def = 15) => {
  const pageSize = clamp(int(req.query.pageSize, def), 1, 100);
  const p = Math.max(1, int(req.query.page, 1));
  return { pageSize, page: p, offset: (p - 1) * pageSize };
};
const like = (s) => `%${String(s).replace(/[%_\\]/g, "\\$&")}%`;

/* ---------------- image upload ---------------- */
r.post("/upload", (req, res, next) => {
  imageUpload(req, res, (err) => {
    if (err) return next(err);
    if (!req.file) return next(bad("Choose an image to upload."));
    res.status(201).json({ url: `/uploads/${req.file.filename}`, size: req.file.size });
  });
});

/* ---------------- dashboard ---------------- */
r.get("/stats", async (_req, res) => {
  const [totals, byStatus, daily, recent, top, perCat, low] = await Promise.all([
    queryOne(`SELECT
        (SELECT COALESCE(SUM(total),0) FROM orders WHERE status <> 'cancelled') AS revenue,
        (SELECT COUNT(*) FROM orders) AS orders,
        (SELECT COUNT(*) FROM orders WHERE status IN ('placed','preparing')) AS open_orders,
        (SELECT COUNT(*) FROM users WHERE role = 'customer') AS customers,
        (SELECT COUNT(*) FROM products) AS products,
        (SELECT COUNT(*) FROM products WHERE is_active = 1) AS active_products,
        (SELECT COUNT(*) FROM categories) AS categories,
        (SELECT COUNT(*) FROM products WHERE is_active = 1 AND stock <= 10) AS low_stock`),
    query("SELECT status, COUNT(*) AS n FROM orders GROUP BY status"),
    query(`SELECT DATE_FORMAT(created_at,'%Y-%m-%d') AS d, COUNT(*) AS orders, COALESCE(SUM(total),0) AS revenue
           FROM orders WHERE status <> 'cancelled' AND created_at >= (UTC_DATE() - INTERVAL 6 DAY) GROUP BY d`),
    query(`SELECT o.*, u.name AS customer_name FROM orders o JOIN users u ON u.id = o.user_id ORDER BY o.created_at DESC, o.id DESC LIMIT 6`),
    query(`SELECT oi.name, SUM(oi.qty) AS units, SUM(oi.qty * oi.price) AS revenue
           FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE o.status <> 'cancelled'
           GROUP BY oi.name ORDER BY units DESC LIMIT 5`),
    query(`SELECT c.title, c.icon, COUNT(p.id) AS n FROM categories c LEFT JOIN products p ON p.category_id = c.id GROUP BY c.id ORDER BY n DESC, c.sort_order`),
    query(`SELECT p.id,p.name,p.stock,p.image,c.title AS category FROM products p JOIN categories c ON c.id = p.category_id
           WHERE p.is_active = 1 AND p.stock <= 10 ORDER BY p.stock, p.name LIMIT 6`),
  ]);

  const map = Object.fromEntries(daily.map((d) => [d.d, d]));
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const dt = new Date(Date.now() - i * 86400000);
    const key = dt.toISOString().slice(0, 10);
    days.push({ date: key, orders: Number(map[key]?.orders || 0), revenue: Number(map[key]?.revenue || 0) });
  }
  res.json({
    totals: Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, Number(v)])),
    byStatus: Object.fromEntries(ORDER_STATUSES.map((s) => [s, Number(byStatus.find((b) => b.status === s)?.n || 0)])),
    days,
    recentOrders: recent.map((o) => ({ ...orderOut(o), customer: o.customer_name })),
    topProducts: top.map((t) => ({ name: t.name, units: Number(t.units), revenue: Number(t.revenue) })),
    categories: perCat.map((c) => ({ title: c.title, icon: c.icon, products: Number(c.n) })),
    lowStock: low,
  });
});

/* ---------------- categories ---------------- */
const CAT_COLORS = [["#fbefcf", "#f8a87d"], ["#f9ecc8", "#a4c798"], ["#fbedc8", "#f79967"], ["#fcf2d7", "#f9b794"], ["#fcf1d5", "#f8ab82"], ["#f9edcc", "#9ec491"]];

function readCategory(body, existing) {
  const title = str(body?.title ?? existing?.title, 120);
  if (!title) throw bad("Category name is required.");
  const icon = str(body?.icon ?? existing?.icon ?? "🛒", 16) || "🛒";
  let foods = Array.isArray(body?.foods) ? body.foods.map((f) => str(f, 16)).filter(Boolean).slice(0, 4) : parseJson(existing?.foods, []);
  if (!foods.length) foods = [icon, "✨", "🌿", "🍃"];
  const tf = body?.tintFrom ?? existing?.tint_from, tt = body?.tintTo ?? existing?.tint_to;
  return {
    title,
    name: str(body?.name, 120) || title.toUpperCase().replace(/&/g, "AND"),
    sub: str(body?.sub ?? existing?.sub, 190),
    icon,
    image: str(body?.image ?? existing?.image, 500),
    foods: JSON.stringify(foods),
    blurb: str(body?.blurb ?? existing?.blurb, 400),
    tintFrom: isHexColor(tf) ? tf : "#fbf1d7",
    tintTo: isHexColor(tt) ? tt : "#b8d4af",
    isActive: body?.isActive === undefined ? (existing ? existing.is_active : 1) : body.isActive ? 1 : 0,
  };
}
const adminCat = (c) => ({ ...categoryOut(c), productCount: Number(c.product_count || 0) });
const dupMsg = (e, what) => { if (e.code === "ER_DUP_ENTRY") throw new HttpError(409, `${what} already exists.`); throw e; };

r.get("/categories", async (_req, res) => {
  const rows = await query(`SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) AS product_count FROM categories c ORDER BY c.sort_order, c.id`);
  res.json({ categories: rows.map(adminCat) });
});

r.post("/categories", async (req, res) => {
  const c = readCategory(req.body);
  if (!req.body?.tintFrom) { const t = CAT_COLORS[Math.floor(Math.random() * CAT_COLORS.length)]; c.tintFrom = t[0]; c.tintTo = t[1]; }
  let base = slugify(c.title), slug = base;
  for (let n = 2; await queryOne("SELECT id FROM categories WHERE slug = ?", [slug]); n++) slug = `${base}-${n}`;
  const next = await queryOne("SELECT COALESCE(MAX(sort_order),0)+1 AS n FROM categories");
  try {
    const [ins] = await pool.query(
      `INSERT INTO categories (slug,name,title,sub,icon,image,foods,blurb,tint_from,tint_to,sort_order,is_active) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      [slug, c.name, c.title, c.sub, c.icon, c.image, c.foods, c.blurb, c.tintFrom, c.tintTo, next.n, c.isActive]);
    const row = await queryOne("SELECT *, 0 AS product_count FROM categories WHERE id = ?", [ins.insertId]);
    res.status(201).json({ category: adminCat(row) });
  } catch (e) { dupMsg(e, "A category with that name"); }
});

r.put("/categories/:id", async (req, res) => {
  const id = int(req.params.id);
  const old = await queryOne("SELECT * FROM categories WHERE id = ?", [id]);
  if (!old) throw notFound("Category not found.");
  const c = readCategory(req.body, old);
  try {
    await query(`UPDATE categories SET name=?,title=?,sub=?,icon=?,image=?,foods=?,blurb=?,tint_from=?,tint_to=?,is_active=? WHERE id=?`,
      [c.name, c.title, c.sub, c.icon, c.image, c.foods, c.blurb, c.tintFrom, c.tintTo, c.isActive, id]);
  } catch (e) { dupMsg(e, "A category with that name"); }
  if (old.image !== c.image) removeUpload(old.image);
  const row = await queryOne("SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) AS product_count FROM categories c WHERE c.id = ?", [id]);
  res.json({ category: adminCat(row) });
});

r.delete("/categories/:id", async (req, res) => {
  const id = int(req.params.id);
  const old = await queryOne("SELECT * FROM categories WHERE id = ?", [id]);
  if (!old) throw notFound("Category not found.");
  const n = await queryOne("SELECT COUNT(*) AS n FROM products WHERE category_id = ?", [id]);
  if (n.n > 0) throw new HttpError(409, `This category still has ${n.n} product${n.n === 1 ? "" : "s"}. Move or delete them first - or switch the category to Hidden instead.`);
  await query("DELETE FROM categories WHERE id = ?", [id]);
  removeUpload(old.image);
  res.json({ ok: true });
});

/* ---------------- products ---------------- */
function readProduct(body, existing) {
  const name = str(body?.name ?? existing?.name, 160);
  if (!name) throw bad("Product name is required.");
  const categoryId = int(body?.categoryId ?? existing?.category_id);
  if (!categoryId) throw bad("Please choose a category.");
  const price = Number(body?.price ?? existing?.price);
  if (!Number.isFinite(price) || price < 0 || price > 100000) throw bad("Enter a valid price.");
  const rating = Number(body?.rating ?? existing?.rating ?? 4.5);
  const stock = int(body?.stock ?? existing?.stock ?? 100, 0);
  if (stock < 0) throw bad("Stock cannot be negative.");
  return {
    name, categoryId, price: money(price),
    unit: str(body?.unit ?? existing?.unit, 60),
    tag: str(body?.tag ?? existing?.tag, 80).toUpperCase(),
    image: str(body?.image ?? existing?.image, 500),
    rating: Number.isFinite(rating) ? clamp(Math.round(rating * 10) / 10, 0, 5) : 4.5,
    popularity: clamp(int(body?.popularity ?? existing?.popularity ?? 50, 50), 0, 100),
    stock,
    isActive: body?.isActive === undefined ? (existing ? existing.is_active : 1) : body.isActive ? 1 : 0,
  };
}
const getProduct = async (id) => { const p = await queryOne(`${PRODUCT_SELECT} WHERE p.id = ?`, [id]); return p ? productOut(p) : null; };

r.get("/products", async (req, res) => {
  const { pageSize, page: pg, offset } = page(req, 15);
  const where = [], params = [];
  if (req.query.q) { where.push("(p.name LIKE ? OR p.tag LIKE ?)"); params.push(like(req.query.q), like(req.query.q)); }
  if (req.query.category) { where.push("p.category_id = ?"); params.push(int(req.query.category)); }
  if (req.query.status === "active") where.push("p.is_active = 1");
  if (req.query.status === "hidden") where.push("p.is_active = 0");
  if (req.query.status === "low") where.push("p.stock <= 10");
  const w = where.length ? "WHERE " + where.join(" AND ") : "";
  const total = (await queryOne(`SELECT COUNT(*) AS n FROM products p ${w}`, params)).n;
  const rows = await query(`${PRODUCT_SELECT} ${w} ORDER BY p.id DESC LIMIT ? OFFSET ?`, [...params, pageSize, offset]);
  res.json({ items: rows.map(productOut), total, page: pg, pageSize });
});

r.post("/products", async (req, res) => {
  const p = readProduct(req.body);
  if (!(await queryOne("SELECT id FROM categories WHERE id = ?", [p.categoryId]))) throw bad("That category does not exist.");
  const [ins] = await pool.query(
    `INSERT INTO products (category_id,name,price,unit,tag,image,rating,popularity,stock,is_active) VALUES (?,?,?,?,?,?,?,?,?,?)`,
    [p.categoryId, p.name, p.price, p.unit, p.tag, p.image, p.rating, p.popularity, p.stock, p.isActive]);
  res.status(201).json({ product: await getProduct(ins.insertId) });
});

r.put("/products/:id", async (req, res) => {
  const id = int(req.params.id);
  const old = await queryOne("SELECT * FROM products WHERE id = ?", [id]);
  if (!old) throw notFound("Product not found.");
  const p = readProduct(req.body, old);
  if (!(await queryOne("SELECT id FROM categories WHERE id = ?", [p.categoryId]))) throw bad("That category does not exist.");
  // a newly chosen photo replaces the emoji tile the seeded products were using
  const clearArt = p.image && p.image !== old.image;
  await query(
    `UPDATE products SET category_id=?,name=?,price=?,unit=?,tag=?,image=?,rating=?,popularity=?,stock=?,is_active=?
     ${clearArt ? ",art_emoji=NULL,art_from=NULL,art_to=NULL" : ""} WHERE id=?`,
    [p.categoryId, p.name, p.price, p.unit, p.tag, p.image, p.rating, p.popularity, p.stock, p.isActive, id]);
  if (old.image !== p.image) removeUpload(old.image);
  res.json({ product: await getProduct(id) });
});

r.patch("/products/:id", async (req, res) => {
  const id = int(req.params.id);
  if (!(await queryOne("SELECT id FROM products WHERE id = ?", [id]))) throw notFound("Product not found.");
  if (req.body?.isActive !== undefined) await query("UPDATE products SET is_active = ? WHERE id = ?", [req.body.isActive ? 1 : 0, id]);
  if (req.body?.stock !== undefined) await query("UPDATE products SET stock = ? WHERE id = ?", [Math.max(0, int(req.body.stock)), id]);
  res.json({ product: await getProduct(id) });
});

r.delete("/products/:id", async (req, res) => {
  const id = int(req.params.id);
  const old = await queryOne("SELECT * FROM products WHERE id = ?", [id]);
  if (!old) throw notFound("Product not found.");
  await query("DELETE FROM products WHERE id = ?", [id]); // past orders keep their own copy of name & price
  removeUpload(old.image);
  res.json({ ok: true });
});

/* ---------------- orders ---------------- */
r.get("/orders", async (req, res) => {
  const { pageSize, page: pg, offset } = page(req, 12);
  const where = [], params = [];
  if (ORDER_STATUSES.includes(req.query.status)) { where.push("o.status = ?"); params.push(req.query.status); }
  if (req.query.q) { where.push("(o.number LIKE ? OR u.name LIKE ? OR u.email LIKE ? OR o.delivery_name LIKE ?)"); const l = like(req.query.q); params.push(l, l, l, l); }
  const w = where.length ? "WHERE " + where.join(" AND ") : "";
  const total = (await queryOne(`SELECT COUNT(*) AS n FROM orders o JOIN users u ON u.id = o.user_id ${w}`, params)).n;
  const rows = await query(
    `SELECT o.*, u.name AS customer_name, u.email AS customer_email,
            (SELECT COALESCE(SUM(qty),0) FROM order_items WHERE order_id = o.id) AS item_count
     FROM orders o JOIN users u ON u.id = o.user_id ${w} ORDER BY o.created_at DESC, o.id DESC LIMIT ? OFFSET ?`,
    [...params, pageSize, offset]);
  res.json({
    items: rows.map((o) => ({ ...orderOut(o), customer: o.customer_name, customerEmail: o.customer_email, itemCount: Number(o.item_count) })),
    total, page: pg, pageSize,
  });
});

r.get("/orders/:id", async (req, res) => {
  const [o] = await ordersWithItems("id = ?", [int(req.params.id)]);
  if (!o) throw notFound("Order not found.");
  const u = await queryOne("SELECT u.name,u.email,u.phone FROM orders o JOIN users u ON u.id=o.user_id WHERE o.id = ?", [o.id]);
  res.json({ order: { ...o, customer: u.name, customerEmail: u.email, customerPhone: u.phone } });
});

r.patch("/orders/:id/status", async (req, res) => {
  const id = int(req.params.id);
  const status = String(req.body?.status || "");
  if (!ORDER_STATUSES.includes(status)) throw bad("Unknown order status.");
  const o = await queryOne("SELECT id,status FROM orders WHERE id = ?", [id]);
  if (!o) throw notFound("Order not found.");
  // cancelling puts the stock back; un-cancelling takes it out again
  if (o.status !== "cancelled" && status === "cancelled")
    await query("UPDATE products p JOIN order_items oi ON oi.product_id = p.id SET p.stock = p.stock + oi.qty WHERE oi.order_id = ?", [id]);
  if (o.status === "cancelled" && status !== "cancelled")
    await query("UPDATE products p JOIN order_items oi ON oi.product_id = p.id SET p.stock = GREATEST(0, p.stock - oi.qty) WHERE oi.order_id = ?", [id]);
  await query("UPDATE orders SET status = ? WHERE id = ?", [status, id]);
  res.json({ ok: true, status });
});

/* ---------------- customers ---------------- */
r.get("/customers", async (req, res) => {
  const { pageSize, page: pg, offset } = page(req, 15);
  const where = ["u.role = 'customer'"], params = [];
  if (req.query.q) { where.push("(u.name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)"); const l = like(req.query.q); params.push(l, l, l); }
  const w = "WHERE " + where.join(" AND ");
  const total = (await queryOne(`SELECT COUNT(*) AS n FROM users u ${w}`, params)).n;
  const rows = await query(
    `SELECT u.id,u.name,u.email,u.phone,u.is_active,u.created_at,
            (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) AS orders,
            (SELECT COALESCE(SUM(total),0) FROM orders o WHERE o.user_id = u.id AND o.status <> 'cancelled') AS spent
     FROM users u ${w} ORDER BY u.created_at DESC, u.id DESC LIMIT ? OFFSET ?`, [...params, pageSize, offset]);
  res.json({
    items: rows.map((u) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, isActive: !!u.is_active, createdAt: u.created_at, orders: Number(u.orders), spent: Number(u.spent) })),
    total, page: pg, pageSize,
  });
});

r.patch("/customers/:id", async (req, res) => {
  const id = int(req.params.id);
  const u = await queryOne("SELECT id FROM users WHERE id = ? AND role = 'customer'", [id]);
  if (!u) throw notFound("Customer not found.");
  await query("UPDATE users SET is_active = ? WHERE id = ?", [req.body?.isActive ? 1 : 0, id]);
  res.json({ ok: true });
});

export default r;
