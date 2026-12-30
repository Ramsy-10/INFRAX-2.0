<?php
declare(strict_types=1);

namespace InfraX\Modules;

use InfraX\Database;
use InfraX\FirebaseAuth;
use InfraX\Response;
use InfraX\Security;

final class DocumentModule
{
    private const MAX_BYTES = 10485760; // 10 MB for PDF

    /** @return array<string, mixed> */
    private static function mapRow(array $r): array
    {
        $size = (int)($r['file_size'] ?? 0);
        $chunks = max(1, (int)($r['chunk_count'] ?? 1));
        $scope = (($r['scope'] ?? '') === 'general') ? 'general' : 'competition';
        $compId = $scope === 'general' ? '' : (string)($r['competition_id'] ?? '');
        $fname = (string)($r['filename'] ?? 'document.pdf');
        $mime = (string)($r['mime_type'] ?? 'application/pdf');
        if ($mime === '') {
            $mime = 'application/pdf';
        }
        $createdAt = (string)($r['created_at'] ?? '');
        $updatedAt = (string)($r['updated_at'] ?? '');
        if ($updatedAt === '') {
            $updatedAt = $createdAt;
        }

        return [
            'id' => (string)$r['id'],
            'title' => (string)($r['title'] ?? ''),
            'description' => (string)($r['description'] ?? ''),
            'scope' => $scope,
            'competitionId' => $compId,
            'fileName' => $fname,
            'filename' => $fname,
            'fileSize' => $size,
            'sizeBytes' => $size,
            'mimeType' => $mime,
            'chunkCount' => $chunks,
            'uploadedBy' => (string)($r['uploaded_by'] ?? ''),
            'createdAt' => $createdAt,
            'updatedAt' => $updatedAt,
        ];
    }

    /** @return list<array<string, mixed>> */
    private static function listDocuments(\PDO $pdo): array
    {
        $rows = $pdo->query(
            'SELECT `id`, `title`, `description`, `scope`, `competition_id`, `filename`, `mime_type`, `file_size`, `chunk_count`, `uploaded_by`, `created_at`, `updated_at`
             FROM `documents`
             ORDER BY `created_at` DESC'
        )->fetchAll();
        return array_map([self::class, 'mapRow'], $rows);
    }

