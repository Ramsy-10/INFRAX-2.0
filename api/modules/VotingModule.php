<?php
declare(strict_types=1);

namespace InfraX\Modules;

use InfraX\Config;
use InfraX\Database;
use InfraX\FirebaseAuth;
use InfraX\Mailer;
use InfraX\Response;
use InfraX\Security;
use PDOException;

final class VotingModule
{
    private const PUBLIC_HYDRATE_TTL_MS = 4000;
    private const ALREADY_VOTED_PUBLIC_MESSAGE =
        "You have already cast your vote for the InfraX 2027 People's Choice Award. Thank you for participating!";

    private const DEFAULT_THEME = [
        'label' => 'INFRAX SHORT FILM COMPETITION',
        'title' => 'Your choice. Your voice.',
        'accentColor' => '#AEDD00',
        'surfaceColor' => '#050505',
    ];

    private const OTP_EXPIRY_MS = 600000;          // 10 minutes
    private const OTP_RESEND_COOLDOWN_MS = 60000;  // 60 seconds
    private const OTP_MAX_REQUESTS_PER_HOUR = 6;
    private const OTP_MAX_ATTEMPTS = 5;
    private const META_PUBLIC_RESULTS_VISIBLE = 'voting_public_results_visible_v1';

    private static bool $defaultsChecked = false;

    public static function ensureDefaults(): void
    {
        if (self::$defaultsChecked) {
            return;
        }
        $pdo = Database::pdo();
        $row = $pdo->query('SELECT `id` FROM `voting_settings` WHERE `id` = 1')->fetch();
        if (!$row) {
            $pdo->prepare(
                'INSERT INTO `voting_settings` (
                    `id`, `is_open`, `opens_at`, `closes_at`, `eligibility_mode`, `manual_paused`,
                    `theme_label`, `theme_title`, `theme_accent`, `theme_surface`, `updated_at`
                 ) VALUES (1, 0, NULL, NULL, ?, 0, ?, ?, ?, ?, ?)'
            )->execute([
                'invited_school',
                self::DEFAULT_THEME['label'],
                self::DEFAULT_THEME['title'],
                self::DEFAULT_THEME['accentColor'],
                self::DEFAULT_THEME['surfaceColor'],
                Security::isoNow(),
            ]);
        }

        // Clean up untouched placeholder submissions if present
        $pdo->exec(
            "DELETE FROM `film_submissions`
             WHERE `id` IN ('school-a', 'school-b', 'school-c')
               AND `school_name` LIKE 'Participating School %Pending Confirmation%'"
        );

        // One-time backfill of enabled non-organizing submission schools into invited_schools
        $meta = $pdo->prepare('SELECT `value` FROM `server_meta` WHERE `key` = ? LIMIT 1');
        $meta->execute(['seeded_v1']);
        if (!$meta->fetch()) {
            $enabledSubs = $pdo->query('SELECT `school_name` FROM `film_submissions` WHERE `enabled` = 1')->fetchAll();
            foreach ($enabledSubs as $sub) {
                self::ensureSubmissionSchoolInInvitedSchools((string)$sub['school_name']);
            }
            $pdo->prepare(
                'INSERT INTO `server_meta` (`key`, `value`) VALUES (?, ?) ON DUPLICATE KEY UPDATE `value` = VALUES(`value`)'
            )->execute(['seeded_v1', 'true']);
        }

