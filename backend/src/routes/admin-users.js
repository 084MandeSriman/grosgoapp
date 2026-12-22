import { Router } from "express";
import { query, queryOne, withTransaction } from "../db.js";
import { bad, emailOk, HttpError, notFound, str } from "../utils/http.js";
import { hashResetToken, newResetToken } from "../utils/password-reset.js";

import { invitationMailer } from "../utils/admin-invitation.js";

const r = Router();
const users = `SELECT u.id,u.name,u.email,u.phone,(u.role='admin' AND u.is_active=1) AS active,u.role,
  CASE WHEN u.role='admin' AND u.is_active=1 THEN 'Active' WHEN i.expires_at>UTC_TIMESTAMP() THEN 'Invited'
    WHEN i.user_id IS NOT NULL THEN 'Invite expired' ELSE 'Inactive' END AS status
  FROM users u LEFT JOIN admin_user_invites i ON i.user_id=u.id`;

function details(input) {
  const email = String(input?.email ?? "").trim().toLowerCase();
  if (!emailOk(email) || /[,;<>]/.test(email)) throw bad("Enter a valid email address.");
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
  res.json({ users: await query(`${users} WHERE u.role='admin' OR i.user_id IS NOT NULL ORDER BY u.name,u.id`), viewerId: req.user.id });
});

r.post("/", async (req, res) => {
  const entries = req.body?.users;
  if (req.body?.role !== "admin") throw bad("Assign the Administrator role before creating invitations.");
  if (!Array.isArray(entries) || entries.length < 1 || entries.length > 50) throw bad("Add between 1 and 50 users.");
  const records = entries.map(details);
  if (new Set(records.map((record) => record.email)).size !== records.length) throw bad("Include each email only once.");
  const mailer = invitationMailer.prepare();
  const invites = await withTransaction(async (connection) => {
    const created = [];
    for (const { name, email, phone } of records) {
      const [[existing]] = await connection.query("SELECT id,role,is_active FROM users WHERE email=? FOR UPDATE", [email]);
      if (existing) {
        if (existing.role !== "customer") throw new HttpError(409, email + " is already in Users. Manage access there.");
        if (!existing.is_active) throw bad("This customer account is inactive. Reactivate it before inviting it.");
        const token = await invite(connection, existing.id);
        await audit(connection, existing.id, req.user.id, "Customer invited as administrator");
        created.push({ email, token, existingCustomer: true });
        continue;
      }
      const [row] = await connection.query(`INSERT INTO users (name,email,phone,password_hash,role,is_active)
        VALUES (?,?,?,'!pending','admin',0)`, [name, email, phone]);
      const token = await invite(connection, row.insertId);
      await audit(connection, row.insertId, req.user.id, "Invitation created");
      created.push({ email, token });
    }
    return created;
  }).catch(duplicate);
  res.status(201).json({ invites: await mailer.send(invites) });
});

r.get("/:id", async (req, res) => {
  const user = await queryOne(`${users} WHERE u.id=? AND (u.role='admin' OR i.user_id IS NOT NULL)`, [req.params.id]);
  if (!user) throw notFound("Admin user not found.");
  const limit = req.query.all === "1" ? 200 : 5;
  const activity = await query(`SELECT a.id,a.action,a.created_at AS date,u.name AS actor
    FROM admin_user_activity a LEFT JOIN users u ON u.id=a.actor_id
    WHERE a.user_id=? ORDER BY a.id DESC LIMIT ?`, [user.id, limit]);
  res.json({ user, activity, viewerId: req.user.id });
});

r.patch("/:id", async (req, res) => {
  const { action } = req.body ?? {};
  if (!["profile", "invite", "cancel", "deactivate", "revoke"].includes(action)) throw bad("Choose a valid user action.");
  const mailer = action === "invite" ? invitationMailer.prepare() : null;
  const result = await withTransaction(async (connection) => {
    const [[user]] = await connection.query("SELECT * FROM users WHERE id=? FOR UPDATE", [req.params.id]);
    if (!user) throw notFound("Admin user not found.");
    if (user.role === "customer") {
      const [[pending]] = await connection.query("SELECT user_id FROM admin_user_invites WHERE user_id=? FOR UPDATE", [user.id]);
      if (!pending) throw notFound("Invitation not found.");
      if (action === "cancel") {
        await connection.query("DELETE FROM admin_user_invites WHERE user_id=?", [user.id]);
        await audit(connection, user.id, req.user.id, "Administrator invitation cancelled");
        return { cancelled: true };
      }
      if (action !== "invite" || !user.is_active) throw bad("This customer does not have administrator access.");
      const token = await invite(connection, user.id);
      await audit(connection, user.id, req.user.id, "Administrator invitation renewed");
      return { token, email: user.email, existingCustomer: true };
    }
    if (user.role !== "admin" || action === "cancel") throw bad("Refresh the user list to check current access.");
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
  res.json(mailer ? (await mailer.send([result]))[0] : result);
});

export default r;
