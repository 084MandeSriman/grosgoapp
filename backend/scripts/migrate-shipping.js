import fs from "node:fs/promises";
import mysql from "mysql2/promise";
import { connectionOptions } from "../src/db.js";

const connection = await mysql.createConnection(connectionOptions({ multipleStatements: true }));
try {
  await connection.query(await fs.readFile(new URL("../../database/shipping.sql", import.meta.url), "utf8"));
  console.log("Shipping configuration, history and order selection tables are ready.");
} finally {
  await connection.end();
}
