<?php
declare(strict_types=1);

namespace InfraX\Modules;

use InfraX\Database;
use InfraX\FirebaseAuth;
use InfraX\Mailer;
use InfraX\Response;
use InfraX\Security;

final class ParticipantModule
{
    public const COMPETITION_RULES = [
        'graphic-design' => [
            'id' => 'graphic-design',
            'code' => 'GD',
            'slug' => 'graphic-design',
            'title' => 'Graphic Design',
            'category' => 'Intra-School & Inter-School',
            'allowedCategories' => ['Intra-School', 'Inter-School'],
            'participationType' => 'Individual',
            'minGrade' => 9,
            'maxGrade' => 13,
            'minTeamMembers' => 0,
            'maxTeamMembers' => 0,
            'onePerSchool' => false,
            'requiresProductionRoles' => false,
            'teacherInfoMode' => 'none',
            'intraSchoolOnly' => false,
        ],
        'short-film' => [
            'id' => 'short-film',
            'code' => 'SF',
            'slug' => 'short-film',
            'title' => 'Short Film',
            'category' => 'Inter-School',
            'allowedCategories' => ['Inter-School'],
            'participationType' => 'Team',
            'minGrade' => 8,
            'maxGrade' => 13,
            'minTeamMembers' => 1,
            'maxTeamMembers' => 10,
            'onePerSchool' => true,
            'requiresProductionRoles' => true,
            'teacherInfoMode' => 'optional',
            'intraSchoolOnly' => false,
        ],
        'presentation-design' => [
            'id' => 'presentation-design',
            'code' => 'PD',
            'slug' => 'presentation-design',
            'title' => 'Presentation Design',
            'category' => 'Intra-School',
            'allowedCategories' => ['Intra-School'],
            'participationType' => 'Individual',
            'minGrade' => 8,
            'maxGrade' => 13,
            'minTeamMembers' => 0,
            'maxTeamMembers' => 0,
            'onePerSchool' => false,
            'requiresProductionRoles' => false,
            'teacherInfoMode' => 'none',
            'intraSchoolOnly' => true,
        ],
        'web-design' => [
            'id' => 'web-design',
            'code' => 'WD',
            'slug' => 'web-design',
            'title' => 'Web Design',
            'category' => 'Intra-School',
            'allowedCategories' => ['Intra-School'],
            'participationType' => 'Individual',
            'minGrade' => 8,
            'maxGrade' => 13,
            'minTeamMembers' => 0,
            'maxTeamMembers' => 0,
            'onePerSchool' => false,
            'requiresProductionRoles' => false,
            'teacherInfoMode' => 'none',
            'intraSchoolOnly' => true,
        ],
        'ict-quiz' => [
            'id' => 'ict-quiz',
            'code' => 'IQ',
            'slug' => 'ict-quiz',
            'title' => 'ICT Quiz',
            'category' => 'Inter-School',
            'allowedCategories' => ['Inter-School'],
            'participationType' => 'Team',
            'minGrade' => 12,
            'maxGrade' => 13,
            'minTeamMembers' => 5,
            'maxTeamMembers' => 5,
            'onePerSchool' => true,
            'requiresProductionRoles' => false,
            'teacherInfoMode' => 'required',
            'intraSchoolOnly' => false,
        ],
        'debate' => [
            'id' => 'debate',
            'code' => 'DB',
            'slug' => 'debate',
            'title' => 'Debate',
            'category' => 'Inter-School',
            'allowedCategories' => ['Inter-School'],
            'participationType' => 'Team',
            'minGrade' => 8,
            'maxGrade' => 13,
            'minTeamMembers' => 5,
            'maxTeamMembers' => 5,
            'onePerSchool' => true,
            'requiresProductionRoles' => false,
            'teacherInfoMode' => 'required',
            'intraSchoolOnly' => false,
        ],
        'video-editing' => [
            'id' => 'video-editing',
            'code' => 'VE',
            'slug' => 'video-editing',
            'title' => 'Video Editing Competition',
            'category' => 'Intra-School',
            'allowedCategories' => ['Intra-School'],
            'participationType' => 'Individual',
            'minGrade' => 8,
            'maxGrade' => 13,
            'minTeamMembers' => 0,
            'maxTeamMembers' => 0,
            'onePerSchool' => false,
            'requiresProductionRoles' => false,
            'teacherInfoMode' => 'none',
            'intraSchoolOnly' => true,
        ],
    ];

    public const SHORT_FILM_PRODUCTION_ROLES = [
        'Director',
        'Actor / Actress',
        'Scriptwriter',
        'Cinematographer / Camera Operator',
        'Video Editor',
        'Producer',
        'Sound Designer',
        'Assistant Director',
        'Production Coordinator',
        'Other',
    ];

    public const PORTAL_REGISTRATION_STATUSES = [
        'Pending Verification',
        'Verified',
        'Rejected',
        'Cancelled',
    ];

    private const ALLOWED_EXTENSIONS = [
        'pdf' => 'application/pdf',
        'png' => 'image/png',
        'jpg' => 'image/jpeg',
        'jpeg' => 'image/jpeg',
        'webp' => 'image/webp',
        'zip' => 'application/zip',
        'pptx' => 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'mp4' => 'video/mp4',
        'mov' => 'video/quicktime',
        'webm' => 'video/webm',
    ];

    private static function buildEmailLockId(string $competitionId, string $emailNorm): string
    {
        $hash = hash('sha256', $competitionId . ':' . $emailNorm);
        return 'participant_comp__' . $competitionId . '__' . substr($hash, 0, 32);
    }

    private static function buildSchoolLockId(string $competitionId, string $schoolId): string
    {
        return 'school_limit__' . $competitionId . '__' . $schoolId;
    }

    private static function parseGradeInt(mixed $raw, int $fallback = 0): int
    {
        if (is_int($raw)) {
            return $raw;
        }
        if (is_float($raw)) {
            return (int)$raw;
        }
        if (is_string($raw)) {
            if (preg_match('/(\d{1,2})/', $raw, $m)) {
                return (int)$m[1];
            }
        }
        return $fallback;
    }

    private static function isValidPhone(string $phone): bool
    {
        $trimmed = trim($phone);
        if (strlen($trimmed) > 30) {
            return false;
        }
        $digits = preg_replace('/[^0-9]/', '', $trimmed) ?? '';
        return strlen($digits) >= 9;
    }

    private static function deriveSchoolId(string $schoolName, string $category): string
    {
        $lower = strtolower(trim($schoolName));
        if ($category === 'Intra-School' || str_contains($lower, 'bandaranayaka maha vidyalaya')) {
            return 'bandaranayaka-maha-vidyalaya';
        }
        $slug = trim((string)preg_replace('/[^a-z0-9]+/', '-', $lower), '-');
        return $slug !== '' ? substr($slug, 0, 96) : 'school-entry';
    }

    private static function parseSequenceNum(string $registrationCode, string $codePrefix): int
    {
        $upper = strtoupper(trim($registrationCode));
        if (preg_match('/^' . preg_quote($codePrefix, '/') . '\s+(\d+)$/', $upper, $m)) {
            return (int)$m[1];
        }
        if (preg_match('/^IX27-' . preg_quote($codePrefix, '/') . '-(\d+)$/', $upper, $m)) {
            return (int)$m[1];
        }
        return 0;
    }

    private static function resolveCompetitionCode(array $row): string
    {
        $code = strtoupper(trim((string)($row['competition_code'] ?? '')));
        if ($code !== '') {
            return $code;
        }
        $cid = (string)($row['competition_id'] ?? '');
        if (isset(self::COMPETITION_RULES[$cid])) {
            return self::COMPETITION_RULES[$cid]['code'];
        }
        return 'GD';
    }

    /** @return array<string, mixed> */
    private static function mapPortalRegistrationRow(array $row): array
    {
        $compId = (string)$row['competition_id'];
        $rule = self::COMPETITION_RULES[$compId] ?? null;
        $code = self::resolveCompetitionCode($row);

        $rawMembers = json_decode((string)($row['team_members_json'] ?? '[]'), true);
        $teamMembers = [];
        if (is_array($rawMembers)) {
            foreach ($rawMembers as $m) {
                if (!is_array($m)) {
                    continue;
                }
                $roles = [];
                if (isset($m['roles']) && is_array($m['roles'])) {
                    foreach ($m['roles'] as $rl) {
                        if (is_string($rl) && trim($rl) !== '') {
                            $roles[] = trim($rl);
                        }
                    }
                }
                $teamMembers[] = [
                    'name' => (string)($m['name'] ?? ''),
                    'grade' => self::parseGradeInt($m['grade'] ?? 8, 8),
                    'roles' => $roles,
                ];
            }
        }

        $rawTeacher = json_decode((string)($row['teacher_in_charge_json'] ?? ''), true);
        $teacher = [
            'name' => is_array($rawTeacher) ? (string)($rawTeacher['name'] ?? '') : '',
            'phone' => is_array($rawTeacher) ? (string)($rawTeacher['phone'] ?? '') : '',
            'email' => is_array($rawTeacher) ? (string)($rawTeacher['email'] ?? '') : '',
        ];

        $pName = (string)($row['participant_name'] ?: ($row['p_full_name'] ?? ''));
        $pEmail = (string)($row['participant_email'] ?: ($row['p_email'] ?? ''));
        $pPhone = (string)($row['participant_phone'] ?: ($row['p_contact_number'] ?? ''));
        $pGrade = (int)($row['participant_grade'] ?? 0);
        if ($pGrade <= 0) {
            $pGrade = self::parseGradeInt($row['p_grade'] ?? 8, 8);
        }
        $schoolName = (string)($row['school_name'] ?: ($row['p_school'] ?? ''));
        $regCat = (string)($row['registration_category'] ?: ($row['category'] ?? ($rule['category'] ?? 'Intra-School')));

        $status = (string)($row['status'] ?? 'Pending Verification');

        return [
            'id' => (string)$row['id'],
            'registrationCode' => (string)$row['registration_code'],
            'competitionId' => $compId,
            'competitionSlug' => (string)($row['competition_slug'] ?: ($rule['slug'] ?? $compId)),
            'competitionTitle' => (string)($row['competition_title'] ?: ($rule['title'] ?? $compId)),
            'competitionCode' => $code,
            'registrationCategory' => $regCat,
            'participationType' => (string)($row['participation_type'] ?: ($rule['participationType'] ?? 'Individual')),
            'schoolId' => (string)($row['school_id'] ?? ''),
            'schoolName' => $schoolName,
            'participantName' => $pName,
            'participantEmail' => $pEmail,
            'participantGrade' => $pGrade,
            'participantPhone' => $pPhone,
            'teamName' => (string)($row['team_name'] ?? ''),
            'teamMembers' => $teamMembers,
            'teacherInCharge' => $teacher,
            'status' => $status,
            'ownerUid' => $row['owner_uid'] ?: null,
            'emailLockId' => $row['email_lock_id'] ?: null,
            'schoolLockId' => $row['school_lock_id'] ?: null,
            'reviewedBy' => $row['reviewed_by'] ?: null,
            'reviewedAt' => $row['reviewed_at'] ?: null,
            'reviewNotes' => $row['review_notes'] ?: '',
            'createdAt' => (string)$row['created_at'],
            'updatedAt' => (string)$row['updated_at'],
        ];
    }