        self::$defaultsChecked = true;
    }

    public static function normalizeSchoolName(string $name): string
    {
        $clean = preg_replace('/[^a-z0-9]+/', ' ', strtolower($name)) ?? '';
        return trim($clean);
    }

    public static function isOrganizingSchoolName(string $name): bool
    {
        $norm = self::normalizeSchoolName($name);
        if ($norm === '') {
            return false;
        }
        return str_contains($norm, 'bandaranayak')
            || str_contains($norm, 'organizing school')
            || str_contains($norm, 'host school');
    }

    public static function isOrganizingSchoolEmail(string $email): bool
    {
        $norm = Security::normalizeEmail($email);
        $atIdx = strrpos($norm, '@');
        if ($atIdx === false) {
            return false;
        }
        $domain = substr($norm, $atIdx + 1);
        return str_contains($domain, 'bandaranayak');
    }

    private static function normalizeEligibilityMode(string $mode): string
    {
        return in_array($mode, ['invited_school', 'approved_list', 'invitation_code', 'both'], true)
            ? $mode
            : 'invited_school';
    }

    private static function ensureSubmissionSchoolInInvitedSchools(string $schoolName): void
    {
        $cleanName = mb_substr(trim($schoolName), 0, 140);
        if ($cleanName === '' || self::isOrganizingSchoolName($cleanName)) {
            return;
        }
        $norm = self::normalizeSchoolName($cleanName);
        if ($norm === '') {
            return;
        }

        $pdo = Database::pdo();
        $stmt = $pdo->prepare('SELECT `id` FROM `invited_schools` WHERE `normalized_name` = ? LIMIT 1');
        $stmt->execute([$norm]);
        if ($stmt->fetch()) {
            return;
        }

        $id = 'sch_' . substr(Security::uuidV4(), 0, 8);
        $code = 'INFRAX-' . strtoupper(bin2hex(random_bytes(3)));
        $pdo->prepare(
            'INSERT INTO `invited_schools` (`id`, `school_name`, `normalized_name`, `invitation_code`, `logo_url`, `is_eligible`, `created_at`)
             VALUES (?, ?, ?, ?, ?, 1, ?)'
        )->execute([$id, $cleanName, $norm, $code, '', Security::isoNow()]);
    }

    /** @return array<string, mixed> */
    public static function getSettings(): array
    {
        self::ensureDefaults();
        $row = Database::pdo()->query(
            'SELECT `is_open`, `opens_at`, `closes_at`, `eligibility_mode`, `manual_paused`,
                    `theme_label`, `theme_title`, `theme_accent`, `theme_surface`, `updated_at`
             FROM `voting_settings` WHERE `id` = 1'
        )->fetch();

        if (!$row) {
            return [
                'isOpen' => false,
                'opensAt' => null,
                'closesAt' => null,
                'eligibilityMode' => 'invited_school',
                'manualPaused' => false,
                'theme' => self::DEFAULT_THEME,
                'updatedAt' => Security::isoNow(),
            ];
        }

        $mode = self::normalizeEligibilityMode((string)($row['eligibility_mode'] ?? 'invited_school'));
        $theme = [
            'label' => trim((string)($row['theme_label'] ?? '')) ?: self::DEFAULT_THEME['label'],
            'title' => trim((string)($row['theme_title'] ?? '')) ?: self::DEFAULT_THEME['title'],
            'accentColor' => Security::sanitizeHexColor((string)($row['theme_accent'] ?? ''), self::DEFAULT_THEME['accentColor']),
            'surfaceColor' => Security::sanitizeHexColor((string)($row['theme_surface'] ?? ''), self::DEFAULT_THEME['surfaceColor']),
        ];

        return [
            'isOpen' => ((int)$row['is_open']) === 1,
            'opensAt' => $row['opens_at'] !== null && $row['opens_at'] !== '' ? (string)$row['opens_at'] : null,
            'closesAt' => $row['closes_at'] !== null && $row['closes_at'] !== '' ? (string)$row['closes_at'] : null,
            'eligibilityMode' => $mode,
            'manualPaused' => ((int)$row['manual_paused']) === 1,
            'publicResultsVisible' => self::isPublicResultsVisible(),
            'theme' => $theme,
            'updatedAt' => (string)$row['updated_at'],
        ];
    }

    public static function isPublicResultsVisible(): bool
    {
        try {
            $stmt = Database::pdo()->prepare('SELECT `value` FROM `server_meta` WHERE `key` = ? LIMIT 1');
            $stmt->execute([self::META_PUBLIC_RESULTS_VISIBLE]);
            $val = $stmt->fetchColumn();
            if ($val === false || $val === null) {
                return false;
            }
            $normalized = strtolower(trim((string)$val));
            return $normalized === '1' || $normalized === 'true';
        } catch (\Throwable) {
            return false;
        }
    }

    private static function setPublicResultsVisible(bool $visible): void
    {
        $stmt = Database::pdo()->prepare(
            'INSERT INTO `server_meta` (`key`, `value`) VALUES (?, ?) ON DUPLICATE KEY UPDATE `value` = VALUES(`value`)'
        );
        $stmt->execute([self::META_PUBLIC_RESULTS_VISIBLE, $visible ? '1' : '0']);
    }

    /**
     * Strictly anonymized aggregate standings for the public People's Choice view.
     * Never exposes voter emails, UIDs, vote records, or judges' scores.
     *
     * @return list<array<string, mixed>>
     */
    public static function getPublicResultsSummary(): array
    {
        self::ensureDefaults();
        $pdo = Database::pdo();
        $subs = $pdo->query(
            'SELECT `id`, `school_name`, `school_logo_url`, `title`, `display_order`
             FROM `film_submissions`
             WHERE `enabled` = 1
             ORDER BY `display_order` ASC, `created_at` ASC'
        )->fetchAll();

        $voteCounts = $pdo->query(
            'SELECT v.`film_id`, COUNT(*) AS `vote_count`
             FROM `votes` v
             INNER JOIN `film_submissions` f ON f.`id` = v.`film_id`
             WHERE f.`enabled` = 1
             GROUP BY v.`film_id`'
        )->fetchAll();

        $countMap = [];
        $totalValidVotes = 0;
        foreach ($voteCounts as $vc) {
            $cnt = (int)$vc['vote_count'];
            $countMap[(string)$vc['film_id']] = $cnt;
            $totalValidVotes += $cnt;
        }

        $logoMap = self::schoolLogoMap();
        $out = [];
        foreach ($subs as $s) {
            $schoolName = trim((string)($s['school_name'] ?? ''));
            $title = trim((string)($s['title'] ?? ''));
            if ($schoolName === '' || $title === '') {
                continue;
            }
            $id = (string)$s['id'];
            $voteCount = $countMap[$id] ?? 0;
            $votePct = $totalValidVotes > 0
                ? round(($voteCount / $totalValidVotes) * 100, 2)
                : 0.0;
            $invitedLogo = $logoMap[self::normalizeSchoolName($schoolName)] ?? null;

            $out[] = [
                'id' => $id,
                'title' => $title,
                'schoolName' => $schoolName,
                'schoolLogoUrl' => $invitedLogo ?: ((string)($s['school_logo_url'] ?? '') ?: null),
                'voteCount' => $voteCount,
                'votePercentage' => $votePct,
                '_displayOrder' => (int)$s['display_order'],
            ];
        }

        usort(
            $out,
            static function (array $a, array $b): int {
                if ($b['voteCount'] !== $a['voteCount']) {
                    return $b['voteCount'] <=> $a['voteCount'];
                }
                return $a['_displayOrder'] <=> $b['_displayOrder'];
            }
        );

        return array_map(
            static function (array $item): array {
                unset($item['_displayOrder']);
                return $item;
            },
            $out
        );
    }

    /** @param array<string, mixed> $settings */
    public static function computeStatus(array $settings, ?int $nowMs = null): string
    {
        if (!empty($settings['manualPaused'])) {
            return 'disabled';
        }
        $now = $nowMs ?? Security::nowMs();
        $opensMs = Security::parseIsoToMs(is_string($settings['opensAt'] ?? null) ? $settings['opensAt'] : null);
        $closesMs = Security::parseIsoToMs(is_string($settings['closesAt'] ?? null) ? $settings['closesAt'] : null);
        $hasSchedule = ($opensMs !== null || $closesMs !== null);

        if ($hasSchedule) {
            if ($opensMs !== null && $closesMs !== null && $closesMs <= $opensMs) {
                return 'closed';
            }
            if ($opensMs !== null && $now < $opensMs) {
                return 'upcoming';
            }
            if ($closesMs !== null && $now > $closesMs) {
                return 'closed';
            }
            return 'open';
        }

        return !empty($settings['isOpen']) ? 'open' : 'disabled';
    }

    /** @param array<string, mixed> $input @return array<string, mixed> */
    private static function updateSettings(array $input): array
    {
        $current = self::getSettings();
        $cleanOpens = (is_string($input['opensAt'] ?? null) && trim($input['opensAt']) !== '') ? trim($input['opensAt']) : null;
        $cleanCloses = (is_string($input['closesAt'] ?? null) && trim($input['closesAt']) !== '') ? trim($input['closesAt']) : null;

        $opensMs = $cleanOpens !== null ? Security::parseIsoToMs($cleanOpens) : null;
        $closesMs = $cleanCloses !== null ? Security::parseIsoToMs($cleanCloses) : null;

        if ($cleanOpens !== null && $opensMs === null) {
            throw new \RuntimeException('Invalid voting opening date format.');
        }
        if ($cleanCloses !== null && $closesMs === null) {
            throw new \RuntimeException('Invalid voting closing date format.');
        }
        if ($opensMs !== null && $closesMs !== null && $closesMs <= $opensMs) {
            throw new \RuntimeException('Closing date must be after the opening date.');
        }

        $normalizedOpens = $opensMs !== null ? Security::msToIso($opensMs) : null;
        $normalizedCloses = $closesMs !== null ? Security::msToIso($closesMs) : null;
        $mode = self::normalizeEligibilityMode((string)($input['eligibilityMode'] ?? 'invited_school'));
        $nextManualPaused = !empty($input['manualPaused']);
        $hasSchedule = ($normalizedOpens !== null || $normalizedCloses !== null);

        $candidate = [
            'opensAt' => $normalizedOpens,
            'closesAt' => $normalizedCloses,
            'eligibilityMode' => $mode,
            'manualPaused' => $nextManualPaused,
            'isOpen' => $hasSchedule ? !$nextManualPaused : !empty($input['isOpen']),
            'theme' => $current['theme'],
            'updatedAt' => $current['updatedAt'],
        ];
        $nextStatus = self::computeStatus($candidate);
        $effectiveIsOpen = $hasSchedule ? ($nextStatus === 'open') : !empty($input['isOpen']);

        $inTheme = is_array($input['theme'] ?? null) ? $input['theme'] : [];
        $nextTheme = [
            'label' => array_key_exists('label', $inTheme) && is_string($inTheme['label'])
                ? (mb_substr(trim($inTheme['label']), 0, 100) ?: self::DEFAULT_THEME['label'])
                : $current['theme']['label'],
            'title' => array_key_exists('title', $inTheme) && is_string($inTheme['title'])
                ? (mb_substr(trim($inTheme['title']), 0, 140) ?: self::DEFAULT_THEME['title'])
                : $current['theme']['title'],
            'accentColor' => array_key_exists('accentColor', $inTheme) && is_string($inTheme['accentColor'])
                ? Security::sanitizeHexColor($inTheme['accentColor'], self::DEFAULT_THEME['accentColor'])
                : $current['theme']['accentColor'],
            'surfaceColor' => array_key_exists('surfaceColor', $inTheme) && is_string($inTheme['surfaceColor'])
                ? Security::sanitizeHexColor($inTheme['surfaceColor'], self::DEFAULT_THEME['surfaceColor'])
                : $current['theme']['surfaceColor'],
        ];

        $nowIso = Security::isoNow();
        Database::pdo()->prepare(
            'UPDATE `voting_settings`
             SET `is_open` = ?, `opens_at` = ?, `closes_at` = ?, `eligibility_mode` = ?, `manual_paused` = ?,
                 `theme_label` = ?, `theme_title` = ?, `theme_accent` = ?, `theme_surface` = ?, `updated_at` = ?
             WHERE `id` = 1'
        )->execute([
            $effectiveIsOpen ? 1 : 0,
            $normalizedOpens,
            $normalizedCloses,
            $mode,
            $nextManualPaused ? 1 : 0,
            $nextTheme['label'],
            $nextTheme['title'],
            $nextTheme['accentColor'],
            $nextTheme['surfaceColor'],
            $nowIso,
        ]);

        if (array_key_exists('publicResultsVisible', $input)) {
            self::setPublicResultsVisible((bool)$input['publicResultsVisible']);
        }

        return self::getSettings();
    }

    /** @return array<string, string> */
    private static function schoolLogoMap(): array
    {
        $rows = Database::pdo()->query("SELECT `school_name`, `logo_url` FROM `invited_schools` WHERE `logo_url` != ''")->fetchAll();
        $map = [];
        foreach ($rows as $r) {
            if (!empty($r['logo_url'])) {
                $norm = self::normalizeSchoolName((string)$r['school_name']);
                if ($norm !== '') {
                    $map[$norm] = (string)$r['logo_url'];
                }
            }
        }
        return $map;
    }

    /** @return list<array<string, mixed>> */
    public static function getPublicSubmissions(): array
    {
        self::ensureDefaults();
        $rows = Database::pdo()->query(
            'SELECT `id`, `school_name`, `school_logo_url`, `title`, `description`, `thumbnail_url`, `video_url`, `display_order`
             FROM `film_submissions`
             WHERE `enabled` = 1
             ORDER BY `display_order` ASC, `created_at` ASC'
        )->fetchAll();

        $logoMap = self::schoolLogoMap();
        $out = [];
        foreach ($rows as $r) {
            $schoolName = trim((string)($r['school_name'] ?? ''));
            $title = trim((string)($r['title'] ?? ''));
            if ($schoolName === '' || $title === '') {
                continue;
            }
            $invitedLogo = $logoMap[self::normalizeSchoolName($schoolName)] ?? null;
            $out[] = [
                'id' => (string)$r['id'],
                'schoolName' => (string)$r['school_name'],
                'schoolLogoUrl' => $invitedLogo ?: ((string)($r['school_logo_url'] ?? '') ?: null),
                'title' => (string)$r['title'],
                'description' => (string)($r['description'] ?? ''),
                'thumbnailUrl' => ((string)($r['thumbnail_url'] ?? '')) ?: null,
                'videoUrl' => ((string)($r['video_url'] ?? '')) ?: null,
                'displayOrder' => (int)$r['display_order'],
            ];
        }
        return $out;
    }

    /** @return list<array<string, mixed>> */
    private static function getAdminSubmissionsWithScores(): array
    {
        self::ensureDefaults();
        $pdo = Database::pdo();
        $subs = $pdo->query(
            'SELECT `id`, `school_name`, `school_logo_url`, `title`, `description`, `thumbnail_url`, `video_url`,
                    `enabled`, `judges_score`, `display_order`, `created_at`, `updated_at`
             FROM `film_submissions`
             ORDER BY `display_order` ASC, `created_at` ASC'
        )->fetchAll();

        $voteCounts = $pdo->query(
            'SELECT v.`film_id`, COUNT(*) AS `vote_count`
             FROM `votes` v
             INNER JOIN `film_submissions` f ON f.`id` = v.`film_id`
             WHERE f.`enabled` = 1
             GROUP BY v.`film_id`'
        )->fetchAll();

        $countMap = [];
        $totalValidVotes = 0;
        foreach ($voteCounts as $vc) {
            $cnt = (int)$vc['vote_count'];
            $countMap[(string)$vc['film_id']] = $cnt;
            $totalValidVotes += $cnt;
        }

        $logoMap = self::schoolLogoMap();
        $out = [];
        foreach ($subs as $s) {
            $isEnabled = ((int)$s['enabled']) === 1;
            $id = (string)$s['id'];
            $voteCount = $isEnabled ? ($countMap[$id] ?? 0) : 0;
            $votePct = ($totalValidVotes > 0 && $isEnabled)
                ? round(($voteCount / $totalValidVotes) * 100, 2)
                : 0.0;
            $judgesScore = round(max(0.0, min(100.0, (float)$s['judges_score'])), 2);
            $invitedLogo = $logoMap[self::normalizeSchoolName((string)$s['school_name'])] ?? null;

            $out[] = [
                'id' => $id,
                'schoolName' => (string)$s['school_name'],
                'schoolLogoUrl' => $invitedLogo ?: ((string)($s['school_logo_url'] ?? '') ?: null),
                'title' => (string)$s['title'],
                'description' => (string)$s['description'],
                'thumbnailUrl' => ((string)($s['thumbnail_url'] ?? '')) ?: null,
                'videoUrl' => ((string)($s['video_url'] ?? '')) ?: null,
                'enabled' => $isEnabled,
                'judgesScore' => $judgesScore,
                'voteCount' => $voteCount,
                'votePercentage' => $votePct,
                'displayOrder' => (int)$s['display_order'],
                'createdAt' => (string)$s['created_at'],
                'updatedAt' => (string)$s['updated_at'],
            ];
        }
        return $out;
    }

    /** @return list<array<string, mixed>> */
    private static function listInvitedSchools(bool $onlyEligible = false): array
    {
        self::ensureDefaults();
        $sql = $onlyEligible
            ? 'SELECT `id`, `school_name`, `invitation_code`, `logo_url`, `is_eligible`, `created_at` FROM `invited_schools` WHERE `is_eligible` = 1 ORDER BY `school_name` ASC'
            : 'SELECT `id`, `school_name`, `invitation_code`, `logo_url`, `is_eligible`, `created_at` FROM `invited_schools` ORDER BY `school_name` ASC';

        $rows = Database::pdo()->query($sql)->fetchAll();
        $out = [];
        foreach ($rows as $r) {
            if (self::isOrganizingSchoolName((string)$r['school_name'])) {
                continue;
            }
            $out[] = [
                'id' => (string)$r['id'],
                'schoolName' => (string)$r['school_name'],
                'invitationCode' => (string)$r['invitation_code'],
                'logoUrl' => ((string)($r['logo_url'] ?? '')) ?: null,
                'isEligible' => ((int)$r['is_eligible']) === 1,
                'createdAt' => (string)$r['created_at'],
            ];
        }
        return $out;
    }

    /** @return list<array<string, mixed>> */
    private static function listApprovedVoters(): array
    {
        $rows = Database::pdo()->query(
            'SELECT a.`id`, a.`email_normalized`, a.`email_hash`, a.`school_id`, a.`school_name`, a.`created_at`,
                    CASE WHEN v.`id` IS NOT NULL THEN 1 ELSE 0 END AS `has_voted`
             FROM `approved_voters` a
             LEFT JOIN `votes` v ON v.`email_hash` = a.`email_hash`
             ORDER BY a.`school_name` ASC, a.`email_normalized` ASC'
        )->fetchAll();

        $out = [];
        foreach ($rows as $r) {
            $out[] = [
                'id' => (string)$r['id'],
                'email' => (string)$r['email_normalized'],
                'schoolId' => (string)$r['school_id'],
                'schoolName' => (string)$r['school_name'],
                'hasVoted' => ((int)$r['has_voted']) === 1,
                'createdAt' => (string)$r['created_at'],
            ];
        }
        return $out;
    }

    /** @return list<array<string, mixed>> */
    private static function listRecordedVotes(int $limit = 200): array
    {
        $safeLimit = max(1, min(500, $limit));
        $stmt = Database::pdo()->prepare(
            "SELECT v.`id`, v.`film_id`, COALESCE(f.`title`, 'Removed Submission') AS `film_title`,
                    v.`school_name`, v.`created_at`,
                    COALESCE(
                        NULLIF(v.`masked_email`, ''),
                        (SELECT vs.`masked_email` FROM `voter_sessions` vs
                         WHERE vs.`email_hash` = v.`email_hash` AND vs.`voted` = 1
                         ORDER BY vs.`created_at` DESC LIMIT 1),
                        'verified@voter'
                    ) AS `masked_email`
             FROM `votes` v
             LEFT JOIN `film_submissions` f ON f.`id` = v.`film_id`
             ORDER BY v.`created_at` DESC
             LIMIT ?"
        );
        $stmt->execute([$safeLimit]);
        $rows = $stmt->fetchAll();

        $out = [];
        foreach ($rows as $r) {
            $out[] = [
                'id' => (string)$r['id'],
                'filmId' => (string)$r['film_id'],
                'filmTitle' => (string)$r['film_title'],
                'schoolName' => (string)$r['school_name'],
                'maskedEmail' => (string)$r['masked_email'],
                'createdAt' => (int)$r['created_at'],
            ];
        }
        return $out;
    }

    private static function recordAuditLog(string $action, string $actorEmail, string $details = ''): void
    {
        try {
            Database::pdo()->prepare(
                'INSERT INTO `voting_audit_logs` (`id`, `action`, `actor_email`, `details`, `created_at`)
                 VALUES (?, ?, ?, ?, ?)'
            )->execute([
                'aud_' . substr(Security::uuidV4(), 0, 12),
                mb_substr($action, 0, 100),
                mb_substr($actorEmail ?: 'system', 0, 160),
                mb_substr($details, 0, 500),
                Security::isoNow(),
            ]);
        } catch (\Throwable $e) {
            error_log('Failed to write voting audit log: ' . $e->getMessage());
        }
    }

    /** @return list<array<string, mixed>> */
    private static function listAuditLogs(int $limit = 60): array
    {
        $safeLimit = max(1, min(200, $limit));
        $stmt = Database::pdo()->prepare(
            'SELECT `id`, `action`, `actor_email`, `details`, `created_at`
             FROM `voting_audit_logs`
             ORDER BY `created_at` DESC
             LIMIT ?'
        );
        $stmt->execute([$safeLimit]);
        $rows = $stmt->fetchAll();

        $out = [];
        foreach ($rows as $r) {
            $out[] = [
                'id' => (string)$r['id'],
                'action' => (string)$r['action'],
                'actorEmail' => (string)$r['actor_email'],
                'details' => (string)$r['details'],
                'createdAt' => (string)$r['created_at'],
            ];
        }
        return $out;
    }

    /** @return list<array{date: string, count: int}> */
    private static function getDailyActivity(int $days = 14): array
    {
        $safeDays = max(1, min(60, $days));
        $cutoff = Security::nowMs() - ($safeDays * 86400 * 1000);
        $stmt = Database::pdo()->prepare(
            'SELECT `created_at` FROM `votes` WHERE `created_at` >= ? ORDER BY `created_at` ASC'
        );
        $stmt->execute([$cutoff]);
        $rows = $stmt->fetchAll();

        $counts = [];
        foreach ($rows as $r) {
            // Group by SLST (UTC+05:30)
            $slstSec = (int)floor(((int)$r['created_at'] + (330 * 60 * 1000)) / 1000);
            $key = gmdate('Y-m-d', $slstSec);
            $counts[$key] = ($counts[$key] ?? 0) + 1;
        }
        ksort($counts);

        $out = [];
        foreach ($counts as $date => $count) {
            $out[] = ['date' => (string)$date, 'count' => (int)$count];
        }
        return $out;
    }

    private static function invalidateHydrationCache(): void
    {
        try {
            Database::pdo()->prepare(
                'INSERT INTO `server_meta` (`key`, `value`) VALUES (?, ?) ON DUPLICATE KEY UPDATE `value` = VALUES(`value`)'
            )->execute(['voting_last_hydrate_ms', '0']);
        } catch (\Throwable) {
            // Ignore non-fatal cache reset failures
        }
    }

    private static function ensureHydratedFromFirestore(?string $adminToken = null, bool $force = false): void
    {
        self::ensureDefaults();
        $pdo = Database::pdo();
        $nowMs = Security::nowMs();

        if ($adminToken === null && !$force) {
            $stmt = $pdo->prepare('SELECT `value` FROM `server_meta` WHERE `key` = ? LIMIT 1');
            $stmt->execute(['voting_last_hydrate_ms']);
            $row = $stmt->fetch();
            $lastMs = $row ? (int)$row['value'] : 0;
            if ($lastMs > 0 && ($nowMs - $lastMs) < self::PUBLIC_HYDRATE_TTL_MS) {
                return;
            }
        }

        $snapshot = FirebaseAuth::fetchVotingSnapshotFromFirestore($adminToken);
        self::hydrateFromFirestore($snapshot);

        $pdo->prepare(
            'INSERT INTO `server_meta` (`key`, `value`) VALUES (?, ?) ON DUPLICATE KEY UPDATE `value` = VALUES(`value`)'
        )->execute(['voting_last_hydrate_ms', (string)Security::nowMs()]);
    }

    /** @param array<string, mixed> $payload */
    private static function hydrateFromFirestore(array $payload): void
    {
        $hasAny = !empty($payload['hasCloudConfig']) || !empty($payload['films']) || !empty($payload['schools']);
        if (!$hasAny) {
            return;
        }

        $pdo = Database::pdo();
        try {
            $pdo->beginTransaction();

            if (!empty($payload['config']) && is_array($payload['config'])) {
                $cfg = $payload['config'];
                $mode = self::normalizeEligibilityMode((string)($cfg['eligibilityMode'] ?? 'invited_school'));
                $opensAt = is_string($cfg['opensAt'] ?? null) ? $cfg['opensAt'] : null;
                $closesAt = is_string($cfg['closesAt'] ?? null) ? $cfg['closesAt'] : null;
                $manualPaused = !empty($cfg['manualPaused']);
                $isOpen = !empty($cfg['isOpen']);

                $statusFromCfg = self::computeStatus([
                    'isOpen' => $isOpen,
                    'opensAt' => $opensAt,
                    'closesAt' => $closesAt,
                    'eligibilityMode' => $mode,
                    'manualPaused' => $manualPaused,
                    'theme' => self::DEFAULT_THEME,
                    'updatedAt' => (string)($cfg['updatedAt'] ?? Security::isoNow()),
                ]);
                $effectiveIsOpen = ($opensAt !== null || $closesAt !== null)
                    ? ($statusFromCfg === 'open')
                    : $isOpen;

                $pdo->prepare(
                    'UPDATE `voting_settings`
                     SET `is_open` = ?, `opens_at` = ?, `closes_at` = ?, `eligibility_mode` = ?, `manual_paused` = ?,
                         `theme_label` = ?, `theme_title` = ?, `theme_accent` = ?, `theme_surface` = ?, `updated_at` = ?
                     WHERE `id` = 1'
                )->execute([
                    $effectiveIsOpen ? 1 : 0,
                    $opensAt,
                    $closesAt,
                    $mode,
                    $manualPaused ? 1 : 0,
                    mb_substr((string)(($cfg['themeLabel'] ?? '') ?: self::DEFAULT_THEME['label']), 0, 100),
                    mb_substr((string)(($cfg['themeTitle'] ?? '') ?: self::DEFAULT_THEME['title']), 0, 140),
                    Security::sanitizeHexColor((string)($cfg['themeAccentColor'] ?? ''), self::DEFAULT_THEME['accentColor']),
                    Security::sanitizeHexColor((string)($cfg['themeSurfaceColor'] ?? ''), self::DEFAULT_THEME['surfaceColor']),
                    (string)(($cfg['updatedAt'] ?? '') ?: Security::isoNow()),
                ]);
            }

            if (!empty($payload['films']) && is_array($payload['films'])) {
                $upsertWithScore = $pdo->prepare(
                    'INSERT INTO `film_submissions`
                     (`id`, `school_name`, `school_logo_url`, `title`, `description`, `video_url`, `thumbnail_url`, `enabled`, `judges_score`, `display_order`, `created_at`, `updated_at`)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                     ON DUPLICATE KEY UPDATE
                        `school_name` = VALUES(`school_name`),
                        `school_logo_url` = VALUES(`school_logo_url`),
                        `title` = VALUES(`title`),
                        `description` = VALUES(`description`),
                        `video_url` = VALUES(`video_url`),
                        `thumbnail_url` = VALUES(`thumbnail_url`),
                        `enabled` = VALUES(`enabled`),
                        `judges_score` = VALUES(`judges_score`),
                        `display_order` = VALUES(`display_order`),
                        `updated_at` = VALUES(`updated_at`)'
                );
                $upsertNoScore = $pdo->prepare(
                    'INSERT INTO `film_submissions`
                     (`id`, `school_name`, `school_logo_url`, `title`, `description`, `video_url`, `thumbnail_url`, `enabled`, `judges_score`, `display_order`, `created_at`, `updated_at`)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
                     ON DUPLICATE KEY UPDATE
                        `school_name` = VALUES(`school_name`),
                        `school_logo_url` = VALUES(`school_logo_url`),
                        `title` = VALUES(`title`),
                        `description` = VALUES(`description`),
                        `video_url` = VALUES(`video_url`),
                        `thumbnail_url` = VALUES(`thumbnail_url`),
                        `enabled` = VALUES(`enabled`),
                        `display_order` = VALUES(`display_order`),
                        `updated_at` = VALUES(`updated_at`)'
                );

                $syncedIds = [];
                foreach ($payload['films'] as $f) {
                    if (!is_array($f) || empty($f['id']) || empty($f['schoolName']) || empty($f['title'])) {
                        continue;
                    }
                    $fid = (string)$f['id'];
                    $syncedIds[$fid] = true;
                    $order = max(0, min(1000, (int)round((float)($f['displayOrder'] ?? 0))));
                    $created = (string)(($f['createdAt'] ?? '') ?: Security::isoNow());
                    $updated = (string)(($f['updatedAt'] ?? '') ?: Security::isoNow());

                    if (isset($f['judgesScore']) && $f['judgesScore'] !== null) {
                        $score = max(0.0, min(100.0, (float)$f['judgesScore']));
                        $upsertWithScore->execute([
                            $fid,
                            mb_substr((string)$f['schoolName'], 0, 140),
                            mb_substr((string)($f['schoolLogoUrl'] ?? ''), 0, 500),
                            mb_substr((string)$f['title'], 0, 140),
                            mb_substr((string)($f['description'] ?? ''), 0, 500),
                            mb_substr((string)($f['videoUrl'] ?? ''), 0, 500),
                            mb_substr((string)($f['thumbnailUrl'] ?? ''), 0, 500),
                            !empty($f['enabled']) ? 1 : 0,
                            $score,
                            $order,
                            $created,
                            $updated,
                        ]);
                    } else {
                        $upsertNoScore->execute([
                            $fid,
                            mb_substr((string)$f['schoolName'], 0, 140),
                            mb_substr((string)($f['schoolLogoUrl'] ?? ''), 0, 500),
                            mb_substr((string)$f['title'], 0, 140),
                            mb_substr((string)($f['description'] ?? ''), 0, 500),
                            mb_substr((string)($f['videoUrl'] ?? ''), 0, 500),
                            mb_substr((string)($f['thumbnailUrl'] ?? ''), 0, 500),
                            !empty($f['enabled']) ? 1 : 0,
                            $order,
                            $created,
                            $updated,
                        ]);
                    }
                }

                if (!empty($payload['hasCloudConfig']) && empty($payload['fetchedFullAdminCollections'])) {
                    $localRows = $pdo->query('SELECT `id` FROM `film_submissions` WHERE `enabled` = 1')->fetchAll();
                    $disableStmt = $pdo->prepare('UPDATE `film_submissions` SET `enabled` = 0 WHERE `id` = ?');
                    foreach ($localRows as $r) {
                        if (empty($syncedIds[(string)$r['id']])) {
                            $disableStmt->execute([(string)$r['id']]);
                        }
                    }
                }
            }

            if (!empty($payload['schools']) && is_array($payload['schools'])) {
                $findByNorm = $pdo->prepare('SELECT `id` FROM `invited_schools` WHERE `normalized_name` = ? LIMIT 1');
                $findById = $pdo->prepare('SELECT `id` FROM `invited_schools` WHERE `id` = ? LIMIT 1');
                $updateSchool = $pdo->prepare(
                    'UPDATE `invited_schools` SET `school_name` = ?, `normalized_name` = ?, `logo_url` = ?, `is_eligible` = ? WHERE `id` = ?'
                );
                $insertSchool = $pdo->prepare(
                    'INSERT INTO `invited_schools` (`id`, `school_name`, `normalized_name`, `invitation_code`, `logo_url`, `is_eligible`, `created_at`)
                     VALUES (?, ?, ?, ?, ?, ?, ?)'
                );

                $syncedSchoolIds = [];
                foreach ($payload['schools'] as $s) {
                    if (!is_array($s) || empty($s['id']) || empty($s['schoolName'])) {
                        continue;
                    }
                    $schoolName = (string)$s['schoolName'];
                    if (self::isOrganizingSchoolName($schoolName)) {
                        continue;
                    }
                    $norm = self::normalizeSchoolName($schoolName);
                    if ($norm === '') {
                        continue;
                    }
                    $sid = (string)$s['id'];
                    $findById->execute([$sid]);
                    $byId = $findById->fetch();
                    $findByNorm->execute([$norm]);
                    $byNorm = $findByNorm->fetch();
                    $targetId = $byId ? (string)$byId['id'] : ($byNorm ? (string)$byNorm['id'] : null);

                    if ($targetId !== null) {
                        $syncedSchoolIds[$targetId] = true;
                        $updateSchool->execute([
                            mb_substr($schoolName, 0, 140),
                            $norm,
                            mb_substr((string)($s['logoUrl'] ?? ''), 0, 500),
                            !empty($s['isEligible']) ? 1 : 0,
                            $targetId,
                        ]);
                    } else {
                        $syncedSchoolIds[$sid] = true;
                        $code = 'INFRAX-' . strtoupper(bin2hex(random_bytes(3)));
                        $insertSchool->execute([
                            $sid,
                            mb_substr($schoolName, 0, 140),
                            $norm,
                            $code,
                            mb_substr((string)($s['logoUrl'] ?? ''), 0, 500),
                            !empty($s['isEligible']) ? 1 : 0,
                            (string)(($s['createdAt'] ?? '') ?: Security::isoNow()),
                        ]);
                    }
                }

                if (!empty($payload['hasCloudConfig']) && empty($payload['fetchedFullAdminCollections'])) {
                    $localSchools = $pdo->query('SELECT `id` FROM `invited_schools` WHERE `is_eligible` = 1')->fetchAll();
                    $disableSchool = $pdo->prepare('UPDATE `invited_schools` SET `is_eligible` = 0 WHERE `id` = ?');
                    foreach ($localSchools as $r) {
                        if (empty($syncedSchoolIds[(string)$r['id']])) {
                            $disableSchool->execute([(string)$r['id']]);
                        }
                    }
                }
            }

            $pdo->commit();
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            error_log('hydrateFromFirestore failed: ' . $e->getMessage());
        }
    }

    /** @param list<array{uid: string, filmId: string, maskedEmail: string, schoolName: string, createdAtMs: int}> $docs */
    private static function syncFirestoreVotesIntoMySql(array $docs): void
    {
        if ($docs === []) {
            return;
        }
        $pdo = Database::pdo();
        $checkExists = $pdo->prepare('SELECT `id` FROM `votes` WHERE `voter_uid` = ? LIMIT 1');
        $checkFilm = $pdo->prepare('SELECT `id`, `school_name` FROM `film_submissions` WHERE `id` = ? LIMIT 1');
        $insertVote = $pdo->prepare(
            'INSERT IGNORE INTO `votes` (`id`, `film_id`, `email_hash`, `voter_uid`, `masked_email`, `school_id`, `school_name`, `created_at`)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        );

        try {
            $pdo->beginTransaction();
            foreach ($docs as $item) {
                if ($item['uid'] === '' || $item['filmId'] === '') {
                    continue;
                }
                $checkExists->execute([$item['uid']]);
                if ($checkExists->fetch()) {
                    continue;
                }
                $checkFilm->execute([$item['filmId']]);
                $filmRow = $checkFilm->fetch();
                if (!$filmRow) {
                    continue;
                }
                $fallbackHash = Security::hmacHash('firestore_uid', $item['uid']);
                $insertVote->execute([
                    'fs_' . substr($item['uid'], 0, 24),
                    (string)$filmRow['id'],
                    $fallbackHash,
                    $item['uid'],
                    $item['maskedEmail'] ?: 'verified@gmail.com',
                    'google_auth',
                    $item['schoolName'] ?: (string)$filmRow['school_name'],
                    $item['createdAtMs'] ?: Security::nowMs(),
                ]);
            }
            $pdo->commit();
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            error_log('syncFirestoreVotesIntoMySql failed: ' . $e->getMessage());
        }
    }

    private static function hasGoogleUserVoted(string $uid, string $email): bool
    {
        $emailHash = Security::hmacHash('email', Security::normalizeEmail($email));
        $stmt = Database::pdo()->prepare('SELECT `id` FROM `votes` WHERE `voter_uid` = ? OR `email_hash` = ? LIMIT 1');
        $stmt->execute([$uid, $emailHash]);
        return (bool)$stmt->fetch();
    }

    /** @return array{ok: bool, status?: int, reason?: string, film?: array{id: string, title: string, schoolName: string}} */
    private static function validateGooglePreflight(string $uid, string $email, string $filmId): array
    {
        $settings = self::getSettings();
        $windowStatus = self::computeStatus($settings);
        if ($windowStatus !== 'open') {
            return [
                'ok' => false,
                'status' => 403,
                'reason' => $windowStatus === 'upcoming'
                    ? 'Public voting has not opened yet.'
                    : 'Public voting is currently closed.',
            ];
        }

        if (self::hasGoogleUserVoted($uid, $email)) {
            return [
                'ok' => false,
                'status' => 409,
                'reason' => self::ALREADY_VOTED_PUBLIC_MESSAGE,
            ];
        }

        $stmt = Database::pdo()->prepare('SELECT `id`, `school_name`, `title`, `enabled` FROM `film_submissions` WHERE `id` = ? LIMIT 1');
        $stmt->execute([$filmId]);
        $film = $stmt->fetch();
        if (!$film || ((int)$film['enabled']) !== 1) {
            return [
                'ok' => false,
                'status' => 404,
                'reason' => 'Selected short film submission is not available for voting.',
            ];
        }

        return [
            'ok' => true,
            'film' => [
                'id' => (string)$film['id'],
                'title' => (string)$film['title'],
                'schoolName' => (string)$film['school_name'],
            ],
        ];
    }

    /** @return array{ok: bool, status?: int, reason?: string} */
    private static function castGoogleVerifiedVote(string $uid, string $email, string $filmId): array
    {
        $settings = self::getSettings();
        $windowStatus = self::computeStatus($settings);
        if ($windowStatus !== 'open') {
            return [
                'ok' => false,
                'status' => 403,
                'reason' => $windowStatus === 'upcoming'
                    ? 'Public voting has not opened yet.'
                    : 'Public voting is currently closed.',
            ];
        }

        $pdo = Database::pdo();
        $stmt = $pdo->prepare('SELECT `id`, `school_name`, `title`, `enabled` FROM `film_submissions` WHERE `id` = ? LIMIT 1');
        $stmt->execute([$filmId]);
        $film = $stmt->fetch();
        if (!$film || ((int)$film['enabled']) !== 1) {
            return [
                'ok' => false,
                'status' => 404,
                'reason' => 'Selected short film submission is not available for voting.',
            ];
        }

        $normEmail = Security::normalizeEmail($email);
        $emailHash = Security::hmacHash('email', $normEmail);
        $masked = Security::maskEmail($normEmail);
        $nowMs = Security::nowMs();

        $pdo->beginTransaction();
        try {
            $dup = $pdo->prepare('SELECT `id` FROM `votes` WHERE `voter_uid` = ? OR `email_hash` = ? LIMIT 1 FOR UPDATE');
            $dup->execute([$uid, $emailHash]);
            if ($dup->fetch()) {
                $pdo->commit();
                return ['ok' => false, 'status' => 409, 'reason' => self::ALREADY_VOTED_PUBLIC_MESSAGE];
            }

            $pdo->prepare(
                'INSERT INTO `votes` (`id`, `film_id`, `email_hash`, `voter_uid`, `masked_email`, `school_id`, `school_name`, `created_at`)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
            )->execute([
                Security::uuidV4(),
                (string)$film['id'],
                $emailHash,
                $uid,
                $masked,
                'google_auth',
                (string)$film['school_name'],
                $nowMs,
            ]);
            $pdo->commit();
            return ['ok' => true];
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            if ((string)$e->getCode() === '23000') {
                return ['ok' => false, 'status' => 409, 'reason' => self::ALREADY_VOTED_PUBLIC_MESSAGE];
            }
            throw $e;
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }
    }

    /** @return array{deletedSqliteVotes: int, deletedVoterSessions: int, deletedOtpChallenges: int, preservedFilmCount: int, preservedSchoolCount: int} */
    private static function resetAllVotingDataOnly(): array
    {
        $pdo = Database::pdo();
        $pdo->beginTransaction();
        try {
            $deletedVotes = $pdo->exec('DELETE FROM `votes`');
            $deletedSessions = $pdo->exec('DELETE FROM `voter_sessions`');
            $deletedOtps = $pdo->exec('DELETE FROM `otp_challenges`');

            $filmCnt = (int)($pdo->query('SELECT COUNT(*) AS cnt FROM `film_submissions`')->fetch()['cnt'] ?? 0);
            $schoolCnt = (int)($pdo->query('SELECT COUNT(*) AS cnt FROM `invited_schools`')->fetch()['cnt'] ?? 0);

            $pdo->commit();
            return [
                'deletedSqliteVotes' => (int)$deletedVotes,
                'deletedVoterSessions' => (int)$deletedSessions,
                'deletedOtpChallenges' => (int)$deletedOtps,
                'preservedFilmCount' => $filmCnt,
                'preservedSchoolCount' => $schoolCnt,
            ];
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }
    }

    /** @return array{mimeType: string, bytes: string} */
    private static function decodeUploadedDataUrl(string $dataUrl, string $sizeErrorMsg): array
    {
        $trimmed = trim($dataUrl);
        if (!preg_match('#^data:(image/(?:jpeg|png|webp|svg\+xml));base64,([A-Za-z0-9+/=]+)$#i', $trimmed, $m)) {
            throw new \RuntimeException('Unsupported image format. Upload a JPEG, PNG, WebP, or SVG image.');
        }
        $mimeType = strtolower($m[1]);
        $bytes = base64_decode($m[2], true);
        if ($bytes === false || strlen($bytes) === 0 || strlen($bytes) > 2097152) {
            throw new \RuntimeException($sizeErrorMsg);
        }
        if ($mimeType === 'image/svg+xml') {
            $bytes = Security::sanitizeSvg($bytes);
        } elseif (!Security::validateRasterMagicBytes($mimeType, $bytes)) {
            throw new \RuntimeException('Invalid image file signature.');
        }
        return ['mimeType' => $mimeType, 'bytes' => $bytes];
    }

    private static function saveSubmissionThumbnail(string $submissionId, string $dataUrl): string
    {
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('SELECT `id` FROM `film_submissions` WHERE `id` = ? LIMIT 1');
        $stmt->execute([$submissionId]);
        if (!$stmt->fetch()) {
            throw new \RuntimeException('Short film submission not found.');
        }

        $decoded = self::decodeUploadedDataUrl($dataUrl, 'Thumbnail image must be smaller than 2 MB.');
        $thumbId = 'thumb_' . substr(str_replace('-', '', Security::uuidV4()), 0, 12);
        $ext = Security::extFromImageMime($decoded['mimeType']);
        $relPath = Security::writeUploadFile('voting_thumbnails', $thumbId . '.' . $ext, $decoded['bytes']);
        $nowIso = Security::isoNow();
        $publicUrl = '/api/voting/thumbnails/' . $thumbId;

        $oldRows = $pdo->prepare('SELECT `storage_path` FROM `submission_thumbnails` WHERE `submission_id` = ?');
        $oldRows->execute([$submissionId]);
        $toDelete = $oldRows->fetchAll();

        $pdo->beginTransaction();
        try {
            $pdo->prepare('DELETE FROM `submission_thumbnails` WHERE `submission_id` = ?')->execute([$submissionId]);
            $pdo->prepare(
                'INSERT INTO `submission_thumbnails` (`id`, `submission_id`, `mime_type`, `storage_path`, `data`, `created_at`)
                 VALUES (?, ?, ?, ?, ?, ?)'
            )->execute([$thumbId, $submissionId, $decoded['mimeType'], $relPath, $decoded['bytes'], $nowIso]);
            $pdo->prepare('UPDATE `film_submissions` SET `thumbnail_url` = ?, `updated_at` = ? WHERE `id` = ?')
                ->execute([$publicUrl, $nowIso, $submissionId]);
            $pdo->commit();
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            Security::deleteUploadFile($relPath);
            throw $e;
        }

        foreach ($toDelete as $old) {
            if (!empty($old['storage_path'])) {
                Security::deleteUploadFile((string)$old['storage_path']);
            }
        }
        return $publicUrl;
    }

    private static function saveSchoolLogo(string $schoolId, string $dataUrl): string
    {
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('SELECT `id` FROM `invited_schools` WHERE `id` = ? LIMIT 1');
        $stmt->execute([$schoolId]);
        if (!$stmt->fetch()) {
            throw new \RuntimeException('Invited school record not found.');
        }

        $decoded = self::decodeUploadedDataUrl($dataUrl, 'School logo image must be smaller than 2 MB.');
        $logoId = 'logo_' . substr(str_replace('-', '', Security::uuidV4()), 0, 12);
        $ext = Security::extFromImageMime($decoded['mimeType']);
        $relPath = Security::writeUploadFile('invited_school_logos', $logoId . '.' . $ext, $decoded['bytes']);
        $nowIso = Security::isoNow();
        $publicUrl = '/api/voting/school-logos/' . $logoId;

        $oldRows = $pdo->prepare('SELECT `storage_path` FROM `invited_school_logos` WHERE `school_id` = ?');
        $oldRows->execute([$schoolId]);
        $toDelete = $oldRows->fetchAll();

        $pdo->beginTransaction();
        try {
            $pdo->prepare('DELETE FROM `invited_school_logos` WHERE `school_id` = ?')->execute([$schoolId]);
            $pdo->prepare(
                'INSERT INTO `invited_school_logos` (`id`, `school_id`, `mime_type`, `storage_path`, `data`, `created_at`)
                 VALUES (?, ?, ?, ?, ?, ?)'
            )->execute([$logoId, $schoolId, $decoded['mimeType'], $relPath, $decoded['bytes'], $nowIso]);
            $pdo->prepare('UPDATE `invited_schools` SET `logo_url` = ? WHERE `id` = ?')
                ->execute([$publicUrl, $schoolId]);
            $pdo->commit();
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            Security::deleteUploadFile($relPath);
            throw $e;
        }

        foreach ($toDelete as $old) {
            if (!empty($old['storage_path'])) {
                Security::deleteUploadFile((string)$old['storage_path']);
            }
        }
        return $publicUrl;
    }

    private static function deleteSchoolLogo(string $schoolId): void
    {
        $pdo = Database::pdo();
        $sel = $pdo->prepare('SELECT `school_name`, `logo_url` FROM `invited_schools` WHERE `id` = ? LIMIT 1');
        $sel->execute([$schoolId]);
        $existing = $sel->fetch();

        $oldRows = $pdo->prepare('SELECT `storage_path` FROM `invited_school_logos` WHERE `school_id` = ?');
        $oldRows->execute([$schoolId]);
        $toDelete = $oldRows->fetchAll();

        $pdo->beginTransaction();
        try {
            $pdo->prepare('DELETE FROM `invited_school_logos` WHERE `school_id` = ?')->execute([$schoolId]);
            $pdo->prepare("UPDATE `invited_schools` SET `logo_url` = '' WHERE `id` = ?")->execute([$schoolId]);

            if ($existing && !empty($existing['logo_url']) && str_starts_with((string)$existing['logo_url'], '/api/voting/school-logos/')) {
                $targetNorm = self::normalizeSchoolName((string)$existing['school_name']);
                $subs = $pdo->query('SELECT `id`, `school_name`, `school_logo_url` FROM `film_submissions`')->fetchAll();
                $upd = $pdo->prepare("UPDATE `film_submissions` SET `school_logo_url` = '' WHERE `id` = ?");
                foreach ($subs as $sub) {
                    if (self::normalizeSchoolName((string)$sub['school_name']) === $targetNorm
                        && (string)$sub['school_logo_url'] === (string)$existing['logo_url']) {
                        $upd->execute([(string)$sub['id']]);
                    }
                }
            }
            $pdo->commit();
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        foreach ($toDelete as $old) {
            if (!empty($old['storage_path'])) {
                Security::deleteUploadFile((string)$old['storage_path']);
            }
        }
    }

    // ------------------------------------------------------------------------
    // Optional legacy Email OTP helpers (active only if ENABLE_EMAIL_OTP=true)
    // ------------------------------------------------------------------------
    private static function verifySessionCookieValue(?string $rawCookie): ?string
    {
        if (!$rawCookie) {
            return null;
        }
        $dot = strpos($rawCookie, '.');
        if ($dot === false || $dot <= 0) {
            return null;
        }
        $sessionId = substr($rawCookie, 0, $dot);
        $sig = substr($rawCookie, $dot + 1);
        if (!preg_match('/^[a-f0-9-]+$/i', $sessionId) || !preg_match('/^[a-f0-9]{64}$/i', $sig)) {
            return null;
        }
        $expected = Security::hmacHash('cookie', $sessionId);
        return hash_equals($expected, strtolower($sig)) ? $sessionId : null;
    }

    private static function signSessionCookieValue(string $sessionId): string
    {
        return $sessionId . '.' . Security::hmacHash('cookie', $sessionId);
    }

    /** @return array<string, mixed> */
    private static function emptyVoterSession(): array
    {
        return [
            'verified' => false,
            'maskedEmail' => null,
            'schoolName' => null,
            'hasVoted' => false,
            'votedFilmTitle' => null,
            'votedSchoolName' => null,
        ];
    }

    /** @return array<string, mixed> */
    private static function getVoterSessionState(?string $sessionId): array
    {
        if (!$sessionId) {
            return self::emptyVoterSession();
        }
        $stmt = Database::pdo()->prepare(
            'SELECT vs.`email_hash`, vs.`masked_email`, vs.`school_name`, vs.`expires_at`, vs.`voted`, vs.`voted_film_id`,
                    fs.`title` AS `film_title`, fs.`school_name` AS `film_school_name`
             FROM `voter_sessions` vs
             LEFT JOIN `film_submissions` fs ON fs.`id` = vs.`voted_film_id`
             WHERE vs.`id` = ? LIMIT 1'
        );
        $stmt->execute([$sessionId]);
        $row = $stmt->fetch();
        if (!$row) {
            return self::emptyVoterSession();
        }
        if (((int)$row['voted']) === 1) {
            return [
                'verified' => true,
                'maskedEmail' => (string)$row['masked_email'],
                'schoolName' => (string)$row['school_name'],
                'hasVoted' => true,
                'votedFilmTitle' => $row['film_title'] ?: null,
                'votedSchoolName' => $row['film_school_name'] ?: null,
            ];
        }
        if (Security::nowMs() > (int)$row['expires_at']) {
            return self::emptyVoterSession();
        }
        $votedStmt = Database::pdo()->prepare('SELECT `id` FROM `votes` WHERE `email_hash` = ? LIMIT 1');
        $votedStmt->execute([(string)$row['email_hash']]);
        return [
            'verified' => true,
            'maskedEmail' => (string)$row['masked_email'],
            'schoolName' => (string)$row['school_name'],
            'hasVoted' => (bool)$votedStmt->fetch(),
            'votedFilmTitle' => null,
            'votedSchoolName' => null,
        ];
    }

    /** @param array<string, mixed> $params @return array<string, mixed> */
    private static function checkVoterEligibility(array $params): array
    {
        $normalized = Security::normalizeEmail((string)($params['email'] ?? ''));
        if (!Security::isValidEmail($normalized)) {
            return ['ok' => false, 'status' => 400, 'reason' => 'Please enter a valid email address.'];
        }
        if (self::isOrganizingSchoolEmail($normalized)) {
            return [
                'ok' => false,
                'status' => 403,
                'reason' => 'Students from the organizing school (Bandaranayaka Maha Vidyalaya) are excluded from public voting.',
            ];
        }
        $schoolNameParam = trim((string)($params['schoolName'] ?? ''));
        if ($schoolNameParam !== '' && self::isOrganizingSchoolName($schoolNameParam)) {
            return [
                'ok' => false,
                'status' => 403,
                'reason' => 'Students from the organizing school (Bandaranayaka Maha Vidyalaya) are excluded from public voting.',
            ];
        }

        $pdo = Database::pdo();
        $settings = self::getSettings();
        $mode = $settings['eligibilityMode'];
        $emailHash = Security::hmacHash('email', $normalized);

        $existingVote = $pdo->prepare('SELECT `id` FROM `votes` WHERE `email_hash` = ? LIMIT 1');
        $existingVote->execute([$emailHash]);
        if ($existingVote->fetch()) {
            return ['ok' => false, 'status' => 409, 'reason' => 'A vote has already been recorded for this email address.'];
        }

        if ($mode === 'invited_school' || $mode === 'approved_list' || $mode === 'both') {
            $appStmt = $pdo->prepare(
                'SELECT a.`school_id`, a.`school_name`, s.`is_eligible`
                 FROM `approved_voters` a
                 LEFT JOIN `invited_schools` s ON s.`id` = a.`school_id`
                 WHERE a.`email_hash` = ? LIMIT 1'
            );
            $appStmt->execute([$emailHash]);
            $approved = $appStmt->fetch();
            if ($approved) {
                if (self::isOrganizingSchoolName((string)$approved['school_name'])) {
                    return ['ok' => false, 'status' => 403, 'reason' => 'Students from the organizing school are excluded from public voting.'];
                }
                if ($approved['is_eligible'] !== null && ((int)$approved['is_eligible']) === 0) {
                    return ['ok' => false, 'status' => 403, 'reason' => "Your school's voting eligibility is currently disabled."];
                }
                return ['ok' => true, 'schoolId' => (string)$approved['school_id'], 'schoolName' => (string)$approved['school_name']];
            }
            if ($mode === 'approved_list') {
                $cnt = (int)($pdo->query('SELECT COUNT(*) AS cnt FROM `approved_voters`')->fetch()['cnt'] ?? 0);
                return [
                    'ok' => false,
                    'status' => 403,
                    'reason' => $cnt === 0
                        ? 'Public voting is currently restricted to an empty approved voter list. Contact the InfraX organizers or switch verification mode to Invited Schools.'
                        : 'This email address is not on the approved voter list for invited schools.',
                ];
            }
        }

        if ($mode === 'invited_school') {
            $cleanSchoolId = trim((string)($params['schoolId'] ?? ''));
            $school = null;
            if ($cleanSchoolId !== '') {
                $st = $pdo->prepare('SELECT `id`, `school_name`, `invitation_code`, `is_eligible` FROM `invited_schools` WHERE `id` = ? LIMIT 1');
                $st->execute([$cleanSchoolId]);
                $school = $st->fetch() ?: null;
            } elseif ($schoolNameParam !== '') {
                $st = $pdo->prepare('SELECT `id`, `school_name`, `invitation_code`, `is_eligible` FROM `invited_schools` WHERE `normalized_name` = ? LIMIT 1');
                $st->execute([self::normalizeSchoolName($schoolNameParam)]);
                $school = $st->fetch() ?: null;
            }

            if (!$school) {
                return [
                    'ok' => false,
                    'status' => 403,
                    'reason' => ($cleanSchoolId !== '' || $schoolNameParam !== '')
                        ? 'Selected school is not on the eligible invited schools list.'
                        : 'Please select your eligible invited school to continue email verification.',
                ];
            }
            if (self::isOrganizingSchoolName((string)$school['school_name'])) {
                return ['ok' => false, 'status' => 403, 'reason' => 'Students from the organizing school (Bandaranayaka Maha Vidyalaya) are excluded from public voting.'];
            }
            if (((int)$school['is_eligible']) !== 1) {
                return ['ok' => false, 'status' => 403, 'reason' => 'Voting for the selected school is currently disabled.'];
            }
            return ['ok' => true, 'schoolId' => (string)$school['id'], 'schoolName' => (string)$school['school_name']];
        }

        if ($mode === 'invitation_code' || $mode === 'both') {
            $cleanSchoolId = trim((string)($params['schoolId'] ?? ''));
            $cleanCode = strtoupper(trim((string)($params['invitationCode'] ?? '')));
            if ($cleanSchoolId === '' || $cleanCode === '') {
                return [
                    'ok' => false,
                    'status' => 403,
                    'reason' => $mode === 'both'
                        ? 'Your email was not found on the pre-approved list. Select your invited school and enter your school invitation code.'
                        : 'Please select your invited school and enter your school invitation code.',
                ];
            }
            $st = $pdo->prepare('SELECT `id`, `school_name`, `invitation_code`, `is_eligible` FROM `invited_schools` WHERE `id` = ? LIMIT 1');
            $st->execute([$cleanSchoolId]);
            $school = $st->fetch();
            if (!$school || self::isOrganizingSchoolName((string)$school['school_name'])) {
                return ['ok' => false, 'status' => 403, 'reason' => 'Selected school is not eligible for public voting.'];
            }
            if (((int)$school['is_eligible']) !== 1) {
                return ['ok' => false, 'status' => 403, 'reason' => 'Voting for the selected school is currently disabled.'];
            }
            if (!hash_equals(strtoupper((string)$school['invitation_code']), $cleanCode)) {
                return ['ok' => false, 'status' => 403, 'reason' => 'Invalid school invitation code. Please check with your school coordinator.'];
            }
            return ['ok' => true, 'schoolId' => (string)$school['id'], 'schoolName' => (string)$school['school_name']];
        }

        return ['ok' => false, 'status' => 403, 'reason' => 'This email address is not eligible to vote in the InfraX Short Film Competition.'];
    }

    /** @return array<string, mixed> */
    private static function createOtpChallenge(string $email, string $schoolId, string $schoolName): array
    {
        $pdo = Database::pdo();
        $emailHash = Security::hmacHash('email', Security::normalizeEmail($email));
        $now = Security::nowMs();

        $latestStmt = $pdo->prepare(
            'SELECT `resend_available_at` FROM `otp_challenges`
             WHERE `email_hash` = ? AND `consumed` = 0
             ORDER BY `created_at` DESC LIMIT 1'
        );
        $latestStmt->execute([$emailHash]);
        $latest = $latestStmt->fetch();
        if ($latest && $now < (int)$latest['resend_available_at']) {
            $waitSec = (int)ceil(((int)$latest['resend_available_at'] - $now) / 1000);
            return [
                'ok' => false,
                'status' => 429,
                'reason' => "Please wait {$waitSec} seconds before requesting another verification code.",
                'retryAfterSeconds' => $waitSec,
            ];
        }

        $oneHourAgo = $now - 3600000;
        $cntStmt = $pdo->prepare('SELECT COUNT(*) AS cnt FROM `otp_challenges` WHERE `email_hash` = ? AND `created_at` >= ?');
        $cntStmt->execute([$emailHash, $oneHourAgo]);
        $recentCnt = (int)($cntStmt->fetch()['cnt'] ?? 0);
        if ($recentCnt >= self::OTP_MAX_REQUESTS_PER_HOUR) {
            return [
                'ok' => false,
                'status' => 429,
                'reason' => 'Too many verification code requests for this email. Please try again later.',
            ];
        }

        $challengeId = Security::uuidV4();
        $otpCode = (string)random_int(100000, 999999);
        $codeHash = Security::hmacHash('otp', $challengeId . ':' . $otpCode);

        $pdo->prepare('UPDATE `otp_challenges` SET `consumed` = 1 WHERE `email_hash` = ? AND `consumed` = 0')
            ->execute([$emailHash]);
        $pdo->prepare(
            'INSERT INTO `otp_challenges`
             (`id`, `email_hash`, `code_hash`, `school_id`, `school_name`, `expires_at`, `resend_available_at`, `attempts`, `consumed`, `created_at`)
             VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?)'
        )->execute([
            $challengeId,
            $emailHash,
            $codeHash,
            $schoolId,
            $schoolName,
            $now + self::OTP_EXPIRY_MS,
            $now + self::OTP_RESEND_COOLDOWN_MS,
            $now,
        ]);

        return [
            'ok' => true,
            'challengeId' => $challengeId,
            'otpCode' => $otpCode,
            'expiresInSeconds' => (int)floor(self::OTP_EXPIRY_MS / 1000),
            'cooldownSeconds' => (int)floor(self::OTP_RESEND_COOLDOWN_MS / 1000),
        ];
    }

    /** @return array<string, mixed> */
    private static function verifyOtpAndCreateSession(string $email, string $code): array
    {
        $norm = Security::normalizeEmail($email);
        $cleanCode = trim($code);
        if (!Security::isValidEmail($norm) || !preg_match('/^\d{6}$/', $cleanCode)) {
            return ['ok' => false, 'status' => 400, 'reason' => 'Enter a valid email address and the 6-digit verification code.'];
        }

        $pdo = Database::pdo();
        $emailHash = Security::hmacHash('email', $norm);
        $now = Security::nowMs();

        $st = $pdo->prepare(
            'SELECT `id`, `code_hash`, `school_id`, `school_name`, `expires_at`, `attempts`
             FROM `otp_challenges`
             WHERE `email_hash` = ? AND `consumed` = 0
             ORDER BY `created_at` DESC LIMIT 1'
        );
        $st->execute([$emailHash]);
        $challenge = $st->fetch();
        if (!$challenge) {
            return ['ok' => false, 'status' => 400, 'reason' => 'No active verification code found. Please request a new code.'];
        }

        $challengeId = (string)$challenge['id'];
        if ($now > (int)$challenge['expires_at']) {
            $pdo->prepare('UPDATE `otp_challenges` SET `consumed` = 1 WHERE `id` = ?')->execute([$challengeId]);
            return ['ok' => false, 'status' => 400, 'reason' => 'This verification code has expired. Please request a new code.'];
        }

        $attempts = (int)$challenge['attempts'];
        if ($attempts >= self::OTP_MAX_ATTEMPTS) {
            $pdo->prepare('UPDATE `otp_challenges` SET `consumed` = 1 WHERE `id` = ?')->execute([$challengeId]);
            return ['ok' => false, 'status' => 429, 'reason' => 'Maximum verification attempts exceeded. Please request a new code.'];
        }

        $candidateHash = Security::hmacHash('otp', $challengeId . ':' . $cleanCode);
        if (!hash_equals(strtolower((string)$challenge['code_hash']), strtolower($candidateHash))) {
            $nextAttempts = $attempts + 1;
            if ($nextAttempts >= self::OTP_MAX_ATTEMPTS) {
                $pdo->prepare('UPDATE `otp_challenges` SET `attempts` = ?, `consumed` = 1 WHERE `id` = ?')->execute([$nextAttempts, $challengeId]);
                return ['ok' => false, 'status' => 429, 'reason' => 'Too many invalid attempts. Please request a new verification code.'];
            }
            $pdo->prepare('UPDATE `otp_challenges` SET `attempts` = ? WHERE `id` = ?')->execute([$nextAttempts, $challengeId]);
            $rem = self::OTP_MAX_ATTEMPTS - $nextAttempts;
            return ['ok' => false, 'status' => 400, 'reason' => "Invalid verification code. {$rem} attempt(s) remaining."];
        }

        $dup = $pdo->prepare('SELECT `id` FROM `votes` WHERE `email_hash` = ? LIMIT 1');
        $dup->execute([$emailHash]);
        if ($dup->fetch()) {
            $pdo->prepare('UPDATE `otp_challenges` SET `consumed` = 1 WHERE `id` = ?')->execute([$challengeId]);
            return ['ok' => false, 'status' => 409, 'reason' => 'A vote has already been recorded for this email address.'];
        }

        $sessionId = Security::uuidV4();
        $masked = Security::maskEmail($norm);
        $expiresAt = $now + 1800000;

        $pdo->beginTransaction();
        try {
            $pdo->prepare('UPDATE `otp_challenges` SET `consumed` = 1 WHERE `id` = ?')->execute([$challengeId]);
            $pdo->prepare(
                'INSERT INTO `voter_sessions`
                 (`id`, `email_hash`, `masked_email`, `school_id`, `school_name`, `expires_at`, `voted`, `voted_film_id`, `created_at`)
                 VALUES (?, ?, ?, ?, ?, ?, 0, NULL, ?)'
            )->execute([
                $sessionId,
                $emailHash,
                $masked,
                (string)$challenge['school_id'],
                (string)$challenge['school_name'],
                $expiresAt,
                $now,
            ]);
            $pdo->commit();
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return [
            'ok' => true,
            'sessionId' => $sessionId,
            'cookieValue' => self::signSessionCookieValue($sessionId),
            'sessionState' => [
                'verified' => true,
                'maskedEmail' => $masked,
                'schoolName' => (string)$challenge['school_name'],
                'hasVoted' => false,
                'votedFilmTitle' => null,
                'votedSchoolName' => null,
            ],
        ];
    }

    /** @return array<string, mixed> */
    private static function castOtpSessionVote(string $sessionId, string $filmId): array
    {
        $settings = self::getSettings();
        $windowStatus = self::computeStatus($settings);
        if ($windowStatus !== 'open') {
            return [
                'ok' => false,
                'status' => 403,
                'reason' => $windowStatus === 'upcoming'
                    ? 'Public voting has not opened yet.'
                    : 'Public voting is currently closed.',
            ];
        }

        $pdo = Database::pdo();
        $st = $pdo->prepare(
            'SELECT `id`, `email_hash`, `masked_email`, `school_id`, `school_name`, `expires_at`, `voted`
             FROM `voter_sessions` WHERE `id` = ? LIMIT 1'
        );
        $st->execute([$sessionId]);
        $session = $st->fetch();
        $now = Security::nowMs();

        if (!$session || $now > (int)$session['expires_at']) {
            return ['ok' => false, 'status' => 401, 'reason' => 'Your email verification session has expired. Please verify your email again.'];
        }
        if (self::isOrganizingSchoolName((string)$session['school_name'])) {
            return ['ok' => false, 'status' => 403, 'reason' => 'Students from the organizing school are excluded from public voting.'];
        }
        if (((int)$session['voted']) === 1) {
            return ['ok' => false, 'status' => 409, 'reason' => 'Your vote has already been recorded.'];
        }

        $fst = $pdo->prepare('SELECT `id`, `school_name`, `title`, `enabled` FROM `film_submissions` WHERE `id` = ? LIMIT 1');
        $fst->execute([$filmId]);
        $film = $fst->fetch();
        if (!$film || ((int)$film['enabled']) !== 1) {
            return ['ok' => false, 'status' => 404, 'reason' => 'Selected short film submission is not available for voting.'];
        }

        $pdo->beginTransaction();
        try {
            $dup = $pdo->prepare('SELECT `id` FROM `votes` WHERE `email_hash` = ? LIMIT 1 FOR UPDATE');
            $dup->execute([(string)$session['email_hash']]);
            if ($dup->fetch()) {
                $pdo->prepare('UPDATE `voter_sessions` SET `voted` = 1 WHERE `id` = ?')->execute([(string)$session['id']]);
                $pdo->commit();
                return ['ok' => false, 'status' => 409, 'reason' => 'A vote has already been recorded for this verified email address.'];
            }

            $pdo->prepare(
                'INSERT INTO `votes` (`id`, `film_id`, `email_hash`, `voter_uid`, `masked_email`, `school_id`, `school_name`, `created_at`)
                 VALUES (?, ?, ?, NULL, ?, ?, ?, ?)'
            )->execute([
                Security::uuidV4(),
                (string)$film['id'],
                (string)$session['email_hash'],
                (string)$session['masked_email'],
                (string)$session['school_id'],
                (string)$session['school_name'],
                $now,
            ]);
            $pdo->prepare('UPDATE `voter_sessions` SET `voted` = 1, `voted_film_id` = ? WHERE `id` = ?')
                ->execute([(string)$film['id'], (string)$session['id']]);
            $pdo->commit();
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return [
            'ok' => true,
            'sessionState' => [
                'verified' => true,
                'maskedEmail' => (string)$session['masked_email'],
                'schoolName' => (string)$session['school_name'],
                'hasVoted' => true,
                'votedFilmTitle' => (string)$film['title'],
                'votedSchoolName' => (string)$film['school_name'],
            ],
        ];
    }

    public static function handle(string $method, string $path): bool
    {
        // ====================================================================
        // PUBLIC VOTING ROUTES
        // ====================================================================
        if ($path === '/voting/public-state' && $method === 'GET') {
            Response::noStoreHeaders();
            try {
                self::ensureDefaults();
                $settings = self::getSettings();
                $votingStatus = self::computeStatus($settings);
                $submissions = self::getPublicSubmissions();
                $eligibleSchools = array_map(
                    static fn(array $s): array => [
                        'id' => $s['id'],
                        'schoolName' => $s['schoolName'],
                        'logoUrl' => $s['logoUrl'],
                    ],
                    self::listInvitedSchools(true)
                );

                $hostFromInvitedLogo = null;
                $allSchools = Database::pdo()->query(
                    "SELECT `school_name`, `logo_url` FROM `invited_schools` WHERE `logo_url` != ''"
                )->fetchAll();
                foreach ($allSchools as $sch) {
                    if (str_contains(strtolower(trim((string)$sch['school_name'])), 'bandaranayaka maha vidyalaya')) {
                        $hostFromInvitedLogo = (string)$sch['logo_url'];
                        break;
                    }
                }
                $hostSchoolLogoUrl = SchoolLogoModule::getHostSchoolLogoUrl() ?: $hostFromInvitedLogo;

                $session = self::emptyVoterSession();
                if (Config::bool('ENABLE_EMAIL_OTP', false) && !empty($_COOKIE['infrax_voter_session'])) {
                    $sid = self::verifySessionCookieValue((string)$_COOKIE['infrax_voter_session']);
                    if ($sid !== null) {
                        $session = self::getVoterSessionState($sid);
                    }
                }

                $publicResultsVisible = !empty($settings['publicResultsVisible']);

                Response::json([
                    'votingStatus' => $votingStatus,
                    'isOpen' => $votingStatus === 'open',
                    'opensAt' => $settings['opensAt'],
                    'closesAt' => $settings['closesAt'],
                    'eligibilityMode' => $settings['eligibilityMode'],
                    'publicResultsVisible' => $publicResultsVisible,
                    'publicResults' => $publicResultsVisible ? self::getPublicResultsSummary() : null,
                    'theme' => $settings['theme'],
                    'serverNow' => Security::isoNow(),
                    'hostSchoolLogoUrl' => $hostSchoolLogoUrl,
                    'eligibleSchools' => $eligibleSchools,
                    'submissions' => $submissions,
                    'session' => $session,
                ]);
            } catch (\Throwable $e) {
                error_log('Public voting state error: ' . $e->getMessage());
                Response::error('The voting database is temporarily unavailable. Please try again shortly.', 503);
            }
        }

        if (preg_match('#^/voting/thumbnails/([^/]+)$#', $path, $m) && $method === 'GET') {
            $thumbId = rawurldecode($m[1]);
            if (!preg_match('/^[a-zA-Z0-9_-]{4,64}$/', $thumbId)) {
                Response::text('Not found', 404);
            }
            $stmt = Database::pdo()->prepare('SELECT `mime_type`, `storage_path`, `data` FROM `submission_thumbnails` WHERE `id` = ? LIMIT 1');
            $stmt->execute([$thumbId]);
            $row = $stmt->fetch();
            if (!$row) {
                Response::text('Not found', 404);
            }
            $bytes = '';
            if (!empty($row['storage_path'])) {
                $abs = Security::resolveUploadPath((string)$row['storage_path']);
                if ($abs !== null && is_file($abs)) {
                    $read = file_get_contents($abs);
                    if (is_string($read)) {
                        $bytes = $read;
                    }
                }
            }
            if ($bytes === '' && !empty($row['data'])) {
                $bytes = (string)$row['data'];
            }
            if ($bytes === '') {
                Response::text('Not found', 404);
            }
            Response::binary($bytes, (string)$row['mime_type'], 200, false, false);
        }

        if (preg_match('#^/voting/school-logos/([^/]+)$#', $path, $m) && $method === 'GET') {
            $logoId = rawurldecode($m[1]);
            if (!preg_match('/^[a-zA-Z0-9_-]{4,64}$/', $logoId)) {
                Response::text('Not found', 404);
            }
            $stmt = Database::pdo()->prepare('SELECT `mime_type`, `storage_path`, `data` FROM `invited_school_logos` WHERE `id` = ? LIMIT 1');
            $stmt->execute([$logoId]);
            $row = $stmt->fetch();
            if (!$row) {
                Response::text('Not found', 404);
            }
            $bytes = '';
            if (!empty($row['storage_path'])) {
                $abs = Security::resolveUploadPath((string)$row['storage_path']);
                if ($abs !== null && is_file($abs)) {
                    $read = file_get_contents($abs);
                    if (is_string($read)) {
                        $bytes = $read;
                    }
                }
            }
            if ($bytes === '' && !empty($row['data'])) {
                $bytes = (string)$row['data'];
            }
            if ($bytes === '') {
                Response::text('Not found', 404);
            }
            $mime = (string)$row['mime_type'];
            Response::binary($bytes, $mime, 200, false, $mime === 'image/svg+xml');
        }

        if ($path === '/voting/google-status' && $method === 'GET') {
            Response::noStoreHeaders();
            $ip = Security::clientIp();
            if (Database::isRateLimited('gstatus:' . $ip, 40, 15 * 60 * 1000)) {
                Response::error('Too many status requests. Please wait a moment.', 429);
            }
            $token = Security::extractBearerToken();
            if ($token === null) {
                Response::error('Google Sign-In authentication is required.', 401);
            }
            try {
                self::ensureDefaults();
                $voter = FirebaseAuth::verifyGoogleVoterToken($token);
                $hasVoted = self::hasGoogleUserVoted($voter['uid'], $voter['email']);
                $votingStatus = self::computeStatus(self::getSettings());
                Response::json([
                    'ok' => true,
                    'hasVoted' => $hasVoted,
                    'votingStatus' => $votingStatus,
                    'maskedEmail' => Security::maskEmail($voter['email']),
                ]);
            } catch (\Throwable $e) {
                $msg = $e->getMessage();
                if ($msg === 'GOOGLE_PROVIDER_REQUIRED' || $msg === 'UNVERIFIED_GOOGLE_EMAIL') {
                    Response::error('Please sign in with a verified Google account to vote.', 403);
                }
                Response::error('Your Google sign-in session expired or is invalid. Please sign in again.', 401);
            }
        }

        if ($path === '/voting/google-preflight' && $method === 'POST') {
            $ip = Security::clientIp();
            if (Database::isRateLimited('gpreflight:' . $ip, 30, 15 * 60 * 1000)) {
                Response::error('Too many requests. Please wait a moment.', 429);
            }
            $token = Security::extractBearerToken();
            if ($token === null) {
                Response::error('Please sign in with Google before confirming your vote.', 401);
            }
            $body = Security::readJsonBody();
            $filmId = is_string($body['filmId'] ?? null) ? trim($body['filmId']) : '';
            if ($filmId === '' || !preg_match('/^[a-zA-Z0-9_-]{1,128}$/', $filmId)) {
                Response::error('Please select a valid short film entry.', 400);
            }

            try {
                self::ensureDefaults();
                $voter = FirebaseAuth::verifyGoogleVoterToken($token);
                $preflight = self::validateGooglePreflight($voter['uid'], $voter['email'], $filmId);
                if (empty($preflight['ok'])) {
                    Response::error((string)($preflight['reason'] ?? 'Unable to validate vote.'), (int)($preflight['status'] ?? 403));
                }
                Response::json([
                    'ok' => true,
                    'film' => $preflight['film'],
                ]);
            } catch (\Throwable $e) {
                $msg = $e->getMessage();
                if ($msg === 'GOOGLE_PROVIDER_REQUIRED' || $msg === 'UNVERIFIED_GOOGLE_EMAIL') {
                    Response::error('A verified Google account is required to vote.', 403);
                }
                Response::error('Your Google sign-in session expired or is invalid. Please sign in again.', 401);
            }
        }

        if ($path === '/voting/request-otp' && $method === 'POST') {
            if (!Config::bool('ENABLE_EMAIL_OTP', false)) {
                Response::error('Email OTP verification has been replaced by Google Sign-In.', 410);
            }
            $ip = Security::clientIp();
            if (Database::isRateLimited('otp_req:' . $ip, 15, 15 * 60 * 1000)) {
                Response::error('Too many verification code requests. Please try again shortly.', 429);
            }
            $body = Security::readJsonBody();
            $email = is_string($body['email'] ?? null) ? trim($body['email']) : '';
            $elig = self::checkVoterEligibility([
                'email' => $email,
                'schoolId' => is_string($body['schoolId'] ?? null) ? $body['schoolId'] : '',
                'schoolName' => is_string($body['schoolName'] ?? null) ? $body['schoolName'] : '',
                'invitationCode' => is_string($body['invitationCode'] ?? null) ? $body['invitationCode'] : '',
            ]);
            if (empty($elig['ok'])) {
                Response::error((string)$elig['reason'], (int)($elig['status'] ?? 403));
            }
            $challenge = self::createOtpChallenge($email, (string)$elig['schoolId'], (string)$elig['schoolName']);
            if (empty($challenge['ok'])) {
                Response::error((string)$challenge['reason'], (int)($challenge['status'] ?? 429));
            }
            $mail = Mailer::sendVotingOtpEmail($email, (string)$elig['schoolName'], (string)$challenge['otpCode']);
            if (empty($mail['sent'])) {
                Database::pdo()->prepare('DELETE FROM `otp_challenges` WHERE `id` = ?')->execute([(string)$challenge['challengeId']]);
                Response::error((string)($mail['error'] ?? 'Unable to send verification code email.'), 502);
            }
            Response::json([
                'ok' => true,
                'expiresInSeconds' => $challenge['expiresInSeconds'],
                'cooldownSeconds' => $challenge['cooldownSeconds'],
                'maskedEmail' => Security::maskEmail($email),
                'schoolName' => $elig['schoolName'],
            ]);
        }

        if ($path === '/voting/verify-otp' && $method === 'POST') {
            if (!Config::bool('ENABLE_EMAIL_OTP', false)) {
                Response::error('Email OTP verification has been replaced by Google Sign-In.', 410);
            }
            $ip = Security::clientIp();
            if (Database::isRateLimited('otp_ver:' . $ip, 25, 15 * 60 * 1000)) {
                Response::error('Too many verification attempts. Please try again later.', 429);
            }
            $body = Security::readJsonBody();
            $email = is_string($body['email'] ?? null) ? trim($body['email']) : '';
            $code = is_string($body['code'] ?? null) ? trim($body['code']) : '';
            $res = self::verifyOtpAndCreateSession($email, $code);
            if (empty($res['ok'])) {
                Response::error((string)$res['reason'], (int)($res['status'] ?? 400));
            }
            $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off');
            setcookie('infrax_voter_session', (string)$res['cookieValue'], [
                'expires' => time() + 1800,
                'path' => '/',
                'httponly' => true,
                'secure' => $isHttps,
                'samesite' => 'Lax',
            ]);
            Response::json(['ok' => true, 'session' => $res['sessionState']]);
        }

        if ($path === '/voting/cast' && $method === 'POST') {
            $ip = Security::clientIp();
            if (Database::isRateLimited('cast:' . $ip, 20, 15 * 60 * 1000)) {
                Response::error('Too many requests. Please wait a moment.', 429);
            }

            $token = Security::extractBearerToken();
            $body = Security::readJsonBody();
            $filmId = is_string($body['filmId'] ?? null) ? trim($body['filmId']) : '';

            if ($token === null && Config::bool('ENABLE_EMAIL_OTP', false) && !empty($_COOKIE['infrax_voter_session'])) {
                $sid = self::verifySessionCookieValue((string)$_COOKIE['infrax_voter_session']);
                if ($sid === null) {
                    Response::error('Your email verification session is invalid or expired.', 401);
                }
                if ($filmId === '' || !preg_match('/^[a-zA-Z0-9_-]{1,128}$/', $filmId)) {
                    Response::error('Please select a valid film submission.', 400);
                }
                $otpResult = self::castOtpSessionVote($sid, $filmId);
                if (empty($otpResult['ok'])) {
                    Response::error((string)$otpResult['reason'], (int)($otpResult['status'] ?? 400));
                }
                Response::json([
                    'ok' => true,
                    'hasVoted' => true,
                    'session' => $otpResult['sessionState'],
                    'message' => "Your vote has been successfully recorded for the InfraX 2027 People's Choice Award.",
                ]);
            }

            if ($token === null) {
                Response::error('Google Sign-In authentication is required before submitting your vote.', 401);
            }
            if ($filmId === '' || !preg_match('/^[a-zA-Z0-9_-]{1,128}$/', $filmId)) {
                Response::error('Please select a valid film submission.', 400);
            }

            try {
                self::ensureDefaults();
                $voter = FirebaseAuth::verifyGoogleVoterToken($token);
                $result = self::castGoogleVerifiedVote($voter['uid'], $voter['email'], $filmId);
                if (empty($result['ok'])) {
                    Response::error((string)($result['reason'] ?? 'Unable to record vote.'), (int)($result['status'] ?? 409));
                }
                Response::json([
                    'ok' => true,
                    'hasVoted' => true,
                    'maskedEmail' => Security::maskEmail($voter['email']),
                    'message' => "Your vote has been successfully recorded for the InfraX 2027 People's Choice Award.",
                ]);
            } catch (\Throwable $e) {
                $msg = $e->getMessage();
                if ($msg === 'GOOGLE_PROVIDER_REQUIRED' || $msg === 'UNVERIFIED_GOOGLE_EMAIL') {
                    Response::error('A verified Google account is required to cast a vote.', 403);
                }
                Response::error('Your Google sign-in session expired or is invalid. Please sign in again.', 401);
            }
        }

        if ($path === '/voting/logout-session' && $method === 'POST') {
            if (!empty($_COOKIE['infrax_voter_session'])) {
                $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off');
                setcookie('infrax_voter_session', '', [
                    'expires' => time() - 3600,
                    'path' => '/',
                    'httponly' => true,
                    'secure' => $isHttps,
                    'samesite' => 'Lax',
                ]);
            }
            Response::json(['ok' => true]);
        }

        // ====================================================================
        // ADMIN VOTING MANAGEMENT ROUTES
        // ====================================================================
        if ($path === '/admin/voting/overview' && $method === 'GET') {
            FirebaseAuth::requireAdmin();
            Response::noStoreHeaders();
            self::ensureDefaults();

            $settings = self::getSettings();
            Response::json([
                'settings' => $settings,
                'votingStatus' => self::computeStatus($settings),
                'emailDelivery' => [
                    'configured' => true,
                    'provider' => 'google',
                ],
                'submissions' => self::getAdminSubmissionsWithScores(),
                'schools' => self::listInvitedSchools(false),
                'voters' => self::listApprovedVoters(),
                'voteRecords' => self::listRecordedVotes(200),
                'auditLogs' => self::listAuditLogs(60),
                'dailyActivity' => self::getDailyActivity(14),
            ]);
        }

        if ($path === '/admin/voting/settings' && $method === 'PUT') {
            $admin = FirebaseAuth::requireAdmin();
            try {
                $body = Security::readJsonBody();
                $updated = self::updateSettings($body);
                $statusSummary = self::computeStatus($updated);
                $scheduleParts = [];
                if ($updated['opensAt']) {
                    $scheduleParts[] = 'Opens: ' . $updated['opensAt'];
                }
                if ($updated['closesAt']) {
                    $scheduleParts[] = 'Closes: ' . $updated['closesAt'];
                }
                $details = 'Status: ' . $statusSummary
                    . ($scheduleParts !== [] ? (', ' . implode(', ', $scheduleParts)) : '')
                    . ', Mode: ' . $updated['eligibilityMode']
                    . ', ManualPaused: ' . ($updated['manualPaused'] ? 'true' : 'false')
                    . ', PublicResults: ' . (!empty($updated['publicResultsVisible']) ? 'true' : 'false');

                self::recordAuditLog('Updated Voting Settings', $admin['email'], $details);
                self::invalidateHydrationCache();
                Response::json([
                    'ok' => true,
                    'settings' => $updated,
                    'votingStatus' => $statusSummary,
                ]);
            } catch (\Throwable $e) {
                Response::error($e->getMessage() ?: 'Unable to update voting settings.', 400);
            }
        }

        if ($path === '/admin/voting/submissions' && $method === 'POST') {
            $admin = FirebaseAuth::requireAdmin();
            try {
                self::ensureDefaults();
                $body = Security::readJsonBody();
                $schoolName = mb_substr(trim((string)($body['schoolName'] ?? '')), 0, 140);
                $title = mb_substr(trim((string)($body['title'] ?? '')), 0, 140);
                if ($schoolName === '' || $title === '') {
                    Response::error('School name and film title are required.', 400);
                }

                $pdo = Database::pdo();
                $maxOrder = (int)($pdo->query('SELECT COALESCE(MAX(`display_order`), 0) AS m FROM `film_submissions`')->fetch()['m'] ?? 0);
                $id = 'film_' . substr(Security::uuidV4(), 0, 8);
                $nowIso = Security::isoNow();
                $enabled = array_key_exists('enabled', $body) ? ($body['enabled'] !== false) : true;
                $score = max(0.0, min(100.0, (float)($body['judgesScore'] ?? 0)));

                $pdo->prepare(
                    'INSERT INTO `film_submissions`
                     (`id`, `school_name`, `school_logo_url`, `title`, `description`, `video_url`, `thumbnail_url`, `enabled`, `judges_score`, `display_order`, `created_at`, `updated_at`)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
                )->execute([
                    $id,
                    $schoolName,
                    mb_substr(trim((string)($body['schoolLogoUrl'] ?? '')), 0, 500),
                    $title,
                    mb_substr(trim((string)($body['description'] ?? '')), 0, 500),
                    mb_substr(trim((string)($body['videoUrl'] ?? '')), 0, 500),
                    mb_substr(trim((string)($body['thumbnailUrl'] ?? '')), 0, 500),
                    $enabled ? 1 : 0,
                    round($score, 2),
                    $maxOrder + 1,
                    $nowIso,
                    $nowIso,
                ]);

                if ($enabled) {
                    self::ensureSubmissionSchoolInInvitedSchools($schoolName);
                }

                $created = null;
                foreach (self::getAdminSubmissionsWithScores() as $sub) {
                    if ($sub['id'] === $id) {
                        $created = $sub;
                        break;
                    }
                }
                self::recordAuditLog('Added Film Submission', $admin['email'], "\"{$title}\" ({$schoolName})");
                self::invalidateHydrationCache();
                Response::json(['ok' => true, 'submission' => $created], 201);
            } catch (\Throwable $e) {
                Response::error($e->getMessage() ?: 'Unable to add submission.', 400);
            }
        }

        if (preg_match('#^/admin/voting/submissions/([^/]+)$#', $path, $m)) {
            $id = rawurldecode($m[1]);
            if ($method === 'PUT') {
                $admin = FirebaseAuth::requireAdmin();
                try {
                    $pdo = Database::pdo();
                    $st = $pdo->prepare('SELECT * FROM `film_submissions` WHERE `id` = ? LIMIT 1');
                    $st->execute([$id]);
                    $existing = $st->fetch();
                    if (!$existing) {
                        Response::error('Short film submission not found.', 404);
                    }

                    $body = Security::readJsonBody();
                    $schoolName = array_key_exists('schoolName', $body)
                        ? mb_substr(trim((string)$body['schoolName']), 0, 140)
                        : (string)$existing['school_name'];
                    $title = array_key_exists('title', $body)
                        ? mb_substr(trim((string)$body['title']), 0, 140)
                        : (string)$existing['title'];
                    if ($schoolName === '' || $title === '') {
                        Response::error('School name and film title cannot be empty.', 400);
                    }

                    $schoolLogoUrl = array_key_exists('schoolLogoUrl', $body)
                        ? mb_substr(trim((string)($body['schoolLogoUrl'] ?? '')), 0, 500)
                        : (string)$existing['school_logo_url'];
                    $description = array_key_exists('description', $body)
                        ? mb_substr(trim((string)($body['description'] ?? '')), 0, 500)
                        : (string)$existing['description'];
                    $videoUrl = array_key_exists('videoUrl', $body)
                        ? mb_substr(trim((string)($body['videoUrl'] ?? '')), 0, 500)
                        : (string)$existing['video_url'];
                    $thumbnailUrl = array_key_exists('thumbnailUrl', $body)
                        ? mb_substr(trim((string)($body['thumbnailUrl'] ?? '')), 0, 500)
                        : (string)$existing['thumbnail_url'];
                    $enabled = array_key_exists('enabled', $body)
                        ? (!empty($body['enabled']) ? 1 : 0)
                        : (int)$existing['enabled'];

                    if (array_key_exists('judgesScore', $body)) {
                        if (!is_numeric($body['judgesScore'])) {
                            Response::error('Judges score must be between 0 and 100.', 400);
                        }
                        $rawScore = (float)$body['judgesScore'];
                        if ($rawScore < 0 || $rawScore > 100) {
                            Response::error('Judges score must be between 0 and 100.', 400);
                        }
                        $judgesScore = round($rawScore, 2);
                    } else {
                        $judgesScore = round((float)$existing['judges_score'], 2);
                    }

                    $displayOrder = array_key_exists('displayOrder', $body) && is_numeric($body['displayOrder'])
                        ? (int)$body['displayOrder']
                        : (int)$existing['display_order'];

                    $pdo->prepare(
                        'UPDATE `film_submissions`
                         SET `school_name` = ?, `school_logo_url` = ?, `title` = ?, `description` = ?, `video_url` = ?, `thumbnail_url` = ?,
                             `enabled` = ?, `judges_score` = ?, `display_order` = ?, `updated_at` = ?
                         WHERE `id` = ?'
                    )->execute([
                        $schoolName,
                        $schoolLogoUrl,
                        $title,
                        $description,
                        $videoUrl,
                        $thumbnailUrl,
                        $enabled,
                        $judgesScore,
                        $displayOrder,
                        Security::isoNow(),
                        $id,
                    ]);

                    $updated = null;
                    foreach (self::getAdminSubmissionsWithScores() as $sub) {
                        if ($sub['id'] === $id) {
                            $updated = $sub;
                            break;
                        }
                    }

                    self::recordAuditLog(
                        array_key_exists('judgesScore', $body) ? 'Updated Judges Score' : 'Updated Film Submission',
                        $admin['email'],
                        array_key_exists('judgesScore', $body)
                            ? "\"{$title}\" ({$schoolName}) · Judges Score: {$judgesScore}/100"
                            : "\"{$title}\" ({$schoolName}) · " . ($enabled === 1 ? 'Enabled' : 'Disabled')
                    );
                    self::invalidateHydrationCache();
                    Response::json(['ok' => true, 'submission' => $updated]);
                } catch (\Throwable $e) {
                    Response::error($e->getMessage() ?: 'Unable to update submission.', 400);
                }
            }

            if ($method === 'DELETE') {
                $admin = FirebaseAuth::requireAdmin();
                try {
                    $pdo = Database::pdo();
                    $st = $pdo->prepare('SELECT `id`, `title`, `school_name` FROM `film_submissions` WHERE `id` = ? LIMIT 1');
                    $st->execute([$id]);
                    $target = $st->fetch();
                    if (!$target) {
                        Response::error('Short film submission not found.', 404);
                    }

                    $thStmt = $pdo->prepare('SELECT `storage_path` FROM `submission_thumbnails` WHERE `submission_id` = ?');
                    $thStmt->execute([$id]);
                    $thumbs = $thStmt->fetchAll();

                    $pdo->beginTransaction();
                    try {
                        $pdo->prepare('DELETE FROM `submission_thumbnails` WHERE `submission_id` = ?')->execute([$id]);
                        $pdo->prepare('DELETE FROM `votes` WHERE `film_id` = ?')->execute([$id]);
                        $pdo->prepare('DELETE FROM `film_submissions` WHERE `id` = ?')->execute([$id]);
                        $pdo->commit();
                    } catch (\Throwable $e) {
                        if ($pdo->inTransaction()) {
                            $pdo->rollBack();
                        }
                        throw $e;
                    }

                    foreach ($thumbs as $t) {
                        if (!empty($t['storage_path'])) {
                            Security::deleteUploadFile((string)$t['storage_path']);
                        }
                    }

                    self::recordAuditLog(
                        'Deleted Film Submission',
                        $admin['email'],
                        "\"{$target['title']}\" ({$target['school_name']})"
                    );
                    self::invalidateHydrationCache();
                    Response::json(['ok' => true]);
                } catch (\Throwable $e) {
                    Response::error($e->getMessage() ?: 'Unable to delete submission.', 400);
                }
            }
        }

        if (preg_match('#^/admin/voting/submissions/([^/]+)/thumbnail$#', $path, $m) && $method === 'POST') {
            $admin = FirebaseAuth::requireAdmin();
            $id = rawurldecode($m[1]);
            try {
                $body = Security::readJsonBody();
                $dataUrl = $body['dataUrl'] ?? null;
                if (!is_string($dataUrl) || trim($dataUrl) === '') {
                    Response::error('Thumbnail image payload is required.', 400);
                }
                $thumbnailUrl = self::saveSubmissionThumbnail($id, $dataUrl);
                self::recordAuditLog('Updated Film Thumbnail', $admin['email'], "Submission ID: {$id}");
                self::invalidateHydrationCache();
                Response::json(['ok' => true, 'thumbnailUrl' => $thumbnailUrl]);
            } catch (\Throwable $e) {
                Response::error($e->getMessage() ?: 'Unable to upload thumbnail.', 400);
            }
        }

        if ($path === '/admin/voting/schools' && $method === 'POST') {
            $admin = FirebaseAuth::requireAdmin();
            try {
                self::ensureDefaults();
                $body = Security::readJsonBody();
                $schoolName = mb_substr(trim((string)($body['schoolName'] ?? '')), 0, 140);
                if ($schoolName === '') {
                    Response::error('School name is required.', 400);
                }
                if (self::isOrganizingSchoolName($schoolName)) {
                    Response::error(
                        'Students from the organizing school (Bandaranayaka Maha Vidyalaya) are excluded from public voting and cannot be added as an eligible voting school.',
                        400
                    );
                }

                $norm = self::normalizeSchoolName($schoolName);
                $pdo = Database::pdo();
                $dup = $pdo->prepare('SELECT `id` FROM `invited_schools` WHERE `normalized_name` = ? LIMIT 1');
                $dup->execute([$norm]);
                if ($dup->fetch()) {
                    Response::error('This school is already listed in invited schools.', 400);
                }

                $code = (is_string($body['invitationCode'] ?? null) && trim($body['invitationCode']) !== '')
                    ? strtoupper(mb_substr(trim($body['invitationCode']), 0, 40))
                    : ('INFRAX-' . strtoupper(bin2hex(random_bytes(3))));
                $id = 'sch_' . substr(Security::uuidV4(), 0, 8);
                $isEligible = array_key_exists('isEligible', $body) ? ($body['isEligible'] !== false) : true;

                $pdo->prepare(
                    'INSERT INTO `invited_schools` (`id`, `school_name`, `normalized_name`, `invitation_code`, `logo_url`, `is_eligible`, `created_at`)
                     VALUES (?, ?, ?, ?, ?, ?, ?)'
                )->execute([$id, $schoolName, $norm, $code, '', $isEligible ? 1 : 0, Security::isoNow()]);

                $school = null;
                foreach (self::listInvitedSchools(false) as $s) {
                    if ($s['id'] === $id) {
                        $school = $s;
                        break;
                    }
                }
                self::recordAuditLog('Added Invited School', $admin['email'], "{$schoolName} ({$code})");
                self::invalidateHydrationCache();
                Response::json(['ok' => true, 'school' => $school], 201);
            } catch (\Throwable $e) {
                Response::error($e->getMessage() ?: 'Unable to add school.', 400);
            }
        }

        if (preg_match('#^/admin/voting/schools/([^/]+)$#', $path, $m)) {
            $id = rawurldecode($m[1]);
            if ($method === 'PUT') {
                $admin = FirebaseAuth::requireAdmin();
                try {
                    $pdo = Database::pdo();
                    $st = $pdo->prepare('SELECT * FROM `invited_schools` WHERE `id` = ? LIMIT 1');
                    $st->execute([$id]);
                    $existing = $st->fetch();
                    if (!$existing) {
                        Response::error('Invited school record not found.', 404);
                    }

                    $body = Security::readJsonBody();
                    $schoolName = array_key_exists('schoolName', $body)
                        ? mb_substr(trim((string)$body['schoolName']), 0, 140)
                        : (string)$existing['school_name'];
                    if ($schoolName === '') {
                        Response::error('School name cannot be empty.', 400);
                    }
                    if (self::isOrganizingSchoolName($schoolName)) {
                        Response::error('Bandaranayaka Maha Vidyalaya (organizing school) cannot be configured as an eligible voting school.', 400);
                    }

                    $norm = self::normalizeSchoolName($schoolName);
                    $code = array_key_exists('invitationCode', $body)
                        ? strtoupper(mb_substr(trim((string)$body['invitationCode']), 0, 40))
                        : (string)$existing['invitation_code'];
                    if ($code === '') {
                        Response::error('Invitation code cannot be empty.', 400);
                    }
                    $isEligible = array_key_exists('isEligible', $body)
                        ? (!empty($body['isEligible']) ? 1 : 0)
                        : (int)$existing['is_eligible'];
                    $logoUrl = array_key_exists('logoUrl', $body)
                        ? mb_substr(trim((string)($body['logoUrl'] ?? '')), 0, 500)
                        : (string)$existing['logo_url'];

                    $pdo->prepare(
                        'UPDATE `invited_schools`
                         SET `school_name` = ?, `normalized_name` = ?, `invitation_code` = ?, `logo_url` = ?, `is_eligible` = ?
                         WHERE `id` = ?'
                    )->execute([$schoolName, $norm, $code, $logoUrl, $isEligible, $id]);

                    $school = null;
                    foreach (self::listInvitedSchools(false) as $s) {
                        if ($s['id'] === $id) {
                            $school = $s;
                            break;
                        }
                    }
                    self::recordAuditLog(
                        'Updated Invited School',
                        $admin['email'],
                        $schoolName . ' · ' . ($isEligible === 1 ? 'Eligible' : 'Disabled')
                    );
                    self::invalidateHydrationCache();
                    Response::json(['ok' => true, 'school' => $school]);
                } catch (\Throwable $e) {
                    Response::error($e->getMessage() ?: 'Unable to update school.', 400);
                }
            }

            if ($method === 'DELETE') {
                $admin = FirebaseAuth::requireAdmin();
                $pdo = Database::pdo();
                $st = $pdo->prepare('SELECT `school_name` FROM `invited_schools` WHERE `id` = ? LIMIT 1');
                $st->execute([$id]);
                $target = $st->fetch();

                $logoRows = $pdo->prepare('SELECT `storage_path` FROM `invited_school_logos` WHERE `school_id` = ?');
                $logoRows->execute([$id]);
                $toDelete = $logoRows->fetchAll();

                $pdo->beginTransaction();
                try {
                    $pdo->prepare('DELETE FROM `invited_school_logos` WHERE `school_id` = ?')->execute([$id]);
                    $pdo->prepare('DELETE FROM `invited_schools` WHERE `id` = ?')->execute([$id]);
                    $pdo->commit();
                } catch (\Throwable $e) {
                    if ($pdo->inTransaction()) {
                        $pdo->rollBack();
                    }
                    Response::error('Unable to remove invited school.', 400);
                }
                foreach ($toDelete as $old) {
                    if (!empty($old['storage_path'])) {
                        Security::deleteUploadFile((string)$old['storage_path']);
                    }
                }
                self::recordAuditLog('Removed Invited School', $admin['email'], $target ? (string)$target['school_name'] : "ID: {$id}");
                self::invalidateHydrationCache();
                Response::json(['ok' => true]);
            }
        }

        if (preg_match('#^/admin/voting/schools/([^/]+)/logo$#', $path, $m)) {
            $schoolId = rawurldecode($m[1]);
            if ($method === 'POST') {
                $admin = FirebaseAuth::requireAdmin();
                try {
                    $body = Security::readJsonBody();
                    $dataUrl = $body['dataUrl'] ?? null;
                    if (!is_string($dataUrl) || trim($dataUrl) === '') {
                        Response::error('School logo image payload is required.', 400);
                    }
                    $logoUrl = self::saveSchoolLogo($schoolId, $dataUrl);
                    $st = Database::pdo()->prepare('SELECT `school_name` FROM `invited_schools` WHERE `id` = ? LIMIT 1');
                    $st->execute([$schoolId]);
                    $target = $st->fetch();
                    self::recordAuditLog('Uploaded School Logo', $admin['email'], $target ? (string)$target['school_name'] : "School ID: {$schoolId}");
                    self::invalidateHydrationCache();
                    Response::json(['ok' => true, 'logoUrl' => $logoUrl]);
                } catch (\Throwable $e) {
                    Response::error($e->getMessage() ?: 'Unable to upload school logo.', 400);
                }
            }

            if ($method === 'DELETE') {
                $admin = FirebaseAuth::requireAdmin();
                try {
                    $st = Database::pdo()->prepare('SELECT `school_name` FROM `invited_schools` WHERE `id` = ? LIMIT 1');
                    $st->execute([$schoolId]);
                    $target = $st->fetch();
                    self::deleteSchoolLogo($schoolId);
                    self::recordAuditLog('Removed School Logo', $admin['email'], $target ? (string)$target['school_name'] : "School ID: {$schoolId}");
                    self::invalidateHydrationCache();
                    Response::json(['ok' => true]);
                } catch (\Throwable $e) {
                    Response::error($e->getMessage() ?: 'Unable to remove school logo.', 400);
                }
            }
        }

        if ($path === '/admin/voting/voters' && $method === 'POST') {
            $admin = FirebaseAuth::requireAdmin();
            try {
                $body = Security::readJsonBody();
                $schoolId = is_string($body['schoolId'] ?? null) ? trim($body['schoolId']) : '';
                $rawEmails = is_array($body['emails'] ?? null) ? $body['emails'] : [];

                $pdo = Database::pdo();
                $st = $pdo->prepare('SELECT `id`, `school_name` FROM `invited_schools` WHERE `id` = ? LIMIT 1');
                $st->execute([$schoolId]);
                $school = $st->fetch();
                if (!$school) {
                    Response::error('Please select a valid invited school.', 400);
                }
                if (self::isOrganizingSchoolName((string)$school['school_name'])) {
                    Response::error('Organizing school voters cannot be added.', 400);
                }

                $ins = $pdo->prepare(
                    'INSERT IGNORE INTO `approved_voters`
                     (`id`, `email_normalized`, `email_hash`, `masked_email`, `school_id`, `school_name`, `created_at`)
                     VALUES (?, ?, ?, ?, ?, ?, ?)'
                );
                $added = 0;
                $skipped = 0;
                $nowIso = Security::isoNow();
                foreach ($rawEmails as $raw) {
                    if (!is_string($raw)) {
                        continue;
                    }
                    $email = Security::normalizeEmail($raw);
                    if (!Security::isValidEmail($email)) {
                        $skipped++;
                        continue;
                    }
                    $ins->execute([
                        'vtr_' . substr(Security::uuidV4(), 0, 10),
                        $email,
                        Security::hmacHash('email', $email),
                        Security::maskEmail($email),
                        (string)$school['id'],
                        (string)$school['school_name'],
                        $nowIso,
                    ]);
                    if ($ins->rowCount() > 0) {
                        $added++;
                    } else {
                        $skipped++;
                    }
                }

                self::recordAuditLog('Added Approved Voters', $admin['email'], "Added {$added}, skipped {$skipped}");
                Response::json(['ok' => true, 'added' => $added, 'skipped' => $skipped], 201);
            } catch (\Throwable $e) {
                Response::error($e->getMessage() ?: 'Unable to add approved voters.', 400);
            }
        }

        if (preg_match('#^/admin/voting/voters/([^/]+)$#', $path, $m) && $method === 'DELETE') {
            $admin = FirebaseAuth::requireAdmin();
            $id = rawurldecode($m[1]);
            Database::pdo()->prepare('DELETE FROM `approved_voters` WHERE `id` = ?')->execute([$id]);
            self::recordAuditLog('Removed Approved Voter', $admin['email'], "Voter ID: {$id}");
            Response::json(['ok' => true]);
        }

        if ($path === '/admin/voting/export-csv' && $method === 'GET') {
            FirebaseAuth::requireAdmin();
            self::ensureDefaults();

            $submissions = self::getAdminSubmissionsWithScores();
            usort($submissions, static function (array $a, array $b): int {
                if ($b['voteCount'] !== $a['voteCount']) {
                    return $b['voteCount'] <=> $a['voteCount'];
                }
                return $b['judgesScore'] <=> $a['judgesScore'];
            });

            $header = implode(',', [
                "People's Choice Rank",
                'School Name',
                'Film Title',
                'Status',
                "People's Choice Votes",
                "People's Choice Share (%)",
                'Official Judges Score (/100)',
            ]);

            $lines = [$header];
            foreach ($submissions as $idx => $s) {
                $lines[] = implode(',', [
                    $idx + 1,
                    Security::csvCell((string)$s['schoolName']),
                    Security::csvCell((string)$s['title']),
                    $s['enabled'] ? 'Active' : 'Disabled',
                    (int)$s['voteCount'],
                    number_format((float)$s['votePercentage'], 2, '.', '') . '%',
                    number_format((float)$s['judgesScore'], 2, '.', ''),
                ]);
            }

            Response::csv(implode("\r\n", $lines), 'infrax-short-film-results.csv');
        }

        if ($path === '/admin/voting/reset-votes' && $method === 'POST') {
            $ip = Security::clientIp();
            if (Database::isRateLimited('resetvotes:' . $ip, 10, 15 * 60 * 1000)) {
                Response::error('Too many reset attempts. Please wait before trying again.', 429);
            }

            $admin = FirebaseAuth::requireAdmin();
            FirebaseAuth::assertFreshAdminReauth($admin, 300);

            $body = Security::readJsonBody();
            if (($body['warningAcknowledged'] ?? null) !== true) {
                Response::error('You must explicitly acknowledge the permanent vote deletion warning before proceeding.', 400);
            }
            if (($body['confirmationText'] ?? null) !== 'DELETE ALL VOTES') {
                Response::error('Exact confirmation phrase "DELETE ALL VOTES" is required.', 400);
            }

            $adminToken = Security::extractBearerToken();
            if ($adminToken === null) {
                Response::error('Administrator authentication token is required.', 401);
            }

            try {
                $dbSummary = self::resetAllVotingDataOnly();
                self::recordAuditLog(
                    'RESET ALL VOTES',
                    $admin['email'],
                    sprintf(
                        'Cleared %d MySQL ballot record(s), %d voter session(s), and %d OTP challenge(s). Preserved %d film(s) and %d school(s).',
                        $dbSummary['deletedSqliteVotes'],
                        $dbSummary['deletedVoterSessions'],
                        $dbSummary['deletedOtpChallenges'],
                        $dbSummary['preservedFilmCount'],
                        $dbSummary['preservedSchoolCount']
                    )
                );
                self::invalidateHydrationCache();
                Response::json(array_merge(
                    [
                        'ok' => true,
                        'deletedFirestoreVotes' => 0,
                        'deletedFirestoreVoterLocks' => 0,
                    ],
                    $dbSummary,
                    ['resetAt' => Security::isoNow()]
                ));
            } catch (\Throwable $e) {
                error_log('Voting-only reset failed: ' . $e->getMessage());
                Response::error($e->getMessage() ?: 'Unable to complete voting-only reset. Please try again.', 502);
            }
        }

        return false;
    }
}
