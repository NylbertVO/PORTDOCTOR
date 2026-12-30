import type {
  ApiSupportEntry,
  BluetoothDeviceLike,
  DeviceRecord,
  HIDDeviceLike,
  NavigatorWithHardware,
  SerialPortLike,
  TransportType,
  USBDeviceLike,
} from '../types/hardware';
import { formatVidPid } from './diagnostics';

function getHardwareNavigator(): NavigatorWithHardware | null {
  if (typeof navigator === 'undefined') return null;
  return navigator as unknown as NavigatorWithHardware;
}

export function detectBrowserApiSupport(): ApiSupportEntry[] {
  const nav = getHardwareNavigator();
  const isSecure = typeof window !== 'undefined' ? window.isSecureContext : false;

  const makeEntry = (api: TransportType, label: string, present: boolean): ApiSupportEntry => {
    if (!isSecure) {
      return {
        api,
        label,
        available: false,
        reason: 'Requires HTTPS or localhost secure context.',
      };
    }
    if (present) {
      return {
        api,
        label,
        available: true,
        reason: 'Supported in this browser.',
      };
    }
    return {
      api,
      label,
      available: false,
      reason: 'Not exposed by this browser engine (try desktop Chrome or Edge).',
    };
  };

  return [
    makeEntry('usb', 'WebUSB', Boolean(nav?.usb)),
    makeEntry('serial', 'WebSerial', Boolean(nav?.serial)),
    makeEntry('hid', 'WebHID', Boolean(nav?.hid)),
    makeEntry('bluetooth', 'WebBluetooth', Boolean(nav?.bluetooth)),
  ];
}

export function mapUsbDevice(device: USBDeviceLike, nowMs: number = Date.now()): DeviceRecord {
  const vid = device.vendorId;
  const pid = device.productId;
  const productName = device.productName?.trim() || 'USB Peripheral';
  const manufacturer = device.manufacturerName?.trim() || 'Unknown Manufacturer';
  return {
    id: `usb-${vid}-${pid}-${device.serialNumber || 'default'}`,
    name: productName,
    manufacturer,
    productName,
    serialNumber: device.serialNumber || undefined,
    vendorId: vid,
    productId: pid,
    transport: 'usb',
    status: 'connected',
    connected: true,
    disconnectCount: 0,
    lastEventAt: nowMs,
    lastEventType: 'connect',
    isSimulated: false,
    apiPermissionState: 'granted',
    busNote: device.opened ? 'Interface opened' : 'Authorized via WebUSB',
  };
}

const serialPortRegistry = new Map<string, SerialPortLike>();

export function getSerialPortHandle(deviceId: string): SerialPortLike | null {
  return serialPortRegistry.get(deviceId) ?? null;
}

export function mapSerialPort(port: SerialPortLike, index: number = 0, nowMs: number = Date.now()): DeviceRecord {
  const info = port.getInfo();
  const vid = info.usbVendorId;
  const pid = info.usbProductId;
  const hasIds = typeof vid === 'number' && typeof pid === 'number';
  const id = `serial-${vid ?? 'none'}-${pid ?? 'none'}-${index}`;
  serialPortRegistry.set(id, port);
  const name = hasIds ? `Serial Port (${formatVidPid(vid, pid)})` : `Serial Port #${index + 1}`;
  return {
    id,
    name,
    manufacturer: hasIds ? 'USB-Serial Bridge' : 'System Serial',
    productName: hasIds ? 'CDC / UART Device' : 'Authorized Serial Port',
    vendorId: vid,
    productId: pid,
    transport: 'serial',
    status: 'connected',
    connected: true,
    disconnectCount: 0,
    lastEventAt: nowMs,
    lastEventType: 'connect',
    isSimulated: false,
    apiPermissionState: 'granted',
    busNote: 'Authorized via WebSerial',
  };
}

export function mapHidDevice(device: HIDDeviceLike, nowMs: number = Date.now()): DeviceRecord {
  const vid = device.vendorId;
  const pid = device.productId;
  const productName = device.productName?.trim() || 'HID Peripheral';
  return {
    id: `hid-${vid}-${pid}`,
    name: productName,
    manufacturer: 'HID Vendor',
    productName,
    vendorId: vid,
    productId: pid,
    transport: 'hid',
    status: 'connected',
    connected: true,
    disconnectCount: 0,
    lastEventAt: nowMs,
    lastEventType: 'connect',
    isSimulated: false,
    apiPermissionState: 'granted',
    busNote: device.opened ? 'HID handle open' : 'Authorized via WebHID',
  };
}

