export const SERIAL_BAUD_RATES = [9600, 19200, 38400, 57600, 115200, 230400] as const;
export const PROBE_BAUD_SEQUENCE = [9600, 115200, 57600, 38400] as const;

export type SerialLineEnding = 'crlf' | 'lf' | 'none';
export type SerialViewMode = 'ascii' | 'hex' | 'plotter';

export interface SerialLogEntry {
  id: string;
  direction: 'rx' | 'tx' | 'sys';
  timestamp: number;
  bytes: Uint8Array;
  text: string;
  note?: string;
}

export interface BaudProbeResult {
  baudRate: number;
  readableRatio: number;
  verdict: 'readable' | 'noisy' | 'empty';
  sampleText: string;
  summary: string;
}

export interface StabilityTestResult {
  durationSec: number;
  completedAt: number;
  dropsDuringTest: number;
  noiseEvents: number;
  samplesChecked: number;
  avgLatencyMs: number | null;
  scoreLabel: 'Stable' | 'Intermittent — Possible Loose Port' | 'Dropped During Load';
  severity: 'emerald' | 'amber' | 'rose';
  explanation: string;
}

export function formatSerialTimestamp(timestamp: number): string {
  const date = new Date(timestamp);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  const ms = String(date.getMilliseconds()).padStart(3, '0');
  return `${hh}:${mm}:${ss}.${ms}`;
}

export function formatBytesAsHex(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  return Array.from(bytes)
    .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
    .join(' ');
}

export function formatBytesAsAscii(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    const code = bytes[i];
    if (code === 0x0d) out += '\\r';
    else if (code === 0x0a) out += '\\n';
    else if (code === 0x09) out += '\\t';
    else if (code >= 0x20 && code <= 0x7e) out += String.fromCharCode(code);
    else out += `·`;
  }
  return out;
}

export function encodeSerialCommand(input: string, lineEnding: SerialLineEnding): Uint8Array {
  const unescaped = input.replace(/\\r/g, '\r').replace(/\\n/g, '\n').replace(/\\t/g, '\t');
  const suffix =
    lineEnding === 'crlf'
      ? unescaped.endsWith('\r\n')
        ? ''
        : '\r\n'
      : lineEnding === 'lf'
        ? unescaped.endsWith('\n')
          ? ''
          : '\n'
        : '';
  return new TextEncoder().encode(`${unescaped}${suffix}`);
}

export function assessAsciiReadability(bytes: Uint8Array): {
  readableRatio: number;
  verdict: 'readable' | 'noisy' | 'empty';
  summary: string;
} {
  if (bytes.length === 0) {
    return {
      readableRatio: 0,
      verdict: 'empty',
      summary: 'No response bytes received within probe window.',
    };
  }

  let printable = 0;
  for (let i = 0; i < bytes.length; i += 1) {
    const code = bytes[i];
    if ((code >= 0x20 && code <= 0x7e) || code === 0x0d || code === 0x0a || code === 0x09) {
      printable += 1;
    }
  }

  const ratio = printable / bytes.length;
  if (ratio >= 0.85) {
    return {
      readableRatio: ratio,
      verdict: 'readable',
      summary: 'Clean ASCII handshake detected — baud rate matches.',
    };
  }

  return {
    readableRatio: ratio,
    verdict: 'noisy',
    summary: 'Garbled framing bytes detected — likely mismatched baud rate or noise.',
  };
}

export function simulateSerialResponse(
  command: string,
  baudRate: number,
  expectedBaud: number = 115200,
): Uint8Array {
  const trimmed = command.replace(/\\r|\\n/g, '').trim().toUpperCase();

  if (baudRate !== expectedBaud) {
    // Deterministic framing-error style bytes when baud rate mismatches
    return new Uint8Array([0xfe, 0x80, 0x1c, 0xf8, 0xc0, 0x3e, 0x99, 0x00, 0xf1, 0x7f, 0xe6, 0x12]);
  }

  let response = 'OK\r\n';
  if (trimmed === 'ATI' || trimmed === 'VER' || trimmed === 'INFO') {
    response = 'CH340-DEV v2.4 READY\r\n';
  } else if (trimmed === 'AT+GMR') {
    response = 'FW: 3.1.0-prod | BAUD: 115200\r\nOK\r\n';
  } else if (trimmed.length === 0) {
    response = 'READY>\r\n';
  } else if (trimmed.startsWith('AT')) {
    response = 'OK\r\n';
  } else {
    response = `ECHO: ${command.replace(/\\r|\\n/g, '').trim()}\r\n`;
  }

  return new TextEncoder().encode(response);
}

export function scoreStabilityTest(params: {
  durationSec: number;
  dropsDuringTest: number;
  noiseEvents: number;
  samplesChecked: number;
  avgLatencyMs: number | null;
  completedAt?: number;
}): StabilityTestResult {
  const {
    durationSec,
    dropsDuringTest,
    noiseEvents,
    samplesChecked,
    avgLatencyMs,
    completedAt = Date.now(),
  } = params;

  if (dropsDuringTest >= 2 || (dropsDuringTest >= 1 && noiseEvents >= 2)) {
    return {
      durationSec,
      completedAt,
      dropsDuringTest,
      noiseEvents,
      samplesChecked,
      avgLatencyMs,
      scoreLabel: 'Dropped During Load',
      severity: 'rose',
      explanation: `Recorded ${dropsDuringTest} disconnect${dropsDuringTest === 1 ? '' : 's'} during the ${durationSec}s stress window. Bypass unpowered hubs and replace the cable before trusting this port for long runs.`,
    };
  }

  if (dropsDuringTest === 1 || noiseEvents >= 1 || (avgLatencyMs !== null && avgLatencyMs > 120)) {
    return {
      durationSec,
      completedAt,
      dropsDuringTest,
      noiseEvents,
      samplesChecked,
      avgLatencyMs,
      scoreLabel: 'Intermittent — Possible Loose Port',
      severity: 'amber',
      explanation:
        dropsDuringTest === 1
          ? `One disconnect occurred during the ${durationSec}s test. Re-seat the connector directly in a different laptop port and avoid moving the cable.`
          : `No full drops, but framing noise or elevated response latency appeared (${noiseEvents} noisy sample${noiseEvents === 1 ? '' : 's'}). Check baud rate and cable shielding.`,
    };
  }

  return {
    durationSec,
    completedAt,
    dropsDuringTest,
    noiseEvents,
    samplesChecked,
    avgLatencyMs,
    scoreLabel: 'Stable',
    severity: 'emerald',
    explanation: `Zero disconnects and clean framing across the ${durationSec}s stress window. Safe baseline for flashing, logging, or continuous serial capture.`,
  };
}
