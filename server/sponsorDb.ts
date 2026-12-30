import fs from 'node:fs';
import path from 'node:path';
import { sharedSqliteDb as db } from './votingDb.ts';

export type SponsorStatus = 'published' | 'draft';
export type SponsorLogoSurface = 'dark' | 'light';

export interface SponsorItem {
  id: string;
  name: string;
  category: string;
  tier: 'main' | 'partner';
  isMainSponsor: boolean;
  logoType: 'symbol' | 'image';
  logoSymbol: string;
  logoUrl: string;
  logoSurface: SponsorLogoSurface;
  websiteUrl: string;
  description: string;
  displayOrder: number;
  show: boolean;
  status: SponsorStatus;
  updatedAt: string;
}

export interface SponsorSettings {
  sectionEnabled: boolean;
  sectionKicker: string;
  sectionTitle: string;
  sectionSubtitle: string;
}

export const DEFAULT_SECTION_KICKER = 'OUR PARTNERS';
export const DEFAULT_SECTION_TITLE = 'Powered by Partnership.';
export const DEFAULT_SECTION_SUBTITLE = 'Together, building the future of technology and innovation.';

db.exec(`
  CREATE TABLE IF NOT EXISTS sponsors (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    tier TEXT NOT NULL DEFAULT 'partner',
    is_main_sponsor INTEGER NOT NULL DEFAULT 0,
    logo_type TEXT NOT NULL DEFAULT 'image',
    logo_symbol TEXT NOT NULL DEFAULT '',
    logo_url TEXT NOT NULL DEFAULT '',
    logo_surface TEXT NOT NULL DEFAULT 'dark',
    website_url TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    display_order INTEGER NOT NULL DEFAULT 0,
    show INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'published',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sponsor_logos (
    id TEXT PRIMARY KEY,
    sponsor_id TEXT NOT NULL UNIQUE,
    mime_type TEXT NOT NULL,
    data BLOB NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sponsor_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

// Safe additive migrations for pre-existing tables
function ensureSponsorColumns(): void {
  const columns = db.prepare('PRAGMA table_info(sponsors)').all() as Array<{ name: string }>;
  const existing = new Set(columns.map((c) => c.name));

  if (!existing.has('status')) {
    db.exec(`ALTER TABLE sponsors ADD COLUMN status TEXT NOT NULL DEFAULT 'published';`);
  }
  if (!existing.has('logo_surface')) {
    db.exec(`ALTER TABLE sponsors ADD COLUMN logo_surface TEXT NOT NULL DEFAULT 'dark';`);
  }
}

ensureSponsorColumns();

const LEGACY_FICTIONAL_IDS = new Set([
  'sponsor-nexora',
  'sponsor-technova',
  'sponsor-edupulse',
  'sponsor-pixelprint',
  'sponsor-innovatech',
  'sponsor-cloudcore',
]);

export const INITIAL_SPONSORS: Array<
  Omit<SponsorItem, 'updatedAt'> & { seedLogoPath?: string; seedLogoMime?: string }
> = [
  {
    id: 'sponsor-dialog',
    name: 'Dialog',
    category: 'Main Sponsor',
    tier: 'main',
    isMainSponsor: true,
    logoType: 'image',
    logoSymbol: '',
    logoUrl: '/api/sponsors/sponsor-dialog/logo?v=1',
    logoSurface: 'dark',
    websiteUrl: 'https://www.dialog.lk',
    description: '',
    displayOrder: 1,
    show: true,
    status: 'published',
    seedLogoPath: 'public/assets/sponsors/dialog-logo.svg',
    seedLogoMime: 'image/svg+xml',
  },
  {
    id: 'sponsor-nibm',
    name: 'NIBM',
    category: 'Education Partner',
    tier: 'partner',
    isMainSponsor: false,
    logoType: 'image',
    logoSymbol: '',
    logoUrl: '/api/sponsors/sponsor-nibm/logo?v=1',
    logoSurface: 'light',
    websiteUrl: 'https://www.nibm.ac.lk',
    description: '',
    displayOrder: 2,
    show: true,
    status: 'published',
    seedLogoPath: 'public/assets/sponsors/nibm-logo.svg',
    seedLogoMime: 'image/svg+xml',
  },
];

interface RawSponsorRow {
  id: string;
  name: string;
  category: string;
  tier: 'main' | 'partner';
  is_main_sponsor: number;
  logo_type: 'symbol' | 'image';
  logo_symbol: string;
  logo_url: string;
  logo_surface?: string;
  website_url: string;
  description: string;
  display_order: number;
  show: number;
  status?: string;
  updated_at: string;
}

function mapSponsorRow(r: RawSponsorRow): SponsorItem {
  return {
    id: r.id,
    name: r.name,
    category: r.category,
    tier: r.is_main_sponsor === 1 ? 'main' : r.tier || 'partner',
    isMainSponsor: r.is_main_sponsor === 1,
    logoType: r.logo_type === 'symbol' ? 'symbol' : 'image',
    logoSymbol: r.logo_symbol || '',
    logoUrl: r.logo_url || '',
    logoSurface: r.logo_surface === 'light' ? 'light' : 'dark',
    websiteUrl: r.website_url || '',
    description: r.description || '',
    displayOrder: r.display_order ?? 0,
    show: r.show === 1,
    status: r.status === 'draft' ? 'draft' : 'published',
    updatedAt: r.updated_at,
  };
}

function getSettingVal(key: string): string | null {
  const row = db.prepare('SELECT value FROM sponsor_settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row ? row.value : null;
}

function setSettingVal(key: string, value: string): void {
  db.prepare(
    `INSERT INTO sponsor_settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  ).run(key, value);
}

