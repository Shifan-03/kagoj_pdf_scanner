import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Download,
  FileText,
  Layers,
  Loader2,
  Lock,
  Maximize2,
  Minimize,
  Minimize2,
  MoreHorizontal,
  Printer,
  ScanText,
  Share2,
  Sliders,
  Sparkles,
  Split,
  Unlock,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { DocRecord, Lang, ToolType } from '../types/kagoj';
import { ErrorBoundary } from './ErrorBoundary';
import { triggerHaptic } from '../utils/haptics';
import { COPY, formatBytes, formatPages, type ThemeTokens } from '../utils/themeTokens';

const OcrTextModal = lazy(() =>
  import('./OcrTextModal').then((m) => ({ default: m.OcrTextModal }))
);

interface PdfViewerModalProps {
  tokens: ThemeTokens;
  liteMode: boolean;
  lang: Lang;
  doc: DocRecord;
  sharingDocId?: string | null;
  onClose: () => void;
  onDownload: (doc: DocRecord) => void;
  onShare: (doc: DocRecord) => void;
  onOpenShareOptions?: (doc: DocRecord) => void;
  onJumpToTool: (tool: ToolType, docId: string) => void;
  onFilterDoc?: (doc: DocRecord) => void | Promise<void>;
  onUpdateDoc?: (updated: DocRecord) => void;
  onScanMore?: () => void;
}

type ViewerMode = 'scroll' | 'pdf';

