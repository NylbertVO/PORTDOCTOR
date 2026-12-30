import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeFlapping,
  buildDiagnosticReport,
  buildPlainEnglishApiExplanation,
  classifyDeviceHealth,
  filterDevices,
  formatCompactSummary,
  formatDebugReportText,
  formatHexId,
  formatRelativeTime,
  formatVidPid,
  parseEnvironmentInfo,
} from './diagnostics';
import { getOsQuickFixCommands, lookupUsbChipset } from '../data/usbVendors';
import { createDemoSnapshot } from './demoData';
import type { DeviceRecord, HardwareEvent } from '../types/hardware';

test('formatHexId and formatVidPid format hex IDs accurately with zero padding', () => {
  assert.equal(formatHexId(0x1a86), '0x1A86');
  assert.equal(formatHexId(0x001f), '0x001F');
  assert.equal(formatHexId(undefined), '0x----');
  assert.equal(formatVidPid(0x1a86, 0x7523), '0x1A86 : 0x7523');
  assert.equal(formatVidPid(undefined, undefined), '0x---- : 0x----');
});

test('parseEnvironmentInfo detects browsers and operating systems from UA strings', () => {
  const chromeMac = parseEnvironmentInfo(
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
    'MacIntel',
    true,
    false,
  );
  assert.equal(chromeMac.browserName, 'Google Chrome 131');
  assert.equal(chromeMac.osName, 'macOS');
  assert.equal(chromeMac.secureContext, true);

  const safari = parseEnvironmentInfo(
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) Version/17.5 Safari/605.1.15',
    'MacIntel',
    true,
    false,
  );
  assert.equal(safari.browserName, 'Safari 17');

  const edgeWin = parseEnvironmentInfo(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
    'Win32',
    true,
    false,
  );
  assert.equal(edgeWin.browserName, 'Microsoft Edge 131');
  assert.equal(edgeWin.osName, 'Windows 10/11');
});

test('buildPlainEnglishApiExplanation maps browser errors to clear guidance', () => {
  const cancelled = buildPlainEnglishApiExplanation('usb', Object.assign(new Error('No device selected.'), { name: 'NotFoundError' }));
  assert.equal(cancelled.kind, 'cancelled');
  assert.match(cancelled.detail, /charge-only/i);

  const policyBlocked = buildPlainEnglishApiExplanation('serial', Object.assign(new Error('Access denied by permissions policy'), { name: 'SecurityError' }));
  assert.equal(policyBlocked.kind, 'blocked');
  assert.match(policyBlocked.title, /WebSerial/i);

  const unsupported = buildPlainEnglishApiExplanation('hid', new TypeError('WebHID is not supported'));
  assert.equal(unsupported.kind, 'unsupported');
  assert.match(unsupported.detail, /Demo Mode/i);
});

test('classifyDeviceHealth detects healthy, flapping, charge-only, and brownout scenarios', () => {
  const now = 1_700_000_000_000;
  const { devices, events } = createDemoSnapshot('all_demo', now);

  const hid = devices.find((d) => d.id === 'sim-hid-scanner')!;
  const hidDiag = classifyDeviceHealth(hid, events, now);
  assert.equal(hidDiag.status, 'connected');
  assert.equal(hidDiag.issueCode, 'healthy');
  assert.equal(hidDiag.isFlapping, false);

  const serial = devices.find((d) => d.id === 'sim-serial-ch340')!;
  const serialDiag = classifyDeviceHealth(serial, events, now);
  assert.equal(serialDiag.status, 'warning');
  assert.equal(serialDiag.issueCode, 'flaky_cable');
  assert.equal(serialDiag.isFlapping, true);
  assert.ok(serialDiag.checklist.length >= 3);

  const chargeOnly = devices.find((d) => d.id === 'sim-usb-chargeonly')!;
  const chargeDiag = classifyDeviceHealth(chargeOnly, events, now);
  assert.equal(chargeDiag.status, 'disconnected');
  assert.equal(chargeDiag.issueCode, 'charge_only_cable');
  assert.match(chargeDiag.headline, /charge-only/i);

  const brownout = devices.find((d) => d.id === 'sim-usb-logic')!;
  const brownoutDiag = classifyDeviceHealth(brownout, events, now);
  assert.equal(brownoutDiag.status, 'disconnected');
  assert.equal(brownoutDiag.issueCode, 'power_brownout');
  assert.match(brownoutDiag.headline, /brownout/i);
});

