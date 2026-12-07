import { createStore, del, entries, get, keys, set, setMany, type UseStore } from 'idb-keyval';
import type { AppSettings, DocRecord, ScannedPage } from '../types/kagoj';

const SETTINGS_KEY = 'kagoj_settings_v1';
const THEME_KEY = 'kagoj_theme';
const MIGRATION_FLAG_KEY = 'kagoj_idb_migrated_v2';
const LEGACY_DOC_LS_KEYS = ['kagoj_docs_v1', 'kagoj_documents', 'kagoj_saved_docs'];
const LEGACY_IDB_NAME = 'kagoj_offline_db';
const LEGACY_IDB_STORE = 'documents';
const SCAN_HISTORY_KEY = 'active_scan_draft';

export const DEFAULT_SETTINGS: AppSettings = {
  darkMode: true,
  palette: 'kagojLime',
  lang: 'en',
  liteMode: false,
  scale13: false,
  defaultQuality: 'medium',
  hasSeenOnboarding: false,
};

function resolveInitialDarkMode(): boolean {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const theme = window.localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark';
      return theme !== 'light';
    }
  } catch {
    // Ignore restricted localStorage access
  }
  return true;
}

export interface ScanHistoryDraft {
  updatedAt: number;
  title: string;
  pages: ScannedPage[];
}

// Each idb-keyval store gets its own DB name so version-1 objectStore creation never collides.
let docsStoreInstance: UseStore | null = null;
let settingsStoreInstance: UseStore | null = null;
let historyStoreInstance: UseStore | null = null;
let metaStoreInstance: UseStore | null = null;

// In-memory fallback for environments without IndexedDB (e.g. Node tests, restricted iframes)
const memoryDocsFallback = new Map<string, DocRecord>();
const memoryHistoryFallback = new Map<string, ScanHistoryDraft>();
const memoryMetaFallback = new Map<string, unknown>();
let memorySettingsCache: AppSettings | null = null;

function hasIndexedDb(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function getDocsStore(): UseStore {
  if (!docsStoreInstance) {
    docsStoreInstance = createStore('kagoj-documents-db', 'documents');
  }
  return docsStoreInstance;
}

function getSettingsStore(): UseStore {
  if (!settingsStoreInstance) {
    settingsStoreInstance = createStore('kagoj-settings-db', 'settings');
  }
  return settingsStoreInstance;
}

function getHistoryStore(): UseStore {
  if (!historyStoreInstance) {
    historyStoreInstance = createStore('kagoj-history-db', 'history');
  }
  return historyStoreInstance;
}

function getMetaStore(): UseStore {
  if (!metaStoreInstance) {
    metaStoreInstance = createStore('kagoj-meta-db', 'meta');
  }
  return metaStoreInstance;
}

function normalizePdfBytes(raw: unknown): Uint8Array {
  if (raw instanceof Uint8Array) return raw;
  if (raw instanceof ArrayBuffer) return new Uint8Array(raw);
  if (ArrayBuffer.isView(raw)) {
    return new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
  }
  if (Array.isArray(raw)) {
    return new Uint8Array(raw);
  }
  if (typeof raw === 'string' && raw.length > 0) {
    try {
      const bin = atob(raw);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    } catch {
      return new Uint8Array(0);
    }
  }
  return new Uint8Array(0);
}

function normalizeDocRecord(raw: Partial<DocRecord> & { id: string }): DocRecord {
  const pdfBytes = normalizePdfBytes(raw.pdfBytes);
  return {
    id: raw.id,
    title: raw.title || 'Untitled.pdf',
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
    pageCount: typeof raw.pageCount === 'number' ? raw.pageCount : raw.pageThumbnails?.length ?? 1,
    sizeBytes: typeof raw.sizeBytes === 'number' ? raw.sizeBytes : pdfBytes.byteLength,
    accentColor: raw.accentColor || '#059669',
    isLocked: Boolean(raw.isLocked),
    passwordHash: raw.passwordHash,
    pageThumbnails: Array.isArray(raw.pageThumbnails) ? raw.pageThumbnails : [],
    pdfBytes,
  };
}

function sanitizeSettings(raw: unknown, darkMode: boolean): AppSettings {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    darkMode,
    palette: obj.palette === 'dhakaMint' ? 'dhakaMint' : 'kagojLime',
    lang: obj.lang === 'bn' ? 'bn' : 'en',
    liteMode: Boolean(obj.liteMode),
    scale13: Boolean(obj.scale13),
    defaultQuality:
      obj.defaultQuality === 'low' || obj.defaultQuality === 'high'
        ? obj.defaultQuality
        : 'medium',
    hasSeenOnboarding: Boolean(obj.hasSeenOnboarding),
  };
}

