/* usage:  npm run admin:create -- you@example.com "StrongPass#1" "Your Name"
   Creates an admin account, or promotes/resets the password of an existing one. */
import bcrypt from "bcryptjs";
import mysql from "mysql2/promise";
import { connectionOptions } from "../src/db.js";

const [email, password, name = "GrosGo Admin"] = process.argv.slice(2);
if (!email || !password) { console.error('Usage: npm run admin:create -- <email> <password> ["Name"]'); process.exit(1); }
if (password.length < 8) { console.error("Password must be at least 8 characters."); process.exit(1); }

const conn = await mysql.createConnection(connectionOptions());
try {
  const hash = await bcrypt.hash(password, 10);
  await conn.query(
    `INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,'admin')
     ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role = 'admin', is_active = 1`,
    [name, email.toLowerCase(), hash]);
  console.log(`✔ admin ready: ${email.toLowerCase()}`);
} catch (e) { console.error("✖", e.message); process.exitCode = 1; }
finally { await conn.end(); }