export async function getAuthorizedHardwareDevices(): Promise<DeviceRecord[]> {
  const nav = getHardwareNavigator();
  if (!nav) return [];
  const results: DeviceRecord[] = [];
  const nowMs = Date.now();

  if (nav.usb) {
    try {
      const usbDevices = await nav.usb.getDevices();
      results.push(...usbDevices.map((d) => mapUsbDevice(d, nowMs)));
    } catch {
      // Ignored — permissions policy may restrict enumeration inside embedded frames.
    }
  }

  if (nav.serial) {
    try {
      const ports = await nav.serial.getPorts();
      results.push(...ports.map((p, idx) => mapSerialPort(p, idx, nowMs)));
    } catch {
      // Ignored — handled gracefully on user scan request.
    }
  }

  if (nav.hid) {
    try {
      const hidDevices = await nav.hid.getDevices();
      results.push(...hidDevices.map((d) => mapHidDevice(d, nowMs)));
    } catch {
      // Ignored — handled gracefully on user scan request.
    }
  }

  return results;
}

const bleDeviceRegistry = new Map<string, BluetoothDeviceLike>();
const bleDisconnectCallbacks = new Set<(record: DeviceRecord) => void>();

export function subscribeBleDisconnects(
  callback: (record: DeviceRecord) => void,
): () => void {
  bleDisconnectCallbacks.add(callback);
  return () => {
    bleDisconnectCallbacks.delete(callback);
  };
}

export function mapBluetoothDevice(
  device: BluetoothDeviceLike,
  options?: {
    connected?: boolean;
    batteryLevel?: number | null;
    nowMs?: number;
  },
): DeviceRecord {
  const nowMs = options?.nowMs ?? Date.now();
  const displayName = device.name?.trim() || 'BLE Peripheral';
  const id = `ble-${device.id}`;
  const isConnected = options?.connected ?? Boolean(device.gatt?.connected ?? true);
  const batteryLevel = options?.batteryLevel ?? null;

  return {
    id,
    name: displayName,
    manufacturer: 'Bluetooth LE (GATT)',
    productName: batteryLevel !== null ? `GATT Device · ${batteryLevel}% Battery` : 'GATT Peripheral',
    transport: 'bluetooth',
    status: isConnected ? 'connected' : 'disconnected',
    connected: isConnected,
    disconnectCount: 0,
    lastEventAt: nowMs,
    lastEventType: isConnected ? 'connect' : 'disconnect',
    isSimulated: false,
    apiPermissionState: 'granted',
    busNote: batteryLevel !== null ? `Battery Service: ${batteryLevel}%` : 'Authorized via Web Bluetooth',
    bleId: device.id,
    batteryLevel,
  };
}

function attachBleDisconnectListener(device: BluetoothDeviceLike): void {
  const deviceId = `ble-${device.id}`;
  if (bleDeviceRegistry.has(deviceId)) return;
  bleDeviceRegistry.set(deviceId, device);
  device.addEventListener('gattserverdisconnected', () => {
    const disconnectedRecord = mapBluetoothDevice(device, {
      connected: false,
      nowMs: Date.now(),
    });
    for (const cb of bleDisconnectCallbacks) {
      cb(disconnectedRecord);
    }
  });
}

export async function readBleBatteryLevel(
  deviceId: string,
): Promise<number | null> {
  const device = bleDeviceRegistry.get(deviceId);
  if (!device?.gatt) return null;
  try {
    const server = device.gatt.connected ? device.gatt : await device.gatt.connect();
    const service = await server.getPrimaryService('battery_service');
    const characteristic = await service.getCharacteristic('battery_level');
    const value = await characteristic.readValue();
    return value.byteLength > 0 ? value.getUint8(0) : null;
  } catch {
    return null;
  }
}

