import {
  getRedirectResult,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import { auth } from './firebase';

export const ALREADY_VOTED_MESSAGE =
  "You have already cast your vote for the InfraX 2027 People's Choice Award. Thank you for participating!";

export const PENDING_VOTE_FILM_KEY = 'infrax_pending_vote_film_id';

export function savePendingVoteFilmId(filmId: string): void {
  try {
    if (filmId) {
      window.sessionStorage.setItem(PENDING_VOTE_FILM_KEY, filmId);
    }
  } catch {
    // sessionStorage may be unavailable in restricted contexts
  }
}

export function readPendingVoteFilmId(): string | null {
  try {
    const val = window.sessionStorage.getItem(PENDING_VOTE_FILM_KEY);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

export function clearPendingVoteFilmId(): void {
  try {
    window.sessionStorage.removeItem(PENDING_VOTE_FILM_KEY);
  } catch {
    // ignore storage errors
  }
}

export function isGoogleAuthenticatedVoter(user: User | null): user is User {
  if (!user || !user.uid || !user.email || !user.emailVerified) {
    return false;
  }
  return user.providerData.some((p) => p.providerId === 'google.com');
}

export function maskEmailAddress(email: string | null | undefined): string {
  const clean = (email || '').trim().toLowerCase();
  const parts = clean.split('@');
  if (parts.length !== 2) return 'verified@gmail.com';
  const [local, domain] = parts;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${'*'.repeat(Math.max(2, local.length - visible.length))}@${domain}`;
}

export async function consumeRedirectSignInResult(): Promise<User | null> {
  try {
    const result = await getRedirectResult(auth);
    if (!result?.user) return null;
    if (!isGoogleAuthenticatedVoter(result.user)) {
      throw new Error('Please choose a verified Google account to continue.');
    }
    return result.user;
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'auth/no-auth-event' || code === 'auth/cancelled-popup-request') {
      return null;
    }
    if (err instanceof Error && err.message) {
      throw err;
    }
    return null;
  }
}

export async function signInVoterWithGoogleAccount(pendingFilmId?: string | null): Promise<User> {
  if (pendingFilmId) {
    savePendingVoteFilmId(pendingFilmId);
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  try {
    const result = await signInWithPopup(auth, provider);
    if (!result.user || !result.user.emailVerified) {
      throw new Error('Please choose a verified Google account to continue.');
    }
    return result.user;
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('POPUP_CANCELLED');
    }
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, provider);
      throw new Error('REDIRECT_STARTED');
    }
    if (code === 'auth/network-request-failed') {
      throw new Error(
        'Network error while connecting to Google Sign-In. Please check your connection and try again.'
      );
    }
    if (err instanceof Error && err.message) {
      throw err;
    }
    throw new Error('Google Sign-In could not be completed. Please try again.');
  }
}

export async function signOutVoterAccount(): Promise<void> {
  clearPendingVoteFilmId();
  await signOut(auth);
}

