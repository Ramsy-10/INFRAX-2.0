import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { sharedSqliteDb as db } from './votingDb.ts';

export type ParticipantAccountStatus = 'Pending Verification' | 'Verified' | 'Confirmed' | 'Suspended';
export type RegistrationStatus = 'Confirmed' | 'Pending' | 'Waitlisted' | 'Cancelled';
export type SubmissionStatus =
  | 'Submitted'
  | 'Under Review'
  | 'Accepted'
  | 'Revision Requested'
  | 'Disqualified';

export interface TeamMemberInput {
  name: string;
  grade?: string;
}

export interface CompetitionCatalogRule {
  id: string;
  slug: string;
  title: string;
  category: 'Intra-School' | 'Inter-School' | 'Intra-School & Inter-School';
  participationType: 'Individual' | 'Team';
  minGrade: number;
  maxGrade: number;
  minTeamMembers: number;
  maxTeamMembers: number;
  intraSchoolOnly: boolean;
}

export const COMPETITION_CATALOG_RULES: Record<string, CompetitionCatalogRule> = {
  'graphic-design': {
    id: 'graphic-design',
    slug: 'graphic-design',
    title: 'Graphic Design',
    category: 'Intra-School & Inter-School',
    participationType: 'Individual',
    minGrade: 9,
    maxGrade: 13,
    minTeamMembers: 0,
    maxTeamMembers: 0,
    intraSchoolOnly: false,
  },
  'short-film': {
    id: 'short-film',
    slug: 'short-film',
    title: 'Short Film',
    category: 'Inter-School',
    participationType: 'Team',
    minGrade: 8,
    maxGrade: 13,
    minTeamMembers: 1,
    maxTeamMembers: 5,
    intraSchoolOnly: false,
  },
  'presentation-design': {
    id: 'presentation-design',
    slug: 'presentation-design',
    title: 'Presentation Design',
    category: 'Intra-School',
    participationType: 'Individual',
    minGrade: 8,
    maxGrade: 13,
    minTeamMembers: 0,
    maxTeamMembers: 0,
    intraSchoolOnly: true,
  },
  'web-design': {
    id: 'web-design',
    slug: 'web-design',
    title: 'Web Design',
    category: 'Intra-School',
    participationType: 'Individual',
    minGrade: 8,
    maxGrade: 13,
    minTeamMembers: 0,
    maxTeamMembers: 0,
    intraSchoolOnly: true,
  },
  'ict-quiz': {
    id: 'ict-quiz',
    slug: 'ict-quiz',
    title: 'ICT Quiz',
    category: 'Inter-School',
    participationType: 'Team',
    minGrade: 8,
    maxGrade: 13,
    minTeamMembers: 5,
    maxTeamMembers: 5,
    intraSchoolOnly: false,
  },
  debate: {
    id: 'debate',
    slug: 'debate',
    title: 'Debate',
    category: 'Inter-School',
    participationType: 'Team',
    minGrade: 8,
    maxGrade: 13,
    minTeamMembers: 5,
    maxTeamMembers: 5,
    intraSchoolOnly: false,
  },
  'video-editing': {
    id: 'video-editing',
    slug: 'video-editing',
    title: 'Video Editing Competition',
    category: 'Intra-School',
    participationType: 'Individual',
    minGrade: 8,
    maxGrade: 13,
    minTeamMembers: 0,
    maxTeamMembers: 0,
    intraSchoolOnly: true,
  },
};

