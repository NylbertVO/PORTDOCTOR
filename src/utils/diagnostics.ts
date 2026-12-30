import type {
  ApiSupportEntry,
  DeviceDiagnosis,
  DeviceHealthStatus,
  DeviceRecord,
  DiagnosticReport,
  EnvironmentInfo,
  FixStep,
  HardwareEvent,
  IssueCode,
  TransportType,
} from '../types/hardware';
import type { UsbChipsetLookup } from '../data/usbVendors';

export const FLAPPING_WINDOW_60S_MS = 60 * 1000;
const FLAPPING_WINDOW_MS = 2 * 60 * 1000;
const FLAPPING_THRESHOLD = 2;

export interface FlappingAlert {
  deviceId: string;
  deviceName: string;
  vidPid: string;
  disconnectsIn60s: number;
  totalDisconnects: number;
  connected: boolean;
  severity: 'amber' | 'rose';
  disconnectsPerMinute: number;
}

export function formatHexId(value?: number): string {
  if (typeof value !== 'number' || Number.isNaN(value) || value < 0) {
    return '0x----';
  }
  return `0x${value.toString(16).toUpperCase().padStart(4, '0')}`;
}

export function formatVidPid(vendorId?: number, productId?: number): string {
  return `${formatHexId(vendorId)} : ${formatHexId(productId)}`;
}

export function formatEventTime(timestamp: number): string {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return '—';
  const date = new Date(timestamp);
  return date.toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatRelativeTime(timestamp: number, nowMs: number = Date.now()): string {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return 'Never';
  const deltaSec = Math.max(0, Math.floor((nowMs - timestamp) / 1000));
  if (deltaSec < 5) return 'Just now';
  if (deltaSec < 60) return `${deltaSec}s ago`;
  const deltaMin = Math.floor(deltaSec / 60);
  if (deltaMin < 60) return `${deltaMin}m ago`;
  const deltaHr = Math.floor(deltaMin / 60);
  return `${deltaHr}h ago`;
}

export function parseEnvironmentInfo(
  userAgent: string,
  platform: string = '',
  secureContext: boolean = true,
  isEmbeddedIframe: boolean = false,
): EnvironmentInfo {
  const ua = userAgent || '';
  let browserName = 'Unknown Browser';
  if (/Edg\//i.test(ua)) {
    const match = ua.match(/Edg\/([\d.]+)/i);
    browserName = `Microsoft Edge ${match?.[1]?.split('.')[0] ?? ''}`.trim();
  } else if (/OPR\//i.test(ua)) {
    const match = ua.match(/OPR\/([\d.]+)/i);
    browserName = `Opera ${match?.[1]?.split('.')[0] ?? ''}`.trim();
  } else if (/Chrome\//i.test(ua) && !/Chromium\//i.test(ua)) {
    const match = ua.match(/Chrome\/([\d.]+)/i);
    browserName = `Google Chrome ${match?.[1]?.split('.')[0] ?? ''}`.trim();
  } else if (/Firefox\//i.test(ua)) {
    const match = ua.match(/Firefox\/([\d.]+)/i);
    browserName = `Firefox ${match?.[1]?.split('.')[0] ?? ''}`.trim();
  } else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) {
    const match = ua.match(/Version\/([\d.]+)/i);
    browserName = `Safari ${match?.[1]?.split('.')[0] ?? ''}`.trim();
  }

  let osName = platform || 'Unknown OS';
  if (/Windows NT 10\.0/i.test(ua)) osName = 'Windows 10/11';
  else if (/Windows/i.test(ua)) osName = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) osName = 'macOS';
  else if (/CrOS/i.test(ua)) osName = 'ChromeOS';
  else if (/Android/i.test(ua)) osName = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) osName = 'iOS / iPadOS';
  else if (/Linux/i.test(ua)) osName = 'Linux';

  return {
    browserName,
    osName,
    userAgent: ua,
    secureContext,
    isEmbeddedIframe,
  };
}

