import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Square,
  XCircle,
} from 'lucide-react';
import type { DeviceRecord } from '../types/hardware';
import { scoreStabilityTest, type StabilityTestResult } from '../utils/serialUtils';

interface StabilityTestCardProps {
  device: DeviceRecord | null;
  deviceDisplayName: string;
  lastResult: StabilityTestResult | null;
  onComplete: (deviceId: string, result: StabilityTestResult) => void;
}

export function StabilityTestCard({
  device,
  deviceDisplayName,
  lastResult,
  onComplete,
}: StabilityTestCardProps) {
  const [durationSec, setDurationSec] = useState<10 | 30>(10);
  const [running, setRunning] = useState(false);
  const [remainingSec, setRemainingSec] = useState<number>(10);
  const [liveDrops, setLiveDrops] = useState(0);
  const [liveNoise, setLiveNoise] = useState(0);
  const [liveSamples, setLiveSamples] = useState(0);

  const baselineDropsRef = useRef(0);
  const currentDropsRef = useRef(0);
  const noiseRef = useRef(0);
  const samplesRef = useRef(0);
  const latencyTotalRef = useRef(0);
  const testDeviceIdRef = useRef<string | null>(null);
  const timerRef = useRef<number | null>(null);

  // Sync live disconnect count changes while running
  useEffect(() => {
    if (!device) return;
    currentDropsRef.current = device.disconnectCount;
    if (running && testDeviceIdRef.current === device.id) {
      const delta = Math.max(0, device.disconnectCount - baselineDropsRef.current);
      setLiveDrops(delta);
    }
  }, [device, running]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
    };
  }, []);

  const finishTest = (completedDuration: number) => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setRunning(false);
    const id = testDeviceIdRef.current;
    if (!id) return;
    const drops = Math.max(0, currentDropsRef.current - baselineDropsRef.current);
    const avgLatency =
      samplesRef.current > 0 ? Math.round(latencyTotalRef.current / samplesRef.current) : null;

    const result = scoreStabilityTest({
      durationSec: completedDuration,
      dropsDuringTest: drops,
      noiseEvents: noiseRef.current,
      samplesChecked: samplesRef.current,
      avgLatencyMs: avgLatency,
    });
    onComplete(id, result);
  };

  const handleStart = () => {
    if (!device) return;
    testDeviceIdRef.current = device.id;
    baselineDropsRef.current = device.disconnectCount;
    currentDropsRef.current = device.disconnectCount;
    noiseRef.current = 0;
    samplesRef.current = 0;
    latencyTotalRef.current = 0;

    setLiveDrops(0);
    setLiveNoise(0);
    setLiveSamples(0);
    setRemainingSec(durationSec);
    setRunning(true);

    let elapsed = 0;
    timerRef.current = window.setInterval(() => {
      elapsed += 1;
      samplesRef.current += 1;
      setLiveSamples(samplesRef.current);

      // Measure simulated handshake jitter for demo flaky devices, clean low latency for healthy ones
      const baseLatency = device.simulatedFault === 'flaky_cable' ? 42 : device.simulatedFault === 'power_brownout' ? 68 : 16;
      latencyTotalRef.current += baseLatency;
      if (device.isSimulated && device.simulatedFault === 'flaky_cable' && elapsed % 4 === 0) {
        noiseRef.current += 1;
        setLiveNoise(noiseRef.current);
      }

      const left = Math.max(0, durationSec - elapsed);
      setRemainingSec(left);

      if (left <= 0) {
        finishTest(durationSec);
      }
    }, 1000);
  };

  const handleStop = () => {
    const elapsed = Math.max(1, durationSec - remainingSec);
    finishTest(elapsed);
  };

  const progressPct = running ? ((durationSec - remainingSec) / durationSec) * 100 : 0;

  return (
    <div className="p-5 border-t border-[#1E2734] space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[#94A3B8]">
          <Activity className="w-4 h-4 shrink-0" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-[#F1F5F9]">Connection Stability Test</h3>
        </div>

        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label="Test duration"
            className="inline-flex items-center gap-1 rounded-lg bg-[#0C1118] border border-[#1E2734] p-1"
          >
            <button
              type="button"
              disabled={running}
              onClick={() => setDurationSec(10)}
              className={`min-h-[30px] rounded-md px-2.5 py-1 text-xs font-medium tabular-nums transition-colors ${
                durationSec === 10
                  ? 'bg-[#1E293B] text-[#F1F5F9]'
                  : 'text-[#8292A7] hover:text-[#F1F5F9]'
              }`}
            >
              10s
            </button>
            <button
              type="button"
              disabled={running}
              onClick={() => setDurationSec(30)}
              className={`min-h-[30px] rounded-md px-2.5 py-1 text-xs font-medium tabular-nums transition-colors ${
                durationSec === 30
                  ? 'bg-[#1E293B] text-[#F1F5F9]'
                  : 'text-[#8292A7] hover:text-[#F1F5F9]'
              }`}
            >
              30s
            </button>
          </div>

          {running ? (
            <button
              type="button"
              onClick={handleStop}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-200 whitespace-nowrap hover:bg-rose-500/25"
            >
              <Square className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Stop ({remainingSec}s)</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={!device}
              onClick={handleStart}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#1A2433] border border-[#2B394D] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] whitespace-nowrap hover:bg-[#223044] disabled:opacity-50"
            >
              <span>Run Stability Test</span>
            </button>
          )}
        </div>
      </div>

      {running && (
        <div className="space-y-2 rounded-lg border border-sky-500/30 bg-sky-500/10 p-3.5">
          <div className="flex items-center justify-between text-xs text-sky-100 tabular-nums">
            <span>Monitoring {deviceDisplayName}…</span>
            <span className="font-mono">{remainingSec}s left</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#0C1118]">
            <div
              className="h-full bg-sky-400 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-mono text-[#CBD5E1] tabular-nums">
            <span>Samples: {liveSamples}</span>
            <span>Drops: {liveDrops}</span>
            <span>Framing noise: {liveNoise}</span>
          </div>
        </div>
      )}

      {!running && lastResult && (
        <div
          className={`rounded-lg border p-3.5 space-y-1.5 ${
            lastResult.severity === 'emerald'
              ? 'border-emerald-500/35 bg-emerald-500/10'
              : lastResult.severity === 'amber'
                ? 'border-amber-500/35 bg-amber-500/10'
                : 'border-rose-500/35 bg-rose-500/10'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                lastResult.severity === 'emerald'
                  ? 'text-emerald-300'
                  : lastResult.severity === 'amber'
                    ? 'text-amber-300'
                    : 'text-rose-300'
              }`}
            >
              {lastResult.severity === 'emerald' ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : lastResult.severity === 'amber' ? (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{lastResult.scoreLabel}</span>
            </span>
            <span className="font-mono text-[11px] text-[#CBD5E1] tabular-nums">
              {lastResult.durationSec}s · {lastResult.dropsDuringTest} drops
              {lastResult.avgLatencyMs !== null ? ` · ~${lastResult.avgLatencyMs}ms` : ''}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-[#E2E8F0]">{lastResult.explanation}</p>
        </div>
      )}

      {!running && !lastResult && (
        <p className="text-xs text-[#8292A7]">
          Run a timed cable/port benchmark while gently flexing the connector to catch intermittent
          drops or framing noise.
        </p>
      )}
    </div>
  );
}
