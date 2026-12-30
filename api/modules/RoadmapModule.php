<?php
declare(strict_types=1);

namespace InfraX\Modules;

use InfraX\Database;
use InfraX\FirebaseAuth;
use InfraX\Response;
use InfraX\Security;

final class RoadmapModule
{
    private const VALID_CATEGORIES = [
        'Announcement',
        'Registration',
        'Competition Preparation',
        'Submissions',
        'Public Voting',
        'Main Event',
    ];

    private const VALID_STATUSES = [
        'Upcoming',
        'Active',
        'Completed',
        'Postponed',
    ];

    /** @return array<string, mixed> */
    private static function mapRow(array $r): array
    {
        return [
            'id' => (string)$r['id'],
            'title' => (string)$r['title'],
            'description' => (string)$r['description'],
            'date' => $r['date'] ?: null,
            'time' => $r['time'] ?: null,
            'isTba' => ((int)$r['is_tba']) === 1,
            'category' => (string)$r['category'],
            'status' => (string)$r['status'],
            'isMainEvent' => ((int)$r['is_main_event']) === 1,
            'actionLabel' => $r['action_label'] ?: null,
            'actionPath' => $r['action_path'] ?: null,
            'displayOrder' => (int)$r['display_order'],
            'published' => ((int)$r['published']) === 1,
            'createdAt' => (string)$r['created_at'],
            'updatedAt' => (string)$r['updated_at'],
        ];
    }

    private static function sanitizeActionPath(mixed $raw): ?string
    {
        if (!is_string($raw) || trim($raw) === '') {
            return null;
        }
        $val = trim($raw);
        if (str_starts_with($val, '/')) {
            return substr($val, 0, 512);
        }
        $safe = Security::validateSafeHttpUrl($val);
        if ($safe === null) {
            throw new \RuntimeException('Action link must start with "/" (internal route) or "https://" / "http://".');
        }
        return substr($safe, 0, 512);
    }

    /** @return list<array<string, mixed>> */
    public static function listPublic(): array
    {
        $pdo = Database::pdo();
        $rows = $pdo->query(
            'SELECT * FROM `roadmap_milestones` WHERE `published` = 1 ORDER BY `display_order` ASC, `created_at` ASC'
        )->fetchAll();
        return array_map([self::class, 'mapRow'], $rows);
    }

    /** @return list<array<string, mixed>> */
    public static function listAdmin(): array
    {
        $pdo = Database::pdo();
        $rows = $pdo->query(
            'SELECT * FROM `roadmap_milestones` ORDER BY `display_order` ASC, `created_at` ASC'
        )->fetchAll();
        return array_map([self::class, 'mapRow'], $rows);
    }

    /** @param array<string, mixed> $body @return array<string, mixed> */
    public static function create(array $body): array
    {
        $title = substr(trim((string)($body['title'] ?? '')), 0, 140);
        $description = substr(trim((string)($body['description'] ?? '')), 0, 800);
        if (strlen($title) < 2) {
            throw new \RuntimeException('Milestone title must be at least 2 characters.');
        }
        if (strlen($description) < 4) {
            throw new \RuntimeException('Milestone description must be at least 4 characters.');
        }

        $category = (string)($body['category'] ?? 'Announcement');
        if (!in_array($category, self::VALID_CATEGORIES, true)) {
            $category = 'Announcement';
        }
        $status = (string)($body['status'] ?? 'Upcoming');
        if (!in_array($status, self::VALID_STATUSES, true)) {
            $status = 'Upcoming';
        }

        $isTba = !empty($body['isTba']) ? 1 : 0;
        $date = ($isTba === 0 && is_string($body['date'] ?? null) && trim((string)$body['date']) !== '')
            ? substr(trim((string)$body['date']), 0, 64)
            : null;
        $time = ($isTba === 0 && is_string($body['time'] ?? null) && trim((string)$body['time']) !== '')
            ? substr(trim((string)$body['time']), 0, 64)
            : null;

        if ($isTba === 0 && $date === null) {
            throw new \RuntimeException('Please enter a milestone date or mark it as Date TBA.');
        }

        $actionPath = self::sanitizeActionPath($body['actionPath'] ?? null);
        $actionLabel = ($actionPath !== null && is_string($body['actionLabel'] ?? null) && trim((string)$body['actionLabel']) !== '')
            ? substr(trim((string)$body['actionLabel']), 0, 60)
            : null;

        $pdo = Database::pdo();
        $maxOrder = (int)($pdo->query('SELECT COALESCE(MAX(`display_order`), 0) AS m FROM `roadmap_milestones`')->fetch()['m'] ?? 0);
        $id = 'ms_' . substr(Security::uuidV4(), 0, 8);
        $now = Security::isoNow();

        $stmt = $pdo->prepare(
            'INSERT INTO `roadmap_milestones` (
                `id`, `title`, `description`, `date`, `time`, `is_tba`, `category`, `status`,
                `is_main_event`, `action_label`, `action_path`, `display_order`, `published`, `created_at`, `updated_at`
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            $id,
            $title,
            $description,
            $date,
            $time,
            $isTba,
            $category,
            $status,
            !empty($body['isMainEvent']) ? 1 : 0,
            $actionLabel,
            $actionPath,
            $maxOrder + 1,
            ($body['published'] ?? true) !== false ? 1 : 0,
            $now,
            $now,
        ]);

