# InfraX 2027 — Master cPanel Migration Handover & System Audit

_Document Version: 4.0 — Complete Firestore-to-PHP/MySQL Migration & Production cPanel Handover_  
_Generated Date: December 16, 2026_  
_Target Production Domain: `https://infrax.kegallebandaranayakans.lk`_  
_Organization: Bandaranayaka Maha Vidyalaya ICT Club (BCIS) — Kegalle, Sri Lanka_

---

## 1. Executive Summary & Architecture Overview

The InfraX 2027 system has undergone a major production migration from a Node.js/Express server and Firestore-backed database towards a **standard cPanel shared-hosting architecture** (Apache + PHP 8.1+ PDO + MySQL / MariaDB + React/Vite SPA).

### Production Architecture
- **Frontend**: React 19 + TypeScript + Vite SPA, compiled to static assets (`dist/`). Served directly by Apache.
- **Backend API**: Modular PHP 8.1+ front controller (`api/index.php`) and 13 domain modules (`api/modules/*.php`). No Node.js runtime or long-running daemon required on production.
- **Database**: Single source of truth is MySQL 8.0+ / MariaDB 10.4+ (`InnoDB`, `utf8mb4_unicode_ci`) defined in `database/schema.sql` (25 tables) with prepared statements via PHP PDO.
- **Authentication**: Firebase Authentication is retained **solely** for admin identity and Google Sign-In voter tokens. Tokens are validated server-side by PHP using Google's public RS256 X.509 certificates (`api/includes/FirebaseAuth.php`).
- **File Storage**: cPanel persistent file storage (`storage/uploads/` or outside webroot at `infrax-private/storage/uploads/`) with `LONGBLOB` database resilience fallback.
- **Email Dispatch**: Native PHP mailer (`api/includes/Mailer.php`) supporting direct HTTP API (Resend) or SMTP with TLS (`PHPMailer`-compatible configuration).

---

## 2. Status Scorecard

| Module / Area | Status | Source of Truth | Notes & Evidence |
| :--- | :--- | :--- | :--- |
| **Phase 1: Registration Core** | **COMPLETE** | MySQL | `POST /api/participant/register` creates registrations, participants, and locks. |
| **Phase 1: Participant Management** | **COMPLETE** | MySQL | Admin view, update, delete, batch-delete, resequence, and reset in `ParticipantModule.php`. |
| **Phase 1: Participants Sheet** | **COMPLETE** | MySQL | `AdminParticipantsSheetPanel.tsx` fetches MySQL records and exports CSV client-side. |
| **Phase 1: Email Confirmation** | **COMPLETE** | MySQL | Tracked in `registration_email_status`; retry supported via `/retry-email`. |
| **Phase 2: Competitions** | **COMPLETE** | MySQL | CRUD in `SiteContentModule.php`; read via `/api/competitions`. |
| **Phase 2: Site Content & Venue** | **COMPLETE** | MySQL | `site_content` table; updated via `POST /api/admin/site-content`. |
| **Phase 2: Countdown Timer** | **COMPLETE** | MySQL | Preserves SLST event date & display string in `site_content`. |
| **Phase 2: School Directory** | **COMPLETE** | MySQL | `schools` table; full CRUD in `SchoolDirectoryModule.php`. |
| **Phase 2: Guidelines Documents (PDF)** | **COMPLETE** | MySQL / Storage | `documents` table with `description`, `scope`, `competition_id`, `chunk_count`; upload, `PATCH` metadata update, download, delete in `DocumentModule.php`. |
| **Phase 2: Frameforward Photography** | **COMPLETE** | MySQL / Storage | Full `FrameforwardModule.php` (`config`, Drive URL + optional email submissions, `FF-2027-XXXX` sequential counters, workshops, participations/attendance, reviews, resequence, reset, media, CSV exports). |
| **Phase 2: FAQ Knowledge Base** | **COMPLETE** | MySQL | `faqs` table; CRUD in `FaqModule.php`. |
| **Phase 2: AI Guide (Zyra)** | **COMPLETE** | MySQL / Gemini | `chatbot_settings` table; `/api/chat` proxies Gemini with rate limits. |
| **Phase 2: Event Roadmap / Milestones** | **COMPLETE** | MySQL | `timeline_milestones` table; CRUD in `RoadmapModule.php`. |
| **Phase 2: Contact & Committee WhatsApp** | **COMPLETE** | MySQL | `contactApi.ts` reads/writes directly via `/api/contact/config` & `PUT /api/admin/contact` with `ContactModule.php`. |
| **Phase 2: Sponsor Management** | **COMPLETE** | MySQL / Storage | `sponsorApi.ts` reads/writes exclusively via `/api/sponsors` & `/api/admin/sponsors*` (`SponsorModule.php`); SVG seed fallback & orphan cleanup fixed. |
| **Phase 2: School Logos** | **COMPLETE** | MySQL / Storage | `schoolLogoUpload.ts` uploads/deletes via `/api/admin/schools/{id}/logo`; `SchoolDirectoryModule.php` joins `school_logos` to prevent 404 crest URLs. |
| **People's Choice Public Voting** | **COMPLETE** | MySQL | `VotingPage.tsx`, `votingApi.ts`, `votingFirestore.ts`, and `AdminVotingPanel.tsx` use MySQL/PHP (`VotingModule.php`) as single source of truth; Firebase Auth retained only for Google ID token verification. |
| **Admin Permissions & Whitelist** | **COMPLETE** | MySQL | `AdminRoute.tsx` calls `GET /api/admin/session`; `AdminDashboardPage.tsx` uses `/api/admin/admins`; `FirebaseAuth::requireAdmin()` enforces MySQL `admins` table with `email_verified`. |
| **cPanel Routing & .htaccess** | **COMPLETE** | Apache | `public/.htaccess` and `api/.htaccess` configured with SPA & Authorization rules. |
| **Build & Typecheck Pipeline** | **COMPLETE** | Local | `npm run lint` (`tsc --noEmit`, 0 errors) and `npm run build` (`vite build`, exit 0) verified in this session. |

