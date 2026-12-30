import crypto from 'node:crypto';
import { sharedSqliteDb as db } from './votingDb.ts';

export type FAQCategory =
  | 'General Information'
  | 'Competitions'
  | 'Registration'
  | 'Eligibility'
  | 'Rules & Guidelines'
  | 'Submissions'
  | 'Voting'
  | 'Event Schedule'
  | 'Venue'
  | 'Sponsors';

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

export interface FaqKnowledgeEntryRow {
  id: string;
  question: string;
  answer: string;
  keywords: string[];
  category: FAQCategory;
  websiteLink: string | null;
  websiteLinkLabel: string | null;
  published: boolean;
  displayOrder: number;
  createdAt: string;
  updatedAt: string;
}

db.exec(`
  CREATE TABLE IF NOT EXISTS faq_entries (
    id TEXT PRIMARY KEY,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    keywords TEXT NOT NULL DEFAULT '[]',
    category TEXT NOT NULL DEFAULT 'General Information',
    website_link TEXT,
    website_link_label TEXT,
    published INTEGER NOT NULL DEFAULT 1,
    display_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_faq_entries_order ON faq_entries(display_order, created_at);
  CREATE INDEX IF NOT EXISTS idx_faq_entries_published ON faq_entries(published);
`);

interface SeedFaqSpec {
  id: string;
  question: string;
  answer: string;
  keywords: string[];
  category: FAQCategory;
  websiteLink?: string | null;
  websiteLinkLabel?: string | null;
}

