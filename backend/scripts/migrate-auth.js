import { readFile } from "node:fs/promises";
import { pool } from "../src/db.js";

try {
  await pool.query(await readFile(new URL("../../database/auth.sql", import.meta.url), "utf8"));
  console.log("Customer authentication tables are ready.");
} catch (error) {
  console.error("Authentication migration failed:", error.code || error.name);
  process.exitCode = 1;
} finally {
  await pool.end();
}
