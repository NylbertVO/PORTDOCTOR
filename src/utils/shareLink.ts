import type { DeviceHealthStatus, TransportType } from '../types/hardware';

export const SHARE_HASH_PREFIX = '#report=';

/**
 * Sanitized diagnostic snapshot safe for URL hash sharing.
 * Intentionally excludes personal bench notes and serial numbers.
 */
export interface SharedSnapshot {
  v: 1;
  generatedAt: string;
  deviceName: string;
  vidPid: string;
  transport: TransportType;
  status: DeviceHealthStatus;
  headline: string;
  likelyCause: string;
  disconnectCount: number;
  disconnectsIn60s: number;
  chipsetName?: string;
  driverQuirk?: string;
  stabilityLabel?: string;
  baudProbeSummary?: string;
  osComPort?: string | null;
  osDriverStatus?: string;
  osSelectiveSuspend?: 'enabled' | 'disabled' | 'unknown';
  topFixes: string[];
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(b64url: string): string {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function clampString(val: unknown, max: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.trim().slice(0, max);
}

export function encodeSharedSnapshot(snapshot: SharedSnapshot): string {
  const sanitized: SharedSnapshot = {
    v: 1,
    generatedAt: clampString(snapshot.generatedAt, 40, new Date().toISOString()),
    deviceName: clampString(snapshot.deviceName, 80, 'Hardware Device'),
    vidPid: clampString(snapshot.vidPid, 20, '0x---- : 0x----'),
    transport:
      snapshot.transport === 'serial' ||
      snapshot.transport === 'hid' ||
      snapshot.transport === 'bluetooth'
        ? snapshot.transport
        : 'usb',
    status:
      snapshot.status === 'connected' || snapshot.status === 'warning'
        ? snapshot.status
        : 'disconnected',
    headline: clampString(snapshot.headline, 120, 'Diagnostic Snapshot'),
    likelyCause: clampString(snapshot.likelyCause, 200),
    disconnectCount: Math.max(0, Math.min(9999, Math.trunc(snapshot.disconnectCount || 0))),
    disconnectsIn60s: Math.max(0, Math.min(9999, Math.trunc(snapshot.disconnectsIn60s || 0))),
    chipsetName: snapshot.chipsetName ? clampString(snapshot.chipsetName, 80) : undefined,
    driverQuirk: snapshot.driverQuirk ? clampString(snapshot.driverQuirk, 220) : undefined,
    stabilityLabel: snapshot.stabilityLabel ? clampString(snapshot.stabilityLabel, 60) : undefined,
    baudProbeSummary: snapshot.baudProbeSummary
      ? clampString(snapshot.baudProbeSummary, 80)
      : undefined,
    osComPort: snapshot.osComPort ? clampString(snapshot.osComPort, 16) : null,
    osDriverStatus: snapshot.osDriverStatus ? clampString(snapshot.osDriverStatus, 80) : undefined,
    osSelectiveSuspend: snapshot.osSelectiveSuspend,
    topFixes: Array.isArray(snapshot.topFixes)
      ? snapshot.topFixes.slice(0, 4).map((f) => clampString(f, 100)).filter(Boolean)
      : [],
  };

  return toBase64Url(JSON.stringify(sanitized));
}

export function decodeSharedSnapshot(hash: string): SharedSnapshot | null {
  if (!hash || !hash.startsWith(SHARE_HASH_PREFIX)) return null;
  const encoded = hash.slice(SHARE_HASH_PREFIX.length).trim();
  if (!encoded || encoded.length > 8192) return null;

  try {
    const jsonText = fromBase64Url(encoded);
    const parsed: unknown = JSON.parse(jsonText);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const obj = parsed as Record<string, unknown>;
    if (obj.v !== 1) return null;

    const suspendRaw =
      typeof obj.osSelectiveSuspend === 'string' ? obj.osSelectiveSuspend.toLowerCase() : undefined;
    const osSelectiveSuspend: SharedSnapshot['osSelectiveSuspend'] =
      suspendRaw === 'enabled'
        ? 'enabled'
        : suspendRaw === 'disabled'
          ? 'disabled'
          : suspendRaw === 'unknown'
            ? 'unknown'
            : undefined;

    return {
      v: 1,
      generatedAt: clampString(obj.generatedAt, 40, new Date().toISOString()),
      deviceName: clampString(obj.deviceName, 80, 'Hardware Device'),
      vidPid: clampString(obj.vidPid, 20, '0x---- : 0x----'),
      transport:
        obj.transport === 'serial' ||
        obj.transport === 'hid' ||
        obj.transport === 'bluetooth'
          ? obj.transport
          : 'usb',
      status:
        obj.status === 'connected' || obj.status === 'warning' ? obj.status : 'disconnected',
      headline: clampString(obj.headline, 120, 'Diagnostic Snapshot'),
      likelyCause: clampString(obj.likelyCause, 200),
      disconnectCount:
        typeof obj.disconnectCount === 'number' && Number.isFinite(obj.disconnectCount)
          ? Math.max(0, Math.min(9999, Math.trunc(obj.disconnectCount)))
          : 0,
      disconnectsIn60s:
        typeof obj.disconnectsIn60s === 'number' && Number.isFinite(obj.disconnectsIn60s)
          ? Math.max(0, Math.min(9999, Math.trunc(obj.disconnectsIn60s)))
          : 0,
      chipsetName: typeof obj.chipsetName === 'string' ? clampString(obj.chipsetName, 80) : undefined,
      driverQuirk: typeof obj.driverQuirk === 'string' ? clampString(obj.driverQuirk, 220) : undefined,
      stabilityLabel:
        typeof obj.stabilityLabel === 'string' ? clampString(obj.stabilityLabel, 60) : undefined,
      baudProbeSummary:
        typeof obj.baudProbeSummary === 'string' ? clampString(obj.baudProbeSummary, 80) : undefined,
      osComPort: typeof obj.osComPort === 'string' && obj.osComPort.trim() ? clampString(obj.osComPort, 16) : null,
      osDriverStatus:
        typeof obj.osDriverStatus === 'string' ? clampString(obj.osDriverStatus, 80) : undefined,
      osSelectiveSuspend,
      topFixes: Array.isArray(obj.topFixes)
        ? obj.topFixes
            .slice(0, 4)
            .map((item) => clampString(item, 100))
            .filter(Boolean)
        : [],
    };
  } catch {
    return null;
  }
}

export function buildShareableUrl(baseUrl: string, snapshot: SharedSnapshot): string {
  const cleanBase = baseUrl.split('#')[0];
  return `${cleanBase}${SHARE_HASH_PREFIX}${encodeSharedSnapshot(snapshot)}`;
}
