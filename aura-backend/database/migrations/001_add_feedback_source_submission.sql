-- AURA Database Migration 001
-- Link feedback records to their originating submissions.
-- Compatible with existing MySQL/MariaDB databases.
-- Back up the database before executing.

USE aura_db;

-- Add the nullable submission relationship if missing.

SET @column_exists = (
    SELECT COUNT(*)
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'feedback_items'
      AND COLUMN_NAME = 'source_submission_id'
);

SET @migration_sql = IF(
    @column_exists = 0,
    'ALTER TABLE feedback_items ADD COLUMN source_submission_id BIGINT NULL',
    'SELECT ''Submission reference column already exists'' AS migration_status'
);

PREPARE migration_stmt FROM @migration_sql;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

-- Add the foreign key only if the relationship is missing.

SET @foreign_key_exists = (
    SELECT COUNT(*)
    FROM information_schema.KEY_COLUMN_USAGE
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'feedback_items'
      AND COLUMN_NAME = 'source_submission_id'
      AND REFERENCED_TABLE_SCHEMA = DATABASE()
      AND REFERENCED_TABLE_NAME = 'submissions'
      AND REFERENCED_COLUMN_NAME = 'id'
);

SET @migration_sql = IF(
    @foreign_key_exists = 0,
    'ALTER TABLE feedback_items ADD CONSTRAINT fk_feedback_source_submission FOREIGN KEY (source_submission_id) REFERENCES submissions(id)',
    'SELECT ''Submission foreign key already exists'' AS migration_status'
);

PREPARE migration_stmt FROM @migration_sql;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

-- Verify the resulting schema.

SHOW COLUMNS FROM feedback_items
LIKE 'source_submission_id';

SELECT
    CONSTRAINT_NAME,
    COLUMN_NAME,
    REFERENCED_TABLE_NAME,
    REFERENCED_COLUMN_NAME
FROM information_schema.KEY_COLUMN_USAGE
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME = 'feedback_items'
  AND COLUMN_NAME = 'source_submission_id'
  AND REFERENCED_TABLE_NAME IS NOT NULL;