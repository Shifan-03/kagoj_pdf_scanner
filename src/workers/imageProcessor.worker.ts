import type { CropRect, DocumentQuad } from '../types/kagoj';
import {
  applyFilterToPixelData,
  classifyPaperSize,
  detectDocumentBounds,
  normalizeCropRect,
  type DetectedDocumentBounds,
  type FilterOptions,
} from '../utils/imageFilterCore';

export interface ProcessImageJobOptions extends FilterOptions {
  rotation: number;
  crop: CropRect;
  quad?: DocumentQuad;
  maxWidth?: number;
  quality?: number;
}

export type ImageWorkerRequest =
  | {
      id: string;
      type: 'filterPixels';
      buffer: ArrayBuffer;
      width: number;
      height: number;
      options: FilterOptions;
    }
  | {
      id: string;
      type: 'processImage';
      sourceDataUrl: string;
      options: ProcessImageJobOptions;
    }
  | {
      id: string;
      type: 'autoDetectAndProcess';
      sourceDataUrl: string;
      options: FilterOptions & { rotation?: number; maxWidth?: number; quality?: number };
    }
  | {
      id: string;
      type: 'processBatch';
      items: Array<{
        sourceDataUrl: string;
        options: ProcessImageJobOptions;
      }>;
    };

export type ImageWorkerResponse =
  | {
      id: string;
      type: 'progress';
      done: number;
      total: number;
    }
  | {
      id: string;
      type: 'filterPixelsResult';
      buffer: ArrayBuffer;
    }
  | {
      id: string;
      type: 'processImageResult';
      jpegBuffer: ArrayBuffer;
      width: number;
      height: number;
    }
  | {
      id: string;
      type: 'autoDetectResult';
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

async function decodeBitmap(sourceDataUrl: string): Promise<ImageBitmap> {
  const res = await fetch(sourceDataUrl);
  const blob = await res.blob();
  return createImageBitmap(blob);
}

async function renderFilteredBitmap(
  bitmap: ImageBitmap,
  options: ProcessImageJobOptions
): Promise<{ jpegBuffer: ArrayBuffer; width: number; height: number }> {
  if (typeof OffscreenCanvas === 'undefined') {
    throw new Error('OffscreenCanvas unavailable in worker');
  }
  const crop = normalizeCropRect(options.crop);
  const sx = Math.round(crop.x * bitmap.width);
  const sy = Math.round(crop.y * bitmap.height);
  const sw = Math.max(1, Math.round(crop.w * bitmap.width));
  const sh = Math.max(1, Math.round(crop.h * bitmap.height));

  const rot = ((options.rotation % 360) + 360) % 360;
  const rotated = rot === 90 || rot === 270;
  const maxW = options.maxWidth ?? 1600;
  const rawOutW = rotated ? sh : sw;
  const rawOutH = rotated ? sw : sh;
  const scale = rawOutW > maxW ? maxW / rawOutW : 1;

  const outW = Math.max(1, Math.round(rawOutW * scale));
  const outH = Math.max(1, Math.round(rawOutH * scale));

  const canvas = new OffscreenCanvas(outW, outH);
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('OffscreenCanvas 2D context unavailable');

    ctx.save();
    ctx.translate(outW / 2, outH / 2);
    ctx.rotate((rot * Math.PI) / 180);
    const drawW = rotated ? outH : outW;
    const drawH = rotated ? outW : outH;
    ctx.drawImage(bitmap, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    if (
      options.mode !== 'original' ||
      options.brightness !== 0 ||
      options.contrast !== 0 ||
      (options.sharpness ?? 0) > 0
    ) {
      const imgData = ctx.getImageData(0, 0, outW, outH);
      const filtered = applyFilterToPixelData(imgData.data, outW, outH, options);
      imgData.data.set(filtered);
      ctx.putImageData(imgData, 0, 0);
    }

    const outBlob = await canvas.convertToBlob({
      type: 'image/jpeg',
      quality: options.quality ?? 0.80,
    });
    const jpegBuffer = await outBlob.arrayBuffer();
    return { jpegBuffer, width: outW, height: outH };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

self.onmessage = async (event: MessageEvent<ImageWorkerRequest>) => {
  const msg = event.data;
  try {
    if (msg.type === 'filterPixels') {
      const input = new Uint8ClampedArray(msg.buffer);
      const filtered = applyFilterToPixelData(input, msg.width, msg.height, msg.options);
      const outBuffer = filtered.buffer.slice(
        filtered.byteOffset,
        filtered.byteOffset + filtered.byteLength
      ) as ArrayBuffer;
      const response: ImageWorkerResponse = {
        id: msg.id,
        type: 'filterPixelsResult',
        buffer: outBuffer,
      };
      self.postMessage(response, { transfer: [outBuffer] });
      return;
    }

    if (msg.type === 'processImage') {
      const bitmap = await decodeBitmap(msg.sourceDataUrl);
      try {
        const result = await renderFilteredBitmap(bitmap, msg.options);
        const response: ImageWorkerResponse = {
          id: msg.id,
          type: 'processImageResult',
          ...result,
        };
        self.postMessage(response, { transfer: [result.jpegBuffer] });
      } finally {
        bitmap.close();
      }
      return;
    }

    if (msg.type === 'autoDetectAndProcess') {
      const bitmap = await decodeBitmap(msg.sourceDataUrl);
      try {
        let bounds: DetectedDocumentBounds = {
          crop: { x: 0, y: 0, w: 1, h: 1 },
          autoCropped: false,
          ...classifyPaperSize(bitmap.width, bitmap.height),
          confidence: 0,
        };

        if (typeof OffscreenCanvas !== 'undefined') {
          const sampleMax = 240;
          const sampleScale = Math.min(1, sampleMax / Math.max(bitmap.width, bitmap.height));
          const sw = Math.max(24, Math.round(bitmap.width * sampleScale));
          const sh = Math.max(24, Math.round(bitmap.height * sampleScale));
          const probe = new OffscreenCanvas(sw, sh);
          try {
            const pctx = probe.getContext('2d');
            if (pctx) {
              pctx.drawImage(bitmap, 0, 0, sw, sh);
              const probeData = pctx.getImageData(0, 0, sw, sh);
              bounds = detectDocumentBounds(probeData.data, sw, sh);
            }
          } finally {
            probe.width = 0;
            probe.height = 0;
          }
        }

        const result = await renderFilteredBitmap(bitmap, {
          ...msg.options,
          rotation: msg.options.rotation ?? 0,
          crop: bounds.crop,
        });

        const response: ImageWorkerResponse = {
          id: msg.id,
          type: 'autoDetectResult',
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
          const res = await renderFilteredBitmap(bitmap, item.options);
          results.push(res);
          transfers.push(res.jpegBuffer);
        } finally {
          bitmap.close();
        }
        const progress: ImageWorkerResponse = {
          id: msg.id,
          type: 'progress',
          done: i + 1,
          total,
        };
        self.postMessage(progress);
      }

      const response: ImageWorkerResponse = {
        id: msg.id,
        type: 'processBatchResult',
        results,
      };
      self.postMessage(response, { transfer: transfers });
    }
  } catch (err) {
    const response: ImageWorkerResponse = {
      id: msg.id,
      type: 'error',
      error: err instanceof Error ? err.message : 'Image worker failed',
    };
    self.postMessage(response);
  }
};
