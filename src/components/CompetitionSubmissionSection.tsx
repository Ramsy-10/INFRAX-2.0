import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Download,
  ExternalLink,
  FileCheck2,
  FileUp,
  Info,
  Link2,
  Search,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  fetchPublicCompetitionInfo,
  getSignedSubmissionDownloadUrl,
  lookupCompetitionSubmission,
  submitCompetitionEntryWithoutAccount,
  type CompetitionAnnouncement,
  type CompetitionSubmissionSettings,
  type SubmissionLookupRegistration,
} from '../lib/participantApi';
import type { Competition } from '../types/infrax';

interface CompetitionSubmissionSectionProps {
  competition: Competition;
  prefillRegistrationCode?: string | null;
  prefillEmail?: string | null;
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return 'To Be Announced';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Colombo',
  }).format(d);
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function CompetitionSubmissionSection({
  competition,
  prefillRegistrationCode = null,
  prefillEmail = null,
}: CompetitionSubmissionSectionProps) {
  const [settings, setSettings] = useState<CompetitionSubmissionSettings | null>(null);
  const [announcements, setAnnouncements] = useState<CompetitionAnnouncement[]>([]);

  const [registrationCode, setRegistrationCode] = useState(prefillRegistrationCode ?? '');
  const [email, setEmail] = useState(prefillEmail ?? '');
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [verifiedReg, setVerifiedReg] = useState<SubmissionLookupRegistration | null>(null);

  const [linkUrl, setLinkUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitBanner, setSubmitBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    setVerifiedReg(null);
    setLookupError(null);
    setSubmitBanner(null);
    setFile(null);
    setLinkUrl('');
    setNotes('');
  }, [competition.id]);

  useEffect(() => {
    if (prefillRegistrationCode) {
      setRegistrationCode(prefillRegistrationCode);
    }
    if (prefillEmail) {
      setEmail(prefillEmail);
    }
  }, [prefillRegistrationCode, prefillEmail]);

  useEffect(() => {
    let cancelled = false;
    fetchPublicCompetitionInfo(competition.id)
      .then((info) => {
        if (!cancelled) {
          setSettings(info.settings);
          setAnnouncements(info.announcements);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSettings(null);
          setAnnouncements([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [competition.id]);

  const handleLookup = async (e: FormEvent) => {
    e.preventDefault();
    setLookupError(null);
    setSubmitBanner(null);
    setLookingUp(true);

    try {
      const reg = await lookupCompetitionSubmission({
        competitionId: competition.id,
        registrationCode,
        email,
      });
      setVerifiedReg(reg);
      setLinkUrl(reg.submission?.linkUrl ?? '');
      setNotes(reg.submission?.notes ?? '');
      setFile(null);
    } catch (err) {
      setVerifiedReg(null);
      setLookupError(
        err instanceof Error
          ? err.message
          : 'Unable to verify registration details.'
      );
    } finally {
      setLookingUp(false);
    }
  };

  const handleEntrySubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!verifiedReg) return;
    setSubmitBanner(null);
    setSubmitting(true);

    try {
      const res = await submitCompetitionEntryWithoutAccount({
        competitionId: competition.id,
        registrationCode: verifiedReg.registrationCode,
        email,
        linkUrl,
        notes,
        file,
      });
      setVerifiedReg((prev) =>
        prev
          ? {
              ...prev,
              submission: res.submission,
            }
          : prev
      );
      setFile(null);
      setSubmitBanner({
        type: 'success',
        text: `Your ${competition.title} submission has been saved successfully.`,
      });
    } catch (err) {
      setSubmitBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save submission.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const effectiveSettings = verifiedReg?.submissionSettings ?? settings;
  const deadlinePassed = Boolean(
    effectiveSettings?.submissionDeadlineIso &&
      !Number.isNaN(Date.parse(effectiveSettings.submissionDeadlineIso)) &&
      Date.now() > Date.parse(effectiveSettings.submissionDeadlineIso)
  );
  const existingSub = verifiedReg?.submission ?? null;
  const canSubmitOrReplace = Boolean(
    verifiedReg &&
      verifiedReg.status !== 'Cancelled' &&
      (effectiveSettings?.submissionOpen ?? true) &&
      !deadlinePassed &&
      (!existingSub ||
        (existingSub.allowReplace && (effectiveSettings?.allowReplacement ?? true)))
  );

  return (
    <section
      id="competition-submissions"
      aria-labelledby="submission-portal-heading"
      className="border border-white/10 bg-[#111111] p-6 sm:p-8"
    >
      <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-6 lg:flex-row lg:items-end">
        <div>
          <p className="ix-kicker">
            Online Submission &amp; Status
          </p>
          <h2
            id="submission-portal-heading"
            className="ix-subsection-title mt-2"
          >
            Submit Competition Entry
          </h2>
          <p className="ix-description mt-2 max-w-2xl text-sm">
            Already registered for {competition.title}? Verify your Registration ID and
            registered email address below to upload your entry or check submission status
            — no account or login required.
          </p>
        </div>

        <div className="shrink-0 border border-white/10 bg-[#050505] px-4 py-3 text-xs">
          <span className="ix-label block text-xs">
            Submission Deadline
          </span>
          <span className="mt-1 block font-sans text-sm font-semibold text-white tabular-nums">
            {effectiveSettings?.submissionDeadlineIso
              ? `${formatDateTime(effectiveSettings.submissionDeadlineIso)} (SLST)`
              : competition.submissionDeadline || 'To Be Announced'}
          </span>
        </div>
      </div>

      {effectiveSettings?.submissionInstructions && (
        <div className="mt-5 flex items-start gap-2.5 border border-white/10 bg-[#050505] p-4 text-xs leading-relaxed text-[#A0A0A0]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#AEDD00]" />
          <div>
            <span className="ix-kicker block text-[11px]">
              Submission Instructions
            </span>
            <p className="mt-1 font-sans text-white/90">{effectiveSettings.submissionInstructions}</p>
          </div>
        </div>
      )}

      {announcements.length > 0 && (
        <div className="mt-5 space-y-2.5">
          {announcements.slice(0, 3).map((ann) => (
            <div
              key={ann.id}
              className="flex items-start gap-2.5 border border-[#AEDD00]/30 bg-[#050505] p-4 text-xs"
            >
              <Bell className="mt-0.5 h-4 w-4 shrink-0 text-[#AEDD00]" />
              <div>
                <p className="font-semibold text-white">{ann.title}</p>
                <p className="mt-1 leading-relaxed text-[#A0A0A0]">{ann.message}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Verification Form (Registration ID + Registered Email) */}
      <form
        onSubmit={handleLookup}
        className="mt-6 grid grid-cols-1 gap-4 border border-white/10 bg-[#050505] p-5 sm:grid-cols-12 sm:items-end"
      >
        <div className="sm:col-span-4">
          <label
            htmlFor="sub-lookup-code"
            className="block font-sans text-xs font-medium text-[#A0A0A0]"
          >
            Registration ID
          </label>
          <input
            id="sub-lookup-code"
            type="text"
            required
            value={registrationCode}
            onChange={(e) => setRegistrationCode(e.target.value.toUpperCase())}
            placeholder="e.g. PD 1"
            className="mt-1.5 min-h-[44px] w-full border border-white/15 bg-[#111111] px-3.5 py-2.5 font-sans text-sm font-medium tracking-[0.04em] text-white tabular-nums placeholder:text-white/35 focus:border-[#AEDD00] focus:outline-none"
          />
        </div>

        <div className="sm:col-span-5">
          <label
            htmlFor="sub-lookup-email"
            className="block font-sans text-xs font-medium text-[#A0A0A0]"
          >
            Registered Email Address
          </label>
          <input
            id="sub-lookup-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="student@example.com"
            className="mt-1.5 min-h-[44px] w-full border border-white/15 bg-[#111111] px-3.5 py-2.5 font-sans text-sm text-white placeholder:text-white/35 focus:border-[#AEDD00] focus:outline-none"
          />
        </div>

        <div className="sm:col-span-3">
          <button
            type="submit"
            disabled={lookingUp}
            className="ix-btn-primary min-h-[44px] w-full rounded-none px-5 py-2.5"
          >
            <Search className="h-4 w-4" />
            <span>{lookingUp ? 'Verifying...' : 'Verify Registration'}</span>
          </button>
        </div>
      </form>

      {lookupError && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 border border-red-500/40 bg-red-950/30 p-4 text-sm text-red-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
          <span>{lookupError}</span>
        </div>
      )}

      {verifiedReg && (
        <div className="mt-6 space-y-6 border-t border-white/10 pt-6">
          <dl className="grid grid-cols-1 gap-4 border border-white/10 bg-[#050505] p-5 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="ix-label text-xs">
                Registration ID
              </dt>
              <dd className="mt-1 font-display text-sm font-semibold text-[#AEDD00] tabular-nums">
                {verifiedReg.registrationCode}
              </dd>
            </div>
            <div>
              <dt className="ix-label text-xs">
                Entrant / School
              </dt>
              <dd className="mt-1 font-sans text-sm font-medium text-white">
                {verifiedReg.entrantName} · {verifiedReg.school}
              </dd>
            </div>
            <div>
              <dt className="ix-label text-xs">
                Registration Status
              </dt>
              <dd className="mt-1 font-sans text-sm font-semibold text-[#AEDD00]">
                {verifiedReg.status}
              </dd>
            </div>
            <div>
              <dt className="ix-label text-xs">
                Submission Status
              </dt>
              <dd className="mt-1 font-sans text-sm font-semibold text-white">
                {existingSub ? existingSub.status : 'Not Submitted'}
              </dd>
            </div>
          </dl>

          {submitBanner && (
            <div
              role={submitBanner.type === 'error' ? 'alert' : 'status'}
              className={`flex items-start gap-2.5 border p-4 text-sm ${
                submitBanner.type === 'error'
                  ? 'border-red-500/40 bg-red-950/30 text-red-200'
                  : 'border-[#AEDD00]/50 bg-[#050505] text-white'
              }`}
            >
              {submitBanner.type === 'error' ? (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#AEDD00]" />
              )}
              <span>{submitBanner.text}</span>
            </div>
          )}

          {existingSub && (
            <div className="border border-[#AEDD00]/35 bg-[#050505] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <FileCheck2 className="h-4 w-4 text-[#AEDD00]" />
                  <h3 className="font-display text-base font-semibold text-white">
                    Recorded Submission Receipt
                  </h3>
                </div>
                <span className="font-sans text-xs font-semibold text-[#AEDD00]">{existingSub.status}</span>
              </div>

              <dl className="mt-3 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <dt className="ix-label text-xs">
                    Last Updated
                  </dt>
                  <dd className="font-sans text-white tabular-nums">
                    {formatDateTime(existingSub.updatedAt)} (SLST)
                  </dd>
                </div>

                {existingSub.fileName && (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-2.5">
                    <div>
                      <dt className="ix-label text-xs">
                        Uploaded File
                      </dt>
                      <dd className="mt-0.5 font-sans text-white">
                        {existingSub.fileName} ({formatBytes(existingSub.fileSize)})
                      </dd>
                    </div>
                    {existingSub.downloadToken && (
                      <a
                        href={getSignedSubmissionDownloadUrl(
                          existingSub.id,
                          existingSub.downloadToken
                        )}
                        className="ix-btn-secondary min-h-[36px] rounded-none bg-[#111111] px-3 py-1.5 text-xs"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Download</span>
                      </a>
                    )}
                  </div>
                )}

                {existingSub.linkUrl && (
                  <div className="border-t border-white/10 pt-2.5">
                    <dt className="ix-label text-xs">
                      Submitted URL
                    </dt>
                    <dd className="mt-1">
                      <a
                        href={existingSub.linkUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 break-all font-sans text-[#AEDD00] hover:underline"
                      >
                        <span>{existingSub.linkUrl}</span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                      </a>
                    </dd>
                  </div>
                )}

                {existingSub.adminFeedback && (
                  <div className="border border-[#AEDD00]/30 bg-[#111111] p-3">
                    <dt className="ix-kicker text-[11px]">
                      Organizer Review Note
                    </dt>
                    <dd className="mt-1 font-sans text-white">{existingSub.adminFeedback}</dd>
                  </div>
                )}
              </dl>
            </div>
          )}

          {!canSubmitOrReplace ? (
            <div className="flex items-start gap-2.5 border border-white/15 bg-[#050505] p-4 text-sm text-[#A0A0A0]">
              <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#AEDD00]" />
              <span>
                {verifiedReg.status === 'Cancelled'
                  ? 'Submissions are unavailable because this registration is cancelled.'
                  : !(effectiveSettings?.submissionOpen ?? true)
                    ? 'Submissions for this competition are currently closed.'
                    : deadlinePassed
                      ? 'The submission deadline for this competition has passed.'
                      : 'Submission replacement is locked for this entry.'}
              </span>
            </div>
          ) : (
            <form
              onSubmit={handleEntrySubmit}
              className="space-y-4 border border-white/10 bg-[#050505] p-5 sm:p-6"
            >
              <h3 className="font-display text-lg font-semibold text-white">
                {existingSub ? 'Update or Replace Entry' : 'Upload Competition Entry'}
              </h3>

              <div>
                <label
                  htmlFor="sub-entry-link"
                  className="block font-sans text-xs font-medium text-[#A0A0A0]"
                >
                  Submission URL (Google Drive, GitHub, Figma, YouTube, etc.)
                </label>
                <div className="relative mt-1.5">
                  <Link2 className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#A0A0A0]" />
                  <input
                    id="sub-entry-link"
                    type="url"
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="https://..."
                    className="min-h-[44px] w-full border border-white/15 bg-[#111111] py-2.5 pr-4 pl-10 font-sans text-sm text-white placeholder:text-white/35 focus:border-[#AEDD00] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="sub-entry-file"
                  className="block font-sans text-xs font-medium text-[#A0A0A0]"
                >
                  Upload Competition File (Max 25 MB · PDF, PNG, JPG, WEBP, ZIP, PPTX, DOCX, MP4, MOV, WEBM)
                </label>
                <div className="mt-1.5 border border-dashed border-white/20 bg-[#111111] p-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <FileUp className="h-5 w-5 text-[#AEDD00]" />
                    <input
                      id="sub-entry-file"
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,.webp,.zip,.pptx,.docx,.mp4,.mov,.webm"
                      onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                      className="block w-full font-sans text-xs text-[#A0A0A0] file:mr-3 file:border-0 file:bg-[#AEDD00] file:px-3.5 file:py-2 file:font-sans file:text-xs file:font-semibold file:text-[#050505]"
                    />
                  </div>
                  {file && (
                    <p className="mt-2 font-sans text-xs font-medium text-[#AEDD00]">
                      Selected: {file.name} ({formatBytes(file.size)})
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="sub-entry-notes"
                  className="block font-sans text-xs font-medium text-[#A0A0A0]"
                >
                  Notes / Software Used (Optional)
                </label>
                <textarea
                  id="sub-entry-notes"
                  rows={3}
                  maxLength={1200}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Add entry title, software used, or notes for reviewers..."
                  className="mt-1.5 w-full border border-white/15 bg-[#111111] p-3 font-sans text-sm text-white placeholder:text-white/35 focus:border-[#AEDD00] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                <span className="font-sans text-xs text-[#A0A0A0]">
                  Provide a file upload, a valid URL, or both.
                </span>
                <button
                  type="submit"
                  disabled={submitting}
                  className="ix-btn-primary min-h-[46px] rounded-none px-7 py-3"
                >
                  {submitting
                    ? 'Uploading Entry...'
                    : existingSub
                      ? 'Update Submission'
                      : 'Submit Entry'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </section>
  );
}
