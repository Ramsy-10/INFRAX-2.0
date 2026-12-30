import type { NextFunction, Request, Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import fs from 'node:fs';
import path from 'node:path';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(
  fs.readFileSync(configPath, 'utf-8')
) as FirebaseAppletConfig;

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });

const adminAuth = getAuth(adminApp);
const BOOTSTRAP_ADMIN_EMAIL = 'wijnelum@gmail.com';

export interface AuthenticatedAdminRequest extends Request {
  adminUser?: {
    uid: string;
    email: string;
    authTimeSeconds: number;
  };
}

const ALLOWED_VOTING_RESET_COLLECTIONS = new Set([
  'short_film_votes',
  'short_film_voter_locks',
]);

async function isUidInAdminsCollection(uid: string, bearerToken: string): Promise<boolean> {
  const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents/admins/${encodeURIComponent(uid)}`;

  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${bearerToken}`,
    },
  });

  return res.ok;
}

export interface VerifiedGoogleVoter {
  uid: string;
  email: string;
}

const VALID_FIREBASE_UID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export async function verifyFirebaseGoogleVoterToken(
  token: string
): Promise<VerifiedGoogleVoter> {
  const decoded = await adminAuth.verifyIdToken(token);
  if (!decoded.uid || !VALID_FIREBASE_UID_RE.test(decoded.uid)) {
    throw new Error('INVALID_VOTER_UID');
  }
  if (!decoded.email || decoded.email_verified !== true) {
    throw new Error('UNVERIFIED_GOOGLE_EMAIL');
  }
  const signInProvider = decoded.firebase?.sign_in_provider;
  if (signInProvider !== 'google.com') {
    throw new Error('GOOGLE_PROVIDER_REQUIRED');
  }
  return {
    uid: decoded.uid,
    email: decoded.email.trim().toLowerCase(),
  };
}

export async function checkFirestoreVoterLockExists(
  uid: string,
  bearerToken: string
): Promise<boolean> {
  if (!VALID_FIREBASE_UID_RE.test(uid)) return false;
  const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents/short_film_voter_locks/${encodeURIComponent(uid)}`;

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${bearerToken}`,
      },
    });
    return res.ok;
  } catch {
    return false;
  }
}

export interface FirestoreShortFilmVoteDoc {
  uid: string;
  filmId: string;
  maskedEmail: string;
  schoolName: string;
  createdAtMs: number;
}

export async function fetchFirestoreShortFilmVotesForAdmin(
  adminBearerToken: string
): Promise<FirestoreShortFilmVoteDoc[]> {
  const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
  const runQueryUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents:runQuery`;
  const results: FirestoreShortFilmVoteDoc[] = [];
  let lastDocName = '';

  try {
    for (let page = 0; page < 20; page++) {
      const structuredQuery: Record<string, unknown> = {
        from: [{ collectionId: 'short_film_votes' }],
        orderBy: [{ field: { fieldPath: '__name__' }, direction: 'ASCENDING' }],
        limit: 300,
      };
      if (lastDocName) {
        structuredQuery.startAt = {
          values: [{ referenceValue: lastDocName }],
          before: false,
        };
      }

      const res = await fetch(runQueryUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminBearerToken}`,
        },
        body: JSON.stringify({ structuredQuery }),
      });
      if (!res.ok) {
        const detail = await res.text().catch(() => '');
        console.warn(
          `Firestore short_film_votes admin sync returned ${res.status}:`,
          detail.slice(0, 200)
        );
        break;
      }

      const rows = (await res.json()) as Array<{
        document?: {
          name?: string;
          fields?: {
            uid?: { stringValue?: string };
            filmId?: { stringValue?: string };
            maskedEmail?: { stringValue?: string };
            schoolName?: { stringValue?: string };
            createdAt?: { timestampValue?: string };
          };
        };
      }>;

      const docsInPage = (Array.isArray(rows) ? rows : []).filter((r) => Boolean(r.document));
      if (docsInPage.length === 0) break;

      for (const row of docsInPage) {
        const docItem = row.document;
        if (!docItem) continue;
        if (docItem.name) {
          lastDocName = docItem.name;
        }
        const f = docItem.fields;
        const uid = f?.uid?.stringValue?.trim() || '';
        const filmId = f?.filmId?.stringValue?.trim() || '';
        if (!uid || !filmId) continue;
        const maskedEmail = f?.maskedEmail?.stringValue?.trim() || 'verified@gmail.com';
        const schoolName = f?.schoolName?.stringValue?.trim() || 'Participating School';
        const tsRaw = f?.createdAt?.timestampValue;
        const parsedMs = tsRaw ? Date.parse(tsRaw) : Number.NaN;
        results.push({
          uid,
          filmId,
          maskedEmail,
          schoolName,
          createdAtMs: Number.isNaN(parsedMs) ? Date.now() : parsedMs,
        });
      }

      if (docsInPage.length < 300 || !lastDocName) break;
    }
  } catch (err) {
    console.warn('Firestore short_film_votes admin sync skipped:', err);
  }

  return results;
}

