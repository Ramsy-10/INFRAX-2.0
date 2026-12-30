import type { Competition, DocumentRecord, FrameforwardConfig } from '../types/infrax';

export type BrandedCompetitionScope = 'Inter-School' | 'Intra-School';

export interface BrandedCompetitionCategory {
  id: string;
  name: string;
  description?: string;
}

export interface BrandedCompetitionRecord {
  /** Independent unique record ID (separate for Inter-School and Intra-School) */
  id: string;
  /** Linked backend competition ID in MySQL / RegistrationPage */
  linkedCompetitionId: string;
  /** Independent scope */
  scope: BrandedCompetitionScope;
  /** Editable branded identity name (placeholder until final branding confirmed) */
  brandName: string;
  /** Official competition title */
  officialTitle: string;
  /** Optional uploaded logo image URL (renders typographic placeholder when null) */
  logoUrl: string | null;
  /** Clean short monogram for typographic emblem placeholder */
  monogram: string;
  /** Concise card description */
  shortDescription: string;
  /** Extended description displayed inside Learn More modal */
  fullDescription: string;
  /** Single or multiple editable competition categories */
  categories: BrandedCompetitionCategory[];
  /** Participation format summary */
  participationFormat: string;
  /** Grade & school eligibility */
  eligibility: string;
  /** Key rules */
  rules: string[];
  /** Submission instructions */
  submissionInstructions: string;
  /** Deadline notice (no invented dates) */
  deadline: string;
  /** Optional linked guidelines document ID from PHP/MySQL documents */
  guidelinesDocId: string | null;
  /** Optional direct guidelines PDF URL */
  guidelinesPdfUrl: string | null;
  /** Whether registration is available */
  registrationAvailable: boolean;
  /** Visibility control for future Admin Panel integration */
  visible: boolean;
  /** Restrained dark ambient surface tint for 3D card depth */
  accentTone: 'slate' | 'navy' | 'olive' | 'charcoal' | 'teal' | 'plum' | 'amber' | 'forest';
  /** Subtle accent highlight hex for edge glint & typographic emblem */
  accentHex: string;
  /** Display order within scope */
  displayOrder: number;
}

export interface WorkshopRecord {
  id: string;
  title: string;
  subtitle: string;
  shortDescription: string;
  fullDescription: string;
  format: string;
  eligibility: string;
  scheduleNotice: string;
  feeNotice: string;
  topics: string[];
  actionLabel: string;
  actionTo: string | null;
  secondaryLabel?: string;
  visible: boolean;
  accentHex: string;
  accentTone: 'navy' | 'olive';
  monogram: string;
  displayOrder?: number;
}

/**
 * Independent competition brand records.
 * Inter-School (4 records) and Intra-School (4 records) are strictly separated
 * so each can have its own logo, brand name, rules, categories, and PDF later
 * without destructive database schema changes.
 */
