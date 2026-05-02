-- Safe migration for existing adventure_rental databases
-- Run with: mysql -h <host> -P <port> -u <user> -p adventure_rental < backend/config/migration_safe_updates.sql

SET @db_name = DATABASE();

-- services.phone
SET @phone_col_exists = (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = @db_name
    AND TABLE_NAME = 'services'
    AND COLUMN_NAME = 'phone'
);
SET @sql_phone_col = IF(
  @phone_col_exists = 0,
  'ALTER TABLE services ADD COLUMN phone VARCHAR(20) NOT NULL DEFAULT ''''',
  'SELECT ''services.phone already exists'' AS info'
);
PREPARE stmt_phone_col FROM @sql_phone_col;
EXECUTE stmt_phone_col;
DEALLOCATE PREPARE stmt_phone_col;

-- services.combo_items
SET @combo_col_exists = (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = @db_name
    AND TABLE_NAME = 'services'
    AND COLUMN_NAME = 'combo_items'
);
SET @sql_combo_col = IF(
  @combo_col_exists = 0,
  'ALTER TABLE services ADD COLUMN combo_items TEXT NULL',
  'SELECT ''services.combo_items already exists'' AS info'
);
PREPARE stmt_combo_col FROM @sql_combo_col;
EXECUTE stmt_combo_col;
DEALLOCATE PREPARE stmt_combo_col;

-- Ensure services.type enum includes combo
SET @type_enum_has_combo = (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = @db_name
    AND TABLE_NAME = 'services'
    AND COLUMN_NAME = 'type'
    AND COLUMN_TYPE LIKE '%''combo''%'
);
SET @sql_type_enum = IF(
  @type_enum_has_combo = 0,
  'ALTER TABLE services MODIFY COLUMN type ENUM(''bike'',''scooty'',''camping'',''rafting'',''combo'') NOT NULL',
  'SELECT ''services.type already includes combo'' AS info'
);
PREPARE stmt_type_enum FROM @sql_type_enum;
EXECUTE stmt_type_enum;
DEALLOCATE PREPARE stmt_type_enum;

-- bookings.booking_code
SET @booking_code_col_exists = (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = @db_name
    AND TABLE_NAME = 'bookings'
    AND COLUMN_NAME = 'booking_code'
);
SET @sql_booking_code_col = IF(
  @booking_code_col_exists = 0,
  'ALTER TABLE bookings ADD COLUMN booking_code VARCHAR(24) NULL',
  'SELECT ''bookings.booking_code already exists'' AS info'
);
PREPARE stmt_booking_code_col FROM @sql_booking_code_col;
EXECUTE stmt_booking_code_col;
DEALLOCATE PREPARE stmt_booking_code_col;

-- bookings.booking_code unique index
-- Prefer existing default unique index name `booking_code` if already present
SET @booking_code_unique_exists = (
  SELECT COUNT(*)
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = @db_name
    AND TABLE_NAME = 'bookings'
    AND NON_UNIQUE = 0
    AND COLUMN_NAME = 'booking_code'
);
SET @sql_booking_code_unique = IF(
  @booking_code_unique_exists = 0,
  'ALTER TABLE bookings ADD UNIQUE INDEX uniq_bookings_booking_code (booking_code)',
  'SELECT ''bookings.booking_code unique index already exists'' AS info'
);
PREPARE stmt_booking_code_unique FROM @sql_booking_code_unique;
EXECUTE stmt_booking_code_unique;
DEALLOCATE PREPARE stmt_booking_code_unique;

-- Performance indexes
SET @idx_user_exists = (
  SELECT COUNT(*)
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = @db_name
    AND TABLE_NAME = 'bookings'
    AND INDEX_NAME = 'idx_bookings_user_id'
);
SET @sql_idx_user = IF(
  @idx_user_exists = 0,
  'CREATE INDEX idx_bookings_user_id ON bookings(user_id)',
  'SELECT ''idx_bookings_user_id already exists'' AS info'
);
PREPARE stmt_idx_user FROM @sql_idx_user;
EXECUTE stmt_idx_user;
DEALLOCATE PREPARE stmt_idx_user;

SET @idx_service_exists = (
  SELECT COUNT(*)
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = @db_name
    AND TABLE_NAME = 'bookings'
    AND INDEX_NAME = 'idx_bookings_service_id'
);
SET @sql_idx_service = IF(
  @idx_service_exists = 0,
  'CREATE INDEX idx_bookings_service_id ON bookings(service_id)',
  'SELECT ''idx_bookings_service_id already exists'' AS info'
);
PREPARE stmt_idx_service FROM @sql_idx_service;
EXECUTE stmt_idx_service;
DEALLOCATE PREPARE stmt_idx_service;

-- service_types + widen services.type (admin-managed type list)
CREATE TABLE IF NOT EXISTS service_types (
  id INT AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(64) NOT NULL UNIQUE,
  label VARCHAR(120) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT IGNORE INTO service_types (slug, label, sort_order) VALUES
('bike', 'Bike', 10),
('scooty', 'Scooty', 20),
('rafting', 'Rafting', 30),
('camping', 'Camping', 40),
('combo', 'Combo', 50),
('yatra', 'Yatra / Pilgrimage', 55),
('hotel', 'Hotel / Stay', 60);

SET @type_is_enum = (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = @db_name
    AND TABLE_NAME = 'services'
    AND COLUMN_NAME = 'type'
    AND DATA_TYPE = 'enum'
);
SET @sql_services_type_varchar = IF(
  @type_is_enum > 0,
  'ALTER TABLE services MODIFY COLUMN type VARCHAR(64) NOT NULL',
  'SELECT ''services.type is not ENUM; skip VARCHAR migration'' AS info'
);
PREPARE stmt_svc_type FROM @sql_services_type_varchar;
EXECUTE stmt_svc_type;
DEALLOCATE PREPARE stmt_svc_type;

-- provider_shops: business / shop display names (listing titles)
CREATE TABLE IF NOT EXISTS provider_shops (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  name VARCHAR(120) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY uq_provider_shop_name (user_id, name)
);

-- One-time backfill: each distinct (provider, title) on services becomes a shop name if missing (safe to re-run)
INSERT IGNORE INTO provider_shops (user_id, name)
SELECT DISTINCT s.provider_id, TRIM(s.title)
FROM services s
INNER JOIN users u ON u.id = s.provider_id
WHERE u.role IN ('provider', 'admin')
  AND CHAR_LENGTH(TRIM(s.title)) BETWEEN 3 AND 120;

SELECT 'Safe migration completed' AS status;

