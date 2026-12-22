import { storeSettings } from "../utils/store-settings.js";
import { Router } from "express";
import bcrypt from "bcryptjs";
import { query, queryOne, withTransaction } from "../db.js";
import { signToken, requireAuth } from "../middleware/auth.js";
import { bad, HttpError, str, emailOk } from "../utils/http.js";
import { publicUser } from "../utils/serialize.js";
import { hashResetToken, newResetToken, resetEmailConfigured, sendResetEmail } from "../utils/password-reset.js";

const r = Router();

const pwProblems = (p) =>
  p.length < 8 || !/[A-Z]/.test(p) || !/[a-z]/.test(p) || !/[0-9]/.test(p) || !/[^A-Za-z0-9\s]/.test(p);

function validatePassword(password) {
  if (pwProblems(password) || Buffer.byteLength(password) > 72)
    throw bad("Use at least 8 characters with an uppercase letter, a lowercase letter, a number and a special character. Use at most 72 bytes.");
}

function mobileNumber(value) {
  const input = str(value, 40);
  if (!/^(?:\+|00)?[\d ().-]+$/.test(input)) return null;
  const compact = input.replace(/[ ().-]/g, "");
  const international = /^07\d{9}$/.test(compact) ? "+44" + compact.slice(1) : compact.replace(/^00/, "+");
  return /^\+[1-9]\d{7,14}$/.test(international) ? international : null;
}

function accountSaveError(error) {
  if (error.code === "ER_DUP_ENTRY") {
    if (error.message.includes("uq_user_auth_mobile")) throw new HttpError(409, "That mobile number is already used by another account.");
    throw new HttpError(409, "That email is already used by another account.");
  }
  throw error;
}

