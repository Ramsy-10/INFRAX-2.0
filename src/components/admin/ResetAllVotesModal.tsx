import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
} from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  RotateCcw,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { auth, googleProvider } from '../../lib/firebase';
import { resetAllAdminVotes, type AdminVotingResetResult } from '../../lib/votingApi';

interface ResetAllVotesModalProps {
  open: boolean;
  totalVotesCount: number;
  filmsCount: number;
  schoolsCount: number;
  onClose: () => void;
  onResetSuccess: (result: AdminVotingResetResult) => Promise<void>;
}

const REQUIRED_PHRASE = 'DELETE ALL VOTES';
const COUNTDOWN_SECONDS = 10;

export function ResetAllVotesModal({
  open,
  totalVotesCount,
  filmsCount,
  schoolsCount,
  onClose,
  onResetSuccess,
}: ResetAllVotesModalProps) {
  const [warningAcknowledged, setWarningAcknowledged] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [reauthBusy, setReauthBusy] = useState(false);
  const [reauthToken, setReauthToken] = useState<string | null>(null);
  const [reauthEmail, setReauthEmail] = useState<string | null>(null);
  const [reauthError, setReauthError] = useState<string | null>(null);

  const [typedPhrase, setTypedPhrase] = useState('');
  const [countdownStarted, setCountdownStarted] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(COUNTDOWN_SECONDS);
  const [executing, setExecuting] = useState(false);
  const [executeError, setExecuteError] = useState<string | null>(null);

  const currentUser = auth.currentUser;
  const providers = (currentUser?.providerData ?? []).map((p) => p.providerId);
  const supportsPassword = providers.includes('password');
  const supportsGoogle = providers.includes('google.com') || !supportsPassword;

  // Reset modal internal state whenever opened/closed
  useEffect(() => {
    if (!open) {
      setWarningAcknowledged(false);
      setPasswordInput('');
      setReauthBusy(false);
      setReauthToken(null);
      setReauthEmail(null);
      setReauthError(null);
      setTypedPhrase('');
      setCountdownStarted(false);
      setSecondsLeft(COUNTDOWN_SECONDS);
      setExecuting(false);
      setExecuteError(null);
    }
  }, [open]);

  const phraseMatches = typedPhrase === REQUIRED_PHRASE;
  const preconditionsMet = warningAcknowledged && Boolean(reauthToken) && phraseMatches;

  // Cancel countdown automatically if preconditions are revoked
  useEffect(() => {
    if (!preconditionsMet && countdownStarted) {
      setCountdownStarted(false);
      setSecondsLeft(COUNTDOWN_SECONDS);
    }
  }, [preconditionsMet, countdownStarted]);

  // 10-second safety countdown timer
  useEffect(() => {
    if (!open || !countdownStarted || !preconditionsMet) return;
    if (secondsLeft <= 0) return;

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [open, countdownStarted, preconditionsMet, secondsLeft]);

  if (!open) return null;

  const handlePasswordReauth = async () => {
    setReauthError(null);
    const user = auth.currentUser;
    if (!user || !user.email) {
      setReauthError('No active administrator session found. Please sign in again.');
      return;
    }
    if (!passwordInput) {
      setReauthError('Enter your current administrator password to verify your identity.');
      return;
    }

    setReauthBusy(true);
    try {
      const cred = EmailAuthProvider.credential(user.email, passwordInput);
      const result = await reauthenticateWithCredential(user, cred);
      const freshToken = await result.user.getIdToken(true);
      setReauthToken(freshToken);
      setReauthEmail(result.user.email ?? user.email);
      setPasswordInput('');
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (
        code === 'auth/wrong-password' ||
        code === 'auth/invalid-credential' ||
        code === 'auth/invalid-login-credentials'
      ) {
        setReauthError('Incorrect administrator password. Re-authentication failed.');
      } else if (code === 'auth/too-many-requests') {
        setReauthError('Too many failed attempts. Please wait briefly before retrying.');
      } else {
        setReauthError(
          err instanceof Error ? err.message : 'Unable to re-authenticate with password.'
        );
      }
    } finally {
      setReauthBusy(false);
    }
  };

  const handleGoogleReauth = async () => {
    setReauthError(null);
    const user = auth.currentUser;
    if (!user) {
      setReauthError('No active administrator session found. Please sign in again.');
      return;
    }

    setReauthBusy(true);
    try {
      googleProvider.setCustomParameters({
        prompt: 'select_account',
        ...(user.email ? { login_hint: user.email } : {}),
      });
      const result = await reauthenticateWithPopup(user, googleProvider);
      const freshToken = await result.user.getIdToken(true);
      setReauthToken(freshToken);
      setReauthEmail(result.user.email ?? user.email ?? 'Authenticated Admin');
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user') {
        setReauthError('Google re-authentication popup was closed before completing verification.');
      } else if (code === 'auth/user-mismatch') {
        setReauthError(
          'You signed in with a different Google account. Please select the currently signed-in administrator account.'
        );
      } else {
        setReauthError(
          err instanceof Error ? err.message : 'Unable to complete Google re-authentication.'
        );
      }
    } finally {
      setReauthBusy(false);
    }
  };

  const handleStartCountdown = () => {
    if (!preconditionsMet) return;
    setExecuteError(null);
    setSecondsLeft(COUNTDOWN_SECONDS);
    setCountdownStarted(true);
  };

  const handleExecuteReset = async () => {
    if (!preconditionsMet || !countdownStarted || secondsLeft > 0 || !reauthToken) {
      return;
    }

    setExecuteError(null);
    setExecuting(true);
    try {
      // Refresh token without changing auth_time so token isn't expired if user waited
      const activeUser = auth.currentUser;
      const latestToken = activeUser ? await activeUser.getIdToken(true) : reauthToken;

      const summary = await resetAllAdminVotes({
        idToken: latestToken || reauthToken,
        warningAcknowledged: true,
        confirmationText: REQUIRED_PHRASE,
      });

      await onResetSuccess(summary);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Vote reset failed.';
      setExecuteError(msg);
      if (
        msg.toLowerCase().includes('re-authentication') ||
        msg.toLowerCase().includes('reauth')
      ) {
        setReauthToken(null);
        setReauthEmail(null);
        setCountdownStarted(false);
        setSecondsLeft(COUNTDOWN_SECONDS);
      }
    } finally {
      setExecuting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-votes-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-red-500/40 bg-[#121312] p-6 text-[#F4F5F0] shadow-[0_24px_80px_rgba(0,0,0,0.85)] sm:p-7">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#F4F5F0]/[0.1] pb-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-red-500/40 bg-red-950/60 text-red-400">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-red-400">
                High-Security Voting Reset Protocol
              </p>
              <h2
                id="reset-votes-modal-title"
                className="mt-0.5 font-display text-xl font-bold tracking-tight text-[#F4F5F0]"
              >
                Reset All Submitted Votes
              </h2>
            </div>
          </div>

          <button
            type="button"
            disabled={executing}
            onClick={onClose}
            aria-label="Cancel and close reset dialog"
            className="rounded-lg border border-[#F4F5F0]/[0.12] bg-[#080A08] p-2 text-[#92978F] transition-colors hover:border-[#F4F5F0]/30 hover:text-[#F4F5F0] disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {/* STAGE 1: Prominent Permanent-Deletion Warning */}
          <div className="rounded-xl border border-red-500/40 bg-red-950/30 p-4">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <div className="space-y-2 text-xs leading-relaxed">
                <p className="font-display text-sm font-bold text-red-200">
                  1. Permanent Vote Deletion Warning
                </p>
                <p className="font-sans text-red-100/90">
                  This testing action permanently erases all{' '}
                  <strong className="text-white tabular-nums">{totalVotesCount}</strong>{' '}
                  recorded ballot(s) and resets voting eligibility for every Google account.
                  This cannot be undone.
                </p>

                <div className="grid gap-3 pt-1 sm:grid-cols-2">
                  <div className="rounded-lg border border-red-500/30 bg-[#080A08]/80 p-3">
                    <p className="font-sans text-[11px] font-bold uppercase tracking-[0.06em] text-red-300">
                      Will Be Permanently Deleted
                    </p>
                    <ul className="mt-1.5 list-disc space-y-1 pl-4 font-sans text-[11px] text-red-100/85">
                      <li>All People&apos;s Choice submitted ballots</li>
                      <li>Google account voter locks (re-enables all accounts)</li>
                      <li>Vote duplicate-prevention &amp; session logs</li>
                      <li>All vote totals &amp; daily vote statistics</li>
                    </ul>
                  </div>

                  <div className="rounded-lg border border-[#AEDD00]/30 bg-[#080A08]/80 p-3">
                    <p className="font-sans text-[11px] font-bold uppercase tracking-[0.06em] text-[#AEDD00]">
                      Will Remain 100% Untouched
                    </p>
                    <ul className="mt-1.5 list-disc space-y-1 pl-4 font-sans text-[11px] text-[#D1D4CC]">
                      <li>All {filmsCount} short film submissions, videos &amp; thumbnails</li>
                      <li>All {schoolsCount} participating school names &amp; logos</li>
                      <li>School-to-film links &amp; official judges&apos; scores</li>
                      <li>Schedule settings, admin accounts &amp; registrations</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* STAGE 2: Explicit Admin Acknowledgement Checkbox */}
          <div className="rounded-xl border border-[#F4F5F0]/[0.1] bg-[#080A08] p-4">
            <p className="font-display text-xs font-semibold uppercase tracking-[0.06em] text-[#92978F]">
              2. Explicit Administrator Acknowledgement
            </p>
            <label className="mt-2.5 flex cursor-pointer items-start gap-3 font-sans text-xs leading-relaxed text-[#F4F5F0]">
              <input
                type="checkbox"
                checked={warningAcknowledged}
                disabled={executing}
                onChange={(e) => setWarningAcknowledged(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-red-500"
              />
              <span>
                I understand that this will permanently delete all submitted votes and restore
                Google account voting eligibility for testing, while keeping all uploaded films,
                thumbnails, school names, logos, and settings intact.
              </span>
            </label>
          </div>

          {/* STAGE 3: Live Administrator Re-Authentication */}
          <div
            className={`rounded-xl border p-4 transition-opacity ${
              warningAcknowledged
                ? 'border-[#F4F5F0]/[0.12] bg-[#080A08]'
                : 'border-[#F4F5F0]/[0.06] bg-[#080A08]/50 opacity-60'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-2 font-display text-xs font-semibold uppercase tracking-[0.06em] text-[#92978F]">
                <Lock className="h-3.5 w-3.5 text-[#AEDD00]" />
                <span>3. Administrator Re-Authentication</span>
              </p>
              {reauthToken && (
                <span className="inline-flex items-center gap-1.5 font-sans text-xs font-semibold text-[#AEDD00]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Verified ({reauthEmail})</span>
                </span>
              )}
            </div>

            {!reauthToken ? (
              <div className="mt-3 space-y-3">
                <p className="font-sans text-xs text-[#92978F]">
                  Re-authenticate as{' '}
                  <strong className="text-[#F4F5F0]">{currentUser?.email || 'Admin'}</strong>{' '}
                  right now before continuing.
                </p>

                {supportsPassword && (
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="password"
                      autoComplete="current-password"
                      disabled={!warningAcknowledged || reauthBusy || executing}
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="Re-enter administrator password"
                      className="flex-1 rounded-lg border border-[#F4F5F0]/[0.14] bg-[#151715] px-3 py-2 font-sans text-xs text-[#F4F5F0] placeholder:text-[#92978F]/60 focus:border-[#AEDD00] focus:outline-none disabled:opacity-50"
                    />
                    <button
                      type="button"
                      disabled={!warningAcknowledged || reauthBusy || executing}
                      onClick={() => void handlePasswordReauth()}
                      className="rounded-lg border border-[#F4F5F0]/[0.18] bg-[#151715] px-4 py-2 font-sans text-xs font-semibold text-[#F4F5F0] transition-colors hover:border-[#AEDD00] hover:text-[#AEDD00] disabled:opacity-50"
                    >
                      {reauthBusy ? 'Verifying...' : 'Verify Password'}
                    </button>
                  </div>
                )}

                {supportsGoogle && (
                  <button
                    type="button"
                    disabled={!warningAcknowledged || reauthBusy || executing}
                    onClick={() => void handleGoogleReauth()}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#F4F5F0]/[0.18] bg-[#151715] px-4 py-2 font-sans text-xs font-semibold text-[#F4F5F0] transition-colors hover:border-[#AEDD00] hover:text-[#AEDD00] disabled:opacity-50"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    <span>
                      {reauthBusy ? 'Waiting for Google Verification...' : 'Re-Authenticate with Google'}
                    </span>
                  </button>
                )}

                {reauthError && (
                  <p role="alert" className="font-sans text-xs text-red-300">
                    {reauthError}
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-2 font-sans text-xs text-[#D1D4CC]">
                Fresh identity verification confirmed. You may now proceed to final typed confirmation.
              </p>
            )}
          </div>

          {/* STAGE 4: Manual Exact Phrase Confirmation */}
          <div
            className={`rounded-xl border p-4 transition-opacity ${
              warningAcknowledged && reauthToken
                ? 'border-[#F4F5F0]/[0.12] bg-[#080A08]'
                : 'border-[#F4F5F0]/[0.06] bg-[#080A08]/50 opacity-60'
            }`}
          >
            <label
              htmlFor="reset-votes-phrase-input"
              className="block font-display text-xs font-semibold uppercase tracking-[0.06em] text-[#92978F]"
            >
              4. Manual Confirmation Phrase
            </label>
            <p className="mt-1.5 font-sans text-xs text-[#D1D4CC]">
              Manually type{' '}
              <code className="rounded bg-red-950/70 px-1.5 py-0.5 font-mono text-xs font-bold text-red-300">
                {REQUIRED_PHRASE}
              </code>{' '}
              below (case-sensitive):
            </p>
            <input
              id="reset-votes-phrase-input"
              type="text"
              autoComplete="off"
              spellCheck={false}
              disabled={!warningAcknowledged || !reauthToken || executing}
              value={typedPhrase}
              onPaste={(e) => e.preventDefault()}
              onChange={(e) => setTypedPhrase(e.target.value)}
              placeholder={`Type ${REQUIRED_PHRASE}`}
              className="mt-2.5 w-full rounded-lg border border-[#F4F5F0]/[0.16] bg-[#151715] px-3.5 py-2.5 font-sans text-sm font-semibold tracking-wide text-[#F4F5F0] placeholder:font-normal placeholder:tracking-normal placeholder:text-[#92978F]/50 focus:border-red-400 focus:outline-none disabled:opacity-50"
            />
          </div>

          {/* STAGE 5 & 6: 10-Second Cancellation Countdown + Final Execution */}
          <div
            className={`rounded-xl border p-4 transition-opacity ${
              preconditionsMet
                ? 'border-red-500/40 bg-red-950/20'
                : 'border-[#F4F5F0]/[0.06] bg-[#080A08]/50 opacity-60'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-2 font-display text-xs font-semibold uppercase tracking-[0.06em] text-[#92978F]">
                <Clock className="h-3.5 w-3.5 text-red-400" />
                <span>5. 10-Second Safety Countdown &amp; Final Execution</span>
              </p>
              {countdownStarted && (
                <span className="font-display text-xs font-bold text-red-300 tabular-nums">
                  {secondsLeft > 0 ? `Unlocking in ${secondsLeft}s` : 'Ready to Execute'}
                </span>
              )}
            </div>

            {!countdownStarted ? (
              <p className="mt-2 font-sans text-xs text-[#92978F]">
                Complete steps 2, 3, and 4 to begin the mandatory 10-second cancellation window
                before the reset button is enabled.
              </p>
            ) : secondsLeft > 0 ? (
              <div className="mt-3 space-y-2">
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#080A08]">
                  <div
                    className="h-full rounded-full bg-red-500 transition-all duration-1000 ease-linear"
                    style={{
                      width: `${Math.round(
                        ((COUNTDOWN_SECONDS - secondsLeft) / COUNTDOWN_SECONDS) * 100
                      )}%`,
                    }}
                  />
                </div>
                <p className="font-sans text-xs text-red-200">
                  Safety delay active: execution unlocks in{' '}
                  <strong className="tabular-nums">{secondsLeft}</strong> second(s). Click Cancel
                  at any time to abort.
                </p>
              </div>
            ) : (
              <p className="mt-2 font-sans text-xs font-semibold text-red-200">
                All verification stages and countdown complete. Click the button below to erase
                all votes and reset voter locks now.
              </p>
            )}
          </div>

          {executeError && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/40 bg-red-950/50 p-3.5 font-sans text-xs text-red-200"
            >
              {executeError}
            </div>
          )}

          {/* Action Footer */}
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#F4F5F0]/[0.1] pt-4">
            <button
              type="button"
              disabled={executing}
              onClick={onClose}
              className="rounded-lg border border-[#F4F5F0]/[0.16] bg-[#080A08] px-4 py-2.5 font-sans text-xs font-semibold text-[#F4F5F0] transition-colors hover:border-[#F4F5F0]/40 disabled:opacity-50"
            >
              Cancel Reset
            </button>

            {!countdownStarted ? (
              <button
                type="button"
                disabled={!preconditionsMet || executing}
                onClick={handleStartCountdown}
                className="inline-flex items-center gap-2 rounded-lg border border-red-400/50 bg-red-600/90 px-5 py-2.5 font-sans text-xs font-bold text-white transition-colors hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Clock className="h-3.5 w-3.5" />
                <span>Start 10s Safety Countdown</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!preconditionsMet || secondsLeft > 0 || executing}
                onClick={() => void handleExecuteReset()}
                className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-5 py-2.5 font-sans text-xs font-bold text-white transition-colors hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <RotateCcw className={`h-3.5 w-3.5 ${executing ? 'animate-spin' : ''}`} />
                <span>
                  {executing
                    ? 'Resetting All Votes...'
                    : secondsLeft > 0
                      ? `Confirm Reset (${secondsLeft}s)`
                      : 'Execute Reset All Votes'}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
