<?php
declare(strict_types=1);

/**
 * INFRAX 2027 — API Config Fallback Template
 * Prefer placing your live config outside public_html at:
 *   /home/YOUR_CPANEL_USER/infrax-private/config.php
 */

return require dirname(__DIR__, 2) . '/infrax-private/config.example.php';
