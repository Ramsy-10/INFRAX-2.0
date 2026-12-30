<?php
declare(strict_types=1);

namespace InfraX\Modules;

use InfraX\Database;
use InfraX\FirebaseAuth;
use InfraX\Mailer;
use InfraX\Response;
use InfraX\Security;

final class EmailModule
{
    /** @param array<string, mixed> $raw */
    private static function dispatchRegistrationEmail(array $raw): array
    {
        $email = is_string($raw['participantEmail'] ?? null) ? trim($raw['participantEmail']) : '';
        $name = is_string($raw['participantName'] ?? null) ? substr(trim($raw['participantName']), 0, 120) : '';
        $code = is_string($raw['registrationCode'] ?? null) ? substr(trim($raw['registrationCode']), 0, 64) : '';
        $compTitle = is_string($raw['competitionTitle'] ?? null) ? substr(trim($raw['competitionTitle']), 0, 140) : '';
        $school = is_string($raw['schoolName'] ?? null) ? substr(trim($raw['schoolName']), 0, 160) : '';
        $category = is_string($raw['registrationCategory'] ?? null) ? substr(trim($raw['registrationCategory']), 0, 60) : 'Competition';
        $partType = (($raw['participationType'] ?? '') === 'Team') ? 'Team' : 'Individual';
        $teamName = (is_string($raw['teamName'] ?? null) && trim($raw['teamName']) !== '')
            ? substr(trim($raw['teamName']), 0, 120)
            : null;
        $slug = is_string($raw['competitionSlug'] ?? null) ? substr(trim($raw['competitionSlug']), 0, 64) : 'graphic-design';

        if (!Security::isValidEmail($email) || $name === '' || $code === '' || $compTitle === '' || $school === '') {
            return ['status' => 400, 'body' => ['sent' => false, 'configured' => true, 'provider' => 'none', 'error' => 'Missing required registration confirmation details.']];
        }

        $res = Mailer::sendRegistrationConfirmationEmail([
            'toEmail' => $email,
            'fullName' => $name,
            'schoolName' => $school,
            'competitionTitle' => $compTitle,
            'registrationCode' => $code,
            'registrationCategory' => $category,
            'participationType' => $partType,
            'teamName' => $teamName,
            'competitionSlug' => $slug,
        ]);

        if ($res['sent']) {
            return ['status' => 200, 'body' => ['sent' => true, 'configured' => true, 'provider' => $res['provider']]];
        }
        return [
            'status' => $res['configured'] ? 502 : 200,
            'body' => [
                'sent' => false,
                'configured' => $res['configured'],
                'provider' => $res['provider'],
                'error' => $res['error'] ?? 'Failed to send registration confirmation email.',
            ],
        ];
    }

    public static function handle(string $method, string $path): bool
    {
        if ($path === '/registration/send-confirmation' && $method === 'POST') {
            $ip = Security::clientIp();
            if (Database::isRateLimited('reg_email:' . $ip, 25, 15 * 60 * 1000)) {
                Response::json([
                    'sent' => false,
                    'configured' => true,
                    'provider' => 'none',
                    'error' => 'Too many email confirmation requests. Please use the admin retry action later.',
                ], 429);
            }
            $body = Security::readJsonBody();
            $out = self::dispatchRegistrationEmail($body);
            Response::json($out['body'], $out['status']);
        }

        if ($path === '/admin/registration/retry-email' && $method === 'POST') {
            FirebaseAuth::requireAdmin();
            $body = Security::readJsonBody();
            $out = self::dispatchRegistrationEmail($body);

            $regId = is_string($body['registrationId'] ?? null) ? trim($body['registrationId']) : '';
            if ($regId !== '') {
                try {
                    $pdo = Database::pdo();
                    $curStmt = $pdo->prepare('SELECT `attempts` FROM `email_delivery_status` WHERE `registration_id` = ? LIMIT 1');
                    $curStmt->execute([$regId]);
                    $cur = $curStmt->fetch();
                    $attempts = ($cur ? (int)$cur['attempts'] : 0) + 1;
                    $sent = !empty($out['body']['sent']);
                    $configured = !empty($out['body']['configured']);
                    $status = $sent ? 'Sent' : ($configured ? 'Failed' : 'Not Configured');
                    $provider = (string)($out['body']['provider'] ?? 'none');
                    $errSummary = $sent ? '' : mb_substr((string)($out['body']['error'] ?? ''), 0, 300);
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
                    )->execute([$regId, $status, $provider, $errSummary, $attempts, $now]);
                } catch (\Throwable $e) {
                    error_log('Unable to record retry email status in MySQL: ' . $e->getMessage());
                }
            }

            Response::json($out['body'], $out['status']);
        }

        if ($path === '/frameforward/send-confirmation' && $method === 'POST') {
            $ip = Security::clientIp();
            if (Database::isRateLimited('ff_email:' . $ip, 25, 15 * 60 * 1000)) {
                Response::json([
                    'sent' => false,
                    'configured' => true,
                    'provider' => 'none',
                    'error' => 'Too many confirmation requests. Please wait a few minutes.',
                ], 429);
            }

            $body = Security::readJsonBody();
            $email = is_string($body['email'] ?? null) ? trim($body['email']) : '';
            $fullName = is_string($body['fullName'] ?? null) ? substr(trim($body['fullName']), 0, 120) : '';
            $refCode = is_string($body['referenceCode'] ?? null) ? substr(trim($body['referenceCode']), 0, 64) : '';
            $projectName = (is_string($body['projectName'] ?? null) && trim($body['projectName']) !== '')
                ? substr(trim($body['projectName']), 0, 80)
                : 'FRAMEFORWARD';
            $grade = (is_string($body['grade'] ?? null) && trim($body['grade']) !== '')
                ? substr(trim($body['grade']), 0, 40)
                : 'Student';

            if (!Security::isValidEmail($email) || $fullName === '' || $refCode === '') {
                Response::json([
                    'sent' => false,
                    'configured' => true,
                    'provider' => 'none',
                    'error' => 'Missing required submission confirmation details.',
                ], 400);
            }

            $res = Mailer::sendFrameforwardConfirmationEmail([
                'toEmail' => $email,
                'fullName' => $fullName,
                'grade' => $grade,
                'referenceCode' => $refCode,
                'projectName' => $projectName,
            ]);

            if ($res['sent']) {
                Response::json(['sent' => true, 'configured' => true, 'provider' => $res['provider']]);
            }
            Response::json([
                'sent' => false,
                'configured' => $res['configured'],
                'provider' => $res['provider'],
                'error' => $res['error'] ?? 'Failed to send FRAMEFORWARD confirmation email.',
            ], $res['configured'] ? 502 : 200);
        }

        return false;
    }
}
