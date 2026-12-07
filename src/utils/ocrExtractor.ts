import { get as idbGet } from 'idb-keyval';
import type { DocRecord, OcrLangMode, OcrPageResult, OcrWordBox } from '../types/kagoj';

const TESS_CACHE_PATH = 'kagoj-tess-v1';

let configured = false;
async function getPdfJs() {
  const [pdfjsLib, workerMod] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  if (!configured) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;
    configured = true;
  }
  return pdfjsLib;
}

interface TextDetectorResult {
  rawValue?: string;
  boundingBox?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

interface GlobalTextDetectorCtor {
  new (): {
    detect: (image: ImageBitmapSource) => Promise<TextDetectorResult[]>;
  };
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

/**
 * Checks whether Bengali & English Tesseract traineddata models are already cached in IndexedDB.
 */
export async function getOcrOfflineCacheStatus(): Promise<{
  engCached: boolean;
  benCached: boolean;
}> {
  if (typeof window === 'undefined' || typeof window.indexedDB === 'undefined') {
    return { engCached: false, benCached: false };
  }
  try {
    const [eng, ben] = await Promise.all([
      idbGet(`${TESS_CACHE_PATH}/eng.traineddata`),
      idbGet(`${TESS_CACHE_PATH}/ben.traineddata`),
    ]);
    return {
      engCached: typeof eng !== 'undefined',
      benCached: typeof ben !== 'undefined',
    };
  } catch {
    return { engCached: false, benCached: false };
  }
}

/**
 * Splits a detected text block into proportional per-word bounding boxes
 * so PDF Ctrl+F search and drag-selection align accurately at word granularity.
 */
export function splitBlockIntoWordBoxes(
  rawText: string,
  normX: number,
  normY: number,
  normW: number,
  normH: number
): OcrWordBox[] {
  const words = rawText.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  if (words.length === 1) {
    return [
      {
        text: words[0],
        x: clamp01(normX),
        y: clamp01(normY),
        width: clamp01(normW),
        height: clamp01(normH),
      },
    ];
  }

  const totalChars = words.reduce((acc, w) => acc + w.length, 0) + Math.max(0, words.length - 1);
  let cursor = normX;
  return words.map((word) => {
    const share = (word.length + 0.5) / Math.max(1, totalChars);
    const wordW = Math.max(0.004, normW * share);
    const box: OcrWordBox = {
      text: word,
      x: clamp01(cursor),
      y: clamp01(normY),
      width: clamp01(Math.min(1 - clamp01(cursor), wordW)),
      height: clamp01(normH),
    };
    cursor += wordW + (normW / Math.max(1, totalChars)) * 0.5;
    return box;
  });
}

async function getImageSizeAndPngBlob(src: string): Promise<{ blob: Blob; width: number; height: number }> {
  const res = await fetch(src);
  const blob = await res.blob();
  const bitmap = await createImageBitmap(blob);
  const width = Math.max(1, bitmap.width);
  const height = Math.max(1, bitmap.height);
  bitmap.close();
  return { blob, width, height };
}

/**
 * Runs offline-cached Tesseract.js OCR (Bengali `ben` + English `eng`) across page images
 * and returns both full text and normalized OcrWordBox bounding boxes for searchable PDFs.
 */
export async function runBilingualTesseractOcr(
  imageDataUrls: string[],
  options?: {
    langMode?: OcrLangMode;
    onProgress?: (info: {
      pageIndex: number;
      totalPages: number;
      status: string;
      progress: number;
    }) => void;
  }
): Promise<{
  text: string;
  ocrPages: OcrPageResult[];
  method: 'tesseract-ocr' | 'shape-ocr' | 'none';
}> {
  const validImages = imageDataUrls.filter(Boolean);
  if (validImages.length === 0) {
    return { text: '', ocrPages: [], method: 'none' };
  }

  const langMode = options?.langMode ?? 'eng+ben';
  const langList = langMode === 'eng+ben' ? ['eng', 'ben'] : [langMode];
  let activePageIdx = 0;

  try {
    const { createWorker } = await import('tesseract.js');
    const worker = await createWorker(langList, 1, {
      cachePath: TESS_CACHE_PATH,
      cacheMethod: 'write',
      logger: (msg) => {
        options?.onProgress?.({
          pageIndex: activePageIdx,
          totalPages: validImages.length,
          status: msg.status || 'recognizing text',
          progress: typeof msg.progress === 'number' ? msg.progress : 0,
        });
      },
    });

    const ocrPages: OcrPageResult[] = [];
    try {
      for (let i = 0; i < imageDataUrls.length; i++) {
        const src = imageDataUrls[i];
        if (!src) continue;
        activePageIdx = i;
        const { blob, width, height } = await getImageSizeAndPngBlob(src);
        const result = await worker.recognize(blob, {}, { text: true, blocks: true });

        const words: OcrWordBox[] = [];
        for (const block of result.data.blocks ?? []) {
          for (const para of block.paragraphs ?? []) {
            for (const line of para.lines ?? []) {
              for (const w of line.words ?? []) {
                const txt = w.text?.trim();
                if (!txt) continue;
                const nx = clamp01(w.bbox.x0 / width);
                const ny = clamp01(w.bbox.y0 / height);
                const nw = clamp01((w.bbox.x1 - w.bbox.x0) / width);
                const nh = clamp01((w.bbox.y1 - w.bbox.y0) / height);
                words.push({ text: txt, x: nx, y: ny, width: nw, height: nh });
              }
            }
          }
        }

        const pageText = (result.data.text || '').trim();
        if (pageText) {
          ocrPages.push({
            pageIndex: i,
            text: pageText,
            words,
          });
        }
      }
    } finally {
      await worker.terminate();
    }

    if (ocrPages.length > 0) {
      return {
        text: ocrPages
          .map((p) =>
            imageDataUrls.length > 1 ? `--- Page ${p.pageIndex + 1} ---\n${p.text}` : p.text
          )
          .join('\n\n'),
        ocrPages,
        method: 'tesseract-ocr',
      };
    }
    return { text: '', ocrPages: [], method: 'none' };
  } catch {
    // Graceful fallback to native TextDetector if CDN is unreachable on first uncached run
    const fallbackPages = await extractOcrPagesFromImages(imageDataUrls);
    if (fallbackPages.length > 0) {
      return {
        text: fallbackPages
          .map((p) =>
            imageDataUrls.length > 1 ? `--- Page ${p.pageIndex + 1} ---\n${p.text}` : p.text
          )
          .join('\n\n'),
        ocrPages: fallbackPages,
        method: 'shape-ocr',
      };
    }
    return { text: '', ocrPages: [], method: 'none' };
  }
}

/**
 * Runs browser-native TextDetector API over page images to extract word bounding
 * boxes normalized to [0..1] for pdf-lib invisible text-layer embedding.
 */
export async function extractOcrPagesFromImages(
  imageDataUrls: string[]
): Promise<OcrPageResult[]> {
  const DetectorCtor = (globalThis as unknown as { TextDetector?: GlobalTextDetectorCtor })
    .TextDetector;
  if (!DetectorCtor || imageDataUrls.length === 0) {
    return [];
  }

  const detector = new DetectorCtor();
  const results: OcrPageResult[] = [];

  for (let i = 0; i < imageDataUrls.length; i++) {
    const src = imageDataUrls[i];
    if (!src) continue;
    try {
      const blob = await (await fetch(src)).blob();
      const bitmap = await createImageBitmap(blob);
      try {
        const blocks = await detector.detect(bitmap);
        const lines: string[] = [];
        const words: OcrWordBox[] = [];
        const imgW = Math.max(1, bitmap.width);
        const imgH = Math.max(1, bitmap.height);

        for (const block of blocks) {
          const text = block.rawValue?.trim();
          if (!text) continue;
          lines.push(text);
          if (block.boundingBox) {
            const nx = block.boundingBox.x / imgW;
            const ny = block.boundingBox.y / imgH;
            const nw = block.boundingBox.width / imgW;
            const nh = block.boundingBox.height / imgH;
            words.push(...splitBlockIntoWordBoxes(text, nx, ny, nw, nh));
          } else {
            words.push(...splitBlockIntoWordBoxes(text, 0.08, 0.1 + words.length * 0.03, 0.84, 0.025));
          }
        }

        if (lines.length > 0) {
          results.push({
            pageIndex: i,
            text: lines.join('\n'),
            words,
          });
        }
      } finally {
        bitmap.close();
      }
    } catch {
      // Skip page if TextDetector fails on device
    }
  }

  return results;
}

/**
 * Extracts embedded PDF text via pdfjs-dist and falls back to offline Tesseract.js
 * (Bengali + English) or native TextDetector on scanned images.
 */
export async function extractOcrAndTextFromDoc(
  doc: DocRecord,
  options?: {
    forceTesseract?: boolean;
    langMode?: OcrLangMode;
    pageImages?: string[];
    onProgress?: (info: {
      pageIndex: number;
      totalPages: number;
      status: string;
      progress: number;
    }) => void;
  }
): Promise<{
  text: string;
  pageCount: number;
  method: 'pdf-text' | 'tesseract-ocr' | 'shape-ocr' | 'none';
  ocrPages: OcrPageResult[];
}> {
  const pdfjsLib = await getPdfJs();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(doc.pdfBytes),
    verbosity: 0,
  });

