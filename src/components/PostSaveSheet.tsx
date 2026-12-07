import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Eye,
  FileSearch2,
  FileText,
  Loader2,
  Minimize2,
  Share2,
  X,
} from 'lucide-react';
import type { DocRecord, Lang, OcrPageResult } from '../types/kagoj';
import { triggerHaptic } from '../utils/haptics';
import { COPY, formatBytes, formatPages, type ThemeTokens } from '../utils/themeTokens';

interface PostSaveSheetProps {
  tokens: ThemeTokens;
  liteMode: boolean;
  lang: Lang;
  doc: DocRecord;
  sharingDocId?: string | null;
  onClose: () => void;
  onShare: (doc: DocRecord) => void;
  onOpenShareOptions?: (doc: DocRecord) => void;
  onCompress: (doc: DocRecord) => void;
  onViewPdf: (doc: DocRecord) => void;
  onUpdateDoc?: (updated: DocRecord) => void;
}

export const PostSaveSheet: React.FC<PostSaveSheetProps> = ({
  tokens,
  liteMode,
  lang,
  doc,
  sharingDocId,
  onClose,
  onShare,
  onOpenShareOptions,
  onCompress,
  onViewPdf,
  onUpdateDoc,
}) => {
  const t = COPY[lang];
  const [ocrState, setOcrState] = useState<'idle' | 'loading' | 'done'>('idle');
  const [ocrText, setOcrText] = useState('');
  const [ocrPages, setOcrPages] = useState<OcrPageResult[]>([]);
  const [copied, setCopied] = useState(false);
  const [embeddingPdf, setEmbeddingPdf] = useState(false);
  const [embeddedDone, setEmbeddedDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setOcrState('idle');
    setOcrText('');
    setOcrPages([]);
    setCopied(false);
    setEmbeddedDone(false);
    setErrorMsg(null);
  }, [doc.id]);

  const handleExtractOcr = async () => {
    setOcrState('loading');
    setCopied(false);
    setEmbeddedDone(false);
    setErrorMsg(null);
    try {
      const { extractOcrAndTextFromDoc } = await import('../utils/ocrExtractor');
      const res = await extractOcrAndTextFromDoc(doc);
      setOcrText(res.text);
      setOcrPages(res.ocrPages);
    } catch (err) {
      setOcrText('');
      setOcrPages([]);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'bn'
          ? 'OCR টেক্সট পড়া যায়নি।'
          : 'Could not extract OCR text.'
      );
    } finally {
      setOcrState('done');
    }
  };

  const handleEmbedSearchablePdf = async () => {
    if (!onUpdateDoc || ocrPages.length === 0) return;
    setErrorMsg(null);
    setEmbeddingPdf(true);
    try {
      let pageImages = doc.pageThumbnails.filter(Boolean);
      if (pageImages.length < doc.pageCount) {
        const { renderPdfPagesToDataUrls } = await import('../utils/pdfRenderer');
        const rendered = await renderPdfPagesToDataUrls(doc.pdfBytes, {
          targetWidth: 1400,
          maxPagesToRender: 60,
        });
        pageImages = rendered.pageThumbnails.filter(Boolean);
      }
      if (pageImages.length === 0) {
        setErrorMsg(
          lang === 'bn'
            ? 'Searchable PDF বানাতে পেজ ইমেজ পাওয়া যায়নি।'
            : 'No page images available to build a searchable PDF.'
        );
        return;
      }
      const { buildPdfFromImages } = await import('../utils/pdfEngine');
      const pdfBytes = await buildPdfFromImages(pageImages, {
        title: doc.title.replace(/\.pdf$/i, ''),
        ocrPages,
      });
      onUpdateDoc({
        ...doc,
        pdfBytes,
        pageThumbnails: doc.pageThumbnails.length >= pageImages.length ? doc.pageThumbnails : pageImages,
        sizeBytes: pdfBytes.byteLength,
        updatedAt: Date.now(),
      });
      setEmbeddedDone(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'bn'
          ? 'Searchable PDF তৈরি করা যায়নি।'
          : 'Could not embed searchable text layer.'
      );
    } finally {
      setEmbeddingPdf(false);
    }
  };

  const handleCopyOcr = async () => {
    if (!ocrText) return;
    try {
      await navigator.clipboard.writeText(ocrText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleDownloadTxt = () => {
    if (!ocrText) return;
    const blob = new Blob([ocrText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.title.replace(/\.pdf$/i, '')}_ocr.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.postSaveTitle}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`kagoj-bx kagoj-sheet-enter w-full max-w-lg rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 space-y-5 max-h-[88dvh] overflow-y-auto ${
          liteMode ? '' : 'backdrop-blur-2xl backdrop-saturate-150'
        }`}
        style={{
          backgroundColor: tokens.glassBg,
          color: tokens.text,
          borderColor: tokens.inkBorder,
          borderTopColor: tokens.specularBorderTop,
          boxShadow: liteMode ? 'none' : tokens.ambientShadow,
          paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom, 0px))',
        }}
      >
        <div
          className="w-10 h-1.5 rounded-full mx-auto sm:hidden"
          style={{ backgroundColor: tokens.inkBorder }}
        />

        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border"
              style={{
                backgroundColor: tokens.accentSoft,
                color: tokens.accent,
                borderColor: tokens.accentBorder,
              }}
            >
              <Check size={20} strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <h2 className="text-lg font-semibold leading-tight tracking-[-0.02em]">
                {t.postSaveTitle}
              </h2>
              <p className="text-xs tabular-nums truncate mt-0.5" style={{ color: tokens.muted }}>
                {doc.title} · {formatPages(doc.pageCount, lang)} · {formatBytes(doc.sizeBytes, lang)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="kagoj-bx h-9 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer shrink-0 whitespace-nowrap"
            style={{
              backgroundColor: tokens.cardAlt,
              color: tokens.text,
              borderColor: tokens.inkBorder,
            }}
          >
            <X size={14} strokeWidth={1.75} />
            <span>{t.actionClose}</span>
          </button>
        </div>

        {ocrState === 'idle' ? (
          <div className="space-y-3">
            <p className="text-xs sm:text-sm" style={{ color: tokens.muted }}>
              {t.postSaveSubtitle}
            </p>

            {/* 4 1-Tap Direct Action Cards */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={sharingDocId === doc.id}
                onClick={() => {
                  triggerHaptic(10);
                  onShare(doc);
                }}
                className="kagoj-bx kagoj-bx-press active:scale-[0.96] transition-transform duration-150 min-h-[96px] rounded-2xl p-4 text-left flex flex-col justify-between gap-3 cursor-pointer disabled:opacity-75"
                style={{
                  backgroundColor: tokens.accentSoft,
                  color: tokens.text,
                  borderColor: tokens.accentBorder,
                }}
              >
                <span
                  className="w-9 h-9 rounded-lg flex items-center justify-center"
                  style={{
                    backgroundColor: tokens.accent,
                    color: tokens.accentText,
                  }}
                >
                  {sharingDocId === doc.id ? (
                    <Loader2 size={17} strokeWidth={2} className="animate-spin" />
                  ) : (
                    <Share2 size={17} strokeWidth={1.75} />
                  )}
                </span>
                <div>
                  <span className="block text-sm font-semibold leading-tight">
                    {sharingDocId === doc.id ? t.actionSharing : t.postSaveShare}
                  </span>
                  <span className="block text-xs mt-0.5" style={{ color: tokens.muted }}>
                    {t.postSaveShareSub}
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  onCompress(doc);
                }}
                className="kagoj-bx kagoj-bx-press active:scale-[0.96] transition-transform duration-150 min-h-[96px] rounded-2xl p-4 text-left flex flex-col justify-between gap-3 cursor-pointer"
                style={{
                  backgroundColor: tokens.cardAlt,
                  color: tokens.text,
                  borderColor: tokens.inkBorder,
                }}
              >
                <span
                  className="w-9 h-9 rounded-lg flex items-center justify-center"
                  style={{
                    backgroundColor: tokens.iconBg,
                    color: tokens.text,
                  }}
                >
                  <Minimize2 size={17} strokeWidth={1.75} />
                </span>
                <div>
                  <span className="block text-sm font-semibold leading-tight">
                    {t.postSaveCompress}
                  </span>
                  <span className="block text-xs mt-0.5" style={{ color: tokens.muted }}>
                    {t.postSaveCompressSub}
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  void handleExtractOcr();
                }}
                className="kagoj-bx kagoj-bx-press active:scale-[0.96] transition-transform duration-150 min-h-[96px] rounded-2xl p-4 text-left flex flex-col justify-between gap-3 cursor-pointer"
                style={{
                  backgroundColor: tokens.cardAlt,
                  color: tokens.text,
                  borderColor: tokens.inkBorder,
                }}
              >
                <span
                  className="w-9 h-9 rounded-lg flex items-center justify-center"
                  style={{
                    backgroundColor: tokens.iconBg,
                    color: tokens.text,
                  }}
                >
                  <FileText size={17} strokeWidth={1.75} />
                </span>
                <div>
                  <span className="block text-sm font-semibold leading-tight">
                    {t.postSaveOcr}
                  </span>
                  <span className="block text-xs mt-0.5" style={{ color: tokens.muted }}>
                    {t.postSaveOcrSub}
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  onViewPdf(doc);
                }}
                className="kagoj-bx kagoj-bx-press active:scale-[0.96] transition-transform duration-150 min-h-[96px] rounded-2xl p-4 text-left flex flex-col justify-between gap-3 cursor-pointer"
                style={{
                  backgroundColor: tokens.cardAlt,
                  color: tokens.text,
                  borderColor: tokens.inkBorder,
                }}
              >
                <span
                  className="w-9 h-9 rounded-lg flex items-center justify-center"
                  style={{
                    backgroundColor: tokens.iconBg,
                    color: tokens.text,
                  }}
                >
                  <Eye size={17} strokeWidth={1.75} />
                </span>
                <div>
                  <span className="block text-sm font-semibold leading-tight">
                    {t.postSaveView}
                  </span>
                  <span className="block text-xs mt-0.5" style={{ color: tokens.muted }}>
                    {t.postSaveViewSub}
                  </span>
                </div>
              </button>
            </div>
            {onOpenShareOptions && (
              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    onOpenShareOptions(doc);
                  }}
                  className="apple-tactile px-3 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:underline"
                  style={{ color: tokens.muted }}
                >
                  <Share2 size={13} strokeWidth={1.75} />
                  <span>{t.actionShareMore}</span>
                </button>
              </div>
            )}
          </div>
        ) : ocrState === 'loading' ? (
          <div className="py-10 flex flex-col items-center justify-center gap-3 text-center">
            <Loader2 size={24} strokeWidth={1.75} className="animate-spin" style={{ color: tokens.accent }} />
            <p className="text-sm font-medium">{t.ocrRunning}</p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setOcrState('idle')}
                className="kagoj-bx h-9 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: tokens.cardAlt,
                  color: tokens.text,
                  borderColor: tokens.inkBorder,
                }}
              >
                <ArrowLeft size={14} strokeWidth={1.75} />
                <span>{lang === 'bn' ? 'পেছনে' : 'Back'}</span>
              </button>
              <span className="text-xs font-medium" style={{ color: tokens.muted }}>
                {t.ocrTitle}
              </span>
            </div>

            {ocrText ? (
              <>
                <textarea
                  readOnly
                  value={ocrText}
                  rows={6}
                  className="kagoj-bx w-full rounded-xl p-3.5 text-xs sm:text-sm font-normal resize-none leading-relaxed"
                  style={{
                    backgroundColor: tokens.cardAlt,
                    color: tokens.text,
                    borderColor: tokens.inkBorder,
                  }}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      void handleCopyOcr();
                    }}
                    className="kagoj-bx kagoj-bx-press active:scale-[0.96] transition-transform duration-150 flex-1 min-w-[120px] min-h-[48px] px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    style={{
                      backgroundColor: tokens.accent,
                      color: tokens.accentText,
                      borderColor: tokens.accent,
                    }}
                  >
                    <Copy size={14} strokeWidth={1.75} />
                    <span>{copied ? t.ocrCopied : t.ocrCopy}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      handleDownloadTxt();
                    }}
                    className="kagoj-bx kagoj-bx-press active:scale-[0.96] transition-transform duration-150 min-h-[48px] px-4 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    style={{
                      backgroundColor: tokens.cardAlt,
                      color: tokens.text,
                      borderColor: tokens.inkBorder,
                    }}
                  >
                    <Download size={14} strokeWidth={1.75} />
                    <span>{t.ocrDownloadTxt}</span>
                  </button>
                  {onUpdateDoc && ocrPages.length > 0 && (
                    <button
                      type="button"
                      disabled={embeddingPdf || embeddedDone}
                      onClick={() => {
                        triggerHaptic(10);
                        void handleEmbedSearchablePdf();
                      }}
                      className="kagoj-bx kagoj-bx-press active:scale-[0.96] transition-transform duration-150 w-full min-h-[48px] px-4 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-65"
                      style={{
                        backgroundColor: embeddedDone ? tokens.accentSoft : tokens.cardAlt,
                        color: embeddedDone ? tokens.accent : tokens.text,
                        borderColor: embeddedDone ? tokens.accentBorder : tokens.inkBorder,
                      }}
                    >
                      {embeddingPdf ? (
                        <Loader2 size={14} strokeWidth={1.75} className="animate-spin" />
                      ) : (
                        <FileSearch2 size={14} strokeWidth={1.75} />
                      )}
                      <span>{embeddedDone ? t.ocrSearchableDone : t.ocrMakeSearchable}</span>
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div
                className="rounded-xl p-4 text-center text-xs sm:text-sm border"
                style={{
                  backgroundColor: tokens.cardAlt,
                  color: tokens.muted,
                  borderColor: tokens.inkBorder,
                }}
              >
                {t.ocrEmpty}
              </div>
            )}
            {errorMsg && (
              <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
                {errorMsg}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
