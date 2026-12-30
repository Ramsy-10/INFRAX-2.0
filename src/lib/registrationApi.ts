import { auth } from './firebase';
import {
  SHORT_FILM_PRODUCTION_ROLES,
  type Competition,
  type CompetitionCode,
  type EmailDeliveryState,
  type EmailDeliveryStatusRecord,
  type ParticipationType,
  type PortalRegistrationRecord,
  type PortalRegistrationStatus,
  type RegistrationCategory,
  type RegistrationMember,
  type SchoolRecord,
  type TeacherInChargeInfo,
} from '../types/infrax';

export interface CompetitionRegistrationSpec {
  competitionId: string;
  code: CompetitionCode;
  title: string;
  slug: string;
  allowedCategories: readonly RegistrationCategory[];
  participationType: ParticipationType;
  minGrade: number;
  maxGrade: number;
  minTeamMembers: number;
  maxTeamMembers: number;
  onePerSchool: boolean;
  requiresProductionRoles: boolean;
  teacherInfoMode: 'required' | 'optional' | 'none';
  eligibilitySummary: string;
}

export const COMPETITION_REGISTRATION_SPECS: Record<
  string,
  CompetitionRegistrationSpec
> = {
  'graphic-design': {
    competitionId: 'graphic-design',
    code: 'GD',
    title: 'Graphic Design',
    slug: 'graphic-design',
    allowedCategories: ['Intra-School', 'Inter-School'],
    participationType: 'Individual',
    minGrade: 9,
    maxGrade: 13,
    minTeamMembers: 0,
    maxTeamMembers: 0,
    onePerSchool: false,
    requiresProductionRoles: false,
    teacherInfoMode: 'none',
    eligibilitySummary: 'Individual · Grades 9–13 · Intra-School & Inter-School',
  },
  'presentation-design': {
    competitionId: 'presentation-design',
    code: 'PD',
    title: 'Presentation Design',
    slug: 'presentation-design',
    allowedCategories: ['Intra-School'],
    participationType: 'Individual',
    minGrade: 8,
    maxGrade: 13,
    minTeamMembers: 0,
    maxTeamMembers: 0,
    onePerSchool: false,
    requiresProductionRoles: false,
    teacherInfoMode: 'none',
    eligibilitySummary: 'Individual · Grades 8–13 · Intra-School Only',
  },
  'web-design': {
    competitionId: 'web-design',
    code: 'WD',
    title: 'Web Design',
    slug: 'web-design',
    allowedCategories: ['Intra-School'],
    participationType: 'Individual',
    minGrade: 8,
    maxGrade: 13,
    minTeamMembers: 0,
    maxTeamMembers: 0,
    onePerSchool: false,
    requiresProductionRoles: false,
    teacherInfoMode: 'none',
    eligibilitySummary: 'Individual · Grades 8–13 · Intra-School Only',
  },
  'video-editing': {
    competitionId: 'video-editing',
    code: 'VE',
    title: 'Video Editing Competition',
    slug: 'video-editing',
    allowedCategories: ['Intra-School'],
    participationType: 'Individual',
    minGrade: 8,
    maxGrade: 13,
    minTeamMembers: 0,
    maxTeamMembers: 0,
    onePerSchool: false,
    requiresProductionRoles: false,
    teacherInfoMode: 'none',
    eligibilitySummary: 'Individual · Grades 8–13 · Intra-School Only',
  },
  'short-film': {
    competitionId: 'short-film',
    code: 'SF',
    title: 'Short Film',
    slug: 'short-film',
    allowedCategories: ['Inter-School'],
    participationType: 'Team',
    minGrade: 8,
    maxGrade: 13,
    minTeamMembers: 1,
    maxTeamMembers: 10,
    onePerSchool: true,
    requiresProductionRoles: true,
    teacherInfoMode: 'optional',
    eligibilitySummary:
      'Team (1–10 members with production roles) · Grades 8–13 · One entry per school',
  },
  'ict-quiz': {
    competitionId: 'ict-quiz',
    code: 'IQ',
    title: 'ICT Quiz',
    slug: 'ict-quiz',
    allowedCategories: ['Inter-School'],
    participationType: 'Team',
    minGrade: 12,
    maxGrade: 13,
    minTeamMembers: 5,
    maxTeamMembers: 5,
    onePerSchool: true,
    requiresProductionRoles: false,
    teacherInfoMode: 'required',
    eligibilitySummary: 'Team of 5 · Grades 12–13 · One team per school',
  },
  debate: {
    competitionId: 'debate',
    code: 'DB',
    title: 'Debate',
    slug: 'debate',
    allowedCategories: ['Inter-School'],
    participationType: 'Team',
    minGrade: 8,
    maxGrade: 13,
    minTeamMembers: 5,
    maxTeamMembers: 5,
    onePerSchool: true,
    requiresProductionRoles: false,
    teacherInfoMode: 'required',
    eligibilitySummary: 'Team of 5 · Grades 8–13 · One team per school',
  },
};

