CREATE TABLE IF NOT EXISTS uploaded_images (
  filename      VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  content_type  VARCHAR(32) CHARACTER SET ascii NOT NULL,
  image_bytes   MEDIUMBLOB NOT NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (filename)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
