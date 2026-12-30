<?php
declare(strict_types=1);

namespace InfraX\Modules;

use InfraX\Config;
use InfraX\Database;
use InfraX\FirebaseAuth;
use InfraX\Response;
use InfraX\Security;

final class SponsorModule
{
    private const DEFAULT_KICKER = 'OUR PARTNERS';
    private const DEFAULT_TITLE = 'Powered by Partnership.';
    private const DEFAULT_SUBTITLE = 'Together, building the future of technology and innovation.';

    private static function getSetting(string $key): ?string
    {
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('SELECT `value` FROM `sponsor_settings` WHERE `key` = ?');
        $stmt->execute([$key]);
        $row = $stmt->fetch();
        return $row ? (string)$row['value'] : null;
    }

    private static function setSetting(string $key, string $val): void
    {
        $pdo = Database::pdo();
        $stmt = $pdo->prepare(
            'INSERT INTO `sponsor_settings` (`key`, `value`) VALUES (?, ?)
             ON DUPLICATE KEY UPDATE `value` = VALUES(`value`)'
        );
        $stmt->execute([$key, $val]);
    }

    public static function ensureDefaults(): void
    {
        $pdo = Database::pdo();
        $seeded = self::getSetting('initial_partners_seeded_v2') === '1';
        if (!$seeded) {
            $cnt = (int)($pdo->query('SELECT COUNT(*) AS cnt FROM `sponsors`')->fetch()['cnt'] ?? 0);
            if ($cnt === 0) {
                self::insertInitialSponsors();
            }
            self::setSetting('initial_partners_seeded_v2', '1');
        }
        if (self::getSetting('section_enabled') === null) {
            self::setSetting('section_enabled', '1');
        }
        if (!self::getSetting('section_kicker')) {
            self::setSetting('section_kicker', self::DEFAULT_KICKER);
        }
        if (!self::getSetting('section_title')) {
            self::setSetting('section_title', self::DEFAULT_TITLE);
        }
        if (self::getSetting('section_subtitle') === null) {
            self::setSetting('section_subtitle', self::DEFAULT_SUBTITLE);
        }
    }

