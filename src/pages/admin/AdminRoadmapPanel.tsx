import {
  ArrowDown,
  ArrowUp,
  Calendar,
  Eye,
  EyeOff,
  GripVertical,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSiteData } from '../../context/SiteDataContext';
import {
  createAdminRoadmapMilestone,
  deleteAdminRoadmapMilestone,
  fetchAdminRoadmapMilestones,
  formatMilestoneDateDisplay,
  reorderAdminRoadmapMilestones,
  ROADMAP_CATEGORIES,
  ROADMAP_STATUSES,
  updateAdminRoadmapMilestone,
} from '../../lib/roadmapApi';
import type {
  RoadmapCategory,
  RoadmapMilestone,
  RoadmapStatus,
} from '../../types/infrax';

interface AdminRoadmapPanelProps {
  onNotify: (type: 'success' | 'error', text: string) => void;
  onConfirm: (action: {
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  }) => void;
}

interface MilestoneFormState {
  title: string;
  description: string;
  category: RoadmapCategory;
  status: RoadmapStatus;
  isTba: boolean;
  date: string;
  time: string;
  isMainEvent: boolean;
  actionLabel: string;
  actionPath: string;
  published: boolean;
}

const EMPTY_FORM: MilestoneFormState = {
  title: '',
  description: '',
  category: 'Announcement',
  status: 'Upcoming',
  isTba: true,
  date: '',
  time: '',
  isMainEvent: false,
  actionLabel: '',
  actionPath: '',
  published: true,
};

function statusTextColor(status: RoadmapStatus): string {
  switch (status) {
    case 'Active':
      return 'text-[#AEDD00]';
    case 'Completed':
      return 'text-emerald-400';
    case 'Postponed':
      return 'text-amber-400';
    default:
      return 'text-[#A0A0A0]';
  }
}

