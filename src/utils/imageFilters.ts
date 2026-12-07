import type { CropRect, DocumentQuad } from '../types/kagoj';
import {
  applyFilterToPixelData,
  classifyPaperSize,
  detectDocumentBounds,
  normalizeCropRect,
  rectToQuad,
  type DetectedDocumentBounds,
  type FilterOptions,
} from './imageFilterCore';
import type {
  ImageWorkerRequest,
  ImageWorkerResponse,
  ProcessImageJobOptions,
} from '../workers/imageProcessor.worker';
import type {
  VisionWorkerRequest,
  VisionWorkerResponse,
} from '../workers/vision.worker';
import {
  insetQuad,
  isReasonableDocumentQuad,
  remapVideoQuadToPhoto,
} from './documentDetector';
import { quadToBoundingCrop } from './imageFilterCore';

export * from './imageFilterCore';
export * from './documentDetector';

interface PendingJob<T> {
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
  onProgress?: (done: number, total: number) => void;
}

let imageWorker: Worker | null = null;
let jobCounter = 0;
const pendingJobs = new Map<string, PendingJob<ImageWorkerResponse>>();

let visionWorker: Worker | null = null;
let visionJobCounter = 0;
const pendingVisionJobs = new Map<string, PendingJob<VisionWorkerResponse>>();

function canUseOffscreenWorker(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof Worker !== 'undefined' &&
    typeof OffscreenCanvas !== 'undefined' &&
    typeof createImageBitmap === 'function'
  );
}

function canUsePixelWorker(): boolean {
  return typeof window !== 'undefined' && typeof Worker !== 'undefined';
}

function getImageWorker(): Worker {
  if (!imageWorker) {
    imageWorker = new Worker(
      new URL('../workers/imageProcessor.worker.ts', import.meta.url),
      { type: 'module' }
    );
    imageWorker.onmessage = (event: MessageEvent<ImageWorkerResponse>) => {
      const msg = event.data;
      const job = pendingJobs.get(msg.id);
      if (!job) return;
      if (msg.type === 'progress') {
        job.onProgress?.(msg.done, msg.total);
        return;
      }
      pendingJobs.delete(msg.id);
      if (msg.type === 'error') {
        job.reject(new Error(msg.error));
      } else {
        job.resolve(msg);
      }
    };
    imageWorker.onerror = (err) => {
      for (const [, job] of pendingJobs) {
        job.reject(err);
      }
      pendingJobs.clear();
      imageWorker?.terminate();
      imageWorker = null;
    };
  }
  return imageWorker;
}

function getVisionWorker(): Worker {
  if (!visionWorker) {
    visionWorker = new Worker(
      new URL('../workers/vision.worker.ts', import.meta.url),
      { type: 'module' }
    );
    visionWorker.onmessage = (event: MessageEvent<VisionWorkerResponse>) => {
      const msg = event.data;
      const job = pendingVisionJobs.get(msg.id);
      if (!job) return;
      if (msg.type === 'progress') {
        job.onProgress?.(msg.done, msg.total);
        return;
      }
      pendingVisionJobs.delete(msg.id);
      if (msg.type === 'error') {
        job.reject(new Error(msg.error));
      } else {
        job.resolve(msg);
      }
    };
    visionWorker.onerror = (err) => {
      for (const [, job] of pendingVisionJobs) {
        job.reject(err);
      }
      pendingVisionJobs.clear();
      visionWorker?.terminate();
      visionWorker = null;
    };
  }
  return visionWorker;
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type ImageWorkerPayload = DistributiveOmit<ImageWorkerRequest, 'id'>;
type VisionWorkerPayload = DistributiveOmit<VisionWorkerRequest, 'id'>;

function runWorkerRequest(
  payload: ImageWorkerPayload,
  transfer: Transferable[] = [],
  onProgress?: (done: number, total: number) => void
): Promise<ImageWorkerResponse> {
  const id = `img-job-${++jobCounter}`;
  const worker = getImageWorker();
  return new Promise((resolve, reject) => {
    pendingJobs.set(id, { resolve, reject, onProgress });
    worker.postMessage({ ...payload, id } as ImageWorkerRequest, transfer);
  });
}

function runVisionRequest(
  payload: VisionWorkerPayload,
  transfer: Transferable[] = [],
  onProgress?: (done: number, total: number) => void
): Promise<VisionWorkerResponse> {
  const id = `vis-job-${++visionJobCounter}`;
  const worker = getVisionWorker();
  return new Promise((resolve, reject) => {
    pendingVisionJobs.set(id, { resolve, reject, onProgress });
    worker.postMessage({ ...payload, id } as VisionWorkerRequest, transfer);
  });
}

function arrayBufferToDataUrl(buffer: ArrayBuffer, mime = 'image/jpeg'): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x2000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return `data:${mime};base64,${btoa(binary)}`;
}

