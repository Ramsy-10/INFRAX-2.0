#!/usr/bin/env node
/**
 * INFRAX 2027 — Firebase Firestore Registrations to MySQL Migrator (Phase 1)
 *
 * Converts exported Firestore registration collections (`registrations`,
 * `registration_locks`, `registration_counters`, `email_delivery_status`) into an
 * idempotent MySQL UTF-8 SQL seed script (`database/seed_registrations_from_firestore.sql`)
 * preserving every existing registration ID (GD 1, SF 1, ...), school/email lock,
 * team member role array, teacher-in-charge info, admin review state, and email status.
 *
 * Supported input sources:
 *   1. Local JSON export file (`--input <path>`, default: database/firestore_registrations_export.json)
 *      Shape: { registrations: {...}|[...], registration_locks?: ..., registration_counters?: ..., email_delivery_status?: ... }
 *   2. Direct Firestore REST pull using a Firebase OAuth2 access token (`--access-token <token>`)
 *      or env `FIRESTORE_ACCESS_TOKEN` (never hardcoded).
 *   3. Built-in validation self-test (`--self-test`) verifying deterministic SQL output.
 *
 * Usage:
 *   node database/migrate_firestore_registrations_to_mysql.mjs --input path/to/export.json
 *   node database/migrate_firestore_registrations_to_mysql.mjs --access-token "$TOKEN" --out database/seed_registrations_from_firestore.sql
 *   node database/migrate_firestore_registrations_to_mysql.mjs --self-test
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();
const FIREBASE_CONFIG_PATH = path.join(ROOT_DIR, 'firebase-applet-config.json');
const DEFAULT_INPUT_PATH = path.join(ROOT_DIR, 'database', 'firestore_registrations_export.json');
const DEFAULT_OUTPUT_PATH = path.join(ROOT_DIR, 'database', 'seed_registrations_from_firestore.sql');

const COMP_SPEC_MAP = {
  'graphic-design': { code: 'GD', title: 'Graphic Design', slug: 'graphic-design', type: 'Individual', onePerSchool: false },
  'short-film': { code: 'SF', title: 'Short Film', slug: 'short-film', type: 'Team', onePerSchool: true },
  'presentation-design': { code: 'PD', title: 'Presentation Design', slug: 'presentation-design', type: 'Individual', onePerSchool: false },
  'web-design': { code: 'WD', title: 'Web Design', slug: 'web-design', type: 'Individual', onePerSchool: false },
  'ict-quiz': { code: 'IQ', title: 'ICT Quiz', slug: 'ict-quiz', type: 'Team', onePerSchool: true },
  debate: { code: 'DB', title: 'Debate', slug: 'debate', type: 'Team', onePerSchool: true },
  'video-editing': { code: 'VE', title: 'Video Editing Competition', slug: 'video-editing', type: 'Individual', onePerSchool: false },
};

function parseArgs(argv) {
  const args = {
    input: DEFAULT_INPUT_PATH,
    output: DEFAULT_OUTPUT_PATH,
    accessToken: process.env.FIRESTORE_ACCESS_TOKEN || '',
    dryRun: false,
    selfTest: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--input' && argv[i + 1]) {
      args.input = path.resolve(ROOT_DIR, argv[++i]);
    } else if (a === '--out' && argv[i + 1]) {
      args.output = path.resolve(ROOT_DIR, argv[++i]);
    } else if (a === '--access-token' && argv[i + 1]) {
      args.accessToken = argv[++i];
    } else if (a === '--dry-run') {
      args.dryRun = true;
    } else if (a === '--self-test') {
      args.selfTest = true;
    }
  }
  return args;
}

function sqlStr(val) {
  if (val === null || val === undefined) return 'NULL';
  const str = String(val);
  return (
    "'" +
    str
      .replace(/\\/g, '\\\\')
      .replace(/\0/g, '\\0')
      .replace(/\n/g, '\\n')
      .replace(/\r/g, '\\r')
      .replace(/'/g, "\\'")
      .replace(/"/g, '\\"')
      .replace(/\x1a/g, '\\Z') +
    "'"
  );
}

function sqlNum(val, fallback = 0) {
  if (val === null || val === undefined) return 'NULL';
  const n = Number(val);
  return Number.isFinite(n) ? String(Math.trunc(n)) : String(fallback);
}

function sha256Hex(raw) {
  return crypto.createHash('sha256').update(String(raw)).digest('hex');
}

function toIsoTimestamp(val, fallbackIso = new Date().toISOString()) {
  if (!val) return fallbackIso;
  if (typeof val === 'string') {
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? fallbackIso : d.toISOString();
  }
  if (typeof val === 'number' && Number.isFinite(val)) {
    return new Date(val).toISOString();
  }
  if (typeof val === 'object') {
    const secs = val.seconds ?? val._seconds;
    const nanos = val.nanoseconds ?? val._nanoseconds ?? 0;
    if (typeof secs === 'number' && Number.isFinite(secs)) {
      const ms = secs * 1000 + Math.floor(Number(nanos) / 1e6);
      return new Date(ms).toISOString();
    }
  }
  return fallbackIso;
}

function parseRegistrationNumber(code) {
  const m = String(code || '')
    .trim()
    .toUpperCase()
    .match(/^(?:GD|SF|PD|WD|IQ|DB|VE)\s+(\d+)$/);
  return m ? parseInt(m[1], 10) : 0;
}

function collectionToEntries(rawCollection) {
  if (!rawCollection) return [];
  if (Array.isArray(rawCollection)) {
    return rawCollection
      .filter((item) => item && typeof item === 'object')
      .map((item, idx) => ({
        id: String(item.id || item.registrationId || item.lockId || item.code || `doc_${idx + 1}`),
        data: item,
      }));
  }
  if (typeof rawCollection === 'object') {
    return Object.entries(rawCollection)
      .filter(([, v]) => v && typeof v === 'object')
      .map(([id, data]) => ({ id, data }));
  }
  return [];
}

function decodeFirestoreValue(v) {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return String(v.stringValue);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('timestampValue' in v) return String(v.timestampValue);
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) {
    const vals = v.arrayValue?.values || [];
    return vals.map(decodeFirestoreValue);
  }
  if ('mapValue' in v) {
    const fields = v.mapValue?.fields || {};
    const obj = {};
    for (const [k, fv] of Object.entries(fields)) {
      obj[k] = decodeFirestoreValue(fv);
    }
    return obj;
  }
  return null;
}

async function fetchCollectionFromFirestoreRest(projectId, databaseId, collectionName, accessToken) {
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents/${encodeURIComponent(collectionName)}`;
  const docs = [];
  let pageToken = '';

  while (true) {
    const url = pageToken
      ? `${baseUrl}?pageSize=300&pageToken=${encodeURIComponent(pageToken)}`
      : `${baseUrl}?pageSize=300`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Firestore REST fetch failed for ${collectionName} (${res.status}): ${txt}`);
    }
    const payload = await res.json();
    for (const d of payload.documents || []) {
      const docId = String(d.name || '').split('/').pop() || '';
      const decoded = {};
      for (const [k, fv] of Object.entries(d.fields || {})) {
        decoded[k] = decodeFirestoreValue(fv);
      }
      docs.push({ id: docId, ...decoded });
    }
    if (!payload.nextPageToken) break;
    pageToken = payload.nextPageToken;
  }
  return docs;
}

export function buildMigrationSql(exportData) {
  const nowIso = new Date().toISOString();
  const regEntries = collectionToEntries(exportData.registrations);
  const lockEntries = collectionToEntries(exportData.registration_locks);
  const counterEntries = collectionToEntries(exportData.registration_counters);
  const emailEntries = collectionToEntries(exportData.email_delivery_status);

  const lines = [];
  lines.push('-- ============================================================================');
  lines.push('-- INFRAX 2027 — Firebase Firestore to MySQL Registration Migration Seed');
  lines.push(`-- Generated at: ${nowIso}`);
  lines.push('-- Prerequisite: database/schema.sql and database/migrations/001_phase1_registration_upgrade.sql');
  lines.push('-- ============================================================================');
  lines.push('');
  lines.push('SET NAMES utf8mb4;');
  lines.push('SET FOREIGN_KEY_CHECKS = 0;');
  lines.push('START TRANSACTION;');
  lines.push('');

  const participantByEmail = new Map();
  const maxSeqByCode = new Map();
  const seenRegistrationIds = new Set();

  for (const { id: docId, data: r } of regEntries) {
    const regId = String(r.id || docId).trim();
    const compId = String(r.competitionId || '').trim();
    const spec = COMP_SPEC_MAP[compId];
    if (!regId || !spec) {
      continue;
    }
    seenRegistrationIds.add(regId);

    const participantEmail = String(r.participantEmail || '').trim();
    const emailNorm = participantEmail.toLowerCase();
    const participantName = String(r.participantName || '').trim() || 'Participant';
    const schoolId = String(r.schoolId || '').trim();
    const schoolName = String(r.schoolName || '').trim();
    const participantGrade = Math.max(1, Math.min(13, Number(r.participantGrade) || 8));
    const participantPhone = String(r.participantPhone || '').trim();
    const createdAt = toIsoTimestamp(r.createdAt, nowIso);
    const updatedAt = toIsoTimestamp(r.updatedAt, createdAt);

    let participantId = participantByEmail.get(emailNorm);
    if (!participantId) {
      const emailHash = sha256Hex(emailNorm || regId);
      participantId = `p_${emailHash.slice(0, 16)}`;
      participantByEmail.set(emailNorm, participantId);
      const participantCode = `INFX-P-${emailHash.slice(0, 6).toUpperCase()}`;

      lines.push(
        `INSERT INTO \`participants\` (\`id\`, \`participant_code\`, \`email\`, \`email_normalized\`, \`full_name\`, \`school\`, \`grade\`, \`contact_number\`, \`account_status\`, \`email_verified\`, \`created_at\`, \`updated_at\`) ` +
          `VALUES (${sqlStr(participantId)}, ${sqlStr(participantCode)}, ${sqlStr(participantEmail)}, ${sqlStr(emailNorm)}, ${sqlStr(participantName)}, ${sqlStr(schoolName)}, ${sqlStr(`Grade ${participantGrade}`)}, ${sqlStr(participantPhone)}, 'Confirmed', 0, ${sqlStr(createdAt)}, ${sqlStr(updatedAt)}) ` +
          `ON DUPLICATE KEY UPDATE \`full_name\` = VALUES(\`full_name\`), \`school\` = VALUES(\`school\`), \`grade\` = VALUES(\`grade\`), \`contact_number\` = VALUES(\`contact_number\`), \`updated_at\` = VALUES(\`updated_at\`);`
      );
    }

    const regCode = String(r.registrationCode || '').trim() || regId;
    const compCode = String(r.competitionCode || spec.code).trim().toUpperCase();
    const regCat = String(r.registrationCategory || 'Intra-School').trim();
    const partType = String(r.participationType || spec.type).trim();
    const teamMembers = Array.isArray(r.teamMembers) ? r.teamMembers : [];
    const teacherInCharge =
      r.teacherInCharge && typeof r.teacherInCharge === 'object'
        ? r.teacherInCharge
        : { name: '', phone: '', email: '' };
    const status = String(r.status || 'Pending Verification').trim();
    const emailLockId =
      r.emailLockId ||
      (emailNorm ? `participant_comp__${compId}__${sha256Hex(`${compId}:${emailNorm}`).slice(0, 32)}` : null);
    const schoolLockId =
      r.schoolLockId || (spec.onePerSchool && schoolId ? `school_limit__${compId}__${schoolId}` : null);
    const reviewedBy = r.reviewedBy ? String(r.reviewedBy) : null;
    const reviewedAt = r.reviewedAt ? toIsoTimestamp(r.reviewedAt, null) : null;
    const reviewNotes = r.reviewNotes !== undefined && r.reviewNotes !== null ? String(r.reviewNotes) : null;

    const parsedNum = parseRegistrationNumber(regCode);
    if (parsedNum > 0) {
      maxSeqByCode.set(compCode, Math.max(maxSeqByCode.get(compCode) || 0, parsedNum));
    }

    lines.push(
      `INSERT INTO \`competition_registrations\` (` +
        `\`id\`, \`registration_code\`, \`participant_id\`, \`competition_id\`, \`competition_slug\`, \`competition_title\`, ` +
        `\`competition_code\`, \`category\`, \`registration_category\`, \`participation_type\`, \`school_id\`, \`school_name\`, ` +
        `\`participant_name\`, \`participant_email\`, \`participant_grade\`, \`participant_phone\`, \`team_name\`, \`team_members_json\`, ` +
        `\`teacher_in_charge_json\`, \`status\`, \`owner_uid\`, \`email_lock_id\`, \`school_lock_id\`, ` +
        `\`reviewed_by\`, \`reviewed_at\`, \`review_notes\`, \`created_at\`, \`updated_at\`` +
        `) VALUES (` +
        `${sqlStr(regId)}, ${sqlStr(regCode)}, ${sqlStr(participantId)}, ${sqlStr(compId)}, ${sqlStr(r.competitionSlug || spec.slug)}, ${sqlStr(r.competitionTitle || spec.title)}, ` +
        `${sqlStr(compCode)}, ${sqlStr(regCat)}, ${sqlStr(regCat)}, ${sqlStr(partType)}, ${sqlStr(schoolId)}, ${sqlStr(schoolName)}, ` +
        `${sqlStr(participantName)}, ${sqlStr(participantEmail)}, ${sqlNum(participantGrade, 8)}, ${sqlStr(participantPhone)}, ${sqlStr(r.teamName || '')}, ${sqlStr(JSON.stringify(teamMembers))}, ` +
        `${sqlStr(JSON.stringify(teacherInCharge))}, ${sqlStr(status)}, ${sqlStr(r.ownerUid || null)}, ${sqlStr(emailLockId)}, ${sqlStr(schoolLockId)}, ` +
        `${sqlStr(reviewedBy)}, ${sqlStr(reviewedAt)}, ${sqlStr(reviewNotes)}, ${sqlStr(createdAt)}, ${sqlStr(updatedAt)}` +
        `) ON DUPLICATE KEY UPDATE ` +
        `\`registration_code\` = VALUES(\`registration_code\`), ` +
        `\`competition_code\` = VALUES(\`competition_code\`), ` +
        `\`registration_category\` = VALUES(\`registration_category\`), ` +
        `\`school_id\` = VALUES(\`school_id\`), ` +
        `\`school_name\` = VALUES(\`school_name\`), ` +
        `\`participant_name\` = VALUES(\`participant_name\`), ` +
        `\`participant_email\` = VALUES(\`participant_email\`), ` +
        `\`participant_grade\` = VALUES(\`participant_grade\`), ` +
        `\`participant_phone\` = VALUES(\`participant_phone\`), ` +
        `\`team_name\` = VALUES(\`team_name\`), ` +
        `\`team_members_json\` = VALUES(\`team_members_json\`), ` +
        `\`teacher_in_charge_json\` = VALUES(\`teacher_in_charge_json\`), ` +
        `\`status\` = VALUES(\`status\`), ` +
        `\`reviewed_by\` = VALUES(\`reviewed_by\`), ` +
        `\`reviewed_at\` = VALUES(\`reviewed_at\`), ` +
        `\`review_notes\` = VALUES(\`review_notes\`), ` +
        `\`updated_at\` = VALUES(\`updated_at\`);`
    );
  }

  lines.push('');

  // Registration locks
  const writtenLocks = new Set();
  for (const { id: docId, data: l } of lockEntries) {
    const lockId = String(l.lockId || docId).trim();
    const lockType = String(l.type || l.lockType || (lockId.startsWith('school_limit__') ? 'school' : 'email'));
    const compId = String(l.competitionId || '').trim();
    const schoolId = l.schoolId ? String(l.schoolId) : null;
    const emailNorm = l.email ? String(l.email).trim().toLowerCase() : null;
    const regId = String(l.registrationId || '').trim();
    const createdAt = toIsoTimestamp(l.createdAt, nowIso);
    if (!lockId || !compId || !regId) continue;
    writtenLocks.add(lockId);
    lines.push(
      `INSERT INTO \`registration_locks\` (\`lock_id\`, \`lock_type\`, \`competition_id\`, \`school_id\`, \`email_normalized\`, \`registration_id\`, \`created_at\`) ` +
        `VALUES (${sqlStr(lockId)}, ${sqlStr(lockType)}, ${sqlStr(compId)}, ${sqlStr(schoolId)}, ${sqlStr(emailNorm)}, ${sqlStr(regId)}, ${sqlStr(createdAt)}) ` +
        `ON DUPLICATE KEY UPDATE \`registration_id\` = VALUES(\`registration_id\`), \`school_id\` = VALUES(\`school_id\`), \`email_normalized\` = VALUES(\`email_normalized\`);`
    );
  }

  // Fallback: reconstruct missing locks for active registrations when registration_locks wasn't exported
  if (lockEntries.length === 0) {
    for (const { id: docId, data: r } of regEntries) {
      const regId = String(r.id || docId).trim();
      const status = String(r.status || 'Pending Verification');
      if (status === 'Rejected' || status === 'Cancelled') continue;
      const compId = String(r.competitionId || '').trim();
      const spec = COMP_SPEC_MAP[compId];
      if (!spec) continue;
      const emailNorm = String(r.participantEmail || '').trim().toLowerCase();
      const createdAt = toIsoTimestamp(r.createdAt, nowIso);

      if (emailNorm) {
        const eLock = r.emailLockId || `participant_comp__${compId}__${sha256Hex(`${compId}:${emailNorm}`).slice(0, 32)}`;
        if (!writtenLocks.has(eLock)) {
          writtenLocks.add(eLock);
          lines.push(
            `INSERT IGNORE INTO \`registration_locks\` (\`lock_id\`, \`lock_type\`, \`competition_id\`, \`school_id\`, \`email_normalized\`, \`registration_id\`, \`created_at\`) ` +
              `VALUES (${sqlStr(eLock)}, 'email', ${sqlStr(compId)}, NULL, ${sqlStr(emailNorm)}, ${sqlStr(regId)}, ${sqlStr(createdAt)});`
          );
        }
      }
      if (spec.onePerSchool && r.schoolId) {
        const sLock = r.schoolLockId || `school_limit__${compId}__${String(r.schoolId).trim()}`;
        if (!writtenLocks.has(sLock)) {
          writtenLocks.add(sLock);
          lines.push(
            `INSERT IGNORE INTO \`registration_locks\` (\`lock_id\`, \`lock_type\`, \`competition_id\`, \`school_id\`, \`email_normalized\`, \`registration_id\`, \`created_at\`) ` +
              `VALUES (${sqlStr(sLock)}, 'school', ${sqlStr(compId)}, ${sqlStr(String(r.schoolId).trim())}, NULL, ${sqlStr(regId)}, ${sqlStr(createdAt)});`
          );
        }
      }
    }
  }

  lines.push('');

  // Counters: combine exported counter values and max observed code sequence
  const counterMap = new Map();
  for (const [compId, spec] of Object.entries(COMP_SPEC_MAP)) {
    counterMap.set(spec.code, {
      code: spec.code,
      competitionId: compId,
      lastNumber: maxSeqByCode.get(spec.code) || 0,
      updatedAt: nowIso,
    });
  }
  for (const { id: docId, data: c } of counterEntries) {
    const code = String(c.code || docId).trim().toUpperCase();
    const existing = counterMap.get(code);
    if (!existing) continue;
    const exportedLast = Number(c.lastNumber) || 0;
    existing.lastNumber = Math.max(existing.lastNumber, exportedLast);
    existing.updatedAt = toIsoTimestamp(c.updatedAt, nowIso);
  }
  for (const ctr of counterMap.values()) {
    lines.push(
      `INSERT INTO \`registration_counters\` (\`competition_code\`, \`competition_id\`, \`last_number\`, \`updated_at\`) ` +
        `VALUES (${sqlStr(ctr.code)}, ${sqlStr(ctr.competitionId)}, ${sqlNum(ctr.lastNumber, 0)}, ${sqlStr(ctr.updatedAt)}) ` +
        `ON DUPLICATE KEY UPDATE \`last_number\` = GREATEST(\`last_number\`, VALUES(\`last_number\`)), \`updated_at\` = VALUES(\`updated_at\`);`
    );
  }

  lines.push('');

  // Email delivery status
  for (const { id: docId, data: e } of emailEntries) {
    const regId = String(e.registrationId || docId).trim();
    if (!regId || (seenRegistrationIds.size > 0 && !seenRegistrationIds.has(regId))) continue;
    const status = String(e.status || 'Not Configured');
    const provider = String(e.provider || 'none');
    const errorSummary = String(e.errorSummary || '');
    const attempts = Math.max(0, Number(e.attempts) || 0);
    const lastAttemptAt = e.lastAttemptAt ? toIsoTimestamp(e.lastAttemptAt, nowIso) : null;
    lines.push(
      `INSERT INTO \`email_delivery_status\` (\`registration_id\`, \`status\`, \`provider\`, \`error_summary\`, \`attempts\`, \`last_attempt_at\`) ` +
        `VALUES (${sqlStr(regId)}, ${sqlStr(status)}, ${sqlStr(provider)}, ${sqlStr(errorSummary)}, ${sqlNum(attempts, 0)}, ${sqlStr(lastAttemptAt)}) ` +
        `ON DUPLICATE KEY UPDATE \`status\` = VALUES(\`status\`), \`provider\` = VALUES(\`provider\`), \`error_summary\` = VALUES(\`error_summary\`), \`attempts\` = GREATEST(\`attempts\`, VALUES(\`attempts\`)), \`last_attempt_at\` = VALUES(\`last_attempt_at\`);`
    );
  }

  lines.push('');
  lines.push('COMMIT;');
  lines.push('SET FOREIGN_KEY_CHECKS = 1;');
  lines.push('');

  return {
    sql: lines.join('\n'),
    stats: {
      registrations: regEntries.length,
      participants: participantByEmail.size,
      locks: writtenLocks.size,
      counters: counterMap.size,
      emailStatuses: emailEntries.length,
    },
  };
}

function runSelfTest() {
  const sample = {
    registrations: [
      {
        id: 'reg_sample_gd_1',
        registrationCode: 'GD 1',
        competitionId: 'graphic-design',
        competitionSlug: 'graphic-design',
        competitionTitle: 'Graphic Design',
        competitionCode: 'GD',
        registrationCategory: 'Intra-School',
        participationType: 'Individual',
        schoolId: 'bandaranayaka-maha-vidyalaya',
        schoolName: 'Bandaranayaka Maha Vidyalaya',
        participantName: 'Test Student',
        participantEmail: 'test.student@example.com',
        participantGrade: 11,
        participantPhone: '0771234567',
        teamName: '',
        teamMembers: [],
        teacherInCharge: { name: '', phone: '', email: '' },
        status: 'Verified',
        createdAt: '2026-12-10T10:00:00.000Z',
        updatedAt: '2026-12-10T10:05:00.000Z',
      },
      {
        id: 'reg_sample_sf_1',
        registrationCode: 'SF 1',
        competitionId: 'short-film',
        competitionSlug: 'short-film',
        competitionTitle: 'Short Film',
        competitionCode: 'SF',
        registrationCategory: 'Inter-School',
        participationType: 'Team',
        schoolId: 'school-a',
        schoolName: 'School A',
        participantName: 'Team Lead',
        participantEmail: 'lead@example.com',
        participantGrade: 12,
        participantPhone: '0719876543',
        teamName: 'Frame Makers',
        teamMembers: [{ name: 'Team Lead', grade: 12, roles: ['Director', 'Video Editor'] }],
        teacherInCharge: { name: 'Mr. Silva', phone: '0770001122', email: 'silva@schoola.lk' },
        status: 'Pending Verification',
        createdAt: '2026-12-11T08:30:00.000Z',
        updatedAt: '2026-12-11T08:30:00.000Z',
      },
    ],
    email_delivery_status: {
      reg_sample_gd_1: {
        registrationId: 'reg_sample_gd_1',
        status: 'Sent',
        provider: 'smtp',
        errorSummary: '',
        attempts: 1,
        lastAttemptAt: '2026-12-10T10:00:05.000Z',
      },
    },
  };

  const out = buildMigrationSql(sample);
  if (
    !out.sql.includes("'GD 1'") ||
    !out.sql.includes("'SF 1'") ||
    !out.sql.includes('school_limit__short-film__school-a') ||
    !out.sql.includes('Director')
  ) {
    throw new Error('Self-test SQL output validation failed.');
  }
  console.log('Self-test passed:', out.stats);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.selfTest) {
    runSelfTest();
    return;
  }

  let exportData = null;

  if (args.accessToken) {
    if (!fs.existsSync(FIREBASE_CONFIG_PATH)) {
      throw new Error('firebase-applet-config.json not found in workspace root.');
    }
    const fbCfg = JSON.parse(fs.readFileSync(FIREBASE_CONFIG_PATH, 'utf8'));
    const projectId = fbCfg.projectId;
    const databaseId = fbCfg.firestoreDatabaseId || '(default)';
    console.log(`Fetching registration collections from Firestore project=${projectId} database=${databaseId}...`);
    const [registrations, registration_locks, registration_counters, email_delivery_status] = await Promise.all([
      fetchCollectionFromFirestoreRest(projectId, databaseId, 'registrations', args.accessToken),
      fetchCollectionFromFirestoreRest(projectId, databaseId, 'registration_locks', args.accessToken),
      fetchCollectionFromFirestoreRest(projectId, databaseId, 'registration_counters', args.accessToken),
      fetchCollectionFromFirestoreRest(projectId, databaseId, 'email_delivery_status', args.accessToken),
    ]);
    exportData = { registrations, registration_locks, registration_counters, email_delivery_status };
  } else if (fs.existsSync(args.input)) {
    exportData = JSON.parse(fs.readFileSync(args.input, 'utf8'));
  } else {
    console.error(
      `No Firestore export file found at ${args.input} and no --access-token / FIRESTORE_ACCESS_TOKEN provided.\n` +
        `Export your Firestore collections ('registrations', 'registration_locks', 'registration_counters', 'email_delivery_status') to JSON and re-run with --input <file>.json.`
    );
    process.exit(1);
  }

  const { sql, stats } = buildMigrationSql(exportData);
  if (args.dryRun) {
    console.log('Dry run summary:', stats);
    return;
  }

  fs.mkdirSync(path.dirname(args.output), { recursive: true });
  fs.writeFileSync(args.output, sql, 'utf8');
  console.log(`Wrote MySQL registration seed to ${args.output}`, stats);
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isCli) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
