import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  RefreshCw,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import {
  formatQaReportMarkdown,
  runPortDoctorSelfTests,
  type SelfTestStatus,
  type SelfTestSuiteReport,
} from '../utils/selfTest';

interface SelfTestDrawerProps {
  open: boolean;
  onClose: () => void;
}

const STATUS_META: Record<
  SelfTestStatus,
  {
    label: string;
    badgeClass: string;
    icon: typeof CheckCircle2;
    iconClass: string;
  }
> = {
  pass: {
    label: 'Pass',
    badgeClass: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300',
    icon: CheckCircle2,
    iconClass: 'text-emerald-400',
  },
  warn: {
    label: 'Warn',
    badgeClass: 'border-amber-500/35 bg-amber-500/10 text-amber-300',
    icon: AlertTriangle,
    iconClass: 'text-amber-400',
  },
  fail: {
    label: 'Fail',
    badgeClass: 'border-rose-500/35 bg-rose-500/10 text-rose-300',
    icon: XCircle,
    iconClass: 'text-rose-400',
  },
};

export function SelfTestDrawer({ open, onClose }: SelfTestDrawerProps) {
  const [report, setReport] = useState<SelfTestSuiteReport | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [copied, setCopied] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const executeSuite = useCallback(async () => {
    setIsRunning(true);
    setCopied(false);
    try {
      const next = await runPortDoctorSelfTests();
      setReport(next);
    } finally {
      setIsRunning(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void executeSuite();
  }, [open, executeSuite]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopyReport = async () => {
    if (!report) return;
    const markdown = formatQaReportMarkdown(report);
    try {
      await navigator.clipboard.writeText(markdown);
    } catch {
      const area = document.createElement('textarea');
      area.value = markdown;
      area.setAttribute('readonly', 'true');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const summaryTone = !report
    ? 'border-[#1E2734] bg-[#0C1118]'
    : report.failed > 0
      ? 'border-rose-500/35 bg-rose-500/10'
      : report.warned > 0
        ? 'border-amber-500/35 bg-amber-500/10'
        : 'border-emerald-500/35 bg-emerald-500/10';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="selftest-drawer-title"
      onClick={onClose}
    >
      <div
        className="relative flex h-full w-full max-w-2xl flex-col border-l border-[#263244] bg-[#11161E] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#1E2734] px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-400" aria-hidden="true" />
              <h2
                id="selftest-drawer-title"
                className="text-lg font-semibold text-[#F1F5F9]"
              >
                Self-Test &amp; QA Runner
              </h2>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#8292A7]">
              Runs automated non-destructive checks across all V1–V5 diagnostic modules, Web
              Bluetooth, serial plotter parsing, storage, sanitization, and offline fallbacks.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Self-Test drawer"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#1E2734] bg-[#0C1118] text-[#94A3B8] transition-colors hover:bg-[#161D27] hover:text-[#F1F5F9]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Overall Summary Strip */}
        <div className="border-b border-[#1E2734] px-5 py-4 sm:px-6">
          <div
            className={`flex flex-col gap-3 rounded-lg border px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${summaryTone}`}
          >
            <div>
              <div className="text-sm font-semibold text-[#F1F5F9] tabular-nums">
                {isRunning && !report
                  ? 'Running diagnostics suite…'
                  : report
                    ? `${report.passed} / ${report.total} Passed`
                    : 'Ready to run checks'}
              </div>
              {report && (
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[#94A3B8] tabular-nums">
                  {report.warned > 0 && (
                    <span className="text-amber-300">{report.warned} Warning</span>
                  )}
                  {report.failed > 0 && (
                    <span className="text-rose-300">{report.failed} Failed</span>
                  )}
                  <span>Total time: {report.totalDurationMs} ms</span>
                  <span>·</span>
                  <span>{new Date(report.ranAt).toLocaleTimeString()}</span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void executeSuite()}
                disabled={isRunning}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#2B394D] bg-[#161D27] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] whitespace-nowrap transition-colors hover:bg-[#1E293B] disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 shrink-0 ${isRunning ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{isRunning ? 'Running…' : 'Re-run Suite'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleCopyReport()}
                disabled={!report || isRunning}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#F1F5F9] px-3.5 py-1.5 text-xs font-semibold text-[#090C10] whitespace-nowrap transition-colors hover:bg-white disabled:opacity-50"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                    <span>Copied QA Report</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Copy QA Report</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Individual Test Results */}
        <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6">
          {report ? (
            <ul className="space-y-2.5" aria-label="Self-test check results">
              {report.results.map((item) => {
                const meta = STATUS_META[item.status];
                const Icon = meta.icon;
                const isExpanded = Boolean(expandedIds[item.id]);

                return (
                  <li
                    key={item.id}
                    className="rounded-lg border border-[#1E2734] bg-[#0C1118] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => toggleExpanded(item.id)}
                      aria-expanded={isExpanded}
                      className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#131A24]"
                    >
                      <div className="flex min-w-0 items-start gap-2.5">
                        <Icon
                          className={`mt-0.5 h-4 w-4 shrink-0 ${meta.iconClass}`}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[11px] font-semibold text-[#64748B]">
                              {item.code}.
                            </span>
                            <span className="text-sm font-medium text-[#F1F5F9]">
                              {item.title}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs leading-relaxed text-[#94A3B8]">
                            {item.summary}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span
                          className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                        <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                          {item.durationMs} ms
                        </span>
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="border-t border-[#1E2734] bg-[#090C10] px-4 py-2.5">
                        <ul className="space-y-1 font-mono text-[11px] leading-relaxed text-[#94A3B8]">
                          {item.details.map((line, idx) => (
                            <li key={`${item.id}-d-${idx}`}>{line}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="py-10 text-center text-xs text-[#8292A7]">
              Executing self-test checks…
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-4 border-t border-[#1E2734] bg-[#0C1118] px-5 py-3 text-[11px] text-[#8292A7] sm:px-6">
          <span>Click any test row to expand assertion details.</span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[#2B394D] bg-[#161D27] px-3 py-1.5 text-xs font-medium text-[#CBD5E1] transition-colors hover:bg-[#1E293B] hover:text-[#F1F5F9]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
