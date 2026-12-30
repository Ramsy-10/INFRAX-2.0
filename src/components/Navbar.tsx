import { ArrowRight, Menu, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';

const NAV_ITEMS = [
  { label: 'Home', to: '/', end: true },
  { label: 'Competitions', to: '/competitions', end: false },
  { label: 'Workshops', to: '/workshops', end: false },
  { label: 'Voting', to: '/vote', end: false },
] as const;

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const location = useLocation();
  const navigate = useNavigate();
  const mobileTriggerRef = useRef<HTMLButtonElement | null>(null);

  const isHome = location.pathname === '/';

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!mobileOpen) return;

    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;

    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
        mobileTriggerRef.current?.focus();
      }
    };

    const handleResize = () => {
      if (window.innerWidth >= 768) {
        setMobileOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);

    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, [mobileOpen]);

  const handleContactClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    setMobileOpen(false);

    if (location.pathname === '/') {
      const target = document.getElementById('contact');
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }

    navigate('/#contact');
    window.setTimeout(() => {
      const target = document.getElementById('contact');
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 120);
  };

  const hasGlassBackdrop = scrolled || !isHome;

  const mobileDrawer =
    mobileOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            id="mobile-navigation-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
            className="fixed inset-0 z-[100] flex h-[100dvh] w-full flex-col bg-[#080A09] text-white md:hidden"
          >
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/[0.08] px-4 sm:px-6">
              <Link
                to="/"
                onClick={() => setMobileOpen(false)}
                aria-label="InfraX Home"
                className="flex shrink-0 items-center whitespace-nowrap"
              >
                <img
                  src="/assets/infrax-logo.svg"
                  alt="InfraX"
                  className="h-8 w-28 object-contain object-left sm:h-9 sm:w-32"
                />
              </Link>

              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  window.requestAnimationFrame(() => mobileTriggerRef.current?.focus());
                }}
                aria-label="Close navigation menu"
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-white/14 bg-[#131614] text-white transition-colors hover:border-[#AEDD00]/70 hover:text-[#AEDD00]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-6 sm:px-6">
              <nav aria-label="Mobile navigation links" className="flex flex-col">
                {NAV_ITEMS.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `flex min-h-[54px] items-center justify-between border-b border-white/[0.08] px-1 font-sans text-base font-medium transition-colors ${
                        isActive ? 'text-[#AEDD00]' : 'text-white hover:text-[#AEDD00]'
                      }`
                    }
                  >
                    <span>{item.label}</span>
                  </NavLink>
                ))}

                <a
                  href="/#contact"
                  onClick={handleContactClick}
                  className="flex min-h-[54px] items-center justify-between border-b border-white/[0.08] px-1 font-sans text-base font-medium text-white transition-colors hover:text-[#AEDD00]"
                >
                  <span>Contact</span>
                </a>
              </nav>
            </div>

            <div className="shrink-0 border-t border-white/[0.08] bg-[#0E1110] px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
              <Link
                to="/register"
                onClick={() => setMobileOpen(false)}
                className="ix-btn-primary min-h-[48px] w-full justify-center text-[15px]"
              >
                <span>Register Now</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <header
        className={`fixed top-0 left-0 right-0 z-50 transition-colors duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          hasGlassBackdrop
            ? `border-b border-white/[0.08] bg-[#080A09]/92 ${!isHome ? 'backdrop-blur-xl' : ''}`
            : 'border-b border-transparent bg-gradient-to-b from-[#080A09]/82 via-[#080A09]/35 to-transparent'
        }`}
      >
        <div className="ix-container flex h-16 items-center justify-between gap-4 lg:gap-8">
          <Link
            to="/"
            aria-label="InfraX Home"
            className="flex shrink-0 items-center whitespace-nowrap focus-visible:outline-[#AEDD00]"
          >
            <img
              src="/assets/infrax-logo.svg"
              alt="InfraX"
              className="h-8 w-28 object-contain object-left sm:h-9 sm:w-32"
            />
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center md:flex md:gap-5 lg:gap-7"
          >
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `ix-nav-link ${
                    isActive ? 'text-white' : 'text-[#939A91] hover:text-white'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span>{item.label}</span>
                    <span
                      className={`absolute right-0 -bottom-0.5 left-0 h-[1.5px] origin-left bg-[#AEDD00] transition-transform duration-200 ${
                        isActive ? 'scale-x-100' : 'scale-x-0'
                      }`}
                    />
                  </>
                )}
              </NavLink>
            ))}

            <a
              href="/#contact"
              onClick={handleContactClick}
              className={`ix-nav-link ${
                location.pathname === '/' && location.hash === '#contact'
                  ? 'text-white'
                  : 'text-[#939A91] hover:text-white'
              }`}
            >
              <span>Contact</span>
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-3">
            <Link
              to="/register"
              className="ix-btn-primary hidden min-h-[38px] rounded-full px-5 py-1.5 text-[13px] md:inline-flex"
            >
              <span>Register Now</span>
            </Link>

            <button
              ref={mobileTriggerRef}
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-expanded={mobileOpen}
              aria-controls="mobile-navigation-drawer"
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-white/14 bg-[#131614] text-white transition-colors hover:border-[#AEDD00]/60 hover:text-[#AEDD00] md:hidden"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </header>

      {mobileDrawer}
    </>
  );
}
