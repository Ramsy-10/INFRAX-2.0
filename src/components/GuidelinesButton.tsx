import { Download, ExternalLink, FileWarning, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { downloadStoredPdf } from '../lib/pdfStorage';

interface GuidelinesButtonProps {
  competitionTitle: string;
  pdfUrl: string | null;
  docId?: string | null;
  variant?: 'secondary' | 'compact';
}

export function GuidelinesButton({
  competitionTitle,
  pdfUrl,
  docId = null,
  variant = 'secondary',
}: GuidelinesButtonProps) {
  const [showUnavailableMessage, setShowUnavailableMessage] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const hasDocument = Boolean(docId || pdfUrl);

  const handleClick = async () => {
    setErrorMsg(null);
    if (!hasDocument) {
      setShowUnavailableMessage((prev) => !prev);
      return;
    }

    if (docId) {
      setDownloading(true);
      try {
        await downloadStoredPdf(
          docId,
          `${competitionTitle.toLowerCase().replace(/\s+/g, '-')}-guidelines.pdf`
        );
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to download guidelines PDF right now.'
        );
      } finally {
        setDownloading(false);
      }
      return;
    }

    if (pdfUrl) {
      const link = document.createElement('a');
      link.href = pdfUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.download = `${competitionTitle.toLowerCase().replace(/\s+/g, '-')}-guidelines.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  return (
    <div className="flex w-full flex-col sm:w-auto">
      <button
        type="button"
        disabled={downloading}
        onClick={handleClick}
        className={`ix-btn-secondary group w-full sm:w-auto ${
          variant === 'compact' ? 'min-h-[44px] px-5 py-2.5' : 'min-h-[50px] px-6 py-3'
        } ${hasDocument ? '' : 'text-[#F4F5F0]/85'}`}
      >
        {downloading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin text-[#AEDD00]" />
            <span>Preparing PDF...</span>
          </>
        ) : (
          <>
            <Download className="h-4 w-4 text-[#AEDD00] transition-transform duration-200 group-hover:translate-y-0.5 motion-reduce:transition-none" />
            <span>Download Guidelines</span>
            {hasDocument && !docId && (
              <ExternalLink className="h-3.5 w-3.5 opacity-60 transition-opacity group-hover:opacity-100" />
            )}
          </>
        )}
      </button>

      {showUnavailableMessage && !hasDocument && (
        <div
          role="status"
          className="ix-card mt-3 flex items-start gap-2.5 p-3.5 text-xs leading-relaxed text-[#92978F]"
        >
          <FileWarning className="mt-0.5 h-4 w-4 shrink-0 text-[#AEDD00]" />
          <span>
            The official <strong className="text-[#F4F5F0]">{competitionTitle}</strong> guidelines PDF
            has not yet been uploaded. Please check back once competition briefs are released.
          </span>
        </div>
      )}

      {errorMsg && (
        <p role="alert" className="mt-2 text-xs text-red-400">
          {errorMsg}
        </p>
      )}
    </div>
  );
}
