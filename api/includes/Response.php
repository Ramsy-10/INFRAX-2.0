<?php
declare(strict_types=1);

namespace InfraX;

final class Response
{
    public static function applyCorsHeaders(): void
    {
        $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
        if ($origin === '') {
            return;
        }

        $allowedRaw = Config::str(
            'ALLOWED_ORIGINS',
            'https://infrax.kegallebandaranayakans.lk,https://www.infrax.kegallebandaranayakans.lk'
        );
        $allowed = array_values(array_filter(array_map('trim', explode(',', $allowedRaw))));

        $hostOrigin = '';
        if (!empty($_SERVER['HTTP_HOST'])) {
            $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
            $hostOrigin = $scheme . '://' . $_SERVER['HTTP_HOST'];
        }

        $isLocalDev = (bool)preg_match('#^https?://(localhost|127\.0\.0\.1)(:\d+)?$#i', $origin);

        if (in_array($origin, $allowed, true) || ($hostOrigin !== '' && $origin === $hostOrigin) || $isLocalDev) {
            header('Access-Control-Allow-Origin: ' . $origin);
            header('Vary: Origin');
            header('Access-Control-Allow-Credentials: true');
            header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
            header('Access-Control-Allow-Headers: Content-Type, Authorization');
            header('Access-Control-Max-Age: 86400');
        }
    }

    public static function noStoreHeaders(): void
    {
        header('Cache-Control: no-store, no-cache, must-revalidate');
        header('Pragma: no-cache');
    }

    public static function json(mixed $data, int $status = 200): never
    {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        header('X-Content-Type-Options: nosniff');
        echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    public static function error(string $message, int $status = 400, array $extra = []): never
    {
        self::json(array_merge(['error' => $message], $extra), $status);
    }

    public static function binary(
        string $bytes,
        string $mimeType,
        int $status = 200,
        bool $immutableCache = false,
        bool $isSvg = false
    ): never {
        http_response_code($status);
        header('Content-Type: ' . $mimeType);
        header('X-Content-Type-Options: nosniff');
        header('Cross-Origin-Resource-Policy: same-origin');
        if ($isSvg || $mimeType === 'image/svg+xml') {
            header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'");
        }
        if ($immutableCache) {
            header('Cache-Control: public, max-age=86400, immutable');
        } else {
            header('Cache-Control: public, max-age=300');
        }
        header('Content-Length: ' . strlen($bytes));
        echo $bytes;
        exit;
    }

    public static function downloadFile(string $filePath, string $downloadName, string $mimeType): never
    {
        if (!is_file($filePath) || !is_readable($filePath)) {
            self::error('File not found.', 404);
        }
        $safeName = preg_replace('/["\\\\\r\n;]/', '_', $downloadName) ?: 'download';
        $safeName = substr($safeName, 0, 140);
        http_response_code(200);
        header('Content-Type: ' . $mimeType);
        header('X-Content-Type-Options: nosniff');
        header('Content-Disposition: attachment; filename="' . $safeName . '"');
        header('Content-Length: ' . (string)filesize($filePath));
        readfile($filePath);
        exit;
    }

    public static function csv(string $csvContent, string $filename): never
    {
        $safeName = preg_replace('/["\\\\\r\n;]/', '_', $filename) ?: 'export.csv';
        http_response_code(200);
        header('Content-Type: text/csv; charset=utf-8');
        header('X-Content-Type-Options: nosniff');
        header('Content-Disposition: attachment; filename="' . $safeName . '"');
        echo $csvContent;
        exit;
    }

    public static function text(string $body, int $status = 200): never
    {
        http_response_code($status);
        header('Content-Type: text/plain; charset=utf-8');
        header('X-Content-Type-Options: nosniff');
        echo $body;
        exit;
    }
}