export async function requestRealDevice(api: TransportType): Promise<DeviceRecord[]> {
  const nav = getHardwareNavigator();
  const nowMs = Date.now();

  if (api === 'usb') {
    if (!nav?.usb) {
      throw new Error('WebUSB is not supported in this browser.');
    }
    const device = await nav.usb.requestDevice({ filters: [] });
    return [mapUsbDevice(device, nowMs)];
  }

  if (api === 'serial') {
    if (!nav?.serial) {
      throw new Error('WebSerial is not supported in this browser.');
    }
    const port = await nav.serial.requestPort();
    return [mapSerialPort(port, 0, nowMs)];
  }

  if (api === 'bluetooth') {
    if (!nav?.bluetooth) {
      throw new Error('Web Bluetooth is not supported in this browser.');
    }
    const device = await nav.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: ['generic_access', 'battery_service', 'device_information'],
    });
    attachBleDisconnectListener(device);

    let connected = Boolean(device.gatt?.connected);
    let batteryLevel: number | null = null;
    if (device.gatt) {
      try {
        const server = await device.gatt.connect();
        connected = server.connected;
        try {
          const service = await server.getPrimaryService('battery_service');
          const characteristic = await service.getCharacteristic('battery_level');
          const value = await characteristic.readValue();
          if (value.byteLength > 0) batteryLevel = value.getUint8(0);
        } catch {
          // Battery service is optional; many BLE devices omit it.
        }
      } catch {
        connected = false;
      }
    }

    return [mapBluetoothDevice(device, { connected, batteryLevel, nowMs })];
  }

  if (!nav?.hid) {
    throw new Error('WebHID is not supported in this browser.');
  }
  const devices = await nav.hid.requestDevice({ filters: [] });
  return devices.map((d) => mapHidDevice(d, nowMs));
}

export function subscribeHardwareEvents(handlers: {
  onConnect: (record: DeviceRecord) => void;
  onDisconnect: (record: DeviceRecord) => void;
}): () => void {
  const nav = getHardwareNavigator();
  if (!nav) return () => {};

  const cleanups: Array<() => void> = [];

  if (nav.usb) {
    const handleUsbConnect = (event: Event) => {
      const device = (event as Event & { device?: USBDeviceLike }).device;
      if (device) handlers.onConnect(mapUsbDevice(device));
    };
    const handleUsbDisconnect = (event: Event) => {
      const device = (event as Event & { device?: USBDeviceLike }).device;
      if (device) {
        handlers.onDisconnect({
          ...mapUsbDevice(device),
          status: 'disconnected',
          connected: false,
          lastEventType: 'disconnect',
        });
      }
    };
    nav.usb.addEventListener('connect', handleUsbConnect);
    nav.usb.addEventListener('disconnect', handleUsbDisconnect);
    cleanups.push(() => {
      nav.usb?.removeEventListener('connect', handleUsbConnect);
      nav.usb?.removeEventListener('disconnect', handleUsbDisconnect);
    });
  }

  if (nav.serial) {
    const handleSerialConnect = (event: Event) => {
      const target = event.target as SerialPortLike | null;
      if (target && typeof target.getInfo === 'function') {
        handlers.onConnect(mapSerialPort(target));
      }
    };
    const handleSerialDisconnect = (event: Event) => {
      const target = event.target as SerialPortLike | null;
      if (target && typeof target.getInfo === 'function') {
        handlers.onDisconnect({
          ...mapSerialPort(target),
          status: 'disconnected',
          connected: false,
          lastEventType: 'disconnect',
        });
      }
    };
    nav.serial.addEventListener('connect', handleSerialConnect);
    nav.serial.addEventListener('disconnect', handleSerialDisconnect);
    cleanups.push(() => {
      nav.serial?.removeEventListener('connect', handleSerialConnect);
      nav.serial?.removeEventListener('disconnect', handleSerialDisconnect);
    });
  }

  if (nav.hid) {
    const handleHidConnect = (event: Event) => {
      const device = (event as Event & { device?: HIDDeviceLike }).device;
      if (device) handlers.onConnect(mapHidDevice(device));
    };
    const handleHidDisconnect = (event: Event) => {
      const device = (event as Event & { device?: HIDDeviceLike }).device;
      if (device) {
        handlers.onDisconnect({
          ...mapHidDevice(device),
          status: 'disconnected',
          connected: false,
          lastEventType: 'disconnect',
        });
      }
    };
    nav.hid.addEventListener('connect', handleHidConnect);
    nav.hid.addEventListener('disconnect', handleHidDisconnect);
    cleanups.push(() => {
      nav.hid?.removeEventListener('connect', handleHidConnect);
      nav.hid?.removeEventListener('disconnect', handleHidDisconnect);
    });
  }

  return () => {
    for (const cleanup of cleanups) cleanup();
  };
}
