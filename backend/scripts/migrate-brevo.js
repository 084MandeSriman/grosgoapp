import fs from "node:fs/promises";
import mysql from "mysql2/promise";
import { connectionOptions } from "../src/db.js";

const connection = await mysql.createConnection(connectionOptions());
try {
  await connection.query(await fs.readFile(new URL("../../database/brevo-notifications.sql", import.meta.url), "utf8"));
  console.log("Order notification outbox is ready.");
} finally {
  await connection.end();
}
