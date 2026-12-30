import {
  AlertCircle,
  Award,
  BarChart3,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Palette,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  School,
  Search,
  Shield,
  ShieldAlert,
  Trash2,
  Trophy,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ResetAllVotesModal } from '../../components/admin/ResetAllVotesModal';
import { SchoolLogo } from '../../components/common/SchoolLogo';
import {
  fetchActiveSchools,
  fetchAllSchoolsForAdmin,
  normalizeSchoolName,
} from '../../lib/schoolDirectoryFirestore';
import type { SchoolRecord } from '../../types/infrax';
import {
  addAdminApprovedVoters,
  addAdminInvitedSchool,
  computeLiveVotingStatus,
  createAdminSubmission,
  DEFAULT_VOTING_THEME,
  deleteAdminApprovedVoter,
  deleteAdminInvitedSchool,
  deleteAdminSchoolLogo,
  deleteAdminSubmission,
  downloadAdminResultsCsv,
  fetchAdminVotingOverview,
  fromColomboDatetimeLocal,
  saveAdminVotingSettings,
  sanitizeVotingHex,
  toColomboDatetimeLocal,
  updateAdminInvitedSchool,
  updateAdminSubmission,
  uploadAdminSchoolLogo,
  uploadAdminSubmissionThumbnail,
  type AdminFilmSubmission,
  type AdminVotingOverview,
  type AdminVotingResetResult,
  type EligibilityMode,
} from '../../lib/votingApi';

type SubTab = 'overview' | 'schedule' | 'submissions' | 'schools' | 'results';

interface AdminVotingPanelProps {
  onNotify: (type: 'success' | 'error', text: string) => void;
  onConfirm: (action: {
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  }) => void;
}

const ACCENT_PRESETS = [
  { label: 'InfraX Lime', value: '#AEDD00' },
  { label: 'Electric Cyan', value: '#22D3EE' },
  { label: 'Cinema Amber', value: '#F59E0B' },
  { label: 'Neon Emerald', value: '#34D399' },
  { label: 'Stage Rose', value: '#FB7185' },
];

const SURFACE_PRESETS = [
  { label: 'Obsidian (#08090A)', value: '#08090A' },
  { label: 'Pure Black (#050505)', value: '#050505' },
  { label: 'Deep Slate (#0A0E14)', value: '#0A0E14' },
  { label: 'Charcoal (#111315)', value: '#111315' },
];

function getContrastTextColor(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#08090A';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? '#08090A' : '#FFFFFF';
}

