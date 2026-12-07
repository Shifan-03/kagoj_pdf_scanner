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

export interface RenderPdfOptions {
  targetWidth?: number;
  jpegQuality?: number;
  maxPagesToRender?: number;
}

/**
 * Renders actual pages of any PDF binary (Uint8Array) into crisp JPEG data URLs
 * one page at a time so memory stays low even on 2-4 GB RAM devices.
 */
export async function renderPdfPagesToDataUrls(
  pdfBytes: Uint8Array,
  options: RenderPdfOptions = {}
): Promise<{ pageCount: number; pageThumbnails: string[] }> {
  const pdfjsLib = await getPdfJs();
  const targetWidth = options.targetWidth ?? 1100;
  const jpegQuality = options.jpegQuality ?? 0.78;
  const maxPages = options.maxPagesToRender ?? 40;

  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(pdfBytes),
    verbosity: 0,
  });
  const pdfDoc = await loadingTask.promise;

  try {
    const pageCount = pdfDoc.numPages;
    const limit = Math.min(pageCount, maxPages);
    const thumbnails: string[] = [];

    const canvas = document.createElement('canvas');
    try {
      for (let pageNum = 1; pageNum <= limit; pageNum++) {
        const page = await pdfDoc.getPage(pageNum);
        try {
          const baseViewport = page.getViewport({ scale: 1 });
          const scale = Math.max(0.6, Math.min(2.4, targetWidth / Math.max(1, baseViewport.width)));
          const viewport = page.getViewport({ scale });

          canvas.width = Math.max(1, Math.round(viewport.width));
          canvas.height = Math.max(1, Math.round(viewport.height));

          await page.render({
            canvas,
            viewport,
            background: '#ffffff',
          }).promise;

          thumbnails.push(canvas.toDataURL('image/jpeg', jpegQuality));
        } finally {
          page.cleanup();
        }
      }
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }

    // Pad remaining slots with empty string if PDF exceeds initial eager render cap
    for (let i = limit; i < pageCount; i++) {
      thumbnails.push('');
    }

    return { pageCount, pageThumbnails: thumbnails };
  } finally {
    await pdfDoc.cleanup();
    await loadingTask.destroy();
  }
}

/**
 * Renders a single 1-indexed page directly from real PDF binary bytes at high sharpness.
 */
export async function renderSinglePdfPageDataUrl(
  pdfBytes: Uint8Array,
  pageNumber: number,
  targetWidth = 1400,
  jpegQuality = 0.82
): Promise<string> {
  const pdfjsLib = await getPdfJs();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(pdfBytes),
    verbosity: 0,
  });
  const pdfDoc = await loadingTask.promise;

  try {
    const clampedPage = Math.max(1, Math.min(pdfDoc.numPages, pageNumber));
    const page = await pdfDoc.getPage(clampedPage);
    const canvas = document.createElement('canvas');
    try {
      const baseViewport = page.getViewport({ scale: 1 });
      const scale = Math.max(0.8, Math.min(3.0, targetWidth / Math.max(1, baseViewport.width)));
      const viewport = page.getViewport({ scale });

      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));

      await page.render({
        canvas,
        viewport,
        background: '#ffffff',
      }).promise;

      return canvas.toDataURL('image/jpeg', jpegQuality);
    } finally {
      canvas.width = 0;
      canvas.height = 0;
      page.cleanup();
    }
  } finally {
    await pdfDoc.cleanup();
    await loadingTask.destroy();
  }
}
