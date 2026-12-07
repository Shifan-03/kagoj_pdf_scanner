import type { CropRect, DocumentQuad, FilterMode, Point2D } from '../types/kagoj';

export interface FilterOptions {
  mode: FilterMode;
  /** 0 to 100 filter blend strength (default 100) */
  intensity?: number;
  brightness: number; // -40 to 40
  contrast: number; // -40 to 40
  sharpness?: number; // 0 to 40
}

export interface DetectedDocumentBounds {
  crop: CropRect;
  quad?: DocumentQuad;
  autoCropped: boolean;
  paperFormat: 'A4 Portrait' | 'A4 Landscape' | 'ID Card' | 'Square' | 'Custom';
  aspectLabel: string;
  confidence: number;
}

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : Math.round(n);
}

function clamp01(n: number): number {
  return n < 0 ? 0 : n > 1 ? 1 : n;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Estimates slow-varying paper illumination (shadow & warm-light envelope) using a
 * downsampled 2-pass separable morphological max + box blur so handwriting & ruled lines
 * are ignored while shadows/uneven lighting across the page are captured cleanly.
 */
function estimateLocalPaperBackground(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): { map: Uint8Array; mapW: number; mapH: number } | null {
  if (width < 16 || height < 16) return null;

  const maxSide = 140;
  const scale = Math.min(1, maxSide / Math.max(width, height));
  const mapW = Math.max(12, Math.round(width * scale));
  const mapH = Math.max(12, Math.round(height * scale));

  const raw = new Uint8Array(mapW * mapH * 3);
  for (let y = 0; y < mapH; y++) {
    const sy = Math.min(height - 1, Math.floor((y + 0.5) * (height / mapH)));
    for (let x = 0; x < mapW; x++) {
      const sx = Math.min(width - 1, Math.floor((x + 0.5) * (width / mapW)));
      const idx = (sy * width + sx) * 4;
      const outIdx = (y * mapW + x) * 3;
      raw[outIdx] = rgba[idx];
      raw[outIdx + 1] = rgba[idx + 1];
      raw[outIdx + 2] = rgba[idx + 2];
    }
  }

  const radius = Math.max(3, Math.min(9, Math.round(Math.min(mapW, mapH) / 13)));
  const horiz = new Uint8Array(mapW * mapH * 3);

  // Pass 1: Horizontal sliding max per channel
  for (let y = 0; y < mapH; y++) {
    for (let x = 0; x < mapW; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(mapW - 1, x + radius);
      let maxR = 0;
      let maxG = 0;
      let maxB = 0;
      for (let kx = x0; kx <= x1; kx++) {
        const idx = (y * mapW + kx) * 3;
        if (raw[idx] > maxR) maxR = raw[idx];
        if (raw[idx + 1] > maxG) maxG = raw[idx + 1];
        if (raw[idx + 2] > maxB) maxB = raw[idx + 2];
      }
      const o = (y * mapW + x) * 3;
      horiz[o] = maxR;
      horiz[o + 1] = maxG;
      horiz[o + 2] = maxB;
    }
  }

  const vert = new Uint8Array(mapW * mapH * 3);
  // Pass 2: Vertical sliding max
  for (let y = 0; y < mapH; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(mapH - 1, y + radius);
    for (let x = 0; x < mapW; x++) {
      let maxR = 0;
      let maxG = 0;
      let maxB = 0;
      for (let ky = y0; ky <= y1; ky++) {
        const idx = (ky * mapW + x) * 3;
        if (horiz[idx] > maxR) maxR = horiz[idx];
        if (horiz[idx + 1] > maxG) maxG = horiz[idx + 1];
        if (horiz[idx + 2] > maxB) maxB = horiz[idx + 2];
      }
      const o = (y * mapW + x) * 3;
      vert[o] = maxR;
      vert[o + 1] = maxG;
      vert[o + 2] = maxB;
    }
  }

  // Pass 3: Smooth the coarse background envelope with separable 3x3 Gaussian-like blur
  const smoothH = new Uint8Array(mapW * mapH * 3);
  for (let y = 0; y < mapH; y++) {
    for (let x = 0; x < mapW; x++) {
      const xl = Math.max(0, x - 1);
      const xr = Math.min(mapW - 1, x + 1);
      const il = (y * mapW + xl) * 3;
      const ic = (y * mapW + x) * 3;
      const ir = (y * mapW + xr) * 3;
      for (let c = 0; c < 3; c++) {
        smoothH[ic + c] = (vert[il + c] + vert[ic + c] * 2 + vert[ir + c]) >> 2;
      }
    }
  }

  const smoothV = new Uint8Array(mapW * mapH * 3);
  for (let y = 0; y < mapH; y++) {
    const yt = Math.max(0, y - 1);
    const yb = Math.min(mapH - 1, y + 1);
    for (let x = 0; x < mapW; x++) {
      const it = (yt * mapW + x) * 3;
      const ic = (y * mapW + x) * 3;
      const ib = (yb * mapW + x) * 3;
      for (let c = 0; c < 3; c++) {
        smoothV[ic + c] = (smoothH[it + c] + smoothH[ic + c] * 2 + smoothH[ib + c]) >> 2;
      }
    }
  }

  return { map: smoothV, mapW, mapH };
}

interface BgEnvelope {
  map: Uint8Array;
  mapW: number;
  mapH: number;
}

const stdBgCache = new WeakMap<Uint8ClampedArray, BgEnvelope>();
const fineBgCache = new WeakMap<Uint8ClampedArray, BgEnvelope>();

/**
 * Edge-preserving bilateral blur over the coarse morphological paper envelope so
 * steep dark book-spine shadows are captured right up to the crease without blurring across it.
 */
function smoothEnvelopeEdgePreserving(
  vert: Uint8Array,
  mapW: number,
  mapH: number,
  edgePreserving: boolean
): Uint8Array {
  if (!edgePreserving) {
    const smoothH = new Uint8Array(mapW * mapH * 3);
    for (let y = 0; y < mapH; y++) {
      for (let x = 0; x < mapW; x++) {
        const xl = x > 0 ? x - 1 : 0;
        const xr = x + 1 < mapW ? x + 1 : mapW - 1;
        const il = (y * mapW + xl) * 3;
        const ic = (y * mapW + x) * 3;
        const ir = (y * mapW + xr) * 3;
        smoothH[ic] = (vert[il] + vert[ic] * 2 + vert[ir]) >> 2;
        smoothH[ic + 1] = (vert[il + 1] + vert[ic + 1] * 2 + vert[ir + 1]) >> 2;
        smoothH[ic + 2] = (vert[il + 2] + vert[ic + 2] * 2 + vert[ir + 2]) >> 2;
      }
    }
    const smoothV = new Uint8Array(mapW * mapH * 3);
    for (let y = 0; y < mapH; y++) {
      const yt = y > 0 ? y - 1 : 0;
      const yb = y + 1 < mapH ? y + 1 : mapH - 1;
      for (let x = 0; x < mapW; x++) {
        const it = (yt * mapW + x) * 3;
        const ic = (y * mapW + x) * 3;
        const ib = (yb * mapW + x) * 3;
        smoothV[ic] = (smoothH[it] + smoothH[ic] * 2 + smoothH[ib]) >> 2;
        smoothV[ic + 1] = (smoothH[it + 1] + smoothH[ic + 1] * 2 + smoothH[ib + 1]) >> 2;
        smoothV[ic + 2] = (smoothH[it + 2] + smoothH[ic + 2] * 2 + smoothH[ib + 2]) >> 2;
      }
    }
    return smoothV;
  }

  // Bilateral 3x3 smoothing preserving steep book-spine illumination boundaries
  const out = new Uint8Array(mapW * mapH * 3);
  const sigmaInv = 1 / (2 * 28 * 28);
  for (let y = 0; y < mapH; y++) {
    const y0 = y > 0 ? y - 1 : 0;
    const y1 = y + 1 < mapH ? y + 1 : mapH - 1;
    for (let x = 0; x < mapW; x++) {
      const x0 = x > 0 ? x - 1 : 0;
      const x1 = x + 1 < mapW ? x + 1 : mapW - 1;
      const ic = (y * mapW + x) * 3;
      const cLum = 0.299 * vert[ic] + 0.587 * vert[ic + 1] + 0.114 * vert[ic + 2];
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let sumW = 0;
      for (let ky = y0; ky <= y1; ky++) {
        for (let kx = x0; kx <= x1; kx++) {
          const ik = (ky * mapW + kx) * 3;
          const kLum = 0.299 * vert[ik] + 0.587 * vert[ik + 1] + 0.114 * vert[ik + 2];
          const diff = kLum - cLum;
          const w = Math.exp(-diff * diff * sigmaInv);
          sumR += vert[ik] * w;
          sumG += vert[ik + 1] * w;
          sumB += vert[ik + 2] * w;
          sumW += w;
        }
      }
      const invW = 1 / Math.max(1e-5, sumW);
      out[ic] = clampByte(sumR * invW);
      out[ic + 1] = clampByte(sumG * invW);
      out[ic + 2] = clampByte(sumB * invW);
    }
  }
  return out;
}

function getCachedPaperBackground(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  fineSpineMode = false
): BgEnvelope | null {
  if (width < 16 || height < 16) return null;
  const cache = fineSpineMode ? fineBgCache : stdBgCache;
  const cached = cache.get(rgba);
  if (cached) return cached;

  const maxSide = fineSpineMode ? 210 : 140;
  const scale = Math.min(1, maxSide / Math.max(width, height));
  const mapW = Math.max(12, Math.round(width * scale));
  const mapH = Math.max(12, Math.round(height * scale));

  const raw = new Uint8Array(mapW * mapH * 3);
  for (let y = 0; y < mapH; y++) {
    const sy = Math.min(height - 1, Math.floor((y + 0.5) * (height / mapH)));
    for (let x = 0; x < mapW; x++) {
      const sx = Math.min(width - 1, Math.floor((x + 0.5) * (width / mapW)));
      const idx = (sy * width + sx) * 4;
      const outIdx = (y * mapW + x) * 3;
      raw[outIdx] = rgba[idx];
      raw[outIdx + 1] = rgba[idx + 1];
      raw[outIdx + 2] = rgba[idx + 2];
    }
  }

  const radius = fineSpineMode
    ? Math.max(2, Math.min(6, Math.round(Math.min(mapW, mapH) / 28)))
    : Math.max(3, Math.min(9, Math.round(Math.min(mapW, mapH) / 13)));
  const horiz = new Uint8Array(mapW * mapH * 3);

  for (let y = 0; y < mapH; y++) {
    for (let x = 0; x < mapW; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(mapW - 1, x + radius);
      let maxR = 0;
      let maxG = 0;
      let maxB = 0;
      for (let kx = x0; kx <= x1; kx++) {
        const idx = (y * mapW + kx) * 3;
        if (raw[idx] > maxR) maxR = raw[idx];
        if (raw[idx + 1] > maxG) maxG = raw[idx + 1];
        if (raw[idx + 2] > maxB) maxB = raw[idx + 2];
      }
      const o = (y * mapW + x) * 3;
      horiz[o] = maxR;
      horiz[o + 1] = maxG;
      horiz[o + 2] = maxB;
    }
  }

  const vert = new Uint8Array(mapW * mapH * 3);
  for (let y = 0; y < mapH; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(mapH - 1, y + radius);
    for (let x = 0; x < mapW; x++) {
      let maxR = 0;
      let maxG = 0;
      let maxB = 0;
      for (let ky = y0; ky <= y1; ky++) {
        const idx = (ky * mapW + x) * 3;
        if (horiz[idx] > maxR) maxR = horiz[idx];
        if (horiz[idx + 1] > maxG) maxG = horiz[idx + 1];
        if (horiz[idx + 2] > maxB) maxB = horiz[idx + 2];
      }
      const o = (y * mapW + x) * 3;
      vert[o] = maxR;
      vert[o + 1] = maxG;
      vert[o + 2] = maxB;
    }
  }

  const map = smoothEnvelopeEdgePreserving(vert, mapW, mapH, fineSpineMode);
  const env: BgEnvelope = { map, mapW, mapH };
  cache.set(rgba, env);
  return env;
}

/**
 * Applies a fast 4-neighbor unsharp-mask pass to crisp up handwriting and small print.
 */
function applyUnsharpMask(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  amount: number
): Uint8ClampedArray {
  if (amount <= 0 || width < 3 || height < 3) return rgba;
  const strength = Math.min(1.8, (amount / 40) * 1.4);
  const out = new Uint8ClampedArray(rgba);

  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    const prevRow = (y - 1) * width;
    const nextRow = (y + 1) * width;
    for (let x = 1; x < width - 1; x++) {
      const c = (row + x) * 4;
      const l = (row + x - 1) * 4;
      const r = (row + x + 1) * 4;
      const u = (prevRow + x) * 4;
      const d = (nextRow + x) * 4;

      const avgR = (rgba[l] + rgba[r] + rgba[u] + rgba[d]) * 0.25;
      const avgG = (rgba[l + 1] + rgba[r + 1] + rgba[u + 1] + rgba[d + 1]) * 0.25;
      const avgB = (rgba[l + 2] + rgba[r + 2] + rgba[u + 2] + rgba[d + 2]) * 0.25;

      out[c] = clampByte(rgba[c] + (rgba[c] - avgR) * strength);
      out[c + 1] = clampByte(rgba[c + 1] + (rgba[c + 1] - avgG) * strength);
      out[c + 2] = clampByte(rgba[c + 2] + (rgba[c + 2] - avgB) * strength);
    }
  }
  return out;
}

