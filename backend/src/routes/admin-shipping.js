import { Router } from "express";
import { pool, query, withTransaction } from "../db.js";
import { bad, HttpError, int, notFound, parseJson, str } from "../utils/http.js";
import { countries, subdivisions, pence, referenceShipping, validateShipping } from "../utils/shipping-config.js";
import { calculateShipping, shippingItems } from "../utils/shipping-engine.js";
import { loadShipping, shippingAdapters, shippingCapabilities, shippingCollections } from "../utils/shipping-store.js";

const r = Router();
r.use((_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });

r.get("/", async (_req, res) => {
  const [settings, [counts], collections] = await Promise.all([
    loadShipping(), query("SELECT COUNT(*) AS total FROM products WHERE is_active=1"),
    query("SELECT id,title FROM categories ORDER BY title"),
  ]);
  const ids = [...new Set(settings.config.profiles.flatMap((profile) => profile.items))];
  const active = ids.length ? await query("SELECT id FROM products WHERE id IN (?) AND is_active=1", [ids]) : [];
  const present = new Set(active.map(({ id }) => Number(id)));
  const productCounts = Object.fromEntries(settings.config.profiles.filter(({ id }) => id !== "general")
    .map(({ id, items }) => [id, items.filter((product) => present.has(product)).length]));
  productCounts.general = Number(counts.total) - present.size;
  res.json({ ...settings, productCounts, collections, countries, subdivisions, reference: referenceShipping, capabilities: shippingCapabilities(settings.config) });
});

r.get("/products", async (req, res) => {
  const page = Math.max(1, Math.min(10000, int(req.query.page, 1)));
  const contains = (value) => "%" + str(value, 120).replace(/[!%_]/g, "!$&") + "%";
  const sku = "JSON_UNQUOTE(JSON_EXTRACT(details,'$.sku'))";
  const searchFields = req.query.by === "name" ? ["name"] : req.query.by === "sku" ? [sku] : ["name", sku, "'Default variant'"];
  const conditions = ["(" + searchFields.map((field) => field + " LIKE ? ESCAPE '!'").join(" OR ") + ")"];
  const params = searchFields.map(() => contains(req.query.q));
  if (req.query.catalog !== "1" || req.query.status === "active") conditions.push("is_active=1");
  if (req.query.catalog === "1" && req.query.status === "inactive") conditions.push("is_active=0");
  const category = int(req.query.category, 0);
  if (category > 0) { conditions.push("category_id=?"); params.push(category); }
  for (const [key, field] of [["type", "productType"], ["vendor", "vendor"], ["tag", "tags"]]) {
    if (!str(req.query[key], 120)) continue;
    const match = "JSON_UNQUOTE(JSON_EXTRACT(details,'$." + field + "')) LIKE ? ESCAPE '!'";
    conditions.push(key === "tag" ? "(" + match + " OR tag LIKE ? ESCAPE '!')" : match);
    params.push(contains(req.query[key]));
    if (key === "tag") params.push(contains(req.query[key]));
  }
  const where = conditions.join(" AND ");
  const all = req.query.catalog === "1" && req.query.all === "1";
  const pagination = all ? "" : " LIMIT 20 OFFSET ?";
  const [rows, [count]] = await Promise.all([
    query(`SELECT id,name,image,details,price,stock,shop_stock,is_active FROM products WHERE ${where} ORDER BY name,id${pagination}`, all ? params : [...params, (page - 1) * 20]),
    query(`SELECT COUNT(*) AS count FROM products WHERE ${where}`, params),
  ]);
  res.json({ products: rows.map((row) => ({ id: Number(row.id), name: row.name, image: row.image,
    sku: parseJson(row.details, {}).sku, active: Boolean(row.is_active), price: Number(row.price), stock: row.stock, shop: row.shop_stock })), total: Number(count.count), page });
});

r.get("/history", async (req, res) => {
  const page = Math.max(1, Math.min(10000, int(req.query.page, 1)));
  const changes = await query(`SELECT h.version,h.created_at AS date,u.name AS actor
    FROM shipping_configuration_history h LEFT JOIN users u ON u.id=h.actor_id
    ORDER BY h.version DESC LIMIT 21 OFFSET ?`, [(page - 1) * 20]);
  res.json({ changes: changes.slice(0, 20), hasNext: changes.length > 20 });
});

