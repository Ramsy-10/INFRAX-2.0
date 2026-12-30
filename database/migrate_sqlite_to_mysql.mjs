#!/usr/bin/env node
/**
 * INFRAX 2027 — SQLite to MySQL Migration Exporter
 *
 * Reads existing local SQLite database (`data/infrax-voting.sqlite`) and
 * submitted files (`data/submissions/*`), then generates:
 *   1. `database/seed_from_sqlite.sql` — idempotent UTF-8 MySQL import script
 *      preserving all existing IDs, timestamps, votes, FAQs, roadmap, sponsors,
 *      contact info, and binary assets.
 *   2. `database/exported_uploads/...` — extracted uploaded binary files ready
 *      to copy into cPanel's persistent `storage/uploads/` directory.
 *
 * Usage:
 *   node database/migrate_sqlite_to_mysql.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const ROOT_DIR = process.cwd();
const SQLITE_PATH = path.join(ROOT_DIR, 'data', 'infrax-voting.sqlite');
const SUBMISSIONS_SRC_DIR = path.join(ROOT_DIR, 'data', 'submissions');
const OUTPUT_SQL_PATH = path.join(ROOT_DIR, 'database', 'seed_from_sqlite.sql');
const EXPORT_UPLOADS_DIR = path.join(ROOT_DIR, 'database', 'exported_uploads');

if (!fs.existsSync(SQLITE_PATH)) {
  console.error(`SQLite database not found at: ${SQLITE_PATH}`);
  process.exit(1);
}

fs.mkdirSync(path.dirname(OUTPUT_SQL_PATH), { recursive: true });
fs.mkdirSync(path.join(EXPORT_UPLOADS_DIR, 'thumbnails'), { recursive: true });
fs.mkdirSync(path.join(EXPORT_UPLOADS_DIR, 'school_logos'), { recursive: true });
fs.mkdirSync(path.join(EXPORT_UPLOADS_DIR, 'invited_school_logos'), { recursive: true });
fs.mkdirSync(path.join(EXPORT_UPLOADS_DIR, 'sponsor_logos'), { recursive: true });
fs.mkdirSync(path.join(EXPORT_UPLOADS_DIR, 'submissions'), { recursive: true });

const db = new DatabaseSync(SQLITE_PATH, { readOnly: true });

function sqlStr(val) {
  if (val === null || val === undefined) return 'NULL';
  const str = String(val);
  return (
    "'" +
    str
      .replace(/\\/g, '\\\\')
      .replace(/\0/g, '\\0')
      .replace(/\n/g, '\\n')
      .replace(/\r/g, '\\r')
      .replace(/'/g, "\\'")
      .replace(/"/g, '\\"')
      .replace(/\x1a/g, '\\Z') +
    "'"
  );
}

function sqlNum(val, fallback = 0) {
  if (val === null || val === undefined) return 'NULL';
  const n = Number(val);
  return Number.isFinite(n) ? String(n) : String(fallback);
}

function sqlBlob(buf) {
  if (!buf || buf.length === 0) return 'NULL';
  return '0x' + Buffer.from(buf).toString('hex');
}

function extFromMime(mime) {
  const m = String(mime || '').toLowerCase();
  if (m === 'image/png') return 'png';
  if (m === 'image/webp') return 'webp';
  if (m === 'image/svg+xml') return 'svg';
  return 'jpg';
}

function hasTable(name) {
  const row = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(name);
  return Boolean(row);
}

const lines = [];
lines.push('-- ============================================================================');
lines.push('-- INFRAX 2027 — SQLite to MySQL Migrated Data');
lines.push(`-- Exported at: ${new Date().toISOString()}`);
lines.push('-- Import AFTER running database/schema.sql');
lines.push('-- ============================================================================');
lines.push('');
lines.push('SET NAMES utf8mb4;');
lines.push('SET FOREIGN_KEY_CHECKS = 0;');
lines.push('START TRANSACTION;');
lines.push('');

let totalRowsExported = 0;

// 1. server_meta
if (hasTable('server_meta')) {
  const rows = db.prepare('SELECT `key`, `value` FROM server_meta').all();
  for (const r of rows) {
    lines.push(
      `INSERT INTO \`server_meta\` (\`key\`, \`value\`) VALUES (${sqlStr(r.key)}, ${sqlStr(r.value)}) ON DUPLICATE KEY UPDATE \`value\` = VALUES(\`value\`);`
    );
    totalRowsExported++;
  }
  lines.push('');
}

// 2. voting_settings
if (hasTable('voting_settings')) {
  const rows = db.prepare('SELECT * FROM voting_settings').all();
  for (const r of rows) {
    lines.push(
      `INSERT INTO \`voting_settings\` (\`id\`, \`is_open\`, \`opens_at\`, \`closes_at\`, \`eligibility_mode\`, \`manual_paused\`, \`theme_label\`, \`theme_title\`, \`theme_accent\`, \`theme_surface\`, \`updated_at\`) VALUES (${sqlNum(r.id, 1)}, ${sqlNum(r.is_open, 0)}, ${sqlStr(r.opens_at)}, ${sqlStr(r.closes_at)}, ${sqlStr(r.eligibility_mode || 'invited_school')}, ${sqlNum(r.manual_paused, 0)}, ${sqlStr(r.theme_label)}, ${sqlStr(r.theme_title)}, ${sqlStr(r.theme_accent)}, ${sqlStr(r.theme_surface)}, ${sqlStr(r.updated_at)}) ON DUPLICATE KEY UPDATE \`is_open\` = VALUES(\`is_open\`), \`opens_at\` = VALUES(\`opens_at\`), \`closes_at\` = VALUES(\`closes_at\`), \`eligibility_mode\` = VALUES(\`eligibility_mode\`), \`manual_paused\` = VALUES(\`manual_paused\`), \`theme_label\` = VALUES(\`theme_label\`), \`theme_title\` = VALUES(\`theme_title\`), \`theme_accent\` = VALUES(\`theme_accent\`), \`theme_surface\` = VALUES(\`theme_surface\`), \`updated_at\` = VALUES(\`updated_at\`);`
    );
    totalRowsExported++;
  }
  lines.push('');
}

// 3. film_submissions
if (hasTable('film_submissions')) {
  const rows = db.prepare('SELECT * FROM film_submissions').all();
  for (const r of rows) {
    lines.push(
      `INSERT INTO \`film_submissions\` (\`id\`, \`school_name\`, \`school_logo_url\`, \`title\`, \`description\`, \`video_url\`, \`thumbnail_url\`, \`enabled\`, \`judges_score\`, \`display_order\`, \`created_at\`, \`updated_at\`) VALUES (${sqlStr(r.id)}, ${sqlStr(r.school_name)}, ${sqlStr(r.school_logo_url || '')}, ${sqlStr(r.title)}, ${sqlStr(r.description || '')}, ${sqlStr(r.video_url || '')}, ${sqlStr(r.thumbnail_url || '')}, ${sqlNum(r.enabled, 1)}, ${sqlNum(r.judges_score, 0)}, ${sqlNum(r.display_order, 0)}, ${sqlStr(r.created_at)}, ${sqlStr(r.updated_at)}) ON DUPLICATE KEY UPDATE \`school_name\` = VALUES(\`school_name\`), \`school_logo_url\` = VALUES(\`school_logo_url\`), \`title\` = VALUES(\`title\`), \`description\` = VALUES(\`description\`), \`video_url\` = VALUES(\`video_url\`), \`thumbnail_url\` = VALUES(\`thumbnail_url\`), \`enabled\` = VALUES(\`enabled\`), \`judges_score\` = VALUES(\`judges_score\`), \`display_order\` = VALUES(\`display_order\`), \`updated_at\` = VALUES(\`updated_at\`);`
    );
    totalRowsExported++;
  }
  lines.push('');
}

// 4. submission_thumbnails (export to disk + BLOB backup)
if (hasTable('submission_thumbnails')) {
  const rows = db.prepare('SELECT * FROM submission_thumbnails').all();
  for (const r of rows) {
    const ext = extFromMime(r.mime_type);
    const safeId = String(r.id).replace(/[^a-zA-Z0-9_-]/g, '_');
    const relPath = `thumbnails/${safeId}.${ext}`;
    if (r.data) {
      fs.writeFileSync(path.join(EXPORT_UPLOADS_DIR, relPath), Buffer.from(r.data));
    }
    lines.push(
      `INSERT INTO \`submission_thumbnails\` (\`id\`, \`submission_id\`, \`mime_type\`, \`storage_path\`, \`data\`, \`created_at\`) VALUES (${sqlStr(r.id)}, ${sqlStr(r.submission_id)}, ${sqlStr(r.mime_type)}, ${sqlStr(relPath)}, ${sqlBlob(r.data)}, ${sqlStr(r.created_at)}) ON DUPLICATE KEY UPDATE \`mime_type\` = VALUES(\`mime_type\`), \`storage_path\` = VALUES(\`storage_path\`), \`data\` = VALUES(\`data\`);`
    );
    totalRowsExported++;
  }
  lines.push('');
}

// 5. invited_schools
if (hasTable('invited_schools')) {
  const rows = db.prepare('SELECT * FROM invited_schools').all();
  for (const r of rows) {
    lines.push(
      `INSERT INTO \`invited_schools\` (\`id\`, \`school_name\`, \`normalized_name\`, \`invitation_code\`, \`logo_url\`, \`is_eligible\`, \`created_at\`) VALUES (${sqlStr(r.id)}, ${sqlStr(r.school_name)}, ${sqlStr(r.normalized_name)}, ${sqlStr(r.invitation_code)}, ${sqlStr(r.logo_url || '')}, ${sqlNum(r.is_eligible, 1)}, ${sqlStr(r.created_at)}) ON DUPLICATE KEY UPDATE \`school_name\` = VALUES(\`school_name\`), \`invitation_code\` = VALUES(\`invitation_code\`), \`logo_url\` = VALUES(\`logo_url\`), \`is_eligible\` = VALUES(\`is_eligible\`);`
    );
    totalRowsExported++;
  }
  lines.push('');
}

// 6. invited_school_logos
if (hasTable('invited_school_logos')) {
  const rows = db.prepare('SELECT * FROM invited_school_logos').all();
  for (const r of rows) {
    const ext = extFromMime(r.mime_type);
    const safeId = String(r.id).replace(/[^a-zA-Z0-9_-]/g, '_');
    const relPath = `invited_school_logos/${safeId}.${ext}`;
    if (r.data) {
      fs.writeFileSync(path.join(EXPORT_UPLOADS_DIR, relPath), Buffer.from(r.data));
    }
    lines.push(
      `INSERT INTO \`invited_school_logos\` (\`id\`, \`school_id\`, \`mime_type\`, \`storage_path\`, \`data\`, \`created_at\`) VALUES (${sqlStr(r.id)}, ${sqlStr(r.school_id)}, ${sqlStr(r.mime_type)}, ${sqlStr(relPath)}, ${sqlBlob(r.data)}, ${sqlStr(r.created_at)}) ON DUPLICATE KEY UPDATE \`mime_type\` = VALUES(\`mime_type\`), \`storage_path\` = VALUES(\`storage_path\`), \`data\` = VALUES(\`data\`);`
    );
    totalRowsExported++;
  }
  lines.push('');
}

// 7. voting_audit_logs
if (hasTable('voting_audit_logs')) {
  const rows = db.prepare('SELECT * FROM voting_audit_logs').all();
  for (const r of rows) {
    lines.push(
      `INSERT IGNORE INTO \`voting_audit_logs\` (\`id\`, \`action\`, \`actor_email\`, \`details\`, \`created_at\`) VALUES (${sqlStr(r.id)}, ${sqlStr(r.action)}, ${sqlStr(r.actor_email)}, ${sqlStr(r.details || '')}, ${sqlStr(r.created_at)});`
    );
    totalRowsExported++;
  }
  lines.push('');
}

// 8. approved_voters
if (hasTable('approved_voters')) {
  const rows = db.prepare('SELECT * FROM approved_voters').all();
  for (const r of rows) {
    lines.push(
      `INSERT IGNORE INTO \`approved_voters\` (\`id\`, \`email_normalized\`, \`email_hash\`, \`masked_email\`, \`school_id\`, \`school_name\`, \`created_at\`) VALUES (${sqlStr(r.id)}, ${sqlStr(r.email_normalized)}, ${sqlStr(r.email_hash)}, ${sqlStr(r.masked_email)}, ${sqlStr(r.school_id)}, ${sqlStr(r.school_name)}, ${sqlStr(r.created_at)});`
    );
    totalRowsExported++;
  }
  lines.push('');
}

// 9. otp_challenges
if (hasTable('otp_challenges')) {
  const rows = db.prepare('SELECT * FROM otp_challenges').all();
  for (const r of rows) {
    lines.push(
      `INSERT IGNORE INTO \`otp_challenges\` (\`id\`, \`email_hash\`, \`code_hash\`, \`school_id\`, \`school_name\`, \`expires_at\`, \`resend_available_at\`, \`attempts\`, \`consumed\`, \`created_at\`) VALUES (${sqlStr(r.id)}, ${sqlStr(r.email_hash)}, ${sqlStr(r.code_hash)}, ${sqlStr(r.school_id)}, ${sqlStr(r.school_name)}, ${sqlNum(r.expires_at)}, ${sqlNum(r.resend_available_at)}, ${sqlNum(r.attempts, 0)}, ${sqlNum(r.consumed, 0)}, ${sqlNum(r.created_at)});`
    );
    totalRowsExported++;
  }
  lines.push('');
}

// 10. voter_sessions
if (hasTable('voter_sessions')) {
  const rows = db.prepare('SELECT * FROM voter_sessions').all();
  for (const r of rows) {
    lines.push(
      `INSERT IGNORE INTO \`voter_sessions\` (\`id\`, \`email_hash\`, \`masked_email\`, \`school_id\`, \`school_name\`, \`expires_at\`, \`voted\`, \`voted_film_id\`, \`created_at\`) VALUES (${sqlStr(r.id)}, ${sqlStr(r.email_hash)}, ${sqlStr(r.masked_email)}, ${sqlStr(r.school_id)}, ${sqlStr(r.school_name)}, ${sqlNum(r.expires_at)}, ${sqlNum(r.voted, 0)}, ${sqlStr(r.voted_film_id || null)}, ${sqlNum(r.created_at)});`
    );
    totalRowsExported++;
  }
  lines.push('');
}

// 11. votes (convert empty voter_uid to NULL for MySQL UNIQUE constraint compatibility)
if (hasTable('votes')) {
  const rows = db.prepare('SELECT * FROM votes').all();
  for (const r of rows) {
    const cleanUid = r.voter_uid && String(r.voter_uid).trim() ? String(r.voter_uid).trim() : null;
    lines.push(
      `INSERT IGNORE INTO \`votes\` (\`id\`, \`film_id\`, \`email_hash\`, \`voter_uid\`, \`masked_email\`, \`school_id\`, \`school_name\`, \`created_at\`) VALUES (${sqlStr(r.id)}, ${sqlStr(r.film_id)}, ${sqlStr(r.email_hash)}, ${sqlStr(cleanUid)}, ${sqlStr(r.masked_email || '')}, ${sqlStr(r.school_id)}, ${sqlStr(r.school_name)}, ${sqlNum(r.created_at)});`
    );
    totalRowsExported++;
  }
  lines.push('');
}

// 12. chatbot_settings
if (hasTable('chatbot_settings')) {
  const rows = db.prepare('SELECT * FROM chatbot_settings').all();
  for (const r of rows) {
    lines.push(
      `INSERT INTO \`chatbot_settings\` (\`id\`, \`enabled\`, \`welcome_message\`, \`suggested_questions\`, \`knowledge_notes\`, \`rate_limit_per_minute\`, \`rate_limit_per_hour\`, \`max_message_length\`, \`total_requests\`, \`daily_requests\`, \`daily_requests_date\`, \`last_status\`, \`last_error_message\`, \`updated_at\`) VALUES (${sqlNum(r.id, 1)}, ${sqlNum(r.enabled, 1)}, ${sqlStr(r.welcome_message)}, ${sqlStr(r.suggested_questions)}, ${sqlStr(r.knowledge_notes)}, ${sqlNum(r.rate_limit_per_minute, 10)}, ${sqlNum(r.rate_limit_per_hour, 60)}, ${sqlNum(r.max_message_length, 600)}, ${sqlNum(r.total_requests, 0)}, ${sqlNum(r.daily_requests, 0)}, ${sqlStr(r.daily_requests_date)}, ${sqlStr(r.last_status)}, ${sqlStr(r.last_error_message || '')}, ${sqlStr(r.updated_at)}) ON DUPLICATE KEY UPDATE \`enabled\` = VALUES(\`enabled\`), \`welcome_message\` = VALUES(\`welcome_message\`), \`suggested_questions\` = VALUES(\`suggested_questions\`), \`knowledge_notes\` = VALUES(\`knowledge_notes\`), \`rate_limit_per_minute\` = VALUES(\`rate_limit_per_minute\`), \`rate_limit_per_hour\` = VALUES(\`rate_limit_per_hour\`), \`max_message_length\` = VALUES(\`max_message_length\`), \`updated_at\` = VALUES(\`updated_at\`);`
    );
    totalRowsExported++;
  }
  lines.push('');
}

// 13. contact_settings
if (hasTable('contact_settings')) {
  const rows = db.prepare('SELECT * FROM contact_settings').all();
  for (const r of rows) {
    const secHeading = r.section_heading ?? 'Contact Us';
    const secSub = r.section_subheading ?? '';
    const instName = r.institution_name ?? 'ICT Club of Bandaranayaka Maha Vidyalaya';
    const clubName = r.club_name ?? 'Organizing Committee, InfraX ICT Day';
    const addr = r.address ?? 'Kegalle, Sri Lanka';
    const offEmail = r.official_email ?? 'ictclub.bmv@gmail.com';
    const showOffEmail = r.show_official_email ?? 1;
    const ticRole = r.tic_role ?? 'Teacher-in-Charge (ICT)';
    const ticPhone = r.tic_phone ?? '';
    lines.push(
      `INSERT INTO \`contact_settings\` (\`id\`, \`section_heading\`, \`section_subheading\`, \`institution_name\`, \`club_name\`, \`address\`, \`official_email\`, \`show_official_email\`, \`instagram_url\`, \`show_instagram\`, \`facebook_url\`, \`show_facebook\`, \`youtube_url\`, \`show_youtube\`, \`tic_name\`, \`tic_role\`, \`tic_phone\`, \`show_tic\`, \`updated_at\`) VALUES (${sqlNum(r.id, 1)}, ${sqlStr(secHeading)}, ${sqlStr(secSub)}, ${sqlStr(instName)}, ${sqlStr(clubName)}, ${sqlStr(addr)}, ${sqlStr(offEmail)}, ${sqlNum(showOffEmail, 1)}, ${sqlStr(r.instagram_url)}, ${sqlNum(r.show_instagram, 1)}, ${sqlStr(r.facebook_url)}, ${sqlNum(r.show_facebook, 1)}, ${sqlStr(r.youtube_url)}, ${sqlNum(r.show_youtube, 1)}, ${sqlStr(r.tic_name)}, ${sqlStr(ticRole)}, ${sqlStr(ticPhone)}, ${sqlNum(r.show_tic, 1)}, ${sqlStr(r.updated_at)}) ON DUPLICATE KEY UPDATE \`section_heading\` = VALUES(\`section_heading\`), \`section_subheading\` = VALUES(\`section_subheading\`), \`institution_name\` = VALUES(\`institution_name\`), \`club_name\` = VALUES(\`club_name\`), \`address\` = VALUES(\`address\`), \`official_email\` = VALUES(\`official_email\`), \`show_official_email\` = VALUES(\`show_official_email\`), \`instagram_url\` = VALUES(\`instagram_url\`), \`show_instagram\` = VALUES(\`show_instagram\`), \`facebook_url\` = VALUES(\`facebook_url\`), \`show_facebook\` = VALUES(\`show_facebook\`), \`youtube_url\` = VALUES(\`youtube_url\`), \`show_youtube\` = VALUES(\`show_youtube\`), \`tic_name\` = VALUES(\`tic_name\`), \`tic_role\` = VALUES(\`tic_role\`), \`tic_phone\` = VALUES(\`tic_phone\`), \`show_tic\` = VALUES(\`show_tic\`), \`updated_at\` = VALUES(\`updated_at\`);`
    );
    totalRowsExported++;
  }
  lines.push('');
}

// 14. committee_members
if (hasTable('committee_members')) {
  const rows = db.prepare('SELECT * FROM committee_members').all();
  for (const r of rows) {
    lines.push(
      `INSERT INTO \`committee_members\` (\`id\`, \`name\`, \`designation\`, \`whatsapp_number\`, \`show\`, \`display_order\`, \`updated_at\`) VALUES (${sqlStr(r.id)}, ${sqlStr(r.name)}, ${sqlStr(r.designation)}, ${sqlStr(r.whatsapp_number || '')}, ${sqlNum(r.show, 1)}, ${sqlNum(r.display_order, 0)}, ${sqlStr(r.updated_at)}) ON DUPLICATE KEY UPDATE \`name\` = VALUES(\`name\`), \`designation\` = VALUES(\`designation\`), \`whatsapp_number\` = VALUES(\`whatsapp_number\`), \`show\` = VALUES(\`show\`), \`display_order\` = VALUES(\`display_order\`), \`updated_at\` = VALUES(\`updated_at\`);`
    );
    totalRowsExported++;
  }
  lines.push('');
}

// 15. faq_entries
if (hasTable('faq_entries')) {
  const rows = db.prepare('SELECT * FROM faq_entries').all();
  for (const r of rows) {
    lines.push(
      `INSERT INTO \`faq_entries\` (\`id\`, \`question\`, \`answer\`, \`keywords\`, \`category\`, \`website_link\`, \`website_link_label\`, \`published\`, \`display_order\`, \`created_at\`, \`updated_at\`) VALUES (${sqlStr(r.id)}, ${sqlStr(r.question)}, ${sqlStr(r.answer)}, ${sqlStr(r.keywords || '[]')}, ${sqlStr(r.category)}, ${sqlStr(r.website_link ?? null)}, ${sqlStr(r.website_link_label ?? null)}, ${sqlNum(r.published, 1)}, ${sqlNum(r.display_order, 0)}, ${sqlStr(r.created_at)}, ${sqlStr(r.updated_at)}) ON DUPLICATE KEY UPDATE \`question\` = VALUES(\`question\`), \`answer\` = VALUES(\`answer\`), \`keywords\` = VALUES(\`keywords\`), \`category\` = VALUES(\`category\`), \`website_link\` = VALUES(\`website_link\`), \`website_link_label\` = VALUES(\`website_link_label\`), \`published\` = VALUES(\`published\`), \`display_order\` = VALUES(\`display_order\`), \`updated_at\` = VALUES(\`updated_at\`);`
    );
    totalRowsExported++;
  }
  lines.push('');
}

// 16. roadmap_milestones
if (hasTable('roadmap_milestones')) {
  const rows = db.prepare('SELECT * FROM roadmap_milestones').all();
  for (const r of rows) {
    lines.push(
      `INSERT INTO \`roadmap_milestones\` (\`id\`, \`title\`, \`description\`, \`date\`, \`time\`, \`is_tba\`, \`category\`, \`status\`, \`is_main_event\`, \`action_label\`, \`action_path\`, \`display_order\`, \`published\`, \`created_at\`, \`updated_at\`) VALUES (${sqlStr(r.id)}, ${sqlStr(r.title)}, ${sqlStr(r.description)}, ${sqlStr(r.date ?? null)}, ${sqlStr(r.time ?? null)}, ${sqlNum(r.is_tba, 0)}, ${sqlStr(r.category)}, ${sqlStr(r.status)}, ${sqlNum(r.is_main_event, 0)}, ${sqlStr(r.action_label ?? null)}, ${sqlStr(r.action_path ?? null)}, ${sqlNum(r.display_order, 0)}, ${sqlNum(r.published, 1)}, ${sqlStr(r.created_at)}, ${sqlStr(r.updated_at)}) ON DUPLICATE KEY UPDATE \`title\` = VALUES(\`title\`), \`description\` = VALUES(\`description\`), \`date\` = VALUES(\`date\`), \`time\` = VALUES(\`time\`), \`is_tba\` = VALUES(\`is_tba\`), \`category\` = VALUES(\`category\`), \`status\` = VALUES(\`status\`), \`is_main_event\` = VALUES(\`is_main_event\`), \`action_label\` = VALUES(\`action_label\`), \`action_path\` = VALUES(\`action_path\`), \`display_order\` = VALUES(\`display_order\`), \`published\` = VALUES(\`published\`), \`updated_at\` = VALUES(\`updated_at\`);`
    );
    totalRowsExported++;
  }
  lines.push('');
}

// 17. participants
if (hasTable('participants')) {
  const rows = db.prepare('SELECT * FROM participants').all();
  for (const r of rows) {
    lines.push(
      `INSERT INTO \`participants\` (\`id\`, \`participant_code\`, \`email\`, \`email_normalized\`, \`full_name\`, \`school\`, \`grade\`, \`contact_number\`, \`account_status\`, \`email_verified\`, \`created_at\`, \`updated_at\`) VALUES (${sqlStr(r.id)}, ${sqlStr(r.participant_code)}, ${sqlStr(r.email)}, ${sqlStr(r.email_normalized)}, ${sqlStr(r.full_name)}, ${sqlStr(r.school)}, ${sqlStr(r.grade)}, ${sqlStr(r.contact_number || '')}, ${sqlStr(r.account_status || 'Confirmed')}, ${sqlNum(r.email_verified, 0)}, ${sqlStr(r.created_at)}, ${sqlStr(r.updated_at)}) ON DUPLICATE KEY UPDATE \`full_name\` = VALUES(\`full_name\`), \`school\` = VALUES(\`school\`), \`grade\` = VALUES(\`grade\`), \`contact_number\` = VALUES(\`contact_number\`), \`account_status\` = VALUES(\`account_status\`), \`updated_at\` = VALUES(\`updated_at\`);`
    );
    totalRowsExported++;
  }
  lines.push('');
}

// 18. competition_registrations
if (hasTable('competition_registrations')) {
  const rows = db.prepare('SELECT * FROM competition_registrations').all();
  for (const r of rows) {
    lines.push(
      `INSERT INTO \`competition_registrations\` (\`id\`, \`registration_code\`, \`participant_id\`, \`competition_id\`, \`competition_slug\`, \`competition_title\`, \`category\`, \`participation_type\`, \`team_name\`, \`team_members_json\`, \`status\`, \`created_at\`, \`updated_at\`) VALUES (${sqlStr(r.id)}, ${sqlStr(r.registration_code)}, ${sqlStr(r.participant_id)}, ${sqlStr(r.competition_id)}, ${sqlStr(r.competition_slug)}, ${sqlStr(r.competition_title)}, ${sqlStr(r.category)}, ${sqlStr(r.participation_type)}, ${sqlStr(r.team_name || '')}, ${sqlStr(r.team_members_json || '[]')}, ${sqlStr(r.status || 'Confirmed')}, ${sqlStr(r.created_at)}, ${sqlStr(r.updated_at)}) ON DUPLICATE KEY UPDATE \`team_name\` = VALUES(\`team_name\`), \`team_members_json\` = VALUES(\`team_members_json\`), \`status\` = VALUES(\`status\`), \`updated_at\` = VALUES(\`updated_at\`);`
    );
    totalRowsExported++;
  }
  lines.push('');
}

// 19. competition_submissions
if (hasTable('competition_submissions')) {
  const rows = db.prepare('SELECT * FROM competition_submissions').all();
  for (const r of rows) {
    if (r.storage_key) {
      const safeKey = path.basename(String(r.storage_key));
      const srcFile = path.join(SUBMISSIONS_SRC_DIR, safeKey);
      if (fs.existsSync(srcFile)) {
        fs.copyFileSync(srcFile, path.join(EXPORT_UPLOADS_DIR, 'submissions', safeKey));
      }
    }
    lines.push(
      `INSERT INTO \`competition_submissions\` (\`id\`, \`registration_id\`, \`participant_id\`, \`competition_id\`, \`submission_type\`, \`link_url\`, \`file_name\`, \`file_mime\`, \`file_size\`, \`storage_key\`, \`notes\`, \`status\`, \`admin_feedback\`, \`allow_replace\`, \`submitted_at\`, \`updated_at\`) VALUES (${sqlStr(r.id)}, ${sqlStr(r.registration_id)}, ${sqlStr(r.participant_id)}, ${sqlStr(r.competition_id)}, ${sqlStr(r.submission_type)}, ${sqlStr(r.link_url || '')}, ${sqlStr(r.file_name || '')}, ${sqlStr(r.file_mime || '')}, ${sqlNum(r.file_size, 0)}, ${sqlStr(r.storage_key || '')}, ${sqlStr(r.notes || '')}, ${sqlStr(r.status || 'Submitted')}, ${sqlStr(r.admin_feedback || '')}, ${sqlNum(r.allow_replace, 1)}, ${sqlStr(r.submitted_at)}, ${sqlStr(r.updated_at)}) ON DUPLICATE KEY UPDATE \`link_url\` = VALUES(\`link_url\`), \`file_name\` = VALUES(\`file_name\`), \`file_mime\` = VALUES(\`file_mime\`), \`file_size\` = VALUES(\`file_size\`), \`storage_key\` = VALUES(\`storage_key\`), \`notes\` = VALUES(\`notes\`), \`status\` = VALUES(\`status\`), \`admin_feedback\` = VALUES(\`admin_feedback\`), \`allow_replace\` = VALUES(\`allow_replace\`), \`updated_at\` = VALUES(\`updated_at\`);`
    );
    totalRowsExported++;
  }
  lines.push('');
}

// 20. competition_submission_settings
if (hasTable('competition_submission_settings')) {
  const rows = db.prepare('SELECT * FROM competition_submission_settings').all();
  for (const r of rows) {
    lines.push(
      `INSERT INTO \`competition_submission_settings\` (\`competition_id\`, \`submission_open\`, \`submission_deadline_iso\`, \`submission_instructions\`, \`allow_replacement\`, \`updated_at\`) VALUES (${sqlStr(r.competition_id)}, ${sqlNum(r.submission_open, 1)}, ${sqlStr(r.submission_deadline_iso ?? null)}, ${sqlStr(r.submission_instructions || '')}, ${sqlNum(r.allow_replacement, 1)}, ${sqlStr(r.updated_at)}) ON DUPLICATE KEY UPDATE \`submission_open\` = VALUES(\`submission_open\`), \`submission_deadline_iso\` = VALUES(\`submission_deadline_iso\`), \`submission_instructions\` = VALUES(\`submission_instructions\`), \`allow_replacement\` = VALUES(\`allow_replacement\`), \`updated_at\` = VALUES(\`updated_at\`);`
    );
    totalRowsExported++;
  }
  lines.push('');
}

// 21. competition_announcements
if (hasTable('competition_announcements')) {
  const rows = db.prepare('SELECT * FROM competition_announcements').all();
  for (const r of rows) {
    lines.push(
      `INSERT IGNORE INTO \`competition_announcements\` (\`id\`, \`competition_id\`, \`title\`, \`message\`, \`created_by\`, \`created_at\`) VALUES (${sqlStr(r.id)}, ${sqlStr(r.competition_id ?? null)}, ${sqlStr(r.title)}, ${sqlStr(r.message)}, ${sqlStr(r.created_by)}, ${sqlStr(r.created_at)});`
    );
    totalRowsExported++;
  }
  lines.push('');
}

// 22. school_logos
if (hasTable('school_logos')) {
  const rows = db.prepare('SELECT * FROM school_logos').all();
  for (const r of rows) {
    const ext = extFromMime(r.mime_type);
    const safeId = String(r.school_id).replace(/[^a-zA-Z0-9_-]/g, '_');
    const relPath = `school_logos/${safeId}.${ext}`;
    if (r.data) {
      fs.writeFileSync(path.join(EXPORT_UPLOADS_DIR, relPath), Buffer.from(r.data));
    }
    lines.push(
      `INSERT INTO \`school_logos\` (\`school_id\`, \`mime_type\`, \`storage_path\`, \`data\`, \`updated_at\`) VALUES (${sqlStr(r.school_id)}, ${sqlStr(r.mime_type)}, ${sqlStr(relPath)}, ${sqlBlob(r.data)}, ${sqlStr(r.updated_at)}) ON DUPLICATE KEY UPDATE \`mime_type\` = VALUES(\`mime_type\`), \`storage_path\` = VALUES(\`storage_path\`), \`data\` = VALUES(\`data\`), \`updated_at\` = VALUES(\`updated_at\`);`
    );
    totalRowsExported++;
  }
  lines.push('');
}

// 23. sponsors
if (hasTable('sponsors')) {
  const rows = db.prepare('SELECT * FROM sponsors').all();
  for (const r of rows) {
    lines.push(
      `INSERT INTO \`sponsors\` (\`id\`, \`name\`, \`category\`, \`tier\`, \`is_main_sponsor\`, \`logo_type\`, \`logo_symbol\`, \`logo_url\`, \`logo_surface\`, \`website_url\`, \`description\`, \`display_order\`, \`show\`, \`status\`, \`updated_at\`) VALUES (${sqlStr(r.id)}, ${sqlStr(r.name)}, ${sqlStr(r.category)}, ${sqlStr(r.tier || 'partner')}, ${sqlNum(r.is_main_sponsor, 0)}, ${sqlStr(r.logo_type || 'image')}, ${sqlStr(r.logo_symbol || '')}, ${sqlStr(r.logo_url || '')}, ${sqlStr(r.logo_surface || 'dark')}, ${sqlStr(r.website_url || '')}, ${sqlStr(r.description || '')}, ${sqlNum(r.display_order, 0)}, ${sqlNum(r.show, 1)}, ${sqlStr(r.status || 'published')}, ${sqlStr(r.updated_at)}) ON DUPLICATE KEY UPDATE \`name\` = VALUES(\`name\`), \`category\` = VALUES(\`category\`), \`tier\` = VALUES(\`tier\`), \`is_main_sponsor\` = VALUES(\`is_main_sponsor\`), \`logo_type\` = VALUES(\`logo_type\`), \`logo_symbol\` = VALUES(\`logo_symbol\`), \`logo_url\` = VALUES(\`logo_url\`), \`logo_surface\` = VALUES(\`logo_surface\`), \`website_url\` = VALUES(\`website_url\`), \`description\` = VALUES(\`description\`), \`display_order\` = VALUES(\`display_order\`), \`show\` = VALUES(\`show\`), \`status\` = VALUES(\`status\`), \`updated_at\` = VALUES(\`updated_at\`);`
    );
    totalRowsExported++;
  }
  lines.push('');
}

// 24. sponsor_logos
if (hasTable('sponsor_logos')) {
  const rows = db.prepare('SELECT * FROM sponsor_logos').all();
  for (const r of rows) {
    const ext = extFromMime(r.mime_type);
    const safeId = String(r.sponsor_id).replace(/[^a-zA-Z0-9_-]/g, '_');
    const relPath = `sponsor_logos/${safeId}.${ext}`;
    if (r.data) {
      fs.writeFileSync(path.join(EXPORT_UPLOADS_DIR, relPath), Buffer.from(r.data));
    }
    lines.push(
      `INSERT INTO \`sponsor_logos\` (\`id\`, \`sponsor_id\`, \`mime_type\`, \`storage_path\`, \`data\`, \`updated_at\`) VALUES (${sqlStr(r.id)}, ${sqlStr(r.sponsor_id)}, ${sqlStr(r.mime_type)}, ${sqlStr(relPath)}, ${sqlBlob(r.data)}, ${sqlStr(r.updated_at)}) ON DUPLICATE KEY UPDATE \`mime_type\` = VALUES(\`mime_type\`), \`storage_path\` = VALUES(\`storage_path\`), \`data\` = VALUES(\`data\`), \`updated_at\` = VALUES(\`updated_at\`);`
    );
    totalRowsExported++;
  }
  lines.push('');
}

// 25. sponsor_settings
if (hasTable('sponsor_settings')) {
  const rows = db.prepare('SELECT `key`, `value` FROM sponsor_settings').all();
  for (const r of rows) {
    lines.push(
      `INSERT INTO \`sponsor_settings\` (\`key\`, \`value\`) VALUES (${sqlStr(r.key)}, ${sqlStr(r.value)}) ON DUPLICATE KEY UPDATE \`value\` = VALUES(\`value\`);`
    );
    totalRowsExported++;
  }
  lines.push('');
}

lines.push('COMMIT;');
lines.push('SET FOREIGN_KEY_CHECKS = 1;');
lines.push('');

fs.writeFileSync(OUTPUT_SQL_PATH, lines.join('\n'), 'utf8');
console.log(`Exported ${totalRowsExported} rows to ${OUTPUT_SQL_PATH}`);
console.log(`Extracted uploaded assets to ${EXPORT_UPLOADS_DIR}`);
