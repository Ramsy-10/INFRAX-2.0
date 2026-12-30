import {
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { AlertCircle, Lock, LogIn } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { auth, googleProvider } from '../../lib/firebase';

interface AdminLoginPageProps {
  currentUser: User | null;
  authError: string | null;
}

export function AdminLoginPage({ currentUser, authError }: AdminLoginPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Admin Login | InfraX';
  }, []);

  const handleEmailLogin = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!email.trim() || !password) {
      setErrorMsg('Please enter your administrator email and password.');
      return;
    }

    setSubmitting(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/operation-not-allowed') {
        setErrorMsg(
          'Email/Password sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method). Use Google Sign-In below or enable Email/Password in Firebase Console.'
        );
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setErrorMsg('Invalid administrator email or password.');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const displayedError = errorMsg || authError;

  return (
    <div className="bg-infra-atmosphere flex min-h-screen items-center justify-center bg-[#080A08] px-4 py-12 text-[#F4F5F0]">
      <div className="w-full max-w-md rounded-xl border border-[#F4F5F0]/[0.12] bg-[#151715] p-7 sm:p-9">
        <div className="flex items-center justify-between border-b border-[#F4F5F0]/[0.09] pb-5">
          <img
            src="/assets/infrax-logo.svg"
            alt="InfraX"
            className="h-8 w-28 object-contain object-left"
          />
          <span className="ix-kicker inline-flex items-center gap-1.5 text-[11px]">
            <Lock className="h-3.5 w-3.5" />
            <span>Admin</span>
          </span>
        </div>

        <h1 className="ix-subsection-title mt-6">
          Administrator Sign In
        </h1>
        <p className="ix-description mt-1.5 text-sm">
          Sign in with an authorized InfraX administrator account to manage content, links, and
          PDFs.
        </p>

        {displayedError && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2.5 rounded-lg border border-red-500/40 bg-red-950/30 p-3.5 text-xs leading-relaxed text-red-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <span>{displayedError}</span>
          </div>
        )}

        {currentUser && authError ? (
          <div className="mt-6 space-y-4">
            <div className="rounded-lg border border-[#F4F5F0]/[0.09] bg-[#080A08] p-4 text-xs text-[#92978F]">
              Signed in as <strong className="text-[#F4F5F0]">{currentUser.email}</strong>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="ix-btn-secondary w-full bg-[#080A08] px-5 py-3"
            >
              Sign Out &amp; Switch Account
            </button>
          </div>
        ) : (
          <>
            <form onSubmit={handleEmailLogin} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="admin-email"
                  className="block font-sans text-xs font-medium text-[#92978F]"
                >
                  Administrator Email
                </label>
                <input
                  id="admin-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@example.com"
                  className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3.5 py-2.5 font-sans text-sm text-[#F4F5F0] placeholder:text-[#92978F]/50 focus:border-[#AEDD00] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-password"
                  className="block font-sans text-xs font-medium text-[#92978F]"
                >
                  Password
                </label>
                <input
                  id="admin-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3.5 py-2.5 font-sans text-sm text-[#F4F5F0] placeholder:text-[#92978F]/50 focus:border-[#AEDD00] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="ix-btn-primary min-h-[46px] w-full px-5 py-3"
              >
                <LogIn className="h-4 w-4" />
                <span>{submitting ? 'Signing In...' : 'Sign In'}</span>
              </button>
            </form>

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-[#F4F5F0]/[0.09]" />
              <span className="font-sans text-xs font-medium text-[#92978F]">
                Or
              </span>
              <div className="h-px flex-1 bg-[#F4F5F0]/[0.09]" />
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={handleGoogleLogin}
              className="ix-btn-secondary min-h-[46px] w-full bg-[#080A08] px-5 py-3"
            >
              <span>Continue with Google</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