async function applyFilterWithPixelWorker(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: FilterOptions
): Promise<Uint8ClampedArray> {
  if (!canUsePixelWorker()) {
    return applyFilterToPixelData(rgba, width, height, options);
  }
  const copy = new Uint8ClampedArray(rgba);
  const buf = copy.buffer as ArrayBuffer;
  const res = await runWorkerRequest(
    {
      type: 'filterPixels',
      buffer: buf,
      width,
      height,
      options,
    },
    [buf]
  );
  if (res.type !== 'filterPixelsResult') {
    throw new Error('Unexpected worker response');
  }
  return new Uint8ClampedArray(res.buffer);
}

/**
 * Real-time OpenCV contour + largest quadrilateral corner detector for live camera frames.
 */
export async function detectDocumentQuadFromFrame(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): Promise<DetectedDocumentBounds> {
  if (canUsePixelWorker()) {
    try {
      const copy = new Uint8ClampedArray(rgba);
      const buf = copy.buffer as ArrayBuffer;
      const res = await runVisionRequest(
        {
          type: 'detectQuadFromRgba',
          buffer: buf,
          width,
          height,
        },
        [buf]
      );
      if (res.type === 'detectQuadResult') {
        return res.bounds;
      }
    } catch {
      // Fall back to deterministic core detector
    }
  }
  return detectDocumentBounds(rgba, width, height);
}

/**
 * Off-main-thread image processor returning a JPEG Blob.
 * Uses OpenCV 4-point homography perspective warp & Studio Magic Color whenever quad/magic is used.
 */
export async function processImageToBlob(
  sourceDataUrl: string,
  options: ProcessImageJobOptions
): Promise<{ blob: Blob; width: number; height: number }> {
  const needsVision = Boolean(options.quad) || options.mode === 'magic';

  if (canUseOffscreenWorker()) {
    if (needsVision) {
      try {
        const res = await runVisionRequest({
          type: 'warpAndProcess',
          sourceDataUrl,
          options,
        });
        if (res.type === 'warpAndProcessResult') {
          return {
            blob: new Blob([res.jpegBuffer], { type: 'image/jpeg' }),
            width: res.width,
            height: res.height,
          };
        }
      } catch {
        // Fall through to standard offscreen worker
      }
    }

    try {
      const res = await runWorkerRequest({
        type: 'processImage',
        sourceDataUrl,
        options,
      });
      if (res.type === 'processImageResult') {
        return {
          blob: new Blob([res.jpegBuffer], { type: 'image/jpeg' }),
          width: res.width,
          height: res.height,
        };
      }
    } catch {
      // Fall back to canvas + pixel worker path
    }
  }

  const img = await loadImageElement(sourceDataUrl);
  const canvasResult = await renderImageToCanvasWithPixelWorker(img, options);
  try {
    const blob = await canvasToJpegBlob(canvasResult.canvas, options.quality ?? 0.80);
    return { blob, width: canvasResult.width, height: canvasResult.height };
  } finally {
    canvasResult.canvas.width = 0;
    canvasResult.canvas.height = 0;
  }
}