    /** @return ?array<string, mixed> */
    private static function mapEmailStatusRow(array $row): ?array
    {
        if (empty($row['e_registration_id'])) {
            return null;
        }
        return [
            'registrationId' => (string)$row['e_registration_id'],
            'status' => (string)($row['e_status'] ?? 'Not Configured'),
            'provider' => (string)($row['e_provider'] ?? 'none'),
            'errorSummary' => (string)($row['e_error_summary'] ?? ''),
            'attempts' => (int)($row['e_attempts'] ?? 0),
            'lastAttemptAt' => $row['e_last_attempt_at'] ?: null,
        ];
    }

    /**
     * Dispatch confirmation email for a registration record and persist delivery status in MySQL.
     * @param array<string, mixed> $reg
     * @return array{status: string, provider: string, errorSummary: string, attempts: int, lastAttemptAt: string, registrationId: string}
     */
    public static function sendAndRecordConfirmationEmail(array $reg): array
    {
        $pdo = Database::pdo();
        $regId = (string)$reg['id'];

        $curStmt = $pdo->prepare('SELECT `attempts` FROM `email_delivery_status` WHERE `registration_id` = ? LIMIT 1');
        $curStmt->execute([$regId]);
        $curRow = $curStmt->fetch();
        $prevAttempts = $curRow ? (int)$curRow['attempts'] : 0;

        $res = Mailer::sendRegistrationConfirmationEmail([
            'toEmail' => (string)$reg['participantEmail'],
            'fullName' => (string)$reg['participantName'],
            'schoolName' => (string)$reg['schoolName'],
            'competitionTitle' => (string)$reg['competitionTitle'],
            'registrationCode' => (string)$reg['registrationCode'],
            'registrationCategory' => (string)$reg['registrationCategory'],
            'participationType' => (string)$reg['participationType'],
            'teamName' => !empty($reg['teamName']) ? (string)$reg['teamName'] : null,
            'competitionSlug' => (string)$reg['competitionSlug'],
        ]);

        $status = $res['sent'] ? 'Sent' : ($res['configured'] ? 'Failed' : 'Not Configured');
        $provider = (string)($res['provider'] ?? 'none');
        $errorSummary = $res['sent'] ? '' : mb_substr((string)($res['error'] ?? 'Failed to deliver confirmation email.'), 0, 300);
        $attempts = $prevAttempts + 1;
        $now = Security::isoNow();

        $pdo->prepare(
            'INSERT INTO `email_delivery_status` (`registration_id`, `status`, `provider`, `error_summary`, `attempts`, `last_attempt_at`)
             VALUES (?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
               `status` = VALUES(`status`),
               `provider` = VALUES(`provider`),
               `error_summary` = VALUES(`error_summary`),
               `attempts` = VALUES(`attempts`),
               `last_attempt_at` = VALUES(`last_attempt_at`)'
        )->execute([$regId, $status, $provider, $errorSummary, $attempts, $now]);

        return [
            'registrationId' => $regId,
            'status' => $status,
            'provider' => $provider,
            'errorSummary' => $errorSummary,
            'attempts' => $attempts,
            'lastAttemptAt' => $now,
        ];
    }

    /**
     * Reconcile `registration_counters` for a single competition code (or all codes if null).
     */
    private static function syncCompetitionCounters(\PDO $pdo, ?string $onlyCode = null): void
    {
        $now = Security::isoNow();
        foreach (self::COMPETITION_RULES as $compId => $rule) {
            $code = $rule['code'];
            if ($onlyCode !== null && $onlyCode !== $code) {
                continue;
            }
            $stmt = $pdo->prepare(
                'SELECT `registration_code` FROM `competition_registrations` WHERE `competition_id` = ? OR `competition_code` = ?'
            );
            $stmt->execute([$compId, $code]);
            $maxNum = 0;
            while ($row = $stmt->fetch()) {
                $n = self::parseSequenceNum((string)$row['registration_code'], $code);
                if ($n > $maxNum) {
                    $maxNum = $n;
                }
            }
            $pdo->prepare(
                'INSERT INTO `registration_counters` (`competition_code`, `competition_id`, `last_number`, `updated_at`)
                 VALUES (?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE `competition_id` = VALUES(`competition_id`), `last_number` = VALUES(`last_number`), `updated_at` = VALUES(`updated_at`)'
            )->execute([$code, $compId, $maxNum, $now]);
        }
    }

    /** @return array{ok: true, item: array<string, mixed>}|array{ok: false, status: int, error: string} */
    private static function fetchAdminRegistrationById(string $id): array
    {
        $stmt = Database::pdo()->prepare(
            'SELECT r.*,
                    p.`full_name` AS `p_full_name`, p.`email` AS `p_email`, p.`school` AS `p_school`,
                    p.`grade` AS `p_grade`, p.`contact_number` AS `p_contact_number`,
                    e.`registration_id` AS `e_registration_id`, e.`status` AS `e_status`,
                    e.`provider` AS `e_provider`, e.`error_summary` AS `e_error_summary`,
                    e.`attempts` AS `e_attempts`, e.`last_attempt_at` AS `e_last_attempt_at`
             FROM `competition_registrations` r
             LEFT JOIN `participants` p ON p.`id` = r.`participant_id`
             LEFT JOIN `email_delivery_status` e ON e.`registration_id` = r.`id`
             WHERE r.`id` = ? LIMIT 1'
        );
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        if (!$row) {
            return ['ok' => false, 'status' => 404, 'error' => 'Registration record not found.'];
        }
        return [
            'ok' => true,
            'item' => [
                'registration' => self::mapPortalRegistrationRow($row),
                'emailStatus' => self::mapEmailStatusRow($row),
            ],
        ];
    }

    /** @return array{submissionOpen: bool, submissionDeadlineIso: ?string, submissionInstructions: string, allowReplacement: bool} */
    public static function getSubmissionSettings(string $competitionId): array
    {
        $stmt = Database::pdo()->prepare(
            'SELECT `submission_open`, `submission_deadline_iso`, `submission_instructions`, `allow_replacement`
             FROM `competition_submission_settings` WHERE `competition_id` = ?'
        );
        $stmt->execute([$competitionId]);
        $row = $stmt->fetch();
        if (!$row) {
            return [
                'submissionOpen' => true,
                'submissionDeadlineIso' => null,
                'submissionInstructions' => '',
                'allowReplacement' => true,
            ];
        }
        return [
            'submissionOpen' => ((int)$row['submission_open']) === 1,
            'submissionDeadlineIso' => $row['submission_deadline_iso'] ?: null,
            'submissionInstructions' => (string)($row['submission_instructions'] ?? ''),
            'allowReplacement' => ((int)$row['allow_replacement']) === 1,
        ];
    }

    /** @return list<array<string, mixed>> */
    public static function getPublicAnnouncements(string $competitionId): array
    {
        $stmt = Database::pdo()->prepare(
            "SELECT * FROM `competition_announcements`
             WHERE `competition_id` IS NULL OR `competition_id` = '' OR `competition_id` = ?
             ORDER BY `created_at` DESC LIMIT 20"
        );
        $stmt->execute([$competitionId]);
        return array_map(static fn(array $a): array => [
            'id' => (string)$a['id'],
            'competitionId' => $a['competition_id'] ?: null,
            'title' => (string)$a['title'],
            'message' => (string)$a['message'],
            'createdBy' => (string)$a['created_by'],
            'createdAt' => (string)$a['created_at'],
        ], $stmt->fetchAll());
    }

    /** @return array<string, mixed> */
    private static function mapSubmission(array $row, bool $includeDownloadToken = false): array
    {
        $mapped = [
            'id' => (string)$row['id'],
            'registrationId' => (string)$row['registration_id'],
            'participantId' => (string)$row['participant_id'],
            'competitionId' => (string)$row['competition_id'],
            'submissionType' => (string)$row['submission_type'],
            'linkUrl' => $row['link_url'] ?: null,
            'fileName' => $row['file_name'] ?: null,
            'fileMime' => $row['file_mime'] ?: null,
            'fileSize' => (int)$row['file_size'],
            'notes' => (string)$row['notes'],
            'status' => (string)$row['status'],
            'adminFeedback' => (string)$row['admin_feedback'],
            'allowReplace' => ((int)$row['allow_replace']) === 1,
            'submittedAt' => (string)$row['submitted_at'],
            'updatedAt' => (string)$row['updated_at'],
        ];
        if ($includeDownloadToken && !empty($row['storage_key'])) {
            $mapped['downloadToken'] = Security::signDownloadToken((string)$row['id']);
        }
        return $mapped;
    }

    /** @return array<string, mixed> */
    private static function mapParticipant(array $row): array
    {
        return [
            'id' => (string)$row['id'],
            'participantCode' => (string)$row['participant_code'],
            'email' => (string)$row['email'],
            'fullName' => (string)$row['full_name'],
            'school' => (string)$row['school'],
            'grade' => (string)$row['grade'],
            'contactNumber' => (string)$row['contact_number'],
            'accountStatus' => (string)$row['account_status'],
            'emailVerified' => ((int)$row['email_verified']) === 1,
            'createdAt' => (string)$row['created_at'],
            'updatedAt' => (string)$row['updated_at'],
        ];
    }

    /** @return array{ok: true, registration: array<string, mixed>}|array{ok: false, status: int, reason: string} */
    private static function lookupRegistration(?string $competitionId, string $regCodeRaw, string $emailRaw): array
    {
        $regCode = strtoupper(trim($regCodeRaw));
        $emailNorm = Security::normalizeEmail($emailRaw);

        if ($regCode === '' || !Security::isValidEmail($emailNorm)) {
            return [
                'ok' => false,
                'status' => 400,
                'reason' => 'Please enter both your Registration ID and registered email address.',
            ];
        }

        $pdo = Database::pdo();
        $stmt = $pdo->prepare(
            'SELECT r.*, p.`full_name` AS `entrant_name`, p.`school` AS `entrant_school`,
                    p.`email_normalized`, p.`account_status`
             FROM `competition_registrations` r
             JOIN `participants` p ON p.`id` = r.`participant_id`
             WHERE UPPER(r.`registration_code`) = ? LIMIT 1'
        );
        $stmt->execute([$regCode]);
        $row = $stmt->fetch();

        $rowEmailNorm = $row ? Security::normalizeEmail((string)($row['participant_email'] ?: $row['email_normalized'])) : '';
        if (!$row || ($rowEmailNorm !== $emailNorm && (string)$row['email_normalized'] !== $emailNorm)) {
            return [
                'ok' => false,
                'status' => 404,
                'reason' => 'No matching competition registration was found for that Registration ID and email address.',
            ];
        }

        if ($competitionId !== null && $competitionId !== '' && (string)$row['competition_id'] !== $competitionId) {
            return [
                'ok' => false,
                'status' => 400,
                'reason' => "This Registration ID belongs to {$row['competition_title']}. Please open the {$row['competition_title']} competition page to submit.",
            ];
        }

        if ((string)$row['account_status'] === 'Suspended') {
            return [
                'ok' => false,
                'status' => 403,
                'reason' => 'This registration has been suspended by the organizing committee.',
            ];
        }

        $subStmt = $pdo->prepare('SELECT * FROM `competition_submissions` WHERE `registration_id` = ?');
        $subStmt->execute([$row['id']]);
        $subRow = $subStmt->fetch();

        return [
            'ok' => true,
            'registration' => [
                'id' => (string)$row['id'],
                'registrationCode' => (string)$row['registration_code'],
                'competitionId' => (string)$row['competition_id'],
                'competitionSlug' => (string)$row['competition_slug'],
                'competitionTitle' => (string)$row['competition_title'],
                'category' => (string)($row['registration_category'] ?: $row['category']),
                'participationType' => (string)$row['participation_type'],
                'teamName' => (string)$row['team_name'],
                'status' => (string)$row['status'],
                'entrantName' => (string)($row['participant_name'] ?: $row['entrant_name']),
                'school' => (string)($row['school_name'] ?: $row['entrant_school']),
                'submission' => $subRow ? self::mapSubmission($subRow, true) : null,
                'submissionSettings' => self::getSubmissionSettings((string)$row['competition_id']),
            ],
        ];
    }

    /** @return array<string, mixed> */
    private static function adminOverview(string $search, string $competitionFilter, string $statusFilter): array
    {
        $pdo = Database::pdo();
        $pRows = $pdo->query('SELECT * FROM `participants` ORDER BY `created_at` DESC')->fetchAll();
        $pMap = [];
        foreach ($pRows as $p) {
            $pMap[(string)$p['id']] = self::mapParticipant($p);
        }

        $regRows = $pdo->query('SELECT * FROM `competition_registrations` ORDER BY `created_at` DESC')->fetchAll();
        $subRows = $pdo->query('SELECT * FROM `competition_submissions`')->fetchAll();
        $subByReg = [];
        foreach ($subRows as $sr) {
            $subByReg[(string)$sr['registration_id']] = self::mapSubmission($sr, false);
        }

        $settingsByComp = [];
        foreach (array_keys(self::COMPETITION_RULES) as $cid) {
            $settingsByComp[$cid] = array_merge(['competitionId' => $cid], self::getSubmissionSettings($cid));
        }

        $regCountByP = [];
        $filteredRegs = [];
        $qLower = strtolower(trim($search));

        foreach ($regRows as $r) {
            $pid = (string)$r['participant_id'];
            $regCountByP[$pid] = ($regCountByP[$pid] ?? 0) + 1;
            if (!isset($pMap[$pid])) {
                continue;
            }
            $teamMembers = json_decode((string)$r['team_members_json'], true);
            if (!is_array($teamMembers)) {
                $teamMembers = [];
            }
            $participant = $pMap[$pid];
            if (!empty($r['participant_name'])) {
                $participant['fullName'] = (string)$r['participant_name'];
            }
            if (!empty($r['participant_email'])) {
                $participant['email'] = (string)$r['participant_email'];
            }
            if (!empty($r['school_name'])) {
                $participant['school'] = (string)$r['school_name'];
            }
            if (!empty($r['participant_phone'])) {
                $participant['contactNumber'] = (string)$r['participant_phone'];
            }
            if (!empty($r['participant_grade'])) {
                $participant['grade'] = 'Grade ' . (int)$r['participant_grade'];
            }

            $item = [
                'id' => (string)$r['id'],
                'registrationCode' => (string)$r['registration_code'],
                'participantId' => $pid,
                'competitionId' => (string)$r['competition_id'],
                'competitionSlug' => (string)$r['competition_slug'],
                'competitionTitle' => (string)$r['competition_title'],
                'category' => (string)($r['registration_category'] ?: $r['category']),
                'participationType' => (string)$r['participation_type'],
                'teamName' => (string)$r['team_name'],
                'teamMembers' => $teamMembers,
                'status' => (string)$r['status'],
                'createdAt' => (string)$r['created_at'],
                'updatedAt' => (string)$r['updated_at'],
                'submission' => $subByReg[(string)$r['id']] ?? null,
                'submissionSettings' => $settingsByComp[(string)$r['competition_id']] ?? self::getSubmissionSettings((string)$r['competition_id']),
                'participant' => $participant,
            ];

            if ($competitionFilter !== '' && $item['competitionId'] !== $competitionFilter) {
                continue;
            }
            if ($statusFilter !== '' && $item['status'] !== $statusFilter) {
                continue;
            }
            if ($qLower !== '') {
                $hay = strtolower(implode(' ', [
                    $item['registrationCode'],
                    $item['competitionTitle'],
                    $item['teamName'],
                    $item['participant']['fullName'],
                    $item['participant']['email'],
                    $item['participant']['school'],
                ]));
                if (!str_contains($hay, $qLower)) {
                    continue;
                }
            }
            $filteredRegs[] = $item;
        }

        $filteredParticipants = [];
        foreach ($pMap as $pid => $p) {
            if ($qLower !== '') {
                $hay = strtolower(implode(' ', [$p['fullName'], $p['email'], $p['school'], $p['grade']]));
                if (!str_contains($hay, $qLower)) {
                    continue;
                }
            }
            $p['registrationCount'] = $regCountByP[$pid] ?? 0;
            $filteredParticipants[] = $p;
        }

        $annRows = $pdo->query('SELECT * FROM `competition_announcements` ORDER BY `created_at` DESC')->fetchAll();
        $announcements = array_map(static fn(array $a): array => [
            'id' => (string)$a['id'],
            'competitionId' => $a['competition_id'] ?: null,
            'title' => (string)$a['title'],
            'message' => (string)$a['message'],
            'createdBy' => (string)$a['created_by'],
            'createdAt' => (string)$a['created_at'],
        ], $annRows);

        return [
            'participants' => $filteredParticipants,
            'registrations' => $filteredRegs,
            'announcements' => $announcements,
            'submissionSettings' => $settingsByComp,
        ];
    }

    /**
     * Handle POST /api/participant/register (supports full portal & competition detail payload).
     */
    private static function handleCreateRegistration(): never
    {
        $ip = Security::clientIp();
        if (Database::isRateLimited('reg_create:' . $ip, 25, 15 * 60 * 1000)) {
            Response::error('Too many registration attempts from your network. Please wait a few minutes and try again.', 429);
        }

        $body = Security::readJsonBody();
        $compId = trim((string)($body['competitionId'] ?? ''));
        if (!isset(self::COMPETITION_RULES[$compId])) {
            Response::error('Selected competition is not recognized.', 400);
        }
        $rule = self::COMPETITION_RULES[$compId];

        $isPortalPayload = isset($body['registrationCategory']) || isset($body['schoolId']) || isset($body['teacherInCharge']);

        $regCategory = trim((string)($body['registrationCategory'] ?? ''));
        if ($regCategory === '') {
            $rawSchoolForCat = strtolower(trim((string)($body['schoolName'] ?? $body['school'] ?? '')));
            if (in_array('Intra-School', $rule['allowedCategories'], true) &&
                (!in_array('Inter-School', $rule['allowedCategories'], true) || str_contains($rawSchoolForCat, 'bandaranayaka'))) {
                $regCategory = 'Intra-School';
            } else {
                $regCategory = $rule['allowedCategories'][0];
            }
        }
        if (!in_array($regCategory, $rule['allowedCategories'], true)) {
            Response::error("{$rule['title']} is not available for {$regCategory} registration.", 400);
        }

        $schoolName = trim((string)($body['schoolName'] ?? $body['school'] ?? ''));
        $schoolName = preg_replace('/\s+/', ' ', $schoolName) ?? $schoolName;
        if (mb_strlen($schoolName) < 2 || mb_strlen($schoolName) > 191) {
            Response::error('Please select or enter a valid school name.', 400);
        }
        $schoolId = trim((string)($body['schoolId'] ?? ''));
        if ($schoolId === '') {
            $schoolId = self::deriveSchoolId($schoolName, $regCategory);
        }
        $schoolId = substr($schoolId, 0, 128);

        $participantName = trim((string)($body['participantName'] ?? $body['fullName'] ?? ''));
        $participantName = preg_replace('/\s+/', ' ', $participantName) ?? $participantName;
        if (mb_strlen($participantName) < 2 || mb_strlen($participantName) > 120) {
            Response::error('Full name must be between 2 and 120 characters.', 400);
        }

        $participantEmailRaw = trim((string)($body['participantEmail'] ?? $body['email'] ?? ''));
        $emailNorm = Security::normalizeEmail($participantEmailRaw);
        if (!Security::isValidEmail($emailNorm) || strlen($emailNorm) > 160) {
            Response::error('Please enter a valid email address for confirmation delivery.', 400);
        }

        $participantPhone = trim((string)($body['participantPhone'] ?? $body['contactNumber'] ?? ''));
        if ($isPortalPayload || $participantPhone !== '') {
            if (!self::isValidPhone($participantPhone)) {
                Response::error('Please enter a valid contact phone number (at least 9 digits).', 400);
            }
        }

        $participantGrade = self::parseGradeInt($body['participantGrade'] ?? $body['grade'] ?? 0, 0);
        if ($participantGrade < $rule['minGrade'] || $participantGrade > $rule['maxGrade']) {
            Response::error("{$rule['title']} requires Grade {$rule['minGrade']}–{$rule['maxGrade']}.", 400);
        }

        $teamName = '';
        $cleanMembers = [];
        $cleanTeacher = ['name' => '', 'phone' => '', 'email' => ''];

        if ($rule['participationType'] === 'Team') {
            $teamName = trim((string)($body['teamName'] ?? ''));
            $teamName = preg_replace('/\s+/', ' ', $teamName) ?? $teamName;
            if (mb_strlen($teamName) < 2 || mb_strlen($teamName) > 120) {
                Response::error('Please enter an official team name (2–120 characters).', 400);
            }

            $rawMembers = $body['teamMembers'] ?? null;
            if (!is_array($rawMembers)) {
                Response::error('Team member roster is required for team competitions.', 400);
            }
            $memberCount = count($rawMembers);
            if ($memberCount < $rule['minTeamMembers'] || $memberCount > $rule['maxTeamMembers']) {
                if ($rule['minTeamMembers'] === $rule['maxTeamMembers']) {
                    Response::error("{$rule['title']} requires exactly {$rule['minTeamMembers']} team members.", 400);
                }
                Response::error("{$rule['title']} allows {$rule['minTeamMembers']}–{$rule['maxTeamMembers']} team members.", 400);
            }

            foreach ($rawMembers as $idx => $m) {
                if (!is_array($m)) {
                    Response::error('Invalid team member entry at position ' . ($idx + 1) . '.', 400);
                }
                $mName = trim((string)($m['name'] ?? ''));
                $mName = preg_replace('/\s+/', ' ', $mName) ?? $mName;
                if (mb_strlen($mName) < 2 || mb_strlen($mName) > 120) {
                    Response::error('Team member ' . ($idx + 1) . ': full name must be between 2 and 120 characters.', 400);
                }
                $mGrade = self::parseGradeInt($m['grade'] ?? $participantGrade, $participantGrade);
                if ($mGrade < $rule['minGrade'] || $mGrade > $rule['maxGrade']) {
                    Response::error("Team member " . ($idx + 1) . ": grade must be between Grade {$rule['minGrade']} and Grade {$rule['maxGrade']}.", 400);
                }

                $validRoles = [];
                if (isset($m['roles']) && is_array($m['roles'])) {
                    foreach ($m['roles'] as $rl) {
                        if (is_string($rl) && in_array($rl, self::SHORT_FILM_PRODUCTION_ROLES, true) && !in_array($rl, $validRoles, true)) {
                            $validRoles[] = $rl;
                        }
                    }
                }
                if ($isPortalPayload && $rule['requiresProductionRoles'] && count($validRoles) === 0) {
                    Response::error('Team member ' . ($idx + 1) . ': select at least one Short Film production role.', 400);
                }

                $cleanMembers[] = [
                    'name' => $mName,
                    'grade' => $mGrade,
                    'roles' => $validRoles,
                ];
            }

            $rawTeacher = is_array($body['teacherInCharge'] ?? null) ? $body['teacherInCharge'] : [];
            $tName = trim((string)($rawTeacher['name'] ?? ''));
            $tPhone = trim((string)($rawTeacher['phone'] ?? ''));
            $tEmail = trim((string)($rawTeacher['email'] ?? ''));

            if ($isPortalPayload && $rule['teacherInfoMode'] === 'required') {
                if (mb_strlen($tName) < 2 || mb_strlen($tName) > 120) {
                    Response::error('Teacher-in-Charge full name is required.', 400);
                }
                if (!self::isValidPhone($tPhone)) {
                    Response::error('Teacher-in-Charge contact number is required (at least 9 digits).', 400);
                }
            }
            if ($tEmail !== '' && !Security::isValidEmail($tEmail)) {
                Response::error('Teacher-in-Charge email address format is invalid.', 400);
            }
            $cleanTeacher = [
                'name' => mb_substr($tName, 0, 120),
                'phone' => substr($tPhone, 0, 30),
                'email' => mb_substr($tEmail, 0, 160),
            ];
        }

        $emailLockId = self::buildEmailLockId($compId, $emailNorm);
        $schoolLockId = $rule['onePerSchool'] ? self::buildSchoolLockId($compId, $schoolId) : null;
        $now = Security::isoNow();
        $codePrefix = $rule['code'];

        $pdo = Database::pdo();
        $pdo->beginTransaction();

        try {
            // 1. Check email uniqueness lock inside transaction
            $eLockStmt = $pdo->prepare('SELECT `registration_id` FROM `registration_locks` WHERE `lock_id` = ? FOR UPDATE');
            $eLockStmt->execute([$emailLockId]);
            if ($eLockStmt->fetch()) {
                $pdo->rollBack();
                Response::error("This email address ({$participantEmailRaw}) is already registered for {$rule['title']}.", 409);
            }

            // 2. Check one-per-school lock inside transaction
            if ($schoolLockId !== null) {
                $sLockStmt = $pdo->prepare('SELECT `registration_id` FROM `registration_locks` WHERE `lock_id` = ? FOR UPDATE');
                $sLockStmt->execute([$schoolLockId]);
                if ($sLockStmt->fetch()) {
                    $pdo->rollBack();
                    Response::error("{$schoolName} already has a registered team for {$rule['title']} (maximum one team per school).", 409);
                }
            }

            // 3. Allocate sequential code safely (GD 1, SF 1, PD 1, ...)
            $ctrStmt = $pdo->prepare('SELECT `last_number` FROM `registration_counters` WHERE `competition_code` = ? FOR UPDATE');
            $ctrStmt->execute([$codePrefix]);
            $ctrRow = $ctrStmt->fetch();
            $currentNum = $ctrRow ? (int)$ctrRow['last_number'] : 0;

            $existingCodesStmt = $pdo->prepare(
                'SELECT `registration_code` FROM `competition_registrations` WHERE `competition_id` = ? OR `competition_code` = ? FOR UPDATE'
            );
            $existingCodesStmt->execute([$compId, $codePrefix]);
            while ($cRow = $existingCodesStmt->fetch()) {
                $parsed = self::parseSequenceNum((string)$cRow['registration_code'], $codePrefix);
                if ($parsed > $currentNum) {
                    $currentNum = $parsed;
                }
            }

            $nextNumber = $currentNum + 1;
            $registrationCode = $codePrefix . ' ' . $nextNumber;

            $pdo->prepare(
                'INSERT INTO `registration_counters` (`competition_code`, `competition_id`, `last_number`, `updated_at`)
                 VALUES (?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE `competition_id` = VALUES(`competition_id`), `last_number` = VALUES(`last_number`), `updated_at` = VALUES(`updated_at`)'
            )->execute([$codePrefix, $compId, $nextNumber, $now]);

            // 4. Upsert canonical participant profile by email_normalized
            $pFind = $pdo->prepare('SELECT `id` FROM `participants` WHERE `email_normalized` = ? LIMIT 1 FOR UPDATE');
            $pFind->execute([$emailNorm]);
            $pRow = $pFind->fetch();

            if ($pRow) {
                $participantId = (string)$pRow['id'];
                $pdo->prepare(
                    'UPDATE `participants`
                     SET `email` = ?, `full_name` = ?, `school` = ?, `grade` = ?, `contact_number` = ?, `updated_at` = ?
                     WHERE `id` = ?'
                )->execute([$participantEmailRaw, $participantName, $schoolName, 'Grade ' . $participantGrade, $participantPhone, $now, $participantId]);
            } else {
                $participantId = 'p_' . bin2hex(random_bytes(8));
                $participantCode = 'INFX-P-' . strtoupper(substr(bin2hex(random_bytes(4)), 0, 6));
                $pdo->prepare(
                    'INSERT INTO `participants` (`id`, `participant_code`, `email`, `email_normalized`, `full_name`, `school`, `grade`, `contact_number`, `account_status`, `email_verified`, `created_at`, `updated_at`)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)'
                )->execute([$participantId, $participantCode, $participantEmailRaw, $emailNorm, $participantName, $schoolName, 'Grade ' . $participantGrade, $participantPhone, 'Confirmed', $now, $now]);
            }

            // 5. Insert registration row
            $regId = 'reg_' . Security::uuidV4();
            $membersJson = json_encode($cleanMembers, JSON_UNESCAPED_UNICODE) ?: '[]';
            $teacherJson = json_encode($cleanTeacher, JSON_UNESCAPED_UNICODE) ?: '{"name":"","phone":"","email":""}';

            $pdo->prepare(
                'INSERT INTO `competition_registrations` (
                    `id`, `registration_code`, `participant_id`, `competition_id`, `competition_slug`,
                    `competition_title`, `competition_code`, `category`, `registration_category`,
                    `participation_type`, `school_id`, `school_name`, `participant_name`,
                    `participant_email`, `participant_grade`, `participant_phone`,
                    `team_name`, `team_members_json`, `teacher_in_charge_json`, `status`,
                    `owner_uid`, `email_lock_id`, `school_lock_id`, `created_at`, `updated_at`
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)'
            )->execute([
                $regId,
                $registrationCode,
                $participantId,
                $compId,
                $rule['slug'],
                $rule['title'],
                $codePrefix,
                $regCategory,
                $regCategory,
                $rule['participationType'],
                $schoolId,
                $schoolName,
                $participantName,
                $participantEmailRaw,
                $participantGrade,
                $participantPhone,
                $teamName,
                $membersJson,
                $teacherJson,
                'Pending Verification',
                $emailLockId,
                $schoolLockId,
                $now,
                $now,
            ]);

            // 6. Insert uniqueness locks
            $pdo->prepare(
                'INSERT INTO `registration_locks` (`lock_id`, `lock_type`, `competition_id`, `school_id`, `email_normalized`, `registration_id`, `created_at`)
                 VALUES (?, ?, ?, NULL, ?, ?, ?)'
            )->execute([$emailLockId, 'email', $compId, $emailNorm, $regId, $now]);

            if ($schoolLockId !== null) {
                $pdo->prepare(
                    'INSERT INTO `registration_locks` (`lock_id`, `lock_type`, `competition_id`, `school_id`, `email_normalized`, `registration_id`, `created_at`)
                     VALUES (?, ?, ?, ?, NULL, ?, ?)'
                )->execute([$schoolLockId, 'school', $compId, $schoolId, $regId, $now]);
            }

            $pdo->commit();
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            if ($e instanceof \PDOException && (string)$e->getCode() === '23000') {
                Response::error('This email or school already holds an active registration for this competition.', 409);
            }
            throw $e;
        }

        // Load hydrated record & dispatch confirmation email
        $fetched = self::fetchAdminRegistrationById($regId);
        $registration = $fetched['ok'] ? $fetched['item']['registration'] : [
            'id' => $regId,
            'registrationCode' => $registrationCode,
            'competitionId' => $compId,
            'competitionSlug' => $rule['slug'],
            'competitionTitle' => $rule['title'],
            'competitionCode' => $codePrefix,
            'registrationCategory' => $regCategory,
            'participationType' => $rule['participationType'],
            'schoolId' => $schoolId,
            'schoolName' => $schoolName,
            'participantName' => $participantName,
            'participantEmail' => $participantEmailRaw,
            'participantGrade' => $participantGrade,
            'participantPhone' => $participantPhone,
            'teamName' => $teamName,
            'teamMembers' => $cleanMembers,
            'teacherInCharge' => $cleanTeacher,
            'status' => 'Pending Verification',
            'emailLockId' => $emailLockId,
            'schoolLockId' => $schoolLockId,
            'createdAt' => $now,
            'updatedAt' => $now,
        ];

        $emailStatus = self::sendAndRecordConfirmationEmail($registration);

        Response::json([
            'ok' => true,
            'registration' => $registration,
            'emailResult' => [
                'status' => $emailStatus['status'],
                'provider' => $emailStatus['provider'],
                'errorSummary' => $emailStatus['errorSummary'],
            ],
            'confirmationEmailSent' => $emailStatus['status'] === 'Sent',
            'registrationCode' => $registrationCode,
            'competitionTitle' => $rule['title'],
            'email' => $participantEmailRaw,
        ], 201);
    }

    public static function handle(string $method, string $path): bool
    {
        if ($path === '/participant/public-submission-settings' && $method === 'GET') {
            Response::noStoreHeaders();
            $map = [];
            foreach (array_keys(self::COMPETITION_RULES) as $cid) {
                $map[$cid] = self::getSubmissionSettings($cid);
            }
            Response::json(['settings' => $map]);
        }

        if (preg_match('#^/participant/public-competition-info/([^/]+)$#', $path, $m) && $method === 'GET') {
            Response::noStoreHeaders();
            $compId = trim(rawurldecode($m[1]));
            if (!isset(self::COMPETITION_RULES[$compId])) {
                Response::error('Competition not found.', 404);
            }
            Response::json([
                'settings' => self::getSubmissionSettings($compId),
                'announcements' => self::getPublicAnnouncements($compId),
            ]);
        }

        // Public availability check (replaces Firestore registration_locks checks)
        if ($path === '/participant/availability' && $method === 'GET') {
            Response::noStoreHeaders();
            $compId = trim((string)($_GET['competitionId'] ?? ''));
            $schoolId = trim((string)($_GET['schoolId'] ?? ''));
            $emailRaw = trim((string)($_GET['email'] ?? ''));

            $pdo = Database::pdo();
            $schoolAvailable = true;
            $emailAvailable = true;
            $onePerSchool = false;
            $slots = [];

            if ($schoolId !== '') {
                $stmt = $pdo->prepare(
                    "SELECT `competition_id` FROM `registration_locks` WHERE `lock_type` = 'school' AND `school_id` = ?"
                );
                $stmt->execute([$schoolId]);
                $takenComps = [];
                while ($r = $stmt->fetch()) {
                    $takenComps[(string)$r['competition_id']] = true;
                }
                foreach (self::COMPETITION_RULES as $cid => $rule) {
                    if ($rule['onePerSchool']) {
                        $slots[$cid] = !isset($takenComps[$cid]);
                    }
                }
                if ($compId !== '' && isset(self::COMPETITION_RULES[$compId])) {
                    $onePerSchool = (bool)self::COMPETITION_RULES[$compId]['onePerSchool'];
                    if ($onePerSchool) {
                        $schoolAvailable = $slots[$compId] ?? true;
                    }
                }
            } elseif ($compId !== '' && isset(self::COMPETITION_RULES[$compId])) {
                $onePerSchool = (bool)self::COMPETITION_RULES[$compId]['onePerSchool'];
            }

            if ($compId !== '' && isset(self::COMPETITION_RULES[$compId]) && Security::isValidEmail($emailRaw)) {
                $eLockId = self::buildEmailLockId($compId, Security::normalizeEmail($emailRaw));
                $eStmt = $pdo->prepare('SELECT 1 FROM `registration_locks` WHERE `lock_id` = ? LIMIT 1');
                $eStmt->execute([$eLockId]);
                $emailAvailable = !$eStmt->fetch();
            }

            Response::json([
                'ok' => true,
                'schoolAvailable' => $schoolAvailable,
                'emailAvailable' => $emailAvailable,
                'onePerSchool' => $onePerSchool,
                'slots' => $slots,
            ]);
        }

        if ($path === '/participant/register' && $method === 'POST') {
            self::handleCreateRegistration();
        }

        if ($path === '/participant/submission-lookup' && $method === 'POST') {
            $ip = Security::clientIp();
            if (Database::isRateLimited('sub_lookup:' . $ip, 25, 15 * 60 * 1000)) {
                Response::error('Too many lookup requests. Please wait a few minutes and try again.', 429);
            }
            $body = Security::readJsonBody();
            $res = self::lookupRegistration(
                is_string($body['competitionId'] ?? null) ? trim($body['competitionId']) : null,
                is_string($body['registrationCode'] ?? null) ? $body['registrationCode'] : '',
                is_string($body['email'] ?? null) ? $body['email'] : ''
            );
            if ($res['ok'] === false) {
                Response::error($res['reason'], $res['status']);
            }
            Response::json(['ok' => true, 'registration' => $res['registration']]);
        }

        if ($path === '/participant/submissions/submit' && $method === 'POST') {
            $ip = Security::clientIp();
            if (Database::isRateLimited('sub_upload:' . $ip, 20, 15 * 60 * 1000)) {
                Response::error('Too many submission requests. Please wait a few minutes and try again.', 429);
            }

            $compId = isset($_POST['competitionId']) ? trim((string)$_POST['competitionId']) : null;
            $regCode = isset($_POST['registrationCode']) ? (string)$_POST['registrationCode'] : '';
            $email = isset($_POST['email']) ? (string)$_POST['email'] : '';
            $linkRaw = isset($_POST['linkUrl']) ? (string)$_POST['linkUrl'] : '';
            $notesRaw = isset($_POST['notes']) ? (string)$_POST['notes'] : '';

            $lookup = self::lookupRegistration($compId, $regCode, $email);
            if ($lookup['ok'] === false) {
                Response::error($lookup['reason'], $lookup['status']);
            }

            $pdo = Database::pdo();
            $regStmt = $pdo->prepare('SELECT * FROM `competition_registrations` WHERE `id` = ?');
            $regStmt->execute([$lookup['registration']['id']]);
            $reg = $regStmt->fetch();
            if (!$reg) {
                Response::error('Registration record not found.', 404);
            }
            if (in_array((string)$reg['status'], ['Cancelled', 'Rejected'], true)) {
                Response::error('Submissions are disabled because this registration has been ' . strtolower((string)$reg['status']) . '.', 403);
            }

            $settings = self::getSubmissionSettings((string)$reg['competition_id']);
            if (!$settings['submissionOpen']) {
                Response::error("Submissions for {$reg['competition_title']} are currently closed.", 403);
            }
            if ($settings['submissionDeadlineIso'] !== null) {
                $dlMs = Security::parseIsoToMs($settings['submissionDeadlineIso']);
                if ($dlMs !== null && Security::nowMs() > $dlMs) {
                    Response::error("The submission deadline for {$reg['competition_title']} has passed.", 403);
                }
            }

            $subStmt = $pdo->prepare('SELECT * FROM `competition_submissions` WHERE `registration_id` = ?');
            $subStmt->execute([$reg['id']]);
            $existingSub = $subStmt->fetch();

            if ($existingSub && (((int)$existingSub['allow_replace']) !== 1 || !$settings['allowReplacement'])) {
                Response::error('Replacing this submission has been locked by the organizing committee.', 403);
            }

            $cleanLink = '';
            if (trim($linkRaw) !== '') {
                $validUrl = Security::validateSafeHttpUrl($linkRaw);
                if ($validUrl === null) {
                    Response::error('Submission link must be a valid http:// or https:// URL.', 400);
                }
                $cleanLink = substr($validUrl, 0, 800);
            }

            $storedKey = (string)($existingSub['storage_key'] ?? '');
            $storedName = (string)($existingSub['file_name'] ?? '');
            $storedMime = (string)($existingSub['file_mime'] ?? '');
            $storedSize = (int)($existingSub['file_size'] ?? 0);

            if (isset($_FILES['file']) && is_array($_FILES['file'])) {
                $f = $_FILES['file'];
                $errCode = (int)($f['error'] ?? UPLOAD_ERR_NO_FILE);
                if ($errCode !== UPLOAD_ERR_NO_FILE) {
                    if ($errCode === UPLOAD_ERR_INI_SIZE || $errCode === UPLOAD_ERR_FORM_SIZE) {
                        Response::error('Uploaded file exceeds the 25 MB size limit.', 413);
                    }
                    if ($errCode !== UPLOAD_ERR_OK || empty($f['tmp_name']) || !is_uploaded_file((string)$f['tmp_name'])) {
                        Response::error('Unable to process uploaded file.', 400);
                    }
                    $origName = (string)($f['name'] ?? 'submission');
                    $ext = strtolower(pathinfo($origName, PATHINFO_EXTENSION));
                    if (!isset(self::ALLOWED_EXTENSIONS[$ext])) {
                        Response::error('Unsupported file format. Allowed formats: PDF, PNG, JPG, WEBP, ZIP, PPTX, DOCX, MP4, MOV, WEBM.', 400);
                    }
                    $size = (int)($f['size'] ?? 0);
                    if ($size <= 0 || $size > 25 * 1024 * 1024) {
                        Response::error('Uploaded file must be between 1 byte and 25 MB.', 400);
                    }
                    $bytes = file_get_contents((string)$f['tmp_name']);
                    if (!is_string($bytes) || !Security::matchesCompetitionMagicBytes($ext === 'jpeg' ? 'jpg' : $ext, $bytes)) {
                        Response::error('File contents do not match the declared file extension.', 400);
                    }

                    $canonicalExt = $ext === 'jpeg' ? 'jpg' : $ext;
                    $newKey = Security::uuidV4() . '.' . $canonicalExt;
                    Security::writeUploadFile('submissions', $newKey, $bytes);

                    if ($storedKey !== '') {
                        Security::deleteUploadFile('submissions/' . basename($storedKey));
                    }

                    $storedKey = $newKey;
                    $storedName = substr(basename($origName), 0, 180) ?: ('submission.' . $canonicalExt);
                    $storedMime = self::ALLOWED_EXTENSIONS[$ext];
                    $storedSize = $size;
                }
            }

            if ($cleanLink === '' && $storedKey === '') {
                Response::error('Please upload a competition file or provide a valid submission URL.', 400);
            }

            $subType = ($storedKey !== '' && $cleanLink !== '') ? 'both' : ($storedKey !== '' ? 'file' : 'link');
            $cleanNotes = mb_substr(trim($notesRaw), 0, 1200);
            $now = Security::isoNow();

            if ($existingSub) {
                $pdo->prepare(
                    "UPDATE `competition_submissions` SET
                        `submission_type` = ?, `link_url` = ?, `file_name` = ?, `file_mime` = ?, `file_size` = ?,
                        `storage_key` = ?, `notes` = ?, `status` = 'Submitted', `updated_at` = ?
                     WHERE `id` = ?"
                )->execute([
                    $subType, $cleanLink, $storedName, $storedMime, $storedSize,
                    $storedKey, $cleanNotes, $now, $existingSub['id'],
                ]);
                $subStmt->execute([$reg['id']]);
                Response::json(['ok' => true, 'submission' => self::mapSubmission($subStmt->fetch() ?: [], true)]);
            }

            $subId = Security::uuidV4();
            $pdo->prepare(
                "INSERT INTO `competition_submissions` (
                    `id`, `registration_id`, `participant_id`, `competition_id`, `submission_type`,
                    `link_url`, `file_name`, `file_mime`, `file_size`, `storage_key`, `notes`,
                    `status`, `admin_feedback`, `allow_replace`, `submitted_at`, `updated_at`
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Submitted', '', 1, ?, ?)"
            )->execute([
                $subId, $reg['id'], $reg['participant_id'], $reg['competition_id'], $subType,
                $cleanLink, $storedName, $storedMime, $storedSize, $storedKey, $cleanNotes,
                $now, $now,
            ]);

            $subStmt->execute([$reg['id']]);
            Response::json(['ok' => true, 'submission' => self::mapSubmission($subStmt->fetch() ?: [], true)]);
        }

        if (preg_match('#^/participant/submissions/([^/]+)/file$#', $path, $m) && $method === 'GET') {
            $subId = rawurldecode($m[1]);
            $token = isset($_GET['token']) ? (string)$_GET['token'] : '';
            $stmt = Database::pdo()->prepare('SELECT * FROM `competition_submissions` WHERE `id` = ?');
            $stmt->execute([$subId]);
            $row = $stmt->fetch();
            if (!$row || empty($row['storage_key']) || !Security::verifyDownloadToken((string)$row['id'], $token)) {
                Response::error('Invalid or expired download link. Please verify your Registration ID again.', 403);
            }
            $abs = Security::resolveUploadPath('submissions/' . basename((string)$row['storage_key']));
            if ($abs === null) {
                Response::error('Invalid or expired download link. Please verify your Registration ID again.', 403);
            }
            Response::downloadFile($abs, (string)($row['file_name'] ?: $row['storage_key']), (string)($row['file_mime'] ?: 'application/octet-stream'));
        }

        // ---------------- ADMIN PORTAL REGISTRATION CRUD ROUTES ----------------
        if ($path === '/admin/registrations' && $method === 'GET') {
            FirebaseAuth::requireAdmin();
            Response::noStoreHeaders();

            $search = strtolower(trim((string)($_GET['search'] ?? '')));
            $competitionFilter = trim((string)($_GET['competitionId'] ?? ''));
            $categoryFilter = trim((string)($_GET['category'] ?? ''));
            $statusFilter = trim((string)($_GET['status'] ?? ''));

            $pdo = Database::pdo();
            $rows = $pdo->query(
                'SELECT r.*,
                        p.`full_name` AS `p_full_name`, p.`email` AS `p_email`, p.`school` AS `p_school`,
                        p.`grade` AS `p_grade`, p.`contact_number` AS `p_contact_number`,
                        e.`registration_id` AS `e_registration_id`, e.`status` AS `e_status`,
                        e.`provider` AS `e_provider`, e.`error_summary` AS `e_error_summary`,
                        e.`attempts` AS `e_attempts`, e.`last_attempt_at` AS `e_last_attempt_at`
                 FROM `competition_registrations` r
                 LEFT JOIN `participants` p ON p.`id` = r.`participant_id`
                 LEFT JOIN `email_delivery_status` e ON e.`registration_id` = r.`id`
                 ORDER BY r.`created_at` DESC, r.`id` DESC'
            )->fetchAll();

            $allItems = [];
            $filtered = [];
            $total = 0;
            $pending = 0;
            $verified = 0;
            $emailAttention = 0;

            foreach ($rows as $row) {
                $reg = self::mapPortalRegistrationRow($row);
                $emailStatus = self::mapEmailStatusRow($row);
                $entry = [
                    'registration' => $reg,
                    'emailStatus' => $emailStatus,
                ];
                $allItems[] = $entry;

                $total++;
                if ($reg['status'] === 'Pending Verification') {
                    $pending++;
                } elseif ($reg['status'] === 'Verified') {
                    $verified++;
                }
                if ($emailStatus && ($emailStatus['status'] === 'Failed' || $emailStatus['status'] === 'Not Configured')) {
                    $emailAttention++;
                }

                if ($competitionFilter !== '' && $reg['competitionId'] !== $competitionFilter) {
                    continue;
                }
                if ($categoryFilter !== '' && $reg['registrationCategory'] !== $categoryFilter) {
                    continue;
                }
                if ($statusFilter !== '' && $reg['status'] !== $statusFilter) {
                    continue;
                }
                if ($search !== '') {
                    $hay = strtolower(implode(' ', [
                        $reg['registrationCode'],
                        $reg['participantName'],
                        $reg['participantEmail'],
                        $reg['schoolName'],
                        $reg['teamName'],
                        $reg['competitionTitle'],
                    ]));
                    if (!str_contains($hay, $search)) {
                        continue;
                    }
                }
                $filtered[] = $entry;
            }

            // Optional pagination support while returning full matching set by default
            $pageParam = isset($_GET['page']) ? max(1, (int)$_GET['page']) : null;
            $pageSizeParam = isset($_GET['pageSize']) ? max(1, min(200, (int)$_GET['pageSize'])) : null;
            $outItems = $filtered;
            $pagination = null;
            if ($pageParam !== null && $pageSizeParam !== null) {
                $totalFiltered = count($filtered);
                $offset = ($pageParam - 1) * $pageSizeParam;
                $outItems = array_slice($filtered, $offset, $pageSizeParam);
                $pagination = [
                    'page' => $pageParam,
                    'pageSize' => $pageSizeParam,
                    'totalItems' => $totalFiltered,
                    'totalPages' => max(1, (int)ceil($totalFiltered / $pageSizeParam)),
                ];
            }

            Response::json([
                'ok' => true,
                'items' => $outItems,
                'stats' => [
                    'total' => $total,
                    'pending' => $pending,
                    'verified' => $verified,
                    'emailAttention' => $emailAttention,
                ],
                ...($pagination ? ['pagination' => $pagination] : []),
            ]);
        }

        if ($path === '/admin/registrations/batch-delete' && $method === 'POST') {
            FirebaseAuth::requireAdmin();
            $body = Security::readJsonBody();
            $rawIds = $body['ids'] ?? [];
            if (!is_array($rawIds) || count($rawIds) === 0) {
                Response::error('No registrations selected for deletion.', 400);
            }
            $ids = array_values(array_unique(array_filter(array_map(
                static fn($v): string => is_string($v) ? trim($v) : '',
                $rawIds
            ))));
            if (count($ids) === 0 || count($ids) > 200) {
                Response::error('Provide between 1 and 200 valid registration IDs.', 400);
            }

            $pdo = Database::pdo();
            $pdo->beginTransaction();
            $deletedIds = [];
            try {
                $sel = $pdo->prepare('SELECT `id`, `email_lock_id`, `school_lock_id`, `competition_code` FROM `competition_registrations` WHERE `id` = ? LIMIT 1');
                $delLocksByReg = $pdo->prepare('DELETE FROM `registration_locks` WHERE `registration_id` = ?');
                $delLockById = $pdo->prepare('DELETE FROM `registration_locks` WHERE `lock_id` = ?');
                $delReg = $pdo->prepare('DELETE FROM `competition_registrations` WHERE `id` = ?');

                foreach ($ids as $id) {
                    $sel->execute([$id]);
                    $row = $sel->fetch();
                    if (!$row) {
                        continue;
                    }
                    $delLocksByReg->execute([$id]);
                    if (!empty($row['email_lock_id'])) {
                        $delLockById->execute([(string)$row['email_lock_id']]);
                    }
                    if (!empty($row['school_lock_id'])) {
                        $delLockById->execute([(string)$row['school_lock_id']]);
                    }
                    $delReg->execute([$id]);
                    $deletedIds[] = $id;
                }

                self::syncCompetitionCounters($pdo, null);
                $pdo->commit();
            } catch (\Throwable $e) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                throw $e;
            }

            Response::json([
                'ok' => true,
                'deletedCount' => count($deletedIds),
                'deletedIds' => $deletedIds,
            ]);
        }

        if ($path === '/admin/registrations/resequence' && $method === 'POST') {
            FirebaseAuth::requireAdmin();
            $pdo = Database::pdo();
            $now = Security::isoNow();
            $pdo->beginTransaction();

            $totalRegistrations = 0;
            $updatedRegistrations = 0;
            $maxNumberByCode = [];

            try {
                $rows = $pdo->query(
                    'SELECT `id`, `registration_code`, `competition_id`, `competition_code`, `created_at`
                     FROM `competition_registrations`
                     ORDER BY `created_at` ASC, `id` ASC
                     FOR UPDATE'
                )->fetchAll();

                $totalRegistrations = count($rows);
                $byCode = [];
                foreach (self::COMPETITION_RULES as $rule) {
                    $byCode[$rule['code']] = [];
                }
                foreach ($rows as $row) {
                    $code = self::resolveCompetitionCode($row);
                    $byCode[$code][] = $row;
                }

                $pendingRenames = [];
                foreach ($byCode as $code => $list) {
                    $seq = 0;
                    foreach ($list as $row) {
                        $seq++;
                        $expected = $code . ' ' . $seq;
                        if ((string)$row['registration_code'] !== $expected) {
                            $pendingRenames[] = [
                                'id' => (string)$row['id'],
                                'nextCode' => $expected,
                            ];
                        }
                    }
                    $maxNumberByCode[$code] = $seq;
                }

                // Two-pass rename prevents temporary UNIQUE constraint collision on `registration_code`
                if (count($pendingRenames) > 0) {
                    $tmpStmt = $pdo->prepare('UPDATE `competition_registrations` SET `registration_code` = ?, `updated_at` = ? WHERE `id` = ?');
                    $finalStmt = $pdo->prepare('UPDATE `competition_registrations` SET `registration_code` = ?, `updated_at` = ? WHERE `id` = ?');
                    foreach ($pendingRenames as $idx => $chg) {
                        $tmpStmt->execute(['__TMP__' . $idx . '_' . substr($chg['id'], 0, 20), $now, $chg['id']]);
                    }
                    foreach ($pendingRenames as $chg) {
                        $finalStmt->execute([$chg['nextCode'], $now, $chg['id']]);
                        $updatedRegistrations++;
                    }
                }

                self::syncCompetitionCounters($pdo, null);
                $pdo->commit();
            } catch (\Throwable $e) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                throw $e;
            }

            Response::json([
                'ok' => true,
                'totalRegistrations' => $totalRegistrations,
                'updatedRegistrations' => $updatedRegistrations,
                'maxNumberByCode' => $maxNumberByCode,
            ]);
        }

        if ($path === '/admin/registrations/reset' && $method === 'POST') {
            FirebaseAuth::requireAdmin();
            $body = Security::readJsonBody();
            $confirm = strtoupper(trim((string)($body['confirmationText'] ?? '')));
            if ($confirm !== 'RESET') {
                Response::error('Please type RESET to confirm deleting all registrations and resetting competition counters.', 400);
            }

            $pdo = Database::pdo();
            $pdo->beginTransaction();
            try {
                $deletedEmails = (int)$pdo->query('SELECT COUNT(*) FROM `email_delivery_status`')->fetchColumn();
                $deletedLocks = (int)$pdo->query('SELECT COUNT(*) FROM `registration_locks`')->fetchColumn();
                $deletedRegs = (int)$pdo->query('SELECT COUNT(*) FROM `competition_registrations`')->fetchColumn();
                $deletedCounters = (int)$pdo->query('SELECT COUNT(*) FROM `registration_counters`')->fetchColumn();

                $pdo->exec('DELETE FROM `email_delivery_status`');
                $pdo->exec('DELETE FROM `registration_locks`');
                $pdo->exec('DELETE FROM `competition_registrations`');
                $pdo->exec('DELETE FROM `registration_counters`');

                $pdo->commit();
            } catch (\Throwable $e) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                throw $e;
            }

            Response::json([
                'ok' => true,
                'deletedRegistrations' => $deletedRegs,
                'deletedLocks' => $deletedLocks,
                'deletedCounters' => $deletedCounters,
                'deletedEmailStatuses' => $deletedEmails,
            ]);
        }

