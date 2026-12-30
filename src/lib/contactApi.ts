import type { CommitteeMember, ContactSettings } from '../types/infrax';
import { auth } from './firebase';

export const CONTACT_UPDATED_EVENT = 'infrax-contact-updated';

const VALID_DOC_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export const DEFAULT_CONTACT_SETTINGS: ContactSettings = {
  pageHeading: 'Contact Us',
  introDescription:
    'Have a question about InfraX, our competitions, or participation? Get in touch with our organizing team.',
  contactSectionHeading: 'Official Channels',
  institutionName: 'ICT Club of Bandaranayaka Maha Vidyalaya',
  institutionDescription: 'Organizing Committee, InfraX ICT Day',
  institutionLocation: 'Kegalle, Sri Lanka',
  emailAddress: 'ictclub.bmv@gmail.com',
  instagramUrl: 'https://www.instagram.com/bcis.official/',
  facebookUrl: 'https://www.facebook.com/TheBCIS',
  whatsappUrl: 'https://whatsapp.com/channel/0029Vb9LYhx96H4Z2tntrh2R',
  youtubeUrl: '',
  ticName: '',
  ticDesignation: '',
  ticEmail: '',
  showEmail: true,
  showInstagram: true,
  showFacebook: true,
  showWhatsapp: true,
  showYoutube: false,
  showTic: false,
  committeeMembers: [
    {
      id: 'member-pres',
      name: '',
      designation: 'President',
      whatsappNumber: '',
      show: true,
      displayOrder: 1,
      updatedAt: '',
    },
    {
      id: 'member-sec',
      name: '',
      designation: 'Secretary',
      whatsappNumber: '',
      show: true,
      displayOrder: 2,
      updatedAt: '',
    },
    {
      id: 'member-org',
      name: '',
      designation: 'Organizer',
      whatsappNumber: '',
      show: true,
      displayOrder: 3,
      updatedAt: '',
    },
    {
      id: 'member-tic',
      name: '',
      designation: 'Teacher-in-Charge',
      whatsappNumber: '',
      show: true,
      displayOrder: 4,
      updatedAt: '',
    },
  ],
  updatedAt: '',
};

export function emitContactUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CONTACT_UPDATED_EVENT));
  }
}

function toIsoTimestamp(raw: unknown): string {
  if (typeof raw === 'string') return raw;
  if (
    raw &&
    typeof raw === 'object' &&
    'toDate' in raw &&
    typeof (raw as { toDate: () => Date }).toDate === 'function'
  ) {
    try {
      return (raw as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return '';
    }
  }
  return '';
}

function sanitizeContactUrl(rawUrl: unknown, strict = false): string {
  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!trimmed) return '';
  if (trimmed.length > 300 || /\s/.test(trimmed)) {
    if (strict) {
      throw new Error('Channel URLs must not contain spaces or exceed 300 characters.');
    }
    return '';
  }
  if (!/^https?:\/\/[^\s]+$/i.test(trimmed)) {
    if (strict) {
      throw new Error('Channel URLs must start with http:// or https://.');
    }
    return '';
  }
  return trimmed;
}

function normalizeCommitteeMembers(rawMembers: unknown): CommitteeMember[] {
  if (!Array.isArray(rawMembers)) return [];
  const nowIso = new Date().toISOString();
  return rawMembers.slice(0, 20).map((item, idx) => {
    const m = (item ?? {}) as Partial<CommitteeMember>;
    const idRaw = typeof m.id === 'string' ? m.id.trim() : '';
    const safeId = VALID_DOC_ID_RE.test(idRaw) ? idRaw : `member-${idx + 1}`;
    return {
      id: safeId,
      name: typeof m.name === 'string' ? m.name.trim().slice(0, 150) : '',
      designation: typeof m.designation === 'string' ? m.designation.trim().slice(0, 150) : '',
      whatsappNumber:
        typeof m.whatsappNumber === 'string' ? m.whatsappNumber.trim().slice(0, 50) : '',
      show: m.show !== false,
      displayOrder:
        typeof m.displayOrder === 'number' && Number.isFinite(m.displayOrder)
          ? m.displayOrder
          : idx + 1,
      updatedAt: toIsoTimestamp(m.updatedAt) || nowIso,
    };
  });
}

