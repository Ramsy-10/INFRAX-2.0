import {
  AlertCircle,
  Building2,
  Check,
  CheckCircle2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { PaginationBar } from '../../components/admin/PaginationBar';
import { SchoolLogo } from '../../components/common/SchoolLogo';
import {
  addSchoolToDirectory,
  deleteSchoolSafely,
  fetchAllSchoolsForAdmin,
  HOST_SCHOOL_ID,
  seedDefaultSchoolsIfEmpty,
  setSchoolActiveStatus,
  updateSchoolInDirectory,
} from '../../lib/schoolDirectoryFirestore';
import { optimizeSchoolLogoFile } from '../../lib/schoolLogoUpload';
import type { SchoolRecord } from '../../types/infrax';

export function AdminSchoolDirectoryPanel() {
  const [schools, setSchools] = useState<SchoolRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Add school form state
  const [newSchoolName, setNewSchoolName] = useState('');
  const [newLogoFile, setNewLogoFile] = useState<File | null>(null);
  const [newLogoPreview, setNewLogoPreview] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  // Edit modal state
  const [editingSchool, setEditingSchool] = useState<SchoolRecord | null>(null);
  const [editName, setEditName] = useState('');
  const [editLogoFile, setEditLogoFile] = useState<File | null>(null);
  const [editLogoPreview, setEditLogoPreview] = useState<string | null>(null);
  const [removeLogoFlag, setRemoveLogoFlag] = useState(false);

  // Delete confirmation state
  const [confirmDelete, setConfirmDelete] = useState<SchoolRecord | null>(null);

  const loadSchools = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchAllSchoolsForAdmin();
      setSchools(list);
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load school directory.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSchools();
  }, [loadSchools]);

  const filteredSchools = useMemo(() => {
    const q = search.trim().toLowerCase();
    return schools.filter((s) => {
      if (statusFilter === 'active' && !s.isActive) return false;
      if (statusFilter === 'inactive' && s.isActive) return false;
      if (!q) return true;
      return s.name.toLowerCase().includes(q) || s.id.toLowerCase().includes(q);
    });
  }, [schools, search, statusFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter]);

  const pagedSchools = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredSchools.slice(start, start + pageSize);
  }, [filteredSchools, currentPage, pageSize]);

  const handleNewLogoSelected = async (file: File | null) => {
    if (!file) {
      setNewLogoFile(null);
      setNewLogoPreview(null);
      return;
    }
    try {
      const optimized = await optimizeSchoolLogoFile(file);
      setNewLogoFile(file);
      setNewLogoPreview(optimized.previewDataUrl);
      setBanner(null);
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Invalid logo image file.',
      });
    }
  };

  const handleEditLogoSelected = async (file: File | null) => {
    if (!file) {
      setEditLogoFile(null);
      setEditLogoPreview(null);
      return;
    }
    try {
      const optimized = await optimizeSchoolLogoFile(file);
      setEditLogoFile(file);
      setEditLogoPreview(optimized.previewDataUrl);
      setRemoveLogoFlag(false);
      setBanner(null);
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Invalid logo image file.',
      });
    }
  };

  const handleSeedDefaults = async () => {
    setBusyKey('seed-schools');
    setBanner(null);
    try {
      const seeded = await seedDefaultSchoolsIfEmpty();
      await loadSchools();
      setBanner({
        type: 'success',
        text: seeded
          ? 'Seeded Bandaranayaka Maha Vidyalaya and School A–F.'
          : 'School directory already contains records.',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to seed defaults.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleAddSchool = async (e: FormEvent) => {
    e.preventDefault();
    if (!newSchoolName.trim()) {
      setBanner({ type: 'error', text: 'Enter a school name to add.' });
      return;
    }
    setBusyKey('add-school');
    setBanner(null);
    try {
      const created = await addSchoolToDirectory({
        name: newSchoolName,
        logoFile: newLogoFile,
      });
      setNewSchoolName('');
      setNewLogoFile(null);
      setNewLogoPreview(null);
      await loadSchools();
      setBanner({
        type: 'success',
        text: `Added "${created.name}" to the School Directory.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to add school.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingSchool) return;
    setBusyKey(`edit-${editingSchool.id}`);
    setBanner(null);

    try {
      await updateSchoolInDirectory({
        schoolId: editingSchool.id,
        name: editName,
        existingLogoUrl: editingSchool.logoUrl,
        logoFile: editLogoFile,
        removeLogo: removeLogoFlag,
      });
      setEditingSchool(null);
      await loadSchools();
      setBanner({ type: 'success', text: 'School details updated successfully.' });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update school.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleActive = async (school: SchoolRecord) => {
    setBusyKey(`toggle-${school.id}`);
    setBanner(null);
    try {
      await setSchoolActiveStatus(school.id, !school.isActive);
      await loadSchools();
      setBanner({
        type: 'success',
        text: `${school.name} marked ${!school.isActive ? 'Active' : 'Inactive'}.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update school status.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    const target = confirmDelete;
    setConfirmDelete(null);
    setBusyKey(`del-${target.id}`);
    setBanner(null);
    try {
      await deleteSchoolSafely(target);
      await loadSchools();
      setBanner({
        type: 'success',
        text: `Removed "${target.name}" from School Directory.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to remove school.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-5">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#F4F5F0]">
            School Directory &amp; Logo Manager
          </h2>
          <p className="mt-1 text-xs text-[#92978F]">
            Upload school logos/crests to appear site-wide across registration and voting.
            Schools marked Active appear live in the public registration portal.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {schools.length === 0 && (
            <button
              type="button"
              disabled={busyKey === 'seed-schools'}
              onClick={() => void handleSeedDefaults()}
              className="ix-btn-primary px-4 py-2 text-xs"
            >
              Seed Default Schools
            </button>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadSchools()}
            className="ix-btn-secondary px-4 py-2 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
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
          <div className="flex items-start gap-2">
            {banner.type === 'error' ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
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

      {/* Add New School Form with Logo Upload Support */}
      <form
        onSubmit={handleAddSchool}
        className="flex flex-col gap-4 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-5 sm:flex-row sm:items-center"
      >
        <div className="flex flex-1 items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#F4F5F0]/[0.16] bg-[#080A08]">
            {newLogoPreview ? (
              <img src={newLogoPreview} alt="Logo preview" className="h-full w-full object-contain p-1" />
            ) : (
              <Building2 className="h-5 w-5 text-[#92978F]" />
            )}
          </div>
          <input
            type="text"
            maxLength={140}
            value={newSchoolName}
            onChange={(e) => setNewSchoolName(e.target.value)}
            placeholder="Add invited school (e.g. Kegalu Vidyalaya)"
            className="min-h-[42px] flex-1 rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3.5 py-2 text-xs text-[#F4F5F0] placeholder:text-[#92978F]/60 focus:border-[#AEDD00] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-lg border border-[#F4F5F0]/[0.16] bg-[#080A08] px-4 py-2 font-sans text-xs font-semibold text-[#F4F5F0] transition-colors hover:border-[#AEDD00] hover:text-[#AEDD00]">
            <Upload className="h-3.5 w-3.5" />
            <span>{newLogoFile ? 'Change Logo' : 'Upload Crest'}</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml"
              className="sr-only"
              onChange={(e) => void handleNewLogoSelected(e.target.files?.[0] ?? null)}
            />
          </label>

          {newLogoFile && (
            <button
              type="button"
              onClick={() => {
                setNewLogoFile(null);
                setNewLogoPreview(null);
              }}
              className="text-xs text-[#92978F] hover:text-[#F4F5F0]"
            >
              Remove
            </button>
          )}

          <button
            type="submit"
            disabled={busyKey === 'add-school'}
            className="ix-btn-primary inline-flex min-h-[42px] items-center justify-center gap-1.5 px-6 py-2 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{busyKey === 'add-school' ? 'Adding...' : 'Add School'}</span>
          </button>
        </div>
      </form>

      {/* Search & Status Filter */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-4 sm:grid-cols-12">
        <div className="relative sm:col-span-8">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#92978F]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search schools..."
            className="min-h-[38px] w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] py-1.5 pr-3 pl-9 text-xs text-[#F4F5F0] placeholder:text-[#92978F]/60 focus:border-[#AEDD00] focus:outline-none"
          />
        </div>
        <div className="sm:col-span-4">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
            className="min-h-[38px] w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-1.5 text-xs text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
          >
            <option value="all">All Schools ({schools.length})</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </select>
        </div>
      </div>

      {/* Schools Table */}
      <div className="overflow-x-auto rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715]">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#F4F5F0]/[0.09] bg-[#1B1E1B] font-sans text-xs font-semibold text-[#92978F]">
              <th className="px-4 py-3">School Name</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F4F5F0]/[0.08]">
            {loading && schools.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-[#92978F]">
                  Loading schools...
                </td>
              </tr>
            ) : pagedSchools.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-[#92978F]">
                  No schools found matching your filter.
                </td>
              </tr>
            ) : (
              pagedSchools.map((school) => {
                const isHost = school.isHostSchool || school.id === HOST_SCHOOL_ID;

                return (
                  <tr key={school.id} className="transition-colors hover:bg-[#1B1E1B]/70">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <SchoolLogo logoUrl={school.logoUrl} schoolName={school.name} size="sm" />
                          <div>
                            <span className="font-semibold text-[#F4F5F0]">{school.name}</span>
                            {school.logoUrl && (
                              <span
                                className={`ml-2 rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${
                                  school.logoUrl.startsWith('firestore-media://')
                                    ? 'border-amber-400/35 bg-amber-400/10 text-amber-300'
                                    : 'border-[#AEDD00]/25 bg-[#AEDD00]/10 text-[#AEDD00]'
                                }`}
                              >
                                {school.logoUrl.startsWith('firestore-media://')
                                  ? 'Legacy Crest — Re-upload to Persist'
                                  : 'Stored Crest'}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-[#92978F]">
                        {isHost ? (
                          <span className="font-semibold text-[#AEDD00]">
                            Host School (Intra-School)
                          </span>
                        ) : (
                          'Invited School (Inter-School)'
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`font-semibold ${
                            school.isActive ? 'text-[#AEDD00]' : 'text-red-400'
                          }`}
                        >
                          {school.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSchool(school);
                              setEditName(school.name);
                              setEditLogoFile(null);
                              setRemoveLogoFlag(false);
                              setEditLogoPreview(
                                school.logoUrl && !school.logoUrl.startsWith('firestore-media://')
                                  ? school.logoUrl
                                  : null
                              );
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-2.5 py-1.5 text-[#F4F5F0] transition-colors hover:border-[#AEDD00] hover:text-[#AEDD00]"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>Edit &amp; Logo</span>
                          </button>

                        <button
                          type="button"
                          disabled={busyKey === `toggle-${school.id}` || isHost}
                          title={
                            isHost
                              ? 'Host school stays active for Intra-School registration'
                              : undefined
                          }
                          onClick={() => void handleToggleActive(school)}
                          className="rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-2.5 py-1.5 text-[#92978F] transition-colors hover:border-[#F4F5F0]/35 hover:text-[#F4F5F0] disabled:opacity-40"
                        >
                          {school.isActive ? 'Deactivate' : 'Activate'}
                        </button>

                        {!isHost && (
                          <button
                            type="button"
                            disabled={busyKey === `del-${school.id}`}
                            onClick={() => setConfirmDelete(school)}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-[#080A08] px-2.5 py-1.5 text-red-300 transition-colors hover:border-red-400"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Remove</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <PaginationBar
        totalItems={filteredSchools.length}
        currentPage={currentPage}
        pageSize={pageSize}
        onPageChange={setCurrentPage}
        onPageSizeChange={setPageSize}
        pageSizeOptions={[10, 15, 25]}
        itemLabel="schools"
      />

      {/* Edit School & Logo Modal */}
      {editingSchool && (
        <div
          role="dialog"
          aria-modal="true"
          className="ix-overlay fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-lg space-y-5 rounded-xl border border-[#F4F5F0]/[0.14] bg-[#151715] p-6"
          >
            <div className="flex items-center justify-between border-b ix-divider pb-4">
              <h3 className="font-display text-lg font-semibold text-[#F4F5F0]">
                Edit School &amp; Logo
              </h3>
              <button
                type="button"
                onClick={() => setEditingSchool(null)}
                className="text-[#92978F] hover:text-[#F4F5F0]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block font-sans text-xs font-medium text-[#92978F]">
                  School Name
                </label>
                <input
                  type="text"
                  maxLength={140}
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-xs text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-sans text-xs font-medium text-[#92978F]">
                  School Logo / Crest
                </label>
                <div className="mt-2 flex flex-wrap items-center gap-4">
                  <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-xl border border-[#F4F5F0]/[0.16] bg-[#080A08]">
                    {removeLogoFlag ? (
                      <Building2 className="h-6 w-6 text-[#92978F]" />
                    ) : editLogoPreview ? (
                      <img src={editLogoPreview} alt="Logo preview" className="h-full w-full object-contain p-1" />
                    ) : (
                      <Building2 className="h-6 w-6 text-[#92978F]" />
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-lg border border-[#F4F5F0]/[0.16] bg-[#080A08] px-3.5 py-1.5 font-sans text-xs font-semibold text-[#F4F5F0] transition-colors hover:border-[#AEDD00] hover:text-[#AEDD00]">
                      <Upload className="h-3.5 w-3.5" />
                      <span>{editLogoPreview && !removeLogoFlag ? 'Replace Crest' : 'Upload Crest'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml"
                        className="sr-only"
                        onChange={(e) => void handleEditLogoSelected(e.target.files?.[0] ?? null)}
                      />
                    </label>

                    {(editLogoPreview || editLogoFile) && !removeLogoFlag && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditLogoFile(null);
                          setEditLogoPreview(null);
                          setRemoveLogoFlag(true);
                        }}
                        className="rounded-lg border border-red-500/30 bg-[#080A08] px-3 py-1.5 text-xs text-red-300 transition-colors hover:border-red-400"
                      >
                        Remove Logo
                      </button>
                    )}
                  </div>
                </div>
                <p className="mt-1.5 text-[11px] text-[#92978F]">
                  If you only change the school name without selecting a new file, the existing logo is retained automatically.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2.5 border-t ix-divider pt-4">
              <button
                type="button"
                onClick={() => setEditingSchool(null)}
                className="ix-btn-secondary px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyKey === `edit-${editingSchool.id}`}
                className="ix-btn-primary px-5 py-2 text-xs"
              >
                {busyKey === `edit-${editingSchool.id}` ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {confirmDelete && (
        <div
          role="dialog"
          aria-modal="true"
          className="ix-overlay fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-[#F4F5F0]/[0.14] bg-[#151715] p-6">
            <h3 className="font-display text-lg font-semibold text-[#F4F5F0]">
              Remove School
            </h3>
            <p className="mt-2 text-sm text-[#92978F]">
              Remove &ldquo;{confirmDelete.name}&rdquo; from the School Directory?
              If any registration records reference this school, deletion will be
              blocked automatically and you can deactivate it instead.
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="ix-btn-secondary px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                className="rounded-lg bg-red-500 px-4 py-2 font-sans text-xs font-semibold text-white transition-colors hover:bg-red-600"
              >
                Confirm Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
