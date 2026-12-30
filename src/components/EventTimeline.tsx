import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Link2,
  Link2Off,
  Search,
  Trash2,
  ZapOff,
} from 'lucide-react';
import type { DeviceRecord, HardwareEvent, HardwareEventType } from '../types/hardware';
import { formatEventTime } from '../utils/diagnostics';
import { getDisplayDeviceName, type DeviceProfileMap } from '../utils/deviceProfiles';

interface EventTimelineProps {
  events: HardwareEvent[];
  devices: DeviceRecord[];
  profiles: DeviceProfileMap;
  totalDisconnects: number;
  isDemoMode: boolean;
  onClearLog: () => void;
  onSimulateBurst: () => void;
  onSimulateBrownout: () => void;
}

type EventFilter = 'all' | 'connect' | 'disconnect' | 'issues';

const EVENT_META: Record<
  HardwareEventType,
  { label: string; colorClass: string; Icon: typeof Activity }
> = {
  connect: { label: 'Connect', colorClass: 'text-emerald-400', Icon: Link2 },
  disconnect: { label: 'Disconnect', colorClass: 'text-rose-400', Icon: Link2Off },
  warning: { label: 'Warning', colorClass: 'text-amber-400', Icon: AlertTriangle },
  error: { label: 'Error', colorClass: 'text-rose-400', Icon: AlertTriangle },
  scan: { label: 'Scan', colorClass: 'text-sky-400', Icon: Search },
};

const FILTER_OPTIONS: Array<{ id: EventFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'connect', label: 'Connect' },
  { id: 'disconnect', label: 'Disconnect' },
  { id: 'issues', label: 'Warnings & Errors' },
];

export function EventTimeline({
  events,
  devices,
  profiles,
  totalDisconnects,
  isDemoMode,
  onClearLog,
  onSimulateBurst,
  onSimulateBrownout,
}: EventTimelineProps) {
  const [filter, setFilter] = useState<EventFilter>('all');

  const deviceById = new Map(devices.map((d) => [d.id, d]));

  const visibleEvents = events.filter((event) => {
    if (filter === 'all') return true;
    if (filter === 'issues') return event.type === 'warning' || event.type === 'error';
    return event.type === filter;
  });

  return (
    <section
      id="timeline"
      aria-labelledby="timeline-heading"
      className="scroll-mt-20 rounded-xl border border-[#1E2734] bg-[#11161E]"
    >
      <div className="p-5 border-b border-[#1E2734] flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 id="timeline-heading" className="text-lg font-semibold text-[#F1F5F9]">
            Disconnect &amp; Event Timeline
          </h2>
          <p className="mt-0.5 text-xs text-[#8292A7] tabular-nums">
            {events.length} logged {events.length === 1 ? 'event' : 'events'}
            <span className="mx-1.5 text-[#475569]" aria-hidden="true">·</span>
            <span className={totalDisconnects >= 3 ? 'text-amber-400 font-medium' : ''}>
              {totalDisconnects} total {totalDisconnects === 1 ? 'disconnect' : 'disconnects'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isDemoMode && (
            <>
              <button
                type="button"
                onClick={onSimulateBurst}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-200 whitespace-nowrap transition-colors hover:bg-amber-500/20"
              >
                <Activity className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Simulate Flap</span>
              </button>
              <button
                type="button"
                onClick={onSimulateBrownout}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-200 whitespace-nowrap transition-colors hover:bg-rose-500/20"
              >
                <ZapOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Trigger Brownout</span>
              </button>
            </>
          )}

          <div
            role="group"
            aria-label="Filter event timeline"
            className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[#0C1118] border border-[#1E2734] p-1"
          >
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFilter(opt.id)}
                  className={`min-h-[34px] rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[#1E293B] text-[#F1F5F9]'
                      : 'text-[#8292A7] hover:text-[#F1F5F9]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {events.length > 0 && (
            <button
              type="button"
              onClick={onClearLog}
              aria-label="Clear event log"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#1E2734] bg-[#0C1118] px-3 py-1.5 text-xs font-medium text-[#94A3B8] whitespace-nowrap transition-colors hover:border-[#2B394D] hover:text-[#F1F5F9]"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {visibleEvents.length === 0 ? (
        <div className="px-6 py-10 text-center text-sm text-[#8292A7]">
          {events.length === 0
            ? 'Listening for WebUSB, WebSerial, WebHID, and WebBluetooth connect/disconnect events. Plug or unplug a device, or enable Demo Mode to simulate activity.'
            : 'No events match this filter.'}
        </div>
      ) : (
        <div className="max-h-[440px] overflow-y-auto divide-y divide-[#1E2734]">
          {visibleEvents.map((event) => {
            const { label, colorClass, Icon } = EVENT_META[event.type];
            const linkedDevice = event.deviceId ? deviceById.get(event.deviceId) : undefined;
            const resolvedName = linkedDevice
              ? getDisplayDeviceName(linkedDevice, profiles)
              : event.deviceName;
            return (
              <div
                key={event.id}
                className="flex flex-col gap-1.5 px-5 py-3 text-xs sm:flex-row sm:items-center sm:gap-4 hover:bg-[#151C26]/70 transition-colors"
              >
                <span className="font-mono text-[#8292A7] tabular-nums whitespace-nowrap sm:w-[74px] shrink-0">
                  {formatEventTime(event.timestamp)}
                </span>

                <span
                  className={`inline-flex items-center gap-1.5 font-medium whitespace-nowrap sm:w-[100px] shrink-0 ${colorClass}`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </span>

                <span className="font-semibold text-[#F1F5F9] sm:w-[200px] truncate shrink-0">
                  {resolvedName}
                </span>

                <span className="text-[#94A3B8] leading-relaxed flex-1 min-w-0">
                  {event.message}
                </span>

                <span className="font-mono text-[11px] uppercase tracking-wider text-[#64748B] whitespace-nowrap shrink-0">
                  {event.transport}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
