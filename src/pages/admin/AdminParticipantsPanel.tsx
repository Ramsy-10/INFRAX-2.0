import {
  AlertCircle,
  Archive,
  Building2,
  CheckCircle2,
  ClipboardList,
  Download,
  ExternalLink,
  Mail,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { PaginationBar } from '../../components/admin/PaginationBar';
import { useSiteData } from '../../context/SiteDataContext';
import {
  downloadAdminSubmissionFile,
  fetchAdminParticipantOverview,
  type AdminParticipantOverviewPayload,
} from '../../lib/participantApi';
import {
  deleteRegistrationByAdmin,
  deleteRegistrationsBatchByAdmin,
  fetchAllRegistrationsForAdmin,
  resequenceRegistrationCodesAdmin,
  resetAllRegistrationsAndCountersAdmin,
  retryRegistrationEmailByAdmin,
  updateRegistrationStatusByAdmin,
  type AdminRegistrationWithEmail,
} from '../../lib/registrationApi';
import type {
  PortalRegistrationRecord,
  PortalRegistrationStatus,
} from '../../types/infrax';
import { AdminSchoolDirectoryPanel } from './AdminSchoolDirectoryPanel';
import { SchoolLogo } from '../../components/common/SchoolLogo';

function formatTimestamp(raw: unknown): string {
  if (!raw) return '—';
  if (typeof raw === 'string') {
    const d = new Date(raw);
    if (!Number.isNaN(d.getTime())) {
      return new Intl.DateTimeFormat('en-US', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Asia/Colombo',
      }).format(d);
    }
    return raw;
  }
  if (
    typeof raw === 'object' &&
    raw !== null &&
    'toDate' in raw &&
    typeof (raw as { toDate: () => Date }).toDate === 'function'
  ) {
    const d = (raw as { toDate: () => Date }).toDate();
    return new Intl.DateTimeFormat('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Colombo',
    }).format(d);
  }
  return '—';
}

