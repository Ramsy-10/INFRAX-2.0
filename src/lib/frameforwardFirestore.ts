import { auth } from './firebase';
import type {
  FrameforwardAssignmentStatus,
  FrameforwardAttendanceStatus,
  FrameforwardConfig,
  FrameforwardParticipation,
  FrameforwardSubmission,
  FrameforwardSubmissionStatus,
  FrameforwardWorkshop,
} from '../types/infrax';

export type {
  FrameforwardAssignmentStatus,
  FrameforwardAttendanceStatus,
  FrameforwardConfig,
  FrameforwardParticipation,
  FrameforwardSubmission,
  FrameforwardSubmissionStatus,
  FrameforwardWorkshop,
};

export interface FrameforwardSubmissionResult {
  submission: FrameforwardSubmission;
  confirmationEmailSent: boolean;
}

export interface FrameforwardCounterStatus {
  totalSubmissions?: number;
  nextReferenceCode: string;
  lastSequence?: number;
  lastReferenceCode?: string | null;
  updatedSubmissions?: number;
  updatedParticipations?: number;
  deletedSubmissions?: number;
  deletedParticipations?: number;
}

export const DEFAULT_FRAMEFORWARD_CONFIG: FrameforwardConfig = {
  projectName: 'FRAMEFORWARD 2027',
  tagline: 'National Photography Workshop & Capture Exhibition',
  description: 'Submit your creative photography captures for the Frameforward exhibition.',
  coverImageUrl: '',
  introText: '',
  instructions: '',
  contactDetails: '',
  submissionOpenDate: '2027-01-01',
  submissionDeadline: '2027-02-15',
  firstWorkshopDate: '2027-02-22',
  workshopSummary: '',
  maxPhotographs: 5,
  eligibleGrades: 'Grades 8–13',
  visibility: 'published',
  submissionStatus: 'open',
};

export const DEFAULT_WORKSHOP_01: FrameforwardWorkshop = {
  id: 'ws-1',
  title: 'Capture the Moment — Photography Masterclass',
  description:
    'Learn advanced composition, lighting, and visual storytelling techniques from experienced photographers.',
  workshopDate: '2027-02-22',
  startTime: '09:00',
  endTime: '13:00',
  venue: 'Bandaranayaka Maha Vidyalaya Main Hall',
  imageUrl: '',
  instructor: 'Guest Master Photographer',
  capacity: 100,
  status: 'Upcoming',
  additionalInstructions: 'Bring your camera or smartphone.',
  displayOrder: 1,
};

export const FRAMEFORWARD_HOST_SCHOOL = 'Bandaranayaka Maha Vidyalaya — Kegalle';
export const FRAMEFORWARD_WORKSHOP_IMAGE_DEFAULT = '';
export const FRAMEFORWARD_COVER_IMAGE_DEFAULT = '';
export const GRADE_OPTIONS = ['Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12', 'Grade 13'];

function emitSiteDataRefresh(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('infrax-site-data-updated'));
  }
}

async function getAdminAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Administrator authentication required.');
  }
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
}

async function parseApiJson<T>(res: Response, fallbackError: string): Promise<T> {
  const data = (await res.json().catch(() => null)) as ({ error?: string } & T) | null;
  if (!res.ok || !data) {
    throw new Error(data?.error || `${fallbackError} (${res.status}).`);
  }
  return data;
}

