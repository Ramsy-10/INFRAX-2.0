<?php
declare(strict_types=1);

namespace InfraX;

final class Mailer
{
    private static function esc(string $value): string
    {
        return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }

    /** @return array{configured: bool, provider: 'resend'|'smtp'|null} */
    public static function status(): array
    {
        $resendKey = Config::str('RESEND_API_KEY');
        if ($resendKey !== '') {
            return ['configured' => true, 'provider' => 'resend'];
        }
        $smtpHost = Config::str('SMTP_HOST');
        $smtpUser = Config::str('SMTP_USER');
        $smtpPass = (string)Config::get('SMTP_PASS', '');
        if ($smtpHost !== '' && $smtpUser !== '' && $smtpPass !== '') {
            return ['configured' => true, 'provider' => 'smtp'];
        }
        return ['configured' => false, 'provider' => null];
    }

    /** @return array{sent: bool, provider: 'resend'|'smtp'|'none', configured: bool, error?: string} */
    public static function sendTransactionalEmail(
        string $toEmail,
        string $subject,
        string $html,
        string $text
    ): array {
        $resendKey = Config::str('RESEND_API_KEY');
        $emailFrom = Config::str('EMAIL_FROM', Config::str('SMTP_FROM', 'InfraX 2027 <onboarding@resend.dev>'));

        if ($resendKey !== '') {
            try {
                $res = FirebaseAuth::httpRequest(
                    'POST',
                    'https://api.resend.com/emails',
                    [
                        'Authorization' => 'Bearer ' . $resendKey,
                        'Content-Type' => 'application/json',
                    ],
                    json_encode([
                        'from' => $emailFrom,
                        'to' => [$toEmail],
                        'subject' => $subject,
                        'html' => $html,
                        'text' => $text,
                    ]) ?: '{}'
                );
                if ($res['status'] >= 200 && $res['status'] < 300) {
                    return ['sent' => true, 'provider' => 'resend', 'configured' => true];
                }
                error_log('Resend email API error: ' . $res['status'] . ' ' . $res['body']);
                return [
                    'sent' => false,
                    'provider' => 'resend',
                    'configured' => true,
                    'error' => 'Email provider rejected the delivery request.',
                ];
            } catch (\Throwable $e) {
                error_log('Resend dispatch failed: ' . $e->getMessage());
                return [
                    'sent' => false,
                    'provider' => 'resend',
                    'configured' => true,
                    'error' => 'Unable to reach email delivery service.',
                ];
            }
        }

        $smtpHost = Config::str('SMTP_HOST');
        $smtpPort = Config::int('SMTP_PORT', 587);
        $smtpSecure = Config::bool('SMTP_SECURE', $smtpPort === 465);
        $smtpUser = Config::str('SMTP_USER');
        $smtpPass = (string)Config::get('SMTP_PASS', '');

        if ($smtpHost !== '' && $smtpUser !== '' && $smtpPass !== '') {
            try {
                $fromHeader = Config::str('SMTP_FROM', '');
                if ($fromHeader === '') {
                    $fromHeader = str_contains($emailFrom, '@')
                        ? $emailFrom
                        : ('InfraX 2027 <' . $smtpUser . '>');
                }
                self::sendViaSmtpSocket(
                    $smtpHost,
                    $smtpPort,
                    $smtpSecure,
                    $smtpUser,
                    $smtpPass,
                    $fromHeader,
                    $toEmail,
                    $subject,
                    $html,
                    $text
                );
                return ['sent' => true, 'provider' => 'smtp', 'configured' => true];
            } catch (\Throwable $e) {
                error_log('SMTP dispatch failed: ' . $e->getMessage());
                return [
                    'sent' => false,
                    'provider' => 'smtp',
                    'configured' => true,
                    'error' => 'Unable to send confirmation email via SMTP.',
                ];
            }
        }

        return [
            'sent' => false,
            'provider' => 'none',
            'configured' => false,
            'error' => 'Email delivery is not configured yet. Set RESEND_API_KEY or SMTP settings in server config.',
        ];
    }