export interface ParticipantProfileRow {
  id: string;
  participantCode: string;
  email: string;
  fullName: string;
  school: string;
  grade: string;
  contactNumber: string;
  accountStatus: ParticipantAccountStatus;
  emailVerified: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CompetitionSubmissionRow {
  id: string;
  registrationId: string;
  participantId: string;
  competitionId: string;
  submissionType: 'file' | 'link' | 'both';
  linkUrl: string | null;
  fileName: string | null;
  fileMime: string | null;
  fileSize: number;
  notes: string;
  status: SubmissionStatus;
  adminFeedback: string;
  allowReplace: boolean;
  submittedAt: string;
  updatedAt: string;
  downloadToken?: string | null;
}

export interface RegistrationWithSubmission {
  id: string;
  registrationCode: string;
  participantId: string;
  competitionId: string;
  competitionSlug: string;
  competitionTitle: string;
  category: string;
  participationType: 'Individual' | 'Team';
  teamName: string;
  teamMembers: TeamMemberInput[];
  status: RegistrationStatus;
  createdAt: string;
  updatedAt: string;
  submission: CompetitionSubmissionRow | null;
  submissionSettings: {
    submissionOpen: boolean;
    submissionDeadlineIso: string | null;
    submissionInstructions: string;
    allowReplacement: boolean;
  };
}

export interface CompetitionAnnouncementRow {
  id: string;
  competitionId: string | null;
  title: string;
  message: string;
  createdBy: string;
  createdAt: string;
}

export interface AdminRegistrationItem extends RegistrationWithSubmission {
  participant: ParticipantProfileRow;
}

const SUBMISSIONS_DIR = path.resolve(process.cwd(), 'data', 'submissions');
fs.mkdirSync(SUBMISSIONS_DIR, { recursive: true });

// Remove tables exclusively created for Participant Portal authentication while preserving
// participants, registrations, submissions, settings, and announcements.
db.exec(`
  DROP TABLE IF EXISTS participant_otp_challenges;
  DROP TABLE IF EXISTS participant_sessions;

  CREATE TABLE IF NOT EXISTS participants (
    id TEXT PRIMARY KEY,
    participant_code TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL,
    email_normalized TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    school TEXT NOT NULL,
    grade TEXT NOT NULL,
    contact_number TEXT NOT NULL DEFAULT '',
    account_status TEXT NOT NULL DEFAULT 'Confirmed',
    email_verified INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS competition_registrations (
    id TEXT PRIMARY KEY,
    registration_code TEXT NOT NULL UNIQUE,
    participant_id TEXT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
    competition_id TEXT NOT NULL,
    competition_slug TEXT NOT NULL,
    competition_title TEXT NOT NULL,
    category TEXT NOT NULL,
    participation_type TEXT NOT NULL,
    team_name TEXT NOT NULL DEFAULT '',
    team_members_json TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'Confirmed',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(participant_id, competition_id)
  );

  CREATE TABLE IF NOT EXISTS competition_submissions (
    id TEXT PRIMARY KEY,
    registration_id TEXT NOT NULL UNIQUE REFERENCES competition_registrations(id) ON DELETE CASCADE,
    participant_id TEXT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
    competition_id TEXT NOT NULL,
    submission_type TEXT NOT NULL,
    link_url TEXT NOT NULL DEFAULT '',
    file_name TEXT NOT NULL DEFAULT '',
    file_mime TEXT NOT NULL DEFAULT '',
    file_size INTEGER NOT NULL DEFAULT 0,
    storage_key TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Submitted',
    admin_feedback TEXT NOT NULL DEFAULT '',
    allow_replace INTEGER NOT NULL DEFAULT 1,
    submitted_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS competition_submission_settings (
    competition_id TEXT PRIMARY KEY,
    submission_open INTEGER NOT NULL DEFAULT 1,
    submission_deadline_iso TEXT,
    submission_instructions TEXT NOT NULL DEFAULT '',
    allow_replacement INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS competition_announcements (
    id TEXT PRIMARY KEY,
    competition_id TEXT,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_reg_participant ON competition_registrations(participant_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_reg_competition ON competition_registrations(competition_id, status);
  CREATE INDEX IF NOT EXISTS idx_sub_participant ON competition_submissions(participant_id);
`);

function getServerSecret(): string {
  const envSecret = process.env.VOTING_SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }
  const row = db
    .prepare('SELECT value FROM server_meta WHERE key = ?')
    .get('session_secret') as { value: string } | undefined;
  if (row?.value) {
    return row.value;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO server_meta (key, value) VALUES (?, ?)').run(
    'session_secret',
    generated
  );
  return generated;
}

const SERVER_SECRET = getServerSecret();

function hmacSha256(input: string): string {
  return crypto.createHmac('sha256', SERVER_SECRET).update(input).digest('hex');
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmailFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 254;
}

export function isBandaranayakaSchool(school: string): boolean {
  const normalized = school.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return normalized.includes('bandaranayak');
}

export function parseGradeNumber(gradeRaw: string): number | null {
  const cleaned = gradeRaw.trim();
  const match = cleaned.match(/^(?:grade\s*)?(8|9|10|11|12|13)$/i);
  if (!match) return null;
  return Number(match[1]);
}

