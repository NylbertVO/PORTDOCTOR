import { useEffect, useState, type FormEvent } from 'react';
import { ArrowDownRight, ArrowUpRight, Camera, GitCompareArrows, Minus, Trash2 } from 'lucide-react';
import {
  computeSnapshotDiff,
  type SessionSnapshot,
} from '../utils/sessionHistory';

interface HistoryDiffPanelProps {
  history: SessionSnapshot[];
  canCapture: boolean;
  selectedDeviceLabel: string;
  onCaptureSnapshot: (label: string) => void;
  onDeleteSnapshot: (id: string) => void;
  onClearHistory: () => void;
}

export function HistoryDiffPanel({
  history,
  canCapture,
  selectedDeviceLabel,
  onCaptureSnapshot,
  onDeleteSnapshot,
  onClearHistory,
}: HistoryDiffPanelProps) {
  const [labelDraft, setLabelDraft] = useState('');
  const [beforeId, setBeforeId] = useState<string>('');
  const [afterId, setAfterId] = useState<string>('');

  // Keep compare dropdowns pointing at valid snapshots (previous vs newest by default)
  useEffect(() => {
    if (history.length === 0) {
      setBeforeId('');
      setAfterId('');
      return;
    }
    if (history.length === 1) {
      setBeforeId(history[0].id);
      setAfterId(history[0].id);
      return;
    }
    const validBefore = history.some((h) => h.id === beforeId);
    const validAfter = history.some((h) => h.id === afterId);
    if (!validBefore || !validAfter || beforeId === afterId) {
      setBeforeId(history[1].id);
      setAfterId(history[0].id);
    }
  }, [history, beforeId, afterId]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!canCapture) return;
    const defaultLabel =
      history.length === 0 ? 'Before Cable Swap' : history.length === 1 ? 'After Cable Swap' : `Run #${history.length + 1}`;
    onCaptureSnapshot(labelDraft.trim() || defaultLabel);
    setLabelDraft('');
  };

  const beforeSnap = history.find((h) => h.id === beforeId) ?? null;
  const afterSnap = history.find((h) => h.id === afterId) ?? null;
  const diffRows = beforeSnap && afterSnap ? computeSnapshotDiff(beforeSnap, afterSnap) : [];

  return (
    <section
      id="history"
      aria-labelledby="history-heading"
      className="scroll-mt-20 rounded-xl border border-[#1E2734] bg-[#11161E] overflow-hidden"
    >
      {/* Header + Snapshot Capture Form */}
      <div className="p-5 border-b border-[#1E2734] flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <GitCompareArrows className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
            <h2 id="history-heading" className="text-base font-semibold text-[#F1F5F9]">
              Session History &amp; Before / After Diff
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-[#8292A7]">
            Save snapshots locally to compare disconnect counts, stability scores, baud probes, and OS
            driver health before and after swapping cables or ports.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2 shrink-0">
          <label htmlFor="snapshot-label" className="sr-only">
            Snapshot label
          </label>
          <input
            id="snapshot-label"
            type="text"
            value={labelDraft}
            onChange={(e) => setLabelDraft(e.target.value)}
            placeholder={
              history.length === 0 ? 'Before Cable Swap…' : history.length === 1 ? 'After Cable Swap…' : 'Run label…'
            }
            disabled={!canCapture}
            className="min-h-[38px] w-52 rounded-lg border border-[#1E2734] bg-[#0C1118] px-3 py-1.5 text-xs text-[#F1F5F9] placeholder-[#64748B] focus:border-sky-400 focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!canCapture}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#F1F5F9] px-3.5 py-1.5 text-xs font-semibold text-[#090C10] whitespace-nowrap transition-colors hover:bg-white disabled:opacity-40"
          >
            <Camera className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Save Snapshot</span>
          </button>
          {history.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              aria-label="Clear saved history"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#2B394D] bg-[#161D27] px-3 py-1.5 text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#1E293B] whitespace-nowrap transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Clear</span>
            </button>
          )}
        </form>
      </div>

      {history.length === 0 ? (
        <div className="px-5 py-8 text-center text-xs text-[#8292A7]">
          {canCapture
            ? `No snapshots saved yet. Click Save Snapshot to record a baseline for ${selectedDeviceLabel} before changing cables or ports.`
            : 'Authorize a device or enable Demo Mode to capture before/after diagnostic snapshots.'}
        </div>
      ) : (
        <div className="grid gap-0 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] divide-y lg:divide-y-0 lg:divide-x divide-[#1E2734]">
          {/* Saved Snapshot List */}
          <div className="p-4 space-y-2 max-h-[340px] overflow-y-auto">
            <div className="text-[11px] font-medium uppercase tracking-wider text-[#64748B] px-1">
              Saved Runs ({history.length})
            </div>
            <ul className="space-y-1.5">
              {history.map((snap) => (
                <li
                  key={snap.id}
                  className="rounded-lg border border-[#1E2734] bg-[#0C1118] px-3 py-2.5 flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#F1F5F9] truncate">{snap.label}</div>
                    <div className="mt-0.5 text-[11px] text-[#8292A7] truncate">
                      {snap.deviceName} · <span className="font-mono">{snap.vidPid}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-mono text-[#94A3B8] tabular-nums">
                      <span>{snap.disconnectCount} drops</span>
                      <span>·</span>
                      <span className="font-sans">{snap.stabilityLabel}</span>
                      <span>·</span>
                      <span>{new Date(snap.createdAt).toLocaleTimeString()}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteSnapshot(snap.id)}
                    aria-label={`Delete snapshot ${snap.label}`}
                    className="rounded p-1.5 text-[#64748B] hover:bg-[#1E293B] hover:text-rose-300 shrink-0 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Side-by-Side Comparison */}
          <div className="p-5 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="diff-before" className="block text-[11px] font-medium text-[#8292A7] mb-1">
                  Before Run
                </label>
                <select
                  id="diff-before"
                  value={beforeId}
                  onChange={(e) => setBeforeId(e.target.value)}
                  className="min-h-[36px] w-full rounded-lg border border-[#1E2734] bg-[#0C1118] px-2.5 py-1.5 text-xs text-[#F1F5F9] focus:border-sky-400 focus:outline-none"
                >
                  {history.map((snap) => (
                    <option key={snap.id} value={snap.id}>
                      {snap.label} ({snap.disconnectCount} drops)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="diff-after" className="block text-[11px] font-medium text-[#8292A7] mb-1">
                  After Run
                </label>
                <select
                  id="diff-after"
                  value={afterId}
                  onChange={(e) => setAfterId(e.target.value)}
                  className="min-h-[36px] w-full rounded-lg border border-[#1E2734] bg-[#0C1118] px-2.5 py-1.5 text-xs text-[#F1F5F9] focus:border-sky-400 focus:outline-none"
                >
                  {history.map((snap) => (
                    <option key={snap.id} value={snap.id}>
                      {snap.label} ({snap.disconnectCount} drops)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {history.length < 2 ? (
              <p className="text-xs text-[#8292A7]">
                Save one more snapshot after swapping your cable, switching ports, or running OS Safe
                Reset to see side-by-side improvements and regressions.
              </p>
            ) : (
              <div className="rounded-lg border border-[#1E2734] overflow-hidden divide-y divide-[#1E2734]">
                <div className="grid grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)_minmax(0,1fr)_92px] gap-2 px-3 py-2 bg-[#0C1118]/80 text-[11px] font-medium text-[#8292A7]">
                  <span>Metric</span>
                  <span>Before</span>
                  <span>After</span>
                  <span className="text-right">Delta</span>
                </div>
                {diffRows.map((row) => {
                  const outcomeBadge =
                    row.outcome === 'improved'
                      ? 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30'
                      : row.outcome === 'regressed'
                        ? 'text-rose-300 bg-rose-500/10 border-rose-500/30'
                        : 'text-[#94A3B8] bg-[#161D27] border-[#263244]';
                  return (
                    <div
                      key={row.metric}
                      className="grid grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)_minmax(0,1fr)_92px] items-center gap-2 px-3 py-2.5 text-xs"
                    >
                      <span className="font-medium text-[#CBD5E1] truncate">{row.metric}</span>
                      <span className="text-[#94A3B8] leading-snug capitalize" title={row.before}>
                        {row.before}
                      </span>
                      <span className="text-[#F1F5F9] font-medium leading-snug capitalize" title={row.after}>
                        {row.after}
                      </span>
                      <div className="flex justify-end">
                        <span
                          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap ${outcomeBadge}`}
                        >
                          {row.outcome === 'improved' ? (
                            <>
                              <ArrowUpRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                              Improved
                            </>
                          ) : row.outcome === 'regressed' ? (
                            <>
                              <ArrowDownRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                              Regressed
                            </>
                          ) : (
                            <>
                              <Minus className="w-3 h-3 shrink-0" aria-hidden="true" />
                              Same
                            </>
                          )}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
