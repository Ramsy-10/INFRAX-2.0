<?php
declare(strict_types=1);

namespace InfraX\Modules;

use InfraX\Database;
use InfraX\FirebaseAuth;
use InfraX\Response;
use InfraX\Security;

final class FaqModule
{
    private const VALID_CATEGORIES = [
        'General Information',
        'Competitions',
        'Registration',
        'Eligibility',
        'Rules & Guidelines',
        'Submissions',
        'Voting',
        'Event Schedule',
        'Venue',
        'Sponsors',
    ];

    /** @return list<string> */
    private static function parseKeywords(mixed $raw): array
    {
        if (is_array($raw)) {
            $arr = $raw;
        } elseif (is_string($raw)) {
            $trimmed = trim($raw);
            if ($trimmed === '') {
                return [];
            }
            if (str_starts_with($trimmed, '[')) {
                $decoded = json_decode($trimmed, true);
                $arr = is_array($decoded) ? $decoded : explode(',', $trimmed);
            } else {
                $arr = explode(',', $trimmed);
            }
        } else {
            return [];
        }

        $out = [];
        foreach ($arr as $item) {
            if (!is_string($item)) {
                continue;
            }
            $k = strtolower(trim($item));
            if ($k !== '' && !in_array($k, $out, true)) {
                $out[] = substr($k, 0, 50);
            }
            if (count($out) >= 24) {
                break;
            }
        }
        return $out;
    }

    /** @return array<string, mixed> */
    private static function mapRow(array $r): array
    {
        $kw = self::parseKeywords((string)($r['keywords'] ?? '[]'));
        return [
            'id' => (string)$r['id'],
            'question' => (string)$r['question'],
            'answer' => (string)$r['answer'],
            'keywords' => $kw,
            'category' => (string)$r['category'],
            'websiteLink' => !empty($r['website_link']) ? (string)$r['website_link'] : null,
            'websiteLinkLabel' => !empty($r['website_link_label']) ? (string)$r['website_link_label'] : null,
            'published' => ((int)$r['published']) === 1,
            'displayOrder' => (int)$r['display_order'],
            'createdAt' => (string)$r['created_at'],
            'updatedAt' => (string)$r['updated_at'],
        ];
    }

