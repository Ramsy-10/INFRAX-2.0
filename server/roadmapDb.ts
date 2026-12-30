import crypto from 'node:crypto';
import { sharedSqliteDb as db } from './votingDb.ts';

export type RoadmapCategory =
  | 'Announcement'
  | 'Registration'
  | 'Competition Preparation'
  | 'Submissions'
  | 'Public Voting'
  | 'Main Event';

export type RoadmapStatus = 'Upcoming' | 'Active' | 'Completed' | 'Postponed';

export interface RoadmapMilestoneRow {
  id: string;
  step: string;
  title: string;
  description: string;
  date: string | null;
  time: string | null;
  isTba: boolean;
  category: RoadmapCategory;
  status: RoadmapStatus;
  isMainEvent: boolean;
  actionLabel: string | null;
  actionPath: string | null;
  displayOrder: number;
  published: boolean;
  createdAt: string;
  updatedAt: string;
}

const VALID_CATEGORIES: readonly RoadmapCategory[] = [
  'Announcement',
  'Registration',
  'Competition Preparation',
  'Submissions',
  'Public Voting',
  'Main Event',
];

const VALID_STATUSES: readonly RoadmapStatus[] = [
  'Upcoming',
  'Active',
  'Completed',
  'Postponed',
];

db.exec(`
  CREATE TABLE IF NOT EXISTS roadmap_milestones (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    date TEXT,
    time TEXT,
    is_tba INTEGER NOT NULL DEFAULT 1,
    category TEXT NOT NULL DEFAULT 'Announcement',
    status TEXT NOT NULL DEFAULT 'Upcoming',
    is_main_event INTEGER NOT NULL DEFAULT 0,
    action_label TEXT,
    action_path TEXT,
    display_order INTEGER NOT NULL DEFAULT 0,
    published INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_roadmap_order ON roadmap_milestones(display_order, created_at);
`);

interface SeedMilestoneSpec {
  id: string;
  title: string;
  description: string;
  category: RoadmapCategory;
  isMainEvent?: boolean;
  actionLabel?: string | null;
  actionPath?: string | null;
}

export const DEFAULT_ROADMAP_SEED: SeedMilestoneSpec[] = [
  {
    id: 'roadmap-01-announcement',
    title: 'InfraX Announcement',
    description:
      'Official unveiling of InfraX by the ICT Club of Bandaranayaka Maha Vidyalaya – Kegalle and release of the competition portfolio.',
    category: 'Announcement',
  },
  {
    id: 'roadmap-02-registration-opens',
    title: 'Registration Opens',
    description:
      'Official registration portals open for all InfraX intra-school and inter-school competitions.',
    category: 'Registration',
    actionLabel: 'Explore Competitions',
    actionPath: '/competitions',
  },
  {
    id: 'roadmap-03-registration-closes',
    title: 'Registration Closes',
    description:
      'Final deadline for individual participants and school teams to submit official registration forms.',
    category: 'Registration',
  },
  {
    id: 'roadmap-04-briefs-released',
    title: 'Competition Briefs Released',
    description:
      'Competition prompts, technical requirements, and downloadable guideline documents become available for registered entrants.',
    category: 'Competition Preparation',
  },
  {
    id: 'roadmap-05-submission-period',
    title: 'Submission Period',
    description:
      'Active creation and upload window for design, web, presentation, video editing, and short film competition entries.',
    category: 'Submissions',
  },
  {
    id: 'roadmap-06-submission-deadline',
    title: 'Submission Deadline',
    description:
      'Cutoff for all competition deliverables prior to preliminary review and judging evaluation.',
    category: 'Submissions',
  },
  {
    id: 'roadmap-07-voting-opens',
    title: 'Short Film Voting Opens',
    description:
      "Verified public voting opens on the People's Choice portal for eligible participating schools.",
    category: 'Public Voting',
    actionLabel: 'Visit Voting Portal',
    actionPath: '/vote',
  },
  {
    id: 'roadmap-08-voting-closes',
    title: 'Short Film Voting Closes',
    description:
      "Public voting concludes and verified ballots determine the standalone People's Choice Award.",
    category: 'Public Voting',
  },
  {
    id: 'roadmap-09-final-event',
    title: 'Final Event — InfraX',
    description:
      'InfraX ICT Day hosted at Bandaranayaka Maha Vidyalaya Main Hall featuring live finals, showcases, and awards.',
    category: 'Main Event',
    isMainEvent: true,
  },
];

