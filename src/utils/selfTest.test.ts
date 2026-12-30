import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatQaReportMarkdown,
  runPortDoctorSelfTests,
  type StorageLike,
} from './selfTest';

function createMemoryStorage(): StorageLike & { keys(): string[] } {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
    keys: () => Array.from(map.keys()),
  };
}

test('runPortDoctorSelfTests executes all 10 checks and leaves no temporary storage keys', async () => {
  const mem = createMemoryStorage();
  const report = await runPortDoctorSelfTests({ storage: mem });

  assert.equal(report.total, 10);
  assert.equal(report.failed, 0);
  // In Node, navigator.usb/serial/hid/bluetooth are unavailable (so check A reports warn, not fail)
  assert.equal(report.passed + report.warned, 10);
  assert.deepEqual(mem.keys(), []);

  const codes = report.results.map((r) => r.code);
  assert.deepEqual(codes, ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J']);

  const byId = new Map(report.results.map((r) => [r.id, r]));
  assert.equal(byId.get('vid-pid-lookup')?.status, 'pass');
  assert.equal(byId.get('flapping-analyzer')?.status, 'pass');
  assert.equal(byId.get('serial-helpers')?.status, 'pass');
  assert.equal(byId.get('storage-persistence')?.status, 'pass');
  assert.equal(byId.get('companion-fallback')?.status, 'pass');
  assert.equal(byId.get('share-hash')?.status, 'pass');
  assert.equal(byId.get('safe-reset')?.status, 'pass');
  assert.equal(byId.get('web-bluetooth')?.status, 'pass');
  assert.equal(byId.get('serial-plotter')?.status, 'pass');

  const md = formatQaReportMarkdown(report);
  assert.ok(md.includes('PortDoctor V5 — Self-Test & QA Report'));
  assert.ok(md.includes('Browser Hardware APIs'));
  assert.ok(md.includes('Web Bluetooth API & Fallback'));
  assert.ok(md.includes('Serial Plotter Numeric Parser'));
});