export function AdminRoadmapPanel({ onNotify, onConfirm }: AdminRoadmapPanelProps) {
  const { refreshRoadmap } = useSiteData();

  const [milestones, setMilestones] = useState<RoadmapMilestone[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | RoadmapStatus>('All');

  // Drag-and-drop tracking
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  // Modal state (null = closed; 'new' = create; milestone object = edit)
  const [modalMode, setModalMode] = useState<'new' | RoadmapMilestone | null>(null);
  const [form, setForm] = useState<MilestoneFormState>(EMPTY_FORM);

  const loadMilestones = useCallback(async () => {
    try {
      const list = await fetchAdminRoadmapMilestones();
      setMilestones(list);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Unable to load roadmap milestones.'
      );
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadMilestones();
  }, [loadMilestones]);

  const filteredMilestones = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return milestones.filter((m) => {
      if (statusFilter !== 'All' && m.status !== statusFilter) return false;
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
      );
    });
  }, [milestones, searchQuery, statusFilter]);

  const isFiltered = Boolean(searchQuery.trim()) || statusFilter !== 'All';

  const stats = useMemo(() => {
    const published = milestones.filter((m) => m.published).length;
    const scheduled = milestones.filter((m) => !m.isTba && Boolean(m.date)).length;
    const active = milestones.filter((m) => m.status === 'Active').length;
    return { total: milestones.length, published, scheduled, active };
  }, [milestones]);

  const openCreateModal = () => {
    setForm({ ...EMPTY_FORM });
    setModalMode('new');
  };

  const openEditModal = (milestone: RoadmapMilestone) => {
    setForm({
      title: milestone.title,
      description: milestone.description,
      category: milestone.category,
      status: milestone.status,
      isTba: milestone.isTba,
      date: milestone.date ?? '',
      time: milestone.time ?? '',
      isMainEvent: milestone.isMainEvent,
      actionLabel: milestone.actionLabel ?? '',
      actionPath: milestone.actionPath ?? '',
      published: milestone.published,
    });
    setModalMode(milestone);
  };

  const handleSaveModal = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      onNotify('error', 'Milestone title is required.');
      return;
    }
    if (!form.description.trim()) {
      onNotify('error', 'Milestone description is required.');
      return;
    }
    if (!form.isTba && !form.date.trim()) {
      onNotify('error', 'Select a milestone date or enable "To Be Announced".');
      return;
    }

    setBusyKey('save-modal');
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim(),
        category: form.category,
        status: form.status,
        isTba: form.isTba,
        date: form.isTba ? null : form.date.trim() || null,
        time: form.isTba ? null : form.time.trim() || null,
        isMainEvent: form.isMainEvent,
        actionLabel: form.actionLabel.trim() || null,
        actionPath: form.actionPath.trim() || null,
        published: form.published,
      };

      if (modalMode === 'new') {
        const result = await createAdminRoadmapMilestone(payload);
        setMilestones(result.milestones);
        onNotify('success', `Added milestone "${result.milestone.title}".`);
      } else if (modalMode) {
        const result = await updateAdminRoadmapMilestone(modalMode.id, payload);
        setMilestones(result.milestones);
        onNotify('success', `Saved changes to "${result.milestone.title}".`);
      }

      setModalMode(null);
      await refreshRoadmap();
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Unable to save milestone changes.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleTogglePublished = async (milestone: RoadmapMilestone) => {
    setBusyKey(`pub-${milestone.id}`);
    try {
      const result = await updateAdminRoadmapMilestone(milestone.id, {
        published: !milestone.published,
      });
      setMilestones(result.milestones);
      await refreshRoadmap();
      onNotify(
        'success',
        result.milestone.published
          ? `Published "${result.milestone.title}" to the public roadmap.`
          : `Hidden "${result.milestone.title}" from the public roadmap.`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Unable to update visibility.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleQuickStatusChange = async (
    milestone: RoadmapMilestone,
    nextStatus: RoadmapStatus
  ) => {
    setBusyKey(`status-${milestone.id}`);
    try {
      const result = await updateAdminRoadmapMilestone(milestone.id, {
        status: nextStatus,
      });
      setMilestones(result.milestones);
      await refreshRoadmap();
      onNotify('success', `Updated "${milestone.title}" status to ${nextStatus}.`);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Unable to update milestone status.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const commitReorder = async (nextList: RoadmapMilestone[]) => {
    const previous = milestones;
    const optimistic = nextList.map((m, idx) => ({
      ...m,
      step: String(idx + 1).padStart(2, '0'),
      displayOrder: idx + 1,
    }));
    setMilestones(optimistic);
    setBusyKey('reorder');
    try {
      const result = await reorderAdminRoadmapMilestones(optimistic.map((m) => m.id));
      setMilestones(result.milestones);
      await refreshRoadmap();
    } catch (err) {
      setMilestones(previous);
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Unable to save new milestone order.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleMoveStep = async (id: string, direction: -1 | 1) => {
    const idx = milestones.findIndex((m) => m.id === id);
    if (idx < 0) return;
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= milestones.length) return;

    const copy = [...milestones];
    const [moved] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, moved);
    await commitReorder(copy);
  };

  const handleDropOnRow = async (targetId: string) => {
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }

    const fromIdx = milestones.findIndex((m) => m.id === draggedId);
    const toIdx = milestones.findIndex((m) => m.id === targetId);
    setDraggedId(null);
    setDragOverId(null);
    if (fromIdx < 0 || toIdx < 0) return;

    const copy = [...milestones];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    await commitReorder(copy);
  };

  const requestDelete = (milestone: RoadmapMilestone) => {
    onConfirm({
      title: 'Delete Roadmap Milestone',
      message: `Are you sure you want to permanently remove "${milestone.step} — ${milestone.title}" from the event roadmap?`,
      confirmLabel: 'Delete Milestone',
      onConfirm: async () => {
        setBusyKey(`del-${milestone.id}`);
        try {
          const result = await deleteAdminRoadmapMilestone(milestone.id);
          setMilestones(result.milestones);
          await refreshRoadmap();
          onNotify('success', `Deleted milestone "${milestone.title}".`);
        } catch (err) {
          onNotify(
            'error',
            err instanceof Error ? err.message : 'Unable to delete milestone.'
          );
        } finally {
          setBusyKey(null);
        }
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#F4F5F0]/[0.09] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="ix-kicker">
            Schedule Management
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-[#F4F5F0]">
            Event Roadmap
          </h1>
          <p className="mt-1 text-xs text-[#92978F]">
            Manage the milestones displayed in The Road to InfraX across the homepage and /timeline.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="ix-btn-primary inline-flex min-h-[44px] shrink-0 items-center gap-2 self-start px-5 py-2.5 text-xs whitespace-nowrap sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>Add Milestone</span>
        </button>
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-4">
          <p className="font-sans text-xs font-medium text-[#92978F]">
            Total Milestones
          </p>
          <p className="mt-1.5 font-display text-2xl font-bold text-[#F4F5F0] tabular-nums">
            {stats.total}
          </p>
        </div>
        <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-4">
          <p className="font-sans text-xs font-medium text-[#92978F]">
            Published
          </p>
          <p className="mt-1.5 font-display text-2xl font-bold text-[#AEDD00] tabular-nums">
            {stats.published}
          </p>
        </div>
        <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-4">
          <p className="font-sans text-xs font-medium text-[#92978F]">
            Dates Confirmed
          </p>
          <p className="mt-1.5 font-display text-2xl font-bold text-[#F4F5F0] tabular-nums">
            {stats.scheduled}
          </p>
        </div>
        <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-4">
          <p className="font-sans text-xs font-medium text-[#92978F]">
            Active Now
          </p>
          <p className="mt-1.5 font-display text-2xl font-bold text-[#F4F5F0] tabular-nums">
            {stats.active}
          </p>
        </div>
      </div>

      {/* Search & Status Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-md flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#92978F]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search milestones by title, category, or description..."
            className="min-h-[42px] w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#151715] pr-3.5 pl-10 text-xs text-[#F4F5F0] placeholder:text-[#92978F]/60 focus:border-[#AEDD00] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'All' | RoadmapStatus)}
            aria-label="Filter by status"
            className="min-h-[42px] rounded-lg border border-[#F4F5F0]/[0.14] bg-[#151715] px-3 text-xs text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
          >
            <option value="All">All Statuses</option>
            {ROADMAP_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          {!isFiltered && milestones.length > 1 && (
            <span className="font-sans text-xs text-[#92978F]">
              Drag rows or use arrows to reorder
            </span>
          )}
        </div>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="space-y-2 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-4">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="h-14 rounded-lg border border-[#F4F5F0]/[0.06] bg-[#080A08]" />
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && milestones.length === 0 && (
        <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-10 text-center">
          <p className="font-display text-lg font-semibold text-[#F4F5F0]">
            No Roadmap Milestones Configured
          </p>
          <p className="mt-1.5 text-xs text-[#92978F]">
            Add your first event milestone to populate The Road to InfraX on the public website.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="ix-btn-primary mt-5 inline-flex min-h-[44px] items-center gap-2 px-5 py-2.5 text-xs"
          >
            <Plus className="h-4 w-4" />
            <span>Add First Milestone</span>
          </button>
        </div>
      )}

      {/* Filtered Empty State */}
      {!loading && milestones.length > 0 && filteredMilestones.length === 0 && (
        <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-8 text-center">
          <p className="text-sm text-[#92978F]">
            No milestones match your current search or filter criteria.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setStatusFilter('All');
            }}
            className="mt-3 font-sans text-xs font-semibold text-[#AEDD00] hover:underline"
          >
            Reset Filters
          </button>
        </div>
      )}

      {/* Milestones Management Table / Structured List */}
      {!loading && filteredMilestones.length > 0 && (
        <div className="divide-y divide-[#F4F5F0]/[0.08] overflow-hidden rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715]">
          {filteredMilestones.map((milestone, idx) => {
            const globalIndex = milestones.findIndex((m) => m.id === milestone.id);
            const isFirst = globalIndex <= 0;
            const isLast = globalIndex >= milestones.length - 1;
            const formattedDate = formatMilestoneDateDisplay(
              milestone.date,
              milestone.isTba
            );

            return (
              <div
                key={milestone.id}
                draggable={!isFiltered}
                onDragStart={() => setDraggedId(milestone.id)}
                onDragOver={(e) => {
                  if (isFiltered) return;
                  e.preventDefault();
                  if (dragOverId !== milestone.id) {
                    setDragOverId(milestone.id);
                  }
                }}
                onDragLeave={() => {
                  if (dragOverId === milestone.id) {
                    setDragOverId(null);
                  }
                }}
                onDrop={(e) => {
                  if (isFiltered) return;
                  e.preventDefault();
                  void handleDropOnRow(milestone.id);
                }}
                onDragEnd={() => {
                  setDraggedId(null);
                  setDragOverId(null);
                }}
                className={`flex flex-col gap-4 p-4 transition-colors sm:p-5 lg:flex-row lg:items-center lg:justify-between ${
                  dragOverId === milestone.id
                    ? 'bg-[#AEDD00]/10'
                    : milestone.published
                      ? 'hover:bg-[#1B1E1B]/65'
                      : 'bg-[#0F110F]/80 opacity-75 hover:opacity-100'
                }`}
              >
                {/* Left: Drag + Order + Details */}
                <div className="flex min-w-0 flex-1 items-start gap-3 sm:gap-4">
                  {!isFiltered && (
                    <div className="flex shrink-0 items-center gap-1 pt-0.5">
                      <span
                        title="Drag to reorder"
                        className="hidden cursor-grab text-[#92978F] hover:text-[#F4F5F0] sm:inline-flex"
                      >
                        <GripVertical className="h-4 w-4" />
                      </span>
                      <div className="flex flex-col gap-0.5">
                        <button
                          type="button"
                          disabled={isFirst || busyKey === 'reorder'}
                          onClick={() => void handleMoveStep(milestone.id, -1)}
                          aria-label={`Move ${milestone.title} up`}
                          className="flex h-6 w-6 items-center justify-center rounded-md border border-[#F4F5F0]/[0.12] bg-[#080A08] text-[#92978F] transition-colors hover:border-[#AEDD00] hover:text-[#AEDD00] disabled:opacity-30"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={isLast || busyKey === 'reorder'}
                          onClick={() => void handleMoveStep(milestone.id, 1)}
                          aria-label={`Move ${milestone.title} down`}
                          className="flex h-6 w-6 items-center justify-center rounded-md border border-[#F4F5F0]/[0.12] bg-[#080A08] text-[#92978F] transition-colors hover:border-[#AEDD00] hover:text-[#AEDD00] disabled:opacity-30"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  )}

                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border font-display text-xs font-semibold tabular-nums ${
                      milestone.isMainEvent
                        ? 'border-[#AEDD00] bg-[#AEDD00] text-[#080A08]'
                        : 'border-[#F4F5F0]/[0.18] bg-[#080A08] text-[#AEDD00]'
                    }`}
                  >
                    {isFiltered ? String(idx + 1).padStart(2, '0') : milestone.step}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-sans text-xs font-medium">
                      <span className="text-[#AEDD00]">{milestone.category}</span>
                      <span className="text-[#F4F5F0]/20">·</span>
                      <span className={statusTextColor(milestone.status)}>
                        {milestone.status}
                      </span>
                      {milestone.isMainEvent && (
                        <>
                          <span className="text-[#F4F5F0]/20">·</span>
                          <span className="text-[#F4F5F0]">Main Event Highlight</span>
                        </>
                      )}
                      {!milestone.published && (
                        <>
                          <span className="text-[#F4F5F0]/20">·</span>
                          <span className="text-red-400">Hidden</span>
                        </>
                      )}
                    </div>

                    <h2 className="mt-1 truncate font-display text-base font-semibold text-[#F4F5F0]">
                      {milestone.title}
                    </h2>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#92978F]">
                      {milestone.description}
                    </p>
                  </div>
                </div>

                {/* Right: Schedule + Quick Controls */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F4F5F0]/[0.09] pt-3 lg:shrink-0 lg:justify-end lg:border-t-0 lg:pt-0">
                  {/* Date / Time Display */}
                  <div className="min-w-[140px] lg:text-right">
                    <span className="inline-flex items-center gap-1 font-sans text-[11px] font-medium text-[#92978F]">
                      <Calendar className="h-3 w-3" />
                      <span>Schedule</span>
                    </span>
                    <p
                      className={`mt-0.5 font-sans text-xs font-semibold tabular-nums ${
                        milestone.isTba || !milestone.date
                          ? 'text-[#D1D4CC]'
                          : 'text-[#AEDD00]'
                      }`}
                    >
                      {milestone.isTba || !milestone.date ? 'TBA' : formattedDate}
                    </p>
                    {!milestone.isTba && milestone.time && (
                      <p className="font-sans text-[11px] text-[#92978F] tabular-nums">
                        {milestone.time}
                      </p>
                    )}
                  </div>

                  {/* Inline Status Selector */}
                  <select
                    value={milestone.status}
                    disabled={busyKey === `status-${milestone.id}`}
                    onChange={(e) =>
                      void handleQuickStatusChange(
                        milestone,
                        e.target.value as RoadmapStatus
                      )
                    }
                    aria-label={`Status for ${milestone.title}`}
                    className="min-h-[38px] rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-2.5 py-1.5 text-xs text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
                  >
                    {ROADMAP_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>

                  {/* Quick Publish Toggle */}
                  <button
                    type="button"
                    disabled={busyKey === `pub-${milestone.id}`}
                    onClick={() => void handleTogglePublished(milestone)}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 font-sans text-xs font-semibold transition-colors ${
                      milestone.published
                        ? 'border-[#AEDD00]/40 bg-[#080A08] text-[#AEDD00] hover:border-[#AEDD00]'
                        : 'border-[#F4F5F0]/[0.14] bg-[#080A08] text-[#92978F] hover:border-[#F4F5F0]/30 hover:text-[#F4F5F0]'
                    }`}
                  >
                    {milestone.published ? (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        <span>Published</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        <span>Hidden</span>
                      </>
                    )}
                  </button>

                  {/* Edit & Delete */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(milestone)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#F4F5F0]/[0.16] bg-[#080A08] px-3 py-1.5 font-sans text-xs font-semibold text-[#F4F5F0] transition-colors hover:border-[#AEDD00] hover:text-[#AEDD00]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyKey === `del-${milestone.id}`}
                      onClick={() => requestDelete(milestone)}
                      aria-label={`Delete ${milestone.title}`}
                      className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-red-500/30 bg-[#080A08] px-2.5 py-1.5 text-red-300 transition-colors hover:border-red-400 hover:bg-red-950/30 disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Milestone Modal */}
      {modalMode !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="roadmap-modal-title"
          className="ix-overlay fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4"
        >
          <div className="my-8 w-full max-w-2xl rounded-xl border border-[#F4F5F0]/[0.14] bg-[#151715] p-6 sm:p-7">
            <div className="flex items-center justify-between border-b border-[#F4F5F0]/[0.09] pb-4">
              <div>
                <p className="ix-kicker text-[11px]">
                  {modalMode === 'new'
                    ? 'Create Milestone'
                    : `Editing Step ${modalMode.step}`}
                </p>
                <h2
                  id="roadmap-modal-title"
                  className="mt-1 font-display text-xl font-bold tracking-tight text-[#F4F5F0]"
                >
                  {modalMode === 'new' ? 'Add Roadmap Milestone' : 'Edit Roadmap Milestone'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                aria-label="Close milestone dialog"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#F4F5F0]/[0.12] bg-[#080A08] text-[#92978F] transition-colors hover:border-[#F4F5F0]/30 hover:text-[#F4F5F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="mt-5 space-y-5">
              <div>
                <label className="block font-sans text-xs font-medium text-[#92978F]">
                  Milestone Title
                </label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Registration Opens"
                  className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3.5 py-2.5 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-sans text-xs font-medium text-[#92978F]">
                  Description
                </label>
                <textarea
                  rows={3}
                  required
                  maxLength={600}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Concise description shown on the public timeline"
                  className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3.5 py-2.5 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block font-sans text-xs font-medium text-[#92978F]">
                    Category
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => {
                      const nextCat = e.target.value as RoadmapCategory;
                      setForm({
                        ...form,
                        category: nextCat,
                        isMainEvent: nextCat === 'Main Event' ? true : form.isMainEvent,
                      });
                    }}
                    className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3.5 py-2.5 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
                  >
                    {ROADMAP_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-sans text-xs font-medium text-[#92978F]">
                    Status
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({ ...form, status: e.target.value as RoadmapStatus })
                    }
                    className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3.5 py-2.5 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
                  >
                    {ROADMAP_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Date & TBA Controls */}
              <div className="space-y-4 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#080A08] p-4">
                <label className="flex cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={form.isTba}
                    onChange={(e) => setForm({ ...form, isTba: e.target.checked })}
                    className="h-4 w-4 accent-[#AEDD00]"
                  />
                  <div>
                    <span className="block font-sans text-xs font-semibold text-[#F4F5F0]">
                      Date To Be Announced (TBA)
                    </span>
                    <span className="block text-[11px] text-[#92978F]">
                      Displays “Date To Be Announced” publicly until an official date is set.
                    </span>
                  </div>
                </label>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block font-sans text-xs font-medium text-[#92978F]">
                      Milestone Date
                    </label>
                    <input
                      type="date"
                      disabled={form.isTba}
                      value={form.date}
                      onChange={(e) => setForm({ ...form, date: e.target.value })}
                      className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#151715] px-3.5 py-2 text-sm text-[#F4F5F0] [color-scheme:dark] focus:border-[#AEDD00] focus:outline-none disabled:opacity-40"
                    />
                  </div>

                  <div>
                    <label className="block font-sans text-xs font-medium text-[#92978F]">
                      Optional Time
                    </label>
                    <input
                      type="text"
                      disabled={form.isTba}
                      maxLength={64}
                      value={form.time}
                      onChange={(e) => setForm({ ...form, time: e.target.value })}
                      placeholder="e.g. 08:30 AM SLST"
                      className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#151715] px-3.5 py-2 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none disabled:opacity-40"
                    />
                  </div>
                </div>
              </div>

              {/* Optional CTA Link */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block font-sans text-xs font-medium text-[#92978F]">
                    Optional Action Label
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={form.actionLabel}
                    onChange={(e) => setForm({ ...form, actionLabel: e.target.value })}
                    placeholder="e.g. Explore Competitions"
                    className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3.5 py-2 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-sans text-xs font-medium text-[#92978F]">
                    Optional Action Route / URL
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={form.actionPath}
                    onChange={(e) => setForm({ ...form, actionPath: e.target.value })}
                    placeholder="e.g. /competitions or /vote"
                    className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3.5 py-2 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
                  />
                </div>
              </div>

              {/* Display Flags */}
              <div className="flex flex-col gap-3 border-t border-[#F4F5F0]/[0.09] pt-4 sm:flex-row sm:items-center sm:justify-between">
                <label className="flex cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={form.published}
                    onChange={(e) => setForm({ ...form, published: e.target.checked })}
                    className="h-4 w-4 accent-[#AEDD00]"
                  />
                  <span className="font-sans text-xs font-semibold text-[#F4F5F0]">
                    Published on Public Website
                  </span>
                </label>

                <label className="flex cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={form.isMainEvent}
                    onChange={(e) =>
                      setForm({ ...form, isMainEvent: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#AEDD00]"
                  />
                  <span className="font-sans text-xs font-semibold text-[#AEDD00]">
                    Highlight as Final Main Event
                  </span>
                </label>
              </div>

              <div className="flex justify-end gap-3 border-t border-[#F4F5F0]/[0.09] pt-4">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="ix-btn-secondary min-h-[42px] px-5 py-2 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyKey === 'save-modal'}
                  className="ix-btn-primary min-h-[42px] px-6 py-2 text-xs disabled:opacity-50"
                >
                  {busyKey === 'save-modal'
                    ? 'Saving...'
                    : modalMode === 'new'
                      ? 'Create Milestone'
                      : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
