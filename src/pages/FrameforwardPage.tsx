import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Lock,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { FrameforwardImage } from '../components/frameforward/FrameforwardImage';
import { useSiteData } from '../context/SiteDataContext';
import {
  DEFAULT_WORKSHOP_01,
  FRAMEFORWARD_HOST_SCHOOL,
  FRAMEFORWARD_WORKSHOP_IMAGE_DEFAULT,
  GRADE_OPTIONS,
  fetchFrameforwardWorkshopsPublic,
  isValidOptionalEmail,
  isValidPhoneNumber,
  submitFrameforwardEntry,
  validateGoogleDriveFolderUrl,
  type FrameforwardSubmissionResult,
} from '../lib/frameforwardFirestore';
import type { FrameforwardWorkshop } from '../types/infrax';

const PRACTICAL_LEARNING_PILLARS = [
  {
    number: '01',
    title: 'Framing & Composition',
    summary:
      'Learn how to structure a frame, guide the viewer’s eye, and turn everyday school or street scenes into intentional photographs.',
  },
  {
    number: '02',
    title: 'Working with Natural Light',
    summary:
      'Understand exposure, shadow, and direction of light so you can shoot clearly in changing indoor and outdoor conditions.',
  },
  {
    number: '03',
    title: 'Visual Storytelling',
    summary:
      'Move beyond snapshots by choosing moments, angles, and sequences that communicate mood, context, and narrative.',
  },
  {
    number: '04',
    title: 'Direct Feedback on Your Own Gear',
    summary:
      'Train hands-on using the smartphone or camera you already carry, with practical critique from experienced trainers.',
  },
] as const;

const SUBMISSION_STEPS = [
  {
    step: '01',
    title: 'Select up to 3 existing photographs',
    detail:
      'Choose up to three original photos already captured on your smartphone or camera and place them inside a Google Drive folder.',
  },
  {
    step: '02',
    title: 'Set sharing to "Anyone with the link"',
    detail:
      'Open Folder Share settings, switch General access from Restricted to Anyone with the link, and set the role to Viewer.',
  },
  {
    step: '03',
    title: 'Submit your Drive link below',
    detail:
      'Copy the folder URL (drive.google.com/drive/folders/...) and complete the entry form before the submission deadline.',
  },
  {
    step: '04',
    title: 'Committee review & selection',
    detail:
      'Selected students in Grades 8–13 are contacted directly with workshop details and attendance confirmation.',
  },
] as const;

