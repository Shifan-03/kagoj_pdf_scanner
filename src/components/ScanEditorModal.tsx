import React, { useRef, useState } from 'react';
import {
  Camera,
  Check,
  Crop,
  FilePlus2,
  ImagePlus,
  Pencil,
  RotateCw,
  ScanText,
  Sparkles,
  X,
} from 'lucide-react';
import type { FilterMode, Lang, QualityPreset } from '../types/kagoj';
import { COPY, formatBytes, type ThemeTokens } from '../utils/themeTokens';
import { OcrTextModal } from './OcrTextModal';
import { CameraScannerView } from './editor/CameraScannerView';
import { EditorCanvas } from './editor/EditorCanvas';
import { FilterToolbar } from './editor/FilterToolbar';
import { PageReorderDrawer } from './editor/PageReorderDrawer';
import { DEFAULT_CROP, useScanEditorState } from './editor/useScanEditorState';

interface ScanEditorModalProps {
  tokens: ThemeTokens;
  liteMode: boolean;
  lang: Lang;
  defaultQuality: QualityPreset;
  initialImages?: string[];
  initialTitle?: string;
  initialFilter?: FilterMode;
  autoStartCamera?: boolean;
  showMultiPageTip?: boolean;
  onDismissMultiPageTip?: () => void;
  onClose: () => void;
  onSavePdf: (payload: {
    title: string;
    pdfBytes: Uint8Array;
    thumbnails: string[];
    accentColor: string;
  }) => void;
}

type EditorDrawer = 'none' | 'add' | 'crop' | 'filter';

