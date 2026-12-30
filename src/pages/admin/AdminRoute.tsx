import { onAuthStateChanged, type User } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { verifyAdminSession } from '../../lib/adminFirestore';
import { auth } from '../../lib/firebase';
import { AdminDashboardPage } from './AdminDashboardPage';
import { AdminLoginPage } from './AdminLoginPage';

export function AdminRoute() {
  const [checking, setChecking] = useState(true);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (cancelled) return;
      setChecking(true);
      setAuthError(null);
      setCurrentUser(user);

      if (!user) {
        setIsAuthorized(false);
        setChecking(false);
        return;
      }

      if (!user.emailVerified) {
        setIsAuthorized(false);
        setAuthError(
          'Your administrator account email must be verified before accessing the InfraX Admin Panel.'
        );
        setChecking(false);
        return;
      }

      try {
        await verifyAdminSession();
        if (cancelled) return;
        setIsAuthorized(true);
      } catch (err) {
        if (cancelled) return;
        const status = (err as { status?: number })?.status;
        setIsAuthorized(false);
        setAuthError(
          status === 403
            ? 'This account is not authorized to access the InfraX Admin Panel.'
            : err instanceof Error && err.message
              ? err.message
              : 'Unable to verify administrator privileges. Please try again.'
        );
      } finally {
        if (!cancelled) {
          setChecking(false);
        }
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050505] text-white">
        <p className="font-sans text-xs font-medium text-[#A0A0A0]">
          Verifying Session...
        </p>
      </div>
    );
  }

  if (!currentUser || !isAuthorized) {
    return <AdminLoginPage currentUser={currentUser} authError={authError} />;
  }

  return <AdminDashboardPage currentUser={currentUser} />;
}
