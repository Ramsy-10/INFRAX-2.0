<?php
declare(strict_types=1);

namespace InfraX;

use RuntimeException;

final class FirebaseAuth
{
    private const CERT_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

    public static function projectId(): string
    {
        return Config::str('FIREBASE_PROJECT_ID', 'silent-analogy-2bvhw');
    }

    public static function databaseId(): string
    {
        return Config::str(
            'FIRESTORE_DATABASE_ID',
            'ai-studio-infraxbandaranay-83a328f0-f1c3-4883-a201-85cbda5cac8b'
        );
    }

    public static function adminEmail(): string
    {
        return strtolower(Config::str('ADMIN_EMAIL', 'wijnelum@gmail.com'));
    }

    private static function base64UrlDecode(string $input): string
    {
        $remainder = strlen($input) % 4;
        if ($remainder > 0) {
            $input .= str_repeat('=', 4 - $remainder);
        }
        $decoded = base64_decode(strtr($input, '-_', '+/'), true);
        if ($decoded === false) {
            throw new RuntimeException('Invalid token encoding.');
        }
        return $decoded;
    }

    /** @return array{status: int, headers: array<string, string>, body: string} */
    public static function httpRequest(
        string $method,
        string $url,
        array $headers = [],
        ?string $body = null,
        int $timeoutSeconds = 12
    ): array {
        if (!function_exists('curl_init')) {
            throw new RuntimeException('PHP cURL extension is required.');
        }
        $ch = curl_init($url);
        if ($ch === false) {
            throw new RuntimeException('Failed to initialize HTTP request.');
        }

        $respHeaders = [];
        $formattedHeaders = [];
        foreach ($headers as $k => $v) {
            $formattedHeaders[] = is_int($k) ? (string)$v : ($k . ': ' . $v);
        }

        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST => strtoupper($method),
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_TIMEOUT => $timeoutSeconds,
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_SSL_VERIFYHOST => 2,
            CURLOPT_HTTPHEADER => $formattedHeaders,
            CURLOPT_HEADERFUNCTION => static function ($curl, string $headerLine) use (&$respHeaders): int {
                $len = strlen($headerLine);
                $parts = explode(':', $headerLine, 2);
                if (count($parts) === 2) {
                    $respHeaders[strtolower(trim($parts[0]))] = trim($parts[1]);
                }
                return $len;
            },
        ]);

        if ($body !== null) {
            curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
        }

        $respBody = curl_exec($ch);
        $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err = curl_error($ch);
        curl_close($ch);

        if ($respBody === false) {
            throw new RuntimeException('HTTP request failed: ' . $err);
        }

        return [
            'status' => $status,
            'headers' => $respHeaders,
            'body' => (string)$respBody,
        ];
    }

    /** @return array<string, string> */
    private static function getGooglePublicCerts(bool $forceRefresh = false): array
    {
        $cacheDir = Config::storageDir() . '/cache';
        if (!is_dir($cacheDir)) {
            @mkdir($cacheDir, 0755, true);
        }
        $cacheFile = $cacheDir . '/firebase_x509_certs.json';
        $now = time();

        if (!$forceRefresh && is_file($cacheFile) && is_readable($cacheFile)) {
            $raw = file_get_contents($cacheFile);
            if (is_string($raw)) {
                $cached = json_decode($raw, true);
                if (is_array($cached) && !empty($cached['expiresAt']) && (int)$cached['expiresAt'] > $now && !empty($cached['certs']) && is_array($cached['certs'])) {
                    return $cached['certs'];
                }
            }
        }

        $res = self::httpRequest('GET', self::CERT_URL);
        if ($res['status'] !== 200) {
            throw new RuntimeException('Unable to fetch Google public certificates.');
        }

        $certs = json_decode($res['body'], true);
        if (!is_array($certs) || $certs === []) {
            throw new RuntimeException('Invalid certificate payload from Google.');
        }

        $maxAge = 3600;
        if (!empty($res['headers']['cache-control']) && preg_match('/max-age=(\d+)/i', $res['headers']['cache-control'], $m)) {
            $maxAge = max(300, min(86400, (int)$m[1]));
        }

        @file_put_contents(
            $cacheFile,
            json_encode(['expiresAt' => $now + $maxAge, 'certs' => $certs]),
            LOCK_EX
        );

        return $certs;
    }

    /** @return array<string, mixed> */
    public static function verifyIdToken(string $idToken): array
    {
        if (!function_exists('openssl_verify')) {
            throw new RuntimeException('PHP OpenSSL extension is required.');
        }

        $parts = explode('.', trim($idToken));
        if (count($parts) !== 3) {
            throw new RuntimeException('Malformed Firebase ID token.');
        }

        [$headerB64, $payloadB64, $sigB64] = $parts;
        $header = json_decode(self::base64UrlDecode($headerB64), true);
        $payload = json_decode(self::base64UrlDecode($payloadB64), true);
        $signature = self::base64UrlDecode($sigB64);

        if (!is_array($header) || !is_array($payload)) {
            throw new RuntimeException('Invalid Firebase ID token JSON.');
        }

        if (($header['alg'] ?? '') !== 'RS256') {
            throw new RuntimeException('Unsupported token algorithm.');
        }

        $kid = (string)($header['kid'] ?? '');
        if ($kid === '') {
            throw new RuntimeException('Token header missing key ID.');
        }

        $certs = self::getGooglePublicCerts(false);
        if (!isset($certs[$kid])) {
            $certs = self::getGooglePublicCerts(true);
        }
        if (!isset($certs[$kid])) {
            throw new RuntimeException('Unknown Firebase signing key.');
        }

        $pubKey = openssl_pkey_get_public((string)$certs[$kid]);
        if ($pubKey === false) {
            throw new RuntimeException('Invalid X.509 signing certificate.');
        }

        $signedData = $headerB64 . '.' . $payloadB64;
        $verified = openssl_verify($signedData, $signature, $pubKey, OPENSSL_ALGO_SHA256);
        if ($verified !== 1) {
            throw new RuntimeException('Firebase token signature verification failed.');
        }

        $projectId = self::projectId();
        $now = time();
        $exp = isset($payload['exp']) ? (int)$payload['exp'] : 0;
        $iat = isset($payload['iat']) ? (int)$payload['iat'] : 0;
        $authTime = isset($payload['auth_time']) ? (int)$payload['auth_time'] : 0;
        $aud = (string)($payload['aud'] ?? '');
        $iss = (string)($payload['iss'] ?? '');
        $sub = (string)($payload['sub'] ?? '');

        if ($exp <= ($now - 30)) {
            throw new RuntimeException('Firebase ID token has expired.');
        }
        if ($iat > ($now + 120)) {
            throw new RuntimeException('Firebase ID token issued-at time is invalid.');
        }
        if ($authTime > ($now + 120)) {
            throw new RuntimeException('Firebase ID token auth_time is invalid.');
        }
        if ($aud !== $projectId) {
            throw new RuntimeException('Firebase ID token audience mismatch.');
        }
        if ($iss !== 'https://securetoken.google.com/' . $projectId) {
            throw new RuntimeException('Firebase ID token issuer mismatch.');
        }
        if ($sub === '' || strlen($sub) > 128) {
            throw new RuntimeException('Firebase ID token subject is missing.');
        }

        return $payload;
    }

    private static function checkAdminDocViaRest(string $uid, string $idToken): bool
    {
        $url = sprintf(
            'https://firestore.googleapis.com/v1/projects/%s/databases/%s/documents/admins/%s',
            rawurlencode(self::projectId()),
            rawurlencode(self::databaseId()),
            rawurlencode($uid)
        );
        try {
            $res = self::httpRequest('GET', $url, ['Authorization' => 'Bearer ' . $idToken]);
            return $res['status'] === 200;
        } catch (\Throwable) {
            return false;
        }
    }

    /** @return array{uid: string, email: string, authTime?: int} */
    public static function requireAdmin(): array
    {
        $token = Security::extractBearerToken();
        if ($token === null) {
            Response::error('Missing or invalid administrator authorization token.', 401);
        }

        try {
            $decoded = self::verifyIdToken($token);
        } catch (\Throwable $e) {
            error_log('Admin token verification failed: ' . $e->getMessage());
            Response::error('Unauthorized: Invalid or expired administrator session.', 401);
        }

        $uid = (string)$decoded['sub'];
        $email = isset($decoded['email']) ? trim((string)$decoded['email']) : '';
        $emailVerified = !empty($decoded['email_verified']);
        $authTime = isset($decoded['auth_time']) ? (int)$decoded['auth_time'] : null;

        if (!$emailVerified) {
            Response::error('Forbidden: Administrator account email must be verified.', 403);
        }

        if ($email !== '' && strtolower($email) === self::adminEmail()) {
            try {
                $pdo = Database::pdo();
                $chk = $pdo->prepare('SELECT `uid` FROM `admins` WHERE `uid` = ? OR LOWER(`email`) = LOWER(?) LIMIT 1');
                $chk->execute([$uid, $email]);
                if (!$chk->fetch()) {
                    $pdo->prepare('INSERT IGNORE INTO `admins` (`uid`, `email`, `created_at`) VALUES (?, ?, ?)')
                        ->execute([$uid, strtolower($email), Security::isoNow()]);
                }
            } catch (\Throwable $dbErr) {
                error_log('Bootstrap admin sync notice: ' . $dbErr->getMessage());
            }
            return ['uid' => $uid, 'email' => $email, 'authTime' => $authTime];
        }

        try {
            $pdo = Database::pdo();
            $stmt = $pdo->prepare(
                'SELECT `uid`, `email` FROM `admins` WHERE `uid` = ? OR (? <> "" AND LOWER(`email`) = LOWER(?)) LIMIT 1'
            );
            $stmt->execute([$uid, $email, $email]);
            $row = $stmt->fetch();
            if ($row) {
                $resolvedEmail = $email !== '' ? $email : (string)($row['email'] ?? 'admin');
                return ['uid' => $uid, 'email' => $resolvedEmail, 'authTime' => $authTime];
            }
        } catch (\Throwable $dbErr) {
            error_log('MySQL admin check failed: ' . $dbErr->getMessage());
        }

        // One-time non-destructive auto-import for legacy Firestore allowlisted admins
        if (self::checkAdminDocViaRest($uid, $token)) {
            $storedEmail = $email !== '' ? strtolower($email) : ('admin-' . substr($uid, 0, 12) . '@infrax.local');
            try {
                Database::pdo()->prepare(
                    'INSERT IGNORE INTO `admins` (`uid`, `email`, `created_at`) VALUES (?, ?, ?)'
                )->execute([$uid, $storedEmail, Security::isoNow()]);
            } catch (\Throwable) {
                // Non-fatal
            }
            return ['uid' => $uid, 'email' => $email !== '' ? $email : 'admin', 'authTime' => $authTime];
        }

        Response::error('Forbidden: Administrator privileges required.', 403);
    }

    /** @param array{uid: string, email: string, authTime?: int|null} $adminUser */
    public static function assertFreshAdminReauth(array $adminUser, int $maxAgeSeconds = 300): void
    {
        $authTime = $adminUser['authTime'] ?? null;
        if (!$authTime) {
            Response::error('Recent administrator sign-in confirmation is required before resetting votes.', 403, [
                'code' => 'REAUTH_REQUIRED',
            ]);
        }
        $age = time() - (int)$authTime;
        if ($age > $maxAgeSeconds) {
            Response::error('For security, please re-authenticate your administrator password before resetting votes.', 403, [
                'code' => 'REAUTH_REQUIRED',
            ]);
        }
    }

    /** @return array{uid: string, email: string} */
    public static function verifyGoogleVoterToken(string $idToken): array
    {
        $decoded = self::verifyIdToken($idToken);
        $provider = (string)($decoded['firebase']['sign_in_provider'] ?? '');
        if ($provider !== 'google.com') {
            throw new RuntimeException('GOOGLE_PROVIDER_REQUIRED');
        }
        $email = isset($decoded['email']) ? strtolower(trim((string)$decoded['email'])) : '';
        $emailVerified = !empty($decoded['email_verified']);
        if ($email === '' || !$emailVerified) {
            throw new RuntimeException('UNVERIFIED_GOOGLE_EMAIL');
        }
        return [
            'uid' => (string)$decoded['sub'],
            'email' => $email,
        ];
    }

    private static function firestoreBaseDocsUrl(): string
    {
        return sprintf(
            'https://firestore.googleapis.com/v1/projects/%s/databases/%s/documents',
            rawurlencode(self::projectId()),
            rawurlencode(self::databaseId())
        );
    }

    private static function fromFirestoreValue(mixed $val): mixed
    {
        if (!is_array($val)) {
            return null;
        }
        if (array_key_exists('stringValue', $val)) {
            return (string)$val['stringValue'];
        }
        if (array_key_exists('booleanValue', $val)) {
            return (bool)$val['booleanValue'];
        }
        if (array_key_exists('integerValue', $val)) {
            return (int)$val['integerValue'];
        }
        if (array_key_exists('doubleValue', $val)) {
            return (float)$val['doubleValue'];
        }
        if (array_key_exists('timestampValue', $val)) {
            return (string)$val['timestampValue'];
        }
        if (array_key_exists('nullValue', $val)) {
            return null;
        }
        if (isset($val['arrayValue']['values']) && is_array($val['arrayValue']['values'])) {
            return array_map([self::class, 'fromFirestoreValue'], $val['arrayValue']['values']);
        }
        if (isset($val['mapValue']['fields']) && is_array($val['mapValue']['fields'])) {
            $out = [];
            foreach ($val['mapValue']['fields'] as $k => $v) {
                $out[$k] = self::fromFirestoreValue($v);
            }
            return $out;
        }
        return null;
    }

    /** @return array<string, mixed> */
    private static function parseFirestoreDocumentFields(?array $fields): array
    {
        if (!$fields) {
            return [];
        }
        $out = [];
        foreach ($fields as $k => $v) {
            $out[$k] = self::fromFirestoreValue($v);
        }
        return $out;
    }

    /** @return list<array{id: string, fields: array<string, mixed>}> */
    private static function runFirestoreCollectionQuery(
        string $collectionId,
        ?string $bearerToken = null,
        ?array $whereEquals = null
    ): array {
        $url = self::firestoreBaseDocsUrl() . ':runQuery';
        $headers = ['Content-Type' => 'application/json'];
        if ($bearerToken) {
            $headers['Authorization'] = 'Bearer ' . $bearerToken;
        }

        $structuredQuery = [
            'from' => [['collectionId' => $collectionId]],
            'limit' => 2000,
        ];

        if ($whereEquals !== null) {
            $val = $whereEquals['value'];
            $typedVal = is_bool($val) ? ['booleanValue' => $val] : ['stringValue' => (string)$val];
            $structuredQuery['where'] = [
                'fieldFilter' => [
                    'field' => ['fieldPath' => $whereEquals['field']],
                    'op' => 'EQUAL',
                    'value' => $typedVal,
                ],
            ];
        }

        $res = self::httpRequest(
            'POST',
            $url,
            $headers,
            json_encode(['structuredQuery' => $structuredQuery]) ?: '{}'
        );

        if ($res['status'] < 200 || $res['status'] >= 300) {
            throw new RuntimeException("Firestore query failed for {$collectionId} ({$res['status']}).");
        }

        $rows = json_decode($res['body'], true);
        if (!is_array($rows)) {
            return [];
        }

        $docs = [];
        foreach ($rows as $row) {
            if (!empty($row['document']['name']) && isset($row['document']['fields'])) {
                $name = (string)$row['document']['name'];
                $parts = explode('/', $name);
                $id = end($parts) ?: '';
                $docs[] = [
                    'id' => $id,
                    'fields' => self::parseFirestoreDocumentFields($row['document']['fields']),
                ];
            }
        }
        return $docs;
    }

    public static function checkFirestoreVoterLockExists(string $uid, string $voterIdToken): bool
    {
        $url = self::firestoreBaseDocsUrl() . '/short_film_voter_locks/' . rawurlencode($uid);
        try {
            $res = self::httpRequest('GET', $url, ['Authorization' => 'Bearer ' . $voterIdToken]);
            return $res['status'] === 200;
        } catch (\Throwable) {
            return false;
        }
    }

    /**
     * @return list<array{uid: string, filmId: string, maskedEmail: string, schoolName: string, createdAtMs: int}>
     */
    public static function fetchFirestoreShortFilmVotesForAdmin(string $adminIdToken): array
    {
        try {
            $docs = self::runFirestoreCollectionQuery('short_film_votes', $adminIdToken);
            $results = [];
            foreach ($docs as $d) {
                $f = $d['fields'];
                $uid = is_string($f['voterUid'] ?? null) ? $f['voterUid'] : $d['id'];
                $filmId = is_string($f['filmId'] ?? null) ? $f['filmId'] : '';
                if ($uid === '' || $filmId === '') {
                    continue;
                }
                $createdAtMs = Security::nowMs();
                if (isset($f['createdAt']) && is_string($f['createdAt'])) {
                    $parsed = Security::parseIsoToMs($f['createdAt']);
                    if ($parsed !== null) {
                        $createdAtMs = $parsed;
                    }
                }
                $results[] = [
                    'uid' => $uid,
                    'filmId' => $filmId,
                    'maskedEmail' => is_string($f['maskedEmail'] ?? null) ? $f['maskedEmail'] : 'verified@gmail.com',
                    'schoolName' => is_string($f['schoolName'] ?? null) ? $f['schoolName'] : '',
                    'createdAtMs' => $createdAtMs,
                ];
            }
            return $results;
        } catch (\Throwable $e) {
            error_log('fetchFirestoreShortFilmVotesForAdmin failed: ' . $e->getMessage());
            return [];
        }
    }

    /**
     * @return array{hasCloudConfig: bool, fetchedFullAdminCollections: bool, config: ?array<string, mixed>, films: list<array<string, mixed>>, schools: list<array<string, mixed>>}
     */
    public static function fetchVotingSnapshotFromFirestore(?string $adminIdToken = null): array
    {
        $baseDocs = self::firestoreBaseDocsUrl();
        $headers = $adminIdToken ? ['Authorization' => 'Bearer ' . $adminIdToken] : [];

        $config = null;
        $hasCloudConfig = false;
        try {
            $cfgRes = self::httpRequest('GET', $baseDocs . '/voting_config/settings', $headers);
            if ($cfgRes['status'] === 200) {
                $docJson = json_decode($cfgRes['body'], true);
                if (is_array($docJson) && isset($docJson['fields']) && is_array($docJson['fields'])) {
                    $f = self::parseFirestoreDocumentFields($docJson['fields']);
                    $hasCloudConfig = true;
                    $config = [
                        'isOpen' => (bool)($f['isOpen'] ?? false),
                        'manualPaused' => (bool)($f['manualPaused'] ?? false),
                        'opensAt' => (is_string($f['opensAt'] ?? null) && trim($f['opensAt']) !== '') ? trim($f['opensAt']) : null,
                        'closesAt' => (is_string($f['closesAt'] ?? null) && trim($f['closesAt']) !== '') ? trim($f['closesAt']) : null,
                        'eligibilityMode' => is_string($f['eligibilityMode'] ?? null) ? $f['eligibilityMode'] : 'invited_school',
                        'themeLabel' => (is_string($f['themeLabel'] ?? null) && trim($f['themeLabel']) !== '') ? trim($f['themeLabel']) : 'INFRAX SHORT FILM COMPETITION',
                        'themeTitle' => (is_string($f['themeTitle'] ?? null) && trim($f['themeTitle']) !== '') ? trim($f['themeTitle']) : 'Your choice. Your voice.',
                        'themeAccentColor' => is_string($f['themeAccentColor'] ?? null) ? $f['themeAccentColor'] : '#AEDD00',
                        'themeSurfaceColor' => is_string($f['themeSurfaceColor'] ?? null) ? $f['themeSurfaceColor'] : '#050505',
                        'updatedAt' => is_string($f['updatedAt'] ?? null) ? $f['updatedAt'] : Security::isoNow(),
                    ];
                }
            }
        } catch (\Throwable $e) {
            error_log('Firestore voting_config fetch failed: ' . $e->getMessage());
        }

        $films = [];
        $schools = [];
        $fetchedFullAdminCollections = false;

        try {
            if ($adminIdToken) {
                $filmDocs = self::runFirestoreCollectionQuery('short_film_submissions', $adminIdToken);
                $schoolDocs = self::runFirestoreCollectionQuery('voting_invited_schools', $adminIdToken);
                $fetchedFullAdminCollections = true;
            } else {
                $filmDocs = self::runFirestoreCollectionQuery('short_film_submissions', null, ['field' => 'enabled', 'value' => true]);
                $schoolDocs = self::runFirestoreCollectionQuery('voting_invited_schools', null, ['field' => 'isEligible', 'value' => true]);
            }

            foreach ($filmDocs as $d) {
                $f = $d['fields'];
                $schoolName = is_string($f['schoolName'] ?? null) ? trim($f['schoolName']) : '';
                $title = is_string($f['title'] ?? null) ? trim($f['title']) : '';
                if ($schoolName === '' || $title === '') {
                    continue;
                }
                $films[] = [
                    'id' => $d['id'],
                    'schoolName' => $schoolName,
                    'schoolLogoUrl' => is_string($f['schoolLogoUrl'] ?? null) ? $f['schoolLogoUrl'] : '',
                    'title' => $title,
                    'description' => is_string($f['description'] ?? null) ? $f['description'] : '',
                    'thumbnailUrl' => is_string($f['thumbnailUrl'] ?? null) ? $f['thumbnailUrl'] : '',
                    'videoUrl' => is_string($f['videoUrl'] ?? null) ? $f['videoUrl'] : '',
                    'enabled' => (bool)($f['enabled'] ?? false),
                    'displayOrder' => is_numeric($f['displayOrder'] ?? null) ? (int)$f['displayOrder'] : 0,
                    'createdAt' => is_string($f['createdAt'] ?? null) ? $f['createdAt'] : Security::isoNow(),
                    'updatedAt' => is_string($f['updatedAt'] ?? null) ? $f['updatedAt'] : Security::isoNow(),
                    'judgesScore' => is_numeric($f['judgesScore'] ?? null) ? (float)$f['judgesScore'] : null,
                ];
            }

            foreach ($schoolDocs as $d) {
                $f = $d['fields'];
                $schoolName = is_string($f['schoolName'] ?? null) ? trim($f['schoolName']) : '';
                if ($schoolName === '') {
                    continue;
                }
                $schools[] = [
                    'id' => $d['id'],
                    'schoolName' => $schoolName,
                    'normalizedName' => is_string($f['normalizedName'] ?? null) ? $f['normalizedName'] : '',
                    'logoUrl' => is_string($f['logoUrl'] ?? null) ? $f['logoUrl'] : '',
                    'isEligible' => $f['isEligible'] !== false,
                    'createdAt' => is_string($f['createdAt'] ?? null) ? $f['createdAt'] : Security::isoNow(),
                ];
            }
        } catch (\Throwable $e) {
            error_log('Firestore voting snapshot query failed: ' . $e->getMessage());
        }

        return [
            'hasCloudConfig' => $hasCloudConfig,
            'fetchedFullAdminCollections' => $fetchedFullAdminCollections,
            'config' => $config,
            'films' => $films,
            'schools' => $schools,
        ];
    }

    /** @return list<string> */
    private static function listCollectionDocumentPaths(string $collectionId, string $adminIdToken): array
    {
        $url = self::firestoreBaseDocsUrl() . ':runQuery';
        $paths = [];
        $res = self::httpRequest(
            'POST',
            $url,
            [
                'Content-Type' => 'application/json',
                'Authorization' => 'Bearer ' . $adminIdToken,
            ],
            json_encode([
                'structuredQuery' => [
                    'from' => [['collectionId' => $collectionId]],
                    'select' => ['fields' => []],
                    'limit' => 5000,
                ],
            ]) ?: '{}'
        );
        if ($res['status'] < 200 || $res['status'] >= 300) {
            throw new RuntimeException("Failed to list {$collectionId} for voting reset ({$res['status']}).");
        }
        $rows = json_decode($res['body'], true);
        if (is_array($rows)) {
            foreach ($rows as $row) {
                if (!empty($row['document']['name'])) {
                    $paths[] = (string)$row['document']['name'];
                }
            }
        }
        return $paths;
    }

    /** @return array{deletedFirestoreVotes: int, deletedFirestoreVoterLocks: int} */
    public static function resetFirestoreVotingCollectionsForAdmin(string $adminIdToken): array
    {
        $votePaths = self::listCollectionDocumentPaths('short_film_votes', $adminIdToken);
        $lockPaths = self::listCollectionDocumentPaths('short_film_voter_locks', $adminIdToken);
        $allPaths = array_merge($votePaths, $lockPaths);

        if ($allPaths !== []) {
            $commitUrl = self::firestoreBaseDocsUrl() . ':commit';
            foreach (array_chunk($allPaths, 400) as $chunk) {
                $writes = array_map(static fn(string $p): array => ['delete' => $p], $chunk);
                $res = self::httpRequest(
                    'POST',
                    $commitUrl,
                    [
                        'Content-Type' => 'application/json',
                        'Authorization' => 'Bearer ' . $adminIdToken,
                    ],
                    json_encode(['writes' => $writes]) ?: '{}'
                );
                if ($res['status'] < 200 || $res['status'] >= 300) {
                    throw new RuntimeException("Firestore voting batch delete failed ({$res['status']}).");
                }
            }
        }

        return [
            'deletedFirestoreVotes' => count($votePaths),
            'deletedFirestoreVoterLocks' => count($lockPaths),
        ];
    }
}