/**
 * Synchronous read for initial React render (uses cached/localStorage copy),
 * while IndexedDB remains the authoritative durable store.
 */
export function loadSettings(): AppSettings {
  if (memorySettingsCache) return memorySettingsCache;
  const darkMode = resolveInitialDarkMode();
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(SETTINGS_KEY);
      if (raw) {
        const parsed = sanitizeSettings(JSON.parse(raw), darkMode);
        memorySettingsCache = parsed;
        return parsed;
      }
    }
  } catch {
    // Ignore restricted localStorage access
  }
  return { ...DEFAULT_SETTINGS, darkMode };
}

export async function loadSettingsFromDb(): Promise<AppSettings> {
  if (!hasIndexedDb()) return loadSettings();
  const darkMode = resolveInitialDarkMode();
  try {
    const stored = await get<AppSettings>(SETTINGS_KEY, getSettingsStore());
    if (stored) {
      const merged = sanitizeSettings(stored, darkMode);
      memorySettingsCache = merged;
      return merged;
    }
    const fallback = { ...loadSettings(), darkMode };
    await set(SETTINGS_KEY, fallback, getSettingsStore());
    return fallback;
  } catch {
    return loadSettings();
  }
}

export function saveSettings(settings: AppSettings): void {
  memorySettingsCache = settings;
  if (hasIndexedDb()) {
    set(SETTINGS_KEY, settings, getSettingsStore()).catch(() => {
      // Ignore IDB errors in private mode
    });
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(THEME_KEY, settings.darkMode ? 'dark' : 'light');
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    }
  } catch {
    // Ignore localStorage quota/restriction errors
  }
}