r.put("/", async (req, res) => {
  if (!Number.isInteger(req.body?.version) || req.body.version < 0) throw bad("A settings version is required.");
  const config = validateShipping(req.body.config);
  const version = await withTransaction(async (connection) => {
    await connection.query("INSERT IGNORE INTO shipping_configuration (id,version,configuration) VALUES (1,0,JSON_OBJECT())");
    const [[row]] = await connection.query("SELECT version,configuration FROM shipping_configuration WHERE id=1 FOR UPDATE");
    if (row.version !== req.body.version) throw new HttpError(409, "Shipping settings changed in another session. Reload before saving.");
    const previous = parseJson(row.configuration, {});
    const oldDefault = previous.packages?.find((pack) => pack.default);
    if (oldDefault && !config.packages.some((pack) => pack.id === oldDefault.id)
        && !config.packages.some((pack) => pack.default)) {
      throw bad("Select another package as default before deleting the current default.");
    }
    const ids = [...new Set([...config.profiles.flatMap((profile) => profile.items), ...Object.keys(config.variantPackages).map(Number)])];
    if (ids.length) {
      const [valid] = await connection.query("SELECT id FROM products WHERE id IN (?)", [ids]);
      const present = new Set(valid.map(({ id }) => Number(id)));
      for (const profile of config.profiles) profile.items = profile.items.filter((id) => present.has(id));
      for (const key of Object.keys(config.variantPackages)) if (!present.has(Number(key))) delete config.variantPackages[key];
    }
    const next = row.version + 1;
    const json = JSON.stringify(config);
    await connection.query("UPDATE shipping_configuration SET version=?,configuration=? WHERE id=1", [next, json]);
    await connection.query("INSERT INTO shipping_configuration_history (version,configuration,actor_id) VALUES (?,?,?)", [next, json, req.user.id]);
    return next;
  });
  res.json({ version, config, capabilities: shippingCapabilities(config) });
});

r.post("/simulate", async (req, res) => {
  const { items, destination, packageId } = req.body ?? {};
  const entries = Object.entries(items ?? {});
  if (!entries.length || entries.length > 100 || entries.some(([id, qty]) => !/^\d+$/.test(id) || !Number.isInteger(qty) || qty < 1 || qty > 99)) throw bad("Select products with quantities from 1 to 99.");
  if (!destination || !/^[A-Z]{2}$/.test(destination.country)) throw bad("Enter a destination country code.");
  const shipping = await loadShipping();
  const config = req.body.config ? validateShipping(req.body.config) : shipping.config;
  if (packageId && !config.packages.some(({ id }) => id === packageId)) throw bad("Choose an available package.");
  const rows = await query(`SELECT p.id,p.name,p.price,p.details,p.stock,p.shop_stock,p.category_id,p.unit,p.tag,p.is_active,
    c.title AS c_title,c.is_active AS c_is_active FROM products p JOIN categories c ON c.id=p.category_id
    WHERE p.is_active=1 AND c.is_active=1 AND p.id IN (?)`, [entries.map(([id]) => id)]);
  if (rows.length !== entries.length) throw notFound("Some selected products are unavailable.");
  const cart = await shippingCollections(rows.map((row) => ({ ...row, qty: items[row.id] })), config, pool.query.bind(pool));
  const amount = req.body.amount === "" || req.body.amount == null ? undefined : Number(req.body.amount);
  if (amount !== undefined && (!Number.isFinite(amount) || amount < 0 || amount > 100000)) throw bad("Enter a valid order amount.");
  const coordinates = req.body.coordinates;
  if (coordinates && (!Number.isFinite(coordinates.lat) || !Number.isFinite(coordinates.lon) || Math.abs(coordinates.lat) > 90 || Math.abs(coordinates.lon) > 180)) throw bad("Enter valid test coordinates.");
  const result = await calculateShipping(config, { items: shippingItems(cart), destination, amount: amount === undefined ? undefined : pence(amount), packageId,
    testCoordinates: coordinates && { ...coordinates, country: destination.country, region: destination.region } }, shippingAdapters(config));
  res.json({ ...result, simulated: Boolean(coordinates), inventory: shippingItems(cart).map(({ id, name, inventory }) => ({ id, name, inventory })) });
});

export default r;
