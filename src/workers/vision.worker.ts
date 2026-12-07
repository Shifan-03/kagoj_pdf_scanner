import type { CropRect, DocumentQuad, Point2D } from '../types/kagoj';
import {
  applyFilterToPixelData,
  classifyPaperSize,
  detectDocumentBounds,
  normalizeCropRect,
  quadToBoundingCrop,
  rectToQuad,
  type DetectedDocumentBounds,
  type FilterOptions,
} from '../utils/imageFilterCore';
import {
  insetQuad,
  isReasonableDocumentQuad,
  remapVideoQuadToPhoto,
} from '../utils/documentDetector';

export interface VisionProcessOptions extends FilterOptions {
  rotation: number;
  crop: CropRect;
  quad?: DocumentQuad;
  maxWidth?: number;
  quality?: number;
}

export type VisionWorkerRequest =
  | {
      id: string;
      type: 'detectQuadFromRgba';
      buffer: ArrayBuffer;
      width: number;
      height: number;
    }
  | {
      id: string;
      type: 'warpAndProcess';
      sourceDataUrl: string;
      options: VisionProcessOptions;
    }
  | {
      id: string;
      type: 'detectAndWarp';
      sourceDataUrl: string;
      options: FilterOptions & {
        rotation?: number;
        maxWidth?: number;
        quality?: number;
        fallbackQuad?: DocumentQuad;
        fallbackVideoSize?: { width: number; height: number };
      };
    }
  | {
      id: string;
      type: 'processBatch';
      items: Array<{
        sourceDataUrl: string;
        options: VisionProcessOptions;
      }>;
    };

export type VisionWorkerResponse =
  | {
      id: string;
      type: 'progress';
      done: number;
      total: number;
    }
  | {
      id: string;
      type: 'detectQuadResult';
      bounds: DetectedDocumentBounds;
    }
  | {
      id: string;
      type: 'warpAndProcessResult';
      jpegBuffer: ArrayBuffer;
      width: number;
      height: number;
    }
  | {
      id: string;
      type: 'detectAndWarpResult';
      jpegBuffer: ArrayBuffer;
      width: number;
      height: number;
      bounds: DetectedDocumentBounds;
    }
  | {
      id: string;
      type: 'processBatchResult';
      results: Array<{
        jpegBuffer: ArrayBuffer;
        width: number;
        height: number;
      }>;
    }
  | {
      id: string;
      type: 'error';
      error: string;
    };

type OpenCvModule = typeof import('@techstark/opencv-js');

let cvReadyPromise: Promise<OpenCvModule> | null = null;

async function getOpenCv(): Promise<OpenCvModule> {
  if (!cvReadyPromise) {
    cvReadyPromise = (async () => {
      const mod = await import('@techstark/opencv-js');
      const raw = (mod as unknown as { default?: unknown }).default ?? mod;

      if (raw && typeof (raw as Promise<unknown>).then === 'function') {
        return await (raw as Promise<OpenCvModule>);
      }
      if (typeof raw === 'function') {
        const res = (raw as () => unknown)();
        if (res && typeof (res as Promise<unknown>).then === 'function') {
          return await (res as Promise<OpenCvModule>);
        }
        return res as OpenCvModule;
      }
      const obj = raw as OpenCvModule & { onRuntimeInitialized?: () => void };
      if (obj && typeof obj.Mat === 'function') {
        return obj;
      }
      if (obj && typeof obj === 'object') {
        await new Promise<void>((resolve) => {
          obj.onRuntimeInitialized = () => resolve();
        });
        return obj;
      }
      const globalCv = (globalThis as unknown as { cv?: OpenCvModule }).cv;
      if (globalCv && typeof globalCv.Mat === 'function') return globalCv;
      throw new Error('OpenCV.js runtime could not be initialized');
    })();
  }
  return cvReadyPromise;
}

function clamp01(n: number): number {
  return n < 0 ? 0 : n > 1 ? 1 : n;
}

