import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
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
import { auth, db, handleFirestoreError, OperationType } from './firebase';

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

async function sha256Hex(raw: string): Promise<string> {
  const bytes = new TextEncoder().encode(raw);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function buildSchoolLimitLockId(
  competitionId: string,
  schoolId: string
): string {
  return `school_limit__${competitionId}__${schoolId}`;
}

export async function buildEmailLockId(
  competitionId: string,
  email: string
): Promise<string> {
  const normalized = email.trim().toLowerCase();
  const hash = await sha256Hex(`${competitionId}:${normalized}`);
  return `participant_comp__${competitionId}__${hash.slice(0, 32)}`;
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

export async function checkSchoolSlotAvailability(
  competitionId: string,
  schoolId: string
): Promise<boolean> {
  const spec = getCompetitionSpec(competitionId);
  if (!spec || !spec.onePerSchool) return true;

  const lockId = buildSchoolLimitLockId(competitionId, schoolId);
  try {
    const snap = await getDoc(doc(db, 'registration_locks', lockId));
    return !snap.exists();
  } catch {
    return true;
  }
}

export async function checkEmailDuplicateAvailable(
  competitionId: string,
  email: string
): Promise<boolean> {
  if (!isValidEmailFormat(email)) return true;
  const lockId = await buildEmailLockId(competitionId, email);
  try {
    const snap = await getDoc(doc(db, 'registration_locks', lockId));
    return !snap.exists();
  } catch {
    return true;
  }
}

async function dispatchRegistrationConfirmationEmail(
  registration: PortalRegistrationRecord
): Promise<EmailDispatchResult> {
  try {
    const res = await fetch('/api/registration/send-confirmation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        registrationCode: registration.registrationCode,
        competitionTitle: registration.competitionTitle,
        registrationCategory: registration.registrationCategory,
        participationType: registration.participationType,
        participantName: registration.participantName,
        participantEmail: registration.participantEmail,
        schoolName: registration.schoolName,
        teamName: registration.teamName || undefined,
        competitionSlug: registration.competitionSlug,
      }),
    });

    const payload = (await res.json().catch(() => ({}))) as {
      sent?: boolean;
      configured?: boolean;
      provider?: 'resend' | 'smtp' | 'none';
      error?: string;
    };

    if (res.ok && payload.sent) {
      return {
        status: 'Sent',
        provider: payload.provider ?? 'resend',
        errorSummary: '',
      };
    }

    if (payload.configured === false) {
      return {
        status: 'Not Configured',
        provider: 'none',
        errorSummary:
          payload.error ||
          'Email delivery is not configured yet. Saved for admin retry.',
      };
    }

    return {
      status: 'Failed',
      provider: payload.provider ?? 'resend',
      errorSummary: (payload.error || `HTTP ${res.status}`).slice(0, 380),
    };
  } catch (err) {
    return {
      status: 'Failed',
      provider: 'none',
      errorSummary: (
        err instanceof Error ? err.message : 'Network error calling email API'
      ).slice(0, 380),
    };
  }
}

