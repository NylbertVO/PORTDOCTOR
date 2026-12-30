import type { DemoScenarioId, DeviceRecord, HardwareEvent } from '../types/hardware';

export interface DemoScenarioMeta {
  id: DemoScenarioId;
  label: string;
  description: string;
}

export const DEMO_SCENARIOS: DemoScenarioMeta[] = [
  {
    id: 'all_demo',
    label: 'Mixed Bench',
    description: '4 devices spanning healthy HID, flaky serial, charge-only cable, and hub brownout.',
  },
  {
    id: 'flaky_serial',
    label: 'Flaky Serial',
    description: 'CH340 USB-to-Serial adapter rapidly flapping on a loose port.',
  },
  {
    id: 'charge_only',
    label: 'Charge-Only Cable',
    description: 'USB-C device drawing 5V power with no D+/D- data lines detected.',
  },
  {
    id: 'power_brownout',
    label: 'Hub Brownout',
    description: 'Logic analyzer dropping under load on an unpowered USB hub.',
  },
];

export function createDemoSnapshot(
  scenario: DemoScenarioId = 'all_demo',
  nowMs: number = Date.now(),
): { devices: DeviceRecord[]; events: HardwareEvent[] } {
  const healthyHid: DeviceRecord = {
    id: 'sim-hid-scanner',
    name: 'Honeywell Voyager 1470g',
    manufacturer: 'Honeywell',
    productName: 'HID Barcode Scanner',
    serialNumber: 'HY-1470G-8842',
    vendorId: 0x0c2e,
    productId: 0x0907,
    transport: 'hid',
    status: 'connected',
    connected: true,
    disconnectCount: 0,
    lastEventAt: nowMs - 48_000,
    lastEventType: 'connect',
    isSimulated: true,
    apiPermissionState: 'granted',
    busNote: 'Direct laptop USB-A port',
  };

  const flakySerial: DeviceRecord = {
    id: 'sim-serial-ch340',
    name: 'CH340 USB-to-Serial Bridge',
    manufacturer: 'QinHeng Electronics',
    productName: 'USB Serial Adapter',
    serialNumber: 'CH340-DEV-19',
    vendorId: 0x1a86,
    productId: 0x7523,
    transport: 'serial',
    status: 'warning',
    connected: true,
    disconnectCount: 4,
    lastEventAt: nowMs - 14_000,
    lastEventType: 'connect',
    isSimulated: true,
    simulatedFault: 'flaky_cable',
    apiPermissionState: 'granted',
    busNote: 'Via unbranded dongle',
  };

  const chargeOnlyCable: DeviceRecord = {
    id: 'sim-usb-chargeonly',
    name: 'Unenumerated USB-C Device',
    manufacturer: 'Unknown',
    productName: 'No Data Lines Detected',
    vendorId: undefined,
    productId: undefined,
    transport: 'usb',
    status: 'disconnected',
    connected: false,
    disconnectCount: 1,
    lastEventAt: nowMs - 65_000,
    lastEventType: 'error',
    isSimulated: true,
    simulatedFault: 'charge_only_cable',
    apiPermissionState: 'granted',
    busNote: 'Power-only USB-C lead',
  };

  const brownoutAnalyzer: DeviceRecord = {
    id: 'sim-usb-logic',
    name: 'Logic Pro 8 Analyzer',
    manufacturer: 'Saleae',
    productName: 'USB 3.0 Logic Analyzer',
    serialNumber: 'LA8-4012',
    vendorId: 0x0925,
    productId: 0x3881,
    transport: 'usb',
    status: 'disconnected',
    connected: false,
    disconnectCount: 3,
    lastEventAt: nowMs - 26_000,
    lastEventType: 'disconnect',
    isSimulated: true,
    simulatedFault: 'power_brownout',
    apiPermissionState: 'granted',
    busNote: 'Monitor passive USB hub',
  };

  const allEvents: HardwareEvent[] = [
    {
      id: `evt-${nowMs}-1`,
      deviceId: flakySerial.id,
      deviceName: flakySerial.name,
      transport: 'serial',
      type: 'connect',
      message: 'Re-enumerated on serial bus after brief drop (disconnect #4).',
      timestamp: nowMs - 14_000,
      isSimulated: true,
    },
    {
      id: `evt-${nowMs}-2`,
      deviceId: brownoutAnalyzer.id,
      deviceName: brownoutAnalyzer.name,
      transport: 'usb',
      type: 'disconnect',
      message: 'Dropped during sample capture — possible hub power limit.',
      timestamp: nowMs - 26_000,
      isSimulated: true,
    },
    {
      id: `evt-${nowMs}-3`,
      deviceId: flakySerial.id,
      deviceName: flakySerial.name,
      transport: 'serial',
      type: 'disconnect',
      message: 'Unexpected disconnect detected (no host close request).',
      timestamp: nowMs - 22_000,
      isSimulated: true,
    },
    {
      id: `evt-${nowMs}-4`,
      deviceId: healthyHid.id,
      deviceName: healthyHid.name,
      transport: 'hid',
      type: 'connect',
      message: 'Authorized and ready. HID usage page active.',
      timestamp: nowMs - 48_000,
      isSimulated: true,
    },
    {
      id: `evt-${nowMs}-5`,
      deviceId: chargeOnlyCable.id,
      deviceName: chargeOnlyCable.name,
      transport: 'usb',
      type: 'error',
      message: 'No VID/PID returned after 5V attach — check if cable is charge-only.',
      timestamp: nowMs - 65_000,
      isSimulated: true,
    },
    {
      id: `evt-${nowMs}-6`,
      deviceId: flakySerial.id,
      deviceName: flakySerial.name,
      transport: 'serial',
      type: 'disconnect',
      message: 'Unexpected disconnect detected (flapping pattern observed).',
      timestamp: nowMs - 46_000,
      isSimulated: true,
    },
    {
      id: `evt-${nowMs}-7`,
      deviceId: brownoutAnalyzer.id,
      deviceName: brownoutAnalyzer.name,
      transport: 'usb',
      type: 'warning',
      message: 'Hub reported repeated bus resets while capturing.',
      timestamp: nowMs - 95_000,
      isSimulated: true,
    },
  ];

  if (scenario === 'flaky_serial') {
    return {
      devices: [flakySerial, healthyHid],
      events: allEvents.filter(
        (e) => e.deviceId === flakySerial.id || e.deviceId === healthyHid.id,
      ),
    };
  }

  if (scenario === 'charge_only') {
    return {
      devices: [chargeOnlyCable, healthyHid],
      events: allEvents.filter(
        (e) => e.deviceId === chargeOnlyCable.id || e.deviceId === healthyHid.id,
      ),
    };
  }

  if (scenario === 'power_brownout') {
    return {
      devices: [brownoutAnalyzer, healthyHid],
      events: allEvents.filter(
        (e) => e.deviceId === brownoutAnalyzer.id || e.deviceId === healthyHid.id,
      ),
    };
  }

  return {
    devices: [flakySerial, chargeOnlyCable, brownoutAnalyzer, healthyHid],
    events: allEvents,
  };
}