r.post("/auth/register", async (req, res) => {
  const { accounts } = await storeSettings(["accounts"]);
  if (!accounts.registration) return res.status(403).json({ error: "Account registration is currently closed." });
  const name = str(req.body?.name, 120);
  const email = str(req.body?.email, 190).toLowerCase();
  const phone = mobileNumber(req.body?.phone);
  const password = String(req.body?.password || "");
  if (!name) throw bad("Please enter your name.");
  if (!emailOk(email)) throw bad("Please enter a valid email address.");
  if (!phone) throw bad("Enter a valid UK mobile number or include the international country code.");
  validatePassword(password);
  const hash = await bcrypt.hash(password, 10);
  const user = await withTransaction(async (connection) => {
    const [ins] = await connection.query("INSERT INTO users (name,email,phone,password_hash) VALUES (?,?,?,?)", [name, email, phone, hash]);
    await connection.query("INSERT INTO user_auth (user_id,mobile) VALUES (?,?)", [ins.insertId, phone]);
    return { id: ins.insertId, name, email, phone, role: "customer" };
  }).catch(accountSaveError);
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

r.post("/auth/login", async (req, res) => {
  const identifier = str(req.body?.identifier ?? req.body?.email, 190);
  const byEmail = emailOk(identifier);
  const value = byEmail ? identifier.toLowerCase() : mobileNumber(identifier);
  const password = String(req.body?.password || "");
  const u = value && await queryOne(`SELECT u.id,u.name,u.email,u.phone,DATE_FORMAT(u.dob,'%Y-%m-%d') AS dob,
    u.role,u.is_active,u.password_hash,a.session_version FROM users u LEFT JOIN user_auth a ON a.user_id = u.id
    WHERE ${byEmail ? "u.email = ?" : "a.mobile = ? AND u.role = 'customer'"}`, [value]);
  const ok = u && (await bcrypt.compare(password, u.password_hash));
  if (!ok) throw new HttpError(401, "Incorrect sign-in details.");
  if (!u.is_active) throw new HttpError(403, "This account has been deactivated. Please contact GrosGo support.");
  if (u.role === "admin") await query("INSERT INTO admin_user_activity (user_id,actor_id,action) VALUES (?,?,'Signed in')", [u.id, u.id]);
  res.json({ token: signToken(u), user: publicUser(u) });
});

r.post("/auth/admin-invitation", async (req, res) => {
  const { token, password } = req.body ?? {};
  const invalid = () => bad("This invitation is invalid or expired. Ask an administrator for a new link.");
  if (typeof token !== "string" || !/^[\w-]{43}$/.test(token)) throw invalid();
  if (typeof password !== "string") throw bad("Enter a password.");
  const hash = hashResetToken(token);
  const invitation = await queryOne("SELECT user_id FROM admin_user_invites WHERE token_hash=? AND expires_at>UTC_TIMESTAMP()", [hash]);
  if (!invitation) throw invalid();
  await withTransaction(async (connection) => {
    const [[user]] = await connection.query("SELECT id,role,is_active,password_hash FROM users WHERE id=? FOR UPDATE", [invitation.user_id]);
    if (!user) throw invalid();
    const customer = user.role === "customer" && !!user.is_active;
    if (customer) {
      if (req.body.existingCustomer !== true || !password || !(await bcrypt.compare(password, user.password_hash))) {
        throw bad("Enter your current customer password to accept this invitation.");
      }
    } else {
      if (user.role !== "admin" || user.is_active || req.body.existingCustomer) throw invalid();
      validatePassword(password);
    }
    const [consumed] = await connection.query("DELETE FROM admin_user_invites WHERE user_id=? AND token_hash=? AND expires_at>UTC_TIMESTAMP()", [user.id, hash]);
    if (!consumed.affectedRows) throw invalid();
    if (customer) {
      await connection.query("UPDATE users SET role='admin' WHERE id=?", [user.id]);
    } else {
      await connection.query("UPDATE users SET password_hash=?,is_active=1 WHERE id=?", [await bcrypt.hash(password, 10), user.id]);
    }
    await connection.query(`INSERT INTO user_auth (user_id,session_version) VALUES (?,1)
      ON DUPLICATE KEY UPDATE session_version=session_version+1,reset_hash=NULL,reset_expires_at=NULL`, [user.id]);
    await connection.query("INSERT INTO admin_user_activity (user_id,actor_id,action) VALUES (?,?,'Invitation accepted')", [user.id, user.id]);
  });
  res.json({ ok: true });
});

r.post("/auth/forgot-password", async (req, res) => {
  const email = str(req.body?.email, 190).toLowerCase();
  if (!emailOk(email)) throw bad("Enter your account email address.");
  if (!resetEmailConfigured())
    throw new HttpError(503, "Password reset emails are temporarily unavailable.");

  const token = newResetToken();
  const hash = hashResetToken(token);
  const userId = await withTransaction(async (connection) => {
    const [[user]] = await connection.query("SELECT id FROM users WHERE email = ? AND role = 'customer' AND is_active = 1 FOR UPDATE", [email]);
    if (!user) return null;
    const [[recent]] = await connection.query("SELECT user_id FROM user_auth WHERE user_id = ? AND reset_expires_at > UTC_TIMESTAMP() + INTERVAL 29 MINUTE", [user.id]);
    if (recent) return null;
    await connection.query(`INSERT INTO user_auth (user_id,reset_hash,reset_expires_at) VALUES (?,?,UTC_TIMESTAMP() + INTERVAL 30 MINUTE)
      ON DUPLICATE KEY UPDATE reset_hash = VALUES(reset_hash), reset_expires_at = VALUES(reset_expires_at)`, [user.id, hash]);
    return user.id;
  });
  res.status(202).json({ ok: true });
  if (userId) {
    try {
      await sendResetEmail(email, token);
    } catch (error) {
      console.error("Password reset email failed:", error.message);
      await query("UPDATE user_auth SET reset_hash = NULL, reset_expires_at = NULL WHERE user_id = ? AND reset_hash = ?", [userId, hash])
        .catch(() => console.error("Could not clear the unsent password reset token."));
    }
  }
});

r.post("/auth/reset-password", async (req, res) => {
  const token = req.body?.token;
  const password = String(req.body?.password || "");
  const invalidLink = () => bad("This reset link is invalid or expired. Request a new one.");
  if (typeof token !== "string" || !/^[\w-]{43}$/.test(token)) throw invalidLink();
  validatePassword(password);
  const hash = hashResetToken(token);
  const reset = await queryOne("SELECT user_id FROM user_auth WHERE reset_hash = ? AND reset_expires_at > UTC_TIMESTAMP()", [hash]);
  if (!reset) throw invalidLink();
  const passwordHash = await bcrypt.hash(password, 10);
  await withTransaction(async (connection) => {
    const [[user]] = await connection.query("SELECT id FROM users WHERE id = ? AND role = 'customer' AND is_active = 1 FOR UPDATE", [reset.user_id]);
    if (!user) throw invalidLink();
    const [used] = await connection.query(`UPDATE user_auth SET reset_hash = NULL, reset_expires_at = NULL, session_version = session_version + 1
      WHERE user_id = ? AND reset_hash = ? AND reset_expires_at > UTC_TIMESTAMP()`, [user.id, hash]);
    if (!used.affectedRows) throw invalidLink();
    await connection.query("UPDATE users SET password_hash = ? WHERE id = ?", [passwordHash, user.id]);
  });
  res.json({ ok: true });
});

r.post("/auth/logout", (_req, res) => res.json({ ok: true }));

r.get("/me", requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

r.patch("/me", requireAuth, async (req, res) => {
  const u = req.user;
  const name = str(req.body?.name ?? u.name, 120) || u.name;
  const email = str(req.body?.email ?? u.email, 190).toLowerCase();
  const providedPhone = str(req.body?.phone ?? u.phone, 40);
  const mobile = u.role === "customer" && providedPhone ? mobileNumber(providedPhone) : null;
  if (u.role === "customer" && providedPhone && !mobile && providedPhone !== u.phone)
    throw bad("Enter a valid UK mobile number or include the international country code.");
  const phone = mobile || providedPhone;
  let dob = str(req.body?.dob ?? u.dob, 10);
  if (!emailOk(email)) throw bad("Please enter a valid email address.");
  if (dob && !/^\d{4}-\d{2}-\d{2}$/.test(dob)) throw bad("Please enter your date of birth as YYYY-MM-DD.");
  await withTransaction(async (connection) => {
    const [[current]] = await connection.query("SELECT email,role FROM users WHERE id = ? FOR UPDATE", [u.id]);
    if (!current || current.role !== u.role) throw new HttpError(401, "Please sign in to continue.");
    await connection.query("UPDATE users SET name=?, email=?, phone=?, dob=? WHERE id=?", [name, email, phone, dob || null, u.id]);
    if (u.role === "customer" && req.body?.phone !== undefined && (!providedPhone || mobile)) {
      if (mobile) {
        // Update only this user's row. A duplicate mobile owned by another user must fail the save.
        const [[existing]] = await connection.query("SELECT user_id FROM user_auth WHERE user_id = ?", [u.id]);
        if (existing) await connection.query("UPDATE user_auth SET mobile = ? WHERE user_id = ?", [mobile, u.id]);
        else await connection.query("INSERT INTO user_auth (user_id,mobile) VALUES (?,?)", [u.id, mobile]);
      } else {
        await connection.query("UPDATE user_auth SET mobile = NULL WHERE user_id = ?", [u.id]);
      }
    }
    if (email !== current.email && current.role === "customer") {
      await connection.query("DELETE FROM admin_user_invites WHERE user_id=?", [u.id]);
    }
    if (email !== current.email) await connection.query("UPDATE user_auth SET reset_hash = NULL, reset_expires_at = NULL WHERE user_id = ?", [u.id]);
  }).catch(accountSaveError);
  res.json({ user: publicUser({ ...u, name, email, phone, dob }) });
});

export default r;
