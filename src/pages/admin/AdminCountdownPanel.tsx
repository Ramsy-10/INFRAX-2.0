import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  RotateCcw,
  Save,
  Sparkles,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSiteData } from '../../context/SiteDataContext';
import { saveSiteContentToFirestore } from '../../lib/adminFirestore';

interface AdminCountdownPanelProps {
  onNotify: (type: 'success' | 'error', text: string) => void;
}

interface TimeRemaining {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

const SLST_OFFSET_MS = 330 * 60 * 1000; // UTC+05:30 (Asia/Colombo)

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function isTbaDisplay(label: string): boolean {
  const clean = label.trim().toLowerCase();
  return !clean || clean === 'tba' || clean === 'date to be announced' || clean === 'to be announced';
}

function parseIsoToSlstFields(isoString: string | null): {
  isScheduled: boolean;
  dateInput: string;
  timeInput: string;
  rawIso: string;
} {
  if (!isoString || !isoString.trim()) {
    return {
      isScheduled: false,
      dateInput: '2027-01-25',
      timeInput: '08:30',
      rawIso: '',
    };
  }

  const trimmed = isoString.trim();
  const parsedMs = Date.parse(trimmed);
  if (Number.isNaN(parsedMs)) {
    return {
      isScheduled: false,
      dateInput: '2027-01-25',
      timeInput: '08:30',
      rawIso: trimmed,
    };
  }

  const slst = new Date(parsedMs + SLST_OFFSET_MS);
  const year = slst.getUTCFullYear();
  const month = String(slst.getUTCMonth() + 1).padStart(2, '0');
  const day = String(slst.getUTCDate()).padStart(2, '0');
  const hours = String(slst.getUTCHours()).padStart(2, '0');
  const minutes = String(slst.getUTCMinutes()).padStart(2, '0');

  return {
    isScheduled: true,
    dateInput: `${year}-${month}-${day}`,
    timeInput: `${hours}:${minutes}`,
    rawIso: trimmed,
  };
}

function buildSlstIso(dateInput: string, timeInput: string): string {
  if (!dateInput) return '';
  const safeTime = /^\d{2}:\d{2}$/.test(timeInput) ? timeInput : '08:30';
  return `${dateInput}T${safeTime}:00+05:30`;
}

function formatDisplayDateFromInput(dateInput: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateInput.trim());
  if (!match) return '';
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) return '';
  return `${MONTH_NAMES[monthIdx]} ${day}, ${year}`;
}

function calculateRemaining(targetMs: number): TimeRemaining | null {
  const diff = targetMs - Date.now();
  if (diff <= 0) return null;
  return {
    days: Math.floor(diff / (1000 * 60 * 60 * 24)),
    hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
    minutes: Math.floor((diff / (1000 * 60)) % 60),
    seconds: Math.floor((diff / 1000) % 60),
  };
}

function parseErrorMessage(err: unknown): string {
  if (err instanceof Error) {
    try {
      const parsed = JSON.parse(err.message) as { error?: string };
      if (parsed?.error) return parsed.error;
    } catch {
      // plain string error
    }
    return err.message;
  }
  return 'Unable to update countdown configuration.';
}