    public static function handle(string $method, string $path): bool
    {
        // Public list documents
        if ($path === '/documents' && $method === 'GET') {
            Response::noStoreHeaders();
            $pdo = Database::pdo();
            Response::json(['documents' => self::listDocuments($pdo)]);
        }

        // Public / download document
        if (preg_match('#^/documents/([^/]+)/download$#', $path, $m) && $method === 'GET') {
            $id = rawurldecode($m[1]);
            $pdo = Database::pdo();
            $stmt = $pdo->prepare('SELECT `id`, `title`, `filename`, `mime_type`, `storage_path`, `data` FROM `documents` WHERE `id` = ?');
            $stmt->execute([$id]);
            $doc = $stmt->fetch();
            if (!$doc) {
                Response::error('Guideline document not found.', 404);
            }

            $bytes = '';
            if (!empty($doc['storage_path'])) {
                $abs = Security::resolveUploadPath((string)$doc['storage_path']);
                if ($abs !== null && is_file($abs)) {
                    $read = file_get_contents($abs);
                    if (is_string($read)) {
                        $bytes = $read;
                    }
                }
            }
            if ($bytes === '' && !empty($doc['data'])) {
                $bytes = (string)$doc['data'];
            }
            if ($bytes === '') {
                Response::error('Document file data not found.', 404);
            }

            $mime = (string)($doc['mime_type'] ?: 'application/pdf');
            $filename = (string)($doc['filename'] ?: ('InfraX_Guidelines_' . $id . '.pdf'));

            header('Content-Type: ' . $mime);
            header('Content-Disposition: inline; filename="' . basename($filename) . '"');
            header('Content-Length: ' . strlen($bytes));
            Response::noStoreHeaders();
            echo $bytes;
            exit;
        }

        // Admin documents list
        if ($path === '/admin/documents' && $method === 'GET') {
            FirebaseAuth::requireAdmin();
            Response::noStoreHeaders();
            $pdo = Database::pdo();
            Response::json(['documents' => self::listDocuments($pdo)]);
        }

        // Admin upload / replace document
        if ($path === '/admin/documents' && $method === 'POST') {
            $admin = FirebaseAuth::requireAdmin();
            $uid = substr((string)($admin['uid'] ?? ''), 0, 128);
            try {
                $body = Security::readJsonBody();
                $rawId = trim((string)($body['id'] ?? ''));
                $id = $rawId !== '' ? $rawId : ('doc_' . substr(str_replace('-', '', Security::uuidV4()), 0, 12));
                if (!preg_match('/^[a-zA-Z0-9_-]{1,128}$/', $id)) {
                    throw new \RuntimeException('Invalid document ID format.');
                }

                $title = substr(trim((string)($body['title'] ?? '')), 0, 191);
                $description = substr(trim((string)($body['description'] ?? '')), 0, 2000);
                $scope = (($body['scope'] ?? 'competition') === 'general') ? 'general' : 'competition';
                $competitionId = $scope === 'general' ? '' : substr(trim((string)($body['competitionId'] ?? '')), 0, 128);
                $filenameRaw = trim((string)($body['fileName'] ?? $body['filename'] ?? 'document.pdf'));
                $filename = substr(basename($filenameRaw) ?: 'document.pdf', 0, 255);
                $chunkCount = max(1, (int)($body['chunkCount'] ?? 1));
                $dataBase64 = $body['dataBase64'] ?? null;

                if ($title === '' || !is_string($dataBase64) || trim($dataBase64) === '') {
                    throw new \RuntimeException('Document title and PDF file data are required.');
                }

                $cleanB64 = preg_replace('/^data:[^;]+;base64,/i', '', trim($dataBase64)) ?? '';
                $bytes = base64_decode($cleanB64, true);
                if ($bytes === false || strlen($bytes) === 0) {
                    throw new \RuntimeException('Uploaded document file is empty.');
                }
                if (strlen($bytes) > self::MAX_BYTES) {
                    throw new \RuntimeException('Document file exceeds 10 MB limit.');
                }

                $relPath = Security::writeUploadFile('documents', $id . '.pdf', $bytes);
                $now = Security::isoNow();

                $pdo = Database::pdo();
                $stmt = $pdo->prepare(
                    'INSERT INTO `documents` (
                        `id`, `title`, `description`, `scope`, `competition_id`,
                        `filename`, `mime_type`, `file_size`, `chunk_count`,
                        `storage_path`, `data`, `uploaded_by`, `created_at`, `updated_at`
                     ) VALUES (?, ?, ?, ?, ?, ?, "application/pdf", ?, ?, ?, ?, ?, ?, ?)
                     ON DUPLICATE KEY UPDATE
                        `title` = VALUES(`title`),
                        `description` = VALUES(`description`),
                        `scope` = VALUES(`scope`),
                        `competition_id` = VALUES(`competition_id`),
                        `filename` = VALUES(`filename`),
                        `file_size` = VALUES(`file_size`),
                        `chunk_count` = VALUES(`chunk_count`),
                        `storage_path` = VALUES(`storage_path`),
                        `data` = VALUES(`data`),
                        `uploaded_by` = VALUES(`uploaded_by`),
                        `updated_at` = VALUES(`updated_at`)'
                );
                $stmt->execute([
                    $id,
                    $title,
                    $description,
                    $scope,
                    $competitionId,
                    $filename,
                    strlen($bytes),
                    $chunkCount,
                    $relPath,
                    $bytes,
                    $uid,
                    $now,
                    $now,
                ]);

                $fetch = $pdo->prepare(
                    'SELECT `id`, `title`, `description`, `scope`, `competition_id`, `filename`, `mime_type`, `file_size`, `chunk_count`, `uploaded_by`, `created_at`, `updated_at`
                     FROM `documents` WHERE `id` = ?'
                );
                $fetch->execute([$id]);
                $saved = $fetch->fetch();

                Response::json([
                    'ok' => true,
                    'document' => is_array($saved) ? self::mapRow($saved) : null,
                    'documents' => self::listDocuments($pdo),
                ], 201);
            } catch (\Throwable $e) {
                Response::error($e->getMessage() ?: 'Unable to store document.', 400);
            }
        }

