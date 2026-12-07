import { PDFDocument } from 'pdf-lib';
import type { QualityPreset } from '../types/kagoj';

// A4 dimensions in PDF points (72 DPI)
export const A4_WIDTH_PT = 595.28;
export const A4_HEIGHT_PT = 841.89;

export function qualityToJpegScale(quality: QualityPreset): { jpegQuality: number; maxWidth: number } {
  switch (quality) {
    case 'low':
      return { jpegQuality: 0.45, maxWidth: 960 };
    case 'medium':
      return { jpegQuality: 0.72, maxWidth: 1400 };
    case 'high':
      return { jpegQuality: 0.9, maxWidth: 1800 };
  }
}

/**
 * Parses 1-indexed page ranges like "1-3, 5, 7-8" into 0-indexed page indices.
 * Throws a clear error on invalid tokens or out-of-range numbers.
 */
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
 * Builds a real multi-page A4 PDF from image data URLs (JPEG/PNG).
 */
export async function buildPdfFromImages(
  imageDataUrls: string[],
  options?: { title?: string; onProgress?: (done: number, total: number) => void }
): Promise<Uint8Array> {
  if (imageDataUrls.length === 0) {
    throw new Error('Add at least one page before saving PDF.');
  }
  const pdfDoc = await PDFDocument.create();
  if (options?.title) {
    pdfDoc.setTitle(options.title);
  }
  pdfDoc.setCreator('Kagoj PDF Scanner');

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

    page.drawImage(embedded, {
      x: (A4_WIDTH_PT - drawW) / 2,
      y: (A4_HEIGHT_PT - drawH) / 2,
      width: drawW,
      height: drawH,
    });
    options?.onProgress?.(i + 1, imageDataUrls.length);
  }

  return pdfDoc.save({ useObjectStreams: true });
}

/**
 * Merges 2+ PDFs into one real PDF binary.
 */
export async function mergePdfBytes(
  inputs: Uint8Array[],
  title = 'Kagoj Merged PDF'
): Promise<{ pdfBytes: Uint8Array; pageCount: number }> {
  if (inputs.length < 2) {
    throw new Error('Select at least 2 PDFs to merge.');
  }
  const merged = await PDFDocument.create();
  merged.setTitle(title);
  merged.setCreator('Kagoj PDF Scanner');

  for (const bytes of inputs) {
    const src = await PDFDocument.load(bytes);
    const copied = await merged.copyPages(src, src.getPageIndices());
    for (const p of copied) {
      merged.addPage(p);
    }
  }
  const saved = await merged.save({ useObjectStreams: true });
  return { pdfBytes: saved, pageCount: merged.getPageCount() };
}

/**
 * Splits a PDF either by a custom range string or into single-page PDFs.
 */
export async function splitPdfBytes(
  input: Uint8Array,
  mode: 'range' | 'single',
  rangeInput?: string
): Promise<Array<{ pdfBytes: Uint8Array; pageIndices: number[]; labelSuffix: string }>> {
  const src = await PDFDocument.load(input);
  const total = src.getPageCount();

  if (mode === 'single') {
    const outputs: Array<{ pdfBytes: Uint8Array; pageIndices: number[]; labelSuffix: string }> = [];
    for (let i = 0; i < total; i++) {
      const out = await PDFDocument.create();
      out.setCreator('Kagoj PDF Scanner');
      const [page] = await out.copyPages(src, [i]);
      out.addPage(page);
      outputs.push({
        pdfBytes: await out.save({ useObjectStreams: true }),
        pageIndices: [i],
        labelSuffix: `p${i + 1}`,
      });
    }
    return outputs;
  }

  const indices = parsePageRanges(rangeInput ?? '', total);
  const out = await PDFDocument.create();
  out.setCreator('Kagoj PDF Scanner');
  const pages = await out.copyPages(src, indices);
  for (const p of pages) {
    out.addPage(p);
  }
  return [
    {
      pdfBytes: await out.save({ useObjectStreams: true }),
      pageIndices: indices,
      labelSuffix: `pages-${rangeInput?.replace(/\s+/g, '') ?? 'split'}`,
    },
  ];
}

/**
 * Reorders and/or deletes pages from an existing PDF by specifying 0-based page indices to keep.
 */
export async function reorderAndDeletePdfBytes(
  input: Uint8Array,
  keepOrderIndices: number[]
): Promise<Uint8Array> {
  if (keepOrderIndices.length === 0) {
    throw new Error('Keep at least one page in the PDF.');
  }
  const src = await PDFDocument.load(input);
  const total = src.getPageCount();
  for (const idx of keepOrderIndices) {
    if (idx < 0 || idx >= total) {
      throw new Error(`Invalid page index ${idx + 1} for ${total}-page PDF.`);
    }
  }
  const out = await PDFDocument.create();
  out.setCreator('Kagoj PDF Scanner');
  const copied = await out.copyPages(src, keepOrderIndices);
  for (const p of copied) {
    out.addPage(p);
  }
  return out.save({ useObjectStreams: true });
}

/**
 * Computes deterministic SHA-256 hex digest (works in both browser & Node 22 WebCrypto)
 * for local PDF password verification.
 */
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
