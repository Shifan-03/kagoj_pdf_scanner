import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildMailtoShareUrl,
  buildPdfFile,
  buildWhatsAppShareUrl,
  normalizePdfFileName,
  sharePdfDocument,
} from './shareHelper.ts';

const SAMPLE_DOC = {
  title: 'Physics_Ch3_Notes',
  pageCount: 4,
  sizeBytes: 245760,
  updatedAt: 1700000000000,
  pdfBytes: new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]),
};

test('normalizePdfFileName appends .pdf cleanly without duplicating suffix', () => {
  assert.equal(normalizePdfFileName('Physics_Notes'), 'Physics_Notes.pdf');
  assert.equal(normalizePdfFileName('Physics_Notes.pdf'), 'Physics_Notes.pdf');
  assert.equal(normalizePdfFileName('  Lab_Report.PDF  '), 'Lab_Report.PDF');
  assert.equal(normalizePdfFileName('   '), 'Kagoj_Document.pdf');
});

test('buildPdfFile produces a valid application/pdf File object', () => {
  const file = buildPdfFile(SAMPLE_DOC);
  assert.equal(file.name, 'Physics_Ch3_Notes.pdf');
  assert.equal(file.type, 'application/pdf');
  assert.equal(file.size, SAMPLE_DOC.pdfBytes.byteLength);
});

test('buildWhatsAppShareUrl and buildMailtoShareUrl include clean document metadata', () => {
  const wa = buildWhatsAppShareUrl(SAMPLE_DOC, 'en');
  assert.ok(wa.startsWith('https://wa.me/?text='));
  assert.ok(decodeURIComponent(wa).includes('Physics_Ch3_Notes.pdf'));
  assert.ok(decodeURIComponent(wa).includes('4 pages'));

  const mail = buildMailtoShareUrl(SAMPLE_DOC, 'en');
  assert.ok(mail.startsWith('mailto:?subject=Physics_Ch3_Notes.pdf&body='));
});

test('sharePdfDocument invokes navigator.share with File when supported, handles AbortError, and falls back when unsupported', async () => {
  const originalNavigator = globalThis.navigator;

  try {
    let capturedShareData: ShareData | undefined;
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        canShare: (data: ShareData) => Boolean(data.files && data.files.length === 1),
        share: async (data: ShareData) => {
          capturedShareData = data;
        },
      },
    });

    const okOutcome = await sharePdfDocument(SAMPLE_DOC, 'en');
    assert.equal(okOutcome, 'shared-native');
    assert.equal(capturedShareData?.files?.[0]?.name, 'Physics_Ch3_Notes.pdf');
    assert.equal(capturedShareData?.files?.[0]?.type, 'application/pdf');

    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        canShare: () => true,
        share: async () => {
          throw new DOMException('Share cancelled', 'AbortError');
        },
      },
    });

    const cancelOutcome = await sharePdfDocument(SAMPLE_DOC, 'en');
    assert.equal(cancelOutcome, 'cancelled');

    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        canShare: () => false,
        share: async () => {},
      },
    });

    const fallbackOutcome = await sharePdfDocument(SAMPLE_DOC, 'en');
    assert.equal(fallbackOutcome, 'fallback-needed');
  } finally {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: originalNavigator,
    });
  }
});