async function recordInitialEmailDeliveryStatus(
  registrationId: string,
  result: EmailDispatchResult
): Promise<void> {
  try {
    await setDoc(doc(db, 'email_delivery_status', registrationId), {
      registrationId,
      status: result.status,
      provider: result.provider,
      errorSummary: result.errorSummary.slice(0, 390),
      attempts: 1,
      lastAttemptAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Email status log skipped:', err);
  }
}

export function formatRegistrationCode(
  code: CompetitionCode,
  sequenceNumber: number
): string {
  return `${code} ${sequenceNumber}`;
}

export function parseRegistrationSequenceNumber(
  registrationCode?: string
): number | null {
  if (!registrationCode) return null;
  const trimmed = registrationCode.trim();
  const newMatch = /^(GD|SF|PD|WD|IQ|DB|VE) ([1-9][0-9]*)$/.exec(trimmed);
  if (newMatch) {
    return parseInt(newMatch[2], 10);
  }
  const legacyMatch = /^IX27-(GD|SF|PD|WD|IQ|DB|VE)-([0-9]+)$/.exec(trimmed);
  if (legacyMatch) {
    const num = parseInt(legacyMatch[2], 10);
    return Number.isInteger(num) && num >= 1 ? num : null;
  }
  return null;
}

export async function submitRegistrationToFirestore(
  input: RegistrationDraftInput
): Promise<SubmittedRegistrationResult> {
  const validationErrors = validateRegistrationDraft(input);
  if (validationErrors.length > 0) {
    throw new Error(validationErrors[0]);
  }

  const spec = getCompetitionSpec(input.competition.id)!;
  const cleanEmail = input.participantEmail.trim().toLowerCase();
  const cleanName = input.participantName.trim();
  const cleanPhone = input.participantPhone.trim();
  const cleanTeamName =
    spec.participationType === 'Team' ? input.teamName.trim() : '';
  const cleanMembers: RegistrationMember[] =
    spec.participationType === 'Team'
      ? input.teamMembers.map((m) => ({
          name: m.name.trim().slice(0, 120),
          grade: m.grade,
          roles: spec.requiresProductionRoles
            ? Array.from(
                new Set(
                  m.roles.filter((r) =>
                    (SHORT_FILM_PRODUCTION_ROLES as readonly string[]).includes(r)
                  )
                )
              ).slice(0, 10)
            : [],
        }))
      : [];

  const cleanTeacher: TeacherInChargeInfo =
    spec.participationType === 'Team'
      ? {
          name: input.teacherInCharge.name.trim().slice(0, 120),
          phone: input.teacherInCharge.phone.trim().slice(0, 30),
          email: input.teacherInCharge.email.trim().toLowerCase().slice(0, 160),
        }
      : { name: '', phone: '', email: '' };

  const regId = `reg_${Date.now().toString(36)}_${crypto
    .getRandomValues(new Uint32Array(2))
    .join('')}`.slice(0, 64);
  const emailLockId = await buildEmailLockId(spec.competitionId, cleanEmail);
  const schoolLockId = spec.onePerSchool
    ? buildSchoolLimitLockId(spec.competitionId, input.school.id)
    : undefined;

  let generatedCode = '';

  try {
    await runTransaction(db, async (tx) => {
      const compRef = doc(db, 'competitions', spec.competitionId);
      const schoolRef = doc(db, 'schools', input.school.id);
      const counterRef = doc(db, 'registration_counters', spec.code);
      const emailLockRef = doc(db, 'registration_locks', emailLockId);
      const schoolLockRef = schoolLockId
        ? doc(db, 'registration_locks', schoolLockId)
        : null;
      const regRef = doc(db, 'registrations', regId);

      const compSnap = await tx.get(compRef);
      const schoolSnap = await tx.get(schoolRef);
      const emailLockSnap = await tx.get(emailLockRef);
      const schoolLockSnap = schoolLockRef ? await tx.get(schoolLockRef) : null;
      const counterSnap = await tx.get(counterRef);

      if (compSnap.exists()) {
        const compStatus = (compSnap.data() as { status?: string }).status;
        if (compStatus && compStatus !== 'Open') {
          throw new Error(
            `${spec.title} registration is currently ${compStatus}. New submissions are closed.`
          );
        }
      }

      if (!schoolSnap.exists() || !(schoolSnap.data() as { isActive?: boolean }).isActive) {
        throw new Error(
          'Selected school is inactive or no longer available. Please choose another school.'
        );
      }

      if (emailLockSnap.exists()) {
        throw new Error(
          'This email address has already been registered for this competition.'
        );
      }

      if (schoolLockSnap && schoolLockSnap.exists()) {
        throw new Error(
          `${input.school.name} already has a registered team for ${spec.title} (maximum one entry per school).`
        );
      }

      const counterData = counterSnap.exists()
        ? (counterSnap.data() as { allocatedNumbers?: number[]; nextNumber?: number })
        : {};
      const initialAllocated = Array.isArray(counterData.allocatedNumbers)
        ? counterData.allocatedNumbers.filter((n) => Number.isInteger(n) && n >= 1)
        : counterSnap.exists()
          ? Array.from(
              {
                length: Math.max(
                  0,
                  Math.min(Math.floor(counterData.nextNumber ?? 0), 500)
                ),
              },
              (_, i) => i + 1
            )
          : [];
      const allocatedSet = new Set<number>(initialAllocated);
      let nextNumber = 1;
      while (allocatedSet.has(nextNumber)) {
        nextNumber++;
      }
      allocatedSet.add(nextNumber);
      const nextAllocated = Array.from(allocatedSet).sort((a, b) => a - b);
      generatedCode = formatRegistrationCode(spec.code, nextNumber);

      const regPayload = {
        id: regId,
        registrationCode: generatedCode,
        competitionId: spec.competitionId,
        competitionSlug: spec.slug,
        competitionTitle: input.competition.title.trim().slice(0, 120),
        competitionCode: spec.code,
        registrationCategory: input.registrationCategory,
        participationType: spec.participationType,
        schoolId: input.school.id,
        schoolName: input.school.name.trim().slice(0, 140),
        participantName: cleanName.slice(0, 120),
        participantEmail: cleanEmail.slice(0, 160),
        participantGrade: input.participantGrade,
        participantPhone: cleanPhone.slice(0, 30),
        teamName: cleanTeamName.slice(0, 120),
        teamMembers: cleanMembers,
        teacherInCharge: cleanTeacher,
        status: 'Pending Verification',
        emailLockId,
        ...(schoolLockId ? { schoolLockId } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      // 2. Perform all atomic transactional writes
      tx.set(regRef, regPayload);

      const nextCounterMax = Math.max(...nextAllocated, nextNumber, 1);
      if (counterSnap.exists()) {
        tx.update(counterRef, {
          allocatedNumbers: nextAllocated,
          nextNumber: nextCounterMax,
          lastRegistrationId: regId,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(counterRef, {
          code: spec.code,
          competitionId: spec.competitionId,
          allocatedNumbers: nextAllocated,
          nextNumber: nextCounterMax,
          lastRegistrationId: regId,
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(emailLockRef, {
        lockType: 'participant_comp',
        competitionId: spec.competitionId,
        schoolId: input.school.id,
        registrationId: regId,
        createdAt: serverTimestamp(),
      });

      if (schoolLockRef) {
        tx.set(schoolLockRef, {
          lockType: 'school_limit',
          competitionId: spec.competitionId,
          schoolId: input.school.id,
          registrationId: regId,
          createdAt: serverTimestamp(),
        });
      }
    });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('already') ||
        err.message.includes('currently') ||
        err.message.includes('inactive') ||
        err.message.includes('maximum one entry'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `registrations/${regId}`);
  }

  const confirmedRegistration: PortalRegistrationRecord = {
    id: regId,
    registrationCode: generatedCode,
    competitionId: spec.competitionId,
    competitionSlug: spec.slug,
    competitionTitle: input.competition.title.trim(),
    competitionCode: spec.code,
    registrationCategory: input.registrationCategory,
    participationType: spec.participationType,
    schoolId: input.school.id,
    schoolName: input.school.name.trim(),
    participantName: cleanName,
    participantEmail: cleanEmail,
    participantGrade: input.participantGrade,
    participantPhone: cleanPhone,
    teamName: cleanTeamName,
    teamMembers: cleanMembers,
    teacherInCharge: cleanTeacher,
    status: 'Pending Verification',
    emailLockId,
    schoolLockId,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  // Database commit succeeded; dispatch confirmation email safely (never roll back on failure)
  const emailResult = await dispatchRegistrationConfirmationEmail(confirmedRegistration);
  await recordInitialEmailDeliveryStatus(regId, emailResult);

  return {
    registration: confirmedRegistration,
    emailResult,
  };
}

export interface AdminRegistrationWithEmail {
  registration: PortalRegistrationRecord;
  emailStatus: EmailDeliveryStatusRecord | null;
}

export async function fetchAllRegistrationsForAdmin(): Promise<
  AdminRegistrationWithEmail[]
> {
  if (!auth.currentUser?.uid) {
    throw new Error('Administrator authentication required.');
  }

  try {
    const [regSnap, emailSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, 'registrations'),
          orderBy('createdAt', 'desc'),
          limit(500)
        )
      ),
      getDocs(query(collection(db, 'email_delivery_status'), limit(500))),
    ]);

    const emailMap = new Map<string, EmailDeliveryStatusRecord>();
    emailSnap.forEach((d) => {
      const data = d.data() as EmailDeliveryStatusRecord;
      emailMap.set(d.id, { ...data, registrationId: d.id });
    });

    const list: AdminRegistrationWithEmail[] = [];
    regSnap.forEach((d) => {
      const reg = d.data() as PortalRegistrationRecord;
      list.push({
        registration: { ...reg, id: d.id },
        emailStatus: emailMap.get(d.id) ?? null,
      });
    });

    await migrateLegacyRegistrationsByAdmin(list).catch((migErr) => {
      console.warn('Legacy ID migration skipped:', migErr);
    });

    if (regSnap.size < 500) {
      await syncRegistrationCountersFromRegistrations(
        list.map((item) => item.registration)
      ).catch((syncErr) => {
        console.warn('Counter reconciliation skipped:', syncErr);
      });
    }

    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'registrations');
  }
}

async function migrateLegacyRegistrationsByAdmin(
  items: AdminRegistrationWithEmail[]
): Promise<void> {
  if (!auth.currentUser?.uid || !auth.currentUser.emailVerified) return;

  const hasLegacy = items.some((entry) =>
    /^IX27-(GD|SF|PD|WD|IQ|DB|VE)-[0-9]+$/.test(
      entry.registration.registrationCode?.trim() || ''
    )
  );
  if (!hasLegacy) return;

  const usedByCode = new Map<CompetitionCode, Set<number>>();
  for (const spec of Object.values(COMPETITION_REGISTRATION_SPECS)) {
    usedByCode.set(spec.code, new Set<number>());
  }

  for (const entry of items) {
    const reg = entry.registration;
    if (/^(GD|SF|PD|WD|IQ|DB|VE) [1-9][0-9]*$/.test(reg.registrationCode || '')) {
      const num = parseRegistrationSequenceNumber(reg.registrationCode);
      const set = usedByCode.get(reg.competitionCode);
      if (num !== null && set) {
        set.add(num);
      }
    }
  }

  // Process oldest entries first (items is ordered createdAt desc)
  const legacyItems = [...items]
    .reverse()
    .filter((entry) =>
      /^IX27-(GD|SF|PD|WD|IQ|DB|VE)-[0-9]+$/.test(
        entry.registration.registrationCode?.trim() || ''
      )
    );

  for (const entry of legacyItems) {
    const reg = entry.registration;
    const set = usedByCode.get(reg.competitionCode) ?? new Set<number>();
    usedByCode.set(reg.competitionCode, set);

    const parsed = parseRegistrationSequenceNumber(reg.registrationCode);
    let assigned = parsed !== null && !set.has(parsed) ? parsed : 1;
    if (set.has(assigned)) {
      assigned = 1;
      while (set.has(assigned)) {
        assigned++;
      }
    }
    set.add(assigned);

    const nextCode = formatRegistrationCode(reg.competitionCode, assigned);
    try {
      await updateDoc(doc(db, 'registrations', reg.id), {
        registrationCode: nextCode,
        updatedAt: serverTimestamp(),
      });
      reg.registrationCode = nextCode;
    } catch (err) {
      console.warn(`Failed to migrate registration ${reg.id}:`, err);
    }
  }
}

async function syncRegistrationCountersFromRegistrations(
  registrations: PortalRegistrationRecord[]
): Promise<void> {
  if (!auth.currentUser?.uid || !auth.currentUser.emailVerified) return;

  const counterSnap = await getDocs(collection(db, 'registration_counters'));
  const existingCounters = new Map<
    string,
    {
      allocatedNumbers?: number[];
      nextNumber?: number;
      lastRegistrationId?: string;
    }
  >();
  counterSnap.forEach((d) => {
    existingCounters.set(
      d.id,
      d.data() as {
        allocatedNumbers?: number[];
        nextNumber?: number;
        lastRegistrationId?: string;
      }
    );
  });

  for (const spec of Object.values(COMPETITION_REGISTRATION_SPECS)) {
    const compRegs = registrations.filter((r) => r.competitionCode === spec.code);
    const numSet = new Set<number>();
    for (const r of compRegs) {
      const num = parseRegistrationSequenceNumber(r.registrationCode);
      if (num !== null) numSet.add(num);
    }
    const actualNums = Array.from(numSet).sort((a, b) => a - b);
    const expectedNext = actualNums.length > 0 ? Math.max(...actualNums) : 1;
    const latestRegId = compRegs[0]?.id;

    const existing = existingCounters.get(spec.code);
    if (!existing) {
      if (actualNums.length > 0 && latestRegId) {
        await setDoc(doc(db, 'registration_counters', spec.code), {
          code: spec.code,
          competitionId: spec.competitionId,
          allocatedNumbers: actualNums,
          nextNumber: expectedNext,
          lastRegistrationId: latestRegId,
          updatedAt: serverTimestamp(),
        });
      }
      continue;
    }

    const existingAllocated = Array.isArray(existing.allocatedNumbers)
      ? existing.allocatedNumbers
      : null;
    const arraysMatch =
      existingAllocated !== null &&
      existingAllocated.length === actualNums.length &&
      existingAllocated.every((val, i) => val === actualNums[i]);

    if (!arraysMatch || existing.nextNumber !== expectedNext) {
      await updateDoc(doc(db, 'registration_counters', spec.code), {
        allocatedNumbers: actualNums,
        nextNumber: expectedNext,
        lastRegistrationId:
          latestRegId || existing.lastRegistrationId || 'none',
        updatedAt: serverTimestamp(),
      });
    }
  }
}

export async function updateRegistrationStatusByAdmin(params: {
  registration: PortalRegistrationRecord;
  nextStatus: PortalRegistrationStatus;
  reviewNotes?: string;
  releaseLocksOnCancelOrReject?: boolean;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user?.uid) {
    throw new Error('Administrator authentication required.');
  }

  const { registration, nextStatus, reviewNotes, releaseLocksOnCancelOrReject } =
    params;

  try {
    await updateDoc(doc(db, 'registrations', registration.id), {
      status: nextStatus,
      reviewedBy: (user.email || user.uid).slice(0, 160),
      reviewedAt: serverTimestamp(),
      reviewNotes: (reviewNotes ?? '').trim().slice(0, 400),
      updatedAt: serverTimestamp(),
    });

    if (
      releaseLocksOnCancelOrReject &&
      (nextStatus === 'Rejected' || nextStatus === 'Cancelled')
    ) {
      if (registration.emailLockId) {
        await deleteDoc(doc(db, 'registration_locks', registration.emailLockId)).catch(
          () => {}
        );
      }
      if (registration.schoolLockId) {
        await deleteDoc(doc(db, 'registration_locks', registration.schoolLockId)).catch(
          () => {}
        );
      }
    }
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `registrations/${registration.id}`
    );
  }
}

const VALID_LOCK_ID_REGEX = /^[a-zA-Z0-9_-]{10,160}$/;

function parseFirestoreDeleteErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed?.error) return parsed.error;
    } catch {
      // plain string
    }
    return error.message;
  }
  return 'Unable to delete registration record(s).';
}

