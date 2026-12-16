import { Router } from "express";
import { query, queryOne, withTransaction } from "../db.js";
import { bad, emailOk, HttpError, notFound, str } from "../utils/http.js";
import { hashResetToken, newResetToken } from "../utils/password-reset.js";

const r = Router();
const users = `SELECT u.id,u.name,u.email,u.phone,u.is_active AS active,u.role,
  CASE WHEN u.is_active=1 THEN 'Active' WHEN i.expires_at>UTC_TIMESTAMP() THEN 'Invited'
    WHEN i.user_id IS NOT NULL THEN 'Invite expired' ELSE 'Inactive' END AS status
  FROM users u LEFT JOIN admin_user_invites i ON i.user_id=u.id`;

function details(input) {
  const email = str(input?.email, 190).toLowerCase();
  if (!emailOk(email)) throw bad("Enter a valid email address.");
  return { email, name: str(input.name, 120) || email.split("@")[0], phone: str(input.phone, 40) };
}

function duplicate(error) {
  if (error.code === "ER_DUP_ENTRY") throw new HttpError(409, "An account already exists for one of those emails.");
  throw error;
}

async function invite(connection, id) {
  const token = newResetToken();
  await connection.query(`INSERT INTO admin_user_invites (user_id,token_hash,expires_at)
    VALUES (?,?,UTC_TIMESTAMP() + INTERVAL 72 HOUR)
    ON DUPLICATE KEY UPDATE token_hash=VALUES(token_hash), expires_at=VALUES(expires_at)`, [id, hashResetToken(token)]);
  return token;
}

async function audit(connection, id, actor, action) {
  await connection.query("INSERT INTO admin_user_activity (user_id,actor_id,action) VALUES (?,?,?)", [id, actor, action]);
}

r.use((_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
r.param("id", (_req, _res, next, id) => {
  next(/^[1-9]\d{0,15}$/.test(id) ? undefined : notFound("Admin user not found."));
});

r.get("/", async (req, res) => {
  res.json({ users: await query(`${users} WHERE u.role='admin' ORDER BY u.name,u.id`), viewerId: req.user.id });
});

r.post("/", async (req, res) => {
  const entries = req.body?.users;
  if (req.body?.role !== "admin") throw bad("Assign the Administrator role before creating invitations.");
  if (!Array.isArray(entries) || entries.length < 1 || entries.length > 50) throw bad("Add between 1 and 50 users.");
  const records = entries.map(details);
  if (new Set(records.map((record) => record.email)).size !== records.length) throw bad("Include each email only once.");
  const invites = await withTransaction(async (connection) => {
    const created = [];
    for (const { name, email, phone } of records) {
      const [row] = await connection.query(`INSERT INTO users (name,email,phone,password_hash,role,is_active)
        VALUES (?,?,?,'!pending','admin',0)`, [name, email, phone]);
      const token = await invite(connection, row.insertId);
      await audit(connection, row.insertId, req.user.id, "Invitation created");
      created.push({ email, token });
    }
    return created;
  }).catch(duplicate);
  res.status(201).json({ invites });
});

r.get("/:id", async (req, res) => {
  const user = await queryOne(`${users} WHERE u.id=? AND u.role='admin'`, [req.params.id]);
  if (!user) throw notFound("Admin user not found.");
  const limit = req.query.all === "1" ? 200 : 5;
  const activity = await query(`SELECT a.id,a.action,a.created_at AS date,u.name AS actor
    FROM admin_user_activity a LEFT JOIN users u ON u.id=a.actor_id
    WHERE a.user_id=? ORDER BY a.id DESC LIMIT ?`, [user.id, limit]);
  res.json({ user, activity, viewerId: req.user.id });
});

r.patch("/:id", async (req, res) => {
  const { action } = req.body ?? {};
  if (!["profile", "invite", "deactivate", "revoke"].includes(action)) throw bad("Choose a valid user action.");
  const result = await withTransaction(async (connection) => {
    const [[user]] = await connection.query("SELECT * FROM users WHERE id=? AND role='admin' FOR UPDATE", [req.params.id]);
    if (!user) throw notFound("Admin user not found.");
    const self = String(user.id) === String(req.user.id);
    if (action === "deactivate" && self) throw bad("You cannot deactivate your own account.");
    let output = {};
    let event;
    if (action === "profile") {
      const { name, email, phone } = details(req.body);
      if (email !== user.email) throw bad("Admin sign-in emails cannot be changed here. Invite the new address separately.");
      await connection.query("UPDATE users SET name=?,phone=? WHERE id=?", [name, phone, user.id]);
      event = "Profile updated";
    } else if (action === "invite") {
      if (user.is_active) throw bad("This account is already active.");
      output = { token: await invite(connection, user.id), email: user.email };
      event = "Invitation created";
    } else {
      if (action === "deactivate") {
        // Exclude concurrent administrators from deactivating one another.
        const [[actor]] = await connection.query("SELECT is_active FROM users WHERE id=? AND role='admin' FOR UPDATE", [req.user.id]);
        if (!actor?.is_active) throw new HttpError(403, "Your admin access is no longer active.");
        await connection.query("UPDATE users SET is_active=0 WHERE id=?", [user.id]);
        await connection.query("DELETE FROM admin_user_invites WHERE user_id=?", [user.id]);
      }
      await connection.query(`INSERT INTO user_auth (user_id,session_version) VALUES (?,1)
        ON DUPLICATE KEY UPDATE session_version=session_version+1`, [user.id]);
      event = action === "deactivate" ? "Access deactivated" : "Sessions revoked";
    }
    await audit(connection, user.id, req.user.id, event);
    return output;
  }).catch(duplicate);
  res.json(result);
});

export default r;
