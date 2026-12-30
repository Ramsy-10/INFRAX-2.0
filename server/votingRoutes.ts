import { Router, type Request, type Response } from 'express';
import {
  assertFreshAdminReauth,
  checkFirestoreVoterLockExists,
  fetchFirestoreShortFilmVotesForAdmin,
  fetchVotingSnapshotFromFirestore,
  requireAdminMiddleware,
  resetFirestoreVotingCollectionsForAdmin,
  verifyFirebaseGoogleVoterToken,
  type AuthenticatedAdminRequest,
} from './adminAuth.ts';
import { getHostSchoolLogoUrl } from './schoolLogoDb.ts';
import {
  ALREADY_VOTED_PUBLIC_MESSAGE,
  addApprovedVoters,
  addInvitedSchool,
  castGoogleVerifiedVote,
  computeVotingStatus,
  createSubmission,
  deleteApprovedVoter,
  deleteInvitedSchool,
  deleteSchoolLogo,
  deleteSubmission,
  getAdminSubmissionsWithScores,
  getPublicResultsSummary,
  getPublicSubmissions,
  getSchoolLogo,
  getSubmissionThumbnail,
  getVotingDailyActivity,
  getVotingSettings,
  hasGoogleUserVoted,
  hydrateVotingFromFirestore,
  listApprovedVoters,
  listInvitedSchools,
  listRecordedVotes,
  listVotingAuditLogs,
  maskEmail,
  recordVotingAuditLog,
  resetAllVotingDataOnly,
  saveSchoolLogo,
  saveSubmissionThumbnail,
  syncFirestoreVotesIntoSqlite,
  updateInvitedSchool,
  updateSubmission,
  updateVotingSettings,
  validateGoogleVotePreflight,
  type EligibilityMode,
} from './votingDb.ts';

// Sliding-window IP rate limiter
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

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token || null;
}

function csvCell(val: string | number): string {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export const votingRouter = Router();

const PUBLIC_HYDRATE_TTL_MS = 4000;
let lastPublicHydrateMs = 0;
let inflightPublicHydrate: Promise<void> | null = null;

function invalidateVotingHydrationCache(): void {
  lastPublicHydrateMs = 0;
}

async function ensureVotingHydratedFromFirestore(options?: {
  adminToken?: string | null;
  force?: boolean;
}): Promise<void> {
  const now = Date.now();
  const hasAdmin = Boolean(options?.adminToken);
  if (!hasAdmin && !options?.force && now - lastPublicHydrateMs < PUBLIC_HYDRATE_TTL_MS) {
    return;
  }

  if (!hasAdmin && inflightPublicHydrate) {
    await inflightPublicHydrate;
    return;
  }

  const run = (async () => {
    const snapshot = await fetchVotingSnapshotFromFirestore(options?.adminToken);
    hydrateVotingFromFirestore(snapshot);
    lastPublicHydrateMs = Date.now();
  })();

  if (!hasAdmin) {
    inflightPublicHydrate = run;
    try {
      await run;
    } finally {
      inflightPublicHydrate = null;
    }
  } else {
    await run;
  }
}

// ============================================================================
// PUBLIC VOTING ROUTES (Firebase Google Sign-In)
// ============================================================================

votingRouter.get('/api/voting/public-state', async (_req: Request, res: Response) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');

    await ensureVotingHydratedFromFirestore();

    const settings = getVotingSettings();
    const votingStatus = computeVotingStatus(settings);
    const submissions = getPublicSubmissions();
    const eligibleSchools = listInvitedSchools(true).map((s) => ({
      id: s.id,
      schoolName: s.schoolName,
      logoUrl: s.logoUrl || null,
    }));
    const hostFromInvited = listInvitedSchools(false).find(
      (s) =>
        s.logoUrl &&
        s.schoolName.trim().toLowerCase().includes('bandaranayaka maha vidyalaya')
    );
    const hostSchoolLogoUrl = getHostSchoolLogoUrl() || hostFromInvited?.logoUrl || null;

    const publicResultsVisible = Boolean(settings.publicResultsVisible);

    res.json({
      votingStatus,
      isOpen: votingStatus === 'open',
      opensAt: settings.opensAt,
      closesAt: settings.closesAt,
      eligibilityMode: settings.eligibilityMode,
      publicResultsVisible,
      publicResults: publicResultsVisible ? getPublicResultsSummary() : null,
      theme: settings.theme,
      serverNow: new Date().toISOString(),
      hostSchoolLogoUrl,
      eligibleSchools,
      submissions,
      session: {
        verified: false,
        maskedEmail: null,
        schoolName: null,
        hasVoted: false,
        votedFilmTitle: null,
        votedSchoolName: null,
      },
    });
  } catch (err) {
    console.error('Public voting state error:', err);
    res.status(503).json({
      error: 'The voting database is temporarily unavailable. Please try again shortly.',
    });
  }
});

