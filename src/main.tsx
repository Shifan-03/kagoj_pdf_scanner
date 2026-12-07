import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {ErrorBoundary} from './components/ErrorBoundary.tsx';
import './index.css';

const rootElement = document.getElementById('root');
if (rootElement) {
  createRoot(rootElement).render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}

const isDevOrPreviewHost =
  !import.meta.env.PROD ||
  window.location.hostname === 'localhost' ||
  window.location.hostname === '127.0.0.1' ||
  window.location.hostname.startsWith('ais-dev-');

if ('serviceWorker' in navigator) {
  if (isDevOrPreviewHost) {
    // Clean up any previously registered SW & stale Vite module caches in dev/preview
    const hadController = Boolean(navigator.serviceWorker.controller);
    Promise.all([
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => []),
      typeof caches !== 'undefined'
        ? caches
            .keys()
            .then((keys) =>
              Promise.all(
                keys
                  .filter((k) => k.startsWith('kagoj-offline-'))
                  .map((k) => caches.delete(k))
              )
            )
            .catch(() => [])
        : Promise.resolve([]),
    ]).then(() => {
      if (hadController) {
        try {
          if (!window.sessionStorage.getItem('kagoj_sw_cleaned_v3')) {
            window.sessionStorage.setItem('kagoj_sw_cleaned_v3', '1');
            window.location.reload();
          }
        } catch {
          // Ignore sessionStorage restrictions
        }
      }
    });
  } else {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => undefined);
    });
  }
}