async function readLegacyIndexedDbDocs(): Promise<DocRecord[]> {
  if (!hasIndexedDb()) return [];
  try {
    const dbs = typeof window.indexedDB.databases === 'function'
      ? await window.indexedDB.databases()
      : null;
    if (dbs && !dbs.some((info) => info.name === LEGACY_IDB_NAME)) {
      return [];
    }

    return await new Promise<DocRecord[]>((resolve) => {
      const req = window.indexedDB.open(LEGACY_IDB_NAME, 1);
      let createdFresh = false;
      req.onupgradeneeded = () => {
        createdFresh = true;
      };
      req.onsuccess = () => {
        const db = req.result;
        if (createdFresh || !db.objectStoreNames.contains(LEGACY_IDB_STORE)) {
          db.close();
          if (createdFresh) {
            try {
              window.indexedDB.deleteDatabase(LEGACY_IDB_NAME);
            } catch {
              // Ignore
            }
          }
          resolve([]);
          return;
        }
        try {
          const tx = db.transaction(LEGACY_IDB_STORE, 'readonly');
          const store = tx.objectStore(LEGACY_IDB_STORE);
          const getAllReq = store.getAll();
          getAllReq.onsuccess = () => {
            const rawList = (getAllReq.result as Array<Partial<DocRecord> & { id: string }>) ?? [];
            db.close();
            resolve(rawList.filter((d) => d && d.id).map(normalizeDocRecord));
          };
          getAllReq.onerror = () => {
            db.close();
            resolve([]);
          };
        } catch {
          db.close();
          resolve([]);
        }
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

function readAndPurgeLegacyLocalStorageDocs(): DocRecord[] {
  const migrated: DocRecord[] = [];
  if (typeof window === 'undefined' || !window.localStorage) return migrated;

  for (const key of LEGACY_DOC_LS_KEYS) {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item === 'object' && item.id) {
            migrated.push(normalizeDocRecord(item));
          }
        }
      }
      // Remove bloated legacy localStorage document payload after extracting
      window.localStorage.removeItem(key);
    } catch {
      // Ignore corrupt legacy entry
    }
  }
  return migrated;
}

// Tracks persisted document metadata signatures so metadata renames/adds never rewrite unchanged multi-MB PDF blobs
const persistedDocSignatures = new Map<string, string>();
let docsWriteQueue: Promise<void> = Promise.resolve();

function buildDocSignature(doc: DocRecord): string {
  const firstThumbLen = doc.pageThumbnails[0]?.length ?? 0;
  return `${doc.createdAt}|${doc.updatedAt}|${doc.sizeBytes}|${doc.pdfBytes.byteLength}|${doc.title}|${doc.isLocked ? 1 : 0}|${doc.pageCount}|${doc.pageThumbnails.length}|${firstThumbLen}|${doc.passwordHash ?? ''}`;
}

export async function loadDocumentsFromDb(): Promise<DocRecord[] | null> {
  if (!hasIndexedDb()) {
    const fallbackDocs = Array.from(memoryDocsFallback.values()).map(normalizeDocRecord);
    for (const doc of fallbackDocs) {
      persistedDocSignatures.set(doc.id, buildDocSignature(doc));
    }
    return fallbackDocs;
  }

  try {
    const store = getDocsStore();
    const pairs = await entries<string, DocRecord>(store);
    if (pairs.length > 0) {
      // Ensure any bloated legacy localStorage document payloads are cleaned up
      readAndPurgeLegacyLocalStorageDocs();
      const loaded = pairs.map(([, doc]) => normalizeDocRecord(doc));
      persistedDocSignatures.clear();
      for (const doc of loaded) {
        persistedDocSignatures.set(doc.id, buildDocSignature(doc));
      }
      return loaded;
    }

    // Seamless one-time migration from legacy IndexedDB / localStorage formats
    const alreadyMigrated = await get<boolean>(MIGRATION_FLAG_KEY, getSettingsStore());
    if (!alreadyMigrated) {
      const [legacyIdbDocs, legacyLsDocs] = await Promise.all([
        readLegacyIndexedDbDocs(),
        Promise.resolve(readAndPurgeLegacyLocalStorageDocs()),
      ]);

      const mergedMap = new Map<string, DocRecord>();
      for (const doc of [...legacyLsDocs, ...legacyIdbDocs]) {
        mergedMap.set(doc.id, doc);
      }

      const migratedDocs = Array.from(mergedMap.values());
      if (migratedDocs.length > 0) {
        await setMany(
          migratedDocs.map((doc) => [doc.id, doc]),
          store
        );
        for (const doc of migratedDocs) {
          persistedDocSignatures.set(doc.id, buildDocSignature(doc));
        }
      }
      await set(MIGRATION_FLAG_KEY, true, getSettingsStore());
      if (migratedDocs.length > 0) {
        return migratedDocs;
      }
    }

    return [];
  } catch {
    return null;
  }
}

async function performSaveDocumentsToDb(normalized: DocRecord[]): Promise<void> {
  if (!hasIndexedDb()) {
    memoryDocsFallback.clear();
    persistedDocSignatures.clear();
    for (const doc of normalized) {
      memoryDocsFallback.set(doc.id, doc);
      persistedDocSignatures.set(doc.id, buildDocSignature(doc));
    }
    return;
  }

  try {
    const store = getDocsStore();
    const existingKeys = await keys<string>(store);
    const existingKeySet = new Set(existingKeys);
    const nextIds = new Set(normalized.map((d) => d.id));

    const removedKeys = existingKeys.filter((k) => !nextIds.has(k));
    if (removedKeys.length > 0) {
      await Promise.all(removedKeys.map((k) => del(k, store)));
      for (const k of removedKeys) {
        persistedDocSignatures.delete(k);
      }
    }

    const docsToWrite: DocRecord[] = [];
    for (const doc of normalized) {
      const sig = buildDocSignature(doc);
      if (!existingKeySet.has(doc.id) || persistedDocSignatures.get(doc.id) !== sig) {
        docsToWrite.push(doc);
      }
    }

    if (docsToWrite.length > 0) {
      // Store native Uint8Array directly via IndexedDB structured clone (avoids rewriting unchanged blobs)
      await setMany(
        docsToWrite.map((doc) => [doc.id, doc]),
        store
      );
      for (const doc of docsToWrite) {
        persistedDocSignatures.set(doc.id, buildDocSignature(doc));
      }
    }
  } catch {
    // Fallback to in-memory cache if IndexedDB fails in restricted mode
    memoryDocsFallback.clear();
    for (const doc of normalized) {
      memoryDocsFallback.set(doc.id, doc);
    }
  }
}

export function saveDocumentsToDb(docs: DocRecord[]): Promise<void> {
  const normalized = docs.map(normalizeDocRecord);
  const nextOp = docsWriteQueue.then(() => performSaveDocumentsToDb(normalized));
  docsWriteQueue = nextOp.catch(() => undefined);
  return nextOp;
}

export async function saveScanHistoryDraft(
  pages: ScannedPage[],
  title: string
): Promise<void> {
  const draft: ScanHistoryDraft = {
    updatedAt: Date.now(),
    title,
    pages,
  };
  if (!hasIndexedDb()) {
    memoryHistoryFallback.set(SCAN_HISTORY_KEY, draft);
    return;
  }
  try {
    await set(SCAN_HISTORY_KEY, draft, getHistoryStore());
  } catch {
    memoryHistoryFallback.set(SCAN_HISTORY_KEY, draft);
  }
}

export async function loadScanHistoryDraft(): Promise<ScanHistoryDraft | null> {
  if (!hasIndexedDb()) {
    return memoryHistoryFallback.get(SCAN_HISTORY_KEY) ?? null;
  }
  try {
    return (await get<ScanHistoryDraft>(SCAN_HISTORY_KEY, getHistoryStore())) ?? null;
  } catch {
    return memoryHistoryFallback.get(SCAN_HISTORY_KEY) ?? null;
  }
}

export async function clearScanHistoryDraft(): Promise<void> {
  memoryHistoryFallback.delete(SCAN_HISTORY_KEY);
  if (!hasIndexedDb()) return;
  try {
    await del(SCAN_HISTORY_KEY, getHistoryStore());
  } catch {
    // Ignore
  }
}

export interface DeviceIdentityRecord {
  deviceHash: string;
  createdAt: number;
  registeredOnServer: boolean;
}

export interface TelemetryCachedCounts {
  totalUniqueUsers: number;
  totalVisits: number;
  updatedAt: number;
}

export async function getMetaValue<T>(key: string): Promise<T | null> {
  if (!hasIndexedDb()) {
    return (memoryMetaFallback.get(key) as T | undefined) ?? null;
  }
  try {
    const val = await get<T>(key, getMetaStore());
    if (typeof val !== 'undefined') {
      memoryMetaFallback.set(key, val);
      return val;
    }
    return (memoryMetaFallback.get(key) as T | undefined) ?? null;
  } catch {
    return (memoryMetaFallback.get(key) as T | undefined) ?? null;
  }
}

export async function setMetaValue<T>(key: string, value: T): Promise<void> {
  memoryMetaFallback.set(key, value);
  if (!hasIndexedDb()) return;
  try {
    await set(key, value, getMetaStore());
  } catch {
    // Ignore IDB errors in restricted/private mode
  }
}