/**
 * Fast 4x4 tile-grid CLAHE on the L* (luminance) channel inside Magic Pro,
 * giving studio-grade local clarity without blowing out paper highlights.
 */
function applyFastTileClaheOnRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  clipFactor = 2.2
): void {
  if (width < 32 || height < 32) return;
  const tilesX = 4;
  const tilesY = 4;
  const bins = 64;
  const luts = new Float32Array(tilesX * tilesY * bins);
  const hist = new Int32Array(bins);

  const tileW = width / tilesX;
  const tileH = height / tilesY;

  for (let ty = 0; ty < tilesY; ty++) {
    const yStart = Math.floor(ty * tileH);
    const yEnd = Math.min(height, Math.floor((ty + 1) * tileH));
    for (let tx = 0; tx < tilesX; tx++) {
      const xStart = Math.floor(tx * tileW);
      const xEnd = Math.min(width, Math.floor((tx + 1) * tileW));
      hist.fill(0);
      let count = 0;
      // Subsample step=2 for speed (~0.3ms across full 900px preview)
      for (let y = yStart; y < yEnd; y += 2) {
        const rowOffset = y * width;
        for (let x = xStart; x < xEnd; x += 2) {
          const idx = (rowOffset + x) * 4;
          const lum = 0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2];
          const bin = Math.min(bins - 1, Math.max(0, (lum * bins) >> 8));
          hist[bin]++;
          count++;
        }
      }
      if (count === 0) continue;

      const clipLimit = Math.max(2, Math.floor((count / bins) * clipFactor));
      let excess = 0;
      for (let b = 0; b < bins; b++) {
        if (hist[b] > clipLimit) {
          excess += hist[b] - clipLimit;
          hist[b] = clipLimit;
        }
      }
      const redist = Math.floor(excess / bins);
      for (let b = 0; b < bins; b++) {
        hist[b] += redist;
      }

      const lutBase = (ty * tilesX + tx) * bins;
      let cdf = 0;
      const denom = Math.max(1, count);
      for (let b = 0; b < bins; b++) {
        cdf += hist[b];
        const eq = Math.min(255, (cdf / denom) * 255);
        const origCenter = ((b + 0.5) / bins) * 255;
        // Blend 42% CLAHE + 58% original luminance so white paper stays crisp and dark ink deepens naturally
        luts[lutBase + b] = eq * 0.42 + origCenter * 0.58;
      }
    }
  }

  for (let y = 0; y < height; y++) {
    const gy = (y + 0.5) / tileH - 0.5;
    const ty0 = Math.max(0, Math.min(tilesY - 1, Math.floor(gy)));
    const ty1 = Math.max(0, Math.min(tilesY - 1, ty0 + 1));
    const fy = Math.max(0, Math.min(1, gy - ty0));
    const rowOff = y * width;

    for (let x = 0; x < width; x++) {
      const idx = (rowOff + x) * 4;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      // Preserve pure white paper floor without re-graying highlights
      if (lum >= 246) continue;

      const gx = (x + 0.5) / tileW - 0.5;
      const tx0 = Math.max(0, Math.min(tilesX - 1, Math.floor(gx)));
      const tx1 = Math.max(0, Math.min(tilesX - 1, tx0 + 1));
      const fx = Math.max(0, Math.min(1, gx - tx0));

      const bin = Math.min(bins - 1, Math.max(0, (lum * bins) >> 8));
      const v00 = luts[(ty0 * tilesX + tx0) * bins + bin];
      const v10 = luts[(ty0 * tilesX + tx1) * bins + bin];
      const v01 = luts[(ty1 * tilesX + tx0) * bins + bin];
      const v11 = luts[(ty1 * tilesX + tx1) * bins + bin];

      const top = v00 * (1 - fx) + v10 * fx;
      const bot = v01 * (1 - fx) + v11 * fx;
      const targetLum = top * (1 - fy) + bot * fy;

      const scale = lum > 2 ? targetLum / lum : 1;
      rgba[idx] = clampByte(r * scale);
      rgba[idx + 1] = clampByte(g * scale);
      rgba[idx + 2] = clampByte(b * scale);
    }
  }
}

