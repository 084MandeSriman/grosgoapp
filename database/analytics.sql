CREATE TABLE IF NOT EXISTS analytics_sessions (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  landing_path VARCHAR(160) NOT NULL,
  device ENUM('Desktop','Tablet','Mobile') NOT NULL,
  referrer VARCHAR(120) NOT NULL DEFAULT '',
  channel ENUM('Direct','Search','Social','Paid','Email','Referral') NOT NULL,
  added_to_cart TINYINT(1) NOT NULL DEFAULT 0,
  reached_checkout TINYINT(1) NOT NULL DEFAULT 0,
  KEY ix_analytics_started (started_at),
  KEY ix_analytics_live (last_seen)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS analytics_order_sessions (
  order_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  session_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  KEY ix_analytics_session (session_id),
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  FOREIGN KEY (session_id) REFERENCES analytics_sessions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS analytics_workspace (
  user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  settings JSON NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