votingRouter.get('/api/voting/thumbnails/:thumbId', (req: Request, res: Response) => {
  try {
    const thumb = getSubmissionThumbnail(String(req.params.thumbId || ''));
    if (!thumb) {
      res.status(404).send('Not found');
      return;
    }
    res.setHeader('Content-Type', thumb.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(Buffer.from(thumb.data));
  } catch (err) {
    console.error('Thumbnail fetch error:', err);
    res.status(503).send('Temporarily unavailable');
  }
});

votingRouter.get('/api/voting/school-logos/:logoId', (req: Request, res: Response) => {
  try {
    const logo = getSchoolLogo(String(req.params.logoId || ''));
    if (!logo) {
      res.status(404).send('Not found');
      return;
    }
    res.setHeader('Content-Type', logo.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(Buffer.from(logo.data));
  } catch (err) {
    console.error('School logo fetch error:', err);
    res.status(503).send('Temporarily unavailable');
  }
});

votingRouter.get('/api/voting/google-status', async (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  const ip = getClientIp(req);
  if (isIpRateLimited(`gstatus:${ip}`, 40, 15 * 60 * 1000)) {
    res.status(429).json({ error: 'Too many status requests. Please wait a moment.' });
    return;
  }

  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Google Sign-In authentication is required.' });
    return;
  }

  try {
    await ensureVotingHydratedFromFirestore();
    const voter = await verifyFirebaseGoogleVoterToken(token);
    const votedLocally = hasGoogleUserVoted({ uid: voter.uid, email: voter.email });
    const votedInFirestore = votedLocally
      ? true
      : await checkFirestoreVoterLockExists(voter.uid, token);

    const hasVoted = votedLocally || votedInFirestore;
    const votingStatus = computeVotingStatus(getVotingSettings());

    res.json({
      ok: true,
      hasVoted,
      votingStatus,
      maskedEmail: maskEmail(voter.email),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'GOOGLE_PROVIDER_REQUIRED' || msg === 'UNVERIFIED_GOOGLE_EMAIL') {
      res.status(403).json({
        error: 'Please sign in with a verified Google account to vote.',
      });
      return;
    }
    res.status(401).json({
      error: 'Your Google sign-in session expired or is invalid. Please sign in again.',
    });
  }
});

votingRouter.post('/api/voting/google-preflight', async (req: Request, res: Response) => {
  const ip = getClientIp(req);
  if (isIpRateLimited(`gpreflight:${ip}`, 30, 15 * 60 * 1000)) {
    res.status(429).json({ error: 'Too many requests. Please wait a moment.' });
    return;
  }

  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Please sign in with Google before confirming your vote.' });
    return;
  }

  const body = (req.body ?? {}) as { filmId?: unknown };
  const filmId = typeof body.filmId === 'string' ? body.filmId.trim() : '';
  if (!filmId || !/^[a-zA-Z0-9_-]{1,128}$/.test(filmId)) {
    res.status(400).json({ error: 'Please select a valid short film entry.' });
    return;
  }

  try {
    await ensureVotingHydratedFromFirestore({ force: true });
    const voter = await verifyFirebaseGoogleVoterToken(token);
    const firestoreAlreadyLocked = await checkFirestoreVoterLockExists(voter.uid, token);
    if (firestoreAlreadyLocked) {
      res.status(409).json({ error: ALREADY_VOTED_PUBLIC_MESSAGE });
      return;
    }

    const preflight = validateGoogleVotePreflight({
      uid: voter.uid,
      email: voter.email,
      filmId,
    });
    if (preflight.ok === false) {
      res.status(preflight.status).json({ error: preflight.reason });
      return;
    }

    res.json({
      ok: true,
      film: preflight.film,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'GOOGLE_PROVIDER_REQUIRED' || msg === 'UNVERIFIED_GOOGLE_EMAIL') {
      res.status(403).json({ error: 'A verified Google account is required to vote.' });
      return;
    }
    res.status(401).json({
      error: 'Your Google sign-in session expired or is invalid. Please sign in again.',
    });
  }
});

votingRouter.post('/api/voting/request-otp', (_req: Request, res: Response) => {
  res.status(410).json({
    error: 'Email OTP verification has been replaced by Google Sign-In.',
  });
});

votingRouter.post('/api/voting/verify-otp', (_req: Request, res: Response) => {
  res.status(410).json({
    error: 'Email OTP verification has been replaced by Google Sign-In.',
  });
});

votingRouter.post('/api/voting/cast', async (req: Request, res: Response) => {
  const ip = getClientIp(req);
  if (isIpRateLimited(`cast:${ip}`, 20, 15 * 60 * 1000)) {
    res.status(429).json({ error: 'Too many requests. Please wait a moment.' });
    return;
  }

  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({
      error: 'Google Sign-In authentication is required before submitting your vote.',
    });
    return;
  }

  const body = (req.body ?? {}) as { filmId?: unknown };
  const filmId = typeof body.filmId === 'string' ? body.filmId.trim() : '';
  if (!filmId || !/^[a-zA-Z0-9_-]{1,128}$/.test(filmId)) {
    res.status(400).json({ error: 'Please select a valid film submission.' });
    return;
  }

  try {
    await ensureVotingHydratedFromFirestore({ force: true });
    const voter = await verifyFirebaseGoogleVoterToken(token);
    const result = castGoogleVerifiedVote({
      uid: voter.uid,
      email: voter.email,
      filmId,
    });

    if (result.ok === false) {
      res.status(result.status).json({ error: result.reason });
      return;
    }

    res.json({
      ok: true,
      hasVoted: true,
      maskedEmail: maskEmail(voter.email),
      message: "Your vote has been successfully recorded for the InfraX 2027 People's Choice Award.",
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'GOOGLE_PROVIDER_REQUIRED' || msg === 'UNVERIFIED_GOOGLE_EMAIL') {
      res.status(403).json({ error: 'A verified Google account is required to cast a vote.' });
      return;
    }
    res.status(401).json({
      error: 'Your Google sign-in session expired or is invalid. Please sign in again.',
    });
  }
});

votingRouter.post('/api/voting/logout-session', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

// ============================================================================
// ADMIN VOTING MANAGEMENT ROUTES (Firebase Admin Auth Protected)
// ============================================================================

votingRouter.get(
  '/api/admin/voting/overview',
  requireAdminMiddleware,
  async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');

    const adminToken = extractBearerToken(req);
    if (adminToken) {
      await ensureVotingHydratedFromFirestore({ adminToken, force: true });
      const firestoreVotes = await fetchFirestoreShortFilmVotesForAdmin(adminToken);
      syncFirestoreVotesIntoSqlite(firestoreVotes);
    }

    const settings = getVotingSettings();
    const votingStatus = computeVotingStatus(settings);
    const submissions = getAdminSubmissionsWithScores();
    const schools = listInvitedSchools(false);
    const voters = listApprovedVoters();
    const voteRecords = listRecordedVotes(200);
    const auditLogs = listVotingAuditLogs(60);
    const dailyActivity = getVotingDailyActivity(14);

    res.json({
      settings,
      votingStatus,
      emailDelivery: {
        configured: true,
        provider: 'google' as const,
      },
      submissions,
      schools,
      voters,
      voteRecords,
      auditLogs,
      dailyActivity,
    });
  }
);

votingRouter.put(
  '/api/admin/voting/settings',
  requireAdminMiddleware,
  (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        isOpen?: boolean;
        opensAt?: string | null;
        closesAt?: string | null;
        eligibilityMode?: EligibilityMode;
        manualPaused?: boolean;
        publicResultsVisible?: boolean;
        theme?: {
          label?: string;
          title?: string;
          accentColor?: string;
          surfaceColor?: string;
        };
      };

      const mode: EligibilityMode =
        body.eligibilityMode === 'invited_school' ||
        body.eligibilityMode === 'approved_list' ||
        body.eligibilityMode === 'invitation_code' ||
        body.eligibilityMode === 'both'
          ? body.eligibilityMode
          : 'invited_school';

      const updated = updateVotingSettings({
        isOpen: Boolean(body.isOpen),
        opensAt: body.opensAt ?? null,
        closesAt: body.closesAt ?? null,
        eligibilityMode: mode,
        manualPaused: Boolean(body.manualPaused),
        publicResultsVisible:
          typeof body.publicResultsVisible === 'boolean'
            ? body.publicResultsVisible
            : undefined,
        theme: body.theme
          ? {
              label: typeof body.theme.label === 'string' ? body.theme.label : undefined,
              title: typeof body.theme.title === 'string' ? body.theme.title : undefined,
              accentColor:
                typeof body.theme.accentColor === 'string' ? body.theme.accentColor : undefined,
              surfaceColor:
                typeof body.theme.surfaceColor === 'string' ? body.theme.surfaceColor : undefined,
            }
          : undefined,
      });

      const actorEmail = (req as AuthenticatedAdminRequest).adminUser?.email ?? 'admin';
      const statusSummary = computeVotingStatus(updated);
      const scheduleParts = [
        updated.opensAt ? `Opens: ${updated.opensAt}` : null,
        updated.closesAt ? `Closes: ${updated.closesAt}` : null,
      ].filter(Boolean);
      recordVotingAuditLog(
        'Updated Voting Settings',
        actorEmail,
        `Status: ${statusSummary}${scheduleParts.length ? `, ${scheduleParts.join(', ')}` : ''}, Mode: ${updated.eligibilityMode}, ManualPaused: ${updated.manualPaused}, PublicResults: ${updated.publicResultsVisible}`
      );

      invalidateVotingHydrationCache();
      res.json({
        ok: true,
        settings: updated,
        votingStatus: statusSummary,
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to update voting settings.',
      });
    }
  }
);

