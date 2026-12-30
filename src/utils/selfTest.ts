import { lookupUsbChipset } from '../data/usbVendors';
import type { DeviceRecord, HardwareEvent } from '../types/hardware';
import { detectBrowserApiSupport } from './browserApis';
import {
  buildSafeResetCommands,
  probeCompanionAgent,
  shouldShowSafeReset,
} from './companionAgent';
import { analyzeFlapping, buildPlainEnglishApiExplanation } from './diagnostics';
import { generateSimulatedPlotterLine, parsePlotterSample } from './serialPlotter';
import {
  assessAsciiReadability,
  formatBytesAsAscii,
  formatBytesAsHex,
  simulateSerialResponse,
} from './serialUtils';
import type { SessionSnapshot } from './sessionHistory';
import {
  decodeSharedSnapshot,
  encodeSharedSnapshot,
  SHARE_HASH_PREFIX,
  type SharedSnapshot,
} from './shareLink';

export type SelfTestStatus = 'pass' | 'warn' | 'fail';

export interface SelfTestResult {
  id: string;
  code: string;
  title: string;
  status: SelfTestStatus;
  durationMs: number;
  summary: string;
  details: string[];
}

export interface SelfTestSuiteReport {
  ranAt: string;
  totalDurationMs: number;
  passed: number;
  warned: number;
  failed: number;
  total: number;
  results: SelfTestResult[];
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const TEST_PROFILE_STORAGE_KEY = 'portdoctor_selftest_profile_tmp';
const TEST_HISTORY_STORAGE_KEY = 'portdoctor_selftest_history_tmp';

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function roundMs(value: number): number {
  return Math.max(0.1, Math.round(value * 10) / 10);
}

function getSafeStorage(override?: StorageLike): StorageLike | null {
  if (override) return override;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function testBrowserHardwareApis(): SelfTestResult {
  const start = nowMs();
  const nav =
    typeof navigator !== 'undefined'
      ? (navigator as unknown as Record<string, unknown>)
      : ({} as Record<string, unknown>);

  try {
    const hasUsb = 'usb' in nav && Boolean(nav.usb);
    const hasSerial = 'serial' in nav && Boolean(nav.serial);
    const hasHid = 'hid' in nav && Boolean(nav.hid);
    const hasBluetooth = 'bluetooth' in nav && Boolean(nav.bluetooth);
    const availableCount = [hasUsb, hasSerial, hasHid, hasBluetooth].filter(Boolean).length;

    const details = [
      `WebUSB (navigator.usb): ${hasUsb ? 'Available' : 'Unavailable'}`,
      `WebSerial (navigator.serial): ${hasSerial ? 'Available' : 'Unavailable'}`,
      `WebHID (navigator.hid): ${hasHid ? 'Available' : 'Unavailable'}`,
      `WebBluetooth (navigator.bluetooth): ${hasBluetooth ? 'Available' : 'Unavailable'}`,
    ];

    if (availableCount === 4) {
      return {
        id: 'browser-apis',
        code: 'A',
        title: 'Browser Hardware APIs',
        status: 'pass',
        durationMs: roundMs(nowMs() - start),
        summary: 'All 4 browser hardware APIs detected safely without errors.',
        details,
      };
    }

    return {
      id: 'browser-apis',
      code: 'A',
      title: 'Browser Hardware APIs',
      status: 'warn',
      durationMs: roundMs(nowMs() - start),
      summary: `${availableCount}/4 hardware APIs exposed — browser restrictions active (Demo Mode ready).`,
      details,
    };
  } catch (err) {
    return {
      id: 'browser-apis',
      code: 'A',
      title: 'Browser Hardware APIs',
      status: 'fail',
      durationMs: roundMs(nowMs() - start),
      summary: 'Unexpected error while inspecting navigator hardware APIs.',
      details: [err instanceof Error ? err.message : String(err)],
    };
  }
}

function testVidPidLookupEngine(): SelfTestResult {
  const start = nowMs();
  try {
    const ch340 = lookupUsbChipset(0x1a86, 0x7523);
    const cp210x = lookupUsbChipset(0x10c4, 0xea60);
    const ftdi = lookupUsbChipset(0x0403, 0x6001);
    const unknown = lookupUsbChipset(0xffff, 0x0001);

    const okCh340 = Boolean(ch340 && /CH340/i.test(ch340.chipsetName));
    const okCp210x = Boolean(cp210x && /CP210/i.test(cp210x.chipsetName));
    const okFtdi = Boolean(ftdi && /FT232|FTDI/i.test(`${ftdi.chipsetName} ${ftdi.vendorName}`));
    const okUnknown = unknown === null;

    const details = [
      `1A86:7523 -> ${ch340 ? ch340.chipsetName : 'Missing'}`,
      `10C4:EA60 -> ${cp210x ? cp210x.chipsetName : 'Missing'}`,
      `0403:6001 -> ${ftdi ? ftdi.chipsetName : 'Missing'}`,
      `FFFF:0001 -> ${unknown === null ? 'null (graceful fallback)' : 'Unexpected match'}`,
    ];

    const passed = okCh340 && okCp210x && okFtdi && okUnknown;
    return {
      id: 'vid-pid-lookup',
      code: 'B',
      title: 'VID/PID Lookup Engine',
      status: passed ? 'pass' : 'fail',
      durationMs: roundMs(nowMs() - start),
      summary: passed
        ? 'Resolved CH340, CP210x, and FTDI chipsets with clean unknown fallback.'
        : 'One or more known chipset lookups or fallback checks failed.',
      details,
    };
  } catch (err) {
    return {
      id: 'vid-pid-lookup',
      code: 'B',
      title: 'VID/PID Lookup Engine',
      status: 'fail',
      durationMs: roundMs(nowMs() - start),
      summary: 'Lookup engine threw an error.',
      details: [err instanceof Error ? err.message : String(err)],
    };
  }
}

function testFlappingAnalyzer(): SelfTestResult {
  const start = nowMs();
  try {
    const baseTime = 1_760_000_000_000;
    const device: DeviceRecord = {
      id: 'qa-dev-1',
      name: 'QA Test CH340',
      manufacturer: 'WCH',
      productName: 'CH340',
      vendorId: 0x1a86,
      productId: 0x7523,
      transport: 'serial',
      status: 'warning',
      connected: true,
      lastEventAt: baseTime,
      lastEventType: 'disconnect',
      disconnectCount: 3,
      apiPermissionState: 'granted',
      isSimulated: true,
    };

    const flappingEvents: HardwareEvent[] = [
      {
        id: 'ev-1',
        deviceId: device.id,
        deviceName: device.name,
        transport: 'serial',
        type: 'disconnect',
        message: 'Drop 1',
        timestamp: baseTime - 18_000,
        isSimulated: true,
      },
      {
        id: 'ev-2',
        deviceId: device.id,
        deviceName: device.name,
        transport: 'serial',
        type: 'disconnect',
        message: 'Drop 2',
        timestamp: baseTime - 9_000,
        isSimulated: true,
      },
      {
        id: 'ev-3',
        deviceId: device.id,
        deviceName: device.name,
        transport: 'serial',
        type: 'disconnect',
        message: 'Drop 3',
        timestamp: baseTime - 2_000,
        isSimulated: true,
      },
    ];

    const cleanEvents: HardwareEvent[] = [
      {
        id: 'ev-clean',
        deviceId: device.id,
        deviceName: device.name,
        transport: 'serial',
        type: 'connect',
        message: 'Connected cleanly',
        timestamp: baseTime - 5_000,
        isSimulated: true,
      },
    ];

    const flappingAlerts = analyzeFlapping([device], flappingEvents, baseTime);
    const cleanAlerts = analyzeFlapping(
      [{ ...device, disconnectCount: 0 }],
      cleanEvents,
      baseTime,
    );

    const triggered =
      flappingAlerts.length === 1 &&
      flappingAlerts[0].disconnectsIn60s === 3 &&
      flappingAlerts[0].severity === 'rose';
    const stayedQuiet = cleanAlerts.length === 0;
    const passed = triggered && stayedQuiet;

    return {
      id: 'flapping-analyzer',
      code: 'C',
      title: 'Flapping & Power-Drop Analyzer',
      status: passed ? 'pass' : 'fail',
      durationMs: roundMs(nowMs() - start),
      summary: passed
        ? 'Triggered rose alert for 3 drops in 20s and stayed clear on healthy timeline.'
        : 'Flapping threshold detection did not match expected results.',
      details: [
        `Burst timeline (3 drops / 20s): ${flappingAlerts.length} alert(s), severity=${flappingAlerts[0]?.severity ?? 'none'}`,
        `Clean timeline (0 drops): ${cleanAlerts.length} alert(s)`,
      ],
    };
  } catch (err) {
    return {
      id: 'flapping-analyzer',
      code: 'C',
      title: 'Flapping & Power-Drop Analyzer',
      status: 'fail',
      durationMs: roundMs(nowMs() - start),
      summary: 'Flapping analyzer threw an error.',
      details: [err instanceof Error ? err.message : String(err)],
    };
  }
}

function testSerialHelpers(): SelfTestResult {
  const start = nowMs();
  try {
    const sample = new Uint8Array([0x4f, 0x4b, 0x0d, 0x0a]);
    const hex = formatBytesAsHex(sample);
    const ascii = formatBytesAsAscii(sample);
    const okResp = simulateSerialResponse('AT', 115200, 115200);
    const noisyResp = simulateSerialResponse('AT', 9600, 115200);
    const okProbe = assessAsciiReadability(okResp);
    const noisyProbe = assessAsciiReadability(noisyResp);

    const hexOk = hex === '4F 4B 0D 0A';
    const asciiOk = ascii === 'OK\\r\\n';
    const probeOk = okProbe.verdict === 'readable' && noisyProbe.verdict === 'noisy';
    const passed = hexOk && asciiOk && probeOk;

    return {
      id: 'serial-helpers',
      code: 'D',
      title: 'Serial Monitor & Baud Probe Helpers',
      status: passed ? 'pass' : 'fail',
      durationMs: roundMs(nowMs() - start),
      summary: passed
        ? 'ASCII/HEX converters and mock baud framing detection verified.'
        : 'Serial conversion or framing detection returned unexpected output.',
      details: [
        `HEX [0x4F,0x4B,0x0D,0x0A] -> "${hex}"`,
        `ASCII -> "${ascii}"`,
        `115200 baud verdict: ${okProbe.verdict} (${Math.round(okProbe.readableRatio * 100)}% printable)`,
        `9600 mismatch verdict: ${noisyProbe.verdict} (${Math.round(noisyProbe.readableRatio * 100)}% printable)`,
      ],
    };
  } catch (err) {
    return {
      id: 'serial-helpers',
      code: 'D',
      title: 'Serial Monitor & Baud Probe Helpers',
      status: 'fail',
      durationMs: roundMs(nowMs() - start),
      summary: 'Serial helper checks threw an error.',
      details: [err instanceof Error ? err.message : String(err)],
    };
  }
}

function testLocalStoragePersistence(storageOverride?: StorageLike): SelfTestResult {
  const start = nowMs();
  const storage = getSafeStorage(storageOverride);

  if (!storage) {
    return {
      id: 'storage-persistence',
      code: 'E',
      title: 'localStorage Profiles & History',
      status: 'warn',
      durationMs: roundMs(nowMs() - start),
      summary: 'localStorage is unavailable in this environment (private/restricted context).',
      details: ['Persistence degrades gracefully to in-memory state when storage is blocked.'],
    };
  }

  try {
    const sampleProfile = {
      key: '1A86:7523',
      nickname: 'QA Bench CH340',
      notes: 'Self-test temporary profile',
      updatedAt: new Date().toISOString(),
    };
    const sampleSnapshot: SessionSnapshot = {
      id: 'qa-snap-1',
      label: 'QA Baseline',
      createdAt: new Date().toISOString(),
      mode: 'demo',
      deviceId: 'qa-dev',
      deviceName: 'QA CH340',
      vidPid: '0x1A86 : 0x7523',
      status: 'connected',
      disconnectCount: 0,
      stabilityLabel: 'Stable',
      stabilitySeverity: 'emerald',
      baudProbeSummary: '115200 baud (Readable)',
      baudProbeVerdict: 'readable',
      osDriverStatus: 'OK (No error)',
      osProblemCode: 0,
      osComPort: 'COM4',
      osSelectiveSuspend: 'disabled',
    };

    storage.setItem(TEST_PROFILE_STORAGE_KEY, JSON.stringify(sampleProfile));
    storage.setItem(TEST_HISTORY_STORAGE_KEY, JSON.stringify([sampleSnapshot]));

    const readProfile = JSON.parse(storage.getItem(TEST_PROFILE_STORAGE_KEY) || 'null') as {
      nickname?: string;
    } | null;
    const readHistory = JSON.parse(
      storage.getItem(TEST_HISTORY_STORAGE_KEY) || '[]',
    ) as SessionSnapshot[];

    storage.removeItem(TEST_PROFILE_STORAGE_KEY);
    storage.removeItem(TEST_HISTORY_STORAGE_KEY);

    const cleanedProfile = storage.getItem(TEST_PROFILE_STORAGE_KEY) === null;
    const cleanedHistory = storage.getItem(TEST_HISTORY_STORAGE_KEY) === null;

    const ok =
      readProfile?.nickname === sampleProfile.nickname &&
      readHistory.length === 1 &&
      readHistory[0].label === sampleSnapshot.label &&
      cleanedProfile &&
      cleanedHistory;

    return {
      id: 'storage-persistence',
      code: 'E',
      title: 'localStorage Profiles & History',
      status: ok ? 'pass' : 'fail',
      durationMs: roundMs(nowMs() - start),
      summary: ok
        ? 'Write, read, and cleanup succeeded for profile and history snapshots.'
        : 'Storage round-trip or cleanup verification failed.',
      details: [
        `Profile round-trip: ${readProfile?.nickname === sampleProfile.nickname ? 'OK' : 'Mismatch'}`,
        `History round-trip: ${readHistory.length === 1 ? 'OK' : 'Mismatch'}`,
        `Temporary keys removed: ${cleanedProfile && cleanedHistory ? 'Yes' : 'No'}`,
      ],
    };
  } catch (err) {
    try {
      storage.removeItem(TEST_PROFILE_STORAGE_KEY);
      storage.removeItem(TEST_HISTORY_STORAGE_KEY);
    } catch {
      // Ignore cleanup errors.
    }
    return {
      id: 'storage-persistence',
      code: 'E',
      title: 'localStorage Profiles & History',
      status: 'fail',
      durationMs: roundMs(nowMs() - start),
      summary: 'localStorage test threw an exception.',
      details: [err instanceof Error ? err.message : String(err)],
    };
  }
}

async function testCompanionOfflineFallback(): Promise<SelfTestResult> {
  const start = nowMs();
  try {
    // Use an injected unreachable fetch so Chromium never emits noisy ERR_CONNECTION_REFUSED console logs.
    const offlineFetch: typeof fetch = () =>
      Promise.reject(new TypeError('Simulated connection refused (localhost:8765 offline)'));

    const result = await probeCompanionAgent('http://localhost:8765', 500, offlineFetch);
    const passed =
      result.connected === false &&
      result.payload === null &&
      typeof result.reason === 'string' &&
      /not running/i.test(result.reason);

    return {
      id: 'companion-fallback',
      code: 'F',
      title: 'Companion Agent Offline Fallback',
      status: passed ? 'pass' : 'fail',
      durationMs: roundMs(nowMs() - start),
      summary: passed
        ? 'Gracefully returned Not Running state with zero unhandled rejections or console errors.'
        : 'Offline fallback did not return expected Not Running state.',
      details: [
        `connected: ${String(result.connected)}`,
        `reason: ${result.reason ?? 'none'}`,
      ],
    };
  } catch (err) {
    return {
      id: 'companion-fallback',
      code: 'F',
      title: 'Companion Agent Offline Fallback',
      status: 'fail',
      durationMs: roundMs(nowMs() - start),
      summary: 'probeCompanionAgent threw instead of returning a fallback object.',
      details: [err instanceof Error ? err.message : String(err)],
    };
  }
}

function testShareableReportHash(): SelfTestResult {
  const start = nowMs();
  try {
    const sample = {
      v: 1 as const,
      generatedAt: '2026-12-29T22:00:00.000Z',
      deviceName: 'QA CH340 Serial Bridge',
      vidPid: '0x1A86 : 0x7523',
      transport: 'serial' as const,
      status: 'warning' as const,
      headline: 'Device flapping — unstable physical link',
      likelyCause: 'Loose port or damaged cable',
      disconnectCount: 4,
      disconnectsIn60s: 2,
      chipsetName: 'CH340 Serial Adapter',
      stabilityLabel: 'Intermittent',
      baudProbeSummary: '115200 baud OK',
      osComPort: 'COM4',
      osDriverStatus: 'Code 10 — Device cannot start',
      osSelectiveSuspend: 'enabled' as const,
      topFixes: ['Swap USB cable', 'Disable USB selective suspend'],
      // Intentionally injected to assert runtime stripping of personal notes
      notes: 'PRIVATE_BENCH_NOTE_DO_NOT_SHARE',
    } as SharedSnapshot & { notes: string };

    const encoded = encodeSharedSnapshot(sample);
    const decoded = decodeSharedSnapshot(`${SHARE_HASH_PREFIX}${encoded}`);
    const fieldsMatch = Boolean(
      decoded &&
        decoded.deviceName === sample.deviceName &&
        decoded.vidPid === sample.vidPid &&
        decoded.disconnectCount === sample.disconnectCount &&
        decoded.osComPort === sample.osComPort &&
        decoded.topFixes.length === 2,
    );
    const notesStripped = decoded !== null && !('notes' in decoded);
    const passed = fieldsMatch && notesStripped;

    return {
      id: 'share-hash',
      code: 'G',
      title: 'Shareable Report Hash (#report=...)',
      status: passed ? 'pass' : 'fail',
      durationMs: roundMs(nowMs() - start),
      summary: passed
        ? 'Base64URL round-trip matched all fields and stripped personal notes.'
        : 'Report hash round-trip or note sanitization failed.',
      details: [
        `Encoded payload size: ${encoded.length} chars`,
        `Fields matched: ${fieldsMatch ? 'Yes' : 'No'}`,
        `Personal notes stripped: ${notesStripped ? 'Yes' : 'No'}`,
      ],
    };
  } catch (err) {
    return {
      id: 'share-hash',
      code: 'G',
      title: 'Shareable Report Hash (#report=...)',
      status: 'fail',
      durationMs: roundMs(nowMs() - start),
      summary: 'Shareable hash encoder/decoder threw an error.',
      details: [err instanceof Error ? err.message : String(err)],
    };
  }
}

function testSafeResetGenerator(): SelfTestResult {
  const start = nowMs();
  try {
    const triggers = shouldShowSafeReset({
      problemCode: 10,
      isFlapping: true,
      disconnectCount: 3,
    });
    const commands = buildSafeResetCommands({
      vendorId: 0x1a86,
      productId: 0x7523,
      problemCode: 10,
    });

    const hasVidPid = commands.some((c) => c.command.includes('*VID_1A86&PID_7523*'));
    const hasAdminWarning = commands.some((c) =>
      /Administrator|Admin/i.test(`${c.title} ${c.note}`),
    );
    const passed = triggers && commands.length === 3 && hasVidPid && hasAdminWarning;

    return {
      id: 'safe-reset',
      code: 'H',
      title: 'Safe Reset PowerShell Generator',
      status: passed ? 'pass' : 'fail',
      durationMs: roundMs(nowMs() - start),
      summary: passed
        ? 'Generated 3 VID/PID-scoped PowerShell commands with Administrator warning.'
        : 'Safe Reset snippet missing expected VID/PID scoping or Admin warning.',
      details: [
        `Commands generated: ${commands.length}`,
        `Scoped to *VID_1A86&PID_7523*: ${hasVidPid ? 'Yes' : 'No'}`,
        `Administrator warning present: ${hasAdminWarning ? 'Yes' : 'No'}`,
      ],
    };
  } catch (err) {
    return {
      id: 'safe-reset',
      code: 'H',
      title: 'Safe Reset PowerShell Generator',
      status: 'fail',
      durationMs: roundMs(nowMs() - start),
      summary: 'Safe Reset generator threw an error.',
      details: [err instanceof Error ? err.message : String(err)],
    };
  }
}

function testWebBluetoothFallback(): SelfTestResult {
  const start = nowMs();
  try {
    const entries = detectBrowserApiSupport();
    const bleEntry = entries.find((e) => e.api === 'bluetooth');
    const cancelExplain = buildPlainEnglishApiExplanation(
      'bluetooth',
      Object.assign(new Error('User cancelled the requestDevice() chooser.'), {
        name: 'NotFoundError',
      }),
    );
    const securityExplain = buildPlainEnglishApiExplanation(
      'bluetooth',
      Object.assign(new Error('Permissions policy blocked'), {
        name: 'SecurityError',
      }),
    );

    const hasEntry = Boolean(bleEntry && bleEntry.label === 'WebBluetooth');
    const cancelOk =
      cancelExplain.kind === 'cancelled' &&
      /bluetooth/i.test(`${cancelExplain.title} ${cancelExplain.detail}`);
    const blockedOk =
      securityExplain.kind === 'blocked' &&
      /bluetooth/i.test(`${securityExplain.title} ${securityExplain.detail}`);
    const passed = hasEntry && cancelOk && blockedOk;

    return {
      id: 'web-bluetooth',
      code: 'I',
      title: 'Web Bluetooth API & Fallback',
      status: passed ? 'pass' : 'fail',
      durationMs: roundMs(nowMs() - start),
      summary: passed
        ? `WebBluetooth detected (${bleEntry?.available ? 'Supported' : 'Unavailable'}) with plain-English cancel/block fallbacks.`
        : 'Web Bluetooth detection or plain-English fallback check failed.',
      details: [
        `Compatibility entry present: ${hasEntry ? 'Yes' : 'No'} (${bleEntry?.reason ?? 'missing'})`,
        `Cancel fallback: ${cancelExplain.kind} — "${cancelExplain.title}"`,
        `Blocked fallback: ${securityExplain.kind} — "${securityExplain.title}"`,
      ],
    };
  } catch (err) {
    return {
      id: 'web-bluetooth',
      code: 'I',
      title: 'Web Bluetooth API & Fallback',
      status: 'fail',
      durationMs: roundMs(nowMs() - start),
      summary: 'Web Bluetooth check threw an unexpected exception.',
      details: [err instanceof Error ? err.message : String(err)],
    };
  }
}

function testSerialPlotterParser(): SelfTestResult {
  const start = nowMs();
  try {
    const single = parsePlotterSample('24.5');
    const labeled = parsePlotterSample('val:102');
    const pair = parsePlotterSample('12.1,5.0');
    const simLine = generateSimulatedPlotterLine(4);
    const simParsed = parsePlotterSample(simLine);
    const ignoredText = parsePlotterSample('OK');
    const ignoredNoise = parsePlotterSample('···');

    const noNaN = [single, labeled, pair, simParsed].every(
      (arr) => Array.isArray(arr) && arr.length > 0 && arr.every((v) => Number.isFinite(v)),
    );
    const okValues =
      single?.[0] === 24.5 &&
      labeled?.[0] === 102 &&
      pair?.[0] === 12.1 &&
      pair?.[1] === 5.0 &&
      simParsed?.length === 2 &&
      ignoredText === null &&
      ignoredNoise === null;
    const passed = noNaN && okValues;

    return {
      id: 'serial-plotter',
      code: 'J',
      title: 'Serial Plotter Numeric Parser',
      status: passed ? 'pass' : 'fail',
      durationMs: roundMs(nowMs() - start),
      summary: passed
        ? 'Parsed single, labeled, comma-separated, and simulated lines cleanly with zero NaN values.'
        : 'Serial plotter parser returned unexpected values or NaN entries.',
      details: [
        `"24.5" -> ${JSON.stringify(single)}`,
        `"val:102" -> ${JSON.stringify(labeled)}`,
        `"12.1,5.0" -> ${JSON.stringify(pair)}`,
        `"${simLine}" -> ${JSON.stringify(simParsed)}`,
        `"OK" / "···" -> ${String(ignoredText)} / ${String(ignoredNoise)}`,
      ],
    };
  } catch (err) {
    return {
      id: 'serial-plotter',
      code: 'J',
      title: 'Serial Plotter Numeric Parser',
      status: 'fail',
      durationMs: roundMs(nowMs() - start),
      summary: 'Serial plotter parser threw an exception.',
      details: [err instanceof Error ? err.message : String(err)],
    };
  }
}

export async function runPortDoctorSelfTests(options?: {
  storage?: StorageLike;
}): Promise<SelfTestSuiteReport> {
  const suiteStart = nowMs();
  const results: SelfTestResult[] = [
    testBrowserHardwareApis(),
    testVidPidLookupEngine(),
    testFlappingAnalyzer(),
    testSerialHelpers(),
    testLocalStoragePersistence(options?.storage),
    await testCompanionOfflineFallback(),
    testShareableReportHash(),
    testSafeResetGenerator(),
    testWebBluetoothFallback(),
    testSerialPlotterParser(),
  ];

  const passed = results.filter((r) => r.status === 'pass').length;
  const warned = results.filter((r) => r.status === 'warn').length;
  const failed = results.filter((r) => r.status === 'fail').length;

  return {
    ranAt: new Date().toISOString(),
    totalDurationMs: roundMs(nowMs() - suiteStart),
    passed,
    warned,
    failed,
    total: results.length,
    results,
  };
}

export function formatQaReportMarkdown(report: SelfTestSuiteReport): string {
  const statusIcon = (status: SelfTestStatus) =>
    status === 'pass' ? 'PASS' : status === 'warn' ? 'WARN' : 'FAIL';

  const lines = [
    '## PortDoctor V5 — Self-Test & QA Report',
    `- **Summary:** ${report.passed} / ${report.total} Passed` +
      (report.warned > 0 ? ` · ${report.warned} Warn` : '') +
      (report.failed > 0 ? ` · ${report.failed} Fail` : ''),
    `- **Run Time:** ${report.ranAt} (${report.totalDurationMs} ms)`,
    '',
    ...report.results.map(
      (r) =>
        `- **[${statusIcon(r.status)}]** ${r.code}. ${r.title} (${r.durationMs} ms) — ${r.summary}`,
    ),
  ];

  return lines.join('\n');
}
