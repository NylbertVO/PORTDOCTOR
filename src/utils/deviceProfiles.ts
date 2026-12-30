import type { DeviceRecord } from '../types/hardware';

export const DEVICE_PROFILES_STORAGE_KEY = 'portdoctor_device_profiles_v1';

export interface DeviceProfile {
  key: string;
  nickname: string;
  notes: string;
  updatedAt: string;
}

export type DeviceProfileMap = Record<string, DeviceProfile>;

export function profileKeyForDevice(
  device: Pick<DeviceRecord, 'id' | 'vendorId' | 'productId'>,
): string {
  if (
    typeof device.vendorId === 'number' &&
    !Number.isNaN(device.vendorId) &&
    device.vendorId >= 0 &&
    typeof device.productId === 'number' &&
    !Number.isNaN(device.productId) &&
    device.productId >= 0
  ) {
    const vid = device.vendorId.toString(16).toUpperCase().padStart(4, '0');
    const pid = device.productId.toString(16).toUpperCase().padStart(4, '0');
    return `${vid}:${pid}`;
  }
  return device.id;
}

export function getDisplayDeviceName(
  device: Pick<DeviceRecord, 'id' | 'name' | 'vendorId' | 'productId'>,
  profiles: DeviceProfileMap,
): string {
  const key = profileKeyForDevice(device);
  const nickname = profiles[key]?.nickname?.trim();
  return nickname || device.name;
}

export function getDeviceProfile(
  device: Pick<DeviceRecord, 'id' | 'vendorId' | 'productId'>,
  profiles: DeviceProfileMap,
): DeviceProfile | null {
  return profiles[profileKeyForDevice(device)] ?? null;
}

export function loadDeviceProfiles(): DeviceProfileMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(DEVICE_PROFILES_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === 'object' && parsed !== null) {
      return parsed as DeviceProfileMap;
    }
  } catch {
    // Ignore storage read errors in restricted contexts.
  }
  return {};
}

export function saveDeviceProfiles(profiles: DeviceProfileMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DEVICE_PROFILES_STORAGE_KEY, JSON.stringify(profiles));
  } catch {
    // Ignore storage write errors in restricted contexts.
  }
}

export function upsertDeviceProfile(
  profiles: DeviceProfileMap,
  device: Pick<DeviceRecord, 'id' | 'vendorId' | 'productId'>,
  nickname: string,
  notes: string,
  nowIso: string = new Date().toISOString(),
): DeviceProfileMap {
  const key = profileKeyForDevice(device);
  const trimmedNick = nickname.trim();
  const trimmedNotes = notes.trim();
  if (!trimmedNick && !trimmedNotes) {
    const copy = { ...profiles };
    delete copy[key];
    return copy;
  }
  return {
    ...profiles,
    [key]: {
      key,
      nickname: trimmedNick,
      notes: trimmedNotes,
      updatedAt: nowIso,
    },
  };
}

export function removeDeviceProfile(
  profiles: DeviceProfileMap,
  device: Pick<DeviceRecord, 'id' | 'vendorId' | 'productId'>,
): DeviceProfileMap {
  const key = profileKeyForDevice(device);
  if (!(key in profiles)) return profiles;
  const copy = { ...profiles };
  delete copy[key];
  return copy;
}
