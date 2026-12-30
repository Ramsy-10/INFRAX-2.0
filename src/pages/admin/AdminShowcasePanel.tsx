import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  buildWorkshops,
  INITIAL_BRANDED_COMPETITIONS,
  type BrandedCompetitionRecord,
  type BrandedCompetitionScope,
  type WorkshopRecord,
} from '../../config/competitionBrands';
import { useSiteData } from '../../context/SiteDataContext';
import { fetchAdminShowcase, saveAdminShowcase } from '../../lib/showcaseApi';

interface ConfirmActionState {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
}

interface AdminShowcasePanelProps {
  onNotify: (type: 'success' | 'error', text: string) => void;
  onConfirm: (action: ConfirmActionState) => void;
}

const COMP_TONES: { value: BrandedCompetitionRecord['accentTone']; label: string }[] = [
  { value: 'navy', label: 'Deep Navy' },
  { value: 'olive', label: 'Dark Olive' },
  { value: 'plum', label: 'Muted Plum' },
  { value: 'teal', label: 'Slate Teal' },
  { value: 'amber', label: 'Warm Amber' },
  { value: 'forest', label: 'Deep Forest' },
  { value: 'slate', label: 'Cool Slate' },
  { value: 'charcoal', label: 'Charcoal' },
];

const WORKSHOP_TONES: { value: WorkshopRecord['accentTone']; label: string }[] = [
  { value: 'olive', label: 'Dark Olive' },
  { value: 'navy', label: 'Deep Navy' },
];

const INPUT_CLASS =
  'w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-xs text-[#F4F5F0] placeholder-[#6B716A] outline-none transition-colors focus:border-[#AEDD00]';
const LABEL_CLASS =
  'mb-1 block font-sans text-[11px] font-semibold tracking-[0.06em] text-[#B3B9B0] uppercase';

