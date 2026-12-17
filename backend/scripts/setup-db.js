/* Creates the tables and loads the seed data.
     npm run db:setup     -> create missing tables + insert seed rows (never overwrites existing rows)
     npm run db:reset     -> DROP every GrosGo table first, then set up again  (deletes all data!)  */
import fs from "fs";
import path from "path";
import mysql from "mysql2/promise";
import { fileURLToPath } from "url";
import { config } from "../src/config.js";
import { connectionOptions } from "../src/db.js";

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../database");
const reset = process.argv.includes("--reset");
if (reset && !process.argv.includes("--yes")) { console.error("Refusing to reset without --yes"); process.exit(1); }

const TABLES = ["order_notification_outbox", "stripe_checkouts", "shipping_configuration_history", "shipping_configuration", "order_shipping_selection", "order_payments", "admin_user_invites", "admin_user_activity", "store_settings", "analytics_order_sessions", "analytics_sessions", "analytics_workspace", "discount_activity", "discount_redemptions", "discounts", "customer_profiles", "customer_companies", "customer_segments", "order_checkout_attempts", "order_shipping_labels", "order_drafts", "order_items", "orders", "cart_items", "addresses", "user_preferences", "newsletter_subscribers", "user_auth",
  "combo_items", "combos", "deals", "reviews", "products", "categories", "users", "uploaded_images"];

let conn;
try {
  conn = await mysql.createConnection(connectionOptions({ multipleStatements: true }));
  console.log(`Connected to ${config.db.host}:${config.db.port}/${config.db.database}`);
  if (reset) {
    await conn.query("SET FOREIGN_KEY_CHECKS = 0");
    for (const t of TABLES) await conn.query(`DROP TABLE IF EXISTS \`${t}\``);
    await conn.query("SET FOREIGN_KEY_CHECKS = 1");
    console.log("✔ old tables dropped");
  }
  await conn.query(fs.readFileSync(path.join(dir, "schema.sql"), "utf8"));
  await conn.query(fs.readFileSync(path.join(dir, "auth.sql"), "utf8"));
  await conn.query(fs.readFileSync(path.join(dir, "uploaded_images.sql"), "utf8"));
  await conn.query(fs.readFileSync(path.join(dir, "orders-workspace.sql"), "utf8"));
  await conn.query(fs.readFileSync(path.join(dir, "customers-workspace.sql"), "utf8"));
  await conn.query(fs.readFileSync(path.join(dir, "discounts.sql"), "utf8"));
  await conn.query(fs.readFileSync(path.join(dir, "analytics.sql"), "utf8"));
  await conn.query(fs.readFileSync(path.join(dir, "store-settings.sql"), "utf8"));
  await conn.query(fs.readFileSync(path.join(dir, "admin-users.sql"), "utf8"));
  await conn.query(fs.readFileSync(path.join(dir, "order-payments.sql"), "utf8"));
  await conn.query(fs.readFileSync(path.join(dir, "stripe-checkout.sql"), "utf8"));
  await conn.query(fs.readFileSync(path.join(dir, "brevo-notifications.sql"), "utf8"));
  await conn.query(fs.readFileSync(path.join(dir, "shipping.sql"), "utf8"));
  console.log("✔ schema.sql applied");
  await conn.query(fs.readFileSync(path.join(dir, "seed.sql"), "utf8"));
  await conn.query(fs.readFileSync(path.join(dir, "catalog-photos.sql"), "utf8"));
  console.log("✔ seed.sql applied");
  const [[c]] = await conn.query("SELECT (SELECT COUNT(*) FROM categories) AS categories, (SELECT COUNT(*) FROM products) AS products, (SELECT COUNT(*) FROM combos) AS combos");
  console.log(`✔ database now has ${c.categories} categories, ${c.products} products, ${c.combos} combos`);
  console.log("\nAdmin login:  admin@grosgo.com  /  Admin@123   (change it after your first sign-in)");
} catch (e) {
  console.error("\n✖ Database setup failed:", e.code || "", e.message);
  process.exitCode = 1;
} finally {
  if (conn) await conn.end();
}
