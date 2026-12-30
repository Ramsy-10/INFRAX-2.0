import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  GraduationCap,
  Info,
  Loader2,
  Lock,
  Mail,
  Phone,
  Plus,
  Trash2,
  User,
  UserCheck,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CompetitionRequirementsPanel } from '../components/registration/CompetitionRequirementsPanel';
import { SearchableSchoolSelect } from '../components/registration/SearchableSchoolSelect';
import {
  WhatsAppInviteModal,
  WhatsAppLogoIcon,
} from '../components/registration/WhatsAppInviteModal';
import { useSiteData } from '../context/SiteDataContext';
import {
  checkEmailDuplicateAvailable,
  checkSchoolSlotAvailability,
  fetchSchoolSlotsAvailability,
  getCompetitionsForCategory,
  getCompetitionSpec,
  isValidEmailFormat,
  isValidPhoneFormat,
  submitRegistrationToApi,
  validateRegistrationDraft,
  type SubmittedRegistrationResult,
} from '../lib/registrationApi';
import { getWhatsAppGroupInvitations } from '../lib/registrationWhatsapp';
import {
  fetchActiveSchools,
  HOST_SCHOOL_ID,
} from '../lib/schoolDirectoryFirestore';
import {
  SHORT_FILM_PRODUCTION_ROLES,
  type Competition,
  type RegistrationCategory,
  type RegistrationMember,
  type SchoolRecord,
  type ShortFilmProductionRole,
  type TeacherInChargeInfo,
} from '../types/infrax';

function createEmptyMembers(count: number, minGrade: number): RegistrationMember[] {
  return Array.from({ length: count }, () => ({
    name: '',
    grade: minGrade,
    roles: [],
  }));
}

function getGradeOptions(minGrade: number, maxGrade: number): number[] {
  const list: number[] = [];
  for (let g = minGrade; g <= maxGrade; g += 1) {
    list.push(g);
  }
  return list;
}

function getCompetitionTeamSummary(
  compId: string,
  participationType: 'Individual' | 'Team',
  minMembers: number,
  maxMembers: number
): string {
  if (participationType === 'Individual') {
    return 'Individual · 1 student';
  }
  if (compId === 'short-film') {
    return 'Team · 1–10 members';
  }
  if (minMembers === maxMembers) {
    return `Team · ${minMembers} members`;
  }
  return `Team · ${minMembers}–${maxMembers} members`;
}

