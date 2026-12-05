USE aura_db;

ALTER TABLE notifications
    ADD COLUMN IF NOT EXISTS target_type VARCHAR(30) NULL;

ALTER TABLE notifications
    ADD COLUMN IF NOT EXISTS target_id BIGINT NULL;

-- Verify migration.
SHOW COLUMNS FROM notifications LIKE 'target_type';
SHOW COLUMNS FROM notifications LIKE 'target_id';