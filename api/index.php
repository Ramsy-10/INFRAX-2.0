<?php
declare(strict_types=1);

// ============================================================================
// INFRAX 2027 — Unified PHP API Front Controller (cPanel / Apache Ready)
// Routes all /api/* requests cleanly using PHP PDO (MySQL/MariaDB)
// ============================================================================

require_once __DIR__ . '/includes/Config.php';
require_once __DIR__ . '/includes/Database.php';
require_once __DIR__ . '/includes/Response.php';
require_once __DIR__ . '/includes/Security.php';
require_once __DIR__ . '/includes/FirebaseAuth.php';
require_once __DIR__ . '/includes/Mailer.php';

require_once __DIR__ . '/modules/VotingModule.php';
require_once __DIR__ . '/modules/ParticipantModule.php';
require_once __DIR__ . '/modules/EmailModule.php';
require_once __DIR__ . '/modules/RoadmapModule.php';
require_once __DIR__ . '/modules/FaqModule.php';
require_once __DIR__ . '/modules/AiChatModule.php';
require_once __DIR__ . '/modules/ContactModule.php';
require_once __DIR__ . '/modules/SchoolLogoModule.php';
require_once __DIR__ . '/modules/SponsorModule.php';
require_once __DIR__ . '/modules/SchoolDirectoryModule.php';
require_once __DIR__ . '/modules/SiteContentModule.php';
require_once __DIR__ . '/modules/DocumentModule.php';
require_once __DIR__ . '/modules/FrameforwardModule.php';
require_once __DIR__ . '/modules/ShowcaseModule.php';

use InfraX\Config;
use InfraX\Response;
use InfraX\Modules\AiChatModule;
use InfraX\Modules\ContactModule;
use InfraX\Modules\DocumentModule;
use InfraX\Modules\EmailModule;
use InfraX\Modules\FaqModule;
use InfraX\Modules\FrameforwardModule;
use InfraX\Modules\ParticipantModule;
use InfraX\Modules\RoadmapModule;
use InfraX\Modules\SchoolDirectoryModule;
use InfraX\Modules\SchoolLogoModule;
use InfraX\Modules\ShowcaseModule;
use InfraX\Modules\SiteContentModule;
use InfraX\Modules\SponsorModule;
use InfraX\Modules\VotingModule;

ini_set('display_errors', '0');

set_exception_handler(static function (\Throwable $e): never {
    error_log('InfraX API Unhandled Exception: ' . $e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine());
    $debug = Config::bool('APP_DEBUG', false);
    Response::error(
        $debug ? ('Server error: ' . $e->getMessage()) : 'An unexpected server error occurred. Please try again shortly.',
        500
    );
});

Response::applyCorsHeaders();

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
if ($method === 'OPTIONS') {
    http_response_code(204);
    exit;
}

// Normalize request path regardless of /api/... or /api/index.php/... or subfolder
$rawUri = (string)($_SERVER['REQUEST_URI'] ?? '/');
$parsedPath = parse_url($rawUri, PHP_URL_PATH);
$requestPath = is_string($parsedPath) ? $parsedPath : '/';

$scriptDir = rtrim(str_replace('\\', '/', dirname((string)($_SERVER['SCRIPT_NAME'] ?? '/api/index.php'))), '/');
if ($scriptDir !== '' && str_starts_with($requestPath, $scriptDir)) {
    $requestPath = substr($requestPath, strlen($scriptDir));
} elseif (preg_match('#^/api(?:/index\.php)?(/.*)?$#i', $requestPath, $m)) {
    $requestPath = $m[1] ?? '/';
}

if (str_starts_with($requestPath, '/index.php')) {
    $requestPath = substr($requestPath, strlen('/index.php'));
}

if ($requestPath === '' || $requestPath[0] !== '/') {
    $requestPath = '/' . ltrim($requestPath, '/');
}
if (strlen($requestPath) > 1) {
    $requestPath = rtrim($requestPath, '/');
}

// Health check endpoint (does not leak secrets)
if ($requestPath === '/health' && $method === 'GET') {
    Response::noStoreHeaders();
    Response::json(['ok' => true, 'service' => 'infrax-php-api']);
}

// Dispatch to modular handlers
$handlers = [
    [VotingModule::class, 'handle'],
    [RoadmapModule::class, 'handle'],
    [ParticipantModule::class, 'handle'],
    [EmailModule::class, 'handle'],
    [FaqModule::class, 'handle'],
    [AiChatModule::class, 'handle'],
    [ContactModule::class, 'handle'],
    [SchoolLogoModule::class, 'handle'],
    [SponsorModule::class, 'handle'],
    [SchoolDirectoryModule::class, 'handle'],
    [SiteContentModule::class, 'handle'],
    [DocumentModule::class, 'handle'],
    [FrameforwardModule::class, 'handle'],
    [ShowcaseModule::class, 'handle'],
];

foreach ($handlers as $handler) {
    if ($handler($method, $requestPath) === true) {
        exit;
    }
}

Response::error('API endpoint not found.', 404);