        if (preg_match('#^/admin/registrations/([^/]+)/retry-email$#', $path, $m) && $method === 'POST') {
            FirebaseAuth::requireAdmin();
            $id = rawurldecode($m[1]);
            $fetched = self::fetchAdminRegistrationById($id);
            if ($fetched['ok'] === false) {
                Response::error($fetched['error'], $fetched['status']);
            }
            $emailStatus = self::sendAndRecordConfirmationEmail($fetched['item']['registration']);
            Response::json([
                'ok' => true,
                'emailStatus' => $emailStatus,
            ]);
        }

        if (preg_match('#^/admin/registrations/([^/]+)$#', $path, $m)) {
            $id = rawurldecode($m[1]);

            if ($method === 'GET') {
                FirebaseAuth::requireAdmin();
                Response::noStoreHeaders();
                $fetched = self::fetchAdminRegistrationById($id);
                if ($fetched['ok'] === false) {
                    Response::error($fetched['error'], $fetched['status']);
                }
                Response::json(['ok' => true] + $fetched['item']);
            }

            if ($method === 'PATCH' || $method === 'PUT') {
                $admin = FirebaseAuth::requireAdmin();
                $body = Security::readJsonBody();
                $fetched = self::fetchAdminRegistrationById($id);
                if ($fetched['ok'] === false) {
                    Response::error($fetched['error'], $fetched['status']);
                }
                $existing = $fetched['item']['registration'];

                $nextStatus = trim((string)($body['status'] ?? $existing['status']));
                if (!in_array($nextStatus, self::PORTAL_REGISTRATION_STATUSES, true)) {
                    Response::error('Invalid registration verification status.', 400);
                }

                $reviewNotes = array_key_exists('reviewNotes', $body)
                    ? mb_substr(trim((string)($body['reviewNotes'] ?? '')), 0, 400)
                    : (string)($existing['reviewNotes'] ?? '');

                $pName = isset($body['participantName']) ? mb_substr(trim((string)$body['participantName']), 0, 120) : $existing['participantName'];
                $pPhone = isset($body['participantPhone']) ? substr(trim((string)$body['participantPhone']), 0, 30) : $existing['participantPhone'];
                $pGrade = isset($body['participantGrade']) ? self::parseGradeInt($body['participantGrade'], (int)$existing['participantGrade']) : (int)$existing['participantGrade'];
                $teamName = isset($body['teamName']) ? mb_substr(trim((string)$body['teamName']), 0, 120) : $existing['teamName'];

                $reviewer = $admin['email'] ?: $admin['uid'];
                $now = Security::isoNow();
                $releaseLocks = !empty($body['releaseLocks']) && ($nextStatus === 'Rejected' || $nextStatus === 'Cancelled');

                $pdo = Database::pdo();
                $pdo->beginTransaction();
                try {
                    $pdo->prepare(
                        'UPDATE `competition_registrations`
                         SET `status` = ?, `participant_name` = ?, `participant_phone` = ?, `participant_grade` = ?,
                             `team_name` = ?, `reviewed_by` = ?, `reviewed_at` = ?, `review_notes` = ?, `updated_at` = ?
                         WHERE `id` = ?'
                    )->execute([$nextStatus, $pName, $pPhone, $pGrade, $teamName, $reviewer, $now, $reviewNotes, $now, $id]);

                    if ($releaseLocks) {
                        $pdo->prepare('DELETE FROM `registration_locks` WHERE `registration_id` = ?')->execute([$id]);
                        if (!empty($existing['emailLockId'])) {
                            $pdo->prepare('DELETE FROM `registration_locks` WHERE `lock_id` = ?')->execute([(string)$existing['emailLockId']]);
                        }
                        if (!empty($existing['schoolLockId'])) {
                            $pdo->prepare('DELETE FROM `registration_locks` WHERE `lock_id` = ?')->execute([(string)$existing['schoolLockId']]);
                        }
                    }

                    $pdo->commit();
                } catch (\Throwable $e) {
                    if ($pdo->inTransaction()) {
                        $pdo->rollBack();
                    }
                    throw $e;
                }

                $updated = self::fetchAdminRegistrationById($id);
                Response::json(['ok' => true] + ($updated['ok'] ? $updated['item'] : ['registration' => $existing, 'emailStatus' => null]));
            }

            if ($method === 'DELETE') {
                FirebaseAuth::requireAdmin();
                $pdo = Database::pdo();
                $pdo->beginTransaction();
                try {
                    $sel = $pdo->prepare('SELECT `id`, `email_lock_id`, `school_lock_id`, `competition_code` FROM `competition_registrations` WHERE `id` = ? LIMIT 1 FOR UPDATE');
                    $sel->execute([$id]);
                    $row = $sel->fetch();
                    if (!$row) {
                        $pdo->rollBack();
                        Response::error('Registration record not found.', 404);
                    }

                    $pdo->prepare('DELETE FROM `registration_locks` WHERE `registration_id` = ?')->execute([$id]);
                    if (!empty($row['email_lock_id'])) {
                        $pdo->prepare('DELETE FROM `registration_locks` WHERE `lock_id` = ?')->execute([(string)$row['email_lock_id']]);
                    }
                    if (!empty($row['school_lock_id'])) {
                        $pdo->prepare('DELETE FROM `registration_locks` WHERE `lock_id` = ?')->execute([(string)$row['school_lock_id']]);
                    }

                    $pdo->prepare('DELETE FROM `competition_registrations` WHERE `id` = ?')->execute([$id]);
                    self::syncCompetitionCounters($pdo, self::resolveCompetitionCode($row));
                    $pdo->commit();
                } catch (\Throwable $e) {
                    if ($pdo->inTransaction()) {
                        $pdo->rollBack();
                    }
                    throw $e;
                }

                Response::json(['ok' => true, 'deletedId' => $id]);
            }
        }

