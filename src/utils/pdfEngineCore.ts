import { PDFDocument, PDFName, PDFRef, StandardFonts, rgb, type PDFFont } from 'pdf-lib';
import type { OcrPageResult, QualityPreset } from '../types/kagoj';

// A4 dimensions in PDF points (72 DPI)
export const A4_WIDTH_PT = 595.28;
export const A4_HEIGHT_PT = 841.89;

/**
 * Strips unnecessary document metadata (Producer, Creator, Author, Title, Subject,
 * Keywords, XMP streams, PieceInfo, and embedded page thumbnails) to minimize PDF footprint.
 */
export function stripPdfMetadata(pdfDoc: PDFDocument): void {
  pdfDoc.catalog.delete(PDFName.of('Metadata'));
  pdfDoc.catalog.delete(PDFName.of('PieceInfo'));

  const infoEntry = pdfDoc.context.trailerInfo.Info;
  if (infoEntry instanceof PDFRef) {
    pdfDoc.context.delete(infoEntry);
  }
  delete pdfDoc.context.trailerInfo.Info;

  for (const page of pdfDoc.getPages()) {
    page.node.delete(PDFName.of('Thumb'));
    page.node.delete(PDFName.of('Metadata'));
    page.node.delete(PDFName.of('PieceInfo'));
  }
}

export function qualityToJpegScale(quality: QualityPreset): { jpegQuality: number; maxWidth: number } {
  switch (quality) {
    case 'low':
      return { jpegQuality: 0.48, maxWidth: 960 };
    case 'medium':
      return { jpegQuality: 0.74, maxWidth: 1400 };
    case 'high':
      return { jpegQuality: 0.82, maxWidth: 1800 };
  }
}

export function parsePageRanges(input: string, totalPages: number): number[] {
  const cleaned = input.trim();
  if (!cleaned) {
    throw new Error('Enter at least one page or range (e.g. 1-3, 5).');
  }
  if (totalPages < 1) {
    throw new Error('PDF has no pages.');
  }

  const indices: number[] = [];
  const seen = new Set<number>();
  const tokens = cleaned.split(',').map((t) => t.trim()).filter(Boolean);

  for (const token of tokens) {
    if (/^\d+$/.test(token)) {
      const pageNum = Number(token);
      if (pageNum < 1 || pageNum > totalPages) {
        throw new Error(`Page ${pageNum} is out of range (1–${totalPages}).`);
      }
      if (!seen.has(pageNum - 1)) {
        seen.add(pageNum - 1);
        indices.push(pageNum - 1);
      }
    } else if (/^\d+\s*-\s*\d+$/.test(token)) {
      const [startStr, endStr] = token.split('-').map((s) => s.trim());
      const start = Number(startStr);
      const end = Number(endStr);
      if (start < 1 || end > totalPages || start > end) {
        throw new Error(`Invalid range "${token}" for ${totalPages}-page PDF.`);
      }
      for (let p = start; p <= end; p++) {
        if (!seen.has(p - 1)) {
          seen.add(p - 1);
          indices.push(p - 1);
        }
      }
    } else {
      throw new Error(`Invalid page syntax: "${token}". Use format like "1-3, 5".`);
    }
  }

  if (indices.length === 0) {
    throw new Error('No pages selected.');
  }
  return indices;
}

export function dataUrlToBytes(dataUrl: string): { bytes: Uint8Array; mime: string } {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    throw new Error('Invalid image data URL');
  }
  const mime = match[1];
  const binStr = atob(match[2]);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return { bytes, mime };
}

/**
 * Sanitizes text to WinAnsi-compatible characters so StandardFonts.Helvetica
 * never throws on Unicode punctuation or non-Latin glyphs.
 */
