import React, { useEffect, useState } from 'react';
import {
  Camera,
  Check,
  Download,
  Edit3,
  Eye,
  FileText,
  Grid,
  List,
  Lock,
  MoreVertical,
  Search,
  Share2,
  Sliders,
  Trash2,
} from 'lucide-react';
import type { DocRecord, Lang, SortMode } from '../types/kagoj';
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
  onOpenScan: () => void;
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
  onOpenScan,
}) => {
  const t = COPY[lang];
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
        onClick={(e) => {
          e.stopPropagation();
          setOpenMenuId((curr) => (curr === doc.id ? null : doc.id));
        }}
        className="kagoj-bx h-10 px-2.5 rounded-full inline-flex items-center gap-1 text-xs font-bold cursor-pointer whitespace-nowrap"
        style={{
          backgroundColor: tokens.cardAlt,
          color: tokens.text,
          borderColor: tokens.inkBorder,
        }}
      >
        <MoreVertical size={15} />
        <span>{t.actionMore}</span>
      </button>

      {openMenuId === doc.id && (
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
              onOpenDoc(doc);
            }}
            className="w-full min-h-[40px] px-3 rounded-xl text-xs font-bold flex items-center gap-2.5 cursor-pointer hover:bg-black/5 dark:hover:bg-white/10 text-left"
          >
            <Eye size={14} />
            <span>{t.actionViewPdf}</span>
          </button>

          {onFilterDoc && !doc.isLocked && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpenMenuId(null);
                onFilterDoc(doc);
              }}
              className="w-full min-h-[40px] px-3 rounded-xl text-xs font-bold flex items-center gap-2.5 cursor-pointer hover:bg-black/5 dark:hover:bg-white/10 text-left"
            >
              <Sliders size={14} />
              <span>{t.actionFilter}</span>
            </button>
          )}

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
              onDownloadDoc(doc);
            }}
            className="w-full min-h-[40px] px-3 rounded-xl text-xs font-bold flex items-center gap-2.5 cursor-pointer hover:bg-black/5 dark:hover:bg-white/10 text-left"
          >
            <Download size={14} />
            <span>{t.actionDownload}</span>
          </button>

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
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight" style={{ color: tokens.text }}>
            {t.filesTitle}
          </h1>
          <p className="text-xs font-medium tabular-nums" style={{ color: tokens.muted }}>
            {docs.length} PDF{docs.length === 1 ? '' : 's'} · 100% offline
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode((v) => (v === 'list' ? 'grid' : 'list'))}
            className="kagoj-bx h-10 px-3 rounded-full inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: tokens.card,
              color: tokens.text,
              borderColor: tokens.inkBorder,
            }}
          >
            {viewMode === 'list' ? <Grid size={15} /> : <List size={15} />}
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
            className="kagoj-bx h-10 px-3.5 rounded-full text-xs font-bold cursor-pointer"
            style={{
              backgroundColor: tokens.card,
              color: tokens.text,
              borderColor: tokens.inkBorder,
            }}
          >
            <option value="newest">{t.sortNewest}</option>
            <option value="largest">{t.sortLargest}</option>
            <option value="name">{t.sortName}</option>
          </select>
        </div>
      </div>

      {/* Search bar */}
      <div className="relative">
        <Search
          size={17}
          className="absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
          style={{ color: tokens.muted }}
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.searchPlaceholder}
          className="kagoj-bx w-full h-12 pl-11 pr-4 rounded-full text-sm font-medium"
          style={{
            backgroundColor: tokens.card,
            color: tokens.text,
            borderColor: tokens.inkBorder,
          }}
        />
      </div>

      {filtered.length === 0 ? (
        <div
          className="kagoj-bx rounded-[24px] p-8 text-center space-y-3"
          style={{
            backgroundColor: tokens.card,
            borderColor: tokens.inkBorder,
            boxShadow: liteMode ? 'none' : `4px 4px 0 ${tokens.shadowColor}`,
          }}
        >
          <p className="text-base font-bold" style={{ color: tokens.text }}>
            {t.emptyGuideTitle}
          </p>
          <p className="text-xs sm:text-sm font-medium" style={{ color: tokens.muted }}>
            {docs.length === 0 ? t.emptyGuideSteps : t.emptyFiles}
          </p>
          <button
            type="button"
            onClick={onOpenScan}
            className="kagoj-bx kagoj-bx-press h-11 px-5 rounded-full text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
            style={{
              backgroundColor: tokens.lime,
              color: '#111111',
              borderColor: tokens.inkBorder,
            }}
          >
            <Camera size={16} />
            <span>{t.scanNow}</span>
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((doc) => (
            <div
              key={doc.id}
              className="kagoj-bx rounded-[22px] p-3 flex flex-col justify-between gap-3"
              style={{
                backgroundColor: tokens.card,
                borderColor: tokens.inkBorder,
                boxShadow: liteMode ? 'none' : `4px 4px 0 ${tokens.shadowColor}`,
              }}
            >
              <button
                type="button"
                onClick={() => onOpenDoc(doc)}
                className="w-full h-36 rounded-2xl overflow-hidden border-2 border-[#111111] relative bg-white cursor-pointer"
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
                    <FileText size={28} color="#111111" />
                  </div>
                )}
                {doc.isLocked && (
                  <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-[#FF5FA2] text-[#111111] border-2 border-[#111111] inline-flex items-center gap-1 text-[10px] font-bold">
                    <Lock size={11} />
                    <span>{lang === 'bn' ? 'লক' : 'Locked'}</span>
                  </span>
                )}
              </button>

              <div className="min-w-0">
                <p className="text-sm font-bold truncate">{doc.title}</p>
                <p className="text-xs tabular-nums" style={{ color: tokens.muted }}>
                  {formatPages(doc.pageCount, lang)} · {formatBytes(doc.sizeBytes, lang)}
                </p>
              </div>

              <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-black/10 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => onOpenDoc(doc)}
                  className="kagoj-bx kagoj-bx-press h-10 px-3 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: tokens.lime,
                    color: '#111111',
                    borderColor: tokens.inkBorder,
                  }}
                >
                  <Eye size={14} />
                  <span>{t.actionOpen}</span>
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onShareDoc(doc)}
                    className="kagoj-bx h-10 px-3 rounded-full text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    style={{
                      backgroundColor: tokens.cardAlt,
                      color: tokens.text,
                      borderColor: tokens.inkBorder,
                    }}
                  >
                    <Share2 size={14} />
                    <span>{t.actionShare}</span>
                  </button>
                  {renderQuickMenu(doc)}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((doc) => (
            <div
              key={doc.id}
              className="kagoj-bx rounded-[22px] p-3 sm:p-3.5 flex items-center gap-3"
              style={{
                backgroundColor: tokens.card,
                borderColor: tokens.inkBorder,
                boxShadow: liteMode ? 'none' : `4px 4px 0 ${tokens.shadowColor}`,
              }}
            >
              <button
                type="button"
                onClick={() => onOpenDoc(doc)}
                aria-label={`${t.actionOpen} ${doc.title}`}
                className="w-12 h-16 shrink-0 rounded-xl overflow-hidden border-2 border-[#111111] bg-white cursor-pointer relative"
                style={{ backgroundColor: doc.accentColor }}
              >
                {doc.pageThumbnails[0] ? (
                  <img
                    src={doc.pageThumbnails[0]}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <FileText size={20} className="m-auto text-[#111111]" />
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
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenDoc(doc)}
                        className="text-sm sm:text-base font-bold truncate cursor-pointer text-left hover:underline"
                      >
                        {doc.title}
                      </button>
                      {doc.isLocked && (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0"
                          style={{ backgroundColor: tokens.pink, color: '#111111' }}
                        >
                          <Lock size={10} /> {lang === 'bn' ? 'লক' : 'Locked'}
                        </span>
                      )}
                    </div>
                    <p className="text-xs mt-0.5 tabular-nums truncate" style={{ color: tokens.muted }}>
                      {formatPages(doc.pageCount, lang)} · {formatBytes(doc.sizeBytes, lang)} ·{' '}
                      {formatRelativeTime(doc.updatedAt, lang)}
                    </p>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onShareDoc(doc)}
                  className="kagoj-bx kagoj-bx-press h-10 px-3 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: tokens.lime,
                    color: '#111111',
                    borderColor: tokens.inkBorder,
                  }}
                >
                  <Share2 size={14} strokeWidth={2.4} />
                  <span>{t.actionShare}</span>
                </button>
                {renderQuickMenu(doc)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
