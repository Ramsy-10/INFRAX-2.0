import nodemailer from 'nodemailer';

export interface EmailDeliveryStatus {
  configured: boolean;
  provider: 'resend' | 'smtp' | null;
}

export function getEmailDeliveryStatus(): EmailDeliveryStatus {
  if (process.env.RESEND_API_KEY && process.env.RESEND_API_KEY.trim()) {
    return { configured: true, provider: 'resend' };
  }
  if (
    process.env.SMTP_HOST &&
    process.env.SMTP_USER &&
    process.env.SMTP_PASS &&
    process.env.SMTP_HOST.trim() &&
    process.env.SMTP_USER.trim()
  ) {
    return { configured: true, provider: 'smtp' };
  }
  return { configured: false, provider: null };
}

async function dispatchEmail(params: {
  toEmail: string;
  subject: string;
  textBody: string;
  htmlBody: string;
  fromFallbackName: string;
}): Promise<void> {
  const status = getEmailDeliveryStatus();
  if (!status.configured) {
    throw new Error('EMAIL_NOT_CONFIGURED');
  }

  if (status.provider === 'resend') {
    const apiKey = process.env.RESEND_API_KEY!.trim();
    const fromEmail =
      process.env.VOTING_FROM_EMAIL?.trim() || `${params.fromFallbackName} <onboarding@resend.dev>`;

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [params.toEmail],
        subject: params.subject,
        text: params.textBody,
        html: params.htmlBody,
      }),
    });

    if (!response.ok) {
      const errBody = (await response.json().catch(() => null)) as
        | { message?: string; name?: string }
        | null;
      const reason = errBody?.message || `HTTP ${response.status}`;
      if (response.status === 403 && reason.toLowerCase().includes('verify a domain')) {
        throw new Error(
          `RESEND_DELIVERY_ERROR: ${reason} Configure a verified sender domain in VOTING_FROM_EMAIL to send emails to external student addresses.`
        );
      }
      throw new Error(`RESEND_DELIVERY_ERROR: ${reason}`);
    }
    return;
  }

  const port = Number(process.env.SMTP_PORT || '587');
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST!.trim(),
    port,
    secure,
    auth: {
      user: process.env.SMTP_USER!.trim(),
      pass: process.env.SMTP_PASS!,
    },
  });

  const fromEmail =
    process.env.SMTP_FROM?.trim() ||
    process.env.VOTING_FROM_EMAIL?.trim() ||
    process.env.SMTP_USER!.trim();

  await transporter.sendMail({
    from: fromEmail,
    to: params.toEmail,
    subject: params.subject,
    text: params.textBody,
    html: params.htmlBody,
  });
}

export async function sendVotingOtpEmail(params: {
  toEmail: string;
  otpCode: string;
  schoolName: string;
  expiresInMinutes: number;
}): Promise<void> {
  const subject = 'InfraX Short Film Voting — Your 6-Digit Verification Code';
  const textBody = [
    'InfraX — Short Film Competition (People’s Choice)',
    'Organized by ICT Club, Bandaranayaka Maha Vidyalaya – Kegalle',
    '',
    `School: ${params.schoolName}`,
    `Your 6-digit verification code is: ${params.otpCode}`,
    '',
    `This code expires in ${params.expiresInMinutes} minutes and can only be used once.`,
    'If you did not request this verification code, you can ignore this email.',
  ].join('\n');

  const htmlBody = `
    <div style="background:#050505;color:#ffffff;font-family:Arial,Helvetica,sans-serif;padding:32px 24px;">
      <div style="max-width:520px;margin:0 auto;border:1px solid #262626;background:#111111;padding:32px;">
        <p style="margin:0;font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#AEDD00;font-weight:700;">
          INFRAX · SHORT FILM VOTING
        </p>
        <h1 style="margin:12px 0 0;font-size:22px;color:#ffffff;font-weight:700;">
          Email Verification Code
        </h1>
        <p style="margin:12px 0 0;font-size:14px;line-height:1.6;color:#A0A0A0;">
          Use the six-digit verification code below to verify your eligibility for <strong style="color:#ffffff;">${escapeHtml(params.schoolName)}</strong> and cast your Short Film vote.
        </p>
        <div style="margin:24px 0;padding:18px 20px;border:1px solid #AEDD00;background:#050505;text-align:center;">
          <span style="font-family:monospace;font-size:32px;letter-spacing:0.28em;font-weight:700;color:#AEDD00;">
            ${escapeHtml(params.otpCode)}
          </span>
        </div>
        <p style="margin:0;font-size:12px;line-height:1.6;color:#A0A0A0;">
          This code expires in ${params.expiresInMinutes} minutes. One verified email address may cast one vote.
        </p>
      </div>
    </div>
  `;

  await dispatchEmail({
    toEmail: params.toEmail,
    subject,
    textBody,
    htmlBody,
    fromFallbackName: 'InfraX Voting',
  });
}

