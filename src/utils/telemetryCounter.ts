import { useEffect, useRef, useState } from 'react';
import type { FirebaseApp } from 'firebase/app';
import type { Auth } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import rawAppletConfig from '../../firebase-applet-config.json';
import {
  getMetaValue,
  setMetaValue,
  type DeviceIdentityRecord,
  type TelemetryCachedCounts,
} from './storage';

const DEVICE_META_KEY = 'device_identity_v1';
const TELEMETRY_CACHE_KEY = 'telemetry_cache_v1';
const SESSION_VISIT_KEY = 'kagoj_session_visit_recorded_v1';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

interface ResolvedFirebaseConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain?: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
}

function resolveFirebaseConfig(): ResolvedFirebaseConfig | null {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  const projectId = env.VITE_FIREBASE_PROJECT_ID || rawAppletConfig?.projectId || '';
  const apiKey = env.VITE_FIREBASE_API_KEY || rawAppletConfig?.apiKey || '';
  const appId = env.VITE_FIREBASE_APP_ID || rawAppletConfig?.appId || '';

  if (!projectId || !apiKey || !appId || projectId === 'remixed-project-id') {
    return null;
  }

  return {
    projectId,
    appId,
    apiKey,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || rawAppletConfig?.authDomain,
    firestoreDatabaseId:
      env.VITE_FIREBASE_DATABASE_ID || rawAppletConfig?.firestoreDatabaseId,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || rawAppletConfig?.storageBucket,
    messagingSenderId:
      env.VITE_FIREBASE_MESSAGING_SENDER_ID || rawAppletConfig?.messagingSenderId,
  };
}

interface TelemetryServices {
  db: Firestore;
  auth: Auth | null;
  firestore: typeof import('firebase/firestore');
}

let firebaseApp: FirebaseApp | null = null;
let firestoreDb: Firestore | null = null;
let firebaseAuth: Auth | null = null;
let telemetryServicesPromise: Promise<TelemetryServices | null> | null = null;
let connectionTested = false;

async function getTelemetryServices(): Promise<TelemetryServices | null> {
  if (telemetryServicesPromise) return telemetryServicesPromise;
  const config = resolveFirebaseConfig();
  if (!config) return null;

  telemetryServicesPromise = (async () => {
    try {
      const [appMod, firestoreMod, authMod] = await Promise.all([
        import('firebase/app'),
        import('firebase/firestore'),
        import('firebase/auth'),
      ]);
      firebaseApp = appMod.getApps().length > 0 ? appMod.getApp() : appMod.initializeApp(config);
      firestoreDb = config.firestoreDatabaseId
        ? firestoreMod.getFirestore(firebaseApp, config.firestoreDatabaseId)
        : firestoreMod.getFirestore(firebaseApp);
      try {
        firebaseAuth = authMod.getAuth(firebaseApp);
      } catch {
        firebaseAuth = null;
      }
      return { db: firestoreDb, auth: firebaseAuth, firestore: firestoreMod };
    } catch {
      telemetryServicesPromise = null;
      return null;
    }
  })();

  return telemetryServicesPromise;
}

function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentUser = firebaseAuth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid ?? null,
      email: currentUser?.email ?? null,
      emailVerified: currentUser?.emailVerified ?? null,
      isAnonymous: currentUser?.isAnonymous ?? null,
      tenantId: currentUser?.tenantId ?? null,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function isPermissionDeniedError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: string }).code;
  const message = error instanceof Error ? error.message : String(error);
  return (
    code === 'permission-denied' ||
    message.toLowerCase().includes('missing or insufficient permissions')
  );
}

async function testConnection(services: TelemetryServices): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await services.firestore.getDocFromServer(
      services.firestore.doc(services.db, 'test', 'connection')
    );
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