    private static function parseAddressEmail(string $addr): string
    {
        if (preg_match('/<([^>]+)>/', $addr, $m)) {
            return trim($m[1]);
        }
        return trim($addr);
    }

    private static function smtpRead($fp): string
    {
        $data = '';
        while (!feof($fp)) {
            $line = fgets($fp, 4096);
            if ($line === false) {
                break;
            }
            $data .= $line;
            if (preg_match('/^\d{3} /', $line)) {
                break;
            }
        }
        return $data;
    }

    private static function smtpExpect($fp, string $cmd, array $expectedCodes): string
    {
        if ($cmd !== '') {
            fwrite($fp, $cmd . "\r\n");
        }
        $resp = self::smtpRead($fp);
        $code = (int)substr($resp, 0, 3);
        if (!in_array($code, $expectedCodes, true)) {
            throw new \RuntimeException("SMTP unexpected response ({$code}): " . trim($resp));
        }
        return $resp;
    }

    private static function sendViaSmtpSocket(
        string $host,
        int $port,
        bool $implicitTls,
        string $user,
        string $pass,
        string $fromHeader,
        string $toEmail,
        string $subject,
        string $html,
        string $text
    ): void {
        $transportHost = ($implicitTls ? 'ssl://' : 'tcp://') . $host . ':' . $port;
        $ctx = stream_context_create([
            'ssl' => [
                'verify_peer' => true,
                'verify_peer_name' => true,
            ],
        ]);
        $errno = 0;
        $errstr = '';
        $fp = @stream_socket_client($transportHost, $errno, $errstr, 12, STREAM_CLIENT_CONNECT, $ctx);
        if (!$fp) {
            throw new \RuntimeException("SMTP connect failed: {$errstr} ({$errno})");
        }
        stream_set_timeout($fp, 15);

        try {
            self::smtpExpect($fp, '', [220]);
            $ehloHost = preg_replace('/[^a-zA-Z0-9.-]/', '', (string)($_SERVER['HTTP_HOST'] ?? 'infrax.local')) ?: 'infrax.local';
            $ehloResp = self::smtpExpect($fp, 'EHLO ' . $ehloHost, [250]);

            if (!$implicitTls && stripos($ehloResp, 'STARTTLS') !== false) {
                self::smtpExpect($fp, 'STARTTLS', [220]);
                $cryptoOk = stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT | STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT);
                if ($cryptoOk !== true) {
                    throw new \RuntimeException('Failed to enable STARTTLS encryption.');
                }
                self::smtpExpect($fp, 'EHLO ' . $ehloHost, [250]);
            }

            // Authenticate via AUTH LOGIN
            self::smtpExpect($fp, 'AUTH LOGIN', [334]);
            self::smtpExpect($fp, base64_encode($user), [334]);
            self::smtpExpect($fp, base64_encode($pass), [235]);

            $fromEnvelope = self::parseAddressEmail($fromHeader);
            $toEnvelope = self::parseAddressEmail($toEmail);

            self::smtpExpect($fp, 'MAIL FROM:<' . $fromEnvelope . '>', [250]);
            self::smtpExpect($fp, 'RCPT TO:<' . $toEnvelope . '>', [250, 251]);
            self::smtpExpect($fp, 'DATA', [354]);

            $boundary = '=_infrax_' . bin2hex(random_bytes(12));
            $encodedSubject = '=?UTF-8?B?' . base64_encode($subject) . '?=';
            $headers = [
                'Date: ' . gmdate('D, d M Y H:i:s') . ' +0000',
                'From: ' . str_replace(["\r", "\n"], '', $fromHeader),
                'To: <' . str_replace(["\r", "\n"], '', $toEnvelope) . '>',
                'Subject: ' . $encodedSubject,
                'MIME-Version: 1.0',
                'Content-Type: multipart/alternative; boundary="' . $boundary . '"',
            ];

            $body = implode("\r\n", $headers) . "\r\n\r\n"
                . '--' . $boundary . "\r\n"
                . "Content-Type: text/plain; charset=UTF-8\r\n"
                . "Content-Transfer-Encoding: base64\r\n\r\n"
                . chunk_split(base64_encode($text)) . "\r\n"
                . '--' . $boundary . "\r\n"
                . "Content-Type: text/html; charset=UTF-8\r\n"
                . "Content-Transfer-Encoding: base64\r\n\r\n"
                . chunk_split(base64_encode($html)) . "\r\n"
                . '--' . $boundary . "--\r\n";

            // Dot-stuff lines beginning with a dot per RFC 5321
            $body = preg_replace('/^\./m', '..', $body) ?? $body;

            fwrite($fp, $body . "\r\n.\r\n");
            $resp = self::smtpRead($fp);
            $code = (int)substr($resp, 0, 3);
            if ($code !== 250) {
                throw new \RuntimeException("SMTP DATA rejected ({$code}): " . trim($resp));
            }
            @fwrite($fp, "QUIT\r\n");
        } finally {
            @fclose($fp);
        }
    }

    /** @return array{sent: bool, provider: 'resend'|'smtp'|'none', configured: bool, error?: string} */
    public static function sendVotingOtpEmail(string $toEmail, string $schoolName, string $otpCode): array
    {
        $subject = 'Your InfraX 2027 Short Film Voting Verification Code';
        $safeSchool = self::esc($schoolName);
        $safeCode = self::esc($otpCode);

        $html = <<<HTML
<div style="font-family: 'Segoe UI', Arial, sans-serif; background:#080A08; color:#F4F5F0; padding:32px 24px; max-width:520px; margin:0 auto; border:1px solid #222622;">
  <div style="font-size:11px; letter-spacing:0.24em; text-transform:uppercase; color:#AEDD00; margin-bottom:12px;">
    INFRAX 2027 · PEOPLE'S CHOICE AWARD
  </div>
  <h1 style="font-size:22px; margin:0 0 12px; color:#FFFFFF; font-weight:700;">
    Verify Your Email to Vote
  </h1>
  <p style="font-size:14px; line-height:1.6; color:#C4C9BC; margin:0 0 20px;">
    You are verifying an official student vote representing <strong style="color:#FFFFFF;">{$safeSchool}</strong> for the InfraX 2027 Short Film Competition.
  </p>
  <div style="background:#111411; border:1px solid #2B3325; padding:18px 20px; text-align:center; margin:0 0 20px;">
    <div style="font-size:11px; letter-spacing:0.2em; text-transform:uppercase; color:#8A9284; margin-bottom:8px;">
      6-Digit Verification Code
    </div>
    <div style="font-size:32px; letter-spacing:0.28em; font-weight:800; color:#AEDD00; font-family:monospace;">
      {$safeCode}
    </div>
  </div>
  <p style="font-size:12px; line-height:1.6; color:#8A9284; margin:0;">
    This code expires in 10 minutes. Each verified voter may submit only one vote.
    <br /><br />
    Organized by the ICT Club, Bandaranayaka Maha Vidyalaya – Kegalle.
  </p>
</div>
HTML;

        $text = "InfraX 2027 - People's Choice Award Verification\n\n"
            . "School: {$schoolName}\n"
            . "Your 6-digit verification code: {$otpCode}\n\n"
            . "This code expires in 10 minutes. Only one vote is allowed per verified email address.";

        return self::sendTransactionalEmail($toEmail, $subject, $html, $text);
    }

    /**
     * @param array{
     *   toEmail: string,
     *   fullName: string,
     *   schoolName: string,
     *   competitionTitle: string,
     *   registrationCode: string,
     *   registrationCategory: string,
     *   participationType: string,
     *   teamName?: ?string,
     *   competitionSlug: string
     * } $params
     * @return array{sent: bool, provider: 'resend'|'smtp'|'none', configured: bool, error?: string}
     */
    public static function sendRegistrationConfirmationEmail(array $params): array
    {
        $subject = "InfraX 2027 Registration Confirmed: {$params['competitionTitle']} ({$params['registrationCode']})";

        $safeName = self::esc($params['fullName']);
        $safeSchool = self::esc($params['schoolName']);
        $safeComp = self::esc($params['competitionTitle']);
        $safeCode = self::esc($params['registrationCode']);
        $safeCat = self::esc($params['registrationCategory']);
        $safeType = self::esc($params['participationType']);
        $safeTeam = !empty($params['teamName']) ? self::esc((string)$params['teamName']) : '';

        $teamBlockHtml = $safeTeam !== ''
            ? '<tr><td style="padding:6px 0; color:#8A9284; font-size:12px;">Team Name</td><td style="padding:6px 0; color:#FFFFFF; font-size:13px; font-weight:600; text-align:right;">' . $safeTeam . '</td></tr>'
            : '';

        $html = <<<HTML
<div style="font-family: 'Segoe UI', Arial, sans-serif; background:#080A08; color:#F4F5F0; padding:32px 24px; max-width:560px; margin:0 auto; border:1px solid #222622;">
  <div style="font-size:11px; letter-spacing:0.24em; text-transform:uppercase; color:#AEDD00; margin-bottom:10px;">
    INFRAX 2027 · BANDARANAYAKA MAHA VIDYALAYA
  </div>
  <h1 style="font-size:22px; margin:0 0 12px; color:#FFFFFF; font-weight:700;">
    Competition Registration Confirmed
  </h1>
  <p style="font-size:14px; line-height:1.6; color:#C4C9BC; margin:0 0 20px;">
    Hello <strong style="color:#FFFFFF;">{$safeName}</strong>, your registration for <strong style="color:#AEDD00;">{$safeComp}</strong> has been confirmed.
  </p>

  <div style="background:#111411; border:1px solid #2B3325; padding:18px 20px; margin:0 0 20px;">
    <div style="font-size:11px; letter-spacing:0.2em; text-transform:uppercase; color:#8A9284; margin-bottom:8px;">
      Official Registration ID (Keep This Safe)
    </div>
    <div style="font-size:24px; letter-spacing:0.14em; font-weight:800; color:#AEDD00; font-family:monospace;">
      {$safeCode}
    </div>
  </div>

  <table style="width:100%; border-collapse:collapse; margin-bottom:20px;">
    <tr>
      <td style="padding:6px 0; color:#8A9284; font-size:12px;">Competition</td>
      <td style="padding:6px 0; color:#FFFFFF; font-size:13px; font-weight:600; text-align:right;">{$safeComp}</td>
    </tr>
    <tr>
      <td style="padding:6px 0; color:#8A9284; font-size:12px;">Category & Format</td>
      <td style="padding:6px 0; color:#FFFFFF; font-size:13px; text-align:right;">{$safeCat} · {$safeType}</td>
    </tr>
    <tr>
      <td style="padding:6px 0; color:#8A9284; font-size:12px;">School</td>
      <td style="padding:6px 0; color:#FFFFFF; font-size:13px; text-align:right;">{$safeSchool}</td>
    </tr>
    {$teamBlockHtml}
  </table>

  <div style="background:#0E120C; border-left:3px solid #AEDD00; padding:12px 14px; font-size:13px; line-height:1.55; color:#D5DACF; margin-bottom:20px;">
    <strong>Next Step — Submitting Your Entry:</strong><br />
    Keep your Registration ID (<span style="font-family:monospace; color:#AEDD00;">{$safeCode}</span>) ready. When you are ready to submit your work, open the {$safeComp} competition page and enter your Registration ID together with this registered email address.
  </div>

  <p style="font-size:12px; line-height:1.6; color:#8A9284; margin:0;">
    Event Date: 22 February 2027 · Bandaranayaka Maha Vidyalaya Main Hall, Kegalle.<br />
    ICT Club, Bandaranayaka Maha Vidyalaya – Kegalle.
  </p>
</div>
HTML;

        $text = "InfraX 2027 Registration Confirmed\n\n"
            . "Participant: {$params['fullName']}\n"
            . "Competition: {$params['competitionTitle']} ({$params['registrationCategory']} · {$params['participationType']})\n"
            . "School: {$params['schoolName']}\n"
            . (!empty($params['teamName']) ? "Team Name: {$params['teamName']}\n" : '')
            . "Registration ID: {$params['registrationCode']}\n\n"
            . "Keep this Registration ID safe. You will need it with your registered email address to submit your competition entry on the {$params['competitionTitle']} page.";

        return self::sendTransactionalEmail($params['toEmail'], $subject, $html, $text);
    }

    /**
     * @param array{
     *   toEmail: string,
     *   fullName: string,
     *   grade: string,
     *   referenceCode: string,
     *   projectName: string
     * } $params
     * @return array{sent: bool, provider: 'resend'|'smtp'|'none', configured: bool, error?: string}
     */
    public static function sendFrameforwardConfirmationEmail(array $params): array
    {
        $subject = "{$params['projectName']} Submission Received ({$params['referenceCode']}) — InfraX 2027";
        $safeName = self::esc($params['fullName']);
        $safeGrade = self::esc($params['grade']);
        $safeCode = self::esc($params['referenceCode']);
        $safeProject = self::esc($params['projectName']);

        $html = <<<HTML
<div style="font-family: 'Segoe UI', Arial, sans-serif; background:#080A08; color:#F4F5F0; padding:32px 24px; max-width:560px; margin:0 auto; border:1px solid #222622;">
  <div style="font-size:11px; letter-spacing:0.24em; text-transform:uppercase; color:#AEDD00; margin-bottom:10px;">
    INFRAX 2027 · {$safeProject}
  </div>
  <h1 style="font-size:22px; margin:0 0 12px; color:#FFFFFF; font-weight:700;">
    Photography Submission Received
  </h1>
  <p style="font-size:14px; line-height:1.6; color:#C4C9BC; margin:0 0 20px;">
    Hello <strong style="color:#FFFFFF;">{$safeName}</strong>, thank you for submitting your photographs to <strong style="color:#AEDD00;">{$safeProject}</strong>, the photography development initiative under InfraX 2027.
  </p>

  <div style="background:#111411; border:1px solid #2B3325; padding:18px 20px; margin:0 0 20px;">
    <div style="font-size:11px; letter-spacing:0.2em; text-transform:uppercase; color:#8A9284; margin-bottom:8px;">
      Submission Reference Code
    </div>
    <div style="font-size:24px; letter-spacing:0.14em; font-weight:800; color:#AEDD00; font-family:monospace;">
      {$safeCode}
    </div>
  </div>

  <table style="width:100%; border-collapse:collapse; margin-bottom:20px;">
    <tr>
      <td style="padding:6px 0; color:#8A9284; font-size:12px;">Initiative</td>
      <td style="padding:6px 0; color:#FFFFFF; font-size:13px; font-weight:600; text-align:right;">{$safeProject}</td>
    </tr>
    <tr>
      <td style="padding:6px 0; color:#8A9284; font-size:12px;">Grade</td>
      <td style="padding:6px 0; color:#FFFFFF; font-size:13px; text-align:right;">{$safeGrade}</td>
    </tr>
    <tr>
      <td style="padding:6px 0; color:#8A9284; font-size:12px;">First Workshop</td>
      <td style="padding:6px 0; color:#AEDD00; font-size:13px; font-weight:600; text-align:right;">25 January 2027</td>
    </tr>
  </table>

  <div style="background:#0E120C; border-left:3px solid #AEDD00; padding:12px 14px; font-size:13px; line-height:1.55; color:#D5DACF; margin-bottom:20px;">
    <strong>What happens next?</strong><br />
    Our review committee will inspect your submitted Google Drive folder. Selected participants will be contacted by email or WhatsApp ahead of the free photography workshop on <strong>25 January 2027</strong>.
  </div>

  <p style="font-size:12px; line-height:1.6; color:#8A9284; margin:0;">
    ICT Club, Bandaranayaka Maha Vidyalaya – Kegalle.
  </p>
</div>
HTML;

        $text = "{$params['projectName']} — Submission Received (InfraX 2027)\n\n"
            . "Student: {$params['fullName']} ({$params['grade']})\n"
            . "Reference Code: {$params['referenceCode']}\n"
            . "First Workshop: 25 January 2027\n\n"
            . "Our review committee will review your submitted Google Drive folder and notify selected students ahead of the free workshop.\n"
            . "ICT Club, Bandaranayaka Maha Vidyalaya - Kegalle.";

        return self::sendTransactionalEmail($params['toEmail'], $subject, $html, $text);
    }
}
