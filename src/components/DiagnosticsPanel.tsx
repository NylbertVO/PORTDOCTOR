import { useEffect, useState } from 'react';
import {
  Battery,
  Bluetooth,
  Cable,
  Check,
  CheckSquare,
  Copy,
  Cpu,
  ExternalLink,
  Printer,
  RotateCcw,
  Save,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Square,
  Stethoscope,
  Tag,
  ZapOff,
} from 'lucide-react';
import type { DeviceRecord, HardwareEvent } from '../types/hardware';
import {
  classifyDeviceHealth,
  formatCompactSummary,
  formatEventTime,
  formatVidPid,
} from '../utils/diagnostics';
import { lookupUsbChipset } from '../data/usbVendors';
import {
  getDeviceProfile,
  getDisplayDeviceName,
  profileKeyForDevice,
  type DeviceProfileMap,
} from '../utils/deviceProfiles';
import type { StabilityTestResult } from '../utils/serialUtils';
import {
  shouldShowSafeReset,
  type OsDeviceTelemetry,
} from '../utils/companionAgent';
import { StatusIndicator } from './StatusIndicator';
import { OsQuickFixesCard } from './OsQuickFixesCard';
import { StabilityTestCard } from './StabilityTestCard';
import { SafeResetCard } from './SafeResetCard';

interface DiagnosticsPanelProps {
  device: DeviceRecord | null;
  events: HardwareEvent[];
  profiles: DeviceProfileMap;
  detectedOsName: string;
  disconnectsIn60s: number;
  stabilityResult: StabilityTestResult | null;
  osTelemetry?: OsDeviceTelemetry | null;
  checkedStepKeys: Record<string, boolean>;
  onToggleStep: (stepKey: string) => void;
  onResetChecklist: (deviceId: string) => void;
  onSaveProfile: (device: DeviceRecord, nickname: string, notes: string) => void;
  onStabilityComplete: (deviceId: string, result: StabilityTestResult) => void;
  onPrintCard: () => void;
  onCopyShareLink?: () => Promise<void> | void;
  onSimulateFlap?: (deviceId: string) => void;
  onSimulateReconnect?: (deviceId: string) => void;
}