---

## 3. Database Schema Reference (`database/schema.sql`)

All 25 tables are defined in `database/schema.sql` (`InnoDB`, `utf8mb4_unicode_ci`):

1. `server_meta`: Key-value configuration and secrets.
2. `voting_settings`: People's Choice schedule, theme, eligibility mode, and manual pause.
3. `film_submissions`: Short film entries, YouTube URLs, thumbnail references, and judges' scores.
4. `submission_thumbnails`: Persistent image BLOB and file path storage for short films.
5. `invited_schools`: Voting-eligible schools and invitation codes.
6. `invited_school_logos`: Image BLOBs and file paths for invited schools.
7. `voting_audit_logs`: Administrative actions ledger with actor email and timestamp.
8. `approved_voters`: Pre-approved student voter whitelist with SHA-256 hashed emails.
9. `otp_challenges`: One-Time-Password verification challenges with bcrypt/SHA-256 hashes.
10. `voter_sessions`: Issued voter sessions with expiry and vote status tracking.
11. `votes`: Official public ballots with unique `email_hash` and `voter_uid` constraints.
12. `chatbot_settings`: Zyra AI assistant prompt, welcome message, and rate limits.
13. `timeline_milestones`: Event schedule, milestones, dates, and actions.
14. `faq_entries`: Categorized knowledge base entries for search and Zyra context.
15. `contact_settings`: Official channels, addresses, and social links.
16. `committee_members`: Student leaders, designations, display order, and WhatsApp numbers.
17. `registrations`: Main competition registrations with registration codes (e.g., `GD 1`, `SF 1`).
18. `participants`: Individual student participants and team members linked to registrations.
19. `registration_locks`: Enforces 1-team-per-school and email uniqueness per competition.
20. `registration_counters`: Atomic sequential counters for registration codes per competition.
21. `registration_email_status`: Confirmation email delivery attempts, status, and error logs.
22. `competition_submission_settings`: Deadlines, guidelines, and submission portal status.
23. `competition_announcements`: Official competition-specific updates.
24. `school_logos`: Directory school crests/logos with MIME type and storage paths.
25. `sponsors`: Official sponsors, tiers, partner links, and display order.
26. `sponsor_logos`: Persistent BLOBs and paths for sponsor logos.
27. `sponsor_settings`: Sponsor section visibility and headings.
28. `rate_limits`: IP/subnet rate-limiting bucket storage for PHP requests.
29. `schools`: Central school directory with host-school designation and normalized names.
30. `competitions`: Competition catalog with rules, eligibility, and guidelines links.
31. `site_content`: Live event date, venue, banner announcements, and timeline milestones JSON.
32. `admins`: Administrator whitelist (Firebase UID and verified email).
33. `documents`: Uploaded guideline PDF documents with file size and metadata.
34. `frameforward_config`: Frameforward photography exhibition settings.
35. `frameforward_submissions`: Student photo exhibition submissions with images.

