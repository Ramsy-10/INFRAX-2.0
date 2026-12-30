<?php
declare(strict_types=1);

namespace InfraX\Modules;

use InfraX\Database;
use InfraX\FirebaseAuth;
use InfraX\Mailer;
use InfraX\Response;
use InfraX\Security;

final class FrameforwardModule
{
    private const MAX_BYTES = 5242880; // 5 MB
    private const SUBMISSION_STATUSES = ['Received', 'Under Review', 'Shortlisted', 'Selected', 'Not Selected', 'Published'];
    private const WORKSHOP_STATUSES = ['Upcoming', 'Ongoing', 'Completed', 'Archived'];
    private const ASSIGNMENT_STATUSES = ['Assigned', 'Confirmed', 'Waitlisted', 'Removed'];
    private const ATTENDANCE_STATUSES = ['Pending', 'Present', 'Absent', 'Excused'];

    private static function getDefaultConfig(): array
    {
        return [
            'id' => 'main',
            'projectName' => 'FRAMEFORWARD 2027',
            'tagline' => 'National Photography Workshop & Capture Exhibition',
            'description' => 'Submit your creative photography captures for the Frameforward exhibition.',
            'coverImageUrl' => '',
            'introText' => '',
            'instructions' => '',
            'contactDetails' => '',
            'submissionOpenDate' => '2027-01-01',
            'submissionDeadline' => '2027-02-15',
            'firstWorkshopDate' => '2027-02-22',
            'workshopSummary' => '',
            'maxPhotographs' => 5,
            'eligibleGrades' => 'Grades 8–13',
            'visibility' => 'published',
            'submissionStatus' => 'open',
            'enabled' => true,
            'title' => 'FRAMEFORWARD 2027',
            'subtitle' => 'National Photography Workshop & Capture Exhibition',
            'announcement' => 'Submit your creative photography captures for the Frameforward exhibition.',
            'updatedAt' => '',
            'updatedBy' => '',
        ];
    }

    private static function formatRefCode(int $seq): string
    {
        return 'FF-2027-' . str_pad((string)max(1, $seq), 4, '0', STR_PAD_LEFT);
    }

    private static function parseRefSequence(string $refCode): int
    {
        if (preg_match('/(\d+)$/', trim($refCode), $m)) {
            return (int)$m[1];
        }
        return 0;
    }

    private static function ensureSeeded(\PDO $pdo): void
    {
        $now = Security::isoNow();

        $cfgExists = $pdo->query('SELECT `id` FROM `frameforward_config` WHERE `id` = "main"')->fetch();
        if (!$cfgExists) {
            $d = self::getDefaultConfig();
            $pdo->prepare(
                'INSERT INTO `frameforward_config` (
                    `id`, `enabled`, `title`, `subtitle`, `announcement`,
                    `project_name`, `tagline`, `description`, `cover_image_url`, `intro_text`,
                    `instructions`, `contact_details`, `submission_open_date`, `submission_deadline`,
                    `first_workshop_date`, `workshop_summary`, `max_photographs`, `eligible_grades`,
                    `visibility`, `submission_status`, `updated_at`, `updated_by`
                 ) VALUES ("main", 1, ?, ?, ?, ?, ?, ?, "", "", "", "", ?, ?, ?, "", ?, ?, ?, ?, ?, "system")'
            )->execute([
                $d['projectName'],
                $d['tagline'],
                $d['description'],
                $d['projectName'],
                $d['tagline'],
                $d['description'],
                $d['submissionOpenDate'],
                $d['submissionDeadline'],
                $d['firstWorkshopDate'],
                $d['maxPhotographs'],
                $d['eligibleGrades'],
                $d['visibility'],
                $d['submissionStatus'],
                $now,
            ]);
        }

        $cntExists = $pdo->query('SELECT `id` FROM `frameforward_counters` WHERE `id` = "main"')->fetch();
        if (!$cntExists) {
            $maxSeqRow = $pdo->query('SELECT COUNT(*) AS cnt FROM `frameforward_submissions`')->fetch();
            $cnt = (int)($maxSeqRow['cnt'] ?? 0);
            $lastCode = $cnt > 0 ? self::formatRefCode($cnt) : '';
            $pdo->prepare(
                'INSERT INTO `frameforward_counters` (`id`, `last_sequence`, `last_reference_code`, `updated_at`)
                 VALUES ("main", ?, ?, ?)'
            )->execute([$cnt, $lastCode, $now]);
        }