export const DEFAULT_FAQ_SEED: SeedFaqSpec[] = [
  {
    id: 'faq-what-is-infrax',
    question: 'What is InfraX?',
    answer:
      'InfraX is the official ICT Day organized by the ICT Club of Bandaranayaka Maha Vidyalaya – Kegalle, Sri Lanka. Guided by the theme "The Future Is in Our Hands" and the phrase "Beyond Infrastructure, Into The Future," it brings school students together across seven Intra-School and Inter-School ICT and multimedia competitions.',
    keywords: [
      'infrax',
      'what is infrax',
      'about infrax',
      'ict day',
      'bandaranayaka college',
      'theme',
      'purpose',
      'overview',
    ],
    category: 'General Information',
    websiteLink: '/#about',
    websiteLinkLabel: 'Read About InfraX',
  },
  {
    id: 'faq-who-organizes',
    question: 'Who organizes InfraX and how can I contact the team?',
    answer:
      'InfraX is organized by the ICT Club of Bandaranayaka Maha Vidyalaya – Kegalle. Official contact details and social channels are published in the website footer once confirmed by the organizing committee.',
    keywords: [
      'organizer',
      'organizers',
      'ict club',
      'contact',
      'email',
      'phone',
      'committee',
      'help',
      'support',
      'inquiries',
    ],
    category: 'General Information',
    websiteLink: '/#footer',
    websiteLinkLabel: 'View Contact Information',
  },
  {
    id: 'faq-available-competitions',
    question: 'What competitions are available in InfraX?',
    answer:
      'InfraX features seven official competitions: Graphic Design (Intra-School & Inter-School), Short Film (Inter-School), Presentation Design (Intra-School), Web Design (Intra-School), ICT Quiz (Inter-School), Debate (Inter-School), and Video Editing Competition (Intra-School). Note: There is currently no separate Programming Challenge listed on the InfraX schedule.',
    keywords: [
      'competitions',
      'events',
      'categories',
      'list of competitions',
      'what competitions',
      'available competitions',
      'all competitions',
      'programming challenge',
      'coding',
    ],
    category: 'Competitions',
    websiteLink: '/competitions',
    websiteLinkLabel: 'Explore All Competitions',
  },
  {
    id: 'faq-inter-school-competitions',
    question: 'Which competitions are inter-school?',
    answer:
      'The Inter-School competitions open to invited schools are: Short Film (teams of 1–5 members, max 1 team per school), ICT Quiz (teams of exactly 5 students, max 1 team per school), Debate (teams of exactly 5 students, max 1 team per school), and Graphic Design (individual, Grades 9–13, open to both Inter-School and Intra-School entrants).',
    keywords: [
      'inter school',
      'interschool',
      'inter-school',
      'other schools',
      'invited schools',
      'external schools',
      'which competitions are inter-school',
    ],
    category: 'Competitions',
    websiteLink: '/competitions',
    websiteLinkLabel: 'View Inter-School Competitions',
  },
  {
    id: 'faq-intra-school-competitions',
    question: 'Which competitions are intra-school?',
    answer:
      'The Intra-School competitions exclusive to students of Bandaranayaka Maha Vidyalaya – Kegalle are: Presentation Design (Individual, Grades 8–13), Web Design (Individual, Grades 8–13), and Video Editing Competition (Individual, Grades 8–13). Graphic Design (Individual, Grades 9–13) also includes an Intra-School category.',
    keywords: [
      'intra school',
      'intraschool',
      'intra-school',
      'bandaranayaka only',
      'internal competitions',
      'bck students',
      'which competitions are intra-school',
    ],
    category: 'Competitions',
    websiteLink: '/competitions',
    websiteLinkLabel: 'View Intra-School Competitions',
  },
  {
    id: 'faq-how-to-register',
    question: 'How do I register for a competition?',
    answer:
      'Open the Competitions page, select the competition you want to enter, and complete its registration section directly on that competition page. When using built-in InfraX registration, you immediately receive a unique Registration ID (INFX-REG-XXXXXX) without needing to create an account. If an external Tally or Google Form is linked for a competition, the button opens that official form.',
    keywords: [
      'register',
      'registration',
      'sign up',
      'signup',
      'enroll',
      'join',
      'participate',
      'apply',
      'registration link',
      'registration form',
      'how to register',
      'where can i sign up',
      'how can i participate',
    ],
    category: 'Registration',
    websiteLink: '/competitions',
    websiteLinkLabel: 'Go to Competition Registration',
  },
  {
    id: 'faq-registration-fee-account',
    question: 'Do I need a participant account or registration fee?',
    answer:
      'No separate participant account or password is required to register or submit entries. Each competition registration generates a Registration ID (INFX-REG-XXXXXX) linked to your email address. No registration fee is listed on the official InfraX website; contact the organizing committee if you need confirmation for your school.',
    keywords: [
      'account',
      'login',
      'password',
      'fee',
      'cost',
      'free',
      'payment',
      'entry fee',
      'how much',
      'registration id',
    ],
    category: 'Registration',
    websiteLink: '/competitions',
    websiteLinkLabel: 'View Registration Details',
  },
  {
    id: 'faq-eligibility',
    question: 'Who is eligible to participate in InfraX?',
    answer:
      'InfraX competitions are open to school students in Grades 8–13 (Graphic Design is specifically for Grades 9–13). Intra-School competitions (Presentation Design, Web Design, and Video Editing Competition) are open exclusively to students of Bandaranayaka Maha Vidyalaya – Kegalle. Inter-School team events (Short Film, ICT Quiz, Debate) allow one team per participating school.',
    keywords: [
      'eligible',
      'eligibility',
      'who can participate',
      'grades',
      'age',
      'school limit',
      'requirements',
      'team size',
      'one team per school',
    ],
    category: 'Eligibility',
    websiteLink: '/competitions',
    websiteLinkLabel: 'Check Competition Eligibility',
  },
  {
    id: 'faq-multiple-competitions',
    question: 'Can I participate in multiple competitions?',
    answer:
      'Yes, you can register separately for each competition you are eligible for using its competition detail page, receiving a separate Registration ID for each entry. Please also review each competition’s official guidelines PDF for any round schedule overlap rules once published.',
    keywords: [
      'multiple competitions',
      'more than one',
      'several competitions',
      'same email',
      'two competitions',
    ],
    category: 'Eligibility',
    websiteLink: '/competitions',
    websiteLinkLabel: 'Explore Competitions',
  },
  {
    id: 'faq-guidelines-rules',
    question: 'Where can I find competition rules and download guideline PDFs?',
    answer:
      'Every competition detail page displays its summary rules, evaluation criteria, and a Download Guidelines button when the organizing committee has published the official PDF document. Click any competition on the Competitions page to view its rules and guidelines.',
    keywords: [
      'rules',
      'guidelines',
      'pdf',
      'download guidelines',
      'brief',
      'technical requirements',
      'regulations',
      'instructions',
      'criteria',
      'judging',
    ],
    category: 'Rules & Guidelines',
    websiteLink: '/competitions',
    websiteLinkLabel: 'View Competition Guidelines',
  },
  {
    id: 'faq-how-to-submit',
    question: 'How do I submit my competition entry and check its status?',
    answer:
      'After registering, open your competition’s detail page and scroll to the Entry Submission section. Enter your unique Registration ID (INFX-REG-XXXXXX) together with the email address you registered with to upload your deliverable file or project link and check your submission review status—no account login is needed.',
    keywords: [
      'submit',
      'submission',
      'upload',
      'entry',
      'deliverable',
      'check status',
      'submission status',
      'replace submission',
    ],
    category: 'Submissions',
    websiteLink: '/competitions',
    websiteLinkLabel: 'Go to Competition Submissions',
  },
  {
    id: 'faq-deadlines-schedule',
    question: 'What are the competition deadlines and event schedule?',
    answer:
      'InfraX follows a nine-milestone schedule: 01 InfraX Announcement, 02 Registration Opens, 03 Registration Closes, 04 Competition Briefs Released, 05 Submission Period, 06 Submission Deadline, 07 Short Film Voting Opens, 08 Short Film Voting Closes, and 09 Final Event — InfraX. Dates marked "To Be Announced" will appear live on the Event Schedule page once confirmed.',
    keywords: [
      'deadline',
      'deadlines',
      'schedule',
      'timeline',
      'roadmap',
      'dates',
      'when',
      'closing date',
      'submission deadline',
      'registration closes',
      'milestones',
    ],
    category: 'Event Schedule',
    websiteLink: '/timeline',
    websiteLinkLabel: 'View Event Schedule',
  },
  {
    id: 'faq-venue',
    question: 'Where will InfraX be held?',
    answer:
      'InfraX ICT Day will be held at the Bandaranayaka Maha Vidyalaya Main Hall in Kegalle, Sri Lanka.',
    keywords: [
      'venue',
      'where',
      'location',
      'held',
      'place',
      'address',
      'hall',
      'kegalle',
      'bandaranayaka college main hall',
    ],
    category: 'Venue',
    websiteLink: '/timeline',
    websiteLinkLabel: 'View Event Information',
  },
  {
    id: 'faq-short-film-voting',
    question: 'How does Short Film public voting work?',
    answer:
      'Short Film public voting ("The People’s Choice") takes place exclusively on the InfraX Voting page. Eligible voters watch the finalist films, select their preferred entry, and verify their email address via a one-time verification code. One vote is permitted per verified email address, organizing school addresses are not permitted to vote, and public voting independently determines the People’s Choice Award separate from official Judges’ scoring.',
    keywords: [
      'vote',
      'voting',
      'short film voting',
      'peoples choice',
      'email verification',
      'public vote',
      'how does voting work',
      'ballot',
    ],
    category: 'Voting',
    websiteLink: '/vote',
    websiteLinkLabel: 'Visit Short Film Voting',
  },
  {
    id: 'faq-sponsors',
    question: 'How can I learn about InfraX sponsors or partnerships?',
    answer:
      'Official sponsor and partner details will be published on the InfraX website once confirmed by the organizing committee. Organizations interested in supporting InfraX can reach out to the ICT Club of Bandaranayaka Maha Vidyalaya – Kegalle via the official contact section.',
    keywords: [
      'sponsor',
      'sponsors',
      'sponsorship',
      'partner',
      'partners',
      'partnerships',
      'support',
    ],
    category: 'Sponsors',
    websiteLink: '/#footer',
    websiteLinkLabel: 'View Official Footer & Contacts',
  },
  {
    id: 'faq-comp-graphic-design',
    question: 'What are the details for the Graphic Design competition?',
    answer:
      'Graphic Design is an Individual competition open to both Intra-School and Inter-School students in Grades 9–13. Entrants communicate ideas through visual design, creativity, composition, and digital graphics. Canvas specs and briefs will be released in the official Graphic Design guidelines PDF.',
    keywords: [
      'graphic design',
      'poster',
      'visual design',
      'digital graphics',
      'grades 9-13',
      '01',
    ],
    category: 'Competitions',
    websiteLink: '/competitions/graphic-design',
    websiteLinkLabel: 'View Graphic Design Page',
  },
  {
    id: 'faq-comp-short-film',
    question: 'What are the rules for the Short Film competition?',
    answer:
      'Short Film is an Inter-School team competition (strictly one team per participating school). Maximum film duration is 2 minutes. Official competition standings are evaluated independently by the Judges panel, while verified Public Voting determines the separate People’s Choice Award. Every participant receives an official certificate.',
    keywords: [
      'short film',
      'film',
      'cinema',
      'filmmaking',
      'movie',
      '2 minutes',
      'team 1-5',
      '02',
    ],
    category: 'Competitions',
    websiteLink: '/competitions/short-film',
    websiteLinkLabel: 'View Short Film Page',
  },
  {
    id: 'faq-comp-presentation-design',
    question: 'What are the details for the Presentation Design competition?',
    answer:
      'Presentation Design is an Intra-School Individual competition open exclusively to Bandaranayaka Maha Vidyalaya – Kegalle students in Grades 8–13. Entries are assessed on visual storytelling, clarity of communication, slide design, and presentation delivery.',
    keywords: [
      'presentation design',
      'presentation',
      'slides',
      'powerpoint',
      'slide deck',
      '03',
    ],
    category: 'Competitions',
    websiteLink: '/competitions/presentation-design',
    websiteLinkLabel: 'View Presentation Design Page',
  },
  {
    id: 'faq-comp-web-design',
    question: 'What are the details for the Web Design competition?',
    answer:
      'Web Design is an Intra-School Individual competition open exclusively to Bandaranayaka Maha Vidyalaya – Kegalle students in Grades 8–13. Participants design and develop a responsive, functional website according to the official competition brief and guidelines PDF.',
    keywords: [
      'web design',
      'website',
      'web development',
      'html',
      'css',
      'responsive web',
      '04',
    ],
    category: 'Competitions',
    websiteLink: '/competitions/web-design',
    websiteLinkLabel: 'View Web Design Page',
  },
  {
    id: 'faq-comp-ict-quiz',
    question: 'What are the details for the ICT Quiz competition?',
    answer:
      'ICT Quiz is an Inter-School team competition requiring teams of exactly 5 students, limited to one team per participating school (Grades 8–13). It tests knowledge of information technology, ICT concepts, and logical problem solving.',
    keywords: [
      'ict quiz',
      'quiz',
      'trivia',
      'ict knowledge',
      '5 students',
      '05',
    ],
    category: 'Competitions',
    websiteLink: '/competitions/ict-quiz',
    websiteLinkLabel: 'View ICT Quiz Page',
  },
  {
    id: 'faq-comp-debate',
    question: 'What are the details for the Debate competition?',
    answer:
      'Debate is an Inter-School team competition requiring teams of exactly 5 students, limited to one team per participating school (Grades 8–13). It evaluates critical thinking, reasoning, argument development, and articulate stage communication.',
    keywords: [
      'debate',
      'debating',
      'argument',
      'speech',
      'motions',
      '06',
    ],
    category: 'Competitions',
    websiteLink: '/competitions/debate',
    websiteLinkLabel: 'View Debate Page',
  },
  {
    id: 'faq-comp-video-editing',
    question: 'What are the details for the Video Editing Competition?',
    answer:
      'Video Editing Competition is an Intra-School Individual competition exclusively for Bandaranayaka Maha Vidyalaya – Kegalle students in Grades 8–13. Participants may use any video editing software and submit online through the InfraX website. Awards include 1st, 2nd, and 3rd Place plus participation certificates for all eligible entrants; theme, duration, and deadline are currently To Be Announced.',
    keywords: [
      'video editing',
      'video editing competition',
      'editing',
      'multimedia',
      'software',
      'premiere',
      'davinci',
      '07',
    ],
    category: 'Competitions',
    websiteLink: '/competitions/video-editing',
    websiteLinkLabel: 'View Video Editing Page',
  },
];

