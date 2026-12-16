import fs from "node:fs/promises";
import mysql from "mysql2/promise";
import { connectionOptions } from "../src/db.js";

const connection = await mysql.createConnection(connectionOptions());
try {
  await connection.query(await fs.readFile(new URL("../../database/stripe-checkout.sql", import.meta.url), "utf8"));
  console.log("Stripe Checkout table is ready.");
} finally {
  await connection.end();
}
