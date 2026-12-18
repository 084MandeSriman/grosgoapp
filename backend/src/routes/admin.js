/* Admin API - every route here requires an admin account */
import { Router } from "express";
import { enqueueOrderNotification, statusNotification } from "../utils/order-notifications.js";
import { pool, query, queryOne, withTransaction } from "../db.js";
import { requireAdmin } from "../middleware/auth.js";
import { imageUpload, saveUpload } from "../middleware/upload.js";
import { bad, notFound, str, int, clamp, money, slugify, isHexColor, parseJson, HttpError } from "../utils/http.js";
import { categoryOut, productOut, orderOut, ORDER_STATUSES } from "../utils/serialize.js";
import { PRODUCT_SELECT } from "./catalog.js";
import { ordersWithItems } from "./orders.js";
import adminDeals from "./admin-deals.js";
import adminCombos from "./admin-combos.js";
import adminOrderWorkspace from "./admin-order-workspace.js";
import adminCustomers from "./admin-customers.js";
import adminDiscounts from "./admin-discounts.js";
import adminAnalytics from "./admin-analytics.js";
import adminSettings from "./admin-settings.js";
import { productDetails } from "../utils/product-details.js";
import { collectionConfig, collectionProducts, readCollectionConfig } from "../utils/collections.js";

const r = Router();
r.use(requireAdmin);
r.use("/deals", adminDeals);
r.use("/combos", adminCombos);
r.use("/order-workspace", adminOrderWorkspace);
r.use("/customers", adminCustomers);
r.use("/discounts", adminDiscounts);
r.use("/analytics", adminAnalytics);
r.use("/settings", adminSettings);

const page = (req, def = 15) => {
  const pageSize = clamp(int(req.query.pageSize, def), 1, 100);
  const p = Math.max(1, int(req.query.page, 1));
  return { pageSize, page: p, offset: (p - 1) * pageSize };
};
const like = (s) => `%${String(s).replace(/[%_\\]/g, "\\$&")}%`;