async function resolveOwnedLockIdsForDelete(
  registration: PortalRegistrationRecord
): Promise<string[]> {
  const lockIds = new Set<string>();

  if (
    registration.emailLockId &&
    VALID_LOCK_ID_REGEX.test(registration.emailLockId)
  ) {
    lockIds.add(registration.emailLockId);
  } else if (registration.competitionId && registration.participantEmail) {
    const candidateEmailLock = await buildEmailLockId(
      registration.competitionId,
      registration.participantEmail
    );
    try {
      const snap = await getDoc(
        doc(db, 'registration_locks', candidateEmailLock)
      );
      if (
        snap.exists() &&
        (snap.data() as { registrationId?: string }).registrationId ===
          registration.id
      ) {
        lockIds.add(candidateEmailLock);
      }
    } catch {
      // ignore fallback lookup failures
    }
  }

  if (
    registration.schoolLockId &&
    VALID_LOCK_ID_REGEX.test(registration.schoolLockId)
  ) {
    lockIds.add(registration.schoolLockId);
  } else {
    const spec = getCompetitionSpec(registration.competitionId);
    if (spec?.onePerSchool && registration.schoolId) {
      const candidateSchoolLock = buildSchoolLimitLockId(
        registration.competitionId,
        registration.schoolId
      );
      if (VALID_LOCK_ID_REGEX.test(candidateSchoolLock)) {
        try {
          const snap = await getDoc(
            doc(db, 'registration_locks', candidateSchoolLock)
          );
          if (
            snap.exists() &&
            (snap.data() as { registrationId?: string }).registrationId ===
              registration.id
          ) {
            lockIds.add(candidateSchoolLock);
          }
        } catch {
          // ignore fallback lookup failures
        }
      }
    }
  }

  return Array.from(lockIds);
}

