import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  Check,
  Download,
  Edit3,
  Eye,
  FileText,
  FolderOpen,
  Grid,
  ImagePlus,
  List,
  Loader2,
  Lock,
  MoreVertical,
  Search,
  Share2,
  Sliders,
  Trash2,
} from 'lucide-react';
import type { DocRecord, Lang, SortMode } from '../types/kagoj';
import { triggerHaptic } from '../utils/haptics';
import { GlassSpotlightCard } from './GlassSpotlightCard';
import {
  COPY,
  formatBytes,
  formatPages,
  formatRelativeTime,
  type ThemeTokens,
} from '../utils/themeTokens';

interface FilesViewProps {
  tokens: ThemeTokens;
  liteMode: boolean;
  lang: Lang;
  docs: DocRecord[];
  onOpenDoc: (doc: DocRecord) => void;
  onFilterDoc?: (doc: DocRecord) => void;
  onRenameDoc: (id: string, newTitle: string) => void;
  onDeleteDoc: (doc: DocRecord) => void;
  onDownloadDoc: (doc: DocRecord) => void;
  onShareDoc: (doc: DocRecord) => void;
  onOpenShareOptions?: (doc: DocRecord) => void;
  sharingDocId?: string | null;
  onOpenScan: () => void;
  onImportFiles?: (files: FileList) => void;
}

