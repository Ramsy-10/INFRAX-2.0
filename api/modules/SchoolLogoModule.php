<?php
declare(strict_types=1);

namespace InfraX\Modules;

use InfraX\Database;
use InfraX\FirebaseAuth;
use InfraX\Response;
use InfraX\Security;

final class SchoolLogoModule
{
    private const MAX_BYTES = 2097152; // 2 MB

    public static function isValidSchoolId(string $id): bool
    {
        return (bool)preg_match('/^[a-zA-Z0-9_-]{1,128}$/', $id);
    }

    public static function getHostSchoolLogoUrl(): ?string
    {
        $pdo = Database::pdo();
        $row = $pdo->query(
            "SELECT `school_id`, `updated_at`
             FROM `school_logos`
             WHERE `school_id` = 'bandaranayaka-maha-vidyalaya'
                OR `school_id` LIKE 'bandaranayaka-maha-vidyalaya-%'
             ORDER BY `updated_at` DESC
             LIMIT 1"
        )->fetch();
        if (!$row) {
            return null;
        }
        $version = rawurlencode((string)($row['updated_at'] ?: '1'));
        return '/api/schools/' . rawurlencode((string)$row['school_id']) . '/logo?v=' . $version;
    }

    public static function handle(string $method, string $path): bool
    {
        if (preg_match('#^/schools/([^/]+)/logo$#', $path, $m) && $method === 'GET') {
            $id = rawurldecode($m[1]);
            if (!self::isValidSchoolId($id)) {
                Response::error('Invalid school ID.', 400);
            }

            $pdo = Database::pdo();
            $stmt = $pdo->prepare('SELECT `school_id`, `mime_type`, `storage_path`, `data` FROM `school_logos` WHERE `school_id` = ?');
            $stmt->execute([$id]);
            $row = $stmt->fetch();
            if (!$row) {
                Response::error('School logo not found.', 404);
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
                Response::error('School logo not found.', 404);
            }

            $immutable = isset($_GET['v']) || isset($_GET['t']);
            $mime = (string)$row['mime_type'];
            Response::binary($bytes, $mime, 200, $immutable, $mime === 'image/svg+xml');
        }

        if (preg_match('#^/admin/schools/([^/]+)/logo$#', $path, $m)) {
            $id = rawurldecode($m[1]);
            if ($method === 'POST') {
                FirebaseAuth::requireAdmin();
                if (!self::isValidSchoolId($id)) {
                    Response::error('Invalid school ID.', 400);
                }

                $body = Security::readJsonBody();
                $dataBase64 = $body['dataBase64'] ?? null;
                $mimeRaw = $body['mimeType'] ?? null;
                if (!is_string($dataBase64) || !is_string($mimeRaw) || trim($dataBase64) === '') {
                    Response::error('Logo image data and mimeType are required.', 400);
                }

                $normMime = Security::normalizeImageMime($mimeRaw, true);
                if ($normMime === null) {
                    Response::error('Unsupported logo format. Please upload PNG, JPG, WebP, or SVG.', 400);
                }

                $cleanB64 = preg_replace('/^data:[^;]+;base64,/i', '', trim($dataBase64)) ?? '';
                $bytes = base64_decode($cleanB64, true);
                if ($bytes === false || strlen($bytes) === 0) {
                    Response::error('Uploaded logo image is empty.', 400);
                }
                if (strlen($bytes) > self::MAX_BYTES) {
                    Response::error('Processed logo exceeds 2 MB limit. Please choose a smaller image.', 400);
                }

                try {
                    if ($normMime === 'image/svg+xml') {
                        $bytes = Security::sanitizeSvg($bytes);
                    } elseif (!Security::validateRasterMagicBytes($normMime, $bytes)) {
                        Response::error('Uploaded file bytes do not match the declared image format.', 400);
                    }

                    $ext = Security::extFromImageMime($normMime);
                    $relPath = Security::writeUploadFile('school_logos', $id . '.' . $ext, $bytes);
                    $now = Security::isoNow();

                    $pdo = Database::pdo();
                    $stmt = $pdo->prepare(
                        'INSERT INTO `school_logos` (`school_id`, `mime_type`, `storage_path`, `data`, `updated_at`)
                         VALUES (?, ?, ?, ?, ?)
                         ON DUPLICATE KEY UPDATE
                            `mime_type` = VALUES(`mime_type`),
                            `storage_path` = VALUES(`storage_path`),
                            `data` = VALUES(`data`),
                            `updated_at` = VALUES(`updated_at`)'
                    );
                    $stmt->execute([$id, $normMime, $relPath, $bytes, $now]);

                    $logoUrl = '/api/schools/' . rawurlencode($id) . '/logo?v=' . Security::nowMs();
                    $pdo->prepare('UPDATE `schools` SET `logo_url` = ?, `updated_at` = ? WHERE `id` = ?')
                        ->execute([$logoUrl, $now, $id]);

                    Response::json(['ok' => true, 'logoUrl' => $logoUrl]);
                } catch (\Throwable $e) {
                    Response::error($e->getMessage() ?: 'Unable to upload school logo.', 400);
                }
            }

            if ($method === 'DELETE') {
                FirebaseAuth::requireAdmin();
                if (!self::isValidSchoolId($id)) {
                    Response::error('Invalid school ID.', 400);
                }
                $pdo = Database::pdo();
                $sel = $pdo->prepare('SELECT `storage_path` FROM `school_logos` WHERE `school_id` = ?');
                $sel->execute([$id]);
                $row = $sel->fetch();
                if ($row && !empty($row['storage_path'])) {
                    Security::deleteUploadFile((string)$row['storage_path']);
                }
                $del = $pdo->prepare('DELETE FROM `school_logos` WHERE `school_id` = ?');
                $del->execute([$id]);
                $pdo->prepare("UPDATE `schools` SET `logo_url` = '', `updated_at` = ? WHERE `id` = ?")
                    ->execute([Security::isoNow(), $id]);
                Response::json(['ok' => true]);
            }
        }

        return false;
    }
}
