# Security Specification — Kagoj Privacy-First Telemetry

## 1. Data Invariants
1. **Zero Document Leakage:** No scanned documents, PDFs, images, thumbnails, file titles, or OCR text ever leave the browser's IndexedDB.
2. **One-Person-One-ID Idempotency:** Each device generates a local `crypto.randomUUID()` and stores its SHA-256 digest (`^[a-f0-9]{64}$`) in IndexedDB `meta` store. `/telemetry_devices/{deviceHash}` is write-once (`allow create` only; `allow update, delete, list: if false`).
3. **Bounded Atomic Increments:** `/telemetry/global` only permits `total_unique_users` and `total_visits` to increase by `0` or `+1` per request (and at least one must increment on update), with `updatedAt == request.time`.
4. **No Scraping / Enumeration:** `allow list: if false` on both `/telemetry` and `/telemetry_devices`. Only `/telemetry/global` can be `get`-read or subscribed to via `onSnapshot`.

## 2. "Dirty Dozen" Adversarial Payloads (Must All Fail with PERMISSION_DENIED)
1. **Arbitrary Doc Creation in `/telemetry/other`:** `counterId != 'global'` -> Rejected.
2. **Inflated Bootstrap on `/telemetry/global`:** `{ total_unique_users: 99999, total_visits: 99999, updatedAt: serverTimestamp() }` -> Rejected (`> 1`).
3. **Shadow Field Injection on `/telemetry/global`:** `{ total_unique_users: 1, total_visits: 1, updatedAt: serverTimestamp(), adminOverride: true }` -> Rejected (`hasOnly`).
4. **Counter Decrement Attack:** Update `total_visits` to `existing - 1` -> Rejected.
5. **Counter Mass-Inflation Attack:** Update `total_visits` by `+500` in one write -> Rejected (`<= existing + 1`).
6. **Type Poisoning Attack:** Update `total_visits` to `"1000"` (string) or `null` -> Rejected (`is int`).
7. **Forged Client Timestamp:** `updatedAt: Timestamp.fromMillis(0)` -> Rejected (`== request.time`).
8. **Deleting `/telemetry/global`:** `deleteDoc(doc(db, 'telemetry', 'global'))` -> Rejected (`allow delete: if false`).
9. **Collection Enumeration (`list`) on `/telemetry_devices`:** `getDocs(collection(db, 'telemetry_devices'))` -> Rejected (`allow list: if false`).
10. **Invalid / Non-SHA256 Device Hash ID:** Create `/telemetry_devices/not-a-sha256-hash` -> Rejected (`^[a-f0-9]{64}$`).
11. **Mismatched `deviceHash` Field vs Path:** Doc ID `aaaa...` with payload `deviceHash: "bbbb..."` -> Rejected (`incoming().deviceHash == deviceHash`).
12. **Overwrite or Delete Existing Device Record:** `setDoc` / `updateDoc` / `deleteDoc` on existing `/telemetry_devices/{deviceHash}` -> Rejected (`allow update, delete: if false`).