test('classifyDeviceHealth detects real flapping from recent disconnect events without simulated faults', () => {
  const now = 1_700_000_000_000;
  const realDevice: DeviceRecord = {
    id: 'real-usb-1',
    name: 'FTDI Adapter',
    manufacturer: 'FTDI',
    productName: 'FT232R USB UART',
    vendorId: 0x0403,
    productId: 0x6001,
    transport: 'serial',
    status: 'connected',
    connected: true,
    disconnectCount: 2,
    lastEventAt: now - 5_000,
    lastEventType: 'connect',
    isSimulated: false,
    apiPermissionState: 'granted',
  };
  const recentEvents: HardwareEvent[] = [
    { id: 'e1', deviceId: 'real-usb-1', deviceName: 'FTDI Adapter', transport: 'serial', type: 'disconnect', message: 'Dropped', timestamp: now - 20_000, isSimulated: false },
    { id: 'e2', deviceId: 'real-usb-1', deviceName: 'FTDI Adapter', transport: 'serial', type: 'disconnect', message: 'Dropped', timestamp: now - 50_000, isSimulated: false },
  ];
  const diag = classifyDeviceHealth(realDevice, recentEvents, now);
  assert.equal(diag.isFlapping, true);
  assert.equal(diag.status, 'warning');
  assert.equal(diag.issueCode, 'flaky_cable');
  assert.equal(diag.recentDisconnects, 2);
});

test('filterDevices filters by transport type, issues only, and VID/PID query', () => {
  const now = 1_700_000_000_000;
  const { devices, events } = createDemoSnapshot('all_demo', now);

  assert.equal(filterDevices(devices, 'all', '', events, now).length, 4);
  assert.equal(filterDevices(devices, 'serial', '', events, now).length, 1);
  assert.equal(filterDevices(devices, 'issues', '', events, now).length, 3);
  assert.equal(filterDevices(devices, 'all', '1a86', events, now).length, 1);
  assert.equal(filterDevices(devices, 'all', 'honeywell', events, now).length, 1);
  assert.equal(filterDevices(devices, 'usb', 'saleae', events, now).length, 1);
});

test('buildDiagnosticReport and formatDebugReportText include key telemetry and support fields', () => {
  const now = 1_700_000_000_000;
  const { devices, events } = createDemoSnapshot('flaky_serial', now);
  const report = buildDiagnosticReport({
    mode: 'demo',
    environment: parseEnvironmentInfo('Mozilla/5.0 Chrome/131.0.0.0', 'MacIntel', true, false),
    apiSupport: [
      { api: 'usb', label: 'WebUSB', available: true, reason: 'Supported' },
      { api: 'serial', label: 'WebSerial', available: true, reason: 'Supported' },
      { api: 'hid', label: 'WebHID', available: false, reason: 'Unavailable' },
    ],
    devices,
    events,
    nowMs: now,
  });

  assert.equal(report.summary.totalDevices, 2);
  assert.equal(report.summary.totalDisconnectEvents, 4);
  assert.equal(report.summary.flappingDevices, 1);

  const text = formatDebugReportText(report);
  assert.match(text, /PortDoctor Diagnostic Report/);
  assert.match(text, /0x1A86 : 0x7523/);
  assert.match(text, /WebHID: Unavailable/);
  assert.match(text, /4 disconnects/);

  const singleDropReport = buildDiagnosticReport({
    mode: 'demo',
    environment: parseEnvironmentInfo('Mozilla/5.0 Chrome/131.0.0.0', 'MacIntel', true, false),
    apiSupport: [],
    devices: createDemoSnapshot('charge_only', now).devices,
    events,
    nowMs: now,
  });
  assert.match(formatDebugReportText(singleDropReport), /1 disconnect —/);
});

test('formatRelativeTime formats timestamps smoothly', () => {
  const now = 1_700_000_000_000;
  assert.equal(formatRelativeTime(now - 2_000, now), 'Just now');
  assert.equal(formatRelativeTime(now - 18_000, now), '18s ago');
  assert.equal(formatRelativeTime(now - 180_000, now), '3m ago');
  assert.equal(formatRelativeTime(now - 7_200_000, now), '2h ago');
});

