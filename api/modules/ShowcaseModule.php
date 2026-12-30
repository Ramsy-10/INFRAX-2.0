<?php
declare(strict_types=1);

namespace InfraX\Modules;

use InfraX\Database;
use InfraX\FirebaseAuth;
use InfraX\Response;
use InfraX\Security;

/**
 * Persistent MySQL-backed management for the two homepage carousels
 * (Main Competitions & Workshops) stored safely inside `server_meta`
 * without requiring schema migrations.
 */
final class ShowcaseModule
{
    private const KEY_COMPETITIONS = 'showcase_competitions_v1';
    private const KEY_WORKSHOPS = 'showcase_workshops_v1';
    private const KEY_UPDATED_AT = 'showcase_updated_at_v1';

    private const MAX_COMPETITIONS = 24;
    private const MAX_WORKSHOPS = 16;
    private const MAX_JSON_BYTES = 60000;

    private const ALLOWED_SCOPES = ['Inter-School', 'Intra-School'];
    private const ALLOWED_COMP_TONES = [
        'slate',
        'navy',
        'olive',
        'charcoal',
        'teal',
        'plum',
        'amber',
        'forest',
    ];
    private const ALLOWED_WORKSHOP_TONES = ['olive', 'navy'];

    private static function strCut(mixed $value, int $maxLen): string
    {
        $clean = trim((string)($value ?? ''));
        if ($clean === '') {
            return '';
        }
        return function_exists('mb_substr')
            ? mb_substr($clean, 0, $maxLen, 'UTF-8')
            : substr($clean, 0, $maxLen);
    }

    private static function sanitizeId(mixed $raw, string $fallback): string
    {
        $id = strtolower(trim((string)($raw ?? '')));
        $id = (string)preg_replace('/[^a-z0-9-_]+/', '-', $id);
        $id = trim($id, '-_');
        if ($id === '') {
            $id = $fallback;
        }
        return substr($id, 0, 64);
    }

    private static function sanitizeHex(mixed $raw, string $fallback = '#AEDD00'): string
    {
        $hex = trim((string)($raw ?? ''));
        if (preg_match('/^#[0-9A-Fa-f]{6}$/', $hex) === 1) {
            return strtoupper($hex);
        }
        return $fallback;
    }

    /**
     * Allows only http://, https://, or single-slash relative paths (/...).
     * Explicitly rejects javascript:, data:, vbscript:, and protocol-relative //.
     */
    private static function sanitizeSafeUrl(mixed $raw): ?string
    {
        $url = trim((string)($raw ?? ''));
        if ($url === '') {
            return null;
        }
        if (strlen($url) > 512) {
            return null;
        }
        if (preg_match('/[\x00-\x1F\x7F]/', $url) === 1) {
            return null;
        }
        if (str_starts_with($url, '/')) {
            if (str_starts_with($url, '//')) {
                return null;
            }
            return $url;
        }
        if (preg_match('#^https?://#i', $url) === 1) {
            if (filter_var($url, FILTER_VALIDATE_URL) !== false) {
                return $url;
            }
        }
        return null;
    }

    /** @return list<string> */
    private static function sanitizeStringList(mixed $raw, int $maxItems, int $maxLen): array
    {
        if (!is_array($raw)) {
            return [];
        }
        $out = [];
        foreach ($raw as $entry) {
            $item = self::strCut($entry, $maxLen);
            if ($item !== '') {
                $out[] = $item;
            }
            if (count($out) >= $maxItems) {
                break;
            }
        }
        return $out;
    }

    /** @return list<array<string, mixed>> */
    private static function sanitizeCategories(mixed $raw, string $compId): array
    {
        if (!is_array($raw)) {
            return [];
        }
        $out = [];
        foreach ($raw as $idx => $entry) {
            if (!is_array($entry)) {
                continue;
            }
            $name = self::strCut($entry['name'] ?? '', 100);
            if ($name === '') {
                continue;
            }
            $cat = [
                'id' => self::sanitizeId($entry['id'] ?? '', $compId . '-cat-' . ($idx + 1)),
                'name' => $name,
            ];
            $desc = self::strCut($entry['description'] ?? '', 240);
            if ($desc !== '') {
                $cat['description'] = $desc;
            }
            $out[] = $cat;
            if (count($out) >= 8) {
                break;
            }
        }
        return $out;
    }

