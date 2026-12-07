import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import {
  buildPdfFromImages,
  hashPassword,
  mergePdfBytes,
  parsePageRanges,
  reorderAndDeletePdfBytes,
  splitPdfBytes,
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