export interface RegistrationDraftInput {
  registrationCategory: RegistrationCategory;
  school: SchoolRecord;
  competition: Competition;
  participantName: string;
  participantEmail: string;
  participantGrade: number;
  participantPhone: string;
  teamName: string;
  teamMembers: RegistrationMember[];
  teacherInCharge: TeacherInChargeInfo;
}

export interface EmailDispatchResult {
  status: EmailDeliveryState;
  provider: 'resend' | 'smtp' | 'none';
  errorSummary: string;
}

export interface SubmittedRegistrationResult {
  registration: PortalRegistrationRecord;
  emailResult: EmailDispatchResult;
}

export interface AdminRegistrationWithEmail {
  registration: PortalRegistrationRecord;
  emailStatus: EmailDeliveryStatusRecord | null;
}

export function getCompetitionSpec(
  competitionId: string
): CompetitionRegistrationSpec | null {
  return COMPETITION_REGISTRATION_SPECS[competitionId] ?? null;
}

export function getCompetitionsForCategory(
  competitions: Competition[],
  category: RegistrationCategory
): Competition[] {
  return competitions.filter((comp) => {
    const spec = getCompetitionSpec(comp.id);
    return spec ? spec.allowedCategories.includes(category) : false;
  });
}

export function isValidEmailFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function isValidPhoneFormat(phone: string): boolean {
  const digits = phone.replace(/[^0-9]/g, '');
  return digits.length >= 9 && phone.trim().length <= 30;
}

export function validateRegistrationDraft(
  input: RegistrationDraftInput
): string[] {
  const errors: string[] = [];
  const spec = getCompetitionSpec(input.competition.id);

  if (!spec) {
    errors.push('Selected competition is not recognized.');
    return errors;
  }

  if (input.competition.status !== 'Open') {
    errors.push(
      `${input.competition.title} registration is currently ${input.competition.status || 'unavailable'}.`
    );
  }

  if (!spec.allowedCategories.includes(input.registrationCategory)) {
    errors.push(
      `${input.competition.title} is not available for ${input.registrationCategory} registration.`
    );
  }

  if (!input.school?.id || !input.school.isActive) {
    errors.push('Please select an active school from the directory.');
  }

  const cleanName = input.participantName.trim();
  if (cleanName.length < 2 || cleanName.length > 120) {
    errors.push('Full name must be between 2 and 120 characters.');
  }

  const cleanEmail = input.participantEmail.trim().toLowerCase();
  if (!isValidEmailFormat(cleanEmail) || cleanEmail.length > 160) {
    errors.push('Please enter a valid email address for confirmation delivery.');
  }

  if (!isValidPhoneFormat(input.participantPhone)) {
    errors.push('Please enter a valid contact phone number (at least 9 digits).');
  }

  if (
    !Number.isInteger(input.participantGrade) ||
    input.participantGrade < spec.minGrade ||
    input.participantGrade > spec.maxGrade
  ) {
    errors.push(
      `${input.competition.title} requires Grade ${spec.minGrade}–${spec.maxGrade}.`
    );
  }

  if (spec.participationType === 'Team') {
    const cleanTeamName = input.teamName.trim();
    if (cleanTeamName.length < 2 || cleanTeamName.length > 120) {
      errors.push('Please enter a team name (2–120 characters).');
    }

    if (
      input.teamMembers.length < spec.minTeamMembers ||
      input.teamMembers.length > spec.maxTeamMembers
    ) {
      if (spec.minTeamMembers === spec.maxTeamMembers) {
        errors.push(
          `${input.competition.title} requires exactly ${spec.minTeamMembers} team members.`
        );
      } else {
        errors.push(
          `${input.competition.title} allows ${spec.minTeamMembers}–${spec.maxTeamMembers} team members.`
        );
      }
    }

    input.teamMembers.forEach((member, idx) => {
      const mName = member.name.trim();
      if (mName.length < 2 || mName.length > 120) {
        errors.push(`Team member ${idx + 1}: please enter a full name.`);
      }
      if (
        !Number.isInteger(member.grade) ||
        member.grade < spec.minGrade ||
        member.grade > spec.maxGrade
      ) {
        errors.push(
          `Team member ${idx + 1}: grade must be between Grade ${spec.minGrade} and Grade ${spec.maxGrade}.`
        );
      }
      if (spec.requiresProductionRoles) {
        const validRoles = member.roles.filter((r) =>
          (SHORT_FILM_PRODUCTION_ROLES as readonly string[]).includes(r)
        );
        if (validRoles.length === 0) {
          errors.push(
            `Team member ${idx + 1}: select at least one Short Film production role.`
          );
        }
      }
    });

    if (spec.teacherInfoMode === 'required') {
      if (input.teacherInCharge.name.trim().length < 2) {
        errors.push('Teacher-in-Charge full name is required.');
      }
      if (!isValidPhoneFormat(input.teacherInCharge.phone)) {
        errors.push('Teacher-in-Charge contact number is required.');
      }
      if (
        input.teacherInCharge.email.trim() &&
        !isValidEmailFormat(input.teacherInCharge.email)
      ) {
        errors.push('Teacher-in-Charge email address is invalid.');
      }
    } else if (
      input.teacherInCharge.email.trim() &&
      !isValidEmailFormat(input.teacherInCharge.email)
    ) {
      errors.push('Teacher-in-Charge email address is invalid.');
    }
  }

  return errors;
}

