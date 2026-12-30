import type {
  AdminChatbotStatusPayload,
  AiChatHistoryItem,
  AiChatLink,
  Competition,
  PublicChatbotConfig,
  SiteContentData,
} from '../types/infrax';

export const CHATBOT_UPDATED_EVENT = 'infrax-chatbot-updated';

export const DEFAULT_CHATBOT_WELCOME =
  "Hi! I'm Zyra, your friendly AI guide for InfraX 2027 👋\n\nAsk me anything about our competitions, registration, guidelines, deadlines or event details!";

export const DEFAULT_CHATBOT_SUGGESTIONS: string[] = [
  'What is InfraX?',
  'What competitions are available?',
  'How do I register?',
  'Which competitions are intra-school?',
  'Which competitions are inter-school?',
  'How does the Short Film Competition work?',
  'When is the event?',
  'How can I vote?',
];

export function emitChatbotUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CHATBOT_UPDATED_EVENT));
  }
}

export class AiChatError extends Error {
  code?: string;
  status: number;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'AiChatError';
    this.status = status;
    this.code = code;
  }
}

async function parseJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: ({ error?: string; message?: string; code?: string } & T) | null = null;
  if (text) {
    try {
      data = JSON.parse(text) as { error?: string; message?: string; code?: string } & T;
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    throw new AiChatError(
      data?.error || data?.message || `Request failed (${res.status}).`,
      res.status,
      data?.code
    );
  }
  if (!data) {
    throw new AiChatError('Unexpected empty response from Zyra AI service.', res.status);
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

export async function fetchPublicChatbotConfig(): Promise<PublicChatbotConfig> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 8_000);
  try {
    const res = await fetch('/api/chatbot/config', {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    return await parseJson<PublicChatbotConfig>(res);
  } finally {
    window.clearTimeout(timer);
  }
}

export async function sendAiChatMessage(params: {
  message: string;
  history: AiChatHistoryItem[];
  siteContent: SiteContentData;
  competitions: Competition[];
}): Promise<{ reply: string; links: AiChatLink[] }> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 25_000);
  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      signal: controller.signal,
      body: JSON.stringify({
        message: params.message,
        history: params.history.slice(-4),
        siteContext: {
          siteContent: {
            eventDate: params.siteContent.eventDate,
            eventDateDisplay: params.siteContent.eventDateDisplay,
            venue: params.siteContent.venue,
            announcement: params.siteContent.announcement,
            registrationDeadlineText: params.siteContent.registrationDeadlineText,
            sponsorInfo: params.siteContent.sponsorInfo,
            contactEmail: params.siteContent.contactEmail,
            contactPhone: params.siteContent.contactPhone,
          },
          competitions: params.competitions.map((c) => ({
            id: c.id,
            title: c.title,
            category: c.category,
            participationType: c.participationType,
            status: c.status,
            eligibleGrades: c.eligibleGrades,
            teamSize: c.teamSize,
            schoolLimit: c.schoolLimit,
            maxDuration: c.maxDuration,
            shortDescription: c.shortDescription,
            rules: c.rules,
            evaluationNotes: c.evaluationNotes,
            submissionNotice: c.submissionNotice,
            deadlineNotice: c.deadlineNotice,
            guidelinesDocId: c.guidelinesDocId,
            guidelinesPdfUrl: c.guidelinesPdfUrl,
            registrationProvider: c.registrationProvider,
            registrationFormUrl: c.registrationFormUrl,
          })),
        },
      }),
    });
    const data = await parseJson<{ ok: boolean; reply: string; links?: AiChatLink[] }>(res);
    return {
      reply: data.reply,
      links: Array.isArray(data.links) ? data.links : [],
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchAdminChatbotStatus(): Promise<AdminChatbotStatusPayload> {
  const headers = await adminAuthHeaders();
  const res = await fetch('/api/admin/chatbot', {
    method: 'GET',
    headers,
    cache: 'no-store',
  });
  return parseJson<AdminChatbotStatusPayload>(res);
}

export async function updateAdminChatbotSettings(payload: {
  enabled?: boolean;
  welcomeMessage?: string;
  suggestedQuestions?: string[] | string;
  knowledgeNotes?: string;
  rateLimitPerMinute?: number;
  rateLimitPerHour?: number;
  maxMessageLength?: number;
}): Promise<AdminChatbotStatusPayload> {
  const headers = await adminAuthHeaders();
  const res = await fetch('/api/admin/chatbot', {
    method: 'PUT',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await parseJson<AdminChatbotStatusPayload & { ok?: boolean }>(res);
  emitChatbotUpdated();
  return {
    settings: data.settings,
    status: data.status,
  };
}