        // ---------------- ADMIN LEGACY OVERVIEW & SUBMISSION ROUTES ----------------
        if ($path === '/admin/participants/overview' && $method === 'GET') {
            FirebaseAuth::requireAdmin();
            Response::noStoreHeaders();
            Response::json(self::adminOverview(
                (string)($_GET['search'] ?? ''),
                (string)($_GET['competitionId'] ?? ''),
                (string)($_GET['status'] ?? '')
            ));
        }

        if (preg_match('#^/admin/participants/registrations/([^/]+)/status$#', $path, $m) && $method === 'PATCH') {
            FirebaseAuth::requireAdmin();
            $id = rawurldecode($m[1]);
            $body = Security::readJsonBody();
            $status = (string)($body['status'] ?? 'Confirmed');
            $allowed = array_merge(self::PORTAL_REGISTRATION_STATUSES, ['Confirmed', 'Pending', 'Waitlisted', 'Cancelled']);
            if (!in_array($status, $allowed, true)) {
                Response::error('Invalid registration status.', 400);
            }
            $stmt = Database::pdo()->prepare('UPDATE `competition_registrations` SET `status` = ?, `updated_at` = ? WHERE `id` = ?');
            $stmt->execute([$status, Security::isoNow(), $id]);
            if ($stmt->rowCount() === 0) {
                Response::error('Registration record not found.', 404);
            }
            Response::json(['ok' => true]);
        }

