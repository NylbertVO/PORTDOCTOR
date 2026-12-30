import assert from 'node:assert/strict';
import test from 'node:test';
import { generateSimulatedPlotterLine, parsePlotterSample } from './serialPlotter';

test('parsePlotterSample handles single, labeled, unit-suffixed, and CSV numeric lines', () => {
  assert.deepEqual(parsePlotterSample('24.5'), [24.5]);
  assert.deepEqual(parsePlotterSample('-3.25\r\n'), [-3.25]);
  assert.deepEqual(parsePlotterSample('val:102'), [102]);
  assert.deepEqual(parsePlotterSample('temp=23.4 C'), [23.4]);
  assert.deepEqual(parsePlotterSample('ch1:24.5,ch2:60.2'), [24.5, 60.2]);
  assert.deepEqual(parsePlotterSample('12.1,5.0'), [12.1, 5.0]);
  assert.deepEqual(parsePlotterSample('1.0,2.0,3.0,4.0,5.0', 4), [1.0, 2.0, 3.0, 4.0]);
});

test('parsePlotterSample ignores non-numeric text and framing noise with zero NaN', () => {
  assert.equal(parsePlotterSample(''), null);
  assert.equal(parsePlotterSample('   '), null);
  assert.equal(parsePlotterSample('OK'), null);
  assert.equal(parsePlotterSample('READY>'), null);
  assert.equal(parsePlotterSample('·····'), null);
  assert.equal(parsePlotterSample('error:timeout'), null);
  assert.equal(parsePlotterSample('NaN'), null);
  assert.equal(parsePlotterSample('Infinity'), null);
  assert.equal(parsePlotterSample('-Infinity'), null);
  assert.equal(parsePlotterSample('val:NaN'), null);
  assert.equal(parsePlotterSample('999e999'), null);
  assert.deepEqual(parsePlotterSample('12,abc,NaN,5'), [12, 5]);
});

test('generateSimulatedPlotterLine produces finite dual-channel values', () => {
  for (let tick = 0; tick < 20; tick += 1) {
    const line = generateSimulatedPlotterLine(tick);
    const parsed = parsePlotterSample(line);
    assert.ok(Array.isArray(parsed));
    assert.equal(parsed.length, 2);
    assert.ok(Number.isFinite(parsed[0]));
    assert.ok(Number.isFinite(parsed[1]));
  }
});
