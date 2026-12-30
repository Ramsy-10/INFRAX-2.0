import {
  Calendar,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Edit3,
  Eye,
  EyeOff,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  Trash2,
  Unlock,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { FrameforwardImage } from '../../components/frameforward/FrameforwardImage';
import { useSiteData } from '../../context/SiteDataContext';
import {
  DEFAULT_FRAMEFORWARD_CONFIG,
  FRAMEFORWARD_COVER_IMAGE_DEFAULT,
  FRAMEFORWARD_WORKSHOP_IMAGE_DEFAULT,
  GRADE_OPTIONS,
  assignStudentsToWorkshopAdmin,
  deleteFrameforwardSubmissionAdmin,
  deleteFrameforwardWorkshopAdmin,
  ensureFrameforwardSeededByAdmin,
  exportAllSubmissionsCsv,
  exportSelectedParticipantsCsv,
  exportWorkshopAttendanceCsv,
  exportWorkshopParticipantsCsv,
  fetchFrameforwardCounterStatusAdmin,
  fetchFrameforwardParticipationsAdmin,
  fetchFrameforwardSubmissionsAdmin,
  fetchFrameforwardWorkshopsAdmin,
  formatFirestoreTimestamp,
  getTimestampMillis,
  removeParticipationRecordAdmin,
  resequenceFrameforwardSubmissionsAdmin,
  resetAllFrameforwardCaptureDetailsAdmin,
  saveFrameforwardConfigAdmin,
  updateFrameforwardSubmissionReviewAdmin,
  updateParticipationRecordAdmin,
  uploadFrameforwardMediaToFirestore,
  upsertFrameforwardWorkshopAdmin,
  validateGoogleDriveFolderUrl,
  type FrameforwardCounterStatus,
} from '../../lib/frameforwardFirestore';
import type {
  FrameforwardAssignmentStatus,
  FrameforwardAttendanceStatus,
  FrameforwardConfig,
  FrameforwardParticipation,
  FrameforwardSubmission,
  FrameforwardSubmissionStatus,
  FrameforwardWorkshop,
  FrameforwardWorkshopStatus,
} from '../../types/infrax';

type FrameforwardSubTab =
  | 'overview'
  | 'submissions'
  | 'reviews'
  | 'workshops'
  | 'selected'
  | 'settings'
  | 'reports';

interface ConfirmActionPayload {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
}

interface AdminFrameforwardPanelProps {
  onNotify: (type: 'success' | 'error', text: string) => void;
  onConfirm: (action: ConfirmActionPayload) => void;
}

const SUBMISSION_STATUSES: FrameforwardSubmissionStatus[] = [
  'Received',
  'Under Review',
  'Shortlisted',
  'Selected',
  'Not Selected',
];

const WORKSHOP_STATUSES: FrameforwardWorkshopStatus[] = [
  'Upcoming',
  'Ongoing',
  'Completed',
  'Archived',
];

const ASSIGNMENT_STATUSES: FrameforwardAssignmentStatus[] = [
  'Assigned',
  'Confirmed',
  'Waitlisted',
  'Removed',
];

const ATTENDANCE_STATUSES: FrameforwardAttendanceStatus[] = [
  'Pending',
  'Present',
  'Absent',
  'Excused',
];

const PAGE_SIZE = 15;

function parseErr(err: unknown): string {
  if (err instanceof Error) {
    try {
      const parsed = JSON.parse(err.message) as { error?: string };
      if (parsed?.error) return parsed.error;
    } catch {
      // plain string
    }
    return err.message;
  }
  return 'Operation failed. Please check your permissions and try again.';
}

function getStatusAccent(status: FrameforwardSubmissionStatus): string {
  switch (status) {
    case 'Selected':
      return 'text-[#AEDD00]';
    case 'Shortlisted':
      return 'text-emerald-400';
    case 'Under Review':
      return 'text-amber-300';
    case 'Not Selected':
      return 'text-red-300';
    default:
      return 'text-[#D1D4CC]';
  }
}

export function AdminFrameforwardPanel({ onNotify, onConfirm }: AdminFrameforwardPanelProps) {
  const { frameforwardConfig } = useSiteData();
  const projectName = frameforwardConfig.projectName || 'FRAMEFORWARD';

  const [subTab, setSubTab] = useState<FrameforwardSubTab>('overview');
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const [submissions, setSubmissions] = useState<FrameforwardSubmission[]>([]);
  const [workshops, setWorkshops] = useState<FrameforwardWorkshop[]>([]);
  const [participations, setParticipations] = useState<FrameforwardParticipation[]>([]);
  const [counterStatus, setCounterStatus] = useState<FrameforwardCounterStatus>({
    lastSequence: 0,
    lastReferenceCode: null,
    nextReferenceCode: 'FF-2027-0001',
  });
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');

  // Submissions filters & pagination
  const [searchTerm, setSearchTerm] = useState('');
  const [gradeFilter, setGradeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest' | 'ref'>('newest');
  const [currentPage, setCurrentPage] = useState(1);

  // Review workspace state
  const [activeReviewId, setActiveReviewId] = useState<string>('');
  const [reviewStatus, setReviewStatus] = useState<FrameforwardSubmissionStatus>('Received');
  const [reviewNotes, setReviewNotes] = useState('');

  // Workshop editor & roster state
  const [editingWorkshopId, setEditingWorkshopId] = useState<string | null>(null);
  const [wsTitle, setWsTitle] = useState('');
  const [wsDesc, setWsDesc] = useState('');
  const [wsDate, setWsDate] = useState('');
  const [wsStart, setWsStart] = useState('09:00 AM');
  const [wsEnd, setWsEnd] = useState('01:00 PM');
  const [wsVenue, setWsVenue] = useState('');
  const [wsImageUrl, setWsImageUrl] = useState(FRAMEFORWARD_WORKSHOP_IMAGE_DEFAULT);
  const [wsInstructor, setWsInstructor] = useState('');
  const [wsCapacity, setWsCapacity] = useState('60');
  const [wsStatus, setWsStatus] = useState<FrameforwardWorkshopStatus>('Upcoming');
  const [wsInstructions, setWsInstructions] = useState('');
  const [wsOrder, setWsOrder] = useState('1');
  const [showWorkshopForm, setShowWorkshopForm] = useState(false);

  const [rosterWorkshopId, setRosterWorkshopId] = useState<string>('');
  const [rosterDrafts, setRosterDrafts] = useState<
    Record<
      string,
      {
        assignmentStatus: FrameforwardAssignmentStatus;
        attendanceStatus: FrameforwardAttendanceStatus;
        notes: string;
      }
    >
  >({});

  // Selected participants assignment state
  const [selectedSearch, setSelectedSearch] = useState('');
  const [selectedGradeFilter, setSelectedGradeFilter] = useState('all');
  const [checkedSubmissionIds, setCheckedSubmissionIds] = useState<string[]>([]);
  const [targetAssignWorkshopId, setTargetAssignWorkshopId] = useState('');
  const [targetAssignStatus, setTargetAssignStatus] =
    useState<FrameforwardAssignmentStatus>('Assigned');

  // Config settings draft
  const [configDraft, setConfigDraft] = useState<FrameforwardConfig>(frameforwardConfig);

  // Reports export state
  const [reportWorkshopId, setReportWorkshopId] = useState('');

  const loadAll = useCallback(
    async (runSeed: boolean) => {
      setLoading(true);
      try {
        if (runSeed) {
          await ensureFrameforwardSeededByAdmin();
        }
        const [subs, wsList, parts, counter] = await Promise.all([
          fetchFrameforwardSubmissionsAdmin(),
          fetchFrameforwardWorkshopsAdmin(),
          fetchFrameforwardParticipationsAdmin(),
          fetchFrameforwardCounterStatusAdmin(),
        ]);
        setSubmissions(subs);
        setWorkshops(wsList);
        setParticipations(parts);
        setCounterStatus(counter);

        if (subs.length > 0) {
          setActiveReviewId((prev) =>
            prev && subs.some((s) => s.id === prev) ? prev : subs[0].id
          );
        } else {
          setActiveReviewId('');
        }
        if (wsList.length > 0) {
          setRosterWorkshopId((prev) =>
            prev && wsList.some((w) => w.id === prev) ? prev : wsList[0].id
          );
          setTargetAssignWorkshopId((prev) =>
            prev && wsList.some((w) => w.id === prev) ? prev : wsList[0].id
          );
          setReportWorkshopId((prev) =>
            prev && wsList.some((w) => w.id === prev) ? prev : wsList[0].id
          );
        }
      } catch (err) {
        onNotify('error', parseErr(err));
      } finally {
        setLoading(false);
      }
    },
    [onNotify]
  );

  useEffect(() => {
    void loadAll(true);
  }, [loadAll]);

  useEffect(() => {
    setConfigDraft(frameforwardConfig);
  }, [frameforwardConfig]);

  // Sync review inputs when active submission changes
  const activeReviewSubmission = useMemo(
    () => submissions.find((s) => s.id === activeReviewId) ?? submissions[0] ?? null,
    [submissions, activeReviewId]
  );

  useEffect(() => {
    if (activeReviewSubmission) {
      setReviewStatus(activeReviewSubmission.status);
      setReviewNotes(activeReviewSubmission.reviewerNotes ?? '');
    }
  }, [activeReviewSubmission]);

  // Sync roster drafts when participations or roster workshop changes
  useEffect(() => {
    const next: Record<
      string,
      {
        assignmentStatus: FrameforwardAssignmentStatus;
        attendanceStatus: FrameforwardAttendanceStatus;
        notes: string;
      }
    > = {};
    for (const p of participations) {
      if (p.workshopId === rosterWorkshopId) {
        next[p.id] = {
          assignmentStatus: p.assignmentStatus,
          attendanceStatus: p.attendanceStatus,
          notes: p.notes ?? '',
        };
      }
    }
    setRosterDrafts(next);
  }, [participations, rosterWorkshopId]);

  const metrics = useMemo(() => {
    const total = submissions.length;
    const received = submissions.filter((s) => s.status === 'Received').length;
    const underReview = submissions.filter((s) => s.status === 'Under Review').length;
    const shortlisted = submissions.filter((s) => s.status === 'Shortlisted').length;
    const selected = submissions.filter((s) => s.status === 'Selected').length;
    const activeWorkshops = workshops.filter((w) => w.status !== 'Archived').length;
    return { total, received, underReview, shortlisted, selected, activeWorkshops };
  }, [submissions, workshops]);

  const filteredSubmissions = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const fromMs = dateFrom ? Date.parse(`${dateFrom}T00:00:00`) : null;
    const toMs = dateTo ? Date.parse(`${dateTo}T23:59:59.999`) : null;

    const list = submissions.filter((s) => {
      if (gradeFilter !== 'all' && String(s.grade) !== gradeFilter) return false;
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (q) {
        const match =
          s.referenceCode.toLowerCase().includes(q) ||
          s.fullName.toLowerCase().includes(q) ||
          s.contactNumber.toLowerCase().includes(q) ||
          (s.email || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      if (fromMs || toMs) {
        const ms = getTimestampMillis(s.submittedAt);
        if (!ms) return false;
        if (fromMs && ms < fromMs) return false;
        if (toMs && ms > toMs) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortOrder === 'ref') {
        return a.referenceCode.localeCompare(b.referenceCode);
      }
      const aMs = getTimestampMillis(a.submittedAt);
      const bMs = getTimestampMillis(b.submittedAt);
      return sortOrder === 'oldest' ? aMs - bMs : bMs - aMs;
    });
  }, [submissions, searchTerm, gradeFilter, statusFilter, dateFrom, dateTo, sortOrder]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, gradeFilter, statusFilter, dateFrom, dateTo, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filteredSubmissions.length / PAGE_SIZE));
  const paginatedSubmissions = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredSubmissions.slice(start, start + PAGE_SIZE);
  }, [filteredSubmissions, currentPage]);

  const selectedSubmissionsList = useMemo(() => {
    const q = selectedSearch.trim().toLowerCase();
    return submissions.filter((s) => {
      if (s.status !== 'Selected') return false;
      if (selectedGradeFilter !== 'all' && String(s.grade) !== selectedGradeFilter) return false;
      if (q) {
        return (
          s.referenceCode.toLowerCase().includes(q) ||
          s.fullName.toLowerCase().includes(q) ||
          s.contactNumber.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [submissions, selectedSearch, selectedGradeFilter]);

  const workshopTitleById = useMemo(
    () => new Map(workshops.map((w) => [w.id, w.title])),
    [workshops]
  );

  const rosterParticipations = useMemo(
    () =>
      participations
        .filter((p) => p.workshopId === rosterWorkshopId)
        .sort((a, b) => a.referenceCode.localeCompare(b.referenceCode)),
    [participations, rosterWorkshopId]
  );

  const handleOpenReview = (submission: FrameforwardSubmission) => {
    setActiveReviewId(submission.id);
    setSubTab('reviews');
  };

  const handleSaveReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeReviewSubmission) return;
    setBusyKey('save-review');
    try {
      await updateFrameforwardSubmissionReviewAdmin({
        submission: activeReviewSubmission,
        status: reviewStatus,
        reviewerNotes: reviewNotes,
      });
      onNotify(
        'success',
        `Updated review for ${activeReviewSubmission.referenceCode} (${reviewStatus}).`
      );
      await loadAll(false);
    } catch (err) {
      onNotify('error', parseErr(err));
    } finally {
      setBusyKey(null);
    }
  };

  const handleRequestDeleteSubmission = (sub: FrameforwardSubmission) => {
    onConfirm({
      title: 'Delete Photography Submission',
      message: `Permanently delete submission ${sub.referenceCode} (${sub.fullName}) and any linked workshop roster entries?`,
      confirmLabel: 'Delete Submission',
      onConfirm: async () => {
        setBusyKey(`del-sub-${sub.id}`);
        try {
          await deleteFrameforwardSubmissionAdmin(sub.id);
          onNotify('success', `Deleted submission ${sub.referenceCode}.`);
          await loadAll(false);
        } catch (err) {
          onNotify('error', parseErr(err));
        } finally {
          setBusyKey(null);
        }
      },
    });
  };

  const handleRequestResequenceIds = () => {
    onConfirm({
      title: 'Re-sequence Capture Reference IDs',
      message:
        submissions.length === 0
          ? 'No submissions exist. This will reset the sequential counter so the next entry receives FF-2027-0001.'
          : `Re-number all ${submissions.length} remaining submissions chronologically starting from FF-2027-0001 and sync workshop rosters and the counter?`,
      confirmLabel: 'Re-sequence IDs',
      onConfirm: async () => {
        setBusyKey('resequence-ff');
        try {
          const summary = await resequenceFrameforwardSubmissionsAdmin();
          onNotify(
            'success',
            summary.totalSubmissions === 0
              ? `Counter reset. Next submission ID will be ${summary.nextReferenceCode}.`
              : `Re-sequenced ${summary.updatedSubmissions} submission(s) and ${summary.updatedParticipations} roster record(s). Next ID: ${summary.nextReferenceCode}.`
          );
          await loadAll(false);
        } catch (err) {
          onNotify('error', parseErr(err));
        } finally {
          setBusyKey(null);
        }
      },
    });
  };

  const handleConfirmResetAllCaptureDetails = async (e: FormEvent) => {
    e.preventDefault();
    if (resetConfirmText.trim().toUpperCase() !== 'RESET') return;
    setBusyKey('reset-ff-all');
    try {
      const summary = await resetAllFrameforwardCaptureDetailsAdmin();
      setResetModalOpen(false);
      setResetConfirmText('');
      setCheckedSubmissionIds([]);
      setActiveReviewId('');
      onNotify(
        'success',
        `Cleared ${summary.deletedSubmissions} capture submission(s) and ${summary.deletedParticipations} workshop assignment(s). Reference IDs reset to start from ${summary.nextReferenceCode}.`
      );
      await loadAll(false);
    } catch (err) {
      onNotify('error', parseErr(err));
    } finally {
      setBusyKey(null);
    }
  };

  const startNewWorkshop = () => {
    setEditingWorkshopId(null);
    setWsTitle('');
    setWsDesc('');
    setWsDate('');
    setWsStart('09:00 AM');
    setWsEnd('01:00 PM');
    setWsVenue('Bandaranayaka Maha Vidyalaya Main Hall, Kegalle');
    setWsImageUrl(FRAMEFORWARD_WORKSHOP_IMAGE_DEFAULT);
    setWsInstructor('');
    setWsCapacity('60');
    setWsStatus('Upcoming');
    setWsInstructions('');
    setWsOrder(String(workshops.length + 1));
    setShowWorkshopForm(true);
  };

  const startEditWorkshop = (w: FrameforwardWorkshop) => {
    setEditingWorkshopId(w.id);
    setWsTitle(w.title);
    setWsDesc(w.description);
    setWsDate(w.workshopDate);
    setWsStart(w.startTime);
    setWsEnd(w.endTime);
    setWsVenue(w.venue);
    setWsImageUrl(w.imageUrl || FRAMEFORWARD_WORKSHOP_IMAGE_DEFAULT);
    setWsInstructor(w.instructor);
    setWsCapacity(String(w.capacity ?? 0));
    setWsStatus(w.status);
    setWsInstructions(w.additionalInstructions);
    setWsOrder(String(w.displayOrder ?? 1));
    setShowWorkshopForm(true);
  };

  const handleSaveWorkshop = async (e: FormEvent) => {
    e.preventDefault();
    setBusyKey('save-workshop');
    try {
      const saved = await upsertFrameforwardWorkshopAdmin({
        id: editingWorkshopId || '',
        title: wsTitle,
        description: wsDesc,
        workshopDate: wsDate,
        startTime: wsStart,
        endTime: wsEnd,
        venue: wsVenue,
        imageUrl: wsImageUrl,
        instructor: wsInstructor,
        capacity: Number(wsCapacity) || 0,
        status: wsStatus,
        additionalInstructions: wsInstructions,
        displayOrder: Number(wsOrder) || 1,
      });
      setShowWorkshopForm(false);
      setRosterWorkshopId(saved.id);
      onNotify('success', `Saved workshop "${saved.title}".`);
      await loadAll(false);
    } catch (err) {
      onNotify('error', parseErr(err));
    } finally {
      setBusyKey(null);
    }
  };

  const handleUploadWorkshopImage = async (file: File | null) => {
    if (!file) return;
    setBusyKey('upload-ws-img');
    try {
      const ownerId =
        editingWorkshopId ||
        `ws_${Date.now().toString(36)}`.replace(/[^a-zA-Z0-9_-]/g, '');
      const mediaRef = await uploadFrameforwardMediaToFirestore('workshop', ownerId, file);
      setWsImageUrl(mediaRef);
      onNotify('success', 'Workshop image uploaded. Save workshop to publish.');
    } catch (err) {
      onNotify('error', parseErr(err));
    } finally {
      setBusyKey(null);
    }
  };

  const handleArchiveWorkshop = async (w: FrameforwardWorkshop) => {
    setBusyKey(`arch-ws-${w.id}`);
    try {
      await upsertFrameforwardWorkshopAdmin({
        ...w,
        status: w.status === 'Archived' ? 'Upcoming' : 'Archived',
      });
      onNotify(
        'success',
        w.status === 'Archived' ? `Restored "${w.title}".` : `Archived "${w.title}".`
      );
      await loadAll(false);
    } catch (err) {
      onNotify('error', parseErr(err));
    } finally {
      setBusyKey(null);
    }
  };

  const handleRequestDeleteWorkshop = (w: FrameforwardWorkshop) => {
    onConfirm({
      title: 'Delete Workshop',
      message: `Permanently delete "${w.title}" and all linked student attendance/assignment records?`,
      confirmLabel: 'Delete Workshop',
      onConfirm: async () => {
        setBusyKey(`del-ws-${w.id}`);
        try {
          await deleteFrameforwardWorkshopAdmin(w.id);
          onNotify('success', `Deleted workshop "${w.title}".`);
          await loadAll(false);
        } catch (err) {
          onNotify('error', parseErr(err));
        } finally {
          setBusyKey(null);
        }
      },
    });
  };

  const handleSaveRosterRow = async (p: FrameforwardParticipation) => {
    const draft = rosterDrafts[p.id];
    if (!draft) return;
    setBusyKey(`save-roster-${p.id}`);
    try {
      await updateParticipationRecordAdmin({
        participation: p,
        assignmentStatus: draft.assignmentStatus,
        attendanceStatus: draft.attendanceStatus,
        notes: draft.notes,
      });
      onNotify('success', `Saved attendance & status for ${p.referenceCode}.`);
      await loadAll(false);
    } catch (err) {
      onNotify('error', parseErr(err));
    } finally {
      setBusyKey(null);
    }
  };

  const handleRemoveParticipant = (p: FrameforwardParticipation) => {
    onConfirm({
      title: 'Remove Workshop Participant',
      message: `Remove ${p.studentName} (${p.referenceCode}) from this workshop roster?`,
      confirmLabel: 'Remove Participant',
      onConfirm: async () => {
        setBusyKey(`rem-part-${p.id}`);
        try {
          await removeParticipationRecordAdmin(p.id);
          onNotify('success', `Removed ${p.referenceCode} from workshop roster.`);
          await loadAll(false);
        } catch (err) {
          onNotify('error', parseErr(err));
        } finally {
          setBusyKey(null);
        }
      },
    });
  };

  const handleAssignCheckedToWorkshop = async (targetIds: string[]) => {
    const workshop = workshops.find((w) => w.id === targetAssignWorkshopId);
    if (!workshop) {
      onNotify('error', 'Please select a destination workshop.');
      return;
    }
    const targetSubs = submissions.filter((s) => targetIds.includes(s.id));
    if (targetSubs.length === 0) {
      onNotify('error', 'Select at least one selected student to assign.');
      return;
    }

    setBusyKey('assign-workshop');
    try {
      const count = await assignStudentsToWorkshopAdmin({
        workshop,
        submissions: targetSubs,
        existingParticipations: participations,
        assignmentStatus: targetAssignStatus,
      });
      setCheckedSubmissionIds([]);
      onNotify(
        'success',
        count > 0
          ? `Assigned ${count} student(s) to "${workshop.title}".`
          : `Selected student(s) are already assigned to "${workshop.title}".`
      );
      await loadAll(false);
    } catch (err) {
      onNotify('error', parseErr(err));
    } finally {
      setBusyKey(null);
    }
  };

  const handleQuickToggleConfig = async (
    patch: Partial<Pick<FrameforwardConfig, 'visibility' | 'submissionStatus'>>
  ) => {
    const updated: FrameforwardConfig = {
      ...frameforwardConfig,
      ...patch,
    };
    setBusyKey('quick-toggle');
    try {
      await saveFrameforwardConfigAdmin(updated);
      setConfigDraft(updated);
      onNotify(
        'success',
        `${updated.projectName} is now ${
          updated.visibility === 'published' ? 'Published' : 'Hidden'
        } · Submissions ${updated.submissionStatus === 'open' ? 'Open' : 'Closed'}.`
      );
    } catch (err) {
      onNotify('error', parseErr(err));
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setBusyKey('save-settings');
    try {
      await saveFrameforwardConfigAdmin(configDraft);
      onNotify('success', `Saved settings for ${configDraft.projectName}.`);
    } catch (err) {
      onNotify('error', parseErr(err));
    } finally {
      setBusyKey(null);
    }
  };

  const handleUploadCoverImage = async (file: File | null) => {
    if (!file) return;
    setBusyKey('upload-cover');
    try {
      const mediaRef = await uploadFrameforwardMediaToFirestore('cover', 'main', file);
      setConfigDraft((prev) => ({ ...prev, coverImageUrl: mediaRef }));
      onNotify('success', 'Cover image uploaded. Click Save Settings to publish live.');
    } catch (err) {
      onNotify('error', parseErr(err));
    } finally {
      setBusyKey(null);
    }
  };

  const SUB_TABS: { id: FrameforwardSubTab; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'submissions', label: `Submissions (${submissions.length})` },
    { id: 'reviews', label: 'Photograph Reviews' },
    { id: 'workshops', label: `Workshops (${workshops.length})` },
    { id: 'selected', label: `Selected (${metrics.selected})` },
    { id: 'settings', label: 'Project Settings' },
    { id: 'reports', label: 'Reports & Exports' },
  ];

  const activeReviewIndex = activeReviewSubmission
    ? submissions.findIndex((s) => s.id === activeReviewSubmission.id)
    : -1;

  const selectedWorkshopForRoster = workshops.find((w) => w.id === rosterWorkshopId) ?? null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#F4F5F0]/[0.09] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="ix-kicker">InfraX 2027 · Student Photography Initiative</p>
          <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-[#F4F5F0]">
            {projectName} Management
          </h1>
          <p className="mt-1 text-xs text-[#92978F]">
            Visibility:{' '}
            <strong className={frameforwardConfig.visibility === 'published' ? 'text-[#AEDD00]' : 'text-[#F4F5F0]'}>
              {frameforwardConfig.visibility === 'published' ? 'Published' : 'Hidden'}
            </strong>{' '}
            · Submissions:{' '}
            <strong className={frameforwardConfig.submissionStatus === 'open' ? 'text-[#AEDD00]' : 'text-red-300'}>
              {frameforwardConfig.submissionStatus === 'open' ? 'Open' : 'Closed'}
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="/frameforward"
            target="_blank"
            rel="noopener noreferrer"
            className="ix-btn-secondary rounded-lg px-3.5 py-2 text-xs"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>Open Public Page</span>
          </a>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadAll(true)}
            className="ix-btn-secondary rounded-lg px-3.5 py-2 text-xs disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Loading...' : 'Refresh Data'}</span>
          </button>
        </div>
      </div>

      {/* Sub-tab Strip */}
      <div className="flex flex-wrap gap-2">
        {SUB_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`rounded-lg border px-3.5 py-2 font-sans text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              subTab === t.id
                ? 'border-[#AEDD00] bg-[#AEDD00] text-[#080A08]'
                : 'border-[#F4F5F0]/[0.14] bg-[#151715] text-[#92978F] hover:border-[#F4F5F0]/30 hover:text-[#F4F5F0]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. OVERVIEW */}
      {subTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-5">
              <p className="text-xs font-medium text-[#92978F]">Total Submissions</p>
              <p className="mt-2 font-display text-3xl font-bold text-[#F4F5F0] tabular-nums">
                {metrics.total}
              </p>
              <p className="mt-1 text-xs text-[#92978F]">
                {metrics.received} newly received awaiting review
              </p>
            </div>

            <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-5">
              <p className="text-xs font-medium text-[#92978F]">Under Review &amp; Shortlisted</p>
              <p className="mt-2 font-display text-3xl font-bold text-[#F4F5F0] tabular-nums">
                {metrics.underReview + metrics.shortlisted}
              </p>
              <p className="mt-1 text-xs text-[#92978F]">
                {metrics.underReview} under review · {metrics.shortlisted} shortlisted
              </p>
            </div>

            <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-5">
              <p className="text-xs font-medium text-[#92978F]">Selected Participants</p>
              <p className="mt-2 font-display text-3xl font-bold text-[#AEDD00] tabular-nums">
                {metrics.selected}
              </p>
              <p className="mt-1 text-xs text-[#92978F]">
                {metrics.activeWorkshops} active workshop(s) · First: {frameforwardConfig.firstWorkshopDate}
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-5">
              <div>
                <p className="ix-kicker text-[11px]">Programme Visibility</p>
                <h2 className="mt-1.5 font-display text-lg font-semibold text-[#F4F5F0]">
                  {frameforwardConfig.visibility === 'published'
                    ? `${projectName} is Published Live`
                    : `${projectName} is Hidden from Public`}
                </h2>
                <p className="mt-1 text-xs text-[#92978F]">
                  Controls navigation bar, homepage section, footer link, and /frameforward route access.
                </p>
              </div>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  disabled={busyKey === 'quick-toggle'}
                  onClick={() =>
                    void handleQuickToggleConfig({
                      visibility:
                        frameforwardConfig.visibility === 'published' ? 'hidden' : 'published',
                    })
                  }
                  className="ix-btn-secondary rounded-lg px-4 py-2 text-xs"
                >
                  {frameforwardConfig.visibility === 'published' ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" />
                      <span>Hide Programme</span>
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5 text-[#AEDD00]" />
                      <span>Publish Live</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-5">
              <div>
                <p className="ix-kicker text-[11px]">Submission Intake</p>
                <h2 className="mt-1.5 font-display text-lg font-semibold text-[#F4F5F0]">
                  {frameforwardConfig.submissionStatus === 'open'
                    ? 'Accepting Student Submissions'
                    : 'Submissions Closed'}
                </h2>
                <p className="mt-1 text-xs text-[#92978F]">
                  Deadline: {frameforwardConfig.submissionDeadline || 'TBA'} · Max{' '}
                  {frameforwardConfig.maxPhotographs} photos per student.
                </p>
              </div>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  disabled={busyKey === 'quick-toggle'}
                  onClick={() =>
                    void handleQuickToggleConfig({
                      submissionStatus:
                        frameforwardConfig.submissionStatus === 'open' ? 'closed' : 'open',
                    })
                  }
                  className="ix-btn-secondary rounded-lg px-4 py-2 text-xs"
                >
                  {frameforwardConfig.submissionStatus === 'open' ? (
                    <>
                      <Lock className="h-3.5 w-3.5" />
                      <span>Close Submissions</span>
                    </>
                  ) : (
                    <>
                      <Unlock className="h-3.5 w-3.5 text-[#AEDD00]" />
                      <span>Open Submissions</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setSubTab('submissions')}
              className="ix-btn-primary rounded-lg px-4 py-2.5 text-xs"
            >
              <Users className="h-3.5 w-3.5" />
              <span>Browse All Submissions</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('workshops')}
              className="ix-btn-secondary rounded-lg px-4 py-2.5 text-xs"
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>Manage Workshops &amp; Attendance</span>
            </button>
            <button
              type="button"
              onClick={() => exportAllSubmissionsCsv(submissions, projectName)}
              className="ix-btn-secondary rounded-lg px-4 py-2.5 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export All Submissions CSV</span>
            </button>
          </div>

          {/* Testing & ID Maintenance */}
          <div className="rounded-xl border border-red-500/35 bg-[#151715] p-6">
            <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-red-500/35 bg-red-950/40 text-red-400">
                  <ShieldAlert className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-red-400">
                    Capture Details &amp; ID Maintenance
                  </p>
                  <h2 className="mt-0.5 font-display text-base font-semibold text-[#F4F5F0]">
                    Reset Dummy Submissions or Re-sequence IDs
                  </h2>
                  <p className="mt-1 max-w-2xl font-sans text-xs leading-relaxed text-[#92978F]">
                    Next generated capture ID:{' '}
                    <strong className="text-[#AEDD00] tabular-nums">
                      {counterStatus.nextReferenceCode}
                    </strong>{' '}
                    ({counterStatus.lastSequence} issued so far). Re-sequence existing entries to
                    fix gaps from deleted tests, or reset all capture details to start cleanly at{' '}
                    <strong className="text-[#F4F5F0] tabular-nums">FF-2027-0001</strong>. Workshops
                    and settings remain untouched.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={handleRequestResequenceIds}
                  className="ix-btn-secondary rounded-lg px-4 py-2.5 text-xs disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5 text-[#AEDD00]" />
                  <span>Re-sequence IDs</span>
                </button>
                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={() => {
                    setResetConfirmText('');
                    setResetModalOpen(true);
                  }}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-red-500/50 bg-red-950/50 px-4 py-2.5 font-sans text-xs font-bold tracking-wide text-red-200 transition-colors hover:border-red-400 hover:bg-red-600 hover:text-white disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset Capture Details &amp; IDs</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. SUBMISSIONS LIST */}
      {subTab === 'submissions' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center gap-3 text-[#92978F]">
              <span>
                Next Capture ID:{' '}
                <strong className="text-[#AEDD00] tabular-nums">
                  {counterStatus.nextReferenceCode}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{submissions.length} total capture record(s)</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={handleRequestResequenceIds}
                className="ix-btn-secondary min-h-[34px] rounded-md px-3 py-1.5 text-xs disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5 text-[#AEDD00]" />
                <span>Re-sequence IDs</span>
              </button>
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() => {
                  setResetConfirmText('');
                  setResetModalOpen(true);
                }}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-red-500/45 bg-red-950/40 px-3 py-1.5 text-xs font-semibold text-red-200 transition-colors hover:border-red-400 hover:bg-red-600 hover:text-white disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset All &amp; Counter</span>
              </button>
            </div>
          </div>
          <div className="grid gap-3 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-4 sm:grid-cols-2 lg:grid-cols-6">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-[#92978F]" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search ID (FF-2027-...), name, phone..."
                className="ix-input pl-9 text-xs"
              />
            </div>

            <select
              value={gradeFilter}
              onChange={(e) => setGradeFilter(e.target.value)}
              className="ix-input text-xs"
              aria-label="Filter by grade"
            >
              <option value="all">All Eligible Grades (8–13)</option>
              {GRADE_OPTIONS.map((g) => (
                <option key={g} value={String(g)}>
                  Grade {g}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="ix-input text-xs"
              aria-label="Filter by status"
            >
              <option value="all">All Statuses</option>
              {SUBMISSION_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as 'newest' | 'oldest' | 'ref')}
              className="ix-input text-xs"
              aria-label="Sort submissions"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="ref">Reference ID</option>
            </select>

            <div className="flex gap-2">
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                aria-label="From date"
                className="ix-input px-2 text-xs"
              />
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                aria-label="To date"
                className="ix-input px-2 text-xs"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715]">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#F4F5F0]/[0.09] bg-[#1B1E1B] text-[#92978F]">
                  <th className="px-4 py-3 font-semibold">Reference ID</th>
                  <th className="px-4 py-3 font-semibold">Student</th>
                  <th className="px-4 py-3 font-semibold">Grade</th>
                  <th className="px-4 py-3 font-semibold">Contact</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Submitted</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4F5F0]/[0.08]">
                {paginatedSubmissions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-[#92978F]">
                      No student submissions match the current filters.
                    </td>
                  </tr>
                ) : (
                  paginatedSubmissions.map((sub) => {
                    const driveCheck = validateGoogleDriveFolderUrl(sub.driveFolderUrl);
                    return (
                      <tr key={sub.id} className="hover:bg-[#1B1E1B]/70">
                        <td className="px-4 py-3 font-semibold text-[#AEDD00] tabular-nums whitespace-nowrap">
                          {sub.referenceCode}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#F4F5F0]">{sub.fullName}</p>
                          {sub.email && <p className="text-[11px] text-[#92978F]">{sub.email}</p>}
                        </td>
                        <td className="px-4 py-3 text-[#D1D4CC] whitespace-nowrap">
                          Grade {sub.grade}
                        </td>
                        <td className="px-4 py-3 text-[#D1D4CC] tabular-nums whitespace-nowrap">
                          {sub.contactNumber}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className={`font-semibold ${getStatusAccent(sub.status)}`}>
                            {sub.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-[#92978F] whitespace-nowrap">
                          {formatFirestoreTimestamp(sub.submittedAt) || 'Pending sync'}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            {driveCheck.valid && (
                              <a
                                href={driveCheck.normalizedUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="rounded-md border border-[#F4F5F0]/14 bg-[#080A08] px-2.5 py-1.5 text-[11px] font-semibold text-[#D1D4CC] hover:border-[#AEDD00]/60 hover:text-[#AEDD00]"
                              >
                                Drive ↗
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => handleOpenReview(sub)}
                              className="rounded-md border border-[#AEDD00]/45 bg-[#AEDD00]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#AEDD00] hover:bg-[#AEDD00] hover:text-[#080A08]"
                            >
                              Review
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {filteredSubmissions.length > PAGE_SIZE && (
            <div className="flex items-center justify-between text-xs text-[#92978F]">
              <span className="tabular-nums">
                Showing {(currentPage - 1) * PAGE_SIZE + 1}–
                {Math.min(currentPage * PAGE_SIZE, filteredSubmissions.length)} of{' '}
                {filteredSubmissions.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="ix-btn-secondary min-h-[34px] rounded-md px-3 py-1 text-xs disabled:opacity-40"
                >
                  Prev
                </button>
                <span className="px-2 tabular-nums">
                  {currentPage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="ix-btn-secondary min-h-[34px] rounded-md px-3 py-1 text-xs disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. PHOTOGRAPH REVIEWS WORKSPACE */}
      {subTab === 'reviews' && (
        <div className="space-y-5">
          {!activeReviewSubmission ? (
            <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-8 text-center text-sm text-[#92978F]">
              No submissions have been received yet.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-4">
                <div className="flex items-center gap-3">
                  <select
                    value={activeReviewSubmission.id}
                    onChange={(e) => setActiveReviewId(e.target.value)}
                    aria-label="Select submission to review"
                    className="ix-input min-w-[260px] text-xs"
                  >
                    {submissions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.referenceCode} — {s.fullName} (Grade {s.grade}) [{s.status}]
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={activeReviewIndex <= 0}
                    onClick={() =>
                      activeReviewIndex > 0 &&
                      setActiveReviewId(submissions[activeReviewIndex - 1].id)
                    }
                    className="ix-btn-secondary min-h-[36px] px-3 py-1.5 text-xs disabled:opacity-40"
                  >
                    ← Previous
                  </button>
                  <button
                    type="button"
                    disabled={activeReviewIndex < 0 || activeReviewIndex >= submissions.length - 1}
                    onClick={() =>
                      activeReviewIndex < submissions.length - 1 &&
                      setActiveReviewId(submissions[activeReviewIndex + 1].id)
                    }
                    className="ix-btn-secondary min-h-[36px] px-3 py-1.5 text-xs disabled:opacity-40"
                  >
                    Next →
                  </button>
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-12">
                {/* Left: Submission & Drive Folder Details */}
                <div className="space-y-5 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-6 lg:col-span-7">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F4F5F0]/[0.09] pb-4">
                    <div>
                      <span className="ix-kicker tabular-nums">
                        {activeReviewSubmission.referenceCode}
                      </span>
                      <h2 className="mt-1 font-display text-2xl font-bold text-[#F4F5F0]">
                        {activeReviewSubmission.fullName}
                      </h2>
                      <p className="mt-0.5 text-xs text-[#92978F]">
                        Grade {activeReviewSubmission.grade} · {activeReviewSubmission.schoolName}
                      </p>
                    </div>
                    <span className={`text-xs font-bold ${getStatusAccent(activeReviewSubmission.status)}`}>
                      {activeReviewSubmission.status}
                    </span>
                  </div>

                  <dl className="grid gap-4 text-xs sm:grid-cols-2">
                    <div>
                      <dt className="text-[#92978F]">Contact Number</dt>
                      <dd className="mt-1 font-semibold text-[#F4F5F0] tabular-nums">
                        {activeReviewSubmission.contactNumber}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#92978F]">Email Address</dt>
                      <dd className="mt-1 font-semibold text-[#F4F5F0]">
                        {activeReviewSubmission.email || 'Not provided'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#92978F]">Submitted At</dt>
                      <dd className="mt-1 text-[#D1D4CC]">
                        {formatFirestoreTimestamp(activeReviewSubmission.submittedAt) || '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#92978F]">Last Reviewed</dt>
                      <dd className="mt-1 text-[#D1D4CC]">
                        {activeReviewSubmission.reviewedBy
                          ? `${activeReviewSubmission.reviewedBy} · ${formatFirestoreTimestamp(
                              activeReviewSubmission.reviewedAt
                            )}`
                          : 'Not yet reviewed'}
                      </dd>
                    </div>
                  </dl>

                  <div className="rounded-lg border border-[#F4F5F0]/[0.08] bg-[#080A08] p-4">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#92978F]">
                      Student Photo Description
                    </span>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#D1D4CC]">
                      {activeReviewSubmission.photoDescription || 'No description provided.'}
                    </p>
                  </div>

                  <div className="rounded-lg border border-[#AEDD00]/35 bg-[#080A08] p-4">
                    <span className="ix-kicker block text-[11px]">
                      Submitted Google Drive Folder
                    </span>
                    <p className="mt-1 truncate text-xs text-[#92978F]">
                      {activeReviewSubmission.driveFolderUrl}
                    </p>
                    {validateGoogleDriveFolderUrl(activeReviewSubmission.driveFolderUrl).valid && (
                      <a
                        href={activeReviewSubmission.driveFolderUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ix-btn-primary mt-3 inline-flex rounded-lg px-4 py-2 text-xs"
                      >
                        <FolderOpen className="h-4 w-4" />
                        <span>Open Google Drive Folder</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                </div>

                {/* Right: Committee Review Decision Form */}
                <form
                  onSubmit={handleSaveReview}
                  className="flex flex-col justify-between space-y-5 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-6 lg:col-span-5"
                >
                  <div className="space-y-4">
                    <div>
                      <p className="ix-kicker text-[11px]">Committee Decision</p>
                      <h3 className="mt-1 font-display text-lg font-semibold text-[#F4F5F0]">
                        Review &amp; Selection Status
                      </h3>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#D1D4CC]">
                        Submission Status
                      </label>
                      <select
                        value={reviewStatus}
                        onChange={(e) =>
                          setReviewStatus(e.target.value as FrameforwardSubmissionStatus)
                        }
                        className="ix-input mt-1.5 text-sm"
                      >
                        {SUBMISSION_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#D1D4CC]">
                        Internal Reviewer Notes{' '}
                        <span className="text-[#92978F]">(Committee Only — Not Public)</span>
                      </label>
                      <textarea
                        rows={5}
                        maxLength={1000}
                        value={reviewNotes}
                        onChange={(e) => setReviewNotes(e.target.value)}
                        placeholder="Record observations on framing, lighting, story, or workshop fit..."
                        className="ix-input mt-1.5 min-h-[120px] py-2.5 text-sm"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F4F5F0]/[0.09] pt-4">
                    <button
                      type="button"
                      disabled={busyKey === `del-sub-${activeReviewSubmission.id}`}
                      onClick={() => handleRequestDeleteSubmission(activeReviewSubmission)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/35 px-3 py-2 text-xs font-semibold text-red-300 hover:border-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>

                    <button
                      type="submit"
                      disabled={busyKey === 'save-review'}
                      className="ix-btn-primary rounded-lg px-5 py-2.5 text-xs disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{busyKey === 'save-review' ? 'Saving...' : 'Save Review'}</span>
                    </button>
                  </div>
                </form>
              </div>
            </>
          )}
        </div>
      )}

      {/* 4. WORKSHOPS & ATTENDANCE ROSTER */}
      {subTab === 'workshops' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#F4F5F0]">
                Workshops &amp; Participant Rosters
              </h2>
              <p className="text-xs text-[#92978F]">
                Create, edit, archive workshops and track participant confirmation &amp; attendance.
              </p>
            </div>
            <button
              type="button"
              onClick={startNewWorkshop}
              className="ix-btn-primary rounded-lg px-4 py-2 text-xs"
            >
              <Plus className="h-4 w-4" />
              <span>Create Workshop</span>
            </button>
          </div>

          {showWorkshopForm && (
            <form
              onSubmit={handleSaveWorkshop}
              className="space-y-5 rounded-xl border border-[#AEDD00]/35 bg-[#151715] p-6"
            >
              <div className="flex items-center justify-between border-b border-[#F4F5F0]/[0.09] pb-3">
                <h3 className="font-display text-lg font-semibold text-[#F4F5F0]">
                  {editingWorkshopId ? 'Edit Workshop' : 'Create New Workshop'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowWorkshopForm(false)}
                  className="text-xs text-[#92978F] hover:text-[#F4F5F0]"
                >
                  Cancel
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#D1D4CC]">
                    Workshop Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={wsTitle}
                    onChange={(e) => setWsTitle(e.target.value)}
                    placeholder="e.g. Photography Workshop – 02"
                    className="ix-input mt-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#D1D4CC]">Status</label>
                  <select
                    value={wsStatus}
                    onChange={(e) => setWsStatus(e.target.value as FrameforwardWorkshopStatus)}
                    className="ix-input mt-1.5 text-sm"
                  >
                    {WORKSHOP_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#D1D4CC]">
                    Workshop Date *
                  </label>
                  <input
                    type="text"
                    required
                    value={wsDate}
                    onChange={(e) => setWsDate(e.target.value)}
                    placeholder="e.g. 25 January 2027"
                    className="ix-input mt-1.5 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#D1D4CC]">Start Time</label>
                    <input
                      type="text"
                      value={wsStart}
                      onChange={(e) => setWsStart(e.target.value)}
                      placeholder="09:00 AM"
                      className="ix-input mt-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#D1D4CC]">End Time</label>
                    <input
                      type="text"
                      value={wsEnd}
                      onChange={(e) => setWsEnd(e.target.value)}
                      placeholder="01:00 PM"
                      className="ix-input mt-1.5 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#D1D4CC]">Venue *</label>
                  <input
                    type="text"
                    required
                    value={wsVenue}
                    onChange={(e) => setWsVenue(e.target.value)}
                    className="ix-input mt-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#D1D4CC]">
                    Instructor / Mentor
                  </label>
                  <input
                    type="text"
                    value={wsInstructor}
                    onChange={(e) => setWsInstructor(e.target.value)}
                    className="ix-input mt-1.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#D1D4CC]">
                    Capacity (Students)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={5000}
                    value={wsCapacity}
                    onChange={(e) => setWsCapacity(e.target.value)}
                    className="ix-input mt-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#D1D4CC]">
                    Display Order
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={wsOrder}
                    onChange={(e) => setWsOrder(e.target.value)}
                    className="ix-input mt-1.5 text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#D1D4CC]">
                    Workshop Cover Image (URL or Upload)
                  </label>
                  <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      value={wsImageUrl}
                      onChange={(e) => setWsImageUrl(e.target.value)}
                      className="ix-input flex-1 text-xs"
                    />
                    <label className="ix-btn-secondary cursor-pointer rounded-lg px-4 py-2 text-xs">
                      <span>{busyKey === 'upload-ws-img' ? 'Uploading...' : 'Upload Image'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/svg+xml"
                        className="sr-only"
                        onChange={(e) => void handleUploadWorkshopImage(e.target.files?.[0] ?? null)}
                      />
                    </label>
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#D1D4CC]">Description</label>
                  <textarea
                    rows={3}
                    value={wsDesc}
                    onChange={(e) => setWsDesc(e.target.value)}
                    className="ix-input mt-1.5 min-h-[84px] py-2 text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#D1D4CC]">
                    Additional Participant Instructions
                  </label>
                  <textarea
                    rows={2}
                    value={wsInstructions}
                    onChange={(e) => setWsInstructions(e.target.value)}
                    className="ix-input mt-1.5 min-h-[70px] py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 border-t border-[#F4F5F0]/[0.09] pt-4">
                <button
                  type="button"
                  onClick={() => setShowWorkshopForm(false)}
                  className="ix-btn-secondary rounded-lg px-4 py-2 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyKey === 'save-workshop'}
                  className="ix-btn-primary rounded-lg px-5 py-2 text-xs"
                >
                  {busyKey === 'save-workshop' ? 'Saving...' : 'Save Workshop'}
                </button>
              </div>
            </form>
          )}

          {/* Workshop Cards */}
          <div className="grid gap-4 md:grid-cols-2">
            {workshops.map((w) => {
              const assignedCount = participations.filter(
                (p) => p.workshopId === w.id && p.assignmentStatus !== 'Removed'
              ).length;
              const isSelectedRoster = rosterWorkshopId === w.id;
              return (
                <div
                  key={w.id}
                  className={`rounded-xl border bg-[#151715] p-5 ${
                    isSelectedRoster ? 'border-[#AEDD00]/60' : 'border-[#F4F5F0]/[0.09]'
                  }`}
                >
                  <div className="flex items-start gap-4">
                    <div className="h-20 w-28 shrink-0 overflow-hidden rounded-lg border border-[#F4F5F0]/10 bg-[#080A08]">
                      <FrameforwardImage src={w.imageUrl} alt={w.title} fallbackLabel={w.title} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="ix-kicker text-[11px]">{w.status}</span>
                        <span className="text-xs text-[#92978F] tabular-nums">
                          {assignedCount} assigned
                        </span>
                      </div>
                      <h3 className="mt-1 truncate font-display text-base font-bold text-[#F4F5F0]">
                        {w.title}
                      </h3>
                      <p className="mt-0.5 text-xs text-[#D1D4CC] tabular-nums">
                        {w.workshopDate} · {[w.startTime, w.endTime].filter(Boolean).join(' – ')}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-[#92978F]">{w.venue}</p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2 border-t border-[#F4F5F0]/[0.08] pt-3">
                    <button
                      type="button"
                      onClick={() => setRosterWorkshopId(w.id)}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                        isSelectedRoster
                          ? 'bg-[#AEDD00] text-[#080A08]'
                          : 'border border-[#AEDD00]/40 bg-[#080A08] text-[#AEDD00]'
                      }`}
                    >
                      Roster &amp; Attendance ({assignedCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => startEditWorkshop(w)}
                      className="inline-flex items-center gap-1 rounded-md border border-[#F4F5F0]/14 px-2.5 py-1.5 text-xs font-semibold text-[#D1D4CC] hover:text-[#F4F5F0]"
                    >
                      <Edit3 className="h-3 w-3" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyKey === `arch-ws-${w.id}`}
                      onClick={() => void handleArchiveWorkshop(w)}
                      className="rounded-md border border-[#F4F5F0]/14 px-2.5 py-1.5 text-xs font-semibold text-[#92978F] hover:text-[#F4F5F0]"
                    >
                      {w.status === 'Archived' ? 'Restore' : 'Archive'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRequestDeleteWorkshop(w)}
                      className="rounded-md border border-red-500/30 px-2.5 py-1.5 text-xs font-semibold text-red-300 hover:border-red-400"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Roster & Attendance Table for Selected Workshop */}
          {selectedWorkshopForRoster && (
            <div className="space-y-4 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-5 sm:p-6">
              <div className="flex flex-col justify-between gap-3 border-b border-[#F4F5F0]/[0.09] pb-4 sm:flex-row sm:items-center">
                <div>
                  <p className="ix-kicker text-[11px]">Workshop Roster &amp; Attendance</p>
                  <h3 className="mt-1 font-display text-lg font-semibold text-[#F4F5F0]">
                    {selectedWorkshopForRoster.title} ({selectedWorkshopForRoster.workshopDate})
                  </h3>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      exportWorkshopParticipantsCsv(
                        selectedWorkshopForRoster,
                        participations,
                        projectName
                      )
                    }
                    className="ix-btn-secondary min-h-[36px] rounded-md px-3 py-1.5 text-xs"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Participants CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportWorkshopAttendanceCsv(
                        selectedWorkshopForRoster,
                        participations,
                        projectName
                      )
                    }
                    className="ix-btn-secondary min-h-[36px] rounded-md px-3 py-1.5 text-xs"
                  >
                    <ClipboardCheck className="h-3.5 w-3.5" />
                    <span>Attendance Sheet CSV</span>
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#F4F5F0]/[0.09] text-[#92978F]">
                      <th className="py-2.5 pr-3 font-semibold">Ref ID</th>
                      <th className="py-2.5 pr-3 font-semibold">Student</th>
                      <th className="py-2.5 pr-3 font-semibold">Assignment</th>
                      <th className="py-2.5 pr-3 font-semibold">Attendance</th>
                      <th className="py-2.5 pr-3 font-semibold">Notes</th>
                      <th className="py-2.5 text-right font-semibold">Save / Remove</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F4F5F0]/[0.07]">
                    {rosterParticipations.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-[#92978F]">
                          No students assigned to this workshop yet. Assign Selected students from
                          the &ldquo;Selected&rdquo; tab.
                        </td>
                      </tr>
                    ) : (
                      rosterParticipations.map((p) => {
                        const draft = rosterDrafts[p.id] ?? {
                          assignmentStatus: p.assignmentStatus,
                          attendanceStatus: p.attendanceStatus,
                          notes: p.notes ?? '',
                        };
                        return (
                          <tr key={p.id}>
                            <td className="py-3 pr-3 font-semibold text-[#AEDD00] tabular-nums whitespace-nowrap">
                              {p.referenceCode}
                            </td>
                            <td className="py-3 pr-3">
                              <p className="font-semibold text-[#F4F5F0]">{p.studentName}</p>
                              <p className="text-[11px] text-[#92978F] tabular-nums">
                                Grade {p.grade} · {p.contactNumber}
                              </p>
                            </td>
                            <td className="py-3 pr-3">
                              <select
                                value={draft.assignmentStatus}
                                onChange={(e) =>
                                  setRosterDrafts((prev) => ({
                                    ...prev,
                                    [p.id]: {
                                      ...draft,
                                      assignmentStatus: e.target
                                        .value as FrameforwardAssignmentStatus,
                                    },
                                  }))
                                }
                                className="ix-input min-h-[36px] py-1 text-xs"
                              >
                                {ASSIGNMENT_STATUSES.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-3 pr-3">
                              <select
                                value={draft.attendanceStatus}
                                onChange={(e) =>
                                  setRosterDrafts((prev) => ({
                                    ...prev,
                                    [p.id]: {
                                      ...draft,
                                      attendanceStatus: e.target
                                        .value as FrameforwardAttendanceStatus,
                                    },
                                  }))
                                }
                                className="ix-input min-h-[36px] py-1 text-xs"
                              >
                                {ATTENDANCE_STATUSES.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-3 pr-3">
                              <input
                                type="text"
                                value={draft.notes}
                                onChange={(e) =>
                                  setRosterDrafts((prev) => ({
                                    ...prev,
                                    [p.id]: { ...draft, notes: e.target.value },
                                  }))
                                }
                                placeholder="Notes..."
                                className="ix-input min-h-[36px] min-w-[140px] py-1 text-xs"
                              />
                            </td>
                            <td className="py-3 text-right whitespace-nowrap">
                              <div className="inline-flex gap-2">
                                <button
                                  type="button"
                                  disabled={busyKey === `save-roster-${p.id}`}
                                  onClick={() => void handleSaveRosterRow(p)}
                                  className="rounded-md bg-[#AEDD00] px-2.5 py-1.5 text-[11px] font-semibold text-[#080A08]"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveParticipant(p)}
                                  className="rounded-md border border-red-500/35 px-2.5 py-1.5 text-[11px] font-semibold text-red-300"
                                >
                                  Remove
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. SELECTED PARTICIPANTS & BATCH ASSIGNMENT */}
      {subTab === 'selected' && (
        <div className="space-y-5">
          <div className="flex flex-col gap-4 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="grid flex-1 gap-3 sm:grid-cols-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-[#92978F]" />
                <input
                  type="text"
                  value={selectedSearch}
                  onChange={(e) => setSelectedSearch(e.target.value)}
                  placeholder="Filter selected students..."
                  className="ix-input pl-9 text-xs"
                />
              </div>
              <select
                value={selectedGradeFilter}
                onChange={(e) => setSelectedGradeFilter(e.target.value)}
                className="ix-input text-xs"
              >
                <option value="all">All Eligible Grades (8–13)</option>
                {GRADE_OPTIONS.map((g) => (
                  <option key={g} value={String(g)}>
                    Grade {g}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={targetAssignWorkshopId}
                onChange={(e) => setTargetAssignWorkshopId(e.target.value)}
                className="ix-input min-w-[200px] flex-1 text-xs"
              >
                {workshops.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.title} ({w.workshopDate})
                  </option>
                ))}
              </select>
              <select
                value={targetAssignStatus}
                onChange={(e) =>
                  setTargetAssignStatus(e.target.value as FrameforwardAssignmentStatus)
                }
                className="ix-input w-36 text-xs"
              >
                <option value="Assigned">Assigned</option>
                <option value="Confirmed">Confirmed</option>
                <option value="Waitlisted">Waitlisted</option>
              </select>
              <button
                type="button"
                disabled={busyKey === 'assign-workshop' || checkedSubmissionIds.length === 0}
                onClick={() => void handleAssignCheckedToWorkshop(checkedSubmissionIds)}
                className="ix-btn-primary rounded-lg px-4 py-2.5 text-xs disabled:opacity-45"
              >
                <UserCheck className="h-3.5 w-3.5" />
                <span>Assign Checked ({checkedSubmissionIds.length})</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715]">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#F4F5F0]/[0.09] bg-[#1B1E1B] text-[#92978F]">
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      aria-label="Select all filtered students"
                      checked={
                        selectedSubmissionsList.length > 0 &&
                        selectedSubmissionsList.every((s) => checkedSubmissionIds.includes(s.id))
                      }
                      onChange={(e) => {
                        if (e.target.checked) {
                          setCheckedSubmissionIds(selectedSubmissionsList.map((s) => s.id));
                        } else {
                          setCheckedSubmissionIds([]);
                        }
                      }}
                      className="accent-[#AEDD00]"
                    />
                  </th>
                  <th className="px-4 py-3 font-semibold">Ref ID</th>
                  <th className="px-4 py-3 font-semibold">Student</th>
                  <th className="px-4 py-3 font-semibold">Contact</th>
                  <th className="px-4 py-3 font-semibold">Assigned Workshops</th>
                  <th className="px-4 py-3 text-right font-semibold">Quick Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4F5F0]/[0.08]">
                {selectedSubmissionsList.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-[#92978F]">
                      No students are marked &ldquo;Selected&rdquo; yet. Review entries in the
                      Photograph Reviews tab and set their status to Selected.
                    </td>
                  </tr>
                ) : (
                  selectedSubmissionsList.map((sub) => {
                    const assigned = participations
                      .filter((p) => p.submissionId === sub.id && p.assignmentStatus !== 'Removed')
                      .map((p) => workshopTitleById.get(p.workshopId) || p.workshopId);

                    const checked = checkedSubmissionIds.includes(sub.id);
                    return (
                      <tr key={sub.id} className="hover:bg-[#1B1E1B]/70">
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setCheckedSubmissionIds((prev) =>
                                e.target.checked
                                  ? [...prev, sub.id]
                                  : prev.filter((id) => id !== sub.id)
                              );
                            }}
                            className="accent-[#AEDD00]"
                          />
                        </td>
                        <td className="px-4 py-3 font-semibold text-[#AEDD00] tabular-nums whitespace-nowrap">
                          {sub.referenceCode}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#F4F5F0]">{sub.fullName}</p>
                          <p className="text-[11px] text-[#92978F]">Grade {sub.grade}</p>
                        </td>
                        <td className="px-4 py-3 text-[#D1D4CC] tabular-nums">
                          <p>{sub.contactNumber}</p>
                          {sub.email && <p className="text-[11px] text-[#92978F]">{sub.email}</p>}
                        </td>
                        <td className="px-4 py-3 text-[#D1D4CC]">
                          {assigned.length > 0 ? assigned.join(' · ') : 'Not yet assigned'}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            disabled={busyKey === 'assign-workshop'}
                            onClick={() => void handleAssignCheckedToWorkshop([sub.id])}
                            className="rounded-md border border-[#AEDD00]/45 bg-[#AEDD00]/10 px-3 py-1.5 text-[11px] font-semibold text-[#AEDD00] hover:bg-[#AEDD00] hover:text-[#080A08]"
                          >
                            Assign to Target
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 6. PROJECT SETTINGS */}
      {subTab === 'settings' && (
        <form
          onSubmit={handleSaveSettings}
          className="space-y-6 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-6 sm:p-8"
        >
          <div className="flex items-center gap-2.5 border-b border-[#F4F5F0]/[0.09] pb-4">
            <Settings className="h-4 w-4 text-[#AEDD00]" />
            <h2 className="font-display text-xl font-semibold text-[#F4F5F0]">
              Initiative Settings &amp; Visibility Controls
            </h2>
          </div>

          {/* Two Independent Status Toggles */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-[#F4F5F0]/[0.1] bg-[#080A08] p-4">
              <span className="text-xs font-semibold text-[#F4F5F0]">Project Visibility</span>
              <p className="mt-1 text-[11px] text-[#92978F]">
                Show or hide {configDraft.projectName} across homepage, navigation, and /frameforward.
              </p>
              <div className="mt-3 flex gap-2">
                {(['published', 'hidden'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setConfigDraft({ ...configDraft, visibility: mode })}
                    className={`rounded-md border px-3.5 py-2 text-xs font-semibold capitalize ${
                      configDraft.visibility === mode
                        ? 'border-[#AEDD00] bg-[#AEDD00] text-[#080A08]'
                        : 'border-[#F4F5F0]/14 bg-[#151715] text-[#92978F]'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-[#F4F5F0]/[0.1] bg-[#080A08] p-4">
              <span className="text-xs font-semibold text-[#F4F5F0]">Submission Intake Status</span>
              <p className="mt-1 text-[11px] text-[#92978F]">
                Open or close the public Google Drive photograph submission form independently.
              </p>
              <div className="mt-3 flex gap-2">
                {(['open', 'closed'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setConfigDraft({ ...configDraft, submissionStatus: mode })}
                    className={`rounded-md border px-3.5 py-2 text-xs font-semibold capitalize ${
                      configDraft.submissionStatus === mode
                        ? 'border-[#AEDD00] bg-[#AEDD00] text-[#080A08]'
                        : 'border-[#F4F5F0]/14 bg-[#151715] text-[#92978F]'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#D1D4CC]">
                Project Name *
              </label>
              <input
                type="text"
                required
                value={configDraft.projectName}
                onChange={(e) => setConfigDraft({ ...configDraft, projectName: e.target.value })}
                className="ix-input mt-1.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#D1D4CC]">Tagline</label>
              <input
                type="text"
                value={configDraft.tagline}
                onChange={(e) => setConfigDraft({ ...configDraft, tagline: e.target.value })}
                className="ix-input mt-1.5 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#D1D4CC]">
                Cover / Banner Image (URL or Upload)
              </label>
              <div className="mt-1.5 grid items-center gap-4 sm:grid-cols-12">
                <div className="aspect-[16/10] overflow-hidden rounded-lg border border-[#F4F5F0]/12 bg-[#080A08] sm:col-span-4">
                  <FrameforwardImage
                    src={configDraft.coverImageUrl}
                    alt="Cover preview"
                    fallbackLabel={configDraft.projectName}
                  />
                </div>
                <div className="space-y-2.5 sm:col-span-8">
                  <input
                    type="text"
                    value={configDraft.coverImageUrl}
                    onChange={(e) =>
                      setConfigDraft({ ...configDraft, coverImageUrl: e.target.value })
                    }
                    className="ix-input text-xs"
                  />
                  <div className="flex flex-wrap gap-2">
                    <label className="ix-btn-secondary min-h-[38px] cursor-pointer rounded-lg px-4 py-1.5 text-xs">
                      <Camera className="h-3.5 w-3.5" />
                      <span>
                        {busyKey === 'upload-cover' ? 'Uploading...' : 'Upload New Cover'}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/svg+xml"
                        className="sr-only"
                        onChange={(e) => void handleUploadCoverImage(e.target.files?.[0] ?? null)}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setConfigDraft({
                          ...configDraft,
                          coverImageUrl: FRAMEFORWARD_COVER_IMAGE_DEFAULT,
                        })
                      }
                      className="ix-btn-ghost min-h-[38px] text-xs"
                    >
                      Reset to Default
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#D1D4CC]">
                Submission Open Label
              </label>
              <input
                type="text"
                value={configDraft.submissionOpenDate}
                onChange={(e) =>
                  setConfigDraft({ ...configDraft, submissionOpenDate: e.target.value })
                }
                className="ix-input mt-1.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#D1D4CC]">
                Submission Deadline
              </label>
              <input
                type="text"
                value={configDraft.submissionDeadline}
                onChange={(e) =>
                  setConfigDraft({ ...configDraft, submissionDeadline: e.target.value })
                }
                className="ix-input mt-1.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#D1D4CC]">
                First Workshop Date
              </label>
              <input
                type="text"
                value={configDraft.firstWorkshopDate}
                onChange={(e) =>
                  setConfigDraft({ ...configDraft, firstWorkshopDate: e.target.value })
                }
                className="ix-input mt-1.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#D1D4CC]">
                Max Photographs Per Submission
              </label>
              <input
                type="number"
                min={1}
                max={10}
                value={configDraft.maxPhotographs}
                onChange={(e) =>
                  setConfigDraft({
                    ...configDraft,
                    maxPhotographs: Math.max(1, Math.min(10, Number(e.target.value) || 3)),
                  })
                }
                className="ix-input mt-1.5 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#D1D4CC]">
                Eligible Grades &amp; Scope Label
              </label>
              <input
                type="text"
                value={configDraft.eligibleGrades}
                onChange={(e) =>
                  setConfigDraft({ ...configDraft, eligibleGrades: e.target.value })
                }
                className="ix-input mt-1.5 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#D1D4CC]">
                Homepage &amp; Initiative Description
              </label>
              <textarea
                rows={3}
                value={configDraft.description}
                onChange={(e) => setConfigDraft({ ...configDraft, description: e.target.value })}
                className="ix-input mt-1.5 min-h-[84px] py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#D1D4CC]">
                Hero Introduction Copy
              </label>
              <textarea
                rows={3}
                value={configDraft.introText}
                onChange={(e) => setConfigDraft({ ...configDraft, introText: e.target.value })}
                className="ix-input mt-1.5 min-h-[84px] py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#D1D4CC]">
                Submission Instructions Summary
              </label>
              <textarea
                rows={2}
                value={configDraft.instructions}
                onChange={(e) => setConfigDraft({ ...configDraft, instructions: e.target.value })}
                className="ix-input mt-1.5 min-h-[70px] py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#D1D4CC]">
                Workshop Programme Summary
              </label>
              <textarea
                rows={2}
                value={configDraft.workshopSummary}
                onChange={(e) =>
                  setConfigDraft({ ...configDraft, workshopSummary: e.target.value })
                }
                className="ix-input mt-1.5 min-h-[70px] py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#D1D4CC]">
                Committee Contact Details
              </label>
              <input
                type="text"
                value={configDraft.contactDetails}
                onChange={(e) =>
                  setConfigDraft({ ...configDraft, contactDetails: e.target.value })
                }
                className="ix-input mt-1.5 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F4F5F0]/[0.09] pt-5">
            <button
              type="button"
              onClick={() => setConfigDraft(DEFAULT_FRAMEFORWARD_CONFIG)}
              className="ix-btn-ghost text-xs"
            >
              Load Default Copy into Form
            </button>
            <button
              type="submit"
              disabled={busyKey === 'save-settings'}
              className="ix-btn-primary rounded-lg px-6 py-2.5 text-xs disabled:opacity-50"
            >
              {busyKey === 'save-settings' ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </form>
      )}

      {/* 7. REPORTS & EXPORTS */}
      {subTab === 'reports' && (
        <div className="grid gap-5 md:grid-cols-2">
          <div className="flex flex-col justify-between rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-6">
            <div>
              <div className="flex items-center gap-2.5 text-[#AEDD00]">
                <FileSpreadsheet className="h-5 w-5" />
                <span className="ix-kicker text-[11px]">Complete Register</span>
              </div>
              <h3 className="mt-2 font-display text-lg font-semibold text-[#F4F5F0]">
                All Submissions Export
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#92978F]">
                Exports all {submissions.length} student photography submissions with reference IDs,
                grades, contacts, Google Drive URLs, review statuses, and reviewer notes.
              </p>
            </div>
            <button
              type="button"
              onClick={() => exportAllSubmissionsCsv(submissions, projectName)}
              className="ix-btn-primary mt-5 rounded-lg px-4 py-2.5 text-xs"
            >
              <Download className="h-4 w-4" />
              <span>Download All Submissions CSV</span>
            </button>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-6">
            <div>
              <div className="flex items-center gap-2.5 text-[#AEDD00]">
                <UserCheck className="h-5 w-5" />
                <span className="ix-kicker text-[11px]">Committee Selection</span>
              </div>
              <h3 className="mt-2 font-display text-lg font-semibold text-[#F4F5F0]">
                Selected Participants Export
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#92978F]">
                Exports all {metrics.selected} students marked Selected along with their assigned
                workshops and contact details.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                exportSelectedParticipantsCsv(submissions, participations, workshops, projectName)
              }
              className="ix-btn-primary mt-5 rounded-lg px-4 py-2.5 text-xs"
            >
              <Download className="h-4 w-4" />
              <span>Download Selected Participants CSV</span>
            </button>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-6 md:col-span-2">
            <div>
              <div className="flex items-center gap-2.5 text-[#AEDD00]">
                <ClipboardCheck className="h-5 w-5" />
                <span className="ix-kicker text-[11px]">Workshop Sheets</span>
              </div>
              <h3 className="mt-2 font-display text-lg font-semibold text-[#F4F5F0]">
                Workshop Participant &amp; Attendance Exports
              </h3>
              <p className="mt-1.5 text-xs text-[#92978F]">
                Choose a workshop to export its participant roster or printable attendance sheet.
              </p>

              <div className="mt-4 max-w-md">
                <select
                  value={reportWorkshopId}
                  onChange={(e) => setReportWorkshopId(e.target.value)}
                  className="ix-input text-xs"
                >
                  {workshops.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.title} ({w.workshopDate})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={!reportWorkshopId}
                onClick={() => {
                  const target = workshops.find((w) => w.id === reportWorkshopId);
                  if (target) {
                    exportWorkshopParticipantsCsv(target, participations, projectName);
                  }
                }}
                className="ix-btn-secondary rounded-lg px-4 py-2.5 text-xs disabled:opacity-45"
              >
                <Download className="h-4 w-4" />
                <span>Export Workshop Participants CSV</span>
              </button>
              <button
                type="button"
                disabled={!reportWorkshopId}
                onClick={() => {
                  const target = workshops.find((w) => w.id === reportWorkshopId);
                  if (target) {
                    exportWorkshopAttendanceCsv(target, participations, projectName);
                  }
                }}
                className="ix-btn-secondary rounded-lg px-4 py-2.5 text-xs disabled:opacity-45"
              >
                <Download className="h-4 w-4" />
                <span>Export Workshop Attendance Sheet CSV</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RESET ALL CAPTURE DETAILS CONFIRMATION MODAL */}
      {resetModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ff-reset-dialog-title"
          className="ix-overlay fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4"
        >
          <form
            onSubmit={handleConfirmResetAllCaptureDetails}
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
                    id="ff-reset-dialog-title"
                    className="mt-0.5 font-display text-xl font-bold text-[#F4F5F0]"
                  >
                    Reset Capture Details &amp; IDs?
                  </h2>
                </div>
              </div>

              <button
                type="button"
                disabled={busyKey === 'reset-ff-all'}
                onClick={() => {
                  setResetModalOpen(false);
                  setResetConfirmText('');
                }}
                aria-label="Close reset dialog"
                className="text-[#92978F] hover:text-[#F4F5F0] disabled:opacity-40"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4 text-xs leading-relaxed text-[#D1D4CC]">
              <p>
                This will permanently delete all{' '}
                <strong className="text-[#F4F5F0] tabular-nums">{submissions.length}</strong>{' '}
                {projectName} student capture submission(s) and{' '}
                <strong className="text-[#F4F5F0] tabular-nums">{participations.length}</strong>{' '}
                linked workshop roster assignment(s), and reset the sequential reference counter so
                the next submission receives{' '}
                <strong className="text-[#AEDD00] tabular-nums">FF-2027-0001</strong>.
              </p>
              <p className="text-[#92978F]">
                Workshops, schedules, cover images, and {projectName} page settings are preserved.
                If you only want to fix numbering gaps without deleting entries, use{' '}
                <strong className="text-[#F4F5F0]">Re-sequence IDs</strong> instead.
              </p>

              <div>
                <label
                  htmlFor="ff-reset-confirm-input"
                  className="block font-medium text-[#F4F5F0]"
                >
                  Type <span className="font-bold text-red-300">RESET</span> to confirm:
                </label>
                <input
                  id="ff-reset-confirm-input"
                  type="text"
                  autoComplete="off"
                  value={resetConfirmText}
                  onChange={(e) => setResetConfirmText(e.target.value)}
                  placeholder="RESET"
                  className="ix-input mt-1.5 text-sm"
                />
              </div>
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-2.5 border-t border-[#F4F5F0]/[0.09] pt-4">
              <button
                type="button"
                disabled={busyKey === 'reset-ff-all'}
                onClick={() => {
                  setResetModalOpen(false);
                  setResetConfirmText('');
                }}
                className="ix-btn-secondary px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  busyKey === 'reset-ff-all' || resetConfirmText.trim().toUpperCase() !== 'RESET'
                }
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-400/70 bg-red-600 px-5 py-2 font-sans text-xs font-semibold text-white transition-colors hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>
                  {busyKey === 'reset-ff-all'
                    ? 'Resetting...'
                    : 'Reset All Capture Details'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
