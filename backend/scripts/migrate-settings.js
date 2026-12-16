import fs from "node:fs/promises";
import mysql from "mysql2/promise";
import { connectionOptions } from "../src/db.js";

const sql = await fs.readFile(new URL("../../database/store-settings.sql", import.meta.url), "utf8");
const connection = await mysql.createConnection(connectionOptions());
try {
  await connection.query(sql);
  console.log("Store settings table is ready.");
} finally {
  await connection.end();
}