    private static function insertInitialSponsors(): void
    {
        $pdo = Database::pdo();
        $now = Security::isoNow();
        $webRoot = Config::webRoot();
        $initials = [
            [
                'id' => 'sponsor-dialog',
                'name' => 'Dialog',
                'category' => 'Main Sponsor',
                'tier' => 'main',
                'isMain' => 1,
                'logoUrl' => '/api/sponsors/sponsor-dialog/logo?v=1',
                'logoSurface' => 'dark',
                'websiteUrl' => 'https://www.dialog.lk',
                'order' => 1,
                'seedPath' => $webRoot . '/assets/sponsors/dialog-logo.svg',
                'altSeedPath' => $webRoot . '/public/assets/sponsors/dialog-logo.svg',
            ],
            [
                'id' => 'sponsor-nibm',
                'name' => 'NIBM',
                'category' => 'Education Partner',
                'tier' => 'partner',
                'isMain' => 0,
                'logoUrl' => '/api/sponsors/sponsor-nibm/logo?v=1',
                'logoSurface' => 'light',
                'websiteUrl' => 'https://www.nibm.ac.lk',
                'order' => 2,
                'seedPath' => $webRoot . '/assets/sponsors/nibm-logo.svg',
                'altSeedPath' => $webRoot . '/public/assets/sponsors/nibm-logo.svg',
            ],
        ];

        $ins = $pdo->prepare(
            'INSERT INTO `sponsors` (
                `id`, `name`, `category`, `tier`, `is_main_sponsor`,
                `logo_type`, `logo_symbol`, `logo_url`, `logo_surface`, `website_url`, `description`,
                `display_order`, `show`, `status`, `updated_at`
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)'
        );
        foreach ($initials as $item) {
            $logoPath = is_file($item['seedPath']) ? $item['seedPath'] : (is_file($item['altSeedPath']) ? $item['altSeedPath'] : null);
            $effectiveLogoUrl = $item['logoUrl'];
            if ($logoPath !== null) {
                $svg = file_get_contents($logoPath);
                if (is_string($svg) && $svg !== '') {
                    self::saveLogoBytes($item['id'], 'image/svg+xml', $svg, false);
                } else {
                    $effectiveLogoUrl = str_replace($webRoot . '/public', '', str_replace($webRoot, '', $item['seedPath']));
                }
            } else {
                $effectiveLogoUrl = $item['id'] === 'sponsor-dialog'
                    ? '/assets/sponsors/dialog-logo.svg'
                    : '/assets/sponsors/nibm-logo.svg';
            }

            $ins->execute([
                $item['id'],
                $item['name'],
                $item['category'],
                $item['tier'],
                $item['isMain'],
                'image',
                '',
                $effectiveLogoUrl,
                $item['logoSurface'],
                $item['websiteUrl'],
                '',
                $item['order'],
                'published',
                $now,
            ]);
        }
    }

    /** @return array<string, mixed> */
    private static function mapSponsor(array $r): array
    {
        $isMain = ((int)$r['is_main_sponsor']) === 1;
        return [
            'id' => (string)$r['id'],
            'name' => (string)$r['name'],
            'category' => (string)$r['category'],
            'tier' => $isMain ? 'main' : ((string)($r['tier'] ?: 'partner')),
            'isMainSponsor' => $isMain,
            'logoType' => ($r['logo_type'] ?? 'image') === 'symbol' ? 'symbol' : 'image',
            'logoSymbol' => (string)($r['logo_symbol'] ?? ''),
            'logoUrl' => (string)($r['logo_url'] ?? ''),
            'logoSurface' => ($r['logo_surface'] ?? 'dark') === 'light' ? 'light' : 'dark',
            'websiteUrl' => (string)($r['website_url'] ?? ''),
            'description' => (string)($r['description'] ?? ''),
            'displayOrder' => (int)($r['display_order'] ?? 0),
            'show' => ((int)($r['show'] ?? 1)) === 1,
            'status' => ($r['status'] ?? 'published') === 'draft' ? 'draft' : 'published',
            'updatedAt' => (string)$r['updated_at'],
        ];
    }

    /** @return array{sectionEnabled: bool, sectionKicker: string, sectionTitle: string, sectionSubtitle: string} */
    public static function getSettings(): array
    {
        self::ensureDefaults();
        return [
            'sectionEnabled' => (self::getSetting('section_enabled') ?? '1') === '1',
            'sectionKicker' => self::getSetting('section_kicker') ?? self::DEFAULT_KICKER,
            'sectionTitle' => self::getSetting('section_title') ?? self::DEFAULT_TITLE,
            'sectionSubtitle' => self::getSetting('section_subtitle') ?? self::DEFAULT_SUBTITLE,
        ];
    }

    /** @return list<array<string, mixed>> */
    public static function getAll(): array
    {
        self::ensureDefaults();
        $rows = Database::pdo()->query(
            'SELECT * FROM `sponsors` ORDER BY `display_order` ASC, `is_main_sponsor` DESC, `updated_at` DESC'
        )->fetchAll();
        return array_map([self::class, 'mapSponsor'], $rows);
    }

    /** @return array<string, mixed>|null */
    public static function getById(string $id): ?array
    {
        $stmt = Database::pdo()->prepare('SELECT * FROM `sponsors` WHERE `id` = ?');
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        return $row ? self::mapSponsor($row) : null;
    }

    private static function saveLogoBytes(string $sponsorId, string $mimeType, string $bytes, bool $updateSponsorUrl = true): string
    {
        $pdo = Database::pdo();
        $now = Security::isoNow();
        $logoId = 'logo-' . $sponsorId;
        $ext = Security::extFromImageMime($mimeType);
        $relPath = Security::writeUploadFile('sponsor_logos', preg_replace('/[^a-zA-Z0-9_-]/', '_', $sponsorId) . '.' . $ext, $bytes);

        $pdo->prepare('DELETE FROM `sponsor_logos` WHERE `sponsor_id` = ?')->execute([$sponsorId]);
        $pdo->prepare(
            'INSERT INTO `sponsor_logos` (`id`, `sponsor_id`, `mime_type`, `storage_path`, `data`, `updated_at`)
             VALUES (?, ?, ?, ?, ?, ?)'
        )->execute([$logoId, $sponsorId, $mimeType, $relPath, $bytes, $now]);

        $logoUrl = '/api/sponsors/' . rawurlencode($sponsorId) . '/logo?t=' . Security::nowMs() . '-' . bin2hex(random_bytes(2));
        if ($updateSponsorUrl) {
            $pdo->prepare("UPDATE `sponsors` SET `logo_type` = 'image', `logo_url` = ?, `updated_at` = ? WHERE `id` = ?")
                ->execute([$logoUrl, $now, $sponsorId]);
        }
        return $logoUrl;
    }

    public static function handle(string $method, string $path): bool
    {
        if ($path === '/sponsors' && $method === 'GET') {
            Response::noStoreHeaders();
            $settings = self::getSettings();
            if (!$settings['sectionEnabled']) {
                Response::json([
                    'enabled' => false,
                    'kicker' => $settings['sectionKicker'],
                    'title' => $settings['sectionTitle'],
                    'subtitle' => $settings['sectionSubtitle'],
                    'mainSponsor' => null,
                    'partners' => [],
                ]);
            }
            $rows = Database::pdo()->query(
                "SELECT * FROM `sponsors` WHERE `show` = 1 AND `status` = 'published' ORDER BY `is_main_sponsor` DESC, `display_order` ASC"
            )->fetchAll();
            $list = array_map([self::class, 'mapSponsor'], $rows);
            $main = null;
            $partners = [];
            foreach ($list as $s) {
                if ($s['isMainSponsor'] && $main === null) {
                    $main = $s;
                } else {
                    $partners[] = $s;
                }
            }
            Response::json([
                'enabled' => true,
                'kicker' => $settings['sectionKicker'],
                'title' => $settings['sectionTitle'],
                'subtitle' => $settings['sectionSubtitle'],
                'mainSponsor' => $main,
                'partners' => $partners,
            ]);
        }

        if (preg_match('#^/sponsors/([^/]+)/logo$#', $path, $m) && $method === 'GET') {
            $id = rawurldecode($m[1]);
            $stmt = Database::pdo()->prepare('SELECT `mime_type`, `storage_path`, `data` FROM `sponsor_logos` WHERE `sponsor_id` = ?');
            $stmt->execute([$id]);
            $row = $stmt->fetch();
            if (!$row) {
                Response::error('Logo not found.', 404);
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
                Response::error('Logo not found.', 404);
            }
            $immutable = isset($_GET['t']) || isset($_GET['v']);
            $mime = (string)$row['mime_type'];
            Response::binary($bytes, $mime, 200, $immutable, $mime === 'image/svg+xml');
        }

        if ($path === '/admin/sponsors' && $method === 'GET') {
            FirebaseAuth::requireAdmin();
            Response::noStoreHeaders();
            Response::json([
                'sponsors' => self::getAll(),
                'settings' => self::getSettings(),
            ]);
        }

        if ($path === '/admin/sponsors/settings' && $method === 'PUT') {
            FirebaseAuth::requireAdmin();
            $body = Security::readJsonBody();
            self::ensureDefaults();
            if (array_key_exists('sectionEnabled', $body) && is_bool($body['sectionEnabled'])) {
                self::setSetting('section_enabled', $body['sectionEnabled'] ? '1' : '0');
            }
            if (is_string($body['sectionKicker'] ?? null)) {
                self::setSetting('section_kicker', mb_substr(trim($body['sectionKicker']), 0, 80) ?: self::DEFAULT_KICKER);
            }
            if (is_string($body['sectionTitle'] ?? null)) {
                self::setSetting('section_title', mb_substr(trim($body['sectionTitle']), 0, 140) ?: self::DEFAULT_TITLE);
            }
            if (is_string($body['sectionSubtitle'] ?? null)) {
                self::setSetting('section_subtitle', mb_substr(trim($body['sectionSubtitle']), 0, 300));
            }
            Response::json(['ok' => true, 'settings' => self::getSettings()]);
        }

        if ($path === '/admin/sponsors/main' && $method === 'POST') {
            FirebaseAuth::requireAdmin();
            $body = Security::readJsonBody();
            $sponsorId = (is_string($body['sponsorId'] ?? null) && trim($body['sponsorId']) !== '') ? trim($body['sponsorId']) : null;
            $pdo = Database::pdo();
            if ($sponsorId === null) {
                $pdo->exec("UPDATE `sponsors` SET `is_main_sponsor` = 0, `tier` = 'partner'");
            } else {
                $pdo->prepare("UPDATE `sponsors` SET `is_main_sponsor` = 0, `tier` = 'partner' WHERE `id` != ?")->execute([$sponsorId]);
                $pdo->prepare("UPDATE `sponsors` SET `is_main_sponsor` = 1, `tier` = 'main' WHERE `id` = ?")->execute([$sponsorId]);
            }
            Response::json([
                'ok' => true,
                'mainSponsor' => $sponsorId ? self::getById($sponsorId) : null,
                'sponsors' => self::getAll(),
            ]);
        }

        if ($path === '/admin/sponsors/reorder' && $method === 'POST') {
            FirebaseAuth::requireAdmin();
            $body = Security::readJsonBody();
            if (!isset($body['orderedIds']) || !is_array($body['orderedIds'])) {
                Response::error('orderedIds array is required.', 400);
            }
            $pdo = Database::pdo();
            $now = Security::isoNow();
            $pdo->beginTransaction();
            try {
                $stmt = $pdo->prepare('UPDATE `sponsors` SET `display_order` = ?, `updated_at` = ? WHERE `id` = ?');
                $idx = 0;
                foreach ($body['orderedIds'] as $id) {
                    if (is_string($id) && trim($id) !== '') {
                        $stmt->execute([++$idx, $now, trim($id)]);
                    }
                }
                $pdo->commit();
            } catch (\Throwable $e) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                Response::error('Unable to reorder sponsors.', 400);
            }
            Response::json(['ok' => true, 'sponsors' => self::getAll()]);
        }

        if ($path === '/admin/sponsors/reset' && $method === 'POST') {
            FirebaseAuth::requireAdmin();
            $pdo = Database::pdo();
            $logos = $pdo->query('SELECT `storage_path` FROM `sponsor_logos`')->fetchAll();
            foreach ($logos as $l) {
                if (!empty($l['storage_path'])) {
                    Security::deleteUploadFile((string)$l['storage_path']);
                }
            }
            $pdo->exec('DELETE FROM `sponsors`');
            $pdo->exec('DELETE FROM `sponsor_logos`');
            self::insertInitialSponsors();
            self::setSetting('initial_partners_seeded_v2', '1');
            self::setSetting('section_enabled', '1');
            self::setSetting('section_kicker', self::DEFAULT_KICKER);
            self::setSetting('section_title', self::DEFAULT_TITLE);
            self::setSetting('section_subtitle', self::DEFAULT_SUBTITLE);
            Response::json([
                'ok' => true,
                'sponsors' => self::getAll(),
                'settings' => self::getSettings(),
            ]);
        }

        if ($path === '/admin/sponsors' && $method === 'POST') {
            FirebaseAuth::requireAdmin();
            $body = Security::readJsonBody();
            $sponsor = self::saveSponsor(null, $body);
            Response::json(['ok' => true, 'sponsor' => $sponsor, 'sponsors' => self::getAll()]);
        }

        if (preg_match('#^/admin/sponsors/([^/]+)/logo$#', $path, $m) && $method === 'POST') {
            FirebaseAuth::requireAdmin();
            $id = rawurldecode($m[1]);
            $existing = self::getById($id);
            if (!$existing) {
                Response::error('Sponsor not found.', 404);
            }
            $body = Security::readJsonBody();
            $dataBase64 = $body['dataBase64'] ?? null;
            $mimeRaw = $body['mimeType'] ?? null;
            if (!is_string($dataBase64) || !is_string($mimeRaw) || trim($dataBase64) === '') {
                Response::error('Image data and mimeType are required.', 400);
            }
            $normMime = Security::normalizeImageMime($mimeRaw, true);
            if ($normMime === null) {
                Response::error('Unsupported logo format. Please upload PNG, SVG, JPG, or WebP.', 400);
            }
            $cleanB64 = preg_replace('/^data:[^;]+;base64,/i', '', trim($dataBase64)) ?? '';
            $bytes = base64_decode($cleanB64, true);
            if ($bytes === false || strlen($bytes) === 0 || strlen($bytes) > 5 * 1024 * 1024) {
                Response::error('Image size is invalid or exceeds 5MB limit.', 400);
            }
            if ($normMime === 'image/svg+xml') {
                $bytes = Security::sanitizeSvg($bytes);
            } elseif (!Security::validateRasterMagicBytes($normMime, $bytes)) {
                Response::error('Invalid image file contents.', 400);
            }
            $logoUrl = self::saveLogoBytes($id, $normMime, $bytes, true);
            Response::json([
                'ok' => true,
                'logoUrl' => $logoUrl,
                'sponsor' => self::getById($id),
                'sponsors' => self::getAll(),
            ]);
        }

        if (preg_match('#^/admin/sponsors/([^/]+)$#', $path, $m)) {
            $id = rawurldecode($m[1]);
            if ($method === 'PUT') {
                FirebaseAuth::requireAdmin();
                $body = Security::readJsonBody();
                $sponsor = self::saveSponsor($id, $body);
                Response::json(['ok' => true, 'sponsor' => $sponsor, 'sponsors' => self::getAll()]);
            }
            if ($method === 'DELETE') {
                FirebaseAuth::requireAdmin();
                $pdo = Database::pdo();
                $sel = $pdo->prepare('SELECT `storage_path` FROM `sponsor_logos` WHERE `sponsor_id` = ?');
                $sel->execute([$id]);
                $logoRow = $sel->fetch();
                if ($logoRow && !empty($logoRow['storage_path'])) {
                    Security::deleteUploadFile((string)$logoRow['storage_path']);
                }
                $pdo->prepare('DELETE FROM `sponsors` WHERE `id` = ?')->execute([$id]);
                $pdo->prepare('DELETE FROM `sponsor_logos` WHERE `sponsor_id` = ?')->execute([$id]);
                Response::json(['ok' => true, 'sponsors' => self::getAll()]);
            }
        }

        return false;
    }

    /** @param array<string, mixed> $input @return array<string, mixed> */
    private static function saveSponsor(?string $pathId, array $input): array
    {
        $name = substr(trim((string)($input['name'] ?? '')), 0, 160);
        if ($name === '') {
            Response::error('Sponsor name is required.', 400);
        }
        $id = $pathId ?: ((is_string($input['id'] ?? null) && trim($input['id']) !== '')
            ? substr(trim($input['id']), 0, 128)
            : ('sponsor-' . Security::nowMs() . '-' . bin2hex(random_bytes(2))));

        $category = substr(trim((string)($input['category'] ?? 'Other Partners')), 0, 120) ?: 'Other Partners';
        $isMain = !empty($input['isMainSponsor']);
        $tier = $isMain ? 'main' : (($input['tier'] ?? 'partner') === 'main' ? 'main' : 'partner');
        $logoType = ($input['logoType'] ?? 'image') === 'symbol' ? 'symbol' : 'image';
        $logoSymbol = substr(trim((string)($input['logoSymbol'] ?? '')), 0, 64);
        $logoUrl = substr(trim((string)($input['logoUrl'] ?? '')), 0, 512);
        $logoSurface = ($input['logoSurface'] ?? 'dark') === 'light' ? 'light' : 'dark';
        $websiteUrl = substr(trim((string)($input['websiteUrl'] ?? '')), 0, 512);
        $description = substr(trim((string)($input['description'] ?? '')), 0, 1000);
        $displayOrder = is_numeric($input['displayOrder'] ?? null) ? (int)$input['displayOrder'] : 99;
        $show = ($input['show'] ?? true) !== false ? 1 : 0;
        $status = ($input['status'] ?? 'published') === 'draft' ? 'draft' : 'published';
        $now = Security::isoNow();

        $pdo = Database::pdo();
        if ($isMain) {
            $pdo->prepare("UPDATE `sponsors` SET `is_main_sponsor` = 0, `tier` = 'partner' WHERE `id` != ?")->execute([$id]);
        }

        $exists = $pdo->prepare('SELECT `id` FROM `sponsors` WHERE `id` = ?');
        $exists->execute([$id]);
        if ($exists->fetch()) {
            $pdo->prepare(
                'UPDATE `sponsors` SET
                    `name` = ?, `category` = ?, `tier` = ?, `is_main_sponsor` = ?,
                    `logo_type` = ?, `logo_symbol` = ?, `logo_url` = ?, `logo_surface` = ?,
                    `website_url` = ?, `description` = ?, `display_order` = ?, `show` = ?, `status` = ?, `updated_at` = ?
                 WHERE `id` = ?'
            )->execute([
                $name, $category, $tier, $isMain ? 1 : 0,
                $logoType, $logoSymbol, $logoUrl, $logoSurface,
                $websiteUrl, $description, $displayOrder, $show, $status, $now, $id,
            ]);
        } else {
            $pdo->prepare(
                'INSERT INTO `sponsors` (
                    `id`, `name`, `category`, `tier`, `is_main_sponsor`,
                    `logo_type`, `logo_symbol`, `logo_url`, `logo_surface`,
                    `website_url`, `description`, `display_order`, `show`, `status`, `updated_at`
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            )->execute([
                $id, $name, $category, $tier, $isMain ? 1 : 0,
                $logoType, $logoSymbol, $logoUrl, $logoSurface,
                $websiteUrl, $description, $displayOrder, $show, $status, $now,
            ]);
        }

        if ($logoUrl === '') {
            $selLogo = $pdo->prepare('SELECT `storage_path` FROM `sponsor_logos` WHERE `sponsor_id` = ?');
            $selLogo->execute([$id]);
            $oldLogo = $selLogo->fetch();
            if ($oldLogo && !empty($oldLogo['storage_path'])) {
                Security::deleteUploadFile((string)$oldLogo['storage_path']);
            }
            $pdo->prepare('DELETE FROM `sponsor_logos` WHERE `sponsor_id` = ?')->execute([$id]);
        }

        return self::getById($id) ?? [];
    }
}
