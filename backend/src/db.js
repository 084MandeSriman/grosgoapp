import fs from "fs";
import mysql from "mysql2/promise";
import { config } from "./config.js";

export function connectionOptions(extra = {}) {
  const { host, port, user, password, database, ssl, caPath, rejectUnauthorized } = config.db;
  let sslOpt;
  if (ssl) {
    if (caPath) {
      if (!fs.existsSync(caPath)) throw new Error(`DB_CA_PATH points to a file that does not exist: ${caPath}\nDownload the CA certificate from the Aiven console and save it there.`);
      sslOpt = { ca: fs.readFileSync(caPath, "utf8"), rejectUnauthorized: true };
    } else {
      sslOpt = { rejectUnauthorized };
    }
  }
  const local = ["localhost", "127.0.0.1", "::1"].includes(host);
  return {
    host, port, user, password, database, ssl: sslOpt, charset: "utf8mb4", dateStrings: ["DATE"],
    allowPublicKeyRetrieval: !ssl && local, // plain local MySQL 8 without TLS (loopback only)
    ...extra,
  };
}

export const pool = mysql.createPool(
  connectionOptions({ waitForConnections: true, connectionLimit: 10, enableKeepAlive: true, connectTimeout: 20000 })
);
// keep every timestamp in UTC no matter where MySQL runs
pool.on("connection", (c) => c.query("SET time_zone = '+00:00'"));

export const query = async (sql, params) => (await pool.query(sql, params))[0];
export const queryOne = async (sql, params) => (await query(sql, params))[0] || null;

export async function withTransaction(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const out = await fn(conn);
    await conn.commit();
    return out;
  } catch (e) {
    try { await conn.rollback(); } catch {}
    throw e;
  } finally {
    conn.release();
  }
}