export const ScanEditorModal: React.FC<ScanEditorModalProps> = ({
  tokens,
  liteMode,
  lang,
  defaultQuality,
  initialImages,
  initialTitle,
  initialFilter = 'magic',
  autoStartCamera = false,
  showMultiPageTip = false,
  onDismissMultiPageTip,
  onClose,
  onSavePdf,
}) => {
  const t = COPY[lang];
  const fileInputRef = useRef<HTMLInputElement>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement>(null);

  const [editingTitle, setEditingTitle] = useState(false);
  const [activeDrawer, setActiveDrawer] = useState<EditorDrawer>('none');
  const [fineTuneOpen, setFineTuneOpen] = useState(false);
  const [ocrOpen, setOcrOpen] = useState(false);

  const editor = useScanEditorState({
    tokens,
    lang,
    defaultQuality,
    initialImages,
    initialTitle,
    initialFilter,
    autoStartCamera,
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
      className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm"
    >
      <div
        className="kagoj-bx w-full max-w-4xl sm:rounded-[26px] overflow-hidden flex flex-col h-[100dvh] sm:h-[92dvh]"
        style={{
          backgroundColor: tokens.canvas,
          color: tokens.text,
          borderColor: tokens.inkBorder,
          boxShadow: liteMode ? 'none' : `6px 6px 0 ${tokens.lime}`,
        }}
      >
        {/* Sticky Top Bar: Close | Auto-Suggested Name + Inline Pencil | Save PDF */}
        <header
          className="sticky top-0 z-20 px-3 sm:px-5 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
          style={{ backgroundColor: tokens.card, borderColor: tokens.inkBorder }}
        >
          <button
            type="button"
            onClick={onClose}
            className="kagoj-bx h-10 px-3 rounded-full inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer shrink-0 whitespace-nowrap"
            style={{
              backgroundColor: tokens.cardAlt,
              color: tokens.text,
              borderColor: tokens.inkBorder,
            }}
          >
            <X size={15} strokeWidth={2.5} />
            <span>{t.actionClose}</span>
          </button>

          {/* Center: Prominent Auto-Suggested Title with 1-tap Pencil Rename */}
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
                  className="h-9 px-2.5 rounded-xl border-2 text-xs sm:text-sm font-bold flex-1 min-w-0 bg-transparent text-center"
                  style={{ borderColor: tokens.inkBorder, color: tokens.text }}
                />
                <button
                  type="submit"
                  className="h-9 px-2.5 rounded-full text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  style={{ backgroundColor: tokens.lime, color: '#111111' }}
                >
                  <Check size={13} strokeWidth={2.8} />
                  <span>{t.actionDownload}</span>
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setEditingTitle(true)}
                className="inline-flex items-center gap-1.5 max-w-full px-2.5 py-1 rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer group"
                title={t.actionRename}
              >
                <span className="text-xs sm:text-base font-bold truncate max-w-[165px] sm:max-w-[280px]">
                  {editor.docTitle}
                </span>
                <Pencil size={13} className="shrink-0 opacity-75 group-hover:opacity-100" />
              </button>
            )}
            <span
              className="text-[10px] sm:text-[11px] font-medium tabular-nums truncate"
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
                onClick={() => setOcrOpen(true)}
                className="kagoj-bx kagoj-bx-press h-10 px-3 rounded-full inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: tokens.sky,
                  color: '#111111',
                  borderColor: tokens.inkBorder,
                }}
              >
                <ScanText size={14} strokeWidth={2.4} />
                <span className="hidden sm:inline">{t.actionExtractText}</span>
                <span className="sm:hidden">OCR</span>
              </button>
            )}

            <button
              type="button"
              disabled={editor.savingProgress !== null || editor.pages.length === 0}
              onClick={editor.handleSavePdf}
              className="kagoj-bx kagoj-bx-press h-10 px-3.5 sm:px-4 rounded-full inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold cursor-pointer shrink-0 whitespace-nowrap disabled:opacity-45"
              style={{
                backgroundColor: tokens.lime,
                color: '#111111',
                borderColor: tokens.inkBorder,
                boxShadow: liteMode ? 'none' : `2px 2px 0 ${tokens.shadowColor}`,
              }}
            >
              <Check size={15} strokeWidth={2.8} />
              <span>
                {editor.savingProgress
                  ? `${progressPct}%`
                  : t.actionSavePdf}
              </span>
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

        {/* Main Studio Body */}
        {editor.cameraOpen ? (
          <CameraScannerView
            tokens={tokens}
            lang={lang}
            pages={editor.pages}
            onCaptureDataUrl={(url) => editor.addDataUrlPage(url)}
            onCaptureSample={() => editor.captureSamplePage(true)}
            onOpenPhoneCamera={() => nativeCameraInputRef.current?.click()}
            onOpenGallery={() => fileInputRef.current?.click()}
            onFinishToEditor={() => editor.setCameraOpen(false)}
            onCancel={onClose}
          />
        ) : editor.pages.length === 0 ? (
          <div className="flex-1 p-6 flex flex-col items-center justify-center text-center space-y-5">
            <div
              className="w-20 h-20 rounded-full flex items-center justify-center border-2 border-[#111111]"
              style={{ backgroundColor: tokens.lime, color: '#111111' }}
            >
              <Camera size={34} strokeWidth={2.4} />
            </div>
            <div className="space-y-1.5 max-w-md">
              <h3 className="text-xl font-bold">
                {lang === 'bn' ? 'প্রথম পেজটা স্ক্যান করো' : 'Ready to scan your pages'}
              </h3>
              <p className="text-sm" style={{ color: tokens.muted }}>
                {lang === 'bn'
                  ? 'ক্যামেরা দিয়ে তুলো অথবা গ্যালারি থেকে ছবি বেছে নাও—অটো ম্যাজিক প্রো চালু হবে।'
                  : 'Capture with camera or pick photos from your gallery. Magic Pro applies automatically.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => editor.setCameraOpen(true)}
                className="kagoj-bx kagoj-bx-press h-12 px-5 rounded-full text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                style={{
                  backgroundColor: tokens.lime,
                  color: '#111111',
                  borderColor: tokens.inkBorder,
                }}
              >
                <Camera size={17} />
                <span>{lang === 'bn' ? 'লাইভ ক্যামেরা' : 'Live Camera'}</span>
              </button>
              <button
                type="button"
                onClick={() => nativeCameraInputRef.current?.click()}
                className="kagoj-bx kagoj-bx-press h-12 px-5 rounded-full text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                style={{
                  backgroundColor: tokens.pink,
                  color: '#111111',
                  borderColor: tokens.inkBorder,
                }}
              >
                <Camera size={17} />
                <span>{lang === 'bn' ? 'ফোন ক্যামেরা' : 'Phone Camera'}</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="kagoj-bx kagoj-bx-press h-12 px-5 rounded-full text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                style={{
                  backgroundColor: tokens.sun,
                  color: '#111111',
                  borderColor: tokens.inkBorder,
                }}
              >
                <ImagePlus size={17} />
                <span>{lang === 'bn' ? 'গ্যালারি' : 'Gallery'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col justify-between overflow-hidden">
            {/* Scrollable Canvas + Multi-Page Strip + Optional Contextual Panel */}
            <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 space-y-3 flex flex-col">
              {editor.errorMsg && (
                <p role="alert" className="text-xs font-bold text-rose-500 text-center">
                  {editor.errorMsg}
                </p>
              )}

              {editor.applyAllToast && (
                <div
                  role="status"
                  className="kagoj-bx mx-auto rounded-full px-3.5 py-1.5 text-xs font-bold inline-flex items-center gap-1.5"
                  style={{
                    backgroundColor: tokens.lime,
                    color: '#111111',
                    borderColor: tokens.inkBorder,
                  }}
                >
                  <Check size={13} strokeWidth={2.8} />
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

              {/* Contextual Quick Drawer above Bottom Toolbar */}
              {activeDrawer === 'add' && (
                <div
                  className="rounded-2xl p-2.5 sm:p-3 border flex flex-wrap items-center justify-center gap-2"
                  style={{ backgroundColor: tokens.card, borderColor: tokens.inkBorder }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveDrawer('none');
                      editor.setCameraOpen(true);
                    }}
                    className="kagoj-bx kagoj-bx-press h-10 px-4 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    style={{
                      backgroundColor: tokens.lime,
                      color: '#111111',
                      borderColor: tokens.inkBorder,
                    }}
                  >
                    <Camera size={14} />
                    <span>{lang === 'bn' ? 'লাইভ ক্যামেরা' : 'Live Camera'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => nativeCameraInputRef.current?.click()}
                    className="kagoj-bx kagoj-bx-press h-10 px-4 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    style={{
                      backgroundColor: tokens.pink,
                      color: '#111111',
                      borderColor: tokens.inkBorder,
                    }}
                  >
                    <Camera size={14} />
                    <span>{lang === 'bn' ? 'ফোন ক্যামেরা' : 'Phone Camera'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="kagoj-bx kagoj-bx-press h-10 px-4 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    style={{
                      backgroundColor: tokens.sun,
                      color: '#111111',
                      borderColor: tokens.inkBorder,
                    }}
                  >
                    <ImagePlus size={14} />
                    <span>{lang === 'bn' ? 'গ্যালারি' : 'Gallery'}</span>
                  </button>
                </div>
              )}

              {activeDrawer === 'crop' && editor.activePage && (
                <div
                  className="rounded-2xl p-2.5 sm:p-3 border space-y-2"
                  style={{ backgroundColor: tokens.card, borderColor: tokens.inkBorder }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">
                      {lang === 'bn'
                        ? 'কোণা টেনে ক্রপ করো (ক্রপ শেষে ম্যাজিক প্রো চালু হবে)'
                        : 'Drag handles to crop (auto-enhances with Magic Pro)'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        editor.setCropModeActive(false);
                        setActiveDrawer('none');
                      }}
                      className="h-8 px-3 rounded-full text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                      style={{ backgroundColor: tokens.lime, color: '#111111' }}
                    >
                      <Check size={13} strokeWidth={2.8} />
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
                        onClick={() => editor.commitCropAndEnhance(preset.crop, preset.quad)}
                        className="h-8 px-3 rounded-full text-xs font-bold border border-black/25 cursor-pointer"
                        style={{ backgroundColor: tokens.cardAlt, color: tokens.text }}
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

            {/* Bottom Ultra-Clean 4-Tab Toolbar: Add Page | Crop | Filter | Rotate */}
            <footer
              className="shrink-0 border-t px-2.5 sm:px-4 py-2 relative"
              style={{ backgroundColor: tokens.card, borderColor: tokens.inkBorder }}
            >
              {/* First-time inline tooltip pointing to Add Page */}
              {showMultiPageTip && (
                <div
                  role="status"
                  className="kagoj-bx mb-2 rounded-2xl px-3 py-2 flex items-center justify-between gap-2 text-xs font-bold"
                  style={{
                    backgroundColor: '#111111',
                    color: tokens.lime,
                    borderColor: tokens.lime,
                  }}
                >
                  <span>{t.tipEditorMultiPage}</span>
                  {onDismissMultiPageTip && (
                    <button
                      type="button"
                      onClick={onDismissMultiPageTip}
                      className="h-7 px-2.5 rounded-full bg-white/15 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <X size={11} />
                      <span>{t.actionClose}</span>
                    </button>
                  )}
                </div>
              )}

              <div className="grid grid-cols-4 gap-1.5 max-w-2xl mx-auto">
                <button
                  type="button"
                  onClick={() => {
                    onDismissMultiPageTip?.();
                    toggleDrawer('add');
                  }}
                  className="min-h-[48px] rounded-2xl flex flex-col items-center justify-center gap-1 text-[11px] sm:text-xs font-bold cursor-pointer transition-colors"
                  style={{
                    backgroundColor: activeDrawer === 'add' ? tokens.lime : tokens.cardAlt,
                    color: activeDrawer === 'add' ? '#111111' : tokens.text,
                    border: `1.5px solid ${tokens.inkBorder}`,
                  }}
                >
                  <FilePlus2 size={17} strokeWidth={2.3} />
                  <span className="whitespace-nowrap">{t.actionAddPage}</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleDrawer('crop')}
                  className="min-h-[48px] rounded-2xl flex flex-col items-center justify-center gap-1 text-[11px] sm:text-xs font-bold cursor-pointer transition-colors"
                  style={{
                    backgroundColor: activeDrawer === 'crop' ? tokens.lime : tokens.cardAlt,
                    color: activeDrawer === 'crop' ? '#111111' : tokens.text,
                    border: `1.5px solid ${tokens.inkBorder}`,
                  }}
                >
                  <Crop size={17} strokeWidth={2.3} />
                  <span className="whitespace-nowrap">{t.actionCrop}</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleDrawer('filter')}
                  className="min-h-[48px] rounded-2xl flex flex-col items-center justify-center gap-1 text-[11px] sm:text-xs font-bold cursor-pointer transition-colors"
                  style={{
                    backgroundColor: activeDrawer === 'filter' ? tokens.lime : tokens.cardAlt,
                    color: activeDrawer === 'filter' ? '#111111' : tokens.text,
                    border: `1.5px solid ${tokens.inkBorder}`,
                  }}
                >
                  <Sparkles size={17} strokeWidth={2.3} />
                  <span className="whitespace-nowrap">{t.actionFilter}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (editor.activePage) {
                      editor.updateActivePage({
                        rotation: (editor.activePage.rotation + 90) % 360,
                      });
                    }
                  }}
                  className="min-h-[48px] rounded-2xl flex flex-col items-center justify-center gap-1 text-[11px] sm:text-xs font-bold cursor-pointer transition-colors"
                  style={{
                    backgroundColor: tokens.cardAlt,
                    color: tokens.text,
                    border: `1.5px solid ${tokens.inkBorder}`,
                  }}
                >
                  <RotateCw size={17} strokeWidth={2.3} />
                  <span className="whitespace-nowrap">{t.actionRotate}</span>
                </button>
              </div>
            </footer>
          </div>
        )}
      </div>

      {ocrOpen && editor.pages.length > 0 && (
        <OcrTextModal
          tokens={tokens}
          liteMode={liteMode}
          lang={lang}
          title={editor.docTitle}
          imageDataUrls={editor.pages.map((p) => p.processedDataUrl)}
          onClose={() => setOcrOpen(false)}
        />
      )}
    </div>
  );
};
