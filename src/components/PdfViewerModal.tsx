import React, { useEffect, useRef, useState } from 'react';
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
import { verifyPassword } from '../utils/pdfEngine';
import { renderPdfPagesToDataUrls } from '../utils/pdfRenderer';
import { COPY, formatBytes, formatPages, type ThemeTokens } from '../utils/themeTokens';
import { OcrTextModal } from './OcrTextModal';

interface PdfViewerModalProps {
  tokens: ThemeTokens;
  liteMode: boolean;
  lang: Lang;
  doc: DocRecord;
  onClose: () => void;
  onDownload: (doc: DocRecord) => void;
  onShare: (doc: DocRecord) => void;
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
  onClose,
  onDownload,
  onShare,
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

  // Real rendered pages directly decoded from doc.pdfBytes via pdfjs-dist
  const [nativePages, setNativePages] = useState<string[] | null>(null);
  const [nativeLoading, setNativeLoading] = useState(false);
  const [nativeError, setNativeError] = useState<string | null>(null);

  const pageRefs = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    setUnlocked(!doc.isLocked);
    setPasswordInput('');
    setPwError(null);
    setActivePageIdx(0);
    setNativePages(null);
    setNativeError(null);
  }, [doc.id, doc.isLocked]);

  // Whenever user switches to Native PDF View OR a page thumbnail is missing, decode real doc.pdfBytes
  useEffect(() => {
    if (!unlocked) return;
    const hasMissingThumbs = doc.pageThumbnails.some((t) => !t);
    if (viewerMode !== 'pdf' && !hasMissingThumbs) return;
    if (nativePages && nativePages.length > 0) return;

    let cancelled = false;
    setNativeLoading(true);
    setNativeError(null);

    renderPdfPagesToDataUrls(doc.pdfBytes, {
      targetWidth: 1450,
      jpegQuality: 0.9,
      maxPagesToRender: 60,
    })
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
    };
  }, [unlocked, viewerMode, doc.id, doc.pdfBytes, doc.pageThumbnails, nativePages, lang]);

  const handleUnlockAttempt = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await verifyPassword(passwordInput, doc.passwordHash);
    if (ok) {
      setUnlocked(true);
      setPwError(null);
    } else {
      setPwError(lang === 'bn' ? 'পাসওয়ার্ড মেলেনি, আবার চেষ্টা করো।' : 'Incorrect password.');
    }
  };

  const handlePrint = () => {
    const blob = new Blob([new Uint8Array(doc.pdfBytes)], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const iframe = document.createElement('iframe');
    iframe.style.display = 'none';
    iframe.src = url;
    document.body.appendChild(iframe);
    iframe.onload = () => {
      iframe.contentWindow?.print();
      window.setTimeout(() => {
        URL.revokeObjectURL(url);
        iframe.remove();
      }, 2000);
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

  // Smart next-step suggestions tailored to this PDF
  const smartNextActions: Array<{
    id: string;
    label: string;
    accent: string;
    icon: React.ReactNode;
    onClick: () => void;
  }> = [
    {
      id: 'ocr',
      label: t.actionExtractText,
      accent: tokens.sky,
      icon: <ScanText size={13} />,
      onClick: () => setOcrOpen(true),
    },
    ...(onFilterDoc
      ? [
          {
            id: 'filter',
            label: lang === 'bn' ? 'ফিল্টার ও ক্রপ' : 'Filter & Crop',
            accent: tokens.lime,
            icon: <Sliders size={13} />,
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
      accent: tokens.violet,
      icon: <Minimize2 size={13} />,
      onClick: () => onJumpToTool('compress', doc.id),
    },
    ...(totalPages > 1
      ? [
          {
            id: 'split',
            label: lang === 'bn' ? 'পেজ আলাদা (Split)' : 'Split Pages',
            accent: tokens.orange,
            icon: <Split size={13} />,
            onClick: () => onJumpToTool('split', doc.id),
          },
          {
            id: 'reorder',
            label: lang === 'bn' ? 'পেজ সাজাও / মুছো' : 'Reorder / Delete',
            accent: tokens.sky,
            icon: <Layers size={13} />,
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
      accent: tokens.pink,
      icon: <Lock size={13} />,
      onClick: () => onJumpToTool('lock', doc.id),
    },
    ...(onScanMore
      ? [
          {
            id: 'scanMore',
            label: lang === 'bn' ? 'নতুন পেজ স্ক্যান' : 'Scan Another PDF',
            accent: tokens.lime,
            icon: <Camera size={13} />,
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
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm ${
        isFullView ? 'p-0' : 'p-2 sm:p-5'
      }`}
    >
      <div
        className={`flex flex-col overflow-hidden w-full ${
          isFullView
            ? 'h-screen w-screen rounded-none'
            : 'kagoj-bx max-w-5xl h-[92vh] rounded-[28px]'
        }`}
        style={{
          backgroundColor: tokens.canvas,
          color: tokens.text,
          borderColor: tokens.inkBorder,
          boxShadow: isFullView || liteMode ? 'none' : `6px 6px 0 ${tokens.sky}`,
        }}
      >
        {/* Top Bar */}
        <div
          className="px-3 sm:px-6 py-2.5 sm:py-3 border-b flex items-center justify-between gap-2 sm:gap-3 shrink-0"
          style={{ backgroundColor: tokens.card, borderColor: tokens.inkBorder }}
        >
          <div className="flex-1 min-w-0 flex items-center gap-2.5">
            <span
              className="w-9 h-9 rounded-full hidden sm:flex items-center justify-center shrink-0 border-2"
              style={{ backgroundColor: doc.accentColor, color: '#111111', borderColor: '#111111' }}
            >
              <FileText size={17} strokeWidth={2.4} />
            </span>
            <div className="flex-1 min-w-0">
              <h2 className="text-sm sm:text-lg font-bold truncate whitespace-nowrap">{doc.title}</h2>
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
                  className="hidden md:inline-flex kagoj-bx h-9 px-3 rounded-full text-xs font-bold items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: isFullView ? tokens.sky : tokens.cardAlt,
                    color: isFullView ? '#111111' : tokens.text,
                    borderColor: tokens.inkBorder,
                  }}
                >
                  {isFullView ? <Minimize size={14} /> : <Maximize2 size={14} />}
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
                    onClick={() => onFilterDoc(doc)}
                    className="kagoj-bx kagoj-bx-press h-9 px-2.5 sm:px-3 rounded-full text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: tokens.violet,
                      color: '#111111',
                      borderColor: tokens.inkBorder,
                    }}
                  >
                    <Sliders size={14} />
                    <span>{t.actionFilter}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setOcrOpen(true)}
                  className="kagoj-bx kagoj-bx-press h-9 px-2.5 sm:px-3 rounded-full text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: tokens.sky,
                    color: '#111111',
                    borderColor: tokens.inkBorder,
                  }}
                >
                  <ScanText size={14} />
                  <span>{t.actionExtractText}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onDownload(doc)}
                  className="kagoj-bx kagoj-bx-press h-9 px-2.5 sm:px-3 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: tokens.lime,
                    color: '#111111',
                    borderColor: tokens.inkBorder,
                  }}
                >
                  <Download size={14} />
                  <span>{t.actionDownload}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onShare(doc)}
                  className="kagoj-bx h-9 px-2.5 sm:px-3 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                  style={{ backgroundColor: tokens.cardAlt, borderColor: tokens.inkBorder }}
                >
                  <Share2 size={14} />
                  <span>{t.actionShare}</span>
                </button>

                <button
                  type="button"
                  onClick={handlePrint}
                  className="kagoj-bx h-9 px-3 rounded-full text-xs font-bold hidden sm:inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                  style={{ backgroundColor: tokens.cardAlt, borderColor: tokens.inkBorder }}
                >
                  <Printer size={14} />
                  <span>{t.actionPrint}</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              className="kagoj-bx h-9 px-2.5 sm:px-3 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer hover:opacity-80 whitespace-nowrap"
              style={{ backgroundColor: tokens.cardAlt, borderColor: tokens.inkBorder }}
            >
              <X size={15} />
              <span>{t.actionClose}</span>
            </button>
          </div>
        </div>

        {/* Viewer Body */}
        {!unlocked ? (
          <div className="flex-1 p-8 flex flex-col items-center justify-center text-center space-y-4">
            <div
              className="w-16 h-16 rounded-full flex items-center justify-center border-2 border-[#111111]"
              style={{ backgroundColor: tokens.pink, color: '#111111' }}
            >
              <Lock size={28} />
            </div>
            <div className="space-y-1 max-w-sm">
              <h3 className="text-xl font-bold">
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
                className="kagoj-bx w-full h-11 px-4 rounded-full text-sm font-medium"
                style={{
                  backgroundColor: tokens.card,
                  color: tokens.text,
                  borderColor: tokens.inkBorder,
                }}
              />
              {pwError && (
                <p role="alert" className="text-xs font-bold text-rose-500">
                  {pwError}
                </p>
              )}
              <button
                type="submit"
                className="kagoj-bx kagoj-bx-press w-full h-11 rounded-full text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                style={{
                  backgroundColor: tokens.lime,
                  color: '#111111',
                  borderColor: tokens.inkBorder,
                }}
              >
                <Unlock size={16} />
                {lang === 'bn' ? 'আনলক করো' : 'Unlock PDF'}
              </button>
            </form>
          </div>
        ) : (
          <div className="flex-1 flex flex-col min-h-0">
            {/* Sub-Toolbar: Reading Mode Switcher + Zoom + Page Jump */}
            <div
              className="px-3 sm:px-6 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
              style={{ backgroundColor: tokens.cardAlt, borderColor: tokens.inkBorder }}
            >
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setViewerMode('scroll')}
                  className="h-8 px-3 rounded-full text-xs font-bold border-2 cursor-pointer"
                  style={{
                    backgroundColor: viewerMode === 'scroll' ? tokens.lime : tokens.card,
                    color: viewerMode === 'scroll' ? '#111111' : tokens.text,
                    borderColor: tokens.inkBorder,
                  }}
                >
                  {lang === 'bn' ? `সব পেজ (${totalPages})` : `All Pages (${totalPages})`}
                </button>
                <button
                  type="button"
                  onClick={() => setViewerMode('pdf')}
                  className="h-8 px-3 rounded-full text-xs font-bold border-2 cursor-pointer"
                  style={{
                    backgroundColor: viewerMode === 'pdf' ? tokens.sky : tokens.card,
                    color: viewerMode === 'pdf' ? '#111111' : tokens.text,
                    borderColor: tokens.inkBorder,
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
                        className="h-7 min-w-7 px-2 rounded-full text-[11px] font-bold border cursor-pointer shrink-0 tabular-nums"
                        style={{
                          backgroundColor: activePageIdx === idx ? tokens.pink : tokens.card,
                          color: activePageIdx === idx ? '#111111' : tokens.text,
                          borderColor: tokens.inkBorder,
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
                    className="kagoj-bx h-8 px-2 rounded-full inline-flex items-center gap-1 text-[11px] font-bold cursor-pointer"
                    style={{ backgroundColor: tokens.card, borderColor: tokens.inkBorder }}
                  >
                    <ZoomOut size={13} />
                    <span>{lang === 'bn' ? 'কম' : 'Out'}</span>
                  </button>
                  <span className="text-xs font-bold tabular-nums w-11 text-center">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(2.0, +(z + 0.15).toFixed(2)))}
                    aria-label="Zoom in"
                    className="kagoj-bx h-8 px-2 rounded-full inline-flex items-center gap-1 text-[11px] font-bold cursor-pointer"
                    style={{ backgroundColor: tokens.card, borderColor: tokens.inkBorder }}
                  >
                    <ZoomIn size={13} />
                    <span>{lang === 'bn' ? 'জুম' : 'In'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Full-Height Document Reader Canvas */}
            <div className="flex-1 overflow-y-auto p-3 sm:p-6">
              {viewerMode === 'pdf' && nativeLoading && !nativePages ? (
                <div className="h-full min-h-[340px] flex flex-col items-center justify-center gap-3 text-center">
                  <Loader2 size={30} className="animate-spin" />
                  <p className="text-sm font-bold">
                    {lang === 'bn'
                      ? 'আসল PDF ফাইল লোড হচ্ছে...'
                      : 'Rendering native PDF pages...'}
                  </p>
                </div>
              ) : viewerMode === 'pdf' && nativeError ? (
                <div className="h-full min-h-[340px] flex flex-col items-center justify-center gap-3 text-center p-6">
                  <p role="alert" className="text-sm font-bold text-rose-500">
                    {nativeError}
                  </p>
                  <button
                    type="button"
                    onClick={() => setViewerMode('scroll')}
                    className="kagoj-bx h-10 px-4 rounded-full text-xs font-bold cursor-pointer"
                    style={{ backgroundColor: tokens.lime, color: '#111111', borderColor: tokens.inkBorder }}
                  >
                    {lang === 'bn' ? 'পেজ প্রিভিউতে ফিরে যাও' : 'Back to Page View'}
                  </button>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-6 pb-4">
                  {viewerMode === 'pdf' && (
                    <div
                      className="kagoj-bx px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-2"
                      style={{
                        backgroundColor: tokens.sky,
                        color: '#111111',
                        borderColor: tokens.inkBorder,
                      }}
                    >
                      <FileText size={13} />
                      {lang === 'bn'
                        ? 'আসল PDF ফাইল থেকে সরাসরি রেন্ডার করা ভিউ'
                        : 'Live decoded from exported .pdf binary'}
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
                        className="kagoj-bx rounded-[18px] p-2 sm:p-3 bg-white transition-all"
                        style={{
                          width: `min(100%, ${Math.round(680 * zoom)}px)`,
                          borderColor: activePageIdx === idx ? tokens.lime : tokens.inkBorder,
                          boxShadow: liteMode ? 'none' : `5px 5px 0 ${tokens.shadowColor}`,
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
                            <Loader2 size={20} className="animate-spin" />
                            <span>
                              {lang === 'bn'
                                ? `পৃষ্ঠা ${idx + 1} লোড হচ্ছে...`
                                : `Rendering Page ${idx + 1}...`}
                            </span>
                          </div>
                        )}
                      </div>
                      <span
                        className="px-3 py-0.5 rounded-full text-[11px] font-bold tabular-nums border"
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
              className="px-3 sm:px-6 py-2.5 border-t flex items-center gap-2 overflow-x-auto shrink-0"
              style={{ backgroundColor: tokens.card, borderColor: tokens.inkBorder }}
            >
              <span
                className="hidden sm:inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider shrink-0 mr-1"
                style={{ color: tokens.muted }}
              >
                <Sparkles size={13} />
                {lang === 'bn' ? 'সাজেশন:' : 'Next steps:'}
              </span>
              {smartNextActions.map((act) => (
                <button
                  key={act.id}
                  type="button"
                  onClick={act.onClick}
                  className="kagoj-bx kagoj-bx-press h-8 px-3 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  style={{
                    backgroundColor: act.accent,
                    color: '#111111',
                    borderColor: tokens.inkBorder,
                  }}
                >
                  {act.icon}
                  {act.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {ocrOpen && (
        <OcrTextModal
          tokens={tokens}
          liteMode={liteMode}
          lang={lang}
          title={doc.title}
          doc={doc}
          onClose={() => setOcrOpen(false)}
          onUpdateDoc={onUpdateDoc}
        />
      )}
    </div>
  );
};