votingRouter.post(
  '/api/admin/voting/submissions',
  requireAdminMiddleware,
  (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        schoolName?: string;
        schoolLogoUrl?: string | null;
        title?: string;
        description?: string;
        videoUrl?: string | null;
        thumbnailUrl?: string | null;
        enabled?: boolean;
        judgesScore?: number;
      };
      const submission = createSubmission({
        schoolName: body.schoolName ?? '',
        schoolLogoUrl: body.schoolLogoUrl,
        title: body.title ?? '',
        description: body.description,
        videoUrl: body.videoUrl,
        thumbnailUrl: body.thumbnailUrl,
        enabled: body.enabled,
        judgesScore: body.judgesScore,
      });
      const actorEmail = (req as AuthenticatedAdminRequest).adminUser?.email ?? 'admin';
      recordVotingAuditLog(
        'Added Film Submission',
        actorEmail,
        `"${submission.title}" (${submission.schoolName})`
      );
      invalidateVotingHydrationCache();
      res.status(201).json({ ok: true, submission });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to add submission.',
      });
    }
  }
);

votingRouter.put(
  '/api/admin/voting/submissions/:id',
  requireAdminMiddleware,
  (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        schoolName?: string;
        schoolLogoUrl?: string | null;
        title?: string;
        description?: string;
        videoUrl?: string | null;
        thumbnailUrl?: string | null;
        enabled?: boolean;
        judgesScore?: number;
        displayOrder?: number;
      };
      const submission = updateSubmission(String(req.params.id), body);
      const actorEmail = (req as AuthenticatedAdminRequest).adminUser?.email ?? 'admin';
      recordVotingAuditLog(
        body.judgesScore !== undefined ? 'Updated Judges Score' : 'Updated Film Submission',
        actorEmail,
        body.judgesScore !== undefined
          ? `"${submission.title}" (${submission.schoolName}) · Judges Score: ${submission.judgesScore}/100`
          : `"${submission.title}" (${submission.schoolName}) · ${submission.enabled ? 'Enabled' : 'Disabled'}`
      );
      invalidateVotingHydrationCache();
      res.json({ ok: true, submission });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to update submission.',
      });
    }
  }
);

