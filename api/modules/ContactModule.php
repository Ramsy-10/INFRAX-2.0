<?php
declare(strict_types=1);

namespace InfraX\Modules;

use InfraX\Database;
use InfraX\FirebaseAuth;
use InfraX\Response;
use InfraX\Security;

final class ContactModule
{
    private static function sanitizeUrl(mixed $rawUrl, bool $strict = false): string
    {
        $trimmed = is_string($rawUrl) ? trim($rawUrl) : '';
        if ($trimmed === '') {
            return '';
        }
        if (strlen($trimmed) > 300 || preg_match('/\s/', $trimmed)) {
            if ($strict) {
                throw new \RuntimeException('Channel URLs must not contain spaces or exceed 300 characters.');
            }
            return '';
        }
        if (!preg_match('#^https?://[^\s]+$#i', $trimmed)) {
            if ($strict) {
                throw new \RuntimeException('Channel URLs must start with http:// or https://.');
            }
            return '';
        }
        return $trimmed;
    }

    public static function ensureDefaults(): void
    {
        $pdo = Database::pdo();
        $exists = $pdo->query('SELECT `id` FROM `contact_settings` WHERE `id` = 1')->fetch();
        if (!$exists) {
            $now = Security::isoNow();
            $stmt = $pdo->prepare(
                'INSERT INTO `contact_settings` (
                    `id`, `section_heading`, `section_subheading`, `contact_section_heading`,
                    `institution_name`, `club_name`, `address`, `official_email`, `show_official_email`,
                    `instagram_url`, `show_instagram`, `facebook_url`, `show_facebook`,
                    `whatsapp_url`, `show_whatsapp`, `youtube_url`, `show_youtube`,
                    `tic_name`, `tic_role`, `tic_phone`, `tic_email`, `show_tic`, `updated_at`
                ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, 1, ?, 1, ?, 1, ?, 1, "", 0, "", "", "", "", 0, ?)'
            );
            $stmt->execute([
                'Contact Us',
                'Have a question about InfraX, our competitions, or participation? Get in touch with our organizing team.',
                'Official Channels',
                'ICT Club of Bandaranayaka Maha Vidyalaya',
                'Organizing Committee, InfraX ICT Day',
                'Kegalle, Sri Lanka',
                'ictclub.bmv@gmail.com',
                'https://www.instagram.com/bcis.official/',
                'https://www.facebook.com/TheBCIS',
                'https://whatsapp.com/channel/0029Vb9LYhx96H4Z2tntrh2R',
                $now,
            ]);
        }

