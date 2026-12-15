"use client";

import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "robaeya_install_banner_dismissed";

export function InstallBanner() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    // Hide automatically if already running as an installed Desktop/Mobile PWA
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone ===
        true;
    if (isStandalone) return;

    try {
      if (window.localStorage.getItem(DISMISS_KEY) === "1") {
        const timer = setTimeout(() => setDismissed(true), 0);
        return () => clearTimeout(timer);
      }
    } catch {
      // Ignore storage errors
    }

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const installedHandler = () => {
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handler);
    window.addEventListener("appinstalled", installedHandler);
    return () => {
      window.removeEventListener("beforeinstallprompt", handler);
      window.removeEventListener("appinstalled", installedHandler);
    };
  }, []);

  if (!deferredPrompt || dismissed) return null;

  const handleInstall = async () => {
    try {
      await deferredPrompt.prompt();
      await deferredPrompt.userChoice;
    } catch {
      // Ignore prompt cancellation errors
    } finally {
      setDeferredPrompt(null);
    }
  };

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <div className="border-b border-emerald-200/80 bg-emerald-50/90 px-4 py-2.5 text-emerald-950">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs sm:text-sm">
          <Download className="h-4 w-4 shrink-0 text-emerald-700" />
          <span>
            ثبّت تطبيق «رُبَاعِيَّة» على جهازك للوصول السريع في أي وقت
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleInstall}
            className="min-h-[36px] rounded-lg bg-emerald-800 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-900"
          >
            تثبيت
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="إغلاق"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-emerald-700 hover:bg-emerald-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