votingRouter.post(
  '/api/admin/voting/submissions/:id/thumbnail',
  requireAdminMiddleware,
  (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as { dataUrl?: unknown };
      if (typeof body.dataUrl !== 'string' || !body.dataUrl) {
        res.status(400).json({ error: 'Thumbnail image payload is required.' });
        return;
      }
      const thumbnailUrl = saveSubmissionThumbnail(String(req.params.id), body.dataUrl);
      const actorEmail = (req as AuthenticatedAdminRequest).adminUser?.email ?? 'admin';
      recordVotingAuditLog(
        'Updated Film Thumbnail',
        actorEmail,
        `Submission ID: ${String(req.params.id)}`
      );
      invalidateVotingHydrationCache();
      res.json({ ok: true, thumbnailUrl });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to upload thumbnail.',
      });
    }
  }
);

votingRouter.delete(
  '/api/admin/voting/submissions/:id',
  requireAdminMiddleware,
  (req: Request, res: Response) => {
    try {
      const id = String(req.params.id);
      const target = getAdminSubmissionsWithScores().find((s) => s.id === id);
      deleteSubmission(id);
      const actorEmail = (req as AuthenticatedAdminRequest).adminUser?.email ?? 'admin';
      recordVotingAuditLog(
        'Deleted Film Submission',
        actorEmail,
        target ? `"${target.title}" (${target.schoolName})` : `ID: ${id}`
      );
      invalidateVotingHydrationCache();
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to delete submission.',
      });
    }
  }
);

