import { Battery, Bluetooth, Cable, ChevronRight, Cpu, FlaskConical, Search, Usb } from 'lucide-react';
import type { DeviceRecord, HardwareEvent, TransportType } from '../types/hardware';
import {
  classifyDeviceHealth,
  filterDevices,
  formatEventTime,
  formatRelativeTime,
  formatVidPid,
} from '../utils/diagnostics';
import { lookupUsbChipset } from '../data/usbVendors';
import { getDisplayDeviceName, type DeviceProfileMap } from '../utils/deviceProfiles';
import { StatusIndicator } from './StatusIndicator';

export type DeviceFilterType = 'all' | TransportType | 'issues';

interface DeviceDashboardProps {
  devices: DeviceRecord[];
  events: HardwareEvent[];
  profiles: DeviceProfileMap;
  selectedDeviceId: string | null;
  filterType: DeviceFilterType;
  searchQuery: string;
  isDemoMode: boolean;
  onSelectDevice: (id: string) => void;
  onFilterChange: (filter: DeviceFilterType) => void;
  onSearchChange: (query: string) => void;
  onEnableDemo: () => void;
  onScanUsb: () => void;
}

const FILTER_TABS: Array<{ id: DeviceFilterType; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'issues', label: 'Issues' },
  { id: 'usb', label: 'USB' },
  { id: 'serial', label: 'Serial' },
  { id: 'hid', label: 'HID' },
  { id: 'bluetooth', label: 'BLE' },
];

function transportLabel(transport: TransportType): string {
  if (transport === 'usb') return 'USB';
  if (transport === 'serial') return 'Serial';
  if (transport === 'bluetooth') return 'BLE';
  return 'HID';
}

function TransportIcon({ transport }: { transport: TransportType }) {
  if (transport === 'serial') {
    return <Cable className="w-4 h-4 text-[#8292A7] shrink-0" aria-hidden="true" />;
  }
  if (transport === 'hid') {
    return <Cpu className="w-4 h-4 text-[#8292A7] shrink-0" aria-hidden="true" />;
  }
  if (transport === 'bluetooth') {
    return <Bluetooth className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />;
  }
  return <Usb className="w-4 h-4 text-[#8292A7] shrink-0" aria-hidden="true" />;
}

