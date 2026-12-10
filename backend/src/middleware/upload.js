import fs from "fs";
import path from "path";
import crypto from "crypto";
import multer from "multer";
import { config } from "../config.js";
import { HttpError } from "../utils/http.js";

fs.mkdirSync(config.uploadDir, { recursive: true });

const TYPES = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif" };

export const imageUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, config.uploadDir),
    filename: (_req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${TYPES[file.mimetype]}`),
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) =>
    TYPES[file.mimetype] ? cb(null, true) : cb(new HttpError(400, "Please upload a JPG, PNG, WEBP or GIF image.")),
}).single("image");

/* delete a previously uploaded file (only ever touches files inside the upload folder) */
export function removeUpload(url) {
  if (!url || !String(url).startsWith("/uploads/")) return;
  const file = path.join(config.uploadDir, path.basename(url));
  fs.promises.unlink(file).catch(() => {});
}
