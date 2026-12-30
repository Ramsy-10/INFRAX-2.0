import { auth } from './firebase';
import type { SchoolRecord } from '../types/infrax';
import { uploadSchoolLogo, deleteSchoolLogoAsset } from './schoolLogoUpload';

export const HOST_SCHOOL_ID = 'bandaranayaka-maha-vidyalaya';
export const HOST_SCHOOL_NAME = 'Bandaranayaka Maha Vidyalaya';

export interface DefaultSchoolSeed {
  id: string;
  name: string;
  isHostSchool: boolean;
  displayOrder: number;
}

export const DEFAULT_SCHOOL_SEEDS: DefaultSchoolSeed[] = [
  {
    id: HOST_SCHOOL_ID,
    name: HOST_SCHOOL_NAME,
    isHostSchool: true,
    displayOrder: 0,
  },
  { id: 'school-a', name: 'School A', isHostSchool: false, displayOrder: 1 },
  { id: 'school-b', name: 'School B', isHostSchool: false, displayOrder: 2 },
  { id: 'school-c', name: 'School C', isHostSchool: false, displayOrder: 3 },
  { id: 'school-d', name: 'School D', isHostSchool: false, displayOrder: 4 },
  { id: 'school-e', name: 'School E', isHostSchool: false, displayOrder: 5 },
  { id: 'school-f', name: 'School F', isHostSchool: false, displayOrder: 6 },
];

export function normalizeSchoolName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function buildSchoolDocId(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 56);
  const base = slug || 'school';
  return `${base}-${Date.now().toString(36).slice(-5)}`.slice(0, 72);
}

function sortSchools(list: SchoolRecord[]): SchoolRecord[] {
  return [...list].sort((a, b) => {
    if (a.isHostSchool !== b.isHostSchool) return a.isHostSchool ? -1 : 1;
    if (a.displayOrder !== b.displayOrder) return a.displayOrder - b.displayOrder;
    return a.name.localeCompare(b.name);
  });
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

export async function fetchActiveSchools(): Promise<SchoolRecord[]> {
  try {
    const res = await fetch('/api/schools', { cache: 'no-store' });
    if (!res.ok) throw new Error('Failed to fetch schools');
    const data = (await res.json().catch(() => ({ schools: [] }))) as { schools?: SchoolRecord[] };
    return sortSchools(data.schools ?? []);
  } catch {
    return [];
  }
}

export async function fetchHostSchoolRecord(): Promise<SchoolRecord | null> {
  try {
    const schools = await fetchActiveSchools();
    const matched = schools.find(
      (s) =>
        s.isHostSchool ||
        s.id === HOST_SCHOOL_ID ||
        normalizeSchoolName(s.name).includes('bandaranayaka maha vidyalaya')
    );
    if (matched) return matched;
    return schools[0] ?? null;
  } catch {
    return null;
  }
}

export async function fetchAllSchoolsForAdmin(): Promise<SchoolRecord[]> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/schools', {
    headers,
    cache: 'no-store',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new Error(err?.error || 'Failed to load school directory for admin.');
  }
  const data = (await res.json()) as { schools?: SchoolRecord[] };
  return sortSchools(data.schools ?? []);
}

export async function seedDefaultSchoolsIfEmpty(): Promise<boolean> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/schools/seed', {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  if (!res.ok) return false;
  const data = (await res.json().catch(() => null)) as { seeded?: boolean } | null;
  return data?.seeded ?? false;
}

export async function addSchoolToDirectory(params: {
  name: string;
  isHostSchool?: boolean;
  displayOrder?: number;
  logoFile?: File | null;
}): Promise<SchoolRecord> {
  const cleanName = params.name.trim().replace(/\s+/g, ' ');
  if (cleanName.length < 2 || cleanName.length > 140) {
    throw new Error('School name must be between 2 and 140 characters.');
  }

  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/schools', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      name: cleanName,
      isHostSchool: Boolean(params.isHostSchool),
    }),
  });
  const data = (await res.json().catch(() => null)) as { ok?: boolean; school?: SchoolRecord; error?: string };
  if (!res.ok || !data?.ok || !data.school) {
    throw new Error(data?.error || 'Unable to add school.');
  }

  const school = data.school;
  if (params.logoFile) {
    try {
      const logoUrl = await uploadSchoolLogo(school.id, params.logoFile);
      school.logoUrl = logoUrl;
    } catch {
      // ignore logo upload failure or handle
    }
  }

  return school;
}

export async function updateSchoolInDirectory(params: {
  schoolId: string;
  name: string;
  existingLogoUrl?: string;
  logoFile?: File | null;
  removeLogo?: boolean;
}): Promise<{ name: string; normalizedName: string; logoUrl?: string }> {
  const cleanName = params.name.trim().replace(/\s+/g, ' ');
  if (cleanName.length < 2 || cleanName.length > 140) {
    throw new Error('School name must be between 2 and 140 characters.');
  }

  let nextLogoUrl = params.existingLogoUrl;
  if (params.logoFile) {
    nextLogoUrl = await uploadSchoolLogo(params.schoolId, params.logoFile);
  } else if (params.removeLogo) {
    await deleteSchoolLogoAsset(params.schoolId);
    nextLogoUrl = '';
  }

  const headers = await getAdminAuthHeaders();
  const res = await fetch(`/api/admin/schools/${encodeURIComponent(params.schoolId)}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({
      name: cleanName,
      ...(nextLogoUrl !== undefined ? { logoUrl: nextLogoUrl } : {}),
    }),
  });
  const data = (await res.json().catch(() => null)) as { ok?: boolean; school?: SchoolRecord; error?: string };
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || 'Unable to update school.');
  }

  return {
    name: cleanName,
    normalizedName: normalizeSchoolName(cleanName),
    logoUrl: data.school?.logoUrl ?? nextLogoUrl,
  };
}

export async function renameSchoolInDirectory(
  schoolId: string,
  newName: string
): Promise<void> {
  await updateSchoolInDirectory({ schoolId, name: newName });
}

export async function setSchoolActiveStatus(
  schoolId: string,
  isActive: boolean
): Promise<void> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch(`/api/admin/schools/${encodeURIComponent(schoolId)}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ isActive }),
  });
  const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string };
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || 'Unable to update school status.');
  }
}

export async function deleteSchoolSafely(school: SchoolRecord): Promise<void> {
  if (school.isHostSchool || school.id === HOST_SCHOOL_ID) {
    throw new Error(
      'The host school (Bandaranayaka Maha Vidyalaya) cannot be removed because Intra-School registrations depend on it.'
    );
  }

  const headers = await getAdminAuthHeaders();
  const res = await fetch(`/api/admin/schools/${encodeURIComponent(school.id)}`, {
    method: 'DELETE',
    headers,
  });
  const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string };
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || 'Unable to delete school.');
  }

  if (school.logoUrl) {
    await deleteSchoolLogoAsset(school.id).catch(() => undefined);
  }
}
