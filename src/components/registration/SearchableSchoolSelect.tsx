import { Building2, Check, ChevronDown, Search, ShieldCheck, X } from 'lucide-react';
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { Link } from 'react-router-dom';
import { HOST_SCHOOL_ID } from '../../lib/schoolDirectoryFirestore';
import type { SchoolRecord } from '../../types/infrax';
import { SchoolLogo } from '../common/SchoolLogo';

interface SearchableSchoolSelectProps {
  schools: SchoolRecord[];
  selectedSchoolId: string;
  loading: boolean;
  error: string | null;
  fieldError?: string | null;
  onSelectSchool: (school: SchoolRecord | null) => void;
  onBlur?: () => void;
}

export function SearchableSchoolSelect({
  schools,
  selectedSchoolId,
  loading,
  error,
  fieldError,
  onSelectSchool,
  onBlur,
}: SearchableSchoolSelectProps) {
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);

  // Strictly active schools only — never allow inactive or arbitrary free-text entries
  const activeSchools = useMemo(
    () => schools.filter((s) => s.isActive),
    [schools]
  );

  const selectedSchool = useMemo(
    () => activeSchools.find((s) => s.id === selectedSchoolId) ?? null,
    [activeSchools, selectedSchoolId]
  );

  const filteredSchools = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return activeSchools;
    return activeSchools.filter((s) => s.name.toLowerCase().includes(q));
  }, [activeSchools, query]);

  useEffect(() => {
    if (!isOpen) return;
    const focusTimer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 20);
    return () => window.clearTimeout(focusTimer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
        onBlur?.();
      }
    };

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        onBlur?.();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onBlur]);

  useEffect(() => {
    setHighlightedIndex(filteredSchools.length > 0 ? 0 : -1);
  }, [query, filteredSchools.length]);

  const handleToggle = () => {
    if (loading || Boolean(error)) return;
    setIsOpen((prev) => {
      const next = !prev;
      if (!next) {
        onBlur?.();
      }
      return next;
    });
  };

  const handleChoose = (school: SchoolRecord) => {
    onSelectSchool(school);
    setQuery('');
    setIsOpen(false);
  };

  const handleClear = (event: React.MouseEvent) => {
    event.stopPropagation();
    onSelectSchool(null);
    setQuery('');
  };

  const handleListKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (filteredSchools.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setHighlightedIndex((prev) =>
        prev < filteredSchools.length - 1 ? prev + 1 : 0
      );
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHighlightedIndex((prev) =>
        prev > 0 ? prev - 1 : filteredSchools.length - 1
      );
    } else if (event.key === 'Enter' && highlightedIndex >= 0) {
      event.preventDefault();
      const target = filteredSchools[highlightedIndex];
      if (target) {
        handleChoose(target);
      }
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[48px] items-center gap-3 rounded-lg border border-white/[0.10] bg-[#080A09] px-3.5 text-sm text-[#8D948B]">
        <Building2 className="h-4 w-4 shrink-0 text-[#6F766E]" />
        <span>Loading active School Directory...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-red-500/35 bg-red-950/20 px-4 py-3 text-xs text-red-200">
        {error}
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative">
      <div
        role="combobox"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        tabIndex={0}
        onClick={handleToggle}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleToggle();
          } else if (e.key === 'ArrowDown' && !isOpen) {
            e.preventDefault();
            setIsOpen(true);
          }
        }}
        className={`group flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-3 rounded-lg border bg-[#080A09] px-3.5 py-2 text-left transition-all duration-150 ${
          isOpen
            ? 'border-[#AEDD00] ring-1 ring-[#AEDD00]/25'
            : fieldError
              ? 'border-red-500/65 hover:border-red-400/80'
              : 'border-white/[0.11] hover:border-white/[0.22]'
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {selectedSchool ? (
            <SchoolLogo
              logoUrl={selectedSchool.logoUrl}
              schoolName={selectedSchool.name}
              size="xs"
            />
          ) : (
            <Building2
              aria-hidden="true"
              className={`h-4 w-4 shrink-0 transition-colors ${
                isOpen ? 'text-[#AEDD00]' : 'text-[#6F766E] group-hover:text-[#9AA198]'
              }`}
            />
          )}

          {selectedSchool ? (
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-0.5">
              <span className="truncate font-sans text-sm font-medium text-white">
                {selectedSchool.name}
              </span>
              {(selectedSchool.isHostSchool ||
                selectedSchool.id === HOST_SCHOOL_ID) && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold tracking-[0.04em] text-[#AEDD00]">
                  <ShieldCheck className="h-3 w-3" />
                  Host School
                </span>
              )}
            </div>
          ) : (
            <span className="truncate font-sans text-sm text-[#6E756D]">
              Search and select your school...
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {selectedSchool && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear selected school"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#7C847B] transition-colors hover:bg-white/[0.06] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <ChevronDown
            aria-hidden="true"
            className={`h-4 w-4 text-[#7C847B] transition-transform duration-150 ${
              isOpen ? 'rotate-180 text-[#AEDD00]' : ''
            }`}
          />
        </div>
      </div>

      {isOpen && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Active schools directory"
          className="absolute z-40 mt-2 w-full overflow-hidden rounded-xl border border-white/[0.12] bg-[#0D100F] shadow-[0_24px_64px_rgba(0,0,0,0.85)]"
        >
          {/* Search input inside popover */}
          <div className="border-b border-white/[0.08] bg-[#0A0C0B] p-2.5">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7C847B]"
              />
              <input
                ref={searchInputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleListKeyDown}
                placeholder="Type school name to filter..."
                className="h-10 w-full rounded-lg border border-white/[0.10] bg-[#080A09] pr-3 pl-9 font-sans text-sm text-white placeholder:text-[#6E756D] focus:border-[#AEDD00] focus:outline-none"
              />
            </div>
          </div>

          {/* Active Schools List */}
          <div className="max-h-[250px] overflow-y-auto p-1.5">
            {activeSchools.length === 0 ? (
              <div className="px-3 py-5 text-center text-xs text-[#939A91]">
                No active schools are currently available in the directory.
              </div>
            ) : filteredSchools.length === 0 ? (
              <div className="space-y-2 px-3 py-5 text-center">
                <p className="text-xs font-medium text-[#D6DAD2]">
                  No active school matches &ldquo;{query.trim()}&rdquo;.
                </p>
                <p className="text-[11px] leading-relaxed text-[#8D948B]">
                  Only pre-verified active schools can submit entries. If your
                  school is missing or unavailable, please{' '}
                  <Link
                    to="/contact"
                    className="font-semibold text-[#AEDD00] underline underline-offset-2 hover:text-[#BEEB1A]"
                  >
                    contact the organizers
                  </Link>
                  .
                </p>
              </div>
            ) : (
              filteredSchools.map((school, idx) => {
                const isSelected = school.id === selectedSchoolId;
                const isHighlighted = idx === highlightedIndex;
                const isHost =
                  school.isHostSchool || school.id === HOST_SCHOOL_ID;

                return (
                  <button
                    key={school.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onClick={() => handleChoose(school)}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
                      isSelected
                        ? 'bg-[#171B15] text-white'
                        : isHighlighted
                          ? 'bg-white/[0.05] text-white'
                          : 'text-[#D6DAD2] hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <SchoolLogo
                        logoUrl={school.logoUrl}
                        schoolName={school.name}
                        size="xs"
                      />
                      <div className="min-w-0">
                        <p className="truncate font-sans text-sm font-medium">
                          {school.name}
                        </p>
                        {isHost && (
                          <p className="text-[11px] font-medium text-[#AEDD00]">
                            Host School · Eligible for Intra-School tracks
                          </p>
                        )}
                      </div>
                    </div>

                    {isSelected && (
                      <Check className="h-4 w-4 shrink-0 text-[#AEDD00]" />
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Unlisted / Unavailable School Guidance Footer */}
          <div className="border-t border-white/[0.08] bg-[#0A0C0B] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#8D948B]">
            School not listed or currently unavailable?{' '}
            <Link
              to="/contact"
              className="font-semibold text-[#AEDD00] underline underline-offset-2 hover:text-[#BEEB1A]"
            >
              Contact the organizing committee
            </Link>{' '}
            to verify your school directory listing.
          </div>
        </div>
      )}

      {fieldError ? (
        <p className="mt-1.5 text-xs text-red-400">{fieldError}</p>
      ) : (
        <p className="mt-2 text-xs leading-relaxed text-[#7E857D]">
          Only active schools in the InfraX 2027 directory may register. School
          unavailable or unlisted?{' '}
          <Link
            to="/contact"
            className="font-medium text-[#AEDD00] hover:underline"
          >
            Contact the organizers
          </Link>
          .
        </p>
      )}
    </div>
  );
}