        if (preg_match('#^/admin/participants/submissions/([^/]+)/file$#', $path, $m) && $method === 'GET') {
            FirebaseAuth::requireAdmin();
            $id = rawurldecode($m[1]);
            $stmt = Database::pdo()->prepare('SELECT * FROM `competition_submissions` WHERE `id` = ?');
            $stmt->execute([$id]);
            $row = $stmt->fetch();
            if (!$row || empty($row['storage_key'])) {
                Response::error('Submitted file not found.', 404);
            }
            $abs = Security::resolveUploadPath('submissions/' . basename((string)$row['storage_key']));
            if ($abs === null) {
                Response::error('Submitted file not found.', 404);
            }
            Response::downloadFile($abs, (string)($row['file_name'] ?: $row['storage_key']), (string)($row['file_mime'] ?: 'application/octet-stream'));
        }

        if (preg_match('#^/admin/participants/submissions/([^/]+)$#', $path, $m) && $method === 'PATCH') {
            FirebaseAuth::requireAdmin();
            $id = rawurldecode($m[1]);
            $body = Security::readJsonBody();
            $status = (string)($body['status'] ?? 'Submitted');
            if (!in_array($status, ['Submitted', 'Under Review', 'Accepted', 'Revision Requested', 'Disqualified'], true)) {
                Response::error('Invalid submission status.', 400);
            }
            $pdo = Database::pdo();
            $sel = $pdo->prepare('SELECT * FROM `competition_submissions` WHERE `id` = ?');
            $sel->execute([$id]);
            $existing = $sel->fetch();
            if (!$existing) {
                Response::error('Submission record not found.', 404);
            }
            $feedback = is_string($body['adminFeedback'] ?? null)
                ? mb_substr(trim($body['adminFeedback']), 0, 1200)
                : (string)$existing['admin_feedback'];
            $allowReplace = is_bool($body['allowReplace'] ?? null)
                ? ($body['allowReplace'] ? 1 : 0)
                : (int)$existing['allow_replace'];

            $pdo->prepare(
                'UPDATE `competition_submissions` SET `status` = ?, `admin_feedback` = ?, `allow_replace` = ?, `updated_at` = ? WHERE `id` = ?'
            )->execute([$status, $feedback, $allowReplace, Security::isoNow(), $id]);

            $sel->execute([$id]);
            Response::json(['ok' => true, 'submission' => self::mapSubmission($sel->fetch() ?: [], false)]);
        }