export function toWinAnsiSafe(text: string): string {
  return text
    .replace(/[\u2018\u2019\u201A]/g, "'")
    .replace(/[\u201C\u201D\u201E]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function buildPdfFromImagesCore(
  imageDataUrls: string[],
  options?: {
    title?: string;
    ocrPages?: OcrPageResult[];
    onProgress?: (done: number, total: number) => void;
  }
): Promise<Uint8Array> {
  if (imageDataUrls.length === 0) {
    throw new Error('Add at least one page before saving PDF.');
  }
  const pdfDoc = await PDFDocument.create({ updateMetadata: false });
  void options?.title;

  const hasOcrWords = Boolean(options?.ocrPages?.some((p) => p.words.length > 0));
  let ocrFont: PDFFont | null = null;
  if (hasOcrWords) {
    ocrFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
  }

  const margin = 18;
  for (let i = 0; i < imageDataUrls.length; i++) {
    const { bytes, mime } = dataUrlToBytes(imageDataUrls[i]);
    const embedded = mime.includes('png')
      ? await pdfDoc.embedPng(bytes)
      : await pdfDoc.embedJpg(bytes);

    const page = pdfDoc.addPage([A4_WIDTH_PT, A4_HEIGHT_PT]);
    const availW = A4_WIDTH_PT - margin * 2;
    const availH = A4_HEIGHT_PT - margin * 2;
    const scale = Math.min(availW / embedded.width, availH / embedded.height);
    const drawW = embedded.width * scale;
    const drawH = embedded.height * scale;
    const imgX = (A4_WIDTH_PT - drawW) / 2;
    const imgY = (A4_HEIGHT_PT - drawH) / 2;

    // Draw invisible OCR text layer BEFORE the raster image so text is selectable & Ctrl+F searchable
    // while keeping the visual scan crisp and unobstructed.
    const ocrPage = options?.ocrPages?.find((p) => p.pageIndex === i);
    if (ocrFont && ocrPage && ocrPage.words.length > 0) {
      for (const word of ocrPage.words) {
        const safeText = toWinAnsiSafe(word.text);
        if (!safeText) continue;

        const normX = Math.max(0, Math.min(1, word.x));
        const normY = Math.max(0, Math.min(1, word.y));
        const normW = Math.max(0.002, Math.min(1 - normX, word.width));
        const normH = Math.max(0.004, Math.min(1 - normY, word.height));

        const targetHeightPt = normH * drawH;
        const targetWidthPt = normW * drawW;
        let fontSize = Math.max(4, Math.min(54, targetHeightPt * 0.85));

        const measuredW = ocrFont.widthOfTextAtSize(safeText, fontSize);
        if (measuredW > 0 && targetWidthPt > 4 && measuredW > targetWidthPt * 1.1) {
          fontSize = Math.max(3.5, fontSize * (targetWidthPt / measuredW));
        }

        const pdfX = imgX + normX * drawW;
        const pdfY = imgY + drawH - (normY + normH) * drawH + targetHeightPt * 0.12;

        page.drawText(safeText, {
          x: pdfX,
          y: Math.max(0, pdfY),
          size: fontSize,
          font: ocrFont,
          color: rgb(0, 0, 0),
          opacity: 0,
        });
      }
    }

    page.drawImage(embedded, {
      x: imgX,
      y: imgY,
      width: drawW,
      height: drawH,
    });
    options?.onProgress?.(i + 1, imageDataUrls.length);
  }

  stripPdfMetadata(pdfDoc);
  return pdfDoc.save({ useObjectStreams: true });
}

export async function mergePdfBytesCore(
  inputs: Uint8Array[],
  title = 'Kagoj Merged PDF',
  onProgress?: (done: number, total: number) => void
): Promise<{ pdfBytes: Uint8Array; pageCount: number }> {
  if (inputs.length < 2) {
    throw new Error('Select at least 2 PDFs to merge.');
  }
  void title;
  const merged = await PDFDocument.create({ updateMetadata: false });

  for (let i = 0; i < inputs.length; i++) {
    const src = await PDFDocument.load(inputs[i], { updateMetadata: false });
    const copied = await merged.copyPages(src, src.getPageIndices());
    for (const p of copied) {
      merged.addPage(p);
    }
    onProgress?.(i + 1, inputs.length);
  }
  stripPdfMetadata(merged);
  const saved = await merged.save({ useObjectStreams: true });
  return { pdfBytes: saved, pageCount: merged.getPageCount() };
}

export async function splitPdfBytesCore(
  input: Uint8Array,
  mode: 'range' | 'single',
  rangeInput?: string,
  onProgress?: (done: number, total: number) => void
): Promise<Array<{ pdfBytes: Uint8Array; pageIndices: number[]; labelSuffix: string }>> {
  const src = await PDFDocument.load(input, { updateMetadata: false });
  const total = src.getPageCount();

  if (mode === 'single') {
    const outputs: Array<{ pdfBytes: Uint8Array; pageIndices: number[]; labelSuffix: string }> = [];
    for (let i = 0; i < total; i++) {
      const out = await PDFDocument.create({ updateMetadata: false });
      const [page] = await out.copyPages(src, [i]);
      out.addPage(page);
      stripPdfMetadata(out);
      outputs.push({
        pdfBytes: await out.save({ useObjectStreams: true }),
        pageIndices: [i],
        labelSuffix: `p${i + 1}`,
      });
      onProgress?.(i + 1, total);
    }
    return outputs;
  }

  const indices = parsePageRanges(rangeInput ?? '', total);
  const out = await PDFDocument.create({ updateMetadata: false });
  const pages = await out.copyPages(src, indices);
  for (const p of pages) {
    out.addPage(p);
  }
  stripPdfMetadata(out);
  onProgress?.(1, 1);
  return [
    {
      pdfBytes: await out.save({ useObjectStreams: true }),
      pageIndices: indices,
      labelSuffix: `pages-${rangeInput?.replace(/\s+/g, '') ?? 'split'}`,
    },
  ];
}

export async function reorderAndDeletePdfBytesCore(
  input: Uint8Array,
  keepOrderIndices: number[]
): Promise<Uint8Array> {
  if (keepOrderIndices.length === 0) {
    throw new Error('Keep at least one page in the PDF.');
  }
  const src = await PDFDocument.load(input, { updateMetadata: false });
  const total = src.getPageCount();
  for (const idx of keepOrderIndices) {
    if (idx < 0 || idx >= total) {
      throw new Error(`Invalid page index ${idx + 1} for ${total}-page PDF.`);
    }
  }
  const out = await PDFDocument.create({ updateMetadata: false });
  const copied = await out.copyPages(src, keepOrderIndices);
  for (const p of copied) {
    out.addPage(p);
  }
  stripPdfMetadata(out);
  return out.save({ useObjectStreams: true });
}

export async function hashPassword(password: string, salt = 'kagoj-v1'): Promise<string> {
  const enc = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', enc);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function verifyPassword(password: string, expectedHash?: string): Promise<boolean> {
  if (!expectedHash) return true;
  const actual = await hashPassword(password);
  return actual === expectedHash;
}

/**
 * Prepends a high-resolution A4 cover page image to an existing PDF (preserving
 * all original pages and any embedded OCR text layers) or creates a 1-page Cover PDF.
 */
export async function prependCoverPageToPdfCore(
  coverImageDataUrl: string,
  existingPdfBytes?: Uint8Array,
  title?: string
): Promise<{ pdfBytes: Uint8Array; pageCount: number }> {
  void title;
  const outDoc = await PDFDocument.create({ updateMetadata: false });

  const { bytes, mime } = dataUrlToBytes(coverImageDataUrl);
  const embedded = mime.includes('png')
    ? await outDoc.embedPng(bytes)
    : await outDoc.embedJpg(bytes);

  const coverPage = outDoc.addPage([A4_WIDTH_PT, A4_HEIGHT_PT]);
  coverPage.drawImage(embedded, {
    x: 0,
    y: 0,
    width: A4_WIDTH_PT,
    height: A4_HEIGHT_PT,
  });

  if (existingPdfBytes && existingPdfBytes.byteLength > 0) {
    const srcDoc = await PDFDocument.load(existingPdfBytes, { updateMetadata: false });
    const copied = await outDoc.copyPages(srcDoc, srcDoc.getPageIndices());
    for (const p of copied) {
      outDoc.addPage(p);
    }
  }

  stripPdfMetadata(outDoc);
  return {
    pdfBytes: await outDoc.save({ useObjectStreams: true }),
    pageCount: outDoc.getPageCount(),
  };
}

export interface BinarySearchCompressionProgress {
  attempt: number;
  maxAttempts: number;
  currentBytes: number;
  maxWidth: number;
  quality: number;
}

export interface BinarySearchCompressionResult {
  pdfBytes: Uint8Array;
  thumbnails: string[];
  finalWidth: number;
  finalQuality: number;
  attempts: number;
  targetMet: boolean;
}

/**
 * Finds the highest readable DPI tier + JPEG quality via binary search so the
 * resulting PDF fits under `targetBytes` (e.g., <1 MB / <2 MB / <5 MB LMS limits)
 * without making handwritten or printed text blurry.
 */
export async function optimizePdfTargetSizeWithBinarySearch(params: {
  targetBytes: number;
  dpiWidths?: number[];
  encodeAttempt: (
    maxWidth: number,
    jpegQuality: number
  ) => Promise<{ pdfBytes: Uint8Array; thumbnails: string[] }>;
  onProgress?: (info: BinarySearchCompressionProgress) => void;
}): Promise<BinarySearchCompressionResult> {
  const {
    targetBytes,
    dpiWidths = [1550, 1280, 1050, 880, 740, 620],
    encodeAttempt,
    onProgress,
  } = params;

  const safeTarget = Math.max(40_000, Math.round(targetBytes));
  const maxAttempts = dpiWidths.length + 6;
  let attempts = 0;

  let chosenWidth = dpiWidths[dpiWidths.length - 1];
  let bestCandidate: {
    pdfBytes: Uint8Array;
    thumbnails: string[];
    width: number;
    quality: number;
  } | null = null;
  let smallestCandidate: {
    pdfBytes: Uint8Array;
    thumbnails: string[];
    width: number;
    quality: number;
  } | null = null;

  const recordCandidate = (
    res: { pdfBytes: Uint8Array; thumbnails: string[] },
    width: number,
    quality: number
  ) => {
    const size = res.pdfBytes.byteLength;
    if (!smallestCandidate || size < smallestCandidate.pdfBytes.byteLength) {
      smallestCandidate = { ...res, width, quality };
    }
    if (size <= safeTarget) {
      if (
        !bestCandidate ||
        width > bestCandidate.width ||
        (width === bestCandidate.width && quality > bestCandidate.quality)
      ) {
        bestCandidate = { ...res, width, quality };
      }
    }
    onProgress?.({
      attempt: attempts,
      maxAttempts,
      currentBytes: size,
      maxWidth: width,
      quality,
    });
  };

  // Phase 1: Select the sharpest readable DPI tier that fits under targetBytes at baseline 0.48 JPEG quality
  const probeQuality = 0.48;
  for (const width of dpiWidths) {
    attempts++;
    const res = await encodeAttempt(width, probeQuality);
    recordCandidate(res, width, probeQuality);
    if (res.pdfBytes.byteLength <= safeTarget) {
      chosenWidth = width;
      break;
    }
  }

  // Phase 2: Binary search JPEG quality at chosenWidth to maximize clarity inside target budget
  let lowQ = bestCandidate ? probeQuality : 0.18;
  let highQ = bestCandidate ? 0.92 : probeQuality;

  for (let step = 0; step < 6; step++) {
    if (highQ - lowQ < 0.025) break;
    const midQ = Number(((lowQ + highQ) / 2).toFixed(3));
    attempts++;
    const res = await encodeAttempt(chosenWidth, midQ);
    recordCandidate(res, chosenWidth, midQ);
    if (res.pdfBytes.byteLength <= safeTarget) {
      lowQ = midQ;
    } else {
      highQ = midQ;
    }
  }

  const winner = bestCandidate ?? smallestCandidate!;
  return {
    pdfBytes: winner.pdfBytes,
    thumbnails: winner.thumbnails,
    finalWidth: winner.width,
    finalQuality: winner.quality,
    attempts,
    targetMet: winner.pdfBytes.byteLength <= safeTarget,
  };
}