export function AdminParticipantsPanel() {
  const { competitions } = useSiteData();

  const [subView, setSubView] = useState<'registrations' | 'schools' | 'legacy'>(
    'registrations'
  );

  // Firestore registrations state
  const [items, setItems] = useState<AdminRegistrationWithEmail[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Filters & Pagination
  const [search, setSearch] = useState('');
  const [competitionFilter, setCompetitionFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  // Detail & Verification Modal
  const [selectedItem, setSelectedItem] =
    useState<AdminRegistrationWithEmail | null>(null);
  const [modalStatus, setModalStatus] = useState<PortalRegistrationStatus>(
    'Pending Verification'
  );
  const [modalNotes, setModalNotes] = useState('');
  const [releaseLocks, setReleaseLocks] = useState(false);

  // Row selection & Delete confirmation modal state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const selectAllPageRef = useRef<HTMLInputElement | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<
    | { mode: 'single'; registration: PortalRegistrationRecord }
    | { mode: 'bulk'; registrations: PortalRegistrationRecord[] }
    | null
  >(null);
  const [deleteDialogError, setDeleteDialogError] = useState<string | null>(
    null
  );
  const [resetAllOpen, setResetAllOpen] = useState(false);
  const [resetAllText, setResetAllText] = useState('');
  const [resetAllError, setResetAllError] = useState<string | null>(null);

  // Legacy SQLite Read-Only View
  const [legacyOverview, setLegacyOverview] =
    useState<AdminParticipantOverviewPayload | null>(null);
  const [legacyLoading, setLegacyLoading] = useState(false);
  const [legacyPage, setLegacyPage] = useState(1);

  const loadRegistrations = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAllRegistrationsForAdmin();
      setItems(data);
      const validIdSet = new Set(data.map((d) => d.registration.id));
      setSelectedIds((prev) => {
        if (prev.size === 0) return prev;
        const next = new Set<string>();
        prev.forEach((id) => {
          if (validIdSet.has(id)) next.add(id);
        });
        return next;
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to load registrations from MySQL.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRegistrations();
  }, [loadRegistrations]);

  const loadLegacyReadOnly = useCallback(async () => {
    setLegacyLoading(true);
    try {
      const data = await fetchAdminParticipantOverview({});
      setLegacyOverview(data);
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to load legacy SQLite records.',
      });
    } finally {
      setLegacyLoading(false);
    }
  }, []);

  useEffect(() => {
    if (subView === 'legacy' && !legacyOverview && !legacyLoading) {
      void loadLegacyReadOnly();
    }
  }, [subView, legacyOverview, legacyLoading, loadLegacyReadOnly]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter(({ registration: r }) => {
      if (competitionFilter && r.competitionId !== competitionFilter) {
        return false;
      }
      if (categoryFilter && r.registrationCategory !== categoryFilter) {
        return false;
      }
      if (statusFilter && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.registrationCode.toLowerCase().includes(q) ||
        r.participantName.toLowerCase().includes(q) ||
        r.participantEmail.toLowerCase().includes(q) ||
        r.schoolName.toLowerCase().includes(q) ||
        r.teamName.toLowerCase().includes(q) ||
        r.competitionTitle.toLowerCase().includes(q)
      );
    });
  }, [items, search, competitionFilter, categoryFilter, statusFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, competitionFilter, categoryFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const pagedItems = useMemo(() => {
    const safePage = Math.min(Math.max(1, currentPage), totalPages);
    const start = (safePage - 1) * pageSize;
    return filteredItems.slice(start, start + pageSize);
  }, [filteredItems, currentPage, pageSize, totalPages]);

  const currentPageIds = useMemo(
    () => pagedItems.map((entry) => entry.registration.id),
    [pagedItems]
  );

  const allCurrentPageSelected =
    currentPageIds.length > 0 &&
    currentPageIds.every((id) => selectedIds.has(id));

  const someCurrentPageSelected =
    currentPageIds.some((id) => selectedIds.has(id)) &&
    !allCurrentPageSelected;

  useEffect(() => {
    if (selectAllPageRef.current) {
      selectAllPageRef.current.indeterminate = someCurrentPageSelected;
    }
  }, [someCurrentPageSelected]);

  const selectedRegistrations = useMemo(() => {
    if (selectedIds.size === 0) return [];
    return items
      .filter((entry) => selectedIds.has(entry.registration.id))
      .map((entry) => entry.registration);
  }, [items, selectedIds]);

  const stats = useMemo(() => {
    const total = items.length;
    const pending = items.filter(
      (i) => i.registration.status === 'Pending Verification'
    ).length;
    const verified = items.filter(
      (i) => i.registration.status === 'Verified'
    ).length;
    const emailAttention = items.filter(
      (i) =>
        i.emailStatus &&
        (i.emailStatus.status === 'Failed' ||
          i.emailStatus.status === 'Not Configured')
    ).length;
    return { total, pending, verified, emailAttention };
  }, [items]);

  const openDetailModal = (entry: AdminRegistrationWithEmail) => {
    setSelectedItem(entry);
    setModalStatus(entry.registration.status);
    setModalNotes(entry.registration.reviewNotes ?? '');
    setReleaseLocks(false);
  };

  const handleSaveVerification = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedItem) return;
    setBusyKey('save-verify');
    setBanner(null);

    try {
      await updateRegistrationStatusByAdmin({
        registration: selectedItem.registration,
        nextStatus: modalStatus,
        reviewNotes: modalNotes,
        releaseLocksOnCancelOrReject: releaseLocks,
      });
      await loadRegistrations();
      setSelectedItem(null);
      setBanner({
        type: 'success',
        text: `Updated ${selectedItem.registration.registrationCode} to ${modalStatus}.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to update registration verification.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleRetryEmail = async (entry: AdminRegistrationWithEmail) => {
    setBusyKey(`retry-email-${entry.registration.id}`);
    setBanner(null);
    try {
      const updatedStatus = await retryRegistrationEmailByAdmin(
        entry.registration
      );
      await loadRegistrations();
      if (selectedItem?.registration.id === entry.registration.id) {
        setSelectedItem((prev) =>
          prev ? { ...prev, emailStatus: updatedStatus } : null
        );
      }
      setBanner({
        type: updatedStatus.status === 'Sent' ? 'success' : 'error',
        text:
          updatedStatus.status === 'Sent'
            ? `Confirmation email sent to ${entry.registration.participantEmail}.`
            : `Email attempt status: ${updatedStatus.status}${
                updatedStatus.errorSummary
                  ? ` — ${updatedStatus.errorSummary}`
                  : ''
              }`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'Unable to retry email delivery.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const toggleSelectRegistration = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleSelectCurrentPage = () => {
    if (currentPageIds.length === 0) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allCurrentPageSelected) {
        currentPageIds.forEach((id) => next.delete(id));
      } else {
        currentPageIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const openSingleDeleteDialog = (registration: PortalRegistrationRecord) => {
    setDeleteDialogError(null);
    setDeleteConfirm({ mode: 'single', registration });
  };

  const openBulkDeleteDialog = () => {
    if (selectedRegistrations.length === 0) return;
    setDeleteDialogError(null);
    setDeleteConfirm({ mode: 'bulk', registrations: selectedRegistrations });
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirm) return;
    setBusyKey('delete-confirm');
    setDeleteDialogError(null);
    setBanner(null);

    try {
      if (deleteConfirm.mode === 'single') {
        const target = deleteConfirm.registration;
        await deleteRegistrationByAdmin(target);
        setSelectedIds((prev) => {
          if (!prev.has(target.id)) return prev;
          const next = new Set(prev);
          next.delete(target.id);
          return next;
        });
        if (selectedItem?.registration.id === target.id) {
          setSelectedItem(null);
        }
        setDeleteConfirm(null);
        await loadRegistrations();
        setBanner({
          type: 'success',
          text: `Permanently deleted registration ${target.registrationCode} (${target.teamName || target.participantName}).`,
        });
      } else {
        const targets = deleteConfirm.registrations;
        const { deletedCount, deletedIds } =
          await deleteRegistrationsBatchByAdmin(targets);
        const deletedSet = new Set(deletedIds);
        setSelectedIds((prev) => {
          const next = new Set(prev);
          deletedSet.forEach((id) => next.delete(id));
          return next;
        });
        if (selectedItem && deletedSet.has(selectedItem.registration.id)) {
          setSelectedItem(null);
        }
        setDeleteConfirm(null);
        await loadRegistrations();
        setBanner({
          type: 'success',
          text: `Permanently deleted ${deletedCount} selected ${deletedCount === 1 ? 'registration' : 'registrations'}.`,
        });
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to delete registration(s). Check your administrator permissions and try again.';
      setDeleteDialogError(msg);
      setBanner({ type: 'error', text: msg });
    } finally {
      setBusyKey(null);
    }
  };

  const handleResequenceRegistrationIds = async () => {
    setBusyKey('resequence-regs');
    setBanner(null);
    try {
      const summary = await resequenceRegistrationCodesAdmin();
      await loadRegistrations();
      setBanner({
        type: 'success',
        text:
          summary.totalRegistrations === 0
            ? 'All competition registration ID counters have been reset to start from 1.'
            : `Re-sequenced ${summary.updatedRegistrations} of ${summary.totalRegistrations} registration ID(s) chronologically and synced all competition counters.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to re-sequence registration IDs.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmResetAllRegistrations = async (e: FormEvent) => {
    e.preventDefault();
    if (resetAllText.trim().toUpperCase() !== 'RESET') return;
    setBusyKey('reset-all-regs');
    setResetAllError(null);
    setBanner(null);
    try {
      const summary = await resetAllRegistrationsAndCountersAdmin();
      setSelectedIds(new Set());
      setSelectedItem(null);
      setResetAllOpen(false);
      setResetAllText('');
      await loadRegistrations();
      setBanner({
        type: 'success',
        text: `Reset complete: removed ${summary.deletedRegistrations} registration(s), ${summary.deletedLocks} lock(s), and ${summary.deletedCounters} competition counter(s). IDs now start from 1.`,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to reset registrations and counters.';
      setResetAllError(msg);
      setBanner({ type: 'error', text: msg });
    } finally {
      setBusyKey(null);
    }
  };

  const legacyRegs = legacyOverview?.registrations ?? [];
  const legacyPageSize = 15;
  const pagedLegacy = legacyRegs.slice(
    (legacyPage - 1) * legacyPageSize,
    legacyPage * legacyPageSize
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#F4F5F0]/[0.09] pb-5">
        <div>
          <p className="ix-kicker">MySQL Registration Operations</p>
          <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-[#F4F5F0]">
            Participants &amp; School Directory
          </h1>
        </div>

        {subView === 'registrations' && (
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadRegistrations()}
            className="ix-btn-secondary inline-flex min-h-[40px] items-center gap-2 px-4 py-2 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        )}
      </div>

      {banner && (
        <div
          role={banner.type === 'error' ? 'alert' : 'status'}
          className={`flex items-start justify-between gap-3 rounded-xl border p-4 text-xs ${
            banner.type === 'error'
              ? 'border-red-500/40 bg-red-950/30 text-red-200'
              : 'border-[#AEDD00]/45 bg-[#151715] text-[#AEDD00]'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {banner.type === 'error' ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#AEDD00]" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="opacity-70 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSubView('registrations')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 font-sans text-xs font-semibold transition-colors ${
            subView === 'registrations'
              ? 'bg-[#AEDD00] text-[#080A08]'
              : 'border border-[#F4F5F0]/[0.14] bg-[#151715] text-[#92978F] hover:text-[#F4F5F0]'
          }`}
        >
          <ClipboardList className="h-3.5 w-3.5" />
          <span>Registrations ({stats.total})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubView('schools')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 font-sans text-xs font-semibold transition-colors ${
            subView === 'schools'
              ? 'bg-[#AEDD00] text-[#080A08]'
              : 'border border-[#F4F5F0]/[0.14] bg-[#151715] text-[#92978F] hover:text-[#F4F5F0]'
          }`}
        >
          <Building2 className="h-3.5 w-3.5" />
          <span>School Directory</span>
        </button>

        <button
          type="button"
          onClick={() => setSubView('legacy')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 font-sans text-xs font-semibold transition-colors ${
            subView === 'legacy'
              ? 'bg-[#AEDD00] text-[#080A08]'
              : 'border border-[#F4F5F0]/[0.14] bg-[#151715] text-[#92978F] hover:text-[#F4F5F0]'
          }`}
        >
          <Archive className="h-3.5 w-3.5" />
          <span>Submissions &amp; Legacy Archive</span>
        </button>
      </div>

      {/* VIEW 1: FIRESTORE REGISTRATIONS */}
      {subView === 'registrations' && (
        <div className="space-y-5">
          {/* Metrics */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-4">
              <span className="font-sans text-xs font-medium text-[#92978F]">
                Total Registrations
              </span>
              <p className="mt-1 font-display text-2xl font-bold text-[#F4F5F0] tabular-nums">
                {stats.total}
              </p>
            </div>
            <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-4">
              <span className="font-sans text-xs font-medium text-[#92978F]">
                Pending Verification
              </span>
              <p className="mt-1 font-display text-2xl font-bold text-amber-300 tabular-nums">
                {stats.pending}
              </p>
            </div>
            <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-4">
              <span className="font-sans text-xs font-medium text-[#92978F]">
                Verified Entries
              </span>
              <p className="mt-1 font-display text-2xl font-bold text-[#AEDD00] tabular-nums">
                {stats.verified}
              </p>
            </div>
            <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-4">
              <span className="font-sans text-xs font-medium text-[#92978F]">
                Email Retry Queue
              </span>
              <p className="mt-1 font-display text-2xl font-bold text-[#F4F5F0] tabular-nums">
                {stats.emailAttention}
              </p>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-4 sm:grid-cols-12">
            <div className="relative sm:col-span-4">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#92978F]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ID (e.g. PD 1), name, school, email..."
                className="min-h-[40px] w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] py-2 pr-3 pl-9 text-xs text-[#F4F5F0] placeholder:text-[#92978F]/60 focus:border-[#AEDD00] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-3">
              <select
                value={competitionFilter}
                onChange={(e) => setCompetitionFilter(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-xs text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
              >
                <option value="">All Competitions</option>
                {competitions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.index} · {c.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-xs text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
              >
                <option value="">All Categories</option>
                <option value="Intra-School">Intra-School</option>
                <option value="Inter-School">Inter-School</option>
              </select>
            </div>

            <div className="sm:col-span-3">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-xs text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
              >
                <option value="">All Verification Statuses</option>
                <option value="Pending Verification">Pending Verification</option>
                <option value="Verified">Verified</option>
                <option value="Rejected">Rejected</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
          </div>

          {/* Selection & Bulk Action Toolbar */}
          {(pagedItems.length > 0 || selectedIds.size > 0) && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] px-4 py-3">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="inline-flex cursor-pointer items-center gap-2.5 text-[#F4F5F0] select-none">
                  <input
                    ref={selectAllPageRef}
                    type="checkbox"
                    checked={allCurrentPageSelected}
                    disabled={pagedItems.length === 0 || loading}
                    onChange={toggleSelectCurrentPage}
                    className="h-4 w-4 accent-[#AEDD00]"
                  />
                  <span className="font-medium">
                    Select all on this page ({pagedItems.length})
                  </span>
                </label>

                <span className="text-[#F4F5F0]/20" aria-hidden="true">
                  |
                </span>

                <span className="font-medium text-[#92978F] tabular-nums">
                  <strong
                    className={
                      selectedIds.size > 0 ? 'text-[#AEDD00]' : 'text-[#F4F5F0]'
                    }
                  >
                    {selectedIds.size}
                  </strong>{' '}
                  {selectedIds.size === 1 ? 'registration' : 'registrations'}{' '}
                  selected
                </span>

                {selectedIds.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set())}
                    className="font-sans text-xs font-medium text-[#92978F] hover:text-[#F4F5F0] hover:underline"
                  >
                    Clear selection
                  </button>
                )}
              </div>

              <button
                type="button"
                disabled={selectedIds.size === 0 || busyKey !== null}
                onClick={openBulkDeleteDialog}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-red-500/45 bg-red-950/35 px-3.5 py-1.5 font-sans text-xs font-semibold text-red-200 transition-colors hover:border-red-400 hover:bg-red-950/60 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>
                  Delete Selected
                  {selectedIds.size > 0 ? ` (${selectedIds.size})` : ''}
                </span>
              </button>
            </div>
          )}

          {/* Paginated List */}
          {loading && items.length === 0 ? (
            <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-8 text-center text-sm text-[#92978F]">
              Loading registrations...
            </div>
          ) : pagedItems.length === 0 ? (
            <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-8 text-center text-sm text-[#92978F]">
              No matching registrations found yet.
            </div>
          ) : (
            <div className="space-y-3">
              {pagedItems.map((entry) => {
                const { registration: r, emailStatus } = entry;
                const emailNeedsRetry =
                  emailStatus &&
                  (emailStatus.status === 'Failed' ||
                    emailStatus.status === 'Not Configured');
                const isSelected = selectedIds.has(r.id);

                return (
                  <div
                    key={r.id}
                    className={`rounded-xl border p-5 transition-colors ${
                      isSelected
                        ? 'border-[#AEDD00]/60 bg-[#1B1E1B]'
                        : 'border-[#F4F5F0]/[0.09] bg-[#151715] hover:border-[#F4F5F0]/[0.16]'
                    }`}
                  >
                    <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                      <div className="flex items-start gap-3.5">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectRegistration(r.id)}
                          aria-label={`Select registration ${r.registrationCode}`}
                          className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-[#AEDD00]"
                        />

                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2.5 text-xs">
                            <span className="font-display font-bold text-[#AEDD00] tabular-nums">
                              {r.registrationCode}
                            </span>
                            <span className="text-[#F4F5F0]/25">·</span>
                            <span className="font-semibold text-[#F4F5F0]">
                              {r.competitionTitle}
                            </span>
                            <span className="text-[#92978F]">
                              ({r.registrationCategory} · {r.participationType})
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#F4F5F0]">
                            <span>{r.participantName}</span>
                            <span className="text-xs font-normal text-[#92978F]">· Grade {r.participantGrade}</span>
                            <span className="inline-flex items-center gap-1.5 text-xs font-normal text-[#D1D4CC]">
                              <span>·</span>
                              <SchoolLogo schoolName={r.schoolName} size="xs" />
                              <span>{r.schoolName}</span>
                            </span>
                          </div>

                          <p className="text-xs text-[#92978F]">
                            {r.participantEmail} · {r.participantPhone}
                            {r.teamName
                              ? ` · Team: ${r.teamName} (${r.teamMembers.length} members)`
                              : ''}
                          </p>

                          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#D1D4CC]">
                            <span>
                              Status:{' '}
                              <strong
                                className={
                                  r.status === 'Verified'
                                    ? 'text-[#AEDD00]'
                                    : r.status === 'Rejected' ||
                                        r.status === 'Cancelled'
                                      ? 'text-red-400'
                                      : 'text-amber-300'
                                }
                              >
                                {r.status}
                              </strong>
                            </span>

                            <span>
                              Confirmation Email:{' '}
                              <strong
                                className={
                                  emailStatus?.status === 'Sent'
                                    ? 'text-[#AEDD00]'
                                    : emailNeedsRetry
                                      ? 'text-amber-300'
                                      : 'text-[#92978F]'
                                }
                              >
                                {emailStatus?.status ?? 'Pending'}
                              </strong>
                            </span>

                            <span className="text-[#92978F]">
                              Submitted: {formatTimestamp(r.createdAt)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2 pl-7 lg:pl-0">
                        {emailNeedsRetry && (
                          <button
                            type="button"
                            disabled={busyKey === `retry-email-${r.id}`}
                            onClick={() => void handleRetryEmail(entry)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-[#080A08] px-3 py-2 font-sans text-xs font-semibold text-amber-200 transition-colors hover:border-[#AEDD00] hover:text-[#AEDD00] disabled:opacity-50"
                          >
                            <Send className="h-3.5 w-3.5" />
                            <span>
                              {busyKey === `retry-email-${r.id}`
                                ? 'Sending...'
                                : 'Retry Email'}
                            </span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => openDetailModal(entry)}
                          className="ix-btn-secondary px-4 py-2 text-xs"
                        >
                          <ShieldCheck className="h-3.5 w-3.5 text-[#AEDD00]" />
                          <span>Inspect / Verify</span>
                        </button>

                        <button
                          type="button"
                          disabled={busyKey !== null}
                          onClick={() => openSingleDeleteDialog(r)}
                          aria-label={`Delete registration ${r.registrationCode}`}
                          title="Delete registration"
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-red-500/35 bg-[#080A08] px-3 py-2 font-sans text-xs font-semibold text-red-300 transition-colors hover:border-red-400 hover:bg-red-950/40 hover:text-red-200 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <PaginationBar
            totalItems={filteredItems.length}
            currentPage={currentPage}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
            pageSizeOptions={[15, 25, 50]}
            itemLabel="registrations"
          />

          {/* Registration ID & Testing Maintenance */}
          <div className="rounded-xl border border-red-500/35 bg-[#151715] p-6">
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-red-500/35 bg-red-950/40 text-red-400">
                  <ShieldAlert className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-red-400">
                    Registration IDs &amp; Testing Maintenance
                  </p>
                  <h2 className="mt-0.5 font-display text-base font-semibold text-[#F4F5F0]">
                    Reset Dummy Registrations or Re-sequence IDs
                  </h2>
                  <p className="mt-1 max-w-2xl font-sans text-xs leading-relaxed text-[#92978F]">
                    Re-sequence remaining competition IDs (GD 1, PD 1, SF 1...) chronologically to
                    remove numbering gaps, or reset all dummy registrations, uniqueness locks, and
                    counters so every competition starts cleanly from 1.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={() => void handleResequenceRegistrationIds()}
                  className="ix-btn-secondary px-4 py-2 text-xs disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5 text-[#AEDD00]" />
                  <span>
                    {busyKey === 'resequence-regs' ? 'Re-sequencing...' : 'Re-sequence IDs'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={() => {
                    setResetAllText('');
                    setResetAllError(null);
                    setResetAllOpen(true);
                  }}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-red-500/50 bg-red-950/50 px-4 py-2.5 font-sans text-xs font-bold tracking-wide text-red-200 transition-colors hover:border-red-400 hover:bg-red-600 hover:text-white disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset All Registrations &amp; IDs</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: SCHOOL DIRECTORY */}
      {subView === 'schools' && <AdminSchoolDirectoryPanel />}

      {/* VIEW 3: LEGACY SQLITE READ-ONLY ARCHIVE */}
      {subView === 'legacy' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-5">
            <h2 className="font-display text-lg font-semibold text-[#F4F5F0]">
              Competition Submissions &amp; Archived Participant Records
            </h2>
            <p className="mt-1 text-xs text-[#92978F]">
              Inspect competition deliverables and linked participant records stored in MySQL.
            </p>
          </div>

          {legacyLoading ? (
            <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-8 text-center text-xs text-[#92978F]">
              Loading legacy SQLite records...
            </div>
          ) : legacyRegs.length === 0 ? (
            <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-8 text-center text-xs text-[#92978F]">
              No legacy SQLite participant records found.
            </div>
          ) : (
            <div className="space-y-3">
              {pagedLegacy.map((reg) => (
                <div
                  key={reg.id}
                  className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-4 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-display font-bold text-[#AEDD00]">
                        {reg.registrationCode}
                      </span>{' '}
                      <span className="font-semibold text-[#F4F5F0]">
                        · {reg.participant.fullName}
                      </span>{' '}
                      <span className="text-[#92978F]">
                        ({reg.competitionTitle} · {reg.participant.school})
                      </span>
                    </div>
                    <span className="text-[#92978F]">Status: {reg.status}</span>
                  </div>

                  {reg.submission && (
                    <div className="mt-2 flex flex-wrap items-center gap-3 border-t border-[#F4F5F0]/[0.09] pt-2 text-[#92978F]">
                      <span>Submission: {reg.submission.status}</span>
                      {reg.submission.fileName && (
                        <button
                          type="button"
                          onClick={() =>
                            void downloadAdminSubmissionFile(
                              reg.submission!.id,
                              reg.submission!.fileName || 'submission'
                            )
                          }
                          className="inline-flex items-center gap-1 text-[#AEDD00] hover:underline"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>{reg.submission.fileName}</span>
                        </button>
                      )}
                      {reg.submission.linkUrl && (
                        <a
                          href={reg.submission.linkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#AEDD00] hover:underline"
                        >
                          <span>Submitted URL</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              ))}

              <PaginationBar
                totalItems={legacyRegs.length}
                currentPage={legacyPage}
                pageSize={legacyPageSize}
                onPageChange={setLegacyPage}
                itemLabel="legacy records"
              />
            </div>
          )}
        </div>
      )}

      {/* DETAIL & VERIFICATION MODAL */}
      {selectedItem && (
        <div
          role="dialog"
          aria-modal="true"
          className="ix-overlay fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4"
        >
          <div className="my-8 w-full max-w-2xl rounded-xl border border-[#F4F5F0]/[0.14] bg-[#151715] p-6">
            <div className="flex items-start justify-between gap-4 border-b border-[#F4F5F0]/[0.09] pb-4">
              <div>
                <p className="font-display text-xs font-bold text-[#AEDD00] tabular-nums">
                  {selectedItem.registration.registrationCode} ·{' '}
                  {selectedItem.registration.competitionTitle}
                </p>
                <h2 className="mt-1 font-display text-xl font-bold text-[#F4F5F0]">
                  {selectedItem.registration.participantName}
                </h2>
                <p className="mt-0.5 text-xs text-[#92978F]">
                  {selectedItem.registration.schoolName} ·{' '}
                  {selectedItem.registration.registrationCategory} ·{' '}
                  {selectedItem.registration.participationType}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="text-[#92978F] hover:text-[#F4F5F0]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-5 text-xs">
              <div className="grid grid-cols-1 gap-3 rounded-lg border border-[#F4F5F0]/[0.09] bg-[#080A08] p-4 sm:grid-cols-3">
                <div>
                  <span className="text-[#92978F]">Email</span>
                  <p className="mt-0.5 font-medium break-all text-[#F4F5F0]">
                    {selectedItem.registration.participantEmail}
                  </p>
                </div>
                <div>
                  <span className="text-[#92978F]">Phone</span>
                  <p className="mt-0.5 font-medium text-[#F4F5F0] tabular-nums">
                    {selectedItem.registration.participantPhone}
                  </p>
                </div>
                <div>
                  <span className="text-[#92978F]">Grade</span>
                  <p className="mt-0.5 font-medium text-[#F4F5F0]">
                    Grade {selectedItem.registration.participantGrade}
                  </p>
                </div>
              </div>

              {selectedItem.registration.participationType === 'Team' && (
                <div className="space-y-2 rounded-lg border border-[#F4F5F0]/[0.09] bg-[#080A08] p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#AEDD00]">
                      Team: {selectedItem.registration.teamName}
                    </span>
                    <span className="text-[#92978F]">
                      {selectedItem.registration.teamMembers.length} Members
                    </span>
                  </div>

                  <ul className="divide-y divide-[#F4F5F0]/[0.08]">
                    {selectedItem.registration.teamMembers.map((m, idx) => (
                      <li key={idx} className="py-2">
                        <span className="font-medium text-[#F4F5F0]">
                          {idx + 1}. {m.name}
                        </span>{' '}
                        <span className="text-[#92978F]">(Grade {m.grade})</span>
                        {m.roles.length > 0 && (
                          <p className="mt-0.5 text-[11px] text-[#AEDD00]">
                            Roles: {m.roles.join(', ')}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>

                  {selectedItem.registration.teacherInCharge?.name && (
                    <div className="border-t border-[#F4F5F0]/[0.09] pt-2.5 text-[#92978F]">
                      Teacher-in-Charge:{' '}
                      <strong className="text-[#F4F5F0]">
                        {selectedItem.registration.teacherInCharge.name}
                      </strong>{' '}
                      · {selectedItem.registration.teacherInCharge.phone}
                      {selectedItem.registration.teacherInCharge.email
                        ? ` · ${selectedItem.registration.teacherInCharge.email}`
                        : ''}
                    </div>
                  )}
                </div>
              )}

              {/* Email Delivery Status */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#F4F5F0]/[0.09] bg-[#080A08] p-4">
                <div className="flex items-start gap-2.5">
                  <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#AEDD00]" />
                  <div>
                    <p className="font-semibold text-[#F4F5F0]">
                      Confirmation Email Status:{' '}
                      <span
                        className={
                          selectedItem.emailStatus?.status === 'Sent'
                            ? 'text-[#AEDD00]'
                            : 'text-amber-300'
                        }
                      >
                        {selectedItem.emailStatus?.status ?? 'Pending'}
                      </span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#92978F]">
                      Attempts: {selectedItem.emailStatus?.attempts ?? 0} ·
                      Provider: {selectedItem.emailStatus?.provider ?? 'none'}
                      {selectedItem.emailStatus?.errorSummary
                        ? ` · ${selectedItem.emailStatus.errorSummary}`
                        : ''}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={
                    busyKey === `retry-email-${selectedItem.registration.id}`
                  }
                  onClick={() => void handleRetryEmail(selectedItem)}
                  className="ix-btn-secondary px-3.5 py-2 text-xs"
                >
                  <Send className="h-3.5 w-3.5 text-[#AEDD00]" />
                  <span>
                    {busyKey === `retry-email-${selectedItem.registration.id}`
                      ? 'Sending...'
                      : 'Send / Retry Email'}
                  </span>
                </button>
              </div>

              {/* Verification Form */}
              <form onSubmit={handleSaveVerification} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block font-sans text-xs font-medium text-[#92978F]">
                      Verification Status
                    </label>
                    <select
                      value={modalStatus}
                      onChange={(e) =>
                        setModalStatus(
                          e.target.value as PortalRegistrationStatus
                        )
                      }
                      className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-xs text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
                    >
                      <option value="Pending Verification">
                        Pending Verification
                      </option>
                      <option value="Verified">Verified</option>
                      <option value="Rejected">Rejected</option>
                      <option value="Cancelled">Cancelled</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-sans text-xs font-medium text-[#92978F]">
                      Last Reviewed By
                    </label>
                    <p className="mt-2.5 text-xs text-[#F4F5F0]">
                      {selectedItem.registration.reviewedBy || 'Not reviewed yet'}
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block font-sans text-xs font-medium text-[#92978F]">
                    Organizer Review Notes (Internal)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={400}
                    value={modalNotes}
                    onChange={(e) => setModalNotes(e.target.value)}
                    placeholder="Verification notes or rejection reason..."
                    className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] p-3 text-xs text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
                  />
                </div>

                {(modalStatus === 'Rejected' || modalStatus === 'Cancelled') && (
                  <label className="flex items-center gap-2 text-xs text-amber-200">
                    <input
                      type="checkbox"
                      checked={releaseLocks}
                      onChange={(e) => setReleaseLocks(e.target.checked)}
                      className="h-4 w-4 accent-[#AEDD00]"
                    />
                    <span>
                      Release email &amp; school uniqueness locks (allows another
                      registration for this school/email)
                    </span>
                  </label>
                )}

                <div className="flex justify-end gap-2.5 border-t border-[#F4F5F0]/[0.09] pt-4">
                  <button
                    type="button"
                    onClick={() => setSelectedItem(null)}
                    className="ix-btn-secondary px-4 py-2 text-xs"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={busyKey === 'save-verify'}
                    className="ix-btn-primary px-5 py-2 text-xs"
                  >
                    {busyKey === 'save-verify'
                      ? 'Saving...'
                      : 'Save Verification Status'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION DIALOG (SINGLE OR BULK) */}
      {deleteConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-reg-dialog-title"
          className="ix-overlay fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4"
        >
          <div className="w-full max-w-lg rounded-xl border border-red-500/40 bg-[#151715] p-6">
            <div className="flex items-start justify-between gap-4 border-b border-[#F4F5F0]/[0.09] pb-4">
              <div className="flex items-start gap-3">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-red-500/40 bg-red-950/40 text-red-300">
                  <Trash2 className="h-4 w-4" />
                </span>
                <div>
                  <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-red-400">
                    Permanent Database Deletion
                  </p>
                  <h2
                    id="delete-reg-dialog-title"
                    className="mt-0.5 font-display text-xl font-bold text-[#F4F5F0]"
                  >
                    {deleteConfirm.mode === 'single'
                      ? 'Delete Registration?'
                      : `Delete ${deleteConfirm.registrations.length} Selected ${
                          deleteConfirm.registrations.length === 1
                            ? 'Registration'
                            : 'Registrations'
                        }?`}
                  </h2>
                </div>
              </div>

              <button
                type="button"
                disabled={busyKey === 'delete-confirm'}
                onClick={() => {
                  setDeleteConfirm(null);
                  setDeleteDialogError(null);
                }}
                aria-label="Close confirmation dialog"
                className="text-[#92978F] hover:text-[#F4F5F0] disabled:opacity-40"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4 text-xs">
              {deleteConfirm.mode === 'single' ? (
                <div className="space-y-2 rounded-lg border border-[#F4F5F0]/[0.09] bg-[#080A08] p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-[#92978F]">Registration ID</span>
                    <strong className="font-display text-sm font-bold text-[#AEDD00] tabular-nums">
                      {deleteConfirm.registration.registrationCode}
                    </strong>
                  </div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-[#92978F]">
                      {deleteConfirm.registration.teamName
                        ? 'Participant / Team'
                        : 'Participant'}
                    </span>
                    <strong className="font-semibold text-[#F4F5F0]">
                      {deleteConfirm.registration.participantName}
                      {deleteConfirm.registration.teamName
                        ? ` · Team: ${deleteConfirm.registration.teamName}`
                        : ''}
                    </strong>
                  </div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-[#92978F]">Competition</span>
                    <span className="text-[#D1D4CC]">
                      {deleteConfirm.registration.competitionTitle}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-sm leading-relaxed text-[#D1D4CC]">
                    You are about to permanently delete{' '}
                    <strong className="font-semibold text-[#F4F5F0]">
                      {deleteConfirm.registrations.length}
                    </strong>{' '}
                    selected{' '}
                    {deleteConfirm.registrations.length === 1
                      ? 'registration'
                      : 'registrations'}{' '}
                    from the MySQL database.
                  </p>
                  <div className="max-h-44 divide-y divide-[#F4F5F0]/[0.08] overflow-y-auto rounded-lg border border-[#F4F5F0]/[0.09] bg-[#080A08]">
                    {deleteConfirm.registrations.map((reg) => (
                      <div
                        key={reg.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[#F4F5F0]">
                            {reg.teamName
                              ? `${reg.participantName} · Team: ${reg.teamName}`
                              : reg.participantName}
                          </p>
                          <p className="truncate text-[11px] text-[#92978F]">
                            {reg.competitionTitle} · {reg.schoolName}
                          </p>
                        </div>
                        <span className="shrink-0 font-display font-bold text-[#AEDD00] tabular-nums">
                          {reg.registrationCode}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <p className="leading-relaxed text-amber-200/90">
                This action is permanent and cannot be undone. The registration
                record, its email delivery status, and its email/school
                uniqueness locks will be permanently removed.
              </p>

              {deleteDialogError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-500/45 bg-red-950/35 p-3 text-red-200"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                  <span>{deleteDialogError}</span>
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-2.5 border-t border-[#F4F5F0]/[0.09] pt-4">
              <button
                type="button"
                disabled={busyKey === 'delete-confirm'}
                onClick={() => {
                  setDeleteConfirm(null);
                  setDeleteDialogError(null);
                }}
                className="ix-btn-secondary px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyKey === 'delete-confirm'}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-400/70 bg-red-600 px-5 py-2 font-sans text-xs font-semibold text-white transition-colors hover:bg-red-500 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>
                  {busyKey === 'delete-confirm'
                    ? 'Deleting...'
                    : deleteConfirm.mode === 'single'
                      ? 'Confirm Delete'
                      : `Delete ${deleteConfirm.registrations.length} Selected`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RESET ALL REGISTRATIONS & COUNTERS MODAL */}
      {resetAllOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-all-regs-title"
          className="ix-overlay fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4"
        >
          <form
            onSubmit={handleConfirmResetAllRegistrations}
            className="w-full max-w-lg rounded-xl border border-red-500/45 bg-[#151715] p-6"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#F4F5F0]/[0.09] pb-4">
              <div className="flex items-start gap-3">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-red-500/40 bg-red-950/40 text-red-300">
                  <ShieldAlert className="h-4 w-4" />
                </span>
                <div>
                  <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-red-400">
                    Permanent Reset
                  </p>
                  <h2
                    id="reset-all-regs-title"
                    className="mt-0.5 font-display text-xl font-bold text-[#F4F5F0]"
                  >
                    Reset All Registrations &amp; IDs?
                  </h2>
                </div>
              </div>

              <button
                type="button"
                disabled={busyKey === 'reset-all-regs'}
                onClick={() => {
                  setResetAllOpen(false);
                  setResetAllText('');
                  setResetAllError(null);
                }}
                aria-label="Close reset dialog"
                className="text-[#92978F] hover:text-[#F4F5F0] disabled:opacity-40"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4 text-xs leading-relaxed text-[#D1D4CC]">
              <p>
                This permanently deletes all{' '}
                <strong className="text-[#F4F5F0] tabular-nums">{items.length}</strong>{' '}
                competition registration record(s), email logs, uniqueness locks, and resets all
                competition counters so new entries start cleanly at{' '}
                <strong className="text-[#AEDD00]">1</strong> (e.g. GD 1, PD 1, SF 1).
              </p>

              <div>
                <label
                  htmlFor="reg-reset-confirm-input"
                  className="block font-medium text-[#F4F5F0]"
                >
                  Type <span className="font-bold text-red-300">RESET</span> to confirm:
                </label>
                <input
                  id="reg-reset-confirm-input"
                  type="text"
                  autoComplete="off"
                  value={resetAllText}
                  onChange={(e) => setResetAllText(e.target.value)}
                  placeholder="RESET"
                  className="ix-input mt-1.5 text-sm"
                />
              </div>

              {resetAllError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-500/45 bg-red-950/35 p-3 text-red-200"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                  <span>{resetAllError}</span>
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-2.5 border-t border-[#F4F5F0]/[0.09] pt-4">
              <button
                type="button"
                disabled={busyKey === 'reset-all-regs'}
                onClick={() => {
                  setResetAllOpen(false);
                  setResetAllText('');
                  setResetAllError(null);
                }}
                className="ix-btn-secondary px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  busyKey === 'reset-all-regs' || resetAllText.trim().toUpperCase() !== 'RESET'
                }
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-400/70 bg-red-600 px-5 py-2 font-sans text-xs font-semibold text-white transition-colors hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>
                  {busyKey === 'reset-all-regs'
                    ? 'Resetting...'
                    : 'Confirm Reset All'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