        if (preg_match('#^/admin/participants/submission-settings/([^/]+)$#', $path, $m) && $method === 'PUT') {
            FirebaseAuth::requireAdmin();
            $compId = rawurldecode($m[1]);
            if (!isset(self::COMPETITION_RULES[$compId])) {
                Response::error('Unknown competition ID.', 400);
            }
            $body = Security::readJsonBody();
            $cleanDeadline = null;
            if (is_string($body['submissionDeadlineIso'] ?? null) && trim($body['submissionDeadlineIso']) !== '') {
                $ms = Security::parseIsoToMs($body['submissionDeadlineIso']);
                if ($ms === null) {
                    Response::error('Submission deadline must be a valid date and time.', 400);
                }
                $cleanDeadline = Security::msToIso($ms);
            }
            $open = !empty($body['submissionOpen']) ? 1 : 0;
            $instr = is_string($body['submissionInstructions'] ?? null) ? mb_substr(trim($body['submissionInstructions']), 0, 1500) : '';
            $allowRepl = is_bool($body['allowReplacement'] ?? null) ? ($body['allowReplacement'] ? 1 : 0) : 1;

            Database::pdo()->prepare(
                'INSERT INTO `competition_submission_settings` (
                    `competition_id`, `submission_open`, `submission_deadline_iso`, `submission_instructions`, `allow_replacement`, `updated_at`
                 ) VALUES (?, ?, ?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE
                    `submission_open` = VALUES(`submission_open`),
                    `submission_deadline_iso` = VALUES(`submission_deadline_iso`),
                    `submission_instructions` = VALUES(`submission_instructions`),
                    `allow_replacement` = VALUES(`allow_replacement`),
                    `updated_at` = VALUES(`updated_at`)'
            )->execute([$compId, $open, $cleanDeadline, $instr, $allowRepl, Security::isoNow()]);

            Response::json([
                'ok' => true,
                'settings' => array_merge(['competitionId' => $compId], self::getSubmissionSettings($compId)),
            ]);
        }

