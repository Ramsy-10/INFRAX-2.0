# INFRAX 2027 — SQLite to MySQL Migration, Backup & Rollback Guide

## 1. Pre-Migration Backup (Critical)
Before modifying or migrating production data:
1. Back up the existing SQLite database and submissions directory:
   ```bash
   cp -a data/ data_backup_$(date +%Y%m%d_%H%M%S)/
   ```
2. Export your target cPanel MySQL database (if any tables already exist) via **cPanel → phpMyAdmin → Export → Quick / SQL** or `mysqldump`:
   ```bash
   mysqldump -u CPANEL_DB_USER -p CPANEL_DB_NAME > backup_before_infrax_migration.sql
   ```

## 2. Export Existing SQLite Data & Uploaded Files
Run the exporter script locally using Node.js (uses built-in `node:sqlite`, zero extra packages):
```bash
node database/migrate_sqlite_to_mysql.mjs
```
This produces:
- `database/seed_from_sqlite.sql` — idempotent MySQL import script wrapped in a transaction (`utf8mb4`).
- `database/exported_uploads/` — extracted image BLOBs (`thumbnails/`, `school_logos/`, `invited_school_logos/`, `sponsor_logos/`) and participant deliverables (`submissions/`).

## 3. Create & Import into cPanel MySQL Database
1. Log into **cPanel → MySQL Databases**:
   - Create a database (e.g., `kegalleb_infrax2027`).
   - Create a dedicated database user with a strong random password.
   - Assign **ALL PRIVILEGES** on that database to the user.
2. Open **cPanel → phpMyAdmin** and select your new database:
   - First, import `database/schema.sql`.
   - Second, import `database/seed_from_sqlite.sql` (generated in Step 2).
3. Copy `database/exported_uploads/*` into your persistent cPanel upload directory:
   - Recommended (outside `public_html`): `/home/CPANEL_USER/infrax-private/storage/uploads/`
   - Preserve the subdirectories (`thumbnails/`, `school_logos/`, `invited_school_logos/`, `sponsor_logos/`, `submissions/`).

## 4. Schema & Constraint Notes
- **Engine & Charset**: Every table uses `InnoDB` with `utf8mb4_unicode_ci` so Sinhala/Unicode characters, emojis, and long URLs store reliably.
- **Unique Google Vote Enforcement**: `votes.voter_uid` uses `NULL` (not empty string `''`) when absent so MySQL's `UNIQUE KEY uniq_votes_voter_uid (voter_uid)` strictly prevents duplicate Google UID votes while permitting non-Google OTP rows if enabled.
- **Media Persistence**: Uploaded images and logos are stored as persistent files in `storage/uploads/...` AND optionally retained in `LONGBLOB` columns for zero-downtime fallback.

## 5. Rollback Procedure
If any issue occurs during cutover:
1. Restore the DNS / Apache document root or previous application snapshot.
2. In cPanel phpMyAdmin, import `backup_before_infrax_migration.sql` (created in Step 1) to restore prior MySQL state.
3. All original files in `data_backup_YYYYMMDD_HHMMSS/` remain untouched on your build machine.