/**
 * Khata Clean: Adaptive Sauvola/Bradley Integral-Image Thresholding with
 * pastel ruled-line/grid suppression (light blue, cyan, pink) and shadow removal.
 * Separates dark blue/black pen ink cleanly onto pure #FFFFFF paper.
 */
function applyKhataCleanPro(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: FilterOptions,
  bgMap: BgEnvelope | null,
  globalBgR: number,
  globalBgG: number,
  globalBgB: number
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba);
  const pixelCount = width * height;
  if (pixelCount === 0) return out;

  const inkY = new Float32Array(pixelCount);
  const normR = new Float32Array(pixelCount);
  const normG = new Float32Array(pixelCount);
  const normB = new Float32Array(pixelCount);

  const map = bgMap?.map;
  const mapW = bgMap?.mapW ?? 1;
  const mapH = bgMap?.mapH ?? 1;
  const xStep = bgMap ? (mapW - 1) / Math.max(1, width - 1) : 0;
  const yStep = bgMap ? (mapH - 1) / Math.max(1, height - 1) : 0;

  for (let y = 0; y < height; y++) {
    let bgY0 = 0;
    let bgY1 = 0;
    let fy = 0;
    if (map) {
      const gy = y * yStep;
      bgY0 = Math.floor(gy);
      bgY1 = bgY0 + 1 < mapH ? bgY0 + 1 : bgY0;
      fy = gy - bgY0;
    }

    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      const idx = p * 4;
      let bgR = globalBgR;
      let bgG = globalBgG;
      let bgB = globalBgB;

      if (map) {
        const gx = x * xStep;
        const x0 = Math.floor(gx);
        const x1 = x0 + 1 < mapW ? x0 + 1 : x0;
        const fx = gx - x0;
        const i00 = (bgY0 * mapW + x0) * 3;
        const i10 = (bgY0 * mapW + x1) * 3;
        const i01 = (bgY1 * mapW + x0) * 3;
        const i11 = (bgY1 * mapW + x1) * 3;
        const w00 = (1 - fx) * (1 - fy);
        const w10 = fx * (1 - fy);
        const w01 = (1 - fx) * fy;
        const w11 = fx * fy;
        bgR = Math.max(40, map[i00] * w00 + map[i10] * w10 + map[i01] * w01 + map[i11] * w11);
        bgG = Math.max(40, map[i00 + 1] * w00 + map[i10 + 1] * w10 + map[i01 + 1] * w01 + map[i11 + 1] * w11);
        bgB = Math.max(40, map[i00 + 2] * w00 + map[i10 + 2] * w10 + map[i01 + 2] * w01 + map[i11 + 2] * w11);
      }

      let nr = Math.min(255, (rgba[idx] / bgR) * 255);
      let ng = Math.min(255, (rgba[idx + 1] / bgG) * 255);
      let nb = Math.min(255, (rgba[idx + 2] / bgB) * 255);
      const lum = 0.299 * nr + 0.587 * ng + 0.114 * nb;

      const isPastelBlueRule = nb > 172 && nr > 110 && nb - nr > 18 && lum > 152;
      const isPastelPinkRule = nr > 175 && ng > 105 && nr - nb > 22 && lum > 148;

      if (isPastelBlueRule || isPastelPinkRule) {
        const suppressWeight = isPastelBlueRule
          ? smoothstep(148, 186, lum) * smoothstep(14, 34, nb - nr)
          : smoothstep(145, 182, lum) * smoothstep(18, 38, nr - nb);
        nr = nr + (255 - nr) * suppressWeight;
        ng = ng + (255 - ng) * suppressWeight;
        nb = nb + (255 - nb) * suppressWeight;
      }

      normR[p] = nr;
      normG[p] = ng;
      normB[p] = nb;
      const minCh = Math.min(nr, ng, nb);
      const postLum = 0.299 * nr + 0.587 * ng + 0.114 * nb;
      inkY[p] = postLum * 0.68 + minCh * 0.32;
    }
  }

  const stride = width + 1;
  const satSum = new Float64Array(stride * (height + 1));
  const satSq = new Float64Array(stride * (height + 1));

  for (let y = 1; y <= height; y++) {
    let rowSum = 0;
    let rowSq = 0;
    const srcRow = (y - 1) * width;
    const dstRow = y * stride;
    const prevDstRow = (y - 1) * stride;
    for (let x = 1; x <= width; x++) {
      const val = inkY[srcRow + x - 1];
      rowSum += val;
      rowSq += val * val;
      satSum[dstRow + x] = satSum[prevDstRow + x] + rowSum;
      satSq[dstRow + x] = satSq[prevDstRow + x] + rowSq;
    }
  }

  const radius = Math.max(2, Math.min(18, Math.round(Math.min(width, height) / 34)));
  const kSauvola = Math.max(0.12, Math.min(0.35, 0.22 - (options.contrast / 40) * 0.06));
  const bradleyRatio = Math.max(0.76, Math.min(0.93, 0.87 + (options.brightness / 40) * 0.05));

  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(height - 1, y + radius);
    const r0 = y0 * stride;
    const r1 = (y1 + 1) * stride;

    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(width - 1, x + radius);
      const area = Math.max(1, (x1 - x0 + 1) * (y1 - y0 + 1));

      const sum = satSum[r1 + x1 + 1] - satSum[r0 + x1 + 1] - satSum[r1 + x0] + satSum[r0 + x0];
      const sqSum = satSq[r1 + x1 + 1] - satSq[r0 + x1 + 1] - satSq[r1 + x0] + satSq[r0 + x0];

      const mean = sum / area;
      const variance = Math.max(0, sqSum / area - mean * mean);
      const stdDev = Math.sqrt(variance);

      const tSauvola = mean * (1 + kSauvola * (stdDev / 128 - 1));
      const tBradley = mean * bradleyRatio;
      const threshold = stdDev < 9 ? tBradley * 0.96 : Math.max(tBradley * 0.94, tSauvola);

      const p = y * width + x;
      const val = inkY[p];
      const whiteMix = smoothstep(threshold - 14, threshold + 4, val);

      const inkGamma = Math.pow(clamp01(val / Math.max(1, threshold + 18)), 1.32);
      const inkTarget = Math.min(185, inkGamma * 165);
      const inkScale = val > 1 ? inkTarget / val : 1;

      const ir = Math.min(255, normR[p] * inkScale);
      const ig = Math.min(255, normG[p] * inkScale);
      const ib = Math.min(255, normB[p] * inkScale);

      const idx = p * 4;
      out[idx] = clampByte(ir * (1 - whiteMix) + 255 * whiteMix);
      out[idx + 1] = clampByte(ig * (1 - whiteMix) + 255 * whiteMix);
      out[idx + 2] = clampByte(ib * (1 - whiteMix) + 255 * whiteMix);
    }
  }

  return out;
}