        $countMembers = (int)($pdo->query('SELECT COUNT(*) AS cnt FROM `committee_members`')->fetch()['cnt'] ?? 0);
        if ($countMembers === 0) {
            $now = Security::isoNow();
            $defaults = [
                ['member-pres', '', 'President', '', 1, 1],
                ['member-sec', '', 'Secretary', '', 1, 2],
                ['member-org', '', 'Organizer', '', 1, 3],
                ['member-tic', '', 'Teacher-in-Charge', '', 1, 4],
            ];
            $ins = $pdo->prepare(
                'INSERT INTO `committee_members` (`id`, `name`, `designation`, `whatsapp_number`, `show`, `display_order`, `updated_at`)
                 VALUES (?, ?, ?, ?, ?, ?, ?)'
            );
            foreach ($defaults as $m) {
                $ins->execute([$m[0], $m[1], $m[2], $m[3], $m[4], $m[5], $now]);
            }
        }
    }

    /** @return array<string, mixed> */
    public static function getContactConfig(): array
    {
        self::ensureDefaults();
        $pdo = Database::pdo();
        $row = $pdo->query('SELECT * FROM `contact_settings` WHERE `id` = 1')->fetch();
        $members = $pdo->query('SELECT * FROM `committee_members` ORDER BY `display_order` ASC, `id` ASC')->fetchAll();

        $committeeMembers = array_map(static fn(array $m): array => [
            'id' => (string)$m['id'],
            'name' => (string)($m['name'] ?? ''),
            'designation' => (string)($m['designation'] ?? ''),
            'whatsappNumber' => (string)($m['whatsapp_number'] ?? ''),
            'show' => ((int)($m['show'] ?? 1)) === 1,
            'displayOrder' => (int)($m['display_order'] ?? 0),
            'updatedAt' => (string)($m['updated_at'] ?? ''),
        ], $members);

        $ticEmail = trim((string)($row['tic_email'] ?? ''));
        if ($ticEmail === '') {
            $ticEmail = trim((string)($row['tic_phone'] ?? ''));
        }

        return [
            'pageHeading' => (string)($row['section_heading'] ?? 'Contact Us'),
            'introDescription' => (string)($row['section_subheading'] ?? ''),
            'contactSectionHeading' => trim((string)($row['contact_section_heading'] ?? '')) ?: 'Official Channels',
            'institutionName' => (string)($row['institution_name'] ?? 'ICT Club of Bandaranayaka Maha Vidyalaya'),
            'institutionDescription' => (string)($row['club_name'] ?? 'Organizing Committee, InfraX ICT Day'),
            'institutionLocation' => (string)($row['address'] ?? 'Kegalle, Sri Lanka'),
            'emailAddress' => (string)($row['official_email'] ?? ''),
            'instagramUrl' => (string)($row['instagram_url'] ?? ''),
            'facebookUrl' => (string)($row['facebook_url'] ?? ''),
            'whatsappUrl' => (string)($row['whatsapp_url'] ?? ''),
            'youtubeUrl' => (string)($row['youtube_url'] ?? ''),
            'ticName' => (string)($row['tic_name'] ?? ''),
            'ticDesignation' => (string)($row['tic_role'] ?? ''),
            'ticEmail' => $ticEmail,
            'showEmail' => ((int)($row['show_official_email'] ?? 1)) === 1,
            'showInstagram' => ((int)($row['show_instagram'] ?? 1)) === 1,
            'showFacebook' => ((int)($row['show_facebook'] ?? 1)) === 1,
            'showWhatsapp' => ((int)($row['show_whatsapp'] ?? 1)) === 1,
            'showYoutube' => ((int)($row['show_youtube'] ?? 0)) === 1,
            'showTic' => ((int)($row['show_tic'] ?? 0)) === 1,
            'committeeMembers' => $committeeMembers,
            'updatedAt' => (string)($row['updated_at'] ?? Security::isoNow()),
        ];
    }

    /** @param array<string, mixed> $rawInput @return array<string, mixed> */
    public static function updateContactConfig(array $rawInput): array
    {
        $input = (isset($rawInput['settings']) && is_array($rawInput['settings']))
            ? $rawInput['settings']
            : $rawInput;

        $current = self::getContactConfig();
        $pdo = Database::pdo();
        $now = Security::isoNow();

        $pickStr = static function (array $keys, string $fallback, int $maxLen) use ($input): string {
            foreach ($keys as $k) {
                if (array_key_exists($k, $input)) {
                    $val = trim((string)($input[$k] ?? ''));
                    return substr($val !== '' ? $val : $fallback, 0, $maxLen);
                }
            }
            return substr($fallback, 0, $maxLen);
        };
        $pickOpt = static function (array $keys, string $fallback, int $maxLen) use ($input): string {
            foreach ($keys as $k) {
                if (array_key_exists($k, $input)) {
                    return substr(trim((string)($input[$k] ?? '')), 0, $maxLen);
                }
            }
            return substr($fallback, 0, $maxLen);
        };
        $pickBool = static function (array $keys, bool $fallback) use ($input): bool {
            foreach ($keys as $k) {
                if (array_key_exists($k, $input)) {
                    return (bool)$input[$k];
                }
            }
            return $fallback;
        };

        $pageHeading = $pickStr(['pageHeading', 'sectionHeading'], (string)$current['pageHeading'], 100);
        $introDescription = $pickOpt(['introDescription', 'sectionSubheading'], (string)$current['introDescription'], 500);
        $contactSectionHeading = $pickStr(['contactSectionHeading'], (string)$current['contactSectionHeading'], 100);
        $institutionName = $pickStr(['institutionName'], (string)$current['institutionName'], 150);
        $institutionDescription = $pickOpt(['institutionDescription', 'clubName'], (string)$current['institutionDescription'], 250);
        $institutionLocation = $pickStr(['institutionLocation', 'address'], (string)$current['institutionLocation'], 100);
        $emailAddress = $pickOpt(['emailAddress', 'officialEmail'], (string)$current['emailAddress'], 120);

        $instagramUrl = array_key_exists('instagramUrl', $input)
            ? self::sanitizeUrl($input['instagramUrl'], true)
            : (string)$current['instagramUrl'];
        $facebookUrl = array_key_exists('facebookUrl', $input)
            ? self::sanitizeUrl($input['facebookUrl'], true)
            : (string)$current['facebookUrl'];
        $whatsappUrl = array_key_exists('whatsappUrl', $input)
            ? self::sanitizeUrl($input['whatsappUrl'], true)
            : (string)$current['whatsappUrl'];
        $youtubeUrl = array_key_exists('youtubeUrl', $input)
            ? self::sanitizeUrl($input['youtubeUrl'], true)
            : (string)$current['youtubeUrl'];

        $ticName = $pickOpt(['ticName'], (string)$current['ticName'], 150);
        $ticDesignation = $pickOpt(['ticDesignation', 'ticRole'], (string)$current['ticDesignation'], 150);
        $ticEmail = $pickOpt(['ticEmail', 'ticPhone'], (string)$current['ticEmail'], 120);

        $showEmail = $pickBool(['showEmail', 'showOfficialEmail'], (bool)$current['showEmail']);
        $showInstagram = $pickBool(['showInstagram'], (bool)$current['showInstagram']);
        $showFacebook = $pickBool(['showFacebook'], (bool)$current['showFacebook']);
        $showWhatsapp = $pickBool(['showWhatsapp'], (bool)$current['showWhatsapp']);
        $showYoutube = $pickBool(['showYoutube'], (bool)$current['showYoutube']);
        $showTic = $pickBool(['showTic'], (bool)$current['showTic']);

        $membersInput = $input['committeeMembers'] ?? ($input['committee'] ?? null);

        $pdo->beginTransaction();
        try {
            $stmt = $pdo->prepare(
                'UPDATE `contact_settings` SET
                    `section_heading` = ?,
                    `section_subheading` = ?,
                    `contact_section_heading` = ?,
                    `institution_name` = ?,
                    `club_name` = ?,
                    `address` = ?,
                    `official_email` = ?,
                    `show_official_email` = ?,
                    `instagram_url` = ?,
                    `show_instagram` = ?,
                    `facebook_url` = ?,
                    `show_facebook` = ?,
                    `whatsapp_url` = ?,
                    `show_whatsapp` = ?,
                    `youtube_url` = ?,
                    `show_youtube` = ?,
                    `tic_name` = ?,
                    `tic_role` = ?,
                    `tic_phone` = ?,
                    `tic_email` = ?,
                    `show_tic` = ?,
                    `updated_at` = ?
                 WHERE `id` = 1'
            );
            $stmt->execute([
                $pageHeading,
                $introDescription,
                $contactSectionHeading,
                $institutionName,
                $institutionDescription,
                $institutionLocation,
                $emailAddress,
                $showEmail ? 1 : 0,
                $instagramUrl,
                $showInstagram ? 1 : 0,
                $facebookUrl,
                $showFacebook ? 1 : 0,
                $whatsappUrl,
                $showWhatsapp ? 1 : 0,
                $youtubeUrl,
                $showYoutube ? 1 : 0,
                $ticName,
                $ticDesignation,
                substr($ticEmail, 0, 64),
                $ticEmail,
                $showTic ? 1 : 0,
                $now,
            ]);

            if (is_array($membersInput)) {
                $pdo->exec('DELETE FROM `committee_members`');
                $ins = $pdo->prepare(
                    'INSERT INTO `committee_members` (`id`, `name`, `designation`, `whatsapp_number`, `show`, `display_order`, `updated_at`)
                     VALUES (?, ?, ?, ?, ?, ?, ?)'
                );
                foreach (array_slice(array_values($membersInput), 0, 20) as $idx => $m) {
                    if (!is_array($m)) {
                        continue;
                    }
                    $rawId = is_string($m['id'] ?? null) ? trim($m['id']) : '';
                    $safeId = preg_match('/^[a-zA-Z0-9_-]{1,128}$/', $rawId) ? $rawId : ('member-' . ($idx + 1));
                    $ins->execute([
                        $safeId,
                        substr(trim((string)($m['name'] ?? '')), 0, 140),
                        substr(trim((string)($m['designation'] ?? '')), 0, 140),
                        substr(trim((string)($m['whatsappNumber'] ?? '')), 0, 50),
                        ($m['show'] ?? true) !== false ? 1 : 0,
                        is_numeric($m['displayOrder'] ?? null) ? (int)$m['displayOrder'] : ($idx + 1),
                        $now,
                    ]);
                }
            }

            $pdo->commit();
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return self::getContactConfig();
    }

    public static function handle(string $method, string $path): bool
    {
        if ($path === '/contact/config' && $method === 'GET') {
            Response::noStoreHeaders();
            try {
                Response::json(self::getContactConfig());
            } catch (\Throwable $e) {
                error_log('Contact config GET error: ' . $e->getMessage());
                Response::error('Unable to load contact configuration.', 500);
            }
        }

        if ($path === '/admin/contact' && $method === 'GET') {
            FirebaseAuth::requireAdmin();
            Response::noStoreHeaders();
            try {
                Response::json(['settings' => self::getContactConfig()]);
            } catch (\Throwable $e) {
                error_log('Admin contact GET error: ' . $e->getMessage());
                Response::error('Unable to load admin contact settings.', 500);
            }
        }

        if ($path === '/admin/contact' && ($method === 'PUT' || $method === 'POST')) {
            FirebaseAuth::requireAdmin();
            try {
                $body = Security::readJsonBody();
                $updated = self::updateContactConfig($body);
                Response::json(['ok' => true, 'settings' => $updated, 'config' => $updated]);
            } catch (\Throwable $e) {
                Response::error($e->getMessage() ?: 'Unable to update contact settings.', 400);
            }
        }

        return false;
    }
}