function seedDefaultRoadmapIfNeeded(): void {
  const seededMeta = db
    .prepare('SELECT value FROM server_meta WHERE key = ?')
    .get('roadmap_seeded_v1') as { value: string } | undefined;

  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM roadmap_milestones').get() as {
    cnt: number;
  };

  if (seededMeta?.value === 'true' || countRow.cnt > 0) {
    if (!seededMeta) {
      db.prepare('INSERT OR REPLACE INTO server_meta (key, value) VALUES (?, ?)').run(
        'roadmap_seeded_v1',
        'true'
      );
    }
    return;
  }

  const nowIso = new Date().toISOString();
  const insertStmt = db.prepare(
    `INSERT OR IGNORE INTO roadmap_milestones
     (id, title, description, date, time, is_tba, category, status, is_main_event, action_label, action_path, display_order, published, created_at, updated_at)
     VALUES (?, ?, ?, NULL, NULL, 1, ?, 'Upcoming', ?, ?, ?, ?, 1, ?, ?)`
  );

  db.exec('BEGIN IMMEDIATE');
  try {
    DEFAULT_ROADMAP_SEED.forEach((item, index) => {
      insertStmt.run(
        item.id,
        item.title,
        item.description,
        item.category,
        item.isMainEvent ? 1 : 0,
        item.actionLabel ?? null,
        item.actionPath ?? null,
        index + 1,
        nowIso,
        nowIso
      );
    });

    db.prepare('INSERT OR REPLACE INTO server_meta (key, value) VALUES (?, ?)').run(
      'roadmap_seeded_v1',
      'true'
    );
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

seedDefaultRoadmapIfNeeded();

function normalizeCategory(raw: string | undefined | null): RoadmapCategory {
  if (raw && (VALID_CATEGORIES as readonly string[]).includes(raw)) {
    return raw as RoadmapCategory;
  }
  return 'Announcement';
}

function normalizeStatus(raw: string | undefined | null): RoadmapStatus {
  if (raw && (VALID_STATUSES as readonly string[]).includes(raw)) {
    return raw as RoadmapStatus;
  }
  return 'Upcoming';
}

function sanitizeOptionalPath(raw: string | null | undefined): string | null {
  const clean = (raw ?? '').trim().slice(0, 200);
  if (!clean) return null;
  if (clean.startsWith('/') || /^https?:\/\//i.test(clean)) {
    return clean;
  }
  return null;
}

interface RawDbMilestone {
  id: string;
  title: string;
  description: string;
  date: string | null;
  time: string | null;
  is_tba: number;
  category: string;
  status: string;
  is_main_event: number;
  action_label: string | null;
  action_path: string | null;
  display_order: number;
  published: number;
  created_at: string;
  updated_at: string;
}

function mapMilestoneRows(rows: RawDbMilestone[]): RoadmapMilestoneRow[] {
  return rows.map((row, idx) => {
    const cleanDate = row.date && row.date.trim() ? row.date.trim() : null;
    const isTba = row.is_tba === 1 || !cleanDate;
    return {
      id: row.id,
      step: String(idx + 1).padStart(2, '0'),
      title: row.title,
      description: row.description,
      date: isTba ? null : cleanDate,
      time: row.time && row.time.trim() ? row.time.trim() : null,
      isTba,
      category: normalizeCategory(row.category),
      status: normalizeStatus(row.status),
      isMainEvent: row.is_main_event === 1,
      actionLabel: row.action_label && row.action_label.trim() ? row.action_label.trim() : null,
      actionPath: row.action_path && row.action_path.trim() ? row.action_path.trim() : null,
      displayOrder: idx + 1,
      published: row.published === 1,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  });
}

function normalizeAllDisplayOrders(): void {
  const rows = db
    .prepare('SELECT id FROM roadmap_milestones ORDER BY display_order ASC, created_at ASC')
    .all() as { id: string }[];

  const updateStmt = db.prepare('UPDATE roadmap_milestones SET display_order = ? WHERE id = ?');
  rows.forEach((row, index) => {
    updateStmt.run(index + 1, row.id);
  });
}

export function listPublicRoadmapMilestones(): RoadmapMilestoneRow[] {
  const rows = db
    .prepare(
      `SELECT id, title, description, date, time, is_tba, category, status, is_main_event,
              action_label, action_path, display_order, published, created_at, updated_at
       FROM roadmap_milestones
       WHERE published = 1
       ORDER BY display_order ASC, created_at ASC`
    )
    .all() as unknown as RawDbMilestone[];

  return mapMilestoneRows(rows);
}

export function listAllRoadmapMilestones(): RoadmapMilestoneRow[] {
  const rows = db
    .prepare(
      `SELECT id, title, description, date, time, is_tba, category, status, is_main_event,
              action_label, action_path, display_order, published, created_at, updated_at
       FROM roadmap_milestones
       ORDER BY display_order ASC, created_at ASC`
    )
    .all() as unknown as RawDbMilestone[];

  return mapMilestoneRows(rows);
}

export interface CreateMilestoneInput {
  title: string;
  description: string;
  date?: string | null;
  time?: string | null;
  isTba?: boolean;
  category?: RoadmapCategory;
  status?: RoadmapStatus;
  isMainEvent?: boolean;
  actionLabel?: string | null;
  actionPath?: string | null;
  published?: boolean;
}

export function createRoadmapMilestone(input: CreateMilestoneInput): RoadmapMilestoneRow {
  const title = (input.title ?? '').trim().slice(0, 140);
  const description = (input.description ?? '').trim().slice(0, 600);
  if (!title) {
    throw new Error('Milestone title is required.');
  }
  if (!description) {
    throw new Error('Milestone description is required.');
  }

  const category = normalizeCategory(input.category);
  const status = normalizeStatus(input.status);
  const cleanDate = (input.date ?? '').trim().slice(0, 64) || null;
  const isTba = input.isTba !== undefined ? Boolean(input.isTba) || !cleanDate : !cleanDate;
  const cleanTime = (input.time ?? '').trim().slice(0, 64) || null;
  const isMainEvent =
    input.isMainEvent !== undefined ? Boolean(input.isMainEvent) : category === 'Main Event';
  const actionLabel = (input.actionLabel ?? '').trim().slice(0, 80) || null;
  const actionPath = sanitizeOptionalPath(input.actionPath);
  const published = input.published !== undefined ? Boolean(input.published) : true;

  const maxRow = db
    .prepare('SELECT COALESCE(MAX(display_order), 0) as max_order FROM roadmap_milestones')
    .get() as { max_order: number };

  const id = `ms_${crypto.randomUUID().slice(0, 10)}`;
  const nowIso = new Date().toISOString();

  db.prepare(
    `INSERT INTO roadmap_milestones
     (id, title, description, date, time, is_tba, category, status, is_main_event, action_label, action_path, display_order, published, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    title,
    description,
    isTba ? null : cleanDate,
    isTba ? null : cleanTime,
    isTba ? 1 : 0,
    category,
    status,
    isMainEvent ? 1 : 0,
    actionLabel,
    actionPath,
    maxRow.max_order + 1,
    published ? 1 : 0,
    nowIso,
    nowIso
  );

  normalizeAllDisplayOrders();
  const created = listAllRoadmapMilestones().find((m) => m.id === id);
  if (!created) {
    throw new Error('Failed to create milestone.');
  }
  return created;
}

export interface UpdateMilestoneInput {
  title?: string;
  description?: string;
  date?: string | null;
  time?: string | null;
  isTba?: boolean;
  category?: RoadmapCategory;
  status?: RoadmapStatus;
  isMainEvent?: boolean;
  actionLabel?: string | null;
  actionPath?: string | null;
  published?: boolean;
}

export function updateRoadmapMilestone(
  id: string,
  input: UpdateMilestoneInput
): RoadmapMilestoneRow {
  const existing = db
    .prepare('SELECT * FROM roadmap_milestones WHERE id = ?')
    .get(id) as unknown as RawDbMilestone | undefined;

  if (!existing) {
    throw new Error('Roadmap milestone not found.');
  }

  const title =
    input.title !== undefined ? input.title.trim().slice(0, 140) : existing.title;
  const description =
    input.description !== undefined
      ? input.description.trim().slice(0, 600)
      : existing.description;

  if (!title) {
    throw new Error('Milestone title cannot be empty.');
  }
  if (!description) {
    throw new Error('Milestone description cannot be empty.');
  }

  const category =
    input.category !== undefined
      ? normalizeCategory(input.category)
      : normalizeCategory(existing.category);
  const status =
    input.status !== undefined
      ? normalizeStatus(input.status)
      : normalizeStatus(existing.status);

  const nextDateRaw =
    input.date !== undefined ? (input.date ?? '').trim().slice(0, 64) || null : existing.date;
  const nextIsTba =
    input.isTba !== undefined ? Boolean(input.isTba) || !nextDateRaw : existing.is_tba === 1 || !nextDateRaw;
  const nextTimeRaw =
    input.time !== undefined ? (input.time ?? '').trim().slice(0, 64) || null : existing.time;

  const isMainEvent =
    input.isMainEvent !== undefined ? Boolean(input.isMainEvent) : existing.is_main_event === 1;

  const actionLabel =
    input.actionLabel !== undefined
      ? (input.actionLabel ?? '').trim().slice(0, 80) || null
      : existing.action_label;
  const actionPath =
    input.actionPath !== undefined ? sanitizeOptionalPath(input.actionPath) : existing.action_path;

  const published =
    input.published !== undefined ? Boolean(input.published) : existing.published === 1;

  const nowIso = new Date().toISOString();

  db.prepare(
    `UPDATE roadmap_milestones
     SET title = ?, description = ?, date = ?, time = ?, is_tba = ?, category = ?, status = ?,
         is_main_event = ?, action_label = ?, action_path = ?, published = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    title,
    description,
    nextIsTba ? null : nextDateRaw,
    nextIsTba ? null : nextTimeRaw,
    nextIsTba ? 1 : 0,
    category,
    status,
    isMainEvent ? 1 : 0,
    actionLabel,
    actionPath,
    published ? 1 : 0,
    nowIso,
    id
  );

  const updated = listAllRoadmapMilestones().find((m) => m.id === id);
  if (!updated) {
    throw new Error('Failed to load updated milestone.');
  }
  return updated;
}

export function deleteRoadmapMilestone(id: string): void {
  const existing = db
    .prepare('SELECT id FROM roadmap_milestones WHERE id = ?')
    .get(id) as { id: string } | undefined;

  if (!existing) {
    throw new Error('Roadmap milestone not found.');
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('DELETE FROM roadmap_milestones WHERE id = ?').run(id);
    normalizeAllDisplayOrders();
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function reorderRoadmapMilestones(orderedIds: string[]): RoadmapMilestoneRow[] {
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
    throw new Error('orderedIds array is required.');
  }

  const allRows = db
    .prepare('SELECT id FROM roadmap_milestones ORDER BY display_order ASC, created_at ASC')
    .all() as { id: string }[];

  const existingSet = new Set(allRows.map((r) => r.id));
  const seen = new Set<string>();
  const finalOrder: string[] = [];

  for (const id of orderedIds) {
    if (typeof id === 'string' && existingSet.has(id) && !seen.has(id)) {
      seen.add(id);
      finalOrder.push(id);
    }
  }
  for (const row of allRows) {
    if (!seen.has(row.id)) {
      seen.add(row.id);
      finalOrder.push(row.id);
    }
  }

  const nowIso = new Date().toISOString();
  const updateStmt = db.prepare(
    'UPDATE roadmap_milestones SET display_order = ?, updated_at = ? WHERE id = ?'
  );

  db.exec('BEGIN IMMEDIATE');
  try {
    finalOrder.forEach((id, idx) => {
      updateStmt.run(idx + 1, nowIso, id);
    });
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return listAllRoadmapMilestones();
}
