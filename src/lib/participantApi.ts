import { auth } from './firebase';

export type RegistrationStatus = 'Confirmed' | 'Pending' | 'Waitlisted' | 'Cancelled';
export type SubmissionStatus =
  | 'Submitted'
  | 'Under Review'
  | 'Accepted'
  | 'Revision Requested'
  | 'Disqualified';

export interface TeamMemberEntry {
  name: string;
  grade?: string;
}

export interface ParticipantProfile {
  id: string;
  participantCode: string;
  email: string;
  fullName: string;
  school: string;
  grade: string;
  contactNumber: string;
  createdAt: string;
  updatedAt: string;
}

export interface CompetitionSubmissionRecord {
  id: string;
  registrationId: string;
  participantId: string;
  competitionId: string;
  submissionType: 'file' | 'link' | 'both';
  linkUrl: string | null;
  fileName: string | null;
  fileMime: string | null;
  fileSize: number;
  notes: string;
  status: SubmissionStatus;
  adminFeedback: string;
  allowReplace: boolean;
  submittedAt: string;
  updatedAt: string;
  downloadToken?: string | null;
}

export interface CompetitionSubmissionSettings {
  competitionId?: string;
  submissionOpen: boolean;
  submissionDeadlineIso: string | null;
  submissionInstructions: string;
  allowReplacement: boolean;
}

export interface CompetitionAnnouncement {
  id: string;
  competitionId: string | null;
  title: string;
  message: string;
  createdBy: string;
  createdAt: string;
}

export interface SubmissionLookupRegistration {
  id: string;
  registrationCode: string;
  competitionId: string;
  competitionSlug: string;
  competitionTitle: string;
  category: string;
  participationType: 'Individual' | 'Team';
  teamName: string;
  status: RegistrationStatus;
  entrantName: string;
  school: string;
  submission: CompetitionSubmissionRecord | null;
  submissionSettings: CompetitionSubmissionSettings;
}

export interface RegistrationConfirmationPayload {
  ok: true;
  confirmationEmailSent: boolean;
  registrationCode: string;
  competitionTitle: string;
  email: string;
}

export interface AdminRegistrationItem {
  id: string;
  registrationCode: string;
  participantId: string;
  competitionId: string;
  competitionSlug: string;
  competitionTitle: string;
  category: string;
  participationType: 'Individual' | 'Team';
  teamName: string;
  teamMembers: TeamMemberEntry[];
  status: RegistrationStatus;
  createdAt: string;
  updatedAt: string;
  submission: CompetitionSubmissionRecord | null;
  submissionSettings: CompetitionSubmissionSettings;
  participant: ParticipantProfile;
}

export interface AdminParticipantOverviewPayload {
  participants: (ParticipantProfile & { registrationCount: number })[];
  registrations: AdminRegistrationItem[];
  announcements: CompetitionAnnouncement[];
  submissionSettings: Record<string, Required<CompetitionSubmissionSettings>>;
}

async function parseJsonSafe<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => null)) as T | { error?: string } | null;
  if (!res.ok) {
    const errMsg =
      data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
        ? data.error
        : `Request failed (${res.status}).`;
    throw new Error(errMsg);
  }
  if (!data) {
    throw new Error('Unexpected empty server response.');
  }
  return data as T;
}

async function getAdminAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Administrator session required. Please sign in again.');
  }
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
  };
}

export async function fetchPublicCompetitionInfo(competitionId: string): Promise<{
  settings: CompetitionSubmissionSettings;
  announcements: CompetitionAnnouncement[];
}> {
  const res = await fetch(
    `/api/participant/public-competition-info/${encodeURIComponent(competitionId)}`,
    { cache: 'no-store' }
  );
  return parseJsonSafe(res);
}

