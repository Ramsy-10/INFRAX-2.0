import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { requireAdminMiddleware, type AuthenticatedAdminRequest } from './adminAuth.ts';
import {
  adminCreateAnnouncement,
  adminDeleteAnnouncement,
  adminGetParticipantOverview,
  adminUpdateRegistrationStatus,
  adminUpdateSubmissionReview,
  COMPETITION_CATALOG_RULES,
  getPublicCompetitionAnnouncements,
  getSubmissionFileForDownload,
  getSubmissionSettingsForCompetition,
  lookupRegistrationForSubmission,
  submitEntryByRegistrationVerification,
  upsertCompetitionSubmissionSettings,
  type RegistrationStatus,
  type SubmissionStatus,
} from './participantDb.ts';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024, // 25 MB max
    files: 1,
  },
});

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

function csvCell(val: string | number): string {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function sanitizeDownloadFilename(raw: string): string {
  return raw.replace(/["\\\r\n;]/g, '_').slice(0, 140) || 'submission-file';
}

export const participantRouter = Router();

// ============================================================================
// PUBLIC COMPETITION REGISTRATION & SUBMISSION ROUTES (NO ACCOUNT REQUIRED)
// ============================================================================

participantRouter.get('/api/participant/public-submission-settings', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  const map: Record<
    string,
    {
      submissionOpen: boolean;
      submissionDeadlineIso: string | null;
      submissionInstructions: string;
      allowReplacement: boolean;
    }
  > = {};
  for (const compId of Object.keys(COMPETITION_CATALOG_RULES)) {
    map[compId] = getSubmissionSettingsForCompetition(compId);
  }
  res.json({ settings: map });
});

participantRouter.get(
  '/api/participant/public-competition-info/:competitionId',
  (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const competitionId = String(req.params.competitionId || '').trim();
    if (!COMPETITION_CATALOG_RULES[competitionId]) {
      res.status(404).json({ error: 'Competition not found.' });
      return;
    }
    res.json({
      settings: getSubmissionSettingsForCompetition(competitionId),
      announcements: getPublicCompetitionAnnouncements(competitionId),
    });
  }
);

participantRouter.post('/api/participant/register', (_req: Request, res: Response) => {
  res.status(410).json({
    error:
      'Legacy registration endpoint has been retired. Please register through the official InfraX 2027 portal at /register.',
  });
});

participantRouter.post('/api/participant/submission-lookup', (req: Request, res: Response) => {
  const ip = getClientIp(req);
  if (isIpRateLimited(`sub_lookup:${ip}`, 25, 15 * 60 * 1000)) {
    res.status(429).json({
      error: 'Too many lookup requests. Please wait a few minutes and try again.',
    });
    return;
  }

  const body = (req.body ?? {}) as {
    competitionId?: unknown;
    registrationCode?: unknown;
    email?: unknown;
  };

  const result = lookupRegistrationForSubmission({
    competitionId: typeof body.competitionId === 'string' ? body.competitionId.trim() : undefined,
    registrationCode: typeof body.registrationCode === 'string' ? body.registrationCode : '',
    email: typeof body.email === 'string' ? body.email : '',
  });

  if (result.ok === false) {
    res.status(result.status).json({ error: result.reason });
    return;
  }

  res.json({
    ok: true,
    registration: result.registration,
  });
});

participantRouter.post(
  '/api/participant/submissions/submit',
  (req: Request, res: Response, next: NextFunction) => {
    const ip = getClientIp(req);
    if (isIpRateLimited(`sub_upload:${ip}`, 20, 15 * 60 * 1000)) {
      res.status(429).json({
        error: 'Too many submission requests. Please wait a few minutes and try again.',
      });
      return;
    }

    upload.single('file')(req, res, (err: unknown) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          res.status(413).json({ error: 'Uploaded file exceeds the 25 MB size limit.' });
          return;
        }
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Unable to process uploaded file.',
        });
        return;
      }
      next();
    });
  },
  (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      competitionId?: unknown;
      registrationCode?: unknown;
      email?: unknown;
      linkUrl?: unknown;
      notes?: unknown;
    };

    const result = submitEntryByRegistrationVerification({
      competitionId: typeof body.competitionId === 'string' ? body.competitionId.trim() : undefined,
      registrationCode: typeof body.registrationCode === 'string' ? body.registrationCode : '',
      email: typeof body.email === 'string' ? body.email : '',
      linkUrl: typeof body.linkUrl === 'string' ? body.linkUrl : '',
      notes: typeof body.notes === 'string' ? body.notes : '',
      file: req.file
        ? {
            originalname: req.file.originalname,
            mimetype: req.file.mimetype,
            size: req.file.size,
            buffer: req.file.buffer,
          }
        : null,
    });

    if (result.ok === false) {
      res.status(result.status).json({ error: result.reason });
      return;
    }

    res.json({ ok: true, submission: result.submission });
  }
);

participantRouter.get('/api/participant/submissions/:submissionId/file', (req: Request, res: Response) => {
  const token = typeof req.query.token === 'string' ? req.query.token : '';
  const fileInfo = getSubmissionFileForDownload({
    submissionId: String(req.params.submissionId || ''),
    token,
    isAdmin: false,
  });

  if (!fileInfo) {
    res.status(403).json({ error: 'Invalid or expired download link. Please verify your Registration ID again.' });
    return;
  }

  res.setHeader('Content-Type', fileInfo.fileMime);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${sanitizeDownloadFilename(fileInfo.fileName)}"`
  );
  res.sendFile(fileInfo.filePath);
});

