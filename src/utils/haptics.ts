/**
 * Ultra-light native micro-haptics for Android mobile touch interactions.
 * Safely no-ops on desktop browsers or devices without Vibration API support.
 */
export function triggerHaptic(durationMs = 10): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(durationMs);
    }
  } catch {
    // Ignore vibration errors in restricted contexts
  }
}
