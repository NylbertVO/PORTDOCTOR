import { useEffect, useState } from 'react';
import { MonitorDown, Share, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

function detectStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function detectIosSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) && !('MSStream' in window);
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(detectStandaloneMode);
  const [isIos] = useState<boolean>(detectIosSafari);

  useEffect(() => {
    const media = window.matchMedia('(display-mode: standalone)');
    const handleDisplayChange = () => setIsInstalled(detectStandaloneMode());
    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);
    media.addEventListener?.('change', handleDisplayChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
      media.removeEventListener?.('change', handleDisplayChange);
    };
  }, []);

  const promptInstall = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable';
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    setDeferredPrompt(null);
    if (choice.outcome === 'accepted') setIsInstalled(true);
    return choice.outcome;
  };

  return {
    canInstallPrompt: Boolean(deferredPrompt),
    isInstalled,
    isIos,
    promptInstall,
  };
}

export function PWAInstallButton() {
  const { canInstallPrompt, isInstalled, isIos, promptInstall } = usePWAInstall();
  const [showIosGuide, setShowIosGuide] = useState(false);

  if (isInstalled || (!canInstallPrompt && !isIos)) {
    return null;
  }

  const handleClick = async () => {
    if (canInstallPrompt) {
      await promptInstall();
      return;
    }
    setShowIosGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#2B394D] bg-[#11161E] px-3 py-2 text-xs font-medium text-[#E2E8F0] whitespace-nowrap shrink-0 transition-colors hover:border-sky-500/40 hover:bg-[#1A2433] hover:text-white"
      >
        <MonitorDown className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">Install App</span>
      </button>

      {showIosGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setShowIosGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-xl border border-[#1E2734] bg-[#11161E] p-5 text-sm shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2 text-[#F1F5F9]">
                <Share className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
                <h2 id="ios-install-title" className="font-semibold">
                  Install PortDoctor on iOS
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close install instructions"
                onClick={() => setShowIosGuide(false)}
                className="rounded-md p-1 text-[#94A3B8] hover:bg-white/10 hover:text-white"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <ol className="mt-3 space-y-2 text-xs leading-relaxed text-[#CBD5E1] list-decimal list-inside">
              <li>Tap the <strong>Share</strong> button in Safari&apos;s toolbar.</li>
              <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
              <li>Tap <strong>Add</strong> to launch PortDoctor offline in standalone mode.</li>
            </ol>
          </div>
        </div>
      )}
    </>
  );
}
