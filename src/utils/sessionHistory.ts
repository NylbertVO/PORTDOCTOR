import type { DeviceHealthStatus } from '../types/hardware';

export const SESSION_HISTORY_STORAGE_KEY = 'portdoctor_history_v1';

export interface SessionSnapshot {
  id: string;
  label: string;
  createdAt: string;
  mode: 'live' | 'demo';
  deviceId: string;
  deviceName: string;
  vidPid: string;
  status: DeviceHealthStatus;
  disconnectCount: number;
  stabilityLabel: string;
  stabilitySeverity: 'emerald' | 'amber' | 'rose' | 'none';
  baudProbeSummary: string;
  baudProbeVerdict: 'readable' | 'noisy' | 'empty' | 'none';
  osDriverStatus: string;
  osProblemCode: number | null;
  osComPort: string | null;
  osSelectiveSuspend: 'enabled' | 'disabled' | 'unknown';
}

export interface SnapshotDiffRow {
  metric: string;
  before: string;
  after: string;
  outcome: 'improved' | 'regressed' | 'unchanged';
}

const STABILITY_RANK: Record<SessionSnapshot['stabilitySeverity'], number> = {
  emerald: 3,
  amber: 2,
  rose: 1,
  none: 0,
};

const BAUD_RANK: Record<SessionSnapshot['baudProbeVerdict'], number> = {
  readable: 3,
  noisy: 1,
  empty: 0,
  none: 0,
};

const STATUS_RANK: Record<DeviceHealthStatus, number> = {
  connected: 3,
  warning: 2,
  disconnected: 1,
};

export function loadSessionHistory(): SessionSnapshot[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SESSION_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.slice(0, 40) as SessionSnapshot[];
    }
  } catch {
    // Ignore storage read errors.
  }
  return [];
}

export function saveSessionHistory(history: SessionSnapshot[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SESSION_HISTORY_STORAGE_KEY, JSON.stringify(history.slice(0, 40)));
  } catch {
    // Ignore storage write errors.
  }
}

export function computeSnapshotDiff(
  before: SessionSnapshot,
  after: SessionSnapshot,
): SnapshotDiffRow[] {
  const rows: SnapshotDiffRow[] = [];

  // 1. Disconnect count (lower is better)
  rows.push({
    metric: 'Disconnect Count',
    before: `${before.disconnectCount}`,
    after: `${after.disconnectCount}`,
    outcome:
      after.disconnectCount < before.disconnectCount
        ? 'improved'
        : after.disconnectCount > before.disconnectCount
          ? 'regressed'
          : 'unchanged',
  });

  // 2. Link health status (higher rank is better)
  rows.push({
    metric: 'Link Status',
    before: before.status,
    after: after.status,
    outcome:
      STATUS_RANK[after.status] > STATUS_RANK[before.status]
        ? 'improved'
        : STATUS_RANK[after.status] < STATUS_RANK[before.status]
          ? 'regressed'
          : 'unchanged',
  });

  // 3. Stability test score
  rows.push({
    metric: 'Stability Score',
    before: before.stabilityLabel,
    after: after.stabilityLabel,
    outcome:
      before.stabilitySeverity === 'none' || after.stabilitySeverity === 'none'
        ? after.stabilitySeverity !== 'none'
          ? 'improved'
          : 'unchanged'
        : STABILITY_RANK[after.stabilitySeverity] > STABILITY_RANK[before.stabilitySeverity]
          ? 'improved'
          : STABILITY_RANK[after.stabilitySeverity] < STABILITY_RANK[before.stabilitySeverity]
            ? 'regressed'
            : 'unchanged',
  });

  // 4. Baud probe result
  rows.push({
    metric: 'Baud Probe',
    before: before.baudProbeSummary,
    after: after.baudProbeSummary,
    outcome:
      before.baudProbeVerdict === 'none' && after.baudProbeVerdict === 'none'
        ? 'unchanged'
        : BAUD_RANK[after.baudProbeVerdict] > BAUD_RANK[before.baudProbeVerdict]
          ? 'improved'
          : BAUD_RANK[after.baudProbeVerdict] < BAUD_RANK[before.baudProbeVerdict]
            ? 'regressed'
            : 'unchanged',
  });

  // 5. OS Driver Status
  const beforeCode = before.osProblemCode;
  const afterCode = after.osProblemCode;
  let driverOutcome: SnapshotDiffRow['outcome'] = 'unchanged';
  if (beforeCode !== null && afterCode !== null) {
    if (beforeCode > 0 && afterCode === 0) driverOutcome = 'improved';
    else if (beforeCode === 0 && afterCode > 0) driverOutcome = 'regressed';
    else if (beforeCode !== afterCode) driverOutcome = 'regressed';
  }
  rows.push({
    metric: 'OS Driver Status',
    before: before.osDriverStatus,
    after: after.osDriverStatus,
    outcome: driverOutcome,
  });

  // 6. USB Selective Suspend
  const suspendOutcome: SnapshotDiffRow['outcome'] =
    before.osSelectiveSuspend === 'enabled' && after.osSelectiveSuspend === 'disabled'
      ? 'improved'
      : before.osSelectiveSuspend === 'disabled' && after.osSelectiveSuspend === 'enabled'
        ? 'regressed'
        : 'unchanged';
  rows.push({
    metric: 'USB Selective Suspend',
    before:
      before.osSelectiveSuspend === 'unknown'
        ? 'Not scanned'
        : before.osSelectiveSuspend === 'disabled'
          ? 'Disabled'
          : 'Enabled',
    after:
      after.osSelectiveSuspend === 'unknown'
        ? 'Not scanned'
        : after.osSelectiveSuspend === 'disabled'
          ? 'Disabled'
          : 'Enabled',
    outcome: suspendOutcome,
  });

  return rows;
}