export function AdminCountdownPanel({ onNotify }: AdminCountdownPanelProps) {
  const { siteContent, isLoadedFromCloud } = useSiteData();

  const initialParsed = useMemo(
    () => parseIsoToSlstFields(siteContent.eventDate),
    [siteContent.eventDate]
  );

  const [mode, setMode] = useState<'scheduled' | 'tba'>(
    initialParsed.isScheduled ? 'scheduled' : 'tba'
  );
  const [dateInput, setDateInput] = useState<string>(initialParsed.dateInput);
  const [timeInput, setTimeInput] = useState<string>(initialParsed.timeInput);
  const [rawIsoInput, setRawIsoInput] = useState<string>(initialParsed.rawIso);
  const [useCustomIso, setUseCustomIso] = useState<boolean>(false);
  const [displayLabel, setDisplayLabel] = useState<string>(
    siteContent.eventDateDisplay || 'DATE TO BE ANNOUNCED'
  );
  const [saving, setSaving] = useState(false);

  // Sync local draft when cloud siteContent updates externally
  useEffect(() => {
    const parsed = parseIsoToSlstFields(siteContent.eventDate);
    setMode(parsed.isScheduled ? 'scheduled' : 'tba');
    setDateInput(parsed.dateInput);
    setTimeInput(parsed.timeInput);
    setRawIsoInput(parsed.rawIso);
    setDisplayLabel(siteContent.eventDateDisplay || 'DATE TO BE ANNOUNCED');
    setUseCustomIso(false);
  }, [siteContent.eventDate, siteContent.eventDateDisplay]);

  const effectiveIso = useMemo(() => {
    if (mode === 'tba') return null;
    if (useCustomIso) {
      return rawIsoInput.trim() || null;
    }
    const built = buildSlstIso(dateInput, timeInput);
    return built || null;
  }, [mode, useCustomIso, rawIsoInput, dateInput, timeInput]);

  const targetMs = useMemo(() => {
    if (!effectiveIso) return null;
    const ms = Date.parse(effectiveIso);
    return Number.isNaN(ms) ? null : ms;
  }, [effectiveIso]);

  const [remaining, setRemaining] = useState<TimeRemaining | null>(() =>
    targetMs ? calculateRemaining(targetMs) : null
  );

  useEffect(() => {
    if (!targetMs) {
      setRemaining(null);
      return;
    }
    const update = () => {
      setRemaining(calculateRemaining(targetMs));
    };
    update();
    const interval = window.setInterval(update, 1000);
    return () => window.clearInterval(interval);
  }, [targetMs]);

  const isEventLive = Boolean(targetMs) && !remaining;
  const previewStatus =
    mode === 'tba' || !targetMs
      ? 'To Be Announced'
      : isEventLive
        ? 'Event Is Live'
        : 'Countdown Active';

  const hasUnsavedChanges = useMemo(() => {
    const savedIso = (siteContent.eventDate ?? '').trim();
    const currentIso = (effectiveIso ?? '').trim();
    const savedDisplay = (siteContent.eventDateDisplay ?? '').trim();
    const currentDisplay = displayLabel.trim();
    return savedIso !== currentIso || savedDisplay !== currentDisplay;
  }, [siteContent.eventDate, siteContent.eventDateDisplay, effectiveIso, displayLabel]);

  const handleSwitchMode = (nextMode: 'scheduled' | 'tba') => {
    setMode(nextMode);
    if (nextMode === 'tba') {
      if (!displayLabel.trim() || formatDisplayDateFromInput(dateInput) === displayLabel.trim()) {
        setDisplayLabel('DATE TO BE ANNOUNCED');
      }
    } else {
      const nextIso = buildSlstIso(dateInput, timeInput);
      setRawIsoInput(nextIso);
      if (isTbaDisplay(displayLabel)) {
        const formatted = formatDisplayDateFromInput(dateInput);
        if (formatted) setDisplayLabel(formatted);
      }
    }
  };

  const handleDateChange = (nextDate: string) => {
    const prevFormatted = formatDisplayDateFromInput(dateInput);
    setDateInput(nextDate);
    const nextIso = buildSlstIso(nextDate, timeInput);
    setRawIsoInput(nextIso);

    if (isTbaDisplay(displayLabel) || displayLabel.trim() === prevFormatted) {
      const formatted = formatDisplayDateFromInput(nextDate);
      if (formatted) {
        setDisplayLabel(formatted);
      }
    }
  };

  const handleTimeChange = (nextTime: string) => {
    setTimeInput(nextTime);
    setRawIsoInput(buildSlstIso(dateInput, nextTime));
  };

  const handleFormatDisplayFromDate = () => {
    const formatted = formatDisplayDateFromInput(dateInput);
    if (formatted) {
      setDisplayLabel(formatted);
    }
  };

  const handleDiscardChanges = () => {
    const parsed = parseIsoToSlstFields(siteContent.eventDate);
    setMode(parsed.isScheduled ? 'scheduled' : 'tba');
    setDateInput(parsed.dateInput);
    setTimeInput(parsed.timeInput);
    setRawIsoInput(parsed.rawIso);
    setDisplayLabel(siteContent.eventDateDisplay || 'DATE TO BE ANNOUNCED');
    setUseCustomIso(false);
  };

  const handleResetToTba = async () => {
    setSaving(true);
    try {
      await saveSiteContentToFirestore({
        ...siteContent,
        eventDate: null,
        eventDateDisplay: 'DATE TO BE ANNOUNCED',
      });
      onNotify('success', 'Countdown cleared and event date set to To Be Announced (TBA).');
    } catch (err) {
      onNotify('error', parseErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();

    if (mode === 'scheduled') {
      if (!effectiveIso || effectiveIso.length > 64) {
        onNotify('error', 'Please enter a valid target date and time (max 64 characters).');
        return;
      }
      if (Number.isNaN(Date.parse(effectiveIso))) {
        onNotify(
          'error',
          'Target timestamp is invalid. Check the date, time, or ISO timestamp format.'
        );
        return;
      }
    }

    const cleanDisplay =
      displayLabel.trim() || (mode === 'tba' ? 'DATE TO BE ANNOUNCED' : formatDisplayDateFromInput(dateInput));

    if (!cleanDisplay) {
      onNotify('error', 'Displayed Event Date label cannot be empty.');
      return;
    }

    if (cleanDisplay.length > 80) {
      onNotify('error', 'Displayed Event Date must be 80 characters or fewer.');
      return;
    }

    setSaving(true);
    try {
      await saveSiteContentToFirestore({
        ...siteContent,
        eventDate: mode === 'tba' ? null : effectiveIso,
        eventDateDisplay: cleanDisplay,
      });
      onNotify(
        'success',
        mode === 'tba'
          ? 'Countdown updated to To Be Announced across the live website.'
          : `Countdown scheduled for ${cleanDisplay} (SLST) and published live.`
      );
    } catch (err) {
      onNotify('error', parseErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const previewUnits = remaining
    ? [
        { label: 'Days', value: String(remaining.days).padStart(2, '0'), isAccent: false },
        { label: 'Hours', value: String(remaining.hours).padStart(2, '0'), isAccent: false },
        { label: 'Minutes', value: String(remaining.minutes).padStart(2, '0'), isAccent: false },
        { label: 'Seconds', value: String(remaining.seconds).padStart(2, '0'), isAccent: true },
      ]
    : [
        { label: 'Days', value: '00', isAccent: false },
        { label: 'Hours', value: '00', isAccent: false },
        { label: 'Minutes', value: '00', isAccent: false },
        { label: 'Seconds', value: '00', isAccent: true },
      ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-[#F4F5F0]/[0.09] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="ix-kicker">Event Schedule &amp; Hero Timer</p>
          <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-[#F4F5F0]">
            Countdown Setup
          </h1>
          <p className="mt-1.5 text-sm text-[#92978F]">
            Configure the live homepage countdown clock, target kickoff time in Sri Lanka Standard
            Time (UTC+05:30), and the public event date label.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span
            className={`rounded-lg border px-3 py-1.5 font-sans text-xs font-semibold ${
              previewStatus === 'Countdown Active'
                ? 'border-[#AEDD00]/45 bg-[#AEDD00]/10 text-[#AEDD00]'
                : previewStatus === 'Event Is Live'
                  ? 'border-emerald-400/45 bg-emerald-400/10 text-emerald-300'
                  : 'border-[#F4F5F0]/[0.14] bg-[#151715] text-[#92978F]'
            }`}
          >
            {previewStatus}
          </span>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Configuration Form */}
        <form
          onSubmit={handleSave}
          className="space-y-6 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-6 sm:p-7 lg:col-span-7"
        >
          {/* Mode Selector */}
          <div>
            <label className="block font-sans text-xs font-medium text-[#92978F]">
              Countdown Mode
            </label>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleSwitchMode('scheduled')}
                className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-3 text-xs font-semibold transition-colors ${
                  mode === 'scheduled'
                    ? 'border-[#AEDD00] bg-[#AEDD00]/10 text-[#AEDD00]'
                    : 'border-[#F4F5F0]/[0.14] bg-[#080A08] text-[#92978F] hover:border-[#F4F5F0]/30 hover:text-[#F4F5F0]'
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                <span>Scheduled Date &amp; Time</span>
              </button>

              <button
                type="button"
                onClick={() => handleSwitchMode('tba')}
                className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-3 text-xs font-semibold transition-colors ${
                  mode === 'tba'
                    ? 'border-[#AEDD00] bg-[#AEDD00]/10 text-[#AEDD00]'
                    : 'border-[#F4F5F0]/[0.14] bg-[#080A08] text-[#92978F] hover:border-[#F4F5F0]/30 hover:text-[#F4F5F0]'
                }`}
              >
                <Calendar className="h-3.5 w-3.5" />
                <span>To Be Announced (TBA)</span>
              </button>
            </div>
          </div>

          {mode === 'scheduled' ? (
            <div className="space-y-5 border-t border-[#F4F5F0]/[0.09] pt-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="countdown-date"
                    className="block font-sans text-xs font-medium text-[#92978F]"
                  >
                    Event Date (SLST)
                  </label>
                  <input
                    id="countdown-date"
                    type="date"
                    value={dateInput}
                    onChange={(e) => handleDateChange(e.target.value)}
                    disabled={useCustomIso}
                    required={!useCustomIso}
                    className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3.5 py-2.5 text-sm text-[#F4F5F0] [color-scheme:dark] focus:border-[#AEDD00] focus:outline-none disabled:opacity-50"
                  />
                </div>

                <div>
                  <label
                    htmlFor="countdown-time"
                    className="block font-sans text-xs font-medium text-[#92978F]"
                  >
                    Kickoff Time (SLST +05:30)
                  </label>
                  <input
                    id="countdown-time"
                    type="time"
                    value={timeInput}
                    onChange={(e) => handleTimeChange(e.target.value)}
                    disabled={useCustomIso}
                    required={!useCustomIso}
                    className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3.5 py-2.5 text-sm text-[#F4F5F0] [color-scheme:dark] focus:border-[#AEDD00] focus:outline-none disabled:opacity-50"
                  />
                </div>
              </div>

              {/* Optional Raw ISO override */}
              <div className="rounded-lg border border-[#F4F5F0]/[0.09] bg-[#080A08] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-sans text-[11px] font-medium text-[#92978F]">
                      Generated Target Timestamp (ISO-8601)
                    </p>
                    {!useCustomIso && (
                      <p className="mt-1 font-mono text-xs text-[#F4F5F0] tabular-nums">
                        {effectiveIso || '—'}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setUseCustomIso((prev) => !prev)}
                    className="font-sans text-xs font-semibold text-[#AEDD00] hover:underline"
                  >
                    {useCustomIso ? 'Use Date & Time Pickers' : 'Edit Raw ISO'}
                  </button>
                </div>

                {useCustomIso && (
                  <input
                    type="text"
                    value={rawIsoInput}
                    onChange={(e) => setRawIsoInput(e.target.value)}
                    maxLength={64}
                    placeholder="2027-01-25T08:30:00+05:30"
                    className="mt-2.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#151715] px-3 py-2 font-mono text-xs text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
                  />
                )}
              </div>

              {targetMs && targetMs <= Date.now() && (
                <div className="flex items-start gap-2.5 rounded-lg border border-amber-400/35 bg-amber-400/10 px-3.5 py-3 text-xs text-amber-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  <span>
                    The selected target time is in the past. Saving this will display{' '}
                    <strong className="font-semibold text-[#F4F5F0]">&ldquo;InfraX Is Live.&rdquo;</strong>{' '}
                    on the public website.
                  </span>
                </div>
              )}

              {useCustomIso && effectiveIso && !targetMs && (
                <div className="flex items-start gap-2.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-3 text-xs text-red-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                  <span>
                    Invalid ISO-8601 format. Example: <code>2027-01-25T08:30:00+05:30</code>
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="border-t border-[#F4F5F0]/[0.09] pt-5">
              <div className="rounded-lg border border-[#F4F5F0]/[0.09] bg-[#080A08] p-4 text-xs leading-relaxed text-[#92978F]">
                While set to <strong className="text-[#F4F5F0]">To Be Announced (TBA)</strong>, the
                countdown timer displays <span className="font-mono text-[#F4F5F0]">00 : 00 : 00 : 00</span>{' '}
                with a &ldquo;To Be Announced&rdquo; status across the homepage and timeline.
              </div>
            </div>
          )}

          {/* Public Displayed Date Text */}
          <div className="border-t border-[#F4F5F0]/[0.09] pt-5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="countdown-display-label"
                className="block font-sans text-xs font-medium text-[#92978F]"
              >
                Displayed Event Date Label (Shown on Hero, Countdown &amp; Timeline)
              </label>
              {mode === 'scheduled' && (
                <button
                  type="button"
                  onClick={handleFormatDisplayFromDate}
                  className="inline-flex items-center gap-1 font-sans text-xs font-semibold text-[#AEDD00] hover:underline"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>Format from Date</span>
                </button>
              )}
            </div>
            <input
              id="countdown-display-label"
              type="text"
              value={displayLabel}
              onChange={(e) => setDisplayLabel(e.target.value)}
              maxLength={80}
              placeholder={mode === 'tba' ? 'DATE TO BE ANNOUNCED' : 'January 25, 2027'}
              className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3.5 py-2.5 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
            />
            <p className="mt-1.5 text-[11px] text-[#92978F]">
              {displayLabel.length}/80 characters · Keep concise for clean alignment on desktop and
              mobile hero headers.
            </p>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F4F5F0]/[0.09] pt-5">
            <div className="flex flex-wrap items-center gap-2">
              {hasUnsavedChanges && (
                <button
                  type="button"
                  onClick={handleDiscardChanges}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3.5 py-2.5 text-xs font-medium text-[#92978F] transition-colors hover:border-[#F4F5F0]/30 hover:text-[#F4F5F0] disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Discard Changes</span>
                </button>
              )}
              {siteContent.eventDate && (
                <button
                  type="button"
                  onClick={handleResetToTba}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3.5 py-2.5 text-xs font-medium text-[#92978F] transition-colors hover:border-[#F4F5F0]/30 hover:text-[#F4F5F0] disabled:opacity-50"
                >
                  <span>Clear to TBA Now</span>
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="ix-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-xs disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? 'Publishing...' : 'Save & Publish Countdown'}</span>
            </button>
          </div>
        </form>

        {/* Live Preview Panel */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-6">
            <div className="flex items-center justify-between border-b border-[#F4F5F0]/[0.09] pb-4">
              <div>
                <p className="ix-kicker">Live Public Preview</p>
                <h2 className="mt-1 font-display text-lg font-semibold text-[#F4F5F0]">
                  Section 03 · Countdown
                </h2>
              </div>
              <span className="font-sans text-xs font-semibold text-[#AEDD00]">
                {previewStatus}
              </span>
            </div>

            {isEventLive ? (
              <div className="my-6 rounded-lg border border-[#AEDD00]/40 bg-[#080A08] p-6 text-center">
                <p className="font-display text-2xl font-bold tracking-tight text-[#AEDD00]">
                  InfraX Is Live.
                </p>
                <p className="mt-2 text-xs text-[#92978F]">
                  Welcome to {siteContent.venue}.
                </p>
              </div>
            ) : (
              <div className="my-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {previewUnits.map((unit) => (
                  <div
                    key={unit.label}
                    className="flex flex-col justify-between rounded-lg border border-[#F4F5F0]/[0.09] bg-[#080A08] px-3 py-4"
                  >
                    <span
                      className={`font-display text-2xl font-bold tracking-tight tabular-nums sm:text-3xl ${
                        unit.isAccent ? 'text-[#AEDD00]' : 'text-[#F4F5F0]'
                      }`}
                    >
                      {unit.value}
                    </span>
                    <span className="mt-2.5 block border-t border-[#F4F5F0]/[0.09] pt-2 font-sans text-[11px] font-medium text-[#92978F]">
                      {unit.label}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2 border-t border-[#F4F5F0]/[0.09] pt-4 text-xs">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[#92978F]">Hero &amp; Footer Date</span>
                <span className="font-semibold text-[#F4F5F0]">
                  {displayLabel.trim() || 'To Be Announced'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-[#92978F]">Venue</span>
                <span className="truncate text-[#F4F5F0]">{siteContent.venue}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-[#92978F]">Currently Published</span>
                <span className="inline-flex items-center gap-1.5 text-[#92978F]">
                  {hasUnsavedChanges ? (
                    <>
                      <AlertCircle className="h-3.5 w-3.5 text-amber-300" />
                      <span className="text-amber-200">Unsaved draft edits</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#AEDD00]" />
                      <span className="text-[#F4F5F0]">
                        {isLoadedFromCloud ? 'Synced with Firestore' : 'Local baseline'}
                      </span>
                    </>
                  )}
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#0F110F] p-5 text-xs leading-relaxed text-[#92978F]">
            <p className="font-semibold text-[#F4F5F0]">Where this updates automatically</p>
            <ul className="mt-2 list-disc space-y-1 pl-4">
              <li>Homepage Hero metadata date bar</li>
              <li>Homepage Section 03 live countdown clock</li>
              <li>Event Roadmap &amp; Schedule page header date</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
