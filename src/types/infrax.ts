export type CompetitionScope = 'Intra-School' | 'Inter-School' | 'Intra-School & Inter-School';

export type ParticipationType = 'Individual' | 'Team';

export type CompetitionStatus = 'Coming Soon' | 'Open' | 'Closed';

export type RegistrationProvider = 'InfraX Portal' | 'Tally' | 'Google Forms' | 'External';

export type CompetitionFilter = 'All' | 'Intra-School' | 'Inter-School';

export type CompetitionCode = 'GD' | 'SF' | 'PD' | 'WD' | 'IQ' | 'DB' | 'VE';

export type RegistrationCategory = 'Intra-School' | 'Inter-School';

export type PortalRegistrationStatus =
  | 'Pending Verification'
  | 'Verified'
  | 'Rejected'
  | 'Cancelled';

export type EmailDeliveryState = 'Sent' | 'Failed' | 'Not Configured';

export const SHORT_FILM_PRODUCTION_ROLES = [
  'Director',
  'Actor / Actress',
  'Scriptwriter',
  'Cinematographer / Camera Operator',
  'Video Editor',
  'Producer',
  'Sound Designer',
  'Assistant Director',
  'Production Coordinator',
  'Other',
] as const;

export type ShortFilmProductionRole = (typeof SHORT_FILM_PRODUCTION_ROLES)[number];

export interface SchoolRecord {
  id: string;
  name: string;
  normalizedName: string;
  isActive: boolean;
  isHostSchool: boolean;
  displayOrder: number;
  logoUrl?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  updatedBy?: string;
}

export interface RegistrationMember {
  name: string;
  grade: number;
  roles: string[];
}

export interface TeacherInChargeInfo {
  name: string;
  phone: string;
  email: string;
}