function seedDefaultFaqsIfNeeded(): void {
  const seededMeta = db
    .prepare('SELECT value FROM server_meta WHERE key = ?')
    .get('faq_kb_seeded_v1') as { value: string } | undefined;

  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM faq_entries').get() as {
    cnt: number;
  };

  if (seededMeta?.value === 'true' || countRow.cnt > 0) {
    if (!seededMeta) {
      db.prepare('INSERT OR REPLACE INTO server_meta (key, value) VALUES (?, ?)').run(
        'faq_kb_seeded_v1',
        'true'
      );
    }
    return;
  }

  const nowIso = new Date().toISOString();
  const insertStmt = db.prepare(
    `INSERT OR IGNORE INTO faq_entries
     (id, question, answer, keywords, category, website_link, website_link_label, published, display_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
  );

  db.exec('BEGIN IMMEDIATE');
  try {
    DEFAULT_FAQ_SEED.forEach((item, index) => {
      insertStmt.run(
        item.id,
        item.question,
        item.answer,
        JSON.stringify(item.keywords),
        item.category,
        item.websiteLink ?? null,
        item.websiteLinkLabel ?? null,
        index + 1,
        nowIso,
        nowIso
      );
    });

    db.prepare('INSERT OR REPLACE INTO server_meta (key, value) VALUES (?, ?)').run(
      'faq_kb_seeded_v1',
      'true'
    );
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

seedDefaultFaqsIfNeeded();

function normalizeCategory(raw: string | undefined | null): FAQCategory {
  if (raw && (FAQ_CATEGORIES as readonly string[]).includes(raw)) {
    return raw as FAQCategory;
  }
  return 'General Information';
}

function sanitizeOptionalLink(raw: string | null | undefined): string | null {
  const clean = (raw ?? '').trim().slice(0, 300);
  if (!clean) return null;
  if (clean.startsWith('/') || /^https?:\/\//i.test(clean)) {
    return clean;
  }
  return null;
}

function normalizeKeywords(raw: unknown): string[] {
  let list: string[] = [];
  if (Array.isArray(raw)) {
    list = raw.filter((k): k is string => typeof k === 'string');
  } else if (typeof raw === 'string') {
    list = raw.split(',');
  }

  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const item of list) {
    const trimmed = item.trim().slice(0, 64);
    const key = trimmed.toLowerCase();
    if (trimmed && !seen.has(key)) {
      seen.add(key);
      cleaned.push(trimmed);
    }
    if (cleaned.length >= 40) break;
  }
  return cleaned;
}

interface RawDbFaqRow {
  id: string;
  question: string;
  answer: string;
  keywords: string;
  category: string;
  website_link: string | null;
  website_link_label: string | null;
  published: number;
  display_order: number;
  created_at: string;
  updated_at: string;
}

function mapFaqRow(row: RawDbFaqRow): FaqKnowledgeEntryRow {
  let parsedKeywords: string[] = [];
  try {
    const parsed = JSON.parse(row.keywords) as unknown;
    if (Array.isArray(parsed)) {
      parsedKeywords = parsed.filter((k): k is string => typeof k === 'string' && Boolean(k.trim()));
    }
  } catch {
    parsedKeywords = [];
  }

  return {
    id: row.id,
    question: row.question,
    answer: row.answer,
    keywords: parsedKeywords,
    category: normalizeCategory(row.category),
    websiteLink: row.website_link && row.website_link.trim() ? row.website_link.trim() : null,
    websiteLinkLabel:
      row.website_link_label && row.website_link_label.trim()
        ? row.website_link_label.trim()
        : null,
    published: row.published === 1,
    displayOrder: row.display_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listPublicFaqEntries(): FaqKnowledgeEntryRow[] {
  const rows = db
    .prepare(
      `SELECT id, question, answer, keywords, category, website_link, website_link_label,
              published, display_order, created_at, updated_at
       FROM faq_entries
       WHERE published = 1
       ORDER BY display_order ASC, created_at ASC`
    )
    .all() as unknown as RawDbFaqRow[];

  return rows.map(mapFaqRow);
}

export function listAllFaqEntries(): FaqKnowledgeEntryRow[] {
  const rows = db
    .prepare(
      `SELECT id, question, answer, keywords, category, website_link, website_link_label,
              published, display_order, created_at, updated_at
       FROM faq_entries
       ORDER BY display_order ASC, created_at ASC`
    )
    .all() as unknown as RawDbFaqRow[];

  return rows.map(mapFaqRow);
}

export interface CreateFaqInput {
  question: string;
  answer: string;
  keywords?: string[] | string;
  category?: FAQCategory;
  websiteLink?: string | null;
  websiteLinkLabel?: string | null;
  published?: boolean;
}

export function createFaqEntry(input: CreateFaqInput): FaqKnowledgeEntryRow {
  const question = (input.question ?? '').trim().slice(0, 240);
  const answer = (input.answer ?? '').trim().slice(0, 2000);
  if (question.length < 3) {
    throw new Error('Question must be at least 3 characters.');
  }
  if (answer.length < 5) {
    throw new Error('Answer must be at least 5 characters.');
  }

  const keywords = normalizeKeywords(input.keywords);
  const category = normalizeCategory(input.category);
  const websiteLink = sanitizeOptionalLink(input.websiteLink);
  const websiteLinkLabel =
    websiteLink && (input.websiteLinkLabel ?? '').trim()
      ? (input.websiteLinkLabel ?? '').trim().slice(0, 80)
      : websiteLink
        ? 'Open Website Page'
        : null;
  const published = input.published !== undefined ? Boolean(input.published) : true;

  const maxRow = db
    .prepare('SELECT COALESCE(MAX(display_order), 0) as max_order FROM faq_entries')
    .get() as { max_order: number };

  const id = `faq_${crypto.randomUUID().slice(0, 12)}`;
  const nowIso = new Date().toISOString();

  db.prepare(
    `INSERT INTO faq_entries
     (id, question, answer, keywords, category, website_link, website_link_label, published, display_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    question,
    answer,
    JSON.stringify(keywords),
    category,
    websiteLink,
    websiteLinkLabel,
    published ? 1 : 0,
    maxRow.max_order + 1,
    nowIso,
    nowIso
  );

  const created = listAllFaqEntries().find((f) => f.id === id);
  if (!created) {
    throw new Error('Failed to create FAQ entry.');
  }
  return created;
}

