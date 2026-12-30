<?php
declare(strict_types=1);

namespace InfraX\Modules;

use InfraX\Database;
use InfraX\FirebaseAuth;
use InfraX\Response;
use InfraX\Security;

final class SchoolDirectoryModule
{
    private const HOST_SCHOOL_ID = 'bandaranayaka-maha-vidyalaya';
    private const HOST_SCHOOL_NAME = 'Bandaranayaka Maha Vidyalaya';

    private static function normalizeName(string $name): string
    {
        return trim(preg_replace('/\s+/', ' ', strtolower($name)) ?? '');
    }

    private static function buildId(string $name): string
    {
        $slug = trim(strtolower(preg_replace('/[^a-z0-9]+/i', '-', $name) ?? ''));
        $slug = trim($slug, '-');
        if ($slug === '') {
            $slug = 'school';
        }
        $slug = substr($slug, 0, 56);
        return $slug . '-' . substr(base_convert((string)mt_rand(10000, 99999), 10, 36), -5);
    }

    /** @return array<string, mixed> */
    private static function mapRow(array $r): array
    {
        $id = (string)$r['id'];
        $updatedAt = (string)($r['updated_at'] ?? '');
        $rawLogoUrl = trim((string)($r['logo_url'] ?? ''));
        $logoUpdatedAt = trim((string)($r['logo_updated_at'] ?? ''));
        $logoUrl = $rawLogoUrl !== ''
            ? $rawLogoUrl
            : ($logoUpdatedAt !== ''
                ? '/api/schools/' . rawurlencode($id) . '/logo?v=' . rawurlencode($logoUpdatedAt)
                : '');

        return [
            'id' => $id,
            'name' => (string)$r['name'],
            'normalizedName' => (string)$r['normalized_name'],
            'isActive' => ((int)$r['is_active']) === 1,
            'isHostSchool' => ((int)$r['is_host_school']) === 1,
            'displayOrder' => (int)$r['display_order'],
            'logoUrl' => $logoUrl,
            'createdAt' => (string)$r['created_at'],
            'updatedAt' => $updatedAt,
        ];
    }

    /** @return list<array<string, mixed>> */
    private static function listAll(): array
    {
        $pdo = Database::pdo();
        $rows = $pdo->query(
            'SELECT s.*, sl.`updated_at` AS `logo_updated_at`
             FROM `schools` s
             LEFT JOIN `school_logos` sl ON sl.`school_id` = s.`id`
             ORDER BY s.`is_host_school` DESC, s.`display_order` ASC, s.`name` ASC'
        )->fetchAll();
        return array_map([self::class, 'mapRow'], $rows);
    }

    /** @return list<array<string, mixed>> */
    private static function listActive(): array
    {
        $pdo = Database::pdo();
        $rows = $pdo->query(
            'SELECT s.*, sl.`updated_at` AS `logo_updated_at`
             FROM `schools` s
             LEFT JOIN `school_logos` sl ON sl.`school_id` = s.`id`
             WHERE s.`is_active` = 1
             ORDER BY s.`is_host_school` DESC, s.`display_order` ASC, s.`name` ASC'
        )->fetchAll();
        return array_map([self::class, 'mapRow'], $rows);
    }

    public static function seedDefaultSchools(): bool
    {
        $pdo = Database::pdo();
        $count = (int)($pdo->query('SELECT COUNT(*) AS c FROM `schools`')->fetch()['c'] ?? 0);
        if ($count > 0) {
            return false;
        }

        $now = Security::isoNow();
        $seeds = [
            [self::HOST_SCHOOL_ID, self::HOST_SCHOOL_NAME, true, 0],
            ['school-a', 'School A', false, 1],
            ['school-b', 'School B', false, 2],
            ['school-c', 'School C', false, 3],
            ['school-d', 'School D', false, 4],
            ['school-e', 'School E', false, 5],
            ['school-f', 'School F', false, 6],
        ];

        $stmt = $pdo->prepare(
            'INSERT INTO `schools` (`id`, `name`, `normalized_name`, `is_active`, `is_host_school`, `display_order`, `logo_url`, `created_at`, `updated_at`, `updated_by`)
             VALUES (?, ?, ?, 1, ?, ?, "", ?, ?, "system")'
        );

        foreach ($seeds as [$id, $name, $isHost, $order]) {
            $stmt->execute([$id, $name, self::normalizeName($name), $isHost ? 1 : 0, $order, $now, $now]);
        }
        return true;
    }