export function buildPlainEnglishApiExplanation(
  api: TransportType,
  error: unknown,
): { title: string; detail: string; kind: 'cancelled' | 'blocked' | 'unsupported' | 'busy' } {
  const apiLabel =
    api === 'usb'
      ? 'WebUSB'
      : api === 'serial'
        ? 'WebSerial'
        : api === 'bluetooth'
          ? 'Web Bluetooth'
          : 'WebHID';
  const errName = error instanceof Error ? error.name : typeof error === 'object' && error !== null && 'name' in error ? String((error as { name: unknown }).name) : '';
  const errMsg = error instanceof Error ? error.message : String(error ?? '');

  if (errName === 'NotFoundError' || /no device selected|no port selected/i.test(errMsg)) {
    return {
      kind: 'cancelled',
      title: `No ${apiLabel} device selected`,
      detail: `The browser picker closed before a device was chosen. If your hardware did not appear in the list, check that your cable carries data lines (not charge-only) and that the device is powered on.`,
    };
  }

  if (errName === 'SecurityError' || /permissions policy|disallowed|cross-origin|blocked/i.test(errMsg)) {
    return {
      kind: 'blocked',
      title: `${apiLabel} access was blocked by browser policy`,
      detail: `This browser window or embedded preview restricts direct hardware access for security. Open PortDoctor in a dedicated top-level HTTPS tab in Chrome or Edge to grant hardware permissions.`,
    };
  }

  if (errName === 'NotAllowedError' || /denied|permission/i.test(errMsg)) {
    return {
      kind: 'blocked',
      title: `${apiLabel} permission was denied`,
      detail: `Your browser blocked access to this port. Click the site settings icon in the address bar, reset ${apiLabel} permissions, and try scanning again.`,
    };
  }

  if (errName === 'InvalidStateError' || errName === 'NetworkError' || /in use|busy|failed to open/i.test(errMsg)) {
    return {
      kind: 'busy',
      title: `${apiLabel} port is busy or lost connection`,
      detail: `Another app (such as Arduino IDE, PuTTY, or a vendor utility) may be holding the port open, or the cable briefly disconnected.`,
    };
  }

  if (/not supported|unavailable/i.test(errMsg) || errName === 'TypeError') {
    return {
      kind: 'unsupported',
      title: `${apiLabel} is not available in this browser`,
      detail: `Safari, Firefox, and some mobile browsers do not expose ${apiLabel}. Switch to desktop Chrome, Edge, or Arc—or turn on Demo Mode above to explore simulated diagnostics.`,
    };
  }

  return {
    kind: 'blocked',
    title: `Could not access ${apiLabel}`,
    detail: errMsg ? `Browser reported: ${errMsg}` : `Ensure you are using HTTPS in a Chromium-based browser and try scanning again.`,
  };
}