/**
 * Off-main-thread processor: warps/crops, rotates, resizes, and applies pixel/OpenCV filter.
 */
export async function processImageDataUrl(
  sourceDataUrl: string,
  options: FilterOptions & {
    rotation: number;
    crop: CropRect;
    quad?: DocumentQuad;
    maxWidth?: number;
    quality?: number;
  }
): Promise<{ dataUrl: string; width: number; height: number }> {
  const needsVision = Boolean(options.quad) || options.mode === 'magic';

  if (canUseOffscreenWorker()) {
    if (needsVision) {
      try {
        const res = await runVisionRequest({
          type: 'warpAndProcess',
          sourceDataUrl,
          options,
        });
        if (res.type === 'warpAndProcessResult') {
          return {
            dataUrl: arrayBufferToDataUrl(res.jpegBuffer, 'image/jpeg'),
            width: res.width,
            height: res.height,
          };
        }
      } catch {
        // Fall through
      }
    }

    try {
      const res = await runWorkerRequest({
        type: 'processImage',
        sourceDataUrl,
        options,
      });
      if (res.type === 'processImageResult') {
        return {
          dataUrl: arrayBufferToDataUrl(res.jpegBuffer, 'image/jpeg'),
          width: res.width,
          height: res.height,
        };
      }
    } catch {
      // Fall back to HTMLCanvas + pixel worker
    }
  }

  const img = await loadImageElement(sourceDataUrl);
  const { canvas, width, height } = await renderImageToCanvasWithPixelWorker(img, options);
  try {
    const dataUrl = canvas.toDataURL('image/jpeg', options.quality ?? 0.80);
    return { dataUrl, width, height };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

/**
 * Batch processes multiple pages off the main thread with real-time progress callbacks.
 */
export async function processImageBatch(
  items: Array<{ sourceDataUrl: string; options: ProcessImageJobOptions }>,
  onProgress?: (done: number, total: number) => void
): Promise<Array<{ dataUrl: string; blob: Blob; width: number; height: number }>> {
  if (items.length === 0) return [];
  const needsVision = items.some(
    (it) => Boolean(it.options.quad) || it.options.mode === 'magic'
  );

  if (canUseOffscreenWorker()) {
    if (needsVision) {
      try {
        const res = await runVisionRequest(
          {
            type: 'processBatch',
            items,
          },
          [],
          onProgress
        );
        if (res.type === 'processBatchResult') {
          return res.results.map((r) => ({
            dataUrl: arrayBufferToDataUrl(r.jpegBuffer, 'image/jpeg'),
            blob: new Blob([r.jpegBuffer], { type: 'image/jpeg' }),
            width: r.width,
            height: r.height,
          }));
        }
      } catch {
        // Fall through
      }
    }

    try {
      const res = await runWorkerRequest(
        {
          type: 'processBatch',
          items,
        },
        [],
        onProgress
      );
      if (res.type === 'processBatchResult') {
        return res.results.map((r) => ({
          dataUrl: arrayBufferToDataUrl(r.jpegBuffer, 'image/jpeg'),
          blob: new Blob([r.jpegBuffer], { type: 'image/jpeg' }),
          width: r.width,
          height: r.height,
        }));
      }
    } catch {
      // Fall back to sequential per-item processing
    }
  }

  const out: Array<{ dataUrl: string; blob: Blob; width: number; height: number }> = [];
  for (let i = 0; i < items.length; i++) {
    const { blob, width, height } = await processImageToBlob(
      items[i].sourceDataUrl,
      items[i].options
    );
    const buf = await blob.arrayBuffer();
    out.push({
      dataUrl: arrayBufferToDataUrl(buf, 'image/jpeg'),
      blob,
      width,
      height,
    });
    onProgress?.(i + 1, items.length);
  }
  return out;
}

/**
 * Uses OpenCV Canny edge + quadrilateral contour detection + 4-point perspective warp off the main thread.
 */
export interface AutoDetectProcessOptions extends FilterOptions {
  rotation?: number;
  maxWidth?: number;
  quality?: number;
  fallbackQuad?: DocumentQuad;
  fallbackVideoSize?: { width: number; height: number };
}

export async function autoDetectAndProcessToBlob(
  sourceDataUrl: string,
  options: AutoDetectProcessOptions
): Promise<{
  blob: Blob;
  width: number;
  height: number;
  bounds: DetectedDocumentBounds;
}> {
  if (canUseOffscreenWorker()) {
    try {
      const res = await runVisionRequest({
        type: 'detectAndWarp',
        sourceDataUrl,
        options,
      });
      if (res.type === 'detectAndWarpResult') {
        return {
          blob: new Blob([res.jpegBuffer], { type: 'image/jpeg' }),
          width: res.width,
          height: res.height,
          bounds: res.bounds,
        };
      }
    } catch {
      // Fall back to standard offscreen worker
    }

    try {
      const res = await runWorkerRequest({
        type: 'autoDetectAndProcess',
        sourceDataUrl,
        options,
      });
      if (res.type === 'autoDetectResult') {
        return {
          blob: new Blob([res.jpegBuffer], { type: 'image/jpeg' }),
          width: res.width,
          height: res.height,
          bounds: res.bounds,
        };
      }
    } catch {
      // Fall back below
    }
  }

  const { canvas, width, height, bounds } = await autoDetectAndProcessCanvasFallback(
    sourceDataUrl,
    options
  );
  try {
    const blob = await canvasToJpegBlob(canvas, options.quality ?? 0.80);
    return { blob, width, height, bounds };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export async function autoDetectAndProcessDataUrl(
  sourceDataUrl: string,
  options: AutoDetectProcessOptions
): Promise<{
  dataUrl: string;
  width: number;
  height: number;
  bounds: DetectedDocumentBounds;
}> {
  if (canUseOffscreenWorker()) {
    try {
      const res = await runVisionRequest({
        type: 'detectAndWarp',
        sourceDataUrl,
        options,
      });
      if (res.type === 'detectAndWarpResult') {
        return {
          dataUrl: arrayBufferToDataUrl(res.jpegBuffer, 'image/jpeg'),
          width: res.width,
          height: res.height,
          bounds: res.bounds,
        };
      }
    } catch {
      // Fall through
    }

    try {
      const res = await runWorkerRequest({
        type: 'autoDetectAndProcess',
        sourceDataUrl,
        options,
      });
      if (res.type === 'autoDetectResult') {
        return {
          dataUrl: arrayBufferToDataUrl(res.jpegBuffer, 'image/jpeg'),
          width: res.width,
          height: res.height,
          bounds: res.bounds,
        };
      }
    } catch {
      // Fall back below
    }
  }
  const { canvas, width, height, bounds } = await autoDetectAndProcessCanvasFallback(
    sourceDataUrl,
    options
  );
  try {
    const dataUrl = canvas.toDataURL('image/jpeg', options.quality ?? 0.80);
    return { dataUrl, width, height, bounds };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

async function autoDetectAndProcessCanvasFallback(
  sourceDataUrl: string,
  options: AutoDetectProcessOptions
): Promise<{
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  bounds: DetectedDocumentBounds;
}> {
  const img = await loadImageElement(sourceDataUrl);
  const sampleMax = 320;
  const sampleScale = Math.min(1, sampleMax / Math.max(img.naturalWidth, img.naturalHeight));
  const sw = Math.max(24, Math.round(img.naturalWidth * sampleScale));
  const sh = Math.max(24, Math.round(img.naturalHeight * sampleScale));

  const probe = document.createElement('canvas');
  probe.width = sw;
  probe.height = sh;
  let bounds: DetectedDocumentBounds = {
    crop: { x: 0, y: 0, w: 1, h: 1 },
    quad: rectToQuad({ x: 0, y: 0, w: 1, h: 1 }),
    autoCropped: false,
    ...classifyPaperSize(img.naturalWidth, img.naturalHeight),
    confidence: 0,
  };
  try {
    const pctx = probe.getContext('2d');
    if (pctx) {
      pctx.drawImage(img, 0, 0, sw, sh);
      const probeData = pctx.getImageData(0, 0, sw, sh);
      bounds = detectDocumentBounds(probeData.data, sw, sh);
    }
  } finally {
    probe.width = 0;
    probe.height = 0;
  }

  if (!bounds.autoCropped && options.fallbackQuad) {
    const remapped = options.fallbackVideoSize
      ? remapVideoQuadToPhoto(
          options.fallbackQuad,
          options.fallbackVideoSize.width,
          options.fallbackVideoSize.height,
          img.naturalWidth,
          img.naturalHeight
        )
      : options.fallbackQuad;
    if (isReasonableDocumentQuad(remapped)) {
      const tight = insetQuad(remapped, 0.004);
      bounds = {
        crop: quadToBoundingCrop(tight),
        quad: tight,
        autoCropped: true,
        ...classifyPaperSize(img.naturalWidth, img.naturalHeight),
        confidence: 0.72,
      };
    }
  }

  const { canvas, width, height } = await renderImageToCanvasWithPixelWorker(img, {
    mode: options.mode,
    intensity: options.intensity,
    brightness: options.brightness,
    contrast: options.contrast,
    sharpness: options.sharpness,
    rotation: options.rotation ?? 0,
    crop: bounds.crop,
    quad: bounds.quad,
    maxWidth: options.maxWidth,
    quality: options.quality,
  });

  return { canvas, width, height, bounds };
}

async function renderImageToCanvasWithPixelWorker(
  img: HTMLImageElement,
  options: ProcessImageJobOptions
): Promise<{ canvas: HTMLCanvasElement; width: number; height: number }> {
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
  try {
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
      options.contrast !== 0 ||
      (options.sharpness ?? 0) > 0
    ) {
      const imgData = ctx.getImageData(0, 0, outW, outH);
      const filtered = await applyFilterWithPixelWorker(imgData.data, outW, outH, options);
      imgData.data.set(filtered);
      ctx.putImageData(imgData, 0, 0);
    }

    return { canvas, width: outW, height: outH };
  } catch (err) {
    canvas.width = 0;
    canvas.height = 0;
    throw err;
  }
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode JPEG blob'));
      },
      'image/jpeg',
      quality
    );
  });
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = src;
  });
}