function validateDateOfBirth(value: string): string | null {
  const clean = value.trim();
  if (!clean) return 'Date of birth is required.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    return 'Enter a valid date of birth.';
  }
  const parsed = new Date(`${clean}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return 'Enter a valid calendar date.';
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (parsed > today) {
    return 'Date of birth cannot be in the future.';
  }
  let age = today.getFullYear() - parsed.getFullYear();
  const monthDiff = today.getMonth() - parsed.getMonth();
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && today.getDate() < parsed.getDate())
  ) {
    age -= 1;
  }
  if (age < 10 || age > 23) {
    return 'Enter a valid student date of birth (ages 10–23).';
  }
  return null;
}

export function RegistrationPage() {
  const { competitions } = useSiteData();
  const [searchParams] = useSearchParams();
  const preselectedCompParam = searchParams.get('competition') || '';
  const preselectedCategoryParam = searchParams.get('category') || '';
  const preselectionAppliedRef = useRef(false);
  const errorAlertRef = useRef<HTMLDivElement>(null);

  // Active Schools state loaded dynamically from backend / Firestore
  const [schools, setSchools] = useState<SchoolRecord[]>([]);
  const [schoolsLoading, setSchoolsLoading] = useState(true);
  const [schoolsError, setSchoolsError] = useState<string | null>(null);

  // Personal Information
  const [fullName, setFullName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');

  // School & Competition Selection
  const [selectedSchoolId, setSelectedSchoolId] = useState('');
  const [category, setCategory] = useState<RegistrationCategory>('Inter-School');
  const [selectedCompetitionId, setSelectedCompetitionId] = useState('');

  // Competition-Specific Details
  const [grade, setGrade] = useState<number>(10);
  const [teamName, setTeamName] = useState('');
  const [teamMembers, setTeamMembers] = useState<RegistrationMember[]>([]);
  const [teacher, setTeacher] = useState<TeacherInChargeInfo>({
    name: '',
    phone: '',
    email: '',
  });

  // Validation UI State
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);

  // Live slot availability for one-per-school tracks
  const [slotTakenMap, setSlotTakenMap] = useState<Record<string, boolean>>({});
  const [checkingSlots, setCheckingSlots] = useState(false);

  // Anti-spam honeypot & double-submit throttle guard
  const [botTrap, setBotTrap] = useState('');
  const lastSubmitAttemptRef = useRef<number>(0);

  // Submission & Feedback State
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedResult, setSubmittedResult] =
    useState<SubmittedRegistrationResult | null>(null);
  const [showWhatsappModal, setShowWhatsappModal] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  const todayIso = useMemo(() => new Date().toISOString().split('T')[0], []);

  useEffect(() => {
    document.title = 'Registration | InfraX 2027';
    window.scrollTo(0, 0);
  }, []);

  // Load only active schools dynamically
  useEffect(() => {
    let cancelled = false;
    setSchoolsLoading(true);
    setSchoolsError(null);

    fetchActiveSchools()
      .then((list) => {
        if (!cancelled) {
          setSchools(list.filter((s) => s.isActive));
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setSchoolsError(
            err instanceof Error
              ? err.message
              : 'Unable to load the School Directory right now.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setSchoolsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const hostSchool = useMemo(
    () =>
      schools.find(
        (s) => s.isActive && (s.isHostSchool || s.id === HOST_SCHOOL_ID)
      ) ?? null,
    [schools]
  );

  // Honor ?competition= and ?category= query params once on load
  useEffect(() => {
    if (preselectionAppliedRef.current) return;
    if (!preselectedCompParam && !preselectedCategoryParam) return;
    if (competitions.length === 0) return;

    const requestedCategory: RegistrationCategory | null =
      preselectedCategoryParam === 'Inter-School' ||
      preselectedCategoryParam === 'Intra-School'
        ? preselectedCategoryParam
        : null;

    if (!preselectedCompParam && requestedCategory) {
      preselectionAppliedRef.current = true;
      setCategory(requestedCategory);
      return;
    }

    const match = competitions.find(
      (c) => c.id === preselectedCompParam || c.slug === preselectedCompParam
    );
    if (!match) return;
    const spec = getCompetitionSpec(match.id);
    if (!spec) return;

    preselectionAppliedRef.current = true;
    const resolvedCategory =
      requestedCategory && spec.allowedCategories.includes(requestedCategory)
        ? requestedCategory
        : spec.allowedCategories[0];

    setCategory(resolvedCategory);
    setSelectedCompetitionId(match.id);
  }, [preselectedCompParam, preselectedCategoryParam, competitions]);

  // If Intra-School is preselected when schools load and no school is picked yet, auto-assign host school
  useEffect(() => {
    if (schoolsLoading || selectedSchoolId) return;
    if (category === 'Intra-School' && hostSchool) {
      setSelectedSchoolId(hostSchool.id);
    }
  }, [schoolsLoading, selectedSchoolId, category, hostSchool]);

  const selectedSchool = useMemo(
    () =>
      schools.find((s) => s.id === selectedSchoolId && s.isActive) ?? null,
    [schools, selectedSchoolId]
  );

  const isHostSchoolSelected = Boolean(
    selectedSchool &&
      (selectedSchool.isHostSchool || selectedSchool.id === HOST_SCHOOL_ID)
  );

  const interCompetitions = useMemo(
    () => getCompetitionsForCategory(competitions, 'Inter-School'),
    [competitions]
  );

  const intraCompetitions = useMemo(
    () => getCompetitionsForCategory(competitions, 'Intra-School'),
    [competitions]
  );

  const eligibleCompetitionsForCategory = useMemo(
    () => getCompetitionsForCategory(competitions, category),
    [competitions, category]
  );

  const selectedCompetition: Competition | null = useMemo(
    () =>
      eligibleCompetitionsForCategory.find(
        (c) => c.id === selectedCompetitionId
      ) ?? null,
    [eligibleCompetitionsForCategory, selectedCompetitionId]
  );

  const selectedSpec = useMemo(
    () =>
      selectedCompetition ? getCompetitionSpec(selectedCompetition.id) : null,
    [selectedCompetition]
  );

  // Live check one-per-school slot availability whenever selected school changes
  useEffect(() => {
    if (!selectedSchool) {
      setSlotTakenMap({});
      return;
    }

    const restricted = interCompetitions.filter(
      (c) => getCompetitionSpec(c.id)?.onePerSchool
    );
    if (restricted.length === 0) {
      setSlotTakenMap({});
      return;
    }

    let cancelled = false;
    setCheckingSlots(true);
    fetchSchoolSlotsAvailability(selectedSchool.id)
      .then((slots) => {
        if (!cancelled) {
          const takenMap: Record<string, boolean> = {};
          for (const comp of restricted) {
            takenMap[comp.id] = slots[comp.id] === false;
          }
          setSlotTakenMap(takenMap);
        }
      })
      .finally(() => {
        if (!cancelled) setCheckingSlots(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedSchool, interCompetitions]);

  // Synchronize eligible grade and team roster when selected competition changes
  useEffect(() => {
    if (!selectedSpec) return;

    setGrade((prev) =>
      prev >= selectedSpec.minGrade && prev <= selectedSpec.maxGrade
        ? prev
        : selectedSpec.minGrade
    );

    if (selectedSpec.participationType === 'Team') {
      const targetCount = selectedSpec.minTeamMembers;
      setTeamMembers((prev) => {
        const clamped = prev.map((m) => ({
          ...m,
          grade:
            m.grade >= selectedSpec.minGrade && m.grade <= selectedSpec.maxGrade
              ? m.grade
              : selectedSpec.minGrade,
          roles: selectedSpec.requiresProductionRoles ? m.roles : [],
        }));

        if (selectedSpec.minTeamMembers === selectedSpec.maxTeamMembers) {
          if (clamped.length === targetCount) return clamped;
          if (clamped.length > targetCount) return clamped.slice(0, targetCount);
          return [
            ...clamped,
            ...createEmptyMembers(
              targetCount - clamped.length,
              selectedSpec.minGrade
            ),
          ];
        }

        if (clamped.length === 0) {
          const initial = createEmptyMembers(1, selectedSpec.minGrade);
          initial[0].name = fullName.trim();
          return initial;
        }
        return clamped;
      });
    } else {
      setTeamMembers([]);
      setTeamName('');
      setTeacher({ name: '', phone: '', email: '' });
    }
  }, [selectedSpec, fullName]);

  const markTouched = (field: string) => {
    setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));
  };

  const shouldShowError = (field: string) =>
    Boolean(touched[field] || submitAttempted);

  // Field-level validations
  const fullNameError = useMemo(() => {
    const clean = fullName.trim();
    if (!clean) return 'Full name is required.';
    if (clean.length < 2 || clean.length > 120) {
      return 'Full name must be between 2 and 120 characters.';
    }
    return null;
  }, [fullName]);

  const dobError = useMemo(() => validateDateOfBirth(dateOfBirth), [dateOfBirth]);

  const phoneError = useMemo(() => {
    const clean = phone.trim();
    if (!clean) return 'WhatsApp number is required.';
    if (!isValidPhoneFormat(clean)) {
      return 'Enter a valid WhatsApp number with at least 9 digits.';
    }
    return null;
  }, [phone]);

  const emailError = useMemo(() => {
    const clean = email.trim();
    if (!clean) return 'Email address is required.';
    if (!isValidEmailFormat(clean) || clean.length > 160) {
      return 'Enter a valid email address (for example, name@example.com).';
    }
    return null;
  }, [email]);

  const schoolError = useMemo(() => {
    if (schoolsLoading) return null;
    if (!selectedSchool || !selectedSchool.isActive) {
      return 'Please select your active school from the directory.';
    }
    return null;
  }, [schoolsLoading, selectedSchool]);

  const competitionError = useMemo(() => {
    if (!selectedCompetition || !selectedSpec) {
      return 'Please select a competition from either category.';
    }
    if (selectedCompetition.status !== 'Open') {
      return `${selectedCompetition.title} registration is currently ${
        selectedCompetition.status || 'unavailable'
      }.`;
    }
    if (category === 'Intra-School' && selectedSchool && !isHostSchoolSelected) {
      return 'Intra-School competitions are exclusive to students of Bandaranayaka Maha Vidyalaya.';
    }
    if (category === 'Inter-School' && slotTakenMap[selectedCompetition.id]) {
      return `${
        selectedSchool?.name ?? 'Your school'
      } already has a registered team for ${selectedCompetition.title}.`;
    }
    return null;
  }, [
    selectedCompetition,
    selectedSpec,
    category,
    selectedSchool,
    isHostSchoolSelected,
    slotTakenMap,
  ]);

  const teamNameError = useMemo(() => {
    if (!selectedSpec || selectedSpec.participationType !== 'Team') return null;
    const clean = teamName.trim();
    if (!clean) return 'Official team name is required.';
    if (clean.length < 2 || clean.length > 120) {
      return 'Team name must be between 2 and 120 characters.';
    }
    return null;
  }, [selectedSpec, teamName]);

  const teacherNameError = useMemo(() => {
    if (!selectedSpec || selectedSpec.teacherInfoMode !== 'required') return null;
    if (teacher.name.trim().length < 2) {
      return 'Teacher-in-Charge full name is required.';
    }
    return null;
  }, [selectedSpec, teacher.name]);

  const teacherPhoneError = useMemo(() => {
    if (!selectedSpec || selectedSpec.teacherInfoMode !== 'required') return null;
    if (!isValidPhoneFormat(teacher.phone)) {
      return 'Enter a valid contact number (at least 9 digits).';
    }
    return null;
  }, [selectedSpec, teacher.phone]);

  const teacherEmailError = useMemo(() => {
    if (!selectedSpec || selectedSpec.teacherInfoMode === 'none') return null;
    if (teacher.email.trim() && !isValidEmailFormat(teacher.email)) {
      return 'Teacher-in-Charge email address format is invalid.';
    }
    return null;
  }, [selectedSpec, teacher.email]);

  const memberFieldErrors = useMemo(() => {
    if (!selectedSpec || selectedSpec.participationType !== 'Team') {
      return [];
    }
    return teamMembers.map((member) => {
      const nameClean = member.name.trim();
      const nameError =
        nameClean.length < 2 || nameClean.length > 120
          ? 'Enter member full name (at least 2 characters).'
          : null;
      const gradeError =
        !Number.isInteger(member.grade) ||
        member.grade < selectedSpec.minGrade ||
        member.grade > selectedSpec.maxGrade
          ? `Grade must be between ${selectedSpec.minGrade} and ${selectedSpec.maxGrade}.`
          : null;
      const rolesError =
        selectedSpec.requiresProductionRoles && member.roles.length === 0
          ? 'Select at least one production role.'
          : null;
      return { nameError, gradeError, rolesError };
    });
  }, [selectedSpec, teamMembers]);

  const handleSelectSchool = (school: SchoolRecord | null) => {
    setFormError(null);
    markTouched('school');
    setSelectedSchoolId(school?.id ?? '');

    if (!school) return;
    const isHost = school.isHostSchool || school.id === HOST_SCHOOL_ID;
    if (!isHost && category === 'Intra-School') {
      setCategory('Inter-School');
      setSelectedCompetitionId('');
    }
  };

  const handleSelectCompetition = (
    comp: Competition,
    targetCategory: RegistrationCategory
  ) => {
    setFormError(null);
    markTouched('competition');

    if (
      targetCategory === 'Intra-School' &&
      selectedSchool &&
      !isHostSchoolSelected
    ) {
      return;
    }

    if (targetCategory === 'Intra-School' && !selectedSchool && hostSchool) {
      setSelectedSchoolId(hostSchool.id);
    }

    setCategory(targetCategory);
    setSelectedCompetitionId(comp.id);

    const spec = getCompetitionSpec(comp.id);
    if (spec && spec.participationType === 'Team') {
      const initialMembers = createEmptyMembers(
        spec.minTeamMembers,
        spec.minGrade
      );
      if (initialMembers[0] && !initialMembers[0].name && fullName.trim()) {
        initialMembers[0].name = fullName.trim();
      }
      setTeamMembers(initialMembers);
    }
  };

  const updateMemberField = (
    idx: number,
    patch: Partial<RegistrationMember>
  ) => {
    setTeamMembers((prev) =>
      prev.map((m, i) => (i === idx ? { ...m, ...patch } : m))
    );
  };

  const toggleMemberRole = (idx: number, role: ShortFilmProductionRole) => {
    markTouched(`member_${idx}_roles`);
    setTeamMembers((prev) =>
      prev.map((m, i) => {
        if (i !== idx) return m;
        const exists = m.roles.includes(role);
        return {
          ...m,
          roles: exists
            ? m.roles.filter((r) => r !== role)
            : [...m.roles, role],
        };
      })
    );
  };

  const addShortFilmMember = () => {
    if (!selectedSpec || teamMembers.length >= selectedSpec.maxTeamMembers) {
      return;
    }
    setTeamMembers((prev) => [
      ...prev,
      { name: '', grade: selectedSpec.minGrade, roles: [] },
    ]);
  };

  const removeShortFilmMember = (idx: number) => {
    if (!selectedSpec || teamMembers.length <= selectedSpec.minTeamMembers) {
      return;
    }
    setTeamMembers((prev) => prev.filter((_, i) => i !== idx));
  };

  const syncLeaderToMemberOne = () => {
    setTeamMembers((prev) => {
      if (prev.length === 0) return prev;
      const copy = [...prev];
      copy[0] = {
        ...copy[0],
        name: fullName.trim() || copy[0].name,
        grade,
      };
      return copy;
    });
    markTouched('member_0_name');
  };

  const focusErrorBanner = (message: string) => {
    setFormError(message);
    window.requestAnimationFrame(() => {
      errorAlertRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    });
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;

    setSubmitAttempted(true);
    setFormError(null);

    if (botTrap.trim() !== '') {
      focusErrorBanner('Automated submission blocked.');
      return;
    }

    const now = Date.now();
    if (now - lastSubmitAttemptRef.current < 3000) {
      focusErrorBanner('Please wait a moment before submitting again.');
      return;
    }

    const firstInlineError =
      fullNameError ||
      dobError ||
      phoneError ||
      emailError ||
      schoolError ||
      competitionError;

    if (firstInlineError) {
      focusErrorBanner(firstInlineError);
      return;
    }

    if (!selectedSchool || !selectedCompetition || !selectedSpec) {
      focusErrorBanner(
        'Please complete Personal Information, School, and Competition Selection.'
      );
      return;
    }

    const draftErrors = validateRegistrationDraft({
      registrationCategory: category,
      school: selectedSchool,
      competition: selectedCompetition,
      participantName: fullName,
      participantEmail: email,
      participantGrade: grade,
      participantPhone: phone,
      teamName,
      teamMembers,
      teacherInCharge: teacher,
    });

    if (draftErrors.length > 0) {
      focusErrorBanner(draftErrors[0]);
      return;
    }

    lastSubmitAttemptRef.current = now;
    setSubmitting(true);

    try {
      // Proactive server checks before final registration write
      if (selectedSpec.onePerSchool) {
        const slotFree = await checkSchoolSlotAvailability(
          selectedCompetition.id,
          selectedSchool.id
        );
        if (!slotFree) {
          setSlotTakenMap((prev) => ({
            ...prev,
            [selectedCompetition.id]: true,
          }));
          focusErrorBanner(
            `${selectedSchool.name} already has a registered team for ${selectedCompetition.title} (maximum one entry per school).`
          );
          setSubmitting(false);
          return;
        }
      }

      const emailFree = await checkEmailDuplicateAvailable(
        selectedCompetition.id,
        email
      );
      if (!emailFree) {
        focusErrorBanner(
          `This email address (${email.trim()}) is already registered for ${selectedCompetition.title}.`
        );
        setSubmitting(false);
        return;
      }

      const result = await submitRegistrationToApi({
        registrationCategory: category,
        school: selectedSchool,
        competition: selectedCompetition,
        participantName: fullName,
        participantEmail: email,
        participantGrade: grade,
        participantPhone: phone,
        teamName,
        teamMembers,
        teacherInCharge: teacher,
      });

      setSubmittedResult(result);
      setShowWhatsappModal(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      focusErrorBanner(
        err instanceof Error
          ? err.message
          : 'Unable to submit registration right now. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyRegistrationId = async () => {
    if (!submittedResult) return;
    const code = submittedResult.registration.registrationCode;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 2200);
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = code;
        ta.setAttribute('readonly', 'true');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        setCopiedId(true);
        window.setTimeout(() => setCopiedId(false), 2200);
      } catch {
        setCopiedId(false);
      }
    }
  };

  const resetForAnotherRegistration = () => {
    setShowWhatsappModal(false);
    setSubmittedResult(null);
    setSelectedCompetitionId('');
    setTeamName('');
    setTeamMembers([]);
    setTeacher({ name: '', phone: '', email: '' });
    setTouched({});
    setSubmitAttempted(false);
    setFormError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const whatsappInvitations = useMemo(() => {
    if (!submittedResult) return [];
    return getWhatsAppGroupInvitations(
      [submittedResult.registration],
      competitions
    );
  }, [submittedResult, competitions]);

  const inputBaseClass =
    'h-[46px] w-full rounded-lg border bg-[#080A09] pr-3.5 pl-10 font-sans text-sm text-white placeholder:text-[#6E756D] transition-all duration-150 focus:border-[#AEDD00] focus:ring-1 focus:ring-[#AEDD00]/25 focus:outline-none';

  const renderCompetitionCard = (
    comp: Competition,
    groupCategory: RegistrationCategory
  ) => {
    const spec = getCompetitionSpec(comp.id);
    const isSelected =
      selectedCompetitionId === comp.id && category === groupCategory;
    const isOpen = comp.status === 'Open';
    const isIntraBlocked =
      groupCategory === 'Intra-School' &&
      Boolean(selectedSchool) &&
      !isHostSchoolSelected;
    const slotTaken =
      groupCategory === 'Inter-School' && Boolean(slotTakenMap[comp.id]);
    const disabled = !isOpen || isIntraBlocked || slotTaken;

    const statusLabel = slotTaken
      ? 'Slot Filled'
      : isIntraBlocked
        ? 'Host School Only'
        : comp.status === 'Open'
          ? 'Open'
          : comp.status || 'Coming Soon';

    const formatSummary = spec
      ? getCompetitionTeamSummary(
          comp.id,
          spec.participationType,
          spec.minTeamMembers,
          spec.maxTeamMembers
        )
      : comp.participationType;

    return (
      <button
        key={`${groupCategory}:${comp.id}`}
        type="button"
        disabled={disabled}
        onClick={() => handleSelectCompetition(comp, groupCategory)}
        aria-pressed={isSelected}
        className={`group relative flex flex-col justify-between rounded-xl border p-4 text-left transition-all duration-150 ${
          disabled
            ? 'cursor-not-allowed border-white/[0.05] bg-[#0B0D0C] opacity-45'
            : isSelected
              ? 'border-[#AEDD00] bg-[#141812] shadow-[0_0_0_1px_rgba(174,221,0,0.22)]'
              : 'border-white/[0.09] bg-[#090B0A] hover:border-white/[0.22] hover:bg-[#0D100E]'
        }`}
      >
        <div>
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-display font-bold tracking-[0.06em] text-[#AEDD00] tabular-nums">
              {spec?.code ?? comp.index}
            </span>
            <span
              className={`font-medium ${
                slotTaken || isIntraBlocked
                  ? 'text-[#8D948B]'
                  : comp.status === 'Open'
                    ? 'text-[#AEDD00]'
                    : comp.status === 'Closed'
                      ? 'text-red-400'
                      : 'text-amber-300'
              }`}
            >
              {statusLabel}
            </span>
          </div>

          <p className="mt-1.5 font-display text-sm font-semibold leading-snug text-white">
            {comp.title}
          </p>

          <p className="mt-1.5 font-sans text-xs text-[#8D948B]">
            {formatSummary}
            {spec ? ` · Grades ${spec.minGrade}–${spec.maxGrade}` : ''}
          </p>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-white/[0.06] pt-2.5 text-[11px]">
          {disabled ? (
            <span className="inline-flex items-center gap-1.5 text-[#7C847B]">
              <Lock className="h-3 w-3 shrink-0" />
              <span>
                {slotTaken
                  ? 'School slot taken'
                  : isIntraBlocked
                    ? 'Bandaranayaka MV only'
                    : `Status: ${comp.status || 'Coming Soon'}`}
              </span>
            </span>
          ) : isSelected ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#AEDD00]">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>Selected Track</span>
            </span>
          ) : (
            <span className="text-[#7C847B] transition-colors group-hover:text-[#D6DAD2]">
              Select track
            </span>
          )}
        </div>
      </button>
    );
  };

  return (
    <main className="min-h-screen bg-[#070908] pt-24 pb-20 text-white sm:pt-28 sm:pb-24">
      <div className="mx-auto w-full max-w-[1180px] px-4 sm:px-6 lg:px-8">
        {/* Back navigation bar */}
        <div className="mb-5 flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#0D100F] px-3.5 py-2 text-xs font-medium text-[#D6DAD2] transition-colors hover:border-white/[0.18] hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Home</span>
          </Link>

          <span className="hidden text-xs font-medium tracking-[0.06em] text-[#7E857D] uppercase sm:inline">
            InfraX&apos;27 · Registration Portal
          </span>
        </div>

        {/* Dark Split-Screen Container (Modeled on Clean Dark Split Auth Portal Reference) */}
        <div className="grid grid-cols-1 overflow-hidden rounded-[22px] border border-white/[0.08] bg-[#101211] shadow-[0_32px_90px_rgba(0,0,0,0.82)] lg:grid-cols-12">
          {/* LEFT BRAND / SUMMARY RAIL */}
          <aside className="relative flex flex-col justify-between overflow-hidden border-b border-white/[0.07] bg-[#0A0C0B] p-6 sm:p-8 lg:col-span-5 lg:border-r lg:border-b-0 lg:p-10 xl:col-span-4">
            {/* Restrained architectural vector accents (Obsidian + InfraX Lime) */}
            <svg
              aria-hidden="true"
              viewBox="0 0 400 720"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
              {/* Top dark architectural loop */}
              <path
                d="M-30,-40 L95,125 C140,185 110,275 35,280 L-50,285"
                fill="none"
                stroke="#151C16"
                strokeWidth="34"
                strokeLinecap="round"
              />
              {/* Top-right subtle lime architectural wedge */}
              <path
                d="M235,-20 C248,65 305,115 375,92 C415,78 415,-10 385,-30 Z"
                fill="#AEDD00"
                fillOpacity="0.16"
              />
              <path
                d="M240,-20 C252,62 308,110 375,88"
                fill="none"
                stroke="#AEDD00"
                strokeOpacity="0.45"
                strokeWidth="1.5"
              />
              {/* Bottom-left restrained lime accent */}
              <path
                d="M-25,525 C28,555 58,615 32,670 C18,698 -22,695 -35,665 Z"
                fill="#AEDD00"
                fillOpacity="0.14"
              />
              <path
                d="M115,740 C98,660 148,595 215,612 C275,627 295,695 268,740 Z"
                fill="#141B15"
              />
            </svg>

            <div className="relative z-10 flex items-center justify-between gap-4">
              <img
                src="/assets/infrax-logo.svg"
                alt="InfraX"
                className="h-6 w-auto object-contain opacity-95"
              />
              <span className="font-sans text-[11px] font-semibold tracking-[0.14em] text-[#AEDD00] uppercase">
                2027 Edition
              </span>
            </div>

            <div className="relative z-10 my-8 lg:my-auto lg:py-12">
              <p className="font-sans text-xs font-semibold tracking-[0.14em] text-[#8D948B] uppercase">
                {submittedResult ? 'Entry Verified' : 'Official Portal'}
              </p>
              <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-white uppercase sm:text-4xl lg:text-[2.75rem] lg:leading-[1.02]">
                {submittedResult ? (
                  <>
                    ENTRY
                    <br />
                    CONFIRMED
                  </>
                ) : (
                  <>
                    NEW
                    <br />
                    REGISTRATION
                  </>
                )}
              </h1>
              <p className="mt-3 max-w-xs font-sans text-xs leading-relaxed text-[#939A91] sm:text-sm">
                {submittedResult
                  ? 'Your registration has been recorded. Keep your Registration ID for event check-in.'
                  : 'Complete your personal, school, and competition details in one streamlined submission.'}
              </p>

              {/* Live Entry Recap Card */}
              <div className="mt-7 rounded-xl border border-white/[0.08] bg-[#101311]/95 p-4">
                <p className="font-sans text-[11px] font-semibold tracking-[0.12em] text-[#AEDD00] uppercase">
                  {submittedResult ? 'Saved Record' : 'Live Entry Summary'}
                </p>

                <dl className="mt-3 space-y-2.5 text-xs">
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="shrink-0 text-[#7E857D]">Participant</dt>
                    <dd className="truncate text-right font-medium text-white">
                      {submittedResult?.registration.participantName ||
                        fullName.trim() ||
                        '—'}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="shrink-0 text-[#7E857D]">School</dt>
                    <dd className="truncate text-right font-medium text-white">
                      {submittedResult?.registration.schoolName ||
                        selectedSchool?.name ||
                        'Not selected'}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="shrink-0 text-[#7E857D]">Category</dt>
                    <dd className="text-right font-medium text-[#D6DAD2]">
                      {submittedResult?.registration.registrationCategory ||
                        (selectedCompetition ? category : '—')}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-3 border-t border-white/[0.07] pt-2.5">
                    <dt className="shrink-0 text-[#7E857D]">Competition</dt>
                    <dd className="truncate text-right font-semibold text-[#AEDD00]">
                      {submittedResult?.registration.competitionTitle ||
                        selectedCompetition?.title ||
                        'None selected'}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            <div className="relative z-10 hidden border-t border-white/[0.07] pt-5 lg:block">
              <p className="font-display text-xs font-semibold text-white">
                ICT Club of Bandaranayaka Maha Vidyalaya
              </p>
              <p className="mt-0.5 font-sans text-[11px] text-[#7E857D]">
                Rethinking What&apos;s Possible.
              </p>
            </div>
          </aside>

          {/* RIGHT PANEL: SINGLE-PAGE REGISTRATION FORM OR CONFIRMATION VIEW */}
          <div className="min-w-0 bg-[#101211] p-5 sm:p-8 lg:col-span-7 lg:p-10 xl:col-span-8">
            {!submittedResult ? (
              <form onSubmit={(e) => void handleSubmit(e)} noValidate>
                {/* Form Header */}
                <header className="border-b border-white/[0.08] pb-6">
                  <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-[1.75rem]">
                    Register for InfraX&apos;27
                  </h2>
                  <p className="mt-1.5 font-sans text-sm text-[#8D948B]">
                    Fill in the sections below to receive your official
                    InfraX 2027 Registration ID.
                  </p>
                </header>

                {formError && (
                  <div
                    ref={errorAlertRef}
                    role="alert"
                    className="mt-6 flex items-start gap-3 rounded-xl border border-red-500/40 bg-red-950/25 px-4 py-3.5 text-sm text-red-200"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="mt-7 space-y-8">
                  {/* SECTION 01: PERSONAL INFORMATION */}
                  <section aria-labelledby="sec-personal-info">
                    <div className="mb-4 flex items-baseline justify-between gap-2">
                      <div>
                        <p className="font-sans text-[11px] font-semibold tracking-[0.12em] text-[#AEDD00] uppercase">
                          01 · Personal Information
                        </p>
                        <h3
                          id="sec-personal-info"
                          className="mt-0.5 font-display text-base font-semibold text-white"
                        >
                          {selectedSpec?.participationType === 'Team'
                            ? 'Team Leader Details'
                            : 'Participant Details'}
                        </h3>
                      </div>
                      <span className="font-sans text-xs text-[#7E857D]">
                        <span className="text-[#AEDD00]">*</span> Required
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {/* Full Name */}
                      <div>
                        <label
                          htmlFor="reg-full-name"
                          className="mb-1.5 block font-sans text-xs font-medium text-[#D6DAD2]"
                        >
                          {selectedSpec?.participationType === 'Team'
                            ? 'Team Leader Full Name'
                            : 'Full Name'}{' '}
                          <span className="text-[#AEDD00]">*</span>
                        </label>
                        <div className="relative">
                          <User
                            aria-hidden="true"
                            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6F766E]"
                          />
                          <input
                            id="reg-full-name"
                            type="text"
                            maxLength={120}
                            autoComplete="name"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            onBlur={() => markTouched('fullName')}
                            aria-invalid={
                              shouldShowError('fullName') &&
                              Boolean(fullNameError)
                            }
                            placeholder="Enter full student name"
                            className={`${inputBaseClass} ${
                              shouldShowError('fullName') && fullNameError
                                ? 'border-red-500/65'
                                : 'border-white/[0.11] hover:border-white/[0.20]'
                            }`}
                          />
                        </div>
                        {shouldShowError('fullName') && fullNameError && (
                          <p className="mt-1.5 text-xs text-red-400">
                            {fullNameError}
                          </p>
                        )}
                      </div>

                      {/* Date of Birth */}
                      <div>
                        <label
                          htmlFor="reg-dob"
                          className="mb-1.5 block font-sans text-xs font-medium text-[#D6DAD2]"
                        >
                          Date of Birth{' '}
                          <span className="text-[#AEDD00]">*</span>
                        </label>
                        <div className="relative">
                          <Calendar
                            aria-hidden="true"
                            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6F766E]"
                          />
                          <input
                            id="reg-dob"
                            type="date"
                            min="2002-01-01"
                            max={todayIso}
                            value={dateOfBirth}
                            onChange={(e) => setDateOfBirth(e.target.value)}
                            onBlur={() => markTouched('dob')}
                            aria-invalid={
                              shouldShowError('dob') && Boolean(dobError)
                            }
                            className={`${inputBaseClass} [color-scheme:dark] ${
                              !dateOfBirth ? 'text-[#6E756D]' : 'text-white'
                            } ${
                              shouldShowError('dob') && dobError
                                ? 'border-red-500/65'
                                : 'border-white/[0.11] hover:border-white/[0.20]'
                            }`}
                          />
                        </div>
                        {shouldShowError('dob') && dobError && (
                          <p className="mt-1.5 text-xs text-red-400">
                            {dobError}
                          </p>
                        )}
                      </div>

                      {/* WhatsApp Number */}
                      <div>
                        <label
                          htmlFor="reg-phone"
                          className="mb-1.5 block font-sans text-xs font-medium text-[#D6DAD2]"
                        >
                          WhatsApp Number{' '}
                          <span className="text-[#AEDD00]">*</span>
                        </label>
                        <div className="relative">
                          <Phone
                            aria-hidden="true"
                            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6F766E]"
                          />
                          <input
                            id="reg-phone"
                            type="tel"
                            maxLength={30}
                            autoComplete="tel"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            onBlur={() => markTouched('phone')}
                            aria-invalid={
                              shouldShowError('phone') && Boolean(phoneError)
                            }
                            placeholder="07X XXX XXXX"
                            className={`${inputBaseClass} ${
                              shouldShowError('phone') && phoneError
                                ? 'border-red-500/65'
                                : 'border-white/[0.11] hover:border-white/[0.20]'
                            }`}
                          />
                        </div>
                        {shouldShowError('phone') && phoneError && (
                          <p className="mt-1.5 text-xs text-red-400">
                            {phoneError}
                          </p>
                        )}
                      </div>

                      {/* Email Address */}
                      <div>
                        <label
                          htmlFor="reg-email"
                          className="mb-1.5 block font-sans text-xs font-medium text-[#D6DAD2]"
                        >
                          Email Address{' '}
                          <span className="text-[#AEDD00]">*</span>
                        </label>
                        <div className="relative">
                          <Mail
                            aria-hidden="true"
                            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6F766E]"
                          />
                          <input
                            id="reg-email"
                            type="email"
                            maxLength={160}
                            autoComplete="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            onBlur={() => markTouched('email')}
                            aria-invalid={
                              shouldShowError('email') && Boolean(emailError)
                            }
                            placeholder="student@example.com"
                            className={`${inputBaseClass} ${
                              shouldShowError('email') && emailError
                                ? 'border-red-500/65'
                                : 'border-white/[0.11] hover:border-white/[0.20]'
                            }`}
                          />
                        </div>
                        {shouldShowError('email') && emailError && (
                          <p className="mt-1.5 text-xs text-red-400">
                            {emailError}
                          </p>
                        )}
                      </div>
                    </div>
                  </section>

                  {/* SECTION 02: SCHOOL INFORMATION */}
                  <section
                    aria-labelledby="sec-school-info"
                    className="border-t border-white/[0.08] pt-7"
                  >
                    <div className="mb-4">
                      <p className="font-sans text-[11px] font-semibold tracking-[0.12em] text-[#AEDD00] uppercase">
                        02 · School Information
                      </p>
                      <h3
                        id="sec-school-info"
                        className="mt-0.5 font-display text-base font-semibold text-white"
                      >
                        Verified School Directory{' '}
                        <span className="text-[#AEDD00]">*</span>
                      </h3>
                    </div>

                    <SearchableSchoolSelect
                      schools={schools}
                      selectedSchoolId={selectedSchoolId}
                      loading={schoolsLoading}
                      error={schoolsError}
                      fieldError={
                        shouldShowError('school') ? schoolError : null
                      }
                      onSelectSchool={handleSelectSchool}
                      onBlur={() => markTouched('school')}
                    />
                  </section>

                  {/* SECTION 03: COMPETITION SELECTION */}
                  <section
                    aria-labelledby="sec-competition-select"
                    className="border-t border-white/[0.08] pt-7"
                  >
                    <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
                      <div>
                        <p className="font-sans text-[11px] font-semibold tracking-[0.12em] text-[#AEDD00] uppercase">
                          03 · Competition Selection
                        </p>
                        <h3
                          id="sec-competition-select"
                          className="mt-0.5 font-display text-base font-semibold text-white"
                        >
                          Choose Your Category &amp; Event{' '}
                          <span className="text-[#AEDD00]">*</span>
                        </h3>
                      </div>
                      {checkingSlots && selectedSchool && (
                        <span className="font-sans text-xs text-[#8D948B]">
                          Checking school slots...
                        </span>
                      )}
                    </div>

                    <div className="space-y-6">
                      {/* Inter-School Competitions */}
                      <div>
                        <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
                          <h4 className="font-display text-xs font-bold tracking-[0.1em] text-[#D6DAD2] uppercase">
                            Inter-School Competitions
                          </h4>
                          <span className="font-sans text-[11px] text-[#7E857D]">
                            Open to invited active schools
                          </span>
                        </div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {interCompetitions.map((comp) =>
                            renderCompetitionCard(comp, 'Inter-School')
                          )}
                        </div>
                      </div>

                      {/* Intra-School Competitions */}
                      <div>
                        <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
                          <h4 className="font-display text-xs font-bold tracking-[0.1em] text-[#D6DAD2] uppercase">
                            Intra-School Competitions
                          </h4>
                          <span className="font-sans text-[11px] text-[#7E857D]">
                            Exclusively Bandaranayaka Maha Vidyalaya
                          </span>
                        </div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {intraCompetitions.map((comp) =>
                            renderCompetitionCard(comp, 'Intra-School')
                          )}
                        </div>
                      </div>
                    </div>

                    {shouldShowError('competition') && competitionError && (
                      <p className="mt-2.5 text-xs text-red-400">
                        {competitionError}
                      </p>
                    )}
                  </section>

                  {/* SECTION 04: COMPETITION-SPECIFIC INFORMATION (Dynamic) */}
                  {selectedCompetition && selectedSpec && (
                    <section
                      aria-labelledby="sec-comp-specific"
                      className="space-y-6 border-t border-white/[0.08] pt-7"
                    >
                      <div>
                        <p className="font-sans text-[11px] font-semibold tracking-[0.12em] text-[#AEDD00] uppercase">
                          04 · Competition-Specific Information
                        </p>
                        <h3
                          id="sec-comp-specific"
                          className="mt-0.5 font-display text-base font-semibold text-white"
                        >
                          {selectedCompetition.title} · {category}
                        </h3>
                      </div>

                      <CompetitionRequirementsPanel
                        competition={selectedCompetition}
                        spec={selectedSpec}
                        compact
                      />

                      {/* Grade & Team Name Row */}
                      <div
                        className={`grid grid-cols-1 gap-4 ${
                          selectedSpec.participationType === 'Team'
                            ? 'sm:grid-cols-2'
                            : 'sm:grid-cols-1'
                        }`}
                      >
                        <div>
                          <label
                            htmlFor="reg-grade"
                            className="mb-1.5 block font-sans text-xs font-medium text-[#D6DAD2]"
                          >
                            {selectedSpec.participationType === 'Team'
                              ? 'Team Leader Grade'
                              : 'Current Grade'}{' '}
                            <span className="text-[#AEDD00]">*</span>
                          </label>
                          <div className="relative">
                            <GraduationCap
                              aria-hidden="true"
                              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6F766E]"
                            />
                            <select
                              id="reg-grade"
                              value={grade}
                              onChange={(e) => setGrade(Number(e.target.value))}
                              className={`${inputBaseClass} border-white/[0.11] hover:border-white/[0.20]`}
                            >
                              {getGradeOptions(
                                selectedSpec.minGrade,
                                selectedSpec.maxGrade
                              ).map((g) => (
                                <option key={g} value={g}>
                                  Grade {g}
                                </option>
                              ))}
                            </select>
                          </div>
                          <p className="mt-1.5 text-xs text-[#7E857D]">
                            Eligible range: Grade {selectedSpec.minGrade}–
                            {selectedSpec.maxGrade}
                          </p>
                        </div>

                        {selectedSpec.participationType === 'Team' && (
                          <div>
                            <label
                              htmlFor="reg-team-name"
                              className="mb-1.5 block font-sans text-xs font-medium text-[#D6DAD2]"
                            >
                              Official Team Name{' '}
                              <span className="text-[#AEDD00]">*</span>
                            </label>
                            <div className="relative">
                              <Users
                                aria-hidden="true"
                                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6F766E]"
                              />
                              <input
                                id="reg-team-name"
                                type="text"
                                maxLength={120}
                                value={teamName}
                                onChange={(e) => setTeamName(e.target.value)}
                                onBlur={() => markTouched('teamName')}
                                aria-invalid={
                                  shouldShowError('teamName') &&
                                  Boolean(teamNameError)
                                }
                                placeholder="Enter official team name"
                                className={`${inputBaseClass} ${
                                  shouldShowError('teamName') && teamNameError
                                    ? 'border-red-500/65'
                                    : 'border-white/[0.11] hover:border-white/[0.20]'
                                }`}
                              />
                            </div>
                            {shouldShowError('teamName') && teamNameError && (
                              <p className="mt-1.5 text-xs text-red-400">
                                {teamNameError}
                              </p>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Team Roster Section */}
                      {selectedSpec.participationType === 'Team' && (
                        <div className="space-y-4 border-t border-white/[0.07] pt-6">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <h4 className="flex items-center gap-2 font-display text-sm font-semibold text-white">
                                <Users className="h-4 w-4 text-[#AEDD00]" />
                                <span className="tabular-nums">
                                  Team Roster ({teamMembers.length}
                                  {selectedSpec.minTeamMembers ===
                                  selectedSpec.maxTeamMembers
                                    ? ` / ${selectedSpec.maxTeamMembers} Required`
                                    : ` of ${selectedSpec.minTeamMembers}–${selectedSpec.maxTeamMembers}`}
                                  )
                                </span>
                              </h4>
                              <p className="mt-0.5 text-xs text-[#8D948B]">
                                {selectedSpec.requiresProductionRoles
                                  ? 'Add 1–10 members and assign at least one production role per member.'
                                  : `All ${selectedSpec.minTeamMembers} members must be in Grade ${selectedSpec.minGrade}–${selectedSpec.maxGrade}.`}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={syncLeaderToMemberOne}
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#0A0C0B] px-3 py-1.5 text-xs font-medium text-[#D6DAD2] transition-colors hover:border-[#AEDD00]/50 hover:text-white"
                              >
                                <UserCheck className="h-3.5 w-3.5 text-[#AEDD00]" />
                                <span>Use Leader as Member 1</span>
                              </button>

                              {selectedSpec.maxTeamMembers >
                                selectedSpec.minTeamMembers &&
                                teamMembers.length <
                                  selectedSpec.maxTeamMembers && (
                                  <button
                                    type="button"
                                    onClick={addShortFilmMember}
                                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#AEDD00]/45 bg-[#141812] px-3 py-1.5 text-xs font-semibold text-[#AEDD00] transition-colors hover:border-[#AEDD00] hover:bg-[#191F16]"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                    <span>Add Member</span>
                                  </button>
                                )}
                            </div>
                          </div>

                          <div className="space-y-3.5">
                            {teamMembers.map((member, idx) => {
                              const memberErr = memberFieldErrors[idx];
                              const showNameErr =
                                shouldShowError(`member_${idx}_name`) &&
                                Boolean(memberErr?.nameError);
                              const showRoleErr =
                                shouldShowError(`member_${idx}_roles`) &&
                                Boolean(memberErr?.rolesError);

                              return (
                                <div
                                  key={idx}
                                  className="rounded-xl border border-white/[0.09] bg-[#090B0A] p-4"
                                >
                                  <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] pb-2.5">
                                    <span className="font-display text-xs font-bold tracking-[0.08em] text-[#AEDD00] uppercase tabular-nums">
                                      Member {String(idx + 1).padStart(2, '0')}
                                    </span>

                                    {selectedSpec.maxTeamMembers >
                                      selectedSpec.minTeamMembers &&
                                      teamMembers.length >
                                        selectedSpec.minTeamMembers && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            removeShortFilmMember(idx)
                                          }
                                          className="inline-flex items-center gap-1 text-xs font-medium text-red-400 transition-colors hover:text-red-300"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                          <span>Remove</span>
                                        </button>
                                      )}
                                  </div>

                                  <div className="mt-3 grid grid-cols-1 gap-3.5 sm:grid-cols-12">
                                    <div className="sm:col-span-8">
                                      <label
                                        htmlFor={`member-name-${idx}`}
                                        className="mb-1.5 block font-sans text-xs font-medium text-[#D6DAD2]"
                                      >
                                        Member Full Name{' '}
                                        <span className="text-[#AEDD00]">*</span>
                                      </label>
                                      <input
                                        id={`member-name-${idx}`}
                                        type="text"
                                        maxLength={120}
                                        value={member.name}
                                        onChange={(e) =>
                                          updateMemberField(idx, {
                                            name: e.target.value,
                                          })
                                        }
                                        onBlur={() =>
                                          markTouched(`member_${idx}_name`)
                                        }
                                        aria-invalid={showNameErr}
                                        placeholder={`Member ${idx + 1} full name`}
                                        className={`h-[42px] w-full rounded-lg border bg-[#080A09] px-3.5 font-sans text-sm text-white placeholder:text-[#6E756D] transition-all focus:border-[#AEDD00] focus:outline-none ${
                                          showNameErr
                                            ? 'border-red-500/65'
                                            : 'border-white/[0.11]'
                                        }`}
                                      />
                                      {showNameErr && memberErr?.nameError && (
                                        <p className="mt-1 text-xs text-red-400">
                                          {memberErr.nameError}
                                        </p>
                                      )}
                                    </div>

                                    <div className="sm:col-span-4">
                                      <label
                                        htmlFor={`member-grade-${idx}`}
                                        className="mb-1.5 block font-sans text-xs font-medium text-[#D6DAD2]"
                                      >
                                        Grade{' '}
                                        <span className="text-[#AEDD00]">*</span>
                                      </label>
                                      <select
                                        id={`member-grade-${idx}`}
                                        value={member.grade}
                                        onChange={(e) =>
                                          updateMemberField(idx, {
                                            grade: Number(e.target.value),
                                          })
                                        }
                                        className="h-[42px] w-full rounded-lg border border-white/[0.11] bg-[#080A09] px-3 font-sans text-sm text-white focus:border-[#AEDD00] focus:outline-none"
                                      >
                                        {getGradeOptions(
                                          selectedSpec.minGrade,
                                          selectedSpec.maxGrade
                                        ).map((g) => (
                                          <option key={g} value={g}>
                                            Grade {g}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                  </div>

                                  {selectedSpec.requiresProductionRoles && (
                                    <div className="mt-3.5 border-t border-white/[0.06] pt-3">
                                      <div className="flex items-baseline justify-between gap-2">
                                        <span className="font-sans text-xs font-medium text-[#D6DAD2]">
                                          Production Roles{' '}
                                          <span className="text-[#AEDD00]">
                                            *
                                          </span>
                                        </span>
                                        <span
                                          className={`text-[11px] font-medium tabular-nums ${
                                            member.roles.length > 0
                                              ? 'text-[#AEDD00]'
                                              : 'text-[#7E857D]'
                                          }`}
                                        >
                                          {member.roles.length > 0
                                            ? `${member.roles.length} selected`
                                            : 'Select 1 or more'}
                                        </span>
                                      </div>

                                      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                                        {SHORT_FILM_PRODUCTION_ROLES.map(
                                          (role) => {
                                            const checked =
                                              member.roles.includes(role);
                                            return (
                                              <label
                                                key={role}
                                                className={`flex min-h-[38px] cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                                                  checked
                                                    ? 'border-[#AEDD00]/75 bg-[#151912] font-medium text-white'
                                                    : 'border-white/[0.09] bg-[#0D100E] text-[#C5CAC2] hover:border-white/[0.2]'
                                                }`}
                                              >
                                                <input
                                                  type="checkbox"
                                                  checked={checked}
                                                  onChange={() =>
                                                    toggleMemberRole(idx, role)
                                                  }
                                                  className="h-3.5 w-3.5 shrink-0 accent-[#AEDD00]"
                                                />
                                                <span className="truncate">
                                                  {role}
                                                </span>
                                              </label>
                                            );
                                          }
                                        )}
                                      </div>

                                      {showRoleErr && memberErr?.rolesError && (
                                        <p className="mt-1.5 text-xs text-red-400">
                                          {memberErr.rolesError}
                                        </p>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          {/* Teacher-in-Charge */}
                          {selectedSpec.teacherInfoMode !== 'none' && (
                            <div className="space-y-3.5 border-t border-white/[0.07] pt-5">
                              <div>
                                <h4 className="font-display text-sm font-semibold text-white">
                                  Teacher-in-Charge{' '}
                                  <span className="font-sans text-xs font-normal text-[#8D948B]">
                                    (
                                    {selectedSpec.teacherInfoMode === 'required'
                                      ? 'Required'
                                      : 'Optional'}
                                    )
                                  </span>
                                </h4>
                                <p className="mt-0.5 text-xs text-[#7E857D]">
                                  School teacher supervising your participating
                                  team.
                                </p>
                              </div>

                              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                                <div>
                                  <label
                                    htmlFor="reg-teacher-name"
                                    className="mb-1.5 block font-sans text-xs font-medium text-[#D6DAD2]"
                                  >
                                    Full Name{' '}
                                    {selectedSpec.teacherInfoMode ===
                                      'required' && (
                                      <span className="text-[#AEDD00]">*</span>
                                    )}
                                  </label>
                                  <input
                                    id="reg-teacher-name"
                                    type="text"
                                    maxLength={120}
                                    value={teacher.name}
                                    onChange={(e) =>
                                      setTeacher({
                                        ...teacher,
                                        name: e.target.value,
                                      })
                                    }
                                    onBlur={() => markTouched('teacherName')}
                                    aria-invalid={
                                      shouldShowError('teacherName') &&
                                      Boolean(teacherNameError)
                                    }
                                    placeholder="Teacher name"
                                    className={`h-[44px] w-full rounded-lg border bg-[#080A09] px-3.5 font-sans text-sm text-white placeholder:text-[#6E756D] focus:border-[#AEDD00] focus:outline-none ${
                                      shouldShowError('teacherName') &&
                                      teacherNameError
                                        ? 'border-red-500/65'
                                        : 'border-white/[0.11]'
                                    }`}
                                  />
                                  {shouldShowError('teacherName') &&
                                    teacherNameError && (
                                      <p className="mt-1 text-xs text-red-400">
                                        {teacherNameError}
                                      </p>
                                    )}
                                </div>

                                <div>
                                  <label
                                    htmlFor="reg-teacher-phone"
                                    className="mb-1.5 block font-sans text-xs font-medium text-[#D6DAD2]"
                                  >
                                    Contact Number{' '}
                                    {selectedSpec.teacherInfoMode ===
                                      'required' && (
                                      <span className="text-[#AEDD00]">*</span>
                                    )}
                                  </label>
                                  <input
                                    id="reg-teacher-phone"
                                    type="tel"
                                    maxLength={30}
                                    value={teacher.phone}
                                    onChange={(e) =>
                                      setTeacher({
                                        ...teacher,
                                        phone: e.target.value,
                                      })
                                    }
                                    onBlur={() => markTouched('teacherPhone')}
                                    aria-invalid={
                                      shouldShowError('teacherPhone') &&
                                      Boolean(teacherPhoneError)
                                    }
                                    placeholder="07X XXX XXXX"
                                    className={`h-[44px] w-full rounded-lg border bg-[#080A09] px-3.5 font-sans text-sm text-white placeholder:text-[#6E756D] focus:border-[#AEDD00] focus:outline-none ${
                                      shouldShowError('teacherPhone') &&
                                      teacherPhoneError
                                        ? 'border-red-500/65'
                                        : 'border-white/[0.11]'
                                    }`}
                                  />
                                  {shouldShowError('teacherPhone') &&
                                    teacherPhoneError && (
                                      <p className="mt-1 text-xs text-red-400">
                                        {teacherPhoneError}
                                      </p>
                                    )}
                                </div>

                                <div>
                                  <label
                                    htmlFor="reg-teacher-email"
                                    className="mb-1.5 block font-sans text-xs font-medium text-[#D6DAD2]"
                                  >
                                    Email (Optional)
                                  </label>
                                  <input
                                    id="reg-teacher-email"
                                    type="email"
                                    maxLength={160}
                                    value={teacher.email}
                                    onChange={(e) =>
                                      setTeacher({
                                        ...teacher,
                                        email: e.target.value,
                                      })
                                    }
                                    onBlur={() => markTouched('teacherEmail')}
                                    aria-invalid={
                                      shouldShowError('teacherEmail') &&
                                      Boolean(teacherEmailError)
                                    }
                                    placeholder="teacher@school.lk"
                                    className={`h-[44px] w-full rounded-lg border bg-[#080A09] px-3.5 font-sans text-sm text-white placeholder:text-[#6E756D] focus:border-[#AEDD00] focus:outline-none ${
                                      shouldShowError('teacherEmail') &&
                                      teacherEmailError
                                        ? 'border-red-500/65'
                                        : 'border-white/[0.11]'
                                    }`}
                                  />
                                  {shouldShowError('teacherEmail') &&
                                    teacherEmailError && (
                                      <p className="mt-1 text-xs text-red-400">
                                        {teacherEmailError}
                                      </p>
                                    )}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </section>
                  )}

                  {/* Honeypot anti-spam trap */}
                  <input
                    type="text"
                    name="website_url_confirm"
                    value={botTrap}
                    onChange={(e) => setBotTrap(e.target.value)}
                    tabIndex={-1}
                    autoComplete="off"
                    aria-hidden="true"
                    className="pointer-events-none absolute -left-[9999px] h-0 w-0 overflow-hidden opacity-0"
                  />

                  {/* Submit Section */}
                  <div className="space-y-4 border-t border-white/[0.08] pt-6">
                    <div className="flex items-start gap-2.5 text-xs leading-relaxed text-[#7E857D]">
                      <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#AEDD00]" />
                      <span>
                        By registering, you confirm that all participant names,
                        grades, and school details comply with official InfraX
                        2027 competition guidelines.
                      </span>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting || schoolsLoading}
                      className="flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-xl bg-[#AEDD00] px-6 py-3 font-display text-sm font-bold tracking-[0.04em] text-[#080A09] uppercase shadow-[0_8px_28px_rgba(174,221,0,0.22)] transition-all duration-150 hover:bg-[#BEEB1A] hover:shadow-[0_12px_34px_rgba(174,221,0,0.3)] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Submitting Registration...</span>
                        </>
                      ) : (
                        <>
                          <span>Complete Registration</span>
                          <ArrowRight className="h-4 w-4" />
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </form>
            ) : (
              /* REGISTRATION SUCCESSFUL CONFIRMATION VIEW */
              <section
                aria-label="Registration Confirmation"
                className="space-y-6"
              >
                <div className="flex items-start gap-3.5 border-b border-white/[0.08] pb-6">
                  <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#AEDD00] text-[#080A09]">
                    <CheckCircle2 className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="font-sans text-xs font-semibold tracking-[0.12em] text-[#AEDD00] uppercase">
                      Registration Successful
                    </p>
                    <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-white sm:text-[1.75rem]">
                      {submittedResult.registration.competitionTitle}
                    </h2>
                    <p className="mt-1 font-sans text-sm text-[#939A91]">
                      Your entry has been saved permanently in the InfraX 2027
                      portal.
                    </p>
                  </div>
                </div>

                {/* Copyable Registration Code */}
                <div className="rounded-xl border border-[#AEDD00]/40 bg-[#090B0A] p-5">
                  <p className="font-sans text-[11px] font-semibold tracking-[0.12em] text-[#8D948B] uppercase">
                    Official InfraX 2027 Registration ID
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-4">
                    <p className="font-display text-2xl font-bold tracking-wider text-[#AEDD00] tabular-nums sm:text-3xl">
                      {submittedResult.registration.registrationCode}
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleCopyRegistrationId()}
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#AEDD00] px-4 py-2 font-sans text-xs font-bold tracking-[0.04em] text-[#080A09] uppercase transition-colors hover:bg-[#BEEB1A]"
                    >
                      {copiedId ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>Copied ID</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copy Registration ID</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="mt-2.5 text-xs text-[#7E857D]">
                    Keep this reference number for event check-in, verification,
                    and competition submissions.
                  </p>
                </div>

                {/* Email Delivery Status */}
                <div
                  className={`rounded-xl border p-4 ${
                    submittedResult.emailResult.status === 'Sent'
                      ? 'border-[#AEDD00]/30 bg-[#0B0E0A]'
                      : 'border-amber-400/30 bg-[#0D0B08]'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <Mail
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        submittedResult.emailResult.status === 'Sent'
                          ? 'text-[#AEDD00]'
                          : 'text-amber-300'
                      }`}
                    />
                    <div className="min-w-0 flex-1 text-xs leading-relaxed">
                      <p className="font-display text-sm font-semibold text-white">
                        Email Delivery:{' '}
                        <span
                          className={
                            submittedResult.emailResult.status === 'Sent'
                              ? 'text-[#AEDD00]'
                              : 'text-amber-300'
                          }
                        >
                          {submittedResult.emailResult.status === 'Sent'
                            ? 'Confirmation Email Sent'
                            : 'Pending Delivery'}
                        </span>
                      </p>
                      <p className="mt-1 text-[#939A91]">
                        {submittedResult.emailResult.status === 'Sent'
                          ? `Your Registration ID and summary were sent to ${submittedResult.registration.participantEmail}.`
                          : `Your registration is saved. Email confirmation to ${submittedResult.registration.participantEmail} is queued for retry — keep your Registration ID above.`}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Summary Grid */}
                <dl className="grid grid-cols-1 gap-4 border-y border-white/[0.08] py-5 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-[#7E857D]">
                      Category &amp; Format
                    </dt>
                    <dd className="mt-1 font-medium text-white">
                      {submittedResult.registration.registrationCategory} ·{' '}
                      {submittedResult.registration.participationType}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#7E857D]">School</dt>
                    <dd className="mt-1 font-medium text-white">
                      {submittedResult.registration.schoolName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#7E857D]">
                      {submittedResult.registration.participationType === 'Team'
                        ? 'Team Leader'
                        : 'Participant'}
                    </dt>
                    <dd className="mt-1 font-medium text-white">
                      {submittedResult.registration.participantName} (Grade{' '}
                      {submittedResult.registration.participantGrade})
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#7E857D]">Registered Email</dt>
                    <dd className="mt-1 truncate font-medium text-white">
                      {submittedResult.registration.participantEmail}
                    </dd>
                  </div>
                  {submittedResult.registration.participationType === 'Team' &&
                    submittedResult.registration.teamName && (
                      <div>
                        <dt className="text-xs text-[#7E857D]">Team Name</dt>
                        <dd className="mt-1 font-medium text-white">
                          {submittedResult.registration.teamName}
                        </dd>
                      </div>
                    )}
                  <div>
                    <dt className="text-xs text-[#7E857D]">
                      Verification Status
                    </dt>
                    <dd className="mt-1 font-semibold text-amber-300">
                      {submittedResult.registration.status}
                    </dd>
                  </div>
                </dl>

                {/* Official WhatsApp Group Notice */}
                {whatsappInvitations.length > 0 && (
                  <div className="rounded-xl border border-[#25D366]/35 bg-[#0A0D0B] p-5">
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#25D366]/40 bg-[#25D366]/15 text-[#25D366]">
                        <WhatsAppLogoIcon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-sans text-[11px] font-semibold tracking-[0.12em] text-[#AEDD00] uppercase">
                          Official Announcements
                        </p>
                        <h3 className="mt-1 font-display text-base font-semibold text-white">
                          Join the Official WhatsApp Group
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-[#939A91]">
                          All upcoming competition announcements, briefings, and
                          submission instructions are shared directly through
                          this group.
                        </p>
                        <div className="mt-4 flex flex-wrap items-center gap-3">
                          {whatsappInvitations.map((invite) => (
                            <div
                              key={invite.key}
                              className="flex flex-wrap items-center gap-2.5"
                            >
                              <a
                                href={invite.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-[#1CA64C] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#20B856]"
                              >
                                <WhatsAppLogoIcon className="h-4 w-4 shrink-0" />
                                <span>
                                  {whatsappInvitations.length > 1
                                    ? `Join ${invite.categoryLabel} Group`
                                    : 'Join WhatsApp Group'}
                                </span>
                              </a>
                              {whatsappInvitations.length === 1 && (
                                <span className="text-xs text-[#7E857D]">
                                  {invite.networkName}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Link
                    to={`/competitions/${submittedResult.registration.competitionSlug}`}
                    className="ix-btn-primary px-5 py-2.5"
                  >
                    <span>View Guidelines</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <button
                    type="button"
                    onClick={resetForAnotherRegistration}
                    className="ix-btn-secondary px-5 py-2.5"
                  >
                    Register Another Entry
                  </button>
                  <Link to="/competitions" className="ix-btn-ghost">
                    All Competitions
                  </Link>
                </div>
              </section>
            )}
          </div>
        </div>
      </div>

      {submittedResult && (
        <WhatsAppInviteModal
          isOpen={showWhatsappModal}
          invitations={whatsappInvitations}
          registrationCode={submittedResult.registration.registrationCode}
          competitionTitle={submittedResult.registration.competitionTitle}
          onClose={() => setShowWhatsappModal(false)}
        />
      )}
    </main>
  );
}