export function buildFixChecklist(issueCode: IssueCode, transport: TransportType): FixStep[] {
  const driverStep: FixStep =
    transport === 'serial'
      ? {
          id: 'os-driver',
          title: 'Verify OS serial driver (CH340 / CP210x / FTDI)',
          detail: 'Check Device Manager (Windows) or System Information → USB (macOS) to confirm a COM/tty port appears without a yellow warning icon.',
        }
      : transport === 'hid'
        ? {
            id: 'os-driver',
            title: 'Close vendor configurator apps',
            detail: 'HID utilities can claim exclusive access. Quit background software like keyboard remappers or scanner suites before reconnecting.',
          }
        : transport === 'bluetooth'
          ? {
              id: 'os-driver',
              title: 'Verify Bluetooth radio & pairing range',
              detail: 'Keep the BLE peripheral within 2–3 meters, ensure OS Bluetooth is enabled, and close competing mobile apps holding the GATT link.',
            }
          : {
              id: 'os-driver',
              title: 'Check OS USB interface driver',
              detail: 'On Windows, verify WinUSB is bound via Device Manager if the device is not claimed by a conflicting vendor driver.',
            };

  if (issueCode === 'charge_only_cable') {
    return [
      {
        id: 'swap-data-cable',
        title: 'Swap to a known data-capable USB cable',
        detail: 'Many bundled USB-C charging cables omit the D+/D- data pins entirely, causing devices to power up without ever enumerating.',
      },
      {
        id: 'direct-port',
        title: 'Plug directly into a laptop port',
        detail: 'Bypass docks, monitor hubs, and magnetic breakaway adapters while confirming basic enumeration.',
      },
      {
        id: 'check-orientation',
        title: 'Flip the USB-C connector or try an alternate port',
        detail: 'Debris or worn pins on one side of a USB-C port can drop data negotiation while still supplying 5V power.',
      },
      driverStep,
    ];
  }

  if (issueCode === 'power_brownout') {
    return [
      {
        id: 'direct-port',
        title: 'Bypass unpowered USB hubs',
        detail: 'Move the hardware directly to a laptop port or an externally powered USB hub capable of steady 5V current.',
      },
      {
        id: 'disable-suspend',
        title: 'Disable USB selective suspend',
        detail: 'On Windows Power Options (or macOS energy settings), turn off USB port power-saving so the host stops throttling current.',
      },
      {
        id: 'swap-cable',
        title: 'Use a shorter, thicker data cable',
        detail: 'Long thin cables cause voltage drop under load, triggering sudden brownout resets on logic analyzers and SDRs.',
      },
      driverStep,
    ];
  }

  if (issueCode === 'flaky_cable') {
    return [
      {
        id: 'direct-port',
        title: 'Connect directly to a different laptop port',
        detail: 'Testing a second physical port immediately isolates whether the laptop receptacle or the hub is loose.',
      },
      {
        id: 'swap-cable',
        title: 'Replace the cable and test strain relief',
        detail: 'Gently wiggle near the connector collar; if disconnect counts climb immediately, the internal wire braid is fatigued.',
      },
      {
        id: 'disable-suspend',
        title: 'Disable USB selective suspend & hub sleep',
        detail: 'Prevent the operating system from cycling idle serial bridges (especially CH340/FTDI adapters) every few seconds.',
      },
      driverStep,
    ];
  }

  if (issueCode === 'driver_or_permission' || issueCode === 'browser_unsupported') {
    return [
      driverStep,
      {
        id: 'browser-permission',
        title: 'Reset browser hardware permissions',
        detail: 'Click the address-bar permissions icon and confirm Chrome/Edge is allowed to access USB/Serial/HID devices in a top-level HTTPS tab.',
      },
      {
        id: 'direct-port',
        title: 'Unplug and replug directly into the laptop',
        detail: 'Force a fresh enumeration after closing any conflicting desktop serial monitors or vendor software.',
      },
      {
        id: 'swap-cable',
        title: 'Confirm cable supports full data transfer',
        detail: 'If the OS still ignores the plug-in event, test with a verified data cable.',
      },
    ];
  }

  if (issueCode === 'disconnected_idle') {
    return [
      {
        id: 'direct-port',
        title: 'Reconnect directly to a laptop port',
        detail: 'Plug the device straight into the host computer and confirm indicator LEDs turn on.',
      },
      {
        id: 'swap-cable',
        title: 'Test with a verified data cable',
        detail: 'Replace the cable if the device fails to appear in the browser device picker after reconnecting.',
      },
      {
        id: 'disable-suspend',
        title: 'Disable USB selective suspend',
        detail: 'If the device drops while idle, prevent the OS from putting the root hub to sleep.',
      },
      driverStep,
    ];
  }

  return [
    {
      id: 'healthy-baseline',
      title: 'Connection is stable — keep this baseline',
      detail: 'If you need to troubleshoot later, avoid moving this device through unpowered hubs.',
    },
    {
      id: 'disable-suspend',
      title: 'Optional: disable USB selective suspend for long runs',
      detail: 'Helpful for overnight logging or continuous serial capture sessions.',
    },
    driverStep,
  ];
}

