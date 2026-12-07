import type { AppSettings, DocRecord } from '../types/kagoj';

const SETTINGS_KEY = 'kagoj_settings_v1';
const DB_NAME = 'kagoj_offline_db';
const STORE_NAME = 'documents';
const DB_VERSION = 1;

export const DEFAULT_SETTINGS: AppSettings = {
  darkMode: false,
  palette: 'kagojLime',
  lang: 'en',
  liteMode: false,
  scale13: false,
  defaultQuality: 'medium',
  hasSeenOnboarding: false,
};

export function loadSettings(): AppSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors in restricted environments
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadDocumentsFromDb(): Promise<DocRecord[] | null> {
  try {
    if (!('indexedDB' in window)) return null;
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = (req.result as DocRecord[]) ?? [];
        resolve(list.map((d) => ({ ...d, pdfBytes: new Uint8Array(d.pdfBytes) })));
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function saveDocumentsToDb(docs: DocRecord[]): Promise<void> {
  try {
    if (!('indexedDB' in window)) return;
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.clear();
      for (const doc of docs) {
        store.put({
          ...doc,
          pdfBytes: Array.from(doc.pdfBytes),
        });
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore IndexedDB quota/private-mode errors cleanly
  }
}