export function normalizeConfigSnapshot(data: Record<string, unknown>): FrameforwardConfig {
  return {
    projectName:
      typeof data.projectName === 'string' && data.projectName.trim()
        ? data.projectName
        : DEFAULT_FRAMEFORWARD_CONFIG.projectName,
    tagline:
      typeof data.tagline === 'string' ? data.tagline : DEFAULT_FRAMEFORWARD_CONFIG.tagline,
    description:
      typeof data.description === 'string'
        ? data.description
        : DEFAULT_FRAMEFORWARD_CONFIG.description,
    coverImageUrl: typeof data.coverImageUrl === 'string' ? data.coverImageUrl : '',
    introText: typeof data.introText === 'string' ? data.introText : '',
    instructions: typeof data.instructions === 'string' ? data.instructions : '',
    contactDetails: typeof data.contactDetails === 'string' ? data.contactDetails : '',
    submissionOpenDate:
      typeof data.submissionOpenDate === 'string' ? data.submissionOpenDate : '',
    submissionDeadline:
      typeof data.submissionDeadline === 'string' ? data.submissionDeadline : '',
    firstWorkshopDate:
      typeof data.firstWorkshopDate === 'string' ? data.firstWorkshopDate : '',
    workshopSummary: typeof data.workshopSummary === 'string' ? data.workshopSummary : '',
    maxPhotographs:
      typeof data.maxPhotographs === 'number' && Number.isFinite(data.maxPhotographs)
        ? data.maxPhotographs
        : DEFAULT_FRAMEFORWARD_CONFIG.maxPhotographs,
    eligibleGrades:
      typeof data.eligibleGrades === 'string' && data.eligibleGrades.trim()
        ? data.eligibleGrades
        : DEFAULT_FRAMEFORWARD_CONFIG.eligibleGrades,
    visibility: data.visibility === 'hidden' ? 'hidden' : 'published',
    submissionStatus: data.submissionStatus === 'closed' ? 'closed' : 'open',
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : '',
    updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : '',
  };
}

function mapSubmissionFromApi(raw: Record<string, unknown>): FrameforwardSubmission {
  const gradeVal =
    typeof raw.grade === 'number'
      ? raw.grade
      : parseInt(String(raw.grade ?? '10').replace(/\D+/g, ''), 10) || 10;

  return {
    id: String(raw.id ?? ''),
    referenceCode: String(raw.referenceCode ?? raw.id ?? ''),
    fullName: String(raw.fullName ?? raw.participantName ?? ''),
    grade: gradeVal,
    schoolName: String(raw.schoolName ?? ''),
    contactNumber: String(raw.contactNumber ?? ''),
    email: String(raw.email ?? raw.participantEmail ?? ''),
    driveFolderUrl: String(raw.driveFolderUrl ?? raw.imageUrl ?? ''),
    photoDescription: String(raw.photoDescription ?? raw.description ?? ''),
    confirmedOriginal: raw.confirmedOriginal !== false,
    confirmedPermission: raw.confirmedPermission !== false,
    status: (raw.status as FrameforwardSubmissionStatus) || 'Received',
    reviewerNotes: typeof raw.reviewerNotes === 'string' ? raw.reviewerNotes : '',
    reviewedBy: typeof raw.reviewedBy === 'string' ? raw.reviewedBy : '',
    reviewedAt: raw.reviewedAt ?? '',
    submittedAt: raw.submittedAt ?? raw.createdAt ?? '',
    updatedAt: raw.updatedAt ?? raw.createdAt ?? '',
  };
}

function mapWorkshopFromApi(raw: Record<string, unknown>): FrameforwardWorkshop {
  return {
    id: String(raw.id ?? ''),
    title: String(raw.title ?? ''),
    description: String(raw.description ?? ''),
    workshopDate: String(raw.workshopDate ?? ''),
    startTime: String(raw.startTime ?? ''),
    endTime: String(raw.endTime ?? ''),
    venue: String(raw.venue ?? ''),
    imageUrl: String(raw.imageUrl ?? ''),
    instructor: String(raw.instructor ?? ''),
    capacity: Number(raw.capacity ?? 0) || 0,
    status: (raw.status as FrameforwardWorkshop['status']) || 'Upcoming',
    additionalInstructions: String(raw.additionalInstructions ?? ''),
    displayOrder: Number(raw.displayOrder ?? 1) || 1,
    createdAt: raw.createdAt ?? '',
    updatedAt: raw.updatedAt ?? '',
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : '',
  };
}

