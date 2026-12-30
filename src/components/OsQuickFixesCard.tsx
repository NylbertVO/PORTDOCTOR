import { useState } from 'react';
import { Check, Copy, Terminal } from 'lucide-react';
import { getOsQuickFixCommands } from '../data/usbVendors';
import type { TransportType } from '../types/hardware';

type OsTab = 'windows' | 'macos' | 'linux';

interface OsQuickFixesCardProps {
  vendorId?: number;
  productId?: number;
  transport: TransportType;
  detectedOsName: string;
}

function inferDefaultOsTab(osName: string): OsTab {
  const lower = osName.toLowerCase();
  if (lower.includes('win')) return 'windows';
  if (lower.includes('mac')) return 'macos';
  return 'linux';
}

const OS_TABS: Array<{ id: OsTab; label: string }> = [
  { id: 'windows', label: 'Windows' },
  { id: 'macos', label: 'macOS' },
  { id: 'linux', label: 'Linux' },
];

export function OsQuickFixesCard({
  vendorId,
  productId,
  transport,
  detectedOsName,
}: OsQuickFixesCardProps) {
  const [activeOs, setActiveOs] = useState<OsTab>(() => inferDefaultOsTab(detectedOsName));
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const commandMap = getOsQuickFixCommands({ vendorId, productId, transport });
  const commands = commandMap[activeOs];

  const handleCopyCommand = async (key: string, text: string) => {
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
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  return (
    <div className="p-5 border-t border-[#1E2734]">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3.5">
        <div className="flex items-center gap-2 text-[#94A3B8]">
          <Terminal className="w-4 h-4 shrink-0" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-[#F1F5F9]">Quick Fixes</h3>
        </div>

        <div
          role="tablist"
          aria-label="Operating system quick fixes"
          className="inline-flex items-center gap-1 rounded-lg bg-[#0C1118] border border-[#1E2734] p-1"
        >
          {OS_TABS.map((tab) => {
            const active = activeOs === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveOs(tab.id)}
                className={`min-h-[30px] rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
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
      </div>

      <div className="space-y-3">
        {commands.map((item, idx) => {
          const key = `${activeOs}-${idx}`;
          const isCopied = copiedKey === key;
          return (
            <div key={key} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#CBD5E1]">{item.label}</span>
                <button
                  type="button"
                  onClick={() => handleCopyCommand(key, item.command)}
                  aria-label={`Copy ${item.label}`}
                  className="inline-flex min-h-[28px] items-center gap-1.5 rounded-md border border-[#1E2734] bg-[#0C1118] px-2.5 py-1 text-xs font-medium text-[#94A3B8] whitespace-nowrap shrink-0 transition-colors hover:border-[#2B394D] hover:text-[#F1F5F9]"
                >
                  {isCopied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                      <span className="text-emerald-400">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="overflow-x-auto rounded-lg border border-[#1E2734] bg-[#090C10] px-3 py-2.5 font-mono text-[11px] leading-relaxed text-[#E2E8F0]">
                <code>{item.command}</code>
              </pre>
              <p className="text-xs leading-relaxed text-[#8292A7]">{item.note}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
