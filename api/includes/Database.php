<?php
declare(strict_types=1);

namespace InfraX;

use PDO;
use PDOException;
use RuntimeException;

final class Database
{
    private static ?PDO $pdo = null;
    private static ?string $serverSecret = null;

    public static function pdo(): PDO
    {
        if (self::$pdo !== null) {
            return self::$pdo;
        }

        $host = Config::str('DB_HOST', '127.0.0.1');
        $port = Config::int('DB_PORT', 3306);
        $name = Config::str('DB_NAME', '');
        $user = Config::str('DB_USER', '');
        $pass = (string)Config::get('DB_PASS', '');
        $charset = Config::str('DB_CHARSET', 'utf8mb4');

        if ($name === '' || $user === '') {
            throw new RuntimeException('Database configuration is incomplete.');
        }

        $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=%s', $host, $port, $name, $charset);

        try {
            self::$pdo = new PDO($dsn, $user, $pass, [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false,
                PDO::MYSQL_ATTR_INIT_COMMAND => "SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci",
            ]);
        } catch (PDOException $e) {
            error_log('InfraX PDO connection failed: ' . $e->getMessage());
            throw new RuntimeException('Database service is temporarily unavailable.');
        }

        return self::$pdo;
    }

    /**
     * Retrieves or generates a persistent HMAC signing secret stored in `server_meta`
     * unless overridden in private config.
     */
    public static function getServerSecret(): string
    {
        if (self::$serverSecret !== null) {
            return self::$serverSecret;
        }

        $cfgSecret = Config::str('VOTING_SESSION_SECRET');
        if ($cfgSecret !== '' && strlen($cfgSecret) >= 16 && !str_starts_with($cfgSecret, 'CHANGE_ME_')) {
            self::$serverSecret = $cfgSecret;
            return self::$serverSecret;
        }

        $pdo = self::pdo();
        $stmt = $pdo->prepare('SELECT `value` FROM `server_meta` WHERE `key` = ? LIMIT 1');
        $stmt->execute(['session_secret']);
        $row = $stmt->fetch();
        if ($row && !empty($row['value'])) {
            self::$serverSecret = (string)$row['value'];
            return self::$serverSecret;
        }

        $generated = bin2hex(random_bytes(32));
        $ins = $pdo->prepare(
            'INSERT INTO `server_meta` (`key`, `value`) VALUES (?, ?) ON DUPLICATE KEY UPDATE `value` = `value`'
        );
        $ins->execute(['session_secret', $generated]);

        $stmt->execute(['session_secret']);
        $recheck = $stmt->fetch();
        self::$serverSecret = ($recheck && !empty($recheck['value'])) ? (string)$recheck['value'] : $generated;
        return self::$serverSecret;
    }

    /**
     * Persistent MySQL sliding-window IP/bucket rate limiter replacing Node in-memory Maps.
     */
    public static function isRateLimited(string $bucketKey, int $maxHits, int $windowMs): bool
    {
        $pdo = self::pdo();
        $nowMs = (int)floor(microtime(true) * 1000);
        $cutoffMs = $nowMs - $windowMs;

        try {
            // Opportunistic old-entry cleanup (~5% of requests)
            if (random_int(1, 20) === 1) {
                $clean = $pdo->prepare('DELETE FROM `rate_limits` WHERE `hit_at_ms` < ?');
                $clean->execute([$nowMs - 3600000]);
            }

            $cntStmt = $pdo->prepare(
                'SELECT COUNT(*) AS cnt FROM `rate_limits` WHERE `bucket_key` = ? AND `hit_at_ms` >= ?'
            );
            $cntStmt->execute([substr($bucketKey, 0, 191), $cutoffMs]);
            $count = (int)($cntStmt->fetch()['cnt'] ?? 0);

            if ($count >= $maxHits) {
                return true;
            }

            $ins = $pdo->prepare('INSERT INTO `rate_limits` (`bucket_key`, `hit_at_ms`) VALUES (?, ?)');
            $ins->execute([substr($bucketKey, 0, 191), $nowMs]);
            return false;
        } catch (\Throwable $e) {
            error_log('Rate limit check error: ' . $e->getMessage());
            return false;
        }
    }
}
