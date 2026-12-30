import type { FAQCategory, FaqKnowledgeEntry } from '../types/infrax';

export const FAQ_CATEGORIES: readonly FAQCategory[] = [
  'General Information',
  'Competitions',
  'Registration',
  'Eligibility',
  'Rules & Guidelines',
  'Submissions',
  'Voting',
  'Event Schedule',
  'Venue',
  'Sponsors',
];

export const SUGGESTED_QUESTIONS: readonly string[] = [
  'What is InfraX?',
  'What competitions are available?',
  'How do I register?',
  'Which competitions are inter-school?',
  'Which competitions are intra-school?',
  'What are the competition deadlines?',
  'Where will the event be held?',
  'How does Short Film voting work?',
];

export const INFRAX_WEBSITE_LINK_PRESETS: readonly { label: string; url: string }[] = [
  { label: 'Home Page', url: '/' },
  { label: 'Competitions Directory', url: '/competitions' },
  { label: 'Graphic Design Page', url: '/competitions/graphic-design' },
  { label: 'Short Film Page', url: '/competitions/short-film' },
  { label: 'Presentation Design Page', url: '/competitions/presentation-design' },
  { label: 'Web Design Page', url: '/competitions/web-design' },
  { label: 'ICT Quiz Page', url: '/competitions/ict-quiz' },
  { label: 'Debate Page', url: '/competitions/debate' },
  { label: 'Video Editing Page', url: '/competitions/video-editing' },
  { label: 'Event Schedule / Roadmap', url: '/timeline' },
  { label: 'Short Film Voting Page', url: '/vote' },
  { label: 'About InfraX Section', url: '/#about' },
  { label: 'FAQ Section', url: '/#faq' },
  { label: 'Official Contact Footer', url: '/#footer' },
];

export interface FaqEntryPayload {
  question?: string;
  answer?: string;
  keywords?: string[] | string;
  category?: FAQCategory;
  websiteLink?: string | null;
  websiteLinkLabel?: string | null;
  published?: boolean;
}

export const FAQ_UPDATED_EVENT = 'infrax-faq-updated';

export function emitFaqUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(FAQ_UPDATED_EVENT));
  }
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
    throw new Error(data?.error || data?.message || `FAQ request failed (${res.status}).`);
  }
  if (!data) {
    throw new Error('Unexpected empty response from FAQ service.');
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

export async function fetchPublicFaqs(): Promise<FaqKnowledgeEntry[]> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 8_000);
  try {
    const res = await fetch('/api/faqs', {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    const data = await parseApiResponse<{ faqs: FaqKnowledgeEntry[] }>(res);
    return Array.isArray(data.faqs) ? data.faqs : [];
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchAdminFaqs(): Promise<FaqKnowledgeEntry[]> {
  const headers = await adminAuthHeaders();
  const res = await fetch('/api/admin/faqs', {
    method: 'GET',
    headers,
    cache: 'no-store',
  });
  const data = await parseApiResponse<{ faqs: FaqKnowledgeEntry[] }>(res);
  return Array.isArray(data.faqs) ? data.faqs : [];
}

export async function createAdminFaq(
  payload: FaqEntryPayload
): Promise<{ faq: FaqKnowledgeEntry; faqs: FaqKnowledgeEntry[] }> {
  const headers = await adminAuthHeaders();
  const res = await fetch('/api/admin/faqs', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await parseApiResponse<{ faq: FaqKnowledgeEntry; faqs: FaqKnowledgeEntry[] }>(res);
  emitFaqUpdated();
  return data;
}

export async function updateAdminFaq(
  id: string,
  payload: FaqEntryPayload
): Promise<{ faq: FaqKnowledgeEntry; faqs: FaqKnowledgeEntry[] }> {
  const headers = await adminAuthHeaders();
  const res = await fetch(`/api/admin/faqs/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await parseApiResponse<{ faq: FaqKnowledgeEntry; faqs: FaqKnowledgeEntry[] }>(res);
  emitFaqUpdated();
  return data;
}

export async function deleteAdminFaq(
  id: string
): Promise<{ faqs: FaqKnowledgeEntry[] }> {
  const headers = await adminAuthHeaders();
  const res = await fetch(`/api/admin/faqs/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers,
  });
  const data = await parseApiResponse<{ ok: boolean; faqs: FaqKnowledgeEntry[] }>(res);
  emitFaqUpdated();
  return { faqs: data.faqs };
}