async function parseApiResponse<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => null)) as
    | (T & { error?: string })
    | { error?: string }
    | null;
  if (!res.ok) {
    const errMsg =
      data && typeof data === 'object' && typeof data.error === 'string'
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
    throw new Error('Administrator authentication required. Please sign in again.');
  }
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
  };
}

export async function checkSchoolSlotAvailability(
  competitionId: string,
  schoolId: string
): Promise<boolean> {
  const spec = getCompetitionSpec(competitionId);
  if (!spec || !spec.onePerSchool) return true;

  try {
    const qs = new URLSearchParams({ competitionId, schoolId });
    const res = await fetch(`/api/participant/availability?${qs.toString()}`, {
      cache: 'no-store',
    });
    if (!res.ok) return true;
    const data = (await res.json().catch(() => null)) as {
      schoolAvailable?: boolean;
    } | null;
    return data?.schoolAvailable ?? true;
  } catch {
    return true;
  }
}

export async function fetchSchoolSlotsAvailability(
  schoolId: string
): Promise<Record<string, boolean>> {
  try {
    const qs = new URLSearchParams({ schoolId });
    const res = await fetch(`/api/participant/availability?${qs.toString()}`, {
      cache: 'no-store',
    });
    if (!res.ok) return {};
    const data = (await res.json().catch(() => null)) as {
      slots?: Record<string, boolean>;
    } | null;
    return data?.slots ?? {};
  } catch {
    return {};
  }
}

export async function checkEmailDuplicateAvailable(
  competitionId: string,
  email: string
): Promise<boolean> {
  if (!isValidEmailFormat(email)) return true;

  try {
    const qs = new URLSearchParams({
      competitionId,
      email: email.trim().toLowerCase(),
    });
    const res = await fetch(`/api/participant/availability?${qs.toString()}`, {
      cache: 'no-store',
    });
    if (!res.ok) return true;
    const data = (await res.json().catch(() => null)) as {
      emailAvailable?: boolean;
    } | null;
    return data?.emailAvailable ?? true;
  } catch {
    return true;
  }
}

export async function submitRegistrationToApi(
  input: RegistrationDraftInput
): Promise<SubmittedRegistrationResult> {
  const validationErrors = validateRegistrationDraft(input);
  if (validationErrors.length > 0) {
    throw new Error(validationErrors[0]);
  }

  const spec = getCompetitionSpec(input.competition.id);
  if (!spec) {
    throw new Error('Selected competition specification was not found.');
  }

  const payload = {
    competitionId: input.competition.id,
    registrationCategory: input.registrationCategory,
    schoolId: input.school.id,
    schoolName: input.school.name,
    participantName: input.participantName.trim().replace(/\s+/g, ' '),
    participantEmail: input.participantEmail.trim(),
    participantGrade: input.participantGrade,
    participantPhone: input.participantPhone.trim(),
    teamName:
      spec.participationType === 'Team'
        ? input.teamName.trim().replace(/\s+/g, ' ')
        : '',
    teamMembers:
      spec.participationType === 'Team'
        ? input.teamMembers.map((m) => ({
            name: m.name.trim().replace(/\s+/g, ' '),
            grade: m.grade,
            roles: spec.requiresProductionRoles ? [...m.roles] : [],
          }))
        : [],
    teacherInCharge:
      spec.participationType === 'Team'
        ? {
            name: input.teacherInCharge.name.trim().replace(/\s+/g, ' '),
            phone: input.teacherInCharge.phone.trim(),
            email: input.teacherInCharge.email.trim(),
          }
        : { name: '', phone: '', email: '' },
  };

  const res = await fetch('/api/participant/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = await parseApiResponse<{
    ok: true;
    registration: PortalRegistrationRecord;
    emailResult: EmailDispatchResult;
  }>(res);

  return {
    registration: data.registration,
    emailResult: data.emailResult,
  };
}

