import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {LanguageProvider} from './i18n/translations.tsx';
import {APP_VERSION} from './version.ts';
import './index.css';

const isTauriApp =
  typeof window !== 'undefined' &&
  Boolean((window as unknown as {__TAURI_INTERNALS__?: unknown}).__TAURI_INTERNALS__);

if (typeof window !== 'undefined') {
  if (isTauriApp) {
    const cleanupKey = `chordi_sw_purged_${APP_VERSION}`;
    const hadController = 'serviceWorker' in navigator && Boolean(navigator.serviceWorker.controller);
    const cleanupTasks: Promise<unknown>[] = [];

    if ('serviceWorker' in navigator) {
      cleanupTasks.push(
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => Promise.all(regs.map((r) => r.unregister())))
          .catch(() => {})
      );
    }

    if ('caches' in window) {
      cleanupTasks.push(
        window.caches
          .keys()
          .then((keys) =>
            Promise.all(
              keys
                .filter((k) => k.startsWith('workbox-'))
                .map((k) => window.caches.delete(k))
            )
          )
          .catch(() => {})
      );
    }

    if (hadController) {
      void Promise.all(cleanupTasks).then(() => {
        try {
          if (!window.sessionStorage.getItem(cleanupKey)) {
            window.sessionStorage.setItem(cleanupKey, '1');
            window.location.reload();
          }
        } catch {
          // Ignore sessionStorage restrictions
        }
      });
    }
  } else if (import.meta.env.PROD) {
    registerSW({
      immediate: true,
      onRegisteredSW(_swUrl, registration) {
        if (!registration) return;
        window.setInterval(() => {
          void registration.update();
        }, 60 * 60 * 1000);
      },
    });
  }
}

createRoot(document.getElementById('root')!).render(
  <LanguageProvider>
    <App />
  </LanguageProvider>
);
