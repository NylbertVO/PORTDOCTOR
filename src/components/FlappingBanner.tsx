import { AlertTriangle, ArrowRight, ZapOff } from 'lucide-react';
import type { FlappingAlert } from '../utils/diagnostics';

interface FlappingBannerProps {
  alerts: FlappingAlert[];
  onInspectDevice: (deviceId: string) => void;
}

export function FlappingBanner({ alerts, onInspectDevice }: FlappingBannerProps) {
  if (alerts.length === 0) return null;

  const topAlert = alerts[0];
  const isSevere = topAlert.severity === 'rose';

  return (
    <section
      role="alert"
      aria-live="polite"
      className={`rounded-xl border p-4 sm:px-5 sm:py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${
        isSevere
          ? 'border-rose-500/40 bg-rose-500/10'
          : 'border-amber-500/40 bg-amber-500/10'
      }`}
    >
      <div className="flex items-start gap-3 min-w-0">
        <div
          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
            isSevere
              ? 'border-rose-500/30 bg-rose-500/15 text-rose-300'
              : 'border-amber-500/30 bg-amber-500/15 text-amber-300'
          }`}
          aria-hidden="true"
        >
          {isSevere ? <ZapOff className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <h2
              className={`text-sm font-semibold ${
                isSevere ? 'text-rose-200' : 'text-amber-200'
              }`}
            >
              Flapping / Unstable Connection Detected
            </h2>
            <span className="font-mono text-xs text-[#E2E8F0] tabular-nums">
              {topAlert.disconnectsIn60s} drops in 60s
              {alerts.length > 1 ? ` · ${alerts.length} devices affected` : ''}
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[#CBD5E1]">
            <span className="font-semibold text-[#F1F5F9]">{topAlert.deviceName}</span>{' '}
            disconnected {topAlert.disconnectsIn60s} times within the last 60 seconds. Likely
            causes: loose laptop port, charge-only or damaged cable, or an unpowered USB hub
            brownout.
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={() => onInspectDevice(topAlert.deviceId)}
        className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
          isSevere
            ? 'border-rose-400/40 bg-rose-500/20 text-rose-100 hover:bg-rose-500/30'
            : 'border-amber-400/40 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30'
        }`}
      >
        <span>Inspect Device</span>
        <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      </button>
    </section>
  );
}
