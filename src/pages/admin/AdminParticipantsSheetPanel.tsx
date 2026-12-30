import {
  AlertCircle,
  Download,
  RefreshCw,
  Search,
  Table2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { PaginationBar } from '../../components/admin/PaginationBar';
import { useSiteData } from '../../context/SiteDataContext';
import {
  fetchAllRegistrationsForAdmin,
  type AdminRegistrationWithEmail,
} from '../../lib/registrationApi';
import { SchoolLogo } from '../../components/common/SchoolLogo';

function csvCell(val: string | number | undefined | null): string {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatCreatedAt(raw: unknown): string {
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

function formatTeamMembersSummary(item: AdminRegistrationWithEmail): string {
  const members = item.registration.teamMembers ?? [];
  if (members.length === 0) return '—';
  return members
    .map((m) =>
      m.roles.length > 0
        ? `${m.name} (G${m.grade}: ${m.roles.join('/')})`
        : `${m.name} (G${m.grade})`
    )
    .join('; ');
}

export function AdminParticipantsSheetPanel() {
  const { competitions } = useSiteData();

  const [rows, setRows] = useState<AdminRegistrationWithEmail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [competitionFilter, setCompetitionFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAllRegistrationsForAdmin();
      setRows(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load registration spreadsheet.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(({ registration: r }) => {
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
  }, [rows, search, competitionFilter, categoryFilter, statusFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, competitionFilter, categoryFilter, statusFilter]);

  const pagedRows = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, currentPage, pageSize]);

  const exportCsvFile = (items: AdminRegistrationWithEmail[], fileName: string) => {
    const headers = [
      'Registration ID',
      'Competition Code',
      'Competition Title',
      'Category',
      'Participation Format',
      'School',
      'Participant / Team Leader',
      'Email',
      'Phone',
      'Grade',
      'Team Name',
      'Team Members & Production Roles',
      'Teacher-in-Charge',
      'Teacher Phone',
      'Teacher Email',
      'Verification Status',
      'Email Delivery Status',
      'Registered At',
    ];

    const lines = items.map((entry) => {
      const r = entry.registration;
      return [
        csvCell(r.registrationCode),
        csvCell(r.competitionCode),
        csvCell(r.competitionTitle),
        csvCell(r.registrationCategory),
        csvCell(r.participationType),
        csvCell(r.schoolName),
        csvCell(r.participantName),
        csvCell(r.participantEmail),
        csvCell(r.participantPhone),
        csvCell(`Grade ${r.participantGrade}`),
        csvCell(r.teamName),
        csvCell(formatTeamMembersSummary(entry)),
        csvCell(r.teacherInCharge?.name),
        csvCell(r.teacherInCharge?.phone),
        csvCell(r.teacherInCharge?.email),
        csvCell(r.status),
        csvCell(entry.emailStatus?.status ?? 'Unknown'),
        csvCell(formatCreatedAt(r.createdAt)),
      ].join(',');
    });

    const csv = `\uFEFF${headers.join(',')}\r\n${lines.join('\r\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', fileName);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#F4F5F0]/[0.09] pb-5">
        <div>
          <p className="ix-kicker">Admin-Only Master Sheet</p>
          <h1 className="mt-1.5 flex items-center gap-2.5 font-display text-3xl font-bold tracking-tight text-[#F4F5F0]">
            <Table2 className="h-7 w-7 text-[#AEDD00]" />
            <span>Participants Sheet</span>
          </h1>
          <p className="mt-1 text-xs text-[#92978F]">
            Structured live view of all MySQL participant registrations with
            paginated inspection and CSV export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadData()}
            className="ix-btn-secondary px-4 py-2 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            disabled={filteredRows.length === 0}
            onClick={() =>
              exportCsvFile(filteredRows, 'infrax-2027-participants-filtered.csv')
            }
            className="ix-btn-secondary px-4 py-2 text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export Filtered ({filteredRows.length})</span>
          </button>

          <button
            type="button"
            disabled={rows.length === 0}
            onClick={() =>
              exportCsvFile(rows, 'infrax-2027-participants-all.csv')
            }
            className="ix-btn-primary px-4 py-2 text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export All CSV ({rows.length})</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-950/30 p-4 text-xs text-red-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
          <span>{error}</span>
        </div>
      )}

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-4 sm:grid-cols-12">
        <div className="relative sm:col-span-4">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#92978F]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ID, name, school, email, team..."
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
            <option value="">All Statuses</option>
            <option value="Pending Verification">Pending Verification</option>
            <option value="Verified">Verified</option>
            <option value="Rejected">Rejected</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      {/* Spreadsheet Table */}
      <div className="overflow-x-auto rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715]">
        <table className="w-full min-w-[1120px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#F4F5F0]/[0.09] bg-[#1B1E1B] font-sans text-xs font-semibold text-[#92978F]">
              <th className="px-3.5 py-3 whitespace-nowrap">Reg ID</th>
              <th className="px-3.5 py-3">Competition</th>
              <th className="px-3.5 py-3">Category</th>
              <th className="px-3.5 py-3">Participant / Leader</th>
              <th className="px-3.5 py-3">School</th>
              <th className="px-3.5 py-3">Grade</th>
              <th className="px-3.5 py-3">Email &amp; Phone</th>
              <th className="px-3.5 py-3">Team / Roles</th>
              <th className="px-3.5 py-3">Teacher-in-Charge</th>
              <th className="px-3.5 py-3">Status</th>
              <th className="px-3.5 py-3">Email</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F4F5F0]/[0.08]">
            {loading && rows.length === 0 ? (
              <tr>
                <td colSpan={11} className="px-4 py-8 text-center text-[#92978F]">
                  Loading sheet rows...
                </td>
              </tr>
            ) : pagedRows.length === 0 ? (
              <tr>
                <td colSpan={11} className="px-4 py-8 text-center text-[#92978F]">
                  No registration rows match your filters.
                </td>
              </tr>
            ) : (
              pagedRows.map((entry) => {
                const { registration: r, emailStatus } = entry;
                return (
                  <tr key={r.id} className="align-top transition-colors hover:bg-[#1B1E1B]/70">
                    <td className="px-3.5 py-3 font-display font-semibold text-[#AEDD00] whitespace-nowrap tabular-nums">
                      {r.registrationCode}
                    </td>
                    <td className="px-3.5 py-3 font-medium text-[#F4F5F0] whitespace-nowrap">
                      {r.competitionTitle}
                    </td>
                    <td className="px-3.5 py-3 text-[#92978F] whitespace-nowrap">
                      {r.registrationCategory}
                    </td>
                    <td className="px-3.5 py-3 font-medium text-[#F4F5F0]">
                      {r.participantName}
                    </td>
                    <td className="px-3.5 py-3 text-[#D1D4CC]">
                      <div className="flex items-center gap-2">
                        <SchoolLogo schoolName={r.schoolName} size="xs" />
                        <span className="truncate">{r.schoolName}</span>
                      </div>
                    </td>
                    <td className="px-3.5 py-3 text-[#92978F] whitespace-nowrap tabular-nums">
                      Grade {r.participantGrade}
                    </td>
                    <td className="px-3.5 py-3 text-[#92978F]">
                      <div className="text-[#F4F5F0]">{r.participantEmail}</div>
                      <div className="tabular-nums">{r.participantPhone}</div>
                    </td>
                    <td className="px-3.5 py-3 text-[#92978F]">
                      {r.participationType === 'Team' ? (
                        <div className="max-w-[240px] space-y-0.5">
                          <div className="font-semibold text-[#F4F5F0]">
                            {r.teamName} ({r.teamMembers.length})
                          </div>
                          <div className="line-clamp-2 text-[11px]">
                            {formatTeamMembersSummary(entry)}
                          </div>
                        </div>
                      ) : (
                        'Individual'
                      )}
                    </td>
                    <td className="px-3.5 py-3 text-[#92978F]">
                      {r.teacherInCharge?.name ? (
                        <div>
                          <div className="text-[#F4F5F0]">{r.teacherInCharge.name}</div>
                          <div className="tabular-nums">
                            {r.teacherInCharge.phone}
                          </div>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-3.5 py-3 whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          r.status === 'Verified'
                            ? 'text-[#AEDD00]'
                            : r.status === 'Rejected' || r.status === 'Cancelled'
                              ? 'text-red-400'
                              : 'text-amber-300'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="px-3.5 py-3 whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          emailStatus?.status === 'Sent'
                            ? 'text-[#AEDD00]'
                            : emailStatus?.status === 'Failed'
                              ? 'text-red-400'
                              : 'text-[#92978F]'
                        }`}
                      >
                        {emailStatus?.status ?? '—'}
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <PaginationBar
        totalItems={filteredRows.length}
        currentPage={currentPage}
        pageSize={pageSize}
        onPageChange={setCurrentPage}
        onPageSizeChange={setPageSize}
        pageSizeOptions={[15, 25, 50]}
        itemLabel="registrations"
      />
    </div>
  );
}