---

## 4. PHP API Modules Reference (`api/modules/`)

All endpoints are dispatched through `api/index.php`:

### 1. `ParticipantModule.php`
- `POST /api/participant/register`: Atomic registration submission with lock verification and counter increments.
- `GET /api/participant/availability`: Checks slot/email availability before submission.
- `GET /api/admin/registrations`: Lists registrations with search, filter, and pagination.
- `PATCH /api/admin/registrations/{id}`: Updates registration status (`Approved`, `Pending`, etc.).
- `DELETE /api/admin/registrations/{id}`: Safely removes registration and releases locks.
- `POST /api/admin/registrations/batch-delete`: Deletes selected registrations.
- `POST /api/admin/registrations/resequence`: Re-indexes sequential codes cleanly.
- `POST /api/admin/registrations/reset`: Wipes registrations and resets counters with password confirmation.
- `GET /api/admin/participant/overview`: Returns aggregate counts across all competitions.

### 2. `SiteContentModule.php`
- `GET /api/site-content`: Public website content (event date, venue, announcement).
- `POST /api/admin/site-content`: Admin update of site content.
- `GET /api/competitions`: Public list of all competition specifications and rules.
- `POST /api/admin/competitions`: Admin create or update competition.
- `GET /api/admin/session`: Verifies Firebase ID token and MySQL admin allowlist authorization (`{ uid, email, isBootstrapOwner }`).
- `GET /api/admin/admins`: Admin whitelist retrieval (`{ uid, email, createdAt }` rows from MySQL `admins`).
- `POST /api/admin/admins`: Adds verified administrator UID and validated email to MySQL allowlist.
- `DELETE /api/admin/admins/{uid}`: Removes administrator UID from MySQL allowlist (protects bootstrap owner and self-removal).

### 3. `SchoolDirectoryModule.php`
- `GET /api/schools`: Active schools for registration dropdowns.
- `GET /api/admin/schools`: Full school directory for admin panel.
- `POST /api/admin/schools`: Adds a new school.
- `PUT /api/admin/schools/{id}`: Edits a school.
- `DELETE /api/admin/schools/{id}`: Deletes an unlinked school.
- `POST /api/admin/schools/seed`: Seeds baseline schools if directory is empty.

### 4. `DocumentModule.php`
- `GET /api/documents`: Public guideline document metadata (`fileName`, `description`, `scope`, `competitionId`, `fileSize`, `chunkCount`).
- `GET /api/documents/{id}/download`: Streams stored PDF to browser with disposition headers.
- `GET /api/admin/documents`: Admin list of all stored PDFs.
- `POST /api/admin/documents`: Uploads base64-encoded PDF and metadata to MySQL/storage.
- `PATCH /api/admin/documents/{id}` (and `PUT`): Updates document title, description, scope, and linked competition.
- `DELETE /api/admin/documents/{id}`: Permanently deletes PDF document.

### 5. `FrameforwardModule.php`
- `GET /api/frameforward/config` & `POST /api/admin/frameforward/config`: Full photography initiative settings.
- `GET /api/frameforward/workshops`, `GET/POST /api/admin/frameforward/workshops`, `DELETE /api/admin/frameforward/workshops/{id}`, `POST /api/admin/frameforward/seed`: Workshop management and default seeding.
- `GET/POST /api/frameforward/submissions`: Public Drive URL / optional email submission with atomic `FF-2027-XXXX` counters and confirmation emails.
- `GET /api/admin/frameforward/submissions`, `PATCH /api/admin/frameforward/submissions/{id}`, `DELETE /api/admin/frameforward/submissions/{id}`: Submission listing, review notes/status, and deletion.
- `GET /api/admin/frameforward/counter`, `POST /api/admin/frameforward/resequence`, `POST /api/admin/frameforward/reset`: Reference ID counter management.
- `GET /api/admin/frameforward/participations`, `POST /api/admin/frameforward/participations/assign`, `PATCH/DELETE /api/admin/frameforward/participations/{id}`: Workshop roster assignment and attendance tracking.
- `POST /api/admin/frameforward/media`, `GET /api/frameforward/media/{id}`, `GET /api/frameforward/submissions/{id}/image`: Cover, workshop, and submission image storage and streaming.
- `GET /api/admin/frameforward/export`: Authenticated CSV exports (`submissions`, `selected`, `workshop-participants`, `workshop-attendance`).

