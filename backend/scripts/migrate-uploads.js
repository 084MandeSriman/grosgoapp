import fs from "node:fs/promises";
import path from "node:path";
import { config } from "../src/config.js";
import { pool, query } from "../src/db.js";
import { IMAGE_CONTENT_TYPES, MAX_IMAGE_SIZE, UPLOAD_FILENAME } from "../src/middleware/upload.js";

try {
  const schema = await fs.readFile(new URL("../../database/uploaded_images.sql", import.meta.url), "utf8");
  await query(schema);
  const referenced = await query(`
    SELECT image FROM products WHERE image LIKE '/uploads/%'
    UNION SELECT image FROM categories WHERE image LIKE '/uploads/%'
    UNION SELECT image FROM deals WHERE image LIKE '/uploads/%'
    UNION SELECT image FROM combos WHERE image LIKE '/uploads/%'
  `);
  const stored = new Set((await query("SELECT filename FROM uploaded_images")).map(({ filename }) => filename));
  let copied = 0;
  let missing = 0;

  for (const { image } of referenced) {
    const filename = image.slice("/uploads/".length);
    if (!UPLOAD_FILENAME.test(filename) || stored.has(filename)) continue;

    let bytes;
    try {
      bytes = await fs.readFile(path.join(config.uploadDir, filename));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      missing++;
      console.warn(`Missing local image: ${filename}`);
      continue;
    }
    if (bytes.length > MAX_IMAGE_SIZE || !bytes.length) {
      missing++;
      console.warn(`Invalid local image size: ${filename}`);
      continue;
    }
    await pool.execute(`
      INSERT INTO uploaded_images (filename, content_type, image_bytes) VALUES (?, ?, ?)
      ON DUPLICATE KEY UPDATE filename = filename
    `, [filename, IMAGE_CONTENT_TYPES[path.extname(filename)], bytes]);
    copied++;
  }
  console.log(`Shared uploads ready. Copied ${copied} local image(s). Missing or invalid: ${missing}.`);
  if (missing) process.exitCode = 1;
} catch (error) {
  console.error("Could not migrate uploads:", error.code || error.name);
  process.exitCode = 1;
} finally {
  await pool.end();
}
