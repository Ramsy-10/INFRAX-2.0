import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  DEFAULT_CHATBOT_SUGGESTIONS,
  DEFAULT_CHATBOT_WELCOME,
  fetchAdminChatbotStatus,
  updateAdminChatbotSettings,
} from '../../lib/chatbotApi';
import type { AdminChatbotStatusPayload } from '../../types/infrax';

interface AdminChatbotPanelProps {
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function AdminChatbotPanel({ onNotify }: AdminChatbotPanelProps) {
  const [payload, setPayload] = useState<AdminChatbotStatusPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [enabled, setEnabled] = useState(true);
  const [welcomeMessage, setWelcomeMessage] = useState(DEFAULT_CHATBOT_WELCOME);
  const [suggestedText, setSuggestedText] = useState(DEFAULT_CHATBOT_SUGGESTIONS.join('\n'));
  const [knowledgeNotes, setKnowledgeNotes] = useState('');
  const [rateLimitPerMinute, setRateLimitPerMinute] = useState(10);
  const [rateLimitPerHour, setRateLimitPerHour] = useState(40);
  const [maxMessageLength, setMaxMessageLength] = useState(400);

  const loadSettings = useCallback(async () => {
    try {
      const data = await fetchAdminChatbotStatus();
      setPayload(data);
      setEnabled(data.settings.enabled);
      setWelcomeMessage(data.settings.welcomeMessage);
      setSuggestedText(data.settings.suggestedQuestions.join('\n'));
      setKnowledgeNotes(data.settings.knowledgeNotes);
      setRateLimitPerMinute(data.settings.rateLimitPerMinute);
      setRateLimitPerHour(data.settings.rateLimitPerHour);
      setMaxMessageLength(data.settings.maxMessageLength);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Unable to load Zyra AI settings.'
      );
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await updateAdminChatbotSettings({
        enabled,
        welcomeMessage,
        suggestedQuestions: suggestedText,
        knowledgeNotes,
        rateLimitPerMinute,
        rateLimitPerHour,
        maxMessageLength,
      });
      setPayload(updated);
      setEnabled(updated.settings.enabled);
      setWelcomeMessage(updated.settings.welcomeMessage);
      setSuggestedText(updated.settings.suggestedQuestions.join('\n'));
      setKnowledgeNotes(updated.settings.knowledgeNotes);
      setRateLimitPerMinute(updated.settings.rateLimitPerMinute);
      setRateLimitPerHour(updated.settings.rateLimitPerHour);
      setMaxMessageLength(updated.settings.maxMessageLength);
      onNotify('success', 'Zyra AI settings and limits saved.');
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Unable to save Zyra AI settings.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    setWelcomeMessage(DEFAULT_CHATBOT_WELCOME);
    setSuggestedText(DEFAULT_CHATBOT_SUGGESTIONS.join('\n'));
  };

  const statusLabel = (() => {
    const st = payload?.settings.lastStatus;
    if (st === 'ok') return 'Healthy (Last Reply OK)';
    if (st === 'missing_key') return 'Missing Server Key';
    if (st === 'quota_exhausted') return 'Quota Reached';
    if (st === 'rate_limited') return 'Rate Limit Triggered';
    if (st === 'error') return 'Upstream Error';
    return 'Ready';
  })();

  if (loading) {
    return (
      <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-8 text-center text-sm text-[#92978F]">
        Loading Zyra AI configuration...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#F4F5F0]/[0.09] pb-5">
        <div>
          <p className="ix-kicker">
            AI-Powered Event Guide
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-[#F4F5F0]">
            Zyra AI Guide Settings
          </h1>
          <p className="mt-1 font-sans text-xs text-[#92978F]">
            Configure the Gemini-powered Zyra AI guide widget, starter prompts, supplemental
            knowledge, and abuse-protection limits.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadSettings()}
          className="ix-btn-secondary min-h-[38px] bg-[#151715] px-4 py-2 text-xs"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Refresh Status</span>
        </button>
      </div>

      {/* Operational Status Cards (Zero Secrets Exposed) */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-4">
          <div className="flex items-center justify-between text-[#92978F]">
            <span className="font-sans text-xs font-medium">Widget State</span>
            <Bot className="h-4 w-4 text-[#AEDD00]" />
          </div>
          <p
            className={`mt-2 font-display text-xl font-bold ${
              enabled ? 'text-[#AEDD00]' : 'text-[#92978F]'
            }`}
          >
            {enabled ? 'Enabled' : 'Disabled'}
          </p>
          <p className="mt-1 text-[11px] text-[#92978F]">
            {enabled ? 'Visible to site visitors' : 'Hidden on public pages'}
          </p>
        </div>

        <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-4">
          <div className="flex items-center justify-between text-[#92978F]">
            <span className="font-sans text-xs font-medium">AI Connection</span>
            {payload?.status.aiConfigured ? (
              <CheckCircle2 className="h-4 w-4 text-[#AEDD00]" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-amber-400" />
            )}
          </div>
          <p
            className={`mt-2 font-display text-xl font-bold ${
              payload?.status.aiConfigured ? 'text-[#F4F5F0]' : 'text-amber-300'
            }`}
          >
            {payload?.status.aiConfigured ? 'Connected' : 'Key Required'}
          </p>
          <p className="mt-1 truncate font-sans text-xs text-[#92978F]">
            Model: {payload?.status.model || 'gemini-4-hydrogen'}
          </p>
        </div>

        <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-4">
          <div className="flex items-center justify-between text-[#92978F]">
            <span className="font-sans text-xs font-medium">Usage Today</span>
            <Activity className="h-4 w-4 text-[#AEDD00]" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#F4F5F0] tabular-nums">
            {payload?.settings.dailyRequests ?? 0}
          </p>
          <p className="mt-1 text-[11px] text-[#92978F]">
            Total recorded: {payload?.settings.totalRequests ?? 0}
          </p>
        </div>

        <div className="rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-4">
          <div className="flex items-center justify-between text-[#92978F]">
            <span className="font-sans text-xs font-medium">Last Status</span>
            <ShieldCheck className="h-4 w-4 text-[#AEDD00]" />
          </div>
          <p className="mt-2 font-display text-lg font-bold text-[#F4F5F0]">{statusLabel}</p>
          <p className="mt-1 truncate text-[11px] text-[#92978F]">
            {payload?.settings.lastErrorMessage || 'No recent errors'}
          </p>
        </div>
      </div>

      {!payload?.status.aiConfigured && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-950/20 p-4 text-xs leading-relaxed text-amber-200">
          <strong>AI Service Not Configured:</strong> Ensure a Gemini API secret is configured in
          the server environment (<strong>Settings &gt; Secrets</strong>) so live AI responses work.
        </div>
      )}

      {/* Configuration Form */}
      <form
        onSubmit={handleSave}
        className="space-y-6 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] p-6 sm:p-8"
      >
        <div className="flex items-center justify-between gap-4 border-b border-[#F4F5F0]/[0.09] pb-5">
          <div>
            <h2 className="font-display text-lg font-semibold tracking-tight text-[#F4F5F0]">
              Widget Availability
            </h2>
            <p className="mt-1 font-sans text-xs text-[#92978F]">
              Turn the floating Zyra launcher button on or off across the public website.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2.5 rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-4 py-2.5 font-sans text-xs font-semibold text-[#F4F5F0]">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-4 w-4 accent-[#AEDD00]"
            />
            <span>{enabled ? 'Enabled' : 'Disabled'}</span>
          </label>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2">
            <label className="block font-sans text-xs font-medium text-[#92978F]">
              Welcome Message
            </label>
            <button
              type="button"
              onClick={handleResetDefaults}
              className="inline-flex items-center gap-1.5 font-sans text-xs font-medium text-[#AEDD00] hover:underline"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset Welcome &amp; Prompts to Default</span>
            </button>
          </div>
          <textarea
            rows={4}
            maxLength={600}
            value={welcomeMessage}
            onChange={(e) => setWelcomeMessage(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] p-3 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
          />
        </div>

        <div>
          <label className="block font-sans text-xs font-medium text-[#92978F]">
            Suggested Starter Questions (One Per Line, Up to 12)
          </label>
          <textarea
            rows={6}
            value={suggestedText}
            onChange={(e) => setSuggestedText(e.target.value)}
            placeholder="What is InfraX?"
            className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] p-3 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
          />
        </div>

        <div>
          <label className="block font-sans text-xs font-medium text-[#92978F]">
            Supplemental Knowledge Notes (Optional Organizer Context)
          </label>
          <textarea
            rows={4}
            maxLength={4000}
            value={knowledgeNotes}
            onChange={(e) => setKnowledgeNotes(e.target.value)}
            placeholder="Add extra official clarifications (e.g., dress code, arrival instructions, parking, certificate pickup dates). Public competitions, roadmap, voting status, and FAQ Knowledge Base entries are automatically included."
            className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] p-3 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
          />
          <p className="mt-1 text-[11px] text-[#92978F]">
            Automatically synced with live Competitions, Event Roadmap, Short Film Voting status,
            and published FAQ Knowledge Base entries.
          </p>
        </div>

        <div className="grid gap-4 border-t border-[#F4F5F0]/[0.09] pt-5 sm:grid-cols-3">
          <div>
            <label className="block font-sans text-xs font-medium text-[#92978F]">
              Max Requests / Min (Per IP)
            </label>
            <input
              type="number"
              min={2}
              max={30}
              value={rateLimitPerMinute}
              onChange={(e) => setRateLimitPerMinute(Number(e.target.value) || 10)}
              className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
            />
          </div>

          <div>
            <label className="block font-sans text-xs font-medium text-[#92978F]">
              Max Requests / Hour (Per IP)
            </label>
            <input
              type="number"
              min={5}
              max={300}
              value={rateLimitPerHour}
              onChange={(e) => setRateLimitPerHour(Number(e.target.value) || 40)}
              className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
            />
          </div>

          <div>
            <label className="block font-sans text-xs font-medium text-[#92978F]">
              Max Question Length (Chars)
            </label>
            <input
              type="number"
              min={100}
              max={1000}
              value={maxMessageLength}
              onChange={(e) => setMaxMessageLength(Number(e.target.value) || 400)}
              className="mt-1.5 w-full rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-3 py-2 text-sm text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end border-t border-[#F4F5F0]/[0.09] pt-5">
          <button
            type="submit"
            disabled={saving}
            className="ix-btn-primary px-6 py-3"
          >
            {saving ? 'Saving Settings...' : 'Save Zyra Settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
