CREATE TABLE IF NOT EXISTS shipping_configuration (
  id TINYINT UNSIGNED PRIMARY KEY,
  version INT UNSIGNED NOT NULL,
  configuration JSON NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CHECK (id = 1)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS shipping_configuration_history (
  version INT UNSIGNED PRIMARY KEY,
  actor_id BIGINT UNSIGNED NULL,
  configuration JSON NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS order_shipping_selection (
  order_id BIGINT UNSIGNED PRIMARY KEY,
  selection JSON NOT NULL,
  pickup_status ENUM('placed','transfer_required','ready','picked_up') NULL,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB;
