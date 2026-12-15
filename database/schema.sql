-- =====================================================================
--  GrosGo  |  MySQL 8 schema   (works on Aiven for MySQL and local MySQL)
--  Run against an EXISTING database (Aiven's default is `defaultdb`).
--  Safe to run more than once: every table uses IF NOT EXISTS.
--  Every table has a PRIMARY KEY (Aiven enforces sql_require_primary_key).
-- =====================================================================

SET NAMES utf8mb4;

-- ---------- customers & admins ----------
CREATE TABLE IF NOT EXISTS users (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name          VARCHAR(120)  NOT NULL,
  email         VARCHAR(190)  NOT NULL,
  password_hash VARCHAR(255)  NOT NULL,
  phone         VARCHAR(40)   NOT NULL DEFAULT '',
  dob           DATE          NULL,
  role          ENUM('customer','admin') NOT NULL DEFAULT 'customer',
  is_active     TINYINT(1)    NOT NULL DEFAULT 1,
  created_at    TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------- catalogue ----------
CREATE TABLE IF NOT EXISTS categories (
  collection_config JSON NULL,
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug        VARCHAR(120) NOT NULL,
  name        VARCHAR(120) NOT NULL COMMENT 'upper-case label used on tiles, e.g. OIL AND GHEE',
  title       VARCHAR(120) NOT NULL COMMENT 'display title; products reference this, e.g. Oil & Ghee',
  sub         VARCHAR(190) NOT NULL DEFAULT '',
  icon        VARCHAR(16)  NOT NULL DEFAULT '🛒',
  image       VARCHAR(500) NOT NULL DEFAULT '',
  foods       JSON         NULL COMMENT 'four emojis floating on the category hero',
  blurb       VARCHAR(400) NOT NULL DEFAULT '',
  tint_from   VARCHAR(9)   NOT NULL DEFAULT '#fbf1d7',
  tint_to     VARCHAR(9)   NOT NULL DEFAULT '#b8d4af',
  sort_order  INT          NOT NULL DEFAULT 0,
  is_active   TINYINT(1)   NOT NULL DEFAULT 1,
  created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_categories_slug (slug),
  UNIQUE KEY uq_categories_title (title)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS products (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  category_id BIGINT UNSIGNED NOT NULL,
  name        VARCHAR(160) NOT NULL,
  price       DECIMAL(10,2) NOT NULL,
  details     JSON          NULL,
  unit        VARCHAR(60)  NOT NULL DEFAULT '',
  tag         VARCHAR(80)  NOT NULL DEFAULT '',
  image       VARCHAR(500) NOT NULL DEFAULT '',
  rating      DECIMAL(2,1) NOT NULL DEFAULT 4.5,
  popularity  INT          NOT NULL DEFAULT 50,
  art_emoji   VARCHAR(16)  NULL COMMENT 'optional emoji tile shown instead of a photo',
  art_from    VARCHAR(9)   NULL,
  art_to      VARCHAR(9)   NULL,
  stock       INT          NOT NULL DEFAULT 100,
  shop_stock  INT          NOT NULL DEFAULT 0,
  is_active   TINYINT(1)   NOT NULL DEFAULT 1,
  created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_products_category (category_id),
  KEY ix_products_active (is_active),
  CONSTRAINT fk_products_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------- deals & combos ----------
CREATE TABLE IF NOT EXISTS deals (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug       VARCHAR(120) NOT NULL,
  title      VARCHAR(160) NOT NULL,
  sub        VARCHAR(190) NOT NULL DEFAULT '',
  eyebrow    VARCHAR(120) NOT NULL DEFAULT '',
  copy       VARCHAR(400) NOT NULL DEFAULT '',
  image      VARCHAR(500) NOT NULL DEFAULT '',
  icon       VARCHAR(16)  NOT NULL DEFAULT '🏷️',
  tone       VARCHAR(20)  NOT NULL DEFAULT 'lime',
  badge      VARCHAR(60)  NOT NULL DEFAULT '',
  foods      JSON         NULL,
  rule_type  ENUM('max_price','category','products') NOT NULL,
  rule_value VARCHAR(500) NOT NULL COMMENT 'max_price: number | category: category slug | products: comma separated product ids',
  sort_order INT          NOT NULL DEFAULT 0,
  is_active  TINYINT(1)   NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deals_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS combos (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug       VARCHAR(120) NOT NULL,
  name       VARCHAR(160) NOT NULL,
  short      VARCHAR(190) NOT NULL DEFAULT '',
  copy       VARCHAR(400) NOT NULL DEFAULT '',
  image      VARCHAR(500) NOT NULL DEFAULT '',
  icon       VARCHAR(16)  NOT NULL DEFAULT '🛍️',
  foods      JSON         NULL,
  sort_order INT          NOT NULL DEFAULT 0,
  is_active  TINYINT(1)   NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_combos_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS combo_items (
  combo_id   BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  qty        INT NOT NULL DEFAULT 1,
  position   INT NOT NULL DEFAULT 0,
  PRIMARY KEY (combo_id, product_id),
  CONSTRAINT fk_ci_combo   FOREIGN KEY (combo_id)   REFERENCES combos(id)   ON DELETE CASCADE,
  CONSTRAINT fk_ci_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reviews (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name       VARCHAR(120) NOT NULL,
  place      VARCHAR(120) NOT NULL DEFAULT '',
  rating     TINYINT      NOT NULL DEFAULT 5,
  text       VARCHAR(600) NOT NULL,
  sort_order INT          NOT NULL DEFAULT 0,
  is_active  TINYINT(1)   NOT NULL DEFAULT 1,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------- customer data ----------
CREATE TABLE IF NOT EXISTS cart_items (
  user_id    BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  qty        INT NOT NULL DEFAULT 1,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, product_id),
  CONSTRAINT fk_cart_user    FOREIGN KEY (user_id)    REFERENCES users(id)    ON DELETE CASCADE,
  CONSTRAINT fk_cart_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS addresses (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id    BIGINT UNSIGNED NOT NULL,
  label      VARCHAR(60)  NOT NULL DEFAULT 'Home',
  line       VARCHAR(255) NOT NULL,
  city       VARCHAR(120) NOT NULL,
  postcode   VARCHAR(20)  NOT NULL,
  is_default TINYINT(1)   NOT NULL DEFAULT 0,
  created_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_addresses_user (user_id),
  CONSTRAINT fk_addr_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_preferences (
  user_id  BIGINT UNSIGNED NOT NULL,
  notify   JSON NULL,
  settings JSON NULL,
  PRIMARY KEY (user_id),
  CONSTRAINT fk_pref_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------- orders ----------
CREATE TABLE IF NOT EXISTS orders (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  number           VARCHAR(20)  NOT NULL COMMENT 'customer-facing, e.g. GG-482913',
  user_id          BIGINT UNSIGNED NOT NULL,
  subtotal         DECIMAL(10,2) NOT NULL,
  fee              DECIMAL(10,2) NOT NULL DEFAULT 0,
  total            DECIMAL(10,2) NOT NULL,
  payment_method   VARCHAR(20)  NOT NULL DEFAULT 'card',
  status           ENUM('placed','preparing','out_for_delivery','delivered','cancelled') NOT NULL DEFAULT 'placed',
  delivery_name    VARCHAR(120) NOT NULL DEFAULT '',
  delivery_phone   VARCHAR(40)  NOT NULL DEFAULT '',
  delivery_address VARCHAR(255) NOT NULL DEFAULT '',
  delivery_city    VARCHAR(120) NOT NULL DEFAULT '',
  delivery_postcode VARCHAR(20) NOT NULL DEFAULT '',
  delivery_slot    VARCHAR(80)  NOT NULL DEFAULT '',
  idempotency_key  VARCHAR(80)  NULL,
  discounts        JSON         NULL,
  created_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_orders_number (number),
  UNIQUE KEY uq_orders_idem (user_id, idempotency_key),
  KEY ix_orders_status (status),
  KEY ix_orders_created (created_at),
  CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_items (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id   BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NULL,
  name       VARCHAR(160) NOT NULL,
  unit       VARCHAR(60)  NOT NULL DEFAULT '',
  category   VARCHAR(120) NOT NULL DEFAULT '',
  price      DECIMAL(10,2) NOT NULL,
  qty        INT NOT NULL,
  shop_qty   INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY ix_oi_order (order_id),
  CONSTRAINT fk_oi_order   FOREIGN KEY (order_id)   REFERENCES orders(id)   ON DELETE CASCADE,
  CONSTRAINT fk_oi_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------- misc ----------
CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  email      VARCHAR(190) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_newsletter_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
