import type {
  PublicSponsorsPayload,
  SponsorLogoSurface,
  SponsorRecord,
  SponsorSettings,
  SponsorStatus,
} from '../types/infrax';
import { auth } from './firebase';

export const SPONSORS_UPDATED_EVENT = 'infrax-sponsors-updated';

const SPONSOR_MEDIA_PREFIX = 'sponsor-media://';
const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const MAX_INPUT_LOGO_BYTES = 5 * 1024 * 1024;
const MAX_SVG_BYTES = 512 * 1024;
const MAX_ENCODED_DATA_URL_LENGTH = 700_000;
const MAX_SPONSOR_LOGO_DIMENSION = 640;

export const DEFAULT_SPONSOR_SETTINGS: SponsorSettings = {
  sectionEnabled: true,
  sectionKicker: 'OUR PARTNERS',
  sectionTitle: 'Powered by Partnership.',
  sectionSubtitle: 'Together, building the future of technology and innovation.',
};

export function emitSponsorsUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SPONSORS_UPDATED_EVENT));
  }
}

export function clearSponsorMediaCache(_assetId?: string): void {
  // Maintained for API compatibility; logos are served directly via PHP/MySQL URLs.
}

export function extractSponsorMediaId(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed.startsWith(SPONSOR_MEDIA_PREFIX)) return null;
  const id = trimmed.slice(SPONSOR_MEDIA_PREFIX.length).trim();
  return VALID_ID_RE.test(id) ? id : null;
}

export async function resolveSponsorMediaUrl(
  rawUrl: string | null | undefined
): Promise<string | null> {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || extractSponsorMediaId(trimmed)) {
    return null;
  }
  return trimmed;
}

async function getAdminAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Administrator sign-in is required to manage sponsors.');
  }
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
}

async function parseSponsorJson<T>(res: Response, fallbackError: string): Promise<T> {
  const data = (await res.json().catch(() => null)) as ({ error?: string } & T) | null;
  if (!res.ok) {
    throw new Error(data?.error || `${fallbackError} (${res.status}).`);
  }
  if (!data) {
    throw new Error(fallbackError);
  }
  return data;
}

function sanitizeSponsorLogoUrl(rawUrl: string | null | undefined): string {
  const val = (rawUrl ?? '').trim();
  if (!val || val.length > 512) return '';
  if (
    /^https?:\/\/[^\s]+$/i.test(val) ||
    /^\/api\/[a-zA-Z0-9_\-./?=&%]+$/.test(val) ||
    /^\/assets\/[a-zA-Z0-9_\-./?=&%]+$/.test(val)
  ) {
    return val;
  }
  return '';
}

function normalizeWebsiteUrl(rawUrl: string | null | undefined): string {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed) return '';
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  if (candidate.length > 512 || /\s/.test(candidate)) {
    throw new Error('Please enter a valid website URL (e.g. https://www.dialog.lk).');
  }
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('Website URL must start with http:// or https://.');
    }
    return candidate;
  } catch {
    throw new Error('Please enter a valid website URL (e.g. https://www.dialog.lk).');
  }
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function loadImageElementFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode the selected sponsor logo image.'));
    };
    img.src = objectUrl;
  });
}

