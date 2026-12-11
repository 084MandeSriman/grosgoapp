CREATE TABLE IF NOT EXISTS user_auth (
  user_id BIGINT UNSIGNED NOT NULL,
  mobile VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
  reset_hash BINARY(32) DEFAULT NULL,
  reset_expires_at DATETIME DEFAULT NULL,
  session_version INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id),
  UNIQUE KEY uq_user_auth_mobile (mobile),
  UNIQUE KEY uq_user_auth_reset (reset_hash),
  CONSTRAINT fk_user_auth_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
