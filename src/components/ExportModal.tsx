import { useEffect, useState } from 'react';
import { Check, Copy, Download, Share2, X } from 'lucide-react';
import type { DiagnosticReport } from '../types/hardware';
import { formatDebugReportText } from '../utils/diagnostics';

interface ExportModalProps {
  open: boolean;
  report: DiagnosticReport;
  compactSummary?: string;
  onCopyShareLink?: () => Promise<void> | void;
  onClose: () => void;
}

export function ExportModal({
  open,
  report,
  compactSummary,
  onCopyShareLink,
  onClose,
}: ExportModalProps) {
  const [format, setFormat] = useState<'summary' | 'text' | 'json'>('text');
  const [copied, setCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const textOutput = formatDebugReportText(report);
  const jsonOutput = JSON.stringify(report, null, 2);
  const summaryOutput =
    compactSummary ||
    [
      `**PortDoctor Summary:** ${report.summary.totalDevices} devices tracked`,
      `**Health:** ${report.summary.connectedCount} healthy · ${report.summary.warningCount} warning · ${report.summary.disconnectedCount} disconnected`,
      `**Environment:** ${report.environment.browserName} on ${report.environment.osName}`,
      `**Disconnects:** ${report.summary.totalDisconnectEvents} total recorded`,
      `**Top Fix:** Select a device in PortDoctor to view chipset-specific fixes`,
    ].join('\n');

  const preview =
    format === 'summary' ? summaryOutput : format === 'text' ? textOutput : jsonOutput;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(preview);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback copy for restricted clipboard contexts
      const area = document.createElement('textarea');
      area.value = preview;
      area.setAttribute('readonly', 'true');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob([jsonOutput], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const dateStamp = report.generatedAt.replace(/[:.]/g, '-').slice(0, 19);
    link.download = `portdoctor-report-${dateStamp}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-xl border border-[#263244] bg-[#11161E] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-[#1E2734] px-5 py-4">
          <div>
            <h2 id="export-modal-title" className="text-lg font-semibold text-[#F1F5F9]">
              Export Diagnostic Report
            </h2>
            <p className="text-xs text-[#8292A7] mt-0.5">
              Includes browser/OS info, API support, authorized VID/PID devices, and recent event timeline.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="rounded-lg p-2 text-[#8292A7] hover:bg-[#1E293B] hover:text-[#F1F5F9] shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="px-5 pt-4 flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Report format"
            className="inline-flex items-center gap-1 rounded-lg bg-[#0C1118] border border-[#1E2734] p-1"
          >
            <button
              type="button"
              onClick={() => {
                setFormat('summary');
                setCopied(false);
              }}
              className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                format === 'summary' ? 'bg-[#1E293B] text-[#F1F5F9]' : 'text-[#8292A7] hover:text-[#F1F5F9]'
              }`}
            >
              5-Line Summary
            </button>
            <button
              type="button"
              onClick={() => {
                setFormat('text');
                setCopied(false);
              }}
              className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                format === 'text' ? 'bg-[#1E293B] text-[#F1F5F9]' : 'text-[#8292A7] hover:text-[#F1F5F9]'
              }`}
            >
              Support Snippet
            </button>
            <button
              type="button"
              onClick={() => {
                setFormat('json');
                setCopied(false);
              }}
              className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                format === 'json' ? 'bg-[#1E293B] text-[#F1F5F9]' : 'text-[#8292A7] hover:text-[#F1F5F9]'
              }`}
            >
              JSON Payload
            </button>
          </div>

          <span className="text-xs text-[#8292A7] tabular-nums hidden sm:inline">
            {report.summary.totalDevices} devices · {report.recentEvents.length} events
          </span>
        </div>

        <div className="p-5 overflow-hidden flex-1 min-h-0">
          <pre className="h-full max-h-[360px] overflow-auto rounded-lg border border-[#1E2734] bg-[#090C10] p-4 font-mono text-xs leading-relaxed text-[#CBD5E1] whitespace-pre-wrap break-words">
            {preview}
          </pre>
        </div>

        <div className="border-t border-[#1E2734] px-5 py-4 flex flex-wrap items-center justify-end gap-3 bg-[#0C1118]">
          {onCopyShareLink && (
            <button
              type="button"
              onClick={async () => {
                await onCopyShareLink();
                setLinkCopied(true);
                window.setTimeout(() => setLinkCopied(false), 2000);
              }}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-sky-500/30 bg-sky-500/10 px-4 py-2 text-sm font-medium text-sky-200 whitespace-nowrap transition-colors hover:bg-sky-500/20"
            >
              {linkCopied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                  <span className="text-emerald-300">Link Copied</span>
                </>
              ) : (
                <>
                  <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Copy Shareable Link</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[#2B394D] bg-[#161D27] px-4 py-2 text-sm font-medium text-[#F1F5F9] whitespace-nowrap transition-colors hover:bg-[#1E293B]"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                <span>Copied Report</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Copy Debug Report</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#F1F5F9] px-4 py-2 text-sm font-semibold text-[#090C10] whitespace-nowrap transition-colors hover:bg-white"
          >
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Download JSON</span>
          </button>
        </div>
      </div>
    </div>
  );
}
