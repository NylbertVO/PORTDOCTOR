import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Plug,
  Radar,
  Send,
  Terminal,
  Trash2,
  Unplug,
} from 'lucide-react';
import type { DeviceRecord, SerialPortLike } from '../types/hardware';
import { getSerialPortHandle } from '../utils/browserApis';
import {
  assessAsciiReadability,
  encodeSerialCommand,
  formatBytesAsAscii,
  formatBytesAsHex,
  formatSerialTimestamp,
  PROBE_BAUD_SEQUENCE,
  SERIAL_BAUD_RATES,
  simulateSerialResponse,
  type BaudProbeResult,
  type SerialLineEnding,
  type SerialLogEntry,
  type SerialViewMode,
} from '../utils/serialUtils';
import { getDisplayDeviceName, type DeviceProfileMap } from '../utils/deviceProfiles';
import {
  generateSimulatedPlotterLine,
  parsePlotterSample,
  type PlotterSamplePoint,
} from '../utils/serialPlotter';
import { SerialPlotterCanvas } from './SerialPlotterCanvas';

interface SerialMonitorProps {
  devices: DeviceRecord[];
  profiles: DeviceProfileMap;
  isDemoMode: boolean;
  onScanSerial: () => void;
  onSerialActivity?: (payload: {
    deviceName: string;
    message: string;
    type: 'connect' | 'disconnect' | 'warning';
  }) => void;
  onProbeComplete?: (deviceId: string, results: BaudProbeResult[]) => void;
}

const DEMO_EXPECTED_BAUD = 115200;

