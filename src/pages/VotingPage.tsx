import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Film,
  LogOut,
  Play,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getCardAccentByIndex } from '../components/common/ArchitecturalCardShell';
import { SchoolLogo } from '../components/common/SchoolLogo';
import { FilmNomineeCard } from '../components/voting/FilmNomineeCard';
import { auth } from '../lib/firebase';
import { fetchActiveSchools, normalizeSchoolName } from '../lib/schoolDirectoryFirestore';
import { getEmbeddableVideoUrl, isSafeHttpUrl, isSafeImageUrl } from '../lib/videoUtils';
import type { SchoolRecord } from '../types/infrax';
import {
  castShortFilmVote,
  computeLiveVotingStatus,
  DEFAULT_VOTING_THEME,
  fetchGoogleVoterStatus,
  fetchPublicVotingState,
  preflightGoogleVote,
  type PublicFilmSubmission,
  type PublicVotingState,
} from '../lib/votingApi';
import {
  ALREADY_VOTED_MESSAGE,
  clearPendingVoteFilmId,
  consumeRedirectSignInResult,
  isGoogleAuthenticatedVoter,
  maskEmailAddress,
  readPendingVoteFilmId,
  savePendingVoteFilmId,
  signInVoterWithGoogleAccount,
  signOutVoterAccount,
} from '../lib/votingFirestore';

type VotingStep = 'browse' | 'google-auth' | 'confirm-vote' | 'recorded';

function GoogleLogoMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3.01h3.88c2.27-2.09 3.54-5.17 3.54-8.88Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.88-3.01c-1.07.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.26v3.11A11.99 11.99 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.27A7.2 7.2 0 0 1 4.89 12c0-.79.14-1.56.38-2.27V6.62H1.26A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.26 5.38l4.01-3.11Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.23 0 12 0 7.31 0 3.26 2.69 1.26 6.62l4.01 3.11c.95-2.85 3.6-4.96 6.73-4.96Z"
      />
    </svg>
  );
}

function getContrastTextColor(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#080A08';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? '#080A08' : '#F4F5F0';
}

