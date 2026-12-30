<?php
declare(strict_types=1);

namespace InfraX;

final class Security
{
    public static function clientIp(): string
    {
        if (!empty($_SERVER['HTTP_X_FORWARDED_FOR'])) {
            $parts = explode(',', (string)$_SERVER['HTTP_X_FORWARDED_FOR']);
            $first = trim($parts[0] ?? '');
            if (filter_var($first, FILTER_VALIDATE_IP)) {
                return $first;
            }
        }
        if (!empty($_SERVER['HTTP_CF_CONNECTING_IP']) && filter_var((string)$_SERVER['HTTP_CF_CONNECTING_IP'], FILTER_VALIDATE_IP)) {
            return (string)$_SERVER['HTTP_CF_CONNECTING_IP'];
        }
        $remote = (string)($_SERVER['REMOTE_ADDR'] ?? 'unknown');
        return $remote !== '' ? $remote : 'unknown';
    }

    public static function uuidV4(): string
    {
        $bytes = random_bytes(16);
        $bytes[6] = chr((ord($bytes[6]) & 0x0f) | 0x40);
        $bytes[8] = chr((ord($bytes[8]) & 0x3f) | 0x80);
        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($bytes), 4));
    }

    public static function hmacHash(string $scope, string $value): string
    {
        return hash_hmac('sha256', $scope . ':' . $value, Database::getServerSecret());
    }

    public static function hmacRaw(string $input): string
    {
        return hash_hmac('sha256', $input, Database::getServerSecret());
    }

    /** @return array<string, mixed> */
    public static function readJsonBody(int $maxBytes = 4194304): array
    {
        $raw = file_get_contents('php://input');
        if ($raw === false || trim($raw) === '') {
            return [];
        }
        if (strlen($raw) > $maxBytes) {
            Response::error('Request payload exceeds maximum allowed size.', 413);
        }
        $decoded = json_decode($raw, true);
        if (!is_array($decoded)) {
            return [];
        }
        return $decoded;
    }

    public static function extractBearerToken(): ?string
    {
        $header = $_SERVER['HTTP_AUTHORIZATION']
            ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION']
            ?? '';
        if ($header === '' && function_exists('apache_request_headers')) {
            $headers = apache_request_headers();
            if (is_array($headers)) {
                foreach ($headers as $k => $v) {
                    if (strcasecmp((string)$k, 'Authorization') === 0) {
                        $header = (string)$v;
                        break;
                    }
                }
            }
        }
        if (!str_starts_with($header, 'Bearer ')) {
            return null;
        }
        $token = trim(substr($header, 7));
        return $token !== '' ? $token : null;
    }

    public static function isoNow(): string
    {
        $dt = new \DateTimeImmutable('now', new \DateTimeZone('UTC'));
        return substr($dt->format('Y-m-d\TH:i:s.u'), 0, 23) . 'Z';
    }

    public static function nowMs(): int
    {
        return (int)floor(microtime(true) * 1000);
    }

    public static function parseIsoToMs(?string $iso): ?int
    {
        if ($iso === null || trim($iso) === '') {
            return null;
        }
        $ts = strtotime(trim($iso));
        if ($ts === false) {
            return null;
        }
        // Preserve millisecond precision if present in ISO string
        if (preg_match('/\.(\d{1,3})Z$/i', trim($iso), $m)) {
            $ms = (int)str_pad($m[1], 3, '0', STR_PAD_RIGHT);
            return ($ts * 1000) + $ms;
        }
        return $ts * 1000;
    }

    public static function msToIso(int $ms): string
    {
        $sec = (int)floor($ms / 1000);
        $rem = $ms % 1000;
        if ($rem < 0) {
            $rem += 1000;
            $sec--;
        }
        return gmdate('Y-m-d\TH:i:s', $sec) . '.' . str_pad((string)$rem, 3, '0', STR_PAD_LEFT) . 'Z';
    }

    public static function normalizeEmail(string $email): string
    {
        return strtolower(trim($email));
    }

    public static function isValidEmail(string $email): bool
    {
        $norm = self::normalizeEmail($email);
        if (strlen($norm) < 5 || strlen($norm) > 254) {
            return false;
        }
        return (bool)preg_match('/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/', $norm);
    }

    public static function maskEmail(string $email): string
    {
        $parts = explode('@', self::normalizeEmail($email));
        if (count($parts) !== 2) {
            return '***';
        }
        [$local, $domain] = $parts;
        $visible = substr($local, 0, min(2, strlen($local)));
        $stars = str_repeat('*', max(2, strlen($local) - strlen($visible)));
        return $visible . $stars . '@' . $domain;
    }

    public static function csvCell(string|int|float|null $val): string
    {
        $str = (string)($val ?? '');
        if (preg_match('/[",\n\r]/', $str)) {
            return '"' . str_replace('"', '""', $str) . '"';
        }
        return $str;
    }

    public static function validateSafeHttpUrl(?string $raw): ?string
    {
        $trimmed = trim((string)($raw ?? ''));
        if ($trimmed === '') {
            return null;
        }
        $parts = parse_url($trimmed);
        if (!is_array($parts) || empty($parts['scheme']) || empty($parts['host'])) {
            return null;
        }
        $scheme = strtolower((string)$parts['scheme']);
        if ($scheme !== 'http' && $scheme !== 'https') {
            return null;
        }
        return $trimmed;
    }

    public static function sanitizeHexColor(?string $raw, string $fallback): string
    {
        $val = trim((string)($raw ?? ''));
        return preg_match('/^#[0-9a-fA-F]{6}$/', $val) ? strtoupper($val) : $fallback;
    }

    public static function normalizeImageMime(string $rawMime, bool $allowSvg = false): ?string
    {
        $norm = strtolower(trim(explode(';', $rawMime)[0] ?? ''));
        if ($norm === 'image/jpg') {
            return 'image/jpeg';
        }
        if ($norm === 'image/png' || $norm === 'image/jpeg' || $norm === 'image/webp') {
            return $norm;
        }
        if ($allowSvg && $norm === 'image/svg+xml') {
            return 'image/svg+xml';
        }
        return null;
    }

    public static function validateRasterMagicBytes(string $mimeType, string $bytes): bool
    {
        $len = strlen($bytes);
        if ($len < 12) {
            return false;
        }
        if ($mimeType === 'image/png') {
            return substr($bytes, 0, 8) === "\x89PNG\r\n\x1a\n";
        }
        if ($mimeType === 'image/jpeg') {
            return ord($bytes[0]) === 0xff && ord($bytes[1]) === 0xd8 && ord($bytes[2]) === 0xff;
        }
        if ($mimeType === 'image/webp') {
            return substr($bytes, 0, 4) === 'RIFF' && substr($bytes, 8, 4) === 'WEBP';
        }
        return false;
    }

    public static function sanitizeSvg(string $raw): string
    {
        $trimmed = trim($raw);
        if ($trimmed === '' || !preg_match('/<svg[\s>]/i', $trimmed)) {
            throw new \RuntimeException('Invalid SVG logo file.');
        }
        $sanitized = preg_replace('/<script[\s\S]*?>[\s\S]*?<\/script>/i', '', $trimmed) ?? '';
        $sanitized = preg_replace('/<script\b[^>]*\/>/i', '', $sanitized) ?? '';
        $sanitized = preg_replace('/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/i', '', $sanitized) ?? '';
        $sanitized = preg_replace('/\son[a-z]+\s*=\s*(?:"[^"]*"|\'[^\']*\'|[^\s>]+)/i', '', $sanitized) ?? '';
        $sanitized = preg_replace(
            '/(?:href|xlink:href)\s*=\s*(?:"\s*(?:javascript|vbscript):[^"]*"|\'\s*(?:javascript|vbscript):[^\']*\')/i',
            '',
            $sanitized
        ) ?? '';

        if (!preg_match('/<svg[\s>]/i', $sanitized)) {
            throw new \RuntimeException('SVG content could not be sanitized safely.');
        }
        return $sanitized;
    }

    public static function extFromImageMime(string $mime): string
    {
        return match ($mime) {
            'image/png' => 'png',
            'image/webp' => 'webp',
            'image/svg+xml' => 'svg',
            default => 'jpg',
        };
    }

    public static function ensureStorageSubdir(string $subdir): string
    {
        $clean = trim(str_replace(['..', '\\'], ['', '/'], $subdir), '/');
        $base = Config::storageDir() . '/uploads';
        $full = $clean !== '' ? ($base . '/' . $clean) : $base;
        if (!is_dir($full)) {
            @mkdir($full, 0755, true);
        }
        return $full;
    }

    public static function resolveUploadPath(string $relPath): ?string
    {
        $clean = ltrim(str_replace('\\', '/', $relPath), '/');
        if ($clean === '' || str_contains($clean, '..')) {
            return null;
        }
        $base = realpath(Config::storageDir() . '/uploads');
        if ($base === false) {
            return null;
        }
        $candidate = $base . '/' . $clean;
        $resolved = realpath($candidate);
        if ($resolved === false) {
            return null;
        }
        if (!str_starts_with($resolved, $base . DIRECTORY_SEPARATOR)) {
            return null;
        }
        return $resolved;
    }

    public static function writeUploadFile(string $subdir, string $filename, string $bytes): string
    {
        $safeSub = trim(str_replace(['..', '\\'], ['', '/'], $subdir), '/');
        $safeFile = basename($filename);
        $dir = self::ensureStorageSubdir($safeSub);
        $target = $dir . '/' . $safeFile;
        if (file_put_contents($target, $bytes, LOCK_EX) === false) {
            throw new \RuntimeException('Unable to write uploaded file to persistent storage.');
        }
        return ($safeSub !== '' ? $safeSub . '/' : '') . $safeFile;
    }

    public static function deleteUploadFile(?string $relPath): void
    {
        if (!$relPath) {
            return;
        }
        $abs = self::resolveUploadPath($relPath);
        if ($abs !== null && is_file($abs)) {
            @unlink($abs);
        }
    }

    public static function signDownloadToken(string $submissionId): string
    {
        $expiresAt = self::nowMs() + (30 * 60 * 1000);
        $sig = self::hmacRaw('sub_dl:' . $submissionId . ':' . $expiresAt);
        return $expiresAt . '.' . $sig;
    }

    public static function verifyDownloadToken(string $submissionId, ?string $token): bool
    {
        if (!$token) {
            return false;
        }
        $dot = strpos($token, '.');
        if ($dot === false || $dot <= 0) {
            return false;
        }
        $expStr = substr($token, 0, $dot);
        $sig = substr($token, $dot + 1);
        if (!ctype_digit($expStr) || strlen($sig) !== 64) {
            return false;
        }
        $expiresAt = (int)$expStr;
        if (self::nowMs() > $expiresAt) {
            return false;
        }
        $expected = self::hmacRaw('sub_dl:' . $submissionId . ':' . $expiresAt);
        return hash_equals($expected, strtolower($sig));
    }

    public static function matchesCompetitionMagicBytes(string $ext, string $bytes): bool
    {
        $len = strlen($bytes);
        if ($len < 4) {
            return false;
        }
        return match ($ext) {
            'pdf' => substr($bytes, 0, 5) === '%PDF-',
            'png' => substr($bytes, 0, 4) === "\x89PNG",
            'jpg' => ord($bytes[0]) === 0xff && ord($bytes[1]) === 0xd8 && ord($bytes[2]) === 0xff,
            'webp' => $len >= 12 && substr($bytes, 0, 4) === 'RIFF' && substr($bytes, 8, 4) === 'WEBP',
            'zip', 'pptx', 'docx' => ord($bytes[0]) === 0x50 && ord($bytes[1]) === 0x4b &&
                ((ord($bytes[2]) === 0x03 && ord($bytes[3]) === 0x04) || (ord($bytes[2]) === 0x05 && ord($bytes[3]) === 0x06)),
            'mp4', 'mov' => $len >= 8 && substr($bytes, 4, 4) === 'ftyp',
            'webm' => ord($bytes[0]) === 0x1a && ord($bytes[1]) === 0x45 && ord($bytes[2]) === 0xdf && ord($bytes[3]) === 0xa3,
            default => false,
        };
    }
}