export async function deleteRegistrationsBatchByAdmin(
  registrations: PortalRegistrationRecord[]
): Promise<{ deletedCount: number; deletedIds: string[] }> {
  const user = auth.currentUser;
  if (!user?.uid || !user.emailVerified) {
    throw new Error(
      'Verified administrator authentication is required to delete registrations.'
    );
  }

  if (registrations.length === 0) {
    return { deletedCount: 0, deletedIds: [] };
  }

  const deletedIds: string[] = [];
  // Each registration deletes at most 4 docs (registration, email_delivery_status, emailLock, schoolLock).
  // Chunking by 100 guarantees <= 400 operations per Firestore WriteBatch (limit: 500).
  const CHUNK_SIZE = 100;

  for (let i = 0; i < registrations.length; i += CHUNK_SIZE) {
    const chunk = registrations.slice(i, i + CHUNK_SIZE);
    const lockLists = await Promise.all(
      chunk.map((reg) => resolveOwnedLockIdsForDelete(reg))
    );

    const batch = writeBatch(db);
    chunk.forEach((reg, idx) => {
      batch.delete(doc(db, 'registrations', reg.id));
      batch.delete(doc(db, 'email_delivery_status', reg.id));
      for (const lockId of lockLists[idx]) {
        batch.delete(doc(db, 'registration_locks', lockId));
      }
    });

    try {
      await batch.commit();
      deletedIds.push(...chunk.map((r) => r.id));

      const affectedCodes = new Set<CompetitionCode>();
      chunk.forEach((reg) => {
        if (reg.competitionCode) {
          affectedCodes.add(reg.competitionCode);
        }
      });

      for (const code of affectedCodes) {
        const counterRef = doc(db, 'registration_counters', code);
        try {
          const remainingSnap = await getDocs(
            query(
              collection(db, 'registrations'),
              where('competitionCode', '==', code),
              limit(1000)
            )
          );
          const remainingSet = new Set<number>();
          let remainingLastId = '';
          remainingSnap.forEach((d) => {
            const data = d.data() as { registrationCode?: string };
            const num = parseRegistrationSequenceNumber(data.registrationCode);
            if (num !== null) {
              remainingSet.add(num);
            }
            if (!remainingLastId) {
              remainingLastId = d.id;
            }
          });
          const remainingNumbers = Array.from(remainingSet).sort((a, b) => a - b);
          const nextMax =
            remainingNumbers.length > 0 ? Math.max(...remainingNumbers) : 1;

          await runTransaction(db, async (tx) => {
            const cSnap = await tx.get(counterRef);
            if (cSnap.exists()) {
              const cData = cSnap.data() as { lastRegistrationId?: string };
              tx.update(counterRef, {
                allocatedNumbers: remainingNumbers,
                nextNumber: nextMax,
                lastRegistrationId:
                  remainingLastId || cData.lastRegistrationId || 'none',
                updatedAt: serverTimestamp(),
              });
            } else if (remainingNumbers.length > 0 && remainingLastId) {
              const spec = Object.values(COMPETITION_REGISTRATION_SPECS).find(
                (s) => s.code === code
              );
              if (spec) {
                tx.set(counterRef, {
                  code,
                  competitionId: spec.competitionId,
                  allocatedNumbers: remainingNumbers,
                  nextNumber: nextMax,
                  lastRegistrationId: remainingLastId,
                  updatedAt: serverTimestamp(),
                });
              }
            }
          });
        } catch (err) {
          console.warn('Failed to reconcile counter allocatedNumbers on delete:', err);
        }
      }
    } catch (error) {
      try {
        handleFirestoreError(
          error,
          OperationType.DELETE,
          chunk.length === 1
            ? `registrations/${chunk[0].id}`
            : 'registrations (batch)'
        );
      } catch (wrappedErr) {
        throw new Error(parseFirestoreDeleteErrorMessage(wrappedErr));
      }
    }
  }

  return {
    deletedCount: deletedIds.length,
    deletedIds,
  };
}