export function classifyDeviceHealth(
  device: DeviceRecord,
  events: HardwareEvent[],
  nowMs: number = Date.now(),
): DeviceDiagnosis {
  const deviceEvents = events.filter((event) => event.deviceId === device.id);
  const recentDisconnects = deviceEvents.filter(
    (event) => event.type === 'disconnect' && nowMs - event.timestamp <= FLAPPING_WINDOW_MS,
  ).length;
  const isFlapping = recentDisconnects >= FLAPPING_THRESHOLD || device.disconnectCount >= 3;

  const apiAccessOk = device.apiPermissionState === 'granted';
  const apiAccessLabel =
    device.apiPermissionState === 'granted'
      ? 'Authorized in browser'
      : device.apiPermissionState === 'unsupported'
        ? 'Unavailable in this browser'
        : device.apiPermissionState === 'denied'
          ? 'Permission denied'
          : 'Awaiting authorization';

  let issueCode: IssueCode = 'healthy';
  let status: DeviceHealthStatus = device.connected ? 'connected' : 'disconnected';
  let headline = 'Link healthy and stable';
  let summary = `No recent disconnects or bus anomalies detected on ${device.productName}.`;
  let likelyCause = 'Nominal data enumeration and stable host power delivery.';

  if (device.apiPermissionState === 'unsupported') {
    issueCode = 'browser_unsupported';
    status = 'warning';
    headline = 'Browser API unavailable';
    summary = `This browser does not support ${device.transport.toUpperCase()} diagnostics directly.`;
    likelyCause = 'Missing WebUSB/WebSerial/WebHID implementation in the current browser engine.';
  } else if (device.simulatedFault === 'charge_only_cable') {
    issueCode = 'charge_only_cable';
    status = 'disconnected';
    headline = 'No data lines detected — likely charge-only cable';
    summary = 'Power negotiation is visible, but USB data enumeration never completed (VID/PID missing or stalled).';
    likelyCause = 'Charge-only USB-C cable missing D+/D- data pins, or damaged connector pinout.';
  } else if (device.simulatedFault === 'power_brownout' && (!device.connected || device.disconnectCount >= 1)) {
    issueCode = 'power_brownout';
    status = device.connected ? 'warning' : 'disconnected';
    headline = 'Possible USB hub power brownout';
    summary = `Device dropped ${device.disconnectCount} time${device.disconnectCount === 1 ? '' : 's'} immediately after active load started.`;
    likelyCause = 'Unpowered USB hub current limit reached or voltage drop across a long/thin cable.';
  } else if (device.simulatedFault === 'driver_or_permission' || device.apiPermissionState === 'denied') {
    issueCode = 'driver_or_permission';
    status = 'warning';
    headline = 'OS driver or browser permission conflict';
    summary = 'Hardware was detected, but the browser could not establish a clean read/write handle.';
    likelyCause = 'Another desktop tool is holding the port open, or browser permissions were denied.';
  } else if (isFlapping) {
    issueCode = 'flaky_cable';
    status = device.connected ? 'warning' : 'disconnected';
    headline = 'Device flapping — unstable physical link';
    summary = `Detected ${device.disconnectCount} disconnects (${recentDisconnects} in the last 2 minutes).`;
    likelyCause = 'Loose laptop port, worn cable strain relief, or flaky USB-to-serial adapter.';
  } else if (!device.connected) {
    issueCode = 'disconnected_idle';
    status = 'disconnected';
    headline = 'Device currently disconnected';
    summary = 'This previously authorized device is not currently attached to the host.';
    likelyCause = 'Unplugged cable, host sleep event, or powered-off peripheral.';
  } else if (device.disconnectCount >= 1) {
    issueCode = 'flaky_cable';
    status = 'warning';
    headline = 'Intermittent disconnect recorded';
    summary = `Device is back online, but recorded ${device.disconnectCount} disconnect event${device.disconnectCount === 1 ? '' : 's'} this session.`;
    likelyCause = 'Occasional loose contact or OS selective suspend resetting the interface.';
  }

  return {
    status,
    issueCode,
    headline,
    summary,
    likelyCause,
    apiAccessLabel,
    apiAccessOk,
    isFlapping,
    recentDisconnects,
    checklist: buildFixChecklist(issueCode, device.transport),
  };
}