        if ($path === '/admin/participants/announcements' && $method === 'POST') {
            $admin = FirebaseAuth::requireAdmin();
            $body = Security::readJsonBody();
            $title = trim((string)($body['title'] ?? ''));
            $message = trim((string)($body['message'] ?? ''));
            if (mb_strlen($title) < 3 || mb_strlen($title) > 140) {
                Response::error('Announcement title must be between 3 and 140 characters.', 400);
            }
            if (mb_strlen($message) < 5 || mb_strlen($message) > 2000) {
                Response::error('Announcement message must be between 5 and 2000 characters.', 400);
            }
            $compId = (is_string($body['competitionId'] ?? null) && trim($body['competitionId']) !== '')
                ? trim($body['competitionId'])
                : null;
            if ($compId !== null && !isset(self::COMPETITION_RULES[$compId])) {
                Response::error('Invalid competition selected for announcement.', 400);
            }
            $id = 'ann_' . substr(Security::uuidV4(), 0, 8);
            $now = Security::isoNow();
            Database::pdo()->prepare(
                'INSERT INTO `competition_announcements` (`id`, `competition_id`, `title`, `message`, `created_by`, `created_at`)
                 VALUES (?, ?, ?, ?, ?, ?)'
            )->execute([$id, $compId, $title, $message, $admin['email'], $now]);

            Response::json([
                'ok' => true,
                'announcement' => [
                    'id' => $id,
                    'competitionId' => $compId,
                    'title' => $title,
                    'message' => $message,
                    'createdBy' => $admin['email'],
                    'createdAt' => $now,
                ],
            ], 201);
        }

