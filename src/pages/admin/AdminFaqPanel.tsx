import {
  ExternalLink,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  createAdminFaq,
  deleteAdminFaq,
  FAQ_CATEGORIES,
  fetchAdminFaqs,
  INFRAX_WEBSITE_LINK_PRESETS,
  updateAdminFaq,
} from '../../lib/faqApi';
import type { FAQCategory, FaqKnowledgeEntry } from '../../types/infrax';

interface AdminFaqPanelProps {
  onNotify: (type: 'success' | 'error', text: string) => void;
  onConfirm: (action: {
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  }) => void;
}

interface FaqFormState {
  question: string;
  answer: string;
  keywordsText: string;
  category: FAQCategory;
  websiteLink: string;
  websiteLinkLabel: string;
  published: boolean;
}

const EMPTY_FORM: FaqFormState = {
  question: '',
  answer: '',
  keywordsText: '',
  category: 'General Information',
  websiteLink: '',
  websiteLinkLabel: '',
  published: true,
};

export function AdminFaqPanel({ onNotify, onConfirm }: AdminFaqPanelProps) {
  const [faqs, setFaqs] = useState<FaqKnowledgeEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | FAQCategory>('All');
  const [publishFilter, setPublishFilter] = useState<'All' | 'Published' | 'Unpublished'>('All');

  // Create / Edit Modal
  const [modalMode, setModalMode] = useState<'new' | FaqKnowledgeEntry | null>(null);
  const [form, setForm] = useState<FaqFormState>(EMPTY_FORM);

  const loadFaqs = useCallback(async () => {
    try {
      const list = await fetchAdminFaqs();
      setFaqs(list);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Unable to load FAQ knowledge base.'
      );
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadFaqs();
  }, [loadFaqs]);

  const filteredFaqs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return faqs.filter((item) => {
      if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
      if (publishFilter === 'Published' && !item.published) return false;
      if (publishFilter === 'Unpublished' && item.published) return false;
      if (!q) return true;
      return (
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.keywords.some((kw) => kw.toLowerCase().includes(q))
      );
    });
  }, [faqs, searchQuery, categoryFilter, publishFilter]);

  const stats = useMemo(() => {
    const published = faqs.filter((f) => f.published).length;
    const unpublished = faqs.length - published;
    const categories = new Set(faqs.map((f) => f.category)).size;
    return { total: faqs.length, published, unpublished, categories };
  }, [faqs]);

  const openCreateModal = () => {
    setForm({ ...EMPTY_FORM });
    setModalMode('new');
  };

  const openEditModal = (entry: FaqKnowledgeEntry) => {
    setForm({
      question: entry.question,
      answer: entry.answer,
      keywordsText: entry.keywords.join(', '),
      category: entry.category,
      websiteLink: entry.websiteLink ?? '',
      websiteLinkLabel: entry.websiteLinkLabel ?? '',
      published: entry.published,
    });
    setModalMode(entry);
  };

  const handleSaveFaq = async (e: FormEvent) => {
    e.preventDefault();
    if (!modalMode) return;

    if (form.question.trim().length < 3) {
      onNotify('error', 'Question must be at least 3 characters.');
      return;
    }
    if (form.answer.trim().length < 5) {
      onNotify('error', 'Answer must be at least 5 characters.');
      return;
    }

    setBusyKey('save-faq');
    try {
      const payload = {
        question: form.question.trim(),
        answer: form.answer.trim(),
        keywords: form.keywordsText,
        category: form.category,
        websiteLink: form.websiteLink.trim() || null,
        websiteLinkLabel: form.websiteLinkLabel.trim() || null,
        published: form.published,
      };

      if (modalMode === 'new') {
        const res = await createAdminFaq(payload);
        setFaqs(res.faqs);
        onNotify('success', 'New FAQ entry added to the Zyra AI knowledge base.');
      } else {
        const res = await updateAdminFaq(modalMode.id, payload);
        setFaqs(res.faqs);
        onNotify('success', `Updated FAQ: "${res.faq.question}".`);
      }
      setModalMode(null);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to save FAQ entry.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleTogglePublished = async (entry: FaqKnowledgeEntry) => {
    setBusyKey(`toggle-${entry.id}`);
    try {
      const res = await updateAdminFaq(entry.id, { published: !entry.published });
      setFaqs(res.faqs);
      onNotify(
        'success',
        entry.published
          ? 'FAQ unpublished and hidden from the chatbot.'
          : 'FAQ published and active in the chatbot.'
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to update FAQ visibility.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteFaq = (entry: FaqKnowledgeEntry) => {
    onConfirm({
      title: 'Delete FAQ Entry',
      message: `Are you sure you want to permanently delete "${entry.question}" from the Zyra AI knowledge base?`,
      confirmLabel: 'Delete FAQ',
      onConfirm: async () => {
        const res = await deleteAdminFaq(entry.id);
        setFaqs(res.faqs);
        onNotify('success', 'FAQ entry deleted.');
      },
    });
  };

  const handlePresetSelect = (presetUrl: string) => {
    if (!presetUrl) return;
    const preset = INFRAX_WEBSITE_LINK_PRESETS.find((p) => p.url === presetUrl);
    setForm((prev) => ({
      ...prev,
      websiteLink: presetUrl,
      websiteLinkLabel: prev.websiteLinkLabel.trim() || (preset ? preset.label : ''),
    }));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#F4F5F0]/[0.09] pb-5">
        <div>
          <p className="ix-kicker">
            Zyra AI Guide
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-[#F4F5F0]">
            FAQ Knowledge Base
          </h1>
          <p className="mt-1 font-sans text-xs text-[#92978F]">
            Manage predefined questions, answers, keywords, and official links powering the public
            Zyra AI guide.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="ix-btn-primary min-h-[42px] px-5 py-2.5"
        >
          <Plus className="h-4 w-4" />
          <span>Add FAQ</span>
        </button>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-4">
          <span className="font-sans text-xs font-medium text-[#92978F]">
            Total FAQs
          </span>
          <p className="mt-1.5 font-display text-2xl font-bold text-[#F4F5F0] tabular-nums">
            {stats.total}
          </p>
        </div>
        <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-4">
          <span className="font-sans text-xs font-medium text-[#92978F]">
            Published
          </span>
          <p className="mt-1.5 font-display text-2xl font-bold text-[#AEDD00] tabular-nums">
            {stats.published}
          </p>
        </div>
        <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-4">
          <span className="font-sans text-xs font-medium text-[#92978F]">
            Unpublished
          </span>
          <p className="mt-1.5 font-display text-2xl font-bold text-[#D1D4CC] tabular-nums">
            {stats.unpublished}
          </p>
        </div>
        <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-4">
          <span className="font-sans text-xs font-medium text-[#92978F]">
            Categories Covered
          </span>
          <p className="mt-1.5 font-display text-2xl font-bold text-[#F4F5F0] tabular-nums">
            {stats.categories}
          </p>
        </div>
      </div>

      {/* Search & Filter Controls */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-4 sm:grid-cols-12">
        <div className="relative sm:col-span-6">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#92978F]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search questions, answers, keywords..."
            className="min-h-[40px] w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] py-2 pr-3 pl-9 text-xs text-[#F4F5F0] placeholder:text-[#92978F]/60 focus:border-[#AEDD00] focus:outline-none"
          />
        </div>

        <div className="sm:col-span-3">
          <select
            aria-label="Filter by FAQ category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'All' | FAQCategory)}
            className="min-h-[40px] w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-xs text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
          >
            <option value="All">All Categories</option>
            {FAQ_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-3">
          <select
            aria-label="Filter by publish status"
            value={publishFilter}
            onChange={(e) =>
              setPublishFilter(e.target.value as 'All' | 'Published' | 'Unpublished')
            }
            className="min-h-[40px] w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-xs text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
          >
            <option value="All">All Statuses</option>
            <option value="Published">Published</option>
            <option value="Unpublished">Unpublished</option>
          </select>
        </div>
      </div>

      {/* FAQ List */}
      {loading ? (
        <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-8 text-center text-sm text-[#92978F]">
          Loading FAQ knowledge base...
        </div>
      ) : filteredFaqs.length === 0 ? (
        <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-8 text-center text-sm text-[#92978F]">
          No FAQ entries match your current filter.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredFaqs.map((entry) => (
            <div
              key={entry.id}
              className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-5 transition-colors hover:border-[#F4F5F0]/[0.16]"
            >
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2 font-sans text-xs font-medium">
                    <span className="text-[#AEDD00]">{entry.category}</span>
                    <span aria-hidden="true" className="text-[#F4F5F0]/25">
                      ·
                    </span>
                    <span className={entry.published ? 'text-[#F4F5F0]' : 'text-[#92978F]'}>
                      {entry.published ? 'Published' : 'Unpublished'}
                    </span>
                    {entry.websiteLink && (
                      <>
                        <span aria-hidden="true" className="text-[#F4F5F0]/25">
                          ·
                        </span>
                        <span className="inline-flex items-center gap-1 text-[#92978F]">
                          <ExternalLink className="h-3 w-3 text-[#AEDD00]" />
                          <span>{entry.websiteLink}</span>
                        </span>
                      </>
                    )}
                  </div>

                  <h3 className="font-display text-lg font-semibold text-[#F4F5F0]">
                    {entry.question}
                  </h3>

                  <p className="font-sans text-sm leading-relaxed text-[#D1D4CC]">{entry.answer}</p>

                  {entry.keywords.length > 0 && (
                    <p className="font-sans text-xs text-[#92978F]">
                      Keywords: {entry.keywords.join(', ')}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyKey === `toggle-${entry.id}`}
                    onClick={() => void handleTogglePublished(entry)}
                    className="ix-btn-secondary min-h-[36px] bg-[#080A08] px-3 py-1.5 text-xs"
                  >
                    {entry.published ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        <span>Unpublish</span>
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5 text-[#AEDD00]" />
                        <span>Publish</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditModal(entry)}
                    className="ix-btn-secondary min-h-[36px] bg-[#080A08] px-3 py-1.5 text-xs"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDeleteFaq(entry)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-red-500/30 bg-[#080A08] px-3 py-1.5 font-sans text-xs font-semibold text-red-300 transition-colors hover:border-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalMode && (
        <div
          role="dialog"
          aria-modal="true"
          className="ix-overlay fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSaveFaq}
            className="max-h-[90vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-xl border border-[#F4F5F0]/[0.14] bg-[#151715] p-6"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#F4F5F0]/[0.09] pb-3">
              <div>
                <p className="ix-kicker text-[11px]">
                  FAQ Knowledge Base
                </p>
                <h2 className="mt-1 font-display text-xl font-semibold text-[#F4F5F0]">
                  {modalMode === 'new' ? 'Create FAQ Entry' : 'Edit FAQ Entry'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                aria-label="Close modal"
                className="rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] p-2 text-[#92978F] transition-colors hover:text-[#F4F5F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
              <div className="sm:col-span-8">
                <label className="block font-sans text-xs font-medium text-[#92978F]">
                  Question
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={240}
                  value={form.question}
                  onChange={(e) => setForm((f) => ({ ...f, question: e.target.value }))}
                  placeholder="e.g. How do I register for Short Film?"
                  className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block font-sans text-xs font-medium text-[#92978F]">
                  Category
                </label>
                <select
                  value={form.category}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, category: e.target.value as FAQCategory }))
                  }
                  className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
                >
                  {FAQ_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block font-sans text-xs font-medium text-[#92978F]">
                Answer
              </label>
              <textarea
                rows={4}
                required
                minLength={5}
                maxLength={2000}
                value={form.answer}
                onChange={(e) => setForm((f) => ({ ...f, answer: e.target.value }))}
                placeholder="Accurate, concise answer drawn from official InfraX information..."
                className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] p-3 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-sans text-xs font-medium text-[#92978F]">
                Keywords &amp; Phrases (Comma-Separated)
              </label>
              <input
                type="text"
                value={form.keywordsText}
                onChange={(e) => setForm((f) => ({ ...f, keywordsText: e.target.value }))}
                placeholder="register, sign up, participate, registration link, form"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-[#92978F]">
                Add natural phrasings and synonyms visitors might type when asking this question.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <label className="block font-sans text-xs font-medium text-[#92978F]">
                  Quick Link Preset
                </label>
                <select
                  value=""
                  onChange={(e) => handlePresetSelect(e.target.value)}
                  className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-xs text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
                >
                  <option value="">Choose website route...</option>
                  {INFRAX_WEBSITE_LINK_PRESETS.map((p) => (
                    <option key={p.url} value={p.url}>
                      {p.label} ({p.url})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-4">
                <label className="block font-sans text-xs font-medium text-[#92978F]">
                  Website Link (Optional)
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={form.websiteLink}
                  onChange={(e) => setForm((f) => ({ ...f, websiteLink: e.target.value }))}
                  placeholder="/competitions or https://..."
                  className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block font-sans text-xs font-medium text-[#92978F]">
                  Link Button Label
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={form.websiteLinkLabel}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, websiteLinkLabel: e.target.value }))
                  }
                  placeholder="Explore Competitions"
                  className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-[#F4F5F0]">
              <input
                type="checkbox"
                checked={form.published}
                onChange={(e) => setForm((f) => ({ ...f, published: e.target.checked }))}
                className="h-4 w-4 accent-[#AEDD00]"
              />
              <span>Published (Visible and searchable in Zyra AI Guide)</span>
            </label>

            <div className="flex justify-end gap-2.5 border-t border-[#F4F5F0]/[0.09] pt-4">
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="ix-btn-secondary min-h-[40px] bg-[#080A08] px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyKey === 'save-faq'}
                className="ix-btn-primary min-h-[40px] px-5 py-2 text-xs"
              >
                {busyKey === 'save-faq' ? 'Saving...' : 'Save FAQ'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