export async function sendRegistrationConfirmationEmail(params: {
  toEmail: string;
  fullName: string;
  registrationCode: string;
  competitionTitle: string;
  category: string;
  school: string;
  participationType?: string;
  teamName?: string;
  competitionUrl?: string;
}): Promise<void> {
  const subject = `InfraX 2027 Registration Confirmed — ${params.competitionTitle} (${params.registrationCode})`;
  const nextStepsNote = params.competitionUrl
    ? `Please keep your Registration ID (${params.registrationCode}) for verification and event updates. You can review guidelines and competition updates at ${params.competitionUrl}`
    : `Please keep your Registration ID (${params.registrationCode}) for verification and competition updates on the InfraX 2027 website.`;

  const textBody = [
    'InfraX 2027 — Official Registration Confirmation',
    'Organized by the ICT Club, Bandaranayaka Maha Vidyalaya – Kegalle',
    '',
    `Registration ID: ${params.registrationCode}`,
    `Competition: ${params.competitionTitle}`,
    `Category: ${params.category}${params.participationType ? ` · ${params.participationType}` : ''}`,
    `Participant / Team Leader: ${params.fullName}`,
    `School: ${params.school}`,
    ...(params.teamName ? [`Team Name: ${params.teamName}`] : []),
    '',
    'Status: Pending Verification by InfraX 2027 Organizers',
    nextStepsNote,
  ].join('\n');

  const htmlBody = `
    <div style="background:#08090A;color:#E8E8E5;font-family:Arial,Helvetica,sans-serif;padding:32px 24px;">
      <div style="max-width:560px;margin:0 auto;border:1px solid #26292E;background:#131518;padding:32px;border-radius:10px;">
        <p style="margin:0;font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#AEDD00;font-weight:700;">
          INFRAX 2027 · REGISTRATION CONFIRMED
        </p>
        <h1 style="margin:12px 0 0;font-size:22px;color:#FFFFFF;font-weight:700;">
          ${escapeHtml(params.competitionTitle)}
        </h1>
        <p style="margin:10px 0 0;font-size:14px;line-height:1.6;color:#C6CACD;">
          Hello <strong style="color:#FFFFFF;">${escapeHtml(params.fullName)}</strong>, your registration for <strong style="color:#FFFFFF;">${escapeHtml(params.competitionTitle)}</strong> (${escapeHtml(params.category)}) has been recorded in the InfraX 2027 portal.
        </p>
        <div style="margin:22px 0;padding:18px;border:1px solid #2E3238;background:#08090A;border-radius:8px;">
          <p style="margin:0 0 6px;font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#85898C;">
            Official Registration ID
          </p>
          <p style="margin:0 0 14px;font-family:monospace;font-size:22px;font-weight:700;color:#AEDD00;letter-spacing:0.04em;">
            ${escapeHtml(params.registrationCode)}
          </p>
          <p style="margin:0;font-size:13px;color:#C6CACD;">
            School: <strong style="color:#FFFFFF;">${escapeHtml(params.school)}</strong>
          </p>
          ${
            params.participationType
              ? `<p style="margin:4px 0 0;font-size:13px;color:#C6CACD;">Format: <strong style="color:#FFFFFF;">${escapeHtml(params.participationType)}</strong></p>`
              : ''
          }
          ${
            params.teamName
              ? `<p style="margin:4px 0 0;font-size:13px;color:#C6CACD;">Team Name: <strong style="color:#FFFFFF;">${escapeHtml(params.teamName)}</strong></p>`
              : ''
          }
        </div>
        <p style="margin:0 0 10px;font-size:13px;line-height:1.6;color:#C6CACD;">
          <strong style="color:#FFFFFF;">Next Steps:</strong> Your entry is currently marked as <em>Pending Verification</em>. Our organizing committee will verify school and competition eligibility prior to the event.
        </p>
        <p style="margin:0;font-size:13px;line-height:1.6;color:#85898C;">
          ${escapeHtml(nextStepsNote)}
        </p>
        <div style="margin-top:24px;padding-top:16px;border-top:1px solid #26292E;font-size:11px;color:#85898C;">
          ICT Club · Bandaranayaka Maha Vidyalaya, Kegalle · InfraX 2027
        </div>
      </div>
    </div>
  `;

  await dispatchEmail({
    toEmail: params.toEmail,
    subject,
    textBody,
    htmlBody,
    fromFallbackName: 'InfraX 2027 Registration',
  });
}