  const pdfDoc = await loadingTask.promise;
  try {
    const pageCount = pdfDoc.numPages;

    if (!options?.forceTesseract) {
      const pageTexts: string[] = [];
      for (let i = 1; i <= pageCount; i++) {
        const page = await pdfDoc.getPage(i);
        try {
          const content = await page.getTextContent();
          const strings = content.items
            .map((item) => ('str' in item ? item.str : ''))
            .filter(Boolean);
          const joined = strings.join(' ').trim();
          if (joined) {
            pageTexts.push(`--- Page ${i} ---\n${joined}`);
          }
        } finally {
          page.cleanup();
        }
      }

      if (pageTexts.length > 0) {
        return {
          text: pageTexts.join('\n\n'),
          pageCount,
          method: 'pdf-text',
          ocrPages: [],
        };
      }
    }

    const images =
      options?.pageImages && options.pageImages.length > 0
        ? options.pageImages
        : doc.pageThumbnails;
    const tess = await runBilingualTesseractOcr(images, {
      langMode: options?.langMode ?? 'eng+ben',
      onProgress: options?.onProgress,
    });
    return {
      text: tess.text,
      pageCount,
      method: tess.method,
      ocrPages: tess.ocrPages,
    };
  } finally {
    await pdfDoc.cleanup();
    await loadingTask.destroy();
  }
}

export async function extractTextFromDoc(doc: DocRecord): Promise<{
  text: string;
  pageCount: number;
  method: 'pdf-text' | 'tesseract-ocr' | 'shape-ocr' | 'none';
}> {
  const { text, pageCount, method } = await extractOcrAndTextFromDoc(doc);
  return { text, pageCount, method };
}
