import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSafeResetCommands,
  createSimulatedOsScan,
  matchOsTelemetryForDevice,
  normalizeHex4,
  PORTDOCTOR_AGENT_PS1,
  sanitizeCompanionPayload,
  shouldShowSafeReset,
} from './companionAgent';
import { computeSnapshotDiff, type SessionSnapshot } from './sessionHistory';
import {
  buildShareableUrl,
  decodeSharedSnapshot,
  encodeSharedSnapshot,
  type SharedSnapshot,
} from './shareLink';

test('normalizeHex4 validates strictly 4-digit hex identifiers', () => {
  assert.equal(normalizeHex4(0x1a86), '1A86');
  assert.equal(normalizeHex4('0x0403'), '0403');
  assert.equal(normalizeHex4('7523'), '7523');
  assert.equal(normalizeHex4("1A86'; Remove-Item *"), null);
  assert.equal(normalizeHex4('ZZZZ'), null);
});

test('matchOsTelemetryForDevice resolves simulated CH340 OS telemetry', () => {
  const payload = createSimulatedOsScan();
  const match = matchOsTelemetryForDevice({ vendorId: 0x1a86, productId: 0x7523 }, payload);
  assert.ok(match);
  assert.equal(match.comPort, 'COM4');
  assert.equal(match.problemCode, 10);
  assert.equal(match.selectiveSuspend, 'enabled');
  assert.equal(matchOsTelemetryForDevice({ vendorId: 0x9999, productId: 0x0001 }, payload), null);
});

test('buildSafeResetCommands scopes PowerShell snippets to validated VID/PID only', () => {
  const cmds = buildSafeResetCommands({
    vendorId: 0x1a86,
    productId: 0x7523,
    problemCode: 10,
  });
  assert.equal(cmds.length, 3);
  assert.ok(cmds[0].command.includes('*VID_1A86&PID_7523*'));
  assert.ok(cmds[1].command.includes('Disable-PnpDevice'));
  assert.ok(cmds[1].command.includes('Enable-PnpDevice'));
  assert.ok(cmds[2].command.includes('powercfg'));

  assert.equal(shouldShowSafeReset({ problemCode: 10, isFlapping: false, disconnectCount: 0 }), true);
  assert.equal(shouldShowSafeReset({ problemCode: 0, isFlapping: false, disconnectCount: 0 }), false);
  assert.equal(shouldShowSafeReset({ problemCode: 0, isFlapping: true, disconnectCount: 0 }), true);
});

test('sanitizeCompanionPayload rejects invalid payloads and bounds fields', () => {
  assert.equal(sanitizeCompanionPayload(null), null);
  const clean = sanitizeCompanionPayload({
    agentVersion: '1.2.0',
    os: 'Windows 11',
    usbSelectiveSuspend: 'disabled',
    devices: [
      {
        vidPid: '1a86:7523',
        name: 'CH340',
        comPort: 'COM7',
        problemCode: 43,
        selectiveSuspend: 'enabled',
      },
    ],
  });
  assert.ok(clean);
  assert.equal(clean.usbSelectiveSuspend, 'disabled');
  assert.equal(clean.devices[0].vidPid, '1A86:7523');
  assert.equal(clean.devices[0].problemCode, 43);
});

