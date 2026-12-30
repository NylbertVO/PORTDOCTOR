export interface PlotterSamplePoint {
  timestamp: number;
  values: number[];
}

const NUMBER_TOKEN_RE = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;

/**
 * Extracts numeric telemetry values from incoming RX serial text lines.
 * Supports:
 *  - Single numbers: "24.5", "-3.2"
 *  - Labeled values: "val:102", "temp=23.4 C", "rssi:-61dBm"
 *  - Comma-separated tuples: "12.1,5.0", "t:24.5,h:60.2"
 * Returns null for non-numeric text (e.g., "OK", "READY>", blank lines).
 */
export function parsePlotterSample(rawLine: string, maxChannels: number = 4): number[] | null {
  const cleaned = rawLine
    .replace(/\\r/g, ' ')
    .replace(/\\n/g, ' ')
    .replace(/\r/g, ' ')
    .replace(/\n/g, ' ')
    .trim();

  if (!cleaned) return null;

  // Ignore garbled non-printable framing markers generated when baud mismatches
  if (/^[\s·]+$/.test(cleaned)) return null;

  // Split by comma/semicolon/whitespace-delimited key:value pairs first
  const segments = cleaned.split(/[,;]+/).map((s) => s.trim()).filter(Boolean);
  const extracted: number[] = [];

  for (const segment of segments) {
    // Prefer value after ":" or "=" when labeled (e.g., "ch1:24.5" avoids pulling the "1" from "ch1")
    const labeledMatch = segment.match(/[:=]\s*([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)/);
    if (labeledMatch) {
      const parsed = Number(labeledMatch[1]);
      if (Number.isFinite(parsed)) {
        extracted.push(parsed);
        continue;
      }
    }

    // Reject pure text tokens or labels with no numeric reading
    if (/^[A-Za-z_+\-]+$/.test(segment)) continue;

    // Only parse plain numbers or numbers followed by short units (e.g. "24.5C", "-61dBm", "3.3V")
    const unitMatch = segment.match(/^([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)\s*(?:[A-Za-z%°]{0,4})$/);
    if (unitMatch) {
      const parsed = Number(unitMatch[1]);
      if (Number.isFinite(parsed)) {
        extracted.push(parsed);
        continue;
      }
    }

    // Fallback: if segment contains spaces with multiple plain numbers, pull them safely
    const tokens = segment.match(NUMBER_TOKEN_RE);
    if (tokens && tokens.length > 0 && !/[A-Za-z]{4,}/.test(segment)) {
      for (const tok of tokens) {
        const parsed = Number(tok);
        if (Number.isFinite(parsed)) {
          extracted.push(parsed);
          if (extracted.length >= maxChannels) break;
        }
      }
    }
  }

  if (extracted.length === 0) return null;
  return extracted.slice(0, maxChannels);
}

/**
 * Generates smooth dual-channel synthetic sensor readings for Demo Mode plotter playback.
 */
export function generateSimulatedPlotterLine(tick: number): string {
  const ch1 = 24.5 + Math.sin(tick * 0.22) * 3.8 + Math.cos(tick * 0.09) * 1.1;
  const ch2 = 12.0 + Math.cos(tick * 0.17) * 2.6 + Math.sin(tick * 0.35) * 0.6;
  return `temp:${ch1.toFixed(2)},volt:${ch2.toFixed(2)}`;
}