export async function sendFrameforwardConfirmationEmail(params: {
  toEmail: string;
  fullName: string;
  referenceCode: string;
  projectName: string;
  grade: number;
  portalUrl?: string;
}): Promise<void> {
  const subject = `${params.projectName} Submission Received — ${params.referenceCode}`;
  const textBody = [
    `${params.projectName} — InfraX 2027 Photography Initiative`,
    'Organized by the ICT Club, Bandaranayaka Maha Vidyalaya – Kegalle',
    '',
    `Submission Reference ID: ${params.referenceCode}`,
    `Student Name: ${params.fullName}`,
    `Grade: Grade ${params.grade}`,
    '',
    'Status: Received for Committee Review',
    'Please ensure your submitted Google Drive folder sharing remains set to "Anyone with the link" (Viewer) until selection reviews are completed.',
    ...(params.portalUrl ? [`Initiative Page: ${params.portalUrl}`] : []),
  ].join('\n');

  const htmlBody = `
    <div style="background:#080A08;color:#F4F5F0;font-family:Arial,Helvetica,sans-serif;padding:32px 24px;">
      <div style="max-width:560px;margin:0 auto;border:1px solid #26292E;background:#151715;padding:32px;border-radius:10px;">
        <p style="margin:0;font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#AEDD00;font-weight:700;">
          INFRAX 2027 · ${escapeHtml(params.projectName)}
        </p>
        <h1 style="margin:12px 0 0;font-size:22px;color:#F4F5F0;font-weight:700;">
          Photography Submission Received
        </h1>
        <p style="margin:10px 0 0;font-size:14px;line-height:1.6;color:#D1D4CC;">
          Hello <strong style="color:#F4F5F0;">${escapeHtml(params.fullName)}</strong> (Grade ${params.grade}), your photography folder link has been received by the Bandaranayaka Maha Vidyalaya ICT Club organizing committee.
        </p>
        <div style="margin:22px 0;padding:18px;border:1px solid #2E3238;background:#080A08;border-radius:8px;">
          <p style="margin:0 0 6px;font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#92978F;">
            Submission Reference ID
          </p>
          <p style="margin:0;font-family:monospace;font-size:22px;font-weight:700;color:#AEDD00;letter-spacing:0.04em;">
            ${escapeHtml(params.referenceCode)}
          </p>
        </div>
        <p style="margin:0;font-size:13px;line-height:1.6;color:#D1D4CC;">
          Please keep your Google Drive folder permission set to <strong>Anyone with the link (Viewer)</strong> so reviewers can view your photographs.
        </p>
      </div>
    </div>
  `;

  await dispatchEmail({
    toEmail: params.toEmail,
    subject,
    textBody,
    htmlBody,
    fromFallbackName: `InfraX ${params.projectName}`,
  });
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
