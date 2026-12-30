import { sharedSqliteDb as db } from './votingDb.ts';

export interface ChatbotSettingsRow {
  enabled: boolean;
  welcomeMessage: string;
  suggestedQuestions: string[];
  knowledgeNotes: string;
  rateLimitPerMinute: number;
  rateLimitPerHour: number;
  maxMessageLength: number;
  totalRequests: number;
  dailyRequests: number;
  dailyRequestsDate: string;
  lastStatus: string;
  lastErrorMessage: string;
  updatedAt: string;
}

export const DEFAULT_WELCOME_MESSAGE =
  "Hi! I'm Zyra, your friendly AI guide for InfraX 2027 👋\n\nAsk me anything about our competitions, registration, guidelines, deadlines or event details!";

export const DEFAULT_SUGGESTED_QUESTIONS: string[] = [
  'What is InfraX?',
  'What competitions are available?',
  'How do I register?',
  'Which competitions are intra-school?',
  'Which competitions are inter-school?',
  'How does the Short Film Competition work?',
  'When is the event?',
  'How can I vote?',
];

db.exec(`
  CREATE TABLE IF NOT EXISTS chatbot_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    enabled INTEGER NOT NULL DEFAULT 1,
    welcome_message TEXT NOT NULL,
    suggested_questions TEXT NOT NULL,
    knowledge_notes TEXT NOT NULL DEFAULT '',
    rate_limit_per_minute INTEGER NOT NULL DEFAULT 10,
    rate_limit_per_hour INTEGER NOT NULL DEFAULT 40,
    max_message_length INTEGER NOT NULL DEFAULT 400,
    total_requests INTEGER NOT NULL DEFAULT 0,
    daily_requests INTEGER NOT NULL DEFAULT 0,
    daily_requests_date TEXT NOT NULL DEFAULT '',
    last_status TEXT NOT NULL DEFAULT 'ready',
    last_error_message TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
  );
`);

function getTodayColomboDate(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Colombo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function seedChatbotSettingsIfNeeded(): void {
  const existing = db.prepare('SELECT id FROM chatbot_settings WHERE id = 1').get() as
    | { id: number }
    | undefined;
  if (existing) {
    // If the database has an older default message, automatically update it to Zyra
    try {
      db.prepare(
        `UPDATE chatbot_settings
         SET welcome_message = ?
         WHERE id = 1 AND (welcome_message LIKE '%InfraX Assistant%' OR welcome_message LIKE '%Nexus-X%')`
      ).run(DEFAULT_WELCOME_MESSAGE);
    } catch {
      // ignore
    }
    return;
  }

  const nowIso = new Date().toISOString();
  db.prepare(
    `INSERT INTO chatbot_settings (
       id, enabled, welcome_message, suggested_questions, knowledge_notes,
       rate_limit_per_minute, rate_limit_per_hour, max_message_length,
       total_requests, daily_requests, daily_requests_date, last_status, last_error_message, updated_at
     ) VALUES (1, 1, ?, ?, '', 10, 40, 400, 0, 0, ?, 'ready', '', ?)`
  ).run(
    DEFAULT_WELCOME_MESSAGE,
    JSON.stringify(DEFAULT_SUGGESTED_QUESTIONS),
    getTodayColomboDate(),
    nowIso
  );
}

seedChatbotSettingsIfNeeded();

function normalizeSuggestedQuestions(raw: unknown): string[] {
  let list: string[] = [];
  if (Array.isArray(raw)) {
    list = raw.filter((item): item is string => typeof item === 'string');
  } else if (typeof raw === 'string') {
    list = raw.split('\n');
  }

  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const item of list) {
    const trimmed = item.trim().slice(0, 140);
    const key = trimmed.toLowerCase();
    if (trimmed && !seen.has(key)) {
      seen.add(key);
      cleaned.push(trimmed);
    }
    if (cleaned.length >= 12) break;
  }
  return cleaned.length > 0 ? cleaned : [...DEFAULT_SUGGESTED_QUESTIONS];
}