// ============================================================================
// ADMIN REGISTRATION & SUBMISSION MANAGEMENT ROUTES
// ============================================================================

participantRouter.get(
  '/api/admin/participants/overview',
  requireAdminMiddleware,
  (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const competitionId =
      typeof req.query.competitionId === 'string' ? req.query.competitionId : '';
    const registrationStatus = typeof req.query.status === 'string' ? req.query.status : '';

    const data = adminGetParticipantOverview({
      search,
      competitionId,
      registrationStatus,
    });
    res.json(data);
  }
);

participantRouter.patch(
  '/api/admin/participants/registrations/:id/status',
  requireAdminMiddleware,
  (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as { status?: unknown };
      const status = typeof body.status === 'string' ? (body.status as RegistrationStatus) : 'Confirmed';
      adminUpdateRegistrationStatus(String(req.params.id), status);
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to update registration status.',
      });
    }
  }
);

participantRouter.patch(
  '/api/admin/participants/submissions/:id',
  requireAdminMiddleware,
  (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        status?: unknown;
        adminFeedback?: unknown;
        allowReplace?: unknown;
      };
      const status =
        typeof body.status === 'string' ? (body.status as SubmissionStatus) : 'Submitted';
      const submission = adminUpdateSubmissionReview({
        submissionId: String(req.params.id),
        status,
        adminFeedback: typeof body.adminFeedback === 'string' ? body.adminFeedback : undefined,
        allowReplace: typeof body.allowReplace === 'boolean' ? body.allowReplace : undefined,
      });
      res.json({ ok: true, submission });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to update submission review.',
      });
    }
  }
);

participantRouter.get(
  '/api/admin/participants/submissions/:id/file',
  requireAdminMiddleware,
  (req: Request, res: Response) => {
    const fileInfo = getSubmissionFileForDownload({
      submissionId: String(req.params.id || ''),
      isAdmin: true,
    });
    if (!fileInfo) {
      res.status(404).json({ error: 'Submitted file not found.' });
      return;
    }
    res.setHeader('Content-Type', fileInfo.fileMime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${sanitizeDownloadFilename(fileInfo.fileName)}"`
    );
    res.sendFile(fileInfo.filePath);
  }
);

participantRouter.put(
  '/api/admin/participants/submission-settings/:competitionId',
  requireAdminMiddleware,
  (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        submissionOpen?: unknown;
        submissionDeadlineIso?: unknown;
        submissionInstructions?: unknown;
        allowReplacement?: unknown;
      };
      const updated = upsertCompetitionSubmissionSettings({
        competitionId: String(req.params.competitionId || ''),
        submissionOpen: Boolean(body.submissionOpen),
        submissionDeadlineIso:
          typeof body.submissionDeadlineIso === 'string' ? body.submissionDeadlineIso : null,
        submissionInstructions:
          typeof body.submissionInstructions === 'string' ? body.submissionInstructions : '',
        allowReplacement:
          typeof body.allowReplacement === 'boolean' ? body.allowReplacement : true,
      });
      res.json({ ok: true, settings: updated });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to save submission settings.',
      });
    }
  }
);

participantRouter.post(
  '/api/admin/participants/announcements',
  requireAdminMiddleware,
  (req: AuthenticatedAdminRequest, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        competitionId?: unknown;
        title?: unknown;
        message?: unknown;
      };
      const announcement = adminCreateAnnouncement({
        competitionId: typeof body.competitionId === 'string' ? body.competitionId : null,
        title: typeof body.title === 'string' ? body.title : '',
        message: typeof body.message === 'string' ? body.message : '',
        createdBy: req.adminUser?.email || 'admin',
      });
      res.status(201).json({ ok: true, announcement });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to create announcement.',
      });
    }
  }
);

participantRouter.delete(
  '/api/admin/participants/announcements/:id',
  requireAdminMiddleware,
  (req: Request, res: Response) => {
    adminDeleteAnnouncement(String(req.params.id || ''));
    res.json({ ok: true });
  }
);

participantRouter.get(
  '/api/admin/participants/export-csv',
  requireAdminMiddleware,
  (req: Request, res: Response) => {
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const competitionId =
      typeof req.query.competitionId === 'string' ? req.query.competitionId : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';

    const data = adminGetParticipantOverview({
      search,
      competitionId,
      registrationStatus: status,
    });

    const header = [
      'Registration ID',
      'Full Name',
      'Email',
      'School',
      'Grade',
      'Contact Number',
      'Competition',
      'Category',
      'Format',
      'Team Name',
      'Registration Status',
      'Submission Status',
      'Submission Link',
      'Submission File',
      'Registered At',
    ].join(',');

    const lines = data.registrations.map((reg) =>
      [
        csvCell(reg.registrationCode),
        csvCell(reg.participant.fullName),
        csvCell(reg.participant.email),
        csvCell(reg.participant.school),
        csvCell(reg.participant.grade),
        csvCell(reg.participant.contactNumber),
        csvCell(reg.competitionTitle),
        csvCell(reg.category),
        csvCell(reg.participationType),
        csvCell(reg.teamName),
        csvCell(reg.status),
        csvCell(reg.submission?.status ?? 'Not Submitted'),
        csvCell(reg.submission?.linkUrl ?? ''),
        csvCell(reg.submission?.fileName ?? ''),
        csvCell(reg.createdAt),
      ].join(',')
    );

    const csvContent = [header, ...lines].join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="infrax-registrations.csv"'
    );
    res.send(csvContent);
  }
);