/**
 * Xerox B&W (Print-Ready): Morphological adaptive binarization with 3x3 speckle
 * noise removal & pinhole fill for crisp toner-saving black & white printing.
 */
function applyXeroxBwMorphological(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: FilterOptions,
  bgMap: BgEnvelope | null,
  globalBgLum: number
): Uint8ClampedArray {
  const pixelCount = width * height;
  const out = new Uint8ClampedArray(rgba);
  if (pixelCount === 0) return out;

  const brightShift = (options.brightness / 40) * 0.14;
  const contrastShift = (options.contrast / 40) * 0.08;
  const binary = new Uint8Array(pixelCount); // 1 = ink, 0 = pure white paper
  const tone = new Uint8Array(pixelCount);

  const map = bgMap?.map;
  const mapW = bgMap?.mapW ?? 1;
  const mapH = bgMap?.mapH ?? 1;
  const xStep = bgMap ? (mapW - 1) / Math.max(1, width - 1) : 0;
  const yStep = bgMap ? (mapH - 1) / Math.max(1, height - 1) : 0;

  for (let y = 0; y < height; y++) {
    let bgY0 = 0;
    let bgY1 = 0;
    let fy = 0;
    if (map) {
      const gy = y * yStep;
      bgY0 = Math.floor(gy);
      bgY1 = bgY0 + 1 < mapH ? bgY0 + 1 : bgY0;
      fy = gy - bgY0;
    }

    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      const idx = p * 4;
      let bgLum = globalBgLum;

      if (map) {
        const gx = x * xStep;
        const x0 = Math.floor(gx);
        const x1 = x0 + 1 < mapW ? x0 + 1 : x0;
        const fx = gx - x0;
        const i00 = (bgY0 * mapW + x0) * 3;
        const i10 = (bgY0 * mapW + x1) * 3;
        const i01 = (bgY1 * mapW + x0) * 3;
        const i11 = (bgY1 * mapW + x1) * 3;
        const w00 = (1 - fx) * (1 - fy);
        const w10 = fx * (1 - fy);
        const w01 = (1 - fx) * fy;
        const w11 = fx * fy;
        const bgR = map[i00] * w00 + map[i10] * w10 + map[i01] * w01 + map[i11] * w11;
        const bgG = map[i00 + 1] * w00 + map[i10 + 1] * w10 + map[i01 + 1] * w01 + map[i11 + 1] * w11;
        const bgB = map[i00 + 2] * w00 + map[i10 + 2] * w10 + map[i01 + 2] * w01 + map[i11 + 2] * w11;
        bgLum = Math.max(36, 0.299 * bgR + 0.587 * bgG + 0.114 * bgB);
      }

      const lum = 0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2];
      const ratio = lum / Math.max(36, bgLum) + brightShift;
      const lo = 0.58 - contrastShift;
      const hi = 0.80 - contrastShift * 0.5;
      const ramp = smoothstep(lo, hi, ratio);
      const val = clampByte(ramp * 255);
      tone[p] = val;
      binary[p] = val < 155 ? 1 : 0;
    }
  }

  // 3x3 Morphological Speckle Noise Removal (eliminates isolated toner dust while keeping strokes connected)
  if (width >= 3 && height >= 3) {
    for (let y = 1; y < height - 1; y++) {
      const row = y * width;
      for (let x = 1; x < width - 1; x++) {
        const p = row + x;
        const darkNeighbors =
          binary[p - width - 1] +
          binary[p - width] +
          binary[p - width + 1] +
          binary[p - 1] +
          binary[p + 1] +
          binary[p + width - 1] +
          binary[p + width] +
          binary[p + width + 1];

        if (binary[p] === 1 && darkNeighbors <= 1) {
          // Isolated speckle -> erase to pure white
          tone[p] = 255;
        } else if (binary[p] === 0 && darkNeighbors >= 7) {
          // 1px pinhole inside thick ink stroke -> solidify to pure black
          tone[p] = 8;
        }
      }
    }
  }

  for (let p = 0; p < pixelCount; p++) {
    const v = tone[p] >= 232 ? 255 : tone[p] <= 32 ? 0 : tone[p];
    const idx = p * 4;
    out[idx] = v;
    out[idx + 1] = v;
    out[idx + 2] = v;
  }
  return out;
}