function mapParticipationFromApi(raw: Record<string, unknown>): FrameforwardParticipation {
  return {
    id: String(raw.id ?? ''),
    workshopId: String(raw.workshopId ?? ''),
    submissionId: String(raw.submissionId ?? ''),
    referenceCode: String(raw.referenceCode ?? ''),
    studentName: String(raw.studentName ?? ''),
    grade: Number(raw.grade ?? 10) || 10,
    contactNumber: String(raw.contactNumber ?? ''),
    email: String(raw.email ?? ''),
    assignmentStatus: (raw.assignmentStatus as FrameforwardAssignmentStatus) || 'Assigned',
    attendanceStatus: (raw.attendanceStatus as FrameforwardAttendanceStatus) || 'Pending',
    notes: String(raw.notes ?? ''),
    assignedAt: raw.assignedAt ?? '',
    updatedAt: raw.updatedAt ?? '',
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : '',
  };
}

export async function fetchFrameforwardConfig(): Promise<FrameforwardConfig> {
  try {
    const res = await fetch('/api/frameforward/config', { cache: 'no-store' });
    if (!res.ok) throw new Error();
    const data = await res.json();
    if (data?.config) {
      return normalizeConfigSnapshot(data.config as Record<string, unknown>);
    }
    return DEFAULT_FRAMEFORWARD_CONFIG;
  } catch {
    return DEFAULT_FRAMEFORWARD_CONFIG;
  }
}

export async function fetchPublishedSubmissions(): Promise<FrameforwardSubmission[]> {
  try {
    const res = await fetch('/api/frameforward/submissions', { cache: 'no-store' });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.submissions)
      ? (data.submissions as Record<string, unknown>[]).map(mapSubmissionFromApi)
      : [];
  } catch {
    return [];
  }
}

export async function fetchFrameforwardWorkshopsPublic(): Promise<FrameforwardWorkshop[]> {
  try {
    const res = await fetch('/api/frameforward/workshops', { cache: 'no-store' });
    if (!res.ok) return [DEFAULT_WORKSHOP_01];
    const data = await res.json();
    const list = Array.isArray(data.workshops)
      ? (data.workshops as Record<string, unknown>[]).map(mapWorkshopFromApi)
      : [];
    return list.length > 0 ? list : [DEFAULT_WORKSHOP_01];
  } catch {
    return [DEFAULT_WORKSHOP_01];
  }
}

export function isValidOptionalEmail(email: string): boolean {
  if (!email.trim()) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function isValidPhoneNumber(phone: string): boolean {
  const digits = phone.replace(/[^0-9]/g, '');
  return digits.length >= 9 && phone.trim().length <= 30;
}

export function validateGoogleDriveFolderUrl(
  url: string,
  _optionalConfig?: unknown
): { valid: boolean; error?: string; normalizedUrl: string } {
  const clean = (url || '').trim();
  if (!clean) {
    return { valid: false, error: 'Google Drive folder link is required.', normalizedUrl: '' };
  }
  try {
    const parsed = new URL(clean);
    if (parsed.protocol !== 'https:') {
      return {
        valid: false,
        error: 'Google Drive link must start with https://.',
        normalizedUrl: clean,
      };
    }
    const host = parsed.hostname.toLowerCase();
    if (!host.includes('drive.google.com') && !host.includes('docs.google.com')) {
      return {
        valid: false,
        error: 'Please enter a valid Google Drive URL (drive.google.com/...).',
        normalizedUrl: clean,
      };
    }
    return { valid: true, normalizedUrl: clean };
  } catch {
    return {
      valid: false,
      error: 'Please enter a valid Google Drive folder URL.',
      normalizedUrl: clean,
    };
  }
}

export async function submitFrameforwardEntry(
  params: {
    fullName: string;
    grade: number;
    schoolName?: string;
    contactNumber: string;
    email: string;
    driveFolderUrl: string;
    photoDescription: string;
    confirmedOriginal: boolean;
    confirmedPermission: boolean;
    imageFile?: File;
  },
  _projectName?: string
): Promise<FrameforwardSubmissionResult> {
  let base64 = '';
  let mime = 'image/jpeg';
  if (params.imageFile) {
    mime = params.imageFile.type || 'image/jpeg';
    base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = (e) => reject(e);
      reader.readAsDataURL(params.imageFile!);
    });
  }

  const effectiveSchoolName =
    (params.schoolName && params.schoolName.trim()) || FRAMEFORWARD_HOST_SCHOOL;

  const res = await fetch('/api/frameforward/submissions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: params.fullName.trim(),
      grade: params.grade,
      schoolName: effectiveSchoolName,
      contactNumber: params.contactNumber.trim(),
      email: params.email.trim(),
      driveFolderUrl: params.driveFolderUrl.trim(),
      photoDescription: params.photoDescription.trim(),
      confirmedOriginal: params.confirmedOriginal,
      confirmedPermission: params.confirmedPermission,
      mimeType: mime,
      dataBase64: base64 || undefined,
    }),
  });

  const data = await parseApiJson<{
    ok: boolean;
    submission: Record<string, unknown>;
    confirmationEmailSent?: boolean;
  }>(res, 'Unable to submit Frameforward entry');

  return {
    submission: mapSubmissionFromApi(data.submission),
    confirmationEmailSent: Boolean(data.confirmationEmailSent),
  };
}

