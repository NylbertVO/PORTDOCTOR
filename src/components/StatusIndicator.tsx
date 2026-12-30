import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import type { DeviceHealthStatus } from '../types/hardware';

interface StatusIndicatorProps {
  status: DeviceHealthStatus;
  compact?: boolean;
}

const STATUS_META: Record<
  DeviceHealthStatus,
  {
    label: string;
    textClass: string;
    dotClass: string;
    Icon: typeof CheckCircle2;
  }
> = {
  connected: {
    label: 'Connected',
    textClass: 'text-emerald-400',
    dotClass: 'bg-emerald-400 status-glow-emerald',
    Icon: CheckCircle2,
  },
  warning: {
    label: 'Warning',
    textClass: 'text-amber-400',
    dotClass: 'bg-amber-400 status-glow-amber',
    Icon: AlertTriangle,
  },
  disconnected: {
    label: 'Disconnected',
    textClass: 'text-rose-400',
    dotClass: 'bg-rose-400 status-glow-rose',
    Icon: XCircle,
  },
};

export function StatusIndicator({ status, compact = false }: StatusIndicatorProps) {
  const { label, textClass, dotClass, Icon } = STATUS_META[status];

  return (
    <span
      className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 text-xs font-medium ${textClass}`}
      aria-label={`Status: ${label}`}
    >
      <span className={`w-2 h-2 rounded-full shrink-0 ${dotClass}`} aria-hidden="true" />
      {!compact && <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
      <span>{label}</span>
    </span>
  );
}