export async function deleteRegistrationByAdmin(
  registration: PortalRegistrationRecord
): Promise<void> {
  await deleteRegistrationsBatchByAdmin([registration]);
}

function getCreatedAtMillis(raw: unknown): number {
  if (!raw) return 0;
  if (typeof raw === 'string') {
    const ms = Date.parse(raw);
    return Number.isNaN(ms) ? 0 : ms;
  }
  if (typeof raw === 'object' && raw !== null) {
    const maybeTs = raw as { toMillis?: () => number; seconds?: number };
    if (typeof maybeTs.toMillis === 'function') return maybeTs.toMillis();
    if (typeof maybeTs.seconds === 'number') return maybeTs.seconds * 1000;
  }
  return 0;
}

export async function resequenceRegistrationCodesAdmin(): Promise<{
  updatedRegistrations: number;
  totalRegistrations: number;
}> {
  const user = auth.currentUser;
  if (!user?.uid || !user.emailVerified) {
    throw new Error(
      'Verified administrator authentication is required to re-sequence registration IDs.'
    );
  }

  try {
    const [regSnap, counterSnap] = await Promise.all([
      getDocs(query(collection(db, 'registrations'), limit(1000))),
      getDocs(collection(db, 'registration_counters')),
    ]);

    const regsByCode = new Map<CompetitionCode, PortalRegistrationRecord[]>();
    for (const spec of Object.values(COMPETITION_REGISTRATION_SPECS)) {
      regsByCode.set(spec.code, []);
    }

    let totalRegistrations = 0;
    regSnap.forEach((d) => {
      const reg = { ...(d.data() as PortalRegistrationRecord), id: d.id };
      const list = regsByCode.get(reg.competitionCode) ?? [];
      list.push(reg);
      regsByCode.set(reg.competitionCode, list);
      totalRegistrations++;
    });

    const updates: Array<{ id: string; code: string }> = [];
    for (const [compCode, list] of regsByCode.entries()) {
      list.sort((a, b) => {
        const diff = getCreatedAtMillis(a.createdAt) - getCreatedAtMillis(b.createdAt);
        if (diff !== 0) return diff;
        return a.id.localeCompare(b.id);
      });
      list.forEach((reg, idx) => {
        const nextCode = formatRegistrationCode(compCode, idx + 1);
        if (reg.registrationCode !== nextCode) {
          updates.push({ id: reg.id, code: nextCode });
        }
      });
    }

    const CHUNK = 400;
    for (let i = 0; i < updates.length; i += CHUNK) {
      const batch = writeBatch(db);
      for (const item of updates.slice(i, i + CHUNK)) {
        batch.update(doc(db, 'registrations', item.id), {
          registrationCode: item.code,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    const existingCounterIds = new Set<string>();
    counterSnap.forEach((d) => existingCounterIds.add(d.id));

    const counterBatch = writeBatch(db);
    let counterOps = 0;
    for (const spec of Object.values(COMPETITION_REGISTRATION_SPECS)) {
      const list = regsByCode.get(spec.code) ?? [];
      const counterRef = doc(db, 'registration_counters', spec.code);
      if (list.length === 0) {
        if (existingCounterIds.has(spec.code)) {
          counterBatch.delete(counterRef);
          counterOps++;
        }
      } else {
        const allocated = list.map((_, idx) => idx + 1);
        const lastReg = list[list.length - 1];
        counterBatch.set(counterRef, {
          code: spec.code,
          competitionId: spec.competitionId,
          allocatedNumbers: allocated,
          nextNumber: list.length,
          lastRegistrationId: lastReg.id,
          updatedAt: serverTimestamp(),
        });
        counterOps++;
      }
    }
    if (counterOps > 0) {
      await counterBatch.commit();
    }

    return {
      updatedRegistrations: updates.length,
      totalRegistrations,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'registrations');
  }
}

export async function resetAllRegistrationsAndCountersAdmin(): Promise<{
  deletedRegistrations: number;
  deletedLocks: number;
  deletedCounters: number;
}> {
  const user = auth.currentUser;
  if (!user?.uid || !user.emailVerified) {
    throw new Error(
      'Verified administrator authentication is required to reset registrations.'
    );
  }

  let deletedRegistrations = 0;
  let deletedLocks = 0;
  let deletedCounters = 0;

  try {
    while (true) {
      const snap = await getDocs(query(collection(db, 'registrations'), limit(400)));
      if (snap.empty) break;
      const batch = writeBatch(db);
      snap.forEach((d) => {
        batch.delete(d.ref);
        deletedRegistrations++;
      });
      await batch.commit();
      if (snap.size < 400) break;
    }

    while (true) {
      const snap = await getDocs(
        query(collection(db, 'email_delivery_status'), limit(400))
      );
      if (snap.empty) break;
      const batch = writeBatch(db);
      snap.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      if (snap.size < 400) break;
    }

    while (true) {
      const snap = await getDocs(
        query(collection(db, 'registration_locks'), limit(400))
      );
      if (snap.empty) break;
      const batch = writeBatch(db);
      snap.forEach((d) => {
        batch.delete(d.ref);
        deletedLocks++;
      });
      await batch.commit();
      if (snap.size < 400) break;
    }

    const counterSnap = await getDocs(collection(db, 'registration_counters'));
    if (!counterSnap.empty) {
      const batch = writeBatch(db);
      counterSnap.forEach((d) => {
        batch.delete(d.ref);
        deletedCounters++;
      });
      await batch.commit();
    }

    return { deletedRegistrations, deletedLocks, deletedCounters };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'registrations');
  }
}

export async function retryRegistrationEmailByAdmin(
  registration: PortalRegistrationRecord,
  existingEmailStatus: EmailDeliveryStatusRecord | null
): Promise<EmailDeliveryStatusRecord> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Administrator authentication required.');
  }

  const token = await user.getIdToken();
  const res = await fetch('/api/admin/registration/retry-email', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      registrationCode: registration.registrationCode,
      competitionTitle: registration.competitionTitle,
      registrationCategory: registration.registrationCategory,
      participationType: registration.participationType,
      participantName: registration.participantName,
      participantEmail: registration.participantEmail,
      schoolName: registration.schoolName,
      teamName: registration.teamName || undefined,
      competitionSlug: registration.competitionSlug,
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    sent?: boolean;
    configured?: boolean;
    provider?: 'resend' | 'smtp' | 'none';
    error?: string;
  };

  const nextAttempts = (existingEmailStatus?.attempts ?? 0) + 1;
  const nextStatus: EmailDeliveryState =
    res.ok && payload.sent
      ? 'Sent'
      : payload.configured === false
        ? 'Not Configured'
        : 'Failed';
  const nextProvider = payload.provider ?? 'none';
  const nextError =
    nextStatus === 'Sent'
      ? ''
      : (payload.error || `HTTP ${res.status}`).slice(0, 390);

  const ref = doc(db, 'email_delivery_status', registration.id);
  try {
    if (existingEmailStatus) {
      await updateDoc(ref, {
        status: nextStatus,
        provider: nextProvider,
        errorSummary: nextError,
        attempts: nextAttempts,
        lastAttemptAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        registrationId: registration.id,
        status: nextStatus,
        provider: nextProvider,
        errorSummary: nextError,
        attempts: 1,
        lastAttemptAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `email_delivery_status/${registration.id}`
    );
  }

  return {
    registrationId: registration.id,
    status: nextStatus,
    provider: nextProvider,
    errorSummary: nextError,
    attempts: existingEmailStatus ? nextAttempts : 1,
    lastAttemptAt: new Date().toISOString(),
  };
}
