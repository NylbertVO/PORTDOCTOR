import { Share2, X } from 'lucide-react';
import type { SharedSnapshot } from '../utils/shareLink';
import { StatusIndicator } from './StatusIndicator';

interface SharedReportBannerProps {
  snapshot: SharedSnapshot;
  onDismiss: () => void;
}

export function SharedReportBanner({ snapshot, onDismiss }: SharedReportBannerProps) {
  return (
    <section
      aria-labelledby="shared-snapshot-heading"
      className="rounded-xl border border-sky-500/40 bg-[#0F1724] p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <Share2 className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
            <h2 id="shared-snapshot-heading" className="text-base font-semibold text-[#F1F5F9]">
              Shared Diagnostic Snapshot
            </h2>
            <StatusIndicator status={snapshot.status} />
          </div>
          <p className="text-xs text-[#94A3B8]">
            Opened from a sanitized share link (personal bench notes excluded). Captured{' '}
            {new Date(snapshot.generatedAt).toLocaleString()}.
          </p>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#2B394D] bg-[#161D27] px-3 py-1.5 text-xs font-medium text-[#CBD5E1] hover:bg-[#1E293B] hover:text-[#F1F5F9] whitespace-nowrap transition-colors"
        >
          <X className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Dismiss</span>
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-[#1E2734] bg-[#090C10] p-3">
          <div className="text-[11px] text-[#8292A7]">Device</div>
          <div className="mt-1 text-sm font-semibold text-[#F1F5F9] truncate">{snapshot.deviceName}</div>
          <div className="mt-0.5 font-mono text-[11px] text-[#94A3B8] tabular-nums">
            {snapshot.vidPid} · {snapshot.transport.toUpperCase()}
          </div>
        </div>

        <div className="rounded-lg border border-[#1E2734] bg-[#090C10] p-3">
          <div className="text-[11px] text-[#8292A7]">Diagnosis</div>
          <div className="mt-1 text-xs font-semibold text-[#F1F5F9]">{snapshot.headline}</div>
          {snapshot.likelyCause && (
            <div className="mt-0.5 text-[11px] text-[#8292A7] line-clamp-2">{snapshot.likelyCause}</div>
          )}
        </div>

        <div className="rounded-lg border border-[#1E2734] bg-[#090C10] p-3">
          <div className="text-[11px] text-[#8292A7]">Disconnects &amp; Stability</div>
          <div className="mt-1 font-mono text-sm font-semibold text-[#F1F5F9] tabular-nums">
            {snapshot.disconnectCount} total
            {snapshot.disconnectsIn60s > 0 && (
              <span className="ml-1.5 text-xs font-normal text-amber-300">
                ({snapshot.disconnectsIn60s} in 60s)
              </span>
            )}
          </div>
          <div className="mt-0.5 text-[11px] text-[#94A3B8]">
            {snapshot.stabilityLabel || 'No stability test recorded'}
          </div>
        </div>

        <div className="rounded-lg border border-[#1E2734] bg-[#090C10] p-3">
          <div className="text-[11px] text-[#8292A7]">OS &amp; Serial Hints</div>
          <div className="mt-1 text-xs font-medium text-[#F1F5F9]">
            {snapshot.osDriverStatus || 'OS agent not attached'}
          </div>
          <div className="mt-0.5 text-[11px] text-[#94A3B8]">
            {[
              snapshot.osComPort ? `Port: ${snapshot.osComPort}` : null,
              snapshot.baudProbeSummary ? `Baud: ${snapshot.baudProbeSummary}` : null,
              snapshot.osSelectiveSuspend && snapshot.osSelectiveSuspend !== 'unknown'
                ? `Suspend: ${snapshot.osSelectiveSuspend}`
                : null,
            ]
              .filter(Boolean)
              .join(' · ') || 'No extra telemetry'}
          </div>
        </div>
      </div>

      {snapshot.topFixes.length > 0 && (
        <div className="rounded-lg border border-[#1E2734] bg-[#090C10] p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8292A7] mb-1.5">
            Recommended Next Steps
          </div>
          <ol className="grid gap-1 sm:grid-cols-2 text-xs text-[#CBD5E1] list-decimal list-inside">
            {snapshot.topFixes.map((fix, idx) => (
              <li key={idx}>{fix}</li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
