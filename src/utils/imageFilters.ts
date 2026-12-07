import type { CropRect, FilterMode } from '../types/kagoj';

export interface FilterOptions {
  mode: FilterMode;
  brightness: number; // -40 to 40
  contrast: number; // -40 to 40
}

export interface DetectedDocumentBounds {
  crop: CropRect;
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

function sampleBackgroundRGB(
  bg: { map: Uint8Array; mapW: number; mapH: number },
  x: number,
  y: number,
  width: number,
  height: number
): [number, number, number] {
  const gx = (x / Math.max(1, width - 1)) * (bg.mapW - 1);
  const gy = (y / Math.max(1, height - 1)) * (bg.mapH - 1);
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const x1 = Math.min(bg.mapW - 1, x0 + 1);
  const y1 = Math.min(bg.mapH - 1, y0 + 1);
  const fx = gx - x0;
  const fy = gy - y0;

  const i00 = (y0 * bg.mapW + x0) * 3;
  const i10 = (y0 * bg.mapW + x1) * 3;
  const i01 = (y1 * bg.mapW + x0) * 3;
  const i11 = (y1 * bg.mapW + x1) * 3;

  const w00 = (1 - fx) * (1 - fy);
  const w10 = fx * (1 - fy);
  const w01 = (1 - fx) * fy;
  const w11 = fx * fy;

  return [
    Math.max(40, bg.map[i00] * w00 + bg.map[i10] * w10 + bg.map[i01] * w01 + bg.map[i11] * w11),
    Math.max(40, bg.map[i00 + 1] * w00 + bg.map[i10 + 1] * w10 + bg.map[i01 + 1] * w01 + bg.map[i11 + 1] * w11),
    Math.max(40, bg.map[i00 + 2] * w00 + bg.map[i10 + 2] * w10 + bg.map[i01 + 2] * w01 + bg.map[i11 + 2] * w11),
  ];
}

/**
 * Pure deterministic pixel buffer filter for unit testing & canvas processing.
 * Uses local background paper illumination normalization for CamScanner-grade results.
 */
export function applyFilterToPixelData(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: FilterOptions
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba);
  const brightOffset = (options.brightness / 40) * 60;
  const contrastFactor =
    (259 * ((options.contrast / 40) * 110 + 255)) /
    (255 * (259 - (options.contrast / 40) * 110));

  const bgMap =
    options.mode === 'original' ? null : estimateLocalPaperBackground(rgba, width, height);

  // Fallback global bright reference for tiny synthetic unit-test buffers (< 16px)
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

