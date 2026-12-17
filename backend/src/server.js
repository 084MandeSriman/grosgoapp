import app from "./app.js";
import { config } from "./config.js";
import { pool } from "./db.js";
import { startOrderNotifications } from "./utils/order-notifications.js";

try {
  const [[row]] = await pool.query("SELECT VERSION() AS v, DATABASE() AS db");
  console.log(`✔ MySQL connected  (${row.v}, database "${row.db}")`);
  const [[t]] = await pool.query("SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'products'");
  if (!t.n) console.warn('⚠ Tables not found. Run  "npm run db:setup"  once to create the tables and load the seed data.');
} catch (e) {
  console.error("\n✖ Could not connect to MySQL:", e.code || "", e.message);
  console.error("  Check backend/.env  (DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME, DB_SSL, DB_CA_PATH)");
  console.error("  On Aiven also check that the service is Running and that your IP is allowed under 'Allowed IP addresses'.\n");
  process.exit(1);
}

app.listen(config.port, () => {
  startOrderNotifications();
  console.log(`✔ GrosGo API running on http://localhost:${config.port}/api`);
});
