-- ============================================================================
-- INFRAX 2027 — Phase 1 Non-Destructive Registration Schema Upgrade
-- Safe for existing MySQL 8.0+ and MariaDB 10.4+ databases.
-- Preserves all existing participants, registrations, and submission records.
-- ============================================================================

SET NAMES utf8mb4;

DROP PROCEDURE IF EXISTS `infrax_phase1_upgrade_registration`;

DELIMITER $$

CREATE PROCEDURE `infrax_phase1_upgrade_registration`()
BEGIN
  DECLARE v_db VARCHAR(128);
  SET v_db = DATABASE();

  -- 1. Safely add Phase 1 registration columns to `competition_registrations`
  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = v_db AND TABLE_NAME = 'competition_registrations' AND COLUMN_NAME = 'competition_code'
  ) THEN
    ALTER TABLE `competition_registrations`
      ADD COLUMN `competition_code` VARCHAR(16) NOT NULL DEFAULT '' AFTER `competition_title`;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = v_db AND TABLE_NAME = 'competition_registrations' AND COLUMN_NAME = 'registration_category'
  ) THEN
    ALTER TABLE `competition_registrations`
      ADD COLUMN `registration_category` VARCHAR(80) NOT NULL DEFAULT 'Intra-School' AFTER `category`;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = v_db AND TABLE_NAME = 'competition_registrations' AND COLUMN_NAME = 'school_id'
  ) THEN
    ALTER TABLE `competition_registrations`
      ADD COLUMN `school_id` VARCHAR(128) NOT NULL DEFAULT '' AFTER `participation_type`;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = v_db AND TABLE_NAME = 'competition_registrations' AND COLUMN_NAME = 'school_name'
  ) THEN
    ALTER TABLE `competition_registrations`
      ADD COLUMN `school_name` VARCHAR(191) NOT NULL DEFAULT '' AFTER `school_id`;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = v_db AND TABLE_NAME = 'competition_registrations' AND COLUMN_NAME = 'participant_name'
  ) THEN
    ALTER TABLE `competition_registrations`
      ADD COLUMN `participant_name` VARCHAR(160) NOT NULL DEFAULT '' AFTER `school_name`;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = v_db AND TABLE_NAME = 'competition_registrations' AND COLUMN_NAME = 'participant_email'
  ) THEN
    ALTER TABLE `competition_registrations`
      ADD COLUMN `participant_email` VARCHAR(191) NOT NULL DEFAULT '' AFTER `participant_name`;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = v_db AND TABLE_NAME = 'competition_registrations' AND COLUMN_NAME = 'participant_grade'
  ) THEN
    ALTER TABLE `competition_registrations`
      ADD COLUMN `participant_grade` TINYINT UNSIGNED NOT NULL DEFAULT 8 AFTER `participant_email`;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = v_db AND TABLE_NAME = 'competition_registrations' AND COLUMN_NAME = 'participant_phone'
  ) THEN
    ALTER TABLE `competition_registrations`
      ADD COLUMN `participant_phone` VARCHAR(64) NOT NULL DEFAULT '' AFTER `participant_grade`;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = v_db AND TABLE_NAME = 'competition_registrations' AND COLUMN_NAME = 'teacher_in_charge_json'
  ) THEN
    ALTER TABLE `competition_registrations`
      ADD COLUMN `teacher_in_charge_json` TEXT NULL AFTER `team_members_json`;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = v_db AND TABLE_NAME = 'competition_registrations' AND COLUMN_NAME = 'owner_uid'
  ) THEN
    ALTER TABLE `competition_registrations`
      ADD COLUMN `owner_uid` VARCHAR(128) NULL DEFAULT NULL AFTER `status`;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = v_db AND TABLE_NAME = 'competition_registrations' AND COLUMN_NAME = 'email_lock_id'
  ) THEN
    ALTER TABLE `competition_registrations`
      ADD COLUMN `email_lock_id` VARCHAR(191) NULL DEFAULT NULL AFTER `owner_uid`;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = v_db AND TABLE_NAME = 'competition_registrations' AND COLUMN_NAME = 'school_lock_id'
  ) THEN
    ALTER TABLE `competition_registrations`
      ADD COLUMN `school_lock_id` VARCHAR(191) NULL DEFAULT NULL AFTER `email_lock_id`;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = v_db AND TABLE_NAME = 'competition_registrations' AND COLUMN_NAME = 'reviewed_by'
  ) THEN
    ALTER TABLE `competition_registrations`
      ADD COLUMN `reviewed_by` VARCHAR(191) NULL DEFAULT NULL AFTER `school_lock_id`;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = v_db AND TABLE_NAME = 'competition_registrations' AND COLUMN_NAME = 'reviewed_at'
  ) THEN
    ALTER TABLE `competition_registrations`
      ADD COLUMN `reviewed_at` VARCHAR(64) NULL DEFAULT NULL AFTER `reviewed_by`;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = v_db AND TABLE_NAME = 'competition_registrations' AND COLUMN_NAME = 'review_notes'
  ) THEN
    ALTER TABLE `competition_registrations`
      ADD COLUMN `review_notes` TEXT NULL AFTER `reviewed_at`;
  END IF;

  -- 2. Replace strict `uniq_participant_competition` with non-unique index so
  -- admin lock release on Rejected/Cancelled entries permits re-registration
  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = v_db AND TABLE_NAME = 'competition_registrations' AND INDEX_NAME = 'idx_reg_participant_competition'
  ) THEN
    ALTER TABLE `competition_registrations`
      ADD INDEX `idx_reg_participant_competition` (`participant_id`, `competition_id`);
  END IF;

  IF EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = v_db AND TABLE_NAME = 'competition_registrations' AND INDEX_NAME = 'uniq_participant_competition'
  ) THEN
    ALTER TABLE `competition_registrations`
      DROP INDEX `uniq_participant_competition`;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = v_db AND TABLE_NAME = 'competition_registrations' AND INDEX_NAME = 'idx_reg_school'
  ) THEN
    ALTER TABLE `competition_registrations`
      ADD INDEX `idx_reg_school` (`school_id`, `competition_id`);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = v_db AND TABLE_NAME = 'competition_registrations' AND INDEX_NAME = 'idx_reg_code_prefix'
  ) THEN
    ALTER TABLE `competition_registrations`
      ADD INDEX `idx_reg_code_prefix` (`competition_code`, `created_at`);
  END IF;
