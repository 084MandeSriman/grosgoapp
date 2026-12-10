import jwt from "jsonwebtoken";
import { config } from "../config.js";
import { queryOne } from "../db.js";
import { HttpError } from "../utils/http.js";

export const signToken = (user) =>
  jwt.sign({ sub: String(user.id), role: user.role }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });

async function loadUser(req) {
  const h = req.headers.authorization || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : "";
  if (!token) return null;
  let payload;
  try { payload = jwt.verify(token, config.jwtSecret); } catch { return null; }
  const u = await queryOne("SELECT id,name,email,phone,DATE_FORMAT(dob,'%Y-%m-%d') AS dob,role,is_active FROM users WHERE id = ?", [payload.sub]);
  return u && u.is_active ? u : null;
}

export async function requireAuth(req, _res, next) {
  const u = await loadUser(req);
  if (!u) throw new HttpError(401, "Please sign in to continue.");
  req.user = u;
  next();
}

export async function requireAdmin(req, _res, next) {
  const u = await loadUser(req);
  if (!u) throw new HttpError(401, "Please sign in to continue.");
  if (u.role !== "admin") throw new HttpError(403, "This area is for GrosGo administrators only.");
  req.user = u;
  next();
}
