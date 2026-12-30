import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Globe,
  Mail,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { fetchAdminContactSettings, updateAdminContactSettings } from '../../lib/contactApi';
import { buildWhatsAppChatUrl } from '../../lib/whatsappUtils';
import type { CommitteeMember, ContactSettings } from '../../types/infrax';

interface AdminContactPanelProps {
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function AdminContactPanel({ onNotify }: AdminContactPanelProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState<ContactSettings>({
    pageHeading: 'Contact Us',
    introDescription:
      'Have a question about InfraX, our competitions, or participation? Get in touch with our organizing team.',
    contactSectionHeading: 'Official Channels',
    institutionName: 'Bandaranayaka Maha Vidyalaya ICT Society',
    institutionDescription: 'Organizing Committee, InfraX ICT Day',
    institutionLocation: 'Kegalle, Sri Lanka',
    emailAddress: 'ictclub.bmv@gmail.com',
    instagramUrl: 'https://www.instagram.com/bcis.official/',
    facebookUrl: 'https://www.facebook.com/TheBCIS',
    whatsappUrl: 'https://whatsapp.com/channel/0029Vb9LYhx96H4Z2tntrh2R',
    youtubeUrl: '',
    ticName: '',
    ticDesignation: '',
    ticEmail: '',
    showEmail: true,
    showInstagram: true,
    showFacebook: true,
    showWhatsapp: true,
    showYoutube: false,
    showTic: false,
    committeeMembers: [],
    updatedAt: '',
  });

  const loadSettings = useCallback(async () => {
    try {
      const data = await fetchAdminContactSettings();
      setForm(data);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Unable to load contact page settings.'
      );
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleAddMember = () => {
    const newMember: CommitteeMember = {
      id: `member-${Date.now()}`,
      name: '',
      designation: 'Committee Member',
      whatsappNumber: '',
      show: true,
      displayOrder: form.committeeMembers.length + 1,
      updatedAt: new Date().toISOString(),
    };
    setForm((prev) => ({
      ...prev,
      committeeMembers: [...prev.committeeMembers, newMember],
    }));
  };

  const handleRemoveMember = (id: string) => {
    setForm((prev) => ({
      ...prev,
      committeeMembers: prev.committeeMembers.filter((m) => m.id !== id),
    }));
  };

  const handleMoveMember = (index: number, direction: 'up' | 'down') => {
    const list = [...form.committeeMembers];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= list.length) return;
    const temp = list[index];
    list[index] = list[targetIndex];
    list[targetIndex] = temp;
    list.forEach((m, idx) => {
      m.displayOrder = idx + 1;
    });
    setForm((prev) => ({ ...prev, committeeMembers: list }));
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const invalidMember = form.committeeMembers.find(
      (m) => (m.whatsappNumber || '').trim() !== '' && !buildWhatsAppChatUrl(m.whatsappNumber)
    );
    if (invalidMember) {
      onNotify(
        'error',
        `Invalid WhatsApp number for ${invalidMember.designation || 'committee member'}. Enter a valid international number (e.g. +94 77 123 4567) or Sri Lankan number (e.g. 0771234567).`
      );
      return;
    }

    setSaving(true);
    try {
      const updated = await updateAdminContactSettings(form);
      setForm(updated);
      onNotify('success', 'Contact Page Settings and Organizing Committee updated successfully.');
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Unable to save contact settings.'
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-8 text-center text-sm text-[#92978F]">
        Loading Contact Page Settings...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#F4F5F0]/[0.09] pb-5">
        <div>
          <p className="ix-kicker">
            Public Page Management
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-[#F4F5F0]">
            Contact Page Settings
          </h1>
          <p className="mt-1 font-sans text-xs text-[#92978F]">
            Manage contact headings, institutional info, official channels, social links, organizing
            committee bearers, and public visibility.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadSettings()}
          className="ix-btn-secondary min-h-[38px] bg-[#151715] px-4 py-2 text-xs"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      <form
        onSubmit={handleSave}
        className="space-y-8 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-6 sm:p-8"
      >
        {/* Page Content */}
        <div className="space-y-5">
          <h2 className="border-b border-[#F4F5F0]/[0.09] pb-3 font-display text-lg font-semibold tracking-tight text-[#F4F5F0]">
            Page Header &amp; Content
          </h2>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className="block font-sans text-xs font-medium text-[#92978F]">
                Page Heading
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={form.pageHeading}
                onChange={(e) => setForm({ ...form, pageHeading: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3.5 py-2.5 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-sans text-xs font-medium text-[#92978F]">
                Contact Section Heading
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={form.contactSectionHeading}
                onChange={(e) => setForm({ ...form, contactSectionHeading: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3.5 py-2.5 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block font-sans text-xs font-medium text-[#92978F]">
              Introductory Description
            </label>
            <textarea
              rows={2}
              maxLength={500}
              value={form.introDescription}
              onChange={(e) => setForm({ ...form, introDescription: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] p-3 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
            />
          </div>
        </div>

        {/* Organizing Institution */}
        <div className="space-y-5 border-t border-[#F4F5F0]/[0.09] pt-6">
          <h2 className="border-b border-[#F4F5F0]/[0.09] pb-3 font-display text-lg font-semibold tracking-tight text-[#F4F5F0]">
            Organizing Institution
          </h2>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className="block font-sans text-xs font-medium text-[#92978F]">
                Institution Name
              </label>
              <input
                type="text"
                required
                maxLength={150}
                value={form.institutionName}
                onChange={(e) => setForm({ ...form, institutionName: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3.5 py-2.5 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-sans text-xs font-medium text-[#92978F]">
                Location
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={form.institutionLocation}
                onChange={(e) => setForm({ ...form, institutionLocation: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3.5 py-2.5 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block font-sans text-xs font-medium text-[#92978F]">
              Institution Description
            </label>
            <input
              type="text"
              maxLength={250}
              value={form.institutionDescription}
              onChange={(e) => setForm({ ...form, institutionDescription: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3.5 py-2.5 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
            />
          </div>
        </div>

        {/* Organizing Committee Management */}
        <div className="space-y-5 border-t border-[#F4F5F0]/[0.09] pt-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#F4F5F0]/[0.09] pb-3">
            <div>
              <h2 className="font-display text-lg font-semibold tracking-tight text-[#F4F5F0]">
                Organizing Committee Bearers
              </h2>
              <p className="mt-0.5 text-xs text-[#92978F]">
                Manage key office bearers (President, Secretary, Organizer, Teacher-in-Charge, etc.).
                Configure full names, positions, optional WhatsApp contact numbers, and public visibility.
              </p>
            </div>
            <button
              type="button"
              onClick={handleAddMember}
              className="ix-btn-primary min-h-[40px] px-4 py-2 text-xs"
            >
              <Plus className="h-4 w-4" />
              <span>Add Member</span>
            </button>
          </div>

          <div className="space-y-4">
            {form.committeeMembers.map((member, index) => (
              <div
                key={member.id}
                className="space-y-4 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#080A08] p-5"
              >
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block font-sans text-xs font-medium text-[#92978F]">
                      Full Name
                    </label>
                    <input
                      type="text"
                      maxLength={150}
                      value={member.name}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          committeeMembers: form.committeeMembers.map((m) =>
                            m.id === member.id ? { ...m, name: e.target.value } : m
                          ),
                        })
                      }
                      placeholder="e.g. A. B. Perera (Leave blank for TBA)"
                      className="mt-1 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#151715] px-3.5 py-2 text-xs text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-sans text-xs font-medium text-[#92978F]">
                      Position / Designation
                    </label>
                    <input
                      type="text"
                      maxLength={150}
                      value={member.designation}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          committeeMembers: form.committeeMembers.map((m) =>
                            m.id === member.id ? { ...m, designation: e.target.value } : m
                          ),
                        })
                      }
                      placeholder="e.g. President / Secretary / Organizer"
                      className="mt-1 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#151715] px-3.5 py-2 text-xs text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-sans text-xs font-medium text-[#92978F]">
                      WhatsApp Number (Optional)
                    </label>
                    <input
                      type="tel"
                      maxLength={50}
                      value={member.whatsappNumber || ''}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          committeeMembers: form.committeeMembers.map((m) =>
                            m.id === member.id ? { ...m, whatsappNumber: e.target.value } : m
                          ),
                        })
                      }
                      placeholder="e.g. +94 77 123 4567 or 0771234567"
                      className="mt-1 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#151715] px-3.5 py-2 text-xs text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
                    />
                    {(member.whatsappNumber || '').trim() !== '' && (() => {
                      const previewUrl = buildWhatsAppChatUrl(member.whatsappNumber);
                      return previewUrl ? (
                        <p className="mt-1 truncate font-sans text-[11px] text-[#AEDD00]">
                          Link: {previewUrl}
                        </p>
                      ) : (
                        <p className="mt-1 font-sans text-[11px] text-amber-300">
                          Use Sri Lankan format (0771234567 / +94771234567) or full country code.
                        </p>
                      );
                    })()}
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-[#F4F5F0]/[0.09] pt-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#92978F]">
                    <input
                      type="checkbox"
                      checked={member.show}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          committeeMembers: form.committeeMembers.map((m) =>
                            m.id === member.id ? { ...m, show: e.target.checked } : m
                          ),
                        })
                      }
                      className="h-4 w-4 accent-[#AEDD00]"
                    />
                    <span className="font-sans font-semibold text-[#F4F5F0]">Show on Public Page</span>
                  </label>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => handleMoveMember(index, 'up')}
                      className="rounded-lg border border-[#F4F5F0]/[0.14] bg-[#151715] px-2.5 py-1 text-[11px] font-semibold text-[#F4F5F0] transition-colors hover:border-[#AEDD00] disabled:opacity-30"
                      title="Move Up"
                    >
                      <ArrowUp className="mr-1 inline h-3 w-3" /> Up
                    </button>
                    <button
                      type="button"
                      disabled={index === form.committeeMembers.length - 1}
                      onClick={() => handleMoveMember(index, 'down')}
                      className="rounded-lg border border-[#F4F5F0]/[0.14] bg-[#151715] px-2.5 py-1 text-[11px] font-semibold text-[#F4F5F0] transition-colors hover:border-[#AEDD00] disabled:opacity-30"
                      title="Move Down"
                    >
                      <ArrowDown className="mr-1 inline h-3 w-3" /> Down
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveMember(member.id)}
                      className="rounded-lg border border-red-500/30 bg-[#151715] px-2.5 py-1 text-[11px] font-semibold text-red-300 transition-colors hover:border-red-400"
                      title="Delete Member"
                    >
                      <Trash2 className="mr-1 inline h-3 w-3" /> Remove
                    </button>
                  </div>
                </div>
              </div>
            ))}

            {form.committeeMembers.length === 0 && (
              <div className="rounded-xl border border-dashed border-[#F4F5F0]/[0.14] p-6 text-center text-xs text-[#92978F]">
                No committee members added yet. Click &quot;Add Member&quot; above.
              </div>
            )}
          </div>
        </div>

        {/* Contact Details & Visibility Controls */}
        <div className="space-y-5 border-t border-[#F4F5F0]/[0.09] pt-6">
          <h2 className="border-b border-[#F4F5F0]/[0.09] pb-3 font-display text-lg font-semibold tracking-tight text-[#F4F5F0]">
            Contact Channels &amp; Visibility
          </h2>

          <div className="grid gap-5 sm:grid-cols-2">
            {/* Email */}
            <div className="space-y-2 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#080A08] p-4">
              <div className="flex items-center justify-between">
                <label className="font-sans text-xs font-semibold text-[#F4F5F0]">
                  Official Email
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#92978F]">
                  <input
                    type="checkbox"
                    checked={form.showEmail}
                    onChange={(e) => setForm({ ...form, showEmail: e.target.checked })}
                    className="h-4 w-4 accent-[#AEDD00]"
                  />
                  <span>Show</span>
                </label>
              </div>
              <input
                type="email"
                maxLength={120}
                value={form.emailAddress}
                onChange={(e) => setForm({ ...form, emailAddress: e.target.value })}
                placeholder="ictclub.bmv@gmail.com"
                className="w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#151715] px-3 py-2 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
              />
            </div>

            {/* Instagram */}
            <div className="space-y-2 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#080A08] p-4">
              <div className="flex items-center justify-between">
                <label className="font-sans text-xs font-semibold text-[#F4F5F0]">
                  Instagram URL
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#92978F]">
                  <input
                    type="checkbox"
                    checked={form.showInstagram}
                    onChange={(e) => setForm({ ...form, showInstagram: e.target.checked })}
                    className="h-4 w-4 accent-[#AEDD00]"
                  />
                  <span>Show</span>
                </label>
              </div>
              <input
                type="url"
                maxLength={300}
                value={form.instagramUrl}
                onChange={(e) => setForm({ ...form, instagramUrl: e.target.value })}
                placeholder="https://www.instagram.com/..."
                className="w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#151715] px-3 py-2 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
              />
            </div>

            {/* Facebook */}
            <div className="space-y-2 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#080A08] p-4">
              <div className="flex items-center justify-between">
                <label className="font-sans text-xs font-semibold text-[#F4F5F0]">
                  Facebook URL
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#92978F]">
                  <input
                    type="checkbox"
                    checked={form.showFacebook}
                    onChange={(e) => setForm({ ...form, showFacebook: e.target.checked })}
                    className="h-4 w-4 accent-[#AEDD00]"
                  />
                  <span>Show</span>
                </label>
              </div>
              <input
                type="url"
                maxLength={300}
                value={form.facebookUrl}
                onChange={(e) => setForm({ ...form, facebookUrl: e.target.value })}
                placeholder="https://www.facebook.com/..."
                className="w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#151715] px-3 py-2 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
              />
            </div>

            {/* WhatsApp */}
            <div className="space-y-2 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#080A08] p-4">
              <div className="flex items-center justify-between">
                <label className="font-sans text-xs font-semibold text-[#F4F5F0]">
                  WhatsApp Channel URL
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#92978F]">
                  <input
                    type="checkbox"
                    checked={form.showWhatsapp}
                    onChange={(e) => setForm({ ...form, showWhatsapp: e.target.checked })}
                    className="h-4 w-4 accent-[#AEDD00]"
                  />
                  <span>Show</span>
                </label>
              </div>
              <input
                type="url"
                maxLength={300}
                value={form.whatsappUrl}
                onChange={(e) => setForm({ ...form, whatsappUrl: e.target.value })}
                placeholder="https://whatsapp.com/channel/..."
                className="w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#151715] px-3 py-2 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
              />
            </div>

            {/* YouTube */}
            <div className="space-y-2 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#080A08] p-4 sm:col-span-2">
              <div className="flex items-center justify-between">
                <label className="font-sans text-xs font-semibold text-[#F4F5F0]">
                  YouTube Channel URL (Optional)
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#92978F]">
                  <input
                    type="checkbox"
                    checked={form.showYoutube}
                    onChange={(e) => setForm({ ...form, showYoutube: e.target.checked })}
                    className="h-4 w-4 accent-[#AEDD00]"
                  />
                  <span>Show</span>
                </label>
              </div>
              <input
                type="url"
                maxLength={300}
                value={form.youtubeUrl}
                onChange={(e) => setForm({ ...form, youtubeUrl: e.target.value })}
                placeholder="https://youtube.com/..."
                className="w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#151715] px-3 py-2 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Teacher-in-Charge */}
        <div className="space-y-5 border-t border-[#F4F5F0]/[0.09] pt-6">
          <div className="flex items-center justify-between border-b border-[#F4F5F0]/[0.09] pb-3">
            <h2 className="font-display text-lg font-semibold tracking-tight text-[#F4F5F0]">
              Teacher-in-Charge Information
            </h2>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#F4F5F0]">
              <input
                type="checkbox"
                checked={form.showTic}
                onChange={(e) => setForm({ ...form, showTic: e.target.checked })}
                className="h-4 w-4 accent-[#AEDD00]"
              />
              <span className="font-sans font-semibold text-[#F4F5F0]">Show Teacher-in-Charge</span>
            </label>
          </div>

          <div className="grid gap-5 sm:grid-cols-3">
            <div>
              <label className="block font-sans text-xs font-medium text-[#92978F]">
                Name
              </label>
              <input
                type="text"
                maxLength={150}
                value={form.ticName}
                onChange={(e) => setForm({ ...form, ticName: e.target.value })}
                placeholder="e.g. Mr. S. Kumara"
                className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3.5 py-2.5 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-sans text-xs font-medium text-[#92978F]">
                Designation
              </label>
              <input
                type="text"
                maxLength={150}
                value={form.ticDesignation}
                onChange={(e) => setForm({ ...form, ticDesignation: e.target.value })}
                placeholder="Teacher-in-Charge, ICT Club"
                className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3.5 py-2.5 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-sans text-xs font-medium text-[#92978F]">
                Official Email (Optional)
              </label>
              <input
                type="email"
                maxLength={120}
                value={form.ticEmail}
                onChange={(e) => setForm({ ...form, ticEmail: e.target.value })}
                placeholder="teacher@example.edu.lk"
                className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3.5 py-2.5 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end border-t border-[#F4F5F0]/[0.09] pt-6">
          <button
            type="submit"
            disabled={saving}
            className="ix-btn-primary min-h-[46px] px-7 py-3"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? 'Saving Changes...' : 'Save Contact Settings'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