END$$

DELIMITER ;

CALL `infrax_phase1_upgrade_registration`();
DROP PROCEDURE IF EXISTS `infrax_phase1_upgrade_registration`;

-- 3. Create supporting Phase 1 tables if absent
CREATE TABLE IF NOT EXISTS `registration_counters` (
  `competition_code` VARCHAR(16) NOT NULL,
  `competition_id` VARCHAR(64) NOT NULL,
  `last_number` INT UNSIGNED NOT NULL DEFAULT 0,
  `updated_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`competition_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `registration_locks` (
  `lock_id` VARCHAR(191) NOT NULL,
  `lock_type` VARCHAR(32) NOT NULL,
  `competition_id` VARCHAR(64) NOT NULL,
  `school_id` VARCHAR(128) NULL DEFAULT NULL,
  `email_normalized` VARCHAR(191) NULL DEFAULT NULL,
  `registration_id` VARCHAR(128) NOT NULL,
  `created_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`lock_id`),
  INDEX `idx_reglock_registration` (`registration_id`),
  INDEX `idx_reglock_comp_school` (`competition_id`, `school_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `email_delivery_status` (
  `registration_id` VARCHAR(128) NOT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'Not Configured',
  `provider` VARCHAR(32) NOT NULL DEFAULT 'none',
  `error_summary` TEXT NOT NULL,
  `attempts` INT UNSIGNED NOT NULL DEFAULT 0,
  `last_attempt_at` VARCHAR(64) NULL DEFAULT NULL,
  PRIMARY KEY (`registration_id`),
  CONSTRAINT `fk_email_reg`
    FOREIGN KEY (`registration_id`) REFERENCES `competition_registrations` (`id`)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Backfill any pre-existing rows cleanly without overwriting populated values
UPDATE `competition_registrations` r
JOIN `participants` p ON p.`id` = r.`participant_id`
SET
  r.`competition_code` = CASE
    WHEN r.`competition_code` <> '' THEN r.`competition_code`
    WHEN r.`competition_id` = 'graphic-design' THEN 'GD'
    WHEN r.`competition_id` = 'short-film' THEN 'SF'
    WHEN r.`competition_id` = 'presentation-design' THEN 'PD'
    WHEN r.`competition_id` = 'web-design' THEN 'WD'
    WHEN r.`competition_id` = 'ict-quiz' THEN 'IQ'
    WHEN r.`competition_id` = 'debate' THEN 'DB'
    WHEN r.`competition_id` = 'video-editing' THEN 'VE'
    ELSE ''
  END,
  r.`registration_category` = CASE
    WHEN r.`registration_category` <> '' THEN r.`registration_category`
    WHEN r.`category` <> '' THEN r.`category`
    ELSE 'Intra-School'
  END,
  r.`school_name` = IF(r.`school_name` = '', p.`school`, r.`school_name`),
  r.`participant_name` = IF(r.`participant_name` = '', p.`full_name`, r.`participant_name`),
  r.`participant_email` = IF(r.`participant_email` = '', p.`email`, r.`participant_email`),
  r.`participant_phone` = IF(r.`participant_phone` = '', p.`contact_number`, r.`participant_phone`),
  r.`participant_grade` = IF(
    r.`participant_grade` = 8 AND p.`grade` REGEXP '[0-9]+',
    CAST(REGEXP_REPLACE(p.`grade`, '[^0-9]', '') AS UNSIGNED),
    r.`participant_grade`
  );