export interface FirestoreVotingSnapshot {
  hasCloudConfig: boolean;
  fetchedFullAdminCollections: boolean;
  config: {
    isOpen: boolean;
    manualPaused: boolean;
    opensAt: string | null;
    closesAt: string | null;
    eligibilityMode: 'invited_school' | 'both' | 'approved_list' | 'invitation_code';
    themeLabel: string;
    themeTitle: string;
    themeAccentColor: string;
    themeSurfaceColor: string;
    updatedAt: string;
  } | null;
  films: Array<{
    id: string;
    schoolName: string;
    schoolLogoUrl: string;
    title: string;
    description: string;
    thumbnailUrl: string;
    videoUrl: string;
    enabled: boolean;
    displayOrder: number;
    createdAt: string;
    updatedAt: string;
    judgesScore?: number;
  }>;
  schools: Array<{
    id: string;
    schoolName: string;
    normalizedName: string;
    logoUrl: string;
    isEligible: boolean;
    createdAt: string;
  }>;
}

type FirestoreFieldMap = Record<
  string,
  {
    stringValue?: string;
    booleanValue?: boolean;
    integerValue?: string | number;
    doubleValue?: number;
    timestampValue?: string;
  }
>;

function readFsString(fields: FirestoreFieldMap | undefined, key: string, fallback = ''): string {
  const val = fields?.[key]?.stringValue;
  return typeof val === 'string' ? val : fallback;
}

function readFsBool(fields: FirestoreFieldMap | undefined, key: string, fallback = false): boolean {
  const val = fields?.[key]?.booleanValue;
  return typeof val === 'boolean' ? val : fallback;
}