export function SerialMonitor({
  devices,
  profiles,
  isDemoMode,
  onScanSerial,
  onSerialActivity,
  onProbeComplete,
}: SerialMonitorProps) {
  const serialDevices = devices.filter((d) => d.transport === 'serial');
  const [selectedPortId, setSelectedPortId] = useState<string>('');
  const [baudRate, setBaudRate] = useState<number>(115200);
  const [dataBits, setDataBits] = useState<7 | 8>(8);
  const [stopBits, setStopBits] = useState<1 | 2>(1);
  const [parity, setParity] = useState<'none' | 'even' | 'odd'>('none');
  const [viewMode, setViewMode] = useState<SerialViewMode>('ascii');
  const [lineEnding, setLineEnding] = useState<SerialLineEnding>('crlf');
  const [commandInput, setCommandInput] = useState('AT');

  const [isOpen, setIsOpen] = useState(false);
  const [isProbing, setIsProbing] = useState(false);
  const [probeResults, setProbeResults] = useState<BaudProbeResult[]>([]);
  const [logs, setLogs] = useState<SerialLogEntry[]>([]);
  const [plotterSamples, setPlotterSamples] = useState<PlotterSamplePoint[]>([]);
  const [plotterPaused, setPlotterPaused] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const activePortRef = useRef<SerialPortLike | null>(null);
  const readerRef = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(null);
  const readingLoopActiveRef = useRef(false);
  const logSeqRef = useRef(0);
  const plotTickRef = useRef(0);
  const plotterPausedRef = useRef(false);
  const logContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    plotterPausedRef.current = plotterPaused;
  }, [plotterPaused]);

  const resolvedPortId =
    serialDevices.find((d) => d.id === selectedPortId)?.id ?? serialDevices[0]?.id ?? '';
  const selectedDevice = serialDevices.find((d) => d.id === resolvedPortId) ?? null;

  const pushLog = (entry: Omit<SerialLogEntry, 'id' | 'timestamp'>) => {
    logSeqRef.current += 1;
    const timestamp = Date.now();
    const id = `ser-${timestamp}-${logSeqRef.current}`;
    setLogs((prev) => [
      ...prev.slice(-199),
      {
        ...entry,
        id,
        timestamp,
      },
    ]);
    if (entry.direction === 'rx' && !plotterPausedRef.current) {
      const parsed = parsePlotterSample(entry.text);
      if (parsed && parsed.length > 0) {
        setPlotterSamples((prev) => [...prev.slice(-99), { timestamp, values: parsed }]);
      }
    }
  };

  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs]);

  // Clean up real serial port on unmount
  useEffect(() => {
    return () => {
      readingLoopActiveRef.current = false;
      readerRef.current?.cancel().catch(() => {});
      activePortRef.current?.close?.().catch(() => {});
    };
  }, []);

  // Reset open state gracefully if demo mode toggles or port list empties
  useEffect(() => {
    if (!selectedDevice && isOpen) {
      setIsOpen(false);
      setProbeResults([]);
    }
  }, [selectedDevice, isOpen]);

  // Smooth simulated sensor waveform stream when Plotter is visible in Demo Mode
  useEffect(() => {
    if (viewMode !== 'plotter' || !isDemoMode || plotterPaused) return;

    // Seed initial points immediately so the waveform is visible right away
    setPlotterSamples((prev) => {
      if (prev.length >= 16) return prev;
      const seeded: PlotterSamplePoint[] = [...prev];
      const now = Date.now();
      for (let i = 0; i < 20; i += 1) {
        plotTickRef.current += 1;
        const vals = parsePlotterSample(generateSimulatedPlotterLine(plotTickRef.current));
        if (vals) {
          seeded.push({ timestamp: now - (20 - i) * 240, values: vals });
        }
      }
      return seeded.slice(-100);
    });

    const id = window.setInterval(() => {
      plotTickRef.current += 1;
      const line = generateSimulatedPlotterLine(plotTickRef.current);
      const parsed = parsePlotterSample(line);
      if (parsed) {
        setPlotterSamples((prev) => [...prev.slice(-99), { timestamp: Date.now(), values: parsed }]);
      }
    }, 240);

    return () => window.clearInterval(id);
  }, [viewMode, isDemoMode, plotterPaused]);

  const stopRealPort = async () => {
    readingLoopActiveRef.current = false;
    if (readerRef.current) {
      try {
        await readerRef.current.cancel();
      } catch {
        // Ignore cancel errors during close.
      }
      readerRef.current = null;
    }
    if (activePortRef.current?.close) {
      try {
        await activePortRef.current.close();
      } catch {
        // Ignore close errors.
      }
    }
    activePortRef.current = null;
  };

  const handleTogglePort = async () => {
    setStatusError(null);

    if (isOpen) {
      if (!isDemoMode) {
        await stopRealPort();
      }
      setIsOpen(false);
      setIsProbing(false);
      pushLog({
        direction: 'sys',
        bytes: new Uint8Array(),
        text: `Closed port ${selectedDevice ? getDisplayDeviceName(selectedDevice, profiles) : ''}.`,
      });
      return;
    }

    if (!selectedDevice) {
      setStatusError('Authorize a WebSerial device or enable Demo Mode to open the terminal.');
      return;
    }

    const displayName = getDisplayDeviceName(selectedDevice, profiles);

    // Demo simulation open
    if (selectedDevice.isSimulated || isDemoMode) {
      setIsOpen(true);
      pushLog({
        direction: 'sys',
        bytes: new Uint8Array(),
        text: `Simulated serial session opened: ${displayName} @ ${baudRate} ${dataBits}${parity[0].toUpperCase()}${stopBits}.`,
      });
      const greeting = simulateSerialResponse('ATI', baudRate, DEMO_EXPECTED_BAUD);
      const readCheck = assessAsciiReadability(greeting);
      pushLog({
        direction: 'rx',
        bytes: greeting,
        text: formatBytesAsAscii(greeting),
        note: readCheck.verdict === 'noisy' ? 'Framing noise — try Quick Baud Probe' : 'Ready handshake',
      });
      onSerialActivity?.({
        deviceName: displayName,
        type: 'connect',
        message: `Serial Monitor opened (simulated) at ${baudRate} baud.`,
      });
      return;
    }

    // Real WebSerial open
    const handle = getSerialPortHandle(selectedDevice.id);
    if (!handle?.open) {
      setStatusError(
        'This browser does not expose live WebSerial open() on the selected handle. Re-scan via WebSerial in desktop Chrome/Edge.',
      );
      return;
    }

    try {
      await handle.open({ baudRate, dataBits, stopBits, parity });
      activePortRef.current = handle;
      setIsOpen(true);
      pushLog({
        direction: 'sys',
        bytes: new Uint8Array(),
        text: `Opened ${displayName} @ ${baudRate} ${dataBits}${parity[0].toUpperCase()}${stopBits}.`,
      });
      onSerialActivity?.({
        deviceName: displayName,
        type: 'connect',
        message: `Serial Monitor opened at ${baudRate} baud.`,
      });

      if (handle.readable) {
        readingLoopActiveRef.current = true;
        const reader = handle.readable.getReader();
        readerRef.current = reader;
        (async () => {
          try {
            while (readingLoopActiveRef.current) {
              const { value, done } = await reader.read();
              if (done || !value) break;
              pushLog({
                direction: 'rx',
                bytes: value,
                text: formatBytesAsAscii(value),
              });
            }
          } catch (err) {
            if (readingLoopActiveRef.current) {
              pushLog({
                direction: 'sys',
                bytes: new Uint8Array(),
                text: `Read stream interrupted: ${err instanceof Error ? err.message : 'Port lost'}`,
              });
            }
          } finally {
            reader.releaseLock();
          }
        })();
      }
    } catch (err) {
      setStatusError(
        `Could not open serial port: ${err instanceof Error ? err.message : 'Port busy or permission denied.'}`,
      );
    }
  };

  const handleSendCommand = async (rawOverride?: string) => {
    const payloadText = rawOverride !== undefined ? rawOverride : commandInput;
    if (!isOpen) return;

    const encoded = encodeSerialCommand(payloadText, rawOverride !== undefined ? 'none' : lineEnding);
    pushLog({
      direction: 'tx',
      bytes: encoded,
      text: formatBytesAsAscii(encoded),
    });

    if (selectedDevice?.isSimulated || isDemoMode) {
      window.setTimeout(() => {
        const resp = simulateSerialResponse(payloadText, baudRate, DEMO_EXPECTED_BAUD);
        const check = assessAsciiReadability(resp);
        pushLog({
          direction: 'rx',
          bytes: resp,
          text: formatBytesAsAscii(resp),
          note: check.verdict === 'noisy' ? 'Framing mismatch' : undefined,
        });
      }, 90);
      return;
    }

    const handle = activePortRef.current;
    if (!handle?.writable) {
      pushLog({
        direction: 'sys',
        bytes: new Uint8Array(),
        text: 'Port writable stream unavailable.',
      });
      return;
    }

    try {
      const writer = handle.writable.getWriter();
      await writer.write(encoded);
      writer.releaseLock();
    } catch (err) {
      pushLog({
        direction: 'sys',
        bytes: new Uint8Array(),
        text: `Write failed: ${err instanceof Error ? err.message : 'Unknown error'}`,
      });
    }
  };

  const handleQuickBaudProbe = async () => {
    if (!selectedDevice || isProbing) return;
    setStatusError(null);
    setIsProbing(true);
    setProbeResults([]);

    const displayName = getDisplayDeviceName(selectedDevice, profiles);
    pushLog({
      direction: 'sys',
      bytes: new Uint8Array(),
      text: `Running Quick Baud Probe on ${displayName} (${PROBE_BAUD_SEQUENCE.join(' → ')})…`,
    });

    const collected: BaudProbeResult[] = [];

    if (selectedDevice.isSimulated || isDemoMode) {
      for (const candidate of PROBE_BAUD_SEQUENCE) {
        await new Promise((r) => window.setTimeout(r, 260));
        const sample = simulateSerialResponse('AT\r\n', candidate, DEMO_EXPECTED_BAUD);
        const check = assessAsciiReadability(sample);
        const result: BaudProbeResult = {
          baudRate: candidate,
          readableRatio: check.readableRatio,
          verdict: check.verdict,
          sampleText: formatBytesAsAscii(sample),
          summary: check.summary,
        };
        collected.push(result);
        setProbeResults([...collected]);

        if (check.verdict === 'readable') {
          setBaudRate(candidate);
        }
      }
      pushLog({
        direction: 'sys',
        bytes: new Uint8Array(),
        text: `Baud probe finished. Detected clean ASCII response at ${DEMO_EXPECTED_BAUD} baud.`,
      });
      onProbeComplete?.(selectedDevice.id, collected);
      setIsProbing(false);
      return;
    }

    // Real WebSerial baud probe
    const handle = getSerialPortHandle(selectedDevice.id);
    if (!handle?.open || !handle.close) {
      setStatusError('Real baud probing requires an authorized WebSerial port in desktop Chrome or Edge.');
      setIsProbing(false);
      return;
    }

    const wasOpen = isOpen;
    if (wasOpen) await stopRealPort();

    for (const candidate of PROBE_BAUD_SEQUENCE) {
      try {
        await handle.open({ baudRate: candidate, dataBits, stopBits, parity });
        let sample: Uint8Array = new Uint8Array();
        if (handle.writable) {
          const writer = handle.writable.getWriter();
          await writer.write(new TextEncoder().encode('AT\r\n'));
          writer.releaseLock();
        }
        if (handle.readable) {
          const reader = handle.readable.getReader();
          const readPromise = reader.read();
          const timeoutPromise = new Promise<{ value?: Uint8Array; done: boolean }>((resolve) =>
            window.setTimeout(() => resolve({ value: undefined, done: true }), 450),
          );
          const outcome = await Promise.race([readPromise, timeoutPromise]);
          if (outcome.value) sample = outcome.value;
          await reader.cancel().catch(() => {});
          reader.releaseLock();
        }
        await handle.close().catch(() => {});
        const check = assessAsciiReadability(sample);
        collected.push({
          baudRate: candidate,
          readableRatio: check.readableRatio,
          verdict: check.verdict,
          sampleText: formatBytesAsAscii(sample),
          summary: check.summary,
        });
        setProbeResults([...collected]);
        if (check.verdict === 'readable') setBaudRate(candidate);
      } catch (err) {
        collected.push({
          baudRate: candidate,
          readableRatio: 0,
          verdict: 'empty',
          sampleText: '',
          summary: err instanceof Error ? err.message : 'Could not probe baud rate.',
        });
        setProbeResults([...collected]);
        await handle.close().catch(() => {});
      }
    }

    onProbeComplete?.(selectedDevice.id, collected);
    setIsOpen(false);
    setIsProbing(false);
    pushLog({
      direction: 'sys',
      bytes: new Uint8Array(),
      text: 'Quick Baud Probe complete. Select the readable baud rate and click Open Port.',
    });
  };

  return (
    <section
      id="serial-monitor"
      aria-labelledby="serial-monitor-heading"
      className="scroll-mt-20 rounded-xl border border-[#1E2734] bg-[#11161E] flex flex-col"
    >
      {/* Header */}
      <div className="p-5 border-b border-[#1E2734] flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <Terminal className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
          <div>
            <h2 id="serial-monitor-heading" className="text-lg font-semibold text-[#F1F5F9]">
              Serial Monitor &amp; Baud Probe
            </h2>
            <p className="text-xs text-[#8292A7]">
              Test baud rates, framing parity, and AT/handshake responses
              {isDemoMode ? ' (simulation active)' : ' via WebSerial'}.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Serial output format"
            className="inline-flex items-center gap-1 rounded-lg bg-[#0C1118] border border-[#1E2734] p-1"
          >
            <button
              type="button"
              onClick={() => setViewMode('ascii')}
              className={`min-h-[32px] rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                viewMode === 'ascii' ? 'bg-[#1E293B] text-[#F1F5F9]' : 'text-[#8292A7] hover:text-[#F1F5F9]'
              }`}
            >
              ASCII
            </button>
            <button
              type="button"
              onClick={() => setViewMode('hex')}
              className={`min-h-[32px] rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                viewMode === 'hex' ? 'bg-[#1E293B] text-[#F1F5F9]' : 'text-[#8292A7] hover:text-[#F1F5F9]'
              }`}
            >
              HEX
            </button>
            <button
              type="button"
              onClick={() => setViewMode('plotter')}
              className={`min-h-[32px] rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                viewMode === 'plotter' ? 'bg-[#1E293B] text-emerald-300' : 'text-[#8292A7] hover:text-[#F1F5F9]'
              }`}
            >
              Plotter
            </button>
          </div>

          <button
            type="button"
            onClick={handleQuickBaudProbe}
            disabled={!selectedDevice || isProbing}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-200 whitespace-nowrap transition-colors hover:bg-sky-500/20 disabled:opacity-50"
          >
            <Radar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{isProbing ? 'Probing…' : 'Quick Baud Probe'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setLogs([]);
              setProbeResults([]);
              setPlotterSamples([]);
            }}
            aria-label="Clear serial terminal"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#1E2734] bg-[#0C1118] px-3 py-1.5 text-xs font-medium text-[#94A3B8] whitespace-nowrap transition-colors hover:border-[#2B394D] hover:text-[#F1F5F9]"
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* Port & Framing Controls */}
      <div className="p-5 border-b border-[#1E2734] grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.5fr)_110px_84px_84px_96px_auto] items-end">
        <div>
          <label htmlFor="serial-port-select" className="block text-xs font-medium text-[#8292A7] mb-1.5">
            Serial Port
          </label>
          {serialDevices.length === 0 ? (
            <button
              type="button"
              onClick={onScanSerial}
              className="min-h-[40px] w-full rounded-lg border border-dashed border-[#2B394D] bg-[#0C1118] px-3 py-2 text-xs font-medium text-[#94A3B8] text-left hover:text-[#F1F5F9] hover:border-sky-400/50 transition-colors"
            >
              No serial port authorized — click to scan WebSerial
            </button>
          ) : (
            <select
              id="serial-port-select"
              value={resolvedPortId}
              disabled={isOpen}
              onChange={(e) => setSelectedPortId(e.target.value)}
              className="min-h-[40px] w-full rounded-lg border border-[#1E2734] bg-[#0C1118] px-3 py-2 text-xs text-[#F1F5F9] focus:border-sky-400 focus:outline-none disabled:opacity-60"
            >
              {serialDevices.map((dev) => (
                <option key={dev.id} value={dev.id}>
                  {getDisplayDeviceName(dev, profiles)}
                </option>
              ))}
            </select>
          )}
        </div>

        <div>
          <label htmlFor="serial-baud" className="block text-xs font-medium text-[#8292A7] mb-1.5">
            Baud Rate
          </label>
          <select
            id="serial-baud"
            value={baudRate}
            disabled={isOpen}
            onChange={(e) => setBaudRate(Number(e.target.value))}
            className="min-h-[40px] w-full rounded-lg border border-[#1E2734] bg-[#0C1118] px-2.5 py-2 font-mono text-xs text-[#F1F5F9] tabular-nums focus:border-sky-400 focus:outline-none disabled:opacity-60"
          >
            {SERIAL_BAUD_RATES.map((rate) => (
              <option key={rate} value={rate}>
                {rate}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="serial-databits" className="block text-xs font-medium text-[#8292A7] mb-1.5">
            Data Bits
          </label>
          <select
            id="serial-databits"
            value={dataBits}
            disabled={isOpen}
            onChange={(e) => setDataBits(Number(e.target.value) as 7 | 8)}
            className="min-h-[40px] w-full rounded-lg border border-[#1E2734] bg-[#0C1118] px-2.5 py-2 font-mono text-xs text-[#F1F5F9] focus:border-sky-400 focus:outline-none disabled:opacity-60"
          >
            <option value={8}>8</option>
            <option value={7}>7</option>
          </select>
        </div>

        <div>
          <label htmlFor="serial-stopbits" className="block text-xs font-medium text-[#8292A7] mb-1.5">
            Stop Bits
          </label>
          <select
            id="serial-stopbits"
            value={stopBits}
            disabled={isOpen}
            onChange={(e) => setStopBits(Number(e.target.value) as 1 | 2)}
            className="min-h-[40px] w-full rounded-lg border border-[#1E2734] bg-[#0C1118] px-2.5 py-2 font-mono text-xs text-[#F1F5F9] focus:border-sky-400 focus:outline-none disabled:opacity-60"
          >
            <option value={1}>1</option>
            <option value={2}>2</option>
          </select>
        </div>

        <div>
          <label htmlFor="serial-parity" className="block text-xs font-medium text-[#8292A7] mb-1.5">
            Parity
          </label>
          <select
            id="serial-parity"
            value={parity}
            disabled={isOpen}
            onChange={(e) => setParity(e.target.value as 'none' | 'even' | 'odd')}
            className="min-h-[40px] w-full rounded-lg border border-[#1E2734] bg-[#0C1118] px-2.5 py-2 text-xs text-[#F1F5F9] focus:border-sky-400 focus:outline-none disabled:opacity-60"
          >
            <option value="none">None</option>
            <option value="even">Even</option>
            <option value="odd">Odd</option>
          </select>
        </div>

        <button
          type="button"
          onClick={handleTogglePort}
          disabled={!selectedDevice && !isOpen}
          className={`inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap transition-colors disabled:opacity-50 ${
            isOpen
              ? 'border border-rose-500/40 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
              : 'bg-[#F1F5F9] text-[#090C10] hover:bg-white'
          }`}
        >
          {isOpen ? (
            <>
              <Unplug className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Close Port</span>
            </>
          ) : (
            <>
              <Plug className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Open Port</span>
            </>
          )}
        </button>
      </div>

      {statusError && (
        <div
          role="alert"
          className="mx-5 mt-4 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-100 flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
          <span>{statusError}</span>
        </div>
      )}

      {/* Quick Baud Probe Results */}
      {probeResults.length > 0 && (
        <div className="mx-5 mt-4 rounded-lg border border-[#1E2734] bg-[#0C1118] p-3.5">
          <div className="text-xs font-semibold text-[#F1F5F9] mb-2">
            Baud Probe Results
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {probeResults.map((res) => (
              <div
                key={res.baudRate}
                className={`rounded-md border px-3 py-2 text-xs ${
                  res.verdict === 'readable'
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-100'
                    : res.verdict === 'noisy'
                      ? 'border-amber-500/35 bg-amber-500/10 text-amber-100'
                      : 'border-[#1E2734] bg-[#11161E] text-[#8292A7]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-mono font-semibold tabular-nums">
                  <span>{res.baudRate}</span>
                  {res.verdict === 'readable' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                  )}
                </div>
                <div className="mt-1 text-[11px] opacity-90">
                  {res.verdict === 'readable'
                    ? 'Readable ASCII'
                    : res.verdict === 'noisy'
                      ? 'Garbled / framing noise'
                      : 'No response'}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Plotter Waveform or Console Output */}
      {viewMode === 'plotter' ? (
        <SerialPlotterCanvas
          samples={plotterSamples}
          paused={plotterPaused}
          isDemoStreaming={isDemoMode}
          onTogglePause={() => setPlotterPaused((p) => !p)}
          onClear={() => setPlotterSamples([])}
        />
      ) : (
        <div
          ref={logContainerRef}
          className="mx-5 mt-4 min-h-[168px] max-h-[240px] overflow-y-auto rounded-lg border border-[#1E2734] bg-[#090C10] p-3.5 font-mono text-xs space-y-1.5"
          aria-label="Serial RX and TX log"
        >
          {logs.length === 0 ? (
            <p className="text-[#64748B]">
              Open a serial port above to exchange commands (like AT\r\n) or click Quick Baud Probe
              to test common speeds automatically.
            </p>
          ) : (
            logs.map((entry) => {
              const payload =
                entry.direction === 'sys'
                  ? entry.text
                  : viewMode === 'hex'
                    ? formatBytesAsHex(entry.bytes)
                    : entry.text;
              const dirClass =
                entry.direction === 'rx'
                  ? 'text-emerald-400'
                  : entry.direction === 'tx'
                    ? 'text-sky-400'
                    : 'text-[#8292A7]';
              return (
                <div key={entry.id} className="flex items-start gap-2.5 leading-relaxed">
                  <span className="text-[#64748B] tabular-nums shrink-0">
                    {formatSerialTimestamp(entry.timestamp)}
                  </span>
                  <span className={`font-semibold uppercase w-7 shrink-0 ${dirClass}`}>
                    {entry.direction}
                  </span>
                  <span className="text-[#E2E8F0] break-all flex-1">{payload}</span>
                  {entry.note && (
                    <span className="text-amber-300 text-[11px] shrink-0 hidden sm:inline">
                      {entry.note}
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TX Command Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSendCommand();
        }}
        className="p-5 flex flex-col gap-2.5 sm:flex-row sm:items-center"
      >
        <div className="flex-1 flex items-center gap-2 min-w-0">
          <label htmlFor="serial-tx-input" className="sr-only">
            Command to send
          </label>
          <input
            id="serial-tx-input"
            type="text"
            value={commandInput}
            disabled={!isOpen}
            onChange={(e) => setCommandInput(e.target.value)}
            placeholder="Send command (e.g. AT, ATI, AT+GMR)…"
            className="min-h-[40px] flex-1 min-w-0 rounded-lg border border-[#1E2734] bg-[#0C1118] px-3 py-2 font-mono text-xs text-[#F1F5F9] placeholder-[#64748B] focus:border-sky-400 focus:outline-none disabled:opacity-50"
          />
          <select
            aria-label="Line ending"
            value={lineEnding}
            disabled={!isOpen}
            onChange={(e) => setLineEnding(e.target.value as SerialLineEnding)}
            className="min-h-[40px] rounded-lg border border-[#1E2734] bg-[#0C1118] px-2.5 py-2 font-mono text-xs text-[#CBD5E1] focus:border-sky-400 focus:outline-none disabled:opacity-50 shrink-0"
          >
            <option value="crlf">\r\n</option>
            <option value="lf">\n</option>
            <option value="none">None</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={!isOpen}
            onClick={() => handleSendCommand('AT\r\n')}
            className="min-h-[40px] rounded-lg border border-[#1E2734] bg-[#0C1118] px-3 py-2 font-mono text-xs text-[#94A3B8] hover:text-[#F1F5F9] hover:border-[#2B394D] disabled:opacity-50 whitespace-nowrap"
          >
            AT\r\n
          </button>
          <button
            type="button"
            disabled={!isOpen}
            onClick={() => handleSendCommand('\n')}
            className="min-h-[40px] rounded-lg border border-[#1E2734] bg-[#0C1118] px-3 py-2 font-mono text-xs text-[#94A3B8] hover:text-[#F1F5F9] hover:border-[#2B394D] disabled:opacity-50 whitespace-nowrap"
          >
            \n
          </button>
          <button
            type="submit"
            disabled={!isOpen}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#F1F5F9] px-4 py-2 text-xs font-semibold text-[#090C10] whitespace-nowrap transition-colors hover:bg-white disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Send</span>
          </button>
        </div>
      </form>
    </section>
  );
}