/**
 * Pure deterministic pixel buffer filter for unit testing, <16ms 60fps canvas preview,
 * and full-resolution Web Worker processing.
 */
export function applyFilterToPixelData(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: FilterOptions
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba);
  const alpha = clamp01((options.intensity ?? 100) / 100);
  const brightOffset = (options.brightness / 40) * 60;
  const contrastFactor =
    (259 * ((options.contrast / 40) * 110 + 255)) /
    (255 * (259 - (options.contrast / 40) * 110));

  const fineSpineMode = options.mode === 'bookShadow';
  const bgMap =
    options.mode === 'original'
      ? null
      : getCachedPaperBackground(rgba, width, height, fineSpineMode);

  // Fallback bright reference for tiny synthetic unit-test buffers (< 16px)
  let globalBgR = 235;
  let globalBgG = 235;
  let globalBgB = 235;
  if (!bgMap && options.mode !== 'original') {
    let maxLum = 0;
    for (let i = 0; i < rgba.length; i += 4) {
      const lum = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
      if (lum > maxLum) {
        maxLum = lum;
        globalBgR = Math.max(180, rgba[i]);
        globalBgG = Math.max(180, rgba[i + 1]);
        globalBgB = Math.max(180, rgba[i + 2]);
      }
    }
    if (maxLum < 180) {
      globalBgR = 235;
      globalBgG = 235;
      globalBgB = 235;
    }
  }
  const globalBgLum = 0.299 * globalBgR + 0.587 * globalBgG + 0.114 * globalBgB;

  let preFiltered: Uint8ClampedArray | null = null;
  if (options.mode === 'khataPro') {
    preFiltered = applyKhataCleanPro(
      rgba,
      width,
      height,
      options,
      bgMap,
      globalBgR,
      globalBgG,
      globalBgB
    );
  } else if (options.mode === 'bw') {
    preFiltered = applyXeroxBwMorphological(
      rgba,
      width,
      height,
      options,
      bgMap,
      globalBgLum
    );
  }

  if (preFiltered) {
    const invAlpha = 1 - alpha;
    for (let idx = 0; idx < out.length; idx += 4) {
      let r = rgba[idx] * invAlpha + preFiltered[idx] * alpha;
      let g = rgba[idx + 1] * invAlpha + preFiltered[idx + 1] * alpha;
      let b = rgba[idx + 2] * invAlpha + preFiltered[idx + 2] * alpha;

      if (options.mode !== 'bw' && (options.brightness !== 0 || options.contrast !== 0)) {
        r = (r - 128) * contrastFactor + 128 + brightOffset;
        g = (g - 128) * contrastFactor + 128 + brightOffset;
        b = (b - 128) * contrastFactor + 128 + brightOffset;
      }

      out[idx] = clampByte(r);
      out[idx + 1] = clampByte(g);
      out[idx + 2] = clampByte(b);
    }

    const effectiveSharpness =
      options.sharpness !== undefined
        ? options.sharpness
        : options.mode === 'khataPro'
        ? Math.round(14 * alpha)
        : 0;
    return effectiveSharpness > 0 ? applyUnsharpMask(out, width, height, effectiveSharpness) : out;
  }

  const map = bgMap?.map;
  const mapW = bgMap?.mapW ?? 1;
  const mapH = bgMap?.mapH ?? 1;
  const xStep = bgMap ? (mapW - 1) / Math.max(1, width - 1) : 0;
  const yStep = bgMap ? (mapH - 1) / Math.max(1, height - 1) : 0;

  for (let y = 0; y < height; y++) {
    let bgY0 = 0;
    let bgY1 = 0;
    let fy = 0;
    if (map) {
      const gy = y * yStep;
      bgY0 = Math.floor(gy);
      bgY1 = bgY0 + 1 < mapH ? bgY0 + 1 : bgY0;
      fy = gy - bgY0;
    }
    const rowOff = y * width;

    for (let x = 0; x < width; x++) {
      const idx = (rowOff + x) * 4;
      const origR = rgba[idx];
      const origG = rgba[idx + 1];
      const origB = rgba[idx + 2];

      let bgR = globalBgR;
      let bgG = globalBgG;
      let bgB = globalBgB;

      if (map) {
        const gx = x * xStep;
        const x0 = Math.floor(gx);
        const x1 = x0 + 1 < mapW ? x0 + 1 : x0;
        const fx = gx - x0;
        const i00 = (bgY0 * mapW + x0) * 3;
        const i10 = (bgY0 * mapW + x1) * 3;
        const i01 = (bgY1 * mapW + x0) * 3;
        const i11 = (bgY1 * mapW + x1) * 3;
        const w00 = (1 - fx) * (1 - fy);
        const w10 = fx * (1 - fy);
        const w01 = (1 - fx) * fy;
        const w11 = fx * fy;
        bgR = Math.max(40, map[i00] * w00 + map[i10] * w10 + map[i01] * w01 + map[i11] * w11);
        bgG = Math.max(40, map[i00 + 1] * w00 + map[i10 + 1] * w10 + map[i01 + 1] * w01 + map[i11 + 1] * w11);
        bgB = Math.max(40, map[i00 + 2] * w00 + map[i10 + 2] * w10 + map[i01 + 2] * w01 + map[i11 + 2] * w11);
      }
      const bgLum = 0.299 * bgR + 0.587 * bgG + 0.114 * bgB;

      let r = origR;
      let g = origG;
      let b = origB;

      if (options.mode === 'magic') {
        const nr = Math.min(255, (r / bgR) * 255);
        const ng = Math.min(255, (g / bgG) * 255);
        const nb = Math.min(255, (b / bgB) * 255);

        r = nr * 0.9 + r * 0.1;
        g = ng * 0.9 + g * 0.1;
        b = nb * 0.9 + b * 0.1;

        const maxPre = Math.max(r, g, b);
        const minPre = Math.min(r, g, b);
        const chromaPre = maxPre - minPre;

        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const chromaBoost = 1 + 0.28 * smoothstep(18, 52, chromaPre);
        r = lum + (r - lum) * chromaBoost;
        g = lum + (g - lum) * chromaBoost;
        b = lum + (b - lum) * chromaBoost;

        const paperWeight =
          smoothstep(200, 236, minPre) * (1 - smoothstep(26, 62, chromaPre));
        const inkCurve = Math.pow(clamp01(lum / 255), 1.18) * 255;
        const ratio = lum > 1 ? inkCurve / lum : 1;
        r = r * ratio * (1 - paperWeight) + 255 * paperWeight;
        g = g * ratio * (1 - paperWeight) + 255 * paperWeight;
        b = b * ratio * (1 - paperWeight) + 255 * paperWeight;
      } else if (options.mode === 'vivid') {
        // Highlighter & Diagram Mode: bright white-balanced paper + vivid color saturation
        const nr = Math.min(255, (r / bgR) * 255);
        const ng = Math.min(255, (g / bgG) * 255);
        const nb = Math.min(255, (b / bgB) * 255);

        r = nr * 0.74 + r * 0.26;
        g = ng * 0.74 + g * 0.26;
        b = nb * 0.74 + b * 0.26;

        const maxPre = Math.max(r, g, b);
        const minPre = Math.min(r, g, b);
        const chromaPre = maxPre - minPre;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;

        // Boost colored highlighters & diagrams strongly while leaving gray/white paper neutral
        const satBoost = 1 + 0.52 * smoothstep(12, 42, chromaPre);
        r = lum + (r - lum) * satBoost;
        g = lum + (g - lum) * satBoost;
        b = lum + (b - lum) * satBoost;

        const paperWeight =
          smoothstep(196, 234, minPre) * (1 - smoothstep(22, 54, chromaPre));
        const liftedLum = Math.pow(clamp01(lum / 255), 0.92) * 255;
        const lumRatio = lum > 1 ? liftedLum / lum : 1;
        r = r * lumRatio * (1 - paperWeight) + 255 * paperWeight;
        g = g * lumRatio * (1 - paperWeight) + 255 * paperWeight;
        b = b * lumRatio * (1 - paperWeight) + 255 * paperWeight;
      } else if (options.mode === 'bookShadow') {
        // Edge-preserving spine illumination flattening + shadow ink recovery
        const nr = Math.min(255, (r / bgR) * 255);
        const ng = Math.min(255, (g / bgG) * 255);
        const nb = Math.min(255, (b / bgB) * 255);
        const nLum = 0.299 * nr + 0.587 * ng + 0.114 * nb;

        // Deep spine zones (where bgLum < 185) get extra tonal punch & paper whitening
        const spineDepth = 1 - smoothstep(85, 195, bgLum);
        const paperMix = smoothstep(186 - spineDepth * 16, 230 - spineDepth * 10, nLum);
        const inkGamma = Math.pow(clamp01(nLum / 245), 1.24 + spineDepth * 0.28) * 245;
        const scale = nLum > 1 ? inkGamma / nLum : 1;

        r = nr * scale * (1 - paperMix) + 255 * paperMix;
        g = ng * scale * (1 - paperMix) + 255 * paperMix;
        b = nb * scale * (1 - paperMix) + 255 * paperMix;
      } else if (options.mode === 'notes') {
        const nr = Math.min(255, (r / bgR) * 255);
        const ng = Math.min(255, (g / bgG) * 255);
        const nb = Math.min(255, (b / bgB) * 255);
        const nLum = 0.299 * nr + 0.587 * ng + 0.114 * nb;

        const whiteMix = smoothstep(206, 238, nLum);
        const inkLum = Math.pow(clamp01(nLum / 245), 1.38) * 245;
        const targetLum = inkLum * (1 - whiteMix) + 255 * whiteMix;

        const lumScale = nLum > 1 ? targetLum / nLum : 1;
        const colorKeep = 1 - whiteMix;
        r = nr * lumScale * colorKeep + 255 * whiteMix;
        g = ng * lumScale * colorKeep + 255 * whiteMix;
        b = nb * lumScale * colorKeep + 255 * whiteMix;
      } else if (options.mode === 'grayscale') {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const normLum = Math.min(255, (lum / Math.max(40, bgLum)) * 250);
        const blended = normLum * 0.65 + lum * 0.35;
        const lifted = (blended - 128) * 1.12 + 132;
        r = lifted;
        g = lifted;
        b = lifted;
      } else if (options.mode === 'lighten') {
        const nr = Math.min(255, (r / bgR) * 255);
        const ng = Math.min(255, (g / bgG) * 255);
        const nb = Math.min(255, (b / bgB) * 255);
        r = Math.pow(clamp01((r * 0.62 + nr * 0.38) / 255), 0.78) * 255;
        g = Math.pow(clamp01((g * 0.62 + ng * 0.38) / 255), 0.78) * 255;
        b = Math.pow(clamp01((b * 0.62 + nb * 0.38) / 255), 0.78) * 255;

        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        r = lum + (r - lum) * 1.1;
        g = lum + (g - lum) * 1.1;
        b = lum + (b - lum) * 1.1;
      }

      if (options.mode !== 'original' && alpha < 1) {
        const inv = 1 - alpha;
        r = origR * inv + r * alpha;
        g = origG * inv + g * alpha;
        b = origB * inv + b * alpha;
      }

      if (options.brightness !== 0 || options.contrast !== 0) {
        r = (r - 128) * contrastFactor + 128 + brightOffset;
        g = (g - 128) * contrastFactor + 128 + brightOffset;
        b = (b - 128) * contrastFactor + 128 + brightOffset;
      }

      out[idx] = clampByte(r);
      out[idx + 1] = clampByte(g);
      out[idx + 2] = clampByte(b);
    }
  }

  // Apply fast LAB-equivalent tile-grid CLAHE for Magic Pro
  if (options.mode === 'magic' && alpha > 0.05) {
    applyFastTileClaheOnRgba(out, width, height, 1.4 + 0.9 * alpha);
  }

  const effectiveSharpness =
    options.sharpness && options.sharpness > 0
      ? options.sharpness
      : options.mode === 'magic'
      ? Math.round(10 * alpha)
      : options.mode === 'vivid'
      ? Math.round(8 * alpha)
      : options.mode === 'bookShadow'
      ? Math.round(10 * alpha)
      : 0;

  if (effectiveSharpness > 0) {
    return applyUnsharpMask(out, width, height, effectiveSharpness);
  }

  return out;
}