    /** @return list<array<string, mixed>> */
    private static function validateCompetitions(mixed $raw): array
    {
        if (!is_array($raw)) {
            throw new \RuntimeException('Competitions list must be an array.');
        }
        if (count($raw) > self::MAX_COMPETITIONS) {
            throw new \RuntimeException('Maximum of ' . self::MAX_COMPETITIONS . ' competitions allowed.');
        }

        $result = [];
        $seenIds = [];
        foreach ($raw as $idx => $entry) {
            if (!is_array($entry)) {
                throw new \RuntimeException('Invalid competition entry at position ' . ($idx + 1) . '.');
            }
            $id = self::sanitizeId($entry['id'] ?? '', '');
            if ($id === '') {
                throw new \RuntimeException('Each competition requires a valid ID.');
            }
            if (isset($seenIds[$id])) {
                throw new \RuntimeException('Duplicate competition ID: ' . $id);
            }
            $seenIds[$id] = true;

            $scope = self::strCut($entry['scope'] ?? 'Inter-School', 32);
            if (!in_array($scope, self::ALLOWED_SCOPES, true)) {
                throw new \RuntimeException('Invalid category scope for ' . $id . '.');
            }

            $brandName = self::strCut($entry['brandName'] ?? '', 80);
            $officialTitle = self::strCut($entry['officialTitle'] ?? '', 100);
            if ($brandName === '' || $officialTitle === '') {
                throw new \RuntimeException('Brand name and official title are required for ' . $id . '.');
            }

            $tone = self::strCut($entry['accentTone'] ?? 'navy', 24);
            if (!in_array($tone, self::ALLOWED_COMP_TONES, true)) {
                $tone = 'navy';
            }

            $linkedId = self::sanitizeId($entry['linkedCompetitionId'] ?? $id, $id);
            $monogram = strtoupper(self::strCut($entry['monogram'] ?? substr($brandName, 0, 2), 4));
            if ($monogram === '') {
                $monogram = 'IX';
            }

            $docIdRaw = self::strCut($entry['guidelinesDocId'] ?? '', 128);

            $result[] = [
                'id' => $id,
                'linkedCompetitionId' => $linkedId,
                'scope' => $scope,
                'brandName' => $brandName,
                'officialTitle' => $officialTitle,
                'logoUrl' => self::sanitizeSafeUrl($entry['logoUrl'] ?? null),
                'monogram' => $monogram,
                'shortDescription' => self::strCut($entry['shortDescription'] ?? '', 360),
                'fullDescription' => self::strCut($entry['fullDescription'] ?? '', 1200),
                'categories' => self::sanitizeCategories($entry['categories'] ?? [], $id),
                'participationFormat' => self::strCut($entry['participationFormat'] ?? 'Individual', 120),
                'eligibility' => self::strCut($entry['eligibility'] ?? 'Details to be announced', 180),
                'rules' => self::sanitizeStringList($entry['rules'] ?? [], 16, 300),
                'submissionInstructions' => self::strCut($entry['submissionInstructions'] ?? '', 500),
                'deadline' => self::strCut($entry['deadline'] ?? 'To Be Announced', 120),
                'guidelinesDocId' => $docIdRaw !== '' ? $docIdRaw : null,
                'guidelinesPdfUrl' => self::sanitizeSafeUrl($entry['guidelinesPdfUrl'] ?? null),
                'registrationAvailable' => (bool)($entry['registrationAvailable'] ?? true),
                'visible' => (bool)($entry['visible'] ?? true),
                'accentTone' => $tone,
                'accentHex' => self::sanitizeHex($entry['accentHex'] ?? '#AEDD00', '#AEDD00'),
                'displayOrder' => max(1, min(999, (int)($entry['displayOrder'] ?? ($idx + 1)))),
            ];
        }

        usort(
            $result,
            static fn(array $a, array $b): int => ((int)$a['displayOrder']) <=> ((int)$b['displayOrder'])
        );

        return array_values($result);
    }

    /** @return list<array<string, mixed>> */
    private static function validateWorkshops(mixed $raw): array
    {
        if (!is_array($raw)) {
            throw new \RuntimeException('Workshops list must be an array.');
        }
        if (count($raw) > self::MAX_WORKSHOPS) {
            throw new \RuntimeException('Maximum of ' . self::MAX_WORKSHOPS . ' workshops allowed.');
        }

        $result = [];
        $seenIds = [];
        foreach ($raw as $idx => $entry) {
            if (!is_array($entry)) {
                throw new \RuntimeException('Invalid workshop entry at position ' . ($idx + 1) . '.');
            }
            $id = self::sanitizeId($entry['id'] ?? '', '');
            if ($id === '') {
                throw new \RuntimeException('Each workshop requires a valid ID.');
            }
            if (isset($seenIds[$id])) {
                throw new \RuntimeException('Duplicate workshop ID: ' . $id);
            }
            $seenIds[$id] = true;

            $title = self::strCut($entry['title'] ?? '', 100);
            if ($title === '') {
                throw new \RuntimeException('Workshop title is required for ' . $id . '.');
            }

            $tone = self::strCut($entry['accentTone'] ?? 'olive', 24);
            if (!in_array($tone, self::ALLOWED_WORKSHOP_TONES, true)) {
                $tone = 'olive';
            }

            $monogram = strtoupper(self::strCut($entry['monogram'] ?? substr($title, 0, 2), 4));
            if ($monogram === '') {
                $monogram = 'WS';
            }

            $secondary = self::strCut($entry['secondaryLabel'] ?? '', 40);

            $record = [
                'id' => $id,
                'title' => $title,
                'subtitle' => self::strCut($entry['subtitle'] ?? '', 120),
                'shortDescription' => self::strCut($entry['shortDescription'] ?? '', 360),
                'fullDescription' => self::strCut($entry['fullDescription'] ?? '', 1200),
                'format' => self::strCut($entry['format'] ?? 'Workshop Session', 120),
                'eligibility' => self::strCut($entry['eligibility'] ?? 'Details to be announced', 180),
                'scheduleNotice' => self::strCut($entry['scheduleNotice'] ?? 'Date & schedule to be announced', 180),
                'feeNotice' => self::strCut($entry['feeNotice'] ?? 'Fee & registration details to be announced', 180),
                'topics' => self::sanitizeStringList($entry['topics'] ?? [], 12, 220),
                'actionLabel' => self::strCut($entry['actionLabel'] ?? 'Learn More', 40) ?: 'Learn More',
                'actionTo' => self::sanitizeSafeUrl($entry['actionTo'] ?? null),
                'visible' => (bool)($entry['visible'] ?? true),
                'accentHex' => self::sanitizeHex($entry['accentHex'] ?? '#AEDD00', '#AEDD00'),
                'accentTone' => $tone,
                'monogram' => $monogram,
                'displayOrder' => max(1, min(999, (int)($entry['displayOrder'] ?? ($idx + 1)))),
            ];
            if ($secondary !== '') {
                $record['secondaryLabel'] = $secondary;
            }
            $result[] = $record;
        }

        usort(
            $result,
            static fn(array $a, array $b): int => ((int)$a['displayOrder']) <=> ((int)$b['displayOrder'])
        );

        return array_values($result);
    }