/* ---------------- image upload ---------------- */
r.post("/upload", imageUpload, async (req, res) => {
  if (!req.file) throw bad("Choose an image to upload.");
  const url = await saveUpload(req.file);
  res.status(201).json({ url, size: req.file.size });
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

r.get("/collections", async (_req, res) => {
  const [categories, products] = await Promise.all([
    query(`SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) AS product_count
           FROM categories c ORDER BY c.sort_order, c.id`),
    query(PRODUCT_SELECT),
  ]);
  res.json({ collections: categories.map((row) => {
    const config = collectionConfig(row);
    const productIds = collectionProducts(row.id, config, products).map((product) => product.id);
    return { ...adminCat(row), config, productIds, assignedCount: Number(row.product_count),
      productCount: productIds.length, updatedAt: row.updated_at };
  }) });
});

r.get("/collections/products", async (_req, res) => {
  const rows = await query(`${PRODUCT_SELECT} ORDER BY p.name, p.id`);
  res.json({ products: rows.map((row) => ({ ...productOut(row), isActive: !!row.is_active && !!row.c_is_active })) });
});

r.post("/collections/preview", async (req, res) => {
  const config = readCollectionConfig(req.body?.config);
  const products = await query(`${PRODUCT_SELECT} ORDER BY p.name, p.id`);
  res.json({ productIds: collectionProducts(req.body?.id, config, products).map((product) => product.id) });
});

r.patch("/collections/visibility", async (req, res) => {
  const { ids, isActive } = req.body ?? {};
  if (!Array.isArray(ids) || !ids.length || ids.length > 100 ||
    ids.some((id) => !Number.isSafeInteger(id) || id <= 0) || typeof isActive !== "boolean") {
    throw bad("Choose up to 100 collections and a visibility setting.");
  }
  await query("UPDATE categories SET is_active = ? WHERE id IN (?)", [isActive ? 1 : 0, ids]);
  res.json({ ok: true });
});

r.post(["/categories", "/collections"], async (req, res) => {
  const c = readCategory(req.body);
  const config = req.body?.config === undefined ? null : JSON.stringify(readCollectionConfig(req.body.config));
  if (!req.body?.tintFrom) { const t = CAT_COLORS[Math.floor(Math.random() * CAT_COLORS.length)]; c.tintFrom = t[0]; c.tintTo = t[1]; }
  let base = slugify(c.title), slug = base;
  for (let n = 2; await queryOne("SELECT id FROM categories WHERE slug = ?", [slug]); n++) slug = `${base}-${n}`;
  const next = await queryOne("SELECT COALESCE(MAX(sort_order),0)+1 AS n FROM categories");
  try {
    const [ins] = await pool.query(
      `INSERT INTO categories (slug,name,title,sub,icon,image,foods,blurb,tint_from,tint_to,sort_order,is_active,collection_config) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [slug, c.name, c.title, c.sub, c.icon, c.image, c.foods, c.blurb, c.tintFrom, c.tintTo, next.n, c.isActive, config]);
    const row = await queryOne("SELECT *, 0 AS product_count FROM categories WHERE id = ?", [ins.insertId]);
    res.status(201).json({ category: adminCat(row) });
  } catch (e) { dupMsg(e, "A category with that name"); }
});

r.put(["/categories/:id", "/collections/:id"], async (req, res) => {
  const id = int(req.params.id);
  const old = await queryOne("SELECT * FROM categories WHERE id = ?", [id]);
  if (!old) throw notFound("Category not found.");
  const c = readCategory(req.body, old);
  const config = req.body?.config === undefined ? null : JSON.stringify(readCollectionConfig(req.body.config));
  try {
    await query(`UPDATE categories SET name=?,title=?,sub=?,icon=?,image=?,foods=?,blurb=?,tint_from=?,tint_to=?,is_active=?,
      collection_config=COALESCE(?, collection_config) WHERE id=?`,
      [c.name, c.title, c.sub, c.icon, c.image, c.foods, c.blurb, c.tintFrom, c.tintTo, c.isActive, config, id]);
  } catch (e) { dupMsg(e, "A category with that name"); }
  const row = await queryOne("SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) AS product_count FROM categories c WHERE c.id = ?", [id]);
  res.json({ category: adminCat(row) });
});

r.delete(["/categories/:id", "/collections/:id"], async (req, res) => {
  const id = int(req.params.id);
  const old = await queryOne("SELECT * FROM categories WHERE id = ?", [id]);
  if (!old) throw notFound("Category not found.");
  const n = await queryOne("SELECT COUNT(*) AS n FROM products WHERE category_id = ?", [id]);
  if (n.n > 0) throw new HttpError(409, `This category still has ${n.n} product${n.n === 1 ? "" : "s"}. Move or delete them first - or switch the category to Hidden instead.`);
  await query("DELETE FROM categories WHERE id = ?", [id]);
  res.json({ ok: true });
});

/* ---------------- products ---------------- */
function readProduct(body, existing) {
  const name = str(body?.name ?? existing?.name, 160);
  if (!name) throw bad("Product name is required.");
  const categoryId = int(body?.categoryId ?? existing?.category_id);
  if (!categoryId) throw bad("Please choose a category.");
  const price = Number(body?.price ?? existing?.price);
  if (body?.price === "" || !Number.isFinite(price) || price < 0 || price > 100000) throw bad("Enter a valid price.");
  const rating = Number(body?.rating ?? existing?.rating ?? 4.5);
  let stock = Number(body?.stock ?? existing?.stock ?? 100);
  let shopStock = Math.min(Number(existing?.shop_stock ?? 0), stock);
  if (body?.inventory !== undefined) {
    const { sutton, shop } = body.inventory ?? {};
    if (![sutton, shop].every((quantity) => Number.isInteger(quantity) && quantity >= 0)) {
      throw bad("Enter a whole stock quantity for each location.");
    }
    stock = sutton + shop;
    shopStock = shop;
  }
  if (!Number.isInteger(stock) || stock < 0 || stock > 2147483647) throw bad("Enter a valid whole stock quantity.");
  return {
    name, categoryId, price: money(price),
    unit: str(body?.unit ?? existing?.unit, 60),
    tag: str(body?.tag ?? existing?.tag, 80).toUpperCase(),
    image: str(body?.image ?? existing?.image, 500),
    rating: Number.isFinite(rating) ? clamp(Math.round(rating * 10) / 10, 0, 5) : 4.5,
    popularity: clamp(int(body?.popularity ?? existing?.popularity ?? 50, 50), 0, 100),
    stock, shopStock,
    details: JSON.stringify(productDetails(body?.details, existing?.details)),
    isActive: body?.isActive === undefined ? (existing ? existing.is_active : 1) : body.isActive ? 1 : 0,
  };
}
const adminProduct = (row) => {
  const shop = Number(row.shop_stock ?? 0);
  return { ...productOut(row), details: parseJson(row.details, {}), categoryActive: !!row.c_is_active,
    inventory: { sutton: Number(row.stock) - shop, shop } };
};
const getProduct = async (id) => { const p = await queryOne(`${PRODUCT_SELECT} WHERE p.id = ?`, [id]); return p ? adminProduct(p) : null; };
const productValues = (p) => [p.categoryId, p.name, p.price, p.unit, p.tag, p.image, p.rating,
  p.popularity, p.stock, p.shopStock, p.isActive, p.details];
const productInsert = "INSERT INTO products (category_id,name,price,unit,tag,image,rating,popularity,stock,shop_stock,is_active,details)";

const DAY_MS = 24 * 60 * 60 * 1000;

async function summarizeProducts(start, end) {
  const utcTimestamp = (date) => date.toISOString().slice(0, 23).replace("T", " ");
  const rows = await query(`
    SELECT p.id, p.stock, COALESCE(s.units, 0) AS units, COALESCE(s.revenue, 0) AS revenue
    FROM products p
    LEFT JOIN (
      SELECT oi.product_id, SUM(oi.qty) AS units, SUM(oi.price * oi.qty) AS revenue
      FROM order_items oi JOIN orders o ON o.id = oi.order_id
      JOIN order_payments payment ON payment.order_id = o.id
      WHERE o.created_at >= ? AND o.created_at < ? AND o.status <> 'cancelled'
        AND (o.payment_method = 'cod' OR o.payment_method REGEXP '^offline-[a-f0-9]{12}$')
        AND payment.received_at IS NOT NULL
      GROUP BY oi.product_id
    ) s ON s.product_id = p.id
    ORDER BY revenue DESC, p.id`, [utcTimestamp(start), utcTimestamp(end)]);
  const unitsSold = rows.reduce((sum, row) => sum + Number(row.units), 0);
  const stock = rows.reduce((sum, row) => sum + Number(row.stock), 0);
  const sellingStock = rows.reduce((sum, row) => sum + (Number(row.units) > 0 ? Number(row.stock) : 0), 0);
  const totalRevenue = rows.reduce((sum, row) => sum + Number(row.revenue), 0);
  const abc = { A: 0, B: 0, C: 0 };
  let revenueSoFar = 0;
  for (const row of rows) {
    const revenue = Number(row.revenue);
    if (revenue <= 0) continue;
    const share = revenueSoFar / totalRevenue;
    abc[share < 0.8 ? "A" : share < 0.95 ? "B" : "C"] += revenue;
    revenueSoFar += revenue;
  }
  return {
    sellThrough: unitsSold ? unitsSold / (stock + unitsSold) : null,
    inventoryDays: unitsSold ? (sellingStock / unitsSold) * ((end - start) / DAY_MS) : null,
    abc: totalRevenue ? abc : null,
    revenue: totalRevenue,
  };
}

r.get("/products/summary", async (req, res) => {
  const period = req.query.period ?? "30";
  if (!["today", "7", "30"].includes(period)) throw bad("Choose a valid reporting period.");
  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const start = period === "today" ? today : now.valueOf() - Number(period) * DAY_MS;
  const previousStart = period === "today" ? today - DAY_MS : start - Number(period) * DAY_MS;
  const previousEnd = period === "today" ? now.valueOf() - DAY_MS : start;
  const [current, previous] = await Promise.all([
    summarizeProducts(new Date(start), now),
    summarizeProducts(new Date(previousStart), new Date(previousEnd)),
  ]);
  res.set("Cache-Control", "no-store").json({ ...current, period, previous });
});

r.get("/products", async (req, res) => {
  const { pageSize, page: pg, offset } = page(req, 15);
  const where = [], params = [];
  if (req.query.q) {
    where.push(`(p.name LIKE ? OR p.tag LIKE ? OR JSON_UNQUOTE(JSON_EXTRACT(p.details, '$.sku')) LIKE ?
      OR JSON_UNQUOTE(JSON_EXTRACT(p.details, '$.barcode')) LIKE ?)`);
    const match = like(req.query.q);
    params.push(match, match, match, match);
  }
  if (req.query.category) { where.push("p.category_id = ?"); params.push(int(req.query.category)); }
  if (req.query.status === "active") where.push("p.is_active = 1");
  if (req.query.status === "hidden") where.push("p.is_active = 0");
  if (req.query.status === "low") where.push("p.stock <= 10");
  const w = where.length ? "WHERE " + where.join(" AND ") : "";
  const order = Object.hasOwn(PRODUCT_SORT, req.query.sort) ? PRODUCT_SORT[req.query.sort] : PRODUCT_SORT.newest;
  const total = (await queryOne(`SELECT COUNT(*) AS n FROM products p ${w}`, params)).n;
  const rows = await query(`${PRODUCT_SELECT} ${w} ORDER BY ${order} LIMIT ? OFFSET ?`, [...params, pageSize, offset]);
  res.json({ items: rows.map(adminProduct), total, page: pg, pageSize });
});

const PRODUCT_SORT = { newest: "p.id DESC", name: "p.name ASC, p.id ASC", stock: "p.stock ASC, p.id ASC" };

r.patch("/products/visibility", async (req, res) => {
  const { ids, isActive } = req.body ?? {};
  if (!Array.isArray(ids) || !ids.length || ids.length > 100 ||
    ids.some((id) => !Number.isSafeInteger(id) || id <= 0) || typeof isActive !== "boolean") {
    throw bad("Select up to 100 products and choose their visibility.");
  }
  await query("UPDATE products SET is_active = ? WHERE id IN (?)", [isActive ? 1 : 0, ids]);
  res.json({ ok: true });
});

r.post("/products/import", async (req, res) => {
  const rows = req.body?.products;
  if (!Array.isArray(rows) || !rows.length || rows.length > 100) throw bad("Choose a file with 1 to 100 products.");
  const count = await withTransaction(async (connection) => {
    const [categories] = await connection.query("SELECT id, slug FROM categories ORDER BY id FOR UPDATE");
    const categoryIds = new Map(categories.map((row) => [row.slug, row.id]));
    const [existing] = await connection.query("SELECT category_id, name FROM products");
    const identity = (categoryId, name) => `${categoryId}:${name.toLowerCase()}`;
    const seen = new Set(existing.map((row) => identity(row.category_id, row.name)));
    const values = rows.map((row, index) => {
      try {
        const categoryId = categoryIds.get(row?.categorySlug);
        if (!categoryId) throw bad("Use an existing category slug.");
        const product = readProduct({ ...row, categoryId, isActive: false, stock: row?.stock ?? 0 });
        const key = identity(product.categoryId, product.name);
        if (seen.has(key)) throw bad("A product with this title already exists in the category.");
        seen.add(key);
        return productValues(product);
      } catch (error) {
        if (!(error instanceof HttpError)) throw error;
        throw bad(`Product ${index + 1}: ${error.message}`);
      }
    });
    const [result] = await connection.query(`${productInsert} VALUES ?`, [values]);
    return result.affectedRows;
  });
  res.status(201).json({ imported: count });
});

r.post("/products", async (req, res) => {
  const p = readProduct(req.body);
  if (!(await queryOne("SELECT id FROM categories WHERE id = ?", [p.categoryId]))) throw bad("That category does not exist.");
  const [ins] = await pool.query(
    `${productInsert} VALUES (?)`, [productValues(p)]);
  res.status(201).json({ product: await getProduct(ins.insertId) });
});

r.put("/products/:id", async (req, res) => {
  const id = int(req.params.id);
  await withTransaction(async (connection) => {
    const [[old]] = await connection.query("SELECT * FROM products WHERE id = ? FOR UPDATE", [id]);
    if (!old) throw notFound("Product not found.");
    if (req.body?.inventory && req.body.previousInventory &&
      (req.body.previousInventory.shop !== Number(old.shop_stock) ||
        req.body.previousInventory.sutton !== Number(old.stock) - Number(old.shop_stock))) {
      throw new HttpError(409, "Stock changed while you were editing. Reopen the product to review the latest quantities.");
    }
    const p = readProduct(req.body, old);
    const [[category]] = await connection.query("SELECT id FROM categories WHERE id = ?", [p.categoryId]);
    if (!category) throw bad("That category does not exist.");
    const clearArt = p.image && p.image !== old.image;
    await connection.query(
      `UPDATE products SET category_id=?,name=?,price=?,unit=?,tag=?,image=?,rating=?,popularity=?,stock=?,shop_stock=?,is_active=?,details=?
       ${clearArt ? ",art_emoji=NULL,art_from=NULL,art_to=NULL" : ""} WHERE id=?`,
      [p.categoryId, p.name, p.price, p.unit, p.tag, p.image, p.rating, p.popularity, p.stock, p.shopStock, p.isActive, p.details, id]);
  });
  res.json({ product: await getProduct(id) });
});

r.patch("/products/:id", async (req, res) => {
  const id = int(req.params.id);
  if (!(await queryOne("SELECT id FROM products WHERE id = ?", [id]))) throw notFound("Product not found.");
  if (req.body?.isActive !== undefined) await query("UPDATE products SET is_active = ? WHERE id = ?", [req.body.isActive ? 1 : 0, id]);
  if (req.body?.stock !== undefined) {
    const stock = clamp(int(req.body.stock), 0, 2147483647);
    await query("UPDATE products SET shop_stock = LEAST(shop_stock, ?), stock = ? WHERE id = ?", [stock, stock, id]);
  }
  res.json({ product: await getProduct(id) });
});

r.delete("/products/:id", async (req, res) => {
  const id = int(req.params.id);
  const old = await queryOne("SELECT * FROM products WHERE id = ?", [id]);
  if (!old) throw notFound("Product not found.");
  await query("DELETE FROM products WHERE id = ?", [id]); // past orders keep their own copy of name & price
  res.json({ ok: true });
});

/* ---------------- orders ---------------- */
r.get("/orders", async (req, res) => {
  const { pageSize, page: pg, offset } = page(req, 12);
  const direction = req.query.sort === "oldest" ? "ASC" : "DESC";
  const where = [], params = [];
  if (ORDER_STATUSES.includes(req.query.status)) { where.push("o.status = ?"); params.push(req.query.status); }
  if (req.query.q) { where.push("(o.number LIKE ? OR u.name LIKE ? OR u.email LIKE ? OR o.delivery_name LIKE ?)"); const l = like(req.query.q); params.push(l, l, l, l); }
  const w = where.length ? "WHERE " + where.join(" AND ") : "";
  const total = (await queryOne(`SELECT COUNT(*) AS n FROM orders o JOIN users u ON u.id = o.user_id ${w}`, params)).n;
  const rows = await query(
    `SELECT o.*, u.name AS customer_name, u.email AS customer_email, p.method_name, p.received_at,
            (SELECT COALESCE(SUM(qty),0) FROM order_items WHERE order_id = o.id) AS item_count
     FROM orders o JOIN users u ON u.id = o.user_id LEFT JOIN order_payments p ON p.order_id=o.id
     ${w} ORDER BY o.created_at ${direction}, o.id ${direction} LIMIT ? OFFSET ?`,
    [...params, pageSize, offset]);
  res.json({
    items: rows.map((o) => ({ ...orderOut(o, [], o.method_name ? o : undefined), customer: o.customer_name, customerEmail: o.customer_email, itemCount: Number(o.item_count) })),
    total, page: pg, pageSize,
  });
});

r.get("/orders/:id", async (req, res) => {
  const [o] = await ordersWithItems("id = ?", [int(req.params.id)]);
  if (!o) throw notFound("Order not found.");
  const u = await queryOne("SELECT u.name,u.email,u.phone FROM orders o JOIN users u ON u.id=o.user_id WHERE o.id = ?", [o.id]);
  res.json({ order: { ...o, customer: u.name, customerEmail: u.email, customerPhone: u.phone } });
});

r.patch("/orders/:id/payment", async (req, res) => {
  const id = int(req.params.id);
  const result = await query(`UPDATE order_payments p JOIN orders o ON o.id=p.order_id
    SET p.received_at=COALESCE(p.received_at,UTC_TIMESTAMP())
    WHERE p.order_id=? AND o.status <> 'cancelled' AND o.payment_method <> 'stripe'`, [id]);
  if (!result.affectedRows) throw bad("This order cannot be marked as received.");
  res.json({ status: "received" });
});

r.patch("/orders/:id/pickup", async (req, res) => {
  const id = int(req.params.id);
  const status = req.body?.status;
  if (!["ready", "picked_up"].includes(status)) throw bad("Choose a valid pickup status.");
  const previous = status === "ready" ? ["placed", "transfer_required"] : ["ready"];
  await withTransaction(async (connection) => {
    const [result] = await connection.query(`UPDATE order_shipping_selection s JOIN orders o ON o.id=s.order_id
    SET s.pickup_status=?, o.status=IF(?='picked_up','delivered',o.status)
    WHERE s.order_id=? AND s.pickup_status IN (?) AND o.status <> 'cancelled'
    AND (o.payment_method <> 'stripe' OR EXISTS (
      SELECT 1 FROM stripe_checkouts sc WHERE sc.order_id=o.id AND sc.state='paid'
    ))`, [status, status, id, previous]);
    if (!result.affectedRows) throw bad("This order cannot move to that pickup status.");
    await enqueueOrderNotification(connection, id, status === "ready" ? "pickup_ready" : "picked_up");
  });
  res.json({ pickupStatus: status });
});

r.patch("/orders/:id/status", async (req, res) => {
  const id = int(req.params.id);
  const status = String(req.body?.status || "");
  if (!ORDER_STATUSES.includes(status)) throw bad("Unknown order status.");
  await withTransaction(async (conn) => {
    const [[order]] = await conn.query("SELECT id, status, payment_method FROM orders WHERE id = ? FOR UPDATE", [id]);
    if (!order) throw notFound("Order not found.");
    if (order.status === status) return;
    if (order.payment_method === "stripe") {
      const [[payment]] = await conn.query("SELECT state FROM stripe_checkouts WHERE order_id=?", [id]);
      if (payment?.state !== "paid") throw new HttpError(409, "Only confirmed Stripe test payments can be fulfilled.");
    }
    if (status === "cancelled") {
      await conn.query(`UPDATE products p JOIN order_items oi ON oi.product_id = p.id
        SET p.stock = p.stock + oi.qty, p.shop_stock = p.shop_stock + oi.shop_qty WHERE oi.order_id = ?`, [id]);
    } else if (order.status === "cancelled") {
      const [lines] = await conn.query(`SELECT oi.qty, oi.shop_qty, p.stock, p.shop_stock FROM order_items oi
        LEFT JOIN products p ON p.id = oi.product_id WHERE oi.order_id = ? FOR UPDATE`, [id]);
      if (lines.some((line) => line.stock === null || line.shop_stock < line.shop_qty ||
        line.stock - line.shop_stock < line.qty - line.shop_qty)) {
        throw new HttpError(409, "Some order items no longer have enough stock to restore this order.");
      }
      await conn.query(`UPDATE products p JOIN order_items oi ON oi.product_id = p.id
        SET p.stock = p.stock - oi.qty, p.shop_stock = p.shop_stock - oi.shop_qty WHERE oi.order_id = ?`, [id]);
    }
    await conn.query("UPDATE orders SET status = ? WHERE id = ?", [status, id]);
    await enqueueOrderNotification(conn, id, statusNotification[status]);
  });
  res.json({ ok: true, status });
});

export default r;
