-- ============================================================================
-- INFRAX 2027 — Phase 2 Admin & Content MySQL Upgrade Migration
-- ============================================================================

SET NAMES utf8mb4;

-- 1. Schools Directory Table
CREATE TABLE IF NOT EXISTS `schools` (
  `id` VARCHAR(128) NOT NULL,
  `name` VARCHAR(160) NOT NULL,
  `normalized_name` VARCHAR(191) NOT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `is_host_school` TINYINT(1) NOT NULL DEFAULT 0,
  `display_order` INT NOT NULL DEFAULT 0,
  `logo_url` VARCHAR(512) NOT NULL DEFAULT '',
  `created_at` VARCHAR(64) NOT NULL,
  `updated_at` VARCHAR(64) NOT NULL,
  `updated_by` VARCHAR(128) NOT NULL DEFAULT '',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_school_norm` (`normalized_name`),
  INDEX `idx_school_active_order` (`is_active`, `is_host_school`, `display_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Competitions Metadata Table
CREATE TABLE IF NOT EXISTS `competitions` (
  `id` VARCHAR(128) NOT NULL,
  `slug` VARCHAR(128) NOT NULL,
  `index_num` INT NOT NULL DEFAULT 0,
  `title` VARCHAR(160) NOT NULL,
  `category` VARCHAR(64) NOT NULL,
  `participation_type` VARCHAR(32) NOT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'Coming Soon',
  `eligible_grades` VARCHAR(120) NOT NULL DEFAULT '',
  `team_size` VARCHAR(120) NOT NULL DEFAULT '',
  `school_limit` VARCHAR(160) NOT NULL DEFAULT '',
  `max_duration` VARCHAR(120) NOT NULL DEFAULT '',
  `short_description` VARCHAR(512) NOT NULL DEFAULT '',
  `full_description` TEXT NOT NULL,
  `registration_provider` VARCHAR(64) NOT NULL DEFAULT 'InfraX Portal',
  `registration_form_url` VARCHAR(512) NOT NULL DEFAULT '',
  `guidelines_doc_id` VARCHAR(128) NOT NULL DEFAULT '',
  `guidelines_pdf_url` VARCHAR(512) NOT NULL DEFAULT '',
  `rules_json` TEXT NOT NULL,
  `evaluation_notes_json` TEXT NOT NULL,
  `submission_notice` TEXT NOT NULL,
  `deadline_notice` TEXT NOT NULL,
  `theme` VARCHAR(255) NOT NULL DEFAULT '',
  `competition_dates` VARCHAR(255) NOT NULL DEFAULT '',
  `submission_deadline` VARCHAR(255) NOT NULL DEFAULT '',
  `software_requirements` VARCHAR(255) NOT NULL DEFAULT '',
  `awards` VARCHAR(255) NOT NULL DEFAULT '',
  `submission_method` VARCHAR(255) NOT NULL DEFAULT '',
  `eligibility_note` VARCHAR(255) NOT NULL DEFAULT '',
  `updated_at` VARCHAR(64) NOT NULL,
  `updated_by` VARCHAR(128) NOT NULL DEFAULT '',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_comp_slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Site Content & Countdown Table
CREATE TABLE IF NOT EXISTS `site_content` (
  `id` VARCHAR(64) NOT NULL DEFAULT 'main',
  `event_date` VARCHAR(64) NOT NULL DEFAULT '',
  `event_date_display` VARCHAR(128) NOT NULL DEFAULT '',
  `venue` VARCHAR(255) NOT NULL DEFAULT '',
  `announcement` TEXT NOT NULL,
  `registration_deadline_text` TEXT NOT NULL,
  `sponsor_info` TEXT NOT NULL,
  `contact_email` VARCHAR(191) NOT NULL DEFAULT '',
  `contact_phone` VARCHAR(64) NOT NULL DEFAULT '',
  `short_film_voting_form_url` VARCHAR(512) NOT NULL DEFAULT '',
  `short_film_voting_deadline` VARCHAR(64) NOT NULL DEFAULT '',
  `timeline_milestones_json` LONGTEXT NOT NULL,
  `updated_at` VARCHAR(64) NOT NULL,
  `updated_by` VARCHAR(128) NOT NULL DEFAULT '',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Administrators Whitelist Table
CREATE TABLE IF NOT EXISTS `admins` (
  `uid` VARCHAR(128) NOT NULL,
  `email` VARCHAR(191) NOT NULL,
  `created_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`uid`),
  UNIQUE KEY `uniq_admin_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Documents & PDF Storage Table
CREATE TABLE IF NOT EXISTS `documents` (
  `id` VARCHAR(128) NOT NULL,
  `title` VARCHAR(191) NOT NULL,
  `filename` VARCHAR(255) NOT NULL,
  `mime_type` VARCHAR(64) NOT NULL DEFAULT 'application/pdf',
  `file_size` BIGINT NOT NULL DEFAULT 0,
  `storage_path` VARCHAR(255) NOT NULL DEFAULT '',
  `data` LONGBLOB NULL,
  `uploaded_by` VARCHAR(128) NOT NULL DEFAULT '',
  `created_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Frameforward Photography Workshop Tables
CREATE TABLE IF NOT EXISTS `frameforward_config` (
  `id` VARCHAR(64) NOT NULL DEFAULT 'main',
  `enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `title` VARCHAR(160) NOT NULL DEFAULT 'FRAMEFORWARD 2027',
  `subtitle` TEXT NOT NULL,
  `announcement` TEXT NOT NULL,
  `updated_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `frameforward_submissions` (
  `id` VARCHAR(128) NOT NULL,
  `participant_name` VARCHAR(160) NOT NULL,
  `participant_email` VARCHAR(191) NOT NULL,
  `school_name` VARCHAR(160) NOT NULL,
  `grade` VARCHAR(32) NOT NULL,
  `title` VARCHAR(160) NOT NULL,
  `description` TEXT NOT NULL,
  `category` VARCHAR(64) NOT NULL,
  `image_url` VARCHAR(512) NOT NULL DEFAULT '',
  `thumbnail_url` VARCHAR(512) NOT NULL DEFAULT '',
  `mime_type` VARCHAR(64) NOT NULL DEFAULT 'image/jpeg',
  `storage_path` VARCHAR(255) NOT NULL DEFAULT '',
  `data` LONGBLOB NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'Published',
  `likes_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `display_order` INT NOT NULL DEFAULT 0,
  `created_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `idx_ff_sub_status_order` (`status`, `display_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