export function getChatbotSettings(): ChatbotSettingsRow {
  const row = db.prepare('SELECT * FROM chatbot_settings WHERE id = 1').get() as {
    enabled: number;
    welcome_message: string;
    suggested_questions: string;
    knowledge_notes: string;
    rate_limit_per_minute: number;
    rate_limit_per_hour: number;
    max_message_length: number;
    total_requests: number;
    daily_requests: number;
    daily_requests_date: string;
    last_status: string;
    last_error_message: string;
    updated_at: string;
  };

  let suggestedQuestions = [...DEFAULT_SUGGESTED_QUESTIONS];
  try {
    const parsed = JSON.parse(row.suggested_questions) as unknown;
    if (Array.isArray(parsed)) {
      const valid = parsed.filter((s): s is string => typeof s === 'string' && Boolean(s.trim()));
      if (valid.length > 0) suggestedQuestions = valid;
    }
  } catch {
    suggestedQuestions = [...DEFAULT_SUGGESTED_QUESTIONS];
  }

  const today = getTodayColomboDate();
  const dailyRequests = row.daily_requests_date === today ? row.daily_requests : 0;

  return {
    enabled: row.enabled === 1,
    welcomeMessage: row.welcome_message || DEFAULT_WELCOME_MESSAGE,
    suggestedQuestions,
    knowledgeNotes: row.knowledge_notes || '',
    rateLimitPerMinute: row.rate_limit_per_minute || 10,
    rateLimitPerHour: row.rate_limit_per_hour || 40,
    maxMessageLength: row.max_message_length || 400,
    totalRequests: row.total_requests || 0,
    dailyRequests,
    dailyRequestsDate: today,
    lastStatus: row.last_status || 'ready',
    lastErrorMessage: row.last_error_message || '',
    updatedAt: row.updated_at,
  };
}

export interface UpdateChatbotSettingsInput {
  enabled?: boolean;
  welcomeMessage?: string;
  suggestedQuestions?: string[] | string;
  knowledgeNotes?: string;
  rateLimitPerMinute?: number;
  rateLimitPerHour?: number;
  maxMessageLength?: number;
}

export function updateChatbotSettings(input: UpdateChatbotSettingsInput): ChatbotSettingsRow {
  const current = getChatbotSettings();

  const enabled = input.enabled !== undefined ? Boolean(input.enabled) : current.enabled;
  const welcomeMessage =
    input.welcomeMessage !== undefined
      ? input.welcomeMessage.trim().slice(0, 600) || DEFAULT_WELCOME_MESSAGE
      : current.welcomeMessage;
  const suggestedQuestions =
    input.suggestedQuestions !== undefined
      ? normalizeSuggestedQuestions(input.suggestedQuestions)
      : current.suggestedQuestions;
  const knowledgeNotes =
    input.knowledgeNotes !== undefined
      ? input.knowledgeNotes.trim().slice(0, 4000)
      : current.knowledgeNotes;

  const rateLimitPerMinute =
    input.rateLimitPerMinute !== undefined && Number.isFinite(Number(input.rateLimitPerMinute))
      ? Math.max(2, Math.min(30, Math.round(Number(input.rateLimitPerMinute))))
      : current.rateLimitPerMinute;

  const rateLimitPerHour =
    input.rateLimitPerHour !== undefined && Number.isFinite(Number(input.rateLimitPerHour))
      ? Math.max(rateLimitPerMinute, Math.min(300, Math.round(Number(input.rateLimitPerHour))))
      : Math.max(rateLimitPerMinute, current.rateLimitPerHour);

  const maxMessageLength =
    input.maxMessageLength !== undefined && Number.isFinite(Number(input.maxMessageLength))
      ? Math.max(100, Math.min(1000, Math.round(Number(input.maxMessageLength))))
      : current.maxMessageLength;

  const nowIso = new Date().toISOString();

  db.prepare(
    `UPDATE chatbot_settings
     SET enabled = ?, welcome_message = ?, suggested_questions = ?, knowledge_notes = ?,
         rate_limit_per_minute = ?, rate_limit_per_hour = ?, max_message_length = ?, updated_at = ?
     WHERE id = 1`
  ).run(
    enabled ? 1 : 0,
    welcomeMessage,
    JSON.stringify(suggestedQuestions),
    knowledgeNotes,
    rateLimitPerMinute,
    rateLimitPerHour,
    maxMessageLength,
    nowIso
  );

  return getChatbotSettings();
}

export function recordChatbotOutcome(params: {
  countRequest: boolean;
  status: 'ok' | 'missing_key' | 'quota_exhausted' | 'rate_limited' | 'error';
  errorMessage?: string;
}): void {
  const current = getChatbotSettings();
  const today = getTodayColomboDate();
  const nextDaily = params.countRequest ? current.dailyRequests + 1 : current.dailyRequests;
  const nextTotal = params.countRequest ? current.totalRequests + 1 : current.totalRequests;

  db.prepare(
    `UPDATE chatbot_settings
     SET total_requests = ?, daily_requests = ?, daily_requests_date = ?,
         last_status = ?, last_error_message = ?
     WHERE id = 1`
  ).run(
    nextTotal,
    nextDaily,
    today,
    params.status,
    (params.errorMessage ?? '').slice(0, 280)
  );
}