        $wsCount = (int)($pdo->query('SELECT COUNT(*) AS cnt FROM `frameforward_workshops`')->fetch()['cnt'] ?? 0);
        if ($wsCount === 0) {
            $pdo->prepare(
                'INSERT INTO `frameforward_workshops` (
                    `id`, `title`, `description`, `workshop_date`, `start_time`, `end_time`,
                    `venue`, `image_url`, `instructor`, `capacity`, `status`, `additional_instructions`,
                    `display_order`, `created_at`, `updated_at`, `updated_by`
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, "", ?, ?, "Upcoming", ?, 1, ?, ?, "system")'
            )->execute([
                'ws-1',
                'Capture the Moment — Photography Masterclass',
                'Learn advanced composition, lighting, and visual storytelling techniques from experienced photographers.',
                '2027-02-22',
                '09:00',
                '13:00',
                'Bandaranayaka Maha Vidyalaya Main Hall',
                'Guest Master Photographer',
                100,
                'Bring your camera or smartphone.',
                $now,
                $now,
            ]);
        }
    }

    /** @return array<string, mixed> */
    private static function getConfig(\PDO $pdo): array
    {
        self::ensureSeeded($pdo);
        $row = $pdo->query('SELECT * FROM `frameforward_config` WHERE `id` = "main"')->fetch();
        if (!$row) {
            return self::getDefaultConfig();
        }
        $defaults = self::getDefaultConfig();

        $projectName = trim((string)($row['project_name'] ?? '')) ?: trim((string)($row['title'] ?? '')) ?: $defaults['projectName'];
        $tagline = trim((string)($row['tagline'] ?? '')) ?: trim((string)($row['subtitle'] ?? '')) ?: $defaults['tagline'];
        $description = trim((string)($row['description'] ?? '')) ?: trim((string)($row['announcement'] ?? '')) ?: $defaults['description'];
        $visibility = trim((string)($row['visibility'] ?? ''));
        if ($visibility !== 'hidden' && $visibility !== 'published') {
            $visibility = ((int)($row['enabled'] ?? 1)) === 1 ? 'published' : 'hidden';
        }
        $subStatus = trim((string)($row['submission_status'] ?? ''));
        if ($subStatus !== 'closed' && $subStatus !== 'open') {
            $subStatus = 'open';
        }
        $maxPhotos = (int)($row['max_photographs'] ?? 0);
        if ($maxPhotos <= 0) {
            $maxPhotos = $defaults['maxPhotographs'];
        }

        return [
            'id' => 'main',
            'projectName' => $projectName,
            'tagline' => $tagline,
            'description' => $description,
            'coverImageUrl' => (string)($row['cover_image_url'] ?? ''),
            'introText' => (string)($row['intro_text'] ?? ''),
            'instructions' => (string)($row['instructions'] ?? ''),
            'contactDetails' => (string)($row['contact_details'] ?? ''),
            'submissionOpenDate' => (string)($row['submission_open_date'] ?? $defaults['submissionOpenDate']),
            'submissionDeadline' => (string)($row['submission_deadline'] ?? $defaults['submissionDeadline']),
            'firstWorkshopDate' => (string)($row['first_workshop_date'] ?? $defaults['firstWorkshopDate']),
            'workshopSummary' => (string)($row['workshop_summary'] ?? ''),
            'maxPhotographs' => $maxPhotos,
            'eligibleGrades' => trim((string)($row['eligible_grades'] ?? '')) ?: $defaults['eligibleGrades'],
            'visibility' => $visibility,
            'submissionStatus' => $subStatus,
            'enabled' => $visibility === 'published',
            'title' => $projectName,
            'subtitle' => $tagline,
            'announcement' => $description,
            'updatedAt' => (string)($row['updated_at'] ?? ''),
            'updatedBy' => (string)($row['updated_by'] ?? ''),
        ];
    }

    /** @return array<string, mixed> */
    private static function mapSubmission(array $r): array
    {
        $id = (string)$r['id'];
        $refCode = trim((string)($r['reference_code'] ?? ''));
        if ($refCode === '') {
            $refCode = $id;
        }
        $createdAt = (string)($r['created_at'] ?? '');
        $updatedAt = trim((string)($r['updated_at'] ?? '')) ?: $createdAt;
        $driveUrl = trim((string)($r['drive_folder_url'] ?? ''));
        $imageUrlRaw = trim((string)($r['image_url'] ?? ''));
        if ($driveUrl === '' && $imageUrlRaw !== '' && str_starts_with($imageUrlRaw, 'http')) {
            $driveUrl = $imageUrlRaw;
        }
        $hasStoredBinary = !empty($r['storage_path']) || !empty($r['data']);
        $imageUrl = $imageUrlRaw !== ''
            ? $imageUrlRaw
            : ($hasStoredBinary ? ('/api/frameforward/submissions/' . rawurlencode($id) . '/image?v=' . rawurlencode($createdAt ?: '1')) : $driveUrl);

        $gradeDigits = preg_replace('/\D+/', '', (string)($r['grade'] ?? '10')) ?? '10';
        $gradeInt = (int)($gradeDigits !== '' ? $gradeDigits : '10');
        if ($gradeInt < 6 || $gradeInt > 13) {
            $gradeInt = 10;
        }

        $status = trim((string)($r['status'] ?? 'Received'));
        if ($status === 'Published') {
            $status = 'Selected';
        } elseif (!in_array($status, self::SUBMISSION_STATUSES, true)) {
            $status = 'Received';
        }

        return [
            'id' => $id,
            'referenceCode' => $refCode,
            'fullName' => (string)($r['participant_name'] ?? ''),
            'participantName' => (string)($r['participant_name'] ?? ''),
            'grade' => $gradeInt,
            'schoolName' => (string)($r['school_name'] ?? ''),
            'contactNumber' => (string)($r['contact_number'] ?? ''),
            'email' => (string)($r['participant_email'] ?? ''),
            'participantEmail' => (string)($r['participant_email'] ?? ''),
            'driveFolderUrl' => $driveUrl,
            'photoDescription' => (string)($r['description'] ?? ''),
            'description' => (string)($r['description'] ?? ''),
            'title' => (string)($r['title'] ?? ''),
            'category' => (string)($r['category'] ?? 'General'),
            'imageUrl' => $imageUrl,
            'thumbnailUrl' => !empty($r['thumbnail_url']) ? (string)$r['thumbnail_url'] : $imageUrl,
            'confirmedOriginal' => ((int)($r['confirmed_original'] ?? 1)) === 1,
            'confirmedPermission' => ((int)($r['confirmed_permission'] ?? 1)) === 1,
            'status' => $status,
            'reviewerNotes' => (string)($r['reviewer_notes'] ?? ''),
            'reviewedBy' => (string)($r['reviewed_by'] ?? ''),
            'reviewedAt' => (string)($r['reviewed_at'] ?? ''),
            'likesCount' => (int)($r['likes_count'] ?? 0),
            'displayOrder' => (int)($r['display_order'] ?? 0),
            'submittedAt' => $createdAt,
            'createdAt' => $createdAt,
            'updatedAt' => $updatedAt,
        ];
    }

    /** @return array<string, mixed> */
    private static function mapWorkshop(array $r): array
    {
        return [
            'id' => (string)$r['id'],
            'title' => (string)($r['title'] ?? ''),
            'description' => (string)($r['description'] ?? ''),
            'workshopDate' => (string)($r['workshop_date'] ?? ''),
            'startTime' => (string)($r['start_time'] ?? ''),
            'endTime' => (string)($r['end_time'] ?? ''),
            'venue' => (string)($r['venue'] ?? ''),
            'imageUrl' => (string)($r['image_url'] ?? ''),
            'instructor' => (string)($r['instructor'] ?? ''),
            'capacity' => (int)($r['capacity'] ?? 0),
            'status' => in_array((string)($r['status'] ?? ''), self::WORKSHOP_STATUSES, true) ? (string)$r['status'] : 'Upcoming',
            'additionalInstructions' => (string)($r['additional_instructions'] ?? ''),
            'displayOrder' => (int)($r['display_order'] ?? 1),
            'createdAt' => (string)($r['created_at'] ?? ''),
            'updatedAt' => (string)($r['updated_at'] ?? ''),
            'updatedBy' => (string)($r['updated_by'] ?? ''),
        ];
    }

    /** @return array<string, mixed> */
    private static function mapParticipation(array $r): array
    {
        return [
            'id' => (string)$r['id'],
            'workshopId' => (string)$r['workshop_id'],
            'submissionId' => (string)$r['submission_id'],
            'referenceCode' => (string)($r['reference_code'] ?? ''),
            'studentName' => (string)($r['student_name'] ?? ''),
            'grade' => (int)($r['grade'] ?? 10),
            'contactNumber' => (string)($r['contact_number'] ?? ''),
            'email' => (string)($r['email'] ?? ''),
            'assignmentStatus' => in_array((string)($r['assignment_status'] ?? ''), self::ASSIGNMENT_STATUSES, true)
                ? (string)$r['assignment_status']
                : 'Assigned',
            'attendanceStatus' => in_array((string)($r['attendance_status'] ?? ''), self::ATTENDANCE_STATUSES, true)
                ? (string)$r['attendance_status']
                : 'Pending',
            'notes' => (string)($r['notes'] ?? ''),
            'assignedAt' => (string)($r['assigned_at'] ?? ''),
            'updatedAt' => (string)($r['updated_at'] ?? ''),
            'updatedBy' => (string)($r['updated_by'] ?? ''),
        ];
    }

    /** @return array<string, mixed> */
    private static function getCounterStatus(\PDO $pdo): array
    {
        self::ensureSeeded($pdo);
        $cntRow = $pdo->query('SELECT * FROM `frameforward_counters` WHERE `id` = "main"')->fetch();
        $totalRow = $pdo->query('SELECT COUNT(*) AS c FROM `frameforward_submissions`')->fetch();
        $lastSeq = (int)($cntRow['last_sequence'] ?? 0);
        $lastCode = trim((string)($cntRow['last_reference_code'] ?? ''));

        // Keep counter synchronized if submissions exceed stored counter
        $subs = $pdo->query('SELECT `reference_code` FROM `frameforward_submissions`')->fetchAll();
        $maxParsed = 0;
        foreach ($subs as $s) {
            $seq = self::parseRefSequence((string)($s['reference_code'] ?? ''));
            if ($seq > $maxParsed) {
                $maxParsed = $seq;
            }
        }
        if ($maxParsed > $lastSeq) {
            $lastSeq = $maxParsed;
            $lastCode = self::formatRefCode($lastSeq);
        }

        return [
            'totalSubmissions' => (int)($totalRow['c'] ?? 0),
            'lastSequence' => $lastSeq,
            'lastReferenceCode' => $lastCode !== '' ? $lastCode : null,
            'nextReferenceCode' => self::formatRefCode($lastSeq + 1),
        ];
    }

    /** @param list<string> $row */
    private static function csvRow(array $row): string
    {
        $escaped = array_map(static function (string $val): string {
            $clean = str_replace(["\r\n", "\r"], "\n", $val);
            if ($clean !== '' && in_array($clean[0], ['=', '+', '-', '@'], true)) {
                $clean = "'" . $clean;
            }
            return '"' . str_replace('"', '""', $clean) . '"';
        }, $row);
        return implode(',', $escaped) . "\r\n";
    }

    public static function handle(string $method, string $path): bool
    {
        // Public config
        if ($path === '/frameforward/config' && $method === 'GET') {
            Response::noStoreHeaders();
            $pdo = Database::pdo();
            Response::json(['config' => self::getConfig($pdo)]);
        }

        // Public workshops
        if ($path === '/frameforward/workshops' && $method === 'GET') {
            Response::noStoreHeaders();
            $pdo = Database::pdo();
            self::ensureSeeded($pdo);
            $rows = $pdo->query(
                'SELECT * FROM `frameforward_workshops`
                 WHERE `status` <> "Archived"
                 ORDER BY `display_order` ASC, `workshop_date` ASC, `created_at` ASC'
            )->fetchAll();
            Response::json(['workshops' => array_map([self::class, 'mapWorkshop'], $rows)]);
        }

        // Public submissions list (selected / published)
        if ($path === '/frameforward/submissions' && $method === 'GET') {
            Response::noStoreHeaders();
            $pdo = Database::pdo();
            $rows = $pdo->query(
                'SELECT * FROM `frameforward_submissions`
                 WHERE `status` IN ("Selected", "Published", "Shortlisted")
                 ORDER BY `display_order` ASC, `created_at` DESC'
            )->fetchAll();
            Response::json(['submissions' => array_map([self::class, 'mapSubmission'], $rows)]);
        }

        // Public create submission (Google Drive folder URL primary, optional image bytes, optional email)
        if ($path === '/frameforward/submissions' && $method === 'POST') {
            $ip = Security::clientIp();
            if (Database::isRateLimited('ff_sub:' . $ip, 25, 15 * 60 * 1000)) {
                Response::error('Too many Frameforward submissions from this network. Please wait a few minutes.', 429);
            }

            try {
                $pdo = Database::pdo();
                $cfg = self::getConfig($pdo);
                if (($cfg['visibility'] ?? 'published') === 'hidden' || ($cfg['submissionStatus'] ?? 'open') === 'closed') {
                    throw new \RuntimeException('Frameforward submissions are currently closed.');
                }

                $body = Security::readJsonBody();
                $fullName = trim((string)($body['fullName'] ?? $body['participantName'] ?? ''));
                $email = strtolower(trim((string)($body['email'] ?? $body['participantEmail'] ?? '')));
                $school = trim((string)($body['schoolName'] ?? '')) ?: 'Bandaranayaka Maha Vidyalaya — Kegalle';
                $gradeRaw = trim((string)($body['grade'] ?? ''));
                $gradeNum = (int)preg_replace('/\D+/', '', $gradeRaw);
                $contactNumber = trim((string)($body['contactNumber'] ?? ''));
                $contactDigits = preg_replace('/\D+/', '', $contactNumber) ?? '';
                $driveFolderUrl = trim((string)($body['driveFolderUrl'] ?? $body['imageUrl'] ?? ''));
                $photoDescription = trim((string)($body['photoDescription'] ?? $body['description'] ?? ''));
                $title = trim((string)($body['title'] ?? '')) ?: (mb_substr($photoDescription, 0, 80) ?: 'Photography Submission');
                $category = trim((string)($body['category'] ?? 'General')) ?: 'General';

                $confirmedOriginal = array_key_exists('confirmedOriginal', $body) ? (bool)$body['confirmedOriginal'] : true;
                $confirmedPermission = array_key_exists('confirmedPermission', $body) ? (bool)$body['confirmedPermission'] : true;

                $dataBase64 = is_string($body['dataBase64'] ?? null) ? trim((string)$body['dataBase64']) : '';
                $mimeRaw = $body['mimeType'] ?? 'image/jpeg';

                if (strlen($fullName) < 2 || strlen($fullName) > 160) {
                    throw new \RuntimeException('Please enter your full name.');
                }
                if ($gradeNum < 8 || $gradeNum > 13) {
                    throw new \RuntimeException('Please select an eligible grade between Grade 8 and Grade 13.');
                }
                if ($contactNumber !== '' && (strlen($contactDigits) < 9 || strlen($contactNumber) > 30)) {
                    throw new \RuntimeException('Please enter a valid contact phone number (at least 9 digits).');
                }
                if ($email !== '' && !Security::isValidEmail($email)) {
                    throw new \RuntimeException('Please enter a valid email address or leave it blank.');
                }
                if (!$confirmedOriginal || !$confirmedPermission) {
                    throw new \RuntimeException('Please confirm both required declarations before submitting.');
                }

                $hasImageData = $dataBase64 !== '';
                if (!$hasImageData) {
                    if ($driveFolderUrl === '' || !preg_match('#^https://#i', $driveFolderUrl) || strlen($driveFolderUrl) > 1000) {
                        throw new \RuntimeException('Please provide a valid HTTPS Google Drive folder URL.');
                    }
                }

                $normMime = 'image/jpeg';
                $relPath = '';
                $bytes = null;
                $id = 'ff_' . substr(str_replace('-', '', Security::uuidV4()), 0, 12);

                if ($hasImageData) {
                    $normMime = Security::normalizeImageMime($mimeRaw, false) ?? 'image/jpeg';
                    $cleanB64 = preg_replace('/^data:[^;]+;base64,/i', '', $dataBase64) ?? '';
                    $decoded = base64_decode($cleanB64, true);
                    if ($decoded === false || strlen($decoded) === 0) {
                        throw new \RuntimeException('Uploaded photo image is empty.');
                    }
                    if (strlen($decoded) > self::MAX_BYTES) {
                        throw new \RuntimeException('Photo exceeds 5 MB limit.');
                    }
                    $ext = Security::extFromImageMime($normMime);
                    $relPath = Security::writeUploadFile('frameforward', $id . '.' . $ext, $decoded);
                    $bytes = $decoded;
                }

                $now = Security::isoNow();
                $refCode = '';

                $pdo->beginTransaction();
                try {
                    self::ensureSeeded($pdo);
                    $cntStmt = $pdo->query('SELECT `last_sequence` FROM `frameforward_counters` WHERE `id` = "main" FOR UPDATE');
                    $cntRow = $cntStmt->fetch();
                    $lastSeq = (int)($cntRow['last_sequence'] ?? 0);

                    $existingRefs = $pdo->query('SELECT `reference_code` FROM `frameforward_submissions` FOR UPDATE')->fetchAll();
                    foreach ($existingRefs as $er) {
                        $seq = self::parseRefSequence((string)($er['reference_code'] ?? ''));
                        if ($seq > $lastSeq) {
                            $lastSeq = $seq;
                        }
                    }

                    $nextSeq = $lastSeq + 1;
                    $refCode = self::formatRefCode($nextSeq);
                    $maxOrder = (int)($pdo->query('SELECT COALESCE(MAX(`display_order`), 0) AS m FROM `frameforward_submissions`')->fetch()['m'] ?? 0);

                    $ins = $pdo->prepare(
                        'INSERT INTO `frameforward_submissions` (
                            `id`, `reference_code`, `participant_name`, `participant_email`, `school_name`, `grade`,
                            `contact_number`, `drive_folder_url`, `title`, `description`, `category`,
                            `image_url`, `thumbnail_url`, `mime_type`, `storage_path`, `data`,
                            `confirmed_original`, `confirmed_permission`, `status`, `reviewer_notes`,
                            `reviewed_by`, `reviewed_at`, `likes_count`, `display_order`, `created_at`, `updated_at`
                         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, "", ?, ?, ?, ?, ?, "Received", "", "", "", 0, ?, ?, ?)'
                    );
                    $ins->execute([
                        $id,
                        $refCode,
                        substr($fullName, 0, 160),
                        substr($email, 0, 191),
                        substr($school, 0, 160),
                        'Grade ' . $gradeNum,
                        substr($contactNumber, 0, 64),
                        substr($driveFolderUrl, 0, 1024),
                        substr($title, 0, 160),
                        substr($photoDescription, 0, 4000),
                        substr($category, 0, 64),
                        substr($driveFolderUrl, 0, 512),
                        $normMime,
                        $relPath,
                        $bytes,
                        $confirmedOriginal ? 1 : 0,
                        $confirmedPermission ? 1 : 0,
                        $maxOrder + 1,
                        $now,
                        $now,
                    ]);

                    $pdo->prepare(
                        'INSERT INTO `frameforward_counters` (`id`, `last_sequence`, `last_reference_code`, `updated_at`)
                         VALUES ("main", ?, ?, ?)
                         ON DUPLICATE KEY UPDATE
                            `last_sequence` = VALUES(`last_sequence`),
                            `last_reference_code` = VALUES(`last_reference_code`),
                            `updated_at` = VALUES(`updated_at`)'
                    )->execute([$nextSeq, $refCode, $now]);

                    $pdo->commit();
                } catch (\Throwable $txErr) {
                    if ($pdo->inTransaction()) {
                        $pdo->rollBack();
                    }
                    throw $txErr;
                }

                $confirmationEmailSent = false;
                if ($email !== '' && Security::isValidEmail($email)) {
                    try {
                        $mailRes = Mailer::sendFrameforwardConfirmationEmail([
                            'toEmail' => $email,
                            'fullName' => $fullName,
                            'grade' => 'Grade ' . $gradeNum,
                            'referenceCode' => $refCode,
                            'projectName' => (string)($cfg['projectName'] ?? 'FRAMEFORWARD'),
                        ]);
                        $confirmationEmailSent = !empty($mailRes['sent']);
                    } catch (\Throwable $mailErr) {
                        error_log('Frameforward confirmation email error: ' . $mailErr->getMessage());
                    }
                }

                $fetch = $pdo->prepare('SELECT * FROM `frameforward_submissions` WHERE `id` = ?');
                $fetch->execute([$id]);
                $saved = $fetch->fetch();
                if (!is_array($saved)) {
                    throw new \RuntimeException('Submission was created but could not be reloaded.');
                }

                Response::json([
                    'ok' => true,
                    'submission' => self::mapSubmission($saved),
                    'confirmationEmailSent' => $confirmationEmailSent,
                ], 201);
            } catch (\Throwable $e) {
                Response::error($e->getMessage() ?: 'Unable to submit Frameforward entry.', 400);
            }
        }

        // Serve submission binary image
        if (preg_match('#^/frameforward/submissions/([^/]+)/image$#', $path, $m) && $method === 'GET') {
            $id = rawurldecode($m[1]);
            $pdo = Database::pdo();
            $stmt = $pdo->prepare('SELECT `mime_type`, `storage_path`, `data` FROM `frameforward_submissions` WHERE `id` = ?');
            $stmt->execute([$id]);
            $row = $stmt->fetch();
            if (!$row) {
                Response::error('Photo not found.', 404);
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
                Response::error('Photo data not found.', 404);
            }

            $mime = (string)($row['mime_type'] ?: 'image/jpeg');
            Response::binary($bytes, $mime, 200, true);
        }

        // Serve uploaded cover/workshop media
        if (preg_match('#^/frameforward/media/([^/]+)$#', $path, $m) && $method === 'GET') {
            $id = rawurldecode($m[1]);
            $pdo = Database::pdo();
            $stmt = $pdo->prepare('SELECT `mime_type`, `storage_path`, `data` FROM `frameforward_media` WHERE `id` = ?');
            $stmt->execute([$id]);
            $row = $stmt->fetch();
            if (!$row) {
                Response::error('Frameforward media asset not found.', 404);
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
                Response::error('Media asset data not found.', 404);
            }

            $mime = (string)($row['mime_type'] ?: 'image/jpeg');
            Response::binary($bytes, $mime, 200, true);
        }

        // Admin: seed defaults
        if ($path === '/admin/frameforward/seed' && $method === 'POST') {
            FirebaseAuth::requireAdmin();
            $pdo = Database::pdo();
            self::ensureSeeded($pdo);
            Response::json(['ok' => true, 'config' => self::getConfig($pdo)]);
        }

        // Admin: update config
        if ($path === '/admin/frameforward/config' && $method === 'POST') {
            $admin = FirebaseAuth::requireAdmin();
            $uid = substr((string)($admin['uid'] ?? ''), 0, 128);
            try {
                $pdo = Database::pdo();
                $cur = self::getConfig($pdo);
                $body = Security::readJsonBody();

                $projectName = substr(trim((string)($body['projectName'] ?? $body['title'] ?? $cur['projectName'])), 0, 160) ?: 'FRAMEFORWARD 2027';
                $tagline = substr(trim((string)($body['tagline'] ?? $body['subtitle'] ?? $cur['tagline'])), 0, 255);
                $description = substr(trim((string)($body['description'] ?? $body['announcement'] ?? $cur['description'])), 0, 4000);
                $coverImageUrl = substr(trim((string)($body['coverImageUrl'] ?? $cur['coverImageUrl'])), 0, 512);
                $introText = substr(trim((string)($body['introText'] ?? $cur['introText'])), 0, 4000);
                $instructions = substr(trim((string)($body['instructions'] ?? $cur['instructions'])), 0, 4000);
                $contactDetails = substr(trim((string)($body['contactDetails'] ?? $cur['contactDetails'])), 0, 1000);
                $submissionOpenDate = substr(trim((string)($body['submissionOpenDate'] ?? $cur['submissionOpenDate'])), 0, 64);
                $submissionDeadline = substr(trim((string)($body['submissionDeadline'] ?? $cur['submissionDeadline'])), 0, 64);
                $firstWorkshopDate = substr(trim((string)($body['firstWorkshopDate'] ?? $cur['firstWorkshopDate'])), 0, 64);
                $workshopSummary = substr(trim((string)($body['workshopSummary'] ?? $cur['workshopSummary'])), 0, 4000);
                $maxPhotographs = max(1, min(20, (int)($body['maxPhotographs'] ?? $cur['maxPhotographs'])));
                $eligibleGrades = substr(trim((string)($body['eligibleGrades'] ?? $cur['eligibleGrades'])), 0, 120) ?: 'Grades 8–13';

                $visibility = (string)($body['visibility'] ?? (array_key_exists('enabled', $body) ? ($body['enabled'] ? 'published' : 'hidden') : $cur['visibility']));
                $visibility = $visibility === 'hidden' ? 'hidden' : 'published';
                $subStatus = ((string)($body['submissionStatus'] ?? $cur['submissionStatus'])) === 'closed' ? 'closed' : 'open';
                $now = Security::isoNow();

                $stmt = $pdo->prepare(
                    'INSERT INTO `frameforward_config` (
                        `id`, `enabled`, `title`, `subtitle`, `announcement`,
                        `project_name`, `tagline`, `description`, `cover_image_url`, `intro_text`,
                        `instructions`, `contact_details`, `submission_open_date`, `submission_deadline`,
                        `first_workshop_date`, `workshop_summary`, `max_photographs`, `eligible_grades`,
                        `visibility`, `submission_status`, `updated_at`, `updated_by`
                     ) VALUES ("main", ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                     ON DUPLICATE KEY UPDATE
                        `enabled` = VALUES(`enabled`),
                        `title` = VALUES(`title`),
                        `subtitle` = VALUES(`subtitle`),
                        `announcement` = VALUES(`announcement`),
                        `project_name` = VALUES(`project_name`),
                        `tagline` = VALUES(`tagline`),
                        `description` = VALUES(`description`),
                        `cover_image_url` = VALUES(`cover_image_url`),
                        `intro_text` = VALUES(`intro_text`),
                        `instructions` = VALUES(`instructions`),
                        `contact_details` = VALUES(`contact_details`),
                        `submission_open_date` = VALUES(`submission_open_date`),
                        `submission_deadline` = VALUES(`submission_deadline`),
                        `first_workshop_date` = VALUES(`first_workshop_date`),
                        `workshop_summary` = VALUES(`workshop_summary`),
                        `max_photographs` = VALUES(`max_photographs`),
                        `eligible_grades` = VALUES(`eligible_grades`),
                        `visibility` = VALUES(`visibility`),
                        `submission_status` = VALUES(`submission_status`),
                        `updated_at` = VALUES(`updated_at`),
                        `updated_by` = VALUES(`updated_by`)'
                );
                $stmt->execute([
                    $visibility === 'published' ? 1 : 0,
                    $projectName,
                    $tagline,
                    $description,
                    $projectName,
                    $tagline,
                    $description,
                    $coverImageUrl,
                    $introText,
                    $instructions,
                    $contactDetails,
                    $submissionOpenDate,
                    $submissionDeadline,
                    $firstWorkshopDate,
                    $workshopSummary,
                    $maxPhotographs,
                    $eligibleGrades,
                    $visibility,
                    $subStatus,
                    $now,
                    $uid,
                ]);
                Response::json(['ok' => true, 'config' => self::getConfig($pdo)]);
            } catch (\Throwable $e) {
                Response::error($e->getMessage() ?: 'Unable to update Frameforward configuration.', 400);
            }
        }

        // Admin: upload media image (cover / workshop)
        if ($path === '/admin/frameforward/media' && $method === 'POST') {
            $admin = FirebaseAuth::requireAdmin();
            $uid = substr((string)($admin['uid'] ?? ''), 0, 128);
            try {
                $body = Security::readJsonBody();
                $kind = (($body['kind'] ?? '') === 'workshop') ? 'workshop' : 'cover';
                $ownerId = substr(preg_replace('/[^a-zA-Z0-9_-]/', '', (string)($body['ownerId'] ?? 'main')) ?: 'main', 0, 128);
                $dataBase64 = $body['dataBase64'] ?? null;
                $mimeRaw = $body['mimeType'] ?? 'image/jpeg';

                if (!is_string($dataBase64) || trim($dataBase64) === '') {
                    throw new \RuntimeException('Image data is required.');
                }

                $normMime = Security::normalizeImageMime($mimeRaw, false) ?? 'image/jpeg';
                $cleanB64 = preg_replace('/^data:[^;]+;base64,/i', '', trim($dataBase64)) ?? '';
                $bytes = base64_decode($cleanB64, true);
                if ($bytes === false || strlen($bytes) === 0) {
                    throw new \RuntimeException('Uploaded image file is empty.');
                }
                if (strlen($bytes) > self::MAX_BYTES) {
                    throw new \RuntimeException('Uploaded image exceeds 5 MB limit.');
                }

                $id = 'ffm_' . $kind . '_' . substr(str_replace('-', '', Security::uuidV4()), 0, 10);
                $ext = Security::extFromImageMime($normMime);
                $relPath = Security::writeUploadFile('frameforward', $id . '.' . $ext, $bytes);
                $now = Security::isoNow();

                $pdo = Database::pdo();
                $pdo->prepare(
                    'INSERT INTO `frameforward_media` (`id`, `kind`, `owner_id`, `mime_type`, `storage_path`, `data`, `created_at`, `updated_by`)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
                )->execute([$id, $kind, $ownerId, $normMime, $relPath, $bytes, $now, $uid]);

                $mediaUrl = '/api/frameforward/media/' . rawurlencode($id) . '?v=' . time();
                Response::json(['ok' => true, 'id' => $id, 'mediaUrl' => $mediaUrl], 201);
            } catch (\Throwable $e) {
                Response::error($e->getMessage() ?: 'Unable to upload Frameforward image.', 400);
            }
        }

        // Admin: submissions list
        if ($path === '/admin/frameforward/submissions' && $method === 'GET') {
            FirebaseAuth::requireAdmin();
            Response::noStoreHeaders();
            $pdo = Database::pdo();
            $rows = $pdo->query('SELECT * FROM `frameforward_submissions` ORDER BY `created_at` DESC, `id` DESC')->fetchAll();
            Response::json(['submissions' => array_map([self::class, 'mapSubmission'], $rows)]);
        }

        // Admin: update or delete submission
        if (preg_match('#^/admin/frameforward/submissions/([^/]+)$#', $path, $m)) {
            $id = rawurldecode($m[1]);
            $pdo = Database::pdo();
            if ($method === 'PATCH' || $method === 'PUT') {
                $admin = FirebaseAuth::requireAdmin();
                $actor = substr((string)($admin['email'] ?: $admin['uid'] ?: 'admin'), 0, 191);
                try {
                    $sel = $pdo->prepare('SELECT * FROM `frameforward_submissions` WHERE `id` = ?');
                    $sel->execute([$id]);
                    $existing = $sel->fetch();
                    if (!$existing) {
                        Response::error('Submission not found.', 404);
                    }

                    $body = Security::readJsonBody();
                    $status = trim((string)($body['status'] ?? $existing['status']));
                    if (!in_array($status, self::SUBMISSION_STATUSES, true)) {
                        throw new \RuntimeException('Invalid submission review status.');
                    }
                    $reviewerNotes = array_key_exists('reviewerNotes', $body)
                        ? substr(trim((string)$body['reviewerNotes']), 0, 4000)
                        : (array_key_exists('reviewNotes', $body)
                            ? substr(trim((string)$body['reviewNotes']), 0, 4000)
                            : (string)($existing['reviewer_notes'] ?? ''));

                    $now = Security::isoNow();
                    $upd = $pdo->prepare(
                        'UPDATE `frameforward_submissions`
                         SET `status` = ?, `reviewer_notes` = ?, `reviewed_by` = ?, `reviewed_at` = ?, `updated_at` = ?
                         WHERE `id` = ?'
                    );
                    $upd->execute([$status, $reviewerNotes, $actor, $now, $now, $id]);

                    $fetch = $pdo->prepare('SELECT * FROM `frameforward_submissions` WHERE `id` = ?');
                    $fetch->execute([$id]);
                    $updated = $fetch->fetch();
                    Response::json(['ok' => true, 'submission' => is_array($updated) ? self::mapSubmission($updated) : null]);
                } catch (\Throwable $e) {
                    Response::error($e->getMessage() ?: 'Unable to update submission review.', 400);
                }
            }
            if ($method === 'DELETE') {
                FirebaseAuth::requireAdmin();
                $sel = $pdo->prepare('SELECT `storage_path` FROM `frameforward_submissions` WHERE `id` = ?');
                $sel->execute([$id]);
                $row = $sel->fetch();
                if ($row && !empty($row['storage_path'])) {
                    Security::deleteUploadFile((string)$row['storage_path']);
                }
                $pdo->prepare('DELETE FROM `frameforward_participations` WHERE `submission_id` = ?')->execute([$id]);
                $pdo->prepare('DELETE FROM `frameforward_submissions` WHERE `id` = ?')->execute([$id]);
                Response::json(['ok' => true]);
            }
        }

        // Admin: counter status, resequence, reset
        if ($path === '/admin/frameforward/counter' && $method === 'GET') {
            FirebaseAuth::requireAdmin();
            Response::noStoreHeaders();
            $pdo = Database::pdo();
            Response::json(self::getCounterStatus($pdo));
        }

        if ($path === '/admin/frameforward/resequence' && $method === 'POST') {
            FirebaseAuth::requireAdmin();
            $pdo = Database::pdo();
            $now = Security::isoNow();

            $pdo->beginTransaction();
            try {
                self::ensureSeeded($pdo);
                $rows = $pdo->query('SELECT `id`, `reference_code` FROM `frameforward_submissions` ORDER BY `created_at` ASC, `id` ASC FOR UPDATE')->fetchAll();
                $updatedSubs = 0;
                $updatedParts = 0;
                $lastCode = '';

                $updSub = $pdo->prepare('UPDATE `frameforward_submissions` SET `reference_code` = ?, `display_order` = ?, `updated_at` = ? WHERE `id` = ?');
                $updPart = $pdo->prepare('UPDATE `frameforward_participations` SET `reference_code` = ?, `updated_at` = ? WHERE `submission_id` = ?');

                foreach ($rows as $idx => $r) {
                    $seq = $idx + 1;
                    $newCode = self::formatRefCode($seq);
                    $lastCode = $newCode;
                    $subId = (string)$r['id'];
                    if ((string)$r['reference_code'] !== $newCode) {
                        $updatedSubs++;
                    }
                    $updSub->execute([$newCode, $seq, $now, $subId]);
                    $updPart->execute([$newCode, $now, $subId]);
                    $updatedParts += $updPart->rowCount();
                }

                $total = count($rows);
                $pdo->prepare(
                    'INSERT INTO `frameforward_counters` (`id`, `last_sequence`, `last_reference_code`, `updated_at`)
                     VALUES ("main", ?, ?, ?)
                     ON DUPLICATE KEY UPDATE
                        `last_sequence` = VALUES(`last_sequence`),
                        `last_reference_code` = VALUES(`last_reference_code`),
                        `updated_at` = VALUES(`updated_at`)'
                )->execute([$total, $lastCode, $now]);

                $pdo->commit();

                Response::json([
                    'ok' => true,
                    'totalSubmissions' => $total,
                    'updatedSubmissions' => $updatedSubs,
                    'updatedParticipations' => $updatedParts,
                    'lastSequence' => $total,
                    'lastReferenceCode' => $lastCode !== '' ? $lastCode : null,
                    'nextReferenceCode' => self::formatRefCode($total + 1),
                ]);
            } catch (\Throwable $e) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                Response::error($e->getMessage() ?: 'Unable to re-sequence submissions.', 500);
            }
        }

        if ($path === '/admin/frameforward/reset' && $method === 'POST') {
            FirebaseAuth::requireAdmin();
            $pdo = Database::pdo();
            $now = Security::isoNow();

            $pdo->beginTransaction();
            try {
                self::ensureSeeded($pdo);
                $subFiles = $pdo->query('SELECT `storage_path` FROM `frameforward_submissions`')->fetchAll();
                foreach ($subFiles as $sf) {
                    if (!empty($sf['storage_path'])) {
                        Security::deleteUploadFile((string)$sf['storage_path']);
                    }
                }
                $delParts = $pdo->exec('DELETE FROM `frameforward_participations`');
                $delSubs = $pdo->exec('DELETE FROM `frameforward_submissions`');

                $pdo->prepare(
                    'INSERT INTO `frameforward_counters` (`id`, `last_sequence`, `last_reference_code`, `updated_at`)
                     VALUES ("main", 0, "", ?)
                     ON DUPLICATE KEY UPDATE
                        `last_sequence` = 0,
                        `last_reference_code` = "",
                        `updated_at` = VALUES(`updated_at`)'
                )->execute([$now]);

                $pdo->commit();

                Response::json([
                    'ok' => true,
                    'totalSubmissions' => 0,
                    'deletedSubmissions' => (int)$delSubs,
                    'deletedParticipations' => (int)$delParts,
                    'lastSequence' => 0,
                    'lastReferenceCode' => null,
                    'nextReferenceCode' => self::formatRefCode(1),
                ]);
            } catch (\Throwable $e) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                Response::error($e->getMessage() ?: 'Unable to reset Frameforward capture details.', 500);
            }
        }

        // Admin: workshops CRUD
        if ($path === '/admin/frameforward/workshops' && $method === 'GET') {
            FirebaseAuth::requireAdmin();
            Response::noStoreHeaders();
            $pdo = Database::pdo();
            self::ensureSeeded($pdo);
            $rows = $pdo->query('SELECT * FROM `frameforward_workshops` ORDER BY `display_order` ASC, `workshop_date` ASC, `created_at` ASC')->fetchAll();
            Response::json(['workshops' => array_map([self::class, 'mapWorkshop'], $rows)]);
        }

        if ($path === '/admin/frameforward/workshops' && $method === 'POST') {
            $admin = FirebaseAuth::requireAdmin();
            $uid = substr((string)($admin['uid'] ?? ''), 0, 128);
            try {
                $body = Security::readJsonBody();
                $rawId = trim((string)($body['id'] ?? ''));
                $id = $rawId !== '' ? $rawId : ('ws_' . substr(str_replace('-', '', Security::uuidV4()), 0, 10));
                if (!preg_match('/^[a-zA-Z0-9_-]{1,128}$/', $id)) {
                    throw new \RuntimeException('Invalid workshop ID format.');
                }

                $title = substr(trim((string)($body['title'] ?? '')), 0, 191);
                if (strlen($title) < 2) {
                    throw new \RuntimeException('Workshop title is required.');
                }
                $description = substr(trim((string)($body['description'] ?? '')), 0, 4000);
                $workshopDate = substr(trim((string)($body['workshopDate'] ?? '')), 0, 64);
                $startTime = substr(trim((string)($body['startTime'] ?? '')), 0, 64);
                $endTime = substr(trim((string)($body['endTime'] ?? '')), 0, 64);
                $venue = substr(trim((string)($body['venue'] ?? '')), 0, 255);
                $imageUrl = substr(trim((string)($body['imageUrl'] ?? '')), 0, 512);
                $instructor = substr(trim((string)($body['instructor'] ?? '')), 0, 160);
                $capacity = max(0, (int)($body['capacity'] ?? 0));
                $status = trim((string)($body['status'] ?? 'Upcoming'));
                if (!in_array($status, self::WORKSHOP_STATUSES, true)) {
                    $status = 'Upcoming';
                }
                $additionalInstructions = substr(trim((string)($body['additionalInstructions'] ?? '')), 0, 4000);
                $displayOrder = is_numeric($body['displayOrder'] ?? null) ? (int)$body['displayOrder'] : 1;
                $now = Security::isoNow();

                $pdo = Database::pdo();
                $stmt = $pdo->prepare(
                    'INSERT INTO `frameforward_workshops` (
                        `id`, `title`, `description`, `workshop_date`, `start_time`, `end_time`,
                        `venue`, `image_url`, `instructor`, `capacity`, `status`, `additional_instructions`,
                        `display_order`, `created_at`, `updated_at`, `updated_by`
                     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                     ON DUPLICATE KEY UPDATE
                        `title` = VALUES(`title`),
                        `description` = VALUES(`description`),
                        `workshop_date` = VALUES(`workshop_date`),
                        `start_time` = VALUES(`start_time`),
                        `end_time` = VALUES(`end_time`),
                        `venue` = VALUES(`venue`),
                        `image_url` = VALUES(`image_url`),
                        `instructor` = VALUES(`instructor`),
                        `capacity` = VALUES(`capacity`),
                        `status` = VALUES(`status`),
                        `additional_instructions` = VALUES(`additional_instructions`),
                        `display_order` = VALUES(`display_order`),
                        `updated_at` = VALUES(`updated_at`),
                        `updated_by` = VALUES(`updated_by`)'
                );
                $stmt->execute([
                    $id, $title, $description, $workshopDate, $startTime, $endTime,
                    $venue, $imageUrl, $instructor, $capacity, $status, $additionalInstructions,
                    $displayOrder, $now, $now, $uid,
                ]);

                $fetch = $pdo->prepare('SELECT * FROM `frameforward_workshops` WHERE `id` = ?');
                $fetch->execute([$id]);
                $saved = $fetch->fetch();
                $allRows = $pdo->query('SELECT * FROM `frameforward_workshops` ORDER BY `display_order` ASC, `workshop_date` ASC, `created_at` ASC')->fetchAll();

                Response::json([
                    'ok' => true,
                    'workshop' => is_array($saved) ? self::mapWorkshop($saved) : null,
                    'workshops' => array_map([self::class, 'mapWorkshop'], $allRows),
                ]);
            } catch (\Throwable $e) {
                Response::error($e->getMessage() ?: 'Unable to save workshop.', 400);
            }
        }

        if (preg_match('#^/admin/frameforward/workshops/([^/]+)$#', $path, $m) && $method === 'DELETE') {
            FirebaseAuth::requireAdmin();
            $id = rawurldecode($m[1]);
            $pdo = Database::pdo();
            $pdo->prepare('DELETE FROM `frameforward_participations` WHERE `workshop_id` = ?')->execute([$id]);
            $pdo->prepare('DELETE FROM `frameforward_workshops` WHERE `id` = ?')->execute([$id]);
            Response::json(['ok' => true]);
        }

        // Admin: participations & roster
        if ($path === '/admin/frameforward/participations' && $method === 'GET') {
            FirebaseAuth::requireAdmin();
            Response::noStoreHeaders();
            $pdo = Database::pdo();
            $wsId = trim((string)($_GET['workshopId'] ?? ''));
            if ($wsId !== '') {
                $stmt = $pdo->prepare('SELECT * FROM `frameforward_participations` WHERE `workshop_id` = ? ORDER BY `reference_code` ASC, `student_name` ASC');
                $stmt->execute([$wsId]);
                $rows = $stmt->fetchAll();
            } else {
                $rows = $pdo->query('SELECT * FROM `frameforward_participations` ORDER BY `reference_code` ASC, `student_name` ASC')->fetchAll();
            }
            Response::json(['participations' => array_map([self::class, 'mapParticipation'], $rows)]);
        }

        if ($path === '/admin/frameforward/participations/assign' && $method === 'POST') {
            $admin = FirebaseAuth::requireAdmin();
            $uid = substr((string)($admin['uid'] ?? ''), 0, 128);
            try {
                $body = Security::readJsonBody();
                $workshopId = trim((string)($body['workshopId'] ?? ''));
                $submissionIds = is_array($body['submissionIds'] ?? null) ? $body['submissionIds'] : [];
                $assignmentStatus = trim((string)($body['assignmentStatus'] ?? 'Assigned'));
                if (!in_array($assignmentStatus, self::ASSIGNMENT_STATUSES, true)) {
                    $assignmentStatus = 'Assigned';
                }
                if ($workshopId === '' || count($submissionIds) === 0) {
                    throw new \RuntimeException('Workshop ID and at least one submission ID are required.');
                }

                $pdo = Database::pdo();
                $wsStmt = $pdo->prepare('SELECT `id` FROM `frameforward_workshops` WHERE `id` = ?');
                $wsStmt->execute([$workshopId]);
                if (!$wsStmt->fetch()) {
                    throw new \RuntimeException('Selected workshop was not found.');
                }

                $now = Security::isoNow();
                $assignedCount = 0;

                $subStmt = $pdo->prepare('SELECT * FROM `frameforward_submissions` WHERE `id` = ?');
                $existsStmt = $pdo->prepare('SELECT `id` FROM `frameforward_participations` WHERE `workshop_id` = ? AND `submission_id` = ?');
                $insStmt = $pdo->prepare(
                    'INSERT INTO `frameforward_participations` (
                        `id`, `workshop_id`, `submission_id`, `reference_code`, `student_name`,
                        `grade`, `contact_number`, `email`, `assignment_status`, `attendance_status`,
                        `notes`, `assigned_at`, `updated_at`, `updated_by`
                     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, "Pending", "", ?, ?, ?)'
                );

                foreach ($submissionIds as $rawSubId) {
                    $subId = trim((string)$rawSubId);
                    if ($subId === '') {
                        continue;
                    }
                    $existsStmt->execute([$workshopId, $subId]);
                    if ($existsStmt->fetch()) {
                        continue;
                    }
                    $subStmt->execute([$subId]);
                    $sub = $subStmt->fetch();
                    if (!$sub) {
                        continue;
                    }
                    $mapped = self::mapSubmission($sub);
                    $partId = 'ffp_' . substr(str_replace('-', '', Security::uuidV4()), 0, 12);
                    $insStmt->execute([
                        $partId,
                        $workshopId,
                        $subId,
                        (string)$mapped['referenceCode'],
                        substr((string)$mapped['fullName'], 0, 160),
                        (int)$mapped['grade'],
                        substr((string)$mapped['contactNumber'], 0, 64),
                        substr((string)$mapped['email'], 0, 191),
                        $assignmentStatus,
                        $now,
                        $now,
                        $uid,
                    ]);
                    $assignedCount++;
                }

                Response::json(['ok' => true, 'assignedCount' => $assignedCount]);
            } catch (\Throwable $e) {
                Response::error($e->getMessage() ?: 'Unable to assign students to workshop.', 400);
            }
        }

        if (preg_match('#^/admin/frameforward/participations/([^/]+)$#', $path, $m)) {
            $id = rawurldecode($m[1]);
            $pdo = Database::pdo();
            if ($method === 'PATCH' || $method === 'PUT') {
                $admin = FirebaseAuth::requireAdmin();
                $uid = substr((string)($admin['uid'] ?? ''), 0, 128);
                try {
                    $sel = $pdo->prepare('SELECT * FROM `frameforward_participations` WHERE `id` = ?');
                    $sel->execute([$id]);
                    $existing = $sel->fetch();
                    if (!$existing) {
                        Response::error('Participation record not found.', 404);
                    }

                    $body = Security::readJsonBody();
                    $assignmentStatus = trim((string)($body['assignmentStatus'] ?? $existing['assignment_status']));
                    if (!in_array($assignmentStatus, self::ASSIGNMENT_STATUSES, true)) {
                        $assignmentStatus = (string)$existing['assignment_status'];
                    }
                    $attendanceStatus = trim((string)($body['attendanceStatus'] ?? $existing['attendance_status']));
                    if (!in_array($attendanceStatus, self::ATTENDANCE_STATUSES, true)) {
                        $attendanceStatus = (string)$existing['attendance_status'];
                    }
                    $notes = array_key_exists('notes', $body)
                        ? substr(trim((string)$body['notes']), 0, 2000)
                        : (string)($existing['notes'] ?? '');
                    $now = Security::isoNow();

                    $pdo->prepare(
                        'UPDATE `frameforward_participations`
                         SET `assignment_status` = ?, `attendance_status` = ?, `notes` = ?, `updated_at` = ?, `updated_by` = ?
                         WHERE `id` = ?'
                    )->execute([$assignmentStatus, $attendanceStatus, $notes, $now, $uid, $id]);

                    $sel->execute([$id]);
                    $updated = $sel->fetch();
                    Response::json(['ok' => true, 'participation' => is_array($updated) ? self::mapParticipation($updated) : null]);
                } catch (\Throwable $e) {
                    Response::error($e->getMessage() ?: 'Unable to update participation record.', 400);
                }
            }

            if ($method === 'DELETE') {
                FirebaseAuth::requireAdmin();
                $pdo->prepare('DELETE FROM `frameforward_participations` WHERE `id` = ?')->execute([$id]);
                Response::json(['ok' => true]);
            }
        }

        // Admin: CSV exports
        if ($path === '/admin/frameforward/export' && $method === 'GET') {
            FirebaseAuth::requireAdmin();
            $pdo = Database::pdo();
            $cfg = self::getConfig($pdo);
            $slug = strtolower(preg_replace('/[^a-z0-9]+/i', '_', (string)($cfg['projectName'] ?? 'frameforward')) ?: 'frameforward');
            $type = trim((string)($_GET['type'] ?? 'submissions'));
            $workshopId = trim((string)($_GET['workshopId'] ?? ''));

            $bom = "\xEF\xBB\xBF";

            if ($type === 'selected') {
                $subs = $pdo->query('SELECT * FROM `frameforward_submissions` WHERE `status` = "Selected" ORDER BY `reference_code` ASC, `created_at` ASC')->fetchAll();
                $parts = $pdo->query('SELECT `submission_id`, `workshop_id`, `assignment_status` FROM `frameforward_participations`')->fetchAll();
                $wsRows = $pdo->query('SELECT `id`, `title` FROM `frameforward_workshops`')->fetchAll();
                $wsMap = [];
                foreach ($wsRows as $w) {
                    $wsMap[(string)$w['id']] = (string)$w['title'];
                }
                $partMap = [];
                foreach ($parts as $p) {
                    $sid = (string)$p['submission_id'];
                    $partMap[$sid][] = ($wsMap[(string)$p['workshop_id']] ?? (string)$p['workshop_id']) . ' (' . (string)$p['assignment_status'] . ')';
                }

                $csv = $bom . self::csvRow(['Reference Code', 'Student Name', 'Grade', 'School', 'Contact Number', 'Email', 'Drive Folder URL', 'Assigned Workshops', 'Reviewer Notes', 'Submitted At']);
                foreach ($subs as $s) {
                    $m = self::mapSubmission($s);
                    $csv .= self::csvRow([
                        (string)$m['referenceCode'],
                        (string)$m['fullName'],
                        'Grade ' . $m['grade'],
                        (string)$m['schoolName'],
                        (string)$m['contactNumber'],
                        (string)$m['email'],
                        (string)$m['driveFolderUrl'],
                        implode('; ', $partMap[(string)$m['id']] ?? []),
                        (string)$m['reviewerNotes'],
                        (string)$m['submittedAt'],
                    ]);
                }
                Response::csv($csv, $slug . '_selected_participants.csv');
            }

            if ($type === 'workshop-participants' || $type === 'workshop-attendance') {
                if ($workshopId === '') {
                    Response::error('workshopId is required for workshop exports.', 400);
                }
                $wsStmt = $pdo->prepare('SELECT * FROM `frameforward_workshops` WHERE `id` = ?');
                $wsStmt->execute([$workshopId]);
                $ws = $wsStmt->fetch();
                $wsTitle = $ws ? (string)$ws['title'] : $workshopId;
                $wsSlug = strtolower(preg_replace('/[^a-z0-9]+/i', '_', $wsTitle) ?: $workshopId);

                $pStmt = $pdo->prepare('SELECT * FROM `frameforward_participations` WHERE `workshop_id` = ? ORDER BY `reference_code` ASC, `student_name` ASC');
                $pStmt->execute([$workshopId]);
                $rows = $pStmt->fetchAll();

                if ($type === 'workshop-attendance') {
                    $csv = $bom . self::csvRow(['Reference Code', 'Student Name', 'Grade', 'Contact Number', 'Assignment Status', 'Attendance Status', 'Signature / Check', 'Notes']);
                    foreach ($rows as $r) {
                        $m = self::mapParticipation($r);
                        $csv .= self::csvRow([
                            (string)$m['referenceCode'],
                            (string)$m['studentName'],
                            'Grade ' . $m['grade'],
                            (string)$m['contactNumber'],
                            (string)$m['assignmentStatus'],
                            (string)$m['attendanceStatus'],
                            $m['attendanceStatus'] === 'Present' ? 'Present' : '',
                            (string)$m['notes'],
                        ]);
                    }
                    Response::csv($csv, $slug . '_' . $wsSlug . '_attendance.csv');
                }

                $csv = $bom . self::csvRow(['Reference Code', 'Student Name', 'Grade', 'Contact Number', 'Email', 'Assignment Status', 'Attendance Status', 'Notes', 'Assigned At']);
                foreach ($rows as $r) {
                    $m = self::mapParticipation($r);
                    $csv .= self::csvRow([
                        (string)$m['referenceCode'],
                        (string)$m['studentName'],
                        'Grade ' . $m['grade'],
                        (string)$m['contactNumber'],
                        (string)$m['email'],
                        (string)$m['assignmentStatus'],
                        (string)$m['attendanceStatus'],
                        (string)$m['notes'],
                        (string)$m['assignedAt'],
                    ]);
                }
                Response::csv($csv, $slug . '_' . $wsSlug . '_participants.csv');
            }

            // Default: all submissions
            $rows = $pdo->query('SELECT * FROM `frameforward_submissions` ORDER BY `reference_code` ASC, `created_at` ASC')->fetchAll();
            $csv = $bom . self::csvRow(['Reference Code', 'Student Name', 'Grade', 'School', 'Contact Number', 'Email', 'Drive Folder URL', 'Photo Description', 'Status', 'Reviewer Notes', 'Reviewed By', 'Submitted At']);
            foreach ($rows as $r) {
                $m = self::mapSubmission($r);
                $csv .= self::csvRow([
                    (string)$m['referenceCode'],
                    (string)$m['fullName'],
                    'Grade ' . $m['grade'],
                    (string)$m['schoolName'],
                    (string)$m['contactNumber'],
                    (string)$m['email'],
                    (string)$m['driveFolderUrl'],
                    (string)$m['photoDescription'],
                    (string)$m['status'],
                    (string)$m['reviewerNotes'],
                    (string)$m['reviewedBy'],
                    (string)$m['submittedAt'],
                ]);
            }
            Response::csv($csv, $slug . '_all_submissions.csv');
        }

        return false;
    }
}
