# InfraX 2027 — Production cPanel Deployment Guide

Target Domain: `https://infrax.kegallebandaranayakans.lk`  
Stack: Static React + Vite Frontend (`dist/`) + Modular PHP 8.1+ API (`api/`) + MySQL/MariaDB (`InnoDB`, `utf8mb4`) + Persistent Local Storage (`infrax-private/storage/`)

---

## 1. Server Requirements (cPanel Shared Hosting)

In cPanel **MultiPHP Manager** and **Select PHP Version**:
1. Select **PHP 8.1, 8.2, or 8.3** for `infrax.kegallebandaranayakans.lk`.
2. Ensure these standard PHP extensions are enabled:
   - `pdo` & `pdo_mysql` (database queries via prepared statements)
   - `curl` (Firebase REST, Gemini AI REST, Resend email API)
   - `openssl` (RS256 Firebase JWT verification, TLS SMTP, HMAC/random bytes)
   - `mbstring` & `json`
   - `fileinfo` (MIME/upload validation)
3. Recommended **PHP INI** values (in cPanel **MultiPHP INI Editor**) to support 25 MB competition uploads:
   - `upload_max_filesize = 32M`
   - `post_max_size = 36M`
   - `memory_limit = 256M`
   - `max_execution_time = 60`
4. Ensure Apache `mod_rewrite`, `mod_headers`, and `mod_setenvif` are active (standard on cPanel/EasyApache 4).

---

## 2. Database Setup & Data Migration

1. Open cPanel **MySQL Databases**:
   - Create a database (e.g., `kegalleb_infrax2027`).
   - Create a MySQL user (e.g., `kegalleb_infrax_user`) with a strong password.
   - Assign **ALL PRIVILEGES** to that user on the database.
2. Open cPanel **phpMyAdmin**, select the new database, go to **Import**, and import in order:
   1. `database/schema.sql` — creates all 25 tables (`InnoDB`, `utf8mb4_unicode_ci`) + `rate_limits`.
   2. `database/seed_from_sqlite.sql` — imports all migrated settings, FAQs, roadmap milestones, contact & committee WhatsApp records, film submissions, invited schools, sponsors, and sponsor logos.
   - *(Optional re-export from updated local SQLite: run `node database/migrate_sqlite_to_mysql.mjs` locally before uploading.)*

See `database/README_MIGRATION.md` for full backup, CLI import, and rollback steps.

---

## 3. Private Configuration & Storage Outside `public_html`

For maximum shared-hosting security, keep secrets and uploads outside `public_html` inside `/home/<YOUR_CPANEL_USER>/infrax-private/`:

1. Create `/home/<YOUR_CPANEL_USER>/infrax-private/` (permission `0750`).
2. Copy `infrax-private/config.example.php` to `/home/<YOUR_CPANEL_USER>/infrax-private/config.php` (permission `0640`) and fill in:
   - `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS`
   - `STORAGE_DIR`: `'/home/<YOUR_CPANEL_USER>/infrax-private/storage'`
   - `VOTING_SESSION_SECRET`: 64 random hex characters (run `openssl rand -hex 32`)
   - `GEMINI_API_KEY` / `ZYRE_API_KEY` (for Zyra AI assistant)
   - `RESEND_API_KEY` + `EMAIL_FROM` **or** `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`
   - `ADMIN_EMAIL` (default `wijnelum@gmail.com`)
   - `ALLOWED_ORIGINS`: `'https://infrax.kegallebandaranayakans.lk,https://www.infrax.kegallebandaranayakans.lk'`
   - `APP_DEBUG`: `false`
3. Create persistent upload folders inside `infrax-private/storage/` (permission `0755`):
   - `/home/<YOUR_CPANEL_USER>/infrax-private/storage/cache`
   - `/home/<YOUR_CPANEL_USER>/infrax-private/storage/uploads/sponsor_logos`
   - `/home/<YOUR_CPANEL_USER>/infrax-private/storage/uploads/school_logos`
   - `/home/<YOUR_CPANEL_USER>/infrax-private/storage/uploads/voting_thumbnails`
   - `/home/<YOUR_CPANEL_USER>/infrax-private/storage/uploads/invited_school_logos`
   - `/home/<YOUR_CPANEL_USER>/infrax-private/storage/uploads/submissions`
4. Copy migrated sponsor logos from `database/exported_uploads/sponsor_logos/` (`sponsor-dialog.svg`, `sponsor-nibm.svg`) into `/home/<YOUR_CPANEL_USER>/infrax-private/storage/uploads/sponsor_logos/`. *(The MySQL `sponsor_logos.data` LONGBLOB column also acts as an automatic fallback if a file is missing.)*

---

## 4. Build & Upload Public Web Files (`public_html`)