    public static function handle(string $method, string $path): bool
    {
        // Public list
        if ($path === '/schools' && $method === 'GET') {
            Response::noStoreHeaders();
            try {
                self::seedDefaultSchools();
                Response::json(['schools' => self::listActive()]);
            } catch (\Throwable $e) {
                Response::error('Unable to load school directory.', 503);
            }
        }

        // Admin list
        if ($path === '/admin/schools' && $method === 'GET') {
            FirebaseAuth::requireAdmin();
            Response::noStoreHeaders();
            try {
                self::seedDefaultSchools();
                Response::json(['schools' => self::listAll()]);
            } catch (\Throwable $e) {
                Response::error('Unable to load admin school directory.', 503);
            }
        }

        // Admin seed default schools
        if ($path === '/admin/schools/seed' && $method === 'POST') {
            FirebaseAuth::requireAdmin();
            try {
                $seeded = self::seedDefaultSchools();
                Response::json(['ok' => true, 'seeded' => $seeded, 'schools' => self::listAll()]);
            } catch (\Throwable $e) {
                Response::error($e->getMessage() ?: 'Unable to seed default schools.', 400);
            }
        }

        // Admin add school
        if ($path === '/admin/schools' && $method === 'POST') {
            $admin = FirebaseAuth::requireAdmin();
            $uid = substr((string)($admin['uid'] ?? ''), 0, 128);
            try {
                $body = Security::readJsonBody();
                $name = trim((string)($body['name'] ?? ''));
                if (strlen($name) < 2 || strlen($name) > 140) {
                    throw new \RuntimeException('School name must be between 2 and 140 characters.');
                }
                $isHost = !empty($body['isHostSchool']) ? 1 : 0;
                $norm = self::normalizeName($name);

                $pdo = Database::pdo();
                $chk = $pdo->prepare('SELECT `id` FROM `schools` WHERE `normalized_name` = ?');
                $chk->execute([$norm]);
                if ($chk->fetch()) {
                    throw new \RuntimeException("School \"{$name}\" already exists in directory.");
                }

                $maxOrder = (int)($pdo->query('SELECT COALESCE(MAX(`display_order`), 0) AS m FROM `schools`')->fetch()['m'] ?? 0);
                $id = self::buildId($name);
                $now = Security::isoNow();

                $stmt = $pdo->prepare(
                    'INSERT INTO `schools` (`id`, `name`, `normalized_name`, `is_active`, `is_host_school`, `display_order`, `logo_url`, `created_at`, `updated_at`, `updated_by`)
                     VALUES (?, ?, ?, 1, ?, ?, "", ?, ?, ?)'
                );
                $stmt->execute([$id, $name, $norm, $isHost, $maxOrder + 1, $now, $now, $uid]);

                $fetch = $pdo->prepare('SELECT * FROM `schools` WHERE `id` = ?');
                $fetch->execute([$id]);
                $createdRow = $fetch->fetch();
                if (!is_array($createdRow)) {
                    throw new \RuntimeException('Created school could not be reloaded.');
                }
                Response::json(['ok' => true, 'school' => self::mapRow($createdRow), 'schools' => self::listAll()], 201);
            } catch (\Throwable $e) {
                Response::error($e->getMessage() ?: 'Unable to add school.', 400);
            }
        }

        // Admin update / patch / delete school
        if (preg_match('#^/admin/schools/([^/]+)$#', $path, $m)) {
            $id = rawurldecode($m[1]);
            $pdo = Database::pdo();

            if ($method === 'PATCH' || $method === 'PUT') {
                $admin = FirebaseAuth::requireAdmin();
                $uid = substr((string)($admin['uid'] ?? ''), 0, 128);
                try {
                    $body = Security::readJsonBody();
                    $stmt = $pdo->prepare('SELECT * FROM `schools` WHERE `id` = ?');
                    $stmt->execute([$id]);
                    $existing = $stmt->fetch();
                    if (!$existing) {
                        throw new \RuntimeException('School not found.');
                    }

                    $name = array_key_exists('name', $body) ? trim((string)$body['name']) : (string)$existing['name'];
                    if (strlen($name) < 2 || strlen($name) > 140) {
                        throw new \RuntimeException('School name must be between 2 and 140 characters.');
                    }
                    $norm = self::normalizeName($name);

                    $chk = $pdo->prepare('SELECT `id` FROM `schools` WHERE `id` <> ? AND `normalized_name` = ?');
                    $chk->execute([$id, $norm]);
                    if ($chk->fetch()) {
                        throw new \RuntimeException("Another school named \"{$name}\" already exists.");
                    }

                    $isActive = array_key_exists('isActive', $body) ? ($body['isActive'] ? 1 : 0) : (int)$existing['is_active'];
                    $displayOrder = array_key_exists('displayOrder', $body) && is_numeric($body['displayOrder'])
                        ? (int)$body['displayOrder']
                        : (int)$existing['display_order'];
                    $logoUrl = array_key_exists('logoUrl', $body)
                        ? substr(trim((string)$body['logoUrl']), 0, 512)
                        : (string)($existing['logo_url'] ?? '');
                    $now = Security::isoNow();

                    $upd = $pdo->prepare(
                        'UPDATE `schools` SET `name` = ?, `normalized_name` = ?, `is_active` = ?, `display_order` = ?, `logo_url` = ?, `updated_at` = ?, `updated_by` = ? WHERE `id` = ?'
                    );
                    $upd->execute([$name, $norm, $isActive, $displayOrder, $logoUrl, $now, $uid, $id]);

                    $stmt->execute([$id]);
                    $updatedRow = $stmt->fetch();
                    if (!is_array($updatedRow)) {
                        throw new \RuntimeException('Updated school could not be reloaded.');
                    }
                    Response::json(['ok' => true, 'school' => self::mapRow($updatedRow), 'schools' => self::listAll()]);
                } catch (\Throwable $e) {
                    Response::error($e->getMessage() ?: 'Unable to update school.', 400);
                }
            }

            if ($method === 'DELETE') {
                FirebaseAuth::requireAdmin();
                try {
                    $stmt = $pdo->prepare('SELECT * FROM `schools` WHERE `id` = ?');
                    $stmt->execute([$id]);
                    $school = $stmt->fetch();
                    if (!$school) {
                        throw new \RuntimeException('School not found.');
                    }

                    if (((int)$school['is_host_school']) === 1 || $id === self::HOST_SCHOOL_ID) {
                        throw new \RuntimeException('The host school (Bandaranayaka Maha Vidyalaya) cannot be removed because Intra-School registrations depend on it.');
                    }

                    // Check if registrations reference this school
                    $regChk = $pdo->prepare('SELECT `id` FROM `competition_registrations` WHERE `school_id` = ? LIMIT 1');
                    $regChk->execute([$id]);
                    if ($regChk->fetch()) {
                        throw new \RuntimeException('Cannot remove school because existing registration records reference it. Deactivate the school instead.');
                    }

                    $logoSel = $pdo->prepare('SELECT `storage_path` FROM `school_logos` WHERE `school_id` = ?');
                    $logoSel->execute([$id]);
                    $logoRow = $logoSel->fetch();
                    if ($logoRow && !empty($logoRow['storage_path'])) {
                        Security::deleteUploadFile((string)$logoRow['storage_path']);
                    }
                    $pdo->prepare('DELETE FROM `school_logos` WHERE `school_id` = ?')->execute([$id]);

                    $del = $pdo->prepare('DELETE FROM `schools` WHERE `id` = ?');
                    $del->execute([$id]);

                    Response::json(['ok' => true, 'schools' => self::listAll()]);
                } catch (\Throwable $e) {
                    Response::error($e->getMessage() ?: 'Unable to delete school.', 400);
                }
            }
        }

        return false;
    }
}
