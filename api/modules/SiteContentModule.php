<?php
declare(strict_types=1);

namespace InfraX\Modules;

use InfraX\Database;
use InfraX\FirebaseAuth;
use InfraX\Response;
use InfraX\Security;

final class SiteContentModule
{
    private static function getDefaultSiteContent(): array
    {
        return [
            'eventDate' => '2027-02-22T08:00:00Z',
            'eventDateDisplay' => 'February 22nd 2027',
            'venue' => 'Bandaranayaka Maha Vidyalaya Main Hall',
            'announcement' => 'Welcome to InfraX 2027 - National ICT Exhibition and Competition.',
            'registrationDeadlineText' => 'Registrations close on February 15th 2027.',
            'sponsorInfo' => 'Proudly powered by our generous sponsors and ICT Club.',
            'contactEmail' => 'infrax.bmv@gmail.com',
            'contactPhone' => '+94 35 222 2222',
            'shortFilmVotingFormUrl' => '',
            'shortFilmVotingDeadline' => '',
            'timelineMilestones' => [],
        ];
    }

    public static function getSiteContent(): array
    {
        $pdo = Database::pdo();
        $row = $pdo->query('SELECT * FROM `site_content` WHERE `id` = "main"')->fetch();
        if (!$row) {
            return self::getDefaultSiteContent();
        }
        $milestones = [];
        if (!empty($row['timeline_milestones_json'])) {
            $dec = json_decode((string)$row['timeline_milestones_json'], true);
            if (is_array($dec)) {
                $milestones = $dec;
            }
        }
        return [
            'eventDate' => ($ev = trim((string)($row['event_date'] ?? ''))) !== '' ? $ev : null,
            'eventDateDisplay' => (string)($row['event_date_display'] ?? ''),
            'venue' => (string)($row['venue'] ?? ''),
            'announcement' => (string)($row['announcement'] ?? ''),
            'registrationDeadlineText' => (string)($row['registration_deadline_text'] ?? ''),
            'sponsorInfo' => (string)($row['sponsor_info'] ?? ''),
            'contactEmail' => ($ce = trim((string)($row['contact_email'] ?? ''))) !== '' ? $ce : null,
            'contactPhone' => ($cp = trim((string)($row['contact_phone'] ?? ''))) !== '' ? $cp : null,
            'shortFilmVotingFormUrl' => ($vu = trim((string)($row['short_film_voting_form_url'] ?? ''))) !== '' ? $vu : null,
            'shortFilmVotingDeadline' => ($vd = trim((string)($row['short_film_voting_deadline'] ?? ''))) !== '' ? $vd : null,
            'timelineMilestones' => $milestones,
            'updatedAt' => (string)($row['updated_at'] ?? ''),
        ];
    }

    private static function mapCompetitionRow(array $r): array
    {
        $rules = [];
        if (!empty($r['rules_json'])) {
            $dec = json_decode((string)$r['rules_json'], true);
            if (is_array($dec)) { $rules = $dec; }
        }
        $evalNotes = [];
        if (!empty($r['evaluation_notes_json'])) {
            $dec = json_decode((string)$r['evaluation_notes_json'], true);
            if (is_array($dec)) { $evalNotes = $dec; }
        }

        $indexInt = (int)($r['index_num'] ?? 0);
        $indexStr = $indexInt > 0 ? str_pad((string)$indexInt, 2, '0', STR_PAD_LEFT) : '00';
        $regUrl = trim((string)($r['registration_form_url'] ?? ''));
        $docId = trim((string)($r['guidelines_doc_id'] ?? ''));
        $pdfUrl = trim((string)($r['guidelines_pdf_url'] ?? ''));

        return [
            'id' => (string)$r['id'],
            'slug' => (string)$r['slug'],
            'index' => $indexStr,
            'title' => (string)$r['title'],
            'category' => (string)$r['category'],
            'participationType' => (string)$r['participation_type'],
            'status' => (string)$r['status'],
            'eligibleGrades' => (string)$r['eligible_grades'],
            'teamSize' => (string)$r['team_size'],
            'schoolLimit' => (string)$r['school_limit'],
            'maxDuration' => (string)$r['max_duration'],
            'shortDescription' => (string)$r['short_description'],
            'fullDescription' => (string)$r['full_description'],
            'registrationProvider' => (string)$r['registration_provider'],
            'registrationFormUrl' => $regUrl !== '' ? $regUrl : null,
            'guidelinesDocId' => $docId !== '' ? $docId : null,
            'guidelinesPdfUrl' => $pdfUrl !== '' ? $pdfUrl : null,
            'rules' => $rules,
            'evaluationNotes' => $evalNotes,
            'submissionNotice' => (string)$r['submission_notice'],
            'deadlineNotice' => (string)$r['deadline_notice'],
            'theme' => (string)$r['theme'],
            'competitionDates' => (string)$r['competition_dates'],
            'submissionDeadline' => (string)$r['submission_deadline'],
            'softwareRequirements' => (string)$r['software_requirements'],
            'awards' => (string)$r['awards'],
            'submissionMethod' => (string)$r['submission_method'],
            'eligibilityNote' => (string)$r['eligibility_note'],
            'updatedAt' => (string)($r['updated_at'] ?? ''),
        ];
    }

