import type { DocumentQuad, Point2D } from '../types/kagoj';
import { quadMaxCornerDisplacement, quadToBoundingCrop } from './imageFilterCore';

function clamp01(n: number): number {
  return n < 0 ? 0 : n > 1 ? 1 : n;
}

/**
 * Exponential moving average (EMA) corner smoothing so live edge overlays
 * track physical paper edges at 30-60 FPS without jitter or flicker.
 */
export function smoothDocumentQuad(
  prev: DocumentQuad | null,
  next: DocumentQuad,
  alpha = 0.35
): DocumentQuad {
  if (!prev) return next;
  const a = clamp01(alpha);
  const inv = 1 - a;
  return [
    { x: clamp01(prev[0].x * inv + next[0].x * a), y: clamp01(prev[0].y * inv + next[0].y * a) },
    { x: clamp01(prev[1].x * inv + next[1].x * a), y: clamp01(prev[1].y * inv + next[1].y * a) },
    { x: clamp01(prev[2].x * inv + next[2].x * a), y: clamp01(prev[2].y * inv + next[2].y * a) },
    { x: clamp01(prev[3].x * inv + next[3].x * a), y: clamp01(prev[3].y * inv + next[3].y * a) },
  ];
}

/**
 * Returns true if all 4 corners moved less than `threshold` (default 2% of frame size).
 */
export function isQuadStable(
  a: DocumentQuad,
  b: DocumentQuad,
  threshold = 0.02
): boolean {
  return quadMaxCornerDisplacement(a, b) <= threshold;
}

/**
 * Shrinks each corner slightly toward the quad centroid so zero outside desk/background
 * pixels bleed onto the edges of the perspective-dewarped document.
 */
export function insetQuad(quad: DocumentQuad, insetFraction = 0.004): DocumentQuad {
  const cx = (quad[0].x + quad[1].x + quad[2].x + quad[3].x) * 0.25;
  const cy = (quad[0].y + quad[1].y + quad[2].y + quad[3].y) * 0.25;
  const keep = 1 - Math.max(0, Math.min(0.05, insetFraction));
  return quad.map((pt) => ({
    x: clamp01(cx + (pt.x - cx) * keep),
    y: clamp01(cy + (pt.y - cy) * keep),
  })) as DocumentQuad;
}

/**
 * Maps a normalized document quad from a `<video>` preview frame to the rendered
 * CSS `object-cover` viewfinder box coordinates.
 */
export function projectQuadToCoverViewport(
  quad: DocumentQuad,
  videoW: number,
  videoH: number,
  boxW: number,
  boxH: number
): DocumentQuad {
  if (videoW <= 0 || videoH <= 0 || boxW <= 0 || boxH <= 0) return quad;
  const scale = Math.max(boxW / videoW, boxH / videoH);
  const renderedW = videoW * scale;
  const renderedH = videoH * scale;
  const offsetX = (boxW - renderedW) / 2;
  const offsetY = (boxH - renderedH) / 2;

  return quad.map((pt) => ({
    x: (pt.x * renderedW + offsetX) / boxW,
    y: (pt.y * renderedH + offsetY) / boxH,
  })) as DocumentQuad;
}

/**
 * Remaps a normalized quad detected on a cropped video preview (e.g. 16:9)
 * into a full-sensor `ImageCapture.takePhoto()` image (e.g. 4:3) assuming
 * standard center-cropped sensor scaling.
 */
export function remapVideoQuadToPhoto(
  videoQuad: DocumentQuad,
  videoW: number,
  videoH: number,
  photoW: number,
  photoH: number
): DocumentQuad {
  if (videoW <= 0 || videoH <= 0 || photoW <= 0 || photoH <= 0) return videoQuad;
  const videoAspect = videoW / videoH;
  const photoAspect = photoW / photoH;
  if (Math.abs(videoAspect - photoAspect) < 0.015) {
    return videoQuad;
  }

  // Video stream center-crops the full camera sensor
  let cropW = 1;
  let cropH = 1;
  if (videoAspect > photoAspect) {
    // Video is wider -> vertically center-cropped
    cropH = photoAspect / videoAspect;
  } else {
    // Video is taller -> horizontally center-cropped
    cropW = videoAspect / photoAspect;
  }
  const offsetX = (1 - cropW) * 0.5;
  const offsetY = (1 - cropH) * 0.5;

  return videoQuad.map((pt) => ({
    x: clamp01(offsetX + pt.x * cropW),
    y: clamp01(offsetY + pt.y * cropH),
  })) as DocumentQuad;
}

function interiorAngleDeg(prev: Point2D, curr: Point2D, next: Point2D): number {
  const v1x = prev.x - curr.x;
  const v1y = prev.y - curr.y;
  const v2x = next.x - curr.x;
  const v2y = next.y - curr.y;
  const mag1 = Math.hypot(v1x, v1y);
  const mag2 = Math.hypot(v2x, v2y);
  if (mag1 < 1e-5 || mag2 < 1e-5) return 0;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (mag1 * mag2)));
  return (Math.acos(cos) * 180) / Math.PI;
}

/**
 * Shoelace normalized area in [0, 1] and geometric sanity checks
 * (rejects self-intersecting, tiny, or impossibly skewed quads).
 */
export function isReasonableDocumentQuad(
  quad: DocumentQuad,
  minArea = 0.12,
  maxArea = 0.97
): boolean {
  let area2 = 0;
  for (let i = 0; i < 4; i++) {
    const a = quad[i];
    const b = quad[(i + 1) % 4];
    area2 += a.x * b.y - b.x * a.y;
  }
  const area = Math.abs(area2) * 0.5;
  if (area < minArea || area > maxArea) return false;

  for (let i = 0; i < 4; i++) {
    const prev = quad[(i + 3) % 4];
    const curr = quad[i];
    const next = quad[(i + 1) % 4];
    const edgeLen = Math.hypot(next.x - curr.x, next.y - curr.y);
    if (edgeLen < 0.16) return false;
    const angle = interiorAngleDeg(prev, curr, next);
    if (angle < 32 || angle > 148) return false;
  }

  const bbox = quadToBoundingCrop(quad);
  return bbox.w >= 0.2 && bbox.h >= 0.2;
}
