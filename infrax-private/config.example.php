<?php
declare(strict_types=1);

/**
 * INFRAX 2027 — Private Server Configuration Template
 *
 * SECURITY BEST PRACTICE FOR cPANEL SHARED HOSTING:
 * Copy this file OUTSIDE `public_html` to:
 *   /home/YOUR_CPANEL_USER/infrax-private/config.php
 * (or place a copy at `api/config/config.php`, which is protected by .htaccess).
 * Never commit real credentials or API keys into version control.
 */

return [
    // MySQL / MariaDB Connection (from cPanel -> MySQL Databases)
    'DB_HOST' => '127.0.0.1',
    'DB_PORT' => 3306,
    'DB_NAME' => 'kegalleb_infrax2027',
    'DB_USER' => 'kegalleb_infrax_user',
    'DB_PASS' => 'CHANGE_ME_STRONG_PASSWORD',
    'DB_CHARSET' => 'utf8mb4',

    // Persistent File Storage Path (RECOMMENDED: outside public_html)
    // Example: '/home/YOUR_CPANEL_USER/infrax-private/storage'
    // If left empty, defaults to `<project_root>/storage` (protected by .htaccess)
    'STORAGE_DIR' => '',

    // Server Signing Secret (min 32 random hex/ASCII characters)
    // Used for HMAC hashing of voter emails, download tokens, and session cookies.
    'VOTING_SESSION_SECRET' => 'CHANGE_ME_GENERATE_64_CHAR_RANDOM_HEX_SECRET',

    // Firebase Project Settings (also auto-read from firebase-applet-config.json if present)
    'FIREBASE_PROJECT_ID' => 'silent-analogy-2bvhw',
    'FIRESTORE_DATABASE_ID' => 'ai-studio-infraxbandaranay-83a328f0-f1c3-4883-a201-85cbda5cac8b',
    'ADMIN_EMAIL' => 'wijnelum@gmail.com',

    // Zyra AI Chatbot (Gemini API key - kept strictly server-side)
    'ZYRE_API_KEY' => '',
    'GEMINI_API_KEY' => '',

    // Transactional Email Delivery (Resend API and/or cPanel SMTP)
    'RESEND_API_KEY' => '',
    'EMAIL_FROM' => 'InfraX 2027 <onboarding@resend.dev>',
    'SMTP_HOST' => '',
    'SMTP_PORT' => 587,
    'SMTP_SECURE' => false, // true for SMTPS (port 465), false for STARTTLS (port 587)
    'SMTP_USER' => '',
    'SMTP_PASS' => '',
    'SMTP_FROM' => '',

    // Allowed CORS Origins (comma-separated)
    'ALLOWED_ORIGINS' => 'https://infrax.kegallebandaranayakans.lk,https://www.infrax.kegallebandaranayakans.lk',

    // Optional Legacy Email OTP voting endpoints (disabled by default; Google Sign-In active)
    'ENABLE_EMAIL_OTP' => false,

    // Set true only in local development diagnostics; keep false in production
    'APP_DEBUG' => false,
];
