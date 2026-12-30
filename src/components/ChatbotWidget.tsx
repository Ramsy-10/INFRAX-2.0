import {
  ArrowRight,
  Download,
  ExternalLink,
  Loader2,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { useSiteData } from '../context/SiteDataContext';
import {
  AiChatError,
  CHATBOT_UPDATED_EVENT,
  DEFAULT_CHATBOT_SUGGESTIONS,
  DEFAULT_CHATBOT_WELCOME,
  fetchPublicChatbotConfig,
  sendAiChatMessage,
} from '../lib/chatbotApi';
import { FAQ_UPDATED_EVENT } from '../lib/faqApi';
import { downloadStoredPdf } from '../lib/pdfStorage';
import type {
  AiChatHistoryItem,
  AiChatLink,
  PublicChatbotConfig,
} from '../types/infrax';

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  isError?: boolean;
  links?: AiChatLink[];
  suggestedQuestions?: string[];
}

function createWelcomeMessage(
  welcomeText: string,
  suggestions: string[]
): ChatMessage {
  return {
    id: 'assistant-welcome',
    sender: 'assistant',
    text: welcomeText || DEFAULT_CHATBOT_WELCOME,
    suggestedQuestions: suggestions,
  };
}

export function ChatbotWidget() {
  const navigate = useNavigate();
  const { competitions, documents, siteContent } = useSiteData();

  const [config, setConfig] = useState<PublicChatbotConfig>({
    enabled: true,
    welcomeMessage: DEFAULT_CHATBOT_WELCOME,
    suggestedQuestions: [...DEFAULT_CHATBOT_SUGGESTIONS],
    maxMessageLength: 400,
    aiConfigured: true,
  });
  const [configLoaded, setConfigLoaded] = useState(false);

  const [isOpen, setIsOpen] = useState(false);
  const [hasOpenedOnce, setHasOpenedOnce] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [downloadingDocId, setDownloadingDocId] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    createWelcomeMessage(DEFAULT_CHATBOT_WELCOME, [...DEFAULT_CHATBOT_SUGGESTIONS]),
  ]);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const loadConfig = useCallback(async () => {
    try {
      const next = await fetchPublicChatbotConfig();
      setConfig(next);
      setConfigLoaded(true);
    } catch {
      setConfigLoaded(true);
    }
  }, []);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  useEffect(() => {
    const handleRefresh = () => {
      void loadConfig();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void loadConfig();
      }
    };

    window.addEventListener(CHATBOT_UPDATED_EVENT, handleRefresh);
    window.addEventListener(FAQ_UPDATED_EVENT, handleRefresh);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener(CHATBOT_UPDATED_EVENT, handleRefresh);
      window.removeEventListener(FAQ_UPDATED_EVENT, handleRefresh);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [loadConfig]);

  // Keep initial welcome bubble synchronized with admin config while conversation hasn't started
  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0]?.id === 'assistant-welcome') {
        return [createWelcomeMessage(config.welcomeMessage, config.suggestedQuestions)];
      }
      return prev;
    });
  }, [config.welcomeMessage, config.suggestedQuestions]);

  useEffect(() => {
    if (isOpen) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, isSending, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setHasOpenedOnce(true);
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 120);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  const sendQuestion = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed || isSending) return;

      const userMessage: ChatMessage = {
        id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        sender: 'user',
        text: trimmed,
      };

      const compactHistory: AiChatHistoryItem[] = messages
        .filter((m) => m.id !== 'assistant-welcome' && !m.isError)
        .slice(-4)
        .map((m) => ({
          role: m.sender === 'user' ? 'user' : 'model',
          text: m.text,
        }));

      setMessages((prev) => [...prev, userMessage]);
      setInputValue('');
      setIsSending(true);

      try {
        const res = await sendAiChatMessage({
          message: trimmed,
          history: compactHistory,
          siteContent,
          competitions,
        });

        const assistantMessage: ChatMessage = {
          id: `assistant-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          sender: 'assistant',
          text: res.reply,
          links: res.links,
        };
        setMessages((prev) => [...prev, assistantMessage]);
      } catch (err) {
        let errorText =
          'Zyra is temporarily unavailable right now. Please explore the Competitions, Event Schedule, and Voting pages directly.';
        if (err instanceof AiChatError) {
          errorText = err.message;
        } else if (err instanceof Error && err.name === 'AbortError') {
          errorText =
            'The AI response took too long. Please try asking again in a moment.';
        }

        const fallbackLinks: AiChatLink[] = [
          { label: 'Explore Competitions', url: '/competitions' },
          { label: 'Event Roadmap', url: '/timeline' },
        ];

        setMessages((prev) => [
          ...prev,
          {
            id: `assistant-err-${Date.now()}`,
            sender: 'assistant',
            text: errorText,
            isError: true,
            links: fallbackLinks,
          },
        ]);
      } finally {
        setIsSending(false);
        window.setTimeout(() => {
          inputRef.current?.focus();
        }, 40);
      }
    },
    [isSending, messages, siteContent, competitions]
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendQuestion(inputValue);
  };

  const handleClear = () => {
    if (isSending) return;
    setMessages([createWelcomeMessage(config.welcomeMessage, config.suggestedQuestions)]);
    setInputValue('');
    inputRef.current?.focus();
  };

  const handleLinkClick = async (link: AiChatLink) => {
    if (link.docId) {
      setDownloadingDocId(link.docId);
      try {
        const docRec = documents.find((d) => d.id === link.docId);
        await downloadStoredPdf(link.docId, docRec?.fileName || 'guidelines.pdf');
      } catch {
        navigate(link.url);
      } finally {
        setDownloadingDocId(null);
      }
      return;
    }

    if (/^https?:\/\//i.test(link.url)) {
      window.open(link.url, '_blank', 'noopener,noreferrer');
      return;
    }

    const [routePath, hashPart] = link.url.split('#');
    const targetPath = routePath || '/';
    navigate(targetPath);

    if (hashPart) {
      window.setTimeout(() => {
        const el = document.getElementById(hashPart);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth' });
        }
      }, 120);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    if (window.innerWidth < 640) {
      setIsOpen(false);
    }
  };

  if (configLoaded && !config.enabled) {
    return null;
  }

  const _openedOnce = hasOpenedOnce;
  void _openedOnce;

  return (
    <div className="fixed right-3 bottom-3 z-40 sm:right-5 sm:bottom-5">
      {/* Compact Floating Chat Window */}
      <div
        role="dialog"
        aria-label="Zyra AI Guide"
        aria-hidden={!isOpen}
        className={`mb-3 flex w-[calc(100vw-1.5rem)] max-w-[395px] flex-col overflow-hidden rounded-2xl border border-[#F4F5F0]/[0.12] bg-[#0F110F]/98 text-[#F4F5F0] backdrop-blur-xl shadow-[0_28px_80px_rgba(0,0,0,0.85)] transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
          isOpen
            ? 'pointer-events-auto translate-y-0 scale-100 opacity-100'
            : 'pointer-events-none hidden translate-y-3 scale-95 opacity-0'
        }`}
        style={{ maxHeight: 'min(560px, calc(100dvh - 5.5rem))' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b ix-divider bg-[#151715] px-4 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#AEDD00]/65 bg-[#080A08] shadow-[0_0_12px_rgba(174,221,0,0.22)]">
              <img
                src="/assets/zyra.png"
                alt="Zyra AI Guide"
                className="h-full w-full object-cover object-top"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="font-display text-base font-semibold leading-tight tracking-tight text-[#F4F5F0]">
                  Zyra
                </h2>
                <span className="font-sans text-[11px] font-semibold text-[#AEDD00]">
                  · AI Guide
                </span>
              </div>
              <p className="font-sans text-[11px] font-medium text-[#92978F]">
                Official Event Guide · InfraX 2027
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleClear}
              disabled={isSending}
              aria-label="Clear conversation"
              title="Clear conversation"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#F4F5F0]/12 bg-[#080A08] text-[#92978F] transition-colors hover:border-[#AEDD00]/70 hover:bg-[#1B1E1B] hover:text-[#AEDD00] disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close Zyra chat"
              title="Close"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#F4F5F0]/12 bg-[#080A08] text-[#92978F] transition-colors hover:border-[#AEDD00]/70 hover:bg-[#1B1E1B] hover:text-[#F4F5F0]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Message List */}
        <div
          aria-live="polite"
          className="flex-1 space-y-3.5 overflow-y-auto px-4 py-4"
        >
          {messages.map((msg) => {
            if (msg.sender === 'user') {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-xl rounded-br-sm bg-[#AEDD00] px-3.5 py-2.5 text-sm font-medium leading-relaxed text-[#080A08]">
                    {msg.text}
                  </div>
                </div>
              );
            }

            return (
              <div key={msg.id} className="flex items-start gap-2 justify-start">
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#AEDD00]/55 bg-[#080A08]">
                  <img
                    src="/assets/zyra.png"
                    alt="Zyra"
                    className="h-full w-full object-cover object-top"
                  />
                </div>
                <div
                  className={`max-w-[86%] space-y-2 rounded-xl rounded-tl-sm border px-3.5 py-2.5 text-sm text-[#F4F5F0] ${
                    msg.isError
                      ? 'border-amber-500/35 bg-[#191610]'
                      : 'border-[#F4F5F0]/[0.08] bg-[#151715]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 border-b border-[#F4F5F0]/[0.06] pb-1 font-sans text-[11px] font-semibold text-[#AEDD00]">
                    <span>Zyra</span>
                    <span className="text-[10px] font-medium text-[#92978F]">AI Guide</span>
                  </div>

                  <p className="whitespace-pre-line text-[13.5px] leading-relaxed text-[#F4F5F0]/95">
                    {msg.text}
                  </p>

                  {msg.links && msg.links.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {msg.links.map((link) => {
                        const isExternal = /^https?:\/\//i.test(link.url);
                        const isDownloading = Boolean(
                          link.docId && downloadingDocId === link.docId
                        );
                        return (
                          <button
                            key={`${link.url}-${link.label}`}
                            type="button"
                            disabled={isDownloading}
                            onClick={() => void handleLinkClick(link)}
                            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#AEDD00]/55 bg-[#080A08] px-3 py-1.5 text-xs font-semibold text-[#AEDD00] transition-colors hover:bg-[#AEDD00] hover:text-[#080A08] disabled:opacity-50"
                          >
                            {link.docId ? (
                              <Download className="h-3.5 w-3.5 shrink-0" />
                            ) : isExternal ? (
                              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                            ) : (
                              <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                            )}
                            <span>{isDownloading ? 'Downloading...' : link.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {msg.suggestedQuestions && msg.suggestedQuestions.length > 0 && (
                    <div className="space-y-1.5 border-t ix-divider pt-2.5">
                      <p className="font-sans text-[11px] font-medium uppercase tracking-[0.06em] text-[#92978F]">
                        Suggested Questions
                      </p>
                      <div className="flex flex-col gap-1.5">
                        {msg.suggestedQuestions.map((sq) => (
                          <button
                            key={sq}
                            type="button"
                            disabled={isSending}
                            onClick={() => void sendQuestion(sq)}
                            className="flex min-h-[34px] w-full items-center justify-between gap-2 rounded-lg border border-[#F4F5F0]/[0.09] bg-[#080A08] px-3 py-1.5 text-left text-xs text-[#F4F5F0]/90 transition-colors hover:border-[#AEDD00]/70 hover:bg-[#1B1E1B] hover:text-[#AEDD00] disabled:opacity-50"
                          >
                            <span>{sq}</span>
                            <ArrowRight className="h-3 w-3 shrink-0 text-[#AEDD00]" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {isSending && (
            <div className="flex items-start gap-2 justify-start">
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#AEDD00]/55 bg-[#080A08]">
                <img
                  src="/assets/zyra.png"
                  alt="Zyra"
                  className="h-full w-full object-cover object-top"
                />
              </div>
              <div className="inline-flex items-center gap-2 rounded-xl rounded-tl-sm border border-[#F4F5F0]/[0.08] bg-[#151715] px-3.5 py-2.5 text-xs text-[#92978F]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#AEDD00]" />
                <span>Zyra is thinking...</span>
              </div>
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* Input Form */}
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 border-t ix-divider bg-[#151715] p-3"
        >
          <input
            ref={inputRef}
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="Ask Zyra anything about InfraX..."
            aria-label="Ask Zyra anything about InfraX"
            maxLength={config.maxMessageLength}
            disabled={isSending}
            className="ix-input min-h-[42px] flex-1"
          />
          <button
            type="submit"
            disabled={!inputValue.trim() || isSending}
            aria-label="Send message"
            className="ix-btn-primary min-h-[42px] min-w-[44px] px-3.5"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>

      {/* Floating Launcher Button */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-label={isOpen ? 'Close Zyra AI guide' : 'Chat with Zyra, your InfraX AI guide'}
          className="group relative inline-flex min-h-[48px] items-center gap-2.5 rounded-xl border border-[#AEDD00]/45 bg-[#AEDD00] pl-2 pr-4 py-1.5 text-xs font-bold tracking-wide text-[#080A08] shadow-[0_14px_34px_rgba(0,0,0,0.6),0_0_20px_rgba(174,221,0,0.22)] transition-all duration-200 hover:bg-[#BCE81A] hover:shadow-[0_16px_36px_rgba(0,0,0,0.65),0_0_26px_rgba(174,221,0,0.32)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#AEDD00]"
        >
          {isOpen ? (
            <>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#080A08] text-[#AEDD00]">
                <X className="h-4 w-4" />
              </div>
              <span className="pr-1 font-sans text-xs font-semibold">Close</span>
            </>
          ) : (
            <>
              <div className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#080A08]/20 bg-[#080A08] shadow-sm">
                <img
                  src="/assets/zyra.png"
                  alt="Zyra"
                  className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
                />
              </div>
              <span className="font-sans text-xs font-semibold">Ask Zyra</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