export function normalizeCropRect(crop: CropRect): CropRect {
  const x = Math.max(0, Math.min(0.9, crop.x));
  const y = Math.max(0, Math.min(0.9, crop.y));
  const w = Math.max(0.1, Math.min(1 - x, crop.w));
  const h = Math.max(0.1, Math.min(1 - y, crop.h));
  return { x, y, w, h };
}

export function rectToQuad(crop: CropRect): DocumentQuad {
  const c = normalizeCropRect(crop);
  return [
    { x: c.x, y: c.y },
    { x: c.x + c.w, y: c.y },
    { x: c.x + c.w, y: c.y + c.h },
    { x: c.x, y: c.y + c.h },
  ];
}

export function normalizeQuad(quad: DocumentQuad): DocumentQuad {
  return [
    { x: clamp01(quad[0].x), y: clamp01(quad[0].y) },
    { x: clamp01(quad[1].x), y: clamp01(quad[1].y) },
    { x: clamp01(quad[2].x), y: clamp01(quad[2].y) },
    { x: clamp01(quad[3].x), y: clamp01(quad[3].y) },
  ];
}

export function quadToBoundingCrop(quad: DocumentQuad): CropRect {
  const xs = quad.map((p) => clamp01(p.x));
  const ys = quad.map((p) => clamp01(p.y));
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  return normalizeCropRect({
    x: minX,
    y: minY,
    w: maxX - minX,
    h: maxY - minY,
  });
}