export async function submitFrameforwardPhoto(params: {
  fullName: string;
  grade: number;
  schoolName?: string;
  contactNumber: string;
  email: string;
  driveFolderUrl: string;
  photoDescription: string;
  confirmedOriginal: boolean;
  confirmedPermission: boolean;
  imageFile?: File;
}): Promise<FrameforwardSubmission> {
  const result = await submitFrameforwardEntry(params);
  return result.submission;
}

export async function fetchFrameforwardSubmissionsAdmin(): Promise<FrameforwardSubmission[]> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/frameforward/submissions', {
    headers,
    cache: 'no-store',
  });
  const data = await parseApiJson<{ submissions: Record<string, unknown>[] }>(
    res,
    'Unable to load Frameforward submissions'
  );
  return Array.isArray(data.submissions) ? data.submissions.map(mapSubmissionFromApi) : [];
}

export const fetchAllSubmissionsForAdmin = fetchFrameforwardSubmissionsAdmin;

export async function updateSubmissionStatusAdmin(
  id: string,
  status: FrameforwardSubmissionStatus
): Promise<void> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch(`/api/admin/frameforward/submissions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ status }),
  });
  await parseApiJson(res, 'Unable to update submission status');
}

export const updateFrameforwardSubmissionStatusAdmin = updateSubmissionStatusAdmin;

export async function updateFrameforwardSubmissionReviewAdmin(params: {
  submission: FrameforwardSubmission;
  status: FrameforwardSubmissionStatus;
  reviewerNotes: string;
}): Promise<FrameforwardSubmission> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch(
    `/api/admin/frameforward/submissions/${encodeURIComponent(params.submission.id)}`,
    {
      method: 'PATCH',
      headers,
      body: JSON.stringify({
        status: params.status,
        reviewerNotes: params.reviewerNotes,
      }),
    }
  );
  const data = await parseApiJson<{ submission: Record<string, unknown> }>(
    res,
    'Unable to save submission review'
  );
  return mapSubmissionFromApi(data.submission);
}

export async function deleteFrameforwardSubmissionAdmin(id: string): Promise<void> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch(`/api/admin/frameforward/submissions/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers,
  });
  await parseApiJson(res, 'Unable to delete submission');
}

export const deleteSubmissionAdmin = deleteFrameforwardSubmissionAdmin;

export async function saveFrameforwardConfigAdmin(config: FrameforwardConfig): Promise<void> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/frameforward/config', {
    method: 'POST',
    headers,
    body: JSON.stringify(config),
  });
  await parseApiJson(res, 'Unable to save Frameforward settings');
  emitSiteDataRefresh();
}

export async function ensureFrameforwardSeededByAdmin(): Promise<void> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/frameforward/seed', {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  await parseApiJson(res, 'Unable to seed Frameforward defaults');
}

export const seedDefaultWorkshopsAdmin = ensureFrameforwardSeededByAdmin;

