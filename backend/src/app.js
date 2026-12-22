import fs from "fs";
import path from "path";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import multer from "multer";
import { config, ROOT } from "./config.js";
import { pool } from "./db.js";
import { serveUpload } from "./middleware/upload.js";
import deliveryPlaces from "./routes/delivery-places.js";
import authRoutes from "./routes/auth.js";
import accountRoutes from "./routes/account.js";
import catalogRoutes from "./routes/catalog.js";
import orderRoutes from "./routes/orders.js";
import adminRoutes from "./routes/admin.js";
import analyticsEvents from "./routes/analytics-events.js";
import { HttpError } from "./utils/http.js";
import stripeRoutes, { stripeWebhook } from "./routes/stripe-checkout.js";

const app = express();
app.set("trust proxy", 1);
app.disable("x-powered-by");

app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" }, contentSecurityPolicy: false }));
app.use(cors({
  origin: (origin, cb) => cb(null, !origin || config.clientUrls.includes(origin)),
  allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key", "X-Analytics-Session"],
}));
app.post("/api/stripe/webhook", express.raw({ type: "application/json", limit: "200kb" }), stripeWebhook);
app.use(express.json({ limit: "200kb" }));

/* uploaded product / category images */
const imageCache = {
  maxAge: "30d", immutable: true, index: false,
  setHeaders: (res) => res.setHeader("X-Content-Type-Options", "nosniff"),
};
app.use("/uploads", express.static(path.join(ROOT, "catalog-images"), imageCache));
app.get("/uploads/:filename", serveUpload);
app.use("/uploads", express.static(config.uploadDir, imageCache));

const api = express.Router();
api.get("/health", async (_req, res) => {
  try { await pool.query("SELECT 1"); res.json({ ok: true, db: "up" }); }
  catch { res.status(503).json({ ok: false, db: "down" }); }
});
api.use("/auth", rateLimit({ windowMs: 15 * 60 * 1000, limit: 60, standardHeaders: true, legacyHeaders: false, message: { error: "Too many attempts. Please wait a few minutes and try again." } }));
api.use("/delivery-places", deliveryPlaces);
api.use(authRoutes);
api.use(accountRoutes);
api.use(catalogRoutes);
api.use(orderRoutes);
api.use(stripeRoutes);
api.use(analyticsEvents);
api.use("/admin", adminRoutes);
api.use((_req, _res, next) => next(new HttpError(404, "Not found.")));
app.use("/api", api);

/* optional: serve the built website from this same server (npm run build in /frontend) */
const dist = path.resolve(ROOT, "../frontend/dist");
if (fs.existsSync(path.join(dist, "index.html"))) {
  app.use(express.static(dist, { index: false, maxAge: "1h" }));
  app.use((req, res, next) => (req.method === "GET" && !req.path.startsWith("/uploads") ? res.sendFile(path.join(dist, "index.html")) : next()));
}

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError)
    return res.status(400).json({ error: err.code === "LIMIT_FILE_SIZE" ? "That image is too large - the limit is 5 MB." : "Upload failed. Please try again." });
  if (err.type === "entity.parse.failed") return res.status(400).json({ error: "Invalid request." });
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  console.error(err);
  res.status(500).json({ error: config.isProd ? "Something went wrong on our side. Please try again." : String(err.message || err) });
});

export default app;
