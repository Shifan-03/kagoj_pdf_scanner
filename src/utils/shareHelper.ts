import type { DocRecord, Lang } from '../types/kagoj';
import { formatBytes, formatPages } from './themeTokens';

export type ShareDocumentOutcome = 'shared-native' | 'cancelled' | 'fallback-needed';
export type DeviceShareOutcome = 'shared' | 'cancelled' | 'unsupported';

export function normalizePdfFileName(title: string): string {
  const trimmed = title.trim();
  if (!trimmed) return 'Kagoj_Document.pdf';
  return trimmed.toLowerCase().endsWith('.pdf') ? trimmed : `${trimmed}.pdf`;
}

export function buildPdfBlob(doc: Pick<DocRecord, 'pdfBytes'>): Blob {
  return new Blob([new Uint8Array(doc.pdfBytes)], { type: 'application/pdf' });
}

export function buildPdfFile(
  doc: Pick<DocRecord, 'title' | 'pdfBytes' | 'updatedAt'>
): File {
  const fileName = normalizePdfFileName(doc.title);
  const blob = buildPdfBlob(doc);
  return new File([blob], fileName, {
    type: 'application/pdf',
    lastModified: doc.updatedAt || Date.now(),
  });
}

export function canSharePdfFile(file: File): boolean {
  if (typeof navigator === 'undefined') return false;
  if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
    return false;
  }
  try {
    return Boolean(navigator.canShare({ files: [file] }));
  } catch {
    return false;
  }
}

export function triggerPdfDownload(doc: Pick<DocRecord, 'title' | 'pdfBytes'>): string {
  const fileName = normalizePdfFileName(doc.title);
  const blob = buildPdfBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return fileName;
}

export function buildShareSummaryText(
  doc: Pick<DocRecord, 'title' | 'pageCount' | 'sizeBytes'>,
  lang: Lang
): string {
  const fileName = normalizePdfFileName(doc.title);
  const pages = formatPages(doc.pageCount, lang);
  const size = formatBytes(doc.sizeBytes, lang);
  return lang === 'bn'
    ? `${fileName} (${pages} · ${size}) — Kagoj দিয়ে স্ক্যান করা`
    : `${fileName} (${pages} · ${size}) — Scanned with Kagoj`;
}

export function buildWhatsAppShareUrl(
  doc: Pick<DocRecord, 'title' | 'pageCount' | 'sizeBytes'>,
  lang: Lang
): string {
  const text = buildShareSummaryText(doc, lang);
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function buildMailtoShareUrl(
  doc: Pick<DocRecord, 'title' | 'pageCount' | 'sizeBytes'>,
  lang: Lang
): string {
  const fileName = normalizePdfFileName(doc.title);
  const body = buildShareSummaryText(doc, lang);
  return `mailto:?subject=${encodeURIComponent(fileName)}&body=${encodeURIComponent(body)}`;
}

export function openSafeExternalLink(url: string): void {
  const a = document.createElement('a');
  a.href = url;
  if (!url.startsWith('mailto:')) {
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  }
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export async function copyDocumentDetails(
  doc: Pick<DocRecord, 'title' | 'pageCount' | 'sizeBytes'>,
  lang: Lang
): Promise<boolean> {
  const fileName = normalizePdfFileName(doc.title);
  const pages = formatPages(doc.pageCount, lang);
  const size = formatBytes(doc.sizeBytes, lang);
  const details =
    lang === 'bn'
      ? `ডকুমেন্ট: ${fileName}\nপৃষ্ঠা: ${pages}\nসাইজ: ${size}`
      : `Document: ${fileName}\nPages: ${pages}\nSize: ${size}`;

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(details);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = details;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}

export async function sharePdfDocument(
  doc: Pick<DocRecord, 'title' | 'pageCount' | 'sizeBytes' | 'pdfBytes' | 'updatedAt'>,
  lang: Lang
): Promise<ShareDocumentOutcome> {
  const pdfFile = buildPdfFile(doc);
  if (!canSharePdfFile(pdfFile)) {
    return 'fallback-needed';
  }

  try {
    await navigator.share({
      title: pdfFile.name,
      text: buildShareSummaryText(doc, lang),
      files: [pdfFile],
    });
    return 'shared-native';
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return 'cancelled';
    }
    return 'fallback-needed';
  }
}

export async function shareViaDeviceApps(
  doc: Pick<DocRecord, 'title' | 'pageCount' | 'sizeBytes' | 'pdfBytes' | 'updatedAt'>,
  lang: Lang
): Promise<DeviceShareOutcome> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return 'unsupported';
  }

  const pdfFile = buildPdfFile(doc);
  const summary = buildShareSummaryText(doc, lang);

  if (canSharePdfFile(pdfFile)) {
    try {
      await navigator.share({
        title: pdfFile.name,
        text: summary,
        files: [pdfFile],
      });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
    }
  }

  try {
    await navigator.share({
      title: pdfFile.name,
      text: summary,
    });
    return 'shared';
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return 'cancelled';
    }
    return 'unsupported';
  }
}
