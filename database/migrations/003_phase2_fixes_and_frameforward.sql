-- ============================================================================
-- INFRAX 2027 — Phase 2 Fixes, Document Metadata, Contact Fields & Frameforward
-- Non-destructive, idempotent upgrade script for MySQL 8.0+ and MariaDB 10.4+
-- ============================================================================

SET NAMES utf8mb4;

-- Ensure new Frameforward tables exist before adding columns to legacy ones
CREATE TABLE IF NOT EXISTS `frameforward_counters` (
  `id` VARCHAR(64) NOT NULL DEFAULT 'main',
  `last_sequence` INT UNSIGNED NOT NULL DEFAULT 0,
  `last_reference_code` VARCHAR(64) NOT NULL DEFAULT '',
  `updated_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `frameforward_workshops` (
  `id` VARCHAR(128) NOT NULL,
  `title` VARCHAR(191) NOT NULL,
  `description` TEXT NOT NULL,
  `workshop_date` VARCHAR(64) NOT NULL DEFAULT '',
  `start_time` VARCHAR(64) NOT NULL DEFAULT '',
  `end_time` VARCHAR(64) NOT NULL DEFAULT '',
  `venue` VARCHAR(255) NOT NULL DEFAULT '',
  `image_url` VARCHAR(512) NOT NULL DEFAULT '',
  `instructor` VARCHAR(160) NOT NULL DEFAULT '',
  `capacity` INT NOT NULL DEFAULT 60,
  `status` VARCHAR(32) NOT NULL DEFAULT 'Upcoming',
  `additional_instructions` TEXT NOT NULL,
  `display_order` INT NOT NULL DEFAULT 1,
  `created_at` VARCHAR(64) NOT NULL,
  `updated_at` VARCHAR(64) NOT NULL,
  `updated_by` VARCHAR(128) NOT NULL DEFAULT '',
  PRIMARY KEY (`id`),
  INDEX `idx_ff_ws_status_order` (`status`, `display_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `frameforward_participations` (
  `id` VARCHAR(191) NOT NULL,
  `workshop_id` VARCHAR(128) NOT NULL,
  `submission_id` VARCHAR(128) NOT NULL,
  `reference_code` VARCHAR(64) NOT NULL DEFAULT '',
  `student_name` VARCHAR(160) NOT NULL,
  `grade` TINYINT UNSIGNED NOT NULL DEFAULT 10,
  `contact_number` VARCHAR(64) NOT NULL DEFAULT '',
  `email` VARCHAR(191) NOT NULL DEFAULT '',
  `assignment_status` VARCHAR(32) NOT NULL DEFAULT 'Assigned',
  `attendance_status` VARCHAR(32) NOT NULL DEFAULT 'Pending',
  `notes` TEXT NOT NULL,
  `assigned_at` VARCHAR(64) NOT NULL,
  `updated_at` VARCHAR(64) NOT NULL,
  `updated_by` VARCHAR(128) NOT NULL DEFAULT '',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_ff_part_ws_sub` (`workshop_id`, `submission_id`),
  INDEX `idx_ff_part_ws_ref` (`workshop_id`, `reference_code`),
  INDEX `idx_ff_part_sub` (`submission_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `frameforward_media` (
  `id` VARCHAR(128) NOT NULL,
  `kind` VARCHAR(32) NOT NULL DEFAULT 'cover',
  `owner_id` VARCHAR(128) NOT NULL DEFAULT '',
  `mime_type` VARCHAR(64) NOT NULL DEFAULT 'image/jpeg',
  `storage_path` VARCHAR(255) NOT NULL DEFAULT '',
  `data` LONGBLOB NULL,
  `created_at` VARCHAR(64) NOT NULL,
  `updated_by` VARCHAR(128) NOT NULL DEFAULT '',
  PRIMARY KEY (`id`),
  INDEX `idx_ff_media_kind_owner` (`kind`, `owner_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Safe helper procedure for conditional column & index additions across MySQL 8.0 / MariaDB
DROP PROCEDURE IF EXISTS `infrax_add_col_if_missing`;
DROP PROCEDURE IF EXISTS `infrax_add_idx_if_missing`;

DELIMITER //

CREATE PROCEDURE `infrax_add_col_if_missing`(
  IN tbl VARCHAR(64),
  IN col VARCHAR(64),
  IN col_def TEXT
)
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = DATABASE() AND table_name = tbl
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = tbl AND column_name = col
  ) THEN
    SET @ddl = CONCAT('ALTER TABLE `', tbl, '` ADD COLUMN `', col, '` ', col_def);
    PREPARE stmt FROM @ddl;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END //

CREATE PROCEDURE `infrax_add_idx_if_missing`(
  IN tbl VARCHAR(64),
  IN idx_name VARCHAR(64),
  IN idx_cols VARCHAR(255)
)
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = DATABASE() AND table_name = tbl
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.statistics
    WHERE table_schema = DATABASE() AND table_name = tbl AND index_name = idx_name
  ) THEN
    SET @ddl = CONCAT('ALTER TABLE `', tbl, '` ADD INDEX `', idx_name, '` (', idx_cols, ')');
    PREPARE stmt FROM @ddl;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END //

DELIMITER ;

-- 1. Documents metadata fields
CALL `infrax_add_col_if_missing`('documents', 'description', "TEXT NOT NULL");
CALL `infrax_add_col_if_missing`('documents', 'scope', "VARCHAR(32) NOT NULL DEFAULT 'competition'");
CALL `infrax_add_col_if_missing`('documents', 'competition_id', "VARCHAR(128) NOT NULL DEFAULT ''");
CALL `infrax_add_col_if_missing`('documents', 'chunk_count', "INT NOT NULL DEFAULT 1");
CALL `infrax_add_col_if_missing`('documents', 'updated_at', "VARCHAR(64) NOT NULL DEFAULT ''");
CALL `infrax_add_idx_if_missing`('documents', 'idx_docs_scope_comp', '`scope`, `competition_id`');

-- 2. Contact settings alignment columns
CALL `infrax_add_col_if_missing`('contact_settings', 'contact_section_heading', "VARCHAR(120) NOT NULL DEFAULT 'Official Channels'");
CALL `infrax_add_col_if_missing`('contact_settings', 'whatsapp_url', "VARCHAR(512) NOT NULL DEFAULT ''");
CALL `infrax_add_col_if_missing`('contact_settings', 'show_whatsapp', "TINYINT(1) NOT NULL DEFAULT 1");
CALL `infrax_add_col_if_missing`('contact_settings', 'tic_email', "VARCHAR(191) NOT NULL DEFAULT ''");

-- 3. Frameforward config expansion
CALL `infrax_add_col_if_missing`('frameforward_config', 'project_name', "VARCHAR(160) NOT NULL DEFAULT 'FRAMEFORWARD 2027'");
CALL `infrax_add_col_if_missing`('frameforward_config', 'tagline', "VARCHAR(255) NOT NULL DEFAULT 'National Photography Workshop & Capture Exhibition'");
CALL `infrax_add_col_if_missing`('frameforward_config', 'description', "TEXT NOT NULL");
CALL `infrax_add_col_if_missing`('frameforward_config', 'cover_image_url', "VARCHAR(512) NOT NULL DEFAULT ''");
CALL `infrax_add_col_if_missing`('frameforward_config', 'intro_text', "TEXT NOT NULL");
CALL `infrax_add_col_if_missing`('frameforward_config', 'instructions', "TEXT NOT NULL");
CALL `infrax_add_col_if_missing`('frameforward_config', 'contact_details', "TEXT NOT NULL");
CALL `infrax_add_col_if_missing`('frameforward_config', 'submission_open_date', "VARCHAR(64) NOT NULL DEFAULT '2027-01-01'");
CALL `infrax_add_col_if_missing`('frameforward_config', 'submission_deadline', "VARCHAR(64) NOT NULL DEFAULT '2027-02-15'");
CALL `infrax_add_col_if_missing`('frameforward_config', 'first_workshop_date', "VARCHAR(64) NOT NULL DEFAULT '2027-02-22'");
CALL `infrax_add_col_if_missing`('frameforward_config', 'workshop_summary', "TEXT NOT NULL");
CALL `infrax_add_col_if_missing`('frameforward_config', 'max_photographs', "INT NOT NULL DEFAULT 5");
CALL `infrax_add_col_if_missing`('frameforward_config', 'eligible_grades', "VARCHAR(120) NOT NULL DEFAULT 'Grades 8–13'");
CALL `infrax_add_col_if_missing`('frameforward_config', 'visibility', "VARCHAR(32) NOT NULL DEFAULT 'published'");
CALL `infrax_add_col_if_missing`('frameforward_config', 'submission_status', "VARCHAR(32) NOT NULL DEFAULT 'open'");
CALL `infrax_add_col_if_missing`('frameforward_config', 'updated_by', "VARCHAR(128) NOT NULL DEFAULT ''");

-- 4. Frameforward submissions expansion
CALL `infrax_add_col_if_missing`('frameforward_submissions', 'reference_code', "VARCHAR(64) NOT NULL DEFAULT ''");
CALL `infrax_add_col_if_missing`('frameforward_submissions', 'contact_number', "VARCHAR(64) NOT NULL DEFAULT ''");
CALL `infrax_add_col_if_missing`('frameforward_submissions', 'drive_folder_url', "VARCHAR(1024) NOT NULL DEFAULT ''");
CALL `infrax_add_col_if_missing`('frameforward_submissions', 'confirmed_original', "TINYINT(1) NOT NULL DEFAULT 1");
CALL `infrax_add_col_if_missing`('frameforward_submissions', 'confirmed_permission', "TINYINT(1) NOT NULL DEFAULT 1");
CALL `infrax_add_col_if_missing`('frameforward_submissions', 'reviewer_notes', "TEXT NOT NULL");
CALL `infrax_add_col_if_missing`('frameforward_submissions', 'reviewed_by', "VARCHAR(191) NOT NULL DEFAULT ''");
CALL `infrax_add_col_if_missing`('frameforward_submissions', 'reviewed_at', "VARCHAR(64) NOT NULL DEFAULT ''");
CALL `infrax_add_col_if_missing`('frameforward_submissions', 'updated_at', "VARCHAR(64) NOT NULL DEFAULT ''");
CALL `infrax_add_idx_if_missing`('frameforward_submissions', 'idx_ff_sub_ref', '`reference_code`');

DROP PROCEDURE IF EXISTS `infrax_add_col_if_missing`;
DROP PROCEDURE IF EXISTS `infrax_add_idx_if_missing`;

-- Backfill empty updated_at on legacy documents rows safely
UPDATE `documents` SET `updated_at` = `created_at` WHERE `updated_at` = '';