### 6. `VotingModule.php`
- `GET /api/voting/public-state`: Public voting status, schedule, short films, and eligible schools directly from MySQL.
- `POST /api/voting/google-status` & `POST /api/voting/google-preflight`: Validates Google Sign-In voter Firebase ID token, window, school eligibility, and MySQL vote lock.
- `POST /api/voting/cast`: Casts official Google-verified People's Choice ballot atomically into MySQL `votes`.
- `POST /api/voting/preflight`, `POST /api/voting/otp/request`, `POST /api/voting/otp/verify`, `POST /api/voting/vote`: Email/OTP voter flow against MySQL `approved_voters`, `otp_challenges`, `voter_sessions`, and `votes`.
- `GET /api/admin/voting/overview`, `GET /api/admin/voting/export-csv`: Admin results, turnout, audit logs, and CSV export from MySQL.
- `POST /api/admin/voting/submissions`, `DELETE /api/admin/voting/submissions/{id}`, `POST /api/admin/voting/submissions/{id}/thumbnail`, `GET /api/voting/submissions/{id}/thumbnail`: Short film CRUD and persistent thumbnail storage.
- `POST /api/admin/voting/schools/{schoolId}/logo`, `DELETE /api/admin/voting/schools/{schoolId}/logo`, `GET /api/voting/schools/{schoolId}/logo`: Invited school crest storage and streaming (PNG/JPG/WEBP/SVG).
- `POST /api/admin/voting/reset-votes`: Clears votes, sessions, and OTP challenges in MySQL (requires fresh re-authentication).
- `POST /api/admin/voting/reset-all`: Complete voting reset in MySQL requiring fresh re-authentication.

### 7. `RoadmapModule.php`
- `GET /api/roadmap`: Public event milestones.
- `GET /api/admin/roadmap`: Admin milestone management.
- `POST /api/admin/roadmap`: Create milestone.
- `PUT /api/admin/roadmap/{id}`: Update milestone.
- `DELETE /api/admin/roadmap/{id}`: Delete milestone.

### 8. `FaqModule.php`
- `GET /api/faqs`: Public FAQ list.
- `GET /api/admin/faqs`: Admin FAQ management.
- `POST /api/admin/faqs`: Create FAQ.
- `PUT /api/admin/faqs/{id}`: Update FAQ.
- `DELETE /api/admin/faqs/{id}`: Delete FAQ.

### 9. `AiChatModule.php`
- `GET /api/chatbot/config`: Public chatbot welcome & suggestions.
- `POST /api/chat`: AI chat proxy to Gemini REST API with domain context.
- `GET /api/admin/chatbot`: Admin telemetry and prompt settings.
- `PUT /api/admin/chatbot`: Admin update of chatbot configuration.

### 10. `ContactModule.php`
- `GET /api/contact/config`: Public official channels and committee members.
- `GET /api/admin/contact`: Admin contact settings.
- `PUT /api/admin/contact`: Admin update of contact channels and committee WhatsApp numbers.

### 11. `SponsorModule.php`
- `GET /api/sponsors`: Public sponsors, main sponsor, and section visibility settings from MySQL (with SVG seed fallback if DB is empty).
- `GET /api/sponsors/{id}/logo`: Streams stored sponsor logo image with caching headers.
- `GET /api/admin/sponsors`: Admin sponsor list and settings.
- `PUT /api/admin/sponsors/settings`: Updates section heading/subtitle (preserves empty subtitle `""`) and visibility.
- `POST /api/admin/sponsors`: Create or update sponsor (cleans up orphaned logo assets if URL is cleared).
- `POST /api/admin/sponsors/main`, `POST /api/admin/sponsors/reorder`, `POST /api/admin/sponsors/reset`: Designates main sponsor, reorders tiers, or resets baseline sponsors.
- `POST /api/admin/sponsors/{id}/logo`: Uploads base64 sponsor logo to persistent storage / MySQL `sponsor_logos`.
- `DELETE /api/admin/sponsors/{id}`: Deletes sponsor and associated logo files.