        // Admin update document metadata / delete document
        if (preg_match('#^/admin/documents/([^/]+)$#', $path, $m)) {
            $id = rawurldecode($m[1]);
            $pdo = Database::pdo();

            if ($method === 'PATCH' || $method === 'PUT') {
                $admin = FirebaseAuth::requireAdmin();
                $uid = substr((string)($admin['uid'] ?? ''), 0, 128);
                try {
                    $sel = $pdo->prepare('SELECT * FROM `documents` WHERE `id` = ?');
                    $sel->execute([$id]);
                    $existing = $sel->fetch();
                    if (!$existing) {
                        Response::error('Document not found.', 404);
                    }

                    $body = Security::readJsonBody();
                    $title = array_key_exists('title', $body)
                        ? substr(trim((string)$body['title']), 0, 191)
                        : (string)$existing['title'];
                    if ($title === '') {
                        throw new \RuntimeException('Document title is required.');
                    }
                    $description = array_key_exists('description', $body)
                        ? substr(trim((string)$body['description']), 0, 2000)
                        : (string)($existing['description'] ?? '');
                    $scope = array_key_exists('scope', $body)
                        ? (($body['scope'] === 'general') ? 'general' : 'competition')
                        : ((($existing['scope'] ?? '') === 'general') ? 'general' : 'competition');
                    $competitionId = $scope === 'general'
                        ? ''
                        : (array_key_exists('competitionId', $body)
                            ? substr(trim((string)$body['competitionId']), 0, 128)
                            : (string)($existing['competition_id'] ?? ''));

                    $now = Security::isoNow();
                    $upd = $pdo->prepare(
                        'UPDATE `documents`
                         SET `title` = ?, `description` = ?, `scope` = ?, `competition_id` = ?, `uploaded_by` = ?, `updated_at` = ?
                         WHERE `id` = ?'
                    );
                    $upd->execute([$title, $description, $scope, $competitionId, $uid, $now, $id]);

                    $fetch = $pdo->prepare(
                        'SELECT `id`, `title`, `description`, `scope`, `competition_id`, `filename`, `mime_type`, `file_size`, `chunk_count`, `uploaded_by`, `created_at`, `updated_at`
                         FROM `documents` WHERE `id` = ?'
                    );
                    $fetch->execute([$id]);
                    $updatedRow = $fetch->fetch();

                    Response::json([
                        'ok' => true,
                        'document' => is_array($updatedRow) ? self::mapRow($updatedRow) : null,
                        'documents' => self::listDocuments($pdo),
                    ]);
                } catch (\Throwable $e) {
                    Response::error($e->getMessage() ?: 'Unable to update document metadata.', 400);
                }
            }

            if ($method === 'DELETE') {
                FirebaseAuth::requireAdmin();
                $sel = $pdo->prepare('SELECT `storage_path` FROM `documents` WHERE `id` = ?');
                $sel->execute([$id]);
                $row = $sel->fetch();
                if ($row && !empty($row['storage_path'])) {
                    Security::deleteUploadFile((string)$row['storage_path']);
                }
                $del = $pdo->prepare('DELETE FROM `documents` WHERE `id` = ?');
                $del->execute([$id]);
                Response::json(['ok' => true, 'documents' => self::listDocuments($pdo)]);
            }
        }

        return false;
    }
}