    private static function sanitizeWebsiteLink(mixed $raw): ?string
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
            throw new \RuntimeException('Website link must start with "/" (internal path) or "https://" / "http://".');
        }
        return substr($safe, 0, 512);
    }

    /** @return list<array<string, mixed>> */
    public static function listPublic(): array
    {
        $pdo = Database::pdo();
        $rows = $pdo->query(
            'SELECT * FROM `faq_entries` WHERE `published` = 1 ORDER BY `display_order` ASC, `created_at` ASC'
        )->fetchAll();
        return array_map([self::class, 'mapRow'], $rows);
    }

    /** @return list<array<string, mixed>> */
    public static function listAdmin(): array
    {
        $pdo = Database::pdo();
        $rows = $pdo->query(
            'SELECT * FROM `faq_entries` ORDER BY `display_order` ASC, `created_at` ASC'
        )->fetchAll();
        return array_map([self::class, 'mapRow'], $rows);
    }

    /** @param array<string, mixed> $body @return array<string, mixed> */
    public static function create(array $body): array
    {
        $question = substr(trim((string)($body['question'] ?? '')), 0, 300);
        $answer = substr(trim((string)($body['answer'] ?? '')), 0, 4000);
        if (strlen($question) < 3) {
            throw new \RuntimeException('FAQ question must be at least 3 characters.');
        }
        if (strlen($answer) < 5) {
            throw new \RuntimeException('FAQ answer must be at least 5 characters.');
        }

        $category = (string)($body['category'] ?? 'General Information');
        if (!in_array($category, self::VALID_CATEGORIES, true)) {
            $category = 'General Information';
        }

        $keywords = self::parseKeywords($body['keywords'] ?? []);
        $websiteLink = self::sanitizeWebsiteLink($body['websiteLink'] ?? null);
        $websiteLinkLabel = ($websiteLink !== null && is_string($body['websiteLinkLabel'] ?? null) && trim((string)$body['websiteLinkLabel']) !== '')
            ? substr(trim((string)$body['websiteLinkLabel']), 0, 80)
            : null;
        $published = ($body['published'] ?? true) !== false ? 1 : 0;

        $pdo = Database::pdo();
        $maxOrder = (int)($pdo->query('SELECT COALESCE(MAX(`display_order`), 0) AS m FROM `faq_entries`')->fetch()['m'] ?? 0);
        $id = 'faq_' . substr(Security::uuidV4(), 0, 8);
        $now = Security::isoNow();

        $stmt = $pdo->prepare(
            'INSERT INTO `faq_entries` (
                `id`, `question`, `answer`, `keywords`, `category`, `website_link`, `website_link_label`,
                `published`, `display_order`, `created_at`, `updated_at`
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            $id,
            $question,
            $answer,
            json_encode($keywords, JSON_UNESCAPED_UNICODE),
            $category,
            $websiteLink,
            $websiteLinkLabel,
            $published,
            $maxOrder + 1,
            $now,
            $now,
        ]);

        $fetch = $pdo->prepare('SELECT * FROM `faq_entries` WHERE `id` = ?');
        $fetch->execute([$id]);
        return self::mapRow($fetch->fetch() ?: []);
    }

    /** @param array<string, mixed> $body @return array<string, mixed> */
    public static function update(string $id, array $body): array
    {
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('SELECT * FROM `faq_entries` WHERE `id` = ?');
        $stmt->execute([$id]);
        $existing = $stmt->fetch();
        if (!$existing) {
            throw new \RuntimeException('FAQ entry not found.');
        }

        $question = array_key_exists('question', $body)
            ? substr(trim((string)$body['question']), 0, 300)
            : (string)$existing['question'];
        $answer = array_key_exists('answer', $body)
            ? substr(trim((string)$body['answer']), 0, 4000)
            : (string)$existing['answer'];

        if (strlen($question) < 3) {
            throw new \RuntimeException('FAQ question must be at least 3 characters.');
        }
        if (strlen($answer) < 5) {
            throw new \RuntimeException('FAQ answer must be at least 5 characters.');
        }

        $category = (string)($body['category'] ?? $existing['category']);
        if (!in_array($category, self::VALID_CATEGORIES, true)) {
            $category = (string)$existing['category'];
        }

        $keywords = array_key_exists('keywords', $body)
            ? self::parseKeywords($body['keywords'])
            : self::parseKeywords((string)$existing['keywords']);

        $websiteLink = array_key_exists('websiteLink', $body)
            ? self::sanitizeWebsiteLink($body['websiteLink'])
            : ($existing['website_link'] ?: null);

        $websiteLinkLabel = $websiteLink === null
            ? null
            : (array_key_exists('websiteLinkLabel', $body)
                ? ((is_string($body['websiteLinkLabel']) && trim($body['websiteLinkLabel']) !== '')
                    ? substr(trim($body['websiteLinkLabel']), 0, 80)
                    : null)
                : ($existing['website_link_label'] ?: null));

        $published = array_key_exists('published', $body)
            ? ($body['published'] ? 1 : 0)
            : (int)$existing['published'];
        $now = Security::isoNow();

        $upd = $pdo->prepare(
            'UPDATE `faq_entries` SET
                `question` = ?, `answer` = ?, `keywords` = ?, `category` = ?,
                `website_link` = ?, `website_link_label` = ?, `published` = ?, `updated_at` = ?
             WHERE `id` = ?'
        );
        $upd->execute([
            $question,
            $answer,
            json_encode($keywords, JSON_UNESCAPED_UNICODE),
            $category,
            $websiteLink,
            $websiteLinkLabel,
            $published,
            $now,
            $id,
        ]);

        $stmt->execute([$id]);
        return self::mapRow($stmt->fetch() ?: []);
    }

    public static function delete(string $id): void
    {
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('DELETE FROM `faq_entries` WHERE `id` = ?');
        $stmt->execute([$id]);
        if ($stmt->rowCount() === 0) {
            throw new \RuntimeException('FAQ entry not found.');
        }
    }

    public static function handle(string $method, string $path): bool
    {
        if ($path === '/faqs' && $method === 'GET') {
            Response::noStoreHeaders();
            try {
                Response::json(['faqs' => self::listPublic()]);
            } catch (\Throwable $e) {
                error_log('Public FAQ list error: ' . $e->getMessage());
                Response::error('Unable to load FAQ entries.', 503);
            }
        }

        if ($path === '/admin/faqs' && $method === 'GET') {
            FirebaseAuth::requireAdmin();
            Response::noStoreHeaders();
            Response::json(['faqs' => self::listAdmin()]);
        }

        if ($path === '/admin/faqs' && $method === 'POST') {
            FirebaseAuth::requireAdmin();
            try {
                $body = Security::readJsonBody();
                $faq = self::create($body);
                Response::json(['ok' => true, 'faq' => $faq, 'faqs' => self::listAdmin()], 201);
            } catch (\Throwable $e) {
                Response::error($e->getMessage() ?: 'Unable to create FAQ entry.', 400);
            }
        }

        if (preg_match('#^/admin/faqs/([^/]+)$#', $path, $m)) {
            $id = rawurldecode($m[1]);
            if ($method === 'PUT') {
                FirebaseAuth::requireAdmin();
                try {
                    $body = Security::readJsonBody();
                    $faq = self::update($id, $body);
                    Response::json(['ok' => true, 'faq' => $faq, 'faqs' => self::listAdmin()]);
                } catch (\Throwable $e) {
                    Response::error($e->getMessage() ?: 'Unable to update FAQ entry.', 400);
                }
            }
            if ($method === 'DELETE') {
                FirebaseAuth::requireAdmin();
                try {
                    self::delete($id);
                    Response::json(['ok' => true, 'faqs' => self::listAdmin()]);
                } catch (\Throwable $e) {
                    Response::error($e->getMessage() ?: 'Unable to delete FAQ entry.', 404);
                }
            }
        }

        return false;
    }
}
