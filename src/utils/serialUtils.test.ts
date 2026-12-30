import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assessAsciiReadability,
  encodeSerialCommand,
  formatBytesAsAscii,
  formatBytesAsHex,
  scoreStabilityTest,
  simulateSerialResponse,
} from './serialUtils';

test('formatBytesAsHex pads uppercase byte values separated by spaces', () => {
  assert.equal(formatBytesAsHex(new Uint8Array([])), '');
  assert.equal(formatBytesAsHex(new Uint8Array([0x0a, 0xff, 0x00, 0x41])), '0A FF 00 41');
});

test('formatBytesAsAscii escapes control chars and replaces non-printable bytes', () => {
  assert.equal(formatBytesAsAscii(new Uint8Array([])), '');
  const bytes = new Uint8Array([0x4f, 0x4b, 0x0d, 0x0a, 0xfe]);
  assert.equal(formatBytesAsAscii(bytes), 'OK\\r\\n·');
});

test('encodeSerialCommand unescapes literals and avoids duplicate line endings', () => {
  const crlf = encodeSerialCommand('AT', 'crlf');
  assert.equal(new TextDecoder().decode(crlf), 'AT\r\n');

  const alreadyCrlf = encodeSerialCommand('AT\\r\\n', 'crlf');
  assert.equal(new TextDecoder().decode(alreadyCrlf), 'AT\r\n');

  const lfOnly = encodeSerialCommand('ATI', 'lf');
  assert.equal(new TextDecoder().decode(lfOnly), 'ATI\n');

  const rawNone = encodeSerialCommand('HELLO\\t1', 'none');
  assert.equal(new TextDecoder().decode(rawNone), 'HELLO\t1');
});

test('assessAsciiReadability detects empty, readable, and noisy frames', () => {
  assert.equal(assessAsciiReadability(new Uint8Array([])).verdict, 'empty');

  const clean = new TextEncoder().encode('OK\r\nREADY\r\n');
  const cleanRes = assessAsciiReadability(clean);
  assert.equal(cleanRes.verdict, 'readable');
  assert.equal(cleanRes.readableRatio, 1);

  const noisy = new Uint8Array([0xfe, 0x80, 0x1c, 0xf8, 0xc0, 0x3e, 0x99, 0x00]);
  const noisyRes = assessAsciiReadability(noisy);
  assert.equal(noisyRes.verdict, 'noisy');
  assert.ok(noisyRes.readableRatio < 0.85);
});

test('simulateSerialResponse returns readable ASCII at expected baud and noise otherwise', () => {
  const okBytes = simulateSerialResponse('AT', 115200, 115200);
  assert.equal(assessAsciiReadability(okBytes).verdict, 'readable');
  assert.equal(new TextDecoder().decode(okBytes), 'OK\r\n');

  const wrongBaudBytes = simulateSerialResponse('AT', 9600, 115200);
  assert.equal(assessAsciiReadability(wrongBaudBytes).verdict, 'noisy');
});

test('scoreStabilityTest classifies Stable, Intermittent, and Dropped During Load', () => {
  const stable = scoreStabilityTest({
    durationSec: 10,
    dropsDuringTest: 0,
    noiseEvents: 0,
    samplesChecked: 10,
    avgLatencyMs: 24,
    completedAt: 1000,
  });
  assert.equal(stable.scoreLabel, 'Stable');
  assert.equal(stable.severity, 'emerald');

  const intermittentDrop = scoreStabilityTest({
    durationSec: 10,
    dropsDuringTest: 1,
    noiseEvents: 0,
    samplesChecked: 10,
    avgLatencyMs: 40,
  });
  assert.equal(intermittentDrop.scoreLabel, 'Intermittent — Possible Loose Port');
  assert.equal(intermittentDrop.severity, 'amber');

  const intermittentNoise = scoreStabilityTest({
    durationSec: 10,
    dropsDuringTest: 0,
    noiseEvents: 2,
    samplesChecked: 10,
    avgLatencyMs: 35,
  });
  assert.equal(intermittentNoise.scoreLabel, 'Intermittent — Possible Loose Port');
  assert.equal(intermittentNoise.severity, 'amber');

  const dropped = scoreStabilityTest({
    durationSec: 10,
    dropsDuringTest: 2,
    noiseEvents: 0,
    samplesChecked: 10,
    avgLatencyMs: null,
  });
  assert.equal(dropped.scoreLabel, 'Dropped During Load');
  assert.equal(dropped.severity, 'rose');

  const dropPlusNoise = scoreStabilityTest({
    durationSec: 10,
    dropsDuringTest: 1,
    noiseEvents: 2,
    samplesChecked: 10,
    avgLatencyMs: 90,
  });
  assert.equal(dropPlusNoise.scoreLabel, 'Dropped During Load');
  assert.equal(dropPlusNoise.severity, 'rose');
});
