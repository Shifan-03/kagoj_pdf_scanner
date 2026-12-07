/**
 * Resolves a crisp 2.0x-2.5x pdf.js render scale while protecting canvas memory
 * on extraordinarily large page sizes.
 */
export function resolvePdfRenderScale(
  baseWidth: number,
  baseHeight: number,
  options?: { scale?: number; maxDimension?: number }
): number {
  const requested = options?.scale ?? 2.2;
  const clampedScale = Math.max(2.0, Math.min(2.5, requested));
  const maxDimension = Math.max(800, options?.maxDimension ?? 2400);
  const longestSide = Math.max(1, baseWidth, baseHeight);
  if (longestSide * clampedScale > maxDimension) {
    return Math.max(0.5, maxDimension / longestSide);
  }
  return clampedScale;
}

/**
 * Generates a clean `_filtered` editor title without double-appending suffixes or `.pdf`.
 */
export function buildFilteredTitle(originalTitle: string, suffix = '_filtered'): string {
  const base = originalTitle.trim().replace(/\.pdf$/i, '') || 'Document';
  if (base.toLowerCase().endsWith(suffix.toLowerCase())) {
    return base;
  }
  return `${base}${suffix}`;
}