export function VotingPage() {
  const [state, setState] = useState<PublicVotingState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string>('');
  const [modalFilm, setModalFilm] = useState<PublicFilmSubmission | null>(null);
  const [directorySchools, setDirectorySchools] = useState<SchoolRecord[]>([]);

  // Google Sign-In voter auth & vote state
  const [step, setStep] = useState<VotingStep>('browse');
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [hasAlreadyVoted, setHasAlreadyVoted] = useState(false);
  const [justSubmittedVote, setJustSubmittedVote] = useState(false);
  const [checkingVoteStatus, setCheckingVoteStatus] = useState(false);
  const [signingInGoogle, setSigningInGoogle] = useState(false);
  const [redirectingNotice, setRedirectingNotice] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);

  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [clockNowMs, setClockNowMs] = useState(() => Date.now());
  const isMountedRef = useRef(true);
  const portalRef = useRef<HTMLDivElement | null>(null);
  const stepRef = useRef<VotingStep>('browse');
  const selectedIdRef = useRef<string>('');

  useEffect(() => {
    stepRef.current = step;
  }, [step]);

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const scrollToPortal = useCallback(() => {
    window.setTimeout(() => {
      portalRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  }, []);

  const checkGoogleAccountEligibility = useCallback(async (user: User): Promise<boolean> => {
    const idToken = await user.getIdToken();
    const tokenStatus = await fetchGoogleVoterStatus(idToken).catch(() => null);
    return Boolean(tokenStatus?.hasVoted);
  }, []);

  // Complete any pending mobile/popup-blocked Google Sign-In redirect cleanly
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const redirectUser = await consumeRedirectSignInResult();
        if (!active || !isMountedRef.current || !redirectUser) return;
        const pendingFilm = readPendingVoteFilmId();
        setGoogleUser(redirectUser);
        setCheckingVoteStatus(true);
        const alreadyVoted = await checkGoogleAccountEligibility(redirectUser);
        if (!active || !isMountedRef.current) return;
        setHasAlreadyVoted(alreadyVoted);
        setCheckingVoteStatus(false);

        if (alreadyVoted) {
          clearPendingVoteFilmId();
          setStep('recorded');
          scrollToPortal();
        } else if (pendingFilm) {
          setSelectedId(pendingFilm);
          setStep('confirm-vote');
          scrollToPortal();
        }
      } catch (err) {
        if (!active || !isMountedRef.current) return;
        setStepError(
          err instanceof Error
            ? err.message
            : 'Unable to complete Google Sign-In. Please try again.'
        );
      }
    })();
    return () => {
      active = false;
    };
  }, [checkGoogleAccountEligibility, scrollToPortal]);

  // Listen to Firebase Auth state changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (!isMountedRef.current) return;

      if (!isGoogleAuthenticatedVoter(firebaseUser)) {
        setGoogleUser(null);
        setHasAlreadyVoted(false);
        setJustSubmittedVote(false);
        setCheckingVoteStatus(false);
        return;
      }

      setGoogleUser(firebaseUser);
      setCheckingVoteStatus(true);
      void checkGoogleAccountEligibility(firebaseUser)
        .then((alreadyVoted) => {
          if (!isMountedRef.current) return;
          setHasAlreadyVoted(alreadyVoted);
          if (alreadyVoted) {
            clearPendingVoteFilmId();
            if (stepRef.current === 'google-auth' || stepRef.current === 'confirm-vote') {
              setStep('recorded');
            }
          } else if (stepRef.current === 'google-auth' && selectedIdRef.current) {
            setStep('confirm-vote');
          }
        })
        .catch(() => {
          if (!isMountedRef.current) return;
          setHasAlreadyVoted(false);
        })
        .finally(() => {
          if (isMountedRef.current) {
            setCheckingVoteStatus(false);
          }
        });
    });

    return () => unsubscribe();
  }, [checkGoogleAccountEligibility]);

  const loadVotingState = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const data = await fetchPublicVotingState();
      if (!isMountedRef.current) return;
      setState(data);
      setLoadError(null);
      if (data.serverNow) {
        const parsedServerMs = Date.parse(data.serverNow);
        if (!Number.isNaN(parsedServerMs)) {
          setServerOffsetMs(parsedServerMs - Date.now());
        }
      }
      const pendingFilm = readPendingVoteFilmId();
      if (
        pendingFilm &&
        !selectedIdRef.current &&
        data.submissions.some((s) => s.id === pendingFilm)
      ) {
        setSelectedId(pendingFilm);
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load Short Film voting details.'
      );
    } finally {
      if (isMountedRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadVotingState(true);
    const intervalId = window.setInterval(() => {
      void loadVotingState(false);
    }, 30_000);
    return () => window.clearInterval(intervalId);
  }, [loadVotingState]);

  useEffect(() => {
    const tickId = window.setInterval(() => {
      setClockNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(tickId);
  }, []);

  // Load school directory logos safely
  useEffect(() => {
    let cancelled = false;
    void fetchActiveSchools()
      .then((list) => {
        if (!cancelled) setDirectorySchools(list);
      })
      .catch(() => {
        // Non-fatal fallback
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Close video modal with Escape key
  useEffect(() => {
    if (!modalFilm) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModalFilm(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalFilm]);

  // Ensure selected film stays valid if nominees change
  useEffect(() => {
    if (!state || !selectedId) return;
    if (!state.submissions.some((s) => s.id === selectedId)) {
      setSelectedId('');
      clearPendingVoteFilmId();
    }
  }, [state, selectedId]);

  const schoolLogoLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const dirSchool of directorySchools) {
      if (dirSchool.logoUrl && isSafeImageUrl(dirSchool.logoUrl)) {
        map.set(normalizeSchoolName(dirSchool.name), dirSchool.logoUrl);
      }
    }
    for (const sch of state?.eligibleSchools ?? []) {
      if (sch.logoUrl && isSafeImageUrl(sch.logoUrl)) {
        map.set(normalizeSchoolName(sch.schoolName), sch.logoUrl);
      }
    }
    return map;
  }, [directorySchools, state?.eligibleSchools]);

  const getResolvedLogoUrl = useCallback(
    (film: { schoolName: string; schoolLogoUrl?: string | null }) => {
      if (film.schoolLogoUrl && isSafeImageUrl(film.schoolLogoUrl)) {
        return film.schoolLogoUrl;
      }
      return schoolLogoLookup.get(normalizeSchoolName(film.schoolName)) ?? null;
    },
    [schoolLogoLookup]
  );

  const serverNowMs = clockNowMs + serverOffsetMs;
  const votingStatus = state
    ? computeLiveVotingStatus(
        {
          votingStatus: state.votingStatus,
          opensAt: state.opensAt,
          closesAt: state.closesAt,
        },
        serverNowMs
      )
    : 'disabled';
  const votingOpen = votingStatus === 'open';
  const isUpcoming = votingStatus === 'upcoming';
  const isClosed = votingStatus === 'closed';

  const activeTheme = state?.theme ?? DEFAULT_VOTING_THEME;
  const accentColor = activeTheme.accentColor || '#AEDD00';
  const accentForeground = getContrastTextColor(accentColor);

  const submissions = useMemo(() => {
    const raw = state?.submissions ?? [];
    return raw.map((film) => ({
      ...film,
      schoolLogoUrl: getResolvedLogoUrl(film),
    }));
  }, [state?.submissions, getResolvedLogoUrl]);

  const selectedFilm = useMemo(
    () => submissions.find((s) => s.id === selectedId) ?? null,
    [submissions, selectedId]
  );

  const handleSelectFilmToVote = useCallback(
    (film: PublicFilmSubmission) => {
      setStepError(null);
      setRedirectingNotice(false);
      setModalFilm(null);

      if (!votingOpen) {
        setStepError(
          isUpcoming
            ? 'Voting has not opened yet.'
            : isClosed
              ? 'Public voting has closed.'
              : 'Voting is currently paused.'
        );
        scrollToPortal();
        return;
      }

      if (hasAlreadyVoted) {
        setStep('recorded');
        scrollToPortal();
        return;
      }

      setSelectedId(film.id);
      savePendingVoteFilmId(film.id);
      if (googleUser) {
        setStep('confirm-vote');
      } else {
        setStep('google-auth');
      }
      scrollToPortal();
    },
    [votingOpen, isUpcoming, isClosed, hasAlreadyVoted, googleUser, scrollToPortal]
  );

  const handleGoogleSignIn = async () => {
    setStepError(null);
    setRedirectingNotice(false);
    setSigningInGoogle(true);
    try {
      const user = await signInVoterWithGoogleAccount(selectedId || null);
      if (!isMountedRef.current) return;
      setGoogleUser(user);
      setCheckingVoteStatus(true);
      const alreadyVoted = await checkGoogleAccountEligibility(user);
      if (!isMountedRef.current) return;
      setHasAlreadyVoted(alreadyVoted);
      if (alreadyVoted) {
        clearPendingVoteFilmId();
        setStep('recorded');
      } else if (selectedId) {
        setStep('confirm-vote');
      } else {
        setStep('browse');
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      if (err instanceof Error && err.message === 'REDIRECT_STARTED') {
        setRedirectingNotice(true);
        return;
      }
      if (err instanceof Error && err.message === 'POPUP_CANCELLED') {
        return;
      }
      setStepError(
        err instanceof Error ? err.message : 'Google Sign-In could not be completed.'
      );
    } finally {
      if (isMountedRef.current) {
        setSigningInGoogle(false);
        setCheckingVoteStatus(false);
      }
    }
  };

  const handleSignOut = async () => {
    setStepError(null);
    setRedirectingNotice(false);
    try {
      await signOutVoterAccount();
      if (!isMountedRef.current) return;
      setGoogleUser(null);
      setHasAlreadyVoted(false);
      setJustSubmittedVote(false);
      setSelectedId('');
      setStep('browse');
    } catch {
      if (!isMountedRef.current) return;
      setStepError('Unable to sign out right now. Please try again.');
    }
  };

  const handleConfirmVote = async () => {
    if (!googleUser || !selectedFilm) return;
    setStepError(null);
    setSubmitting(true);
    try {
      const idToken = await googleUser.getIdToken(true);
      await preflightGoogleVote(idToken, selectedFilm.id);
      await castShortFilmVote(idToken, selectedFilm.id);
      if (!isMountedRef.current) return;
      clearPendingVoteFilmId();
      setHasAlreadyVoted(true);
      setJustSubmittedVote(true);
      setStep('recorded');
      scrollToPortal();
      void loadVotingState(false);
    } catch (err) {
      if (!isMountedRef.current) return;
      const msg = err instanceof Error ? err.message : 'Unable to record your vote.';
      if (msg.toLowerCase().includes('already')) {
        clearPendingVoteFilmId();
        setHasAlreadyVoted(true);
        setStep('recorded');
      } else {
        setStepError(msg);
      }
    } finally {
      if (isMountedRef.current) setSubmitting(false);
    }
  };

  const handleCancelFlow = () => {
    setStepError(null);
    setRedirectingNotice(false);
    setStep('browse');
  };

  const modalEmbedUrl = modalFilm ? getEmbeddableVideoUrl(modalFilm.videoUrl) : null;
  const modalSafeExternalUrl =
    modalFilm?.videoUrl && isSafeHttpUrl(modalFilm.videoUrl) ? modalFilm.videoUrl : null;

  const gridContainerClass =
    submissions.length === 1
      ? 'ix-glass-perspective mx-auto grid max-w-md grid-cols-1 gap-7'
      : submissions.length === 2
        ? 'ix-glass-perspective mx-auto grid max-w-4xl grid-cols-1 gap-7 md:grid-cols-2'
        : 'ix-glass-perspective mx-auto grid max-w-7xl grid-cols-1 gap-7 md:grid-cols-2 lg:grid-cols-3';

  return (
    <main
      style={
        {
          '--voting-accent': accentColor,
          '--voting-accent-fg': accentForeground,
        } as React.CSSProperties
      }
      className="relative min-h-[calc(100vh-4rem)] overflow-x-clip bg-[#080A09] px-4 pb-24 pt-28 text-[#F4F5F0] sm:px-6 sm:pt-32 lg:px-8 lg:pt-36"
    >
      {/* Subtle dark atmospheric accent lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px]"
        style={{
          background:
            'radial-gradient(ellipse 65% 58% at 50% 0%, rgba(174, 221, 0, 0.10) 0%, rgba(174, 221, 0, 0.025) 42%, transparent 74%)',
        }}
      />

      <div className="relative mx-auto max-w-7xl">
        {/* Page Title Only */}
        <h1 className="mb-12 text-center font-display text-4xl font-extrabold uppercase leading-[0.98] tracking-[-0.03em] text-white sm:mb-14 sm:text-6xl lg:text-7xl">
          YOUR VOTE.{' '}
          <span style={{ color: accentColor }} className="block sm:inline">
            YOUR CHOICE.
          </span>
        </h1>

        {/* Compact Interactive Auth / Confirm / Recorded Portal (only visible when active) */}
        <div ref={portalRef} className="mx-auto max-w-3xl scroll-mt-24">
          {stepError && (
            <div
              role="alert"
              className="mb-8 flex items-start gap-3 rounded-xl border border-red-500/35 bg-[#1A0D0E] px-4 py-3.5 text-sm text-red-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <div className="flex-1">{stepError}</div>
              <button
                type="button"
                onClick={() => setStepError(null)}
                aria-label="Dismiss error"
                className="text-red-300/80 hover:text-red-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {redirectingNotice && (
            <div className="mb-8 flex items-center gap-3 rounded-xl border border-[#AEDD00]/35 bg-[#101511] px-4 py-3.5 text-sm text-[#D7E2B8]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#AEDD00]" />
              <span>Redirecting to Google Sign-In...</span>
            </div>
          )}

          {/* Google Sign-In Step */}
          {step === 'google-auth' && selectedFilm && !hasAlreadyVoted && (
            <div className="mb-10 rounded-2xl border border-[#AEDD00]/35 bg-[#101412] p-6 shadow-[0_24px_60px_rgba(0,0,0,0.65)] sm:p-7">
              <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
                <div className="flex items-center gap-3.5">
                  <SchoolLogo
                    logoUrl={selectedFilm.schoolLogoUrl}
                    schoolName={selectedFilm.schoolName}
                    size="md"
                    surface="clean"
                  />
                  <div>
                    <p className="font-display text-lg font-bold text-white">
                      {selectedFilm.title}
                    </p>
                    <p className="font-sans text-xs text-[#9AA29C]">{selectedFilm.schoolName}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCancelFlow}
                  aria-label="Cancel voting flow"
                  className="rounded-lg border border-white/[0.12] bg-[#0B0E0D] p-2 text-[#9AA29C] transition-colors hover:border-white/30 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={signingInGoogle || checkingVoteStatus}
                  onClick={() => void handleGoogleSignIn()}
                  className="inline-flex items-center justify-center gap-3 rounded-xl bg-white px-6 py-3 font-sans text-sm font-semibold text-[#111315] transition-all hover:bg-[#F1F3F4] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <GoogleLogoMark />
                  <span>
                    {signingInGoogle
                      ? 'Connecting to Google...'
                      : checkingVoteStatus
                        ? 'Checking eligibility...'
                        : 'Continue with Google'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleCancelFlow}
                  className="rounded-xl border border-white/[0.12] px-5 py-3 font-sans text-xs font-semibold text-[#A3ABA5] transition-colors hover:border-white/30 hover:text-white"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Confirm Vote Step */}
          {step === 'confirm-vote' && googleUser && selectedFilm && !hasAlreadyVoted && (
            <div className="mb-10 rounded-2xl border border-[#AEDD00]/45 bg-[#101412] p-6 shadow-[0_24px_60px_rgba(0,0,0,0.72),0_0_40px_rgba(174,221,0,0.08)] sm:p-7">
              <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
                <div className="flex items-center gap-3.5">
                  <SchoolLogo
                    logoUrl={selectedFilm.schoolLogoUrl}
                    schoolName={selectedFilm.schoolName}
                    size="lg"
                    surface="clean"
                  />
                  <div>
                    <h2 className="font-display text-xl font-bold text-white">
                      {selectedFilm.title}
                    </h2>
                    <p className="font-sans text-xs text-[#9AA29C]">{selectedFilm.schoolName}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCancelFlow}
                  aria-label="Cancel confirmation"
                  className="rounded-lg border border-white/[0.12] bg-[#0B0E0D] p-2 text-[#9AA29C] transition-colors hover:border-white/30 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleConfirmVote()}
                    style={{
                      backgroundColor: accentColor,
                      color: accentForeground,
                    }}
                    className="inline-flex items-center justify-center gap-2 rounded-xl px-7 py-3 font-sans text-sm font-bold shadow-[0_0_24px_rgba(174,221,0,0.28)] transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Check className="h-4 w-4" />
                    <span>{submitting ? 'Submitting...' : 'Confirm Final Vote'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleCancelFlow}
                    className="rounded-xl border border-white/[0.12] px-5 py-3 font-sans text-xs font-semibold text-[#A3ABA5] transition-colors hover:border-white/30 hover:text-white disabled:opacity-50"
                  >
                    Cancel
                  </button>
                </div>

                <div className="flex items-center gap-2.5 text-xs text-[#8C948E]">
                  <span>{maskEmailAddress(googleUser.email)}</span>
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className="font-medium text-[#AEDD00] hover:underline"
                  >
                    Switch
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Vote Recorded Confirmation */}
          {(step === 'recorded' || (hasAlreadyVoted && googleUser)) && (
            <div className="mb-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#AEDD00]/40 bg-[#0F1510] p-5 shadow-[0_24px_60px_rgba(0,0,0,0.72),0_0_36px_rgba(174,221,0,0.08)] sm:p-6">
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#AEDD00]/45 bg-[#AEDD00]/15 text-[#AEDD00]">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-white">
                    {justSubmittedVote ? 'Vote Recorded' : 'Already Voted'}
                  </h2>
                  <p className="font-sans text-xs text-[#B6BEB8]">
                    {justSubmittedVote
                      ? 'Thank you for voting. Your vote is final.'
                      : ALREADY_VOTED_MESSAGE}
                  </p>
                </div>
              </div>

              {googleUser && (
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#0A0D0B] px-3.5 py-2 font-sans text-xs font-medium text-[#A3ABA5] transition-colors hover:border-white/30 hover:text-white"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign Out</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* School Nominee Voting Cards */}
        {loading ? (
          <div className="mx-auto grid max-w-4xl grid-cols-1 gap-7 md:grid-cols-2">
            {[0, 1].map((i) => (
              <div
                key={i}
                className="h-[400px] animate-pulse rounded-[22px] border border-white/[0.08] bg-[#101412]"
              />
            ))}
          </div>
        ) : loadError ? (
          <div className="mx-auto max-w-md rounded-2xl border border-red-500/30 bg-[#140D0E] px-6 py-10 text-center">
            <AlertCircle className="mx-auto h-7 w-7 text-red-400" />
            <p className="mt-3 font-sans text-sm text-red-200/90">{loadError}</p>
            <button
              type="button"
              onClick={() => void loadVotingState(true)}
              className="mt-5 rounded-lg border border-white/[0.16] bg-[#0B0E0D] px-5 py-2.5 font-sans text-xs font-semibold text-white transition-colors hover:border-[#AEDD00] hover:text-[#AEDD00]"
            >
              Try Again
            </button>
          </div>
        ) : submissions.length === 0 ? (
          <div className="mx-auto max-w-md rounded-2xl border border-white/[0.09] bg-[#0F1211] px-6 py-14 text-center">
            <Film className="mx-auto h-7 w-7 text-[#AEDD00]" />
            <p className="mt-3 font-display text-lg font-bold text-white">No Entries Yet</p>
          </div>
        ) : (
          <div className={gridContainerClass}>
            {submissions.map((film, idx) => (
              <FilmNomineeCard
                key={film.id}
                film={film}
                accent={getCardAccentByIndex(idx)}
                votingOpen={votingOpen}
                isUpcoming={isUpcoming}
                isClosed={isClosed}
                isSelected={selectedId === film.id}
                hasVoted={hasAlreadyVoted}
                isVotingBusy={submitting}
                onWatchFilm={(entry) => setModalFilm(entry)}
                onVote={handleSelectFilmToVote}
              />
            ))}
          </div>
        )}
      </div>

      {/* Responsive Film Viewing Modal (YouTube Embed) */}
      {modalFilm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="watch-film-modal-title"
          onClick={() => setModalFilm(null)}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl overflow-hidden rounded-2xl border border-white/[0.14] bg-[#0E1110] shadow-[0_32px_90px_rgba(0,0,0,0.9)]"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] px-5 py-4 sm:px-6">
              <div className="flex min-w-0 items-center gap-3.5">
                <SchoolLogo
                  logoUrl={getResolvedLogoUrl(modalFilm)}
                  schoolName={modalFilm.schoolName}
                  size="md"
                  surface="clean"
                />
                <div className="min-w-0">
                  <h2
                    id="watch-film-modal-title"
                    className="truncate font-display text-lg font-bold text-white"
                  >
                    {modalFilm.title}
                  </h2>
                  <p className="truncate font-sans text-xs text-[#9AA29C]">
                    {modalFilm.schoolName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalFilm(null)}
                aria-label="Close video player"
                className="rounded-lg border border-white/[0.12] bg-[#080A09] p-2 text-[#A3ABA5] transition-colors hover:border-[#AEDD00]/60 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Responsive 16:9 Video Area */}
            <div className="relative aspect-video w-full bg-black">
              {modalEmbedUrl ? (
                <iframe
                  src={modalEmbedUrl}
                  title={`${modalFilm.title} by ${modalFilm.schoolName}`}
                  className="h-full w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                />
              ) : modalSafeExternalUrl ? (
                <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
                  <Play className="h-10 w-10 text-[#AEDD00]" />
                  <a
                    href={modalSafeExternalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl bg-[#AEDD00] px-5 py-2.5 font-sans text-xs font-bold text-[#080A09] transition-all hover:brightness-110"
                  >
                    <span>Watch Video</span>
                    <ArrowUpRight className="h-4 w-4" />
                  </a>
                </div>
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-[#9AA29C]">
                  Video link unavailable.
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-end gap-2.5 border-t border-white/[0.08] px-5 py-4 sm:px-6">
              {modalSafeExternalUrl && (
                <a
                  href={modalSafeExternalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.14] px-3.5 py-2 font-sans text-xs font-semibold text-[#E6EAE7] transition-colors hover:border-[#AEDD00]/60 hover:text-[#AEDD00]"
                >
                  <span>YouTube</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              )}
              <button
                type="button"
                disabled={!votingOpen || hasAlreadyVoted}
                onClick={() => handleSelectFilmToVote(modalFilm)}
                style={
                  votingOpen && !hasAlreadyVoted
                    ? { backgroundColor: accentColor, color: accentForeground }
                    : undefined
                }
                className={`inline-flex items-center gap-2 rounded-lg px-5 py-2 font-sans text-xs font-bold transition-all ${
                  votingOpen && !hasAlreadyVoted
                    ? 'hover:brightness-110'
                    : 'cursor-not-allowed border border-white/[0.1] bg-[#161A18] text-[#8C948E]'
                }`}
              >
                <Check className="h-3.5 w-3.5" />
                <span>
                  {hasAlreadyVoted
                    ? 'Vote Recorded'
                    : votingOpen
                      ? 'Vote'
                      : isUpcoming
                        ? 'Opens Soon'
                        : isClosed
                          ? 'Voting Closed'
                          : 'Voting Paused'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