export function normalizeContactSettings(
  raw: Partial<ContactSettings> | Record<string, unknown> | null | undefined,
  strictUrls = false
): ContactSettings {
  const src = (raw ?? {}) as Partial<ContactSettings>;
  const str = (val: unknown, fallback: string, maxLen: number) => {
    if (typeof val !== 'string') return fallback;
    const trimmed = val.trim().slice(0, maxLen);
    return trimmed || fallback;
  };
  const optStr = (val: unknown, maxLen: number) =>
    typeof val === 'string' ? val.trim().slice(0, maxLen) : '';

  const members = Array.isArray(src.committeeMembers)
    ? normalizeCommitteeMembers(src.committeeMembers).sort(
        (a, b) => a.displayOrder - b.displayOrder
      )
    : DEFAULT_CONTACT_SETTINGS.committeeMembers;

  return {
    pageHeading: str(src.pageHeading, DEFAULT_CONTACT_SETTINGS.pageHeading, 100),
    introDescription:
      typeof src.introDescription === 'string'
        ? src.introDescription.trim().slice(0, 500)
        : DEFAULT_CONTACT_SETTINGS.introDescription,
    contactSectionHeading: str(
      src.contactSectionHeading,
      DEFAULT_CONTACT_SETTINGS.contactSectionHeading,
      100
    ),
    institutionName: str(src.institutionName, DEFAULT_CONTACT_SETTINGS.institutionName, 150),
    institutionDescription:
      typeof src.institutionDescription === 'string'
        ? src.institutionDescription.trim().slice(0, 250)
        : DEFAULT_CONTACT_SETTINGS.institutionDescription,
    institutionLocation: str(
      src.institutionLocation,
      DEFAULT_CONTACT_SETTINGS.institutionLocation,
      100
    ),
    emailAddress: optStr(src.emailAddress ?? DEFAULT_CONTACT_SETTINGS.emailAddress, 120),
    instagramUrl: sanitizeContactUrl(
      src.instagramUrl !== undefined ? src.instagramUrl : DEFAULT_CONTACT_SETTINGS.instagramUrl,
      strictUrls
    ),
    facebookUrl: sanitizeContactUrl(
      src.facebookUrl !== undefined ? src.facebookUrl : DEFAULT_CONTACT_SETTINGS.facebookUrl,
      strictUrls
    ),
    whatsappUrl: sanitizeContactUrl(
      src.whatsappUrl !== undefined ? src.whatsappUrl : DEFAULT_CONTACT_SETTINGS.whatsappUrl,
      strictUrls
    ),
    youtubeUrl: sanitizeContactUrl(src.youtubeUrl ?? '', strictUrls),
    ticName: optStr(src.ticName, 150),
    ticDesignation: optStr(src.ticDesignation, 150),
    ticEmail: optStr(src.ticEmail, 120),
    showEmail: src.showEmail !== undefined ? Boolean(src.showEmail) : true,
    showInstagram: src.showInstagram !== undefined ? Boolean(src.showInstagram) : true,
    showFacebook: src.showFacebook !== undefined ? Boolean(src.showFacebook) : true,
    showWhatsapp: src.showWhatsapp !== undefined ? Boolean(src.showWhatsapp) : true,
    showYoutube: src.showYoutube !== undefined ? Boolean(src.showYoutube) : false,
    showTic: src.showTic !== undefined ? Boolean(src.showTic) : false,
    committeeMembers: members,
    updatedAt: toIsoTimestamp(src.updatedAt),
  };
}

async function parseJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: ({ error?: string; message?: string } & T) | null = null;
  if (text) {
    try {
      data = JSON.parse(text) as { error?: string; message?: string } & T;
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    throw new Error(data?.error || data?.message || `Request failed (${res.status}).`);
  }
  if (!data) {
    throw new Error('Unexpected empty response from contact service.');
  }
  return data;
}

async function adminAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Administrator sign-in is required.');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

async function fetchServerPublicContactConfig(): Promise<ContactSettings | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 8_000);
  try {
    const res = await fetch('/api/contact/config', {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const raw = await parseJson<ContactSettings & { config?: ContactSettings }>(res);
    return normalizeContactSettings(raw.config ?? raw);
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchPublicContactConfig(): Promise<ContactSettings> {
  const serverConfig = await fetchServerPublicContactConfig();
  return serverConfig ?? DEFAULT_CONTACT_SETTINGS;
}

export function subscribePublicContactConfig(
  onData: (settings: ContactSettings) => void
): () => void {
  let active = true;

  const refresh = () => {
    void fetchPublicContactConfig().then((settings) => {
      if (active) {
        onData(settings);
      }
    });
  };

  refresh();

  const handleUpdated = () => refresh();
  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      refresh();
    }
  };

  window.addEventListener(CONTACT_UPDATED_EVENT, handleUpdated);
  document.addEventListener('visibilitychange', handleVisibility);

  return () => {
    active = false;
    window.removeEventListener(CONTACT_UPDATED_EVENT, handleUpdated);
    document.removeEventListener('visibilitychange', handleVisibility);
  };
}

export async function fetchAdminContactSettings(): Promise<ContactSettings> {
  const headers = await adminAuthHeaders();
  const res = await fetch('/api/admin/contact', {
    method: 'GET',
    headers,
    cache: 'no-store',
  });
  const data = await parseJson<{ settings?: ContactSettings; config?: ContactSettings } & ContactSettings>(res);
  return normalizeContactSettings(data.settings ?? data.config ?? data);
}

export async function updateAdminContactSettings(
  payload: Partial<ContactSettings>
): Promise<ContactSettings> {
  const normalized = normalizeContactSettings(payload, true);
  const headers = await adminAuthHeaders();
  const res = await fetch('/api/admin/contact', {
    method: 'PUT',
    headers,
    body: JSON.stringify(normalized),
  });
  const data = await parseApiContactUpdate(res);
  emitContactUpdated();
  return data;
}

async function parseApiContactUpdate(res: Response): Promise<ContactSettings> {
  const data = await parseJson<{
    ok?: boolean;
    settings?: ContactSettings;
    config?: ContactSettings;
  }>(res);
  return normalizeContactSettings(data.settings ?? data.config ?? data);
}

