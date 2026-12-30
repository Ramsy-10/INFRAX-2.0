import { auth } from './firebase';
import type { Competition, SiteContentData } from '../types/infrax';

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

export async function saveCompetitionToFirestore(comp: Competition): Promise<void> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/competitions', {
    method: 'POST',
    headers,
    body: JSON.stringify(comp),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new Error(err?.error || 'Unable to save competition.');
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('infrax-site-data-updated'));
  }
}

export async function saveSiteContentToFirestore(content: SiteContentData): Promise<void> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/site-content', {
    method: 'POST',
    headers,
    body: JSON.stringify(content),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new Error(err?.error || 'Unable to save site content.');
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('infrax-site-data-updated'));
  }
}

export async function seedBaselineToFirestore(
  competitions: Competition[],
  siteContent?: SiteContentData
): Promise<void> {
  if (siteContent) {
    await saveSiteContentToFirestore(siteContent);
  }
  for (const comp of competitions) {
    await saveCompetitionToFirestore(comp);
  }
}

export interface AdminUserEntry {
  uid: string;
  email: string;
  createdAt?: string;
}

export async function verifyAdminSession(): Promise<{
  uid: string;
  email: string;
  isBootstrap: boolean;
}> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Administrator authentication required.');
  }
  const token = await user.getIdToken(true);
  const res = await fetch('/api/admin/session', {
    headers: {
      Authorization: `Bearer ${token}`,
    },
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => null)) as {
    ok?: boolean;
    isAdmin?: boolean;
    admin?: { uid: string; email: string; isBootstrap: boolean };
    error?: string;
  } | null;
  if (!res.ok || !data?.ok || !data.isAdmin || !data.admin) {
    const err = new Error(data?.error || 'This account is not authorized to access the InfraX Admin Panel.') as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return data.admin;
}

export async function fetchAdminUsers(): Promise<AdminUserEntry[]> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/admins', {
    headers,
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => null)) as {
    admins?: AdminUserEntry[];
    error?: string;
  } | null;
  if (!res.ok) {
    throw new Error(data?.error || 'Unable to load authorized administrators.');
  }
  return data?.admins ?? [];
}

export async function addAdminUid(targetUid: string, email: string): Promise<AdminUserEntry[]> {
  const cleanUid = targetUid.trim();
  const cleanEmail = email.trim();
  if (!cleanUid || !cleanEmail) {
    throw new Error('Both User UID and verified email are required.');
  }
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/admins', {
    method: 'POST',
    headers,
    body: JSON.stringify({ uid: cleanUid, email: cleanEmail }),
  });
  const data = (await res.json().catch(() => null)) as {
    admins?: AdminUserEntry[];
    error?: string;
  } | null;
  if (!res.ok) {
    throw new Error(data?.error || 'Unable to add administrator.');
  }
  return data?.admins ?? [];
}

export async function removeAdminUid(targetUid: string): Promise<AdminUserEntry[]> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch(`/api/admin/admins/${encodeURIComponent(targetUid)}`, {
    method: 'DELETE',
    headers,
  });
  const data = (await res.json().catch(() => null)) as {
    admins?: AdminUserEntry[];
    error?: string;
  } | null;
  if (!res.ok) {
    throw new Error(data?.error || 'Unable to remove administrator.');
  }
  return data?.admins ?? [];
}