export const FilesView: React.FC<FilesViewProps> = ({
  tokens,
  liteMode,
  lang,
  docs,
  onOpenDoc,
  onFilterDoc,
  onRenameDoc,
  onDeleteDoc,
  onDownloadDoc,
  onShareDoc,
  onOpenShareOptions,
  sharingDocId,
  onOpenScan,
  onImportFiles,
}) => {
  const t = COPY[lang];
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortMode>('newest');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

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

  const filtered = docs
    .filter((d) => d.title.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => {
      if (sortBy === 'newest') return b.updatedAt - a.updatedAt;
      if (sortBy === 'largest') return b.sizeBytes - a.sizeBytes;
      return a.title.localeCompare(b.title);
    });

  const commitRename = (id: string) => {
    const clean = renameDraft.trim();
    if (clean) {
      onRenameDoc(id, clean.toLowerCase().endsWith('.pdf') ? clean : `${clean}.pdf`);
    }
    setRenamingId(null);
  };

  const renderQuickMenu = (doc: DocRecord) => (
    <div className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={openMenuId === doc.id}
        aria-label={t.actionMore}
        onClick={(e) => {
          e.stopPropagation();
          triggerHaptic(10);
          setOpenMenuId((curr) => (curr === doc.id ? null : doc.id));
        }}
        className="kagoj-bx apple-tactile active:scale-[0.96] transition-transform duration-150 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-2.5 rounded-lg inline-flex items-center justify-center cursor-pointer"
        style={{
          backgroundColor: tokens.cardSolid,
          color: tokens.muted,
          borderColor: tokens.inkBorder,
        }}
      >
        <MoreVertical size={15} strokeWidth={1.75} />
      </button>

      {openMenuId === doc.id && (
        <>
          {/* Desktop Popover */}
          <div
            role="menu"
            onClick={(e) => e.stopPropagation()}
            className={`hidden sm:block kagoj-bx absolute right-0 top-full mt-1.5 z-40 w-44 rounded-xl p-1.5 space-y-0.5 ${
              liteMode ? '' : 'backdrop-blur-2xl'
            }`}
            style={{
              backgroundColor: tokens.cardSolid,
              color: tokens.text,
              borderColor: tokens.inkBorder,
              borderTopColor: tokens.specularBorderTop,
              boxShadow: liteMode ? 'none' : tokens.ambientShadow,
            }}
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                triggerHaptic(10);
                setOpenMenuId(null);
                onOpenDoc(doc);
              }}
              className="w-full px-3 py-2 rounded-lg text-xs font-medium leading-[1.6] flex items-center gap-2.5 cursor-pointer hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-left"
            >
              <Eye size={14} strokeWidth={1.75} style={{ color: tokens.muted }} />
              <span>{t.actionViewPdf}</span>
            </button>

            {onOpenShareOptions && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  triggerHaptic(10);
                  setOpenMenuId(null);
                  onOpenShareOptions(doc);
                }}
                className="w-full px-3 py-2 rounded-lg text-xs font-medium leading-[1.6] flex items-center gap-2.5 cursor-pointer hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-left"
              >
                <Share2 size={14} strokeWidth={1.75} style={{ color: tokens.accent }} />
                <span>{t.actionShareMore}</span>
              </button>
            )}

            {onFilterDoc && !doc.isLocked && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  triggerHaptic(10);
                  setOpenMenuId(null);
                  onFilterDoc(doc);
                }}
                className="w-full px-3 py-2 rounded-lg text-xs font-medium leading-[1.6] flex items-center gap-2.5 cursor-pointer hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-left"
              >
                <Sliders size={14} strokeWidth={1.75} style={{ color: tokens.muted }} />
                <span>{t.actionFilter}</span>
              </button>
            )}

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                triggerHaptic(10);
                setOpenMenuId(null);
                setRenamingId(doc.id);
                setRenameDraft(doc.title.replace(/\.pdf$/i, ''));
              }}
              className="w-full px-3 py-2 rounded-lg text-xs font-medium leading-[1.6] flex items-center gap-2.5 cursor-pointer hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-left"
            >
              <Edit3 size={14} strokeWidth={1.75} style={{ color: tokens.muted }} />
              <span>{t.actionRename}</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                triggerHaptic(10);
                setOpenMenuId(null);
                onDownloadDoc(doc);
              }}
              className="w-full px-3 py-2 rounded-lg text-xs font-medium leading-[1.6] flex items-center gap-2.5 cursor-pointer hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-left"
            >
              <Download size={14} strokeWidth={1.75} style={{ color: tokens.muted }} />
              <span>{t.actionDownload}</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                triggerHaptic(10);
                setOpenMenuId(null);
                onDeleteDoc(doc);
              }}
              className="w-full px-3 py-2 rounded-lg text-xs font-medium leading-[1.6] flex items-center gap-2.5 cursor-pointer text-red-600 dark:text-red-400 hover:bg-red-500/10 text-left"
            >
              <Trash2 size={14} strokeWidth={1.75} />
              <span>{t.actionDelete}</span>
            </button>
          </div>

          {/* Mobile Native-Style Glassmorphic Bottom Sheet (Portaled to escape card blur/transform) */}
          {typeof document !== 'undefined' &&
            createPortal(
              <div
                role="dialog"
                aria-modal="true"
                aria-label={doc.title}
                onClick={(e) => {
                  e.stopPropagation();
                  setOpenMenuId(null);
                }}
                className="sm:hidden fixed inset-0 z-50 flex items-end bg-black/50 backdrop-blur-sm"
              >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`kagoj-bx kagoj-sheet-enter w-full rounded-t-3xl border-t p-4 space-y-2 ${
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
                className="w-10 h-1.5 rounded-full mx-auto mb-2"
                style={{ backgroundColor: tokens.inkBorder }}
              />
              <div
                className="px-2 pb-2 border-b"
                style={{ borderColor: tokens.inkBorder }}
              >
                <p className="text-sm font-semibold leading-[1.5] truncate">{doc.title}</p>
                <p className="text-[11px] leading-[1.4] tabular-nums" style={{ color: tokens.muted }}>
                  {formatPages(doc.pageCount, lang)} · {formatBytes(doc.sizeBytes, lang)}
                </p>
              </div>

              <div className="space-y-1 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setOpenMenuId(null);
                    onOpenDoc(doc);
                  }}
                  className="active:scale-[0.96] transition-transform duration-150 w-full min-h-[48px] px-3.5 rounded-2xl text-sm font-medium leading-[1.5] flex items-center gap-3 cursor-pointer hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-left"
                >
                  <Eye size={17} strokeWidth={1.75} style={{ color: tokens.accent }} />
                  <span>{t.actionViewPdf}</span>
                </button>

                {onFilterDoc && !doc.isLocked && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      setOpenMenuId(null);
                      onFilterDoc(doc);
                    }}
                    className="active:scale-[0.96] transition-transform duration-150 w-full min-h-[48px] px-3.5 rounded-2xl text-sm font-medium leading-[1.5] flex items-center gap-3 cursor-pointer hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-left"
                  >
                    <Sliders size={17} strokeWidth={1.75} style={{ color: tokens.muted }} />
                    <span>{t.actionFilter}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setOpenMenuId(null);
                    onShareDoc(doc);
                  }}
                  className="active:scale-[0.96] transition-transform duration-150 w-full min-h-[48px] px-3.5 rounded-2xl text-sm font-medium leading-[1.5] flex items-center gap-3 cursor-pointer hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-left"
                >
                  <Share2 size={17} strokeWidth={1.75} style={{ color: tokens.accent }} />
                  <span>{t.actionShare}</span>
                </button>

                {onOpenShareOptions && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      setOpenMenuId(null);
                      onOpenShareOptions(doc);
                    }}
                    className="active:scale-[0.96] transition-transform duration-150 w-full min-h-[48px] px-3.5 rounded-2xl text-sm font-medium leading-[1.5] flex items-center gap-3 cursor-pointer hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-left"
                  >
                    <Share2 size={17} strokeWidth={1.75} style={{ color: tokens.muted }} />
                    <span>{t.actionShareMore}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setOpenMenuId(null);
                    setRenamingId(doc.id);
                    setRenameDraft(doc.title.replace(/\.pdf$/i, ''));
                  }}
                  className="active:scale-[0.96] transition-transform duration-150 w-full min-h-[48px] px-3.5 rounded-2xl text-sm font-medium leading-[1.5] flex items-center gap-3 cursor-pointer hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-left"
                >
                  <Edit3 size={17} strokeWidth={1.75} style={{ color: tokens.muted }} />
                  <span>{t.actionRename}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setOpenMenuId(null);
                    onDownloadDoc(doc);
                  }}
                  className="active:scale-[0.96] transition-transform duration-150 w-full min-h-[48px] px-3.5 rounded-2xl text-sm font-medium leading-[1.5] flex items-center gap-3 cursor-pointer hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-left"
                >
                  <Download size={17} strokeWidth={1.75} style={{ color: tokens.muted }} />
                  <span>{t.actionDownload}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setOpenMenuId(null);
                    onDeleteDoc(doc);
                  }}
                  className="active:scale-[0.96] transition-transform duration-150 w-full min-h-[48px] px-3.5 rounded-2xl text-sm font-medium leading-[1.5] flex items-center gap-3 cursor-pointer text-red-600 dark:text-red-400 hover:bg-red-500/10 text-left"
                >
                  <Trash2 size={17} strokeWidth={1.75} />
                  <span>{t.actionDelete}</span>
                </button>
              </div>
            </div>
          </div>,
              document.body
            )}
        </>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1
            className="text-2xl sm:text-3xl font-semibold tracking-[-0.02em] leading-[1.38] py-0.5"
            style={{ color: tokens.text }}
          >
            {t.filesTitle}
          </h1>
          <p className="text-xs sm:text-sm mt-0.5 leading-[1.65] tabular-nums" style={{ color: tokens.muted }}>
            {docs.length} PDF{docs.length === 1 ? '' : 's'} · 100% offline
          </p>
        </div>

        {docs.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setViewMode((v) => (v === 'list' ? 'grid' : 'list'))}
              className="kagoj-bx apple-tactile px-3 py-1.5 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium leading-[1.6] cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: tokens.card,
                color: tokens.text,
                borderColor: tokens.inkBorder,
                borderTopColor: tokens.specularBorderTop,
                boxShadow: liteMode ? 'none' : tokens.ambientShadowSm,
              }}
            >
              {viewMode === 'list' ? (
                <Grid size={14} strokeWidth={1.75} style={{ color: tokens.muted }} />
              ) : (
                <List size={14} strokeWidth={1.75} style={{ color: tokens.muted }} />
              )}
              <span>
                {viewMode === 'list'
                  ? lang === 'bn'
                    ? 'গ্রিড'
                    : 'Grid'
                  : lang === 'bn'
                  ? 'তালিকা'
                  : 'List'}
              </span>
            </button>

            <select
              aria-label="Sort documents"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortMode)}
              className="kagoj-bx px-3 py-1.5 rounded-xl text-xs font-medium leading-[1.6] cursor-pointer"
              style={{
                backgroundColor: tokens.cardSolid,
                color: tokens.text,
                borderColor: tokens.inkBorder,
                borderTopColor: tokens.specularBorderTop,
                boxShadow: liteMode ? 'none' : tokens.ambientShadowSm,
              }}
            >
              <option value="newest">{t.sortNewest}</option>
              <option value="largest">{t.sortLargest}</option>
              <option value="name">{t.sortName}</option>
            </select>
          </div>
        )}
      </div>

      {onImportFiles && (
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,application/pdf"
          multiple
          aria-label={t.emptyActionImport}
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onImportFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />
      )}

      {/* Search bar (only shown when library has documents) */}
      {docs.length > 0 && (
        <div className="relative">
          <Search
            size={16}
            strokeWidth={1.75}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10"
            style={{ color: tokens.muted }}
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="kagoj-bx w-full py-2.5 pl-10 pr-4 rounded-xl text-sm leading-[1.6]"
            style={{
              backgroundColor: tokens.card,
              color: tokens.text,
              borderColor: tokens.inkBorder,
              borderTopColor: tokens.specularBorderTop,
              boxShadow: liteMode ? 'none' : tokens.ambientShadowSm,
            }}
          />
        </div>
      )}

      {docs.length === 0 ? (
        <GlassSpotlightCard
          liteMode={liteMode}
          className="kagoj-bx kagoj-ceramic-hover rounded-2xl px-6 py-12 sm:py-14 text-center space-y-5"
          style={{
            backgroundColor: tokens.card,
            borderColor: tokens.inkBorder,
            borderTopColor: tokens.specularBorderTop,
            boxShadow: liteMode ? 'none' : tokens.ambientShadow,
          }}
        >
          <div
            className="w-12 h-12 mx-auto rounded-xl flex items-center justify-center"
            style={{
              background: tokens.iconGradientBg,
              color: tokens.text,
              border: `1px solid ${tokens.iconBorder}`,
              boxShadow:
                !tokens.isDark && !liteMode ? tokens.iconShadow : undefined,
            }}
          >
            <FolderOpen size={22} strokeWidth={1.75} />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h2
              className="text-base sm:text-[17px] font-semibold tracking-[-0.015em] leading-[1.38] py-0.5"
              style={{ color: tokens.text }}
            >
              {t.emptyDocsTitle}
            </h2>
            <p
              className={`text-xs sm:text-sm ${
                lang === 'bn' ? 'leading-[1.65]' : 'leading-relaxed'
              }`}
              style={{ color: tokens.muted }}
            >
              {t.emptyDocsSub}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                onOpenScan();
              }}
              className="kagoj-bx apple-tactile active:scale-[0.96] transition-transform duration-150 min-h-[48px] px-5 py-2.5 rounded-xl text-sm font-semibold leading-[1.6] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
              style={{
                background: tokens.ctaBg,
                color: tokens.accentText,
                borderColor: tokens.accent,
                boxShadow: liteMode ? 'none' : tokens.ctaShadow,
              }}
            >
              <Camera size={16} strokeWidth={1.75} />
              <span>{t.emptyActionScan}</span>
            </button>
            {onImportFiles && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  fileInputRef.current?.click();
                }}
                className="kagoj-bx apple-tactile active:scale-[0.96] transition-transform duration-150 min-h-[48px] px-4 py-2.5 rounded-xl text-sm font-medium leading-[1.6] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: tokens.cardAlt,
                  color: tokens.text,
                  borderColor: tokens.inkBorder,
                  borderTopColor: tokens.specularBorderTop,
                }}
              >
                <ImagePlus size={16} strokeWidth={1.75} style={{ color: tokens.muted }} />
                <span>{t.emptyActionImport}</span>
              </button>
            )}
          </div>
        </GlassSpotlightCard>
      ) : filtered.length === 0 ? (
        <GlassSpotlightCard
          liteMode={liteMode}
          className="kagoj-bx kagoj-ceramic-hover rounded-2xl px-6 py-10 text-center space-y-4"
          style={{
            backgroundColor: tokens.card,
            borderColor: tokens.inkBorder,
            borderTopColor: tokens.specularBorderTop,
            boxShadow: liteMode ? 'none' : tokens.ambientShadow,
          }}
        >
          <div
            className="w-11 h-11 mx-auto rounded-xl flex items-center justify-center"
            style={{
              background: tokens.iconGradientBg,
              color: tokens.muted,
              border: `1px solid ${tokens.iconBorder}`,
              boxShadow:
                !tokens.isDark && !liteMode ? tokens.iconShadow : undefined,
            }}
          >
            <Search size={19} strokeWidth={1.75} />
          </div>
          <div className="space-y-1 max-w-sm mx-auto">
            <p
              className="text-base font-semibold tracking-[-0.01em] leading-[1.38] py-0.5"
              style={{ color: tokens.text }}
            >
              {t.emptySearchTitle}
            </p>
            <p
              className={`text-xs sm:text-sm ${
                lang === 'bn' ? 'leading-[1.65]' : 'leading-relaxed'
              }`}
              style={{ color: tokens.muted }}
            >
              {t.emptySearchSub}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setQuery('')}
            className="kagoj-bx apple-tactile px-4 py-2 rounded-xl text-xs font-semibold leading-[1.6] inline-flex items-center justify-center cursor-pointer"
            style={{
              backgroundColor: tokens.cardAlt,
              color: tokens.text,
              borderColor: tokens.inkBorder,
              borderTopColor: tokens.specularBorderTop,
            }}
          >
            {t.clearSearch}
          </button>
        </GlassSpotlightCard>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {filtered.map((doc) => (
            <GlassSpotlightCard
              key={doc.id}
              liteMode={liteMode}
              className={`kagoj-bx kagoj-ceramic-hover apple-tactile rounded-2xl p-4 flex flex-col justify-between gap-3.5 ${
                openMenuId === doc.id ? 'z-30' : 'kagoj-grid-item'
              }`}
              style={{
                backgroundColor: tokens.card,
                borderColor: tokens.inkBorder,
                borderTopColor: tokens.specularBorderTop,
                boxShadow: liteMode ? 'none' : tokens.ambientShadow,
              }}
            >
              <button
                type="button"
                onClick={() => onOpenDoc(doc)}
                className="w-full h-36 rounded-xl overflow-hidden border relative cursor-pointer"
                style={{
                  backgroundColor: tokens.cardAlt,
                  borderColor: tokens.inkBorder,
                }}
                aria-label={`${t.actionOpen} ${doc.title}`}
              >
                {doc.pageThumbnails[0] ? (
                  <img
                    src={doc.pageThumbnails[0]}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <FileText size={24} strokeWidth={1.75} style={{ color: tokens.muted }} />
                  </div>
                )}
                {doc.isLocked && (
                  <span
                    className="absolute top-2 right-2 px-2 py-0.5 rounded-md border inline-flex items-center gap-1 text-[10px] font-medium leading-[1.6]"
                    style={{
                      backgroundColor: tokens.cardSolid,
                      borderColor: tokens.inkBorder,
                      color: tokens.muted,
                    }}
                  >
                    <Lock size={10} strokeWidth={1.75} />
                    <span>{lang === 'bn' ? 'লক' : 'Locked'}</span>
                  </span>
                )}
              </button>

              <div className="min-w-0 overflow-x-clip">
                {renamingId === doc.id ? (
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
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') setRenamingId(null);
                      }}
                      autoFocus
                      className="py-1 px-2.5 rounded-lg border text-xs font-medium leading-[1.6] flex-1 min-w-0 bg-transparent"
                      style={{ borderColor: tokens.inkBorder, color: tokens.text }}
                    />
                    <button
                      type="submit"
                      className="apple-tactile py-1 px-2.5 rounded-lg text-xs font-semibold leading-[1.6] inline-flex items-center gap-1 cursor-pointer shrink-0"
                      style={{ backgroundColor: tokens.accent, color: tokens.accentText }}
                    >
                      <Check size={12} strokeWidth={2} />
                      <span>{lang === 'bn' ? 'ঠিক আছে' : 'Done'}</span>
                    </button>
                  </form>
                ) : (
                  <p className="text-sm font-semibold leading-[1.6] py-0.5 tracking-[-0.01em] break-words">
                    {doc.title}
                  </p>
                )}
                <p className="text-xs mt-0.5 leading-[1.6] py-0.5 tabular-nums break-words" style={{ color: tokens.muted }}>
                  {formatPages(doc.pageCount, lang)} · {formatBytes(doc.sizeBytes, lang)}
                </p>
              </div>

              <div
                className="flex items-center justify-between gap-2 pt-3 border-t"
                style={{ borderColor: tokens.inkBorder }}
              >
                <button
                  type="button"
                  onClick={() => onOpenDoc(doc)}
                  className="kagoj-bx apple-tactile px-3.5 py-1.5 rounded-lg text-xs font-semibold leading-[1.6] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: tokens.accent,
                    color: tokens.accentText,
                    borderColor: tokens.accent,
                    boxShadow: liteMode ? 'none' : tokens.ctaInnerGloss,
                  }}
                >
                  <Eye size={14} strokeWidth={1.75} />
                  <span>{t.actionOpen}</span>
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={sharingDocId === doc.id}
                    onClick={() => {
                      triggerHaptic(10);
                      onShareDoc(doc);
                    }}
                    className="kagoj-bx apple-tactile px-3 py-1.5 rounded-lg text-xs font-medium leading-[1.6] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-70"
                    style={{
                      backgroundColor: tokens.cardAlt,
                      color: tokens.text,
                      borderColor: tokens.inkBorder,
                    }}
                  >
                    {sharingDocId === doc.id ? (
                      <Loader2 size={14} strokeWidth={2} className="animate-spin" style={{ color: tokens.accent }} />
                    ) : (
                      <Share2 size={14} strokeWidth={1.75} style={{ color: tokens.muted }} />
                    )}
                    <span>{sharingDocId === doc.id ? t.actionSharing : t.actionShare}</span>
                  </button>
                  {renderQuickMenu(doc)}
                </div>
              </div>
            </GlassSpotlightCard>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((doc) => (
            <GlassSpotlightCard
              key={doc.id}
              liteMode={liteMode}
              className={`kagoj-bx kagoj-ceramic-hover apple-tactile rounded-2xl p-3.5 sm:p-4 flex items-center gap-3.5 ${
                openMenuId === doc.id ? 'z-30' : 'kagoj-list-item'
              }`}
              style={{
                backgroundColor: tokens.card,
                borderColor: tokens.inkBorder,
                borderTopColor: tokens.specularBorderTop,
                boxShadow: liteMode ? 'none' : tokens.ambientShadowSm,
              }}
            >
              <button
                type="button"
                onClick={() => onOpenDoc(doc)}
                aria-label={`${t.actionOpen} ${doc.title}`}
                className="w-11 h-14 shrink-0 rounded-lg overflow-hidden border cursor-pointer relative"
                style={{
                  backgroundColor: tokens.cardAlt,
                  borderColor: tokens.inkBorder,
                }}
              >
                {doc.pageThumbnails[0] ? (
                  <img
                    src={doc.pageThumbnails[0]}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <FileText size={18} strokeWidth={1.75} className="m-auto" style={{ color: tokens.muted }} />
                )}
              </button>

              <div className="flex-1 min-w-0">
                {renamingId === doc.id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      commitRename(doc.id);
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      autoFocus
                      className="py-1.5 px-3 rounded-lg border text-sm font-medium leading-[1.6] flex-1 min-w-0 bg-transparent"
                      style={{ borderColor: tokens.inkBorder, color: tokens.text }}
                    />
                    <button
                      type="submit"
                      className="apple-tactile py-1.5 px-3 rounded-lg text-xs font-semibold leading-[1.6] inline-flex items-center gap-1 cursor-pointer shrink-0"
                      style={{ backgroundColor: tokens.accent, color: tokens.accentText }}
                    >
                      <Check size={13} strokeWidth={2} />
                      <span>{lang === 'bn' ? 'ঠিক আছে' : 'Done'}</span>
                    </button>
                  </form>
                ) : (
                  <>
                    <div className="flex items-center gap-2 overflow-x-clip">
                      <button
                        type="button"
                        onClick={() => onOpenDoc(doc)}
                        className="text-sm sm:text-[15px] font-semibold leading-[1.6] py-0.5 tracking-[-0.01em] break-words cursor-pointer text-left hover:underline"
                      >
                        {doc.title}
                      </button>
                      {doc.isLocked && (
                        <span
                          className="inline-flex items-center gap-1 text-[11px] font-medium leading-[1.6] shrink-0"
                          style={{ color: tokens.muted }}
                        >
                          <Lock size={11} strokeWidth={1.75} /> {lang === 'bn' ? 'লক' : 'Locked'}
                        </span>
                      )}
                    </div>
                    <p
                      className="text-xs mt-0.5 leading-[1.6] py-0.5 tabular-nums break-words"
                      style={{ color: tokens.muted }}
                    >
                      {formatPages(doc.pageCount, lang)} · {formatBytes(doc.sizeBytes, lang)} ·{' '}
                      {formatRelativeTime(doc.updatedAt, lang)}
                    </p>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {onFilterDoc && !doc.isLocked && (
                  <button
                    type="button"
                    onClick={() => onFilterDoc(doc)}
                    className="hidden sm:inline-flex kagoj-bx apple-tactile px-3 py-1.5 rounded-lg text-xs font-medium leading-[1.6] items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: tokens.cardAlt,
                      color: tokens.text,
                      borderColor: tokens.inkBorder,
                    }}
                  >
                    <Sliders size={14} strokeWidth={1.75} style={{ color: tokens.muted }} />
                    <span>{t.actionFilter}</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={sharingDocId === doc.id}
                  onClick={() => {
                    triggerHaptic(10);
                    onShareDoc(doc);
                  }}
                  className="kagoj-bx apple-tactile px-3 py-1.5 rounded-lg text-xs font-medium leading-[1.6] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-70"
                  style={{
                    backgroundColor: tokens.cardAlt,
                    color: tokens.text,
                    borderColor: tokens.inkBorder,
                  }}
                >
                  {sharingDocId === doc.id ? (
                    <Loader2 size={14} strokeWidth={2} className="animate-spin" style={{ color: tokens.accent }} />
                  ) : (
                    <Share2 size={14} strokeWidth={1.75} style={{ color: tokens.muted }} />
                  )}
                  <span>{sharingDocId === doc.id ? t.actionSharing : t.actionShare}</span>
                </button>
                {renderQuickMenu(doc)}
              </div>
            </GlassSpotlightCard>
          ))}
        </div>
      )}
    </div>
  );
};