function generateCode(prefix: string): string {
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${randomPart}`;
}

function createUniqueParticipantCode(): string {
  for (let i = 0; i < 8; i++) {
    const candidate = generateCode('INFX-P');
    const exists = db
      .prepare('SELECT id FROM participants WHERE participant_code = ?')
      .get(candidate) as { id: string } | undefined;
    if (!exists) return candidate;
  }
  return `INFX-P-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

function createUniqueRegistrationCode(): string {
  for (let i = 0; i < 8; i++) {
    const candidate = generateCode('INFX-REG');
    const exists = db
      .prepare('SELECT id FROM competition_registrations WHERE registration_code = ?')
      .get(candidate) as { id: string } | undefined;
    if (!exists) return candidate;
  }
  return `INFX-REG-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

export function signSubmissionDownloadToken(submissionId: string): string {
  const expiresAt = Date.now() + 30 * 60 * 1000;
  const sig = hmacSha256(`sub_dl:${submissionId}:${expiresAt}`);
  return `${expiresAt}.${sig}`;
}

export function verifySubmissionDownloadToken(
  submissionId: string,
  token: string | undefined
): boolean {
  if (!token || typeof token !== 'string') return false;
  const dot = token.indexOf('.');
  if (dot <= 0) return false;
  const expStr = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expiresAt = Number(expStr);
  if (!Number.isFinite(expiresAt) || Date.now() > expiresAt || sig.length !== 64) {
    return false;
  }
  const expected = hmacSha256(`sub_dl:${submissionId}:${expiresAt}`);
  try {
    const a = Buffer.from(sig, 'hex');
    const b = Buffer.from(expected, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

interface RawParticipantRow {
  id: string;
  participant_code: string;
  email: string;
  email_normalized: string;
  full_name: string;
  school: string;
  grade: string;
  contact_number: string;
  account_status: ParticipantAccountStatus;
  email_verified: number;
  created_at: string;
  updated_at: string;
}

interface RawRegistrationRow {
  id: string;
  registration_code: string;
  participant_id: string;
  competition_id: string;
  competition_slug: string;
  competition_title: string;
  category: string;
  participation_type: 'Individual' | 'Team';
  team_name: string;
  team_members_json: string;
  status: RegistrationStatus;
  created_at: string;
  updated_at: string;
}

interface RawSubmissionRow {
  id: string;
  registration_id: string;
  participant_id: string;
  competition_id: string;
  submission_type: 'file' | 'link' | 'both';
  link_url: string;
  file_name: string;
  file_mime: string;
  file_size: number;
  storage_key: string;
  notes: string;
  status: SubmissionStatus;
  admin_feedback: string;
  allow_replace: number;
  submitted_at: string;
  updated_at: string;
}

function mapParticipant(row: RawParticipantRow): ParticipantProfileRow {
  return {
    id: row.id,
    participantCode: row.participant_code,
    email: row.email,
    fullName: row.full_name,
    school: row.school,
    grade: row.grade,
    contactNumber: row.contact_number,
    accountStatus: row.account_status,
    emailVerified: row.email_verified === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapSubmission(
  row: RawSubmissionRow,
  includeDownloadToken = false
): CompetitionSubmissionRow {
  return {
    id: row.id,
    registrationId: row.registration_id,
    participantId: row.participant_id,
    competitionId: row.competition_id,
    submissionType: row.submission_type,
    linkUrl: row.link_url || null,
    fileName: row.file_name || null,
    fileMime: row.file_mime || null,
    fileSize: row.file_size,
    notes: row.notes,
    status: row.status,
    adminFeedback: row.admin_feedback,
    allowReplace: row.allow_replace === 1,
    submittedAt: row.submitted_at,
    updatedAt: row.updated_at,
    ...(includeDownloadToken && row.storage_key
      ? { downloadToken: signSubmissionDownloadToken(row.id) }
      : {}),
  };
}

export function getSubmissionSettingsForCompetition(competitionId: string): {
  submissionOpen: boolean;
  submissionDeadlineIso: string | null;
  submissionInstructions: string;
  allowReplacement: boolean;
} {
  const row = db
    .prepare(
      `SELECT submission_open, submission_deadline_iso, submission_instructions, allow_replacement
       FROM competition_submission_settings WHERE competition_id = ?`
    )
    .get(competitionId) as
    | {
        submission_open: number;
        submission_deadline_iso: string | null;
        submission_instructions: string;
        allow_replacement: number;
      }
    | undefined;

  if (!row) {
    return {
      submissionOpen: true,
      submissionDeadlineIso: null,
      submissionInstructions: '',
      allowReplacement: true,
    };
  }
  return {
    submissionOpen: row.submission_open === 1,
    submissionDeadlineIso: row.submission_deadline_iso || null,
    submissionInstructions: row.submission_instructions || '',
    allowReplacement: row.allow_replacement === 1,
  };
}

export function getPublicCompetitionAnnouncements(
  competitionId: string
): CompetitionAnnouncementRow[] {
  const rows = db
    .prepare(
      `SELECT * FROM competition_announcements
       WHERE competition_id IS NULL OR competition_id = '' OR competition_id = ?
       ORDER BY created_at DESC LIMIT 20`
    )
    .all(competitionId) as unknown as {
    id: string;
    competition_id: string | null;
    title: string;
    message: string;
    created_by: string;
    created_at: string;
  }[];

  return rows.map((a) => ({
    id: a.id,
    competitionId: a.competition_id || null,
    title: a.title,
    message: a.message,
    createdBy: a.created_by,
    createdAt: a.created_at,
  }));
}

export function upsertCompetitionSubmissionSettings(params: {
  competitionId: string;
  submissionOpen: boolean;
  submissionDeadlineIso: string | null;
  submissionInstructions: string;
  allowReplacement: boolean;
}): {
  competitionId: string;
  submissionOpen: boolean;
  submissionDeadlineIso: string | null;
  submissionInstructions: string;
  allowReplacement: boolean;
} {
  const rule = COMPETITION_CATALOG_RULES[params.competitionId];
  if (!rule) {
    throw new Error('Unknown competition ID.');
  }

  let cleanDeadline: string | null = null;
  if (params.submissionDeadlineIso && params.submissionDeadlineIso.trim()) {
    const parsed = new Date(params.submissionDeadlineIso.trim());
    if (Number.isNaN(parsed.getTime())) {
      throw new Error('Submission deadline must be a valid date and time.');
    }
    cleanDeadline = parsed.toISOString();
  }

  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO competition_submission_settings (
       competition_id, submission_open, submission_deadline_iso, submission_instructions, allow_replacement, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(competition_id) DO UPDATE SET
       submission_open = excluded.submission_open,
       submission_deadline_iso = excluded.submission_deadline_iso,
       submission_instructions = excluded.submission_instructions,
       allow_replacement = excluded.allow_replacement,
       updated_at = excluded.updated_at`
  ).run(
    rule.id,
    params.submissionOpen ? 1 : 0,
    cleanDeadline,
    params.submissionInstructions.trim().slice(0, 1500),
    params.allowReplacement ? 1 : 0,
    now
  );

  return {
    competitionId: rule.id,
    ...getSubmissionSettingsForCompetition(rule.id),
  };
}