export async function fetchFrameforwardWorkshopsAdmin(): Promise<FrameforwardWorkshop[]> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/frameforward/workshops', {
    headers,
    cache: 'no-store',
  });
  const data = await parseApiJson<{ workshops: Record<string, unknown>[] }>(
    res,
    'Unable to load workshops'
  );
  return Array.isArray(data.workshops) ? data.workshops.map(mapWorkshopFromApi) : [];
}

export async function upsertFrameforwardWorkshopAdmin(
  workshop: Partial<FrameforwardWorkshop> & { title: string }
): Promise<FrameforwardWorkshop> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/frameforward/workshops', {
    method: 'POST',
    headers,
    body: JSON.stringify(workshop),
  });
  const data = await parseApiJson<{ workshop: Record<string, unknown> }>(
    res,
    'Unable to save workshop'
  );
  return mapWorkshopFromApi(data.workshop);
}

export const saveWorkshopAdmin = upsertFrameforwardWorkshopAdmin;
export const updateWorkshopAdmin = upsertFrameforwardWorkshopAdmin;

export async function deleteFrameforwardWorkshopAdmin(id: string): Promise<void> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch(`/api/admin/frameforward/workshops/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers,
  });
  await parseApiJson(res, 'Unable to delete workshop');
}

export async function fetchFrameforwardParticipationsAdmin(
  workshopId?: string
): Promise<FrameforwardParticipation[]> {
  const headers = await getAdminAuthHeaders();
  const qs = workshopId ? `?workshopId=${encodeURIComponent(workshopId)}` : '';
  const res = await fetch(`/api/admin/frameforward/participations${qs}`, {
    headers,
    cache: 'no-store',
  });
  const data = await parseApiJson<{ participations: Record<string, unknown>[] }>(
    res,
    'Unable to load workshop participations'
  );
  return Array.isArray(data.participations)
    ? data.participations.map(mapParticipationFromApi)
    : [];
}

export async function assignStudentsToWorkshopAdmin(params: {
  workshop: FrameforwardWorkshop;
  submissions: FrameforwardSubmission[];
  existingParticipations?: FrameforwardParticipation[];
  assignmentStatus: FrameforwardAssignmentStatus;
}): Promise<number> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/frameforward/participations/assign', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      workshopId: params.workshop.id,
      submissionIds: params.submissions.map((s) => s.id),
      assignmentStatus: params.assignmentStatus,
    }),
  });
  const data = await parseApiJson<{ assignedCount: number }>(
    res,
    'Unable to assign students to workshop'
  );
  return Number(data.assignedCount ?? 0);
}

export async function updateParticipationRecordAdmin(params: {
  participation: FrameforwardParticipation;
  assignmentStatus: FrameforwardAssignmentStatus;
  attendanceStatus: FrameforwardAttendanceStatus;
  notes: string;
}): Promise<FrameforwardParticipation> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch(
    `/api/admin/frameforward/participations/${encodeURIComponent(params.participation.id)}`,
    {
      method: 'PATCH',
      headers,
      body: JSON.stringify({
        assignmentStatus: params.assignmentStatus,
        attendanceStatus: params.attendanceStatus,
        notes: params.notes,
      }),
    }
  );
  const data = await parseApiJson<{ participation: Record<string, unknown> }>(
    res,
    'Unable to update participation record'
  );
  return mapParticipationFromApi(data.participation);
}

export async function removeParticipationRecordAdmin(id: string): Promise<void> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch(
    `/api/admin/frameforward/participations/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      headers,
    }
  );
  await parseApiJson(res, 'Unable to remove participant from roster');
}

export async function fetchFrameforwardCounterStatusAdmin(): Promise<FrameforwardCounterStatus> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/frameforward/counter', {
    headers,
    cache: 'no-store',
  });
  return parseApiJson<FrameforwardCounterStatus>(
    res,
    'Unable to load reference ID counter status'
  );
}

export async function resequenceFrameforwardSubmissionsAdmin(): Promise<FrameforwardCounterStatus> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/frameforward/resequence', {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  return parseApiJson<FrameforwardCounterStatus>(res, 'Unable to re-sequence reference IDs');
}

