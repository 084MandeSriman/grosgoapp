import crypto from "crypto";
import multer from "multer";
import { pool, queryOne } from "../db.js";
import { HttpError } from "../utils/http.js";

const TYPES = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif" };
export const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
export const UPLOAD_FILENAME = /^\d+-[a-f0-9]{12}\.(jpg|png|webp|gif)$/;
export const IMAGE_CONTENT_TYPES = Object.fromEntries(Object.entries(TYPES).map(([type, extension]) => [extension, type]));

export const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_SIZE, files: 1 },
  fileFilter: (_req, file, cb) =>
    TYPES[file.mimetype] ? cb(null, true) : cb(new HttpError(400, "Please upload a JPG, PNG, WEBP or GIF image.")),
}).single("image");

export async function saveUpload(file) {
  const filename = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${TYPES[file.mimetype]}`;
  await pool.execute("INSERT INTO uploaded_images (filename, content_type, image_bytes) VALUES (?, ?, ?)",
    [filename, file.mimetype, file.buffer]);
  return `/uploads/${filename}`;
}

export async function serveUpload(req, res, next) {
  const { filename } = req.params;
  if (!UPLOAD_FILENAME.test(filename)) return next();
  const image = await queryOne("SELECT content_type, image_bytes FROM uploaded_images WHERE filename = ?", [filename]);
  if (!image) return next(); // Existing local files are available while the migration is rolled out.
  res.set("Cache-Control", "public, max-age=2592000, immutable");
  res.type(image.content_type).send(image.image_bytes);
}