export function filterDevices(
  devices: DeviceRecord[],
  filterType: 'all' | TransportType | 'issues',
  searchQuery: string,
  events: HardwareEvent[] = [],
  nowMs: number = Date.now(),
): DeviceRecord[] {
  const query = searchQuery.trim().toLowerCase();

  return devices.filter((device) => {
    const diagnosis = classifyDeviceHealth(device, events, nowMs);

    if (filterType === 'issues' && diagnosis.status === 'connected') {
      return false;
    }
    if (
      filterType !== 'all' &&
      filterType !== 'issues' &&
      device.transport !== filterType
    ) {
      return false;
    }

    if (!query) return true;

    const vidPid = formatVidPid(device.vendorId, device.productId).toLowerCase();
    return (
      device.name.toLowerCase().includes(query) ||
      device.manufacturer.toLowerCase().includes(query) ||
      device.productName.toLowerCase().includes(query) ||
      vidPid.includes(query) ||
      device.transport.toLowerCase().includes(query)
    );
  });
}

export function buildDiagnosticReport(params: {
  mode: 'live' | 'demo';
  environment: EnvironmentInfo;
  apiSupport: ApiSupportEntry[];
  devices: DeviceRecord[];
  events: HardwareEvent[];
  nowMs?: number;
}): DiagnosticReport {
  const nowMs = params.nowMs ?? Date.now();
  const diagnosed = params.devices.map((device) => ({
    device,
    diagnosis: classifyDeviceHealth(device, params.events, nowMs),
  }));

  const connectedCount = diagnosed.filter((d) => d.diagnosis.status === 'connected').length;
  const warningCount = diagnosed.filter((d) => d.diagnosis.status === 'warning').length;
  const disconnectedCount = diagnosed.filter((d) => d.diagnosis.status === 'disconnected').length;
  const flappingDevices = diagnosed.filter((d) => d.diagnosis.isFlapping).length;
  const totalDisconnectEvents = params.devices.reduce((acc, d) => acc + d.disconnectCount, 0);

  return {
    generatedAt: new Date(nowMs).toISOString(),
    mode: params.mode,
    environment: params.environment,
    apiSupport: params.apiSupport,
    summary: {
      totalDevices: params.devices.length,
      connectedCount,
      warningCount,
      disconnectedCount,
      totalDisconnectEvents,
      flappingDevices,
    },
    devices: diagnosed.map(({ device, diagnosis }) => ({
      name: device.name,
      manufacturer: device.manufacturer,
      productName: device.productName,
      transport: device.transport,
      vidPid: formatVidPid(device.vendorId, device.productId),
      status: diagnosis.status,
      disconnectCount: device.disconnectCount,
      issueCode: diagnosis.issueCode,
      likelyCause: diagnosis.likelyCause,
      lastEventAt: new Date(device.lastEventAt).toISOString(),
      simulated: device.isSimulated,
    })),
    recentEvents: params.events.slice(0, 50).map((event) => ({
      timestamp: new Date(event.timestamp).toISOString(),
      type: event.type,
      transport: event.transport,
      deviceName: event.deviceName,
      message: event.message,
      simulated: event.isSimulated,
    })),
  };
}

