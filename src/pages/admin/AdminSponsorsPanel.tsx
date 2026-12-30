import {
  ArrowDown,
  ArrowUp,
  Building2,
  Edit2,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Plus,
  RotateCcw,
  Save,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { SponsorLogo } from '../../components/SponsorLogo';
import {
  deleteAdminSponsor,
  fetchAdminSponsors,
  optimizeSponsorLogoFile,
  reorderAdminSponsors,
  resetDefaultSponsorsApi,
  saveAdminSponsor,
  setAdminMainSponsor,
  updateAdminSponsorSettings,
  uploadAdminSponsorLogo,
} from '../../lib/sponsorApi';
import type {
  SponsorLogoSurface,
  SponsorRecord,
  SponsorSettings,
  SponsorStatus,
} from '../../types/infrax';

interface AdminSponsorsPanelProps {
  onNotify: (type: 'success' | 'error', text: string) => void;
  onConfirm?: (state: {
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  }) => void;
}

export const SPONSOR_CATEGORIES = [
  'Main Sponsor',
  'Education Partner',
  'Digital Partner',
  'Technology Partner',
  'Printing Partner',
  'Prize Partner',
  'Other Partners',
] as const;

export function AdminSponsorsPanel({ onNotify, onConfirm }: AdminSponsorsPanelProps) {
  const [sponsors, setSponsors] = useState<SponsorRecord[]>([]);
  const [, setSettings] = useState<SponsorSettings>({
    sectionEnabled: true,
    sectionKicker: 'OUR PARTNERS',
    sectionTitle: 'Powered by Partnership.',
    sectionSubtitle: 'Together, building the future of technology and innovation.',
  });
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Settings form state
  const [sectionEnabled, setSectionEnabled] = useState(true);
  const [sectionKicker, setSectionKicker] = useState('OUR PARTNERS');
  const [sectionTitle, setSectionTitle] = useState('Powered by Partnership.');
  const [sectionSubtitle, setSectionSubtitle] = useState(
    'Together, building the future of technology and innovation.'
  );
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  // Edit / Add modal state
  const [editingSponsor, setEditingSponsor] = useState<SponsorRecord | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Form fields
  const [name, setName] = useState('');
  const [category, setCategory] = useState<string>('Digital Partner');
  const [isMainSponsor, setIsMainSponsor] = useState(false);
  const [statusActive, setStatusActive] = useState(true);
  const [publishStatus, setPublishStatus] = useState<SponsorStatus>('published');
  const [displayOrder, setDisplayOrder] = useState<number>(1);
  const [description, setDescription] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [logoSurface, setLogoSurface] = useState<SponsorLogoSurface>('dark');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);

  // Fallback confirmation dialog
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel: string;
    onExecute: () => Promise<void>;
  } | null>(null);

  const loadData = useCallback(async () => {
    try {
      const data = await fetchAdminSponsors();
      setSponsors(data.sponsors);
      setSettings(data.settings);
      setSectionEnabled(data.settings.sectionEnabled);
      setSectionKicker(data.settings.sectionKicker || 'OUR PARTNERS');
      setSectionTitle(data.settings.sectionTitle || 'Powered by Partnership.');
      setSectionSubtitle(
        typeof data.settings.sectionSubtitle === 'string'
          ? data.settings.sectionSubtitle
          : 'Together, building the future of technology and innovation.'
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to load sponsors.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Save Section Settings
  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setIsSavingSettings(true);
    try {
      const updated = await updateAdminSponsorSettings({
        sectionEnabled,
        sectionKicker: sectionKicker.trim() || 'OUR PARTNERS',
        sectionTitle: sectionTitle.trim() || 'Powered by Partnership.',
        sectionSubtitle: sectionSubtitle.trim(),
      });
      setSettings(updated);
      setSectionEnabled(updated.sectionEnabled);
      setSectionKicker(updated.sectionKicker);
      setSectionTitle(updated.sectionTitle);
      setSectionSubtitle(updated.sectionSubtitle);
      onNotify('success', 'Partners section settings saved.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save section settings.');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const openAddModal = (presetCategory?: string) => {
    const chosenCat = presetCategory || 'Digital Partner';
    setEditingSponsor(null);
    setName('');
    setCategory(chosenCat);
    setIsMainSponsor(chosenCat === 'Main Sponsor');
    setStatusActive(true);
    setPublishStatus('published');
    setDisplayOrder(sponsors.length + 1);
    setDescription('');
    setWebsiteUrl('');
    setLogoUrl('');
    setLogoSurface('dark');
    setSelectedFile(null);
    setFilePreview(null);
    setIsModalOpen(true);
  };

  const openEditModal = (sponsor: SponsorRecord) => {
    setEditingSponsor(sponsor);
    setName(sponsor.name);
    setCategory(sponsor.category || 'Other Partners');
    setIsMainSponsor(sponsor.isMainSponsor);
    setStatusActive(sponsor.show);
    setPublishStatus(sponsor.status === 'draft' ? 'draft' : 'published');
    setDisplayOrder(sponsor.displayOrder || 1);
    setDescription(sponsor.description || '');
    setWebsiteUrl(sponsor.websiteUrl || '');
    setLogoUrl(sponsor.logoUrl || '');
    setLogoSurface(sponsor.logoSurface === 'light' ? 'light' : 'dark');
    setSelectedFile(null);
    setFilePreview(sponsor.logoUrl && !sponsor.logoUrl.startsWith('sponsor-media://') ? sponsor.logoUrl : null);
    setIsModalOpen(true);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const optimized = await optimizeSponsorLogoFile(file);
      setSelectedFile(file);
      setFilePreview(optimized.dataUrl);
    } catch (err) {
      e.target.value = '';
      onNotify('error', err instanceof Error ? err.message : 'Invalid logo image file.');
    }
  };

  const persistSponsor = async (targetStatus: SponsorStatus) => {
    if (!name.trim()) {
      onNotify('error', 'Sponsor name is required.');
      return;
    }

    const finalCategory = category.trim() || 'Other Partners';
    const finalIsMain = isMainSponsor || finalCategory === 'Main Sponsor';
    setBusyKey('saving');

    try {
      if (selectedFile) {
        await optimizeSponsorLogoFile(selectedFile);
      }

      const payload: Partial<SponsorRecord> & { name: string; category: string } = {
        id: editingSponsor ? editingSponsor.id : undefined,
        name: name.trim(),
        category: finalCategory,
        isMainSponsor: finalIsMain,
        tier: finalIsMain ? 'main' : 'partner',
        logoType: 'image',
        logoSymbol: '',
        logoUrl: logoUrl.trim(),
        logoSurface,
        websiteUrl: websiteUrl.trim(),
        description: description.trim(),
        displayOrder: Number(displayOrder) || 1,
        show: statusActive,
        status: targetStatus,
      };

      const res = await saveAdminSponsor(payload);

      if (selectedFile && res.sponsor?.id) {
        try {
          await uploadAdminSponsorLogo(res.sponsor.id, selectedFile);
        } catch (uploadErr) {
          await loadData();
          setIsModalOpen(false);
          onNotify(
            'error',
            `Sponsor "${name.trim()}" was saved, but the logo upload failed: ${
              uploadErr instanceof Error ? uploadErr.message : 'Upload error.'
            }`
          );
          return;
        }
      }

      await loadData();
      setIsModalOpen(false);
      onNotify(
        'success',
        targetStatus === 'draft'
          ? `Saved "${name.trim()}" as a draft.`
          : `Saved & published "${name.trim()}".`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save sponsor.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    void persistSponsor(publishStatus);
  };

  const handleToggleShow = async (sponsor: SponsorRecord) => {
    setBusyKey(`toggle-${sponsor.id}`);
    try {
      await saveAdminSponsor({
        ...sponsor,
        show: !sponsor.show,
      });
      await loadData();
      onNotify(
        'success',
        `${sponsor.name} is now ${!sponsor.show ? 'Active' : 'Inactive'}.`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update sponsor state.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleTogglePublish = async (sponsor: SponsorRecord) => {
    const nextStatus: SponsorStatus = sponsor.status === 'draft' ? 'published' : 'draft';
    setBusyKey(`pub-${sponsor.id}`);
    try {
      await saveAdminSponsor({
        ...sponsor,
        status: nextStatus,
      });
      await loadData();
      onNotify(
        'success',
        nextStatus === 'published'
          ? `"${sponsor.name}" is now Published on the public website.`
          : `"${sponsor.name}" moved to Draft (hidden from public website).`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update publication status.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSelectMainSponsor = async (sponsorId: string | null) => {
    setBusyKey('main-select');
    try {
      const res = await setAdminMainSponsor(sponsorId);
      await loadData();
      if (res.mainSponsor) {
        onNotify('success', `"${res.mainSponsor.name}" is now designated as the Main Sponsor.`);
      } else {
        onNotify('success', 'Main Sponsor cleared.');
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to set main sponsor.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleMoveOrder = async (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= sponsors.length) return;

    setBusyKey('reorder');
    try {
      const reordered = [...sponsors];
      const [moved] = reordered.splice(index, 1);
      reordered.splice(targetIndex, 0, moved);
      const updated = await reorderAdminSponsors(reordered.map((s) => s.id));
      setSponsors(updated);
      onNotify('success', 'Sponsor display order updated.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to reorder sponsors.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDelete = (sponsor: SponsorRecord) => {
    const executeDelete = async () => {
      setBusyKey(`del-${sponsor.id}`);
      try {
        await deleteAdminSponsor(sponsor.id);
        await loadData();
        onNotify('success', `Removed sponsor "${sponsor.name}".`);
      } catch (err) {
        onNotify('error', err instanceof Error ? err.message : 'Failed to delete sponsor.');
      } finally {
        setBusyKey(null);
      }
    };

    if (onConfirm) {
      onConfirm({
        title: 'Delete Sponsor',
        message: `Are you sure you want to permanently remove "${sponsor.name}"? This action cannot be undone.`,
        confirmLabel: 'Delete Sponsor',
        onConfirm: executeDelete,
      });
    } else {
      setConfirmDialog({
        isOpen: true,
        title: 'Delete Sponsor',
        message: `Are you sure you want to permanently remove "${sponsor.name}"? This action cannot be undone.`,
        confirmLabel: 'Delete Sponsor',
        onExecute: executeDelete,
      });
    }
  };

  const handleRestoreInitial = () => {
    const executeReset = async () => {
      setBusyKey('reset');
      try {
        const res = await resetDefaultSponsorsApi();
        setSponsors(res.sponsors);
        setSettings(res.settings);
        setSectionEnabled(res.settings.sectionEnabled);
        setSectionKicker(res.settings.sectionKicker);
        setSectionTitle(res.settings.sectionTitle);
        setSectionSubtitle(res.settings.sectionSubtitle);
        onNotify('success', 'Restored initial partner entries (Dialog & NIBM).');
      } catch (err) {
        onNotify('error', err instanceof Error ? err.message : 'Failed to restore initial partners.');
      } finally {
        setBusyKey(null);
      }
    };

    if (onConfirm) {
      onConfirm({
        title: 'Restore Initial Partners',
        message:
          'Restore the sponsor directory to the initial partner entries (Dialog as Main Sponsor, NIBM as Education Partner, and Digital Partner unassigned)?',
        confirmLabel: 'Restore Initial Partners',
        onConfirm: executeReset,
      });
    } else {
      setConfirmDialog({
        isOpen: true,
        title: 'Restore Initial Partners',
        message:
          'Restore the sponsor directory to the initial partner entries (Dialog as Main Sponsor, NIBM as Education Partner, and Digital Partner unassigned)?',
        confirmLabel: 'Restore Initial Partners',
        onExecute: executeReset,
      });
    }
  };

  if (loading) {
    return (
      <div className="border border-white/10 bg-[#111111] p-8 text-center text-sm text-[#A0A0A0]">
        Loading sponsor configurations...
      </div>
    );
  }

  const mainSponsor = sponsors.find((s) => s.isMainSponsor);
  const categoryOptions = Array.from(
    new Set([
      ...SPONSOR_CATEGORIES,
      ...sponsors.map((s) => s.category).filter(Boolean),
    ])
  );

  return (
    <div className="space-y-8">
      {/* Top Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <p className="ix-kicker">
            InfraX 2027 Sponsorships
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-white">
            Partners &amp; Sponsors Management
          </h1>
          <p className="mt-1 text-xs text-[#A0A0A0]">
            Add, edit, upload or replace logos, reorder, draft, publish, or remove sponsors without
            touching code.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={busyKey !== null}
            onClick={handleRestoreInitial}
            className="ix-btn-secondary inline-flex min-h-[40px] items-center gap-1.5 px-4 py-2 text-xs disabled:opacity-50"
            title="Restore initial Dialog & NIBM partner entries"
          >
            <RotateCcw className="h-3.5 w-3.5 text-[#AEDD00]" />
            <span>Restore Initial</span>
          </button>

          <button
            type="button"
            onClick={() => openAddModal()}
            className="ix-btn-primary inline-flex min-h-[40px] items-center gap-2 px-5 py-2.5 text-xs"
          >
            <Plus className="h-4 w-4" />
            <span>Add Sponsor</span>
          </button>
        </div>
      </div>

      {/* 1. SECTION VISIBILITY & HEADING CONTROLS */}
      <form
        onSubmit={handleSaveSettings}
        className="rounded-xl border border-white/10 bg-[#111111] p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div className="flex items-center gap-2.5">
            <Sliders className="h-4 w-4 text-[#AEDD00]" />
            <div>
              <h2 className="font-display text-base font-semibold tracking-tight text-white">
                Homepage Section Controls
              </h2>
              <p className="font-sans text-xs text-[#A0A0A0]">
                Configure section visibility, kicker, heading, and supporting copy
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={`font-sans text-xs font-semibold ${
                sectionEnabled ? 'text-[#AEDD00]' : 'text-[#A0A0A0]'
              }`}
            >
              {sectionEnabled ? 'Section Visible' : 'Section Hidden'}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={sectionEnabled}
              onClick={() => setSectionEnabled(!sectionEnabled)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                sectionEnabled ? 'bg-[#AEDD00]' : 'bg-white/20'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-[#050505] shadow ring-0 transition duration-200 ease-in-out ${
                  sectionEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="block font-sans text-xs font-medium text-[#A0A0A0]">
              Section Kicker
            </label>
            <input
              type="text"
              required
              value={sectionKicker}
              onChange={(e) => setSectionKicker(e.target.value)}
              placeholder="OUR PARTNERS"
              className="mt-1.5 w-full border border-white/15 bg-[#050505] px-3.5 py-2.5 text-xs text-white focus:border-[#AEDD00] focus:outline-none"
            />
          </div>

          <div>
            <label className="block font-sans text-xs font-medium text-[#A0A0A0]">
              Section Heading
            </label>
            <input
              type="text"
              required
              value={sectionTitle}
              onChange={(e) => setSectionTitle(e.target.value)}
              placeholder="Powered by Partnership."
              className="mt-1.5 w-full border border-white/15 bg-[#050505] px-3.5 py-2.5 text-xs text-white focus:border-[#AEDD00] focus:outline-none"
            />
          </div>

          <div>
            <label className="block font-sans text-xs font-medium text-[#A0A0A0]">
              Supporting Text
            </label>
            <input
              type="text"
              required
              value={sectionSubtitle}
              onChange={(e) => setSectionSubtitle(e.target.value)}
              placeholder="Together, building the future of technology and innovation."
              className="mt-1.5 w-full border border-white/15 bg-[#050505] px-3.5 py-2.5 text-xs text-white focus:border-[#AEDD00] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={isSavingSettings}
            className="inline-flex min-h-[38px] items-center gap-2 border border-[#AEDD00] bg-[#AEDD00]/10 px-5 py-2 font-sans text-xs font-semibold text-[#AEDD00] transition-colors hover:bg-[#AEDD00] hover:text-[#050505] disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{isSavingSettings ? 'Saving Settings...' : 'Save Section Settings'}</span>
          </button>
        </div>
      </form>

      {/* 2. CATEGORY COVERAGE OVERVIEW (Shows Digital Partner slot ready without publishing empty) */}
      <div className="rounded-xl border border-white/10 bg-[#111111] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
          <h2 className="font-display text-sm font-semibold text-white">
            Category Coverage
          </h2>
          <span className="font-sans text-xs text-[#A0A0A0]">
            Empty or draft-only categories are automatically hidden on the public homepage
          </span>
        </div>
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {SPONSOR_CATEGORIES.map((cat) => {
            const matched = sponsors.filter((s) => s.category === cat);
            const liveCount = matched.filter((s) => s.show && s.status === 'published').length;
            return (
              <div
                key={cat}
                className="flex items-center justify-between gap-2 border border-white/10 bg-[#070707] px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate font-sans text-xs font-semibold text-white">
                    {cat}
                  </p>
                  <p className="font-sans text-[11px] text-[#A0A0A0] tabular-nums">
                    {matched.length === 0
                      ? 'Unassigned'
                      : `${liveCount} Live · ${matched.length} Total`}
                  </p>
                </div>
                {matched.length === 0 && (
                  <button
                    type="button"
                    onClick={() => openAddModal(cat)}
                    className="shrink-0 border border-[#AEDD00]/40 px-2.5 py-1 font-sans text-[11px] font-semibold text-[#AEDD00] hover:bg-[#AEDD00] hover:text-black"
                  >
                    Assign
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. MAIN SPONSOR SPOTLIGHT */}
      <div className="relative overflow-hidden rounded-xl border border-[#AEDD00]/45 bg-[#0C0C0E] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#AEDD00] text-[#050505]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <span className="ix-kicker text-[11px]">
                Headline Designation
              </span>
              <h3 className="font-display text-xl font-bold text-white">
                Main Sponsor Spotlight
              </h3>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="font-sans text-xs font-medium text-[#A0A0A0]">Designate:</label>
            <select
              value={mainSponsor ? mainSponsor.id : ''}
              disabled={busyKey !== null}
              onChange={(e) => void handleSelectMainSponsor(e.target.value || null)}
              className="border border-white/20 bg-[#050505] px-3 py-1.5 font-sans text-xs text-white focus:border-[#AEDD00] focus:outline-none"
            >
              <option value="">-- No Main Sponsor Selected --</option>
              {sponsors.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.category})
                </option>
              ))}
            </select>

            {mainSponsor && (
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() => void handleSelectMainSponsor(null)}
                className="inline-flex items-center gap-1 border border-white/20 bg-[#050505] px-3 py-1.5 font-sans text-xs text-[#A0A0A0] hover:border-red-400 hover:text-red-400"
              >
                <X className="h-3 w-3" />
                <span>Clear Main</span>
              </button>
            )}
          </div>
        </div>

        {mainSponsor ? (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-4">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-32 items-center justify-center border border-white/10 bg-[#050505] p-2">
                <SponsorLogo sponsor={mainSponsor} />
              </div>
              <div>
                <p className="font-display text-lg font-semibold text-white">
                  {mainSponsor.name}
                </p>
                <p className="font-sans text-xs font-medium text-[#AEDD00]">
                  {mainSponsor.category} ·{' '}
                  {mainSponsor.status === 'draft' ? 'Draft' : 'Published'} ·{' '}
                  {mainSponsor.show ? 'Active' : 'Inactive'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => openEditModal(mainSponsor)}
              className="inline-flex items-center gap-1.5 border border-white/20 bg-[#050505] px-3.5 py-2 font-sans text-xs font-semibold text-white hover:border-[#AEDD00] hover:text-[#AEDD00]"
            >
              <Edit2 className="h-3.5 w-3.5" />
              <span>Edit Details / Logo</span>
            </button>
          </div>
        ) : (
          <div className="mt-4 border border-white/10 bg-[#050505] p-3 text-xs text-[#A0A0A0]">
            No Main Sponsor is currently designated. The homepage will display only confirmed Event
            Partners.
          </div>
        )}
      </div>

      {/* 4. ALL SPONSORS DIRECTORY TABLE */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold tracking-tight text-white">
              Sponsor Directory ({sponsors.length})
            </h2>
            <p className="font-sans text-xs text-[#A0A0A0]">
              Only Published + Active sponsors appear on the public homepage.
            </p>
          </div>
          <span className="font-sans text-xs font-medium text-[#AEDD00] tabular-nums">
            Live on Homepage:{' '}
            {sponsors.filter((s) => s.show && s.status === 'published').length} / {sponsors.length}
          </span>
        </div>

        <div className="overflow-x-auto border border-white/10 bg-[#111111]">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 bg-[#050505] font-sans text-xs font-semibold text-[#A0A0A0]">
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Logo / Brand</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Publication</th>
                <th className="px-4 py-3">Active</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {sponsors.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-[#A0A0A0]">
                    No sponsor entries yet. Click &ldquo;Add Sponsor&rdquo; to create one.
                  </td>
                </tr>
              ) : (
                sponsors.map((sponsor, index) => (
                  <tr
                    key={sponsor.id}
                    className={`transition-colors hover:bg-white/[0.02] ${
                      sponsor.isMainSponsor ? 'bg-[#AEDD00]/[0.03]' : ''
                    }`}
                  >
                    {/* Order & Reordering */}
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-1.5 font-sans text-xs text-white tabular-nums">
                        <span>#{index + 1}</span>
                        <div className="flex flex-col ml-1">
                          <button
                            type="button"
                            disabled={index === 0 || busyKey !== null}
                            onClick={() => void handleMoveOrder(index, 'up')}
                            aria-label={`Move ${sponsor.name} up`}
                            className="text-[#A0A0A0] hover:text-[#AEDD00] disabled:opacity-20"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={index === sponsors.length - 1 || busyKey !== null}
                            onClick={() => void handleMoveOrder(index, 'down')}
                            aria-label={`Move ${sponsor.name} down`}
                            className="text-[#A0A0A0] hover:text-[#AEDD00] disabled:opacity-20"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </td>

                    {/* Brand Preview */}
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="flex h-12 w-24 shrink-0 items-center justify-center border border-white/10 bg-[#050505] p-1.5 overflow-hidden">
                          <SponsorLogo sponsor={sponsor} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="font-display font-semibold text-white">
                              {sponsor.name}
                            </p>
                            {sponsor.isMainSponsor && (
                              <span className="font-sans text-[11px] font-semibold text-[#AEDD00]">
                                · Main
                              </span>
                            )}
                            {sponsor.logoUrl.startsWith('/api/') && (
                              <span className="border border-amber-400/35 bg-amber-400/10 px-1.5 py-0.5 font-sans text-[10px] font-medium text-amber-300">
                                Legacy Logo — Re-upload
                              </span>
                            )}
                          </div>
                          {sponsor.websiteUrl ? (
                            <a
                              href={sponsor.websiteUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-0.5 inline-flex items-center gap-1 font-sans text-[11px] text-[#A0A0A0] hover:text-[#AEDD00]"
                            >
                              <span>{sponsor.websiteUrl}</span>
                              <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          ) : (
                            <span className="font-sans text-[11px] text-[#666666]">No website</span>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Category */}
                    <td className="px-4 py-3.5">
                      <span className="font-sans text-xs font-medium text-[#AEDD00]">{sponsor.category}</span>
                      {!sponsor.isMainSponsor && (
                        <button
                          type="button"
                          disabled={busyKey !== null}
                          onClick={() => void handleSelectMainSponsor(sponsor.id)}
                          className="mt-1 block font-sans text-[11px] text-[#A0A0A0] underline hover:text-[#AEDD00]"
                        >
                          Set as Main
                        </button>
                      )}
                    </td>

                    {/* Publication Status (Published / Draft) */}
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <button
                        type="button"
                        disabled={busyKey !== null}
                        onClick={() => void handleTogglePublish(sponsor)}
                        className={`inline-flex items-center gap-1.5 border px-2.5 py-1 font-sans text-[11px] font-semibold transition-colors ${
                          sponsor.status === 'draft'
                            ? 'border-amber-400/40 bg-amber-400/10 text-amber-300 hover:border-[#AEDD00] hover:text-[#AEDD00]'
                            : 'border-[#AEDD00]/40 bg-[#AEDD00]/10 text-[#AEDD00] hover:border-amber-400/40 hover:text-amber-300'
                        }`}
                        title={
                          sponsor.status === 'draft'
                            ? 'Draft — Click to Publish'
                            : 'Published — Click to Unpublish (Move to Draft)'
                        }
                      >
                        {sponsor.status === 'draft' ? (
                          <>
                            <FileText className="h-3 w-3" />
                            <span>Draft</span>
                          </>
                        ) : (
                          <>
                            <Globe className="h-3 w-3" />
                            <span>Published</span>
                          </>
                        )}
                      </button>
                    </td>

                    {/* Active / Inactive */}
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <button
                        type="button"
                        disabled={busyKey !== null}
                        onClick={() => void handleToggleShow(sponsor)}
                        className={`inline-flex items-center gap-1.5 font-sans text-xs font-medium ${
                          sponsor.show ? 'text-[#AEDD00]' : 'text-[#666666]'
                        }`}
                        title={
                          sponsor.show ? 'Active — Click to Deactivate' : 'Inactive — Click to Activate'
                        }
                      >
                        {sponsor.show ? (
                          <>
                            <Eye className="h-3.5 w-3.5" />
                            <span>Active</span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="h-3.5 w-3.5" />
                            <span>Inactive</span>
                          </>
                        )}
                      </button>
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(sponsor)}
                          className="inline-flex h-8 w-8 items-center justify-center border border-white/15 bg-[#050505] text-[#A0A0A0] hover:border-[#AEDD00] hover:text-[#AEDD00]"
                          title="Edit Sponsor / Replace Logo"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(sponsor)}
                          className="inline-flex h-8 w-8 items-center justify-center border border-white/15 bg-[#050505] text-[#A0A0A0] hover:border-red-400 hover:text-red-400"
                          title="Delete Sponsor"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. ADD / EDIT SPONSOR MODAL */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm"
        >
          <div className="relative my-8 w-full max-w-xl border border-white/20 bg-[#111111] p-6 text-white shadow-2xl sm:p-8">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-[#AEDD00]" />
                <h2 className="font-display text-xl font-bold tracking-tight text-white">
                  {editingSponsor ? `Edit Sponsor: ${editingSponsor.name}` : 'Add New Sponsor'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-[#A0A0A0] hover:text-white"
                aria-label="Close sponsor modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="mt-6 space-y-5">
              {/* Name */}
              <div>
                <label className="block font-sans text-xs font-medium text-[#A0A0A0]">
                  Sponsor / Company Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Dialog, NIBM..."
                  className="mt-1.5 w-full border border-white/15 bg-[#050505] px-3.5 py-2.5 text-sm text-white focus:border-[#AEDD00] focus:outline-none"
                />
              </div>

              {/* Category & Display Order */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block font-sans text-xs font-medium text-[#A0A0A0]">
                    Sponsor Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCategory(val);
                      if (val === 'Main Sponsor') {
                        setIsMainSponsor(true);
                      }
                    }}
                    className="mt-1.5 w-full border border-white/15 bg-[#050505] px-3.5 py-2.5 text-sm text-white focus:border-[#AEDD00] focus:outline-none"
                  >
                    {categoryOptions.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-sans text-xs font-medium text-[#A0A0A0]">
                    Display Order (1 = First)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={displayOrder}
                    onChange={(e) => setDisplayOrder(parseInt(e.target.value, 10) || 1)}
                    className="mt-1.5 w-full border border-white/15 bg-[#050505] px-3.5 py-2.5 text-sm text-white focus:border-[#AEDD00] focus:outline-none tabular-nums"
                  />
                </div>
              </div>

              {/* Publication, Active Status & Main Sponsor Controls */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="border border-white/10 bg-[#050505] p-3">
                  <label className="block font-sans text-[11px] font-medium text-[#A0A0A0]">
                    Publication
                  </label>
                  <select
                    value={publishStatus}
                    onChange={(e) =>
                      setPublishStatus(e.target.value === 'draft' ? 'draft' : 'published')
                    }
                    className="mt-1.5 w-full border border-white/15 bg-[#111111] px-2.5 py-1.5 font-sans text-xs text-white focus:border-[#AEDD00] focus:outline-none"
                  >
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                  </select>
                </div>

                <label className="flex cursor-pointer items-center justify-between border border-white/10 bg-[#050505] p-3">
                  <div>
                    <span className="block text-xs font-semibold text-white">Active</span>
                    <span className="font-sans text-[11px] text-[#A0A0A0]">
                      {statusActive ? 'Enabled' : 'Inactive'}
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={statusActive}
                    onChange={(e) => setStatusActive(e.target.checked)}
                    className="h-4 w-4 accent-[#AEDD00]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between border border-white/10 bg-[#050505] p-3">
                  <div>
                    <span className="block text-xs font-semibold text-white">Main Feature</span>
                    <span className="font-sans text-[11px] font-medium text-[#AEDD00]">Spotlight</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={isMainSponsor}
                    onChange={(e) => setIsMainSponsor(e.target.checked)}
                    className="h-4 w-4 accent-[#AEDD00]"
                  />
                </label>
              </div>

              {/* Logo Upload / Replace & Surface */}
              <div className="space-y-3 border border-white/10 bg-[#050505] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-sans text-xs font-medium text-[#AEDD00]">
                    <Upload className="h-3.5 w-3.5" />
                    <span>
                      {editingSponsor ? 'Upload or Replace Logo' : 'Upload Logo from Device'}
                    </span>
                  </span>
                  {filePreview && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFile(null);
                        setFilePreview(null);
                        setLogoUrl('');
                      }}
                      className="font-sans text-[11px] text-[#A0A0A0] underline hover:text-red-400"
                    >
                      Clear Logo
                    </button>
                  )}
                </div>

                <input
                  type="file"
                  accept="image/png,image/svg+xml,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  className="block w-full text-xs text-[#A0A0A0] file:mr-3 file:border-0 file:bg-[#AEDD00] file:px-3 file:py-1.5 file:font-sans file:text-xs file:font-semibold file:text-[#050505] file:cursor-pointer"
                />

                <div>
                  <label className="block font-sans text-[11px] font-medium text-[#A0A0A0]">
                    Or Direct Logo URL
                  </label>
                  <input
                    type="text"
                    value={logoUrl}
                    onChange={(e) => {
                      setLogoUrl(e.target.value);
                      setSelectedFile(null);
                      setFilePreview(e.target.value || null);
                    }}
                    placeholder="https://example.com/logo.svg"
                    className="mt-1 w-full border border-white/15 bg-[#111111] px-3 py-2 text-xs text-white focus:border-[#AEDD00] focus:outline-none"
                  />
                </div>

                <div className="grid gap-3 pt-1 sm:grid-cols-2 sm:items-center">
                  <div>
                    <label className="block font-sans text-[11px] font-medium text-[#A0A0A0]">
                      Logo Backdrop Surface
                    </label>
                    <select
                      value={logoSurface}
                      onChange={(e) =>
                        setLogoSurface(e.target.value === 'light' ? 'light' : 'dark')
                      }
                      className="mt-1 w-full border border-white/15 bg-[#111111] px-3 py-2 text-xs text-white focus:border-[#AEDD00] focus:outline-none"
                    >
                      <option value="dark">Transparent / Dark Canvas</option>
                      <option value="light">Light Contrast Plate (for dark-ink logos)</option>
                    </select>
                  </div>

                  {filePreview && (
                    <div className="flex items-center justify-center border border-white/10 bg-[#050505] p-3">
                      <div
                        className={
                          logoSurface === 'light' ? 'rounded-sm bg-white/95 px-4 py-2' : ''
                        }
                      >
                        <img
                          src={filePreview}
                          alt="Logo preview"
                          className="max-h-12 w-auto max-w-full object-contain"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Website URL */}
              <div>
                <label className="block font-sans text-xs font-medium text-[#A0A0A0]">
                  Sponsor Website URL
                </label>
                <input
                  type="url"
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  placeholder="https://www.dialog.lk"
                  className="mt-1.5 w-full border border-white/15 bg-[#050505] px-3.5 py-2.5 text-xs text-white focus:border-[#AEDD00] focus:outline-none"
                />
              </div>

              {/* Optional Short Description */}
              <div>
                <label className="block font-sans text-xs font-medium text-[#A0A0A0]">
                  Description (Optional)
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional concise description of this partner..."
                  className="mt-1.5 w-full border border-white/15 bg-[#050505] p-3 text-xs text-white focus:border-[#AEDD00] focus:outline-none"
                />
              </div>

              {/* Modal Action Buttons */}
              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-white/10 pt-5">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="ix-btn-secondary px-4 py-2 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={() => void persistSponsor('draft')}
                  className="border border-amber-400/50 bg-amber-400/10 px-4 py-2 font-sans text-xs font-semibold text-amber-300 hover:bg-amber-400 hover:text-black disabled:opacity-50"
                >
                  {busyKey === 'saving' ? 'Saving...' : 'Save as Draft'}
                </button>
                <button
                  type="submit"
                  disabled={busyKey !== null}
                  className="ix-btn-primary px-5 py-2 text-xs disabled:opacity-50"
                >
                  {busyKey === 'saving'
                    ? 'Saving...'
                    : publishStatus === 'draft'
                    ? 'Save Entry'
                    : 'Save & Publish'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. FALLBACK CONFIRMATION MODAL */}
      {confirmDialog && confirmDialog.isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md border border-white/20 bg-[#111111] p-6 text-white shadow-2xl">
            <h3 className="font-display text-lg font-semibold text-white">
              {confirmDialog.title}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#A0A0A0]">
              {confirmDialog.message}
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="ix-btn-secondary px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const exec = confirmDialog.onExecute;
                  setConfirmDialog(null);
                  await exec();
                }}
                className="bg-red-500 px-5 py-2 font-sans text-xs font-semibold text-white hover:bg-red-600"
              >
                {confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