export interface UpdateFaqInput {
  question?: string;
  answer?: string;
  keywords?: string[] | string;
  category?: FAQCategory;
  websiteLink?: string | null;
  websiteLinkLabel?: string | null;
  published?: boolean;
}

export function updateFaqEntry(id: string, input: UpdateFaqInput): FaqKnowledgeEntryRow {
  const existing = db
    .prepare('SELECT * FROM faq_entries WHERE id = ?')
    .get(id) as unknown as RawDbFaqRow | undefined;

  if (!existing) {
    throw new Error('FAQ entry not found.');
  }

  const question =
    input.question !== undefined ? input.question.trim().slice(0, 240) : existing.question;
  const answer =
    input.answer !== undefined ? input.answer.trim().slice(0, 2000) : existing.answer;

  if (question.length < 3) {
    throw new Error('Question must be at least 3 characters.');
  }
  if (answer.length < 5) {
    throw new Error('Answer must be at least 5 characters.');
  }

  const existingMapped = mapFaqRow(existing);
  const keywords =
    input.keywords !== undefined ? normalizeKeywords(input.keywords) : existingMapped.keywords;
  const category =
    input.category !== undefined ? normalizeCategory(input.category) : existingMapped.category;
  const websiteLink =
    input.websiteLink !== undefined
      ? sanitizeOptionalLink(input.websiteLink)
      : existingMapped.websiteLink;
  const websiteLinkLabel = websiteLink
    ? input.websiteLinkLabel !== undefined
      ? (input.websiteLinkLabel ?? '').trim().slice(0, 80) || 'Open Website Page'
      : existingMapped.websiteLinkLabel || 'Open Website Page'
    : null;
  const published =
    input.published !== undefined ? Boolean(input.published) : existingMapped.published;

  const nowIso = new Date().toISOString();

  db.prepare(
    `UPDATE faq_entries
     SET question = ?, answer = ?, keywords = ?, category = ?,
         website_link = ?, website_link_label = ?, published = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    question,
    answer,
    JSON.stringify(keywords),
    category,
    websiteLink,
    websiteLinkLabel,
    published ? 1 : 0,
    nowIso,
    id
  );

  const updated = listAllFaqEntries().find((f) => f.id === id);
  if (!updated) {
    throw new Error('Failed to load updated FAQ entry.');
  }
  return updated;
}

export function deleteFaqEntry(id: string): void {
  const existing = db
    .prepare('SELECT id FROM faq_entries WHERE id = ?')
    .get(id) as { id: string } | undefined;

  if (!existing) {
    throw new Error('FAQ entry not found.');
  }

  db.prepare('DELETE FROM faq_entries WHERE id = ?').run(id);
}