  for (let idx = 0, p = 0; idx < out.length; idx += 4, p++) {
    let r = out[idx];
    let g = out[idx + 1];
    let b = out[idx + 2];

    const px = p % Math.max(1, width);
    const py = Math.floor(p / Math.max(1, width));

    const [bgR, bgG, bgB] = bgMap
      ? sampleBackgroundRGB(bgMap, px, py, width, height)
      : [globalBgR, globalBgG, globalBgB];
    const bgLum = 0.299 * bgR + 0.587 * bgG + 0.114 * bgB;

    if (options.mode === 'magic') {
      // CamScanner-style Magic Color: neutralizes uneven paper shadow/yellow cast,
      // lifts paper cleanly toward pure white while keeping colored pen inks & diagrams rich.
      const nr = Math.min(255, (r / bgR) * 255);
      const ng = Math.min(255, (g / bgG) * 255);
      const nb = Math.min(255, (b / bgB) * 255);

      r = nr * 0.88 + r * 0.12;
      g = ng * 0.88 + g * 0.12;
      b = nb * 0.88 + b * 0.12;

      const maxPre = Math.max(r, g, b);
      const minPre = Math.min(r, g, b);
      const chromaPre = maxPre - minPre;

      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      // Only boost saturation on genuinely colored ink/highlighters; keep warm paper neutral
      const chromaBoost = 1 + 0.26 * smoothstep(20, 56, chromaPre);
      r = lum + (r - lum) * chromaBoost;
      g = lum + (g - lum) * chromaBoost;
      b = lum + (b - lum) * chromaBoost;

      // Smooth S-curve + pure paper whitening for bright low-chroma background
      const paperWeight =
        smoothstep(202, 236, minPre) * (1 - smoothstep(26, 62, chromaPre));
      const inkCurve = Math.pow(clamp01(lum / 255), 1.16) * 255;
      const ratio = lum > 1 ? inkCurve / lum : 1;
      r = r * ratio * (1 - paperWeight) + 255 * paperWeight;
      g = g * ratio * (1 - paperWeight) + 255 * paperWeight;
      b = b * ratio * (1 - paperWeight) + 255 * paperWeight;
    } else if (options.mode === 'notes') {
      // Clean Khata / Document mode: removes shadows & warm paper tint smoothly while keeping ink sharp & anti-aliased.
      const nr = Math.min(255, (r / bgR) * 255);
      const ng = Math.min(255, (g / bgG) * 255);
      const nb = Math.min(255, (b / bgB) * 255);
      const nLum = 0.299 * nr + 0.587 * ng + 0.114 * nb;

      // Smooth continuous tone curve: paper (>212 normalized) -> pure crisp white; ink (<180) -> rich dark readable stroke
      const whiteMix = smoothstep(206, 238, nLum);
      const inkLum = Math.pow(clamp01(nLum / 245), 1.38) * 245;
      const targetLum = inkLum * (1 - whiteMix) + 255 * whiteMix;

      // Keep subtle natural ink color (e.g. blue ballpoint) while stripping warm paper tint
      const lumScale = nLum > 1 ? targetLum / nLum : 1;
      const colorKeep = 1 - whiteMix;
      r = nr * lumScale * colorKeep + 255 * whiteMix;
      g = ng * lumScale * colorKeep + 255 * whiteMix;
      b = nb * lumScale * colorKeep + 255 * whiteMix;
    } else if (options.mode === 'bw') {
      // Crisp B&W Print: local adaptive thresholding with smooth anti-aliased edge band
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const ratio = lum / Math.max(36, bgLum);
      const adj = ratio + brightOffset / 340;
      const ramp = smoothstep(0.62, 0.84, adj);
      const val = 12 + ramp * 243;
      r = val;
      g = val;
      b = val;
    } else if (options.mode === 'grayscale') {
      // Soft photographic grayscale with gentle illumination evening
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const normLum = Math.min(255, (lum / Math.max(40, bgLum)) * 250);
      const blended = normLum * 0.65 + lum * 0.35;
      const lifted = (blended - 128) * 1.12 + 132;
      r = lifted;
      g = lifted;
      b = lifted;
    } else if (options.mode === 'lighten') {
      // Bright Book / Dim Room rescue: soft gamma lift + mild shadow recovery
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

    // Always honor manual Brightness & Contrast sliders on top of every filter
    if (options.brightness !== 0 || options.contrast !== 0) {
      r = (r - 128) * contrastFactor + 128 + brightOffset;
      g = (g - 128) * contrastFactor + 128 + brightOffset;
      b = (b - 128) * contrastFactor + 128 + brightOffset;
    }

    out[idx] = clampByte(r);
    out[idx + 1] = clampByte(g);
    out[idx + 2] = clampByte(b);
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

export type CropHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'move';

/**
 * Converts a crop rect stored in unrotated original image coordinates
 * into the rotated display preview coordinates (0..1).
 */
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

/**
 * Inverse of sourceCropToDisplayCrop: converts a crop box dragged on the
 * rotated display preview back into unrotated original image coordinates.
 */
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

/**
 * Computes an updated normalized crop rectangle when dragging any corner,
 * edge, or interior ('move') handle by normalized delta (dx, dy).
 */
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

/**
 * Pure CamScanner-style automatic paper boundary & physical size detector.
 * Scans a fast grid to separate bright/neutral document paper from surrounding desk/table borders.
 */
export function detectDocumentBounds(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): DetectedDocumentBounds {
  const fallbackSize = classifyPaperSize(width, height);
  const fullResult: DetectedDocumentBounds = {
    crop: { x: 0, y: 0, w: 1, h: 1 },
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

  // Sample outer 5% ring (desk/background) and center 40% box (paper)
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

  // If the perimeter already looks like the paper itself, don't crop unnecessarily
  if (colorSep < 65 && lumSep < 24) {
    return fullResult;
  }

  // Classify each grid cell as "paper/foreground" if it sits closer to center paper than outer desk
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

  // Compute row & col paper ratios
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

  // Accept crop only if meaningful border was trimmed and detected paper isn't tiny noise
  if (nw < 0.28 || nh < 0.28 || (nw > 0.96 && nh > 0.96)) {
    return fullResult;
  }

  const cropped = normalizeCropRect({ x: nx, y: ny, w: nw, h: nh });
  const croppedW = cropped.w * width;
  const croppedH = cropped.h * height;
  const sizeInfo = classifyPaperSize(croppedW, croppedH);

  return {
    crop: cropped,
    autoCropped: true,
    ...sizeInfo,
    confidence: Math.min(1, colorSep / 180),
  };
}

/**
 * Browser canvas processor: crops, rotates, resizes to max 1600px, and applies pixel filter.
 */
export async function processImageDataUrl(
  sourceDataUrl: string,
  options: FilterOptions & { rotation: number; crop: CropRect; maxWidth?: number; quality?: number }
): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await loadImageElement(sourceDataUrl);
  return processLoadedImageElement(img, options);
}

/**
 * Loads an image once, automatically detects its paper bounds & size, and renders the filtered output.
 */
export async function autoDetectAndProcessDataUrl(
  sourceDataUrl: string,
  options: FilterOptions & { rotation?: number; maxWidth?: number; quality?: number }
): Promise<{
  dataUrl: string;
  width: number;
  height: number;
  bounds: DetectedDocumentBounds;
}> {
  const img = await loadImageElement(sourceDataUrl);

  // Sample image onto a small analysis canvas to detect document borders
  const sampleMax = 240;
  const sampleScale = Math.min(1, sampleMax / Math.max(img.naturalWidth, img.naturalHeight));
  const sw = Math.max(24, Math.round(img.naturalWidth * sampleScale));
  const sh = Math.max(24, Math.round(img.naturalHeight * sampleScale));

  const probe = document.createElement('canvas');
  probe.width = sw;
  probe.height = sh;
  const pctx = probe.getContext('2d');
  let bounds: DetectedDocumentBounds = {
    crop: { x: 0, y: 0, w: 1, h: 1 },
    autoCropped: false,
    ...classifyPaperSize(img.naturalWidth, img.naturalHeight),
    confidence: 0,
  };
  if (pctx) {
    pctx.drawImage(img, 0, 0, sw, sh);
    const probeData = pctx.getImageData(0, 0, sw, sh);
    bounds = detectDocumentBounds(probeData.data, sw, sh);
  }

  const rendered = await processLoadedImageElement(img, {
    mode: options.mode,
    brightness: options.brightness,
    contrast: options.contrast,
    rotation: options.rotation ?? 0,
    crop: bounds.crop,
    maxWidth: options.maxWidth,
    quality: options.quality,
  });

  return { ...rendered, bounds };
}

function processLoadedImageElement(
  img: HTMLImageElement,
  options: FilterOptions & { rotation: number; crop: CropRect; maxWidth?: number; quality?: number }
): { dataUrl: string; width: number; height: number } {
  const crop = normalizeCropRect(options.crop);

  const sx = Math.round(crop.x * img.naturalWidth);
  const sy = Math.round(crop.y * img.naturalHeight);
  const sw = Math.max(1, Math.round(crop.w * img.naturalWidth));
  const sh = Math.max(1, Math.round(crop.h * img.naturalHeight));

  const rot = ((options.rotation % 360) + 360) % 360;
  const rotated = rot === 90 || rot === 270;
  const maxW = options.maxWidth ?? 1600;
  const rawOutW = rotated ? sh : sw;
  const rawOutH = rotated ? sw : sh;
  const scale = rawOutW > maxW ? maxW / rawOutW : 1;

  const outW = Math.max(1, Math.round(rawOutW * scale));
  const outH = Math.max(1, Math.round(rawOutH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.save();
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate((rot * Math.PI) / 180);
  const drawW = rotated ? outH : outW;
  const drawH = rotated ? outW : outH;
  ctx.drawImage(img, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  if (
    options.mode !== 'original' ||
    options.brightness !== 0 ||
    options.contrast !== 0
  ) {
    const imgData = ctx.getImageData(0, 0, outW, outH);
    const filtered = applyFilterToPixelData(imgData.data, outW, outH, options);
    imgData.data.set(filtered);
    ctx.putImageData(imgData, 0, 0);
  }

  return {
    dataUrl: canvas.toDataURL('image/jpeg', options.quality ?? 0.86),
    width: outW,
    height: outH,
  };
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = src;
  });
}
