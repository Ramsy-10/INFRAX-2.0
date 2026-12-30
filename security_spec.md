# InfraX 2027 Security Specification (Voting Cloud Sync Addition)

## 1. Data Invariants
1. `voting_config/settings` is a singleton document (`docId == 'settings'`), readable publicly (`get` only, no `list`), writable only by verified admins (`isAdmin()`), with strict schema validation, hex color regex checks, and `updatedAt == request.time`.
2. `voting_films/{filmId}` stores only public showcase metadata (`id`, `schoolName`, `schoolLogoUrl`, `title`, `description`, `thumbnailUrl`, `videoUrl`, `enabled`, `displayOrder`, timestamps, `updatedBy`). Public `get` and `list` queries are strictly filtered by `resource.data.enabled == true || isAdmin()`, preventing disabled drafts from leaking publicly.
3. `voting_film_scores/{filmId}` isolates unpublished official judges' scores (`0..100`) from public reads (`allow get, list: if isAdmin()`) and verifies relational existence of the parent film on create (`existsAfter(.../voting_films/$(filmId))`).
4. `voting_schools/{schoolId}` exposes only eligible school names and safe logo URLs (`resource.data.isEligible == true || isAdmin()`); secret invitation codes are never stored in `voting_schools`.
5. `voting_media/{assetId}` allows direct `get` by valid asset ID, explicitly disables `list` (`allow list: if false`) to prevent asset scraping, restricts MIME types to `image/jpeg | image/png | image/webp | image/svg+xml`, caps payload size at `<= 750,000` chars, and restricts writes to verified admins.
6. All URL fields in voting records (`schoolLogoUrl`, `thumbnailUrl`, `videoUrl`, `logoUrl`) reject `javascript:` / `vbscript:` / arbitrary `data:` schemes via explicit regex allowlists.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. **Unauthenticated `voting_config/settings` mutation**: Writing `isOpen: true` without `request.auth` -> Denied by `isAdmin()`.
2. **Shadow field on `voting_config/settings`**: Adding `ghostFlag: true` alongside valid fields -> Denied by `hasOnly(...)`.
3. **Unverified email admin spoof**: Signing in with `wijnelum@gmail.com` where `email_verified: false` -> Denied by `isBootstrappedAdmin()` / `isAdmin()`.
4. **Public read of `voting_film_scores`**: Voter requesting `get` or `list` on `voting_film_scores` -> Denied (`isAdmin()` required).
5. **Public read of disabled `voting_films` draft**: Voter running `get` or `list` without `enabled == true` -> Denied (`resource.data.enabled == true || isAdmin()`).
6. **Public `list` on `voting_media`**: Scraping all uploaded logos/thumbnails -> Denied (`allow list: if false`).
7. **Script/XSS URL injection in `VotingFilm.videoUrl`**: Admin payload with `videoUrl: "javascript:alert(1)"` -> Denied by `isSafeRuleMediaUrl()`.
8. **Oversized `VotingMedia.dataUrl` (> 750 KB)**: Denial-of-wallet oversized blob write -> Denied by `data.dataUrl.size() <= 750000`.
9. **Spoofed `updatedBy` UID**: Admin A writing `updatedBy: "otherAdminUid"` -> Denied (`data.updatedBy == request.auth.uid`).
10. **Forged client timestamp**: Admin writing `updatedAt: Timestamp.fromMillis(0)` -> Denied (`incoming().updatedAt == request.time`).
11. **Out-of-range `judgesScore`**: Admin setting `judgesScore: 150` or `-5` -> Denied (`>= 0 && <= 100`).
12. **Immutable `createdAt` overwrite on `voting_films` update**: Updating `createdAt` on an existing film -> Denied (`incoming().createdAt == existing().createdAt` + `affectedKeys().hasOnly(...)`).

---

# InfraX 2027 — FRAMEFORWARD Security Specification

## 1. Data Invariants
1. `frameforward_config/main` is a singleton configuration document (`docId == 'main'`), publicly readable (`get` only, no `list`) for live navigation/visibility/deadline rendering, and writable only by verified admins (`isAdmin()`) with `updatedAt == request.time`.
2. `frameforward_counters/2027` stores zero PII (`year`, `lastSequence`, `lastSubmissionId`, `lastReferenceCode`, `updatedAt`). Public creation/update is permitted only atomically inside the same batch/transaction as a new `frameforward_submissions/{submissionId}` write (`existsAfter`), enforcing strictly sequential monotonic IDs (`lastSequence == 1` on create, `lastSequence == existing().lastSequence + 1` on update), while only verified admins (`isAdmin()`) may reset/delete or re-sequence the counter.
3. `frameforward_submissions/{submissionId}` isolates student PII (full name, contact number, email, Drive link) and internal committee reviewer notes (`allow get, list: if isAdmin()`). Public `create` strictly enforces `status == 'Received'`, `grade is int && grade >= 8 && grade <= 13`, `confirmedOriginal == true`, `confirmedPermission == true`, `schoolName == 'Bandaranayaka Maha Vidyalaya – Kegalle'`, valid `drive.google.com` folder URL pattern, zero reviewer fields (`!('reviewerNotes' in incoming())`), `submittedAt == request.time`, atomic counter coupling via `getAfter`, and live programme visibility/open checks when `frameforward_config/main` exists.
4. `frameforward_workshops/{workshopId}` blocks `Archived` workshops from public reads (`resource.data.status != 'Archived' || isAdmin()`), while all mutations require `isAdmin()`.
5. `frameforward_participations/{participationId}` stores student contacts, workshop assignments, and attendance statuses, and is strictly restricted to `isAdmin()` for all reads and writes with relational `exists()` checks on both `workshopId` and `submissionId` and `grade is int && grade >= 8 && grade <= 13`.
6. `frameforward_media/{assetId}` isolates uploaded cover/workshop assets (`allow get` by exact ID, `allow list: if false`, `isAdmin()` for writes, base64 image MIME & size checks).