export interface PortalRegistrationRecord {
  id: string;
  registrationCode: string;
  competitionId: string;
  competitionSlug: string;
  competitionTitle: string;
  competitionCode: CompetitionCode;
  registrationCategory: RegistrationCategory;
  participationType: ParticipationType;
  schoolId: string;
  schoolName: string;
  participantName: string;
  participantEmail: string;
  participantGrade: number;
  participantPhone: string;
  teamName: string;
  teamMembers: RegistrationMember[];
  teacherInCharge: TeacherInChargeInfo;
  status: PortalRegistrationStatus;
  ownerUid?: string;
  emailLockId?: string;
  schoolLockId?: string;
  reviewedBy?: string;
  reviewedAt?: unknown;
  reviewNotes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EmailDeliveryStatusRecord {
  registrationId: string;
  status: EmailDeliveryState;
  provider: 'resend' | 'smtp' | 'none';
  errorSummary: string;
  attempts: number;
  lastAttemptAt?: unknown;
}

export interface CompetitionDetailField {
  label: string;
  value: string;
}

export interface Competition {
  id: string;
  slug: string;
  index: string;
  title: string;
  category: CompetitionScope;
  participationType: ParticipationType;
  status?: CompetitionStatus;
  eligibleGrades?: string;
  teamSize?: string;
  schoolLimit?: string;
  maxDuration?: string;
  shortDescription: string;
  fullDescription: string;
  registrationProvider?: RegistrationProvider;
  registrationFormUrl: string | null;
  guidelinesDocId?: string | null;
  guidelinesPdfUrl: string | null;
  registrationOpen: boolean;
  rules: string[];
  evaluationNotes: string[];
  submissionNotice: string;
  deadlineNotice: string;
  theme?: string;
  competitionDates?: string;
  submissionDeadline?: string;
  softwareRequirements?: string;
  awards?: string;
  submissionMethod?: string;
  eligibilityNote?: string;
  detailFields: CompetitionDetailField[];
}

export interface TimelineMilestone {
  id: string;
  step: string;
  title: string;
  date: string | null;
  phase: string;
  description: string;
  actionLabel?: string;
  actionPath?: string;
}

export type RoadmapCategory =
  | 'Announcement'
  | 'Registration'
  | 'Competition Preparation'
  | 'Submissions'
  | 'Public Voting'
  | 'Main Event';

export type RoadmapStatus = 'Upcoming' | 'Active' | 'Completed' | 'Postponed';

export interface RoadmapMilestone {
  id: string;
  step: string;
  title: string;
  description: string;
  date: string | null;
  time: string | null;
  isTba: boolean;
  category: RoadmapCategory;
  status: RoadmapStatus;
  isMainEvent: boolean;
  actionLabel: string | null;
  actionPath: string | null;
  displayOrder: number;
  published: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FilmSubmission {
  id: string;
  slotNumber: string;
  isConfirmed: boolean;
  title: string;
  schoolName: string;
  thumbnailUrl: string | null;
  videoUrl: string | null;
  tallyOptionValue: string;
  description: string;
}

export interface FAQItem {
  id: string;
  question: string;
  answer: string;
}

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

export interface FaqKnowledgeEntry {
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

export interface ContactLink {
  label: string;
  value: string | null;
  href: string | null;
}

export interface SocialLink {
  platform: string;
  handle: string | null;
  url: string | null;
}

export interface SiteContentData {
  eventDate: string | null;
  eventDateDisplay: string;
  venue: string;
  announcement: string;
  registrationDeadlineText: string;
  sponsorInfo: string;
  contactEmail: string | null;
  contactPhone: string | null;
  shortFilmVotingFormUrl: string | null;
  shortFilmVotingDeadline: string | null;
  timelineMilestones: TimelineMilestone[];
}

export interface DocumentRecord {
  id: string;
  title: string;
  description: string;
  scope: 'competition' | 'general';
  competitionId: string;
  fileName: string;
  fileSize: number;
  mimeType: 'application/pdf';
  chunkCount: number;
}

export interface AiChatLink {
  label: string;
  url: string;
  docId?: string;
}

export interface AiChatHistoryItem {
  role: 'user' | 'model';
  text: string;
}

export interface PublicChatbotConfig {
  enabled: boolean;
  welcomeMessage: string;
  suggestedQuestions: string[];
  maxMessageLength: number;
  aiConfigured: boolean;
}

export interface AdminChatbotSettings {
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

export interface AdminChatbotStatusPayload {
  settings: AdminChatbotSettings;
  status: {
    model: string;
    aiConfigured: boolean;
  };
}

export interface CommitteeMember {
  id: string;
  name: string;
  designation: string;
  whatsappNumber: string;
  show: boolean;
  displayOrder: number;
  updatedAt: string;
}

export interface ContactSettings {
  pageHeading: string;
  introDescription: string;
  contactSectionHeading: string;
  institutionName: string;
  institutionDescription: string;
  institutionLocation: string;
  emailAddress: string;
  instagramUrl: string;
  facebookUrl: string;
  whatsappUrl: string;
  youtubeUrl: string;
  ticName: string;
  ticDesignation: string;
  ticEmail: string;
  showEmail: boolean;
  showInstagram: boolean;
  showFacebook: boolean;
  showWhatsapp: boolean;
  showYoutube: boolean;
  showTic: boolean;
  committeeMembers: CommitteeMember[];
  updatedAt: string;
}

export type SponsorStatus = 'published' | 'draft';
export type SponsorLogoSurface = 'dark' | 'light';

export interface SponsorSettings {
  sectionEnabled: boolean;
  sectionKicker: string;
  sectionTitle: string;
  sectionSubtitle: string;
}

export interface SponsorRecord {
  id: string;
  name: string;
  category: string;
  tier: 'main' | 'partner';
  isMainSponsor: boolean;
  logoType: 'symbol' | 'image';
  logoSymbol: string;
  logoUrl: string;
  logoSurface: SponsorLogoSurface;
  websiteUrl: string;
  description: string;
  displayOrder: number;
  show: boolean;
  status: SponsorStatus;
  updatedAt: string;
}

export interface PublicSponsorsPayload {
  enabled: boolean;
  kicker: string;
  title: string;
  subtitle: string;
  mainSponsor: SponsorRecord | null;
  partners: SponsorRecord[];
}

export type FrameforwardVisibility = 'published' | 'hidden';
export type FrameforwardSubmissionOpenState = 'open' | 'closed';
export type FrameforwardSubmissionStatus =
  | 'Received'
  | 'Under Review'
  | 'Shortlisted'
  | 'Selected'
  | 'Not Selected';
export type FrameforwardWorkshopStatus =
  | 'Upcoming'
  | 'Ongoing'
  | 'Completed'
  | 'Archived';
export type FrameforwardAssignmentStatus =
  | 'Assigned'
  | 'Confirmed'
  | 'Waitlisted'
  | 'Removed';
export type FrameforwardAttendanceStatus =
  | 'Pending'
  | 'Present'
  | 'Absent'
  | 'Excused';

export interface FrameforwardConfig {
  projectName: string;
  tagline: string;
  description: string;
  coverImageUrl: string;
  introText: string;
  instructions: string;
  contactDetails: string;
  submissionOpenDate: string;
  submissionDeadline: string;
  firstWorkshopDate: string;
  workshopSummary: string;
  maxPhotographs: number;
  eligibleGrades: string;
  visibility: FrameforwardVisibility;
  submissionStatus: FrameforwardSubmissionOpenState;
  updatedAt?: unknown;
  updatedBy?: string;
}

export interface FrameforwardSubmission {
  id: string;
  referenceCode: string;
  fullName: string;
  grade: number;
  schoolName: string;
  contactNumber: string;
  email: string;
  driveFolderUrl: string;
  photoDescription: string;
  confirmedOriginal: boolean;
  confirmedPermission: boolean;
  status: FrameforwardSubmissionStatus;
  reviewerNotes?: string;
  reviewedBy?: string;
  reviewedAt?: unknown;
  submittedAt?: unknown;
  updatedAt?: unknown;
}

export interface FrameforwardWorkshop {
  id: string;
  title: string;
  description: string;
  workshopDate: string;
  startTime: string;
  endTime: string;
  venue: string;
  imageUrl: string;
  instructor: string;
  capacity: number;
  status: FrameforwardWorkshopStatus;
  additionalInstructions: string;
  displayOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
  updatedBy?: string;
}

export interface FrameforwardParticipation {
  id: string;
  workshopId: string;
  submissionId: string;
  referenceCode: string;
  studentName: string;
  grade: number;
  contactNumber: string;
  email: string;
  assignmentStatus: FrameforwardAssignmentStatus;
  attendanceStatus: FrameforwardAttendanceStatus;
  notes: string;
  assignedAt?: unknown;
  updatedAt?: unknown;
  updatedBy?: string;
}

