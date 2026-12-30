import {
  buildWorkshops,
  INITIAL_BRANDED_COMPETITIONS,
  type BrandedCompetitionRecord,
  type WorkshopRecord,
} from '../config/competitionBrands';
import type { Competition, DocumentRecord, FrameforwardConfig } from '../types/infrax';
import { auth } from './firebase';

export interface ShowcasePayload {
  competitions: BrandedCompetitionRecord[] | null;
  workshops: WorkshopRecord[] | null;
  updatedAt: string | null;
}

const VALID_SCOPES = new Set(['Inter-School', 'Intra-School']);
const VALID_COMP_TONES = new Set([
  'slate',
  'navy',
  'olive',
  'charcoal',
  'teal',
  'plum',
  'amber',
  'forest',
]);
const VALID_WORKSHOP_TONES = new Set(['olive', 'navy']);

export function sanitizeSafeUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/')) {
    return trimmed.startsWith('//') ? null : trimmed;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return null;
}

async function getAdminAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Administrator authentication required. Please sign in again.');
  }
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
}

function normalizeCompetitionRecord(
  raw: Partial<BrandedCompetitionRecord>,
  fallbackIndex: number
): BrandedCompetitionRecord | null {
  const id = String(raw.id ?? '').trim();
  const brandName = String(raw.brandName ?? '').trim();
  const officialTitle = String(raw.officialTitle ?? '').trim();
  if (!id || !brandName || !officialTitle) return null;

  const scope = VALID_SCOPES.has(String(raw.scope ?? ''))
    ? (raw.scope as BrandedCompetitionRecord['scope'])
    : 'Inter-School';
  const accentTone = VALID_COMP_TONES.has(String(raw.accentTone ?? ''))
    ? (raw.accentTone as BrandedCompetitionRecord['accentTone'])
    : 'navy';

  return {
    id,
    linkedCompetitionId: String(raw.linkedCompetitionId ?? id).trim() || id,
    scope,
    brandName,
    officialTitle,
    logoUrl: sanitizeSafeUrl(raw.logoUrl),
    monogram: String(raw.monogram ?? brandName.slice(0, 2)).trim().toUpperCase().slice(0, 4) || 'IX',
    shortDescription: String(raw.shortDescription ?? '').trim(),
    fullDescription: String(raw.fullDescription ?? '').trim(),
    categories: Array.isArray(raw.categories)
      ? raw.categories
          .filter((c) => c && typeof c.name === 'string' && c.name.trim())
          .map((c, idx) => ({
            id: String(c.id || `${id}-cat-${idx + 1}`),
            name: c.name.trim(),
            description: typeof c.description === 'string' ? c.description.trim() : undefined,
          }))
      : [],
    participationFormat: String(raw.participationFormat ?? 'Individual').trim(),
    eligibility: String(raw.eligibility ?? 'Details to be announced').trim(),
    rules: Array.isArray(raw.rules)
      ? raw.rules.map((r) => String(r ?? '').trim()).filter(Boolean)
      : [],
    submissionInstructions: String(raw.submissionInstructions ?? '').trim(),
    deadline: String(raw.deadline ?? 'To Be Announced').trim(),
    guidelinesDocId:
      typeof raw.guidelinesDocId === 'string' && raw.guidelinesDocId.trim()
        ? raw.guidelinesDocId.trim()
        : null,
    guidelinesPdfUrl: sanitizeSafeUrl(raw.guidelinesPdfUrl),
    registrationAvailable: raw.registrationAvailable !== false,
    visible: raw.visible !== false,
    accentTone,
    accentHex:
      typeof raw.accentHex === 'string' && /^#[0-9A-Fa-f]{6}$/.test(raw.accentHex.trim())
        ? raw.accentHex.trim().toUpperCase()
        : '#AEDD00',
    displayOrder:
      typeof raw.displayOrder === 'number' && Number.isFinite(raw.displayOrder)
        ? raw.displayOrder
        : fallbackIndex + 1,
  };
}

function normalizeWorkshopRecord(
  raw: Partial<WorkshopRecord>,
  fallbackIndex: number
): WorkshopRecord | null {
  const id = String(raw.id ?? '').trim();
  const title = String(raw.title ?? '').trim();
  if (!id || !title) return null;

  const accentTone = VALID_WORKSHOP_TONES.has(String(raw.accentTone ?? ''))
    ? (raw.accentTone as WorkshopRecord['accentTone'])
    : 'olive';

  return {
    id,
    title,
    subtitle: String(raw.subtitle ?? '').trim(),
    shortDescription: String(raw.shortDescription ?? '').trim(),
    fullDescription: String(raw.fullDescription ?? '').trim(),
    format: String(raw.format ?? 'Workshop Session').trim(),
    eligibility: String(raw.eligibility ?? 'Details to be announced').trim(),
    scheduleNotice: String(raw.scheduleNotice ?? 'Date & schedule to be announced').trim(),
    feeNotice: String(raw.feeNotice ?? 'Fee & registration details to be announced').trim(),
    topics: Array.isArray(raw.topics)
      ? raw.topics.map((t) => String(t ?? '').trim()).filter(Boolean)
      : [],
    actionLabel: String(raw.actionLabel ?? 'Learn More').trim() || 'Learn More',
    actionTo: sanitizeSafeUrl(raw.actionTo),
    secondaryLabel:
      typeof raw.secondaryLabel === 'string' && raw.secondaryLabel.trim()
        ? raw.secondaryLabel.trim()
        : undefined,
    visible: raw.visible !== false,
    accentHex:
      typeof raw.accentHex === 'string' && /^#[0-9A-Fa-f]{6}$/.test(raw.accentHex.trim())
        ? raw.accentHex.trim().toUpperCase()
        : '#AEDD00',
    accentTone,
    monogram: String(raw.monogram ?? title.slice(0, 2)).trim().toUpperCase().slice(0, 4) || 'WS',
    displayOrder:
      typeof raw.displayOrder === 'number' && Number.isFinite(raw.displayOrder)
        ? raw.displayOrder
        : fallbackIndex + 1,
  };
}

