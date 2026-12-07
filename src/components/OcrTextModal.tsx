import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  FileSearch2,
  Languages,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import type { DocRecord, Lang, OcrLangMode, OcrPageResult } from '../types/kagoj';
import { triggerHaptic } from '../utils/haptics';
import {
  extractOcrAndTextFromDoc,
  getOcrOfflineCacheStatus,
  runBilingualTesseractOcr,
} from '../utils/ocrExtractor';
import { buildPdfFromImages } from '../utils/pdfEngine';
import { renderPdfPagesToDataUrls } from '../utils/pdfRenderer';
import { COPY, type ThemeTokens } from '../utils/themeTokens';

interface OcrTextModalProps {
  tokens: ThemeTokens;
  liteMode: boolean;
  lang: Lang;
  title: string;
  /** Pass either a DocRecord (PDF viewer) OR raw image URLs (Scan Editor) */
  doc?: DocRecord;
  imageDataUrls?: string[];
  onClose: () => void;
  onUpdateDoc?: (updated: DocRecord) => void;
}

export const OcrTextModal: React.FC<OcrTextModalProps> = ({
  tokens,
  liteMode,
  lang,
  title,
  doc,
  imageDataUrls,
  onClose,
  onUpdateDoc,
}) => {
  const t = COPY[lang];
  const [ocrLang, setOcrLang] = useState<OcrLangMode>('eng+ben');
  const [running, setRunning] = useState(false);
  const [progressInfo, setProgressInfo] = useState<{
    pageIndex: number;
    totalPages: number;
    status: string;
    progress: number;
  } | null>(null);
  const [ocrText, setOcrText] = useState('');
  const [ocrPages, setOcrPages] = useState<OcrPageResult[]>([]);
  const [copied, setCopied] = useState(false);
  const [embeddingPdf, setEmbeddingPdf] = useState(false);
  const [embeddedDone, setEmbeddedDone] = useState(false);
  const [cacheStatus, setCacheStatus] = useState({ engCached: false, benCached: false });

  const refreshCacheStatus = useCallback(() => {
    getOcrOfflineCacheStatus().then(setCacheStatus).catch(() => undefined);
  }, []);

  const runExtraction = useCallback(
    async (selectedLang: OcrLangMode, forceTesseract = false) => {
      setRunning(true);
      setCopied(false);
      setEmbeddedDone(false);
      setProgressInfo(null);

      try {
        if (doc) {
          let images = doc.pageThumbnails.filter(Boolean);
          if (images.length === 0) {
            const rendered = await renderPdfPagesToDataUrls(doc.pdfBytes, {
              targetWidth: 1400,
              maxPagesToRender: 20,
            });
            images = rendered.pageThumbnails.filter(Boolean);
          }

          const res = await extractOcrAndTextFromDoc(doc, {
            forceTesseract,
            langMode: selectedLang,
            pageImages: images,
            onProgress: (info) => setProgressInfo(info),
          });
          setOcrText(res.text);
          setOcrPages(res.ocrPages);
        } else if (imageDataUrls && imageDataUrls.length > 0) {
          const res = await runBilingualTesseractOcr(imageDataUrls, {
            langMode: selectedLang,
            onProgress: (info) => setProgressInfo(info),
          });
          setOcrText(res.text);
          setOcrPages(res.ocrPages);
        }
      } catch {
        setOcrText('');
        setOcrPages([]);
      } finally {
        setRunning(false);
        setProgressInfo(null);
        refreshCacheStatus();
      }
    },
    [doc, imageDataUrls, refreshCacheStatus]
  );

  useEffect(() => {
    refreshCacheStatus();
    runExtraction('eng+ben', false);
  }, [runExtraction, refreshCacheStatus]);

  const handleCopy = async () => {
    if (!ocrText.trim()) return;
    try {
      await navigator.clipboard.writeText(ocrText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleDownloadTxt = () => {
    if (!ocrText.trim()) return;
    const blob = new Blob([ocrText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.replace(/\.pdf$/i, '')}_ocr.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleMakeSearchable = async () => {
    if (!doc || !onUpdateDoc || ocrPages.length === 0 || doc.pageThumbnails.length === 0) return;
    setEmbeddingPdf(true);
    try {
      const pdfBytes = await buildPdfFromImages(doc.pageThumbnails, {
        title: doc.title.replace(/\.pdf$/i, ''),
        ocrPages,
      });
      onUpdateDoc({
        ...doc,
        pdfBytes,
        sizeBytes: pdfBytes.byteLength,
        updatedAt: Date.now(),
      });
      setEmbeddedDone(true);
    } finally {
      setEmbeddingPdf(false);
    }
  };

  const langChoices: Array<{ id: OcrLangMode; label: string }> = [
    { id: 'eng+ben', label: t.ocrLangBoth },
    { id: 'eng', label: t.ocrLangEn },
    { id: 'ben', label: t.ocrLangBn },
  ];

  const isCached =
    (ocrLang === 'eng' && cacheStatus.engCached) ||
    (ocrLang === 'ben' && cacheStatus.benCached) ||
    (ocrLang === 'eng+ben' && cacheStatus.engCached && cacheStatus.benCached);

  const pct = progressInfo ? Math.round(progressInfo.progress * 100) : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.ocrTitle}
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`kagoj-bx kagoj-sheet-enter w-full max-w-xl rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 space-y-4 max-h-[90dvh] overflow-y-auto ${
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
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-lg font-semibold tracking-[-0.02em]">{t.ocrTitle}</h3>
              {isCached && (
                <span
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium border"
                  style={{
                    backgroundColor: tokens.accentSoft,
                    color: tokens.accent,
                    borderColor: tokens.accentBorder,
                  }}
                >
                  <CheckCircle2 size={11} strokeWidth={1.75} />
                  <span>{t.ocrCachedOffline}</span>
                </span>
              )}
            </div>
            <p className="text-xs truncate mt-0.5" style={{ color: tokens.muted }}>
              {title}
            </p>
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

        {/* Bilingual OCR Language Selector */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className="inline-flex items-center gap-1 text-xs mr-1"
              style={{ color: tokens.muted }}
            >
              <Languages size={14} strokeWidth={1.75} />
            </span>
            {langChoices.map((choice) => {
              const active = ocrLang === choice.id;
              return (
                <button
                  key={choice.id}
                  type="button"
                  disabled={running}
                  onClick={() => {
                    triggerHaptic(10);
                    setOcrLang(choice.id);
                    runExtraction(choice.id, true);
                  }}
                  className="kagoj-bx active:scale-[0.96] transition-transform duration-150 min-h-[40px] px-3 rounded-xl text-xs font-medium cursor-pointer disabled:opacity-50"
                  style={{
                    backgroundColor: active ? tokens.accentSoft : tokens.cardAlt,
                    color: active ? tokens.accent : tokens.text,
                    borderColor: active ? tokens.accentBorder : tokens.inkBorder,
                  }}
                >
                  {choice.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={running}
            onClick={() => {
              triggerHaptic(10);
              runExtraction(ocrLang, true);
            }}
            className="kagoj-bx active:scale-[0.96] transition-transform duration-150 min-h-[40px] px-3 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: tokens.cardAlt,
              color: tokens.text,
              borderColor: tokens.inkBorder,
            }}
          >
            <RefreshCw size={12} strokeWidth={1.75} className={running ? 'animate-spin' : ''} />
            <span>{lang === 'bn' ? 'আবার পড়ো' : 'Re-scan OCR'}</span>
          </button>
        </div>

        {running ? (
          <div
            className="rounded-xl p-6 flex flex-col items-center justify-center gap-3 text-center border"
            style={{ backgroundColor: tokens.cardAlt, borderColor: tokens.inkBorder }}
          >
            <Loader2
              size={24}
              strokeWidth={1.75}
              className="animate-spin"
              style={{ color: tokens.accent }}
            />
            <div className="space-y-1.5 w-full max-w-xs">
              <p className="text-sm font-medium tabular-nums">
                {progressInfo
                  ? `${lang === 'bn' ? 'পেজ' : 'Page'} ${progressInfo.pageIndex + 1}/${
                      progressInfo.totalPages
                    } · ${pct}%`
                  : t.ocrPreparing}
              </p>
              <p className="text-[11px] capitalize" style={{ color: tokens.muted }}>
                {progressInfo?.status || t.ocrRunning}
              </p>
              <div
                className="h-2 w-full rounded-full overflow-hidden"
                style={{ backgroundColor: tokens.iconBg }}
              >
                <div
                  className="h-full transition-all duration-150 rounded-full"
                  style={{
                    width: `${Math.max(8, pct)}%`,
                    backgroundColor: tokens.accent,
                  }}
                />
              </div>
            </div>
          </div>
        ) : ocrText.trim() ? (
          <>
            <textarea
              value={ocrText}
              onChange={(e) => setOcrText(e.target.value)}
              rows={9}
              aria-label={t.ocrTitle}
              className="kagoj-bx w-full rounded-xl p-3.5 text-xs sm:text-sm font-normal resize-y leading-relaxed"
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
                  void handleCopy();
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

              {doc && onUpdateDoc && ocrPages.length > 0 && (
                <button
                  type="button"
                  disabled={embeddingPdf || embeddedDone}
                  onClick={() => {
                    triggerHaptic(10);
                    void handleMakeSearchable();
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
            className="rounded-xl p-5 text-center text-xs sm:text-sm border"
            style={{
              backgroundColor: tokens.cardAlt,
              color: tokens.muted,
              borderColor: tokens.inkBorder,
            }}
          >
            {t.ocrEmpty}
          </div>
        )}
      </div>
    </div>
  );
};
