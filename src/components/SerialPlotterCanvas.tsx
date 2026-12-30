import { useEffect, useMemo, useRef } from 'react';
import { Activity, Pause, Play, Trash2 } from 'lucide-react';
import type { PlotterSamplePoint } from '../utils/serialPlotter';

interface SerialPlotterCanvasProps {
  samples: PlotterSamplePoint[];
  paused: boolean;
  isDemoStreaming: boolean;
  onTogglePause: () => void;
  onClear: () => void;
}

const SERIES_COLORS = ['#34d399', '#38bdf8', '#fbbf24', '#fb7185'] as const;

export function SerialPlotterCanvas({
  samples,
  paused,
  isDemoStreaming,
  onTogglePause,
  onClear,
}: SerialPlotterCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const stats = useMemo(() => {
    let min = Infinity;
    let max = -Infinity;
    let maxChannels = 0;

    for (const pt of samples) {
      if (pt.values.length > maxChannels) maxChannels = pt.values.length;
      for (const v of pt.values) {
        if (!Number.isFinite(v)) continue;
        if (v < min) min = v;
        if (v > max) max = v;
      }
    }

    const latest = samples[samples.length - 1]?.values ?? [];
    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      return { min: null as number | null, max: null as number | null, maxChannels: 0, latest };
    }
    return { min, max, maxChannels, latest };
  }, [samples]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const draw = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(240, Math.floor(rect.width));
      const height = 220;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
      }
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // Background
      ctx.fillStyle = '#090C10';
      ctx.fillRect(0, 0, width, height);

      const padLeft = 48;
      const padRight = 14;
      const padTop = 16;
      const padBottom = 22;
      const plotW = Math.max(10, width - padLeft - padRight);
      const plotH = Math.max(10, height - padTop - padBottom);

      // Grid lines
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i += 1) {
        const y = padTop + (plotH * i) / 4;
        ctx.beginPath();
        ctx.moveTo(padLeft, y);
        ctx.lineTo(padLeft + plotW, y);
        ctx.stroke();
      }
      for (let i = 0; i <= 5; i += 1) {
        const x = padLeft + (plotW * i) / 5;
        ctx.beginPath();
        ctx.moveTo(x, padTop);
        ctx.lineTo(x, padTop + plotH);
        ctx.stroke();
      }

      if (samples.length === 0 || stats.min === null || stats.max === null) {
        ctx.fillStyle = '#64748B';
        ctx.font = width < 460
          ? '11px ui-monospace, SFMono-Regular, Menlo, monospace'
          : '12px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          width < 460
            ? 'Waiting for numeric RX values…'
            : 'Waiting for numeric RX values (e.g. 24.5, val:102, 12.1,5.0)…',
          padLeft + plotW / 2,
          padTop + plotH / 2,
        );
        return;
      }

      const rawSpan = stats.max - stats.min;
      const padRange = rawSpan === 0 ? Math.max(1, Math.abs(stats.max) * 0.15) : rawSpan * 0.12;
      const yMin = stats.min - padRange;
      const yMax = stats.max + padRange;
      const ySpan = Math.max(0.0001, yMax - yMin);

      // Y-axis tick labels (max / mid / min)
      ctx.fillStyle = '#8292A7';
      ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(yMax.toFixed(1), padLeft - 6, padTop + 2);
      ctx.fillText(((yMax + yMin) / 2).toFixed(1), padLeft - 6, padTop + plotH / 2);
      ctx.fillText(yMin.toFixed(1), padLeft - 6, padTop + plotH - 2);

      // Waveform series
      const denom = Math.max(1, samples.length - 1);
      for (let ch = 0; ch < Math.min(stats.maxChannels, SERIES_COLORS.length); ch += 1) {
        ctx.strokeStyle = SERIES_COLORS[ch];
        ctx.lineWidth = 2;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.beginPath();

        let started = false;
        for (let i = 0; i < samples.length; i += 1) {
          const val = samples[i].values[ch];
          if (typeof val !== 'number' || !Number.isFinite(val)) continue;
          const x = padLeft + (i / denom) * plotW;
          const norm = (val - yMin) / ySpan;
          const y = padTop + plotH - norm * plotH;
          if (!started) {
            ctx.moveTo(x, y);
            started = true;
          } else {
            ctx.lineTo(x, y);
          }
        }
        ctx.stroke();

        // Draw highlight dot on the most recent reading
        const lastIdx = samples.length - 1;
        const lastVal = samples[lastIdx]?.values[ch];
        if (typeof lastVal === 'number' && Number.isFinite(lastVal)) {
          const x = padLeft + plotW;
          const norm = (lastVal - yMin) / ySpan;
          const y = padTop + plotH - norm * plotH;
          ctx.fillStyle = SERIES_COLORS[ch];
          ctx.beginPath();
          ctx.arc(x, y, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // X-axis sample count label
      ctx.fillStyle = '#64748B';
      ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`-${samples.length} samples`, padLeft, padTop + plotH + 6);
      ctx.textAlign = 'right';
      ctx.fillText(paused ? 'PAUSED' : 'LIVE', padLeft + plotW, padTop + plotH + 6);
    };

    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(container);
    return () => ro.disconnect();
  }, [samples, stats, paused]);

  return (
    <div className="mx-5 mt-4 rounded-lg border border-[#1E2734] bg-[#090C10] overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E2734] bg-[#0C1118] px-3.5 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#F1F5F9]">
            <Activity className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
            <span>Live Serial Plotter</span>
          </span>

          {stats.min !== null && stats.max !== null && (
            <span className="font-mono text-[11px] text-[#94A3B8] tabular-nums">
              Min <span className="text-[#E2E8F0]">{stats.min.toFixed(2)}</span>
              <span className="mx-1.5 text-[#475569]">·</span>
              Max <span className="text-[#E2E8F0]">{stats.max.toFixed(2)}</span>
            </span>
          )}

          {stats.latest.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
              {stats.latest.slice(0, SERIES_COLORS.length).map((val, idx) => (
                <span
                  key={`ch-${idx}`}
                  className="inline-flex items-center gap-1 text-[#E2E8F0]"
                >
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: SERIES_COLORS[idx] }}
                    aria-hidden="true"
                  />
                  <span>
                    CH{idx + 1}: {val.toFixed(2)}
                  </span>
                </span>
              ))}
            </div>
          )}

          {isDemoStreaming && !paused && (
            <span className="text-[11px] text-sky-300 whitespace-nowrap">
              Simulated sensor stream
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onTogglePause}
            className="inline-flex min-h-[30px] items-center gap-1.5 rounded-md border border-[#2B394D] bg-[#161D27] px-2.5 py-1 text-[11px] font-medium text-[#F1F5F9] whitespace-nowrap transition-colors hover:bg-[#1E293B]"
          >
            {paused ? (
              <>
                <Play className="w-3 h-3 text-emerald-400 shrink-0" aria-hidden="true" />
                <span>Resume</span>
              </>
            ) : (
              <>
                <Pause className="w-3 h-3 text-amber-400 shrink-0" aria-hidden="true" />
                <span>Pause</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClear}
            aria-label="Clear plotter data"
            className="inline-flex min-h-[30px] items-center gap-1.5 rounded-md border border-[#1E2734] bg-[#0C1118] px-2.5 py-1 text-[11px] font-medium text-[#94A3B8] whitespace-nowrap transition-colors hover:border-[#2B394D] hover:text-[#F1F5F9]"
          >
            <Trash2 className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* Canvas Container */}
      <div ref={containerRef} className="w-full">
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={
            stats.min !== null && stats.max !== null
              ? `Live waveform chart showing ${samples.length} serial samples ranging from ${stats.min.toFixed(2)} to ${stats.max.toFixed(2)}`
              : 'Empty serial plotter waveform canvas'
          }
          className="block w-full h-[220px]"
        />
      </div>
    </div>
  );
}
