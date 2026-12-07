import type { OcrPageResult } from '../types/kagoj';
import { processImageBatch } from './imageFilters';
import {
  buildPdfFromImagesCore,
  mergePdfBytesCore,
  optimizePdfTargetSizeWithBinarySearch,
  reorderAndDeletePdfBytesCore,
  splitPdfBytesCore,
  type BinarySearchCompressionProgress,
  type BinarySearchCompressionResult,
} from './pdfEngineCore';
import type { PdfWorkerRequest, PdfWorkerResponse } from '../workers/pdfGenerator.worker';

export * from './pdfEngineCore';

interface PendingPdfJob {
  resolve: (value: PdfWorkerResponse) => void;
  reject: (reason?: unknown) => void;
  onProgress?: (done: number, total: number) => void;
}

let pdfWorker: Worker | null = null;
let pdfJobCounter = 0;
const pendingPdfJobs = new Map<string, PendingPdfJob>();

function canUsePdfWorker(): boolean {
  return typeof window !== 'undefined' && typeof Worker !== 'undefined';
}

function getPdfWorker(): Worker {
  if (!pdfWorker) {
    pdfWorker = new Worker(
      new URL('../workers/pdfGenerator.worker.ts', import.meta.url),
      { type: 'module' }
    );
    pdfWorker.onmessage = (event: MessageEvent<PdfWorkerResponse>) => {
      const msg = event.data;
      const job = pendingPdfJobs.get(msg.id);
      if (!job) return;
      if (msg.type === 'progress') {
        job.onProgress?.(msg.done, msg.total);
        return;
      }
      pendingPdfJobs.delete(msg.id);
      if (msg.type === 'error') {
        job.reject(new Error(msg.error));
      } else {
        job.resolve(msg);
      }
    };
    pdfWorker.onerror = (err) => {
      for (const [, job] of pendingPdfJobs) {
        job.reject(err);
      }
      pendingPdfJobs.clear();
      pdfWorker?.terminate();
      pdfWorker = null;
    };
  }
  return pdfWorker;
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type PdfWorkerPayload = DistributiveOmit<PdfWorkerRequest, 'id'>;

function runPdfWorker(
  payload: PdfWorkerPayload,
  transfer: Transferable[] = [],
  onProgress?: (done: number, total: number) => void
): Promise<PdfWorkerResponse> {
  const id = `pdf-job-${++pdfJobCounter}`;
  const worker = getPdfWorker();
  return new Promise((resolve, reject) => {
    pendingPdfJobs.set(id, { resolve, reject, onProgress });
    worker.postMessage({ ...payload, id } as PdfWorkerRequest, transfer);
  });
}

function cloneToTransferableBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.slice().buffer as ArrayBuffer;
}

/**
 * Builds a real multi-page A4 PDF from image data URLs (JPEG/PNG) off the main thread.
 */
export async function buildPdfFromImages(
  imageDataUrls: string[],
  options?: {
    title?: string;
    ocrPages?: OcrPageResult[];
    onProgress?: (done: number, total: number) => void;
  }
): Promise<Uint8Array> {
  if (!canUsePdfWorker()) {
    return buildPdfFromImagesCore(imageDataUrls, options);
  }
  try {
    const res = await runPdfWorker(
      {
        type: 'buildFromImages',
        imageDataUrls,
        title: options?.title,
        ocrPages: options?.ocrPages,
      },
      [],
      options?.onProgress
    );
    if (res.type === 'buildResult') {
      return new Uint8Array(res.pdfBuffer);
    }
  } catch {
    // Fallback to core if worker creation is blocked
  }
  return buildPdfFromImagesCore(imageDataUrls, options);
}

/**
 * Merges 2+ PDFs into one real PDF binary off the main thread.
 */
