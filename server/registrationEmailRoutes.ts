import { Router, type Request, type Response } from 'express';
import { requireAdminMiddleware } from './adminAuth.ts';
import {
  getEmailDeliveryStatus,
  sendFrameforwardConfirmationEmail,
  sendRegistrationConfirmationEmail,
} from './mailer.ts';

const ipBuckets = new Map<string, number[]>();

function isIpRateLimited(ip: string, maxHits: number, windowMs: number): boolean {
  const now = Date.now();
  const hits = (ipBuckets.get(ip) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= maxHits) {
    ipBuckets.set(ip, hits);
    return true;
  }
  hits.push(now);
  ipBuckets.set(ip, hits);
  return false;
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

interface EmailDispatchBody {
  registrationCode: string;
  competitionTitle: string;
  registrationCategory: string;
  participationType?: string;
  participantName: string;
  participantEmail: string;
  schoolName: string;
  teamName?: string;
  competitionSlug?: string;
}

function parseEmailBody(raw: unknown): { ok: true; data: EmailDispatchBody } | { ok: false; error: string } {
  const body = (raw ?? {}) as Record<string, unknown>;
  const registrationCode =
    typeof body.registrationCode === 'string' ? body.registrationCode.trim() : '';
  const competitionTitle =
    typeof body.competitionTitle === 'string' ? body.competitionTitle.trim() : '';
  const registrationCategory =
    typeof body.registrationCategory === 'string' ? body.registrationCategory.trim() : '';
  const participationType =
    typeof body.participationType === 'string' ? body.participationType.trim() : undefined;
  const participantName =
    typeof body.participantName === 'string' ? body.participantName.trim() : '';
  const participantEmail =
    typeof body.participantEmail === 'string' ? body.participantEmail.trim().toLowerCase() : '';
  const schoolName =
    typeof body.schoolName === 'string' ? body.schoolName.trim() : '';
  const teamName =
    typeof body.teamName === 'string' && body.teamName.trim() ? body.teamName.trim() : undefined;
  const competitionSlug =
    typeof body.competitionSlug === 'string' && body.competitionSlug.trim()
      ? body.competitionSlug.trim()
      : undefined;

  const isNewFormat = /^(GD|SF|PD|WD|IQ|DB|VE) [1-9][0-9]*$/.test(registrationCode);
  const isLegacyFormat = /^IX27-[A-Z]{2,4}-\d{4,6}$/.test(registrationCode);
  if (!isNewFormat && !isLegacyFormat) {
    return { ok: false, error: 'Valid InfraX 2027 Registration ID is required.' };
  }
  if (!competitionTitle || competitionTitle.length > 140) {
    return { ok: false, error: 'Competition title is required.' };
  }
  if (!registrationCategory || registrationCategory.length > 60) {
    return { ok: false, error: 'Registration category is required.' };
  }
  if (!participantName || participantName.length > 140) {
    return { ok: false, error: 'Participant name is required.' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(participantEmail) || participantEmail.length > 160) {
    return { ok: false, error: 'Valid participant email address is required.' };
  }
  if (!schoolName || schoolName.length > 160) {
    return { ok: false, error: 'School name is required.' };
  }

  return {
    ok: true,
    data: {
      registrationCode,
      competitionTitle,
      registrationCategory,
      participationType,
      participantName,
      participantEmail,
      schoolName,
      teamName,
      competitionSlug,
    },
  };
}

async function handleDispatch(req: Request, res: Response): Promise<void> {
  const parsed = parseEmailBody(req.body);
  if (parsed.ok === false) {
    res.status(400).json({ sent: false, configured: false, provider: 'none', error: parsed.error });
    return;
  }

  const mailStatus = getEmailDeliveryStatus();
  if (!mailStatus.configured || !mailStatus.provider) {
    res.status(200).json({
      sent: false,
      configured: false,
      provider: 'none',
      error: 'Email delivery credentials are not configured on the server yet.',
    });
    return;
  }

  const { data } = parsed;
  const origin = process.env.APP_URL?.trim() || `${req.protocol}://${req.get('host')}`;
  const competitionUrl = data.competitionSlug
    ? `${origin.replace(/\/$/, '')}/competitions/${encodeURIComponent(data.competitionSlug)}`
    : `${origin.replace(/\/$/, '')}/competitions`;

  try {
    await sendRegistrationConfirmationEmail({
      toEmail: data.participantEmail,
      fullName: data.participantName,
      registrationCode: data.registrationCode,
      competitionTitle: data.competitionTitle,
      category: data.registrationCategory,
      school: data.schoolName,
      participationType: data.participationType,
      teamName: data.teamName,
      competitionUrl,
    });

    res.status(200).json({
      sent: true,
      configured: true,
      provider: mailStatus.provider,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to send confirmation email.';
    console.warn(`Registration email dispatch skipped (${data.registrationCode}):`, message);
    res.status(200).json({
      sent: false,
      configured: true,
      provider: mailStatus.provider,
      error: message.slice(0, 380),
    });
  }
}

export const registrationEmailRouter = Router();

registrationEmailRouter.post('/api/registration/send-confirmation', async (req: Request, res: Response) => {
  const ip = getClientIp(req);
  if (isIpRateLimited(`reg_email:${ip}`, 25, 15 * 60 * 1000)) {
    res.status(429).json({
      sent: false,
      configured: true,
      provider: getEmailDeliveryStatus().provider ?? 'none',
      error: 'Too many confirmation email requests. Saved for admin retry.',
    });
    return;
  }
  await handleDispatch(req, res);
});

registrationEmailRouter.post(
  '/api/admin/registration/retry-email',
  requireAdminMiddleware,
  async (req: Request, res: Response) => {
    await handleDispatch(req, res);
  }
);

registrationEmailRouter.post('/api/frameforward/send-confirmation', async (req: Request, res: Response) => {
  const ip = getClientIp(req);
  if (isIpRateLimited(`ff_email:${ip}`, 25, 15 * 60 * 1000)) {
    res.status(429).json({
      sent: false,
      configured: true,
      provider: getEmailDeliveryStatus().provider ?? 'none',
      error: 'Too many confirmation email requests.',
    });
    return;
  }

  const raw = (req.body ?? {}) as Record<string, unknown>;
  const referenceCode =
    typeof raw.referenceCode === 'string' ? raw.referenceCode.trim() : '';
  const projectName =
    typeof raw.projectName === 'string' && raw.projectName.trim()
      ? raw.projectName.trim().slice(0, 80)
      : 'FRAMEFORWARD';
  const fullName = typeof raw.fullName === 'string' ? raw.fullName.trim() : '';
  const email = typeof raw.email === 'string' ? raw.email.trim().toLowerCase() : '';
  const grade = Math.trunc(Number(raw.grade));

  if (!/^FF-2027-\d{4,}$/.test(referenceCode)) {
    res.status(400).json({ sent: false, configured: false, provider: 'none', error: 'Invalid reference code.' });
    return;
  }
  if (!fullName || fullName.length > 120) {
    res.status(400).json({ sent: false, configured: false, provider: 'none', error: 'Full name is required.' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
    res.status(400).json({ sent: false, configured: false, provider: 'none', error: 'Valid email is required.' });
    return;
  }
  if (!Number.isInteger(grade) || grade < 8 || grade > 13) {
    res.status(400).json({ sent: false, configured: false, provider: 'none', error: 'Valid grade (8-13) is required.' });
    return;
  }

  const mailStatus = getEmailDeliveryStatus();
  if (!mailStatus.configured || !mailStatus.provider) {
    res.status(200).json({
      sent: false,
      configured: false,
      provider: 'none',
      error: 'Email delivery credentials are not configured on the server yet.',
    });
    return;
  }

  const origin = process.env.APP_URL?.trim() || `${req.protocol}://${req.get('host')}`;
  const portalUrl = `${origin.replace(/\/$/, '')}/frameforward`;

  try {
    await sendFrameforwardConfirmationEmail({
      toEmail: email,
      fullName,
      referenceCode,
      projectName,
      grade,
      portalUrl,
    });
    res.status(200).json({
      sent: true,
      configured: true,
      provider: mailStatus.provider,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to send confirmation email.';
    console.warn(`FRAMEFORWARD confirmation email skipped (${referenceCode}):`, message);
    res.status(200).json({
      sent: false,
      configured: true,
      provider: mailStatus.provider,
      error: message.slice(0, 380),
    });
  }
});