### 12. `SchoolLogoModule.php`
- `GET /api/schools/{id}/logo`: Serves school crest image with caching headers.
- `POST /api/admin/schools/{id}/logo`: Uploads school crest to storage/MySQL.
- `DELETE /api/admin/schools/{id}/logo`: Removes school crest.

### 13. `EmailModule.php`
- `POST /api/admin/registrations/{id}/retry-email`: Retries sending registration confirmation email.

---

## 5. Firestore Decoupling Audit & Firebase Auth Scope

All active frontend application-data paths now use **MySQL via PHP PDO** as their single source of truth. **Zero active runtime Firestore reads or writes remain in React.**

### Verified Decoupled Modules
1. **People's Choice Voting (`VotingPage.tsx`, `votingApi.ts`, `votingFirestore.ts`, `AdminVotingPanel.tsx`, `VotingModule.php`)**: Public state, eligibility/preflight checks, Google Sign-In ballots, thumbnails, school crests, vote reset, and admin overview operate solely via `/api/voting/*` and `/api/admin/voting/*`.
2. **Contact & Committee Settings (`contactApi.ts`, `ContactModule.php`)**: Reads from `/api/contact/config` and saves via `PUT /api/admin/contact`.
3. **Sponsor Management (`sponsorApi.ts`, `SponsorLogo.tsx`, `AdminSponsorsPanel.tsx`, `SponsorModule.php`)**: All CRUD, ordering, main-sponsor selection, settings, and logo uploads run via `/api/sponsors*` and `/api/admin/sponsors*`.
4. **School Directory & Logos (`schoolLogoUpload.ts`, `schoolDirectoryFirestore.ts`, `SchoolLogo.tsx`, `AdminSchoolDirectoryPanel.tsx`, `SchoolLogoModule.php`, `SchoolDirectoryModule.php`)**: Crests upload/delete via `/api/admin/schools/{id}/logo` and join cleanly against `school_logos`.
5. **Admin Authorization & Whitelist (`AdminRoute.tsx`, `AdminDashboardPage.tsx`, `adminFirestore.ts`, `FirebaseAuth.php`, `SiteContentModule.php`)**: Protected admin routes verify sessions via `GET /api/admin/session` and manage allowlisted administrators via `/api/admin/admins`. Startup `testConnection()` ping in `src/lib/firebase.ts` was also removed.

### Remaining Firebase / Legacy Artifacts
- **Firebase Authentication (`firebase/auth`)**: Actively used **only** for Admin Google Sign-In (`AdminRoute.tsx`, `AdminDashboardPage.tsx`, `AdminVotingPanel.tsx`) and People's Choice Google Sign-In voter identity (`VotingPage.tsx`, `votingFirestore.ts`). PHP validates Firebase ID tokens server-side (`FirebaseAuth.php`).
- **One-Time Admin Legacy Fallback (`api/includes/FirebaseAuth.php`)**: `requireAdmin()` checks bootstrap owner and MySQL `admins` first; only if a valid verified Firebase user is not yet in MySQL does it perform a one-time read of Firestore `admins/{uid}` and auto-import that row into MySQL so existing admins are not locked out on first deploy.
- **Unused Legacy Frontend Files (`src/lib/registrationFirestore.ts`, `src/lib/votingCloudFirestore.ts`, `src/lib/firebase.ts`)**: `registrationFirestore.ts` and `votingCloudFirestore.ts` have **zero imports** anywhere in `src/` (verified via `grep`), and `firebase.ts` exports `db` only so those unused legacy files continue to pass `tsc --noEmit` until deleted post-launch.
- **Unused Legacy PHP Helpers (`api/modules/VotingModule.php`, `api/includes/FirebaseAuth.php`)**: Legacy Firestore voting sync helper methods (`ensureHydratedFromFirestore`, `fetchVotingSnapshotFromFirestore`, etc.) are no longer invoked by any endpoint.

