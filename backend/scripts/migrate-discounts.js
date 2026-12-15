import fs from "node:fs/promises";
import mysql from "mysql2/promise";
import { connectionOptions } from "../src/db.js";

const sql = await fs.readFile(new URL("../../database/discounts.sql", import.meta.url), "utf8");
const connection = await mysql.createConnection(connectionOptions({ multipleStatements: true }));
try {
  const [columns] = await connection.query("SHOW COLUMNS FROM orders LIKE 'discounts'");
  if (!columns.length) {
    try { await connection.query("ALTER TABLE orders ADD COLUMN discounts JSON NULL"); }
    catch (error) { if (error.code !== "ER_DUP_FIELDNAME") throw error; }
  }
  await connection.query(sql);
  console.log("Discount tables and order snapshots are ready.");
} finally {
  await connection.end();
}