function makeSlug(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).slice(-5)}`;
}

function renumberCompetitions(list: BrandedCompetitionRecord[]): BrandedCompetitionRecord[] {
  return list.map((item, idx) => ({ ...item, displayOrder: idx + 1 }));
}

function renumberWorkshops(list: WorkshopRecord[]): WorkshopRecord[] {
  return list.map((item, idx) => ({ ...item, displayOrder: idx + 1 }));
}

export function AdminShowcasePanel({ onNotify, onConfirm }: AdminShowcasePanelProps) {
  const { rawShowcaseCompetitions, rawShowcaseWorkshops, frameforwardConfig, showcaseUpdatedAt } =
    useSiteData();

  const [subTab, setSubTab] = useState<'competitions' | 'workshops'>('competitions');
  const [comps, setComps] = useState<BrandedCompetitionRecord[]>(rawShowcaseCompetitions);
  const [workshops, setWorkshops] = useState<WorkshopRecord[]>(rawShowcaseWorkshops);
  const [expandedId, setExpandedId] = useState<string | null>(
    rawShowcaseCompetitions[0]?.id ?? null
  );
  const [dirtyComps, setDirtyComps] = useState(false);
  const [dirtyWorkshops, setDirtyWorkshops] = useState(false);
  const [busy, setBusy] = useState<'load' | 'save-comps' | 'save-workshops' | null>(null);
  const [lastSaved, setLastSaved] = useState<string | null>(showcaseUpdatedAt);

  useEffect(() => {
    let active = true;
    setBusy('load');
    fetchAdminShowcase()
      .then((res) => {
        if (!active) return;
        if (res.competitions && res.competitions.length > 0) {
          setComps(renumberCompetitions(res.competitions));
        } else {
          setComps(renumberCompetitions(rawShowcaseCompetitions));
        }
        if (res.workshops && res.workshops.length > 0) {
          setWorkshops(renumberWorkshops(res.workshops));
        } else {
          setWorkshops(renumberWorkshops(rawShowcaseWorkshops));
        }
        setLastSaved(res.updatedAt);
      })
      .catch(() => {
        if (!active) return;
        setComps(renumberCompetitions(rawShowcaseCompetitions));
        setWorkshops(renumberWorkshops(rawShowcaseWorkshops));
      })
      .finally(() => {
        if (active) setBusy(null);
      });
    return () => {
      active = false;
    };
    // Initial admin hydration from MySQL
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateComp = (id: string, patch: Partial<BrandedCompetitionRecord>) => {
    setComps((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    setDirtyComps(true);
  };

  const moveComp = (idx: number, delta: -1 | 1) => {
    setComps((prev) => {
      const target = idx + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return renumberCompetitions(next);
    });
    setDirtyComps(true);
  };

  const addComp = () => {
    const newId = makeSlug('comp');
    const created: BrandedCompetitionRecord = {
      id: newId,
      linkedCompetitionId: 'graphic-design',
      scope: 'Inter-School',
      brandName: 'New Track',
      officialTitle: 'Competition Title',
      logoUrl: null,
      monogram: 'NT',
      shortDescription: 'Concise description shown on the homepage carousel card.',
      fullDescription: 'Detailed overview displayed when participants open Learn More.',
      categories: [],
      participationFormat: 'Individual (1 student)',
      eligibility: 'Details to be announced',
      rules: [],
      submissionInstructions: 'Official submission details will be announced soon.',
      deadline: 'To Be Announced',
      guidelinesDocId: null,
      guidelinesPdfUrl: null,
      registrationAvailable: true,
      visible: true,
      accentTone: 'navy',
      accentHex: '#AEDD00',
      displayOrder: comps.length + 1,
    };
    setComps((prev) => renumberCompetitions([...prev, created]));
    setExpandedId(newId);
    setDirtyComps(true);
  };

  const requestDeleteComp = (comp: BrandedCompetitionRecord) => {
    onConfirm({
      title: `Remove "${comp.brandName}"?`,
      message:
        'This removes the card from your draft carousel list. Click Save Changes afterwards to persist this change to MySQL.',
      confirmLabel: 'Remove Card',
      onConfirm: async () => {
        setComps((prev) => renumberCompetitions(prev.filter((c) => c.id !== comp.id)));
        if (expandedId === comp.id) setExpandedId(null);
        setDirtyComps(true);
      },
    });
  };

  const handleSaveComps = async () => {
    setBusy('save-comps');
    try {
      const normalized = renumberCompetitions(comps);
      const res = await saveAdminShowcase({ competitions: normalized });
      if (res.competitions) setComps(renumberCompetitions(res.competitions));
      setLastSaved(res.updatedAt);
      setDirtyComps(false);
      onNotify(
        'success',
        `Saved ${normalized.length} competition carousel card(s) to MySQL. Homepage and category pages updated.`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to save competitions carousel.');
    } finally {
      setBusy(null);
    }
  };

  const requestResetComps = () => {
    onConfirm({
      title: 'Reset Main Competitions Carousel?',
      message:
        'This will restore the default 8 competition cards (4 Inter-School and 4 Intra-School) and save them immediately to MySQL.',
      confirmLabel: 'Reset & Save',
      onConfirm: async () => {
        setBusy('save-comps');
        try {
          const defaults = renumberCompetitions(INITIAL_BRANDED_COMPETITIONS);
          const res = await saveAdminShowcase({ competitions: defaults });
          setComps(renumberCompetitions(res.competitions ?? defaults));
          setLastSaved(res.updatedAt);
          setDirtyComps(false);
          setExpandedId(defaults[0]?.id ?? null);
          onNotify('success', 'Main Competitions carousel reset to the 8 default tracks.');
        } catch (err) {
          onNotify('error', err instanceof Error ? err.message : 'Unable to reset competitions.');
        } finally {
          setBusy(null);
        }
      },
    });
  };

  const updateWorkshop = (id: string, patch: Partial<WorkshopRecord>) => {
    setWorkshops((prev) => prev.map((w) => (w.id === id ? { ...w, ...patch } : w)));
    setDirtyWorkshops(true);
  };

  const moveWorkshop = (idx: number, delta: -1 | 1) => {
    setWorkshops((prev) => {
      const target = idx + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return renumberWorkshops(next);
    });
    setDirtyWorkshops(true);
  };

  const addWorkshop = () => {
    const newId = makeSlug('workshop');
    const created: WorkshopRecord = {
      id: newId,
      title: 'New Workshop',
      subtitle: 'Focused Skill Session',
      shortDescription: 'Concise workshop summary displayed on the homepage carousel card.',
      fullDescription: 'Full workshop overview displayed when students open Learn More.',
      format: 'Hands-on Workshop Session',
      eligibility: 'Details to be announced',
      scheduleNotice: 'Date & schedule to be announced',
      feeNotice: 'Fee & registration details to be announced',
      topics: [],
      actionLabel: 'Learn More',
      actionTo: null,
      visible: true,
      accentHex: '#AEDD00',
      accentTone: 'olive',
      monogram: 'WS',
      displayOrder: workshops.length + 1,
    };
    setWorkshops((prev) => renumberWorkshops([...prev, created]));
    setExpandedId(newId);
    setDirtyWorkshops(true);
  };

  const requestDeleteWorkshop = (ws: WorkshopRecord) => {
    onConfirm({
      title: `Remove "${ws.title}"?`,
      message:
        'This removes the workshop card from your draft carousel list. Click Save Changes afterwards to persist this change to MySQL.',
      confirmLabel: 'Remove Card',
      onConfirm: async () => {
        setWorkshops((prev) => renumberWorkshops(prev.filter((w) => w.id !== ws.id)));
        if (expandedId === ws.id) setExpandedId(null);
        setDirtyWorkshops(true);
      },
    });
  };

  const handleSaveWorkshops = async () => {
    setBusy('save-workshops');
    try {
      const normalized = renumberWorkshops(workshops);
      const res = await saveAdminShowcase({ workshops: normalized });
      if (res.workshops) setWorkshops(renumberWorkshops(res.workshops));
      setLastSaved(res.updatedAt);
      setDirtyWorkshops(false);
      onNotify(
        'success',
        `Saved ${normalized.length} workshop carousel card(s) to MySQL. Homepage and Workshops page updated.`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to save workshops carousel.');
    } finally {
      setBusy(null);
    }
  };

  const requestResetWorkshops = () => {
    onConfirm({
      title: 'Reset Workshops Carousel?',
      message:
        'This will restore the default Photography Workshop and Web Design Workshop entries and save them immediately to MySQL.',
      confirmLabel: 'Reset & Save',
      onConfirm: async () => {
        setBusy('save-workshops');
        try {
          const defaults = renumberWorkshops(buildWorkshops(frameforwardConfig));
          const res = await saveAdminShowcase({ workshops: defaults });
          setWorkshops(renumberWorkshops(res.workshops ?? defaults));
          setLastSaved(res.updatedAt);
          setDirtyWorkshops(false);
          setExpandedId(defaults[0]?.id ?? null);
          onNotify('success', 'Workshops carousel reset to default entries.');
        } catch (err) {
          onNotify('error', err instanceof Error ? err.message : 'Unable to reset workshops.');
        } finally {
          setBusy(null);
        }
      },
    });
  };

  const visibleCompsCount = comps.filter((c) => c.visible).length;
  const visibleWorkshopsCount = workshops.filter((w) => w.visible).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-[#F4F5F0]/[0.09] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="ix-kicker">Homepage Showcase Control</p>
          <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-[#F4F5F0]">
            Homepage Carousels
          </h1>
          <p className="mt-1.5 text-xs text-[#92978F]">
            Add, edit, reorder, or hide cards in both homepage 3D carousels. Changes persist in
            MySQL and automatically sync with category and workshop pages.
          </p>
        </div>
        {lastSaved && (
          <p className="shrink-0 text-[11px] text-[#92978F]">
            Last saved: {new Date(lastSaved).toLocaleString()}
          </p>
        )}
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#F4F5F0]/[0.09] pb-4">
        <button
          type="button"
          onClick={() => {
            setSubTab('competitions');
            setExpandedId(comps[0]?.id ?? null);
          }}
          className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold transition-colors ${
            subTab === 'competitions'
              ? 'border-[#AEDD00] bg-[#AEDD00] text-[#080A08]'
              : 'border-[#F4F5F0]/[0.12] bg-[#151715] text-[#D1D4CC] hover:border-[#AEDD00]/60'
          }`}
        >
          <span>Main Competitions</span>
          <span className="rounded bg-black/20 px-1.5 py-0.5 text-[10px] tabular-nums">
            {visibleCompsCount}/{comps.length}
          </span>
          {dirtyComps && (
            <span className="h-2 w-2 rounded-full bg-amber-400" title="Unsaved changes" />
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setSubTab('workshops');
            setExpandedId(workshops[0]?.id ?? null);
          }}
          className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold transition-colors ${
            subTab === 'workshops'
              ? 'border-[#AEDD00] bg-[#AEDD00] text-[#080A08]'
              : 'border-[#F4F5F0]/[0.12] bg-[#151715] text-[#D1D4CC] hover:border-[#AEDD00]/60'
          }`}
        >
          <span>Workshops</span>
          <span className="rounded bg-black/20 px-1.5 py-0.5 text-[10px] tabular-nums">
            {visibleWorkshopsCount}/{workshops.length}
          </span>
          {dirtyWorkshops && (
            <span className="h-2 w-2 rounded-full bg-amber-400" title="Unsaved changes" />
          )}
        </button>
      </div>

      {busy === 'load' && (
        <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-6 text-xs text-[#92978F]">
          Loading saved carousel configuration from MySQL...
        </div>
      )}

      {/* MAIN COMPETITIONS EDITOR */}
      {subTab === 'competitions' && busy !== 'load' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={addComp}
              className="inline-flex items-center gap-2 rounded-lg border border-[#F4F5F0]/[0.16] bg-[#151715] px-3.5 py-2 text-xs font-semibold text-[#F4F5F0] transition-colors hover:border-[#AEDD00] hover:text-[#AEDD00]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Competition Card</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy !== null}
                onClick={requestResetComps}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#F4F5F0]/[0.12] bg-[#151715] px-3 py-2 text-xs font-semibold text-[#B3B9B0] transition-colors hover:border-white/30 hover:text-white disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Defaults</span>
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={handleSaveComps}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#AEDD00] px-4 py-2 text-xs font-semibold text-[#080A08] transition-colors hover:bg-[#BEEB1A] disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{busy === 'save-comps' ? 'Saving...' : 'Save Changes'}</span>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {comps.map((comp, idx) => {
              const isExpanded = expandedId === comp.id;
              return (
                <div
                  key={comp.id}
                  className={`rounded-xl border transition-colors ${
                    comp.visible
                      ? 'border-[#F4F5F0]/[0.11] bg-[#151715]'
                      : 'border-[#F4F5F0]/[0.06] bg-[#101210] opacity-80'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : comp.id)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span className="font-mono text-[11px] font-semibold text-[#AEDD00] tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate font-display text-sm font-bold text-[#F4F5F0] uppercase">
                            {comp.brandName}
                          </span>
                          <span className="text-xs text-[#92978F]">· {comp.officialTitle}</span>
                          <span className="rounded border border-[#F4F5F0]/[0.12] bg-[#080A08] px-1.5 py-0.5 text-[10px] font-semibold text-[#D1D4CC] uppercase">
                            {comp.scope}
                          </span>
                          {!comp.visible && (
                            <span className="rounded border border-amber-400/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300 uppercase">
                              Hidden
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => updateComp(comp.id, { visible: !comp.visible })}
                        title={comp.visible ? 'Hide from public site' : 'Show on public site'}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#F4F5F0]/[0.1] bg-[#080A08] text-[#B3B9B0] transition-colors hover:border-[#AEDD00]/60 hover:text-[#AEDD00]"
                      >
                        {comp.visible ? (
                          <Eye className="h-3.5 w-3.5" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveComp(idx, -1)}
                        title="Move up"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#F4F5F0]/[0.1] bg-[#080A08] text-[#B3B9B0] transition-colors hover:border-[#AEDD00]/60 hover:text-[#AEDD00] disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === comps.length - 1}
                        onClick={() => moveComp(idx, 1)}
                        title="Move down"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#F4F5F0]/[0.1] bg-[#080A08] text-[#B3B9B0] transition-colors hover:border-[#AEDD00]/60 hover:text-[#AEDD00] disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => requestDeleteComp(comp)}
                        title="Remove card"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#F4F5F0]/[0.1] bg-[#080A08] text-[#B3B9B0] transition-colors hover:border-red-400/60 hover:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : comp.id)}
                        title={isExpanded ? 'Collapse editor' : 'Expand editor'}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#F4F5F0]/[0.1] bg-[#080A08] text-[#B3B9B0] transition-colors hover:border-[#AEDD00]/60 hover:text-[#AEDD00]"
                      >
                        {isExpanded ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="space-y-4 border-t border-[#F4F5F0]/[0.08] px-4 py-4">
                      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                        <div>
                          <label className={LABEL_CLASS}>Brand Name</label>
                          <input
                            className={INPUT_CLASS}
                            value={comp.brandName}
                            maxLength={80}
                            onChange={(e) => updateComp(comp.id, { brandName: e.target.value })}
                          />
                        </div>
                        <div>
                          <label className={LABEL_CLASS}>Official Title</label>
                          <input
                            className={INPUT_CLASS}
                            value={comp.officialTitle}
                            maxLength={100}
                            onChange={(e) => updateComp(comp.id, { officialTitle: e.target.value })}
                          />
                        </div>
                        <div>
                          <label className={LABEL_CLASS}>Category</label>
                          <select
                            className={INPUT_CLASS}
                            value={comp.scope}
                            onChange={(e) =>
                              updateComp(comp.id, {
                                scope: e.target.value as BrandedCompetitionScope,
                              })
                            }
                          >
                            <option value="Inter-School">Inter-School</option>
                            <option value="Intra-School">Intra-School</option>
                          </select>
                        </div>
                        <div>
                          <label className={LABEL_CLASS}>Linked Competition ID</label>
                          <input
                            className={INPUT_CLASS}
                            value={comp.linkedCompetitionId}
                            maxLength={64}
                            onChange={(e) =>
                              updateComp(comp.id, { linkedCompetitionId: e.target.value })
                            }
                          />
                        </div>
                        <div>
                          <label className={LABEL_CLASS}>Monogram</label>
                          <input
                            className={INPUT_CLASS}
                            value={comp.monogram}
                            maxLength={4}
                            onChange={(e) =>
                              updateComp(comp.id, { monogram: e.target.value.toUpperCase() })
                            }
                          />
                        </div>
                        <div>
                          <label className={LABEL_CLASS}>Card Surface Tone</label>
                          <select
                            className={INPUT_CLASS}
                            value={comp.accentTone}
                            onChange={(e) =>
                              updateComp(comp.id, {
                                accentTone: e.target
                                  .value as BrandedCompetitionRecord['accentTone'],
                              })
                            }
                          >
                            {COMP_TONES.map((t) => (
                              <option key={t.value} value={t.value}>
                                {t.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className={LABEL_CLASS}>Participation Format</label>
                          <input
                            className={INPUT_CLASS}
                            value={comp.participationFormat}
                            maxLength={120}
                            onChange={(e) =>
                              updateComp(comp.id, { participationFormat: e.target.value })
                            }
                          />
                        </div>
                        <div>
                          <label className={LABEL_CLASS}>Eligibility</label>
                          <input
                            className={INPUT_CLASS}
                            value={comp.eligibility}
                            maxLength={180}
                            onChange={(e) => updateComp(comp.id, { eligibility: e.target.value })}
                          />
                        </div>
                        <div>
                          <label className={LABEL_CLASS}>Deadline Notice</label>
                          <input
                            className={INPUT_CLASS}
                            value={comp.deadline}
                            maxLength={120}
                            onChange={(e) => updateComp(comp.id, { deadline: e.target.value })}
                          />
                        </div>
                      </div>

                      <div className="grid gap-3.5 sm:grid-cols-2">
                        <div>
                          <label className={LABEL_CLASS}>Card Short Description</label>
                          <textarea
                            rows={2}
                            className={INPUT_CLASS}
                            value={comp.shortDescription}
                            maxLength={360}
                            onChange={(e) =>
                              updateComp(comp.id, { shortDescription: e.target.value })
                            }
                          />
                        </div>
                        <div>
                          <label className={LABEL_CLASS}>Full Description (Modal)</label>
                          <textarea
                            rows={2}
                            className={INPUT_CLASS}
                            value={comp.fullDescription}
                            maxLength={1200}
                            onChange={(e) =>
                              updateComp(comp.id, { fullDescription: e.target.value })
                            }
                          />
                        </div>
                      </div>

                      <div className="grid gap-3.5 sm:grid-cols-2">
                        <div>
                          <label className={LABEL_CLASS}>Rules (one per line)</label>
                          <textarea
                            rows={3}
                            className={INPUT_CLASS}
                            value={comp.rules.join('\n')}
                            onChange={(e) =>
                              updateComp(comp.id, {
                                rules: e.target.value.split('\n'),
                              })
                            }
                          />
                        </div>
                        <div className="space-y-3">
                          <div>
                            <label className={LABEL_CLASS}>Submission Instructions</label>
                            <textarea
                              rows={2}
                              className={INPUT_CLASS}
                              value={comp.submissionInstructions}
                              maxLength={500}
                              onChange={(e) =>
                                updateComp(comp.id, { submissionInstructions: e.target.value })
                              }
                            />
                          </div>
                          <div>
                            <label className={LABEL_CLASS}>Guidelines PDF URL (optional)</label>
                            <input
                              className={INPUT_CLASS}
                              placeholder="https://... or /assets/..."
                              value={comp.guidelinesPdfUrl ?? ''}
                              onChange={(e) =>
                                updateComp(comp.id, {
                                  guidelinesPdfUrl: e.target.value.trim() || null,
                                })
                              }
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-6 pt-1 text-xs text-[#D1D4CC]">
                        <label className="inline-flex cursor-pointer items-center gap-2">
                          <input
                            type="checkbox"
                            checked={comp.registrationAvailable}
                            onChange={(e) =>
                              updateComp(comp.id, { registrationAvailable: e.target.checked })
                            }
                            className="h-4 w-4 accent-[#AEDD00]"
                          />
                          <span>Registration Open</span>
                        </label>
                        <label className="inline-flex cursor-pointer items-center gap-2">
                          <input
                            type="checkbox"
                            checked={comp.visible}
                            onChange={(e) => updateComp(comp.id, { visible: e.target.checked })}
                            className="h-4 w-4 accent-[#AEDD00]"
                          />
                          <span>Visible on Public Site</span>
                        </label>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* WORKSHOPS EDITOR */}
      {subTab === 'workshops' && busy !== 'load' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={addWorkshop}
              className="inline-flex items-center gap-2 rounded-lg border border-[#F4F5F0]/[0.16] bg-[#151715] px-3.5 py-2 text-xs font-semibold text-[#F4F5F0] transition-colors hover:border-[#AEDD00] hover:text-[#AEDD00]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Workshop Card</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy !== null}
                onClick={requestResetWorkshops}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#F4F5F0]/[0.12] bg-[#151715] px-3 py-2 text-xs font-semibold text-[#B3B9B0] transition-colors hover:border-white/30 hover:text-white disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Defaults</span>
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={handleSaveWorkshops}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#AEDD00] px-4 py-2 text-xs font-semibold text-[#080A08] transition-colors hover:bg-[#BEEB1A] disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{busy === 'save-workshops' ? 'Saving...' : 'Save Changes'}</span>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {workshops.map((ws, idx) => {
              const isExpanded = expandedId === ws.id;
              return (
                <div
                  key={ws.id}
                  className={`rounded-xl border transition-colors ${
                    ws.visible
                      ? 'border-[#F4F5F0]/[0.11] bg-[#151715]'
                      : 'border-[#F4F5F0]/[0.06] bg-[#101210] opacity-80'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : ws.id)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span className="font-mono text-[11px] font-semibold text-[#AEDD00] tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate font-display text-sm font-bold text-[#F4F5F0] uppercase">
                            {ws.title}
                          </span>
                          {ws.subtitle && (
                            <span className="truncate text-xs text-[#92978F]">· {ws.subtitle}</span>
                          )}
                          {!ws.visible && (
                            <span className="rounded border border-amber-400/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300 uppercase">
                              Hidden
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => updateWorkshop(ws.id, { visible: !ws.visible })}
                        title={ws.visible ? 'Hide from public site' : 'Show on public site'}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#F4F5F0]/[0.1] bg-[#080A08] text-[#B3B9B0] transition-colors hover:border-[#AEDD00]/60 hover:text-[#AEDD00]"
                      >
                        {ws.visible ? (
                          <Eye className="h-3.5 w-3.5" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveWorkshop(idx, -1)}
                        title="Move up"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#F4F5F0]/[0.1] bg-[#080A08] text-[#B3B9B0] transition-colors hover:border-[#AEDD00]/60 hover:text-[#AEDD00] disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === workshops.length - 1}
                        onClick={() => moveWorkshop(idx, 1)}
                        title="Move down"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#F4F5F0]/[0.1] bg-[#080A08] text-[#B3B9B0] transition-colors hover:border-[#AEDD00]/60 hover:text-[#AEDD00] disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => requestDeleteWorkshop(ws)}
                        title="Remove card"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#F4F5F0]/[0.1] bg-[#080A08] text-[#B3B9B0] transition-colors hover:border-red-400/60 hover:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : ws.id)}
                        title={isExpanded ? 'Collapse editor' : 'Expand editor'}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#F4F5F0]/[0.1] bg-[#080A08] text-[#B3B9B0] transition-colors hover:border-[#AEDD00]/60 hover:text-[#AEDD00]"
                      >
                        {isExpanded ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="space-y-4 border-t border-[#F4F5F0]/[0.08] px-4 py-4">
                      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                        <div>
                          <label className={LABEL_CLASS}>Workshop Title</label>
                          <input
                            className={INPUT_CLASS}
                            value={ws.title}
                            maxLength={100}
                            onChange={(e) => updateWorkshop(ws.id, { title: e.target.value })}
                          />
                        </div>
                        <div>
                          <label className={LABEL_CLASS}>Subtitle / Focus</label>
                          <input
                            className={INPUT_CLASS}
                            value={ws.subtitle}
                            maxLength={120}
                            onChange={(e) => updateWorkshop(ws.id, { subtitle: e.target.value })}
                          />
                        </div>
                        <div>
                          <label className={LABEL_CLASS}>Card Surface Tone</label>
                          <select
                            className={INPUT_CLASS}
                            value={ws.accentTone}
                            onChange={(e) =>
                              updateWorkshop(ws.id, {
                                accentTone: e.target.value as WorkshopRecord['accentTone'],
                              })
                            }
                          >
                            {WORKSHOP_TONES.map((t) => (
                              <option key={t.value} value={t.value}>
                                {t.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className={LABEL_CLASS}>Monogram</label>
                          <input
                            className={INPUT_CLASS}
                            value={ws.monogram}
                            maxLength={4}
                            onChange={(e) =>
                              updateWorkshop(ws.id, { monogram: e.target.value.toUpperCase() })
                            }
                          />
                        </div>
                        <div>
                          <label className={LABEL_CLASS}>Format</label>
                          <input
                            className={INPUT_CLASS}
                            value={ws.format}
                            maxLength={120}
                            onChange={(e) => updateWorkshop(ws.id, { format: e.target.value })}
                          />
                        </div>
                        <div>
                          <label className={LABEL_CLASS}>Eligibility</label>
                          <input
                            className={INPUT_CLASS}
                            value={ws.eligibility}
                            maxLength={180}
                            onChange={(e) =>
                              updateWorkshop(ws.id, { eligibility: e.target.value })
                            }
                          />
                        </div>
                        <div>
                          <label className={LABEL_CLASS}>Schedule Notice</label>
                          <input
                            className={INPUT_CLASS}
                            value={ws.scheduleNotice}
                            maxLength={180}
                            onChange={(e) =>
                              updateWorkshop(ws.id, { scheduleNotice: e.target.value })
                            }
                          />
                        </div>
                        <div>
                          <label className={LABEL_CLASS}>Fee Notice</label>
                          <input
                            className={INPUT_CLASS}
                            value={ws.feeNotice}
                            maxLength={180}
                            onChange={(e) => updateWorkshop(ws.id, { feeNotice: e.target.value })}
                          />
                        </div>
                        <div>
                          <label className={LABEL_CLASS}>Primary Action Label</label>
                          <input
                            className={INPUT_CLASS}
                            value={ws.actionLabel}
                            maxLength={40}
                            onChange={(e) =>
                              updateWorkshop(ws.id, { actionLabel: e.target.value })
                            }
                          />
                        </div>
                      </div>

                      <div className="grid gap-3.5 sm:grid-cols-2">
                        <div>
                          <label className={LABEL_CLASS}>Action Route / URL (optional)</label>
                          <input
                            className={INPUT_CLASS}
                            placeholder="/frameforward or https://..."
                            value={ws.actionTo ?? ''}
                            onChange={(e) =>
                              updateWorkshop(ws.id, {
                                actionTo: e.target.value.trim() || null,
                              })
                            }
                          />
                        </div>
                        <div>
                          <label className={LABEL_CLASS}>Secondary Label (optional)</label>
                          <input
                            className={INPUT_CLASS}
                            placeholder="Learn More"
                            value={ws.secondaryLabel ?? ''}
                            maxLength={40}
                            onChange={(e) =>
                              updateWorkshop(ws.id, {
                                secondaryLabel: e.target.value || undefined,
                              })
                            }
                          />
                        </div>
                      </div>

                      <div className="grid gap-3.5 sm:grid-cols-2">
                        <div>
                          <label className={LABEL_CLASS}>Card Short Description</label>
                          <textarea
                            rows={2}
                            className={INPUT_CLASS}
                            value={ws.shortDescription}
                            maxLength={360}
                            onChange={(e) =>
                              updateWorkshop(ws.id, { shortDescription: e.target.value })
                            }
                          />
                        </div>
                        <div>
                          <label className={LABEL_CLASS}>Full Description (Modal)</label>
                          <textarea
                            rows={2}
                            className={INPUT_CLASS}
                            value={ws.fullDescription}
                            maxLength={1200}
                            onChange={(e) =>
                              updateWorkshop(ws.id, { fullDescription: e.target.value })
                            }
                          />
                        </div>
                      </div>

                      <div>
                        <label className={LABEL_CLASS}>Topics Covered (one per line)</label>
                        <textarea
                          rows={3}
                          className={INPUT_CLASS}
                          value={ws.topics.join('\n')}
                          onChange={(e) =>
                            updateWorkshop(ws.id, { topics: e.target.value.split('\n') })
                          }
                        />
                      </div>

                      <label className="inline-flex cursor-pointer items-center gap-2 pt-1 text-xs text-[#D1D4CC]">
                        <input
                          type="checkbox"
                          checked={ws.visible}
                          onChange={(e) => updateWorkshop(ws.id, { visible: e.target.checked })}
                          className="h-4 w-4 accent-[#AEDD00]"
                        />
                        <span>Visible on Public Site</span>
                      </label>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