function formatSlstTimestamp(value: string | number | null | undefined): string {
  if (!value) return '—';
  const date = typeof value === 'number' ? new Date(value) : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Colombo',
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

function formatSlstFullTimestamp(value: string | null | undefined): string {
  if (!value) return 'Not scheduled';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not scheduled';
  try {
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Colombo',
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

function formatCountdownTo(targetIso: string | null | undefined, nowMs: number): string | null {
  if (!targetIso) return null;
  const targetMs = Date.parse(targetIso);
  if (Number.isNaN(targetMs)) return null;
  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) return null;
  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) return `${days}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
  return `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
}

function formatStatusLabel(status: string): string {
  switch (status) {
    case 'open':
      return 'Live & Open';
    case 'upcoming':
      return 'Scheduled (Upcoming)';
    case 'closed':
      return 'Closed';
    default:
      return 'Paused / Disabled';
  }
}

export function AdminVotingPanel({ onNotify, onConfirm }: AdminVotingPanelProps) {
  const [subTab, setSubTab] = useState<SubTab>('overview');
  const [overview, setOverview] = useState<AdminVotingOverview | null>(null);
  const [directorySchools, setDirectorySchools] = useState<SchoolRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Add Submission form
  const [newSchoolName, setNewSchoolName] = useState('');
  const [newSchoolLogoUrl, setNewSchoolLogoUrl] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newVideoUrl, setNewVideoUrl] = useState('');
  const [newThumbUrl, setNewThumbUrl] = useState('');
  const [newThumbFile, setNewThumbFile] = useState<File | null>(null);

  // Submission filters
  const [subSearch, setSubSearch] = useState('');
  const [subStatusFilter, setSubStatusFilter] = useState<'all' | 'enabled' | 'disabled'>('all');

  // Editable submissions map
  const [subDrafts, setSubDrafts] = useState<
    Record<
      string,
      {
        schoolName: string;
        schoolLogoUrl: string;
        title: string;
        description: string;
        videoUrl: string;
        thumbnailUrl: string;
        enabled: boolean;
      }
    >
  >({});

  // Judges scores map (0-100 independent)
  const [judgeDrafts, setJudgeDrafts] = useState<Record<string, string>>({});

  // Schedule, theme & eligibility state
  const [isOpen, setIsOpen] = useState(false);
  const [manualPaused, setManualPaused] = useState(false);
  const [opensAtLocal, setOpensAtLocal] = useState('');
  const [closesAtLocal, setClosesAtLocal] = useState('');
  const [eligibilityMode, setEligibilityMode] = useState<EligibilityMode>('invited_school');
  const [publicResultsVisible, setPublicResultsVisible] = useState(false);
  const [nowTickMs, setNowTickMs] = useState(() => Date.now());

  // Public Voting Theme state
  const [themeLabel, setThemeLabel] = useState(DEFAULT_VOTING_THEME.label);
  const [themeTitle, setThemeTitle] = useState(DEFAULT_VOTING_THEME.title);
  const [themeAccent, setThemeAccent] = useState(DEFAULT_VOTING_THEME.accentColor);
  const [themeSurface, setThemeSurface] = useState(DEFAULT_VOTING_THEME.surfaceColor);

  // Invited schools form (with logo upload + preview)
  const [inviteSchoolName, setInviteSchoolName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [inviteLogoFile, setInviteLogoFile] = useState<File | null>(null);
  const [inviteLogoPreview, setInviteLogoPreview] = useState<string | null>(null);
  const [editingSchoolId, setEditingSchoolId] = useState<string | null>(null);
  const [editingSchoolName, setEditingSchoolName] = useState('');
  const [schoolSearch, setSchoolSearch] = useState('');

  // Approved voters & recorded votes search
  const [voterSchoolId, setVoterSchoolId] = useState('');
  const [voterEmailsText, setVoterEmailsText] = useState('');
  const [voterSearch, setVoterSearch] = useState('');

  // High-security voting-only reset modal & confirmation feedback
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [lastResetSummary, setLastResetSummary] = useState<AdminVotingResetResult | null>(null);

  useEffect(() => {
    if (!inviteLogoFile) {
      setInviteLogoPreview(null);
      return;
    }
    const objUrl = URL.createObjectURL(inviteLogoFile);
    setInviteLogoPreview(objUrl);
    return () => URL.revokeObjectURL(objUrl);
  }, [inviteLogoFile]);

  const displayMediaUrl = useCallback((url: string | null | undefined): string | null => {
    if (!url || url.startsWith('firestore-media://')) return null;
    return url;
  }, []);

  const loadOverview = useCallback(async (): Promise<AdminVotingOverview | null> => {
    try {
      const data = await fetchAdminVotingOverview();
      setOverview(data);

      const nextSubDrafts: Record<
        string,
        {
          schoolName: string;
          schoolLogoUrl: string;
          title: string;
          description: string;
          videoUrl: string;
          thumbnailUrl: string;
          enabled: boolean;
        }
      > = {};
      const nextJudgeDrafts: Record<string, string> = {};

      for (const s of data.submissions) {
        nextSubDrafts[s.id] = {
          schoolName: s.schoolName,
          schoolLogoUrl: s.schoolLogoUrl ?? '',
          title: s.title,
          description: s.description,
          videoUrl: s.videoUrl ?? '',
          thumbnailUrl: s.thumbnailUrl ?? '',
          enabled: s.enabled,
        };
        nextJudgeDrafts[s.id] = String(s.judgesScore);
      }

      setSubDrafts(nextSubDrafts);
      setJudgeDrafts(nextJudgeDrafts);

      setIsOpen(data.settings.isOpen);
      setManualPaused(Boolean(data.settings.manualPaused));
      setOpensAtLocal(toColomboDatetimeLocal(data.settings.opensAt));
      setClosesAtLocal(toColomboDatetimeLocal(data.settings.closesAt));
      setEligibilityMode(data.settings.eligibilityMode);
      setPublicResultsVisible(Boolean(data.settings.publicResultsVisible));

      const theme = data.settings.theme ?? DEFAULT_VOTING_THEME;
      setThemeLabel(theme.label || DEFAULT_VOTING_THEME.label);
      setThemeTitle(theme.title || DEFAULT_VOTING_THEME.title);
      setThemeAccent(theme.accentColor || DEFAULT_VOTING_THEME.accentColor);
      setThemeSurface(theme.surfaceColor || DEFAULT_VOTING_THEME.surfaceColor);

      if (data.schools.length > 0) {
        setVoterSchoolId((prev) => prev || data.schools[0].id);
      }
      return data;
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Unable to load voting overview.'
      );
      return null;
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadOverview();
    void fetchAllSchoolsForAdmin()
      .catch(() => fetchActiveSchools().catch(() => []))
      .then((list) => setDirectorySchools(list));
  }, [loadOverview]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowTickMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const handleQuickStatusAction = async (mode: 'open' | 'pause' | 'close') => {
    if (!overview) return;
    setBusyKey(`quick-${mode}`);
    try {
      let nextIsOpen = overview.settings.isOpen;
      let nextPaused = overview.settings.manualPaused;
      let nextOpens = overview.settings.opensAt;
      let nextCloses = overview.settings.closesAt;

      if (mode === 'open') {
        nextIsOpen = true;
        nextPaused = false;
        if (nextOpens && Date.parse(nextOpens) > Date.now()) {
          nextOpens = new Date().toISOString();
        }
        if (nextCloses && Date.parse(nextCloses) <= Date.now()) {
          nextCloses = null;
        }
      } else if (mode === 'pause') {
        nextPaused = true;
      } else {
        const pastCloseMs = Date.now() - 60_000;
        nextIsOpen = false;
        nextPaused = false;
        if (nextOpens && Date.parse(nextOpens) >= pastCloseMs) {
          nextOpens = new Date(Date.now() - 3600 * 1000).toISOString();
        }
        nextCloses = new Date(pastCloseMs).toISOString();
      }

      await saveAdminVotingSettings({
        isOpen: nextIsOpen,
        manualPaused: nextPaused,
        publicResultsVisible: Boolean(overview.settings.publicResultsVisible),
        opensAt: nextOpens,
        closesAt: nextCloses,
        eligibilityMode: overview.settings.eligibilityMode,
        theme: overview.settings.theme,
      });
      await loadOverview();
      onNotify(
        'success',
        mode === 'open'
          ? 'Public voting is now live and open.'
          : mode === 'pause'
            ? 'Public voting has been paused.'
            : 'Public voting has been closed.'
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to update voting status.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleAddSubmission = async (e: FormEvent) => {
    e.preventDefault();
    if (!newSchoolName.trim() || !newTitle.trim()) {
      onNotify('error', 'School name and film title are required.');
      return;
    }

    setBusyKey('add-sub');
    try {
      const created = await createAdminSubmission({
        schoolName: newSchoolName.trim(),
        schoolLogoUrl: newSchoolLogoUrl.trim() || null,
        title: newTitle.trim(),
        description: newDesc.trim(),
        videoUrl: newVideoUrl.trim() || null,
        thumbnailUrl: newThumbUrl.trim() || null,
        enabled: true,
      });

      if (newThumbFile && created.submission?.id) {
        await uploadAdminSubmissionThumbnail(created.submission.id, newThumbFile);
      }

      setNewSchoolName('');
      setNewSchoolLogoUrl('');
      setNewTitle('');
      setNewDesc('');
      setNewVideoUrl('');
      setNewThumbUrl('');
      setNewThumbFile(null);
      const fileInput = document.getElementById('new-sub-thumb') as HTMLInputElement | null;
      if (fileInput) fileInput.value = '';

      await loadOverview();
      onNotify('success', 'Short film submission saved.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to add submission.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveSubmission = async (sub: AdminFilmSubmission) => {
    const draft = subDrafts[sub.id];
    if (!draft) return;
    setBusyKey(`save-sub-${sub.id}`);
    try {
      await updateAdminSubmission(sub.id, {
        schoolName: draft.schoolName,
        schoolLogoUrl: draft.schoolLogoUrl.trim() || null,
        title: draft.title,
        description: draft.description,
        videoUrl: draft.videoUrl.trim() || null,
        thumbnailUrl: draft.thumbnailUrl.trim() || null,
        enabled: draft.enabled,
      });
      await loadOverview();
      onNotify('success', `Saved "${draft.title}".`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to update submission.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleReplaceThumbnail = async (subId: string, file: File | null) => {
    if (!file) return;
    setBusyKey(`thumb-${subId}`);
    try {
      await uploadAdminSubmissionThumbnail(subId, file);
      await loadOverview();
      onNotify('success', 'Thumbnail uploaded and saved.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to upload thumbnail.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteSubmission = (sub: AdminFilmSubmission) => {
    onConfirm({
      title: 'Remove Short Film Submission',
      message: `Remove "${sub.title}" (${sub.schoolName}) and exclude any votes cast for it? This action cannot be undone.`,
      confirmLabel: 'Remove Submission',
      onConfirm: async () => {
        setBusyKey(`del-sub-${sub.id}`);
        try {
          await deleteAdminSubmission(sub.id);
          await loadOverview();
          onNotify('success', `Removed "${sub.title}".`);
        } catch (err) {
          onNotify('error', err instanceof Error ? err.message : 'Delete failed.');
        } finally {
          setBusyKey(null);
        }
      },
    });
  };

  const hasScheduleConfigured = Boolean(opensAtLocal.trim() || closesAtLocal.trim());

  const draftOpensIso = useMemo(() => fromColomboDatetimeLocal(opensAtLocal), [opensAtLocal]);
  const draftClosesIso = useMemo(() => fromColomboDatetimeLocal(closesAtLocal), [closesAtLocal]);

  const scheduleValidationError = useMemo(() => {
    if (draftOpensIso && draftClosesIso) {
      const opensMs = Date.parse(draftOpensIso);
      const closesMs = Date.parse(draftClosesIso);
      if (!Number.isNaN(opensMs) && !Number.isNaN(closesMs) && closesMs <= opensMs) {
        return 'Closing date & time must be after the opening date & time.';
      }
    }
    return null;
  }, [draftOpensIso, draftClosesIso]);

  const draftVotingStatus = useMemo(
    () =>
      computeLiveVotingStatus(
        {
          votingStatus: manualPaused
            ? 'disabled'
            : hasScheduleConfigured || isOpen
              ? 'open'
              : 'disabled',
          opensAt: draftOpensIso,
          closesAt: draftClosesIso,
          manualPaused,
        },
        nowTickMs
      ),
    [draftOpensIso, draftClosesIso, manualPaused, isOpen, hasScheduleConfigured, nowTickMs]
  );

  const handleApplyWindowFromNow = (hoursDuration: number, startDelayHours = 0) => {
    const startMs = Date.now() + startDelayHours * 60 * 60 * 1000;
    const endMs = startMs + hoursDuration * 60 * 60 * 1000;
    setOpensAtLocal(toColomboDatetimeLocal(new Date(startMs).toISOString()));
    setClosesAtLocal(toColomboDatetimeLocal(new Date(endMs).toISOString()));
    setManualPaused(false);
    setIsOpen(true);
  };

  const handleSetOpeningToNow = () => {
    const nowIso = new Date().toISOString();
    setOpensAtLocal(toColomboDatetimeLocal(nowIso));
    setManualPaused(false);
    setIsOpen(true);
  };

  const handleApplyDurationFromOpen = (hoursDuration: number) => {
    const baseMs = draftOpensIso ? Date.parse(draftOpensIso) : Date.now();
    const safeBaseMs = Number.isNaN(baseMs) ? Date.now() : baseMs;
    if (!draftOpensIso) {
      setOpensAtLocal(toColomboDatetimeLocal(new Date(safeBaseMs).toISOString()));
    }
    setClosesAtLocal(
      toColomboDatetimeLocal(new Date(safeBaseMs + hoursDuration * 60 * 60 * 1000).toISOString())
    );
    setManualPaused(false);
    setIsOpen(true);
  };

  const handleCloseVotingNow = () => {
    const pastCloseMs = Date.now() - 60 * 1000;
    const pastIso = new Date(pastCloseMs).toISOString();
    const existingOpensMs = draftOpensIso ? Date.parse(draftOpensIso) : Number.NaN;
    if (!opensAtLocal || Number.isNaN(existingOpensMs) || existingOpensMs >= pastCloseMs) {
      setOpensAtLocal(toColomboDatetimeLocal(new Date(Date.now() - 3600 * 1000).toISOString()));
    }
    setClosesAtLocal(toColomboDatetimeLocal(pastIso));
    setManualPaused(false);
    setIsOpen(false);
  };

  const handleClearSchedule = () => {
    setOpensAtLocal('');
    setClosesAtLocal('');
  };

  const handleResetThemeDefaults = () => {
    setThemeLabel(DEFAULT_VOTING_THEME.label);
    setThemeTitle(DEFAULT_VOTING_THEME.title);
    setThemeAccent(DEFAULT_VOTING_THEME.accentColor);
    setThemeSurface(DEFAULT_VOTING_THEME.surfaceColor);
  };

  const persistVotingSettings = async (successMessage: string) => {
    if (scheduleValidationError) {
      onNotify('error', scheduleValidationError);
      return;
    }

    setBusyKey('save-settings');
    try {
      const normalizedAccent = sanitizeVotingHex(themeAccent, DEFAULT_VOTING_THEME.accentColor);
      const normalizedSurface = sanitizeVotingHex(themeSurface, DEFAULT_VOTING_THEME.surfaceColor);

      const normalizedTheme = {
        label: themeLabel.trim() || DEFAULT_VOTING_THEME.label,
        title: themeTitle.trim() || DEFAULT_VOTING_THEME.title,
        accentColor: normalizedAccent,
        surfaceColor: normalizedSurface,
      };

      await saveAdminVotingSettings({
        isOpen,
        manualPaused,
        publicResultsVisible,
        opensAt: draftOpensIso,
        closesAt: draftClosesIso,
        eligibilityMode,
        theme: normalizedTheme,
      });
      await loadOverview();
      onNotify('success', successMessage);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleTogglePublicResultsVisibility = async () => {
    if (!overview) return;
    const nextVisible = !Boolean(overview.settings.publicResultsVisible);
    setBusyKey('toggle-public-results');
    try {
      await saveAdminVotingSettings({
        isOpen: overview.settings.isOpen,
        manualPaused: overview.settings.manualPaused,
        publicResultsVisible: nextVisible,
        opensAt: overview.settings.opensAt,
        closesAt: overview.settings.closesAt,
        eligibilityMode: overview.settings.eligibilityMode,
        theme: overview.settings.theme,
      });
      await loadOverview();
      onNotify(
        'success',
        nextVisible
          ? 'Anonymized People’s Choice standings are now visible on the public voting page.'
          : 'Public vote totals are now hidden from the voting page.'
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Unable to update public results visibility.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveScheduleOnly = async (e: FormEvent) => {
    e.preventDefault();
    await persistVotingSettings('Voting opening and closing schedule saved.');
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    await persistVotingSettings('Voting schedule, theme, and eligibility settings saved.');
  };

  const handleAddSchool = async (e: FormEvent) => {
    e.preventDefault();
    if (!inviteSchoolName.trim()) {
      onNotify('error', 'Please enter the invited school name.');
      return;
    }
    setBusyKey('add-school');
    try {
      const created = await addAdminInvitedSchool({
        schoolName: inviteSchoolName.trim(),
        invitationCode: inviteCode.trim() || undefined,
        isEligible: true,
      });
      if (inviteLogoFile && created?.school?.id) {
        await uploadAdminSchoolLogo(created.school.id, inviteLogoFile);
      }
      setInviteSchoolName('');
      setInviteCode('');
      setInviteLogoFile(null);
      const logoInput = document.getElementById('new-school-logo-input') as HTMLInputElement | null;
      if (logoInput) logoInput.value = '';
      await loadOverview();
      onNotify(
        'success',
        inviteLogoFile ? 'Invited school and logo saved.' : 'Invited school saved.'
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to add school.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveEditedSchoolName = async (schoolId: string) => {
    const clean = editingSchoolName.trim();
    if (!clean) {
      onNotify('error', 'School name cannot be empty.');
      return;
    }
    setBusyKey(`edit-sch-${schoolId}`);
    try {
      await updateAdminInvitedSchool(schoolId, { schoolName: clean });
      setEditingSchoolId(null);
      setEditingSchoolName('');
      await loadOverview();
      onNotify('success', 'School name updated.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to update school name.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleSchoolEligibility = async (schoolId: string, nextVal: boolean) => {
    setBusyKey(`sch-${schoolId}`);
    try {
      await updateAdminInvitedSchool(schoolId, { isEligible: nextVal });
      await loadOverview();
      onNotify('success', nextVal ? 'School enabled for voting.' : 'School disabled.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to update school.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleUploadSchoolLogo = async (schoolId: string, file: File | null) => {
    if (!file) return;
    setBusyKey(`school-logo-${schoolId}`);
    try {
      await uploadAdminSchoolLogo(schoolId, file);
      await loadOverview();
      onNotify('success', 'School logo uploaded and saved.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to upload school logo.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteSchoolLogo = async (schoolId: string) => {
    setBusyKey(`school-logo-del-${schoolId}`);
    try {
      await deleteAdminSchoolLogo(schoolId);
      await loadOverview();
      onNotify('success', 'School logo removed.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to remove school logo.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleAddVoters = async (e: FormEvent) => {
    e.preventDefault();
    const emails = voterEmailsText
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!voterSchoolId || emails.length === 0) {
      onNotify('error', 'Select an invited school and enter at least one email address.');
      return;
    }
    setBusyKey('add-voters');
    try {
      const res = await addAdminApprovedVoters({ schoolId: voterSchoolId, emails });
      setVoterEmailsText('');
      await loadOverview();
      onNotify(
        'success',
        `Added ${res.added} approved voter(s)${res.skipped ? ` (${res.skipped} skipped/duplicate)` : ''}.`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to add voters.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveJudgeScore = async (subId: string) => {
    const raw = Number(judgeDrafts[subId]);
    if (Number.isNaN(raw) || raw < 0 || raw > 100) {
      onNotify('error', 'Official Judges score must be between 0 and 100.');
      return;
    }
    setBusyKey(`judge-${subId}`);
    try {
      await updateAdminSubmission(subId, { judgesScore: raw });
      await loadOverview();
      onNotify('success', 'Official Judges score updated.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to save score.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleVoteResetSuccess = async (summary: AdminVotingResetResult) => {
    setLastResetSummary(summary);
    await loadOverview();
    onNotify(
      'success',
      'All submitted votes and Google voter locks were cleared. Short films, logos, and schools remain untouched.'
    );
  };

  const totalVotes = useMemo(
    () => (overview?.submissions ?? []).reduce((sum, s) => sum + (s.voteCount || 0), 0),
    [overview?.submissions]
  );

  const enabledSubmissionsCount = useMemo(
    () => (overview?.submissions ?? []).filter((s) => s.enabled).length,
    [overview?.submissions]
  );

  const eligibleSchoolsCount = useMemo(
    () => (overview?.schools ?? []).filter((s) => s.isEligible).length,
    [overview?.schools]
  );

  const directorySchoolLogoLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const ds of directorySchools) {
      if (ds.logoUrl) {
        map.set(normalizeSchoolName(ds.name), ds.logoUrl);
      }
    }
    for (const sch of overview?.schools ?? []) {
      if (sch.logoUrl) {
        map.set(normalizeSchoolName(sch.schoolName), sch.logoUrl);
      }
    }
    return map;
  }, [directorySchools, overview?.schools]);

  const combinedSchoolNames = useMemo(() => {
    const seen = new Map<string, string>();
    for (const sch of overview?.schools ?? []) {
      const key = normalizeSchoolName(sch.schoolName);
      if (!seen.has(key)) seen.set(key, sch.schoolName);
    }
    for (const ds of directorySchools) {
      const key = normalizeSchoolName(ds.name);
      if (!seen.has(key)) seen.set(key, ds.name);
    }
    return Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
  }, [directorySchools, overview?.schools]);

  const peoplesChoiceRanked = useMemo(
    () =>
      [...(overview?.submissions ?? [])].sort(
        (a, b) => b.voteCount - a.voteCount || a.title.localeCompare(b.title)
      ),
    [overview?.submissions]
  );

  const judgesRanked = useMemo(
    () =>
      [...(overview?.submissions ?? [])].sort(
        (a, b) => b.judgesScore - a.judgesScore || a.title.localeCompare(b.title)
      ),
    [overview?.submissions]
  );

  const filteredSubmissions = useMemo(() => {
    const q = subSearch.trim().toLowerCase();
    return (overview?.submissions ?? []).filter((s) => {
      if (subStatusFilter === 'enabled' && !s.enabled) return false;
      if (subStatusFilter === 'disabled' && s.enabled) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) || s.schoolName.toLowerCase().includes(q)
      );
    });
  }, [overview?.submissions, subSearch, subStatusFilter]);

  const filteredSchools = useMemo(() => {
    const q = schoolSearch.trim().toLowerCase();
    const list = overview?.schools ?? [];
    if (!q) return list;
    return list.filter(
      (s) =>
        s.schoolName.toLowerCase().includes(q) ||
        s.invitationCode.toLowerCase().includes(q)
    );
  }, [overview?.schools, schoolSearch]);

  const filteredVoteRecords = useMemo(() => {
    const q = voterSearch.trim().toLowerCase();
    const list = overview?.voteRecords ?? [];
    if (!q) return list;
    return list.filter(
      (v) =>
        v.maskedEmail.toLowerCase().includes(q) ||
        v.schoolName.toLowerCase().includes(q) ||
        v.filmTitle.toLowerCase().includes(q)
    );
  }, [overview?.voteRecords, voterSearch]);

  if (loading || !overview) {
    return (
      <div className="py-20 text-center font-sans text-xs font-medium text-[#92978F]">
        Loading Short Film Voting Command Center...
      </div>
    );
  }

  const maxDailyCount = Math.max(1, ...(overview.dailyActivity ?? []).map((d) => d.count));

  const liveSavedStatus = computeLiveVotingStatus(
    {
      votingStatus: overview.settings.manualPaused
        ? 'disabled'
        : overview.settings.opensAt || overview.settings.closesAt || overview.settings.isOpen
          ? 'open'
          : 'disabled',
      opensAt: overview.settings.opensAt,
      closesAt: overview.settings.closesAt,
      manualPaused: overview.settings.manualPaused,
    },
    nowTickMs
  );

  const savedNextCountdown =
    liveSavedStatus === 'upcoming'
      ? formatCountdownTo(overview.settings.opensAt, nowTickMs)
      : liveSavedStatus === 'open'
        ? formatCountdownTo(overview.settings.closesAt, nowTickMs)
        : null;

  return (
    <div className="space-y-6">
      {/* Header & Quick Status Controls */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#F4F5F0]/[0.09] pb-5 lg:flex-row lg:items-end">
        <div>
          <p className="ix-kicker">
            Short Film Voting · People&apos;s Choice &amp; Official Judging
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-[#F4F5F0]">
            Voting Command Center
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 rounded-lg border border-[#F4F5F0]/[0.09] bg-[#151715] px-3.5 py-2">
            <span
              className={`h-2 w-2 rounded-full ${
                liveSavedStatus === 'open'
                  ? 'bg-[#AEDD00] shadow-[0_0_8px_#AEDD00]'
                  : liveSavedStatus === 'upcoming'
                    ? 'bg-amber-400'
                    : 'bg-zinc-500'
              }`}
            />
            <span className="font-sans text-xs font-semibold text-[#F4F5F0]">
              {formatStatusLabel(liveSavedStatus)}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setSubTab('schedule')}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 font-sans text-xs font-semibold transition-colors ${
              subTab === 'schedule'
                ? 'border-[#AEDD00] bg-[#AEDD00]/15 text-[#AEDD00]'
                : 'border-[#F4F5F0]/[0.14] bg-[#151715] text-[#F4F5F0] hover:border-[#AEDD00]/60 hover:text-[#AEDD00]'
            }`}
          >
            <CalendarClock className="h-3.5 w-3.5" />
            <span>Schedule Voting</span>
          </button>

          {liveSavedStatus !== 'open' ? (
            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() => void handleQuickStatusAction('open')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#AEDD00] px-3.5 py-2 font-sans text-xs font-semibold text-[#080A08] transition-colors hover:bg-[#BCE81A] disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Open Voting</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() => void handleQuickStatusAction('pause')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-[#151715] px-3.5 py-2 font-sans text-xs font-semibold text-amber-300 transition-colors hover:border-amber-400 disabled:opacity-50"
            >
              <Pause className="h-3.5 w-3.5" />
              <span>Pause Voting</span>
            </button>
          )}

          {liveSavedStatus !== 'closed' && (
            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() => void handleQuickStatusAction('close')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#F4F5F0]/[0.14] bg-[#151715] px-3.5 py-2 font-sans text-xs font-semibold text-[#D1D4CC] transition-colors hover:border-red-400/50 hover:text-red-300 disabled:opacity-50"
            >
              <X className="h-3.5 w-3.5" />
              <span>Close Voting</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void loadOverview()}
            className="inline-flex items-center justify-center rounded-lg border border-[#F4F5F0]/[0.14] bg-[#151715] p-2 text-[#92978F] transition-colors hover:border-[#AEDD00]/50 hover:text-[#AEDD00]"
            title="Refresh Voting Data"
            aria-label="Refresh Voting Data"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Active Voting Schedule Summary Strip */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] px-4 py-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 font-sans text-xs">
          <div className="flex items-center gap-2 text-[#D1D4CC]">
            <CalendarClock className="h-4 w-4 text-[#AEDD00]" />
            <span className="font-semibold text-[#F4F5F0]">Active Schedule (SLST):</span>
          </div>
          <span className="text-[#92978F]">
            Opens:{' '}
            <strong className="text-[#F4F5F0]">
              {overview.settings.opensAt ? formatSlstTimestamp(overview.settings.opensAt) : 'Not set'}
            </strong>
          </span>
          <span className="text-[#92978F]">
            Closes:{' '}
            <strong className="text-[#F4F5F0]">
              {overview.settings.closesAt
                ? formatSlstTimestamp(overview.settings.closesAt)
                : 'Not set'}
            </strong>
          </span>
          {savedNextCountdown && (
            <span className="font-semibold text-[#AEDD00] tabular-nums">
              {liveSavedStatus === 'upcoming'
                ? `Opens in ${savedNextCountdown}`
                : `Closes in ${savedNextCountdown}`}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setSubTab('schedule')}
          className="shrink-0 self-start font-sans text-xs font-semibold text-[#AEDD00] hover:underline sm:self-auto"
        >
          Configure Open &amp; Close Times →
        </button>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-1.5">
        {(
          [
            { id: 'overview', label: 'Overview & Analytics', icon: BarChart3 },
            { id: 'schedule', label: 'Voting Schedule', icon: CalendarClock },
            {
              id: 'submissions',
              label: `Film Submissions (${overview.submissions.length})`,
              icon: Film,
            },
            {
              id: 'schools',
              label: `Schools, Logos & Voters (${overview.schools.length})`,
              icon: School,
            },
            { id: 'results', label: 'Results & Audit Logs', icon: Trophy },
          ] as { id: SubTab; label: string; icon: typeof BarChart3 }[]
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 font-sans text-xs font-semibold transition-all whitespace-nowrap ${
                active
                  ? 'bg-[#AEDD00] text-[#080A08] shadow-[0_0_16px_rgba(174,221,0,0.18)]'
                  : 'text-[#92978F] hover:bg-[#1B1E1B] hover:text-[#F4F5F0]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Post-Reset Confirmation Banner */}
      {lastResetSummary && (
        <div
          role="status"
          className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[#AEDD00]/40 bg-[#151715] p-4 font-sans text-xs text-[#F4F5F0]"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#AEDD00]" />
            <div className="space-y-1">
              <p className="font-display text-sm font-semibold text-[#AEDD00]">
                Voting-Only Reset Completed Successfully
              </p>
              <p className="text-[#D1D4CC]">
                Cleared{' '}
                <strong className="text-[#F4F5F0] tabular-nums">
                  {lastResetSummary.deletedSqliteVotes}
                </strong>{' '}
                ballot record(s) and{' '}
                <strong className="text-[#F4F5F0] tabular-nums">
                  {lastResetSummary.deletedVoterSessions}
                </strong>{' '}
                voter session(s). All vote totals are now{' '}
                <strong className="text-[#F4F5F0]">0</strong> and every Google account can vote
                again. Preserved{' '}
                <strong className="text-[#F4F5F0] tabular-nums">
                  {lastResetSummary.preservedFilmCount}
                </strong>{' '}
                short film(s) and{' '}
                <strong className="text-[#F4F5F0] tabular-nums">
                  {lastResetSummary.preservedSchoolCount}
                </strong>{' '}
                school(s) intact.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLastResetSummary(null)}
            aria-label="Dismiss reset summary"
            className="rounded-md p-1 text-[#92978F] transition-colors hover:text-[#F4F5F0]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* ==================================================================== */}
      {/* SUBTAB 1: OVERVIEW & ANALYTICS                                       */}
      {/* ==================================================================== */}
      {subTab === 'overview' && (
        <div className="space-y-6">
          {/* KPI Summary Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-5">
              <div className="flex items-center justify-between">
                <p className="font-sans text-xs font-medium text-[#92978F]">
                  Total Verified Votes
                </p>
                <Users className="h-4 w-4 text-[#AEDD00]" />
              </div>
              <p className="mt-2.5 font-display text-3xl font-bold text-[#F4F5F0] tabular-nums">
                {totalVotes}
              </p>
              <p className="mt-1 font-sans text-[11px] text-[#92978F]">
                One Google account per vote
              </p>
            </div>

            <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-5">
              <div className="flex items-center justify-between">
                <p className="font-sans text-xs font-medium text-[#92978F]">
                  Participating Films
                </p>
                <Film className="h-4 w-4 text-[#AEDD00]" />
              </div>
              <p className="mt-2.5 font-display text-3xl font-bold text-[#F4F5F0] tabular-nums">
                {enabledSubmissionsCount}
                <span className="ml-1.5 text-base font-medium text-[#92978F]">
                  / {overview.submissions.length}
                </span>
              </p>
              <p className="mt-1 font-sans text-[11px] text-[#92978F]">
                Active entries in gallery
              </p>
            </div>

            <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-5">
              <div className="flex items-center justify-between">
                <p className="font-sans text-xs font-medium text-[#92978F]">
                  Invited Schools
                </p>
                <School className="h-4 w-4 text-[#AEDD00]" />
              </div>
              <p className="mt-2.5 font-display text-3xl font-bold text-[#F4F5F0] tabular-nums">
                {eligibleSchoolsCount}
                <span className="ml-1.5 text-base font-medium text-[#92978F]">
                  / {overview.schools.length}
                </span>
              </p>
              <p className="mt-1 font-sans text-[11px] text-[#92978F]">
                Eligible voter schools
              </p>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="font-sans text-xs font-medium text-[#92978F]">
                    Schedule Window (SLST)
                  </p>
                  <button
                    type="button"
                    onClick={() => setSubTab('schedule')}
                    className="font-sans text-xs font-semibold text-[#AEDD00] hover:underline"
                  >
                    Schedule →
                  </button>
                </div>
                <p className="mt-2.5 font-display text-lg font-bold text-[#AEDD00]">
                  {formatStatusLabel(liveSavedStatus)}
                </p>
              </div>
              <p className="mt-1 truncate font-sans text-[11px] text-[#92978F]">
                {liveSavedStatus === 'upcoming' && overview.settings.opensAt
                  ? `Opens ${formatSlstTimestamp(overview.settings.opensAt)}`
                  : overview.settings.closesAt
                    ? `Closes ${formatSlstTimestamp(overview.settings.closesAt)}`
                    : 'Manual control active'}
              </p>
            </div>
          </div>

          {/* Real Data Visualizations */}
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Votes Distribution by Film */}
            <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-6 lg:col-span-7">
              <div className="flex items-center justify-between gap-3 border-b border-[#F4F5F0]/[0.09] pb-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#F4F5F0]">
                    People&apos;s Choice Distribution
                  </h2>
                  <p className="mt-0.5 font-sans text-xs text-[#92978F]">
                    Live verified vote counts &amp; share per entry
                  </p>
                </div>
                <span className="font-display text-xs font-semibold text-[#AEDD00] tabular-nums">
                  {totalVotes} Total
                </span>
              </div>

              {peoplesChoiceRanked.length === 0 ? (
                <p className="py-12 text-center font-sans text-xs text-[#92978F]">
                  No short film submissions added yet.
                </p>
              ) : (
                <div className="mt-5 space-y-4">
                  {peoplesChoiceRanked.map((sub, idx) => (
                    <div key={sub.id} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="w-5 font-display text-xs font-bold text-[#92978F] tabular-nums">
                            #{idx + 1}
                          </span>
                          <SchoolLogo
                            logoUrl={displayMediaUrl(sub.schoolLogoUrl)}
                            schoolName={sub.schoolName}
                            size="xs"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-display text-xs font-semibold text-[#F4F5F0]">
                              {sub.title}
                            </p>
                            <p className="truncate font-sans text-[11px] text-[#92978F]">
                              {sub.schoolName}
                            </p>
                          </div>
                        </div>
                        <div className="shrink-0 text-right font-sans text-xs tabular-nums">
                          <span className="font-semibold text-[#F4F5F0]">{sub.voteCount}</span>
                          <span className="ml-2 text-[#AEDD00]">
                            ({sub.votePercentage.toFixed(1)}%)
                          </span>
                        </div>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#080A08]">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            idx === 0 && sub.voteCount > 0 ? 'bg-[#AEDD00]' : 'bg-[#F4F5F0]/35'
                          }`}
                          style={{ width: `${Math.max(sub.voteCount > 0 ? 3 : 0, sub.votePercentage)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Daily Voting Activity SVG Chart */}
            <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-6 lg:col-span-5">
              <div className="border-b border-[#F4F5F0]/[0.09] pb-4">
                <h2 className="font-display text-lg font-semibold text-[#F4F5F0]">
                  Daily Vote Activity
                </h2>
                <p className="mt-0.5 font-sans text-xs text-[#92978F]">
                  Verified votes cast per day (SLST)
                </p>
              </div>

              {overview.dailyActivity.length === 0 ? (
                <div className="flex h-52 flex-col items-center justify-center text-center">
                  <BarChart3 className="h-6 w-6 text-[#F4F5F0]/20" />
                  <p className="mt-2 font-sans text-xs text-[#92978F]">
                    No verified votes recorded yet. Activity bars will appear here once voters cast ballots.
                  </p>
                </div>
              ) : (
                <div className="mt-5">
                  <svg
                    viewBox="0 0 360 180"
                    className="h-52 w-full overflow-visible"
                    role="img"
                    aria-label="Daily voting activity bar chart"
                  >
                    <line
                      x1="0"
                      y1="145"
                      x2="360"
                      y2="145"
                      stroke="rgba(244,245,240,0.1)"
                      strokeWidth="1"
                    />
                    {overview.dailyActivity.map((day, idx) => {
                      const totalBars = overview.dailyActivity.length;
                      const slotW = 360 / Math.max(1, totalBars);
                      const barW = Math.min(28, Math.max(10, slotW * 0.56));
                      const x = idx * slotW + (slotW - barW) / 2;
                      const barH = Math.max(6, Math.round((day.count / maxDailyCount) * 115));
                      const y = 145 - barH;
                      return (
                        <g key={day.date}>
                          <rect
                            x={x}
                            y={y}
                            width={barW}
                            height={barH}
                            rx={4}
                            fill="#AEDD00"
                            opacity={0.9}
                          />
                          <text
                            x={x + barW / 2}
                            y={y - 6}
                            textAnchor="middle"
                            fill="#F4F5F0"
                            fontSize="10"
                            fontWeight="600"
                          >
                            {day.count}
                          </text>
                          <text
                            x={x + barW / 2}
                            y={164}
                            textAnchor="middle"
                            fill="#92978F"
                            fontSize="9"
                          >
                            {day.date.slice(5)}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              )}
            </div>
          </div>

          {/* Recent Votes & Audit Feed */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-6">
              <h2 className="font-display text-base font-semibold text-[#F4F5F0]">
                Recent Verified Votes
              </h2>
              {overview.voteRecords.length === 0 ? (
                <p className="mt-4 font-sans text-xs text-[#92978F]">
                  No votes recorded yet.
                </p>
              ) : (
                <div className="mt-4 divide-y divide-[#F4F5F0]/[0.08]">
                  {overview.voteRecords.slice(0, 6).map((rec) => (
                    <div key={rec.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#F4F5F0]">{rec.filmTitle}</p>
                        <p className="truncate font-sans text-[11px] text-[#92978F]">
                          {rec.maskedEmail} · {rec.schoolName}
                        </p>
                      </div>
                      <span className="shrink-0 font-sans text-[11px] text-[#92978F] tabular-nums">
                        {formatSlstTimestamp(rec.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-[#F4F5F0]">
                  Recent Admin Activity
                </h2>
                <button
                  type="button"
                  onClick={() => setSubTab('results')}
                  className="font-sans text-xs font-semibold text-[#AEDD00] hover:underline"
                >
                  Full Audit Log →
                </button>
              </div>
              {overview.auditLogs.length === 0 ? (
                <p className="mt-4 font-sans text-xs text-[#92978F]">
                  Administrative actions will appear here automatically.
                </p>
              ) : (
                <div className="mt-4 divide-y divide-[#F4F5F0]/[0.08]">
                  {overview.auditLogs.slice(0, 6).map((log) => (
                    <div key={log.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#F4F5F0]">{log.action}</p>
                        <p className="truncate font-sans text-[11px] text-[#92978F]">
                          {log.actorEmail}
                          {log.details ? ` · ${log.details}` : ''}
                        </p>
                      </div>
                      <span className="shrink-0 font-sans text-[11px] text-[#92978F] tabular-nums">
                        {formatSlstTimestamp(log.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Testing & Danger Zone: Voting-Only Reset */}
          <div className="rounded-xl border border-red-500/35 bg-[#151715] p-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-red-500/35 bg-red-950/40 text-red-400">
                  <ShieldAlert className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-red-400">
                    Testing &amp; Danger Zone
                  </p>
                  <h2 className="mt-0.5 font-display text-base font-semibold text-[#F4F5F0]">
                    Reset Submitted Votes Only
                  </h2>
                  <p className="mt-1 max-w-2xl font-sans text-xs leading-relaxed text-[#92978F]">
                    Clears all People&apos;s Choice votes, voter locks, and totals so Google
                    accounts can re-test voting. Uploaded films, thumbnails, videos, school names,
                    logos, judges&apos; scores, and configuration remain untouched.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setResetModalOpen(true)}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-red-500/50 bg-red-950/50 px-4 py-2.5 font-sans text-xs font-bold tracking-wide text-red-200 transition-colors hover:border-red-400 hover:bg-red-600 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>RESET ALL VOTES</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* SUBTAB 2: FILM SUBMISSIONS                                           */}
      {/* ==================================================================== */}
      {subTab === 'submissions' && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddSubmission}
            className="space-y-4 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-6"
          >
            <h2 className="font-display text-lg font-semibold tracking-tight text-[#F4F5F0]">
              Add Short Film Submission
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block font-sans text-xs font-medium text-[#92978F]">
                  Participating School Name
                </label>
                <input
                  type="text"
                  list="invited-school-datalist"
                  value={newSchoolName}
                  onChange={(e) => setNewSchoolName(e.target.value)}
                  placeholder="e.g. Kegalu Vidyalaya"
                  className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-sm text-[#F4F5F0] placeholder:text-[#92978F]/60 focus:border-[#AEDD00] focus:outline-none"
                />
                <datalist id="invited-school-datalist">
                  {combinedSchoolNames.map((schoolName) => (
                    <option key={schoolName} value={schoolName} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block font-sans text-xs font-medium text-[#92978F]">
                  Film Title
                </label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Beyond the Screen"
                  className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-sm text-[#F4F5F0] placeholder:text-[#92978F]/60 focus:border-[#AEDD00] focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-sans text-xs font-medium text-[#92978F]">
                  Video URL (YouTube / Vimeo / Drive / Link)
                </label>
                <input
                  type="url"
                  value={newVideoUrl}
                  onChange={(e) => setNewVideoUrl(e.target.value)}
                  placeholder="https://youtube.com/watch?v=..."
                  className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-sm text-[#F4F5F0] placeholder:text-[#92978F]/60 focus:border-[#AEDD00] focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-sans text-xs font-medium text-[#92978F]">
                  Upload Thumbnail (Optional, Max 2 MB)
                </label>
                <input
                  id="new-sub-thumb"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setNewThumbFile(e.target.files?.[0] ?? null)}
                  className="mt-1.5 block w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-1.5 text-xs text-[#92978F] file:mr-3 file:rounded-md file:border-0 file:bg-[#AEDD00] file:px-3 file:py-1 file:font-sans file:text-xs file:font-semibold file:text-[#080A08]"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block font-sans text-xs font-medium text-[#92978F]">
                  Short Description (Optional)
                </label>
                <input
                  type="text"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Brief film synopsis"
                  className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-sm text-[#F4F5F0] placeholder:text-[#92978F]/60 focus:border-[#AEDD00] focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-sans text-xs font-medium text-[#92978F]">
                  School Logo URL Override (Optional)
                </label>
                <input
                  type="url"
                  value={newSchoolLogoUrl}
                  onChange={(e) => setNewSchoolLogoUrl(e.target.value)}
                  placeholder="Uses school directory logo if blank"
                  className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-sm text-[#F4F5F0] placeholder:text-[#92978F]/60 focus:border-[#AEDD00] focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-sans text-xs font-medium text-[#92978F]">
                  Or External Thumbnail URL
                </label>
                <input
                  type="url"
                  value={newThumbUrl}
                  onChange={(e) => setNewThumbUrl(e.target.value)}
                  placeholder="Optional https://..."
                  className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-sm text-[#F4F5F0] placeholder:text-[#92978F]/60 focus:border-[#AEDD00] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busyKey === 'add-sub'}
                className="ix-btn-primary inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-xs disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                <span>{busyKey === 'add-sub' ? 'Adding...' : 'Add Submission'}</span>
              </button>
            </div>
          </form>

          {/* Search & Status Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-4">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#92978F]" />
              <input
                type="text"
                value={subSearch}
                onChange={(e) => setSubSearch(e.target.value)}
                placeholder="Filter films by title or school name..."
                className="w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] py-2 pl-9 pr-3 text-xs text-[#F4F5F0] placeholder:text-[#92978F] focus:border-[#AEDD00] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5">
              {(['all', 'enabled', 'disabled'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setSubStatusFilter(status)}
                  className={`rounded-lg px-3 py-1.5 font-sans text-xs font-semibold capitalize transition-colors ${
                    subStatusFilter === status
                      ? 'bg-[#AEDD00] text-[#080A08]'
                      : 'border border-[#F4F5F0]/[0.12] bg-[#080A08] text-[#92978F] hover:text-[#F4F5F0]'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          {/* Existing Submissions */}
          <div className="space-y-4">
            {filteredSubmissions.length === 0 ? (
              <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-8 text-center font-sans text-xs text-[#92978F]">
                No film submissions match the current filter.
              </div>
            ) : (
              filteredSubmissions.map((sub) => {
                const draft = subDrafts[sub.id];
                if (!draft) return null;
                return (
                  <div
                    key={sub.id}
                    className="space-y-4 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F4F5F0]/[0.09] pb-3.5">
                      <div className="flex items-center gap-3.5">
                        <div className="aspect-video w-20 overflow-hidden rounded-lg border border-[#F4F5F0]/[0.12] bg-[#080A08]">
                          {sub.thumbnailUrl ? (
                            <img
                              src={displayMediaUrl(sub.thumbnailUrl) ?? sub.thumbnailUrl}
                              alt={sub.title}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center">
                              <Film className="h-4 w-4 text-[#F4F5F0]/30" />
                            </div>
                          )}
                        </div>
                        <SchoolLogo
                          logoUrl={displayMediaUrl(
                            sub.schoolLogoUrl ||
                              directorySchoolLogoLookup.get(normalizeSchoolName(sub.schoolName)) ||
                              null
                          )}
                          schoolName={sub.schoolName}
                          size="md"
                          surface="clean"
                        />
                        <div>
                          <h3 className="font-display text-base font-semibold text-[#F4F5F0]">
                            {sub.title}
                          </h3>
                          <p className="text-xs text-[#92978F]">
                            {sub.schoolName} ·{' '}
                            <span className="font-semibold text-[#AEDD00] tabular-nums">
                              {sub.voteCount} votes ({sub.votePercentage.toFixed(1)}%)
                            </span>
                          </p>
                        </div>
                      </div>

                      <label className="flex cursor-pointer items-center gap-2 font-sans text-xs font-semibold text-[#F4F5F0]">
                        <input
                          type="checkbox"
                          checked={draft.enabled}
                          onChange={(e) =>
                            setSubDrafts((prev) => ({
                              ...prev,
                              [sub.id]: { ...draft, enabled: e.target.checked },
                            }))
                          }
                          className="h-4 w-4 accent-[#AEDD00]"
                        />
                        <span>{draft.enabled ? 'Visible in Gallery' : 'Hidden'}</span>
                      </label>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block font-sans text-xs font-medium text-[#92978F]">
                          School Name
                        </label>
                        <input
                          type="text"
                          value={draft.schoolName}
                          onChange={(e) =>
                            setSubDrafts((prev) => ({
                              ...prev,
                              [sub.id]: { ...draft, schoolName: e.target.value },
                            }))
                          }
                          className="mt-1 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-xs text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block font-sans text-xs font-medium text-[#92978F]">
                          Film Title
                        </label>
                        <input
                          type="text"
                          value={draft.title}
                          onChange={(e) =>
                            setSubDrafts((prev) => ({
                              ...prev,
                              [sub.id]: { ...draft, title: e.target.value },
                            }))
                          }
                          className="mt-1 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-xs text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block font-sans text-xs font-medium text-[#92978F]">
                          Video URL
                        </label>
                        <input
                          type="url"
                          value={draft.videoUrl}
                          onChange={(e) =>
                            setSubDrafts((prev) => ({
                              ...prev,
                              [sub.id]: { ...draft, videoUrl: e.target.value },
                            }))
                          }
                          className="mt-1 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-xs text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block font-sans text-xs font-medium text-[#92978F]">
                          Thumbnail URL
                        </label>
                        <input
                          type="text"
                          value={draft.thumbnailUrl}
                          onChange={(e) =>
                            setSubDrafts((prev) => ({
                              ...prev,
                              [sub.id]: { ...draft, thumbnailUrl: e.target.value },
                            }))
                          }
                          className="mt-1 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-xs text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block font-sans text-xs font-medium text-[#92978F]">
                          Short Description
                        </label>
                        <input
                          type="text"
                          value={draft.description}
                          onChange={(e) =>
                            setSubDrafts((prev) => ({
                              ...prev,
                              [sub.id]: { ...draft, description: e.target.value },
                            }))
                          }
                          className="mt-1 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-xs text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block font-sans text-xs font-medium text-[#92978F]">
                          School Logo URL Override (Optional)
                        </label>
                        <input
                          type="url"
                          value={draft.schoolLogoUrl}
                          onChange={(e) =>
                            setSubDrafts((prev) => ({
                              ...prev,
                              [sub.id]: { ...draft, schoolLogoUrl: e.target.value },
                            }))
                          }
                          placeholder="Leave blank to use uploaded School Logo"
                          className="mt-1 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-xs text-[#F4F5F0] placeholder:text-[#92978F]/60 focus:border-[#AEDD00] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3.5 py-2 font-sans text-xs font-semibold text-[#F4F5F0] transition-colors hover:border-[#AEDD00] hover:text-[#AEDD00]">
                        <Upload className="h-3.5 w-3.5" />
                        <span>
                          {busyKey === `thumb-${sub.id}`
                            ? 'Uploading...'
                            : 'Upload / Replace Thumbnail'}
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="sr-only"
                          onChange={(e) => {
                            void handleReplaceThumbnail(sub.id, e.target.files?.[0] ?? null);
                            e.target.value = '';
                          }}
                        />
                      </label>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleDeleteSubmission(sub)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-[#080A08] px-3.5 py-2 font-sans text-xs font-semibold text-red-300 transition-colors hover:border-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Remove</span>
                        </button>

                        <button
                          type="button"
                          disabled={busyKey === `save-sub-${sub.id}`}
                          onClick={() => void handleSaveSubmission(sub)}
                          className="ix-btn-primary rounded-lg px-4 py-2 text-xs disabled:opacity-50"
                        >
                          {busyKey === `save-sub-${sub.id}` ? 'Saving...' : 'Save Changes'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* SUBTAB 2: VOTING SCHEDULE & PUBLIC SETTINGS                          */}
      {/* ==================================================================== */}
      {subTab === 'schedule' && (
        <div className="space-y-6">
          {/* Dedicated Voting Opening & Closing Schedule Card */}
          <form
            onSubmit={handleSaveScheduleOnly}
            className="space-y-6 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#F4F5F0]/[0.09] pb-5">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <CalendarClock className="h-5 w-5 text-[#AEDD00]" />
                  <h2 className="font-display text-xl font-semibold tracking-tight text-[#F4F5F0]">
                    Schedule Voting Opening &amp; Closing
                  </h2>
                  <span
                    className={`rounded-md border px-2.5 py-0.5 font-sans text-[11px] font-semibold ${
                      draftVotingStatus === 'open'
                        ? 'border-[#AEDD00]/40 bg-[#AEDD00]/10 text-[#AEDD00]'
                        : draftVotingStatus === 'upcoming'
                          ? 'border-amber-400/40 bg-amber-400/10 text-amber-300'
                          : 'border-[#F4F5F0]/15 bg-[#080A08] text-[#92978F]'
                    }`}
                  >
                    {formatStatusLabel(draftVotingStatus)}
                  </span>
                </div>
                <p className="mt-1.5 font-sans text-xs text-[#92978F]">
                  Set exact dates and times in Sri Lanka Standard Time (Asia/Colombo · UTC+05:30).
                  Public voting opens and closes automatically based on this schedule.
                </p>
              </div>

              {hasScheduleConfigured && (
                <button
                  type="button"
                  onClick={handleClearSchedule}
                  className="rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 font-sans text-xs font-semibold text-[#92978F] transition-colors hover:border-[#F4F5F0]/40 hover:text-[#F4F5F0]"
                >
                  Clear Both Dates
                </button>
              )}
            </div>

            {/* Quick Presets */}
            <div className="space-y-2">
              <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-[#92978F]">
                Quick Window Presets
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleApplyWindowFromNow(24, 1)}
                  className="rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 font-sans text-xs font-semibold text-[#F4F5F0] transition-colors hover:border-[#AEDD00] hover:text-[#AEDD00]"
                >
                  Open in 1 Hour (24h Window)
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyWindowFromNow(48, 0)}
                  className="rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 font-sans text-xs font-semibold text-[#F4F5F0] transition-colors hover:border-[#AEDD00] hover:text-[#AEDD00]"
                >
                  Open Now → 48 Hours
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyWindowFromNow(7 * 24, 0)}
                  className="rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 font-sans text-xs font-semibold text-[#AEDD00] transition-colors hover:border-[#AEDD00]"
                >
                  Open Now → 7 Days
                </button>
                <button
                  type="button"
                  onClick={handleCloseVotingNow}
                  className="rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 font-sans text-xs font-semibold text-[#92978F] transition-colors hover:border-red-400/60 hover:text-red-300"
                >
                  Mark Closed Now
                </button>
              </div>
            </div>

            {/* Opening & Closing Date/Time Pickers */}
            <div className="grid gap-5 md:grid-cols-2">
              <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#080A08] p-4">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="voting-opens-at"
                    className="font-sans text-xs font-semibold text-[#F4F5F0]"
                  >
                    Voting Opens At (SLST)
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSetOpeningToNow}
                      className="font-sans text-[11px] font-semibold text-[#AEDD00] hover:underline"
                    >
                      Set to Now
                    </button>
                    {opensAtLocal && (
                      <button
                        type="button"
                        onClick={() => setOpensAtLocal('')}
                        className="font-sans text-[11px] font-medium text-[#92978F] hover:text-[#F4F5F0]"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                <input
                  id="voting-opens-at"
                  type="datetime-local"
                  value={opensAtLocal}
                  onChange={(e) => {
                    setOpensAtLocal(e.target.value);
                    if (e.target.value) setManualPaused(false);
                  }}
                  className="mt-2.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#151715] px-3.5 py-2.5 font-sans text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
                />
                <p className="mt-2 font-sans text-[11px] text-[#92978F]">
                  {draftOpensIso
                    ? `Scheduled open: ${formatSlstFullTimestamp(draftOpensIso)} SLST`
                    : 'Leave blank to open immediately (unless closed or paused).'}
                </p>
              </div>

              <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#080A08] p-4">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="voting-closes-at"
                    className="font-sans text-xs font-semibold text-[#F4F5F0]"
                  >
                    Voting Closes At (SLST)
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleApplyDurationFromOpen(24)}
                      className="font-sans text-[11px] font-semibold text-[#AEDD00] hover:underline"
                    >
                      +24h
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyDurationFromOpen(7 * 24)}
                      className="font-sans text-[11px] font-semibold text-[#AEDD00] hover:underline"
                    >
                      +7d
                    </button>
                    {closesAtLocal && (
                      <button
                        type="button"
                        onClick={() => setClosesAtLocal('')}
                        className="font-sans text-[11px] font-medium text-[#92978F] hover:text-[#F4F5F0]"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                <input
                  id="voting-closes-at"
                  type="datetime-local"
                  value={closesAtLocal}
                  onChange={(e) => {
                    setClosesAtLocal(e.target.value);
                    if (e.target.value) setManualPaused(false);
                  }}
                  className="mt-2.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#151715] px-3.5 py-2.5 font-sans text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
                />
                <p className="mt-2 font-sans text-[11px] text-[#92978F]">
                  {draftClosesIso
                    ? `Scheduled close: ${formatSlstFullTimestamp(draftClosesIso)} SLST`
                    : 'Leave blank to keep voting open until you close it manually.'}
                </p>
              </div>
            </div>

            {scheduleValidationError && (
              <div
                role="alert"
                className="flex items-center gap-2.5 rounded-xl border border-red-500/40 bg-red-950/30 p-3.5 font-sans text-xs text-red-200"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
                <span>{scheduleValidationError}</span>
              </div>
            )}

            {/* Schedule Preview & Override Controls */}
            <div className="grid gap-4 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#080A08] p-4 sm:grid-cols-2 sm:items-center">
              <div className="space-y-1">
                <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-[#92978F]">
                  Schedule Preview
                </p>
                <p className="font-sans text-xs leading-relaxed text-[#D1D4CC]">
                  {manualPaused ? (
                    'Manual pause override is enabled. Public voting stays hidden/paused until unpaused.'
                  ) : draftVotingStatus === 'upcoming' ? (
                    <>
                      Voting will automatically open on{' '}
                      <strong className="text-[#AEDD00]">
                        {formatSlstFullTimestamp(draftOpensIso)}
                      </strong>{' '}
                      SLST.
                    </>
                  ) : draftVotingStatus === 'open' ? (
                    draftClosesIso ? (
                      <>
                        Voting is open and will automatically close on{' '}
                        <strong className="text-[#AEDD00]">
                          {formatSlstFullTimestamp(draftClosesIso)}
                        </strong>{' '}
                        SLST.
                      </>
                    ) : (
                      'Voting is open with no automatic closing deadline.'
                    )
                  ) : draftVotingStatus === 'closed' ? (
                    draftClosesIso ? (
                      `Voting closed on ${formatSlstFullTimestamp(draftClosesIso)} SLST. Update the closing date to reopen.`
                    ) : (
                      'Voting is closed.'
                    )
                  ) : (
                    'No schedule configured and manual open is off. Voters see Voting Paused / Opens Soon.'
                  )}
                </p>
              </div>

              <div className="flex flex-col gap-2.5 sm:items-end">
                <label className="flex cursor-pointer items-center gap-2.5 font-sans text-xs font-semibold text-[#F4F5F0]">
                  <input
                    type="checkbox"
                    checked={manualPaused}
                    onChange={(e) => setManualPaused(e.target.checked)}
                    className="h-4 w-4 accent-[#AEDD00]"
                  />
                  <span>Pause Voting Manually (Override Schedule)</span>
                </label>

                {!hasScheduleConfigured && !manualPaused && (
                  <label className="flex cursor-pointer items-center gap-2.5 font-sans text-xs font-semibold text-[#92978F]">
                    <input
                      type="checkbox"
                      checked={isOpen}
                      onChange={(e) => setIsOpen(e.target.checked)}
                      className="h-4 w-4 accent-[#AEDD00]"
                    />
                    <span>Open Voting Manually (No Schedule Set)</span>
                  </label>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F4F5F0]/[0.09] pt-4">
              <p className="font-sans text-[11px] text-[#92978F]">
                Changes take effect immediately across the homepage, Short Film page, and `/vote`.
              </p>
              <button
                type="submit"
                disabled={busyKey === 'save-settings' || Boolean(scheduleValidationError)}
                className="ix-btn-primary rounded-lg px-6 py-2.5 text-xs disabled:opacity-50"
              >
                {busyKey === 'save-settings' ? 'Saving Schedule...' : 'Save Voting Schedule'}
              </button>
            </div>
          </form>

          {/* Eligibility Mode & Public Voting Theme Form */}
          <form
            onSubmit={handleSaveSettings}
            className="space-y-6 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-6"
          >
            <div className="border-b border-[#F4F5F0]/[0.09] pb-4">
              <h2 className="font-display text-lg font-semibold tracking-tight text-[#F4F5F0]">
                Eligibility Verification &amp; Public Page Theme
              </h2>
              <p className="mt-1 font-sans text-xs text-[#92978F]">
                Configure voter verification mode and customize the public voting showcase banner.
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block font-sans text-xs font-medium text-[#92978F]">
                  Eligibility Verification Mode
                </label>
                <select
                  value={eligibilityMode}
                  onChange={(e) => setEligibilityMode(e.target.value as EligibilityMode)}
                  className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-xs text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none sm:max-w-lg"
                >
                  <option value="invited_school">
                    Google Sign-In Verification (One Vote Per Account)
                  </option>
                  <option value="both">Approved Voter List OR School Invitation Code</option>
                  <option value="approved_list">Approved Voter List Only</option>
                  <option value="invitation_code">School Invitation Codes Only</option>
                </select>
              </div>

              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#080A08] p-4">
                <input
                  type="checkbox"
                  checked={publicResultsVisible}
                  onChange={(e) => setPublicResultsVisible(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#AEDD00]"
                />
                <span>
                  <span className="block font-sans text-xs font-semibold text-[#F4F5F0]">
                    Show Anonymized People&apos;s Choice Results Publicly
                  </span>
                  <span className="mt-0.5 block font-sans text-[11px] leading-relaxed text-[#92978F]">
                    When disabled (recommended during live voting), vote totals are withheld from
                    public API responses. When enabled, only aggregate counts and percentages appear
                    — never voter emails or identities.
                  </span>
                </span>
              </label>
            </div>

            {/* Public Voting Theme Section */}
            <div className="space-y-4 border-t border-[#F4F5F0]/[0.09] pt-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Palette className="h-4 w-4 text-[#AEDD00]" />
                  <h3 className="font-display text-base font-semibold tracking-tight text-[#F4F5F0]">
                    Public Voting Theme
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={handleResetThemeDefaults}
                  className="font-sans text-xs font-semibold text-[#92978F] underline hover:text-[#F4F5F0]"
                >
                  Reset Theme Defaults
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block font-sans text-xs font-medium text-[#92978F]">
                    Voting Header Eyebrow Label
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={themeLabel}
                    onChange={(e) => setThemeLabel(e.target.value)}
                    placeholder="INFRAX SHORT FILM COMPETITION"
                    className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-xs text-[#F4F5F0] placeholder:text-[#92978F]/60 focus:border-[#AEDD00] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-sans text-xs font-medium text-[#92978F]">
                    Voting Theme Tagline
                  </label>
                  <input
                    type="text"
                    maxLength={140}
                    value={themeTitle}
                    onChange={(e) => setThemeTitle(e.target.value)}
                    placeholder="Your choice. Your voice."
                    className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-xs text-[#F4F5F0] placeholder:text-[#92978F]/60 focus:border-[#AEDD00] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-sans text-xs font-medium text-[#92978F]">
                    Accent Color
                  </label>
                  <div className="mt-1.5 flex items-center gap-2.5">
                    <input
                      type="color"
                      value={sanitizeVotingHex(themeAccent, DEFAULT_VOTING_THEME.accentColor)}
                      onChange={(e) => setThemeAccent(e.target.value.toUpperCase())}
                      aria-label="Pick voting accent color"
                      className="h-9 w-12 cursor-pointer rounded-md border border-[#F4F5F0]/[0.16] bg-[#080A08] p-0.5"
                    />
                    <input
                      type="text"
                      value={themeAccent}
                      onChange={(e) => setThemeAccent(e.target.value.toUpperCase())}
                      placeholder="#AEDD00"
                      className="w-28 rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 font-sans text-xs uppercase text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none tabular-nums"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {ACCENT_PRESETS.map((preset) => (
                        <button
                          key={preset.value}
                          type="button"
                          title={preset.label}
                          onClick={() => setThemeAccent(preset.value)}
                          style={{ backgroundColor: preset.value }}
                          className={`h-6 w-6 rounded-md border ${
                            themeAccent.toUpperCase() === preset.value
                              ? 'border-[#F4F5F0] ring-1 ring-[#F4F5F0]'
                              : 'border-[#F4F5F0]/20'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block font-sans text-xs font-medium text-[#92978F]">
                    Page Surface Color
                  </label>
                  <select
                    value={sanitizeVotingHex(themeSurface, DEFAULT_VOTING_THEME.surfaceColor)}
                    onChange={(e) => setThemeSurface(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-xs text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
                  >
                    {SURFACE_PRESETS.map((preset) => (
                      <option key={preset.value} value={preset.value}>
                        {preset.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Live Public Theme Preview */}
              <div
                style={{
                  backgroundColor: sanitizeVotingHex(
                    themeSurface,
                    DEFAULT_VOTING_THEME.surfaceColor
                  ),
                }}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#F4F5F0]/[0.14] p-4"
              >
                <div>
                  <p
                    style={{
                      color: sanitizeVotingHex(themeAccent, DEFAULT_VOTING_THEME.accentColor),
                    }}
                    className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em]"
                  >
                    {themeLabel.trim() || DEFAULT_VOTING_THEME.label}
                  </p>
                  <p className="mt-1 font-display text-base font-semibold text-[#F4F5F0]">
                    {themeTitle.trim() || DEFAULT_VOTING_THEME.title}
                  </p>
                </div>
                <span
                  style={{
                    backgroundColor: sanitizeVotingHex(
                      themeAccent,
                      DEFAULT_VOTING_THEME.accentColor
                    ),
                    color: getContrastTextColor(
                      sanitizeVotingHex(themeAccent, DEFAULT_VOTING_THEME.accentColor)
                    ),
                  }}
                  className="rounded-lg px-4 py-2 font-sans text-xs font-semibold"
                >
                  Vote CTA Preview
                </span>
              </div>
            </div>

            <div className="flex justify-end border-t border-[#F4F5F0]/[0.09] pt-4">
              <button
                type="submit"
                disabled={busyKey === 'save-settings' || Boolean(scheduleValidationError)}
                className="ix-btn-primary rounded-lg px-6 py-2.5 text-xs disabled:opacity-50"
              >
                {busyKey === 'save-settings' ? 'Saving...' : 'Save Settings & Theme'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================================================================== */}
      {/* SUBTAB 4: SCHOOLS, LOGOS & VOTERS                                    */}
      {/* ==================================================================== */}
      {subTab === 'schools' && (
        <div className="space-y-8">
          {/* Invited Schools & School Logo Management */}
          <div className="space-y-5 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-6">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F4F5F0]/[0.09] pb-4">
              <div>
                <h2 className="font-display text-lg font-semibold tracking-tight text-[#F4F5F0]">
                  Participating Schools &amp; Logo Management
                </h2>
                <p className="mt-1 font-sans text-xs text-[#92978F]">
                  Upload PNG, JPG, or WebP school crests (max 2 MB). Uploaded logos automatically
                  display across the public voting gallery, school filters, and film cards.
                </p>
              </div>
              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#92978F]" />
                <input
                  type="text"
                  value={schoolSearch}
                  onChange={(e) => setSchoolSearch(e.target.value)}
                  placeholder="Filter schools..."
                  className="w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] py-1.5 pl-8 pr-3 text-xs text-[#F4F5F0] placeholder:text-[#92978F] focus:border-[#AEDD00] focus:outline-none"
                />
              </div>
            </div>

            {/* Add School + Logo Upload Form */}
            <form
              onSubmit={handleAddSchool}
              className="grid gap-3 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#080A08] p-4 sm:grid-cols-12 sm:items-center"
            >
              <div className="sm:col-span-5">
                <label className="block font-sans text-[11px] font-medium text-[#92978F]">
                  School Name
                </label>
                <input
                  type="text"
                  value={inviteSchoolName}
                  onChange={(e) => setInviteSchoolName(e.target.value)}
                  placeholder="e.g. Kegalu Vidyalaya"
                  className="mt-1 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#151715] px-3 py-2 text-xs text-[#F4F5F0] placeholder:text-[#92978F]/60 focus:border-[#AEDD00] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block font-sans text-[11px] font-medium text-[#92978F]">
                  Invitation Code (Optional)
                </label>
                <input
                  type="text"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  placeholder="Auto if blank"
                  className="mt-1 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#151715] px-3 py-2 font-sans text-xs uppercase text-[#F4F5F0] placeholder:text-[#92978F]/60 focus:border-[#AEDD00] focus:outline-none tabular-nums"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-sans text-[11px] font-medium text-[#92978F]">
                  School Logo
                </label>
                <div className="mt-1 flex items-center gap-2">
                  {inviteLogoPreview && (
                    <img
                      src={inviteLogoPreview}
                      alt="Logo preview"
                      className="h-8 w-8 rounded-md border border-[#F4F5F0]/[0.14] bg-[#151715] object-contain p-0.5"
                    />
                  )}
                  <label className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#F4F5F0]/[0.14] bg-[#151715] px-2.5 py-2 font-sans text-xs font-medium text-[#F4F5F0] transition-colors hover:border-[#AEDD00] hover:text-[#AEDD00]">
                    <ImageIcon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{inviteLogoFile ? 'Selected' : 'Choose'}</span>
                    <input
                      id="new-school-logo-input"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={(e) => setInviteLogoFile(e.target.files?.[0] ?? null)}
                    />
                  </label>
                </div>
              </div>

              <div className="sm:col-span-2 sm:pt-4">
                <button
                  type="submit"
                  disabled={busyKey === 'add-school'}
                  className="ix-btn-primary w-full rounded-lg px-3 py-2 text-xs disabled:opacity-50"
                >
                  {busyKey === 'add-school' ? 'Adding...' : 'Add School'}
                </button>
              </div>
            </form>

            {filteredSchools.length === 0 ? (
              <p className="text-xs text-[#92978F]">No invited schools found.</p>
            ) : (
              <div className="divide-y divide-[#F4F5F0]/[0.08] rounded-xl border border-[#F4F5F0]/[0.09] bg-[#080A08]">
                {filteredSchools.map((sch) => {
                  const isEditing = editingSchoolId === sch.id;
                  return (
                    <div
                      key={sch.id}
                      className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5 text-xs"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3.5">
                        <SchoolLogo
                          logoUrl={displayMediaUrl(sch.logoUrl)}
                          schoolName={sch.schoolName}
                          size="md"
                        />

                        <div className="min-w-0 flex-1">
                          {isEditing ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                value={editingSchoolName}
                                onChange={(e) => setEditingSchoolName(e.target.value)}
                                className="w-60 rounded-lg border border-[#AEDD00]/60 bg-[#151715] px-2.5 py-1.5 text-xs text-[#F4F5F0] focus:outline-none"
                              />
                              <button
                                type="button"
                                disabled={busyKey === `edit-sch-${sch.id}`}
                                onClick={() => void handleSaveEditedSchoolName(sch.id)}
                                className="inline-flex items-center gap-1 rounded-md bg-[#AEDD00] px-2.5 py-1.5 font-sans text-[11px] font-semibold text-[#080A08]"
                              >
                                <Check className="h-3 w-3" />
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingSchoolId(null);
                                  setEditingSchoolName('');
                                }}
                                className="rounded-md border border-[#F4F5F0]/[0.14] px-2.5 py-1.5 text-[11px] text-[#92978F] hover:text-[#F4F5F0]"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <>
                              <div className="flex items-center gap-2">
                                <p className="truncate font-display text-sm font-semibold text-[#F4F5F0]">
                                  {sch.schoolName}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingSchoolId(sch.id);
                                    setEditingSchoolName(sch.schoolName);
                                  }}
                                  className="text-[#92978F] transition-colors hover:text-[#AEDD00]"
                                  title="Rename school"
                                  aria-label={`Rename ${sch.schoolName}`}
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                              <p className="mt-0.5 font-sans text-[11px] text-[#92978F] tabular-nums">
                                Code: <span className="font-semibold text-[#AEDD00]">{sch.invitationCode}</span>
                                {' · '}
                                {sch.logoUrl ? 'Custom logo uploaded' : 'Using initials fallback'}
                              </p>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#F4F5F0]/[0.14] bg-[#151715] px-3 py-1.5 font-sans text-xs font-semibold text-[#F4F5F0] transition-colors hover:border-[#AEDD00] hover:text-[#AEDD00]">
                          <Upload className="h-3.5 w-3.5" />
                          <span>
                            {busyKey === `school-logo-${sch.id}`
                              ? 'Uploading...'
                              : sch.logoUrl
                                ? 'Replace Logo'
                                : 'Upload Logo'}
                          </span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="sr-only"
                            onChange={(e) => {
                              void handleUploadSchoolLogo(sch.id, e.target.files?.[0] ?? null);
                              e.target.value = '';
                            }}
                          />
                        </label>

                        {sch.logoUrl && (
                          <button
                            type="button"
                            disabled={busyKey === `school-logo-del-${sch.id}`}
                            onClick={() => void handleDeleteSchoolLogo(sch.id)}
                            className="rounded-lg border border-[#F4F5F0]/[0.14] bg-[#151715] px-2.5 py-1.5 font-sans text-xs font-medium text-[#92978F] transition-colors hover:border-red-400/50 hover:text-red-300"
                          >
                            Remove Logo
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            void handleToggleSchoolEligibility(sch.id, !sch.isEligible)
                          }
                          className={`rounded-lg border px-3 py-1.5 font-sans text-xs font-semibold transition-colors ${
                            sch.isEligible
                              ? 'border-[#AEDD00]/40 bg-[#AEDD00]/10 text-[#AEDD00]'
                              : 'border-[#F4F5F0]/[0.16] bg-[#151715] text-[#92978F]'
                          }`}
                        >
                          {sch.isEligible ? 'Eligible' : 'Disabled'}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            onConfirm({
                              title: 'Remove Invited School',
                              message: `Remove "${sch.schoolName}" from invited schools?`,
                              confirmLabel: 'Remove School',
                              onConfirm: async () => {
                                await deleteAdminInvitedSchool(sch.id);
                                await loadOverview();
                                onNotify('success', 'School removed.');
                              },
                            })
                          }
                          className="rounded-lg border border-red-500/30 bg-[#151715] px-2.5 py-1.5 font-sans text-xs font-semibold text-red-300 transition-colors hover:border-red-400"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Voter Management: Recorded Votes & Approved Voters */}
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Recorded Votes Searchable Table */}
            <div className="space-y-4 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#F4F5F0]">
                    Verified Vote Ledger ({overview.voteRecords.length})
                  </h2>
                  <p className="mt-0.5 font-sans text-[11px] text-[#92978F]">
                    Masked voter identities with timestamp and selected entry.
                  </p>
                </div>
                <div className="relative w-full sm:w-48">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#92978F]" />
                  <input
                    type="text"
                    value={voterSearch}
                    onChange={(e) => setVoterSearch(e.target.value)}
                    placeholder="Search voter / film..."
                    className="w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] py-1.5 pl-8 pr-3 text-xs text-[#F4F5F0] placeholder:text-[#92978F] focus:border-[#AEDD00] focus:outline-none"
                  />
                </div>
              </div>

              {filteredVoteRecords.length === 0 ? (
                <p className="py-6 text-center font-sans text-xs text-[#92978F]">
                  No matching vote records.
                </p>
              ) : (
                <div className="max-h-72 overflow-y-auto divide-y divide-[#F4F5F0]/[0.08] rounded-xl border border-[#F4F5F0]/[0.09] bg-[#080A08]">
                  {filteredVoteRecords.map((rec) => (
                    <div
                      key={rec.id}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#F4F5F0]">{rec.maskedEmail}</p>
                        <p className="truncate font-sans text-[11px] text-[#92978F]">
                          {rec.schoolName} → <span className="text-[#AEDD00]">{rec.filmTitle}</span>
                        </p>
                      </div>
                      <span className="shrink-0 font-sans text-[11px] text-[#92978F] tabular-nums">
                        {formatSlstTimestamp(rec.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Approved Voter Emails */}
            <div className="space-y-4 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-6">
              <div>
                <h2 className="font-display text-base font-semibold tracking-tight text-[#F4F5F0]">
                  Approved Voter Allowlist ({overview.voters.length})
                </h2>
                <p className="mt-0.5 font-sans text-[11px] text-[#92978F]">
                  Optional allowlist when using Approved Voter List eligibility mode.
                </p>
              </div>

              <form onSubmit={handleAddVoters} className="space-y-3">
                <select
                  value={voterSchoolId}
                  onChange={(e) => setVoterSchoolId(e.target.value)}
                  className="w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-xs text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
                >
                  {overview.schools.length === 0 ? (
                    <option value="">Add an invited school above first</option>
                  ) : (
                    overview.schools.map((sch) => (
                      <option key={sch.id} value={sch.id}>
                        {sch.schoolName}
                      </option>
                    ))
                  )}
                </select>

                <textarea
                  rows={2}
                  value={voterEmailsText}
                  onChange={(e) => setVoterEmailsText(e.target.value)}
                  placeholder={'student1@gmail.com\nstudent2@school.lk'}
                  className="w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 font-sans text-xs text-[#F4F5F0] placeholder:text-[#92978F]/60 focus:border-[#AEDD00] focus:outline-none"
                />

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={busyKey === 'add-voters' || overview.schools.length === 0}
                    className="ix-btn-primary rounded-lg px-4 py-2 text-xs disabled:opacity-50"
                  >
                    Add Approved Voters
                  </button>
                </div>
              </form>

              {overview.voters.length > 0 && (
                <div className="max-h-48 overflow-y-auto divide-y divide-[#F4F5F0]/[0.08] rounded-xl border border-[#F4F5F0]/[0.09] bg-[#080A08]">
                  {overview.voters.map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center justify-between gap-3 px-4 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-sans text-[#F4F5F0]">{v.email}</span>
                        <span className="ml-2 text-[#92978F]">· {v.schoolName}</span>
                        {v.hasVoted && (
                          <span className="ml-2 font-sans text-[11px] font-semibold text-[#AEDD00]">
                            Voted
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void (async () => {
                            await deleteAdminApprovedVoter(v.id);
                            await loadOverview();
                          })()
                        }
                        className="text-red-300 hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* SUBTAB 4: INDEPENDENT RESULTS & AUDIT LOGS                           */}
      {/* ==================================================================== */}
      {subTab === 'results' && (
        <div className="space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-5">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#F4F5F0]">
                Independent Competition Results
              </h2>
              <p className="mt-1 font-sans text-xs text-[#92978F]">
                People&apos;s Choice public votes and Official Judges&apos; scoring (0–100) are
                maintained strictly separately and never combined.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void downloadAdminResultsCsv()}
              className="ix-btn-secondary inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Independent Results (CSV)</span>
            </button>
          </div>

          {/* Public Results Visibility Control Card */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-5">
            <div className="flex items-start gap-3.5">
              <div
                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                  overview.settings.publicResultsVisible
                    ? 'border-[#AEDD00]/40 bg-[#AEDD00]/12 text-[#AEDD00]'
                    : 'border-[#F4F5F0]/15 bg-[#080A08] text-[#92978F]'
                }`}
              >
                {overview.settings.publicResultsVisible ? (
                  <Eye className="h-4 w-4" />
                ) : (
                  <EyeOff className="h-4 w-4" />
                )}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-base font-semibold text-[#F4F5F0]">
                    Public Results Visibility
                  </h3>
                  <span
                    className={`rounded-md border px-2 py-0.5 font-sans text-[10px] font-semibold uppercase tracking-[0.06em] ${
                      overview.settings.publicResultsVisible
                        ? 'border-[#AEDD00]/40 bg-[#AEDD00]/10 text-[#AEDD00]'
                        : 'border-[#F4F5F0]/15 bg-[#080A08] text-[#92978F]'
                    }`}
                  >
                    {overview.settings.publicResultsVisible ? 'Visible to Public' : 'Hidden'}
                  </span>
                </div>
                <p className="mt-1 max-w-2xl font-sans text-xs text-[#92978F]">
                  {overview.settings.publicResultsVisible
                    ? 'Visitors on /vote can view anonymized aggregate standings (titles, schools, counts, percentages). Private voter emails and UIDs are never exposed.'
                    : 'Vote counts and standings are strictly hidden from visitors and withheld from public API responses.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={busyKey === 'toggle-public-results'}
              onClick={() => void handleTogglePublicResultsVisibility()}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 font-sans text-xs font-semibold transition-colors disabled:opacity-50 ${
                overview.settings.publicResultsVisible
                  ? 'border border-[#F4F5F0]/20 bg-[#080A08] text-[#F4F5F0] hover:border-red-400/50 hover:text-red-300'
                  : 'ix-btn-primary'
              }`}
            >
              {overview.settings.publicResultsVisible ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" />
                  <span>
                    {busyKey === 'toggle-public-results'
                      ? 'Updating...'
                      : 'Hide Public Results'}
                  </span>
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  <span>
                    {busyKey === 'toggle-public-results'
                      ? 'Updating...'
                      : 'Publish Results Publicly'}
                  </span>
                </>
              )}
            </button>
          </div>

          {/* 1. PEOPLE'S CHOICE AWARD RESULTS */}
          <div className="space-y-4 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Trophy className="h-5 w-5 text-[#AEDD00]" />
                <div>
                  <h3 className="font-display text-lg font-semibold text-[#F4F5F0]">
                    People&apos;s Choice Award Results
                  </h3>
                  <p className="font-sans text-xs text-[#92978F]">
                    Determined solely by verified public vote totals.
                  </p>
                </div>
              </div>
              <span className="font-display text-sm font-bold text-[#AEDD00] tabular-nums">
                {totalVotes} Verified Votes
              </span>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#F4F5F0]/[0.09] bg-[#080A08]">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#F4F5F0]/[0.09] bg-[#1B1E1B] font-sans text-xs font-semibold text-[#92978F]">
                    <th className="px-4 py-3">Rank</th>
                    <th className="px-4 py-3">School &amp; Film Entry</th>
                    <th className="px-4 py-3">Verified Votes</th>
                    <th className="px-4 py-3">Vote Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F4F5F0]/[0.08]">
                  {peoplesChoiceRanked.map((sub, index) => (
                    <tr key={sub.id} className="transition-colors hover:bg-[#1B1E1B]/70">
                      <td className="px-4 py-3.5 font-display font-bold tabular-nums">
                        <span className={index === 0 && sub.voteCount > 0 ? 'text-[#AEDD00]' : 'text-[#F4F5F0]'}>
                          #{index + 1}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <SchoolLogo
                            logoUrl={displayMediaUrl(sub.schoolLogoUrl)}
                            schoolName={sub.schoolName}
                            size="sm"
                          />
                          <div>
                            <p className="font-display text-sm font-semibold text-[#F4F5F0]">
                              {sub.title}
                              {index === 0 && sub.voteCount > 0 && (
                                <span className="ml-2 rounded-md bg-[#AEDD00]/15 px-2 py-0.5 font-sans text-[10px] font-semibold text-[#AEDD00]">
                                  Leading
                                </span>
                              )}
                            </p>
                            <p className="font-sans text-xs text-[#92978F]">
                              {sub.schoolName} {!sub.enabled && '· Disabled'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 font-display text-sm font-bold text-[#F4F5F0] tabular-nums">
                        {sub.voteCount}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="h-2 w-28 overflow-hidden rounded-full bg-[#151715]">
                            <div
                              className="h-full rounded-full bg-[#AEDD00]"
                              style={{ width: `${sub.votePercentage}%` }}
                            />
                          </div>
                          <span className="font-sans font-semibold text-[#AEDD00] tabular-nums">
                            {sub.votePercentage.toFixed(2)}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 2. OFFICIAL SHORT FILM COMPETITION RESULTS (INDEPENDENT JUDGES' DECISIONS) */}
          <div className="space-y-4 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-6">
            <div className="flex items-center gap-2.5">
              <Award className="h-5 w-5 text-[#AEDD00]" />
              <div>
                <h3 className="font-display text-lg font-semibold text-[#F4F5F0]">
                  Official Short Film Competition Results (Judges&apos; Decisions)
                </h3>
                <p className="font-sans text-xs text-[#92978F]">
                  Independent jury evaluation scored out of 100. Public vote counts do not affect
                  official competition standings.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#F4F5F0]/[0.09] bg-[#080A08]">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#F4F5F0]/[0.09] bg-[#1B1E1B] font-sans text-xs font-semibold text-[#92978F]">
                    <th className="px-4 py-3">Jury Rank</th>
                    <th className="px-4 py-3">School &amp; Film Entry</th>
                    <th className="px-4 py-3">Official Judges&apos; Score (/100)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F4F5F0]/[0.08]">
                  {judgesRanked.map((sub, index) => (
                    <tr key={sub.id} className="transition-colors hover:bg-[#1B1E1B]/70">
                      <td className="px-4 py-3.5 font-display font-bold tabular-nums">
                        <span className={index === 0 && sub.judgesScore > 0 ? 'text-[#AEDD00]' : 'text-[#F4F5F0]'}>
                          #{index + 1}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <SchoolLogo
                            logoUrl={displayMediaUrl(sub.schoolLogoUrl)}
                            schoolName={sub.schoolName}
                            size="sm"
                          />
                          <div>
                            <p className="font-display text-sm font-semibold text-[#F4F5F0]">
                              {sub.title}
                            </p>
                            <p className="font-sans text-xs text-[#92978F]">
                              {sub.schoolName} {!sub.enabled && '· Disabled'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step={0.5}
                            value={judgeDrafts[sub.id] ?? '0'}
                            onChange={(e) =>
                              setJudgeDrafts((prev) => ({
                                ...prev,
                                [sub.id]: e.target.value,
                              }))
                            }
                            className="w-24 rounded-lg border border-[#F4F5F0]/[0.14] bg-[#151715] px-2.5 py-1.5 font-sans text-xs text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none tabular-nums"
                          />
                          <button
                            type="button"
                            disabled={busyKey === `judge-${sub.id}`}
                            onClick={() => void handleSaveJudgeScore(sub.id)}
                            className="ix-btn-primary rounded-lg px-3 py-1.5 text-[11px]"
                          >
                            Save Score
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 3. ADMINISTRATIVE AUDIT LOGS */}
          <div className="space-y-4 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-6">
            <div className="flex items-center gap-2.5">
              <Shield className="h-5 w-5 text-[#AEDD00]" />
              <div>
                <h3 className="font-display text-lg font-semibold text-[#F4F5F0]">
                  Voting Administration Audit Log
                </h3>
                <p className="font-sans text-xs text-[#92978F]">
                  Timestamped trail of settings, submission, school logo, and score updates.
                </p>
              </div>
            </div>

            {overview.auditLogs.length === 0 ? (
              <p className="font-sans text-xs text-[#92978F]">
                No administrative audit events recorded yet.
              </p>
            ) : (
              <div className="max-h-80 overflow-y-auto rounded-xl border border-[#F4F5F0]/[0.09] bg-[#080A08]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#F4F5F0]/[0.09] bg-[#1B1E1B] font-sans text-xs font-semibold text-[#92978F]">
                      <th className="px-4 py-3">Action</th>
                      <th className="px-4 py-3">Administrator</th>
                      <th className="px-4 py-3">Details</th>
                      <th className="px-4 py-3">Time (SLST)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F4F5F0]/[0.08]">
                    {overview.auditLogs.map((log) => (
                      <tr key={log.id} className="transition-colors hover:bg-[#1B1E1B]/70">
                        <td className="px-4 py-2.5 font-semibold text-[#F4F5F0]">{log.action}</td>
                        <td className="px-4 py-2.5 font-sans text-[#92978F]">{log.actorEmail}</td>
                        <td className="px-4 py-2.5 font-sans text-[#D1D4CC]">{log.details || '—'}</td>
                        <td className="px-4 py-2.5 font-sans text-[#92978F] tabular-nums whitespace-nowrap">
                          {formatSlstTimestamp(log.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      <ResetAllVotesModal
        open={resetModalOpen}
        totalVotesCount={totalVotes}
        filmsCount={overview.submissions.length}
        schoolsCount={overview.schools.length}
        onClose={() => setResetModalOpen(false)}
        onResetSuccess={handleVoteResetSuccess}
      />
    </div>
  );
}