export function formatDebugReportText(report: DiagnosticReport): string {
  const lines: string[] = [
    'PortDoctor Diagnostic Report',
    `Generated: ${report.generatedAt}`,
    `Mode: ${report.mode === 'demo' ? 'Demo / Simulated Hardware' : 'Live Browser Hardware APIs'}`,
    `Environment: ${report.environment.browserName} on ${report.environment.osName} (${report.environment.secureContext ? 'HTTPS secure context' : 'Insecure context'})`,
    '',
    'Browser API Support:',
    ...report.apiSupport.map(
      (entry) => `- ${entry.label}: ${entry.available ? 'Available' : 'Unavailable'} — ${entry.reason}`,
    ),
    '',
    `Summary: ${report.summary.totalDevices} devices (${report.summary.connectedCount} healthy, ${report.summary.warningCount} warning, ${report.summary.disconnectedCount} disconnected) · ${report.summary.totalDisconnectEvents} total disconnects`,
    '',
    'Devices:',
  ];

  if (report.devices.length === 0) {
    lines.push('- None authorized yet.');
  } else {
    for (const dev of report.devices) {
      const dropWord = dev.disconnectCount === 1 ? 'disconnect' : 'disconnects';
      lines.push(
        `- ${dev.name} [${dev.transport.toUpperCase()}] (${dev.vidPid}) · ${dev.status.toUpperCase()} · ${dev.disconnectCount} ${dropWord} — ${dev.likelyCause}`,
      );
    }
  }

  lines.push('', 'Recent Events:');
  if (report.recentEvents.length === 0) {
    lines.push('- No events recorded.');
  } else {
    for (const evt of report.recentEvents.slice(0, 12)) {
      lines.push(`- [${evt.timestamp}] ${evt.type.toUpperCase()} · ${evt.deviceName}: ${evt.message}`);
    }
  }

  return lines.join('\n');
}

export function analyzeFlapping(
  devices: DeviceRecord[],
  events: HardwareEvent[],
  nowMs: number = Date.now(),
): FlappingAlert[] {
  const cutoff = nowMs - FLAPPING_WINDOW_60S_MS;
  const countsByDevice = new Map<string, number>();

  for (const event of events) {
    if (event.type !== 'disconnect' || !event.deviceId) continue;
    if (event.timestamp >= cutoff && event.timestamp <= nowMs + 5_000) {
      countsByDevice.set(event.deviceId, (countsByDevice.get(event.deviceId) ?? 0) + 1);
    }
  }

  const alerts: FlappingAlert[] = [];

  for (const device of devices) {
    const disconnectsIn60s = countsByDevice.get(device.id) ?? 0;
    if (disconnectsIn60s >= 2) {
      alerts.push({
        deviceId: device.id,
        deviceName: device.name,
        vidPid: formatVidPid(device.vendorId, device.productId),
        disconnectsIn60s,
        totalDisconnects: device.disconnectCount,
        connected: device.connected,
        severity: disconnectsIn60s >= 3 || !device.connected ? 'rose' : 'amber',
        disconnectsPerMinute: disconnectsIn60s,
      });
    }
  }

  return alerts.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === 'rose' ? -1 : 1;
    return b.disconnectsIn60s - a.disconnectsIn60s;
  });
}

export function formatCompactSummary(params: {
  device: DeviceRecord;
  diagnosis: DeviceDiagnosis;
  chipset?: UsbChipsetLookup | null;
  disconnectsIn60s?: number;
}): string {
  const { device, diagnosis, chipset, disconnectsIn60s = 0 } = params;
  const statusLabel =
    diagnosis.status === 'connected'
      ? 'Connected'
      : diagnosis.status === 'warning'
        ? 'Warning'
        : 'Disconnected';
  const topFix = diagnosis.checklist[0]?.title ?? 'Check cable and direct laptop port';
  const identitySuffix = chipset ? ` (${chipset.chipsetName})` : ` (${device.manufacturer})`;
  const windowNote = disconnectsIn60s > 0 ? ` (${disconnectsIn60s} in last 60s)` : '';

  return [
    `**Device:** ${device.name}${identitySuffix}`,
    `**VID:PID:** \`${formatVidPid(device.vendorId, device.productId)}\` · ${device.transport.toUpperCase()}`,
    `**Status:** ${statusLabel} — ${diagnosis.headline}`,
    `**Disconnects:** ${device.disconnectCount} total${windowNote}`,
    `**Top Fix:** ${topFix}`,
  ].join('\n');
}