export async function mergePdfBytes(
  inputs: Uint8Array[],
  title = 'Kagoj Merged PDF',
  onProgress?: (done: number, total: number) => void
): Promise<{ pdfBytes: Uint8Array; pageCount: number }> {
  if (!canUsePdfWorker()) {
    return mergePdfBytesCore(inputs, title, onProgress);
  }
  try {
    const buffers = inputs.map(cloneToTransferableBuffer);
    const res = await runPdfWorker(
      {
        type: 'mergePdfs',
        buffers,
        title,
      },
      buffers,
      onProgress
    );
    if (res.type === 'mergeResult') {
      return {
        pdfBytes: new Uint8Array(res.pdfBuffer),
        pageCount: res.pageCount,
      };
    }
  } catch {
    // Fallback
  }
  return mergePdfBytesCore(inputs, title, onProgress);
}

/**
 * Splits a PDF either by a custom range string or into single-page PDFs off the main thread.
 */
export async function splitPdfBytes(
  input: Uint8Array,
  mode: 'range' | 'single',
  rangeInput?: string,
  onProgress?: (done: number, total: number) => void
): Promise<Array<{ pdfBytes: Uint8Array; pageIndices: number[]; labelSuffix: string }>> {
  if (!canUsePdfWorker()) {
    return splitPdfBytesCore(input, mode, rangeInput, onProgress);
  }
  try {
    const buffer = cloneToTransferableBuffer(input);
    const res = await runPdfWorker(
      {
        type: 'splitPdf',
        buffer,
        mode,
        rangeInput,
      },
      [buffer],
      onProgress
    );
    if (res.type === 'splitResult') {
      return res.outputs.map((o) => ({
        pdfBytes: new Uint8Array(o.pdfBuffer),
        pageIndices: o.pageIndices,
        labelSuffix: o.labelSuffix,
      }));
    }
  } catch {
    // Fallback
  }
  return splitPdfBytesCore(input, mode, rangeInput, onProgress);
}

/**
 * Reorders and/or deletes pages from an existing PDF off the main thread.
 */
export async function reorderAndDeletePdfBytes(
  input: Uint8Array,
  keepOrderIndices: number[]
): Promise<Uint8Array> {
  if (!canUsePdfWorker()) {
    return reorderAndDeletePdfBytesCore(input, keepOrderIndices);
  }
  try {
    const buffer = cloneToTransferableBuffer(input);
    const res = await runPdfWorker(
      {
        type: 'reorderPdf',
        buffer,
        keepOrderIndices,
      },
      [buffer]
    );
    if (res.type === 'reorderResult') {
      return new Uint8Array(res.pdfBuffer);
    }
  } catch {
    // Fallback
  }
  return reorderAndDeletePdfBytesCore(input, keepOrderIndices);
}

/**
 * LMS-ready target-size PDF compression using a binary-search DPI + JPEG
 * optimizer. Preserves readable text while fitting under budgets like 1 MB / 2 MB / 5 MB.
 */
export async function compressPdfToTargetSize(
  pdfBytes: Uint8Array,
  options: {
    targetBytes: number;
    sourceImages?: string[];
    title?: string;
    onProgress?: (info: BinarySearchCompressionProgress) => void;
  }
): Promise<BinarySearchCompressionResult> {
  let basePages = options.sourceImages;
  if (!basePages || basePages.length === 0) {
    const { renderPdfPagesToDataUrls } = await import('./pdfRenderer');
    const rendered = await renderPdfPagesToDataUrls(pdfBytes, {
      targetWidth: 1600,
      jpegQuality: 0.94,
      maxPagesToRender: 60,
    });
    basePages = rendered.pageThumbnails;
  }

  if (basePages.length === 0) {
    throw new Error('PDF contains no pages to compress.');
  }

  return optimizePdfTargetSizeWithBinarySearch({
    targetBytes: options.targetBytes,
    onProgress: options.onProgress,
    encodeAttempt: async (maxWidth, jpegQuality) => {
      const batch = await processImageBatch(
        basePages!.map((sourceDataUrl) => ({
          sourceDataUrl,
          options: {
            mode: 'original',
            brightness: 0,
            contrast: 0,
            rotation: 0,
            crop: { x: 0, y: 0, w: 1, h: 1 },
            maxWidth,
            quality: jpegQuality,
          },
        }))
      );
      const thumbnails = batch.map((r) => r.dataUrl);
      const compressedBytes = await buildPdfFromImages(thumbnails, {
        title: options.title,
      });
      return { pdfBytes: compressedBytes, thumbnails };
    },
  });
}