export function FrameforwardPage() {
  const { frameforwardConfig, frameforwardLoaded } = useSiteData();
  const location = useLocation();
  const projectName = frameforwardConfig.projectName || 'FRAMEFORWARD';

  const [workshops, setWorkshops] = useState<FrameforwardWorkshop[]>([DEFAULT_WORKSHOP_01]);
  const [workshopsLoading, setWorkshopsLoading] = useState(true);

  // Submission Form State
  const [fullName, setFullName] = useState('');
  const [grade, setGrade] = useState<string>('');
  const [contactNumber, setContactNumber] = useState('');
  const [email, setEmail] = useState('');
  const [driveFolderUrl, setDriveFolderUrl] = useState('');
  const [photoDescription, setPhotoDescription] = useState('');
  const [confirmedOriginal, setConfirmedOriginal] = useState(false);
  const [confirmedPermission, setConfirmedPermission] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [result, setResult] = useState<FrameforwardSubmissionResult | null>(null);

  useEffect(() => {
    document.title = `${projectName} — Photography Workshop | InfraX 2027`;
  }, [projectName]);

  useEffect(() => {
    let cancelled = false;
    setWorkshopsLoading(true);
    void fetchFrameforwardWorkshopsPublic()
      .then((list) => {
        if (!cancelled) {
          setWorkshops(list.length > 0 ? list : [DEFAULT_WORKSHOP_01]);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setWorkshops([DEFAULT_WORKSHOP_01]);
        }
      })
      .finally(() => {
        if (!cancelled) setWorkshopsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (location.hash) {
      const targetId = location.hash.replace('#', '');
      const el = document.getElementById(targetId);
      if (el) {
        window.requestAnimationFrame(() => {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      }
    } else {
      window.scrollTo({ top: 0 });
    }
  }, [location.hash]);

  const driveValidation = driveFolderUrl.trim()
    ? validateGoogleDriveFolderUrl(driveFolderUrl)
    : null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);

    const parsedGrade = Number(grade);
    if (fullName.trim().length < 2) {
      setFormError('Please enter your full name.');
      return;
    }
    if (!Number.isInteger(parsedGrade) || parsedGrade < 8 || parsedGrade > 13) {
      setFormError('Please select your current grade (Grade 8–13).');
      return;
    }
    if (!isValidPhoneNumber(contactNumber)) {
      setFormError('Please enter a valid contact phone number (at least 9 digits).');
      return;
    }
    if (!isValidOptionalEmail(email)) {
      setFormError('Please enter a valid email address or leave it blank.');
      return;
    }
    const urlCheck = validateGoogleDriveFolderUrl(driveFolderUrl);
    if (!urlCheck.valid) {
      setFormError(urlCheck.error || 'Please enter a valid Google Drive folder URL.');
      return;
    }
    if (!confirmedOriginal || !confirmedPermission) {
      setFormError('Please check both required declarations before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      const submitted = await submitFrameforwardEntry(
        {
          fullName,
          grade: parsedGrade,
          contactNumber,
          email,
          driveFolderUrl: urlCheck.normalizedUrl,
          photoDescription,
          confirmedOriginal,
          confirmedPermission,
        },
        projectName
      );
      setResult(submitted);
      setFullName('');
      setGrade('');
      setContactNumber('');
      setEmail('');
      setDriveFolderUrl('');
      setPhotoDescription('');
      setConfirmedOriginal(false);
      setConfirmedPermission(false);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to complete your submission right now. Please try again.';
      try {
        const parsed = JSON.parse(msg) as { error?: string };
        setFormError(parsed.error || msg);
      } catch {
        setFormError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!frameforwardLoaded) {
    return (
      <main className="min-h-screen bg-[#080A08] pt-28 pb-20 text-[#F4F5F0]">
        <div className="ix-container py-20 text-center text-sm text-[#92978F]">
          Loading photography workshop...
        </div>
      </main>
    );
  }

  if (frameforwardConfig.visibility === 'hidden') {
    return (
      <main className="min-h-screen bg-[#080A08] pt-28 pb-20 text-[#F4F5F0]">
        <div className="ix-container-compact">
          <div className="ix-panel p-8 sm:p-12">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#F4F5F0]/14 bg-[#151715] text-[#AEDD00]">
              <Lock className="h-5 w-5" />
            </div>
            <p className="mt-5 text-xs font-medium tracking-wide text-[#AEDD00]">
              InfraX 2027 · Initiative Status
            </p>
            <h1 className="ix-page-title mt-2">{projectName} is currently unavailable</h1>
            <p className="ix-body mt-4 max-w-xl text-[#92978F]">
              This photography workshop page is currently hidden by the Bandaranayaka Maha Vidyalaya
              ICT Club organizing committee. Please check back later or return to the main InfraX
              2027 portal.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/" className="ix-btn-primary">
                <ArrowLeft className="h-4 w-4" />
                <span>Back to Homepage</span>
              </Link>
              <Link to="/competitions" className="ix-btn-secondary">
                <span>Browse Competitions</span>
              </Link>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const leadWorkshopImage = workshops[0]?.imageUrl || FRAMEFORWARD_WORKSHOP_IMAGE_DEFAULT;
  const maxPhotos = frameforwardConfig.maxPhotographs || 3;

  return (
    <main className="min-h-screen bg-[#080A08] pt-24 pb-24 text-[#F4F5F0]">
      {/* 1. Hero — Professional-Led Training as the Immediate Focal Point */}
      <section className="relative border-b ix-divider bg-infra-atmosphere pt-8 pb-16 sm:pt-12 sm:pb-20">
        <div className="ix-container">
          <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-14">
            <div className="flex flex-col justify-center lg:col-span-6">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium tracking-wide text-[#92978F]">
                <span className="text-[#AEDD00]">InfraX 2027 · {projectName}</span>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    frameforwardConfig.submissionStatus === 'open'
                      ? 'text-[#F4F5F0]'
                      : 'text-[#92978F]'
                  }
                >
                  {frameforwardConfig.submissionStatus === 'open'
                    ? 'Submissions Open'
                    : 'Submissions Closed'}
                </span>
              </div>

              <div className="mt-3.5 inline-flex w-fit items-center gap-2 rounded-lg border border-[#AEDD00]/45 bg-[#AEDD00]/[0.09] px-3.5 py-1.5 font-sans text-xs font-semibold tracking-wide text-[#AEDD00]">
                <span>Exclusive to Bandaranayaka Maha Vidyalaya Students · Grades 8–13</span>
              </div>

              <h1 className="ix-page-title mt-4 text-balance">
                Train Directly with Professional Photographers.
              </h1>

              <p className="ix-body mt-5 max-w-xl text-[#D1D4CC]">
                Dedicated hands-on photography sessions conducted by experienced industry trainers
                exclusively for selected Bandaranayaka Maha Vidyalaya students (Grades 8–13)—open
                to both smartphone and camera photographers, free of charge.
              </p>

              <p className="mt-3 text-sm font-medium text-[#AEDD00]">
                {frameforwardConfig.tagline}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                {frameforwardConfig.submissionStatus === 'open' ? (
                  <button
                    type="button"
                    onClick={() => scrollToSection('submit-photographs')}
                    className="ix-btn-primary min-h-[46px] px-6"
                  >
                    <span>Submit Your 3 Photos</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => scrollToSection('workshops-schedule')}
                    className="ix-btn-primary min-h-[46px] px-6"
                  >
                    <span>View Workshop Details</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => scrollToSection('professional-training')}
                  className="ix-btn-secondary min-h-[46px]"
                >
                  <span>What You Will Learn</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[280px] overflow-hidden rounded-xl border border-[#F4F5F0]/12 bg-[#151715] lg:min-h-[420px]">
                <FrameforwardImage
                  src={frameforwardConfig.coverImageUrl}
                  alt={`${projectName} photography training programme`}
                  className="h-full w-full object-cover"
                  fallbackLabel={projectName}
                />
              </div>
            </div>
          </div>

          {/* Key Programme Facts Strip — Unboxed Hairline Grid */}
          <dl className="mt-12 grid grid-cols-2 gap-x-6 gap-y-6 border-t ix-divider pt-8 lg:grid-cols-4">
            <div>
              <dt className="text-xs font-medium text-[#92978F]">Training Format</dt>
              <dd className="mt-1.5 font-display text-lg font-semibold text-[#F4F5F0]">
                Free · Pro-Led
              </dd>
              <p className="mt-0.5 text-xs text-[#92978F]">
                Conducted by professional trainers
              </p>
            </div>

            <div>
              <dt className="text-xs font-medium text-[#92978F]">First Workshop</dt>
              <dd className="mt-1.5 font-display text-lg font-semibold text-[#AEDD00] tabular-nums">
                {frameforwardConfig.firstWorkshopDate}
              </dd>
              <p className="mt-0.5 text-xs text-[#92978F]">Confirmed opening session</p>
            </div>

            <div>
              <dt className="text-xs font-medium text-[#92978F]">Submission Deadline</dt>
              <dd className="mt-1.5 font-display text-lg font-semibold text-[#F4F5F0] tabular-nums">
                {frameforwardConfig.submissionDeadline || 'To Be Announced'}
              </dd>
              <p className="mt-0.5 text-xs text-[#92978F]">
                Up to {maxPhotos} existing photos via Drive
              </p>
            </div>

            <div>
              <dt className="text-xs font-medium text-[#92978F]">Exclusive Eligibility</dt>
              <dd className="mt-1.5 font-display text-lg font-semibold text-[#AEDD00]">
                Grades 8–13
              </dd>
              <p className="mt-0.5 text-xs font-medium text-[#F4F5F0]">
                Bandaranayaka Maha Vidyalaya students only
              </p>
            </div>
          </dl>
        </div>
      </section>

      {/* 2. Priority A — Professional Photography Training Spotlight */}
      <section
        id="professional-training"
        className="ix-section border-b ix-divider bg-[#0F110F]"
      >
        <div className="ix-container">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-16">
            <div className="lg:col-span-6">
              <div className="aspect-[16/10] w-full overflow-hidden rounded-xl border border-[#F4F5F0]/12 bg-[#080A08]">
                <FrameforwardImage
                  src={leadWorkshopImage}
                  alt="Hands-on photography review during training session"
                  className="h-full w-full object-cover"
                  fallbackLabel="Professional Photography Training"
                />
              </div>
            </div>

            <div className="lg:col-span-6">
              <p className="text-xs font-semibold tracking-wide text-[#AEDD00]">
                Dedicated Professional Training
              </p>
              <h2 className="ix-section-title mt-3 text-balance">
                Learn directly from experienced photography professionals.
              </h2>
              <p className="ix-body mt-5 text-[#D1D4CC]">
                Instead of a standard school lecture, selected students work directly with visiting
                professional photography trainers in focused, practical sessions designed to sharpen
                real visual craft.
              </p>

              <dl className="mt-8 space-y-5 border-t ix-divider pt-6">
                <div>
                  <dt className="font-display text-base font-semibold text-[#F4F5F0]">
                    Guided by working practitioners
                  </dt>
                  <dd className="mt-1 text-sm leading-relaxed text-[#92978F]">
                    Professional trainers lead every core session—showing how to observe light,
                    frame subjects intentionally, and solve real shooting challenges.
                  </dd>
                </div>

                <div className="border-t ix-divider pt-5">
                  <dt className="font-display text-base font-semibold text-[#F4F5F0]">
                    Built around the device you already have
                  </dt>
                  <dd className="mt-1 text-sm leading-relaxed text-[#92978F]">
                    You do not need expensive camera equipment to qualify. Smartphones and digital
                    cameras are equally welcome across selection and training.
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Priority B — Practical Learning Experience */}
      <section className="ix-section border-b ix-divider bg-[#080A08]">
        <div className="ix-container">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-4">
              <p className="text-xs font-semibold tracking-wide text-[#AEDD00]">
                Practical Curriculum
              </p>
              <h2 className="ix-section-title mt-3 text-balance">
                Skills you practice, not just theory.
              </h2>
              <p className="ix-description mt-4 max-w-sm">
                Every session focuses on repeatable techniques you can apply immediately after the
                workshop.
              </p>
            </div>

            <div className="lg:col-span-8">
              <div className="grid grid-cols-1 gap-x-10 gap-y-8 border-t ix-divider pt-8 sm:grid-cols-2 lg:border-t-0 lg:pt-0">
                {PRACTICAL_LEARNING_PILLARS.map((pillar) => (
                  <div key={pillar.number} className="border-t ix-divider pt-6">
                    <span className="font-display text-xs font-semibold tracking-wider text-[#AEDD00] tabular-nums">
                      {pillar.number}.
                    </span>
                    <h3 className="mt-2 font-display text-xl font-semibold text-[#F4F5F0]">
                      {pillar.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#92978F]">
                      {pillar.summary}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Priority C — Bandaranayaka Maha Vidyalaya Photography Society Opportunity */}
      <section className="ix-section border-b ix-divider bg-[#0F110F]">
        <div className="ix-container">
          <div className="rounded-xl border border-[#F4F5F0]/14 bg-[#151715] p-8 sm:p-12 lg:p-14">
            <div className="grid grid-cols-1 items-end gap-8 lg:grid-cols-12">
              <div className="lg:col-span-8">
                <p className="text-xs font-semibold tracking-wide text-[#AEDD00]">
                  Beyond the Workshop
                </p>
                <h2 className="ix-section-title mt-3 text-balance">
                  Pathway to the Bandaranayaka Maha Vidyalaya Photography Society.
                </h2>
                <p className="ix-body mt-4 max-w-2xl text-[#D1D4CC]">
                  Participants who demonstrate outstanding interest, commitment, and creative
                  potential during the programme may be selected to join the Bandaranayaka Maha
                  Vidyalaya Photography Society—opening continued mentorship, school event coverage,
                  and creative collaboration beyond the workshop.
                </p>
              </div>

              <div className="border-t ix-divider pt-6 lg:col-span-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
                <p className="text-xs font-medium text-[#92978F]">Selection Basis</p>
                <p className="mt-1.5 font-display text-base font-semibold text-[#F4F5F0]">
                  Merit &amp; Commitment Based
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[#92978F]">
                  Society membership is awarded selectively based on workshop engagement and growth,
                  and is not automatic for all attendees.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Priority D — Essential Workshop Schedule & Logistics */}
      <section id="workshops-schedule" className="ix-section border-b ix-divider bg-[#080A08]">
        <div className="ix-container">
          <div className="flex flex-col justify-between gap-4 border-b ix-divider pb-6 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wide text-[#AEDD00]">
                Confirmed Schedule
              </p>
              <h2 className="ix-section-title mt-2.5 text-balance">Workshop Sessions</h2>
            </div>
            <p className="text-xs font-medium text-[#92978F] tabular-nums">
              {workshops.length} Scheduled Session{workshops.length === 1 ? '' : 's'}
            </p>
          </div>

          {workshopsLoading ? (
            <div className="py-12 text-sm text-[#92978F]">Loading workshop schedule...</div>
          ) : (
            <div className="divide-y divide-[#F4F5F0]/[0.08]">
              {workshops.map((workshop) => (
                <article
                  key={workshop.id}
                  className="grid grid-cols-1 gap-8 py-10 first:pt-8 last:pb-0 lg:grid-cols-12 lg:items-center lg:gap-12"
                >
                  <div className="lg:col-span-5">
                    <div className="aspect-[16/10] w-full overflow-hidden rounded-xl border border-[#F4F5F0]/10 bg-[#151715]">
                      <FrameforwardImage
                        src={workshop.imageUrl}
                        alt={workshop.title}
                        className="h-full w-full object-cover"
                        fallbackLabel={workshop.title}
                      />
                    </div>
                  </div>

                  <div className="lg:col-span-7">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#92978F]">
                      <span className="text-[#AEDD00]">{workshop.status}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#F4F5F0]">
                        Bandaranayaka Maha Vidyalaya Students Only
                      </span>
                      {workshop.capacity > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">Capacity {workshop.capacity} Students</span>
                        </>
                      )}
                    </div>

                    <h3 className="ix-subsection-title mt-2">{workshop.title}</h3>
                    <p className="ix-description mt-3 max-w-2xl">{workshop.description}</p>

                    <dl className="mt-6 grid grid-cols-1 gap-x-8 gap-y-4 border-t ix-divider pt-5 text-sm sm:grid-cols-2">
                      <div>
                        <dt className="text-xs text-[#92978F]">Date &amp; Time</dt>
                        <dd className="mt-1 font-medium text-[#F4F5F0] tabular-nums">
                          {workshop.workshopDate}
                          {(workshop.startTime || workshop.endTime) && (
                            <span className="text-[#92978F]">
                              {' '}
                              · {[workshop.startTime, workshop.endTime].filter(Boolean).join(' – ')}
                            </span>
                          )}
                        </dd>
                      </div>

                      <div>
                        <dt className="text-xs text-[#92978F]">Venue</dt>
                        <dd className="mt-1 font-medium text-[#F4F5F0]">{workshop.venue}</dd>
                      </div>

                      {workshop.instructor && (
                        <div className="sm:col-span-2">
                          <dt className="text-xs text-[#92978F]">Training Lead</dt>
                          <dd className="mt-1 font-medium text-[#D1D4CC]">{workshop.instructor}</dd>
                        </div>
                      )}
                    </dl>

                    {workshop.additionalInstructions && (
                      <p className="mt-5 text-xs leading-relaxed text-[#92978F]">
                        Note: {workshop.additionalInstructions}
                      </p>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 6. Streamlined How to Apply & Google Drive Guide */}
      <section id="drive-guide" className="ix-section border-b ix-divider bg-[#0F110F]">
        <div className="ix-container">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-14">
            <div className="lg:col-span-5">
              <p className="text-xs font-semibold tracking-wide text-[#AEDD00]">
                How to Apply
              </p>
              <h2 className="ix-section-title mt-3 text-balance">
                Submit up to {maxPhotos} existing photos via Google Drive.
              </h2>
              <p className="ix-description mt-4">
                No files are uploaded directly to this website. Share a Google Drive folder link so
                your work stays in your own Drive while the organizing committee reviews your entry.
              </p>

              {frameforwardConfig.contactDetails && (
                <div className="mt-8 border-t ix-divider pt-5">
                  <p className="text-xs font-medium text-[#92978F]">Organizing Desk</p>
                  <p className="mt-1 text-sm text-[#D1D4CC]">
                    {frameforwardConfig.contactDetails}
                  </p>
                </div>
              )}
            </div>

            <div className="lg:col-span-7">
              <ol className="divide-y divide-[#F4F5F0]/[0.08] border-t border-b ix-divider">
                {SUBMISSION_STEPS.map((item) => (
                  <li key={item.step} className="grid grid-cols-1 gap-2 py-5 sm:grid-cols-12 sm:gap-6">
                    <div className="sm:col-span-5">
                      <span className="font-display text-xs font-semibold text-[#AEDD00] tabular-nums">
                        {item.step}.
                      </span>
                      <h3 className="mt-1 font-display text-base font-semibold text-[#F4F5F0]">
                        {item.title}
                      </h3>
                    </div>
                    <p className="text-sm leading-relaxed text-[#92978F] sm:col-span-7">
                      {item.detail}
                    </p>
                  </li>
                ))}
              </ol>

              {/* Essential Folder Permission Notice */}
              <div className="mt-6 rounded-lg border border-amber-400/40 bg-amber-950/20 p-4 text-xs leading-relaxed text-amber-100">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <div>
                    <p className="font-semibold text-amber-300">
                      Check folder access before submitting
                    </p>
                    <p className="mt-1 text-amber-100/85">
                      Set General access to <strong>Anyone with the link</strong> (Viewer) and keep
                      it accessible until selection is announced. Links left Restricted cannot be
                      opened by reviewers.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Conversion Section — Student Photograph Submission Form */}
      <section id="submit-photographs" className="ix-section bg-[#080A08]">
        <div className="ix-container-compact">
          <div className="mb-8 max-w-2xl">
            <p className="text-xs font-semibold tracking-wide text-[#AEDD00]">
              Exclusive to Bandaranayaka Maha Vidyalaya Students · Grades 8–13
            </p>
            <h2 className="ix-section-title mt-2.5 text-balance">Apply for the Workshop</h2>
            <p className="ix-description mt-3">
              Bandaranayaka Maha Vidyalaya students (Grades 8–13) may submit their details and a
              shared Google Drive folder link with up to {maxPhotos} original photographs for
              selection review.
            </p>
          </div>

          {frameforwardConfig.submissionStatus === 'closed' ? (
            <div className="ix-panel p-8 text-center sm:p-10">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg border border-[#F4F5F0]/14 bg-[#151715] text-[#92978F]">
                <Lock className="h-5 w-5" />
              </div>
              <h3 className="ix-card-title mt-4">Submissions Are Currently Closed</h3>
              <p className="ix-description mx-auto mt-2 max-w-lg">
                Photograph submissions for {projectName} are currently closed. Selected participants
                will be contacted directly regarding upcoming workshop dates (starting{' '}
                {frameforwardConfig.firstWorkshopDate}).
              </p>
            </div>
          ) : result ? (
            <div className="ix-panel border-[#AEDD00]/40 p-7 sm:p-10">
              <div className="flex items-center gap-2.5 text-[#AEDD00]">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                <span className="text-xs font-semibold tracking-wide">
                  {projectName} Entry Logged
                </span>
              </div>

              <h3 className="ix-subsection-title mt-4">
                Thank you, {result.submission.fullName}.
              </h3>
              <p className="ix-description mt-2">
                Your submission has been recorded for review by the Bandaranayaka Maha Vidyalaya ICT
                Club organizing committee. Save your reference ID below.
              </p>

              <div className="mt-6 rounded-xl border border-[#AEDD00]/35 bg-[#080A08] p-5 sm:p-6">
                <span className="ix-label block">Submission Reference ID</span>
                <p className="mt-1 break-all font-display text-2xl font-bold tracking-tight text-[#AEDD00] tabular-nums sm:text-3xl">
                  {result.submission.referenceCode}
                </p>
              </div>

              <dl className="mt-6 grid grid-cols-1 gap-4 border-t ix-divider pt-5 text-sm sm:grid-cols-2">
                <div>
                  <dt className="ix-label">Student Name</dt>
                  <dd className="mt-1 font-semibold text-[#F4F5F0]">{result.submission.fullName}</dd>
                </div>
                <div>
                  <dt className="ix-label">Grade &amp; School</dt>
                  <dd className="mt-1 font-semibold text-[#F4F5F0]">
                    Grade {result.submission.grade} · {result.submission.schoolName}
                  </dd>
                </div>
                <div>
                  <dt className="ix-label">Contact Number</dt>
                  <dd className="mt-1 font-semibold text-[#F4F5F0] tabular-nums">
                    {result.submission.contactNumber}
                  </dd>
                </div>
                <div>
                  <dt className="ix-label">Submitted Drive Folder</dt>
                  <dd className="mt-1">
                    <a
                      href={result.submission.driveFolderUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-semibold text-[#AEDD00] hover:underline"
                    >
                      <span>Open Shared Folder</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </dd>
                </div>
              </dl>

              {result.confirmationEmailSent && result.submission.email && (
                <p className="mt-5 rounded-lg border border-[#AEDD00]/30 bg-[#AEDD00]/10 px-4 py-3 text-xs text-[#AEDD00]">
                  A confirmation email with your reference ID has been sent to{' '}
                  <strong>{result.submission.email}</strong>.
                </p>
              )}

              <p className="mt-4 text-xs leading-relaxed text-[#92978F]">
                Reminder: Please keep your Google Drive folder set to Anyone with the link (Viewer)
                until selection announcements are completed.
              </p>

              <div className="mt-7 flex flex-wrap gap-3 border-t ix-divider pt-5">
                <button
                  type="button"
                  onClick={() => setResult(null)}
                  className="ix-btn-secondary"
                >
                  Submit Another Entry
                </button>
                <Link to="/" className="ix-btn-ghost">
                  Return Home
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="ix-panel space-y-6 p-6 sm:p-9">
              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-red-500/45 bg-red-950/35 px-4 py-3 text-xs leading-relaxed text-red-200"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-b ix-divider pb-4 text-xs text-[#92978F]">
                <span>
                  Exclusive Eligibility:{' '}
                  <strong className="text-[#AEDD00]">
                    {FRAMEFORWARD_HOST_SCHOOL} Students Only
                  </strong>
                </span>
                <span className="font-medium text-[#F4F5F0]">Grades 8–13 (Intra-School)</span>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="ff-full-name" className="block text-xs font-medium text-[#D1D4CC]">
                    Full Name <span className="text-[#AEDD00]">*</span>
                  </label>
                  <input
                    id="ff-full-name"
                    type="text"
                    required
                    maxLength={120}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter student full name"
                    className="ix-input mt-1.5"
                  />
                </div>

                <div>
                  <label htmlFor="ff-grade" className="block text-xs font-medium text-[#D1D4CC]">
                    Grade <span className="text-[#AEDD00]">*</span>
                  </label>
                  <select
                    id="ff-grade"
                    required
                    value={grade}
                    onChange={(e) => setGrade(e.target.value)}
                    className="ix-input mt-1.5"
                  >
                    <option value="">Select Grade (8–13)</option>
                    {GRADE_OPTIONS.map((g) => (
                      <option key={g} value={String(g)}>
                        Grade {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="ff-contact" className="block text-xs font-medium text-[#D1D4CC]">
                    Contact Number (Phone / WhatsApp) <span className="text-[#AEDD00]">*</span>
                  </label>
                  <input
                    id="ff-contact"
                    type="tel"
                    required
                    maxLength={30}
                    value={contactNumber}
                    onChange={(e) => setContactNumber(e.target.value)}
                    placeholder="e.g. 077 123 4567"
                    className="ix-input mt-1.5"
                  />
                </div>

                <div>
                  <label htmlFor="ff-email" className="block text-xs font-medium text-[#D1D4CC]">
                    Email Address <span className="text-[#92978F]">(Optional)</span>
                  </label>
                  <input
                    id="ff-email"
                    type="email"
                    maxLength={160}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@example.com"
                    className="ix-input mt-1.5"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="ff-drive-url" className="block text-xs font-medium text-[#D1D4CC]">
                  Google Drive Folder URL (Up to {maxPhotos} Photographs){' '}
                  <span className="text-[#AEDD00]">*</span>
                </label>
                <input
                  id="ff-drive-url"
                  type="url"
                  required
                  maxLength={512}
                  value={driveFolderUrl}
                  onChange={(e) => setDriveFolderUrl(e.target.value)}
                  placeholder="https://drive.google.com/drive/folders/..."
                  className="ix-input mt-1.5"
                />
                {driveValidation && (
                  <p
                    className={`mt-1.5 text-xs ${
                      driveValidation.valid ? 'text-[#AEDD00]' : 'text-red-300'
                    }`}
                  >
                    {driveValidation.valid
                      ? 'Valid Google Drive folder link format detected. Confirm General access is set to Anyone with the link (Viewer).'
                      : driveValidation.error}
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="ff-desc" className="block text-xs font-medium text-[#D1D4CC]">
                    Short Photo Note <span className="text-[#92978F]">(Optional)</span>
                  </label>
                  <span className="text-[11px] text-[#92978F] tabular-nums">
                    {photoDescription.length}/600
                  </span>
                </div>
                <textarea
                  id="ff-desc"
                  rows={3}
                  maxLength={600}
                  value={photoDescription}
                  onChange={(e) => setPhotoDescription(e.target.value)}
                  placeholder="Briefly describe your submitted photographs or device used (optional)"
                  className="ix-input mt-1.5 min-h-[88px] py-2.5"
                />
              </div>

              <div className="space-y-3 border-t ix-divider pt-5">
                <label className="flex cursor-pointer items-start gap-3 text-xs leading-relaxed text-[#D1D4CC]">
                  <input
                    type="checkbox"
                    required
                    checked={confirmedOriginal}
                    onChange={(e) => setConfirmedOriginal(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#AEDD00]"
                  />
                  <span>
                    I confirm these are my own original photographs (up to {maxPhotos} photographs
                    taken using my available device).
                  </span>
                </label>

                <label className="flex cursor-pointer items-start gap-3 text-xs leading-relaxed text-[#D1D4CC]">
                  <input
                    type="checkbox"
                    required
                    checked={confirmedPermission}
                    onChange={(e) => setConfirmedPermission(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#AEDD00]"
                  />
                  <span>
                    I have permission to submit these photographs for {projectName} review, and I
                    have set the Google Drive folder sharing to &ldquo;Anyone with the link&rdquo;
                    (Viewer).
                  </span>
                </label>
              </div>

              <div className="flex flex-col items-start justify-between gap-4 border-t ix-divider pt-5 sm:flex-row sm:items-center">
                <p className="text-xs text-[#92978F]">
                  Entries remain private and are reviewed solely by the Bandaranayaka Maha Vidyalaya
                  ICT Club committee.
                </p>
                <button
                  type="submit"
                  disabled={submitting}
                  className="ix-btn-primary min-h-[48px] w-full px-6 sm:w-auto sm:px-7"
                >
                  <span>{submitting ? 'Submitting Entry...' : `Submit to ${projectName}`}</span>
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </button>
              </div>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}