export function DeviceDashboard({
  devices,
  events,
  profiles,
  selectedDeviceId,
  filterType,
  searchQuery,
  isDemoMode,
  onSelectDevice,
  onFilterChange,
  onSearchChange,
  onEnableDemo,
  onScanUsb,
}: DeviceDashboardProps) {
  const filtered = filterDevices(devices, filterType, searchQuery, events);

  return (
    <section
      id="devices"
      aria-labelledby="devices-heading"
      className="scroll-mt-20 rounded-xl border border-[#1E2734] bg-[#11161E] flex flex-col"
    >
      {/* Header & Controls */}
      <div className="p-5 border-b border-[#1E2734] flex flex-col gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="devices-heading" className="text-lg font-semibold text-[#F1F5F9]">
            Connected Devices
          </h2>
          <span className="text-xs text-[#8292A7] tabular-nums">
            {devices.length} {devices.length === 1 ? 'device' : 'devices'}
            {isDemoMode ? ' · Simulated' : ' · Authorized'}
          </span>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div
            role="group"
            aria-label="Filter devices"
            className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[#0C1118] border border-[#1E2734] p-1"
          >
            {FILTER_TABS.map((tab) => {
              const active = filterType === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onFilterChange(tab.id)}
                  className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[#1E293B] text-[#F1F5F9]'
                      : 'text-[#8292A7] hover:text-[#F1F5F9]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="relative flex-1 sm:max-w-[240px]">
            <label htmlFor="device-search" className="sr-only">
              Search devices by name or VID/PID
            </label>
            <Search
              className="w-4 h-4 text-[#8292A7] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="device-search"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search name or VID/PID…"
              className="min-h-[40px] w-full rounded-lg border border-[#1E2734] bg-[#0C1118] pl-9 pr-3 py-2 text-xs text-[#F1F5F9] placeholder-[#6B7A90] focus:border-sky-400 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Empty state — no devices authorized yet */}
      {devices.length === 0 ? (
        <div className="px-6 py-12 text-center flex flex-col items-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#1E2734] bg-[#0C1118] text-[#94A3B8]">
            <Usb className="w-5 h-5" aria-hidden="true" />
          </div>
          <h3 className="mt-4 text-base font-semibold text-[#F1F5F9]">
            No hardware devices authorized yet
          </h3>
          <p className="mt-1.5 max-w-md text-sm leading-relaxed text-[#8292A7]">
            Connect a device and click Scan WebUSB, WebSerial, WebHID, or WebBluetooth above—or
            switch on Demo Mode to test flaky cables, charge-only leads, and hub brownouts without
            hardware.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onEnableDemo}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#F1F5F9] px-5 py-2.5 text-sm font-semibold text-[#090C10] whitespace-nowrap transition-colors hover:bg-white"
            >
              <FlaskConical className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Try Demo Scenario</span>
            </button>
            <button
              type="button"
              onClick={onScanUsb}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#2B394D] bg-[#161D27] px-5 py-2.5 text-sm font-medium text-[#F1F5F9] whitespace-nowrap transition-colors hover:bg-[#1E293B]"
            >
              <Usb className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Request USB Device</span>
            </button>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="px-6 py-10 text-center">
          <p className="text-sm text-[#94A3B8]">No devices match your current filter or search.</p>
          <button
            type="button"
            onClick={() => {
              onFilterChange('all');
              onSearchChange('');
            }}
            className="mt-3 text-xs font-medium text-sky-400 hover:text-sky-300 underline underline-offset-4"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="divide-y divide-[#1E2734]">
          {/* Desktop column header */}
          <div className="hidden sm:grid sm:grid-cols-[minmax(0,1fr)_126px_58px_82px_18px] gap-4 px-5 py-2.5 text-xs font-medium text-[#8292A7] bg-[#0C1118]/60">
            <span>Device · VID : PID · Type</span>
            <span>Status</span>
            <span className="text-right">Drops</span>
            <span className="text-right">Last Event</span>
            <span aria-hidden="true" />
          </div>

          {filtered.map((device) => {
            const diagnosis = classifyDeviceHealth(device, events);
            const chipset = lookupUsbChipset(device.vendorId, device.productId);
            const displayName = getDisplayDeviceName(device, profiles);
            const hasNickname = displayName !== device.name;
            const selected = device.id === selectedDeviceId;
            return (
              <button
                key={device.id}
                type="button"
                onClick={() => onSelectDevice(device.id)}
                aria-pressed={selected}
                className={`w-full text-left px-5 py-4 transition-colors focus-visible:outline-inset focus-visible:outline-sky-400 ${
                  selected ? 'bg-[#172130]' : 'hover:bg-[#151C26]'
                }`}
              >
                {/* Desktop Row */}
                <div className="hidden sm:grid sm:grid-cols-[minmax(0,1fr)_126px_58px_82px_18px] items-center gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="mt-0.5 shrink-0">
                      <TransportIcon transport={device.transport} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-1.5 min-w-0">
                        <span className="text-sm font-semibold text-[#F1F5F9] shrink-0 max-w-full truncate">
                          {displayName}
                        </span>
                        {hasNickname && (
                          <span className="text-xs font-normal text-[#8292A7] min-w-0 truncate">
                            ({device.name})
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[#8292A7]">
                        <span className="truncate">
                          {chipset ? chipset.chipsetName : device.manufacturer}
                        </span>
                        <span className="text-[#475569]" aria-hidden="true">·</span>
                        <span className="font-mono text-[#CBD5E1] tabular-nums whitespace-nowrap">
                          {device.transport === 'bluetooth' && device.bleId
                            ? device.bleId
                            : formatVidPid(device.vendorId, device.productId)}
                        </span>
                        <span className="text-[#475569]" aria-hidden="true">·</span>
                        <span className={device.transport === 'bluetooth' ? 'text-sky-300 font-medium whitespace-nowrap' : 'text-[#94A3B8] whitespace-nowrap'}>
                          {transportLabel(device.transport)}
                        </span>
                        {device.batteryLevel != null && (
                          <>
                            <span className="text-[#475569]" aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 font-mono text-emerald-300 whitespace-nowrap tabular-nums">
                              <Battery className="w-3 h-3 shrink-0" aria-hidden="true" />
                              {device.batteryLevel}%
                            </span>
                          </>
                        )}
                      </div>
                      {chipset && (
                        <div className="mt-1 text-[11px] text-amber-300/90 truncate">
                          {chipset.driverQuirk}
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <StatusIndicator status={diagnosis.status} />
                  </div>

                  <span
                    className={`text-right font-mono text-xs tabular-nums ${
                      device.disconnectCount >= 2
                        ? 'text-amber-400 font-semibold'
                        : device.disconnectCount === 1
                          ? 'text-[#CBD5E1]'
                          : 'text-[#8292A7]'
                    }`}
                  >
                    {device.disconnectCount}
                  </span>

                  <span
                    className="text-right font-mono text-xs text-[#8292A7] tabular-nums whitespace-nowrap"
                    title={formatEventTime(device.lastEventAt)}
                  >
                    {formatRelativeTime(device.lastEventAt)}
                  </span>

                  <ChevronRight
                    className={`w-4 h-4 shrink-0 transition-colors ${
                      selected ? 'text-sky-400' : 'text-[#475569]'
                    }`}
                    aria-hidden="true"
                  />
                </div>

                {/* Mobile Stacked Layout */}
                <div className="flex flex-col gap-2.5 sm:hidden">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <TransportIcon transport={device.transport} />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#F1F5F9] truncate">
                          {displayName}
                        </div>
                        <div className="text-xs text-[#8292A7] truncate">
                          {device.manufacturer} · {transportLabel(device.transport)}
                        </div>
                      </div>
                    </div>
                    <StatusIndicator status={diagnosis.status} />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#94A3B8] tabular-nums">
                    <span className="font-mono text-[#CBD5E1]">
                      {device.transport === 'bluetooth' && device.bleId
                        ? device.bleId
                        : formatVidPid(device.vendorId, device.productId)}
                    </span>
                    <span className="inline-flex items-center gap-2 font-mono text-[#8292A7]">
                      {device.batteryLevel != null && (
                        <span className="text-emerald-300">{device.batteryLevel}%</span>
                      )}
                      <span>
                        {device.disconnectCount} drops · {formatRelativeTime(device.lastEventAt)}
                      </span>
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