export async function capImageBlobToJpegDataUrl(
  blob: Blob,
  maxDimension = 2200,
  quality = 0.82
): Promise<string> {
  const canvas = document.createElement('canvas');
  try {
    if (typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(blob);
      try {
        const scale = Math.min(1, maxDimension / Math.max(1, bitmap.width, bitmap.height));
        const w = Math.max(1, Math.round(bitmap.width * scale));
        const h = Math.max(1, Math.round(bitmap.height * scale));
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context unavailable');
        ctx.drawImage(bitmap, 0, 0, w, h);
        return canvas.toDataURL('image/jpeg', quality);
      } finally {
        bitmap.close();
      }
    }

    const objUrl = URL.createObjectURL(blob);
    try {
      const img = await loadImageElement(objUrl);
      const scale = Math.min(1, maxDimension / Math.max(1, img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable');
      ctx.drawImage(img, 0, 0, w, h);
      return canvas.toDataURL('image/jpeg', quality);
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export interface RawPreviewProxy {
  key: string;
  dataUrl: string;
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
}

/**
 * Generates an in-memory warped/cropped/rotated raw preview proxy (`maxWidth: 900px`)
 * once per geometry change so filter preset switching and 0–100% strength dragging
 * execute synchronously in <16ms (60 FPS).
 */
export async function buildRawPreviewProxy(
  sourceDataUrl: string,
  options: {
    key: string;
    rotation: number;
    crop: CropRect;
    quad?: DocumentQuad;
    maxWidth?: number;
  }
): Promise<{
  key: string;
  blob: Blob;
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
}> {
  const { blob, width, height } = await processImageToBlob(sourceDataUrl, {
    mode: 'original',
    intensity: 100,
    brightness: 0,
    contrast: 0,
    sharpness: 0,
    rotation: options.rotation,
    crop: options.crop,
    quad: options.quad,
    maxWidth: options.maxWidth ?? 900,
    quality: 0.85,
  });

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable for proxy decode');
    }

    if (typeof createImageBitmap === 'function') {
      const bmp = await createImageBitmap(blob);
      try {
        ctx.drawImage(bmp, 0, 0, width, height);
      } finally {
        bmp.close();
      }
    } else {
      const objUrl = URL.createObjectURL(blob);
      try {
        const img = await loadImageElement(objUrl);
        ctx.drawImage(img, 0, 0, width, height);
      } finally {
        URL.revokeObjectURL(objUrl);
      }
    }

    const imgData = ctx.getImageData(0, 0, width, height);
    return {
      key: options.key,
      blob,
      width,
      height,
      rgba: imgData.data,
    };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

/**
 * Synchronously filters a 900px RawPreviewProxy onto a live preview <canvas>
 * in <16ms with zero blob/JPEG churn.
 */
export function renderFilteredRgbaToCanvas(
  canvas: HTMLCanvasElement,
  proxy: { rgba: Uint8ClampedArray; width: number; height: number },
  options: FilterOptions
): void {
  if (canvas.width !== proxy.width) canvas.width = proxy.width;
  if (canvas.height !== proxy.height) canvas.height = proxy.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const filtered =
    options.mode === 'original' &&
    options.brightness === 0 &&
    options.contrast === 0 &&
    (options.sharpness ?? 0) === 0
      ? proxy.rgba
      : applyFilterToPixelData(proxy.rgba, proxy.width, proxy.height, options);

  const imageData = ctx.createImageData(proxy.width, proxy.height);
  imageData.data.set(filtered);
  ctx.putImageData(imageData, 0, 0);
}

/**
 * Encodes a tiny downsampled preview thumbnail from the active RawPreviewProxy in ~1ms.
 */
export async function renderFilterThumbnailBlobFromProxy(
  proxy: { rgba: Uint8ClampedArray; width: number; height: number },
  options: FilterOptions,
  thumbMaxWidth = 108
): Promise<Blob> {
  const scale = Math.min(1, thumbMaxWidth / Math.max(1, proxy.width));
  const tw = Math.max(16, Math.round(proxy.width * scale));
  const th = Math.max(16, Math.round(proxy.height * scale));

  const srcCanvas = document.createElement('canvas');
  const dstCanvas = document.createElement('canvas');
  try {
    srcCanvas.width = proxy.width;
    srcCanvas.height = proxy.height;
    const sctx = srcCanvas.getContext('2d');
    if (sctx) {
      const srcData = sctx.createImageData(proxy.width, proxy.height);
      srcData.data.set(proxy.rgba);
      sctx.putImageData(srcData, 0, 0);
    }

    dstCanvas.width = tw;
    dstCanvas.height = th;
    const dctx = dstCanvas.getContext('2d');
    if (!dctx) {
      throw new Error('2D context unavailable');
    }
    dctx.drawImage(srcCanvas, 0, 0, tw, th);
    srcCanvas.width = 0;
    srcCanvas.height = 0;

    if (
      options.mode !== 'original' ||
      options.brightness !== 0 ||
      options.contrast !== 0 ||
      (options.sharpness ?? 0) > 0
    ) {
      const tiny = dctx.getImageData(0, 0, tw, th);
      const filtered = applyFilterToPixelData(tiny.data, tw, th, options);
      tiny.data.set(filtered);
      dctx.putImageData(tiny, 0, 0);
    }

    return await canvasToJpegBlob(dstCanvas, 0.72);
  } finally {
    srcCanvas.width = 0;
    srcCanvas.height = 0;
    dstCanvas.width = 0;
    dstCanvas.height = 0;
  }
}

