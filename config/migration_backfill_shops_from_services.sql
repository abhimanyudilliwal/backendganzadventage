-- Optional: run after provider_shops exists. Idempotent (INSERT IGNORE + unique on user_id,name).
-- Usage: mysql -h HOST -u USER -p adventure_rental < backend/config/migration_backfill_shops_from_services.sql

USE adventure_rental;

INSERT IGNORE INTO provider_shops (user_id, name)
SELECT DISTINCT s.provider_id, TRIM(s.title)
FROM services s
INNER JOIN users u ON u.id = s.provider_id
WHERE u.role IN ('provider', 'admin')
  AND CHAR_LENGTH(TRIM(s.title)) BETWEEN 3 AND 120;

SELECT 'Backfill shop names from services titles completed (INSERT IGNORE skips duplicates)' AS status;
