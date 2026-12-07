import React, { useState } from 'react';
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
import { extractOcrAndTextFromDoc } from '../utils/ocrExtractor';
import { buildPdfFromImages } from '../utils/pdfEngine';
import { COPY, formatBytes, formatPages, type ThemeTokens } from '../utils/themeTokens';

interface PostSaveSheetProps {
  tokens: ThemeTokens;
  liteMode: boolean;
  lang: Lang;
  doc: DocRecord;
  onClose: () => void;
  onShare: (doc: DocRecord) => void;
  onCompress: (doc: DocRecord) => void;
  onViewPdf: (doc: DocRecord) => void;
  onUpdateDoc?: (updated: DocRecord) => void;
}

export const PostSaveSheet: React.FC<PostSaveSheetProps> = ({
  tokens,
  liteMode,
  lang,
  doc,
  onClose,
  onShare,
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

  const handleExtractOcr = async () => {
    setOcrState('loading');
    setCopied(false);
    setEmbeddedDone(false);
    try {
      const res = await extractOcrAndTextFromDoc(doc);
      setOcrText(res.text);
      setOcrPages(res.ocrPages);
    } catch {
      setOcrText('');
      setOcrPages([]);
    } finally {
      setOcrState('done');
    }
  };

  const handleEmbedSearchablePdf = async () => {
    if (!onUpdateDoc || ocrPages.length === 0 || doc.pageThumbnails.length === 0) return;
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="kagoj-bx w-full max-w-lg rounded-t-[28px] sm:rounded-[28px] p-4 sm:p-6 space-y-4 max-h-[88dvh] overflow-y-auto"
        style={{
          backgroundColor: tokens.card,
          color: tokens.text,
          borderColor: tokens.inkBorder,
          boxShadow: liteMode ? 'none' : `0 -4px 0 ${tokens.lime}`,
        }}
      >
        <div className="w-12 h-1.5 rounded-full bg-black/20 dark:bg-white/20 mx-auto sm:hidden" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="w-11 h-11 rounded-full flex items-center justify-center shrink-0 border-2"
              style={{
                backgroundColor: tokens.lime,
                color: '#111111',
                borderColor: '#111111',
              }}
            >
              <Check size={22} strokeWidth={3} />
            </span>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-bold leading-tight">{t.postSaveTitle}</h2>
              <p className="text-xs font-medium truncate" style={{ color: tokens.muted }}>
                {doc.title} · {formatPages(doc.pageCount, lang)} · {formatBytes(doc.sizeBytes, lang)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="kagoj-bx h-9 px-3 rounded-full inline-flex items-center gap-1 text-xs font-bold cursor-pointer shrink-0"
            style={{
              backgroundColor: tokens.cardAlt,
              color: tokens.text,
              borderColor: tokens.inkBorder,
            }}
          >
            <X size={14} />
            <span>{t.actionClose}</span>
          </button>
        </div>

        {ocrState === 'idle' ? (
          <>
            <p className="text-xs sm:text-sm font-semibold" style={{ color: tokens.muted }}>
              {t.postSaveSubtitle}
            </p>

            {/* 4 1-Tap Direct Action Buttons */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onShare(doc)}
                className="kagoj-bx kagoj-bx-press min-h-[84px] rounded-[22px] p-3.5 text-left flex flex-col justify-between gap-2 cursor-pointer"
                style={{
                  backgroundColor: tokens.lime,
                  color: '#111111',
                  borderColor: tokens.inkBorder,
                  boxShadow: liteMode ? 'none' : `3px 3px 0 ${tokens.shadowColor}`,
                }}
              >
                <span className="w-9 h-9 rounded-full bg-white border-2 border-[#111111] flex items-center justify-center">
                  <Share2 size={17} strokeWidth={2.4} />
                </span>
                <div>
                  <span className="block text-sm font-bold leading-tight">{t.postSaveShare}</span>
                  <span className="block text-[11px] font-medium text-[#111111]/80">
                    {t.postSaveShareSub}
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onCompress(doc)}
                className="kagoj-bx kagoj-bx-press min-h-[84px] rounded-[22px] p-3.5 text-left flex flex-col justify-between gap-2 cursor-pointer"
                style={{
                  backgroundColor: tokens.violet,
                  color: '#111111',
                  borderColor: tokens.inkBorder,
                  boxShadow: liteMode ? 'none' : `3px 3px 0 ${tokens.shadowColor}`,
                }}
              >
                <span className="w-9 h-9 rounded-full bg-white border-2 border-[#111111] flex items-center justify-center">
                  <Minimize2 size={17} strokeWidth={2.4} />
                </span>
                <div>
                  <span className="block text-sm font-bold leading-tight">{t.postSaveCompress}</span>
                  <span className="block text-[11px] font-medium text-[#111111]/80">
                    {t.postSaveCompressSub}
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={handleExtractOcr}
                className="kagoj-bx kagoj-bx-press min-h-[84px] rounded-[22px] p-3.5 text-left flex flex-col justify-between gap-2 cursor-pointer"
                style={{
                  backgroundColor: tokens.sky,
                  color: '#111111',
                  borderColor: tokens.inkBorder,
                  boxShadow: liteMode ? 'none' : `3px 3px 0 ${tokens.shadowColor}`,
                }}
              >
                <span className="w-9 h-9 rounded-full bg-white border-2 border-[#111111] flex items-center justify-center">
                  <FileText size={17} strokeWidth={2.4} />
                </span>
                <div>
                  <span className="block text-sm font-bold leading-tight">{t.postSaveOcr}</span>
                  <span className="block text-[11px] font-medium text-[#111111]/80">
                    {t.postSaveOcrSub}
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onViewPdf(doc)}
                className="kagoj-bx kagoj-bx-press min-h-[84px] rounded-[22px] p-3.5 text-left flex flex-col justify-between gap-2 cursor-pointer"
                style={{
                  backgroundColor: tokens.cardAlt,
                  color: tokens.text,
                  borderColor: tokens.inkBorder,
                  boxShadow: liteMode ? 'none' : `3px 3px 0 ${tokens.shadowColor}`,
                }}
              >
                <span
                  className="w-9 h-9 rounded-full border-2 flex items-center justify-center"
                  style={{
                    backgroundColor: tokens.sun,
                    color: '#111111',
                    borderColor: '#111111',
                  }}
                >
                  <Eye size={17} strokeWidth={2.4} />
                </span>
                <div>
                  <span className="block text-sm font-bold leading-tight">{t.postSaveView}</span>
                  <span className="block text-[11px] font-medium" style={{ color: tokens.muted }}>
                    {t.postSaveViewSub}
                  </span>
                </div>
              </button>
            </div>
          </>
        ) : ocrState === 'loading' ? (
          <div className="py-10 flex flex-col items-center justify-center gap-3 text-center">
            <Loader2 size={28} className="animate-spin" />
            <p className="text-sm font-bold">{t.ocrRunning}</p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setOcrState('idle')}
                className="kagoj-bx h-9 px-3 rounded-full text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                style={{
                  backgroundColor: tokens.cardAlt,
                  color: tokens.text,
                  borderColor: tokens.inkBorder,
                }}
              >
                <ArrowLeft size={14} />
                <span>{lang === 'bn' ? 'পেছনে' : 'Back'}</span>
              </button>
              <span className="text-xs font-bold">{t.ocrTitle}</span>
            </div>

            {ocrText ? (
              <>
                <textarea
                  readOnly
                  value={ocrText}
                  rows={6}
                  className="w-full rounded-2xl p-3 text-xs sm:text-sm font-medium border-2 resize-none"
                  style={{
                    backgroundColor: tokens.cardAlt,
                    color: tokens.text,
                    borderColor: tokens.inkBorder,
                  }}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyOcr}
                    className="kagoj-bx kagoj-bx-press flex-1 min-w-[110px] h-11 px-4 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    style={{
                      backgroundColor: tokens.lime,
                      color: '#111111',
                      borderColor: tokens.inkBorder,
                    }}
                  >
                    <Copy size={14} />
                    <span>{copied ? t.ocrCopied : t.ocrCopy}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadTxt}
                    className="kagoj-bx kagoj-bx-press h-11 px-4 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    style={{
                      backgroundColor: tokens.sky,
                      color: '#111111',
                      borderColor: tokens.inkBorder,
                    }}
                  >
                    <Download size={14} />
                    <span>{t.ocrDownloadTxt}</span>
                  </button>
                  {onUpdateDoc && ocrPages.length > 0 && (
                    <button
                      type="button"
                      disabled={embeddingPdf || embeddedDone}
                      onClick={handleEmbedSearchablePdf}
                      className="kagoj-bx kagoj-bx-press w-full h-11 px-4 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-75"
                      style={{
                        backgroundColor: embeddedDone ? tokens.sun : tokens.violet,
                        color: '#111111',
                        borderColor: tokens.inkBorder,
                      }}
                    >
                      {embeddingPdf ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <FileSearch2 size={14} />
                      )}
                      <span>{embeddedDone ? t.ocrSearchableDone : t.ocrMakeSearchable}</span>
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div
                className="rounded-2xl p-4 text-center text-xs sm:text-sm font-medium border"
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
        )}
      </div>
    </div>
  );
};
