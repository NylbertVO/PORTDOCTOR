import { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Cpu,
  Download,
  RefreshCw,
  Terminal,
} from 'lucide-react';
import {
  COMPANION_AGENT_HTTP_URL,
  COMPANION_AGENT_WS_URL,
  PORTDOCTOR_AGENT_PS1,
  type CompanionScanPayload,
} from '../utils/companionAgent';

interface OsDeepScanPanelProps {
  agentStatus: 'offline' | 'checking' | 'connected' | 'simulated';
  payload: CompanionScanPayload | null;
  statusMessage: string | null;
  isDemoMode: boolean;
  onProbeAgent: () => void;
  onUseSimulatedOsScan: () => void;
}

export function OsDeepScanPanel({
  agentStatus,
  payload,
  statusMessage,
  isDemoMode,
  onProbeAgent,
  onUseSimulatedOsScan,
}: OsDeepScanPanelProps) {
  const [showScript, setShowScript] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(PORTDOCTOR_AGENT_PS1);
    } catch {
      const area = document.createElement('textarea');
      area.value = PORTDOCTOR_AGENT_PS1;
      area.setAttribute('readonly', 'true');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
    }
    setCopiedScript(true);
    window.setTimeout(() => setCopiedScript(false), 2000);
  };

  const handleDownloadScript = () => {
    const blob = new Blob([PORTDOCTOR_AGENT_PS1], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'portdoctor-agent.ps1';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const badgeTone =
    agentStatus === 'connected'
      ? 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10'
      : agentStatus === 'simulated'
        ? 'text-sky-300 border-sky-500/30 bg-sky-500/10'
        : agentStatus === 'checking'
          ? 'text-amber-300 border-amber-500/30 bg-amber-500/10'
          : 'text-[#94A3B8] border-[#2B394D] bg-[#0C1118]';

  const badgeLabel =
    agentStatus === 'connected'
      ? 'Connected'
      : agentStatus === 'simulated'
        ? 'Simulated OS Data'
        : agentStatus === 'checking'
          ? 'Checking…'
          : 'Not Running';

  const dotClass =
    agentStatus === 'connected'
      ? 'bg-emerald-400 status-glow-emerald'
      : agentStatus === 'simulated'
        ? 'bg-sky-400'
        : agentStatus === 'checking'
          ? 'bg-amber-400 status-glow-amber'
          : 'bg-[#475569]';

  return (
    <section
      id="os-deep-scan"
      aria-labelledby="os-deep-scan-heading"
      className="scroll-mt-20 rounded-xl border border-[#1E2734] bg-[#11161E] overflow-hidden"
    >
      <div className="p-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between border-b border-[#1E2734]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <Cpu className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
            <h2 id="os-deep-scan-heading" className="text-base font-semibold text-[#F1F5F9]">
              OS Deep Scan Bridge
            </h2>
            <span
              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium ${badgeTone}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} aria-hidden="true" />
              {badgeLabel}
            </span>
          </div>
          <p className="mt-1 text-xs text-[#8292A7] leading-relaxed">
            Optional local helper (<span className="font-mono text-[#CBD5E1]">{COMPANION_AGENT_HTTP_URL}</span>
            {' / '}
            <span className="font-mono text-[#CBD5E1]">{COMPANION_AGENT_WS_URL}</span>) for real
            Windows PnP driver error codes (Code 10/28/43), COM port numbers, and USB Selective Suspend.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onProbeAgent}
            disabled={agentStatus === 'checking'}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#2B394D] bg-[#161D27] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] whitespace-nowrap transition-colors hover:bg-[#1E293B] disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 shrink-0 ${agentStatus === 'checking' ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{agentStatus === 'connected' ? 'Rescan Local Agent' : 'Connect Local Agent'}</span>
          </button>

          {isDemoMode && (
            <button
              type="button"
              onClick={onUseSimulatedOsScan}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-200 whitespace-nowrap transition-colors hover:bg-sky-500/20"
            >
              <Cpu className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Simulate OS Scan</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleDownloadScript}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#F1F5F9] px-3 py-1.5 text-xs font-semibold text-[#090C10] whitespace-nowrap transition-colors hover:bg-white"
          >
            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>portdoctor-agent.ps1</span>
          </button>
        </div>
      </div>

      {/* Status notice or active OS telemetry summary */}
      <div className="px-5 py-3.5 bg-[#0C1118]/60 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {payload ? (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
            <span className="text-[#CBD5E1]">
              <span className="text-[#8292A7]">OS: </span>
              <span className="font-medium">{payload.os}</span>
            </span>
            <span className="text-[#CBD5E1] font-mono tabular-nums">
              <span className="font-sans text-[#8292A7]">PnP Devices: </span>
              {payload.devices.length}
            </span>
            <span className="text-[#CBD5E1]">
              <span className="text-[#8292A7]">USB Selective Suspend: </span>
              <span
                className={`font-semibold ${
                  payload.usbSelectiveSuspend === 'enabled'
                    ? 'text-amber-300'
                    : payload.usbSelectiveSuspend === 'disabled'
                      ? 'text-emerald-300'
                      : 'text-[#94A3B8]'
                }`}
              >
                {payload.usbSelectiveSuspend === 'enabled'
                  ? 'Enabled (Risk of sleep drops)'
                  : payload.usbSelectiveSuspend === 'disabled'
                    ? 'Disabled'
                    : 'Unknown'}
              </span>
            </span>
          </div>
        ) : (
          <p className="text-xs text-[#8292A7]">
            {statusMessage ??
              'No background scan runs automatically. Download and launch portdoctor-agent.ps1 on Windows, then click Connect Local Agent—or use Simulate OS Scan in Demo Mode.'}
          </p>
        )}

        <button
          type="button"
          onClick={() => setShowScript((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9] whitespace-nowrap shrink-0 transition-colors"
        >
          <Terminal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{showScript ? 'Hide helper script' : 'View helper script'}</span>
          {showScript ? (
            <ChevronUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Collapsible PowerShell script viewer */}
      {showScript && (
        <div className="border-t border-[#1E2734] bg-[#090C10] p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-[#94A3B8]">
              Run locally in Windows PowerShell:{' '}
              <code className="font-mono text-[#CBD5E1]">
                powershell -ExecutionPolicy Bypass -File .\portdoctor-agent.ps1
              </code>
            </span>
            <button
              type="button"
              onClick={handleCopyScript}
              className="inline-flex min-h-[30px] items-center gap-1.5 rounded-md border border-[#2B394D] bg-[#161D27] px-2.5 py-1 text-[11px] font-medium text-[#F1F5F9] hover:bg-[#1E293B] transition-colors"
            >
              {copiedScript ? (
                <>
                  <Check className="w-3 h-3 text-emerald-400 shrink-0" aria-hidden="true" />
                  <span className="text-emerald-400">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>Copy Script</span>
                </>
              )}
            </button>
          </div>
          <pre className="max-h-[260px] overflow-auto rounded-lg border border-[#1E2734] bg-[#0C1118] p-3 font-mono text-[11px] leading-relaxed text-[#CBD5E1]">
            {PORTDOCTOR_AGENT_PS1}
          </pre>
        </div>
      )}
    </section>
  );
}
