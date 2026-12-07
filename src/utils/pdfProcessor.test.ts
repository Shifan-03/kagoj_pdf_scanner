import assert from 'node:assert/strict';
import test from 'node:test';
import { buildFilteredTitle, resolvePdfRenderScale } from './pdfProcessorCore';

test('resolvePdfRenderScale clamps within 2.0x-2.5x for standard A4 PDFs', () => {
  const scaleDefault = resolvePdfRenderScale(595, 842);
  assert.equal(scaleDefault, 2.2);

  const scaleLow = resolvePdfRenderScale(595, 842, { scale: 1.2 });
  assert.equal(scaleLow, 2.0);

  const scaleHigh = resolvePdfRenderScale(595, 842, { scale: 4.0 });
  assert.equal(scaleHigh, 2.5);
});

test('resolvePdfRenderScale caps giant poster pages safely below maxDimension', () => {
  const posterScale = resolvePdfRenderScale(2400, 3200, { scale: 2.2, maxDimension: 2400 });
  assert.ok(posterScale <= 1.0);
  assert.ok(3200 * posterScale <= 2400);
});

test('buildFilteredTitle strips .pdf and avoids duplicate _filtered suffix', () => {
  assert.equal(buildFilteredTitle('Chapter 9.pdf'), 'Chapter 9_filtered');
  assert.equal(buildFilteredTitle('Chapter 9_filtered.pdf'), 'Chapter 9_filtered');
  assert.equal(buildFilteredTitle('Lecture_Notes'), 'Lecture_Notes_filtered');
  assert.equal(buildFilteredTitle('   '), 'Document_filtered');
});
