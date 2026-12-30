<?php
declare(strict_types=1);

namespace InfraX;

final class Config
{
    /** @var array<string, mixed>|null */
    private static ?array $cache = null;

    /** @return array<string, mixed> */
    public static function all(): array
    {
        if (self::$cache !== null) {
            return self::$cache;
        }

        $apiDir = dirname(__DIR__);
        $webRoot = dirname($apiDir);

        $candidates = [
            dirname($webRoot) . '/infrax-private/config.php',
            dirname($webRoot, 2) . '/infrax-private/config.php',
            $webRoot . '/infrax-private/config.php',
            $apiDir . '/config/config.php',
        ];

        $loaded = [];
        foreach ($candidates as $path) {
            if (is_file($path) && is_readable($path)) {
                $res = require $path;
                if (is_array($res)) {
                    $loaded = $res;
                    break;
                }
            }
        }

        // Load firebase-applet-config.json if present for projectId / firestoreDatabaseId
        $fbCandidates = [
            dirname($webRoot) . '/infrax-private/firebase-applet-config.json',
            $webRoot . '/firebase-applet-config.json',
            $apiDir . '/config/firebase-applet-config.json',
        ];
        foreach ($fbCandidates as $fbPath) {
            if (is_file($fbPath) && is_readable($fbPath)) {
                $raw = file_get_contents($fbPath);
                if (is_string($raw)) {
                    $decoded = json_decode($raw, true);
                    if (is_array($decoded)) {
                        if (empty($loaded['FIREBASE_PROJECT_ID']) && !empty($decoded['projectId'])) {
                            $loaded['FIREBASE_PROJECT_ID'] = (string)$decoded['projectId'];
                        }
                        if (empty($loaded['FIRESTORE_DATABASE_ID']) && !empty($decoded['firestoreDatabaseId'])) {
                            $loaded['FIRESTORE_DATABASE_ID'] = (string)$decoded['firestoreDatabaseId'];
                        }
                        break;
                    }
                }
            }
        }

        self::$cache = $loaded;
        return self::$cache;
    }

    public static function get(string $key, mixed $default = null): mixed
    {
        $all = self::all();
        if (array_key_exists($key, $all) && $all[$key] !== '' && $all[$key] !== null) {
            return $all[$key];
        }
        $env = getenv($key);
        if ($env !== false && $env !== '') {
            return $env;
        }
        return $default;
    }

    public static function str(string $key, string $default = ''): string
    {
        $val = self::get($key, $default);
        return is_scalar($val) ? trim((string)$val) : $default;
    }

    public static function int(string $key, int $default = 0): int
    {
        $val = self::get($key, $default);
        return is_numeric($val) ? (int)$val : $default;
    }

    public static function bool(string $key, bool $default = false): bool
    {
        $val = self::get($key, $default);
        if (is_bool($val)) {
            return $val;
        }
        if (is_int($val)) {
            return $val !== 0;
        }
        if (is_string($val)) {
            $lower = strtolower(trim($val));
            if ($lower === 'true' || $lower === '1' || $lower === 'yes') {
                return true;
            }
            if ($lower === 'false' || $lower === '0' || $lower === 'no') {
                return false;
            }
        }
        return $default;
    }

    public static function webRoot(): string
    {
        return dirname(__DIR__, 2);
    }

    public static function storageDir(): string
    {
        $configured = self::str('STORAGE_DIR');
        if ($configured !== '') {
            return rtrim($configured, '/\\');
        }
        $outside = dirname(self::webRoot()) . '/infrax-private/storage';
        if (is_dir($outside)) {
            return $outside;
        }
        return self::webRoot() . '/storage';
    }
}
