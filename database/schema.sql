-- ============================================================================
-- INFRAX 2027 — Production MySQL / MariaDB Schema (cPanel Shared Hosting)
-- Compatible with MySQL 8.0+ and MariaDB 10.4+ (InnoDB, utf8mb4)
-- Generated for Bandaranayaka Maha Vidyalaya ICT Club
-- ============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ----------------------------------------------------------------------------
-- 1. Server Metadata & Secrets
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `server_meta` (
  `key` VARCHAR(128) NOT NULL,
  `value` TEXT NOT NULL,
  PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. Voting Configuration, Submissions, Schools & Ballots
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `voting_settings` (
  `id` TINYINT UNSIGNED NOT NULL,
  `is_open` TINYINT(1) NOT NULL DEFAULT 0,
  `opens_at` VARCHAR(64) NULL DEFAULT NULL,
  `closes_at` VARCHAR(64) NULL DEFAULT NULL,
  `eligibility_mode` VARCHAR(32) NOT NULL DEFAULT 'invited_school',
  `manual_paused` TINYINT(1) NOT NULL DEFAULT 0,
  `theme_label` VARCHAR(120) NOT NULL DEFAULT 'INFRAX SHORT FILM COMPETITION',
  `theme_title` VARCHAR(160) NOT NULL DEFAULT 'Your choice. Your voice.',
  `theme_accent` VARCHAR(16) NOT NULL DEFAULT '#AEDD00',
  `theme_surface` VARCHAR(16) NOT NULL DEFAULT '#050505',
  `updated_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `film_submissions` (
  `id` VARCHAR(128) NOT NULL,
  `school_name` VARCHAR(160) NOT NULL,
  `school_logo_url` VARCHAR(512) NOT NULL DEFAULT '',
  `title` VARCHAR(160) NOT NULL,
  `description` TEXT NOT NULL,
  `video_url` VARCHAR(512) NOT NULL DEFAULT '',
  `thumbnail_url` VARCHAR(512) NOT NULL DEFAULT '',
  `enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `judges_score` DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  `display_order` INT NOT NULL DEFAULT 0,
  `created_at` VARCHAR(64) NOT NULL,
  `updated_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `idx_film_enabled_order` (`enabled`, `display_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `submission_thumbnails` (
  `id` VARCHAR(128) NOT NULL,
  `submission_id` VARCHAR(128) NOT NULL,
  `mime_type` VARCHAR(64) NOT NULL,
  `storage_path` VARCHAR(255) NOT NULL DEFAULT '',
  `data` LONGBLOB NULL,
  `created_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `idx_thumb_submission` (`submission_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `invited_schools` (
  `id` VARCHAR(128) NOT NULL,
  `school_name` VARCHAR(160) NOT NULL,
  `normalized_name` VARCHAR(191) NOT NULL,
  `invitation_code` VARCHAR(64) NOT NULL,
  `logo_url` VARCHAR(512) NOT NULL DEFAULT '',
  `is_eligible` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_invited_school_norm` (`normalized_name`),
  INDEX `idx_invited_school_eligible` (`is_eligible`, `school_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `invited_school_logos` (
  `id` VARCHAR(128) NOT NULL,
  `school_id` VARCHAR(128) NOT NULL,
  `mime_type` VARCHAR(64) NOT NULL,
  `storage_path` VARCHAR(255) NOT NULL DEFAULT '',
  `data` LONGBLOB NULL,
  `created_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `idx_invited_logo_school` (`school_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `voting_audit_logs` (
  `id` VARCHAR(128) NOT NULL,
  `action` VARCHAR(120) NOT NULL,
  `actor_email` VARCHAR(191) NOT NULL,
  `details` TEXT NOT NULL,
  `created_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `idx_audit_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `approved_voters` (
  `id` VARCHAR(128) NOT NULL,
  `email_normalized` VARCHAR(191) NOT NULL,
  `email_hash` CHAR(64) NOT NULL,
  `masked_email` VARCHAR(191) NOT NULL,
  `school_id` VARCHAR(128) NOT NULL,
  `school_name` VARCHAR(160) NOT NULL,
  `created_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_approved_voter_hash` (`email_hash`),
  INDEX `idx_approved_voter_school` (`school_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `otp_challenges` (
  `id` VARCHAR(128) NOT NULL,
  `email_hash` CHAR(64) NOT NULL,
  `code_hash` CHAR(64) NOT NULL,
  `school_id` VARCHAR(128) NOT NULL,
  `school_name` VARCHAR(160) NOT NULL,
  `expires_at` BIGINT NOT NULL,
  `resend_available_at` BIGINT NOT NULL,
  `attempts` INT NOT NULL DEFAULT 0,
  `consumed` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` BIGINT NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `idx_otp_email_hash` (`email_hash`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `voter_sessions` (
  `id` VARCHAR(128) NOT NULL,
  `email_hash` CHAR(64) NOT NULL,
  `masked_email` VARCHAR(191) NOT NULL,
  `school_id` VARCHAR(128) NOT NULL,
  `school_name` VARCHAR(160) NOT NULL,
  `expires_at` BIGINT NOT NULL,
  `voted` TINYINT(1) NOT NULL DEFAULT 0,
  `voted_film_id` VARCHAR(128) NULL DEFAULT NULL,
  `created_at` BIGINT NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `idx_voter_session_email` (`email_hash`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `votes` (
  `id` VARCHAR(128) NOT NULL,
  `film_id` VARCHAR(128) NOT NULL,
  `email_hash` CHAR(64) NOT NULL,
  `voter_uid` VARCHAR(128) NULL DEFAULT NULL,
  `masked_email` VARCHAR(191) NOT NULL DEFAULT '',
  `school_id` VARCHAR(128) NOT NULL,
  `school_name` VARCHAR(160) NOT NULL,
  `created_at` BIGINT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_vote_email_hash` (`email_hash`),
  UNIQUE KEY `uniq_votes_voter_uid` (`voter_uid`),
  INDEX `idx_votes_film_id` (`film_id`),
  INDEX `idx_votes_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. AI Chatbot ("Zyra") Configuration & Telemetry
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `chatbot_settings` (
  `id` TINYINT UNSIGNED NOT NULL,
  `enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `welcome_message` TEXT NOT NULL,
  `suggested_questions` LONGTEXT NOT NULL,
  `knowledge_notes` LONGTEXT NOT NULL,
  `rate_limit_per_minute` INT NOT NULL DEFAULT 10,
  `rate_limit_per_hour` INT NOT NULL DEFAULT 60,
  `max_message_length` INT NOT NULL DEFAULT 600,
  `total_requests` INT NOT NULL DEFAULT 0,
  `daily_requests` INT NOT NULL DEFAULT 0,
  `daily_requests_date` VARCHAR(16) NOT NULL,
  `last_status` VARCHAR(32) NOT NULL DEFAULT 'idle',
  `last_error_message` TEXT NOT NULL,
  `updated_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. Contact Page & Organizing Committee Settings
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `contact_settings` (
  `id` TINYINT UNSIGNED NOT NULL,
  `section_heading` VARCHAR(120) NOT NULL DEFAULT 'Contact Us',
  `section_subheading` TEXT NOT NULL,
  `contact_section_heading` VARCHAR(120) NOT NULL DEFAULT 'Official Channels',
  `institution_name` VARCHAR(160) NOT NULL DEFAULT 'ICT Club of Bandaranayaka Maha Vidyalaya',
  `club_name` VARCHAR(255) NOT NULL DEFAULT 'Organizing Committee, InfraX ICT Day',
  `address` VARCHAR(255) NOT NULL DEFAULT 'Kegalle, Sri Lanka',
  `official_email` VARCHAR(191) NOT NULL DEFAULT 'ictclub.bmv@gmail.com',
  `show_official_email` TINYINT(1) NOT NULL DEFAULT 1,
  `instagram_url` VARCHAR(512) NOT NULL DEFAULT '',
  `show_instagram` TINYINT(1) NOT NULL DEFAULT 1,
  `facebook_url` VARCHAR(512) NOT NULL DEFAULT '',
  `show_facebook` TINYINT(1) NOT NULL DEFAULT 1,
  `whatsapp_url` VARCHAR(512) NOT NULL DEFAULT '',
  `show_whatsapp` TINYINT(1) NOT NULL DEFAULT 1,
  `youtube_url` VARCHAR(512) NOT NULL DEFAULT '',
  `show_youtube` TINYINT(1) NOT NULL DEFAULT 0,
  `tic_name` VARCHAR(140) NOT NULL DEFAULT '',
  `tic_role` VARCHAR(140) NOT NULL DEFAULT 'Teacher-in-Charge (ICT)',
  `tic_phone` VARCHAR(64) NOT NULL DEFAULT '',
  `tic_email` VARCHAR(191) NOT NULL DEFAULT '',
  `show_tic` TINYINT(1) NOT NULL DEFAULT 0,
  `updated_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `committee_members` (
  `id` VARCHAR(128) NOT NULL,
  `name` VARCHAR(140) NOT NULL,
  `designation` VARCHAR(140) NOT NULL,
  `whatsapp_number` VARCHAR(64) NOT NULL DEFAULT '',
  `show` TINYINT(1) NOT NULL DEFAULT 1,
  `display_order` INT NOT NULL DEFAULT 0,
  `updated_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `idx_committee_order` (`display_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. FAQ Knowledge Base
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `faq_entries` (
  `id` VARCHAR(128) NOT NULL,
  `question` TEXT NOT NULL,
  `answer` TEXT NOT NULL,
  `keywords` TEXT NOT NULL,
  `category` VARCHAR(64) NOT NULL,
  `website_link` VARCHAR(512) NULL DEFAULT NULL,
  `website_link_label` VARCHAR(140) NULL DEFAULT NULL,
  `published` TINYINT(1) NOT NULL DEFAULT 1,
  `display_order` INT NOT NULL DEFAULT 0,
  `created_at` VARCHAR(64) NOT NULL,
  `updated_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `idx_faq_published_order` (`published`, `display_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 6. Event Roadmap Milestones
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `roadmap_milestones` (
  `id` VARCHAR(128) NOT NULL,
  `title` VARCHAR(160) NOT NULL,
  `description` TEXT NOT NULL,
  `date` VARCHAR(64) NULL DEFAULT NULL,
  `time` VARCHAR(64) NULL DEFAULT NULL,
  `is_tba` TINYINT(1) NOT NULL DEFAULT 0,
  `category` VARCHAR(64) NOT NULL,
  `status` VARCHAR(32) NOT NULL,
  `is_main_event` TINYINT(1) NOT NULL DEFAULT 0,
  `action_label` VARCHAR(120) NULL DEFAULT NULL,
  `action_path` VARCHAR(512) NULL DEFAULT NULL,
  `display_order` INT NOT NULL DEFAULT 0,
  `published` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` VARCHAR(64) NOT NULL,
  `updated_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `idx_roadmap_published_order` (`published`, `display_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 7. Participants, Competition Registrations & Submissions
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `participants` (
  `id` VARCHAR(128) NOT NULL,
  `participant_code` VARCHAR(64) NOT NULL,
  `email` VARCHAR(191) NOT NULL,
  `email_normalized` VARCHAR(191) NOT NULL,
  `full_name` VARCHAR(160) NOT NULL,
  `school` VARCHAR(191) NOT NULL,
  `grade` VARCHAR(32) NOT NULL,
  `contact_number` VARCHAR(64) NOT NULL DEFAULT '',
  `account_status` VARCHAR(32) NOT NULL DEFAULT 'Confirmed',
  `email_verified` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` VARCHAR(64) NOT NULL,
  `updated_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_participant_code` (`participant_code`),
  UNIQUE KEY `uniq_participant_email_norm` (`email_normalized`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `competition_registrations` (
  `id` VARCHAR(128) NOT NULL,
  `registration_code` VARCHAR(64) NOT NULL,
  `participant_id` VARCHAR(128) NOT NULL,
  `competition_id` VARCHAR(64) NOT NULL,
  `competition_slug` VARCHAR(64) NOT NULL,
  `competition_title` VARCHAR(160) NOT NULL,
  `competition_code` VARCHAR(16) NOT NULL DEFAULT '',
  `category` VARCHAR(80) NOT NULL,
  `registration_category` VARCHAR(80) NOT NULL DEFAULT 'Intra-School',
  `participation_type` VARCHAR(32) NOT NULL,
  `school_id` VARCHAR(128) NOT NULL DEFAULT '',
  `school_name` VARCHAR(191) NOT NULL DEFAULT '',
  `participant_name` VARCHAR(160) NOT NULL DEFAULT '',
  `participant_email` VARCHAR(191) NOT NULL DEFAULT '',
  `participant_grade` TINYINT UNSIGNED NOT NULL DEFAULT 8,
  `participant_phone` VARCHAR(64) NOT NULL DEFAULT '',
  `team_name` VARCHAR(160) NOT NULL DEFAULT '',
  `team_members_json` LONGTEXT NOT NULL,
  `teacher_in_charge_json` TEXT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'Pending Verification',
  `owner_uid` VARCHAR(128) NULL DEFAULT NULL,
  `email_lock_id` VARCHAR(191) NULL DEFAULT NULL,
  `school_lock_id` VARCHAR(191) NULL DEFAULT NULL,
  `reviewed_by` VARCHAR(191) NULL DEFAULT NULL,
  `reviewed_at` VARCHAR(64) NULL DEFAULT NULL,
  `review_notes` TEXT NULL,
  `created_at` VARCHAR(64) NOT NULL,
  `updated_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_registration_code` (`registration_code`),
  INDEX `idx_reg_participant` (`participant_id`, `created_at`),
  INDEX `idx_reg_participant_competition` (`participant_id`, `competition_id`),
  INDEX `idx_reg_competition` (`competition_id`, `status`),
  INDEX `idx_reg_school` (`school_id`, `competition_id`),
  INDEX `idx_reg_code_prefix` (`competition_code`, `created_at`),
  CONSTRAINT `fk_reg_participant`
    FOREIGN KEY (`participant_id`) REFERENCES `participants` (`id`)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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

CREATE TABLE IF NOT EXISTS `competition_submissions` (
  `id` VARCHAR(128) NOT NULL,
  `registration_id` VARCHAR(128) NOT NULL,
  `participant_id` VARCHAR(128) NOT NULL,
  `competition_id` VARCHAR(64) NOT NULL,
  `submission_type` VARCHAR(16) NOT NULL,
  `link_url` VARCHAR(1024) NOT NULL DEFAULT '',
  `file_name` VARCHAR(255) NOT NULL DEFAULT '',
  `file_mime` VARCHAR(160) NOT NULL DEFAULT '',
  `file_size` BIGINT NOT NULL DEFAULT 0,
  `storage_key` VARCHAR(255) NOT NULL DEFAULT '',
  `notes` TEXT NOT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'Submitted',
  `admin_feedback` TEXT NOT NULL,
  `allow_replace` TINYINT(1) NOT NULL DEFAULT 1,
  `submitted_at` VARCHAR(64) NOT NULL,
  `updated_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_sub_registration` (`registration_id`),
  INDEX `idx_sub_participant` (`participant_id`),
  CONSTRAINT `fk_sub_registration`
    FOREIGN KEY (`registration_id`) REFERENCES `competition_registrations` (`id`)
    ON DELETE CASCADE,
  CONSTRAINT `fk_sub_participant`
    FOREIGN KEY (`participant_id`) REFERENCES `participants` (`id`)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `competition_submission_settings` (
  `competition_id` VARCHAR(64) NOT NULL,
  `submission_open` TINYINT(1) NOT NULL DEFAULT 1,
  `submission_deadline_iso` VARCHAR(64) NULL DEFAULT NULL,
  `submission_instructions` TEXT NOT NULL,
  `allow_replacement` TINYINT(1) NOT NULL DEFAULT 1,
  `updated_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`competition_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `competition_announcements` (
  `id` VARCHAR(128) NOT NULL,
  `competition_id` VARCHAR(64) NULL DEFAULT NULL,
  `title` VARCHAR(191) NOT NULL,
  `message` TEXT NOT NULL,
  `created_by` VARCHAR(191) NOT NULL,
  `created_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `idx_ann_comp_created` (`competition_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 8. School Directory Logos & Sponsors
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `school_logos` (
  `school_id` VARCHAR(128) NOT NULL,
  `mime_type` VARCHAR(64) NOT NULL,
  `storage_path` VARCHAR(255) NOT NULL DEFAULT '',
  `data` LONGBLOB NULL,
  `updated_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`school_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sponsors` (
  `id` VARCHAR(128) NOT NULL,
  `name` VARCHAR(160) NOT NULL,
  `category` VARCHAR(120) NOT NULL,
  `tier` VARCHAR(32) NOT NULL DEFAULT 'partner',
  `is_main_sponsor` TINYINT(1) NOT NULL DEFAULT 0,
  `logo_type` VARCHAR(32) NOT NULL DEFAULT 'image',
  `logo_symbol` VARCHAR(64) NOT NULL DEFAULT '',
  `logo_url` VARCHAR(512) NOT NULL DEFAULT '',
  `logo_surface` VARCHAR(16) NOT NULL DEFAULT 'dark',
  `website_url` VARCHAR(512) NOT NULL DEFAULT '',
  `description` TEXT NOT NULL,
  `display_order` INT NOT NULL DEFAULT 0,
  `show` TINYINT(1) NOT NULL DEFAULT 1,
  `status` VARCHAR(32) NOT NULL DEFAULT 'published',
  `updated_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `idx_sponsor_visible_order` (`show`, `status`, `display_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sponsor_logos` (
  `id` VARCHAR(128) NOT NULL,
  `sponsor_id` VARCHAR(128) NOT NULL,
  `mime_type` VARCHAR(64) NOT NULL,
  `storage_path` VARCHAR(255) NOT NULL DEFAULT '',
  `data` LONGBLOB NULL,
  `updated_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_sponsor_logo_sponsor` (`sponsor_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sponsor_settings` (
  `key` VARCHAR(128) NOT NULL,
  `value` TEXT NOT NULL,
  PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 9. Persistent Rate Limiting (Replaces Node in-memory buckets for PHP)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `rate_limits` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `bucket_key` VARCHAR(191) NOT NULL,
  `hit_at_ms` BIGINT NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `idx_rate_bucket_hit` (`bucket_key`, `hit_at_ms`),
  INDEX `idx_rate_cleanup` (`hit_at_ms`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 10. Phase 2 Admin & Content Management Tables
-- ----------------------------------------------------------------------------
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

CREATE TABLE IF NOT EXISTS `admins` (
  `uid` VARCHAR(128) NOT NULL,
  `email` VARCHAR(191) NOT NULL,
  `created_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`uid`),
  UNIQUE KEY `uniq_admin_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `documents` (
  `id` VARCHAR(128) NOT NULL,
  `title` VARCHAR(191) NOT NULL,
  `description` TEXT NOT NULL,
  `scope` VARCHAR(32) NOT NULL DEFAULT 'competition',
  `competition_id` VARCHAR(128) NOT NULL DEFAULT '',
  `filename` VARCHAR(255) NOT NULL,
  `mime_type` VARCHAR(64) NOT NULL DEFAULT 'application/pdf',
  `file_size` BIGINT NOT NULL DEFAULT 0,
  `chunk_count` INT NOT NULL DEFAULT 1,
  `storage_path` VARCHAR(255) NOT NULL DEFAULT '',
  `data` LONGBLOB NULL,
  `uploaded_by` VARCHAR(128) NOT NULL DEFAULT '',
  `created_at` VARCHAR(64) NOT NULL,
  `updated_at` VARCHAR(64) NOT NULL DEFAULT '',
  PRIMARY KEY (`id`),
  INDEX `idx_docs_scope_comp` (`scope`, `competition_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `frameforward_config` (
  `id` VARCHAR(64) NOT NULL DEFAULT 'main',
  `enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `title` VARCHAR(160) NOT NULL DEFAULT 'FRAMEFORWARD 2027',
  `subtitle` TEXT NOT NULL,
  `announcement` TEXT NOT NULL,
  `project_name` VARCHAR(160) NOT NULL DEFAULT 'FRAMEFORWARD 2027',
  `tagline` VARCHAR(255) NOT NULL DEFAULT 'National Photography Workshop & Capture Exhibition',
  `description` TEXT NOT NULL,
  `cover_image_url` VARCHAR(512) NOT NULL DEFAULT '',
  `intro_text` TEXT NOT NULL,
  `instructions` TEXT NOT NULL,
  `contact_details` TEXT NOT NULL,
  `submission_open_date` VARCHAR(64) NOT NULL DEFAULT '2027-01-01',
  `submission_deadline` VARCHAR(64) NOT NULL DEFAULT '2027-02-15',
  `first_workshop_date` VARCHAR(64) NOT NULL DEFAULT '2027-02-22',
  `workshop_summary` TEXT NOT NULL,
  `max_photographs` INT NOT NULL DEFAULT 5,
  `eligible_grades` VARCHAR(120) NOT NULL DEFAULT 'Grades 8–13',
  `visibility` VARCHAR(32) NOT NULL DEFAULT 'published',
  `submission_status` VARCHAR(32) NOT NULL DEFAULT 'open',
  `updated_at` VARCHAR(64) NOT NULL,
  `updated_by` VARCHAR(128) NOT NULL DEFAULT '',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `frameforward_counters` (
  `id` VARCHAR(64) NOT NULL DEFAULT 'main',
  `last_sequence` INT UNSIGNED NOT NULL DEFAULT 0,
  `last_reference_code` VARCHAR(64) NOT NULL DEFAULT '',
  `updated_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `frameforward_submissions` (
  `id` VARCHAR(128) NOT NULL,
  `reference_code` VARCHAR(64) NOT NULL DEFAULT '',
  `participant_name` VARCHAR(160) NOT NULL,
  `participant_email` VARCHAR(191) NOT NULL DEFAULT '',
  `school_name` VARCHAR(160) NOT NULL DEFAULT '',
  `grade` VARCHAR(32) NOT NULL,
  `contact_number` VARCHAR(64) NOT NULL DEFAULT '',
  `drive_folder_url` VARCHAR(1024) NOT NULL DEFAULT '',
  `title` VARCHAR(160) NOT NULL DEFAULT '',
  `description` TEXT NOT NULL,
  `category` VARCHAR(64) NOT NULL DEFAULT 'General',
  `image_url` VARCHAR(512) NOT NULL DEFAULT '',
  `thumbnail_url` VARCHAR(512) NOT NULL DEFAULT '',
  `mime_type` VARCHAR(64) NOT NULL DEFAULT 'image/jpeg',
  `storage_path` VARCHAR(255) NOT NULL DEFAULT '',
  `data` LONGBLOB NULL,
  `confirmed_original` TINYINT(1) NOT NULL DEFAULT 1,
  `confirmed_permission` TINYINT(1) NOT NULL DEFAULT 1,
  `status` VARCHAR(32) NOT NULL DEFAULT 'Received',
  `reviewer_notes` TEXT NOT NULL,
  `reviewed_by` VARCHAR(191) NOT NULL DEFAULT '',
  `reviewed_at` VARCHAR(64) NOT NULL DEFAULT '',
  `likes_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `display_order` INT NOT NULL DEFAULT 0,
  `created_at` VARCHAR(64) NOT NULL,
  `updated_at` VARCHAR(64) NOT NULL DEFAULT '',
  PRIMARY KEY (`id`),
  INDEX `idx_ff_sub_ref` (`reference_code`),
  INDEX `idx_ff_sub_status_order` (`status`, `display_order`)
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

SET FOREIGN_KEY_CHECKS = 1;
