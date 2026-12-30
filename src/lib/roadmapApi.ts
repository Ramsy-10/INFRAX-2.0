import type {
  RoadmapCategory,
  RoadmapMilestone,
  RoadmapStatus,
} from '../types/infrax';

export const ROADMAP_CATEGORIES: readonly RoadmapCategory[] = [
  'Announcement',
  'Registration',
  'Competition Preparation',
  'Submissions',
  'Public Voting',
  'Main Event',
];

export const ROADMAP_STATUSES: readonly RoadmapStatus[] = [
  'Upcoming',
  'Active',
  'Completed',
  'Postponed',
];

export interface RoadmapMilestonePayload {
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

export const ROADMAP_UPDATED_EVENT = 'infrax-roadmap-updated';

export function emitRoadmapUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ROADMAP_UPDATED_EVENT));
  }
}

export function formatMilestoneDateDisplay(
  dateStr: string | null | undefined,
  isTba: boolean
): string {
  if (isTba || !dateStr || !dateStr.trim()) {
    return 'DATE TO BE ANNOUNCED';
  }
  const clean = dateStr.trim();
  const isoDateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (isoDateOnly) {
    const year = Number(isoDateOnly[1]);
    const month = Number(isoDateOnly[2]) - 1;
    const day = Number(isoDateOnly[3]);
    const utcDate = new Date(Date.UTC(year, month, day));
    if (!Number.isNaN(utcDate.getTime())) {
      return new Intl.DateTimeFormat('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      })
        .format(utcDate)
        .toUpperCase();
    }
  }
  const parsed = Date.parse(clean);
  if (!Number.isNaN(parsed) && /^\d{4}-\d{2}-\d{2}/.test(clean)) {
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })
      .format(new Date(parsed))
      .toUpperCase();
  }
  return clean.toUpperCase();
}

async function parseApiResponse<T>(res: Response): Promise<T> {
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
    throw new Error(
      data?.error || data?.message || `Roadmap request failed (${res.status}).`
    );
  }
  if (!data) {
    throw new Error('Unexpected empty response from roadmap service.');
  }
  return data;
}

async function adminAuthHeaders(): Promise<Record<string, string>> {
  const { auth } = await import('./firebase');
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

export async function fetchPublicRoadmapMilestones(): Promise<RoadmapMilestone[]> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch('/api/roadmap', {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    const data = await parseApiResponse<{ milestones: RoadmapMilestone[] }>(res);
    return Array.isArray(data.milestones) ? data.milestones : [];
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchAdminRoadmapMilestones(): Promise<RoadmapMilestone[]> {
  const headers = await adminAuthHeaders();
  const res = await fetch('/api/admin/roadmap', {
    method: 'GET',
    headers,
    cache: 'no-store',
  });
  const data = await parseApiResponse<{ milestones: RoadmapMilestone[] }>(res);
  return Array.isArray(data.milestones) ? data.milestones : [];
}

export async function createAdminRoadmapMilestone(
  payload: RoadmapMilestonePayload
): Promise<{ milestone: RoadmapMilestone; milestones: RoadmapMilestone[] }> {
  const headers = await adminAuthHeaders();
  const res = await fetch('/api/admin/roadmap', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await parseApiResponse<{
    milestone: RoadmapMilestone;
    milestones: RoadmapMilestone[];
  }>(res);
  emitRoadmapUpdated();
  return data;
}

export async function updateAdminRoadmapMilestone(
  id: string,
  payload: RoadmapMilestonePayload
): Promise<{ milestone: RoadmapMilestone; milestones: RoadmapMilestone[] }> {
  const headers = await adminAuthHeaders();
  const res = await fetch(`/api/admin/roadmap/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await parseApiResponse<{
    milestone: RoadmapMilestone;
    milestones: RoadmapMilestone[];
  }>(res);
  emitRoadmapUpdated();
  return data;
}

export async function deleteAdminRoadmapMilestone(
  id: string
): Promise<{ milestones: RoadmapMilestone[] }> {
  const headers = await adminAuthHeaders();
  const res = await fetch(`/api/admin/roadmap/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers,
  });
  const data = await parseApiResponse<{ ok: boolean; milestones: RoadmapMilestone[] }>(
    res
  );
  emitRoadmapUpdated();
  return { milestones: data.milestones };
}

export async function reorderAdminRoadmapMilestones(
  orderedIds: string[]
): Promise<{ milestones: RoadmapMilestone[] }> {
  const headers = await adminAuthHeaders();
  const res = await fetch('/api/admin/roadmap/reorder', {
    method: 'PUT',
    headers,
    body: JSON.stringify({ orderedIds }),
  });
  const data = await parseApiResponse<{ milestones: RoadmapMilestone[] }>(res);
  emitRoadmapUpdated();
  return data;
}