export async function optimizeSponsorLogoFile(file: File): Promise<{
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/svg+xml';
  dataUrl: string;
}> {
  const mime = file.type.toLowerCase();
  const isAccepted =
    mime === 'image/png' ||
    mime === 'image/jpeg' ||
    mime === 'image/jpg' ||
    mime === 'image/webp' ||
    mime === 'image/svg+xml' ||
    /\.(png|jpe?g|webp|svg)$/i.test(file.name);

  if (!isAccepted) {
    throw new Error('Please upload a PNG, JPG, WebP, or SVG logo file.');
  }
  if (file.size === 0) {
    throw new Error('Selected logo file is empty.');
  }
  if (file.size > MAX_INPUT_LOGO_BYTES) {
    throw new Error('Logo file exceeds the 5 MB upload limit.');
  }

  const isSvg = mime === 'image/svg+xml' || /\.svg$/i.test(file.name);
  if (isSvg) {
    if (file.size > MAX_SVG_BYTES) {
      throw new Error('SVG logo must be 512 KB or smaller.');
    }
    const text = (await file.text()).trim();
    const lowered = text.toLowerCase();
    if (
      !/<svg[\s>]/i.test(text) ||
      lowered.includes('<script') ||
      lowered.includes('javascript:') ||
      lowered.includes('<foreignobject') ||
      /\son[a-z]+\s*=/.test(lowered)
    ) {
      throw new Error('Invalid or unsafe SVG logo file detected.');
    }
    const bytes = new TextEncoder().encode(text);
    const base64 = uint8ArrayToBase64(bytes);
    const dataUrl = `data:image/svg+xml;base64,${base64}`;
    if (dataUrl.length > MAX_ENCODED_DATA_URL_LENGTH) {
      throw new Error('SVG logo exceeds the maximum storage limit. Please use a simpler SVG.');
    }
    return { mimeType: 'image/svg+xml', dataUrl };
  }

  const img = await loadImageElementFromFile(file);
  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;
  if (!srcWidth || !srcHeight) {
    throw new Error('Selected sponsor logo has invalid dimensions.');
  }

  const scale = Math.min(1, MAX_SPONSOR_LOGO_DIMENSION / Math.max(srcWidth, srcHeight));
  const targetWidth = Math.max(1, Math.round(srcWidth * scale));
  const targetHeight = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas is unavailable to optimize logo.');
  }

  ctx.clearRect(0, 0, targetWidth, targetHeight);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  for (const quality of [0.88, 0.76, 0.62, 0.48]) {
    const candidate = canvas.toDataURL('image/webp', quality);
    if (candidate.startsWith('data:image/webp;base64,') && candidate.length <= MAX_ENCODED_DATA_URL_LENGTH) {
      return { mimeType: 'image/webp', dataUrl: candidate };
    }
  }

  const pngCandidate = canvas.toDataURL('image/png');
  if (pngCandidate.startsWith('data:image/png;base64,') && pngCandidate.length <= MAX_ENCODED_DATA_URL_LENGTH) {
    return { mimeType: 'image/png', dataUrl: pngCandidate };
  }

  const jpegCandidate = canvas.toDataURL('image/jpeg', 0.75);
  if (jpegCandidate.length <= MAX_ENCODED_DATA_URL_LENGTH) {
    return { mimeType: 'image/jpeg', dataUrl: jpegCandidate };
  }

  throw new Error('Logo image is too large to save permanently. Please resize or compress it first.');
}

export async function fetchPublicSponsors(): Promise<PublicSponsorsPayload> {
  const res = await fetch('/api/sponsors', { cache: 'no-store' });
  return parseSponsorJson<PublicSponsorsPayload>(res, 'Unable to load sponsors');
}

export async function fetchAdminSponsors(): Promise<{
  sponsors: SponsorRecord[];
  settings: SponsorSettings;
}> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/sponsors', {
    headers,
    cache: 'no-store',
  });
  return parseSponsorJson<{ sponsors: SponsorRecord[]; settings: SponsorSettings }>(
    res,
    'Unable to load sponsors'
  );
}

export async function updateAdminSponsorSettings(
  settings: Partial<SponsorSettings>
): Promise<SponsorSettings> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/sponsors/settings', {
    method: 'PUT',
    headers,
    body: JSON.stringify(settings),
  });
  const data = await parseSponsorJson<{ ok: boolean; settings: SponsorSettings }>(
    res,
    'Failed to save section settings'
  );
  emitSponsorsUpdated();
  return data.settings;
}

export async function setAdminMainSponsor(
  sponsorId: string | null
): Promise<{ mainSponsor: SponsorRecord | null; sponsors: SponsorRecord[] }> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/sponsors/main', {
    method: 'POST',
    headers,
    body: JSON.stringify({ sponsorId }),
  });
  const data = await parseSponsorJson<{
    ok: boolean;
    mainSponsor: SponsorRecord | null;
    sponsors: SponsorRecord[];
  }>(res, 'Failed to set main sponsor');
  emitSponsorsUpdated();
  return {
    mainSponsor: data.mainSponsor ?? null,
    sponsors: data.sponsors ?? [],
  };
}

export async function reorderAdminSponsors(orderedIds: string[]): Promise<SponsorRecord[]> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/sponsors/reorder', {
    method: 'POST',
    headers,
    body: JSON.stringify({ orderedIds }),
  });
  const data = await parseSponsorJson<{ ok: boolean; sponsors: SponsorRecord[] }>(
    res,
    'Failed to reorder sponsors'
  );
  emitSponsorsUpdated();
  return data.sponsors ?? [];
}