function orderQuadPoints(pts: Point2D[]): DocumentQuad {
  // Sort into [TL, TR, BR, BL] using sum (x+y) and difference (y-x)
  let tl = pts[0];
  let br = pts[0];
  let tr = pts[0];
  let bl = pts[0];
  let minSum = Infinity;
  let maxSum = -Infinity;
  let minDiff = Infinity;
  let maxDiff = -Infinity;

  for (const p of pts) {
    const sum = p.x + p.y;
    const diff = p.y - p.x;
    if (sum < minSum) {
      minSum = sum;
      tl = p;
    }
    if (sum > maxSum) {
      maxSum = sum;
      br = p;
    }
    if (diff < minDiff) {
      minDiff = diff;
      tr = p;
    }
    if (diff > maxDiff) {
      maxDiff = diff;
      bl = p;
    }
  }
  return [
    { x: clamp01(tl.x), y: clamp01(tl.y) },
    { x: clamp01(tr.x), y: clamp01(tr.y) },
    { x: clamp01(br.x), y: clamp01(br.y) },
    { x: clamp01(bl.x), y: clamp01(bl.y) },
  ];
}

function dist(a: Point2D, b: Point2D, w: number, h: number): number {
  const dx = (a.x - b.x) * w;
  const dy = (a.y - b.y) * h;
  return Math.hypot(dx, dy);
}

function computeMedianIntensity(data: Uint8Array): number {
  const hist = new Int32Array(256);
  let total = 0;
  for (let i = 0; i < data.length; i += 4) {
    hist[data[i]]++;
    total++;
  }
  const half = total >> 1;
  let acc = 0;
  for (let v = 0; v < 256; v++) {
    acc += hist[v];
    if (acc >= half) return v;
  }
  return 128;
}

function findBestQuadInBinaryMat(
  cv: OpenCvModule,
  binMat: InstanceType<OpenCvModule['Mat']>,
  width: number,
  height: number
): { pts: DocumentQuad; area: number } | null {
  const contours = new cv.MatVector();
  const hierarchy = new cv.Mat();
  const frameArea = width * height;
  let bestScore = 0;
  let bestArea = 0;
  let bestPts: DocumentQuad | null = null;

  try {
    cv.findContours(binMat, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
    const count = contours.size();

    for (let i = 0; i < count; i++) {
      const cnt = contours.get(i);
      const approx = new cv.Mat();
      try {
        const area = cv.contourArea(cnt);
        if (area < frameArea * 0.14 || area > frameArea * 0.96) continue;
        const peri = cv.arcLength(cnt, true);
        if (peri <= 0) continue;

        let matched = false;
        for (const epsFactor of [0.02, 0.03, 0.04]) {
          cv.approxPolyDP(cnt, approx, epsFactor * peri, true);
          if (approx.rows === 4 && cv.isContourConvex(approx)) {
            matched = true;
            break;
          }
        }
        if (!matched) continue;

        const rawData = approx.data32S;
        const pts: Point2D[] = [
          { x: rawData[0] / width, y: rawData[1] / height },
          { x: rawData[2] / width, y: rawData[3] / height },
          { x: rawData[4] / width, y: rawData[5] / height },
          { x: rawData[6] / width, y: rawData[7] / height },
        ];
        const ordered = orderQuadPoints(pts);
        if (!isReasonableDocumentQuad(ordered, 0.14, 0.96)) continue;

        // Penalize bounding boxes touching all 4 image edges simultaneously
        const borderEps = 0.02;
        const touchesLeft = Math.min(ordered[0].x, ordered[3].x) < borderEps ? 1 : 0;
        const touchesRight = Math.max(ordered[1].x, ordered[2].x) > 1 - borderEps ? 1 : 0;
        const touchesTop = Math.min(ordered[0].y, ordered[1].y) < borderEps ? 1 : 0;
        const touchesBottom = Math.max(ordered[2].y, ordered[3].y) > 1 - borderEps ? 1 : 0;
        const borderPenalty = touchesLeft + touchesRight + touchesTop + touchesBottom === 4 ? 0.65 : 1;

        const score = area * borderPenalty;
        if (score > bestScore) {
          bestScore = score;
          bestArea = area;
          bestPts = ordered;
        }
      } finally {
        cnt.delete();
        approx.delete();
      }
    }
    return bestPts ? { pts: bestPts, area: bestArea } : null;
  } finally {
    contours.delete();
    hierarchy.delete();
  }
}

function detectQuadWithOpenCv(
  cv: OpenCvModule,
  rgbaData: Uint8ClampedArray,
  width: number,
  height: number
): DetectedDocumentBounds {
  const fallback = detectDocumentBounds(rgbaData, width, height);
  if (width < 40 || height < 40) return fallback;

  const src = cv.matFromImageData({
    data: rgbaData,
    width,
    height,
  } as ImageData);
  const gray = new cv.Mat();
  const med = new cv.Mat();
  const blurred = new cv.Mat();
  const edges = new cv.Mat();
  const closed = new cv.Mat();
  const dilated = new cv.Mat();
  const otsuBin = new cv.Mat();
  const kernelClose = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(7, 7));
  const kernelDilate = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 3));

  try {
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
    // Median blur removes ruled lines & pen noise while keeping crisp outer sheet borders
    cv.medianBlur(gray, med, 5);
    cv.GaussianBlur(med, blurred, new cv.Size(5, 5), 0);

    const medLum = computeMedianIntensity(med.data);
    const lowThresh = Math.max(18, Math.round(medLum * 0.42));
    const highThresh = Math.min(210, Math.max(lowThresh + 50, Math.round(medLum * 1.15)));

    // Pass 1: Adaptive Canny edge detection
    cv.Canny(blurred, edges, lowThresh, highThresh, 3, false);
    cv.morphologyEx(edges, closed, cv.MORPH_CLOSE, kernelClose);
    cv.dilate(closed, dilated, kernelDilate);

    let best = findBestQuadInBinaryMat(cv, dilated, width, height);

    // Pass 2: Otsu binary segmentation fallback for soft lighting / low edge contrast
    if (!best) {
      cv.threshold(blurred, otsuBin, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU);
      cv.morphologyEx(otsuBin, closed, cv.MORPH_CLOSE, kernelClose);
      best = findBestQuadInBinaryMat(cv, closed, width, height);
    }

    if (best) {
      const quad = best.pts;
      const crop = quadToBoundingCrop(quad);
      const frameArea = width * height;
      const estW = Math.max(
        dist(quad[0], quad[1], width, height),
        dist(quad[3], quad[2], width, height)
      );
      const estH = Math.max(
        dist(quad[0], quad[3], width, height),
        dist(quad[1], quad[2], width, height)
      );
      const sizeInfo = classifyPaperSize(estW, estH);
      return {
        crop,
        quad,
        autoCropped: true,
        ...sizeInfo,
        confidence: Math.min(1, Math.max(0.58, best.area / frameArea)),
      };
    }

    return fallback;
  } finally {
    src.delete();
    gray.delete();
    med.delete();
    blurred.delete();
    edges.delete();
    closed.delete();
    dilated.delete();
    otsuBin.delete();
    kernelClose.delete();
    kernelDilate.delete();
  }
}