function readFsNumber(fields: FirestoreFieldMap | undefined, key: string, fallback = 0): number {
  const field = fields?.[key];
  if (!field) return fallback;
  if (typeof field.doubleValue === 'number' && Number.isFinite(field.doubleValue)) {
    return field.doubleValue;
  }
  if (field.integerValue !== undefined) {
    const parsed = Number(field.integerValue);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function readFsTimestamp(fields: FirestoreFieldMap | undefined, key: string): string {
  const val = fields?.[key]?.timestampValue;
  if (typeof val === 'string' && !Number.isNaN(Date.parse(val))) {
    return val;
  }
  return new Date().toISOString();
}

function extractDocIdFromName(name: string | undefined): string {
  if (!name) return '';
  const idx = name.lastIndexOf('/');
  return idx >= 0 ? name.slice(idx + 1) : name;
}

export async function fetchVotingSnapshotFromFirestore(
  adminBearerToken?: string | null
): Promise<FirestoreVotingSnapshot> {
  const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
  const baseDocsUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents`;
  const runQueryUrl = `${baseDocsUrl}:runQuery`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (adminBearerToken) {
    headers.Authorization = `Bearer ${adminBearerToken}`;
  }

  let hasCloudConfig = false;
  let config: FirestoreVotingSnapshot['config'] = null;
  const films: FirestoreVotingSnapshot['films'] = [];
  const schools: FirestoreVotingSnapshot['schools'] = [];
  const scoreByFilmId = new Map<string, number>();

  try {
    const configRes = await fetch(`${baseDocsUrl}/voting_config/settings`, {
      method: 'GET',
      headers: adminBearerToken ? { Authorization: `Bearer ${adminBearerToken}` } : undefined,
    });

    if (configRes.ok) {
      const configDoc = (await configRes.json()) as { fields?: FirestoreFieldMap };
      const f = configDoc.fields;
      if (f) {
        hasCloudConfig = true;
        const rawMode = readFsString(f, 'eligibilityMode', 'invited_school');
        const eligibilityMode =
          rawMode === 'invited_school' ||
          rawMode === 'both' ||
          rawMode === 'approved_list' ||
          rawMode === 'invitation_code'
            ? rawMode
            : 'invited_school';
        const opensRaw = readFsString(f, 'opensAt', '').trim();
        const closesRaw = readFsString(f, 'closesAt', '').trim();
        config = {
          isOpen: readFsBool(f, 'isOpen', false),
          manualPaused: readFsBool(f, 'manualPaused', false),
          opensAt: opensRaw && !Number.isNaN(Date.parse(opensRaw)) ? opensRaw : null,
          closesAt: closesRaw && !Number.isNaN(Date.parse(closesRaw)) ? closesRaw : null,
          eligibilityMode,
          themeLabel:
            readFsString(f, 'themeLabel', 'INFRAX SHORT FILM COMPETITION') ||
            'INFRAX SHORT FILM COMPETITION',
          themeTitle:
            readFsString(f, 'themeTitle', 'Your choice. Your voice.') || 'Your choice. Your voice.',
          themeAccentColor: readFsString(f, 'themeAccentColor', '#AEDD00') || '#AEDD00',
          themeSurfaceColor: readFsString(f, 'themeSurfaceColor', '#050505') || '#050505',
          updatedAt: readFsTimestamp(f, 'updatedAt'),
        };
      }
    }

    const filmsQuery: Record<string, unknown> = {
      from: [{ collectionId: 'voting_films' }],
      limit: 250,
    };
    if (!adminBearerToken) {
      filmsQuery.where = {
        fieldFilter: {
          field: { fieldPath: 'enabled' },
          op: 'EQUAL',
          value: { booleanValue: true },
        },
      };
    }

    const schoolsQuery: Record<string, unknown> = {
      from: [{ collectionId: 'voting_schools' }],
      limit: 300,
    };
    if (!adminBearerToken) {
      schoolsQuery.where = {
        fieldFilter: {
          field: { fieldPath: 'isEligible' },
          op: 'EQUAL',
          value: { booleanValue: true },
        },
      };
    }

    const requests: Promise<globalThis.Response>[] = [
      fetch(runQueryUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({ structuredQuery: filmsQuery }),
      }),
      fetch(runQueryUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({ structuredQuery: schoolsQuery }),
      }),
    ];

    if (adminBearerToken) {
      requests.push(
        fetch(runQueryUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            structuredQuery: {
              from: [{ collectionId: 'voting_film_scores' }],
              limit: 250,
            },
          }),
        })
      );
    }

    const [filmsRes, schoolsRes, scoresRes] = await Promise.all(requests);

    if (scoresRes?.ok) {
      const scoreRows = (await scoresRes.json()) as Array<{
        document?: { name?: string; fields?: FirestoreFieldMap };
      }>;
      for (const row of Array.isArray(scoreRows) ? scoreRows : []) {
        const d = row.document;
        if (!d?.fields) continue;
        const filmId = readFsString(d.fields, 'filmId', extractDocIdFromName(d.name));
        if (filmId) {
          scoreByFilmId.set(filmId, readFsNumber(d.fields, 'judgesScore', 0));
        }
      }
    }

    if (filmsRes.ok) {
      const filmRows = (await filmsRes.json()) as Array<{
        document?: { name?: string; fields?: FirestoreFieldMap };
      }>;
      for (const row of Array.isArray(filmRows) ? filmRows : []) {
        const d = row.document;
        if (!d?.fields) continue;
        const id = readFsString(d.fields, 'id', extractDocIdFromName(d.name));
        const schoolName = readFsString(d.fields, 'schoolName').trim();
        const title = readFsString(d.fields, 'title').trim();
        if (!id || !schoolName || !title) continue;
        films.push({
          id,
          schoolName,
          schoolLogoUrl: readFsString(d.fields, 'schoolLogoUrl', ''),
          title,
          description: readFsString(d.fields, 'description', ''),
          thumbnailUrl: readFsString(d.fields, 'thumbnailUrl', ''),
          videoUrl: readFsString(d.fields, 'videoUrl', ''),
          enabled: readFsBool(d.fields, 'enabled', true),
          displayOrder: readFsNumber(d.fields, 'displayOrder', 0),
          createdAt: readFsTimestamp(d.fields, 'createdAt'),
          updatedAt: readFsTimestamp(d.fields, 'updatedAt'),
          ...(scoreByFilmId.has(id) ? { judgesScore: scoreByFilmId.get(id) } : {}),
        });
      }
    }

    if (schoolsRes.ok) {
      const schoolRows = (await schoolsRes.json()) as Array<{
        document?: { name?: string; fields?: FirestoreFieldMap };
      }>;
      for (const row of Array.isArray(schoolRows) ? schoolRows : []) {
        const d = row.document;
        if (!d?.fields) continue;
        const id = readFsString(d.fields, 'id', extractDocIdFromName(d.name));
        const schoolName = readFsString(d.fields, 'schoolName').trim();
        if (!id || !schoolName) continue;
        schools.push({
          id,
          schoolName,
          normalizedName: readFsString(d.fields, 'normalizedName', schoolName.toLowerCase()),
          logoUrl: readFsString(d.fields, 'logoUrl', ''),
          isEligible: readFsBool(d.fields, 'isEligible', true),
          createdAt: readFsTimestamp(d.fields, 'createdAt'),
        });
      }
    }
  } catch (err) {
    console.warn('Firestore voting snapshot sync skipped:', err);
  }

  return {
    hasCloudConfig,
    fetchedFullAdminCollections: Boolean(adminBearerToken),
    config,
    films,
    schools,
  };
}

async function deleteVotingOnlyFirestoreCollection(
  collectionName: 'short_film_votes' | 'short_film_voter_locks',
  adminBearerToken: string
): Promise<number> {
  if (!ALLOWED_VOTING_RESET_COLLECTIONS.has(collectionName)) {
    throw new Error(`Collection "${collectionName}" is not permitted for voting-only reset.`);
  }

  const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
  const baseDocPrefix = `projects/${firebaseConfig.projectId}/databases/${databaseId}/documents/${collectionName}/`;
  const runQueryUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents:runQuery`;
  const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents:commit`;
  let deletedCount = 0;

  for (let batch = 0; batch < 250; batch++) {
    const queryRes = await fetch(runQueryUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminBearerToken}`,
      },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: collectionName }],
          select: { fields: [{ fieldPath: '__name__' }] },
          orderBy: [{ field: { fieldPath: '__name__' }, direction: 'ASCENDING' }],
          limit: 300,
        },
      }),
    });

    if (!queryRes.ok) {
      const detail = await queryRes.text().catch(() => '');
      throw new Error(
        `Unable to read Firestore collection ${collectionName} (${queryRes.status})${
          detail ? `: ${detail.slice(0, 180)}` : ''
        }`
      );
    }

    const queryRows = (await queryRes.json()) as Array<{
      document?: { name?: string };
    }>;

    const docNames = (Array.isArray(queryRows) ? queryRows : [])
      .map((row) => (typeof row.document?.name === 'string' ? row.document.name : ''))
      .filter((name) => {
        if (!name.startsWith(baseDocPrefix)) return false;
        const docId = name.slice(baseDocPrefix.length);
        return docId.length > 0 && !docId.includes('/');
      });

    if (docNames.length === 0) {
      break;
    }

    const commitRes = await fetch(commitUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminBearerToken}`,
      },
      body: JSON.stringify({
        writes: docNames.map((name) => ({ delete: name })),
      }),
    });

    if (!commitRes.ok) {
      const detail = await commitRes.text().catch(() => '');
      throw new Error(
        `Unable to clear Firestore collection ${collectionName} (${commitRes.status})${
          detail ? `: ${detail.slice(0, 180)}` : ''
        }`
      );
    }

    deletedCount += docNames.length;
  }

  return deletedCount;
}

export async function resetFirestoreVotingCollectionsForAdmin(
  adminBearerToken: string
): Promise<{
  deletedFirestoreVotes: number;
  deletedFirestoreVoterLocks: number;
}> {
  const deletedFirestoreVotes = await deleteVotingOnlyFirestoreCollection(
    'short_film_votes',
    adminBearerToken
  );
  const deletedFirestoreVoterLocks = await deleteVotingOnlyFirestoreCollection(
    'short_film_voter_locks',
    adminBearerToken
  );

  return {
    deletedFirestoreVotes,
    deletedFirestoreVoterLocks,
  };
}

export function assertFreshAdminReauth(
  req: AuthenticatedAdminRequest,
  maxAgeSeconds = 300
): { ok: true } | { ok: false; error: string } {
  const authTime = Number(req.adminUser?.authTimeSeconds ?? 0);
  if (!Number.isFinite(authTime) || authTime <= 0) {
    return {
      ok: false,
      error: 'Administrator re-authentication timestamp is missing. Please re-authenticate.',
    };
  }
  const nowSeconds = Math.floor(Date.now() / 1000);
  const ageSeconds = nowSeconds - authTime;
  if (ageSeconds > maxAgeSeconds || ageSeconds < -60) {
    return {
      ok: false,
      error:
        'Your administrator re-authentication has expired. Please re-authenticate and confirm again.',
    };
  }
  return { ok: true };
}

export async function requireAdminMiddleware(
  req: AuthenticatedAdminRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Administrator authentication token is required.' });
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      res.status(401).json({ error: 'Administrator authentication token is empty.' });
      return;
    }

    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email || decoded.email_verified !== true) {
      res.status(403).json({ error: 'Administrator email must be verified.' });
      return;
    }

    const normalizedEmail = decoded.email.toLowerCase();
    let authorized = normalizedEmail === BOOTSTRAP_ADMIN_EMAIL;

    if (!authorized) {
      authorized = await isUidInAdminsCollection(decoded.uid, token);
    }

    if (!authorized) {
      res.status(403).json({ error: 'Account is not authorized for InfraX Admin access.' });
      return;
    }

    req.adminUser = {
      uid: decoded.uid,
      email: decoded.email,
      authTimeSeconds: Number(decoded.auth_time || 0),
    };
    next();
  } catch (err) {
    console.warn(
      'Admin auth verification failed:',
      err instanceof Error ? err.message : String(err)
    );
    res.status(401).json({ error: 'Invalid or expired administrator session.' });
  }
}