export const INITIAL_BRANDED_COMPETITIONS: BrandedCompetitionRecord[] = [
  // =========================================================================
  // INTER-SCHOOL COMPETITIONS (4 INDEPENDENT RECORDS)
  // =========================================================================
  {
    id: 'inter-graphic-design',
    linkedCompetitionId: 'graphic-design',
    scope: 'Inter-School',
    brandName: 'PixelCraft',
    officialTitle: 'Graphic Design',
    logoUrl: null,
    monogram: 'PC',
    shortDescription:
      'Inter-school individual design challenge testing visual hierarchy, composition, and digital craft.',
    fullDescription:
      'An inter-school digital graphic design competition inviting creative students from invited schools across Sri Lanka to craft original visual communication pieces based on the official InfraX brief.',
    categories: [
      {
        id: 'inter-gd-open',
        name: 'Individual Digital Design',
        description: 'Open inter-school category for Grades 9–13 students.',
      },
    ],
    participationFormat: 'Individual (1 student)',
    eligibility: 'Invited school students · Grades 9–13',
    rules: [
      'Open exclusively to individual participants in Grades 9–13 from invited schools.',
      'All entries must be original student artwork created in response to the official brief.',
      'Technical specifications, canvas dimensions, and software guidelines will be published in the official guidelines PDF.',
    ],
    submissionInstructions:
      'Official submission workflow and design brief release instructions will be published in the downloadable guidelines PDF.',
    deadline: 'To Be Announced',
    guidelinesDocId: null,
    guidelinesPdfUrl: null,
    registrationAvailable: true,
    visible: true,
    accentTone: 'navy',
    accentHex: '#60A5FA',
    displayOrder: 1,
  },
  {
    id: 'inter-short-film',
    linkedCompetitionId: 'short-film',
    scope: 'Inter-School',
    brandName: 'FrameShift',
    officialTitle: 'Short Film',
    logoUrl: null,
    monogram: 'FS',
    shortDescription:
      'Inter-school filmmaking competition built around concise storytelling, cinematography, and editing within two minutes.',
    fullDescription:
      'A collaborative inter-school filmmaking challenge where school teams plan, shoot, and edit an original short film within a strict two-minute runtime. Evaluated by an independent judging panel alongside a separate People’s Choice public vote.',
    categories: [
      {
        id: 'inter-sf-main',
        name: 'Short Film Production',
        description: 'Maximum 2 minutes · One team per participating school.',
      },
      {
        id: 'inter-sf-peoples-choice',
        name: "People's Choice Award",
        description: 'Separate public award decided via verified online voting.',
      },
    ],
    participationFormat: 'Team (1–10 members · 1 team per school)',
    eligibility: 'Invited school teams · Assigned production roles',
    rules: [
      'Inter-school team competition with 1–10 members per team and assigned production roles.',
      'Strictly limited to one team per participating school.',
      'Maximum film runtime is 2 minutes.',
      'Every registered participant receives an official certificate of participation.',
      'Judges’ Award winners are evaluated independently from the People’s Choice public vote.',
    ],
    submissionInstructions:
      'Film export specifications, resolution requirements, and submission upload instructions will be detailed in the official Short Film guidelines PDF.',
    deadline: 'To Be Announced',
    guidelinesDocId: null,
    guidelinesPdfUrl: null,
    registrationAvailable: true,
    visible: true,
    accentTone: 'plum',
    accentHex: '#C084FC',
    displayOrder: 2,
  },
  {
    id: 'inter-ict-quiz',
    linkedCompetitionId: 'ict-quiz',
    scope: 'Inter-School',
    brandName: 'CoreLogic',
    officialTitle: 'ICT Quiz',
    logoUrl: null,
    monogram: 'CL',
    shortDescription:
      'Fast-paced inter-school team quiz challenging computing fundamentals, logic, and problem-solving speed.',
    fullDescription:
      'An inter-school knowledge showdown bringing five-member squads together across computing theory, networking, algorithms, emerging technologies, and rapid logical reasoning.',
    categories: [
      {
        id: 'inter-quiz-squad',
        name: 'Main Team Championship',
        description: 'Exactly 5 students per team · One team per school.',
      },
    ],
    participationFormat: 'Team (Exactly 5 students · 1 team per school)',
    eligibility: 'Invited school teams with teacher-in-charge',
    rules: [
      'Inter-school team competition requiring exactly 5 students per squad.',
      'Strictly limited to one team per participating school.',
      'Requires school details, teacher-in-charge details, team leader, and all five member profiles during registration.',
    ],
    submissionInstructions:
      'Round formats, scoring rubrics, and syllabus scope will be released in the official ICT Quiz guidelines PDF.',
    deadline: 'To Be Announced',
    guidelinesDocId: null,
    guidelinesPdfUrl: null,
    registrationAvailable: true,
    visible: true,
    accentTone: 'olive',
    accentHex: '#AEDD00',
    displayOrder: 3,
  },
  {
    id: 'inter-debate',
    linkedCompetitionId: 'debate',
    scope: 'Inter-School',
    brandName: 'ClauseX',
    officialTitle: 'Debate',
    logoUrl: null,
    monogram: 'CX',
    shortDescription:
      'Structured inter-school debate testing critical reasoning, technology ethics, and persuasive stage delivery.',
    fullDescription:
      'An inter-school parliamentary-style debate where five-member teams dissect modern technology and society topics with structured argument, rebuttal, and composed stage presence.',
    categories: [
      {
        id: 'inter-debate-team',
        name: 'Inter-School Debate',
        description: 'Exactly 5 students per team · One team per school.',
      },
    ],
    participationFormat: 'Team (Exactly 5 students · 1 team per school)',
    eligibility: 'Invited school teams with teacher-in-charge',
    rules: [
      'Inter-school team competition requiring exactly 5 students per team.',
      'Strictly limited to one team per participating school.',
      'Team registration requires school details, teacher-in-charge details, team leader, and all five member profiles.',
    ],
    submissionInstructions:
      'Debate motions, round structure, and judging criteria will be shared via the official guidelines PDF once published.',
    deadline: 'To Be Announced',
    guidelinesDocId: null,
    guidelinesPdfUrl: null,
    registrationAvailable: true,
    visible: true,
    accentTone: 'teal',
    accentHex: '#2DD4BF',
    displayOrder: 4,
  },

  // =========================================================================
  // INTRA-SCHOOL COMPETITIONS (4 INDEPENDENT RECORDS)
  // =========================================================================
  {
    id: 'intra-graphic-design',
    linkedCompetitionId: 'graphic-design',
    scope: 'Intra-School',
    brandName: 'VectorLab',
    officialTitle: 'Graphic Design',
    logoUrl: null,
    monogram: 'VL',
    shortDescription:
      'Independent intra-school design track for Bandaranayaka Maha Vidyalaya students focused on visual storytelling.',
    fullDescription:
      'Dedicated strictly to students of Bandaranayaka Maha Vidyalaya – Kegalle, this intra-school graphic design edition gives emerging designers their own stage to demonstrate typography, layout balance, and creative execution.',
    categories: [
      {
        id: 'intra-gd-open',
        name: 'Individual Design Track',
        description: 'Exclusively for Bandaranayaka Maha Vidyalaya students (Grades 9–13).',
      },
    ],
    participationFormat: 'Individual (1 student)',
    eligibility: 'Bandaranayaka Maha Vidyalaya students · Grades 9–13',
    rules: [
      'Open exclusively to individual students of Bandaranayaka Maha Vidyalaya in Grades 9–13.',
      'Independent from the Inter-School Graphic Design competition.',
      'Detailed design brief and export requirements will be released in the guidelines PDF.',
    ],
    submissionInstructions:
      'Submission guidelines and creative brief instructions will be made available via the official downloadable PDF.',
    deadline: 'To Be Announced',
    guidelinesDocId: null,
    guidelinesPdfUrl: null,
    registrationAvailable: true,
    visible: true,
    accentTone: 'olive',
    accentHex: '#AEDD00',
    displayOrder: 1,
  },
  {
    id: 'intra-presentation-design',
    linkedCompetitionId: 'presentation-design',
    scope: 'Intra-School',
    brandName: 'SlideCraft',
    officialTitle: 'Presentation Design',
    logoUrl: null,
    monogram: 'SC',
    shortDescription:
      'Intra-school challenge combining clean slide architecture, data clarity, and persuasive presentation delivery.',
    fullDescription:
      'An individual Bandaranayaka Maha Vidyalaya competition evaluating how effectively students structure narratives, design clear visual decks, and present ideas with confidence.',
    categories: [
      {
        id: 'intra-pd-individual',
        name: 'Individual Slide Deck & Delivery',
        description: 'Open to host school students in Grades 8–13.',
      },
    ],
    participationFormat: 'Individual (1 student)',
    eligibility: 'Bandaranayaka Maha Vidyalaya students · Grades 8–13',
    rules: [
      'Open strictly to individual Bandaranayaka Maha Vidyalaya students in Grades 8–13.',
      'Topic briefs, slide limits, and presentation formats will be detailed in the official guidelines PDF.',
    ],
    submissionInstructions:
      'Upload and briefing requirements will be shared in the official Presentation Design guidelines PDF.',
    deadline: 'To Be Announced',
    guidelinesDocId: null,
    guidelinesPdfUrl: null,
    registrationAvailable: true,
    visible: true,
    accentTone: 'amber',
    accentHex: '#FBBF24',
    displayOrder: 2,
  },
  {
    id: 'intra-web-design',
    linkedCompetitionId: 'web-design',
    scope: 'Intra-School',
    brandName: 'GridForge',
    officialTitle: 'Web Design',
    logoUrl: null,
    monogram: 'GF',
    shortDescription:
      'Intra-school web challenge testing responsive layout architecture, interface craft, and front-end execution.',
    fullDescription:
      'Students of Bandaranayaka Maha Vidyalaya design and build a responsive, functional website aligned with the official InfraX brief—balancing visual polish with clean code structure.',
    categories: [
      {
        id: 'intra-wd-individual',
        name: 'Responsive Web Interface',
        description: 'Open to host school students in Grades 8–13.',
      },
    ],
    participationFormat: 'Individual (1 student)',
    eligibility: 'Bandaranayaka Maha Vidyalaya students · Grades 8–13',
    rules: [
      'Open strictly to individual Bandaranayaka Maha Vidyalaya students in Grades 8–13.',
      'Websites must align with the official brief and allowed technology rules published in the guidelines PDF.',
    ],
    submissionInstructions:
      'Project packaging and online submission instructions will be published in the official Web Design guidelines PDF.',
    deadline: 'To Be Announced',
    guidelinesDocId: null,
    guidelinesPdfUrl: null,
    registrationAvailable: true,
    visible: true,
    accentTone: 'navy',
    accentHex: '#38BDF8',
    displayOrder: 3,
  },
  {
    id: 'intra-video-editing',
    linkedCompetitionId: 'video-editing',
    scope: 'Intra-School',
    brandName: 'CutLine',
    officialTitle: 'Video Editing',
    logoUrl: null,
    monogram: 'CL',
    shortDescription:
      'Intra-school multimedia editing competition transforming raw footage into sharp visual storytelling and rhythm.',
    fullDescription:
      'Focused on pacing, color, audio-visual synchronization, and creative post-production, CutLine invites Bandaranayaka Maha Vidyalaya students to shape compelling stories using any editing software.',
    categories: [
      {
        id: 'intra-ve-individual',
        name: 'Creative Post-Production',
        description: 'Any video editing software · Grades 8–13.',
      },
    ],
    participationFormat: 'Individual (1 student)',
    eligibility: 'Bandaranayaka Maha Vidyalaya students · Grades 8–13',
    rules: [
      'Open exclusively to individual students of Bandaranayaka Maha Vidyalaya – Kegalle in Grades 8–13.',
      'Participants may use any video editing software of their choice.',
      'Theme, final runtime, and export specifications will be announced in the official guidelines PDF.',
      'Awards for 1st, 2nd, and 3rd Place plus participation certificates for all eligible entrants.',
    ],
    submissionInstructions:
      'Online submission through the InfraX platform. Final upload instructions will be announced soon.',
    deadline: 'To Be Announced',
    guidelinesDocId: null,
    guidelinesPdfUrl: null,
    registrationAvailable: true,
    visible: true,
    accentTone: 'forest',
    accentHex: '#4ADE80',
    displayOrder: 4,
  },
];

