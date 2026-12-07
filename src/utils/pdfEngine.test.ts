import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  buildPdfFromImages,
  hashPassword,
  mergePdfBytes,
  optimizePdfTargetSizeWithBinarySearch,
  parsePageRanges,
  prependCoverPageToPdfCore,
  reorderAndDeletePdfBytes,
  splitPdfBytes,
  toWinAnsiSafe,
  verifyPassword,
} from './pdfEngine';
import { formatBytes, formatPages } from './themeTokens';

// Valid 1x1 PNG pixel data URL
const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

test('parsePageRanges parses ranges and deduplicates', () => {
  assert.deepEqual(parsePageRanges('1-3, 5, 2', 6), [0, 1, 2, 4]);
  assert.throws(() => parsePageRanges('4-2', 5), /Invalid range/);
  assert.throws(() => parsePageRanges('0', 5), /out of range/);
  assert.throws(() => parsePageRanges('abc', 5), /Invalid page syntax/);
});

test('buildPdfFromImages creates multi-page A4 PDF, merge/split/reorder work accurately', async () => {
  const pdf1 = await buildPdfFromImages([TINY_PNG_DATA_URL, TINY_PNG_DATA_URL], { title: 'Doc 1' });
  const pdf2 = await buildPdfFromImages([TINY_PNG_DATA_URL], { title: 'Doc 2' });

  const merged = await mergePdfBytes([pdf1, pdf2], 'Merged Doc');
  assert.equal(merged.pageCount, 3);

  const loadedMerged = await PDFDocument.load(merged.pdfBytes);
  assert.equal(loadedMerged.getPageCount(), 3);

  const splitSingle = await splitPdfBytes(merged.pdfBytes, 'single');
  assert.equal(splitSingle.length, 3);
  assert.equal((await PDFDocument.load(splitSingle[1].pdfBytes)).getPageCount(), 1);

  const splitRange = await splitPdfBytes(merged.pdfBytes, 'range', '2-3');
  assert.equal(splitRange.length, 1);
  assert.equal((await PDFDocument.load(splitRange[0].pdfBytes)).getPageCount(), 2);

  const reordered = await reorderAndDeletePdfBytes(merged.pdfBytes, [2, 0]);
  assert.equal((await PDFDocument.load(reordered)).getPageCount(), 2);
});

test('password hash and verification enforce matching secret', async () => {
  const hash = await hashPassword('du-cse-2026');
  assert.equal(await verifyPassword('du-cse-2026', hash), true);
  assert.equal(await verifyPassword('wrong-pass', hash), false);
});

test('formatBytes and formatPages format cleanly in EN and BN', () => {
  assert.equal(formatBytes(512000, 'en'), '500 KB');
  assert.equal(formatBytes(1887436, 'en'), '1.8 MB');
  assert.equal(formatPages(1, 'en'), '1 page');
  assert.equal(formatPages(3, 'bn'), '3 পৃষ্ঠা');
});

test('toWinAnsiSafe normalizes smart punctuation and strips unsupported glyphs', () => {
  assert.equal(toWinAnsiSafe('“Kagoj — Physics” বাংলা Note…'), '"Kagoj - Physics" Note...');
});

test('buildPdfFromImages embeds invisible searchable OCR text layer verified by pdfjs-dist', async () => {
  const pdfBytes = await buildPdfFromImages([TINY_PNG_DATA_URL], {
    title: 'Searchable Physics Note',
    ocrPages: [
      {
        pageIndex: 0,
        text: 'Thermodynamics Entropy',
        words: [
          { text: 'Thermodynamics', x: 0.1, y: 0.15, width: 0.32, height: 0.04 },
          { text: 'Entropy', x: 0.45, y: 0.15, width: 0.2, height: 0.04 },
        ],
      },
    ],
  });

  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(pdfBytes), verbosity: 0 });
  const doc = await loadingTask.promise;
  try {
    assert.equal(doc.numPages, 1);
    const page = await doc.getPage(1);
    const content = await page.getTextContent();
    const joined = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ');
    assert.ok(joined.includes('Thermodynamics'));
    assert.ok(joined.includes('Entropy'));
    page.cleanup();
  } finally {
    await doc.cleanup();
    await loadingTask.destroy();
  }
});

test('prependCoverPageToPdfCore prepends cover page while preserving existing PDF pages', async () => {
  const existingPdf = await buildPdfFromImages([TINY_PNG_DATA_URL, TINY_PNG_DATA_URL], {
    title: 'Original Notes',
  });
  const result = await prependCoverPageToPdfCore(TINY_PNG_DATA_URL, existingPdf, 'Assignment Cover');
  assert.equal(result.pageCount, 3);
  const loaded = await PDFDocument.load(result.pdfBytes);
  assert.equal(loaded.getPageCount(), 3);

  const standalone = await prependCoverPageToPdfCore(TINY_PNG_DATA_URL, undefined, 'Cover Only');
  assert.equal(standalone.pageCount, 1);
});

test('optimizePdfTargetSizeWithBinarySearch picks sharpest DPI & quality fitting under targetBytes', async () => {
  const progressLog: number[] = [];
  const res = await optimizePdfTargetSizeWithBinarySearch({
    targetBytes: 1_000_000,
    dpiWidths: [1550, 1280, 1050, 880],
    onProgress: (p) => progressLog.push(p.attempt),
    encodeAttempt: async (maxWidth, jpegQuality) => {
      // Synthetic monotonic byte curve:
      // 1550 @ 0.48 = 1.33MB, 1280 @ 0.48 = 1.10MB (>1MB), 1050 @ 0.48 = 900KB (<=1MB)
      // At 1050px, binary search raises quality to ~0.56 (~1.00MB)
      const syntheticBytes = Math.round(maxWidth * 950 * (0.35 + jpegQuality * 1.15));
      return {
        pdfBytes: new Uint8Array(syntheticBytes),
        thumbnails: ['thumb'],
      };
    },
  });

  assert.equal(res.targetMet, true);
  assert.equal(res.finalWidth, 1050);
  assert.ok(res.pdfBytes.byteLength <= 1_000_000);
  assert.ok(res.finalQuality > 0.48 && res.finalQuality < 0.7);
  assert.ok(progressLog.length >= 4);
});

test('generated and merged PDFs strip Producer, Creator, Author, Title, and Keywords metadata', async () => {
  const pdf = await buildPdfFromImages([TINY_PNG_DATA_URL], { title: 'Confidential Student Doc' });
  const loaded = await PDFDocument.load(pdf, { updateMetadata: false });
  assert.equal(loaded.context.trailerInfo.Info, undefined);
  assert.equal(loaded.getTitle(), undefined);
  assert.equal(loaded.getProducer(), undefined);
  assert.equal(loaded.getCreator(), undefined);
  assert.equal(loaded.getAuthor(), undefined);
  assert.equal(loaded.getSubject(), undefined);
  assert.equal(loaded.getKeywords(), undefined);
  assert.equal(new TextDecoder('latin1').decode(pdf).includes('Hopding'), false);

  const merged = await mergePdfBytes([pdf, pdf], 'Merged');
  const loadedMerged = await PDFDocument.load(merged.pdfBytes, { updateMetadata: false });
  assert.equal(loadedMerged.context.trailerInfo.Info, undefined);
  assert.equal(loadedMerged.getTitle(), undefined);
  assert.equal(loadedMerged.getProducer(), undefined);
  assert.equal(loadedMerged.getCreator(), undefined);
});