function rotatePointForward(p: Point2D, rotation: number): Point2D {
  const rot = ((rotation % 360) + 360) % 360;
  if (rot === 90) return { x: 1 - p.y, y: p.x };
  if (rot === 180) return { x: 1 - p.x, y: 1 - p.y };
  if (rot === 270) return { x: p.y, y: 1 - p.x };
  return { x: p.x, y: p.y };
}

function rotatePointBackward(p: Point2D, rotation: number): Point2D {
  const rot = ((rotation % 360) + 360) % 360;
  if (rot === 90) return { x: p.y, y: 1 - p.x };
  if (rot === 180) return { x: 1 - p.x, y: 1 - p.y };
  if (rot === 270) return { x: 1 - p.y, y: p.x };
  return { x: p.x, y: p.y };
}

export function sourceQuadToDisplayQuad(quad: DocumentQuad, rotation: number): DocumentQuad {
  return normalizeQuad([
    rotatePointForward(quad[0], rotation),
    rotatePointForward(quad[1], rotation),
    rotatePointForward(quad[2], rotation),
    rotatePointForward(quad[3], rotation),
  ]);
}

export function displayQuadToSourceQuad(display: DocumentQuad, rotation: number): DocumentQuad {
  return normalizeQuad([
    rotatePointBackward(display[0], rotation),
    rotatePointBackward(display[1], rotation),
    rotatePointBackward(display[2], rotation),
    rotatePointBackward(display[3], rotation),
  ]);
}

export function quadMaxCornerDisplacement(a: DocumentQuad, b: DocumentQuad): number {
  let maxD = 0;
  for (let i = 0; i < 4; i++) {
    const d = Math.hypot(a[i].x - b[i].x, a[i].y - b[i].y);
    if (d > maxD) maxD = d;
  }
  return maxD;
}

export type CropHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'move';

export function sourceCropToDisplayCrop(crop: CropRect, rotation: number): CropRect {
  const rot = ((rotation % 360) + 360) % 360;
  const s = normalizeCropRect(crop);
  if (rot === 90) {
    return normalizeCropRect({
      x: 1 - (s.y + s.h),
      y: s.x,
      w: s.h,
      h: s.w,
    });
  }
  if (rot === 180) {
    return normalizeCropRect({
      x: 1 - (s.x + s.w),
      y: 1 - (s.y + s.h),
      w: s.w,
      h: s.h,
    });
  }
  if (rot === 270) {
    return normalizeCropRect({
      x: s.y,
      y: 1 - (s.x + s.w),
      w: s.h,
      h: s.w,
    });
  }
  return s;
}

export function displayCropToSourceCrop(display: CropRect, rotation: number): CropRect {
  const rot = ((rotation % 360) + 360) % 360;
  const d = normalizeCropRect(display);
  if (rot === 90) {
    return normalizeCropRect({
      x: d.y,
      y: 1 - (d.x + d.w),
      w: d.h,
      h: d.w,
    });
  }
  if (rot === 180) {
    return normalizeCropRect({
      x: 1 - (d.x + d.w),
      y: 1 - (d.y + d.h),
      w: d.w,
      h: d.h,
    });
  }
  if (rot === 270) {
    return normalizeCropRect({
      x: 1 - (d.y + d.h),
      y: d.x,
      w: d.h,
      h: d.w,
    });
  }
  return d;
}

export function adjustCropRectByHandle(
  start: CropRect,
  handle: CropHandle,
  dx: number,
  dy: number,
  minSize = 0.14
): CropRect {
  let left = start.x;
  let top = start.y;
  let right = start.x + start.w;
  let bottom = start.y + start.h;

  if (handle === 'move') {
    const w = right - left;
    const h = bottom - top;
    const nextLeft = Math.max(0, Math.min(1 - w, left + dx));
    const nextTop = Math.max(0, Math.min(1 - h, top + dy));
    return { x: nextLeft, y: nextTop, w, h };
  }

  if (handle === 'nw' || handle === 'w' || handle === 'sw') {
    left = Math.max(0, Math.min(right - minSize, left + dx));
  }
  if (handle === 'ne' || handle === 'e' || handle === 'se') {
    right = Math.min(1, Math.max(left + minSize, right + dx));
  }
  if (handle === 'nw' || handle === 'n' || handle === 'ne') {
    top = Math.max(0, Math.min(bottom - minSize, top + dy));
  }
  if (handle === 'sw' || handle === 's' || handle === 'se') {
    bottom = Math.min(1, Math.max(top + minSize, bottom + dy));
  }

  return normalizeCropRect({
    x: left,
    y: top,
    w: right - left,
    h: bottom - top,
  });
}

