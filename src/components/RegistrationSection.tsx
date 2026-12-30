import {
  ArrowDown,
  ArrowUpRight,
  CheckCircle2,
  ClipboardList,
  Info,
  Lock,
  Plus,
  Trash2,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  registerForCompetition,
  type RegistrationConfirmationPayload,
  type TeamMemberEntry,
} from '../lib/participantApi';
import type { Competition } from '../types/infrax';
import { GuidelinesButton } from './GuidelinesButton';

interface RegistrationSectionProps {
  competition: Competition;
  onRegistered?: (confirmation: RegistrationConfirmationPayload) => void;
}

const BANDARANAYAKA_SCHOOL = 'Bandaranayaka Maha Vidyalaya – Kegalle';

export function RegistrationSection({
  competition,
  onRegistered,
}: RegistrationSectionProps) {
  const [showForm, setShowForm] = useState(false);
  const [showPendingNotice, setShowPendingNotice] = useState(false);

  const isIntraSchoolOnly = competition.category === 'Intra-School';
  const isTeam = competition.participationType === 'Team';
  const requiresFiveMembers =
    competition.slug === 'ict-quiz' || competition.slug === 'debate';
  const gradeOptions =
    competition.slug === 'graphic-design'
      ? ['Grade 9', 'Grade 10', 'Grade 11', 'Grade 12', 'Grade 13']
      : ['Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12', 'Grade 13'];

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [school, setSchool] = useState(isIntraSchoolOnly ? BANDARANAYAKA_SCHOOL : '');
  const [grade, setGrade] = useState(gradeOptions[0]);
  const [contactNumber, setContactNumber] = useState('');
  const [teamName, setTeamName] = useState('');
  const [teamMembers, setTeamMembers] = useState<TeamMemberEntry[]>(() =>
    requiresFiveMembers
      ? [
          { name: '', grade: 'Grade 12' },
          { name: '', grade: 'Grade 12' },
          { name: '', grade: 'Grade 12' },
          { name: '', grade: 'Grade 12' },
          { name: '', grade: 'Grade 12' },
        ]
      : [{ name: '', grade: 'Grade 11' }]
  );

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<RegistrationConfirmationPayload | null>(
    null
  );

  useEffect(() => {
    setShowForm(false);
    setShowPendingNotice(false);
    setFormError(null);
    setConfirmation(null);
    setSchool(competition.category === 'Intra-School' ? BANDARANAYAKA_SCHOOL : '');
    setGrade(competition.slug === 'graphic-design' ? 'Grade 9' : 'Grade 8');
    setTeamName('');
    const five = competition.slug === 'ict-quiz' || competition.slug === 'debate';
    setTeamMembers(
      five
        ? [
            { name: '', grade: 'Grade 12' },
            { name: '', grade: 'Grade 12' },
            { name: '', grade: 'Grade 12' },
            { name: '', grade: 'Grade 12' },
            { name: '', grade: 'Grade 12' },
          ]
        : [{ name: '', grade: 'Grade 11' }]
    );
  }, [competition.id, competition.category, competition.slug]);

  const status = competition.status ?? 'Open';
  const provider =
    competition.registrationProvider ??
    (competition.registrationFormUrl ? 'Tally' : 'InfraX Portal');
  const hasExternalUrl =
    Boolean(competition.registrationFormUrl) && provider !== 'InfraX Portal';
  const isClosed = status === 'Closed';
  const isOpen = status === 'Open';
  const isIntegrated = isOpen && !hasExternalUrl;

  const handleRegisterClick = () => {
    if (isClosed) return;
    if (isOpen) {
      setShowForm((prev) => !prev);
    } else {
      setShowPendingNotice((prev) => !prev);
    }
  };

  const handleTeamMemberChange = (
    idx: number,
    field: 'name' | 'grade',
    value: string
  ) => {
    setTeamMembers((prev) =>
      prev.map((m, i) => (i === idx ? { ...m, [field]: value } : m))
    );
  };

  const handleAddTeamMember = () => {
    if (teamMembers.length >= 5) return;
    setTeamMembers((prev) => [...prev, { name: '', grade: 'Grade 11' }]);
  };

  const handleRemoveTeamMember = (idx: number) => {
    if (teamMembers.length <= 1 || requiresFiveMembers) return;
    setTeamMembers((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmitRegistration = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);

    try {
      const payload = {
        competitionId: competition.id,
        fullName,
        email,
        school: isIntraSchoolOnly ? BANDARANAYAKA_SCHOOL : school,
        grade,
        contactNumber,
        ...(isTeam
          ? {
              teamName,
              teamMembers,
            }
          : {}),
      };
      const result = await registerForCompetition(payload);
      setConfirmation(result);
      onRegistered?.(result);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Unable to submit competition registration. Please review your details.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const scrollToSubmissions = () => {
    const el = document.getElementById('competition-submissions');
    el?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="border border-white/10 bg-[#111111] p-6 sm:p-8">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="ix-kicker">
            Registration &amp; Guidelines
          </p>
          <h2 className="ix-subsection-title mt-2">
            {isClosed
              ? 'Registration Closed'
              : isIntegrated
                ? 'Official InfraX Competition Registration'
                : isOpen
                  ? `Official ${provider} Registration Open`
                  : 'Registration Opening Soon'}
          </h2>
          <p className="ix-description mt-2 max-w-2xl text-sm">
            {isClosed
              ? `Registrations for ${competition.title} have closed. Registered entrants can submit or check their competition entry below using their Registration ID.`
              : isIntegrated
                ? `Register directly for ${competition.title} without creating an account. You will receive a unique Registration ID to submit your entry and track status.`
                : isOpen
                  ? `Complete the official ${competition.title} registration form hosted via ${provider} and review the competition guidelines PDF before submitting.`
                  : `Registration details and official guidelines for ${competition.title} will become active here once published by the organizing committee.`}
          </p>
          {(competition.eligibilityNote || competition.category === 'Intra-School') && (
            <p className="mt-2.5 font-sans text-xs font-medium text-white/85">
              Eligibility:{' '}
              <span className="text-[#AEDD00]">
                {competition.eligibilityNote || 'Students of Bandaranayaka Maha Vidyalaya only'}
              </span>{' '}
              · {competition.participationType}
              {competition.eligibleGrades ? ` · ${competition.eligibleGrades}` : ''}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-start shrink-0">
          <button
            type="button"
            disabled={isClosed}
            onClick={handleRegisterClick}
            className={`inline-flex min-h-[48px] items-center justify-center gap-2.5 px-7 py-3.5 font-sans text-sm font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 ${
              isClosed
                ? 'cursor-not-allowed border border-white/15 bg-[#0A0A0A] text-white/40'
                : 'bg-[#AEDD00] text-[#050505] hover:bg-[#c2f216]'
            }`}
          >
            {isClosed ? (
              <>
                <Lock className="h-4 w-4" />
                <span>Registration Closed</span>
              </>
            ) : (
              <>
                <ClipboardList className="h-4 w-4" />
                <span>{showForm ? 'Hide Registration Form' : 'Register Now'}</span>
              </>
            )}
          </button>

          <GuidelinesButton
            competitionTitle={competition.title}
            pdfUrl={competition.guidelinesPdfUrl}
            docId={competition.guidelinesDocId}
          />
        </div>
      </div>

      {/* Pending Registration Notice when status is Coming Soon */}
      {!isClosed && !isOpen && showPendingNotice && (
        <div
          role="status"
          className="mt-6 flex flex-col gap-3 border border-[#AEDD00]/35 bg-[#050505] p-5 sm:flex-row sm:items-start"
        >
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#AEDD00]" />
          <div className="space-y-1.5 text-sm">
            <p className="font-semibold text-white">
              Registration Form Pending Publication
            </p>
            <p className="text-[#A0A0A0] leading-relaxed">
              The official <strong className="text-white">{competition.title}</strong>{' '}
              registration form has not opened yet. Once opened, clicking Register Now
              will display the registration form directly.
            </p>
          </div>
        </div>
      )}

      {/* Integrated Account-Free InfraX Registration Form */}
      {isIntegrated && showForm && (
        <div className="mt-6 border-t border-white/10 pt-6">
          {confirmation ? (
            <div className="border border-[#AEDD00]/50 bg-[#050505] p-6 sm:p-7">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#AEDD00]" />
                <div className="min-w-0 flex-1">
                  <p className="ix-kicker">
                    Registration Confirmed
                  </p>
                  <h3 className="ix-subsection-title mt-1">
                    {confirmation.competitionTitle}
                  </h3>
                  <p className="ix-description mt-2 text-sm">
                    Your registration has been recorded without requiring an account or password.{' '}
                    {confirmation.confirmationEmailSent
                      ? `A confirmation email has been sent to ${confirmation.email}.`
                      : `Keep your Registration ID below together with ${confirmation.email} to submit your entry or check submission status.`}
                  </p>

                  <dl className="mt-5 grid grid-cols-1 gap-4 border border-white/10 bg-[#111111] p-4 sm:grid-cols-2">
                    <div>
                      <dt className="ix-label text-xs">
                        Registration ID
                      </dt>
                      <dd className="mt-1 font-display text-lg font-semibold text-[#AEDD00] tabular-nums">
                        {confirmation.registrationCode}
                      </dd>
                    </div>
                    <div>
                      <dt className="ix-label text-xs">
                        Registered Email
                      </dt>
                      <dd className="mt-1 truncate font-sans text-sm font-semibold text-white">
                        {confirmation.email}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-6 flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={scrollToSubmissions}
                      className="ix-btn-primary min-h-[46px] rounded-none px-6 py-3"
                    >
                      <span>Proceed to Entry Submission</span>
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmation(null);
                        setFormError(null);
                      }}
                      className="ix-btn-secondary min-h-[46px] rounded-none bg-[#111111] px-5 py-3"
                    >
                      Register Another Entry
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSubmitRegistration}
              className="space-y-5 border border-white/10 bg-[#050505] p-5 sm:p-7"
            >
              <div className="border-b border-white/10 pb-4">
                <p className="ix-kicker">
                  InfraX Competition Registration · {competition.index}
                </p>
                <p className="mt-1 font-sans text-xs text-[#A0A0A0]">
                  No account or login is required. You can register for multiple InfraX
                  competitions independently using your email address.
                </p>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="border border-red-500/40 bg-red-950/30 px-4 py-3 text-sm text-red-200"
                >
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block font-sans text-xs font-medium text-[#A0A0A0]">
                    Full Name <span className="text-[#AEDD00]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={isTeam ? 'Team Leader / Entrant Full Name' : 'Student Full Name'}
                    className="mt-1.5 min-h-[44px] w-full border border-white/15 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#AEDD00] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-sans text-xs font-medium text-[#A0A0A0]">
                    Email Address <span className="text-[#AEDD00]">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@example.com"
                    className="mt-1.5 min-h-[44px] w-full border border-white/15 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#AEDD00] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-sans text-xs font-medium text-[#A0A0A0]">
                    School <span className="text-[#AEDD00]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    readOnly={isIntraSchoolOnly}
                    value={school}
                    onChange={(e) => setSchool(e.target.value)}
                    placeholder="School Name"
                    className={`mt-1.5 min-h-[44px] w-full border border-white/15 px-3.5 py-2.5 text-sm focus:border-[#AEDD00] focus:outline-none ${
                      isIntraSchoolOnly
                        ? 'bg-[#0A0A0A] text-[#AEDD00] cursor-not-allowed'
                        : 'bg-[#111111] text-white placeholder:text-white/35'
                    }`}
                  />
                  {isIntraSchoolOnly && (
                    <p className="mt-1 text-[11px] text-[#A0A0A0]">
                      Locked to Bandaranayaka Maha Vidyalaya – Kegalle (Intra-School rule).
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-sans text-xs font-medium text-[#A0A0A0]">
                      Grade <span className="text-[#AEDD00]">*</span>
                    </label>
                    <select
                      value={grade}
                      onChange={(e) => setGrade(e.target.value)}
                      className="mt-1.5 min-h-[44px] w-full border border-white/15 bg-[#111111] px-3 py-2.5 text-sm text-white focus:border-[#AEDD00] focus:outline-none"
                    >
                      {gradeOptions.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-sans text-xs font-medium text-[#A0A0A0]">
                      Contact Number
                    </label>
                    <input
                      type="tel"
                      maxLength={30}
                      value={contactNumber}
                      onChange={(e) => setContactNumber(e.target.value)}
                      placeholder="07X XXX XXXX"
                      className="mt-1.5 min-h-[44px] w-full border border-white/15 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#AEDD00] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {isTeam && (
                <div className="space-y-4 border-t border-white/10 pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="ix-kicker">
                        Team Details ({competition.teamSize || 'Team Entry'})
                      </p>
                      <p className="font-sans text-xs text-[#A0A0A0]">
                        {requiresFiveMembers
                          ? 'Enter your team name and all 5 team members.'
                          : 'Enter your team name and 1–5 team members.'}
                      </p>
                    </div>
                    {!requiresFiveMembers && teamMembers.length < 5 && (
                      <button
                        type="button"
                        onClick={handleAddTeamMember}
                        className="ix-btn-secondary min-h-[38px] rounded-none bg-[#111111] px-3 py-1.5 text-xs"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add Member</span>
                      </button>
                    )}
                  </div>

                  <div>
                    <label className="block font-sans text-xs font-medium text-[#A0A0A0]">
                      Team Name <span className="text-[#AEDD00]">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={120}
                      value={teamName}
                      onChange={(e) => setTeamName(e.target.value)}
                      placeholder="Official School Team Name"
                      className="mt-1.5 min-h-[44px] w-full border border-white/15 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#AEDD00] focus:outline-none"
                    />
                  </div>

                  <div className="space-y-2.5">
                    {teamMembers.map((member, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 sm:items-center"
                      >
                        <div className="sm:col-span-7">
                          <input
                            type="text"
                            required
                            value={member.name}
                            onChange={(e) =>
                              handleTeamMemberChange(idx, 'name', e.target.value)
                            }
                            placeholder={`Member ${idx + 1} Full Name`}
                            className="min-h-[42px] w-full border border-white/15 bg-[#111111] px-3 py-2 text-sm text-white placeholder:text-white/35 focus:border-[#AEDD00] focus:outline-none"
                          />
                        </div>
                        <div className="sm:col-span-4">
                          <select
                            value={member.grade || 'Grade 11'}
                            onChange={(e) =>
                              handleTeamMemberChange(idx, 'grade', e.target.value)
                            }
                            className="min-h-[42px] w-full border border-white/15 bg-[#111111] px-3 py-2 text-sm text-white focus:border-[#AEDD00] focus:outline-none"
                          >
                            {gradeOptions.map((g) => (
                              <option key={g} value={g}>
                                {g}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-1 flex justify-end">
                          {!requiresFiveMembers && teamMembers.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveTeamMember(idx)}
                              aria-label={`Remove member ${idx + 1}`}
                              className="inline-flex h-10 w-10 items-center justify-center border border-white/15 bg-[#111111] text-[#A0A0A0] hover:border-red-400 hover:text-red-300"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5">
                <p className="font-sans text-xs text-[#A0A0A0]">
                  One registration per participant email per competition track.
                </p>
                <button
                  type="submit"
                  disabled={submitting}
                  className="ix-btn-primary min-h-[48px] rounded-none px-7 py-3"
                >
                  {submitting ? 'Submitting Registration...' : 'Complete Registration'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Embedded External Tally / Google Form + Direct External Link */}
      {isOpen && hasExternalUrl && showForm && competition.registrationFormUrl && (
        <div className="mt-6 border-t border-white/10 pt-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <span className="font-sans text-xs font-medium text-[#A0A0A0]">
              {provider} Registration Form · {competition.title}
            </span>
            <a
              href={competition.registrationFormUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-sans text-xs font-semibold text-[#AEDD00] hover:underline"
            >
              <span>Open Form in New Tab</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>
          <div className="overflow-hidden border border-white/10 bg-[#050505]">
            <iframe
              src={competition.registrationFormUrl}
              title={`${competition.title} Registration Form`}
              className="h-[640px] w-full border-0"
              loading="lazy"
            />
          </div>
        </div>
      )}
    </div>
  );
}