export async function resetAllFrameforwardCaptureDetailsAdmin(): Promise<FrameforwardCounterStatus> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/frameforward/reset', {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  return parseApiJson<FrameforwardCounterStatus>(
    res,
    'Unable to reset Frameforward capture details'
  );
}

export async function uploadFrameforwardMediaToFirestore(
  kind: 'cover' | 'workshop',
  ownerId: string,
  file: File
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Only image files (PNG, JPG, WebP) are supported.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image file size must not exceed 5 MB.');
  }

  const base64Data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = (e) => reject(e);
    reader.readAsDataURL(file);
  });

  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/frameforward/media', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      kind,
      ownerId,
      mimeType: file.type,
      dataBase64: base64Data,
    }),
  });
  const data = await parseApiJson<{ mediaUrl: string }>(res, 'Unable to upload image');
  return data.mediaUrl;
}

async function downloadExportCsv(
  params: Record<string, string>,
  fallbackFileName: string
): Promise<void> {
  const headers = await getAdminAuthHeaders();
  const qs = new URLSearchParams(params).toString();
  const res = await fetch(`/api/admin/frameforward/export?${qs}`, {
    method: 'GET',
    headers,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new Error(err?.error || 'Unable to generate CSV export.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fallbackFileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportAllSubmissionsCsv(
  _submissions?: FrameforwardSubmission[],
  projectName = 'FRAMEFORWARD'
): Promise<void> {
  const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'frameforward';
  await downloadExportCsv({ type: 'submissions' }, `${slug}_all_submissions.csv`);
}

export async function exportSelectedParticipantsCsv(
  _submissions?: FrameforwardSubmission[],
  _participations?: FrameforwardParticipation[],
  _workshops?: FrameforwardWorkshop[],
  projectName = 'FRAMEFORWARD'
): Promise<void> {
  const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'frameforward';
  await downloadExportCsv({ type: 'selected' }, `${slug}_selected_participants.csv`);
}

export async function exportWorkshopParticipantsCsv(
  workshop: FrameforwardWorkshop,
  _participations?: FrameforwardParticipation[],
  projectName = 'FRAMEFORWARD'
): Promise<void> {
  const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'frameforward';
  const wsSlug = workshop.title.toLowerCase().replace(/[^a-z0-9]+/g, '_') || workshop.id;
  await downloadExportCsv(
    { type: 'workshop-participants', workshopId: workshop.id },
    `${slug}_${wsSlug}_participants.csv`
  );
}

export async function exportWorkshopAttendanceCsv(
  workshop: FrameforwardWorkshop,
  _participations?: FrameforwardParticipation[],
  projectName = 'FRAMEFORWARD'
): Promise<void> {
  const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'frameforward';
  const wsSlug = workshop.title.toLowerCase().replace(/[^a-z0-9]+/g, '_') || workshop.id;
  await downloadExportCsv(
    { type: 'workshop-attendance', workshopId: workshop.id },
    `${slug}_${wsSlug}_attendance.csv`
  );
}

export function formatFirestoreTimestamp(ts: unknown): string {
  if (typeof ts === 'string' && ts.trim()) {
    const parsed = new Date(ts);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleString();
    }
    return ts;
  }
  if (ts && typeof ts === 'object' && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    return (ts as { toDate: () => Date }).toDate().toLocaleString();
  }
  return '—';
}

export function getTimestampMillis(ts: unknown): number {
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  if (ts && typeof ts === 'object' && 'toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof ts === 'string' && ts.trim()) {
    const ms = Date.parse(ts);
    return Number.isNaN(ms) ? 0 : ms;
  }
  return 0;
}

export async function resolveFrameforwardMediaUrl(url?: string): Promise<string> {
  if (!url) return '';
  if (url.startsWith('frameforward-media://')) {
    const mediaId = url.slice('frameforward-media://'.length).trim();
    return mediaId ? `/api/frameforward/media/${encodeURIComponent(mediaId)}` : '';
  }
  return url;
}