    private static function readMeta(string $key): ?string
    {
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('SELECT `value` FROM `server_meta` WHERE `key` = ? LIMIT 1');
        $stmt->execute([$key]);
        $val = $stmt->fetchColumn();
        return is_string($val) && $val !== '' ? $val : null;
    }

    private static function writeMeta(string $key, string $value): void
    {
        $pdo = Database::pdo();
        $stmt = $pdo->prepare(
            'INSERT INTO `server_meta` (`key`, `value`) VALUES (?, ?)
             ON DUPLICATE KEY UPDATE `value` = VALUES(`value`)'
        );
        $stmt->execute([$key, $value]);
    }

    /** @return array{competitions: ?array, workshops: ?array, updatedAt: ?string} */
    private static function getPayload(): array
    {
        $rawComps = self::readMeta(self::KEY_COMPETITIONS);
        $rawWorkshops = self::readMeta(self::KEY_WORKSHOPS);
        $updatedAt = self::readMeta(self::KEY_UPDATED_AT);

        $competitions = null;
        if ($rawComps !== null) {
            $decoded = json_decode($rawComps, true);
            if (is_array($decoded)) {
                $competitions = $decoded;
            }
        }

        $workshops = null;
        if ($rawWorkshops !== null) {
            $decoded = json_decode($rawWorkshops, true);
            if (is_array($decoded)) {
                $workshops = $decoded;
            }
        }

        return [
            'competitions' => $competitions,
            'workshops' => $workshops,
            'updatedAt' => $updatedAt,
        ];
    }

    public static function handle(string $method, string $path): bool
    {
        if ($path === '/showcase' && $method === 'GET') {
            Response::noStoreHeaders();
            Response::json(['ok' => true] + self::getPayload());
        }

        if ($path === '/admin/showcase' && $method === 'GET') {
            FirebaseAuth::requireAdmin();
            Response::noStoreHeaders();
            Response::json(['ok' => true] + self::getPayload());
        }

        if ($path === '/admin/showcase' && $method === 'POST') {
            FirebaseAuth::requireAdmin();
            try {
                $body = Security::readJsonBody();
                $hasComps = array_key_exists('competitions', $body);
                $hasWorkshops = array_key_exists('workshops', $body);

                if (!$hasComps && !$hasWorkshops) {
                    throw new \RuntimeException('No showcase data provided to save.');
                }

                if ($hasComps) {
                    $comps = self::validateCompetitions($body['competitions']);
                    $encodedComps = json_encode($comps, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
                    if (!is_string($encodedComps) || strlen($encodedComps) > self::MAX_JSON_BYTES) {
                        throw new \RuntimeException('Competitions carousel data exceeds maximum allowed size.');
                    }
                    self::writeMeta(self::KEY_COMPETITIONS, $encodedComps);
                }

                if ($hasWorkshops) {
                    $workshops = self::validateWorkshops($body['workshops']);
                    $encodedWorkshops = json_encode($workshops, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
                    if (!is_string($encodedWorkshops) || strlen($encodedWorkshops) > self::MAX_JSON_BYTES) {
                        throw new \RuntimeException('Workshops carousel data exceeds maximum allowed size.');
                    }
                    self::writeMeta(self::KEY_WORKSHOPS, $encodedWorkshops);
                }

                self::writeMeta(self::KEY_UPDATED_AT, Security::isoNow());
                Response::noStoreHeaders();
                Response::json(['ok' => true] + self::getPayload());
            } catch (\Throwable $e) {
                Response::error($e->getMessage() ?: 'Unable to save showcase data.', 400);
            }
        }

        return false;
    }
}
