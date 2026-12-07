import type { DocRecord } from '../types/kagoj';
import { buildFilteredTitle, resolvePdfRenderScale } from './pdfProcessorCore';

export { buildFilteredTitle, resolvePdfRenderScale } from './pdfProcessorCore';

let workerConfigured = false;
async function getPdfJs() {
  const [pdfjsLib, workerMod] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  if (!workerConfigured) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;
    workerConfigured = true;
  }
  return pdfjsLib;
}

export interface HydratedPdfPage {
  dataUrl: string;
  width: number;
  height: number;
}

export interface PdfHydrationProgress {
  done: number;
  total: number;
}

export interface HydratePdfOptions {
  /** Render scale factor (clamped between 2.0x and 2.5x, default 2.2x) */
  scale?: number;
  /** Maximum pixel side to protect low-RAM devices on huge posters (default 2400) */
  maxDimension?: number;
  /** JPEG encoding quality (0..1, default 0.92) */
  jpegQuality?: number;
  /** Safety cap for maximum pages rendered in one session (default 120) */
  maxPages?: number;
  /** Live progress callback for inline UI pill */
  onProgress?: (progress: PdfHydrationProgress) => void;
  /** Optional cancellation signal */
  signal?: AbortSignal;
}

/**
 * Renders every page of a PDF binary at crisp 2.0x-2.5x resolution into
 * in-memory JPEG data URLs + dimensions for the Filter & Page Editor Studio.
 */
export async function hydratePdfPagesForEditor(
  pdfBytes: Uint8Array,
  options: HydratePdfOptions = {}
): Promise<{
  pageCount: number;
  pages: HydratedPdfPage[];
}> {
  const pdfjsLib = await getPdfJs();
  const jpegQuality = options.jpegQuality ?? 0.82;
  const maxPages = options.maxPages ?? 120;

  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(pdfBytes),
    verbosity: 0,
  });

  if (options.signal) {
    if (options.signal.aborted) {
      await loadingTask.destroy();
      throw new DOMException('PDF hydration aborted', 'AbortError');
    }
    const onAbort = () => {
      void loadingTask.destroy();
    };
    options.signal.addEventListener('abort', onAbort, { once: true });
  }

  let pdfDoc;
  try {
    pdfDoc = await loadingTask.promise;
  } catch (err) {
    if (options.signal?.aborted) {
      throw new DOMException('PDF hydration aborted', 'AbortError');
    }
    throw err;
  }

  try {
    const total = Math.min(pdfDoc.numPages, maxPages);
    options.onProgress?.({ done: 0, total });

    const pages: HydratedPdfPage[] = [];
    const canvas = document.createElement('canvas');

    try {
      for (let pageNum = 1; pageNum <= total; pageNum++) {
        if (options.signal?.aborted) {
          throw new DOMException('PDF hydration aborted', 'AbortError');
        }
        const page = await pdfDoc.getPage(pageNum);
        try {
          const baseViewport = page.getViewport({ scale: 1 });
          const scale = resolvePdfRenderScale(baseViewport.width, baseViewport.height, {
            scale: options.scale,
            maxDimension: options.maxDimension,
          });
          const viewport = page.getViewport({ scale });
          const outW = Math.max(1, Math.round(viewport.width));
          const outH = Math.max(1, Math.round(viewport.height));

          canvas.width = outW;
          canvas.height = outH;

          await page.render({
            canvas,
            viewport,
            background: '#ffffff',
          }).promise;

          const dataUrl = canvas.toDataURL('image/jpeg', jpegQuality);
          pages.push({ dataUrl, width: outW, height: outH });
        } finally {
          page.cleanup();
        }

        options.onProgress?.({ done: pageNum, total });
        // Yield briefly to keep UI animations & progress pill responsive on multi-page PDFs
        if (pageNum < total) {
          await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
        }
      }
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }

    return {
      pageCount: pdfDoc.numPages,
      pages,
    };
  } finally {
    await pdfDoc.cleanup();
    await loadingTask.destroy();
  }
}

/**
 * Hydrates a saved IndexedDB `DocRecord` into high-resolution editable pages.
 * Always renders crisp 2.0x-2.5x pages from `doc.pdfBytes` when available,
 * falling back to cached `pageThumbnails` only if binary decoding is unavailable.
 */
export async function hydrateDocForEditor(
  doc: DocRecord,
  options: HydratePdfOptions = {}
): Promise<HydratedPdfPage[]> {
  if (doc.pdfBytes && doc.pdfBytes.byteLength > 0) {
    try {
      const { pages } = await hydratePdfPagesForEditor(doc.pdfBytes, options);
      if (pages.length > 0) {
        return pages;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      // Fall back to cached thumbnails below if binary render fails
    }
  }

  const cached = doc.pageThumbnails.filter(Boolean);
  if (cached.length > 0) {
    options.onProgress?.({ done: cached.length, total: cached.length });
    return cached.map((dataUrl) => ({
      dataUrl,
      width: 1240,
      height: 1754,
    }));
  }

  return [];
}