        $fetch = $pdo->prepare('SELECT * FROM `roadmap_milestones` WHERE `id` = ?');
        $fetch->execute([$id]);
        return self::mapRow($fetch->fetch() ?: []);
    }

    /** @param array<string, mixed> $body @return array<string, mixed> */
    public static function update(string $id, array $body): array
    {
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('SELECT * FROM `roadmap_milestones` WHERE `id` = ?');
        $stmt->execute([$id]);
        $existing = $stmt->fetch();
        if (!$existing) {
            throw new \RuntimeException('Roadmap milestone not found.');
        }

        $title = array_key_exists('title', $body)
            ? substr(trim((string)$body['title']), 0, 140)
            : (string)$existing['title'];
        $description = array_key_exists('description', $body)
            ? substr(trim((string)$body['description']), 0, 800)
            : (string)$existing['description'];
        if (strlen($title) < 2) {
            throw new \RuntimeException('Milestone title must be at least 2 characters.');
        }
        if (strlen($description) < 4) {
            throw new \RuntimeException('Milestone description must be at least 4 characters.');
        }

        $category = (string)($body['category'] ?? $existing['category']);
        if (!in_array($category, self::VALID_CATEGORIES, true)) {
            $category = (string)$existing['category'];
        }
        $status = (string)($body['status'] ?? $existing['status']);
        if (!in_array($status, self::VALID_STATUSES, true)) {
            $status = (string)$existing['status'];
        }

        $isTba = array_key_exists('isTba', $body) ? ($body['isTba'] ? 1 : 0) : (int)$existing['is_tba'];
        $date = $isTba === 1
            ? null
            : (array_key_exists('date', $body)
                ? (is_string($body['date']) && trim($body['date']) !== '' ? substr(trim($body['date']), 0, 64) : null)
                : ($existing['date'] ?: null));
        $time = $isTba === 1
            ? null
            : (array_key_exists('time', $body)
                ? (is_string($body['time']) && trim($body['time']) !== '' ? substr(trim($body['time']), 0, 64) : null)
                : ($existing['time'] ?: null));

        if ($isTba === 0 && $date === null) {
            throw new \RuntimeException('Please enter a milestone date or mark it as Date TBA.');
        }

        $actionPath = array_key_exists('actionPath', $body)
            ? self::sanitizeActionPath($body['actionPath'])
            : ($existing['action_path'] ?: null);
        $actionLabel = $actionPath === null
            ? null
            : (array_key_exists('actionLabel', $body)
                ? (is_string($body['actionLabel']) && trim($body['actionLabel']) !== '' ? substr(trim($body['actionLabel']), 0, 60) : null)
                : ($existing['action_label'] ?: null));

        $isMainEvent = array_key_exists('isMainEvent', $body)
            ? ($body['isMainEvent'] ? 1 : 0)
            : (int)$existing['is_main_event'];
        $published = array_key_exists('published', $body)
            ? ($body['published'] ? 1 : 0)
            : (int)$existing['published'];
        $now = Security::isoNow();

        $upd = $pdo->prepare(
            'UPDATE `roadmap_milestones` SET
                `title` = ?, `description` = ?, `date` = ?, `time` = ?, `is_tba` = ?,
                `category` = ?, `status` = ?, `is_main_event` = ?, `action_label` = ?, `action_path` = ?,
                `published` = ?, `updated_at` = ?
             WHERE `id` = ?'
        );
        $upd->execute([
            $title,
            $description,
            $date,
            $time,
            $isTba,
            $category,
            $status,
            $isMainEvent,
            $actionLabel,
            $actionPath,
            $published,
            $now,
            $id,
        ]);

        $stmt->execute([$id]);
        return self::mapRow($stmt->fetch() ?: []);
    }

    /** @param list<string> $orderedIds @return list<array<string, mixed>> */
    public static function reorder(array $orderedIds): array
    {
        $pdo = Database::pdo();
        $now = Security::isoNow();
        $pdo->beginTransaction();
        try {
            $stmt = $pdo->prepare('UPDATE `roadmap_milestones` SET `display_order` = ?, `updated_at` = ? WHERE `id` = ?');
            foreach (array_values($orderedIds) as $idx => $id) {
                $stmt->execute([$idx + 1, $now, $id]);
            }
            $pdo->commit();
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }
        return self::listAdmin();
    }

    public static function delete(string $id): void
    {
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('DELETE FROM `roadmap_milestones` WHERE `id` = ?');
        $stmt->execute([$id]);
        if ($stmt->rowCount() === 0) {
            throw new \RuntimeException('Roadmap milestone not found.');
        }
    }

    public static function handle(string $method, string $path): bool
    {
        if ($path === '/roadmap' && $method === 'GET') {
            Response::noStoreHeaders();
            try {
                Response::json(['milestones' => self::listPublic()]);
            } catch (\Throwable $e) {
                error_log('Public roadmap load error: ' . $e->getMessage());
                Response::error('Unable to load event roadmap.', 503);
            }
        }

        if ($path === '/admin/roadmap' && $method === 'GET') {
            FirebaseAuth::requireAdmin();
            Response::noStoreHeaders();
            Response::json(['milestones' => self::listAdmin()]);
        }

        if ($path === '/admin/roadmap' && $method === 'POST') {
            FirebaseAuth::requireAdmin();
            try {
                $body = Security::readJsonBody();
                $ms = self::create($body);
                Response::json(['ok' => true, 'milestone' => $ms, 'milestones' => self::listAdmin()], 201);
            } catch (\Throwable $e) {
                Response::error($e->getMessage() ?: 'Unable to create roadmap milestone.', 400);
            }
        }

        if ($path === '/admin/roadmap/reorder' && $method === 'PUT') {
            FirebaseAuth::requireAdmin();
            $body = Security::readJsonBody();
            if (!isset($body['orderedIds']) || !is_array($body['orderedIds'])) {
                Response::error('orderedIds array is required.', 400);
            }
            $ids = array_values(array_filter($body['orderedIds'], static fn($x): bool => is_string($x) && trim($x) !== ''));
            Response::json(['ok' => true, 'milestones' => self::reorder($ids)]);
        }

        if (preg_match('#^/admin/roadmap/([^/]+)$#', $path, $m)) {
            $id = rawurldecode($m[1]);
            if ($method === 'PUT') {
                FirebaseAuth::requireAdmin();
                try {
                    $body = Security::readJsonBody();
                    $ms = self::update($id, $body);
                    Response::json(['ok' => true, 'milestone' => $ms, 'milestones' => self::listAdmin()]);
                } catch (\Throwable $e) {
                    Response::error($e->getMessage() ?: 'Unable to update roadmap milestone.', 400);
                }
            }
            if ($method === 'DELETE') {
                FirebaseAuth::requireAdmin();
                try {
                    self::delete($id);
                    Response::json(['ok' => true, 'milestones' => self::listAdmin()]);
                } catch (\Throwable $e) {
                    Response::error($e->getMessage() ?: 'Unable to delete roadmap milestone.', 404);
                }
            }
        }

        return false;
    }
}