export function registerParticipantForCompetition(params: {
  competitionId: string;
  fullName: string;
  email: string;
  school: string;
  grade: string;
  contactNumber?: string;
  teamName?: string;
  teamMembers?: TeamMemberInput[];
}):
  | {
      ok: true;
      participant: ParticipantProfileRow;
      registration: RegistrationWithSubmission;
    }
  | { ok: false; status: number; reason: string } {
  const rule = COMPETITION_CATALOG_RULES[params.competitionId];
  if (!rule) {
    return { ok: false, status: 404, reason: 'Selected competition was not found.' };
  }

  const fullName = params.fullName.trim();
  if (fullName.length < 2 || fullName.length > 120) {
    return { ok: false, status: 400, reason: 'Please enter a valid full name (2–120 characters).' };
  }

  const emailNormalized = normalizeEmail(params.email);
  if (!isValidEmailFormat(emailNormalized)) {
    return { ok: false, status: 400, reason: 'Please enter a valid email address.' };
  }

  const gradeNum = parseGradeNumber(params.grade);
  if (gradeNum === null || gradeNum < rule.minGrade || gradeNum > rule.maxGrade) {
    return {
      ok: false,
      status: 400,
      reason: `Eligibility check failed: ${rule.title} is open to students in Grades ${rule.minGrade}–${rule.maxGrade} only.`,
    };
  }
  const cleanGrade = `Grade ${gradeNum}`;

  const rawSchool = params.school.trim();
  const resolvedSchool =
    rule.intraSchoolOnly && !rawSchool
      ? 'Bandaranayaka Maha Vidyalaya – Kegalle'
      : rawSchool;

  if (resolvedSchool.length < 3 || resolvedSchool.length > 140) {
    return { ok: false, status: 400, reason: 'Please enter a valid school name.' };
  }

  if (rule.intraSchoolOnly && !isBandaranayakaSchool(resolvedSchool)) {
    return {
      ok: false,
      status: 403,
      reason: `${rule.title} is an Intra-School competition open exclusively to students of Bandaranayaka Maha Vidyalaya – Kegalle.`,
    };
  }

  const contactNumber = (params.contactNumber ?? '').trim().slice(0, 30);

  let cleanTeamName = '';
  let cleanTeamMembers: TeamMemberInput[] = [];

  if (rule.participationType === 'Team') {
    cleanTeamName = (params.teamName ?? '').trim().slice(0, 120);
    if (cleanTeamName.length < 2) {
      return {
        ok: false,
        status: 400,
        reason: `Please provide a team name for ${rule.title}.`,
      };
    }

    const inputMembers = Array.isArray(params.teamMembers) ? params.teamMembers : [];
    cleanTeamMembers = inputMembers
      .map((m) => ({
        name: typeof m?.name === 'string' ? m.name.trim().slice(0, 100) : '',
        grade: typeof m?.grade === 'string' ? m.grade.trim().slice(0, 20) : '',
      }))
      .filter((m) => m.name.length > 0);

    if (cleanTeamMembers.length === 0) {
      cleanTeamMembers = [{ name: fullName, grade: cleanGrade }];
    }

    if (
      cleanTeamMembers.length < rule.minTeamMembers ||
      cleanTeamMembers.length > rule.maxTeamMembers
    ) {
      const expectedText =
        rule.minTeamMembers === rule.maxTeamMembers
          ? `exactly ${rule.minTeamMembers}`
          : `${rule.minTeamMembers} to ${rule.maxTeamMembers}`;
      return {
        ok: false,
        status: 400,
        reason: `${rule.title} requires ${expectedText} team members.`,
      };
    }
  } else {
    if (params.teamName && params.teamName.trim()) {
      return {
        ok: false,
        status: 400,
        reason: `${rule.title} is an Individual competition; team entries are not permitted.`,
      };
    }
  }

  const now = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    const existingParticipant = db
      .prepare('SELECT * FROM participants WHERE email_normalized = ?')
      .get(emailNormalized) as RawParticipantRow | undefined;

    if (existingParticipant) {
      if (existingParticipant.account_status === 'Suspended') {
        db.exec('ROLLBACK');
        return {
          ok: false,
          status: 403,
          reason: 'Registrations for this email are suspended. Contact the organizing committee.',
        };
      }

      if (rule.intraSchoolOnly && !isBandaranayakaSchool(existingParticipant.school)) {
        db.exec('ROLLBACK');
        return {
          ok: false,
          status: 403,
          reason: `The previous registration under this email lists "${existingParticipant.school}", which is ineligible for Intra-School competitions at Bandaranayaka Maha Vidyalaya.`,
        };
      }

      const duplicateReg = db
        .prepare(
          'SELECT id FROM competition_registrations WHERE participant_id = ? AND competition_id = ?'
        )
        .get(existingParticipant.id, rule.id) as { id: string } | undefined;

      if (duplicateReg) {
        db.exec('ROLLBACK');
        return {
          ok: false,
          status: 409,
          reason: `This email address is already registered for ${rule.title}. Use your Registration ID and registered email in the submission section below to upload your entry or check status.`,
        };
      }

      if (!existingParticipant.contact_number && contactNumber) {
        db.prepare('UPDATE participants SET contact_number = ?, updated_at = ? WHERE id = ?').run(
          contactNumber,
          now,
          existingParticipant.id
        );
      }
    }

    let participantRow: RawParticipantRow;
    if (existingParticipant) {
      participantRow = db
        .prepare('SELECT * FROM participants WHERE id = ?')
        .get(existingParticipant.id) as unknown as RawParticipantRow;
    } else {
      const participantId = crypto.randomUUID();
      const participantCode = createUniqueParticipantCode();
      db.prepare(
        `INSERT INTO participants (
           id, participant_code, email, email_normalized, full_name, school, grade, contact_number, account_status, email_verified, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Confirmed', 0, ?, ?)`
      ).run(
        participantId,
        participantCode,
        params.email.trim(),
        emailNormalized,
        fullName,
        resolvedSchool,
        cleanGrade,
        contactNumber,
        now,
        now
      );
      participantRow = db
        .prepare('SELECT * FROM participants WHERE id = ?')
        .get(participantId) as unknown as RawParticipantRow;
    }

    const regId = crypto.randomUUID();
    const registrationCode = createUniqueRegistrationCode();

    db.prepare(
      `INSERT INTO competition_registrations (
         id, registration_code, participant_id, competition_id, competition_slug, competition_title, category, participation_type, team_name, team_members_json, status, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Confirmed', ?, ?)`
    ).run(
      regId,
      registrationCode,
      participantRow.id,
      rule.id,
      rule.slug,
      rule.title,
      rule.category,
      rule.participationType,
      cleanTeamName,
      JSON.stringify(cleanTeamMembers),
      now,
      now
    );

    const createdReg = db
      .prepare('SELECT * FROM competition_registrations WHERE id = ?')
      .get(regId) as unknown as RawRegistrationRow;

    db.exec('COMMIT');

    return {
      ok: true,
      participant: mapParticipant(participantRow),
      registration: {
        id: createdReg.id,
        registrationCode: createdReg.registration_code,
        participantId: createdReg.participant_id,
        competitionId: createdReg.competition_id,
        competitionSlug: createdReg.competition_slug,
        competitionTitle: createdReg.competition_title,
        category: createdReg.category,
        participationType: createdReg.participation_type,
        teamName: createdReg.team_name,
        teamMembers: cleanTeamMembers,
        status: createdReg.status,
        createdAt: createdReg.created_at,
        updatedAt: createdReg.updated_at,
        submission: null,
        submissionSettings: getSubmissionSettingsForCompetition(createdReg.competition_id),
      },
    };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function hydrateRegistrations(rows: RawRegistrationRow[]): RegistrationWithSubmission[] {
  return rows.map((reg) => {
    let teamMembers: TeamMemberInput[] = [];
    try {
      const parsed = JSON.parse(reg.team_members_json) as unknown;
      if (Array.isArray(parsed)) {
        teamMembers = parsed as TeamMemberInput[];
      }
    } catch {
      teamMembers = [];
    }

    const subRow = db
      .prepare('SELECT * FROM competition_submissions WHERE registration_id = ?')
      .get(reg.id) as RawSubmissionRow | undefined;

    return {
      id: reg.id,
      registrationCode: reg.registration_code,
      participantId: reg.participant_id,
      competitionId: reg.competition_id,
      competitionSlug: reg.competition_slug,
      competitionTitle: reg.competition_title,
      category: reg.category,
      participationType: reg.participation_type,
      teamName: reg.team_name,
      teamMembers,
      status: reg.status,
      createdAt: reg.created_at,
      updatedAt: reg.updated_at,
      submission: subRow ? mapSubmission(subRow, false) : null,
      submissionSettings: getSubmissionSettingsForCompetition(reg.competition_id),
    };
  });
}

export function lookupRegistrationForSubmission(params: {
  competitionId?: string;
  registrationCode: string;
  email: string;
}):
  | {
      ok: true;
      registration: {
        id: string;
        registrationCode: string;
        competitionId: string;
        competitionSlug: string;
        competitionTitle: string;
        category: string;
        participationType: 'Individual' | 'Team';
        teamName: string;
        status: RegistrationStatus;
        entrantName: string;
        school: string;
        submission: CompetitionSubmissionRow | null;
        submissionSettings: ReturnType<typeof getSubmissionSettingsForCompetition>;
      };
    }
  | { ok: false; status: number; reason: string } {
  const regCode = params.registrationCode.trim().toUpperCase();
  const emailNorm = normalizeEmail(params.email);

  if (!regCode || !isValidEmailFormat(emailNorm)) {
    return {
      ok: false,
      status: 400,
      reason: 'Please enter both your Registration ID and registered email address.',
    };
  }

  const row = db
    .prepare(
      `SELECT r.*, p.full_name AS entrant_name, p.school AS entrant_school, p.email_normalized, p.account_status
       FROM competition_registrations r
       JOIN participants p ON p.id = r.participant_id
       WHERE UPPER(r.registration_code) = ?`
    )
    .get(regCode) as
    | (RawRegistrationRow & {
        entrant_name: string;
        entrant_school: string;
        email_normalized: string;
        account_status: ParticipantAccountStatus;
      })
    | undefined;

  if (!row || row.email_normalized !== emailNorm) {
    return {
      ok: false,
      status: 404,
      reason: 'No matching competition registration was found for that Registration ID and email address.',
    };
  }

  if (params.competitionId && row.competition_id !== params.competitionId) {
    return {
      ok: false,
      status: 400,
      reason: `This Registration ID belongs to ${row.competition_title}. Please open the ${row.competition_title} competition page to submit.`,
    };
  }

  if (row.account_status === 'Suspended') {
    return {
      ok: false,
      status: 403,
      reason: 'This registration has been suspended by the organizing committee.',
    };
  }

  const subRow = db
    .prepare('SELECT * FROM competition_submissions WHERE registration_id = ?')
    .get(row.id) as RawSubmissionRow | undefined;

  return {
    ok: true,
    registration: {
      id: row.id,
      registrationCode: row.registration_code,
      competitionId: row.competition_id,
      competitionSlug: row.competition_slug,
      competitionTitle: row.competition_title,
      category: row.category,
      participationType: row.participation_type,
      teamName: row.team_name,
      status: row.status,
      entrantName: row.entrant_name,
      school: row.entrant_school,
      submission: subRow ? mapSubmission(subRow, true) : null,
      submissionSettings: getSubmissionSettingsForCompetition(row.competition_id),
    },
  };
}

const ALLOWED_FILE_EXTENSIONS: Record<string, { ext: string; mime: string }> = {
  '.pdf': { ext: 'pdf', mime: 'application/pdf' },
  '.png': { ext: 'png', mime: 'image/png' },
  '.jpg': { ext: 'jpg', mime: 'image/jpeg' },
  '.jpeg': { ext: 'jpg', mime: 'image/jpeg' },
  '.webp': { ext: 'webp', mime: 'image/webp' },
  '.zip': { ext: 'zip', mime: 'application/zip' },
  '.pptx': {
    ext: 'pptx',
    mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  },
  '.docx': {
    ext: 'docx',
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  },
  '.mp4': { ext: 'mp4', mime: 'video/mp4' },
  '.mov': { ext: 'mov', mime: 'video/quicktime' },
  '.webm': { ext: 'webm', mime: 'video/webm' },
};

function matchesMagicBytes(ext: string, buf: Buffer): boolean {
  if (buf.length < 4) return false;
  if (ext === 'pdf') {
    return buf.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (ext === 'png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (ext === 'jpg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (ext === 'webp') {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (ext === 'zip' || ext === 'pptx' || ext === 'docx') {
    return (
      buf[0] === 0x50 &&
      buf[1] === 0x4b &&
      ((buf[2] === 0x03 && buf[3] === 0x04) || (buf[2] === 0x05 && buf[3] === 0x06))
    );
  }
  if (ext === 'mp4' || ext === 'mov') {
    return buf.length >= 8 && buf.subarray(4, 8).toString('ascii') === 'ftyp';
  }
  if (ext === 'webm') {
    return buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
  }
  return false;
}

export function validateSafeHttpUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function submitEntryByRegistrationVerification(params: {
  competitionId?: string;
  registrationCode: string;
  email: string;
  linkUrl?: string;
  notes?: string;
  file?: {
    originalname: string;
    mimetype: string;
    size: number;
    buffer: Buffer;
  } | null;
}):
  | { ok: true; submission: CompetitionSubmissionRow }
  | { ok: false; status: number; reason: string } {
  const lookup = lookupRegistrationForSubmission({
    competitionId: params.competitionId,
    registrationCode: params.registrationCode,
    email: params.email,
  });

  if (lookup.ok === false) {
    return lookup;
  }

  const reg = db
    .prepare('SELECT * FROM competition_registrations WHERE id = ?')
    .get(lookup.registration.id) as unknown as RawRegistrationRow | undefined;

  if (!reg) {
    return {
      ok: false,
      status: 404,
      reason: 'Registration record not found.',
    };
  }

  if (reg.status === 'Cancelled') {
    return {
      ok: false,
      status: 403,
      reason: 'Submissions are disabled because this registration is cancelled.',
    };
  }

  const settings = getSubmissionSettingsForCompetition(reg.competition_id);
  if (!settings.submissionOpen) {
    return {
      ok: false,
      status: 403,
      reason: `Submissions for ${reg.competition_title} are currently closed.`,
    };
  }

  if (settings.submissionDeadlineIso) {
    const deadlineMs = Date.parse(settings.submissionDeadlineIso);
    if (!Number.isNaN(deadlineMs) && Date.now() > deadlineMs) {
      return {
        ok: false,
        status: 403,
        reason: `The submission deadline for ${reg.competition_title} has passed.`,
      };
    }
  }

  const existingSub = db
    .prepare('SELECT * FROM competition_submissions WHERE registration_id = ?')
    .get(reg.id) as RawSubmissionRow | undefined;

  if (existingSub && (existingSub.allow_replace !== 1 || !settings.allowReplacement)) {
    return {
      ok: false,
      status: 403,
      reason: 'Replacing this submission has been locked by the organizing committee.',
    };
  }

  const rawLink = (params.linkUrl ?? '').trim();
  let cleanLink = '';
  if (rawLink) {
    const validated = validateSafeHttpUrl(rawLink);
    if (!validated) {
      return {
        ok: false,
        status: 400,
        reason: 'Submission link must be a valid http:// or https:// URL.',
      };
    }
    cleanLink = validated.slice(0, 800);
  }

  let storedFileKey = existingSub?.storage_key ?? '';
  let storedFileName = existingSub?.file_name ?? '';
  let storedFileMime = existingSub?.file_mime ?? '';
  let storedFileSize = existingSub?.file_size ?? 0;

  if (params.file) {
    const ext = path.extname(params.file.originalname || '').toLowerCase();
    const spec = ALLOWED_FILE_EXTENSIONS[ext];
    if (!spec) {
      return {
        ok: false,
        status: 400,
        reason:
          'Unsupported file format. Allowed formats: PDF, PNG, JPG, WEBP, ZIP, PPTX, DOCX, MP4, MOV, WEBM.',
      };
    }

    if (params.file.size <= 0 || params.file.size > 25 * 1024 * 1024) {
      return {
        ok: false,
        status: 400,
        reason: 'Uploaded file must be between 1 byte and 25 MB.',
      };
    }

    if (!matchesMagicBytes(spec.ext, params.file.buffer)) {
      return {
        ok: false,
        status: 400,
        reason: 'File contents do not match the declared file extension.',
      };
    }

    const newStorageKey = `${crypto.randomUUID()}.${spec.ext}`;
    const targetPath = path.join(SUBMISSIONS_DIR, newStorageKey);
    fs.writeFileSync(targetPath, params.file.buffer);

    if (existingSub?.storage_key) {
      const oldPath = path.join(SUBMISSIONS_DIR, path.basename(existingSub.storage_key));
      if (fs.existsSync(oldPath)) {
        try {
          fs.unlinkSync(oldPath);
        } catch {
          // ignore cleanup failure
        }
      }
    }

    storedFileKey = newStorageKey;
    storedFileName = path.basename(params.file.originalname || `submission.${spec.ext}`).slice(0, 180);
    storedFileMime = spec.mime;
    storedFileSize = params.file.size;
  }

  if (!cleanLink && !storedFileKey) {
    return {
      ok: false,
      status: 400,
      reason: 'Please upload a competition file or provide a valid submission URL.',
    };
  }

  const submissionType: 'file' | 'link' | 'both' =
    storedFileKey && cleanLink ? 'both' : storedFileKey ? 'file' : 'link';

  const cleanNotes = (params.notes ?? '').trim().slice(0, 1200);
  const now = new Date().toISOString();

  if (existingSub) {
    db.prepare(
      `UPDATE competition_submissions
       SET submission_type = ?, link_url = ?, file_name = ?, file_mime = ?, file_size = ?, storage_key = ?, notes = ?, status = 'Submitted', updated_at = ?
       WHERE id = ?`
    ).run(
      submissionType,
      cleanLink,
      storedFileName,
      storedFileMime,
      storedFileSize,
      storedFileKey,
      cleanNotes,
      now,
      existingSub.id
    );

    const updated = db
      .prepare('SELECT * FROM competition_submissions WHERE id = ?')
      .get(existingSub.id) as unknown as RawSubmissionRow;
    return { ok: true, submission: mapSubmission(updated, true) };
  }

  const subId = crypto.randomUUID();
  db.prepare(
    `INSERT INTO competition_submissions (
       id, registration_id, participant_id, competition_id, submission_type, link_url, file_name, file_mime, file_size, storage_key, notes, status, admin_feedback, allow_replace, submitted_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Submitted', '', 1, ?, ?)`
  ).run(
    subId,
    reg.id,
    reg.participant_id,
    reg.competition_id,
    submissionType,
    cleanLink,
    storedFileName,
    storedFileMime,
    storedFileSize,
    storedFileKey,
    cleanNotes,
    now,
    now
  );

  const created = db
    .prepare('SELECT * FROM competition_submissions WHERE id = ?')
    .get(subId) as unknown as RawSubmissionRow;

  return { ok: true, submission: mapSubmission(created, true) };
}

export function getSubmissionFileForDownload(params: {
  submissionId: string;
  token?: string;
  isAdmin?: boolean;
}): { filePath: string; fileName: string; fileMime: string } | null {
  const row = db
    .prepare('SELECT * FROM competition_submissions WHERE id = ?')
    .get(params.submissionId) as RawSubmissionRow | undefined;

  if (!row || !row.storage_key) return null;
  if (!params.isAdmin && !verifySubmissionDownloadToken(row.id, params.token)) {
    return null;
  }

  const safeKey = path.basename(row.storage_key);
  const fullPath = path.join(SUBMISSIONS_DIR, safeKey);
  if (!fs.existsSync(fullPath)) return null;

  return {
    filePath: fullPath,
    fileName: row.file_name || safeKey,
    fileMime: row.file_mime || 'application/octet-stream',
  };
}

// ============================================================================
// ADMIN REGISTRATION & SUBMISSION MANAGEMENT OPERATIONS
// ============================================================================

export function adminGetParticipantOverview(filters?: {
  search?: string;
  competitionId?: string;
  registrationStatus?: string;
}): {
  participants: (ParticipantProfileRow & { registrationCount: number })[];
  registrations: AdminRegistrationItem[];
  announcements: CompetitionAnnouncementRow[];
  submissionSettings: Record<
    string,
    {
      competitionId: string;
      submissionOpen: boolean;
      submissionDeadlineIso: string | null;
      submissionInstructions: string;
      allowReplacement: boolean;
    }
  >;
} {
  const search = (filters?.search ?? '').trim().toLowerCase();
  const competitionFilter = (filters?.competitionId ?? '').trim();
  const statusFilter = (filters?.registrationStatus ?? '').trim();

  const pRows = db
    .prepare('SELECT * FROM participants ORDER BY created_at DESC')
    .all() as unknown as RawParticipantRow[];

  const pMap = new Map<string, ParticipantProfileRow>();
  for (const p of pRows) {
    pMap.set(p.id, mapParticipant(p));
  }

  const regRows = db
    .prepare('SELECT * FROM competition_registrations ORDER BY created_at DESC')
    .all() as unknown as RawRegistrationRow[];

  const hydrated = hydrateRegistrations(regRows);

  const regCountByParticipant = new Map<string, number>();
  for (const reg of hydrated) {
    regCountByParticipant.set(
      reg.participantId,
      (regCountByParticipant.get(reg.participantId) ?? 0) + 1
    );
  }

  const filteredRegistrations: AdminRegistrationItem[] = hydrated
    .map((reg) => {
      const participant = pMap.get(reg.participantId);
      if (!participant) return null;
      return { ...reg, participant };
    })
    .filter((item): item is AdminRegistrationItem => {
      if (!item) return false;
      if (competitionFilter && item.competitionId !== competitionFilter) return false;
      if (statusFilter && item.status !== statusFilter) return false;
      if (search) {
        const haystack = [
          item.registrationCode,
          item.competitionTitle,
          item.teamName,
          item.participant.fullName,
          item.participant.email,
          item.participant.school,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(search)) return false;
      }
      return true;
    });

  const filteredParticipants = Array.from(pMap.values())
    .map((p) => ({
      ...p,
      registrationCount: regCountByParticipant.get(p.id) ?? 0,
    }))
    .filter((p) => {
      if (!search) return true;
      const haystack = [p.fullName, p.email, p.school, p.grade]
        .join(' ')
        .toLowerCase();
      return haystack.includes(search);
    });

  const announcementsRows = db
    .prepare('SELECT * FROM competition_announcements ORDER BY created_at DESC')
    .all() as unknown as {
    id: string;
    competition_id: string | null;
    title: string;
    message: string;
    created_by: string;
    created_at: string;
  }[];

  const announcements: CompetitionAnnouncementRow[] = announcementsRows.map((a) => ({
    id: a.id,
    competitionId: a.competition_id || null,
    title: a.title,
    message: a.message,
    createdBy: a.created_by,
    createdAt: a.created_at,
  }));

  const submissionSettings: Record<
    string,
    {
      competitionId: string;
      submissionOpen: boolean;
      submissionDeadlineIso: string | null;
      submissionInstructions: string;
      allowReplacement: boolean;
    }
  > = {};
  for (const compId of Object.keys(COMPETITION_CATALOG_RULES)) {
    submissionSettings[compId] = {
      competitionId: compId,
      ...getSubmissionSettingsForCompetition(compId),
    };
  }

  return {
    participants: filteredParticipants,
    registrations: filteredRegistrations,
    announcements,
    submissionSettings,
  };
}

export function adminUpdateRegistrationStatus(
  registrationId: string,
  status: RegistrationStatus
): void {
  const valid: RegistrationStatus[] = ['Confirmed', 'Pending', 'Waitlisted', 'Cancelled'];
  if (!valid.includes(status)) {
    throw new Error('Invalid registration status.');
  }
  const now = new Date().toISOString();
  const info = db
    .prepare('UPDATE competition_registrations SET status = ?, updated_at = ? WHERE id = ?')
    .run(status, now, registrationId);
  if (info.changes === 0) {
    throw new Error('Registration record not found.');
  }
}

export function adminUpdateSubmissionReview(params: {
  submissionId: string;
  status: SubmissionStatus;
  adminFeedback?: string;
  allowReplace?: boolean;
}): CompetitionSubmissionRow {
  const valid: SubmissionStatus[] = [
    'Submitted',
    'Under Review',
    'Accepted',
    'Revision Requested',
    'Disqualified',
  ];
  if (!valid.includes(params.status)) {
    throw new Error('Invalid submission status.');
  }
  const existing = db
    .prepare('SELECT * FROM competition_submissions WHERE id = ?')
    .get(params.submissionId) as RawSubmissionRow | undefined;
  if (!existing) {
    throw new Error('Submission record not found.');
  }

  const now = new Date().toISOString();
  const nextAllowReplace =
    typeof params.allowReplace === 'boolean'
      ? params.allowReplace
        ? 1
        : 0
      : existing.allow_replace;

  db.prepare(
    `UPDATE competition_submissions
     SET status = ?, admin_feedback = ?, allow_replace = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    params.status,
    (params.adminFeedback ?? existing.admin_feedback).trim().slice(0, 1200),
    nextAllowReplace,
    now,
    params.submissionId
  );

  const updated = db
    .prepare('SELECT * FROM competition_submissions WHERE id = ?')
    .get(params.submissionId) as unknown as RawSubmissionRow;
  return mapSubmission(updated, false);
}

export function adminCreateAnnouncement(params: {
  competitionId?: string | null;
  title: string;
  message: string;
  createdBy: string;
}): CompetitionAnnouncementRow {
  const title = params.title.trim();
  const message = params.message.trim();
  if (title.length < 3 || title.length > 140) {
    throw new Error('Announcement title must be between 3 and 140 characters.');
  }
  if (message.length < 5 || message.length > 2000) {
    throw new Error('Announcement message must be between 5 and 2000 characters.');
  }

  const compId = params.competitionId?.trim() || null;
  if (compId && !COMPETITION_CATALOG_RULES[compId]) {
    throw new Error('Invalid competition selected for announcement.');
  }

  const id = `ann_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO competition_announcements (id, competition_id, title, message, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, compId, title, message, params.createdBy, now);

  return {
    id,
    competitionId: compId,
    title,
    message,
    createdBy: params.createdBy,
    createdAt: now,
  };
}

export function adminDeleteAnnouncement(id: string): void {
  db.prepare('DELETE FROM competition_announcements WHERE id = ?').run(id);
}
