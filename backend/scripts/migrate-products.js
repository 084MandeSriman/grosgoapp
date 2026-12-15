import mysql from "mysql2/promise";
import { connectionOptions } from "../src/db.js";

const connection = await mysql.createConnection(connectionOptions());
try {
  for (const [table, column, definition] of [
    ["products", "details", "JSON NULL"],
    ["products", "shop_stock", "INT NOT NULL DEFAULT 0"],
    ["order_items", "shop_qty", "INT NOT NULL DEFAULT 0"],
    ["categories", "collection_config", "JSON NULL"],
  ]) {
    const [columns] = await connection.query("SHOW COLUMNS FROM ?? LIKE ?", [table, column]);
    if (columns.length) continue;
    try {
      await connection.query(`ALTER TABLE ?? ADD COLUMN ?? ${definition}`, [table, column]);
    } catch (error) {
      if (error.code !== "ER_DUP_FIELDNAME") throw error;
    }
  }
  console.log("Product details, inventory and collection columns are ready.");
} finally {
  await connection.end();
}