export function getSponsorSettings(): SponsorSettings {
  const enabledVal = getSettingVal('section_enabled');
  const kicker = getSettingVal('section_kicker');
  const title = getSettingVal('section_title');
  const subtitle = getSettingVal('section_subtitle');

  return {
    sectionEnabled: enabledVal === null ? true : enabledVal === '1',
    sectionKicker: kicker ?? DEFAULT_SECTION_KICKER,
    sectionTitle: title ?? DEFAULT_SECTION_TITLE,
    sectionSubtitle: subtitle ?? DEFAULT_SECTION_SUBTITLE,
  };
}

export function updateSponsorSettings(partial: Partial<SponsorSettings>): SponsorSettings {
  if (partial.sectionEnabled !== undefined) {
    setSettingVal('section_enabled', partial.sectionEnabled ? '1' : '0');
  }
  if (partial.sectionKicker !== undefined) {
    setSettingVal('section_kicker', partial.sectionKicker.trim() || DEFAULT_SECTION_KICKER);
  }
  if (partial.sectionTitle !== undefined) {
    setSettingVal('section_title', partial.sectionTitle.trim() || DEFAULT_SECTION_TITLE);
  }
  if (partial.sectionSubtitle !== undefined) {
    setSettingVal('section_subtitle', partial.sectionSubtitle.trim() || DEFAULT_SECTION_SUBTITLE);
  }

  return getSponsorSettings();
}