1. Locally run:
   ```bash
   npm install
   npm run lint
   npm run build
   ```
   This compiles the React frontend into `dist/` (including `dist/.htaccess`, `dist/index.html`, `dist/assets/`, `dist/src/assets/`, `dist/favicon.*`).

2. Upload the following to your domain's document root (e.g., `/home/<YOUR_CPANEL_USER>/public_html/` or subdomain folder for `infrax.kegallebandaranayakans.lk`):
   - Everything **inside** `dist/` -> document root (`index.html`, `.htaccess`, `assets/`, `src/`, `favicon.ico`, `favicon.svg`)
   - The `api/` folder -> `<document_root>/api/` (including `api/.htaccess`, `api/index.php`, `api/includes/`, `api/modules/`, `api/config/`)
   - Copy `firebase-applet-config.json` to `/home/<YOUR_CPANEL_USER>/infrax-private/firebase-applet-config.json` (or `api/config/firebase-applet-config.json`).

> **Important:** Make sure hidden dotfiles (`.htaccess`) are visible and uploaded in cPanel File Manager (**Settings -> Show Hidden Files**) so `public_html/.htaccess` and `public_html/api/.htaccess` are active.  
> Do **not** upload `server/`, `node_modules/`, `.env`, or `.sqlite` files to `public_html`.

### Resulting cPanel Folder Layout

```text
/home/<USER>/
├── infrax-private/
│   ├── config.php                  # Production DB, API keys, SMTP/Resend secrets
│   ├── firebase-applet-config.json
│   └── storage/
│       ├── cache/                  # Cached Google X.509 Firebase public keys
│       └── uploads/                # Persistent logos, thumbnails & participant files
└── public_html/                    # Document root for infrax.kegallebandaranayakans.lk
    ├── .htaccess                   # HTTPS force, Authorization forward, /api/* -> PHP, SPA fallback
    ├── index.html
    ├── favicon.ico
    ├── favicon.svg
    ├── assets/                     # Vite JS/CSS bundles
    ├── src/assets/                 # Unbundled static visual assets
    └── api/
        ├── .htaccess               # Blocks direct config/includes/modules access
        ├── index.php               # Unified PHP API front controller
        ├── config/config.example.php
        ├── includes/               # Config, Database, Response, Security, FirebaseAuth, Mailer
        └── modules/                # 9 domain PHP modules
```

---

## 5. Firebase & Domain Configuration

1. In **Firebase Console -> Authentication -> Settings -> Authorized domains**, verify that:
   - `infrax.kegallebandaranayakans.lk`
   - `www.infrax.kegallebandaranayakans.lk`
   are both added so Admin Sign-In and Short Film Google Sign-In popups/redirects succeed.
2. Enable cPanel **AutoSSL / Let's Encrypt** so `https://infrax.kegallebandaranayakans.lk` serves a valid TLS certificate.

---

## 6. Post-Deployment Verification Checklist

Run these checks directly against `https://infrax.kegallebandaranayakans.lk`:

1. **API Health**: `GET /api/health` returns `{"ok":true,"service":"infrax-php-api"}` (`HTTP 200`).
2. **Database & Public Reads**:
   - Homepage loads Partners & Sponsor logos (`/api/sponsors` & `/api/sponsors/sponsor-dialog/logo`), Event Guide (`/api/roadmap`), FAQ (`/api/faqs`), and Contact WhatsApp buttons (`/api/contact/config`).
   - Direct React SPA refresh on `/competitions/short-film`, `/vote`, `/timeline`, `/admin` loads `200` without Apache 404.
3. **Authorization Header Forwarding**:
   - Sign into `/admin` using Firebase Admin Auth -> Overview, Sponsors, Roadmap, FAQ, Contact, Participants, and Voting tabs all load without `401 Unauthorized`.
4. **File Persistence**:
   - Upload a sponsor logo or school logo in Admin -> confirm `/api/sponsors/.../logo` renders after hard refresh and the file exists in `infrax-private/storage/uploads/`.
   - Test competition registration + 25 MB-capped file upload lookup + signed admin/participant download.
5. **Voting & Reset Safety**:
   - Test Google Sign-In status check (`/api/voting/google-status`) and `/vote`.
6. **Transactional Email & Zyra AI**:
   - Test Registration / FRAMEFORWARD confirmation email (`Resend` or `cPanel SMTP`).
   - Test Zyra AI Chat (`POST /api/chat`) and confirm MySQL rate-limiting entries populate in `rate_limits`.
7. **Security Lockdown**:
   - Verify direct requests to `/api/includes/Config.php`, `/api/modules/VotingModule.php`, `/.env`, or `/infrax-private/config.php` return `403 Forbidden` or `404`.