votingRouter.post(
  '/api/admin/voting/schools',
  requireAdminMiddleware,
  (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        schoolName?: string;
        invitationCode?: string;
        isEligible?: boolean;
      };
      const school = addInvitedSchool({
        schoolName: body.schoolName ?? '',
        invitationCode: body.invitationCode,
        isEligible: body.isEligible,
      });
      const actorEmail = (req as AuthenticatedAdminRequest).adminUser?.email ?? 'admin';
      recordVotingAuditLog(
        'Added Invited School',
        actorEmail,
        `${school.schoolName} (${school.invitationCode})`
      );
      invalidateVotingHydrationCache();
      res.status(201).json({ ok: true, school });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to add school.',
      });
    }
  }
);

votingRouter.put(
  '/api/admin/voting/schools/:id',
  requireAdminMiddleware,
  (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        schoolName?: string;
        invitationCode?: string;
        isEligible?: boolean;
        logoUrl?: string | null;
      };
      const school = updateInvitedSchool(String(req.params.id), body);
      const actorEmail = (req as AuthenticatedAdminRequest).adminUser?.email ?? 'admin';
      recordVotingAuditLog(
        'Updated Invited School',
        actorEmail,
        `${school.schoolName} · ${school.isEligible ? 'Eligible' : 'Disabled'}`
      );
      invalidateVotingHydrationCache();
      res.json({ ok: true, school });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to update school.',
      });
    }
  }
);

votingRouter.delete(
  '/api/admin/voting/schools/:id',
  requireAdminMiddleware,
  (req: Request, res: Response) => {
    const id = String(req.params.id);
    const target = listInvitedSchools(false).find((s) => s.id === id);
    deleteInvitedSchool(id);
    const actorEmail = (req as AuthenticatedAdminRequest).adminUser?.email ?? 'admin';
    recordVotingAuditLog(
      'Removed Invited School',
      actorEmail,
      target ? target.schoolName : `ID: ${id}`
    );
    invalidateVotingHydrationCache();
    res.json({ ok: true });
  }
);

votingRouter.post(
  '/api/admin/voting/schools/:id/logo',
  requireAdminMiddleware,
  (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as { dataUrl?: unknown };
      if (typeof body.dataUrl !== 'string' || !body.dataUrl) {
        res.status(400).json({ error: 'School logo image payload is required.' });
        return;
      }
      const schoolId = String(req.params.id);
      const logoUrl = saveSchoolLogo(schoolId, body.dataUrl);
      const target = listInvitedSchools(false).find((s) => s.id === schoolId);
      const actorEmail = (req as AuthenticatedAdminRequest).adminUser?.email ?? 'admin';
      recordVotingAuditLog(
        'Uploaded School Logo',
        actorEmail,
        target ? target.schoolName : `School ID: ${schoolId}`
      );
      invalidateVotingHydrationCache();
      res.json({ ok: true, logoUrl });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to upload school logo.',
      });
    }
  }
);

votingRouter.delete(
  '/api/admin/voting/schools/:id/logo',
  requireAdminMiddleware,
  (req: Request, res: Response) => {
    try {
      const schoolId = String(req.params.id);
      const target = listInvitedSchools(false).find((s) => s.id === schoolId);
      deleteSchoolLogo(schoolId);
      const actorEmail = (req as AuthenticatedAdminRequest).adminUser?.email ?? 'admin';
      recordVotingAuditLog(
        'Removed School Logo',
        actorEmail,
        target ? target.schoolName : `School ID: ${schoolId}`
      );
      invalidateVotingHydrationCache();
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to remove school logo.',
      });
    }
  }
);