/**
 * Merges independent branded competition records with live backend status
 * and PDF guideline links loaded from the PHP/MySQL API.
 */
export function resolveBrandedCompetitions(
  scope: BrandedCompetitionScope,
  backendCompetitions: Competition[],
  documents: DocumentRecord[]
): BrandedCompetitionRecord[] {
  return INITIAL_BRANDED_COMPETITIONS.filter((rec) => rec.scope === scope && rec.visible)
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
        guidelinesPdfUrl: rec.guidelinesPdfUrl || backend.guidelinesPdfUrl || null,
        deadline: backend.submissionDeadline || backend.deadlineNotice || rec.deadline,
        registrationAvailable:
          rec.registrationAvailable && backend.status !== 'Closed',
      };
    });
}

/**
 * Builds official Workshops list (strictly 2 workshops, zero invented dates or fees).
 */
export function buildWorkshops(frameforwardConfig: FrameforwardConfig): WorkshopRecord[] {
  const ffPublished = frameforwardConfig.visibility === 'published';
  const photographySubtitle =
    frameforwardConfig.projectName?.trim() &&
    frameforwardConfig.projectName.trim().toLowerCase() !== 'photography workshop'
      ? frameforwardConfig.projectName.trim()
      : frameforwardConfig.tagline?.trim() || 'Visual Storytelling & Camera Craft';

  return [
    {
      id: 'photography-workshop',
      title: 'Photography Workshop',
      subtitle: photographySubtitle,
      shortDescription:
        frameforwardConfig.workshopSummary?.trim() ||
        'Master visual storytelling, composition, and natural lighting through hands-on camera craft.',
      fullDescription:
        frameforwardConfig.description?.trim() ||
        'An InfraX 2027 learning session dedicated to practical photography—covering framing, natural light control, visual narrative, and post-capture workflow. Official session details will be announced by the organizing committee.',
      format: 'Hands-on Workshop Session',
      eligibility: frameforwardConfig.eligibleGrades?.trim() || 'Details to be announced',
      scheduleNotice:
        frameforwardConfig.firstWorkshopDate?.trim() || 'Date & schedule to be announced',
      feeNotice: 'Fee & registration details to be announced',
      topics: [
        'Composition & visual framing fundamentals',
        'Lighting, exposure, and camera control',
        'Visual storytelling for short films and digital media',
        'Guided creative feedback session',
      ],
      actionLabel: ffPublished ? 'Register' : 'Learn More',
      actionTo: ffPublished ? '/frameforward' : null,
      secondaryLabel: ffPublished ? 'Learn More' : undefined,
      visible: true,
      accentHex: '#AEDD00',
      accentTone: 'olive',
      monogram: 'PH',
    },
    {
      id: 'web-design-workshop',
      title: 'Web Design Workshop',
      subtitle: 'Modern Interface Layout & Responsive Craft',
      shortDescription:
        'Design clean, responsive websites and structured interfaces through guided front-end practice.',
      fullDescription:
        'An InfraX 2027 workshop introducing students to modern web design principles. Session syllabus, venue, and schedule details will be finalized and announced by the organizing committee.',
      format: 'Interactive Technical Workshop',
      eligibility: 'Details to be announced',
      scheduleNotice: 'Date & schedule to be announced',
      feeNotice: 'Fee & registration details to be announced',
      topics: [
        'Visual hierarchy, typography, and spacing systems',
        'Responsive grid layouts for mobile and desktop',
        'Accessibility and clarity in modern interfaces',
        'Preparing projects for live deployment',
      ],
      actionLabel: 'Learn More',
      actionTo: null,
      visible: true,
      accentHex: '#AEDD00',
      accentTone: 'navy',
      monogram: 'WD',
    },
  ];
}