export async function registerForCompetition(payload: {
  competitionId: string;
  fullName: string;
  email: string;
  school: string;
  grade: string;
  contactNumber?: string;
  teamName?: string;
  teamMembers?: TeamMemberEntry[];
}): Promise<RegistrationConfirmationPayload> {
  const res = await fetch('/api/participant/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonSafe<RegistrationConfirmationPayload>(res);
}

export async function lookupCompetitionSubmission(payload: {
  competitionId?: string;
  registrationCode: string;
  email: string;
}): Promise<SubmissionLookupRegistration> {
  const res = await fetch('/api/participant/submission-lookup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe<{
    ok: true;
    registration: SubmissionLookupRegistration;
  }>(res);
  return data.registration;
}

export async function submitCompetitionEntryWithoutAccount(params: {
  competitionId: string;
  registrationCode: string;
  email: string;
  linkUrl: string;
  notes: string;
  file: File | null;
}): Promise<{ ok: true; submission: CompetitionSubmissionRecord }> {
  const formData = new FormData();
  formData.append('competitionId', params.competitionId);
  formData.append('registrationCode', params.registrationCode);
  formData.append('email', params.email);
  formData.append('linkUrl', params.linkUrl);
  formData.append('notes', params.notes);
  if (params.file) {
    formData.append('file', params.file);
  }

  const res = await fetch('/api/participant/submissions/submit', {
    method: 'POST',
    body: formData,
  });
  return parseJsonSafe(res);
}

export function getSignedSubmissionDownloadUrl(submissionId: string, token: string): string {
  return `/api/participant/submissions/${encodeURIComponent(submissionId)}/file?token=${encodeURIComponent(token)}`;
}

// ============================================================================
// ADMIN API HELPERS
// ============================================================================

export async function fetchAdminParticipantOverview(params?: {
  search?: string;
  competitionId?: string;
  status?: string;
}): Promise<AdminParticipantOverviewPayload> {
  const headers = await getAdminAuthHeaders();
  const qs = new URLSearchParams();
  if (params?.search) qs.set('search', params.search);
  if (params?.competitionId) qs.set('competitionId', params.competitionId);
  if (params?.status) qs.set('status', params.status);
  const query = qs.toString();

  const res = await fetch(
    `/api/admin/participants/overview${query ? `?${query}` : ''}`,
    {
      headers,
      cache: 'no-store',
    }
  );
  return parseJsonSafe<AdminParticipantOverviewPayload>(res);
}

export async function updateAdminRegistrationStatus(
  registrationId: string,
  status: RegistrationStatus
): Promise<void> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch(
    `/api/admin/participants/registrations/${encodeURIComponent(registrationId)}/status`,
    {
      method: 'PATCH',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    }
  );
  await parseJsonSafe<{ ok: true }>(res);
}

export async function updateAdminSubmissionReview(params: {
  submissionId: string;
  status: SubmissionStatus;
  adminFeedback: string;
  allowReplace: boolean;
}): Promise<CompetitionSubmissionRecord> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch(
    `/api/admin/participants/submissions/${encodeURIComponent(params.submissionId)}`,
    {
      method: 'PATCH',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: params.status,
        adminFeedback: params.adminFeedback,
        allowReplace: params.allowReplace,
      }),
    }
  );
  const data = await parseJsonSafe<{ ok: true; submission: CompetitionSubmissionRecord }>(res);
  return data.submission;
}

export async function saveAdminSubmissionSettings(params: {
  competitionId: string;
  submissionOpen: boolean;
  submissionDeadlineIso: string | null;
  submissionInstructions: string;
  allowReplacement: boolean;
}): Promise<void> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch(
    `/api/admin/participants/submission-settings/${encodeURIComponent(params.competitionId)}`,
    {
      method: 'PUT',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    }
  );
  await parseJsonSafe(res);
}

export async function createAdminAnnouncement(params: {
  competitionId: string | null;
  title: string;
  message: string;
}): Promise<CompetitionAnnouncement> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/participants/announcements', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await parseJsonSafe<{ ok: true; announcement: CompetitionAnnouncement }>(res);
  return data.announcement;
}

export async function deleteAdminAnnouncement(id: string): Promise<void> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch(`/api/admin/participants/announcements/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers,
  });
  await parseJsonSafe(res);
}

export async function downloadAdminParticipantsCsv(params?: {
  search?: string;
  competitionId?: string;
  status?: string;
}): Promise<void> {
  const headers = await getAdminAuthHeaders();
  const qs = new URLSearchParams();
  if (params?.search) qs.set('search', params.search);
  if (params?.competitionId) qs.set('competitionId', params.competitionId);
  if (params?.status) qs.set('status', params.status);
  const query = qs.toString();

  const res = await fetch(`/api/admin/participants/export-csv${query ? `?${query}` : ''}`, {
    headers,
  });
  if (!res.ok) {
    throw new Error('Unable to export registrations CSV.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'infrax-registrations.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function downloadAdminSubmissionFile(
  submissionId: string,
  fallbackName: string
): Promise<void> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch(
    `/api/admin/participants/submissions/${encodeURIComponent(submissionId)}/file`,
    { headers }
  );
  if (!res.ok) {
    throw new Error('Unable to download participant submission file.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fallbackName || 'submission-file';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}