function isTrivialQuad(quad: DocumentQuad): boolean {
  const eps = 0.008;
  return (
    Math.abs(quad[0].x) < eps &&
    Math.abs(quad[0].y) < eps &&
    Math.abs(quad[1].x - 1) < eps &&
    Math.abs(quad[1].y) < eps &&
    Math.abs(quad[2].x - 1) < eps &&
    Math.abs(quad[2].y - 1) < eps &&
    Math.abs(quad[3].x) < eps &&
    Math.abs(quad[3].y - 1) < eps
  );
}

/**
 * Studio-Grade Magic Color using OpenCV.js:
 * Stage 1: Morphological dilation + median blur illumination map -> division to eliminate shadows & yellow light.
 * Stage 2: CLAHE on LAB L-channel + Unsharp Masking so ink, highlighters, and diagrams pop vividly.
 */
function applyStudioMagicColorOpenCv(
  cv: OpenCvModule,
  rgbaMat: InstanceType<OpenCvModule['Mat']>,
  options: FilterOptions
): void {
  const h = rgbaMat.rows;
  const w = rgbaMat.cols;
  if (h < 16 || w < 16) return;

  const rgb = new cv.Mat();
  const small = new cv.Mat();
  const dilated = new cv.Mat();
  const med = new cv.Mat();
  const illumFull = new cv.Mat();
  const normalized = new cv.Mat();
  const lab = new cv.Mat();
  const labPlanes = new cv.MatVector();
  const lClahe = new cv.Mat();
  const labMerged = new cv.Mat();
  const rgbClahe = new cv.Mat();
  const blurred = new cv.Mat();
  const sharpened = new cv.Mat();
  const blended = new cv.Mat();
  const adjusted = new cv.Mat();

  const scale = Math.min(1, 320 / Math.max(w, h));
  const sw = Math.max(16, Math.round(w * scale));
  const sh = Math.max(16, Math.round(h * scale));
  const kernelSize = Math.max(9, Math.min(19, Math.round(Math.min(sw, sh) / 14) | 1));
  const kernel = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(kernelSize, kernelSize));
  const clahe = new cv.CLAHE(2.1, new cv.Size(8, 8));

  try {
    cv.cvtColor(rgbaMat, rgb, cv.COLOR_RGBA2RGB);

    // Stage 1: Estimate background illumination via morphological dilation + median blur
    cv.resize(rgb, small, new cv.Size(sw, sh), 0, 0, cv.INTER_AREA);
    cv.dilate(small, dilated, kernel);
    const medK = kernelSize >= 15 ? 15 : 11;
    cv.medianBlur(dilated, med, medK);
    cv.resize(med, illumFull, new cv.Size(w, h), 0, 0, cv.INTER_LINEAR);

    // Divide original image by background illumination map (neutralizes yellow tungsten light & shadows)
    cv.divide(rgb, illumFull, normalized, 255);

    // Stage 2: CLAHE on LAB L-channel
    cv.cvtColor(normalized, lab, cv.COLOR_RGB2Lab);
    cv.split(lab, labPlanes);
    const lOrig = labPlanes.get(0);
    try {
      clahe.apply(lOrig, lClahe);
      lClahe.copyTo(lOrig);
    } finally {
      lOrig.delete();
    }
    cv.merge(labPlanes, labMerged);
    cv.cvtColor(labMerged, rgbClahe, cv.COLOR_Lab2RGB);

    // Unsharp masking to make text, diagrams & highlighters pop
    const sharpBoost = 0.42 + Math.min(0.65, ((options.sharpness ?? 6) / 40) * 0.65);
    cv.GaussianBlur(rgbClahe, blurred, new cv.Size(0, 0), 1.35);
    cv.addWeighted(rgbClahe, 1 + sharpBoost, blurred, -sharpBoost, 0, sharpened);

    // Blend according to Filter Strength (intensity 0..100)
    const strength = Math.max(0, Math.min(1, (options.intensity ?? 100) / 100));
    if (strength < 0.999) {
      cv.addWeighted(sharpened, strength, rgb, 1 - strength, 0, blended);
    } else {
      sharpened.copyTo(blended);
    }

    // Optional brightness / contrast fine-tune
    if (options.brightness !== 0 || options.contrast !== 0) {
      const alpha = 1 + options.contrast / 65;
      const beta = (options.brightness / 40) * 45;
      blended.convertTo(adjusted, -1, alpha, beta);
      cv.cvtColor(adjusted, rgbaMat, cv.COLOR_RGB2RGBA);
    } else {
      cv.cvtColor(blended, rgbaMat, cv.COLOR_RGB2RGBA);
    }
  } finally {
    rgb.delete();
    small.delete();
    dilated.delete();
    med.delete();
    illumFull.delete();
    normalized.delete();
    lab.delete();
    labPlanes.delete();
    lClahe.delete();
    labMerged.delete();
    rgbClahe.delete();
    blurred.delete();
    sharpened.delete();
    blended.delete();
    adjusted.delete();
    kernel.delete();
    clahe.delete();
  }
}