export const PdfViewerModal: React.FC<PdfViewerModalProps> = ({
  tokens,
  liteMode,
  lang,
  doc,
  sharingDocId,
  onClose,
  onDownload,
  onShare,
  onOpenShareOptions,
  onJumpToTool,
  onFilterDoc,
  onUpdateDoc,
  onScanMore,
}) => {
  const t = COPY[lang];
  const [unlocked, setUnlocked] = useState(!doc.isLocked);
  const [passwordInput, setPasswordInput] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);
  const [isFullView, setIsFullView] = useState(true);
  const [viewerMode, setViewerMode] = useState<ViewerMode>('scroll');
  const [activePageIdx, setActivePageIdx] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [ocrOpen, setOcrOpen] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const [nativePages, setNativePages] = useState<string[] | null>(null);
  const [nativeLoading, setNativeLoading] = useState(false);
  const [nativeError, setNativeError] = useState<string | null>(null);

  const pageRefs = useRef<Array<HTMLDivElement | null>>([]);
  const renderedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    setUnlocked(!doc.isLocked);
    setPasswordInput('');
    setPwError(null);
    setActivePageIdx(0);
  }, [doc.id, doc.isLocked]);

  useEffect(() => {
    renderedKeyRef.current = null;
    setNativePages(null);
    setNativeLoading(false);
    setNativeError(null);
  }, [doc.id, doc.isLocked, doc.updatedAt]);

  useEffect(() => {
    if (!unlocked) return;
    const hasMissingThumbs = doc.pageThumbnails.some((thumb) => !thumb);
    if (viewerMode !== 'pdf' && !hasMissingThumbs) return;
    const targetKey = `${doc.id}:${doc.updatedAt}`;
    if (renderedKeyRef.current === targetKey) return;

    renderedKeyRef.current = targetKey;
    let cancelled = false;
    setNativeLoading(true);
    setNativeError(null);

    import('../utils/pdfRenderer')
      .then(({ renderPdfPagesToDataUrls }) =>
        renderPdfPagesToDataUrls(doc.pdfBytes, {
          targetWidth: 1450,
          jpegQuality: 0.82,
          maxPagesToRender: 60,
        })
      )
      .then((res) => {
        if (!cancelled) {
          setNativePages(res.pageThumbnails);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setNativeError(
            err instanceof Error
              ? err.message
              : lang === 'bn'
              ? 'PDF ফাইলটি রেন্ডার করা যায়নি।'
              : 'Could not render PDF pages.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setNativeLoading(false);
      });

    return () => {
      cancelled = true;
      if (renderedKeyRef.current === targetKey) {
        renderedKeyRef.current = null;
      }
    };
  }, [unlocked, viewerMode, doc.id, doc.updatedAt, doc.pdfBytes, doc.pageThumbnails, lang]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || ocrOpen) return;
      if (mobileSheetOpen) {
        setMobileSheetOpen(false);
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [ocrOpen, mobileSheetOpen, onClose]);

  const handleUnlockAttempt = async (e: React.FormEvent) => {
    e.preventDefault();
    const { verifyPassword } = await import('../utils/pdfEngine');
    const ok = await verifyPassword(passwordInput, doc.passwordHash);
    if (ok) {
      setUnlocked(true);
      setPwError(null);
    } else {
      setPwError(lang === 'bn' ? 'পাসওয়ার্ড মেলেনি, আবার চেষ্টা করো।' : 'Incorrect password.');
    }
  };

  const printCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      printCleanupRef.current?.();
      printCleanupRef.current = null;
    };
  }, []);

  const handlePrint = () => {
    printCleanupRef.current?.();
    const blob = new Blob([new Uint8Array(doc.pdfBytes)], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const iframe = document.createElement('iframe');
    iframe.style.visibility = 'hidden';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.src = url;
    document.body.appendChild(iframe);

    let timerId = 0;
    const cleanup = () => {
      if (timerId) window.clearTimeout(timerId);
      URL.revokeObjectURL(url);
      iframe.remove();
      if (printCleanupRef.current === cleanup) {
        printCleanupRef.current = null;
      }
    };
    printCleanupRef.current = cleanup;

    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        // Ignore cross-origin or browser print preview restrictions
      }
      timerId = window.setTimeout(cleanup, 60000);
    };
  };

  const jumpToPage = (idx: number) => {
    setActivePageIdx(idx);
    window.requestAnimationFrame(() => {
      pageRefs.current[idx]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const totalPages = Math.max(
    doc.pageCount,
    doc.pageThumbnails.length,
    nativePages?.length ?? 0
  );
  const pageSlots = Array.from({ length: totalPages }, (_, idx) => {
    if (viewerMode === 'pdf') {
      return nativePages?.[idx] || doc.pageThumbnails[idx] || null;
    }
    return doc.pageThumbnails[idx] || nativePages?.[idx] || null;
  });

  const smartNextActions: Array<{
    id: string;
    label: string;
    icon: React.ReactNode;
    onClick: () => void;
  }> = [
    {
      id: 'ocr',
      label: t.actionExtractText,
      icon: <ScanText size={13} strokeWidth={1.75} />,
      onClick: () => setOcrOpen(true),
    },
    ...(onFilterDoc
      ? [
          {
            id: 'filter',
            label: lang === 'bn' ? 'ফিল্টার ও ক্রপ' : 'Filter & Crop',
            icon: <Sliders size={13} strokeWidth={1.75} />,
            onClick: () => onFilterDoc(doc),
          },
        ]
      : []),
    {
      id: 'compress',
      label:
        doc.sizeBytes > 500 * 1024
          ? lang === 'bn'
            ? 'সাইজ ছোট করো (-৮৫%)'
            : 'Shrink Heavy PDF (-85%)'
          : lang === 'bn'
          ? 'কমপ্রেস করো'
          : 'Compress PDF',
      icon: <Minimize2 size={13} strokeWidth={1.75} />,
      onClick: () => onJumpToTool('compress', doc.id),
    },
    ...(totalPages > 1
      ? [
          {
            id: 'split',
            label: lang === 'bn' ? 'পেজ আলাদা (Split)' : 'Split Pages',
            icon: <Split size={13} strokeWidth={1.75} />,
            onClick: () => onJumpToTool('split', doc.id),
          },
          {
            id: 'reorder',
            label: lang === 'bn' ? 'পেজ সাজাও / মুছো' : 'Reorder / Delete',
            icon: <Layers size={13} strokeWidth={1.75} />,
            onClick: () => onJumpToTool('reorder', doc.id),
          },
        ]
      : []),
    {
      id: 'lock',
      label: doc.isLocked
        ? lang === 'bn'
          ? 'আনলক / পাসওয়ার্ড পরিবর্তন'
          : 'Manage Lock'
        : lang === 'bn'
        ? 'পাসওয়ার্ড লক দাও'
        : 'Add Password Lock',
      icon: <Lock size={13} strokeWidth={1.75} />,
      onClick: () => onJumpToTool('lock', doc.id),
    },
    ...(onScanMore
      ? [
          {
            id: 'scanMore',
            label: lang === 'bn' ? 'নতুন পেজ স্ক্যান' : 'Scan Another PDF',
            icon: <Camera size={13} strokeWidth={1.75} />,
            onClick: onScanMore,
          },
        ]
      : []),
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`PDF Viewer: ${doc.title}`}
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm ${
        isFullView ? 'p-0' : 'p-2 sm:p-5'
      }`}
    >
      <div
        className={`flex flex-col overflow-hidden w-full ${
          isFullView
            ? 'h-screen w-screen rounded-none'
            : 'kagoj-bx max-w-5xl h-[92vh] rounded-2xl'
        }`}
        style={{
          backgroundColor: tokens.canvas,
          color: tokens.text,
          borderColor: tokens.inkBorder,
          boxShadow: isFullView || liteMode ? 'none' : tokens.ambientShadow,
        }}
      >
        {/* Top Bar */}
        <div
          className="px-3 sm:px-6 pb-2.5 sm:pb-3 border-b flex items-center justify-between gap-2 sm:gap-3 shrink-0"
          style={{
            backgroundColor: tokens.card,
            borderColor: tokens.inkBorder,
            paddingTop: 'max(0.625rem, env(safe-area-inset-top, 0px))',
          }}
        >
          <div className="flex-1 min-w-0 flex items-center gap-2.5">
            <span
              className="w-9 h-9 rounded-lg hidden sm:flex items-center justify-center shrink-0"
              style={{ backgroundColor: tokens.iconBg, color: tokens.text }}
            >
              <FileText size={17} strokeWidth={1.75} />
            </span>
            <div className="flex-1 min-w-0">
              <h2 className="text-sm sm:text-base font-semibold tracking-[-0.01em] truncate whitespace-nowrap">
                {doc.title}
              </h2>
              <p
                className="text-[11px] sm:text-xs tabular-nums truncate whitespace-nowrap"
                style={{ color: tokens.muted }}
              >
                {formatPages(totalPages, lang)} · {formatBytes(doc.sizeBytes, lang)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-wrap justify-end">
            {unlocked && (
              <>
                <button
                  type="button"
                  onClick={() => setIsFullView((v) => !v)}
                  className="hidden md:inline-flex kagoj-bx h-9 px-3 rounded-lg text-xs font-medium items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: tokens.cardAlt,
                    color: tokens.text,
                    borderColor: tokens.inkBorder,
                  }}
                >
                  {isFullView ? (
                    <Minimize size={14} strokeWidth={1.75} />
                  ) : (
                    <Maximize2 size={14} strokeWidth={1.75} />
                  )}
                  <span>
                    {isFullView
                      ? lang === 'bn'
                        ? 'ছোট ভিউ'
                        : 'Window'
                      : lang === 'bn'
                      ? 'ফুল ভিউ'
                      : 'Full View'}
                  </span>
                </button>

                {onFilterDoc && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      void onFilterDoc(doc);
                    }}
                    className="hidden sm:inline-flex kagoj-bx kagoj-bx-press h-9 px-2.5 sm:px-3 rounded-lg text-xs font-medium items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: tokens.cardAlt,
                      color: tokens.text,
                      borderColor: tokens.inkBorder,
                    }}
                  >
                    <Sliders size={14} strokeWidth={1.75} />
                    <span>{t.actionFilter}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setOcrOpen(true);
                  }}
                  className="hidden sm:inline-flex kagoj-bx kagoj-bx-press h-9 px-2.5 sm:px-3 rounded-lg text-xs font-medium items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: tokens.cardAlt,
                    color: tokens.text,
                    borderColor: tokens.inkBorder,
                  }}
                >
                  <ScanText size={14} strokeWidth={1.75} />
                  <span>{t.actionExtractText}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    onDownload(doc);
                  }}
                  className="hidden sm:inline-flex kagoj-bx kagoj-bx-press h-9 px-3 sm:px-3.5 rounded-lg text-xs font-semibold items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: tokens.accent,
                    color: tokens.accentText,
                    borderColor: tokens.accent,
                  }}
                >
                  <Download size={14} strokeWidth={1.75} />
                  <span>{t.actionDownload}</span>
                </button>

                <button
                  type="button"
                  disabled={sharingDocId === doc.id}
                  onClick={() => {
                    triggerHaptic(10);
                    onShare(doc);
                  }}
                  className="kagoj-bx active:scale-[0.96] transition-transform duration-150 min-h-[40px] sm:min-h-0 sm:h-9 px-2.5 sm:px-3 rounded-xl sm:rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-70"
                  style={{
                    backgroundColor: tokens.cardAlt,
                    color: tokens.text,
                    borderColor: tokens.inkBorder,
                  }}
                >
                  {sharingDocId === doc.id ? (
                    <Loader2 size={14} strokeWidth={2} className="animate-spin" style={{ color: tokens.accent }} />
                  ) : (
                    <Share2 size={14} strokeWidth={1.75} />
                  )}
                  <span className="hidden xs:inline sm:inline">
                    {sharingDocId === doc.id ? t.actionSharing : t.actionShare}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setMobileSheetOpen(true);
                  }}
                  aria-label={t.actionMore}
                  className="sm:hidden kagoj-bx active:scale-[0.96] transition-transform duration-150 min-h-[40px] px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: tokens.accent,
                    color: tokens.accentText,
                    borderColor: tokens.accent,
                  }}
                >
                  <MoreHorizontal size={15} strokeWidth={2} />
                  <span>{lang === 'bn' ? 'আরও' : 'Export'}</span>
                </button>

                <button
                  type="button"
                  onClick={handlePrint}
                  className="kagoj-bx h-9 px-3 rounded-lg text-xs font-medium hidden sm:inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: tokens.cardAlt,
                    color: tokens.text,
                    borderColor: tokens.inkBorder,
                  }}
                >
                  <Printer size={14} strokeWidth={1.75} />
                  <span>{t.actionPrint}</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                onClose();
              }}
              className="kagoj-bx active:scale-[0.96] transition-transform duration-150 min-h-[40px] sm:min-h-0 sm:h-9 px-2.5 sm:px-3 rounded-xl sm:rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-80 whitespace-nowrap"
              style={{
                backgroundColor: tokens.cardAlt,
                color: tokens.text,
                borderColor: tokens.inkBorder,
              }}
            >
              <X size={15} strokeWidth={1.75} />
              <span>{t.actionClose}</span>
            </button>
          </div>
        </div>

        {/* Viewer Body */}
        {!unlocked ? (
          <div className="flex-1 p-8 flex flex-col items-center justify-center text-center space-y-4">
            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center border"
              style={{
                backgroundColor: tokens.iconBg,
                color: tokens.text,
                borderColor: tokens.inkBorder,
              }}
            >
              <Lock size={24} strokeWidth={1.75} />
            </div>
            <div className="space-y-1 max-w-sm">
              <h3 className="text-xl font-semibold tracking-[-0.02em]">
                {lang === 'bn' ? 'এই PDF-টা লক করা' : 'This PDF is password-locked'}
              </h3>
              <p className="text-sm" style={{ color: tokens.muted }}>
                {lang === 'bn'
                  ? 'দেখতে বা ডাউনলোড করতে পাসওয়ার্ড দাও।'
                  : 'Enter your password to view or download this document.'}
              </p>
            </div>
            <form onSubmit={handleUnlockAttempt} className="w-full max-w-xs space-y-3">
              <input
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder={lang === 'bn' ? 'পাসওয়ার্ড লেখো' : 'Enter password'}
                className="kagoj-bx w-full h-11 px-4 rounded-xl text-sm font-normal"
                style={{
                  backgroundColor: tokens.card,
                  color: tokens.text,
                  borderColor: tokens.inkBorder,
                }}
              />
              {pwError && (
                <p role="alert" className="text-xs font-medium" style={{ color: tokens.danger }}>
                  {pwError}
                </p>
              )}
              <button
                type="submit"
                className="kagoj-bx kagoj-bx-press w-full h-11 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                style={{
                  backgroundColor: tokens.accent,
                  color: tokens.accentText,
                  borderColor: tokens.accent,
                }}
              >
                <Unlock size={16} strokeWidth={1.75} />
                <span>{lang === 'bn' ? 'আনলক করো' : 'Unlock PDF'}</span>
              </button>
            </form>
          </div>
        ) : (
          <div className="flex-1 flex flex-col min-h-0">
            {/* Sub-Toolbar */}
            <div
              className="px-3 sm:px-6 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
              style={{ backgroundColor: tokens.cardAlt, borderColor: tokens.inkBorder }}
            >
              <div
                className="inline-flex items-center p-0.5 rounded-lg border"
                style={{ backgroundColor: tokens.card, borderColor: tokens.inkBorder }}
              >
                <button
                  type="button"
                  onClick={() => setViewerMode('scroll')}
                  className="h-7 px-3 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: viewerMode === 'scroll' ? tokens.accentSoft : 'transparent',
                    color: viewerMode === 'scroll' ? tokens.accent : tokens.muted,
                  }}
                >
                  {lang === 'bn' ? `সব পেজ (${totalPages})` : `All Pages (${totalPages})`}
                </button>
                <button
                  type="button"
                  onClick={() => setViewerMode('pdf')}
                  className="h-7 px-3 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: viewerMode === 'pdf' ? tokens.accentSoft : 'transparent',
                    color: viewerMode === 'pdf' ? tokens.accent : tokens.muted,
                  }}
                >
                  {lang === 'bn' ? 'PDF ফাইল ভিউ' : 'Native PDF View'}
                </button>
              </div>

              <div className="flex items-center gap-2">
                {totalPages > 1 && (
                  <div className="flex items-center gap-1 overflow-x-auto max-w-[200px] sm:max-w-[340px]">
                    {pageSlots.map((_, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => jumpToPage(idx)}
                        className="h-7 min-w-7 px-2 rounded-md text-[11px] font-medium border cursor-pointer shrink-0 tabular-nums"
                        style={{
                          backgroundColor: activePageIdx === idx ? tokens.accentSoft : tokens.card,
                          color: activePageIdx === idx ? tokens.accent : tokens.muted,
                          borderColor:
                            activePageIdx === idx ? tokens.accentBorder : tokens.inkBorder,
                        }}
                      >
                        P{idx + 1}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.15).toFixed(2)))}
                    aria-label="Zoom out"
                    className="kagoj-bx h-8 px-2.5 rounded-lg inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer"
                    style={{
                      backgroundColor: tokens.card,
                      color: tokens.text,
                      borderColor: tokens.inkBorder,
                    }}
                  >
                    <ZoomOut size={13} strokeWidth={1.75} />
                    <span>{lang === 'bn' ? 'কম' : 'Out'}</span>
                  </button>
                  <span className="text-xs font-medium tabular-nums w-11 text-center">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(2.0, +(z + 0.15).toFixed(2)))}
                    aria-label="Zoom in"
                    className="kagoj-bx h-8 px-2.5 rounded-lg inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer"
                    style={{
                      backgroundColor: tokens.card,
                      color: tokens.text,
                      borderColor: tokens.inkBorder,
                    }}
                  >
                    <ZoomIn size={13} strokeWidth={1.75} />
                    <span>{lang === 'bn' ? 'জুম' : 'In'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Reader Canvas */}
            <div className="flex-1 overflow-y-auto p-3 sm:p-6">
              {viewerMode === 'pdf' && nativeLoading && !nativePages ? (
                <div className="h-full min-h-[340px] flex flex-col items-center justify-center gap-3 text-center">
                  <Loader2
                    size={28}
                    strokeWidth={1.75}
                    className="animate-spin"
                    style={{ color: tokens.accent }}
                  />
                  <p className="text-sm font-medium">
                    {lang === 'bn'
                      ? 'আসল PDF ফাইল লোড হচ্ছে...'
                      : 'Rendering native PDF pages...'}
                  </p>
                </div>
              ) : viewerMode === 'pdf' && nativeError ? (
                <div className="h-full min-h-[340px] flex flex-col items-center justify-center gap-3 text-center p-6">
                  <p role="alert" className="text-sm font-medium" style={{ color: tokens.danger }}>
                    {nativeError}
                  </p>
                  <button
                    type="button"
                    onClick={() => setViewerMode('scroll')}
                    className="kagoj-bx h-10 px-4 rounded-lg text-xs font-semibold cursor-pointer"
                    style={{
                      backgroundColor: tokens.accent,
                      color: tokens.accentText,
                      borderColor: tokens.accent,
                    }}
                  >
                    {lang === 'bn' ? 'পেজ প্রিভিউতে ফিরে যাও' : 'Back to Page View'}
                  </button>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-6 pb-4">
                  {viewerMode === 'pdf' && (
                    <div
                      className="px-3.5 py-1.5 rounded-full text-xs font-medium inline-flex items-center gap-2 border"
                      style={{
                        backgroundColor: tokens.accentSoft,
                        color: tokens.accent,
                        borderColor: tokens.accentBorder,
                      }}
                    >
                      <FileText size={13} strokeWidth={1.75} />
                      <span>
                        {lang === 'bn'
                          ? 'আসল PDF ফাইল থেকে সরাসরি রেন্ডার করা ভিউ'
                          : 'Live decoded from exported .pdf binary'}
                      </span>
                    </div>
                  )}

                  {pageSlots.map((thumb, idx) => (
                    <div
                      key={idx}
                      ref={(el) => {
                        pageRefs.current[idx] = el;
                      }}
                      onClick={() => setActivePageIdx(idx)}
                      className="w-full flex flex-col items-center gap-2"
                    >
                      <div
                        className="kagoj-bx rounded-xl p-2 sm:p-3 bg-white"
                        style={{
                          width: `min(100%, ${Math.round(680 * zoom)}px)`,
                          borderColor:
                            activePageIdx === idx ? tokens.accentBorder : tokens.inkBorder,
                          boxShadow: liteMode ? 'none' : tokens.ambientShadowSm,
                        }}
                      >
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={`Page ${idx + 1} of ${totalPages}`}
                            className="w-full h-auto rounded-lg object-contain block"
                          />
                        ) : (
                          <div className="py-24 flex flex-col items-center justify-center gap-2 text-sm font-medium text-neutral-600">
                            <Loader2 size={20} strokeWidth={1.75} className="animate-spin" />
                            <span>
                              {lang === 'bn'
                                ? `পৃষ্ঠা ${idx + 1} লোড হচ্ছে...`
                                : `Rendering Page ${idx + 1}...`}
                            </span>
                          </div>
                        )}
                      </div>
                      <span
                        className="px-3 py-0.5 rounded-full text-[11px] font-medium tabular-nums border"
                        style={{
                          backgroundColor: tokens.card,
                          color: tokens.muted,
                          borderColor: tokens.inkBorder,
                        }}
                      >
                        {lang === 'bn'
                          ? `পৃষ্ঠা ${idx + 1} / ${totalPages}`
                          : `Page ${idx + 1} of ${totalPages}`}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Bottom Smart Next-Step Suggestions Bar */}
            <div
              className="px-3 sm:px-6 pt-2.5 border-t flex items-center gap-2 overflow-x-auto shrink-0"
              style={{
                backgroundColor: tokens.card,
                borderColor: tokens.inkBorder,
                paddingBottom: 'max(0.625rem, env(safe-area-inset-bottom, 0px))',
              }}
            >
              <span
                className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider shrink-0 mr-1"
                style={{ color: tokens.muted }}
              >
                <Sparkles size={13} strokeWidth={1.75} />
                {lang === 'bn' ? 'সাজেশন:' : 'Next steps:'}
              </span>
              {smartNextActions.map((act) => (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    act.onClick();
                  }}
                  className="kagoj-bx kagoj-bx-press active:scale-[0.96] transition-transform duration-150 min-h-[36px] sm:h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                  style={{
                    backgroundColor: tokens.cardAlt,
                    color: tokens.text,
                    borderColor: tokens.inkBorder,
                  }}
                >
                  {act.icon}
                  <span>{act.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Mobile Export & Actions Glassmorphic Bottom Sheet */}
      {mobileSheetOpen && unlocked && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={doc.title}
          onClick={() => setMobileSheetOpen(false)}
          className="sm:hidden fixed inset-0 z-[55] flex items-end bg-black/50 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`kagoj-bx kagoj-sheet-enter w-full rounded-t-3xl border-t p-4 space-y-3 max-h-[82dvh] overflow-y-auto ${
              liteMode ? '' : 'backdrop-blur-2xl backdrop-saturate-150'
            }`}
            style={{
              backgroundColor: tokens.glassBg,
              color: tokens.text,
              borderColor: tokens.inkBorder,
              borderTopColor: tokens.specularBorderTop,
              paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom, 0px))',
            }}
          >
            <div
              className="w-10 h-1.5 rounded-full mx-auto"
              style={{ backgroundColor: tokens.inkBorder }}
            />
            <div className="px-1 pb-2 border-b" style={{ borderColor: tokens.inkBorder }}>
              <p className="text-sm font-semibold leading-[1.5] truncate">{doc.title}</p>
              <p className="text-xs leading-[1.5] tabular-nums" style={{ color: tokens.muted }}>
                {formatPages(totalPages, lang)} · {formatBytes(doc.sizeBytes, lang)}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(12);
                  setMobileSheetOpen(false);
                  onDownload(doc);
                }}
                className="active:scale-[0.96] transition-transform duration-150 min-h-[48px] px-4 rounded-2xl text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                style={{
                  backgroundColor: tokens.accent,
                  color: tokens.accentText,
                }}
              >
                <Download size={15} strokeWidth={1.75} />
                <span>{t.actionDownload}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  setMobileSheetOpen(false);
                  handlePrint();
                }}
                className="kagoj-bx active:scale-[0.96] transition-transform duration-150 min-h-[48px] px-4 rounded-2xl text-xs font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                style={{
                  backgroundColor: tokens.card,
                  color: tokens.text,
                  borderColor: tokens.inkBorder,
                }}
              >
                <Printer size={15} strokeWidth={1.75} style={{ color: tokens.muted }} />
                <span>{t.actionPrint}</span>
              </button>
            </div>

            <div className="space-y-1">
              {onOpenShareOptions && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setMobileSheetOpen(false);
                    onOpenShareOptions(doc);
                  }}
                  className="active:scale-[0.96] transition-transform duration-150 w-full min-h-[48px] px-3.5 rounded-2xl text-sm font-medium leading-[1.5] flex items-center gap-3 cursor-pointer hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-left"
                >
                  <span style={{ color: tokens.accent }}>
                    <Share2 size={15} strokeWidth={1.75} />
                  </span>
                  <span>{t.actionShareMore}</span>
                </button>
              )}
              {smartNextActions.map((act) => (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setMobileSheetOpen(false);
                    act.onClick();
                  }}
                  className="active:scale-[0.96] transition-transform duration-150 w-full min-h-[48px] px-3.5 rounded-2xl text-sm font-medium leading-[1.5] flex items-center gap-3 cursor-pointer hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-left"
                >
                  <span style={{ color: tokens.accent }}>{act.icon}</span>
                  <span>{act.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {ocrOpen && (
        <ErrorBoundary lang={lang}>
          <Suspense fallback={null}>
            <OcrTextModal
              tokens={tokens}
              liteMode={liteMode}
              lang={lang}
              title={doc.title}
              doc={doc}
              onClose={() => setOcrOpen(false)}
              onUpdateDoc={onUpdateDoc}
            />
          </Suspense>
        </ErrorBoundary>
      )}
    </div>
  );
};
