// Safe TypeScript declarations for WebUSB, WebSerial, WebHID, and WebBluetooth browser APIs.
// Defined locally so builds succeed across TypeScript versions without external @types packages.

export interface USBDeviceLike {
  vendorId: number;
  productId: number;
  manufacturerName?: string;
  productName?: string;
  serialNumber?: string;
  deviceClass?: number;
  usbVersionMajor?: number;
  usbVersionMinor?: number;
  opened?: boolean;
}

export interface USBConnectionEventLike extends Event {
  device: USBDeviceLike;
}

export interface USBManagerLike extends EventTarget {
  getDevices(): Promise<USBDeviceLike[]>;
  requestDevice(options: { filters: Array<{ vendorId?: number; productId?: number }> }): Promise<USBDeviceLike>;
}

export interface SerialPortInfoLike {
  usbVendorId?: number;
  usbProductId?: number;
}

export interface SerialOpenOptionsLike {
  baudRate: number;
  dataBits?: 7 | 8;
  stopBits?: 1 | 2;
  parity?: 'none' | 'even' | 'odd';
}

export interface SerialPortLike extends EventTarget {
  getInfo(): SerialPortInfoLike;
  open?(options: SerialOpenOptionsLike): Promise<void>;
  close?(): Promise<void>;
  readable?: ReadableStream<Uint8Array> | null;
  writable?: WritableStream<Uint8Array> | null;
}

export interface SerialManagerLike extends EventTarget {
  getPorts(): Promise<SerialPortLike[]>;
  requestPort(options?: { filters?: Array<{ usbVendorId?: number; usbProductId?: number }> }): Promise<SerialPortLike>;
}

export interface HIDDeviceLike {
  vendorId: number;
  productId: number;
  productName?: string;
  opened?: boolean;
  collections?: Array<{ usagePage?: number; usage?: number }>;
}

export interface HIDConnectionEventLike extends Event {
  device: HIDDeviceLike;
}

export interface HIDManagerLike extends EventTarget {
  getDevices(): Promise<HIDDeviceLike[]>;
  requestDevice(options: { filters: Array<{ vendorId?: number; productId?: number }> }): Promise<HIDDeviceLike[]>;
}

export interface BluetoothCharacteristicLike {
  readValue(): Promise<DataView>;
}

export interface BluetoothServiceLike {
  getCharacteristic(uuid: string | number): Promise<BluetoothCharacteristicLike>;
}

export interface BluetoothRemoteGATTServerLike {
  connected: boolean;
  connect(): Promise<BluetoothRemoteGATTServerLike>;
  disconnect(): void;
  getPrimaryService(uuid: string | number): Promise<BluetoothServiceLike>;
}

export interface BluetoothDeviceLike extends EventTarget {
  id: string;
  name?: string;
  gatt?: BluetoothRemoteGATTServerLike;
}

export interface BluetoothManagerLike {
  getAvailability?(): Promise<boolean>;
  requestDevice(options: {
    acceptAllDevices?: boolean;
    filters?: Array<{ name?: string; namePrefix?: string; services?: Array<string | number> }>;
    optionalServices?: Array<string | number>;
  }): Promise<BluetoothDeviceLike>;
}

export interface NavigatorWithHardware {
  usb?: USBManagerLike;
  serial?: SerialManagerLike;
  hid?: HIDManagerLike;
  bluetooth?: BluetoothManagerLike;
}

export type TransportType = 'usb' | 'serial' | 'hid' | 'bluetooth';

export type DeviceHealthStatus = 'connected' | 'warning' | 'disconnected';

export type IssueCode =
  | 'healthy'
  | 'flaky_cable'
  | 'charge_only_cable'
  | 'power_brownout'
  | 'driver_or_permission'
  | 'disconnected_idle'
  | 'browser_unsupported';

export type DemoScenarioId = 'all_demo' | 'flaky_serial' | 'charge_only' | 'power_brownout';

export interface DeviceRecord {
  id: string;
  name: string;
  manufacturer: string;
  productName: string;
  serialNumber?: string;
  vendorId?: number;
  productId?: number;
  transport: TransportType;
  status: DeviceHealthStatus;
  connected: boolean;
  disconnectCount: number;
  lastEventAt: number;
  lastEventType: HardwareEventType;
  isSimulated: boolean;
  /** Optional hint used strictly for simulated failure modes (never shown as fake telemetry). */
  simulatedFault?: 'flaky_cable' | 'charge_only_cable' | 'power_brownout' | 'driver_or_permission';
  apiPermissionState: 'granted' | 'prompt' | 'denied' | 'unsupported';
  busNote?: string;
  bleId?: string;
  batteryLevel?: number | null;
}

export type HardwareEventType = 'connect' | 'disconnect' | 'warning' | 'error' | 'scan';

export interface HardwareEvent {
  id: string;
  deviceId?: string;
  deviceName: string;
  transport: TransportType | 'system';
  type: HardwareEventType;
  message: string;
  timestamp: number;
  isSimulated: boolean;
}

export interface ApiSupportEntry {
  api: TransportType;
  label: string;
  available: boolean;
  reason: string;
}

export interface FixStep {
  id: string;
  title: string;
  detail: string;
}

export interface DeviceDiagnosis {
  status: DeviceHealthStatus;
  issueCode: IssueCode;
  headline: string;
  summary: string;
  likelyCause: string;
  apiAccessLabel: string;
  apiAccessOk: boolean;
  isFlapping: boolean;
  recentDisconnects: number;
  checklist: FixStep[];
}

export interface EnvironmentInfo {
  browserName: string;
  osName: string;
  userAgent: string;
  secureContext: boolean;
  isEmbeddedIframe: boolean;
}

export interface DiagnosticReport {
  generatedAt: string;
  mode: 'live' | 'demo';
  environment: EnvironmentInfo;
  apiSupport: ApiSupportEntry[];
  summary: {
    totalDevices: number;
    connectedCount: number;
    warningCount: number;
    disconnectedCount: number;
    totalDisconnectEvents: number;
    flappingDevices: number;
  };
  devices: Array<{
    name: string;
    manufacturer: string;
    productName: string;
    transport: TransportType;
    vidPid: string;
    status: DeviceHealthStatus;
    disconnectCount: number;
    issueCode: IssueCode;
    likelyCause: string;
    lastEventAt: string;
    simulated: boolean;
  }>;
  recentEvents: Array<{
    timestamp: string;
    type: HardwareEventType;
    transport: TransportType | 'system';
    deviceName: string;
    message: string;
    simulated: boolean;
  }>;
}