---

## 6. Observed Build and Environment Validation Results

Only checks executed in this environment are listed below:

| Test / Check | Command / Tool | Observed Result | Notes |
| :--- | :--- | :--- | :--- |
| **TypeScript Typecheck** | `lint_applet` (`npm run lint` / `tsc --noEmit`) | **PASS (0 errors)** | Executed after all code migrations; all TS interfaces and imports resolved cleanly. |
| **Vite Production Build** | `compile_applet` (`npm run build`) | **PASS (Compiled)** | Executed after all code migrations; production SPA bundle built cleanly. |
| **Firestore Dependency Audit** | `grep -rnIE 'firebase/firestore\|votingCloudFirestore' src/` | **PASS (0 active callers)** | Only unused legacy files (`registrationFirestore.ts`, `votingCloudFirestore.ts`, and `firebase.ts`) reference `firebase/firestore`. |
| **PHP Runtime / Lint** | `which php` | **NOT INSTALLED** | `php` CLI binary is not installed in the container, so `php -l` and live PHP/MySQL HTTP execution must be run directly on cPanel/staging. |

---

## 7. cPanel Deployment Instructions

Follow these exact steps to deploy to cPanel:

### Step 1: Prepare Database
1. In cPanel **MySQL Databases**, create a database (e.g. `kegalleb_infrax2027`) and user with full privileges.
2. In cPanel **phpMyAdmin**, import in order (existing databases can apply `002` + `003` non-destructively):
   - `database/schema.sql` (or for existing databases: `database/migrations/002_phase2_admin_upgrade.sql` then `database/migrations/003_phase2_fixes_and_frameforward.sql`)
   - `database/seed_from_sqlite.sql` (initial seed on fresh install)
   - *(Optional)* If live Firestore registrations exist, run:
     ```bash
     node database/migrate_firestore_registrations_to_mysql.mjs --input path/to/firestore_export.json
     ```
     and import `database/seed_registrations_from_firestore.sql`.

### Step 2: Configure Environment
1. Create `/home/<USER>/infrax-private/config.php` from `infrax-private/config.example.php`.
2. Set database credentials, `STORAGE_DIR = '/home/<USER>/infrax-private/storage'`, and SMTP/Resend API keys.
3. Ensure directory permissions:
   - `infrax-private/`: `0750`
   - `infrax-private/config.php`: `0640`
   - `infrax-private/storage/`: `0755`

### Step 3: Deploy Files
1. Locally build production files:
   ```bash
   npm run lint && npm run build
   ```
2. Upload the **contents** of `dist/` to `public_html/`:
   - `index.html`
   - `.htaccess` *(make sure hidden files are enabled in cPanel)*
   - `assets/`
   - `favicon.ico`, `favicon.svg`
3. Upload the `api/` folder to `public_html/api/` (including `api/.htaccess`).

---

## 8. Post-Deployment Verification Checklist (Run on cPanel)

All 5 code-level Firestore decoupling tasks are **complete**. Once deployed to cPanel with PHP 8.1+ and MySQL configured, run live verification across:

1. **Health & Public Endpoints**: Confirm `/api/health`, `/api/sponsors`, `/api/schools`, `/api/voting/public-state`, `/api/contact/config`, `/api/site-content`, `/api/documents`, and `/api/frameforward/config` return HTTP 200 JSON.
2. **Admin Login & Session**: Sign in at `/admin` and verify `GET /api/admin/session` and `GET /api/admin/admins` succeed with `Bearer` token authorization.
3. **Image Uploads & Streaming**: Upload a school crest (`POST /api/admin/schools/{id}/logo`), sponsor logo (`POST /api/admin/sponsors/{id}/logo`), and film thumbnail (`POST /api/admin/voting/submissions/{id}/thumbnail`) and confirm they render without 404 errors.
4. **End-to-End People's Choice Vote**: Cast a test Google Sign-In ballot via `POST /api/voting/cast`, verify duplicate lock in MySQL `votes`, and test `POST /api/admin/voting/reset-votes`.
5. **Cleanup (Optional Post-Launch)**: Once historical Firebase data is confirmed imported into MySQL, remove unused legacy files (`src/lib/registrationFirestore.ts`, `src/lib/votingCloudFirestore.ts`) if desired.