votingRouter.post(
  '/api/admin/voting/voters',
  requireAdminMiddleware,
  (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as { emails?: unknown; schoolId?: unknown };
      const schoolId = typeof body.schoolId === 'string' ? body.schoolId : '';
      const emails = Array.isArray(body.emails)
        ? body.emails.filter((e): e is string => typeof e === 'string')
        : [];
      const result = addApprovedVoters({ emails, schoolId });
      const actorEmail = (req as AuthenticatedAdminRequest).adminUser?.email ?? 'admin';
      recordVotingAuditLog(
        'Added Approved Voters',
        actorEmail,
        `Added ${result.added}, skipped ${result.skipped}`
      );
      res.status(201).json({ ok: true, ...result });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to add approved voters.',
      });
    }
  }
);

votingRouter.delete(
  '/api/admin/voting/voters/:id',
  requireAdminMiddleware,
  (req: Request, res: Response) => {
    deleteApprovedVoter(String(req.params.id));
    const actorEmail = (req as AuthenticatedAdminRequest).adminUser?.email ?? 'admin';
    recordVotingAuditLog('Removed Approved Voter', actorEmail, `Voter ID: ${String(req.params.id)}`);
    res.json({ ok: true });
  }
);

votingRouter.get(
  '/api/admin/voting/export-csv',
  requireAdminMiddleware,
  async (req: Request, res: Response) => {
    const adminToken = extractBearerToken(req);
    if (adminToken) {
      await ensureVotingHydratedFromFirestore({ adminToken, force: true });
      const firestoreVotes = await fetchFirestoreShortFilmVotesForAdmin(adminToken);
      syncFirestoreVotesIntoSqlite(firestoreVotes);
    }

    const submissions = getAdminSubmissionsWithScores().sort(
      (a, b) => b.voteCount - a.voteCount || b.judgesScore - a.judgesScore
    );

    const header = [
      "People's Choice Rank",
      'School Name',
      'Film Title',
      'Status',
      "People's Choice Votes",
      "People's Choice Share (%)",
      'Official Judges Score (/100)',
    ].join(',');

    const lines = submissions.map((s, idx) =>
      [
        idx + 1,
        csvCell(s.schoolName),
        csvCell(s.title),
        s.enabled ? 'Active' : 'Disabled',
        s.voteCount,
        `${s.votePercentage.toFixed(2)}%`,
        s.judgesScore.toFixed(2),
      ].join(',')
    );

    const csvContent = [header, ...lines].join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="infrax-short-film-results.csv"'
    );
    res.send(csvContent);
  }
);

votingRouter.post(
  '/api/admin/voting/reset-votes',
  requireAdminMiddleware,
  async (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (isIpRateLimited(`resetvotes:${ip}`, 10, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many reset attempts. Please wait before trying again.' });
      return;
    }

    const adminReq = req as AuthenticatedAdminRequest;
    const reauthCheck = assertFreshAdminReauth(adminReq, 300);
    if (reauthCheck.ok === false) {
      res.status(403).json({
        error: reauthCheck.error,
        code: 'REAUTH_REQUIRED',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      warningAcknowledged?: unknown;
      confirmationText?: unknown;
    };

    if (body.warningAcknowledged !== true) {
      res.status(400).json({
        error: 'You must explicitly acknowledge the permanent vote deletion warning before proceeding.',
      });
      return;
    }

    if (body.confirmationText !== 'DELETE ALL VOTES') {
      res.status(400).json({
        error: 'Exact confirmation phrase "DELETE ALL VOTES" is required.',
      });
      return;
    }

    const adminToken = extractBearerToken(req);
    if (!adminToken) {
      res.status(401).json({ error: 'Administrator authentication token is required.' });
      return;
    }

    try {
      const firestoreSummary = await resetFirestoreVotingCollectionsForAdmin(adminToken);
      const sqliteSummary = resetAllVotingDataOnly();
      const actorEmail = adminReq.adminUser?.email ?? 'admin';

      recordVotingAuditLog(
        'RESET ALL VOTES',
        actorEmail,
        `Cleared ${firestoreSummary.deletedFirestoreVotes} Firestore ballot(s), ${firestoreSummary.deletedFirestoreVoterLocks} Google account lock(s), and ${sqliteSummary.deletedSqliteVotes} SQLite vote record(s). Preserved ${sqliteSummary.preservedFilmCount} film(s) and ${sqliteSummary.preservedSchoolCount} school(s).`
      );

      res.json({
        ok: true,
        ...firestoreSummary,
        ...sqliteSummary,
        resetAt: new Date().toISOString(),
      });
    } catch (err) {
      console.error('Voting-only reset failed:', err);
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : 'Unable to complete voting-only reset. Please try again.',
      });
    }
  }
);
