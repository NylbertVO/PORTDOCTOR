import { Download } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  onOpenExport: () => void;
}

export function Header({ onOpenExport }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#1E2734] bg-[#090C10]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-8 px-5 py-3.5 sm:px-8">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#top"
          className="text-lg font-bold tracking-tight text-[#F1F5F9] whitespace-nowrap shrink-0 hover:text-white transition-colors"
        >
          PortDoctor
        </a>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav
          aria-label="Primary sections"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-[#8292A7]"
        >
          <a
            href="#scanner"
            className="whitespace-nowrap shrink-0 hover:text-[#F1F5F9] transition-colors"
          >
            Scanner
          </a>
          <a
            href="#os-deep-scan"
            className="whitespace-nowrap shrink-0 hover:text-[#F1F5F9] transition-colors"
          >
            OS Scan
          </a>
          <a
            href="#devices"
            className="whitespace-nowrap shrink-0 hover:text-[#F1F5F9] transition-colors"
          >
            Devices
          </a>
          <a
            href="#diagnostics"
            className="whitespace-nowrap shrink-0 hover:text-[#F1F5F9] transition-colors"
          >
            Diagnostics
          </a>
          <a
            href="#serial-monitor"
            className="whitespace-nowrap shrink-0 hover:text-[#F1F5F9] transition-colors"
          >
            Serial
          </a>
          <a
            href="#history"
            className="whitespace-nowrap shrink-0 hover:text-[#F1F5F9] transition-colors"
          >
            History
          </a>
          <a
            href="#timeline"
            className="whitespace-nowrap shrink-0 hover:text-[#F1F5F9] transition-colors"
          >
            Timeline
          </a>
        </nav>

        {/* Zone 3: Optional Install App + Primary action button */}
        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            onClick={onOpenExport}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#F1F5F9] px-4 py-2 text-sm font-semibold text-[#090C10] whitespace-nowrap shrink-0 transition-colors hover:bg-white focus-visible:outline-sky-400"
          >
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Export Report</span>
          </button>
        </div>
      </div>
    </header>
  );
}
