import { sharedSqliteDb as db } from './votingDb.ts';

db.exec(`
  CREATE TABLE IF NOT EXISTS school_logos (
    school_id TEXT PRIMARY KEY,
    mime_type TEXT NOT NULL,
    data BLOB NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

export interface StoredSchoolLogo {
  schoolId: string;
  mimeType: string;
  data: Buffer;
  updatedAt: string;
}

export function isValidSchoolId(id: string): boolean {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id);
}

export function normalizeSchoolLogoMimeType(rawMime: string): string | null {
  const normalized = rawMime.trim().toLowerCase().split(';')[0];
  if (normalized === 'image/jpg') return 'image/jpeg';
  if (
    normalized === 'image/png' ||
    normalized === 'image/jpeg' ||
    normalized === 'image/webp' ||
    normalized === 'image/svg+xml'
  ) {
    return normalized;
  }
  return null;
}

export function validateRasterMagicBytes(mimeType: string, buffer: Buffer): boolean {
  if (buffer.length < 12) return false;

  if (mimeType === 'image/png') {
    const pngSig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    return pngSig.every((byte, idx) => buffer[idx] === byte);
  }

  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }

  if (mimeType === 'image/webp') {
    const riff = buffer.subarray(0, 4).toString('ascii');
    const webp = buffer.subarray(8, 12).toString('ascii');
    return riff === 'RIFF' && webp === 'WEBP';
  }

  return false;
}

export function sanitizeSvgBuffer(buffer: Buffer): Buffer {
  const raw = buffer.toString('utf-8').trim();
  if (!raw || !/<svg[\s>]/i.test(raw)) {
    throw new Error('Invalid SVG logo file.');
  }

  // Remove potentially active SVG constructs before storing/serving
  const sanitized = raw
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<script\b[^>]*\/>/gi, '')
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(?:href|xlink:href)\s*=\s*(?:"\s*(?:javascript|vbscript):[^"]*"|'\s*(?:javascript|vbscript):[^']*')/gi, '');

  if (!/<svg[\s>]/i.test(sanitized)) {
    throw new Error('SVG content could not be sanitized safely.');
  }

  return Buffer.from(sanitized, 'utf-8');
}

export function saveSchoolLogo(schoolId: string, mimeType: string, buffer: Buffer): string {
  if (!isValidSchoolId(schoolId)) {
    throw new Error('Invalid school identifier.');
  }

  const normalizedMime = normalizeSchoolLogoMimeType(mimeType);
  if (!normalizedMime) {
    throw new Error('Unsupported logo format. Please upload PNG, JPG, WebP, or SVG.');
  }

  let finalBuffer = buffer;
  if (normalizedMime === 'image/svg+xml') {
    finalBuffer = sanitizeSvgBuffer(buffer);
  } else if (!validateRasterMagicBytes(normalizedMime, buffer)) {
    throw new Error('Uploaded file bytes do not match the declared image format.');
  }

  const nowIso = new Date().toISOString();
  db.prepare(
    `INSERT INTO school_logos (school_id, mime_type, data, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(school_id) DO UPDATE SET
       mime_type = excluded.mime_type,
       data = excluded.data,
       updated_at = excluded.updated_at`
  ).run(schoolId, normalizedMime, finalBuffer, nowIso);

  return `/api/schools/${encodeURIComponent(schoolId)}/logo?v=${Date.now()}`;
}

export function getSchoolLogo(schoolId: string): StoredSchoolLogo | null {
  if (!isValidSchoolId(schoolId)) return null;

  const row = db
    .prepare('SELECT school_id, mime_type, data, updated_at FROM school_logos WHERE school_id = ?')
    .get(schoolId) as
    | { school_id: string; mime_type: string; data: Uint8Array | Buffer; updated_at: string }
    | undefined;

  if (!row) return null;

  return {
    schoolId: row.school_id,
    mimeType: row.mime_type,
    data: Buffer.isBuffer(row.data) ? row.data : Buffer.from(row.data),
    updatedAt: row.updated_at,
  };
}

export function getHostSchoolLogoUrl(): string | null {
  const row = db
    .prepare(
      `SELECT school_id, updated_at
       FROM school_logos
       WHERE school_id = 'bandaranayaka-maha-vidyalaya'
          OR school_id LIKE 'bandaranayaka-maha-vidyalaya-%'
       ORDER BY updated_at DESC
       LIMIT 1`
    )
    .get() as { school_id: string; updated_at: string } | undefined;

  if (!row) return null;
  const version = encodeURIComponent(row.updated_at || '1');
  return `/api/schools/${encodeURIComponent(row.school_id)}/logo?v=${version}`;
}

export function deleteSchoolLogo(schoolId: string): void {
  if (!isValidSchoolId(schoolId)) return;
  db.prepare('DELETE FROM school_logos WHERE school_id = ?').run(schoolId);
}