function generateUuidV4(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Deterministic 64-hex fallback only if SubtleCrypto is unavailable in insecure contexts
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`.repeat(4);
}

/**
 * Generates and persists a cryptographic anonymous SHA-256 Device ID inside IndexedDB (`meta` store).
 * Scanned PDFs, images, and OCR text never leave IndexedDB; only this non-reversible hash is used for counting.
 */
export async function getOrCreateDeviceIdentity(): Promise<DeviceIdentityRecord> {
  const existing = await getMetaValue<DeviceIdentityRecord>(DEVICE_META_KEY);
  if (
    existing &&
    typeof existing.deviceHash === 'string' &&
    /^[a-f0-9]{64}$/.test(existing.deviceHash)
  ) {
    return existing;
  }

  const rawUuid = generateUuidV4();
  const deviceHash = await sha256Hex(rawUuid);
  const record: DeviceIdentityRecord = {
    deviceHash,
    createdAt: Date.now(),
    registeredOnServer: false,
  };
  await setMetaValue(DEVICE_META_KEY, record);
  return record;
}

function hasRecordedSessionVisit(): boolean {
  try {
    return typeof window !== 'undefined' && window.sessionStorage?.getItem(SESSION_VISIT_KEY) === '1';
  } catch {
    return false;
  }
}

function markSessionVisitRecorded(): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(SESSION_VISIT_KEY, '1');
    }
  } catch {
    // Ignore restricted sessionStorage
  }
}

export interface CommunityCounterSnapshot {
  totalUniqueUsers: number;
  totalVisits: number;
  isOnline: boolean;
  isSyncing: boolean;
  hasSyncedOnce: boolean;
  backendConfigured: boolean;
}

let inFlightSyncPromise: Promise<TelemetryCachedCounts | null> | null = null;

/**
 * Atomically registers this device (once per SHA-256 device hash) and session visit (once per browser session).
 * Safe to invoke multiple times; concurrent calls share one transaction and offline errors fail silently.
 */
export async function syncTelemetryPing(): Promise<TelemetryCachedCounts | null> {
  if (inFlightSyncPromise) return inFlightSyncPromise;

  inFlightSyncPromise = (async () => {
    const cached = await getMetaValue<TelemetryCachedCounts>(TELEMETRY_CACHE_KEY);
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return cached;
    }

    const services = await getTelemetryServices();
    if (!services) {
      return cached;
    }

    const identity = await getOrCreateDeviceIdentity();
    const sessionAlreadyRecorded = hasRecordedSessionVisit();

    // Fast path: if this device is already registered and this session was already counted, skip write transaction
    if (identity.registeredOnServer && sessionAlreadyRecorded) {
      return cached;
    }

    const { doc, increment, runTransaction, serverTimestamp } = services.firestore;
    const globalPath = 'telemetry/global';
    const globalRef = doc(services.db, 'telemetry', 'global');
    const deviceRef = doc(services.db, 'telemetry_devices', identity.deviceHash);

    try {
      const txResult = await runTransaction(services.db, async (tx) => {
        const globalSnap = await tx.get(globalRef);
        const needsDeviceCheck = !identity.registeredOnServer;
        const deviceSnap = needsDeviceCheck ? await tx.get(deviceRef) : null;

        const shouldCountUser = needsDeviceCheck && deviceSnap !== null && !deviceSnap.exists();
        const shouldCountVisit = !hasRecordedSessionVisit();

        const currentUsers = globalSnap.exists()
          ? Number(globalSnap.data().total_unique_users ?? 0)
          : 0;
        const currentVisits = globalSnap.exists()
          ? Number(globalSnap.data().total_visits ?? 0)
          : 0;

        const addUser = shouldCountUser ? 1 : 0;
        const addVisit = shouldCountVisit ? 1 : 0;

        if (shouldCountUser) {
          tx.set(deviceRef, {
            deviceHash: identity.deviceHash,
            createdAt: serverTimestamp(),
          });
        }

        if (!globalSnap.exists()) {
          tx.set(globalRef, {
            total_unique_users: addUser,
            total_visits: addVisit,
            updatedAt: serverTimestamp(),
          });
        } else if (addUser > 0 || addVisit > 0) {
          tx.update(globalRef, {
            total_unique_users: increment(addUser),
            total_visits: increment(addVisit),
            updatedAt: serverTimestamp(),
          });
        }

        return {
          totalUniqueUsers: currentUsers + addUser,
          totalVisits: currentVisits + addVisit,
          deviceConfirmedOnServer: needsDeviceCheck,
          visitCountedNow: shouldCountVisit,
        };
      });

      if (txResult.deviceConfirmedOnServer) {
        await setMetaValue<DeviceIdentityRecord>(DEVICE_META_KEY, {
          ...identity,
          registeredOnServer: true,
        });
      }
      if (txResult.visitCountedNow) {
        markSessionVisitRecorded();
      }

      const nextCached: TelemetryCachedCounts = {
        totalUniqueUsers: txResult.totalUniqueUsers,
        totalVisits: txResult.totalVisits,
        updatedAt: Date.now(),
      };
      await setMetaValue(TELEMETRY_CACHE_KEY, nextCached);
      return nextCached;
    } catch (error) {
      if (isPermissionDeniedError(error)) {
        try {
          handleFirestoreError(error, OperationType.WRITE, globalPath);
        } catch {
          // Keep offline-first PDF scanner resilient if rules reject unexpectedly
        }
      }
      return cached;
    }
  })();

  try {
    return await inFlightSyncPromise;
  } finally {
    inFlightSyncPromise = null;
  }
}

export function useLiveCommunityCounter(): CommunityCounterSnapshot {
  const backendConfigured = resolveFirebaseConfig() !== null;
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [counts, setCounts] = useState<{ totalUniqueUsers: number; totalVisits: number }>({
    totalUniqueUsers: 0,
    totalVisits: 0,
  });
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [hasSyncedOnce, setHasSyncedOnce] = useState<boolean>(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Hydrate cached counts & ensure local SHA-256 Device ID exists immediately on first launch
  useEffect(() => {
    let active = true;
    (async () => {
      await getOrCreateDeviceIdentity();
      const cached = await getMetaValue<TelemetryCachedCounts>(TELEMETRY_CACHE_KEY);
      if (active && cached) {
        setCounts({
          totalUniqueUsers: cached.totalUniqueUsers,
          totalVisits: cached.totalVisits,
        });
        setHasSyncedOnce(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Track browser online / offline transitions for auto-reconnection
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => {
      setIsOnline(false);
      setIsSyncing(false);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Subscribe to real-time Firestore counter updates ONLY when online; pause cleanly when offline
  useEffect(() => {
    if (!isOnline || !backendConfigured) {
      return;
    }

    let cancelled = false;
    let unsubscribeSnapshot: (() => void) | null = null;
    setIsSyncing(true);

    (async () => {
      const services = await getTelemetryServices();
      if (!services || cancelled || !mountedRef.current) {
        if (!cancelled && mountedRef.current) setIsSyncing(false);
        return;
      }

      void testConnection(services);

      // 1. Register any pending unique device or session ping & fetch latest counts
      void syncTelemetryPing().then((synced) => {
        if (cancelled || !mountedRef.current) return;
        if (synced) {
          setCounts({
            totalUniqueUsers: synced.totalUniqueUsers,
            totalVisits: synced.totalVisits,
          });
          setHasSyncedOnce(true);
        }
        setIsSyncing(false);
      });

      // 2. Real-time snapshot listener for live community increments
      const { doc, onSnapshot } = services.firestore;
      const globalPath = 'telemetry/global';
      const globalRef = doc(services.db, 'telemetry', 'global');
      unsubscribeSnapshot = onSnapshot(
        globalRef,
        (snap) => {
          if (cancelled || !mountedRef.current) return;
          if (snap.exists()) {
            const data = snap.data();
            const nextUsers = Math.max(0, Number(data.total_unique_users ?? 0));
            const nextVisits = Math.max(0, Number(data.total_visits ?? 0));
            setCounts({ totalUniqueUsers: nextUsers, totalVisits: nextVisits });
            setHasSyncedOnce(true);
            setIsSyncing(false);
            void setMetaValue<TelemetryCachedCounts>(TELEMETRY_CACHE_KEY, {
              totalUniqueUsers: nextUsers,
              totalVisits: nextVisits,
              updatedAt: Date.now(),
            });
          }
        },
        (error) => {
          if (cancelled || !mountedRef.current) return;
          setIsSyncing(false);
          if (isPermissionDeniedError(error)) {
            try {
              handleFirestoreError(error, OperationType.GET, globalPath);
            } catch {
              // Keep UI functional even if permissions fail
            }
          }
        }
      );
    })();

    return () => {
      cancelled = true;
      unsubscribeSnapshot?.();
    };
  }, [isOnline, backendConfigured]);

  return {
    totalUniqueUsers: counts.totalUniqueUsers,
    totalVisits: counts.totalVisits,
    isOnline,
    isSyncing,
    hasSyncedOnce,
    backendConfigured,
  };
}
