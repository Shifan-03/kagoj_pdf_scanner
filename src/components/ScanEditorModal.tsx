import React, { Suspense, lazy, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Crop,
  FilePlus2,
  ImagePlus,
  Loader2,
  Pencil,
  RotateCw,
  ScanText,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import type { DocRecord, FilterMode, Lang, QualityPreset } from '../types/kagoj';
import { triggerHaptic } from '../utils/haptics';
import { COPY, formatBytes, type ThemeTokens } from '../utils/themeTokens';
import { CameraScannerView } from './editor/CameraScannerView';
import { EditorCanvas } from './editor/EditorCanvas';
import { FilterToolbar } from './editor/FilterToolbar';
import { PageReorderDrawer } from './editor/PageReorderDrawer';
import { DEFAULT_CROP, useScanEditorState } from './editor/useScanEditorState';

const OcrTextModal = lazy(() =>
  import('./OcrTextModal').then((m) => ({ default: m.OcrTextModal }))
);

interface ScanEditorModalProps {
  tokens: ThemeTokens;
  liteMode: boolean;
  lang: Lang;
  defaultQuality: QualityPreset;
  initialImages?: string[];
  initialPageMeta?: Array<{ width: number; height: number }>;
  skipAutoCropOnInit?: boolean;
  initialTitle?: string;
  initialFilter?: FilterMode;
  initialDrawer?: EditorDrawer;
  autoStartCamera?: boolean;
  canReplaceOriginal?: boolean;
  sourceTitle?: string;
  initialSaveMode?: 'copy' | 'replace';
  showMultiPageTip?: boolean;
  onDismissMultiPageTip?: () => void;
  onClose: () => void;
  onShareDoc?: (doc: DocRecord) => Promise<void> | void;
  onSavePdf: (payload: {
    title: string;
    pdfBytes: Uint8Array;
    thumbnails: string[];
    accentColor: string;
    saveMode: 'copy' | 'replace';
  }) => void;
}

export type EditorDrawer = 'none' | 'add' | 'crop' | 'filter';

export const ScanEditorModal: React.FC<ScanEditorModalProps> = ({
  tokens,
  liteMode,
  lang,
  defaultQuality,
  initialImages,
  initialPageMeta,
  skipAutoCropOnInit = false,
  initialTitle,
  initialFilter = 'magic',
  initialDrawer = 'none',
  autoStartCamera = false,
  canReplaceOriginal = false,
  sourceTitle,
  initialSaveMode = 'copy',
  showMultiPageTip = false,
  onDismissMultiPageTip,
  onClose,
  onShareDoc,
  onSavePdf,
}) => {
  const t = COPY[lang];
  const fileInputRef = useRef<HTMLInputElement>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement>(null);

  const [editingTitle, setEditingTitle] = useState(false);
  const [activeDrawer, setActiveDrawer] = useState<EditorDrawer>(initialDrawer);
  const [fineTuneOpen, setFineTuneOpen] = useState(false);
  const [ocrOpen, setOcrOpen] = useState(false);

  const editor = useScanEditorState({
    tokens,
    lang,
    defaultQuality,
    initialImages,
    initialPageMeta,
    skipAutoCropOnInit,
    initialTitle,
    initialFilter,
    autoStartCamera,
    canReplaceOriginal,
    sourceTitle,
    initialSaveMode,
    onSavePdf,
  });

  const approxKb = editor.activePage
    ? Math.round(((editor.activePage.width * editor.activePage.height) * 0.14) / 1024)
    : 0;

  const progressPct = editor.savingProgress
    ? Math.round(
        (editor.savingProgress.done / Math.max(1, editor.savingProgress.total)) * 100
      )
    : 0;

  const toggleDrawer = (target: EditorDrawer) => {
    triggerHaptic(10);
    setActiveDrawer((curr) => {
      const next = curr === target ? 'none' : target;
      editor.setCropModeActive(next === 'crop');
      return next;
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Scan and Page Editor"
      className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 bg-black/65 backdrop-blur-md"
    >
      <div
        className="kagoj-bx w-full max-w-4xl sm:rounded-2xl overflow-hidden flex flex-col h-[100dvh] sm:h-[92dvh]"
        style={{
          backgroundColor: tokens.canvas,
          color: tokens.text,
          borderColor: tokens.inkBorder,
          borderTopColor: tokens.specularBorderTop,
          boxShadow: liteMode ? 'none' : tokens.ambientShadow,
        }}
      >
        {/* Sticky Top Bar */}
        <header
          className={`sticky top-0 z-20 px-3 sm:px-5 pb-2.5 border-b flex items-center justify-between gap-2 shrink-0 ${
            liteMode ? '' : 'backdrop-blur-2xl backdrop-saturate-150'
          }`}
          style={{
            backgroundColor: tokens.glassBg,
            borderColor: tokens.inkBorder,
            paddingTop: 'max(0.625rem, env(safe-area-inset-top, 0px))',
          }}
        >
          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              onClose();
            }}
            className="kagoj-bx apple-tactile active:scale-[0.96] transition-transform duration-150 min-h-[40px] px-3 py-1 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium leading-[1.38] cursor-pointer shrink-0 whitespace-nowrap"
            style={{
              backgroundColor: tokens.card,
              color: tokens.text,
              borderColor: tokens.inkBorder,
              borderTopColor: tokens.specularBorderTop,
            }}
          >
            <X size={15} strokeWidth={1.75} style={{ color: tokens.muted }} />
            <span>{t.actionClose}</span>
          </button>

          {/* Center: Document Title */}
          <div className="flex-1 min-w-0 flex flex-col items-center justify-center text-center">
            {editingTitle ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setEditingTitle(false);
                }}
                className="flex items-center gap-1.5 w-full max-w-[260px]"
              >
                <input
                  type="text"
                  value={editor.docTitle}
                  onChange={(e) => editor.setDocTitle(e.target.value)}
                  onBlur={() => setEditingTitle(false)}
                  autoFocus
                  aria-label={t.actionRename}
                  className="h-8 px-2.5 rounded-lg border text-xs sm:text-sm font-medium flex-1 min-w-0 bg-transparent text-center"
                  style={{ borderColor: tokens.inkBorder, color: tokens.text }}
                />
                <button
                  type="submit"
                  className="apple-tactile h-8 px-2.5 rounded-lg text-xs font-semibold leading-[1.38] inline-flex items-center gap-1 cursor-pointer shrink-0"
                  style={{ backgroundColor: tokens.accent, color: tokens.accentText }}
                >
                  <Check size={13} strokeWidth={2} />
                  <span>{lang === 'bn' ? 'ঠিক আছে' : 'Done'}</span>
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setEditingTitle(true)}
                className="inline-flex items-center gap-1.5 max-w-full px-2.5 py-1 rounded-lg hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer group"
                title={t.actionRename}
              >
                <span className="text-xs sm:text-sm font-semibold leading-[1.45] tracking-[-0.01em] truncate max-w-[165px] sm:max-w-[280px]">
                  {editor.docTitle}
                </span>
                <Pencil size={12} strokeWidth={1.75} className="shrink-0 opacity-60 group-hover:opacity-100" />
              </button>
            )}
            <span
              className="text-[11px] leading-[1.4] tabular-nums truncate"
              style={{ color: tokens.muted }}
            >
              {editor.pages.length}{' '}
              {lang === 'bn' ? 'পৃষ্ঠা' : editor.pages.length === 1 ? 'page' : 'pages'}
              {approxKb > 0 ? ` · ${formatBytes(approxKb * 1024, lang)}` : ''}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!editor.cameraOpen && editor.pages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  setOcrOpen(true);
                }}
                className="kagoj-bx apple-tactile active:scale-[0.96] transition-transform duration-150 min-h-[40px] px-3 py-1 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium leading-[1.38] cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: tokens.card,
                  color: tokens.text,
                  borderColor: tokens.inkBorder,
                  borderTopColor: tokens.specularBorderTop,
                }}
              >
                <ScanText size={14} strokeWidth={1.75} style={{ color: tokens.muted }} />
                <span className="hidden sm:inline">{t.actionExtractText}</span>
                <span className="sm:hidden">OCR</span>
              </button>
            )}

            {!editor.cameraOpen && editor.pages.length > 0 && onShareDoc && (
              <button
                type="button"
                disabled={editor.sharingPdf || editor.savingProgress !== null}
                onClick={() => {
                  triggerHaptic(10);
                  void editor.handleShareCurrentPdf(onShareDoc);
                }}
                aria-label={t.actionShare}
                className="kagoj-bx apple-tactile active:scale-[0.96] transition-transform duration-150 min-h-[40px] px-2.5 sm:px-3 py-1 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium leading-[1.38] cursor-pointer whitespace-nowrap disabled:opacity-55"
                style={{
                  backgroundColor: tokens.card,
                  color: tokens.text,
                  borderColor: tokens.inkBorder,
                  borderTopColor: tokens.specularBorderTop,
                }}
              >
                {editor.sharingPdf ? (
                  <Loader2 size={14} strokeWidth={2} className="animate-spin" style={{ color: tokens.accent }} />
                ) : (
                  <Share2 size={14} strokeWidth={1.75} style={{ color: tokens.muted }} />
                )}
                <span className="hidden sm:inline">
                  {editor.sharingPdf ? t.actionSharing : t.actionShare}
                </span>
              </button>
            )}

            <button
              type="button"
              disabled={editor.savingProgress !== null || editor.sharingPdf || editor.pages.length === 0}
              onClick={() => {
                triggerHaptic(12);
                editor.handleSavePdf();
              }}
              className="kagoj-bx apple-tactile active:scale-[0.96] transition-transform duration-150 min-h-[40px] px-3.5 sm:px-4 py-1 rounded-xl inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold leading-[1.38] cursor-pointer shrink-0 whitespace-nowrap disabled:opacity-45"
              style={{
                background: tokens.ctaBg,
                color: tokens.accentText,
                borderColor: tokens.accent,
                boxShadow: liteMode ? 'none' : tokens.ctaShadow,
              }}
            >
              <Check size={15} strokeWidth={2} />
              <span>{editor.savingProgress ? `${progressPct}%` : t.actionSavePdf}</span>
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) {
                editor.handleImportImageFiles(e.target.files, true);
                setActiveDrawer('none');
                e.target.value = '';
              }
            }}
          />
          <input
            ref={nativeCameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              if (e.target.files) {
                editor.handleImportImageFiles(e.target.files, true);
                setActiveDrawer('none');
                e.target.value = '';
              }
            }}
          />
        </header>

        {/* Save Mode Sub-Bar when editing an existing document */}
        {canReplaceOriginal && !editor.cameraOpen && editor.pages.length > 0 && (
          <div
            className="px-3 sm:px-5 py-2 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
            style={{ backgroundColor: tokens.cardAlt, borderColor: tokens.inkBorder }}
          >
            <div
              className="inline-flex items-center p-0.5 rounded-lg border"
              style={{ backgroundColor: tokens.card, borderColor: tokens.inkBorder }}
            >
              <button
                type="button"
                onClick={() => editor.setSaveMode('copy')}
                className="apple-tactile h-7 px-3 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: editor.saveMode === 'copy' ? tokens.accentSoft : 'transparent',
                  color: editor.saveMode === 'copy' ? tokens.accent : tokens.muted,
                }}
              >
                {t.saveAsCopy}
              </button>
              <button
                type="button"
                onClick={() => editor.setSaveMode('replace')}
                className="apple-tactile h-7 px-3 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: editor.saveMode === 'replace' ? tokens.accentSoft : 'transparent',
                  color: editor.saveMode === 'replace' ? tokens.accent : tokens.muted,
                }}
              >
                {t.replaceOriginal}
              </button>
            </div>
            <span className="text-[11px] truncate" style={{ color: tokens.muted }}>
              {editor.saveMode === 'replace'
                ? lang === 'bn'
                  ? 'সংরক্ষিত PDF-টি আপডেট হবে'
                  : 'Overwrites original PDF in library'
                : lang === 'bn'
                ? 'মূল ফাইল অক্ষত রেখে নতুন কপি তৈরি হবে'
                : 'Keeps original & saves filtered copy'}
            </span>
          </div>
        )}

        {/* Main Studio Body */}
        {editor.cameraOpen ? (
          <CameraScannerView
            tokens={tokens}
            lang={lang}
            pages={editor.pages}
            onCaptureDataUrl={(url, liveHint) => editor.addDataUrlPage(url, { liveHint })}
            onOpenPhoneCamera={() => nativeCameraInputRef.current?.click()}
            onOpenGallery={() => fileInputRef.current?.click()}
            onFinishToEditor={() => editor.setCameraOpen(false)}
            onCancel={onClose}
          />
        ) : editor.isPreparingInitialPages ? (
          <div className="flex-1 p-6 flex flex-col items-center justify-center text-center space-y-4">
            <div
              className="w-12 h-12 rounded-xl flex items-center justify-center border"
              style={{
                backgroundColor: tokens.accentSoft,
                color: tokens.accent,
                borderColor: tokens.accentBorder,
              }}
            >
              <Loader2 size={22} strokeWidth={1.75} className="animate-spin" />
            </div>
            <div className="space-y-1.5 max-w-sm w-full">
              <p className="text-sm font-semibold">
                {editor.preparingProgress
                  ? lang === 'bn'
                    ? `${editor.preparingProgress.total}টি পেজ প্রস্তুত হচ্ছে (${editor.preparingProgress.done}/${editor.preparingProgress.total})...`
                    : `Preparing ${editor.preparingProgress.total} pages for filtering (${editor.preparingProgress.done}/${editor.preparingProgress.total})...`
                  : t.preparingEditorPages}
              </p>
              {editor.preparingProgress && (
                <div
                  className="h-1.5 w-full rounded-full overflow-hidden border"
                  style={{ backgroundColor: tokens.cardAlt, borderColor: tokens.inkBorder }}
                >
                  <div
                    className="h-full w-full origin-left rounded-full transition-transform duration-150"
                    style={{
                      backgroundColor: tokens.accent,
                      transform: `scaleX(${Math.max(
                        0.05,
                        Math.min(
                          1,
                          editor.preparingProgress.done / Math.max(1, editor.preparingProgress.total)
                        )
                      )})`,
                    }}
                  />
                </div>
              )}
            </div>
          </div>
        ) : editor.pages.length === 0 ? (
          <div className="flex-1 p-6 flex flex-col items-center justify-center text-center space-y-5">
            <div
              className="w-16 h-16 rounded-2xl flex items-center justify-center border"
              style={{
                backgroundColor: tokens.iconBg,
                color: tokens.text,
                borderColor: tokens.inkBorder,
                borderTopColor: tokens.specularBorderTop,
              }}
            >
              <Camera size={28} strokeWidth={1.75} />
            </div>
            <div className="space-y-1.5 max-w-md">
              <h3 className="text-lg font-semibold tracking-[-0.01em] leading-[1.38] py-0.5">
                {lang === 'bn' ? 'প্রথম পেজটা স্ক্যান করো' : 'Ready to scan your pages'}
              </h3>
              <p
                className={`text-sm ${lang === 'bn' ? 'leading-[1.68]' : 'leading-relaxed'}`}
                style={{ color: tokens.muted }}
              >
                {lang === 'bn'
                  ? 'ক্যামেরা দিয়ে তুলো অথবা গ্যালারি থেকে ছবি বেছে নাও—অটো ম্যাজিক প্রো চালু হবে।'
                  : 'Capture with camera or pick photos from your gallery. Magic Pro applies automatically.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => editor.setCameraOpen(true)}
                className="kagoj-bx apple-tactile min-h-[44px] px-5 py-1 rounded-xl text-sm font-semibold leading-[1.38] inline-flex items-center gap-2 cursor-pointer"
                style={{
                  backgroundColor: tokens.accent,
                  color: tokens.accentText,
                  borderColor: tokens.accent,
                  boxShadow: liteMode
                    ? 'none'
                    : `${tokens.ambientShadowSm}, ${tokens.ctaInnerGloss}`,
                }}
              >
                <Camera size={16} strokeWidth={1.75} />
                <span>{lang === 'bn' ? 'লাইভ ক্যামেরা' : 'Live Camera'}</span>
              </button>
              <button
                type="button"
                onClick={() => nativeCameraInputRef.current?.click()}
                className="kagoj-bx apple-tactile min-h-[44px] px-4 py-1 rounded-xl text-sm font-medium leading-[1.38] inline-flex items-center gap-2 cursor-pointer"
                style={{
                  backgroundColor: tokens.card,
                  color: tokens.text,
                  borderColor: tokens.inkBorder,
                  borderTopColor: tokens.specularBorderTop,
                }}
              >
                <Camera size={16} strokeWidth={1.75} style={{ color: tokens.muted }} />
                <span>{lang === 'bn' ? 'ফোন ক্যামেরা' : 'Phone Camera'}</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="kagoj-bx apple-tactile min-h-[44px] px-4 py-1 rounded-xl text-sm font-medium leading-[1.38] inline-flex items-center gap-2 cursor-pointer"
                style={{
                  backgroundColor: tokens.card,
                  color: tokens.text,
                  borderColor: tokens.inkBorder,
                  borderTopColor: tokens.specularBorderTop,
                }}
              >
                <ImagePlus size={16} strokeWidth={1.75} style={{ color: tokens.muted }} />
                <span>{lang === 'bn' ? 'গ্যালারি' : 'Gallery'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col justify-between overflow-hidden">
            {/* Scrollable Canvas + Multi-Page Strip + Contextual Drawer */}
            <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 space-y-3 flex flex-col">
              {editor.errorMsg && (
                <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400 text-center">
                  {editor.errorMsg}
                </p>
              )}

              {editor.applyAllToast && (
                <div
                  role="status"
                  className="kagoj-bx mx-auto rounded-full px-3.5 py-1.5 text-xs font-medium inline-flex items-center gap-1.5"
                  style={{
                    backgroundColor: tokens.accentSoft,
                    color: tokens.accent,
                    borderColor: tokens.accentBorder,
                  }}
                >
                  <Check size={13} strokeWidth={2} />
                  <span>{editor.applyAllToast}</span>
                </div>
              )}

              <EditorCanvas
                tokens={tokens}
                lang={lang}
                activePage={editor.activePage}
                activeRawProxy={editor.activeRawProxy}
                activeIdx={editor.activeIdx}
                pageCount={editor.pages.length}
                cropModeActive={editor.cropModeActive}
                uncroppedPreviewUrl={editor.uncroppedPreviewUrl}
                showCompareOriginal={editor.showCompareOriginal}
                autoEnhancedBanner={editor.autoEnhancedBanner}
                onSetShowCompareOriginal={editor.setShowCompareOriginal}
                onCommitCrop={editor.commitCropAndEnhance}
                onSelectPage={editor.setActiveIdx}
                onDeletePage={editor.deletePage}
              />

              <PageReorderDrawer
                tokens={tokens}
                lang={lang}
                pages={editor.pages}
                activeIdx={editor.activeIdx}
                onSelectPage={editor.setActiveIdx}
                onMovePage={editor.movePage}
                onReorderPages={editor.reorderPages}
                onDeletePage={editor.deletePage}
              />
            </div>

            {/* Docked Mobile Bottom Sheet / Desktop Contextual Drawer above Bottom Toolbar */}
            {activeDrawer !== 'none' && (
              <div
                className={`kagoj-sheet-enter shrink-0 max-h-[44dvh] overflow-y-auto border-t sm:border sm:mx-4 sm:mb-2 rounded-t-3xl sm:rounded-xl p-4 sm:p-3 ${
                  liteMode ? '' : 'backdrop-blur-2xl backdrop-saturate-150'
                }`}
                style={{
                  backgroundColor: tokens.glassBg,
                  borderColor: tokens.inkBorder,
                  borderTopColor: tokens.specularBorderTop,
                  boxShadow: liteMode ? 'none' : tokens.ambientShadowSm,
                }}
              >
                <button
                  type="button"
                  aria-label={t.actionClose}
                  onClick={() => {
                    triggerHaptic(8);
                    editor.setCropModeActive(false);
                    setActiveDrawer('none');
                  }}
                  className="w-12 h-4 mx-auto mb-2 flex items-center justify-center sm:hidden cursor-pointer"
                >
                  <span
                    className="w-10 h-1.5 rounded-full block"
                    style={{ backgroundColor: tokens.inkBorder }}
                  />
                </button>

                {activeDrawer === 'add' && (
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        setActiveDrawer('none');
                        editor.setCameraOpen(true);
                      }}
                      className="kagoj-bx kagoj-bx-press active:scale-[0.96] transition-transform duration-150 min-h-[48px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer flex-1 sm:flex-initial justify-center"
                      style={{
                        backgroundColor: tokens.accent,
                        color: tokens.accentText,
                        borderColor: tokens.accent,
                      }}
                    >
                      <Camera size={15} strokeWidth={1.75} />
                      <span>{lang === 'bn' ? 'লাইভ ক্যামেরা' : 'Live Camera'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        nativeCameraInputRef.current?.click();
                      }}
                      className="kagoj-bx kagoj-bx-press active:scale-[0.96] transition-transform duration-150 min-h-[48px] px-4 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer flex-1 sm:flex-initial justify-center"
                      style={{
                        backgroundColor: tokens.card,
                        color: tokens.text,
                        borderColor: tokens.inkBorder,
                      }}
                    >
                      <Camera size={15} strokeWidth={1.75} style={{ color: tokens.muted }} />
                      <span>{lang === 'bn' ? 'ফোন ক্যামেরা' : 'Phone Camera'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        fileInputRef.current?.click();
                      }}
                      className="kagoj-bx kagoj-bx-press active:scale-[0.96] transition-transform duration-150 min-h-[48px] px-4 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer flex-1 sm:flex-initial justify-center"
                      style={{
                        backgroundColor: tokens.card,
                        color: tokens.text,
                        borderColor: tokens.inkBorder,
                      }}
                    >
                      <ImagePlus size={15} strokeWidth={1.75} style={{ color: tokens.muted }} />
                      <span>{lang === 'bn' ? 'গ্যালারি' : 'Gallery'}</span>
                    </button>
                  </div>
                )}

                {activeDrawer === 'crop' && editor.activePage && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium leading-[1.5]">
                        {lang === 'bn'
                          ? 'কোণা টেনে ক্রপ করো (ক্রপ শেষে ম্যাজিক প্রো চালু হবে)'
                          : 'Drag handles to crop (auto-enhances with Magic Pro)'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic(10);
                          editor.setCropModeActive(false);
                          setActiveDrawer('none');
                        }}
                        className="active:scale-[0.96] transition-transform duration-150 min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                        style={{ backgroundColor: tokens.accent, color: tokens.accentText }}
                      >
                        <Check size={13} strokeWidth={2} />
                        <span>{lang === 'bn' ? 'সম্পন্ন' : 'Done'}</span>
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        ...(editor.activePage.autoCropRect
                          ? [
                              {
                                label: lang === 'bn' ? 'অটো ডিটেক্ট' : 'Auto Detect',
                                crop: editor.activePage.autoCropRect,
                                quad: editor.activePage.autoQuad,
                              },
                            ]
                          : []),
                        { label: 'Full 100%', crop: DEFAULT_CROP, quad: undefined },
                        {
                          label: 'Edge Trim',
                          crop: { x: 0.05, y: 0.05, w: 0.9, h: 0.9 },
                          quad: undefined,
                        },
                        {
                          label: 'ID Card',
                          crop: { x: 0.06, y: 0.14, w: 0.88, h: 0.44 },
                          quad: undefined,
                        },
                      ].map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            triggerHaptic(10);
                            editor.commitCropAndEnhance(preset.crop, preset.quad);
                          }}
                          className="active:scale-[0.96] transition-transform duration-150 min-h-[40px] px-3 rounded-xl text-xs font-medium border cursor-pointer"
                          style={{
                            backgroundColor: tokens.card,
                            color: tokens.text,
                            borderColor: tokens.inkBorder,
                          }}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {activeDrawer === 'filter' && (
                  <FilterToolbar
                    tokens={tokens}
                    liteMode={liteMode}
                    lang={lang}
                    activePage={editor.activePage}
                    pageCount={editor.pages.length}
                    filterThumbs={editor.filterThumbs}
                    applyingAll={editor.applyingAll}
                    fineTuneOpen={fineTuneOpen}
                    quality={editor.quality}
                    onToggleFineTune={() => setFineTuneOpen((v) => !v)}
                    onChangeQuality={editor.setQuality}
                    onUpdateActivePage={editor.updateActivePage}
                    onApplyStyleToAll={editor.applyActiveStyleToAllPages}
                  />
                )}
              </div>
            )}

            {/* Bottom Clean 4-Tab Toolbar: Add Page | Crop | Filter | Rotate */}
            <footer
              className={`shrink-0 border-t px-3 sm:px-4 pt-2.5 relative ${
                liteMode ? '' : 'backdrop-blur-2xl backdrop-saturate-150'
              }`}
              style={{
                backgroundColor: tokens.glassBg,
                borderColor: tokens.inkBorder,
                paddingBottom: 'max(0.625rem, env(safe-area-inset-bottom, 0px))',
              }}
            >
              {showMultiPageTip && (
                <div
                  role="status"
                  className="kagoj-bx mb-2.5 rounded-xl px-3.5 py-2 flex items-center justify-between gap-2 text-xs font-medium leading-[1.45]"
                  style={{
                    backgroundColor: tokens.card,
                    color: tokens.text,
                    borderColor: tokens.inkBorder,
                    borderTopColor: tokens.specularBorderTop,
                  }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: tokens.accent }}
                    />
                    <span>{t.tipEditorMultiPage}</span>
                  </div>
                  {onDismissMultiPageTip && (
                    <button
                      type="button"
                      onClick={onDismissMultiPageTip}
                      className="apple-tactile h-7 px-2.5 py-0.5 rounded-lg text-[11px] font-medium leading-[1.38] inline-flex items-center gap-1 cursor-pointer shrink-0"
                      style={{ backgroundColor: tokens.iconBg, color: tokens.muted }}
                    >
                      <X size={11} strokeWidth={1.75} />
                      <span>{t.actionClose}</span>
                    </button>
                  )}
                </div>
              )}

              <div className="grid grid-cols-4 gap-2 max-w-2xl mx-auto">
                <button
                  type="button"
                  onClick={() => {
                    onDismissMultiPageTip?.();
                    toggleDrawer('add');
                  }}
                  className="apple-tactile active:scale-[0.96] transition-transform duration-150 min-h-[48px] py-1 rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] sm:text-xs font-medium leading-[1.38] cursor-pointer"
                  style={{
                    backgroundColor: activeDrawer === 'add' ? tokens.accentSoft : tokens.card,
                    color: activeDrawer === 'add' ? tokens.accent : tokens.text,
                    border: `1px solid ${
                      activeDrawer === 'add' ? tokens.accentBorder : tokens.inkBorder
                    }`,
                    borderTopColor:
                      activeDrawer === 'add' ? tokens.accentBorder : tokens.specularBorderTop,
                  }}
                >
                  <FilePlus2 size={16} strokeWidth={1.75} />
                  <span className="whitespace-nowrap leading-[1.38]">{t.actionAddPage}</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleDrawer('crop')}
                  className="apple-tactile active:scale-[0.96] transition-transform duration-150 min-h-[48px] py-1 rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] sm:text-xs font-medium leading-[1.38] cursor-pointer"
                  style={{
                    backgroundColor: activeDrawer === 'crop' ? tokens.accentSoft : tokens.card,
                    color: activeDrawer === 'crop' ? tokens.accent : tokens.text,
                    border: `1px solid ${
                      activeDrawer === 'crop' ? tokens.accentBorder : tokens.inkBorder
                    }`,
                    borderTopColor:
                      activeDrawer === 'crop' ? tokens.accentBorder : tokens.specularBorderTop,
                  }}
                >
                  <Crop size={16} strokeWidth={1.75} />
                  <span className="whitespace-nowrap leading-[1.38]">{t.actionCrop}</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleDrawer('filter')}
                  className="apple-tactile active:scale-[0.96] transition-transform duration-150 min-h-[48px] py-1 rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] sm:text-xs font-medium leading-[1.38] cursor-pointer"
                  style={{
                    backgroundColor: activeDrawer === 'filter' ? tokens.accentSoft : tokens.card,
                    color: activeDrawer === 'filter' ? tokens.accent : tokens.text,
                    border: `1px solid ${
                      activeDrawer === 'filter' ? tokens.accentBorder : tokens.inkBorder
                    }`,
                    borderTopColor:
                      activeDrawer === 'filter' ? tokens.accentBorder : tokens.specularBorderTop,
                  }}
                >
                  <Sparkles size={16} strokeWidth={1.75} />
                  <span className="whitespace-nowrap leading-[1.38]">{t.actionFilter}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    if (editor.activePage) {
                      editor.updateActivePage({
                        rotation: (editor.activePage.rotation + 90) % 360,
                      });
                    }
                  }}
                  className="apple-tactile active:scale-[0.96] transition-transform duration-150 min-h-[48px] py-1 rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] sm:text-xs font-medium leading-[1.38] cursor-pointer"
                  style={{
                    backgroundColor: tokens.card,
                    color: tokens.text,
                    border: `1px solid ${tokens.inkBorder}`,
                    borderTopColor: tokens.specularBorderTop,
                  }}
                >
                  <RotateCw size={16} strokeWidth={1.75} />
                  <span className="whitespace-nowrap leading-[1.38]">{t.actionRotate}</span>
                </button>
              </div>
            </footer>
          </div>
        )}
      </div>

      {ocrOpen && editor.pages.length > 0 && (
        <Suspense fallback={null}>
          <OcrTextModal
            tokens={tokens}
            liteMode={liteMode}
            lang={lang}
            title={editor.docTitle}
            imageDataUrls={editor.pages.map((p) => p.processedDataUrl)}
            onClose={() => setOcrOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
};
