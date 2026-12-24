import { useCallback, useEffect, useState } from 'react';

/** Small slice of the browser's install API that we care about. */
interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type Platform = 'ios' | 'android' | 'computer';

export function detectPlatform(): Platform {
  const ua = globalThis.navigator?.userAgent ?? '';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'computer';
}

/** true when the app is already running as an installed app */
export function isInstalled(): boolean {
  if (globalThis.matchMedia?.('(display-mode: standalone)').matches) return true;
  return Boolean((globalThis.navigator as unknown as { standalone?: boolean }).standalone);
}

/**
 * "Show how to add the app to the home screen" (section 5, Welcome screen).
 * Chrome and Edge give us a button; Safari on iPhone needs manual steps.
 */
export function useInstallPrompt() {
  const [deferred, setDeferred] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(isInstalled);

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setDeferred(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
    };
    globalThis.addEventListener?.('beforeinstallprompt', onPrompt);
    globalThis.addEventListener?.('appinstalled', onInstalled);
    return () => {
      globalThis.removeEventListener?.('beforeinstallprompt', onPrompt);
      globalThis.removeEventListener?.('appinstalled', onInstalled);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferred) return 'unavailable' as const;
    await deferred.prompt();
    const choice = await deferred.userChoice;
    if (choice.outcome === 'accepted') setDeferred(null);
    return choice.outcome;
  }, [deferred]);

  return { canInstall: Boolean(deferred), installed, promptInstall };
}

/** Register the offline file. Safe to call once, and never breaks the app. */
export function registerServiceWorker() {
  if (!('serviceWorker' in globalThis.navigator) || !import.meta.env.PROD) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* the app still works online */
    });
  });
}