function insertInitialSponsors(): void {
  const nowIso = new Date().toISOString();
  const insertStmt = db.prepare(
    `INSERT INTO sponsors (
       id, name, category, tier, is_main_sponsor,
       logo_type, logo_symbol, logo_url, logo_surface, website_url, description,
       display_order, show, status, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const item of INITIAL_SPONSORS) {
    insertStmt.run(
      item.id,
      item.name,
      item.category,
      item.tier,
      item.isMainSponsor ? 1 : 0,
      item.logoType,
      item.logoSymbol,
      item.logoUrl,
      item.logoSurface,
      item.websiteUrl,
      item.description,
      item.displayOrder,
      item.show ? 1 : 0,
      item.status,
      nowIso
    );

    if (item.seedLogoPath) {
      const absLogoPath = path.resolve(process.cwd(), item.seedLogoPath);
      if (fs.existsSync(absLogoPath)) {
        const buffer = fs.readFileSync(absLogoPath);
        saveSponsorLogo(item.id, item.seedLogoMime || 'image/svg+xml', buffer);
      }
    }
  }
}

export function seedSponsorsIfNeeded(): void {
  const alreadySeededV2 = getSettingVal('initial_partners_seeded_v2') === '1';
  const rows = db.prepare('SELECT id FROM sponsors').all() as Array<{ id: string }>;

  if (!alreadySeededV2) {
    const isEmpty = rows.length === 0;
    const isOnlyLegacyPlaceholders =
      rows.length > 0 && rows.every((r) => LEGACY_FICTIONAL_IDS.has(r.id));
    const logoCount = (
      db.prepare('SELECT COUNT(*) as cnt FROM sponsor_logos').get() as { cnt: number }
    ).cnt;

    if (isEmpty || (isOnlyLegacyPlaceholders && logoCount === 0)) {
      if (isOnlyLegacyPlaceholders) {
        db.prepare('DELETE FROM sponsors').run();
      }
      insertInitialSponsors();

      // Upgrade untouched legacy settings copy if present
      const prevTitle = getSettingVal('section_title');
      const prevSubtitle = getSettingVal('section_subtitle');
      if (!prevTitle || prevTitle === 'OUR PARTNERS & SPONSORS') {
        setSettingVal('section_title', DEFAULT_SECTION_TITLE);
      }
      if (!prevSubtitle || prevSubtitle === 'Together, building the future of technology.') {
        setSettingVal('section_subtitle', DEFAULT_SECTION_SUBTITLE);
      }
      if (!getSettingVal('section_kicker')) {
        setSettingVal('section_kicker', DEFAULT_SECTION_KICKER);
      }
      if (getSettingVal('section_enabled') === null) {
        setSettingVal('section_enabled', '1');
      }
    }

    setSettingVal('initial_partners_seeded_v2', '1');
  }

  // Ensure default settings always exist
  if (getSettingVal('section_enabled') === null) {
    setSettingVal('section_enabled', '1');
  }
  if (!getSettingVal('section_kicker')) {
    setSettingVal('section_kicker', DEFAULT_SECTION_KICKER);
  }
  if (!getSettingVal('section_title')) {
    setSettingVal('section_title', DEFAULT_SECTION_TITLE);
  }
  if (!getSettingVal('section_subtitle')) {
    setSettingVal('section_subtitle', DEFAULT_SECTION_SUBTITLE);
  }
}

seedSponsorsIfNeeded();

export function getPublicSponsors(): {
  enabled: boolean;
  kicker: string;
  title: string;
  subtitle: string;
  mainSponsor: SponsorItem | null;
  partners: SponsorItem[];
} {
  const settings = getSponsorSettings();

  if (!settings.sectionEnabled) {
    return {
      enabled: false,
      kicker: settings.sectionKicker,
      title: settings.sectionTitle,
      subtitle: settings.sectionSubtitle,
      mainSponsor: null,
      partners: [],
    };
  }

  const rows = db
    .prepare(
      `SELECT * FROM sponsors
       WHERE show = 1 AND status = 'published'
       ORDER BY is_main_sponsor DESC, display_order ASC`
    )
    .all() as unknown as RawSponsorRow[];

  const sponsors = rows.map(mapSponsorRow);
  const mainSponsor = sponsors.find((s) => s.isMainSponsor) || null;
  const partners = sponsors.filter((s) => !s.isMainSponsor);

  return {
    enabled: true,
    kicker: settings.sectionKicker,
    title: settings.sectionTitle,
    subtitle: settings.sectionSubtitle,
    mainSponsor,
    partners,
  };
}

export function getAllSponsors(): SponsorItem[] {
  const rows = db
    .prepare(`SELECT * FROM sponsors ORDER BY display_order ASC, is_main_sponsor DESC, updated_at DESC`)
    .all() as unknown as RawSponsorRow[];

  return rows.map(mapSponsorRow);
}

export function getSponsorById(id: string): SponsorItem | null {
  const row = db.prepare('SELECT * FROM sponsors WHERE id = ?').get(id) as
    | RawSponsorRow
    | undefined;
  return row ? mapSponsorRow(row) : null;
}

export interface SaveSponsorInput {
  id?: string;
  name: string;
  category: string;
  tier?: 'main' | 'partner';
  isMainSponsor?: boolean;
  logoType?: 'symbol' | 'image';
  logoSymbol?: string;
  logoUrl?: string;
  logoSurface?: SponsorLogoSurface;
  websiteUrl?: string;
  description?: string;
  displayOrder?: number;
  show?: boolean;
  status?: SponsorStatus;
}

export function saveSponsor(input: SaveSponsorInput): SponsorItem {
  const nowIso = new Date().toISOString();
  const id =
    input.id && input.id.trim()
      ? input.id.trim()
      : `sponsor-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const name = input.name.trim();
  if (!name) throw new Error('Sponsor name is required.');
  const category = (input.category || 'Other Partners').trim();
  const isMainSponsor = Boolean(input.isMainSponsor);
  const tier: 'main' | 'partner' = isMainSponsor ? 'main' : input.tier || 'partner';
  const logoType: 'symbol' | 'image' = input.logoType === 'symbol' ? 'symbol' : 'image';
  const logoSymbol = (input.logoSymbol || '').trim();
  const logoUrl = (input.logoUrl || '').trim();
  const logoSurface: SponsorLogoSurface = input.logoSurface === 'light' ? 'light' : 'dark';
  const websiteUrl = (input.websiteUrl || '').trim();
  const description = (input.description || '').trim();
  const displayOrder = Number.isFinite(input.displayOrder) ? Number(input.displayOrder) : 99;
  const show = input.show !== false;
  const status: SponsorStatus = input.status === 'draft' ? 'draft' : 'published';

  // Ensure single Main Sponsor designation when flagged
  if (isMainSponsor) {
    db.prepare(`UPDATE sponsors SET is_main_sponsor = 0, tier = 'partner' WHERE id != ?`).run(id);
  }

  const existing = db.prepare('SELECT id FROM sponsors WHERE id = ?').get(id);

  if (existing) {
    db.prepare(
      `UPDATE sponsors
       SET name = ?, category = ?, tier = ?, is_main_sponsor = ?,
           logo_type = ?, logo_symbol = ?, logo_url = ?, logo_surface = ?,
           website_url = ?, description = ?, display_order = ?, show = ?, status = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      name,
      category,
      tier,
      isMainSponsor ? 1 : 0,
      logoType,
      logoSymbol,
      logoUrl,
      logoSurface,
      websiteUrl,
      description,
      displayOrder,
      show ? 1 : 0,
      status,
      nowIso,
      id
    );
  } else {
    db.prepare(
      `INSERT INTO sponsors (
         id, name, category, tier, is_main_sponsor,
         logo_type, logo_symbol, logo_url, logo_surface, website_url, description,
         display_order, show, status, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      name,
      category,
      tier,
      isMainSponsor ? 1 : 0,
      logoType,
      logoSymbol,
      logoUrl,
      logoSurface,
      websiteUrl,
      description,
      displayOrder,
      show ? 1 : 0,
      status,
      nowIso
    );
  }

  return getSponsorById(id)!;
}

export function reorderSponsors(orderedIds: string[]): SponsorItem[] {
  const nowIso = new Date().toISOString();
  const updateStmt = db.prepare('UPDATE sponsors SET display_order = ?, updated_at = ? WHERE id = ?');

  db.exec('BEGIN IMMEDIATE');
  try {
    orderedIds.forEach((id, idx) => {
      updateStmt.run(idx + 1, nowIso, id);
    });
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return getAllSponsors();
}

export function setMainSponsor(sponsorId: string | null): SponsorItem | null {
  if (!sponsorId) {
    db.prepare(`UPDATE sponsors SET is_main_sponsor = 0, tier = 'partner'`).run();
    return null;
  }

  db.prepare(`UPDATE sponsors SET is_main_sponsor = 0, tier = 'partner' WHERE id != ?`).run(sponsorId);
  db.prepare(`UPDATE sponsors SET is_main_sponsor = 1, tier = 'main' WHERE id = ?`).run(sponsorId);
  return getSponsorById(sponsorId);
}

export function deleteSponsor(id: string): void {
  db.prepare('DELETE FROM sponsors WHERE id = ?').run(id);
  db.prepare('DELETE FROM sponsor_logos WHERE sponsor_id = ?').run(id);
}

export function saveSponsorLogo(sponsorId: string, mimeType: string, buffer: Buffer): string {
  const nowIso = new Date().toISOString();
  const logoId = `logo-${sponsorId}`;

  db.prepare('DELETE FROM sponsor_logos WHERE sponsor_id = ?').run(sponsorId);
  db.prepare(
    `INSERT INTO sponsor_logos (id, sponsor_id, mime_type, data, updated_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(logoId, sponsorId, mimeType, buffer, nowIso);

  const logoUrl = `/api/sponsors/${sponsorId}/logo?t=${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  db.prepare(
    `UPDATE sponsors SET logo_type = 'image', logo_url = ?, updated_at = ? WHERE id = ?`
  ).run(logoUrl, nowIso, sponsorId);

  return logoUrl;
}

export function getSponsorLogo(sponsorId: string): { mimeType: string; data: Buffer } | null {
  const row = db
    .prepare('SELECT mime_type, data FROM sponsor_logos WHERE sponsor_id = ?')
    .get(sponsorId) as { mime_type: string; data: Uint8Array | Buffer } | undefined;

  if (!row) return null;
  return {
    mimeType: row.mime_type,
    data: Buffer.isBuffer(row.data) ? row.data : Buffer.from(row.data),
  };
}

export function resetDefaultSponsors(): SponsorItem[] {
  db.prepare('DELETE FROM sponsors').run();
  db.prepare('DELETE FROM sponsor_logos').run();

  insertInitialSponsors();
  setSettingVal('initial_partners_seeded_v2', '1');

  updateSponsorSettings({
    sectionEnabled: true,
    sectionKicker: DEFAULT_SECTION_KICKER,
    sectionTitle: DEFAULT_SECTION_TITLE,
    sectionSubtitle: DEFAULT_SECTION_SUBTITLE,
  });

  return getAllSponsors();
}