export function classifyPaperSize(
  pixelW: number,
  pixelH: number
): Pick<DetectedDocumentBounds, 'paperFormat' | 'aspectLabel'> {
  const ar = pixelW / Math.max(1, pixelH);
  if (ar >= 0.62 && ar <= 0.82) {
    return { paperFormat: 'A4 Portrait', aspectLabel: 'A4 (210×297 mm)' };
  }
  if (ar >= 1.24 && ar <= 1.54) {
    return { paperFormat: 'A4 Landscape', aspectLabel: 'A4 Landscape' };
  }
  if (ar > 1.54 && ar <= 2.0) {
    return { paperFormat: 'ID Card', aspectLabel: 'ID Card (86×54 mm)' };
  }
  if (ar >= 0.88 && ar <= 1.14) {
    return { paperFormat: 'Square', aspectLabel: '1:1 Square' };
  }
  return { paperFormat: 'Custom', aspectLabel: 'Auto Fit' };
}

export function detectDocumentBounds(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): DetectedDocumentBounds {
  const fallbackSize = classifyPaperSize(width, height);
  const fullCrop = { x: 0, y: 0, w: 1, h: 1 };
  const fullResult: DetectedDocumentBounds = {
    crop: fullCrop,
    quad: rectToQuad(fullCrop),
    autoCropped: false,
    ...fallbackSize,
    confidence: 0,
  };

  if (width < 24 || height < 24) return fullResult;

  const gridW = Math.min(80, width);
  const gridH = Math.min(80, height);

  const lumGrid = new Float32Array(gridW * gridH);
  const rGrid = new Float32Array(gridW * gridH);
  const gGrid = new Float32Array(gridW * gridH);
  const bGrid = new Float32Array(gridW * gridH);

  for (let gy = 0; gy < gridH; gy++) {
    const sy = Math.min(height - 1, Math.floor(((gy + 0.5) * height) / gridH));
    for (let gx = 0; gx < gridW; gx++) {
      const sx = Math.min(width - 1, Math.floor(((gx + 0.5) * width) / gridW));
      const idx = (sy * width + sx) * 4;
      const gi = gy * gridW + gx;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      rGrid[gi] = r;
      gGrid[gi] = g;
      bGrid[gi] = b;
      lumGrid[gi] = 0.299 * r + 0.587 * g + 0.114 * b;
    }
  }

  let edgeSumR = 0;
  let edgeSumG = 0;
  let edgeSumB = 0;
  let edgeSumLum = 0;
  let edgeCount = 0;

  let centerSumR = 0;
  let centerSumG = 0;
  let centerSumB = 0;
  let centerSumLum = 0;
  let centerCount = 0;

  const cx0 = Math.floor(gridW * 0.3);
  const cx1 = Math.ceil(gridW * 0.7);
  const cy0 = Math.floor(gridH * 0.3);
  const cy1 = Math.ceil(gridH * 0.7);

  for (let gy = 0; gy < gridH; gy++) {
    for (let gx = 0; gx < gridW; gx++) {
      const gi = gy * gridW + gx;
      const isEdge = gx < 3 || gx >= gridW - 3 || gy < 3 || gy >= gridH - 3;
      if (isEdge) {
        edgeSumR += rGrid[gi];
        edgeSumG += gGrid[gi];
        edgeSumB += bGrid[gi];
        edgeSumLum += lumGrid[gi];
        edgeCount++;
      }
      if (gx >= cx0 && gx < cx1 && gy >= cy0 && gy < cy1) {
        centerSumR += rGrid[gi];
        centerSumG += gGrid[gi];
        centerSumB += bGrid[gi];
        centerSumLum += lumGrid[gi];
        centerCount++;
      }
    }
  }

  const eR = edgeSumR / Math.max(1, edgeCount);
  const eG = edgeSumG / Math.max(1, edgeCount);
  const eB = edgeSumB / Math.max(1, edgeCount);
  const eLum = edgeSumLum / Math.max(1, edgeCount);

  const cR = centerSumR / Math.max(1, centerCount);
  const cG = centerSumG / Math.max(1, centerCount);
  const cB = centerSumB / Math.max(1, centerCount);
  const cLum = centerSumLum / Math.max(1, centerCount);

  const colorSep = Math.abs(cR - eR) + Math.abs(cG - eG) + Math.abs(cB - eB);
  const lumSep = cLum - eLum;

  if (colorSep < 65 && lumSep < 24) {
    return fullResult;
  }

  const isPaper = new Uint8Array(gridW * gridH);
  for (let i = 0; i < isPaper.length; i++) {
    const distToEdge =
      Math.abs(rGrid[i] - eR) + Math.abs(gGrid[i] - eG) + Math.abs(bGrid[i] - eB);
    const distToCenter =
      Math.abs(rGrid[i] - cR) + Math.abs(gGrid[i] - cG) + Math.abs(bGrid[i] - cB);
    const brighterThanMid = lumGrid[i] > (eLum + cLum) * 0.48 && lumSep > 20;
    if (distToEdge > distToCenter * 1.12 || brighterThanMid) {
      isPaper[i] = 1;
    }
  }

  const rowRatio = new Float32Array(gridH);
  const colRatio = new Float32Array(gridW);
  for (let gy = 0; gy < gridH; gy++) {
    let sum = 0;
    for (let gx = 0; gx < gridW; gx++) sum += isPaper[gy * gridW + gx];
    rowRatio[gy] = sum / gridW;
  }
  for (let gx = 0; gx < gridW; gx++) {
    let sum = 0;
    for (let gy = 0; gy < gridH; gy++) sum += isPaper[gy * gridW + gx];
    colRatio[gx] = sum / gridH;
  }

  let top = 0;
  while (top < gridH - 1 && rowRatio[top] < 0.45) top++;
  let bottom = gridH - 1;
  while (bottom > top && rowRatio[bottom] < 0.45) bottom--;

  let left = 0;
  while (left < gridW - 1 && colRatio[left] < 0.45) left++;
  let right = gridW - 1;
  while (right > left && colRatio[right] < 0.45) right--;

  const insetX = 0.006;
  const insetY = 0.006;
  const nx = clamp01(left / gridW + insetX);
  const ny = clamp01(top / gridH + insetY);
  const nx2 = clamp01((right + 1) / gridW - insetX);
  const ny2 = clamp01((bottom + 1) / gridH - insetY);
  const nw = nx2 - nx;
  const nh = ny2 - ny;

  if (nw < 0.28 || nh < 0.28 || (nw > 0.96 && nh > 0.96)) {
    return fullResult;
  }

  const cropped = normalizeCropRect({ x: nx, y: ny, w: nw, h: nh });
  const croppedW = cropped.w * width;
  const croppedH = cropped.h * height;
  const sizeInfo = classifyPaperSize(croppedW, croppedH);

  return {
    crop: cropped,
    quad: rectToQuad(cropped),
    autoCropped: true,
    ...sizeInfo,
    confidence: Math.min(1, colorSep / 180),
  };
}