export async function saveAdminSponsor(
  sponsor: Partial<SponsorRecord> & { name: string; category: string }
): Promise<{ sponsor: SponsorRecord; sponsors: SponsorRecord[] }> {
  const cleanName = sponsor.name.trim().slice(0, 140);
  if (!cleanName) {
    throw new Error('Sponsor name is required.');
  }

  const cleanCategory =
    (sponsor.category || 'Other Partners').trim().slice(0, 80) || 'Other Partners';
  const websiteUrl = normalizeWebsiteUrl(sponsor.websiteUrl);
  const logoUrl = sanitizeSponsorLogoUrl(sponsor.logoUrl);
  const show = sponsor.show !== false;
  const status: SponsorStatus = sponsor.status === 'draft' ? 'draft' : 'published';
  const isMainSponsor = Boolean(sponsor.isMainSponsor);
  const logoSurface: SponsorLogoSurface = sponsor.logoSurface === 'light' ? 'light' : 'dark';
  const displayOrder = Math.max(
    0,
    Math.min(1000, Math.round(Number(sponsor.displayOrder) || 1))
  );
  const description = (sponsor.description ?? '').trim().slice(0, 500);

  const hasExistingId = Boolean(sponsor.id && VALID_ID_RE.test(sponsor.id));
  const endpoint = hasExistingId
    ? `/api/admin/sponsors/${encodeURIComponent(sponsor.id!)}`
    : '/api/admin/sponsors';
  const method = hasExistingId ? 'PUT' : 'POST';

  const headers = await getAdminAuthHeaders();
  const res = await fetch(endpoint, {
    method,
    headers,
    body: JSON.stringify({
      id: hasExistingId ? sponsor.id : undefined,
      name: cleanName,
      category: cleanCategory,
      tier: isMainSponsor ? 'main' : 'partner',
      isMainSponsor,
      logoType: sponsor.logoType === 'symbol' ? 'symbol' : 'image',
      logoSymbol: (sponsor.logoSymbol ?? '').trim().slice(0, 40),
      logoUrl,
      logoSurface,
      websiteUrl,
      description,
      displayOrder,
      show,
      status,
    }),
  });

  const data = await parseSponsorJson<{
    ok: boolean;
    sponsor: SponsorRecord;
    sponsors: SponsorRecord[];
  }>(res, 'Failed to save sponsor');
  emitSponsorsUpdated();
  return {
    sponsor: data.sponsor,
    sponsors: data.sponsors ?? [],
  };
}

export async function uploadAdminSponsorLogo(
  sponsorId: string,
  file: File
): Promise<{ logoUrl: string; sponsor: SponsorRecord; sponsors: SponsorRecord[] }> {
  if (!VALID_ID_RE.test(sponsorId)) {
    throw new Error('Invalid sponsor ID for logo upload.');
  }

  const { mimeType, dataUrl } = await optimizeSponsorLogoFile(file);
  const dataBase64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;

  const headers = await getAdminAuthHeaders();
  const res = await fetch(`/api/admin/sponsors/${encodeURIComponent(sponsorId)}/logo`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      mimeType,
      dataBase64,
    }),
  });

  const data = await parseSponsorJson<{
    ok: boolean;
    logoUrl: string;
    sponsor: SponsorRecord;
    sponsors: SponsorRecord[];
  }>(res, 'Failed to upload sponsor logo');

  emitSponsorsUpdated();
  return {
    logoUrl: data.logoUrl,
    sponsor: data.sponsor,
    sponsors: data.sponsors ?? [],
  };
}

export async function deleteAdminSponsor(sponsorId: string): Promise<SponsorRecord[]> {
  if (!VALID_ID_RE.test(sponsorId)) {
    throw new Error('Invalid sponsor ID.');
  }
  const headers = await getAdminAuthHeaders();
  const res = await fetch(`/api/admin/sponsors/${encodeURIComponent(sponsorId)}`, {
    method: 'DELETE',
    headers,
  });
  const data = await parseSponsorJson<{ ok: boolean; sponsors: SponsorRecord[] }>(
    res,
    'Failed to delete sponsor'
  );
  emitSponsorsUpdated();
  return data.sponsors ?? [];
}

export async function resetDefaultSponsorsApi(): Promise<{
  sponsors: SponsorRecord[];
  settings: SponsorSettings;
}> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/sponsors/reset', {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  const data = await parseSponsorJson<{
    ok: boolean;
    sponsors: SponsorRecord[];
    settings: SponsorSettings;
  }>(res, 'Failed to restore initial partners');
  emitSponsorsUpdated();
  return {
    sponsors: data.sponsors ?? [],
    settings: data.settings ?? { ...DEFAULT_SPONSOR_SETTINGS },
  };
}