    public static function listCompetitions(): array
    {
        $pdo = Database::pdo();
        $rows = $pdo->query('SELECT * FROM `competitions` ORDER BY `index_num` ASC')->fetchAll();
        return array_map([self::class, 'mapCompetitionRow'], $rows);
    }

    public static function handle(string $method, string $path): bool
    {
        // Public site content & competitions
        if ($path === '/site-content' && $method === 'GET') {
            Response::noStoreHeaders();
            Response::json(['content' => self::getSiteContent()]);
        }

        if ($path === '/competitions' && $method === 'GET') {
            Response::noStoreHeaders();
            Response::json(['competitions' => self::listCompetitions()]);
        }

        // Admin site content
        if ($path === '/admin/site-content' && $method === 'GET') {
            FirebaseAuth::requireAdmin();
            Response::noStoreHeaders();
            Response::json(['content' => self::getSiteContent()]);
        }

        if ($path === '/admin/site-content' && $method === 'POST') {
            $admin = FirebaseAuth::requireAdmin();
            $uid = substr((string)($admin['uid'] ?? ''), 0, 128);
            try {
                $body = Security::readJsonBody();
                $pdo = Database::pdo();
                $content = self::getSiteContent();

                $pickStr = static function (string $key, int $maxLen, mixed $fallback) use ($body): string {
                    if (array_key_exists($key, $body)) {
                        if ($body[$key] === null) {
                            return '';
                        }
                        return substr(trim((string)$body[$key]), 0, $maxLen);
                    }
                    if ($fallback === null) {
                        return '';
                    }
                    return substr(trim((string)$fallback), 0, $maxLen);
                };

                $eventDate = $pickStr('eventDate', 64, $content['eventDate'] ?? '');
                $eventDateDisplay = $pickStr('eventDateDisplay', 128, $content['eventDateDisplay'] ?? '');
                $venue = $pickStr('venue', 255, $content['venue'] ?? '');
                $announcement = $pickStr('announcement', 1000, $content['announcement'] ?? '');
                $regDeadline = $pickStr('registrationDeadlineText', 500, $content['registrationDeadlineText'] ?? '');
                $sponsorInfo = $pickStr('sponsorInfo', 1000, $content['sponsorInfo'] ?? '');
                $contactEmail = $pickStr('contactEmail', 191, $content['contactEmail'] ?? '');
                $contactPhone = $pickStr('contactPhone', 64, $content['contactPhone'] ?? '');
                $sfVotingUrl = $pickStr('shortFilmVotingFormUrl', 512, $content['shortFilmVotingFormUrl'] ?? '');
                $sfVotingDeadline = $pickStr('shortFilmVotingDeadline', 64, $content['shortFilmVotingDeadline'] ?? '');

                $milestones = is_array($body['timelineMilestones'] ?? null) ? $body['timelineMilestones'] : $content['timelineMilestones'];
                $now = Security::isoNow();

                $stmt = $pdo->prepare(
                    'INSERT INTO `site_content` (`id`, `event_date`, `event_date_display`, `venue`, `announcement`, `registration_deadline_text`, `sponsor_info`, `contact_email`, `contact_phone`, `short_film_voting_form_url`, `short_film_voting_deadline`, `timeline_milestones_json`, `updated_at`, `updated_by`)
                     VALUES ("main", ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                     ON DUPLICATE KEY UPDATE
                        `event_date` = VALUES(`event_date`),
                        `event_date_display` = VALUES(`event_date_display`),
                        `venue` = VALUES(`venue`),
                        `announcement` = VALUES(`announcement`),
                        `registration_deadline_text` = VALUES(`registration_deadline_text`),
                        `sponsor_info` = VALUES(`sponsor_info`),
                        `contact_email` = VALUES(`contact_email`),
                        `contact_phone` = VALUES(`contact_phone`),
                        `short_film_voting_form_url` = VALUES(`short_film_voting_form_url`),
                        `short_film_voting_deadline` = VALUES(`short_film_voting_deadline`),
                        `timeline_milestones_json` = VALUES(`timeline_milestones_json`),
                        `updated_at` = VALUES(`updated_at`),
                        `updated_by` = VALUES(`updated_by`)'
                );
                $stmt->execute([
                    $eventDate,
                    $eventDateDisplay,
                    $venue,
                    $announcement,
                    $regDeadline,
                    $sponsorInfo,
                    $contactEmail,
                    $contactPhone,
                    $sfVotingUrl,
                    $sfVotingDeadline,
                    json_encode($milestones, JSON_UNESCAPED_UNICODE),
                    $now,
                    $uid,
                ]);

                Response::json(['ok' => true, 'content' => self::getSiteContent()]);
            } catch (\Throwable $e) {
                Response::error($e->getMessage() ?: 'Unable to update site content.', 400);
            }
        }

        // Admin competitions
        if ($path === '/admin/competitions' && $method === 'GET') {
            FirebaseAuth::requireAdmin();
            Response::noStoreHeaders();
            Response::json(['competitions' => self::listCompetitions()]);
        }

        if ($path === '/admin/competitions' && $method === 'POST') {
            $admin = FirebaseAuth::requireAdmin();
            $uid = substr((string)($admin['uid'] ?? ''), 0, 128);
            try {
                $body = Security::readJsonBody();
                $id = trim((string)($body['id'] ?? ''));
                if ($id === '') {
                    throw new \RuntimeException('Competition ID is required.');
                }
                $slug = trim((string)($body['slug'] ?? $id));
                $index = (int)($body['index'] ?? 0);
                $title = trim((string)($body['title'] ?? ''));
                $category = trim((string)($body['category'] ?? 'Intra-School'));
                $partType = trim((string)($body['participationType'] ?? 'Individual'));
                $status = trim((string)($body['status'] ?? 'Coming Soon'));
                $eligibleGrades = trim((string)($body['eligibleGrades'] ?? ''));
                $teamSize = trim((string)($body['teamSize'] ?? ''));
                $schoolLimit = trim((string)($body['schoolLimit'] ?? ''));
                $maxDuration = trim((string)($body['maxDuration'] ?? ''));
                $shortDesc = trim((string)($body['shortDescription'] ?? ''));
                $fullDesc = trim((string)($body['fullDescription'] ?? ''));
                $regProvider = trim((string)($body['registrationProvider'] ?? 'InfraX Portal'));
                $regFormUrl = trim((string)($body['registrationFormUrl'] ?? ''));
                $guidelinesDocId = trim((string)($body['guidelinesDocId'] ?? ''));
                $guidelinesPdfUrl = trim((string)($body['guidelinesPdfUrl'] ?? ''));
                $rules = is_array($body['rules'] ?? null) ? $body['rules'] : [];
                $evalNotes = is_array($body['evaluationNotes'] ?? null) ? $body['evaluationNotes'] : [];
                $subNotice = trim((string)($body['submissionNotice'] ?? ''));
                $deadNotice = trim((string)($body['deadlineNotice'] ?? ''));
                $theme = trim((string)($body['theme'] ?? ''));
                $compDates = trim((string)($body['competitionDates'] ?? ''));
                $subDeadline = trim((string)($body['submissionDeadline'] ?? ''));
                $swReq = trim((string)($body['softwareRequirements'] ?? ''));
                $awards = trim((string)($body['awards'] ?? ''));
                $subMethod = trim((string)($body['submissionMethod'] ?? ''));
                $eligNote = trim((string)($body['eligibilityNote'] ?? ''));
                $now = Security::isoNow();

                $pdo = Database::pdo();
                $stmt = $pdo->prepare(
                    'INSERT INTO `competitions` (
                        `id`, `slug`, `index_num`, `title`, `category`, `participation_type`, `status`,
                        `eligible_grades`, `team_size`, `school_limit`, `max_duration`, `short_description`, `full_description`,
                        `registration_provider`, `registration_form_url`, `guidelines_doc_id`, `guidelines_pdf_url`,
                        `rules_json`, `evaluation_notes_json`, `submission_notice`, `deadline_notice`, `theme`,
                        `competition_dates`, `submission_deadline`, `software_requirements`, `awards`, `submission_method`,
                        `eligibility_note`, `updated_at`, `updated_by`
                     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                     ON DUPLICATE KEY UPDATE
                        `slug` = VALUES(`slug`), `index_num` = VALUES(`index_num`), `title` = VALUES(`title`),
                        `category` = VALUES(`category`), `participation_type` = VALUES(`participation_type`), `status` = VALUES(`status`),
                        `eligible_grades` = VALUES(`eligible_grades`), `team_size` = VALUES(`team_size`), `school_limit` = VALUES(`school_limit`),
                        `max_duration` = VALUES(`max_duration`), `short_description` = VALUES(`short_description`), `full_description` = VALUES(`full_description`),
                        `registration_provider` = VALUES(`registration_provider`), `registration_form_url` = VALUES(`registration_form_url`),
                        `guidelines_doc_id` = VALUES(`guidelines_doc_id`), `guidelines_pdf_url` = VALUES(`guidelines_pdf_url`),
                        `rules_json` = VALUES(`rules_json`), `evaluation_notes_json` = VALUES(`evaluation_notes_json`),
                        `submission_notice` = VALUES(`submission_notice`), `deadline_notice` = VALUES(`deadline_notice`), `theme` = VALUES(`theme`),
                        `competition_dates` = VALUES(`competition_dates`), `submission_deadline` = VALUES(`submission_deadline`),
                        `software_requirements` = VALUES(`software_requirements`), `awards` = VALUES(`awards`), `submission_method` = VALUES(`submission_method`),
                        `eligibility_note` = VALUES(`eligibility_note`), `updated_at` = VALUES(`updated_at`), `updated_by` = VALUES(`updated_by`)'
                );
                $stmt->execute([
                    $id, $slug, $index, $title, $category, $partType, $status,
                    $eligibleGrades, $teamSize, $schoolLimit, $maxDuration, $shortDesc, $fullDesc,
                    $regProvider, $regFormUrl, $guidelinesDocId, $guidelinesPdfUrl,
                    json_encode($rules, JSON_UNESCAPED_UNICODE), json_encode($evalNotes, JSON_UNESCAPED_UNICODE),
                    $subNotice, $deadNotice, $theme, $compDates, $subDeadline, $swReq, $awards, $subMethod,
                    $eligNote, $now, $uid,
                ]);

                $fetch = $pdo->prepare('SELECT * FROM `competitions` WHERE `id` = ?');
                $fetch->execute([$id]);
                $savedRow = $fetch->fetch();
                if (!is_array($savedRow)) {
                    throw new \RuntimeException('Saved competition could not be reloaded.');
                }
                Response::json(['ok' => true, 'competition' => self::mapCompetitionRow($savedRow), 'competitions' => self::listCompetitions()]);
            } catch (\Throwable $e) {
                Response::error($e->getMessage() ?: 'Unable to save competition.', 400);
            }
        }

        // Admin session verification (MySQL + verified Firebase token)
        if ($path === '/admin/session' && $method === 'GET') {
            $admin = FirebaseAuth::requireAdmin();
            Response::noStoreHeaders();
            Response::json([
                'ok' => true,
                'isAdmin' => true,
                'admin' => [
                    'uid' => $admin['uid'],
                    'email' => $admin['email'],
                    'isBootstrap' => strtolower($admin['email']) === FirebaseAuth::adminEmail(),
                ],
            ]);
        }

        // Admin whitelist management (MySQL single source of truth)
        if ($path === '/admin/admins' && $method === 'GET') {
            FirebaseAuth::requireAdmin();
            Response::noStoreHeaders();
            Response::json(['admins' => self::listAdmins()]);
        }

        if ($path === '/admin/admins' && $method === 'POST') {
            FirebaseAuth::requireAdmin();
            try {
                $body = Security::readJsonBody();
                $targetUid = trim((string)($body['uid'] ?? ''));
                $email = Security::normalizeEmail((string)($body['email'] ?? ''));
                if ($targetUid === '' || strlen($targetUid) > 128 || $email === '') {
                    throw new \RuntimeException('Both User UID and verified email are required.');
                }
                if (!Security::isValidEmail($email)) {
                    throw new \RuntimeException('Please enter a valid verified email address.');
                }
                if ($email === FirebaseAuth::adminEmail()) {
                    throw new \RuntimeException('The primary owner account already has permanent administrator access.');
                }
                $pdo = Database::pdo();
                $now = Security::isoNow();
                $stmt = $pdo->prepare(
                    'INSERT INTO `admins` (`uid`, `email`, `created_at`) VALUES (?, ?, ?)
                     ON DUPLICATE KEY UPDATE `uid` = VALUES(`uid`), `email` = VALUES(`email`)'
                );
                $stmt->execute([$targetUid, $email, $now]);
                Response::json(['ok' => true, 'admins' => self::listAdmins()], 201);
            } catch (\Throwable $e) {
                Response::error($e->getMessage() ?: 'Unable to add administrator.', 400);
            }
        }

        if (preg_match('#^/admin/admins/([^/]+)$#', $path, $m)) {
            $targetUid = rawurldecode($m[1]);
            if ($method === 'DELETE') {
                $admin = FirebaseAuth::requireAdmin();
                $pdo = Database::pdo();
                $chk = $pdo->prepare('SELECT `uid`, `email` FROM `admins` WHERE `uid` = ? LIMIT 1');
                $chk->execute([$targetUid]);
                $targetRow = $chk->fetch();
                if ($targetRow && strtolower((string)$targetRow['email']) === FirebaseAuth::adminEmail()) {
                    Response::error('The primary owner account cannot be removed.', 400);
                }
                if ($targetUid === $admin['uid']) {
                    Response::error('You cannot remove your own currently signed-in administrator account.', 400);
                }
                $del = $pdo->prepare('DELETE FROM `admins` WHERE `uid` = ?');
                $del->execute([$targetUid]);
                Response::json(['ok' => true, 'admins' => self::listAdmins()]);
            }
        }

        return false;
    }

    /** @return list<array{uid: string, email: string, createdAt: string}> */
    private static function listAdmins(): array
    {
        $pdo = Database::pdo();
        $stmt = $pdo->prepare(
            'SELECT `uid`, `email`, `created_at` FROM `admins` WHERE LOWER(`email`) <> ? ORDER BY `created_at` DESC'
        );
        $stmt->execute([FirebaseAuth::adminEmail()]);
        $rows = $stmt->fetchAll();
        return array_map(
            static fn(array $r): array => [
                'uid' => (string)$r['uid'],
                'email' => (string)$r['email'],
                'createdAt' => (string)($r['created_at'] ?? ''),
            ],
            $rows
        );
    }
}