test('computeSnapshotDiff highlights improvements and regressions across metrics', () => {
  const before: SessionSnapshot = {
    id: 'b1',
    label: 'Before Cable Swap',
    createdAt: '2026-12-29T00:00:00.000Z',
    mode: 'demo',
    deviceId: 'sim-1',
    deviceName: 'CH340',
    vidPid: '0x1A86 : 0x7523',
    status: 'warning',
    disconnectCount: 4,
    stabilityLabel: 'Intermittent — Possible Loose Port',
    stabilitySeverity: 'amber',
    baudProbeSummary: 'Framing noise only',
    baudProbeVerdict: 'noisy',
    osDriverStatus: 'Code 10 — Device cannot start',
    osProblemCode: 10,
    osComPort: 'COM4',
    osSelectiveSuspend: 'enabled',
  };

  const after: SessionSnapshot = {
    ...before,
    id: 'a1',
    label: 'After Cable Swap',
    status: 'connected',
    disconnectCount: 0,
    stabilityLabel: 'Stable',
    stabilitySeverity: 'emerald',
    baudProbeSummary: '115200 baud (Readable)',
    baudProbeVerdict: 'readable',
    osDriverStatus: 'OK (No error)',
    osProblemCode: 0,
    osSelectiveSuspend: 'disabled',
  };

  const rows = computeSnapshotDiff(before, after);
  assert.ok(rows.every((r) => r.outcome === 'improved'));

  const regressed = computeSnapshotDiff(after, before);
  assert.ok(regressed.every((r) => r.outcome === 'regressed'));
});

test('encodeSharedSnapshot and decodeSharedSnapshot round-trip safely via URL hash', () => {
  const sample: SharedSnapshot = {
    v: 1,
    generatedAt: '2026-12-29T22:00:00.000Z',
    deviceName: 'Bench CH340',
    vidPid: '0x1A86 : 0x7523',
    transport: 'serial',
    status: 'warning',
    headline: 'Device flapping — unstable physical link',
    likelyCause: 'Loose port or damaged cable',
    disconnectCount: 4,
    disconnectsIn60s: 2,
    chipsetName: 'CH340 Serial Adapter',
    stabilityLabel: 'Intermittent — Possible Loose Port',
    baudProbeSummary: '115200 baud (Readable)',
    osComPort: 'COM4',
    osDriverStatus: 'Code 10 — Device cannot start',
    osSelectiveSuspend: 'enabled',
    topFixes: ['Swap USB cable', 'Disable USB selective suspend'],
  };

  const url = buildShareableUrl('https://portdoctor.local/#old', sample);
  assert.ok(url.startsWith('https://portdoctor.local/#report='));

  const hash = url.slice(url.indexOf('#'));
  const decoded = decodeSharedSnapshot(hash);
  assert.ok(decoded);
  assert.equal(decoded.deviceName, 'Bench CH340');
  assert.equal(decoded.vidPid, '0x1A86 : 0x7523');
  assert.equal(decoded.disconnectCount, 4);
  assert.equal(decoded.osComPort, 'COM4');
  assert.deepEqual(decoded.topFixes, ['Swap USB cable', 'Disable USB selective suspend']);

  // Invalid / malformed hashes return null
  assert.equal(decodeSharedSnapshot('#report=not-valid-base64!!!'), null);
  assert.equal(decodeSharedSnapshot('#other=123'), null);
  assert.equal(decodeSharedSnapshot(''), null);

  // Confirm encode never leaks unexpected fields
  const rawEncoded = encodeSharedSnapshot({
    ...sample,
    // @ts-expect-error verifying runtime sanitization strips extra properties
    notes: 'SECRET_PERSONAL_NOTE',
  });
  const decodedSanitized = decodeSharedSnapshot(`#report=${rawEncoded}`);
  assert.ok(decodedSanitized);
  assert.equal('notes' in decodedSanitized, false);
});

test('PORTDOCTOR_AGENT_PS1 preserves literal PowerShell regex patterns', () => {
  assert.ok(PORTDOCTOR_AGENT_PS1.includes('Index:\\s*0x00000001'));
  assert.ok(PORTDOCTOR_AGENT_PS1.includes('Index:\\s*0x00000000'));
  assert.ok(PORTDOCTOR_AGENT_PS1.includes('^USB\\\\VID_([0-9A-Fa-f]{4})&PID_([0-9A-Fa-f]{4})'));
  assert.ok(PORTDOCTOR_AGENT_PS1.includes('\\((COM\\d+)\\)'));
});

