import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Edit3,
  FilePlus2,
  FileText,
  ImagePlus,
  Layers,
  Lock,
  Minimize2,
  MoreVertical,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import type { DocRecord, Lang, ToolType } from '../types/kagoj';
import {
  COPY,
  formatBytes,
  formatPages,
  formatRelativeTime,
  type ThemeTokens,
} from '../utils/themeTokens';

interface HomeViewProps {
  tokens: ThemeTokens;
  liteMode: boolean;
  lang: Lang;
  docs: DocRecord[];
  showMultiPageTip: boolean;
  onDismissMultiPageTip: () => void;
  onOpenCameraScan: () => void;
  onImportFiles: (files: FileList) => void;
  onOpenTool: (tool: ToolType, preselectedDocId?: string) => void;
  onSeeAllFiles: () => void;
  onOpenDoc: (doc: DocRecord) => void;
  onShareDoc: (doc: DocRecord) => void;
  onRenameDoc: (id: string, newTitle: string) => void;
  onAddPageToDoc: (doc: DocRecord) => void;
  onDeleteDoc: (doc: DocRecord) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  tokens,
  liteMode,
  lang,
  docs,
  showMultiPageTip,
  onDismissMultiPageTip,
  onOpenCameraScan,
  onImportFiles,
  onOpenTool,
  onSeeAllFiles,
  onOpenDoc,
  onShareDoc,
  onRenameDoc,
  onAddPageToDoc,
  onDeleteDoc,
}) => {
  const t = COPY[lang];
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const recentDocs = docs.slice(0, 6);

  useEffect(() => {
    if (!openMenuId) return;
    const close = () => setOpenMenuId(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [openMenuId]);

  const commitRename = (id: string) => {
    const clean = renameDraft.trim();
    if (clean) {
      onRenameDoc(id, clean.toLowerCase().endsWith('.pdf') ? clean : `${clean}.pdf`);
    }
    setRenamingId(null);
  };

  const quickActions: Array<{
    id: string;
    title: string;
    sub: string;
    accent: string;
    Icon: React.ElementType;
    onClick: () => void;
  }> = [
    {
      id: 'scan',
      title: t.qaScanNotes,
      sub: t.qaScanNotesSub,
      accent: tokens.lime,
      Icon: Camera,
      onClick: () => {
        onDismissMultiPageTip();
        onOpenCameraScan();
      },
    },
    {
      id: 'import',
      title: t.qaImportPdf,
      sub: t.qaImportPdfSub,
      accent: tokens.sun,
      Icon: ImagePlus,
      onClick: () => {
        onDismissMultiPageTip();
        fileInputRef.current?.click();
      },
    },
    {
      id: 'merge',
      title: t.qaMergePdfs,
      sub: t.qaMergePdfsSub,
      accent: tokens.sky,
      Icon: Layers,
      onClick: () => onOpenTool('merge'),
    },
    {
      id: 'compress',
      title: t.qaCompress,
      sub: t.qaCompressSub,
      accent: tokens.violet,
      Icon: Minimize2,
      onClick: () => onOpenTool('compress'),
    },
  ];

  return (
    <div className="space-y-7">
      {/* Focused Hero */}
      <section className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div className="space-y-2 max-w-2xl">
          <span
            className="kagoj-bx inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold tracking-wide"
            style={{
              backgroundColor: tokens.pink,
              color: '#111111',
              borderColor: tokens.inkBorder,
            }}
          >
            {t.noAdsTag}
          </span>
          <h1
            className="text-[32px] sm:text-[40px] font-bold leading-[1.06] tracking-[-0.03em] text-balance"
            style={{ color: tokens.text }}
          >
            {t.heroTitleBefore}{' '}
            <mark
              className="inline-block px-2 py-0.5 rounded-xl"
              style={{
                backgroundColor: tokens.lime,
                color: '#111111',
              }}
            >
              {t.heroTitleHighlight}
            </mark>{' '}
            {t.heroTitleAfter}
          </h1>
          <p className="text-sm sm:text-base leading-relaxed" style={{ color: tokens.muted }}>
            {t.heroSub}
          </p>
        </div>

        {/* Desktop Primary Action Pair (Mobile has thumb-zone floating dock) */}
        <div className="hidden md:flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              onDismissMultiPageTip();
              onOpenCameraScan();
            }}
            className="kagoj-bx kagoj-bx-press min-h-[48px] px-5 rounded-full inline-flex items-center gap-2 text-sm font-bold cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: tokens.lime,
              color: '#111111',
              borderColor: tokens.inkBorder,
              boxShadow: liteMode ? 'none' : `3px 3px 0 ${tokens.shadowColor}`,
            }}
          >
            <Camera size={18} strokeWidth={2.5} />
            <span>{t.scanNow}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onDismissMultiPageTip();
              fileInputRef.current?.click();
            }}
            className="kagoj-bx kagoj-bx-press min-h-[48px] px-4 rounded-full inline-flex items-center gap-2 text-sm font-bold cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: tokens.card,
              color: tokens.text,
              borderColor: tokens.inkBorder,
              boxShadow: liteMode ? 'none' : `3px 3px 0 ${tokens.shadowColor}`,
            }}
          >
            <ImagePlus size={17} strokeWidth={2.3} />
            <span>{t.galleryPdfCta}</span>
          </button>
        </div>
      </section>

      {/* First-Time Inline Tooltip Guide (Desktop & Tablet; mobile shows above Scan Now dock) */}
      {showMultiPageTip && (
        <div
          role="status"
          className="hidden md:flex kagoj-bx rounded-2xl px-4 py-3 items-center justify-between gap-3"
          style={{
            backgroundColor: '#111111',
            color: tokens.lime,
            borderColor: tokens.inkBorder,
            boxShadow: liteMode ? 'none' : `3px 3px 0 ${tokens.pink}`,
          }}
        >
          <p className="text-sm font-bold">{t.tipHomeMultiPage}</p>
          <button
            type="button"
            onClick={onDismissMultiPageTip}
            className="h-8 px-3 rounded-full bg-white/15 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <X size={13} />
            <span>{t.actionClose}</span>
          </button>
        </div>
      )}

      {/* 4 Clear Quick Action Cards */}
      <section className="space-y-3" aria-labelledby="quick-actions-heading">
        <h2
          id="quick-actions-heading"
          className="text-lg sm:text-xl font-bold tracking-tight"
          style={{ color: tokens.text }}
        >
          {t.quickActionsHeading}
        </h2>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {quickActions.map(({ id, title, sub, accent, Icon, onClick }) => (
            <button
              key={id}
              type="button"
              onClick={onClick}
              className="kagoj-bx kagoj-bx-press min-h-[82px] rounded-[22px] p-3.5 flex items-center gap-3 text-left cursor-pointer"
              style={{
                backgroundColor: tokens.card,
                color: tokens.text,
                borderColor: tokens.inkBorder,
                boxShadow: liteMode ? 'none' : `4px 4px 0 ${tokens.shadowColor}`,
              }}
            >
              <span
                className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border-2"
                style={{
                  backgroundColor: accent,
                  color: '#111111',
                  borderColor: '#111111',
                }}
              >
                <Icon size={20} strokeWidth={2.4} />
              </span>
              <span className="min-w-0">
                <span className="block text-[15px] sm:text-base font-bold leading-tight truncate">
                  {title}
                </span>
                <span
                  className="block text-xs font-medium mt-0.5 truncate"
                  style={{ color: tokens.muted }}
                >
                  {sub}
                </span>
              </span>
            </button>
          ))}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,application/pdf"
          multiple
          aria-label={t.qaImportPdf}
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onImportFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />
      </section>

      {/* Recent Scans List with 1-Tap Share + 3-Dot Quick Menu */}
      <section className="space-y-3" aria-labelledby="recent-scans-heading">
        <div className="flex items-baseline justify-between">
          <h2
            id="recent-scans-heading"
            className="text-lg sm:text-xl font-bold tracking-tight"
            style={{ color: tokens.text }}
          >
            {t.recentDocsHeading}
          </h2>
          {docs.length > 0 && (
            <button
              type="button"
              onClick={onSeeAllFiles}
              className="min-h-[40px] px-2 text-sm font-bold cursor-pointer hover:opacity-75 whitespace-nowrap"
              style={{ color: tokens.muted }}
            >
              {t.viewAllFiles}
            </button>
          )}
        </div>

        {recentDocs.length === 0 ? (
          <div
            className="kagoj-bx rounded-[24px] p-6 sm:p-8 text-center space-y-3"
            style={{
              backgroundColor: tokens.card,
              borderColor: tokens.inkBorder,
              boxShadow: liteMode ? 'none' : `4px 4px 0 ${tokens.shadowColor}`,
            }}
          >
            <div
              className="w-12 h-12 mx-auto rounded-full flex items-center justify-center border-2"
              style={{ backgroundColor: tokens.lime, color: '#111111', borderColor: '#111111' }}
            >
              <Camera size={22} strokeWidth={2.4} />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <h3 className="text-base font-bold" style={{ color: tokens.text }}>
                {t.emptyGuideTitle}
              </h3>
              <p className="text-xs sm:text-sm font-medium" style={{ color: tokens.muted }}>
                {t.emptyGuideSteps}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenCameraScan}
              className="kagoj-bx kagoj-bx-press min-h-[44px] px-5 rounded-full inline-flex items-center gap-2 text-sm font-bold cursor-pointer"
              style={{
                backgroundColor: tokens.lime,
                color: '#111111',
                borderColor: tokens.inkBorder,
              }}
            >
              <Camera size={16} strokeWidth={2.4} />
              <span>{t.scanNow}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {recentDocs.map((doc) => {
              const menuOpen = openMenuId === doc.id;
              const isRenaming = renamingId === doc.id;

              return (
                <div
                  key={doc.id}
                  className="kagoj-bx relative rounded-[20px] p-3 flex items-center gap-3"
                  style={{
                    backgroundColor: tokens.card,
                    borderColor: tokens.inkBorder,
                    boxShadow: liteMode ? 'none' : `3px 3px 0 ${tokens.shadowColor}`,
                  }}
                >
                  {/* Document Thumbnail */}
                  <button
                    type="button"
                    onClick={() => onOpenDoc(doc)}
                    aria-label={`${t.actionOpen} ${doc.title}`}
                    className="w-12 h-16 shrink-0 rounded-xl overflow-hidden border-2 border-[#111111] relative cursor-pointer"
                    style={{ backgroundColor: doc.accentColor }}
                  >
                    {doc.pageThumbnails[0] ? (
                      <img
                        src={doc.pageThumbnails[0]}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <FileText size={20} color="#111111" />
                      </div>
                    )}
                    {doc.isLocked && (
                      <span className="absolute bottom-1 right-1 w-5 h-5 rounded-full bg-[#FF5FA2] text-[#111111] border border-[#111111] flex items-center justify-center">
                        <Lock size={10} />
                      </span>
                    )}
                  </button>

                  {/* Title + Clean Unboxed Metadata */}
                  <div className="flex-1 min-w-0">
                    {isRenaming ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          commitRename(doc.id);
                        }}
                        className="flex items-center gap-1.5"
                      >
                        <input
                          type="text"
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          autoFocus
                          className="h-9 px-2.5 rounded-lg border-2 text-sm font-bold flex-1 min-w-0 bg-transparent"
                          style={{ borderColor: tokens.inkBorder, color: tokens.text }}
                        />
                        <button
                          type="submit"
                          className="h-9 px-3 rounded-full text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                          style={{ backgroundColor: tokens.lime, color: '#111111' }}
                        >
                          <Check size={13} strokeWidth={2.8} />
                          <span>{t.actionDownload}</span>
                        </button>
                      </form>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onOpenDoc(doc)}
                          className="text-left block w-full cursor-pointer group"
                        >
                          <p className="text-sm sm:text-base font-bold truncate group-hover:underline">
                            {doc.title.replace(/\.pdf$/i, '')}
                          </p>
                        </button>
                        <p className="text-xs mt-0.5 tabular-nums truncate" style={{ color: tokens.muted }}>
                          {formatPages(doc.pageCount, lang)} · {formatBytes(doc.sizeBytes, lang)} ·{' '}
                          {formatRelativeTime(doc.updatedAt, lang)}
                        </p>
                      </>
                    )}
                  </div>

                  {/* 1-Tap Share + 3-Dot Quick Menu */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onShareDoc(doc)}
                      className="kagoj-bx kagoj-bx-press min-h-[42px] px-3 rounded-full inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer whitespace-nowrap"
                      style={{
                        backgroundColor: tokens.lime,
                        color: '#111111',
                        borderColor: tokens.inkBorder,
                      }}
                    >
                      <Share2 size={14} strokeWidth={2.4} />
                      <span>{t.actionShare}</span>
                    </button>

                    <div className="relative">
                      <button
                        type="button"
                        aria-haspopup="menu"
                        aria-expanded={menuOpen}
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenuId((curr) => (curr === doc.id ? null : doc.id));
                        }}
                        className="kagoj-bx min-h-[42px] px-2.5 rounded-full inline-flex items-center gap-1 text-xs font-bold cursor-pointer whitespace-nowrap"
                        style={{
                          backgroundColor: tokens.cardAlt,
                          color: tokens.text,
                          borderColor: tokens.inkBorder,
                        }}
                      >
                        <MoreVertical size={15} />
                        <span>{t.actionMore}</span>
                      </button>

                      {menuOpen && (
                        <div
                          role="menu"
                          onClick={(e) => e.stopPropagation()}
                          className="kagoj-bx absolute right-0 top-full mt-1.5 z-40 w-44 rounded-2xl p-1.5 space-y-1"
                          style={{
                            backgroundColor: tokens.card,
                            color: tokens.text,
                            borderColor: tokens.inkBorder,
                            boxShadow: liteMode ? 'none' : `4px 4px 0 ${tokens.shadowColor}`,
                          }}
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuId(null);
                              setRenamingId(doc.id);
                              setRenameDraft(doc.title.replace(/\.pdf$/i, ''));
                            }}
                            className="w-full min-h-[40px] px-3 rounded-xl text-xs font-bold flex items-center gap-2.5 cursor-pointer hover:bg-black/5 dark:hover:bg-white/10 text-left"
                          >
                            <Edit3 size={14} />
                            <span>{t.actionRename}</span>
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuId(null);
                              onOpenTool('compress', doc.id);
                            }}
                            className="w-full min-h-[40px] px-3 rounded-xl text-xs font-bold flex items-center gap-2.5 cursor-pointer hover:bg-black/5 dark:hover:bg-white/10 text-left"
                          >
                            <Minimize2 size={14} />
                            <span>{t.actionCompress}</span>
                          </button>

                          {!doc.isLocked && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMenuId(null);
                                onAddPageToDoc(doc);
                              }}
                              className="w-full min-h-[40px] px-3 rounded-xl text-xs font-bold flex items-center gap-2.5 cursor-pointer hover:bg-black/5 dark:hover:bg-white/10 text-left"
                            >
                              <FilePlus2 size={14} />
                              <span>{t.actionAddPage}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuId(null);
                              onDeleteDoc(doc);
                            }}
                            className="w-full min-h-[40px] px-3 rounded-xl text-xs font-bold flex items-center gap-2.5 cursor-pointer text-rose-500 hover:bg-rose-500/10 text-left"
                          >
                            <Trash2 size={14} />
                            <span>{t.actionDelete}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
