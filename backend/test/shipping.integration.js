import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import app from "../src/app.js";
import { pool, queryOne } from "../src/db.js";
import { signToken } from "../src/middleware/auth.js";
import { checkoutTotal, createOrder } from "../src/routes/orders.js";
import { defaultShipping, validateShipping } from "../src/utils/shipping-config.js";
import { paymentDefaults } from "../src/utils/payment-settings.js";

test("admin API, simulator, stale versions and tampered checkout quotes", async () => {
  const server = app.listen(0, "127.0.0.1");
  let connection;
  try {
    await once(server, "listening");
    const base = "http://127.0.0.1:" + server.address().port + "/api";
    const admin = await queryOne(`SELECT u.id,u.role,a.session_version FROM users u
      LEFT JOIN user_auth a ON a.user_id=u.id WHERE u.role='admin' AND u.is_active=1 LIMIT 1`);
    const customer = await queryOne(`SELECT u.id,u.role,a.session_version FROM users u
      LEFT JOIN user_auth a ON a.user_id=u.id WHERE u.role='customer' AND u.is_active=1 LIMIT 1`);
    const product = await queryOne(`SELECT p.*,c.title AS c_title,c.is_active AS c_is_active FROM products p
      JOIN categories c ON c.id=p.category_id WHERE p.stock>0 AND p.is_active=1 AND c.is_active=1
      AND COALESCE(JSON_UNQUOTE(JSON_EXTRACT(p.details,'$.requiresShipping')),'true') <> 'false' LIMIT 1`);
    assert.ok(admin && product, "An existing admin and in-stock physical product are required.");
    const headers = { Authorization: "Bearer " + signToken(admin), "Content-Type": "application/json" };
    const url = base + "/admin/settings/shipping";
    assert.equal((await fetch(url)).status, 401);
    if (customer) assert.equal((await fetch(url, { headers: { Authorization: "Bearer " + signToken(customer) } })).status, 403);
    assert.equal((await fetch(url, { headers })).status, 200);
    assert.equal((await fetch(url + "/products?page=1", { headers })).status, 200);
    const catalog = await fetch(url + "/products?catalog=1&all=1", { headers });
    assert.equal(catalog.status, 200);
    const catalogBody = await catalog.json();
    assert.equal(catalogBody.products.length, catalogBody.total);
    assert.ok(catalogBody.products.some(({ id }) => id === Number(product.id)));
    const filtered = await fetch(url + "/products?" + new URLSearchParams({
      catalog: "1", all: "1", by: "name", q: product.name, status: "active", category: String(product.category_id),
    }), { headers });
    assert.equal(filtered.status, 200);
    const filteredBody = await filtered.json();
    assert.ok(filteredBody.products.some(({ id }) => id === Number(product.id)));
    assert.ok(filteredBody.products.every(({ active }) => active));

    const config = defaultShipping();
    config.enabled = true;
    config.profiles[0].groups = [{ id: "test-group", name: "Test group", locations: ["shop", "sutton"], zones: [{
      id: "test-zone", name: "Test zone", destinations: [{ country: "GB", regions: ["ENG"] }],
      rates: [{ id: "express", name: "Express", type: "flat", price: 6.99, free: null, transit: { min: 1, max: 3 } }],
    }] }];
    const fixture = validateShipping(config);
    const delivery = { name: "Shipping integration test", country: "GB", region: "ENG", address: "Test address", postcode: "TW13",
      phone: "07000000000" };
    const items = { [product.id]: 1 };
    const simulation = await fetch(url + "/simulate", { headers, method: "POST", body: JSON.stringify({ items, destination: delivery, config: fixture }) });
    assert.equal(simulation.status, 200);
    assert.equal((await simulation.json()).methods[0].price, 699);
    const thresholdConfig = structuredClone(fixture);
    thresholdConfig.profiles[0].groups[0].zones[0].rates[0].free = 35;
    const freeSimulation = await fetch(url + "/simulate", {
      headers, method: "POST", body: JSON.stringify({ items, destination: delivery, config: thresholdConfig, amount: 35 }),
    });
    assert.equal(freeSimulation.status, 200);
    assert.equal((await freeSimulation.json()).methods[0].price, 0);

    const conflict = await fetch(url, { headers, method: "PUT", body: JSON.stringify({ version: 4294967295, config: fixture }) });
    assert.equal(conflict.status, 409);

    connection = await pool.getConnection();
    await connection.beginTransaction();
    await connection.query(`INSERT INTO shipping_configuration (id,version,configuration) VALUES (1,99,?)
      ON DUPLICATE KEY UPDATE configuration=VALUES(configuration)`, [JSON.stringify(fixture)]);
    const query = connection.query.bind(connection);
    await connection.query(`INSERT INTO store_settings (section,value) VALUES (?,?)
      ON DUPLICATE KEY UPDATE value=VALUES(value)`, ["payments", JSON.stringify(paymentDefaults)]);
    const body = { items, delivery, payment: { method: "card" } };
    const quote = await checkoutTotal(query, admin.id, [{ ...product, qty: 1 }], "", { body });
    const payload = { ...body, shippingMethod: quote.selection.id, shippingQuote: quote.shippingQuote, quotedTotal: quote.total };
    await assert.rejects(createOrder(connection, admin.id, { ...payload, shippingQuote: "altered" }, null), { status: 409 });
    await assert.rejects(createOrder(connection, admin.id, { ...payload, quotedTotal: quote.total - 1 }, null), { status: 409 });
    const id = await createOrder(connection, admin.id, payload, null);
    const [[selection]] = await connection.query("SELECT selection FROM order_shipping_selection WHERE order_id=?", [id]);
    assert.ok(selection);
    assert.equal((typeof selection.selection === "string" ? JSON.parse(selection.selection) : selection.selection).price, 699);
  } finally {
    if (connection) { await connection.rollback(); connection.release(); }
    server.close();
    await pool.end();
  }
});