export async function fetchAllRegistrationsForAdmin(params?: {
  search?: string;
  competitionId?: string;
  category?: string;
  status?: string;
}): Promise<AdminRegistrationWithEmail[]> {
  const headers = await getAdminAuthHeaders();
  const qs = new URLSearchParams();
  if (params?.search) qs.set('search', params.search);
  if (params?.competitionId) qs.set('competitionId', params.competitionId);
  if (params?.category) qs.set('category', params.category);
  if (params?.status) qs.set('status', params.status);
  const queryStr = qs.toString();

  const res = await fetch(
    `/api/admin/registrations${queryStr ? `?${queryStr}` : ''}`,
    {
      headers,
      cache: 'no-store',
    }
  );
  const data = await parseApiResponse<{
    ok: true;
    items: AdminRegistrationWithEmail[];
  }>(res);
  return data.items ?? [];
}

export async function updateRegistrationStatusByAdmin(params: {
  registration: PortalRegistrationRecord;
  nextStatus: PortalRegistrationStatus;
  reviewNotes: string;
  releaseLocksOnCancelOrReject?: boolean;
}): Promise<AdminRegistrationWithEmail> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch(
    `/api/admin/registrations/${encodeURIComponent(params.registration.id)}`,
    {
      method: 'PATCH',
      headers: {
        ...headers,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        status: params.nextStatus,
        reviewNotes: params.reviewNotes.trim().slice(0, 400),
        releaseLocks: Boolean(params.releaseLocksOnCancelOrReject),
      }),
    }
  );
  const data = await parseApiResponse<{
    ok: true;
    registration: PortalRegistrationRecord;
    emailStatus: EmailDeliveryStatusRecord | null;
  }>(res);
  return {
    registration: data.registration,
    emailStatus: data.emailStatus,
  };
}

export async function retryRegistrationEmailByAdmin(
  registration: PortalRegistrationRecord
): Promise<EmailDeliveryStatusRecord> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch(
    `/api/admin/registrations/${encodeURIComponent(registration.id)}/retry-email`,
    {
      method: 'POST',
      headers: {
        ...headers,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    }
  );
  const data = await parseApiResponse<{
    ok: true;
    emailStatus: EmailDeliveryStatusRecord;
  }>(res);
  return data.emailStatus;
}

export async function deleteRegistrationByAdmin(
  registration: PortalRegistrationRecord
): Promise<void> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch(
    `/api/admin/registrations/${encodeURIComponent(registration.id)}`,
    {
      method: 'DELETE',
      headers,
    }
  );
  await parseApiResponse<{ ok: true }>(res);
}

export async function deleteRegistrationsBatchByAdmin(
  registrations: PortalRegistrationRecord[]
): Promise<{ deletedCount: number; deletedIds: string[] }> {
  if (registrations.length === 0) {
    return { deletedCount: 0, deletedIds: [] };
  }
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/registrations/batch-delete', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      ids: registrations.map((r) => r.id),
    }),
  });
  return parseApiResponse<{ deletedCount: number; deletedIds: string[] }>(res);
}

export async function resequenceRegistrationCodesAdmin(): Promise<{
  totalRegistrations: number;
  updatedRegistrations: number;
}> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/registrations/resequence', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({}),
  });
  return parseApiResponse<{
    totalRegistrations: number;
    updatedRegistrations: number;
  }>(res);
}

export async function resetAllRegistrationsAndCountersAdmin(): Promise<{
  deletedRegistrations: number;
  deletedLocks: number;
  deletedCounters: number;
}> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/admin/registrations/reset', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ confirmationText: 'RESET' }),
  });
  return parseApiResponse<{
    deletedRegistrations: number;
    deletedLocks: number;
    deletedCounters: number;
  }>(res);
}