test('lookupUsbChipset resolves exact chipsets, vendor fallbacks, and driver quirks', () => {
  const ch340 = lookupUsbChipset(0x1a86, 0x7523);
  assert.ok(ch340);
  assert.equal(ch340.matchKind, 'exact');
  assert.match(ch340.chipsetName, /CH340/i);
  assert.match(ch340.driverQuirk, /Windows Update/i);
  assert.match(ch340.referenceUrl, /1A86\/device\/7523/);

  const cp210x = lookupUsbChipset(0x10c4, 0xea60);
  assert.ok(cp210x);
  assert.match(cp210x.chipsetName, /CP210/i);

  const ftdi = lookupUsbChipset(0x0403, 0x6001);
  assert.ok(ftdi);
  assert.match(ftdi.chipsetName, /FT232R/i);

  const pico = lookupUsbChipset(0x2e8a, 0x9999);
  assert.ok(pico);
  assert.equal(pico.matchKind, 'vendor');
  assert.equal(pico.vendorName, 'Raspberry Pi');

  assert.ok(lookupUsbChipset(0x2341, 0x0043)); // Arduino
  assert.ok(lookupUsbChipset(0x0483, 0x3748)); // STMicroelectronics
  assert.ok(lookupUsbChipset(0x18d1, 0x4ee7)); // Google/Android
  assert.ok(lookupUsbChipset(0x05ac, 0x12a8)); // Apple
  assert.ok(lookupUsbChipset(0x04e8, 0x6860)); // Samsung
  assert.equal(lookupUsbChipset(undefined, undefined), null);
  assert.equal(lookupUsbChipset(0xffff, 0xffff), null);
});

test('getOsQuickFixCommands generates Windows, macOS, and Linux snippets with VID/PID hints', () => {
  const cmds = getOsQuickFixCommands({
    vendorId: 0x1a86,
    productId: 0x7523,
    transport: 'serial',
  });
  assert.ok(cmds.windows.some((c) => /powercfg/i.test(c.command)));
  assert.ok(cmds.windows.some((c) => /VID_1A86/i.test(c.command)));
  assert.ok(cmds.macos.some((c) => /cu\.\*/i.test(c.command)));
  assert.ok(cmds.linux.some((c) => /dialout/i.test(c.command)));
  assert.ok(cmds.linux.some((c) => /1a86:7523/i.test(c.command)));
});

test('analyzeFlapping detects devices with >= 2 disconnects inside 60 seconds and ignores stale drops', () => {
  const now = 1_700_000_000_000;
  const { devices, events } = createDemoSnapshot('all_demo', now);
  const alerts = analyzeFlapping(devices, events, now);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].deviceId, 'sim-serial-ch340');
  assert.equal(alerts[0].disconnectsIn60s, 2);
  assert.equal(alerts[0].severity, 'amber');

  // If all disconnects happened > 60s ago, no flapping alert triggers
  const staleEvents = events.map((e) => ({ ...e, timestamp: now - 90_000 }));
  assert.equal(analyzeFlapping(devices, staleEvents, now).length, 0);

  // 3+ disconnects in 60s escalates to rose severity
  const burstEvents: HardwareEvent[] = [
    ...events,
    {
      id: 'burst-extra',
      deviceId: 'sim-serial-ch340',
      deviceName: 'CH340 USB-to-Serial Bridge',
      transport: 'serial',
      type: 'disconnect',
      message: 'Drop 3',
      timestamp: now - 5_000,
      isSimulated: true,
    },
  ];
  const severeAlerts = analyzeFlapping(devices, burstEvents, now);
  assert.equal(severeAlerts[0].severity, 'rose');
  assert.equal(severeAlerts[0].disconnectsIn60s, 3);
});

test('formatCompactSummary outputs a crisp 5-line markdown snippet', () => {
  const now = 1_700_000_000_000;
  const { devices, events } = createDemoSnapshot('flaky_serial', now);
  const serial = devices[0];
  const diagnosis = classifyDeviceHealth(serial, events, now);
  const chipset = lookupUsbChipset(serial.vendorId, serial.productId);
  const summary = formatCompactSummary({
    device: serial,
    diagnosis,
    chipset,
    disconnectsIn60s: 2,
  });

  const lines = summary.split('\n');
  assert.equal(lines.length, 5);
  assert.match(lines[0], /\*\*Device:\*\* CH340/);
  assert.match(lines[1], /`0x1A86 : 0x7523`/);
  assert.match(lines[2], /\*\*Status:\*\*/);
  assert.match(lines[3], /2 in last 60s/);
  assert.match(lines[4], /\*\*Top Fix:\*\*/);
});