export function DiagnosticsPanel({
  device,
  events,
  profiles,
  detectedOsName,
  disconnectsIn60s,
  stabilityResult,
  osTelemetry,
  checkedStepKeys,
  onToggleStep,
  onResetChecklist,
  onSaveProfile,
  onStabilityComplete,
  onPrintCard,
  onCopyShareLink,
  onSimulateFlap,
  onSimulateReconnect,
}: DiagnosticsPanelProps) {
  const [summaryCopied, setSummaryCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [nicknameDraft, setNicknameDraft] = useState('');
  const [notesDraft, setNotesDraft] = useState('');
  const [profileSaved, setProfileSaved] = useState(false);

  useEffect(() => {
    if (!device) {
      setNicknameDraft('');
      setNotesDraft('');
      return;
    }
    const existing = getDeviceProfile(device, profiles);
    setNicknameDraft(existing?.nickname ?? '');
    setNotesDraft(existing?.notes ?? '');
    setProfileSaved(false);
  }, [device?.id, profiles]);

  if (!device) {
    return (
      <section
        id="diagnostics"
        aria-labelledby="diagnostics-heading"
        className="scroll-mt-20 rounded-xl border border-[#1E2734] bg-[#11161E] p-6 flex flex-col justify-center min-h-[280px]"
      >
        <div className="flex items-center gap-2.5 text-[#94A3B8]">
          <Stethoscope className="w-5 h-5 shrink-0" aria-hidden="true" />
          <h2 id="diagnostics-heading" className="text-lg font-semibold text-[#F1F5F9]">
            Connection Doctor
          </h2>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-[#8292A7]">
          Select any device from the list to inspect browser API permissions, chipset &amp; driver
          quirks, saved bench notes, stability benchmarking, OS quick-fix commands, and printable
          diagnostic cards.
        </p>
      </section>
    );
  }

  const diagnosis = classifyDeviceHealth(device, events);
  const chipset = lookupUsbChipset(device.vendorId, device.productId);
  const displayName = getDisplayDeviceName(device, profiles);
  const profileKey = profileKeyForDevice(device);
  const deviceEvents = events.filter((e) => e.deviceId === device.id).slice(0, 10).reverse();
  const completedCount = diagnosis.checklist.filter(
    (step) => checkedStepKeys[`${device.id}:${step.id}`],
  ).length;

  const handleCopyCompactSummary = async () => {
    const snippet = formatCompactSummary({
      device: { ...device, name: displayName },
      diagnosis,
      chipset,
      disconnectsIn60s,
    });
    try {
      await navigator.clipboard.writeText(snippet);
    } catch {
      const area = document.createElement('textarea');
      area.value = snippet;
      area.setAttribute('readonly', 'true');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
    }
    setSummaryCopied(true);
    window.setTimeout(() => setSummaryCopied(false), 2000);
  };

  const handleSaveProfileSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveProfile(device, nicknameDraft, notesDraft);
    setProfileSaved(true);
    window.setTimeout(() => setProfileSaved(false), 1800);
  };

  return (
    <section
      id="diagnostics"
      aria-labelledby="diagnostics-heading"
      className="scroll-mt-20 rounded-xl border border-[#1E2734] bg-[#11161E] flex flex-col"
    >
      {/* Panel Header */}
      <div className="p-5 border-b border-[#1E2734] flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[#94A3B8]">
            <Stethoscope className="w-4 h-4 shrink-0" aria-hidden="true" />
            <h2 id="diagnostics-heading" className="text-lg font-semibold text-[#F1F5F9]">
              Connection Doctor
            </h2>
          </div>
          <StatusIndicator status={diagnosis.status} />
        </div>

        <div className="min-w-0">
          <div className="text-base font-semibold text-[#F1F5F9] truncate">{displayName}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#8292A7] font-mono tabular-nums">
            <span>
              {device.transport === 'bluetooth' && device.bleId
                ? `BLE ID: ${device.bleId}`
                : formatVidPid(device.vendorId, device.productId)}
            </span>
            <span className="text-[#475569]" aria-hidden="true">·</span>
            <span className="font-sans">
              {device.transport === 'bluetooth' ? 'BLUETOOTH LE' : device.transport.toUpperCase()}
            </span>
            {displayName !== device.name && (
              <>
                <span className="text-[#475569]" aria-hidden="true">·</span>
                <span className="font-sans text-[#94A3B8]">{device.name}</span>
              </>
            )}
            {device.busNote && (
              <>
                <span className="text-[#475569]" aria-hidden="true">·</span>
                <span className="font-sans text-[#94A3B8]">{device.busNote}</span>
              </>
            )}
          </div>
          {device.transport === 'bluetooth' && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-200">
                <Bluetooth className="w-3 h-3 shrink-0" aria-hidden="true" />
                GATT Peripheral
              </span>
              {device.batteryLevel != null && (
                <span className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-200 tabular-nums">
                  <Battery className="w-3 h-3 shrink-0" aria-hidden="true" />
                  Battery Level: {device.batteryLevel}%
                </span>
              )}
            </div>
          )}
        </div>

        {/* OS-Level Deep Scan Badges */}
        {osTelemetry && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {osTelemetry.comPort && (
              <span className="inline-flex items-center gap-1 rounded border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-mono text-[11px] font-medium text-sky-200">
                COM Port Assigned: {osTelemetry.comPort}
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium ${
                osTelemetry.problemCode > 0
                  ? 'border-rose-500/30 bg-rose-500/10 text-rose-200'
                  : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
              }`}
            >
              {osTelemetry.problemCode > 0
                ? `Driver Error: ${osTelemetry.driverStatus}`
                : 'Driver: OK (No error)'}
            </span>
            {osTelemetry.selectiveSuspend !== 'unknown' && (
              <span
                className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium ${
                  osTelemetry.selectiveSuspend === 'enabled'
                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                    : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                }`}
              >
                USB Selective Suspend:{' '}
                {osTelemetry.selectiveSuspend === 'enabled' ? 'Enabled' : 'Disabled'}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Built-in VID/PID Chipset & Driver Lookup */}
      {chipset && (
        <div className="p-5 border-b border-[#1E2734] bg-[#0D131C]/70 space-y-2.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0">
              <Cpu className="w-4 h-4 mt-0.5 text-sky-400 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#F1F5F9]">{chipset.chipsetName}</div>
                <div className="text-xs text-[#8292A7]">
                  {chipset.vendorName}
                  <span className="mx-1.5 text-[#475569]" aria-hidden="true">·</span>
                  <span>{chipset.category}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0 text-xs">
              <a
                href={chipset.referenceUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Look up ${chipset.vendorId}${chipset.productId ? `:${chipset.productId}` : ''} on DeviceHunt`}
                className="inline-flex items-center gap-1 font-medium text-sky-400 hover:text-sky-300 whitespace-nowrap transition-colors"
              >
                <span>VID/PID Ref</span>
                <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
              </a>
              <a
                href={chipset.searchQuery}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Search drivers for ${chipset.chipsetName}`}
                className="inline-flex items-center gap-1 font-medium text-[#94A3B8] hover:text-[#F1F5F9] whitespace-nowrap transition-colors"
              >
                <span>Driver Search</span>
                <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
              </a>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-[#CBD5E1]">
            <span className="font-semibold text-amber-300">Driver quirk: </span>
            {chipset.driverQuirk}
          </p>
        </div>
      )}

      {/* Diagnosis Summary */}
      <div className="p-5 border-b border-[#1E2734] space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-[#F1F5F9]">{diagnosis.headline}</h3>
          <p className="mt-1 text-sm leading-relaxed text-[#94A3B8]">{diagnosis.summary}</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg bg-[#0C1118] border border-[#1E2734] p-3.5">
            <div className="flex items-center gap-2 text-xs font-medium text-[#8292A7]">
              {diagnosis.apiAccessOk ? (
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
              ) : (
                <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
              )}
              <span>API / Browser Access</span>
            </div>
            <p className="mt-1.5 text-xs font-semibold text-[#F1F5F9]">
              {diagnosis.apiAccessLabel}
            </p>
          </div>

          <div className="rounded-lg bg-[#0C1118] border border-[#1E2734] p-3.5">
            <div className="text-xs font-medium text-[#8292A7]">Disconnects Recorded</div>
            <p className="mt-1.5 font-mono text-xs font-semibold tabular-nums text-[#F1F5F9]">
              {device.disconnectCount} total
              <span className="mx-1.5 text-[#475569]" aria-hidden="true">·</span>
              <span
                className={
                  disconnectsIn60s >= 2
                    ? 'text-rose-400'
                    : diagnosis.isFlapping
                      ? 'text-amber-400'
                      : 'text-[#94A3B8]'
                }
              >
                {disconnectsIn60s >= 2
                  ? `${disconnectsIn60s} in 60s`
                  : `${diagnosis.recentDisconnects} in 2m`}
              </span>
            </p>
          </div>
        </div>

        <div className="text-xs leading-relaxed text-[#CBD5E1] pt-1">
          <span className="font-semibold text-[#F1F5F9]">Likely cause: </span>
          {diagnosis.likelyCause}
        </div>

        {/* Real Event-Driven Stability Strip */}
        {deviceEvents.length > 0 && (
          <div className="pt-1">
            <div className="flex items-center justify-between text-xs text-[#8292A7] mb-2">
              <span>Event stability sequence</span>
              <span className="font-mono tabular-nums">
                {deviceEvents.length} recent {deviceEvents.length === 1 ? 'event' : 'events'}
              </span>
            </div>
            <div
              className="flex items-end gap-1.5 h-8"
              role="img"
              aria-label={`Event history for ${displayName}: ${deviceEvents.map((e) => e.type).join(', ')}`}
            >
              {deviceEvents.map((evt) => {
                const colorClass =
                  evt.type === 'connect'
                    ? 'bg-emerald-500/80 h-7'
                    : evt.type === 'warning'
                      ? 'bg-amber-500/80 h-5'
                      : 'bg-rose-500/85 h-3';
                return (
                  <div
                    key={evt.id}
                    title={`${formatEventTime(evt.timestamp)} · ${evt.type.toUpperCase()}: ${evt.message}`}
                    className={`flex-1 max-w-[32px] rounded-sm transition-colors ${colorClass}`}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Action Row: Copy Compact 5-Line Summary + Print Card + Simulation Triggers */}
        <div className="flex flex-wrap items-center gap-2 pt-2">
          <button
            type="button"
            onClick={handleCopyCompactSummary}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#2B394D] bg-[#161D27] px-2.5 py-1.5 text-xs font-medium text-[#F1F5F9] whitespace-nowrap transition-colors hover:bg-[#1E293B]"
          >
            {summaryCopied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                <span className="text-emerald-400">Copied Summary</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Copy Compact Summary</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onPrintCard}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#2B394D] bg-[#161D27] px-2.5 py-1.5 text-xs font-medium text-[#F1F5F9] whitespace-nowrap transition-colors hover:bg-[#1E293B]"
          >
            <Printer className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Print Card</span>
          </button>

          {onCopyShareLink && (
            <button
              type="button"
              onClick={async () => {
                await onCopyShareLink();
                setLinkCopied(true);
                window.setTimeout(() => setLinkCopied(false), 2000);
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1.5 text-xs font-medium text-sky-200 whitespace-nowrap transition-colors hover:bg-sky-500/20"
            >
              {linkCopied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                  <span className="text-emerald-300">Link Copied</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Copy Shareable Link</span>
                </>
              )}
            </button>
          )}

          {device.isSimulated && onSimulateFlap && onSimulateReconnect && (
            <>
              <button
                type="button"
                onClick={() => onSimulateFlap(device.id)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs font-medium text-amber-200 whitespace-nowrap transition-colors hover:bg-amber-500/20"
              >
                <ZapOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Simulate Drop / Flap</span>
              </button>
              {!device.connected && (
                <button
                  type="button"
                  onClick={() => onSimulateReconnect(device.id)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-200 whitespace-nowrap transition-colors hover:bg-emerald-500/20"
                >
                  <Cable className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Simulate Reconnect</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Persistent Device Profile & Notes (localStorage keyed by VID:PID) */}
      <form onSubmit={handleSaveProfileSubmit} className="p-5 border-b border-[#1E2734] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[#94A3B8]">
            <Tag className="w-4 h-4 shrink-0" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-[#F1F5F9]">Saved Device Profile</h3>
          </div>
          <span className="font-mono text-[11px] text-[#64748B] tabular-nums">{profileKey}</span>
        </div>

        <div className="space-y-2.5">
          <div>
            <label htmlFor="profile-nickname" className="block text-xs text-[#8292A7] mb-1">
              Custom Nickname
            </label>
            <input
              id="profile-nickname"
              type="text"
              value={nicknameDraft}
              onChange={(e) => setNicknameDraft(e.target.value)}
              placeholder="e.g. Shop FTDI Programmer, Bench ESP32"
              className="min-h-[38px] w-full rounded-lg border border-[#1E2734] bg-[#0C1118] px-3 py-1.5 text-xs text-[#F1F5F9] placeholder-[#64748B] focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="profile-notes" className="block text-xs text-[#8292A7] mb-1">
              Bench Notes
            </label>
            <textarea
              id="profile-notes"
              rows={2}
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              placeholder="e.g. Use 115200 baud, rear USB-A port only"
              className="w-full rounded-lg border border-[#1E2734] bg-[#0C1118] px-3 py-2 text-xs text-[#F1F5F9] placeholder-[#64748B] focus:border-sky-400 focus:outline-none resize-y"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#64748B]">
              Saved locally by VID:PID in this browser.
            </span>
            <button
              type="submit"
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#2B394D] bg-[#161D27] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] whitespace-nowrap transition-colors hover:bg-[#1E293B]"
            >
              {profileSaved ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                  <span className="text-emerald-400">Saved</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Save Profile</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      {/* Connection Stability Benchmark / Stress Test */}
      <StabilityTestCard
        device={device}
        deviceDisplayName={displayName}
        lastResult={stabilityResult}
        onComplete={onStabilityComplete}
      />

      {/* Actionable Ordered Fix Steps Checklist */}
      <div className="p-5 border-t border-[#1E2734] flex flex-col">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-semibold text-[#F1F5F9]">Actionable Fix Steps</h3>
            <p className="text-xs text-[#8292A7] tabular-nums">
              {completedCount} of {diagnosis.checklist.length} steps checked
            </p>
          </div>
          {completedCount > 0 && (
            <button
              type="button"
              onClick={() => onResetChecklist(device.id)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#F1F5F9] whitespace-nowrap transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
        </div>

        <ol className="divide-y divide-[#1E2734]">
          {diagnosis.checklist.map((step, index) => {
            const key = `${device.id}:${step.id}`;
            const checked = Boolean(checkedStepKeys[key]);
            return (
              <li key={key} className="py-3 first:pt-1 last:pb-1">
                <button
                  type="button"
                  onClick={() => onToggleStep(key)}
                  aria-pressed={checked}
                  className="w-full text-left flex items-start gap-3 group rounded-md focus-visible:outline-sky-400"
                >
                  {checked ? (
                    <CheckSquare
                      className="w-4 h-4 mt-0.5 text-emerald-400 shrink-0"
                      aria-hidden="true"
                    />
                  ) : (
                    <Square
                      className="w-4 h-4 mt-0.5 text-[#64748B] group-hover:text-[#94A3B8] shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <div className="min-w-0">
                    <div
                      className={`text-sm font-medium transition-colors ${
                        checked ? 'text-[#64748B] line-through' : 'text-[#F1F5F9]'
                      }`}
                    >
                      <span className="font-mono text-xs text-[#8292A7] mr-1.5 tabular-nums">
                        {index + 1}.
                      </span>
                      {step.title}
                    </div>
                    <p
                      className={`mt-1 text-xs leading-relaxed ${
                        checked ? 'text-[#526074]' : 'text-[#8292A7]'
                      }`}
                    >
                      {step.detail}
                    </p>
                  </div>
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Automated Safe Reset PowerShell Guidance Card */}
      {shouldShowSafeReset({
        problemCode: osTelemetry?.problemCode,
        isFlapping: diagnosis.isFlapping,
        disconnectCount: device.disconnectCount,
      }) && (
        <SafeResetCard
          vendorId={device.vendorId}
          productId={device.productId}
          problemCode={osTelemetry?.problemCode}
          driverStatus={osTelemetry?.driverStatus}
        />
      )}

      {/* Copyable OS Quick-Fix Commands */}
      <OsQuickFixesCard
        vendorId={device.vendorId}
        productId={device.productId}
        transport={device.transport}
        detectedOsName={detectedOsName}
      />
    </section>
  );
}
