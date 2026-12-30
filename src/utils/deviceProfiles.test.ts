import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getDeviceProfile,
  getDisplayDeviceName,
  profileKeyForDevice,
  removeDeviceProfile,
  upsertDeviceProfile,
} from './deviceProfiles';

test('profileKeyForDevice formats VID:PID in uppercase hex or falls back to id', () => {
  assert.equal(
    profileKeyForDevice({ id: 'dev-1', vendorId: 0x1a86, productId: 0x7523 }),
    '1A86:7523',
  );
  assert.equal(
    profileKeyForDevice({ id: 'dev-2', vendorId: 0x0403, productId: 0x0012 }),
    '0403:0012',
  );
  assert.equal(
    profileKeyForDevice({ id: 'serial-fallback', vendorId: undefined, productId: undefined }),
    'serial-fallback',
  );
});

test('upsertDeviceProfile saves, trims, and removes empty profiles', () => {
  const device = { id: 'dev-1', name: 'CH340 Serial', vendorId: 0x1a86, productId: 0x7523 };
  const initial = upsertDeviceProfile(
    {},
    device,
    '  Bench CH340  ',
    '  Use rear USB-A port  ',
    '2026-12-29T00:00:00.000Z',
  );
  const profile = getDeviceProfile(device, initial);
  assert.ok(profile);
  assert.equal(profile.key, '1A86:7523');
  assert.equal(profile.nickname, 'Bench CH340');
  assert.equal(profile.notes, 'Use rear USB-A port');
  assert.equal(getDisplayDeviceName(device, initial), 'Bench CH340');

  const cleared = upsertDeviceProfile(initial, device, '   ', '');
  assert.equal(getDeviceProfile(device, cleared), null);
  assert.equal(getDisplayDeviceName(device, cleared), 'CH340 Serial');
});

test('removeDeviceProfile deletes only the matching key', () => {
  const d1 = { id: 'd1', name: 'CH340', vendorId: 0x1a86, productId: 0x7523 };
  const d2 = { id: 'd2', name: 'FTDI', vendorId: 0x0403, productId: 0x6001 };
  let map = upsertDeviceProfile({}, d1, 'Alpha', '');
  map = upsertDeviceProfile(map, d2, 'Beta', '');

  const next = removeDeviceProfile(map, d1);
  assert.equal(getDeviceProfile(d1, next), null);
  assert.equal(getDisplayDeviceName(d2, next), 'Beta');
  assert.equal(removeDeviceProfile(next, d1), next);
});
