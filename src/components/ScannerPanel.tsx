import {
  AlertCircle,
  Bluetooth,
  Cable,
  CheckCircle2,
  Cpu,
  FlaskConical,
  Info,
  ShieldCheck,
  Usb,
  X,
  XCircle,
} from 'lucide-react';
import type { ApiSupportEntry, DemoScenarioId, TransportType } from '../types/hardware';
import { DEMO_SCENARIOS } from '../utils/demoData';

export interface ScanFeedback {
  kind: 'success' | 'cancelled' | 'blocked' | 'unsupported' | 'busy';
  title: string;
  detail: string;
}

interface ScannerPanelProps {
  apiSupport: ApiSupportEntry[];
  isDemoMode: boolean;
  activeScenario: DemoScenarioId;
  scanningApi: TransportType | null;
  feedback: ScanFeedback | null;
  onScanApi: (api: TransportType) => void;
  onToggleDemoMode: (enabled: boolean) => void;
  onSelectScenario: (scenario: DemoScenarioId) => void;
  onDismissFeedback: () => void;
  onOpenSelfTest?: () => void;
}

const API_ICONS: Record<TransportType, typeof Usb> = {
  usb: Usb,
  serial: Cable,
  hid: Cpu,
  bluetooth: Bluetooth,
};

export function ScannerPanel({
  apiSupport,
  isDemoMode,
  activeScenario,
  scanningApi,
  feedback,
  onScanApi,
  onToggleDemoMode,
  onSelectScenario,
  onDismissFeedback,
  onOpenSelfTest,
}: ScannerPanelProps) {
  return (
    <section
      id="scanner"
      aria-labelledby="scanner-heading"
      className="scroll-mt-20 rounded-xl border border-[#1E2734] bg-[#11161E] p-5 sm:p-6"
    >
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-2xl">
          <h1
            id="scanner-heading"
            className="text-2xl sm:text-3xl font-bold tracking-tight text-[#F1F5F9] [text-wrap:balance]"
          >
            Hardware Connection Diagnostics
          </h1>
          <p className="mt-2 text-sm sm:text-base leading-relaxed text-[#94A3B8]">
            Inspect USB, Serial, HID, and Bluetooth LE peripherals directly in your browser. Spot
            flaky cables, charge-only leads, and hub power brownouts before opening a support ticket.
          </p>
        </div>

        {/* Demo / Simulate Mode Toggle + Self-Test Trigger */}
        <div className="flex flex-wrap items-center gap-2.5 lg:shrink-0">
          {onOpenSelfTest && (
            <button
              type="button"
              onClick={onOpenSelfTest}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#2B394D] bg-[#0C1118] px-3.5 py-2.5 text-xs font-semibold text-[#E2E8F0] whitespace-nowrap transition-colors hover:border-emerald-500/40 hover:bg-[#161D27] hover:text-white focus-visible:outline-sky-400"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>Run Self-Test</span>
            </button>
          )}
          <div className="flex items-center justify-between gap-4 rounded-lg border border-[#1E2734] bg-[#0C1118] px-4 py-3 flex-1 sm:flex-none">
            <div className="flex items-center gap-2.5 min-w-0">
              <FlaskConical
                className={`w-4 h-4 shrink-0 ${isDemoMode ? 'text-sky-400' : 'text-[#8292A7]'}`}
                aria-hidden="true"
              />
              <div>
                <span className="block text-sm font-medium text-[#F1F5F9] whitespace-nowrap">
                  Demo / Simulate Mode
                </span>
                <span className="block text-xs text-[#8292A7] whitespace-nowrap">
                  {isDemoMode ? 'Simulated faults active' : 'Live hardware APIs'}
                </span>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isDemoMode}
              aria-label="Toggle Demo and Simulate Mode"
              onClick={() => onToggleDemoMode(!isDemoMode)}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                isDemoMode ? 'bg-sky-500' : 'bg-[#263244]'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 rounded-full bg-white transition-transform duration-150 ${
                  isDemoMode ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>
      </div>

      {/* Dynamic Browser Compatibility Matrix */}
      <div
        aria-label="Browser hardware API compatibility"
        className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#1E2734] bg-[#0C1118]/90 px-4 py-2.5"
      >
        <span className="text-xs font-medium text-[#94A3B8]">Browser Compatibility</span>
        <div className="flex flex-wrap items-center gap-2">
          {apiSupport.map((entry) => (
            <span
              key={`compat-${entry.api}`}
              title={entry.reason}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                entry.available
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  entry.available ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
                aria-hidden="true"
              />
              <span className="font-mono">{entry.label}</span>
              <span className="opacity-80">
                {entry.available ? 'Supported' : 'Unsupported'}
              </span>
            </span>
          ))}
        </div>
      </div>

      {/* Scanner Controls & Browser API Support Row */}
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {apiSupport.map((entry) => {
          const Icon = API_ICONS[entry.api];
          const isScanning = scanningApi === entry.api;
          const scanLabel =
            entry.api === 'bluetooth'
              ? isScanning
                ? 'Opening Bluetooth…'
                : 'Scan Bluetooth (BLE)'
              : isScanning
                ? `Opening ${entry.label}…`
                : `Scan ${entry.label}`;
          return (
            <div
              key={entry.api}
              className="flex flex-col justify-between gap-3 rounded-lg bg-[#0C1118] border border-[#1E2734]/80 p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 text-[#94A3B8] shrink-0" aria-hidden="true" />
                  <span className="text-sm font-semibold text-[#F1F5F9] whitespace-nowrap">
                    {entry.label}
                  </span>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                    entry.available ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {entry.available ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{entry.available ? 'Ready' : 'Unavailable'}</span>
                </span>
              </div>

              <p className="text-xs leading-relaxed text-[#8292A7]">{entry.reason}</p>

              <button
                type="button"
                onClick={() => onScanApi(entry.api)}
                disabled={isScanning}
                className={`mt-1 inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
                  entry.available || isDemoMode
                    ? 'bg-[#1A2433] text-[#F1F5F9] border border-[#2B394D] hover:bg-[#223044] hover:border-[#3A4D66]'
                    : 'bg-[#141B24] text-[#94A3B8] border border-[#1E2734] hover:text-[#F1F5F9]'
                } disabled:opacity-60`}
              >
                <span>{scanLabel}</span>
              </button>
            </div>
          );
        })}
      </div>

      {/* Demo Scenario Switcher (only shown when Demo Mode is enabled) */}
      {isDemoMode && (
        <div className="mt-5 border-t border-[#1E2734] pt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs text-[#94A3B8]">
            <span className="font-semibold text-[#F1F5F9]">Simulation scenario</span>
            <span className="mx-2 text-[#475569]" aria-hidden="true">·</span>
            <span>
              {DEMO_SCENARIOS.find((s) => s.id === activeScenario)?.description}
            </span>
          </div>
          <div
            role="group"
            aria-label="Choose simulation scenario"
            className="flex flex-wrap items-center gap-1 rounded-lg bg-[#0C1118] border border-[#1E2734] p-1 shrink-0"
          >
            {DEMO_SCENARIOS.map((scenario) => {
              const active = activeScenario === scenario.id;
              return (
                <button
                  key={scenario.id}
                  type="button"
                  onClick={() => onSelectScenario(scenario.id)}
                  className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[#1E293B] text-[#F1F5F9]'
                      : 'text-[#8292A7] hover:text-[#F1F5F9]'
                  }`}
                >
                  {scenario.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Plain-English API Scan Feedback Banner */}
      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className={`mt-5 flex items-start justify-between gap-4 rounded-lg border p-4 text-sm ${
            feedback.kind === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-100'
              : feedback.kind === 'cancelled'
                ? 'border-[#2B394D] bg-[#0C1118] text-[#E2E8F0]'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-100'
          }`}
        >
          <div className="flex items-start gap-3 min-w-0">
            {feedback.kind === 'success' ? (
              <CheckCircle2 className="w-4 h-4 mt-0.5 text-emerald-400 shrink-0" aria-hidden="true" />
            ) : feedback.kind === 'cancelled' ? (
              <Info className="w-4 h-4 mt-0.5 text-sky-400 shrink-0" aria-hidden="true" />
            ) : (
              <XCircle className="w-4 h-4 mt-0.5 text-amber-400 shrink-0" aria-hidden="true" />
            )}
            <div className="min-w-0">
              <p className="font-semibold text-[#F1F5F9]">{feedback.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-[#CBD5E1]">{feedback.detail}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismissFeedback}
            aria-label="Dismiss scan message"
            className="rounded-md p-1.5 text-[#94A3B8] hover:bg-white/10 hover:text-[#F1F5F9] shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </section>
  );
}