async function decodeBitmap(sourceDataUrl: string): Promise<ImageBitmap> {
  const res = await fetch(sourceDataUrl);
  const blob = await res.blob();
  return createImageBitmap(blob);
}

async function renderWithVision(
  bitmap: ImageBitmap,
  options: VisionProcessOptions
): Promise<{ jpegBuffer: ArrayBuffer; width: number; height: number }> {
  if (typeof OffscreenCanvas === 'undefined') {
    throw new Error('OffscreenCanvas unavailable in worker');
  }

  const quad = options.quad ?? rectToQuad(normalizeCropRect(options.crop));
  const useWarp = Boolean(options.quad) && !isTrivialQuad(quad);

  const srcW = bitmap.width;
  const srcH = bitmap.height;

  // Determine destination dimensions before rotation
  let baseW: number;
  let baseH: number;
  if (useWarp) {
    const topW = dist(quad[0], quad[1], srcW, srcH);
    const botW = dist(quad[3], quad[2], srcW, srcH);
    const leftH = dist(quad[0], quad[3], srcW, srcH);
    const rightH = dist(quad[1], quad[2], srcW, srcH);
    baseW = Math.max(16, Math.round(Math.max(topW, botW)));
    baseH = Math.max(16, Math.round(Math.max(leftH, rightH)));
  } else {
    const crop = normalizeCropRect(options.crop);
    baseW = Math.max(1, Math.round(crop.w * srcW));
    baseH = Math.max(1, Math.round(crop.h * srcH));
  }

  const rot = ((options.rotation % 360) + 360) % 360;
  const rotated = rot === 90 || rot === 270;
  const maxW = options.maxWidth ?? 1600;
  const rawOutW = rotated ? baseH : baseW;
  const rawOutH = rotated ? baseW : baseH;
  const scale = rawOutW > maxW ? maxW / rawOutW : 1;

  const targetPreRotW = Math.max(1, Math.round(baseW * scale));
  const targetPreRotH = Math.max(1, Math.round(baseH * scale));
  const outW = rotated ? targetPreRotH : targetPreRotW;
  const outH = rotated ? targetPreRotW : targetPreRotH;

  let finalImageData: ImageData | null = null;

  // Use OpenCV.js when perspective warping OR when Studio Magic Color is active
  if (useWarp || options.mode === 'magic') {
    try {
      const cv = await getOpenCv();
      // Draw source bitmap to canvas (capped at 2200px to keep WASM memory snappy)
      const srcScale = Math.min(1, 2200 / Math.max(srcW, srcH));
      const decW = Math.max(16, Math.round(srcW * srcScale));
      const decH = Math.max(16, Math.round(srcH * srcScale));
      const srcCanvas = new OffscreenCanvas(decW, decH);
      let srcImgData: ImageData;
      try {
        const sctx = srcCanvas.getContext('2d');
        if (!sctx) throw new Error('2D context unavailable');
        sctx.drawImage(bitmap, 0, 0, decW, decH);
        srcImgData = sctx.getImageData(0, 0, decW, decH);
      } finally {
        srcCanvas.width = 0;
        srcCanvas.height = 0;
      }

      const srcMat = cv.matFromImageData(srcImgData);
      const workingMat = new cv.Mat();
      let rotatedMat: InstanceType<OpenCvModule['Mat']> | null = null;

      try {
        if (useWarp) {
          const srcTri = cv.matFromArray(4, 1, cv.CV_32FC2, [
            quad[0].x * decW,
            quad[0].y * decH,
            quad[1].x * decW,
            quad[1].y * decH,
            quad[2].x * decW,
            quad[2].y * decH,
            quad[3].x * decW,
            quad[3].y * decH,
          ]);
          const dstTri = cv.matFromArray(4, 1, cv.CV_32FC2, [
            0,
            0,
            targetPreRotW,
            0,
            targetPreRotW,
            targetPreRotH,
            0,
            targetPreRotH,
          ]);
          const M = cv.getPerspectiveTransform(srcTri, dstTri);
          try {
            cv.warpPerspective(
              srcMat,
              workingMat,
              M,
              new cv.Size(targetPreRotW, targetPreRotH),
              cv.INTER_CUBIC,
              cv.BORDER_REPLICATE
            );
          } finally {
            srcTri.delete();
            dstTri.delete();
            M.delete();
          }
        } else {
          const crop = normalizeCropRect(options.crop);
          const rx = Math.max(0, Math.min(decW - 1, Math.round(crop.x * decW)));
          const ry = Math.max(0, Math.min(decH - 1, Math.round(crop.y * decH)));
          const rw = Math.max(1, Math.min(decW - rx, Math.round(crop.w * decW)));
          const rh = Math.max(1, Math.min(decH - ry, Math.round(crop.h * decH)));
          const roi = srcMat.roi(new cv.Rect(rx, ry, rw, rh));
          try {
            cv.resize(roi, workingMat, new cv.Size(targetPreRotW, targetPreRotH), 0, 0, cv.INTER_AREA);
          } finally {
            roi.delete();
          }
        }

        // Apply rotation in OpenCV
        if (rot === 90) {
          rotatedMat = new cv.Mat();
          cv.rotate(workingMat, rotatedMat, cv.ROTATE_90_CLOCKWISE);
        } else if (rot === 180) {
          rotatedMat = new cv.Mat();
          cv.rotate(workingMat, rotatedMat, cv.ROTATE_180);
        } else if (rot === 270) {
          rotatedMat = new cv.Mat();
          cv.rotate(workingMat, rotatedMat, cv.ROTATE_90_COUNTERCLOCKWISE);
        }

        const activeMat = rotatedMat ?? workingMat;

        if (options.mode === 'magic') {
          applyStudioMagicColorOpenCv(cv, activeMat, options);
        } else if (
          options.mode !== 'original' ||
          options.brightness !== 0 ||
          options.contrast !== 0 ||
          (options.sharpness ?? 0) > 0
        ) {
          const rgbaCopy = new Uint8ClampedArray(activeMat.data);
          const filtered = applyFilterToPixelData(
            rgbaCopy,
            activeMat.cols,
            activeMat.rows,
            options
          );
          activeMat.data.set(filtered);
        }

        finalImageData = new ImageData(
          new Uint8ClampedArray(activeMat.data),
          activeMat.cols,
          activeMat.rows
        );
      } finally {
        srcMat.delete();
        workingMat.delete();
        if (rotatedMat) rotatedMat.delete();
      }
    } catch {
      finalImageData = null;
    }
  }

  const outCanvas = new OffscreenCanvas(outW, outH);
  try {
    const octx = outCanvas.getContext('2d');
    if (!octx) throw new Error('OffscreenCanvas 2D context unavailable');

    if (finalImageData) {
      if (finalImageData.width !== outW || finalImageData.height !== outH) {
        outCanvas.width = finalImageData.width;
        outCanvas.height = finalImageData.height;
      }
      octx.putImageData(finalImageData, 0, 0);
    } else {
      // Fast OffscreenCanvas fallback path (cropped & rotated)
      const crop = normalizeCropRect(options.crop);
      const sx = Math.round(crop.x * srcW);
      const sy = Math.round(crop.y * srcH);
      const sw = Math.max(1, Math.round(crop.w * srcW));
      const sh = Math.max(1, Math.round(crop.h * srcH));

      octx.save();
      octx.translate(outW / 2, outH / 2);
      octx.rotate((rot * Math.PI) / 180);
      const drawW = rotated ? outH : outW;
      const drawH = rotated ? outW : outH;
      octx.drawImage(bitmap, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
      octx.restore();

      if (
        options.mode !== 'original' ||
        options.brightness !== 0 ||
        options.contrast !== 0 ||
        (options.sharpness ?? 0) > 0
      ) {
        const imgData = octx.getImageData(0, 0, outW, outH);
        const filtered = applyFilterToPixelData(imgData.data, outW, outH, options);
        imgData.data.set(filtered);
        octx.putImageData(imgData, 0, 0);
      }
    }

    const finalW = outCanvas.width;
    const finalH = outCanvas.height;
    const outBlob = await outCanvas.convertToBlob({
      type: 'image/jpeg',
      quality: options.quality ?? 0.80,
    });
    return {
      jpegBuffer: await outBlob.arrayBuffer(),
      width: finalW,
      height: finalH,
    };
  } finally {
    outCanvas.width = 0;
    outCanvas.height = 0;
  }
}

self.onmessage = async (event: MessageEvent<VisionWorkerRequest>) => {
  const msg = event.data;
  try {
    if (msg.type === 'detectQuadFromRgba') {
      const rgba = new Uint8ClampedArray(msg.buffer);
      let bounds: DetectedDocumentBounds;
      try {
        const cv = await getOpenCv();
        bounds = detectQuadWithOpenCv(cv, rgba, msg.width, msg.height);
      } catch {
        bounds = detectDocumentBounds(rgba, msg.width, msg.height);
      }
      const response: VisionWorkerResponse = {
        id: msg.id,
        type: 'detectQuadResult',
        bounds,
      };
      self.postMessage(response);
      return;
    }

    if (msg.type === 'warpAndProcess') {
      const bitmap = await decodeBitmap(msg.sourceDataUrl);
      try {
        const result = await renderWithVision(bitmap, msg.options);
        const response: VisionWorkerResponse = {
          id: msg.id,
          type: 'warpAndProcessResult',
          ...result,
        };
        self.postMessage(response, { transfer: [result.jpegBuffer] });
      } finally {
        bitmap.close();
      }
      return;
    }

    if (msg.type === 'detectAndWarp') {
      const bitmap = await decodeBitmap(msg.sourceDataUrl);
      try {
        const sampleMax = 512;
        const sampleScale = Math.min(1, sampleMax / Math.max(bitmap.width, bitmap.height));
        const sw = Math.max(32, Math.round(bitmap.width * sampleScale));
        const sh = Math.max(32, Math.round(bitmap.height * sampleScale));
        const probe = new OffscreenCanvas(sw, sh);
        let bounds: DetectedDocumentBounds = {
          crop: { x: 0, y: 0, w: 1, h: 1 },
          quad: rectToQuad({ x: 0, y: 0, w: 1, h: 1 }),
          autoCropped: false,
          ...classifyPaperSize(bitmap.width, bitmap.height),
          confidence: 0,
        };
        try {
          const pctx = probe.getContext('2d');
          if (pctx) {
            pctx.drawImage(bitmap, 0, 0, sw, sh);
            const probeData = pctx.getImageData(0, 0, sw, sh);
            try {
              const cv = await getOpenCv();
              bounds = detectQuadWithOpenCv(cv, probeData.data, sw, sh);
            } catch {
              bounds = detectDocumentBounds(probeData.data, sw, sh);
            }
          }
        } finally {
          probe.width = 0;
          probe.height = 0;
        }

        if (!bounds.autoCropped && msg.options.fallbackQuad) {
          const remapped = msg.options.fallbackVideoSize
            ? remapVideoQuadToPhoto(
                msg.options.fallbackQuad,
                msg.options.fallbackVideoSize.width,
                msg.options.fallbackVideoSize.height,
                bitmap.width,
                bitmap.height
              )
            : msg.options.fallbackQuad;
          if (isReasonableDocumentQuad(remapped)) {
            const estW = Math.max(
              dist(remapped[0], remapped[1], bitmap.width, bitmap.height),
              dist(remapped[3], remapped[2], bitmap.width, bitmap.height)
            );
            const estH = Math.max(
              dist(remapped[0], remapped[3], bitmap.width, bitmap.height),
              dist(remapped[1], remapped[2], bitmap.width, bitmap.height)
            );
            bounds = {
              quad: remapped,
              crop: quadToBoundingCrop(remapped),
              autoCropped: true,
              ...classifyPaperSize(estW, estH),
              confidence: 0.72,
            };
          }
        }

        if (bounds.autoCropped && bounds.quad) {
          const tightQuad = insetQuad(bounds.quad, 0.004);
          bounds = {
            ...bounds,
            quad: tightQuad,
            crop: quadToBoundingCrop(tightQuad),
          };
        }

        const result = await renderWithVision(bitmap, {
          ...msg.options,
          rotation: msg.options.rotation ?? 0,
          crop: bounds.crop,
          quad: bounds.quad,
        });

        const response: VisionWorkerResponse = {
          id: msg.id,
          type: 'detectAndWarpResult',
          ...result,
          bounds,
        };
        self.postMessage(response, { transfer: [result.jpegBuffer] });
      } finally {
        bitmap.close();
      }
      return;
    }

    if (msg.type === 'processBatch') {
      const results: Array<{ jpegBuffer: ArrayBuffer; width: number; height: number }> = [];
      const transfers: ArrayBuffer[] = [];
      const total = msg.items.length;

      for (let i = 0; i < total; i++) {
        const item = msg.items[i];
        const bitmap = await decodeBitmap(item.sourceDataUrl);
        try {
          const res = await renderWithVision(bitmap, item.options);
          results.push(res);
          transfers.push(res.jpegBuffer);
        } finally {
          bitmap.close();
        }
        const progress: VisionWorkerResponse = {
          id: msg.id,
          type: 'progress',
          done: i + 1,
          total,
        };
        self.postMessage(progress);
      }

      const response: VisionWorkerResponse = {
        id: msg.id,
        type: 'processBatchResult',
        results,
      };
      self.postMessage(response, { transfer: transfers });
    }
  } catch (err) {
    const response: VisionWorkerResponse = {
      id: msg.id,
      type: 'error',
      error: err instanceof Error ? err.message : 'Vision worker failed',
    };
    self.postMessage(response);
  }
};