export function mergeShowcaseCompetitions(
  stored: BrandedCompetitionRecord[] | null,
  backendCompetitions: Competition[],
  documents: DocumentRecord[]
): BrandedCompetitionRecord[] {
  const source =
    stored && stored.length > 0
      ? stored
          .map((item, idx) => normalizeCompetitionRecord(item, idx))
          .filter((item): item is BrandedCompetitionRecord => item !== null)
      : INITIAL_BRANDED_COMPETITIONS;

  return [...source]
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((rec) => {
      const backend = backendCompetitions.find((c) => c.id === rec.linkedCompetitionId);
      if (!backend) return rec;

      const resolvedDocId =
        rec.guidelinesDocId ||
        (backend.guidelinesDocId && documents.some((d) => d.id === backend.guidelinesDocId)
          ? backend.guidelinesDocId
          : null);

      return {
        ...rec,
        guidelinesDocId: resolvedDocId,
        guidelinesPdfUrl: rec.guidelinesPdfUrl || sanitizeSafeUrl(backend.guidelinesPdfUrl),
        deadline:
          rec.deadline && rec.deadline !== 'To Be Announced'
            ? rec.deadline
            : backend.submissionDeadline || backend.deadlineNotice || rec.deadline,
        registrationAvailable: rec.registrationAvailable && backend.status !== 'Closed',
      };
    });
}

export function mergeShowcaseWorkshops(
  stored: WorkshopRecord[] | null,
  frameforwardConfig: FrameforwardConfig
): WorkshopRecord[] {
  const source =
    stored && stored.length > 0
      ? stored
          .map((item, idx) => normalizeWorkshopRecord(item, idx))
          .filter((item): item is WorkshopRecord => item !== null)
      : buildWorkshops(frameforwardConfig).map((w, idx) => ({
          ...w,
          displayOrder: idx + 1,
        }));

  const ffPublished = frameforwardConfig.visibility === 'published';

  return [...source]
    .sort((a, b) => (a.displayOrder ?? 999) - (b.displayOrder ?? 999))
    .map((ws) => {
      if (ws.id === 'photography-workshop' && ffPublished && !ws.actionTo) {
        return {
          ...ws,
          actionTo: '/frameforward',
          actionLabel: ws.actionLabel === 'Learn More' ? 'Register' : ws.actionLabel,
          secondaryLabel: ws.secondaryLabel ?? 'Learn More',
        };
      }
      return ws;
    });
}

export async function fetchPublicShowcase(): Promise<ShowcasePayload> {
  const res = await fetch('/api/showcase', { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('Unable to load showcase data.');
  }
  const data = (await res.json()) as {
    competitions?: BrandedCompetitionRecord[] | null;
    workshops?: WorkshopRecord[] | null;
    updatedAt?: string | null;
  };
  return {
    competitions: Array.isArray(data.competitions) ? data.competitions : null,
    workshops: Array.isArray(data.workshops) ? data.workshops : null,
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : null,
  };
}

export async function fetchAdminShowcase(): Promise<ShowcasePayload> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/showcase', {
    headers,
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => null)) as {
    competitions?: BrandedCompetitionRecord[] | null;
    workshops?: WorkshopRecord[] | null;
    updatedAt?: string | null;
    error?: string;
  } | null;
  if (!res.ok) {
    throw new Error(data?.error || 'Unable to load admin showcase configuration.');
  }
  return {
    competitions: Array.isArray(data?.competitions) ? data.competitions : null,
    workshops: Array.isArray(data?.workshops) ? data.workshops : null,
    updatedAt: typeof data?.updatedAt === 'string' ? data.updatedAt : null,
  };
}

export async function saveAdminShowcase(payload: {
  competitions?: BrandedCompetitionRecord[];
  workshops?: WorkshopRecord[];
}): Promise<ShowcasePayload> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/showcase', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => null)) as {
    competitions?: BrandedCompetitionRecord[] | null;
    workshops?: WorkshopRecord[] | null;
    updatedAt?: string | null;
    error?: string;
  } | null;
  if (!res.ok) {
    throw new Error(data?.error || 'Unable to save homepage carousel changes.');
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('infrax-site-data-updated'));
  }
  return {
    competitions: Array.isArray(data?.competitions) ? data.competitions : null,
    workshops: Array.isArray(data?.workshops) ? data.workshops : null,
    updatedAt: typeof data?.updatedAt === 'string' ? data.updatedAt : null,
  };
}
