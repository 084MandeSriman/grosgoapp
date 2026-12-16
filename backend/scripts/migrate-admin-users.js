import fs from "node:fs/promises";
import mysql from "mysql2/promise";
import { connectionOptions } from "../src/db.js";

const sql = await fs.readFile(new URL("../../database/admin-users.sql", import.meta.url), "utf8");
const connection = await mysql.createConnection(connectionOptions({ multipleStatements: true }));
try {
  await connection.query(sql);
  console.log("Admin users tables are ready.");
} finally {
  await connection.end();
}