        if (preg_match('#^/admin/participants/announcements/([^/]+)$#', $path, $m) && $method === 'DELETE') {
            FirebaseAuth::requireAdmin();
            Database::pdo()->prepare('DELETE FROM `competition_announcements` WHERE `id` = ?')->execute([rawurldecode($m[1])]);
            Response::json(['ok' => true]);
        }

        if ($path === '/admin/participants/export-csv' && $method === 'GET') {
            FirebaseAuth::requireAdmin();
            $data = self::adminOverview(
                (string)($_GET['search'] ?? ''),
                (string)($_GET['competitionId'] ?? ''),
                (string)($_GET['status'] ?? '')
            );

            $header = implode(',', [
                'Registration ID', 'Full Name', 'Email', 'School', 'Grade', 'Contact Number',
                'Competition', 'Category', 'Format', 'Team Name', 'Registration Status',
                'Submission Status', 'Submission Link', 'Submission File', 'Registered At',
            ]);

            $lines = [$header];
            foreach ($data['registrations'] as $reg) {
                $lines[] = implode(',', [
                    Security::csvCell($reg['registrationCode']),
                    Security::csvCell($reg['participant']['fullName']),
                    Security::csvCell($reg['participant']['email']),
                    Security::csvCell($reg['participant']['school']),
                    Security::csvCell($reg['participant']['grade']),
                    Security::csvCell($reg['participant']['contactNumber']),
                    Security::csvCell($reg['competitionTitle']),
                    Security::csvCell($reg['category']),
                    Security::csvCell($reg['participationType']),
                    Security::csvCell($reg['teamName']),
                    Security::csvCell($reg['status']),
                    Security::csvCell($reg['submission']['status'] ?? 'Not Submitted'),
                    Security::csvCell($reg['submission']['linkUrl'] ?? ''),
                    Security::csvCell($reg['submission']['fileName'] ?? ''),
                    Security::csvCell($reg['createdAt']),
                ]);
            }

            Response::csv(implode("\r\n", $lines), 'infrax-registrations.csv');
        }

        return false;
    }
}
