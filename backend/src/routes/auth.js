import { Router } from "express";
import bcrypt from "bcryptjs";
import { pool, query, queryOne } from "../db.js";
import { signToken, requireAuth } from "../middleware/auth.js";
import { bad, HttpError, str, emailOk } from "../utils/http.js";
import { publicUser } from "../utils/serialize.js";

const r = Router();

const pwProblems = (p) =>
  p.length < 8 || !/[A-Z]/.test(p) || !/[a-z]/.test(p) || !/[0-9]/.test(p) || !/[^A-Za-z0-9\s]/.test(p);

r.post("/auth/register", async (req, res) => {
  const name = str(req.body?.name, 120);
  const email = str(req.body?.email, 190).toLowerCase();
  const password = String(req.body?.password || "");
  if (!name) throw bad("Please enter your name.");
  if (!emailOk(email)) throw bad("Please enter a valid email address.");
  if (pwProblems(password) || password.length > 200)
    throw bad("Password must have at least 8 characters with a capital letter, a small letter, a number and a special character.");
  if (await queryOne("SELECT id FROM users WHERE email = ?", [email]))
    throw new HttpError(409, "An account with this email already exists. Please sign in.");
  const hash = await bcrypt.hash(password, 10);
  const [ins] = await pool.query(
    "INSERT INTO users (name,email,password_hash) VALUES (?,?,?)", [name, email, hash]);
  const user = await queryOne("SELECT id,name,email,phone,DATE_FORMAT(dob,'%Y-%m-%d') AS dob,role FROM users WHERE id = ?", [ins.insertId]);
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

r.post("/auth/login", async (req, res) => {
  const email = str(req.body?.email, 190).toLowerCase();
  const password = String(req.body?.password || "");
  const u = await queryOne("SELECT id,name,email,phone,DATE_FORMAT(dob,'%Y-%m-%d') AS dob,role,is_active,password_hash FROM users WHERE email = ?", [email]);
  const ok = u && (await bcrypt.compare(password, u.password_hash));
  if (!ok) throw new HttpError(401, "Incorrect email or password.");
  if (!u.is_active) throw new HttpError(403, "This account has been deactivated. Please contact GrosGo support.");
  res.json({ token: signToken(u), user: publicUser(u) });
});

r.post("/auth/logout", (_req, res) => res.json({ ok: true }));

r.get("/me", requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

r.patch("/me", requireAuth, async (req, res) => {
  const u = req.user;
  const name = str(req.body?.name ?? u.name, 120) || u.name;
  const email = str(req.body?.email ?? u.email, 190).toLowerCase();
  const phone = str(req.body?.phone ?? u.phone, 40);
  let dob = str(req.body?.dob ?? u.dob, 10);
  if (!emailOk(email)) throw bad("Please enter a valid email address.");
  if (dob && !/^\d{4}-\d{2}-\d{2}$/.test(dob)) throw bad("Please enter your date of birth as YYYY-MM-DD.");
  if (await queryOne("SELECT id FROM users WHERE email = ? AND id <> ?", [email, u.id]))
    throw new HttpError(409, "That email is already used by another account.");
  await query("UPDATE users SET name=?, email=?, phone=?, dob=? WHERE id=?", [name, email, phone, dob || null, u.id]);
  res.json({ user: publicUser({ ...u, name, email, phone, dob }) });
});

export default r;