## 2. Adversarial Payloads Blocked
1. Public `get` or `list` on `frameforward_submissions` or `frameforward_participations` -> `PERMISSION_DENIED`.
2. Public submission setting `status: "Selected"` or injecting `reviewerNotes` / `reviewedBy` -> `PERMISSION_DENIED`.
3. Public submission when `frameforward_config/main` has `visibility == 'hidden'` or `submissionStatus == 'closed'` -> `PERMISSION_DENIED`.
4. Public submission forging a `referenceCode` not atomically linked in `frameforward_counters/2027` -> `PERMISSION_DENIED`.
5. Public submission supplying `javascript:alert(1)` or non-Google Drive URL -> `PERMISSION_DENIED`.
6. Public read/list of an `Archived` workshop -> `PERMISSION_DENIED`.
7. Public submission or workshop participation record with out-of-range `grade` (e.g., `grade: 5` or `grade: 14`) -> `PERMISSION_DENIED`.

---

# InfraX 2027 — Sponsors & Persistent Logo Media Security Specification

## 1. Data Invariants
1. `sponsor_config/settings` is a singleton configuration document (`docId == 'settings'`), publicly readable via `get` only (`allow list: if false`), and writable only by verified admins (`isAdmin()`) with `updatedAt == request.time`.
2. `sponsors/{sponsorId}` isolates unpublished/inactive sponsors (`draft` or `show == false`) from public reads via a strictly validated boolean `publicVisible == (show && status == 'published')` (`allow get, list: if resource.data.publicVisible == true || isAdmin()`). All mutations require `isAdmin()`, strict field whitelisting (`hasOnly`), `isSafeSponsorMediaUrl(logoUrl)`, and `createdAt` immutability.
3. `sponsor_media/{assetId}` stores validated uploaded sponsor logo data URLs (`image/jpeg | image/png | image/webp | image/svg+xml`, `<= 750,000` chars base64 data URL). Public reads are allowed only by exact document ID (`allow get: if isValidId(assetId); allow list: if false;`), and all writes/deletes require `isAdmin()`.

## 2. Adversarial Payloads Blocked
1. Public `get` or `list` of a `draft` or `show == false` sponsor record -> `PERMISSION_DENIED`.
2. Unauthenticated or non-admin write to `sponsor_config/settings`, `sponsors`, or `sponsor_media` -> `PERMISSION_DENIED`.
3. Public `list` on `sponsor_media` to scrape uploaded assets -> `PERMISSION_DENIED`.
4. XSS/unsafe URL injection in `sponsors/{id}.logoUrl` or `websiteUrl` (e.g., `javascript:alert(1)`) -> `PERMISSION_DENIED`.
5. Oversized payload (> 750 KB) or non-base64 `dataUrl` in `sponsor_media` -> `PERMISSION_DENIED`.
6. Ghost field injection or `createdAt` overwrite on `sponsors` update -> `PERMISSION_DENIED`.

---

# InfraX 2027 — Contact Config Security Specification

## 1. Data Invariants
1. `contact_config/main` is a singleton configuration document (`docId == 'main'`), publicly readable via `get` only (`allow list: if false`), and writable (`create`/`update`) only by verified admins (`isAdmin()`) with `updatedAt == request.time` and `updatedBy == request.auth.uid`.
2. Social/channel URLs (`instagramUrl`, `facebookUrl`, `whatsappUrl`, `youtubeUrl`) must be empty strings or valid `http://` / `https://` URLs with no whitespace (`<= 300` chars), blocking `javascript:` / `data:` injection.
3. `committeeMembers` is strictly bounded (`list`, `size() <= 20`, first element `is map` when non-empty).

## 2. Adversarial Payloads Blocked
1. Unauthenticated or non-admin write to `contact_config/main` -> `PERMISSION_DENIED`.
2. Reading `contact_config` via `list` or reading non-`main` doc IDs -> `PERMISSION_DENIED`.
3. Injecting `javascript:alert(1)` into `whatsappUrl` or `instagramUrl` -> `PERMISSION_DENIED`.
4. Injecting shadow fields or oversized `committeeMembers` (> 20) -> `PERMISSION_DENIED`.
5. Forging `updatedAt` or spoofing `updatedBy != request.auth.uid` -> `PERMISSION_DENIED`.

