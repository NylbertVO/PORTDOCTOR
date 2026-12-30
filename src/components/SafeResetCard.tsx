import { useState } from 'react';
import { AlertTriangle, Check, Copy, RotateCcw } from 'lucide-react';
import { buildSafeResetCommands } from '../utils/companionAgent';

interface SafeResetCardProps {
  vendorId?: number;
  productId?: number;
  problemCode?: number;
  driverStatus?: string;
}

export function SafeResetCard({
  vendorId,
  productId,
  problemCode,
  driverStatus,
}: SafeResetCardProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const commands = buildSafeResetCommands({ vendorId, productId, problemCode });

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', 'true');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
    }
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
  };

  return (
    <div className="p-5 border-t border-[#1E2734] bg-[#141118]/40 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <RotateCcw className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-[#F1F5F9]">Safe Reset Guidance</h3>
        </div>
        <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-200">
          <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
          Run as Administrator
        </span>
      </div>

      <p className="text-xs text-[#94A3B8] leading-relaxed">
        {problemCode && problemCode > 0
          ? `Windows reported ${driverStatus || `Code ${problemCode}`}. Use these scoped PowerShell commands to inspect and safely reset only this device.`
          : 'Repeated disconnects detected. Close any open serial monitors first, then run these scoped PowerShell commands to cycle the USB device stack.'}
      </p>

      <div className="space-y-2.5">
        {commands.map((item) => {
          const isCopied = copiedId === item.id;
          return (
            <div
              key={item.id}
              className="rounded-lg border border-[#2A2633] bg-[#0C1118] p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#E2E8F0]">{item.title}</span>
                <button
                  type="button"
                  onClick={() => handleCopy(item.id, item.command)}
                  aria-label={`Copy ${item.title}`}
                  className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-[#2B394D] bg-[#161D27] px-2 py-1 text-[11px] font-medium text-[#CBD5E1] hover:bg-[#1E293B] hover:text-[#F1F5F9] whitespace-nowrap transition-colors"
                >
                  {isCopied ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400 shrink-0" aria-hidden="true" />
                      <span className="text-emerald-400">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="overflow-x-auto rounded bg-[#090C10] border border-[#1E2734] px-2.5 py-2 font-mono text-[11px] text-amber-100/90 leading-relaxed whitespace-pre-wrap break-words">
                {item.command}
              </pre>
              <p className="text-[11px] text-[#8292A7] leading-relaxed">{item.note}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
