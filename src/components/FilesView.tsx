import React, { useState } from 'react';
import {
  Download,
  Edit3,
  Eye,
  FileText,
  Grid,
  List,
  Lock,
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
            aria-label={viewMode === 'list' ? 'Switch to grid view' : 'Switch to list view'}
            className="kagoj-bx h-10 w-10 rounded-full flex items-center justify-center cursor-pointer"
            style={{
              backgroundColor: tokens.card,
              color: tokens.text,
              borderColor: tokens.inkBorder,
            }}
          >
            {viewMode === 'list' ? <Grid size={17} /> : <List size={17} />}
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
          className="kagoj-bx rounded-[24px] p-8 text-center space-y-4"
          style={{
            backgroundColor: tokens.card,
            borderColor: tokens.inkBorder,
            boxShadow: liteMode ? 'none' : `4px 4px 0 ${tokens.shadowColor}`,
          }}
        >
          <p className="text-sm font-semibold" style={{ color: tokens.muted }}>
            {t.emptyFiles}
          </p>
          <button
            type="button"
            onClick={onOpenScan}
            className="kagoj-bx kagoj-bx-press h-11 px-5 rounded-full text-sm font-bold cursor-pointer"
            style={{
              backgroundColor: tokens.lime,
              color: '#111111',
              borderColor: tokens.inkBorder,
            }}
          >
            {t.scanNow}
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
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
                aria-label={`Open ${doc.title}`}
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
                  <span className="absolute top-2 right-2 w-7 h-7 rounded-full bg-[#FF5FA2] text-[#111111] border-2 border-[#111111] flex items-center justify-center">
                    <Lock size={13} />
                  </span>
                )}
              </button>

              <div className="min-w-0">
                <p className="text-sm font-bold truncate">{doc.title}</p>
                <p className="text-xs tabular-nums" style={{ color: tokens.muted }}>
                  {formatPages(doc.pageCount, lang)} · {formatBytes(doc.sizeBytes, lang)}
                </p>
              </div>

              <div className="flex items-center justify-between gap-1 pt-1 border-t border-black/10 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => onOpenDoc(doc)}
                  aria-label={`View ${doc.title}`}
                  className="h-9 px-2.5 rounded-full text-xs font-bold cursor-pointer"
                  style={{ backgroundColor: tokens.lime, color: '#111111' }}
                >
                  {lang === 'bn' ? 'খোলো' : 'Open'}
                </button>
                <div className="flex items-center gap-1">
                  {onFilterDoc && !doc.isLocked && (
                    <button
                      type="button"
                      onClick={() => onFilterDoc(doc)}
                      aria-label={`Filter ${doc.title}`}
                      className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer hover:opacity-75"
                    >
                      <Sliders size={15} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onShareDoc(doc)}
                    aria-label={`Share ${doc.title}`}
                    className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer hover:opacity-75"
                  >
                    <Share2 size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteDoc(doc)}
                    aria-label={`Delete ${doc.title}`}
                    className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer text-rose-500 hover:opacity-75"
                  >
                    <Trash2 size={15} />
                  </button>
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
              className="kagoj-bx rounded-[22px] p-3 sm:p-3.5 flex items-center gap-3.5"
              style={{
                backgroundColor: tokens.card,
                borderColor: tokens.inkBorder,
                boxShadow: liteMode ? 'none' : `4px 4px 0 ${tokens.shadowColor}`,
              }}
            >
              <button
                type="button"
                onClick={() => onOpenDoc(doc)}
                aria-label={`Open ${doc.title}`}
                className="w-14 h-[70px] shrink-0 rounded-xl overflow-hidden border-2 border-[#111111] bg-white cursor-pointer relative"
                style={{ backgroundColor: doc.accentColor }}
              >
                {doc.pageThumbnails[0] ? (
                  <img
                    src={doc.pageThumbnails[0]}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <FileText size={22} className="m-auto text-[#111111]" />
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
                      className="h-9 px-2.5 rounded-lg border-2 text-sm font-bold flex-1 min-w-0"
                      style={{ borderColor: tokens.inkBorder, color: tokens.text }}
                    />
                    <button
                      type="submit"
                      className="h-9 px-3 rounded-full text-xs font-bold cursor-pointer"
                      style={{ backgroundColor: tokens.lime, color: '#111111' }}
                    >
                      Save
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
                          <Lock size={10} /> Locked
                        </span>
                      )}
                    </div>
                    <p className="text-xs mt-0.5 tabular-nums" style={{ color: tokens.muted }}>
                      {formatPages(doc.pageCount, lang)} · {formatBytes(doc.sizeBytes, lang)} ·{' '}
                      {formatRelativeTime(doc.updatedAt, lang)}
                    </p>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {onFilterDoc && !doc.isLocked && (
                  <button
                    type="button"
                    onClick={() => onFilterDoc(doc)}
                    aria-label={`Filter ${doc.title}`}
                    className="w-10 h-10 rounded-full flex items-center justify-center cursor-pointer hover:opacity-75"
                    title="Filter & Crop Pages"
                  >
                    <Sliders size={17} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onOpenDoc(doc)}
                  aria-label={`View ${doc.title}`}
                  className="w-10 h-10 rounded-full flex items-center justify-center cursor-pointer hover:opacity-75"
                  title="View PDF"
                >
                  <Eye size={17} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRenamingId(doc.id);
                    setRenameDraft(doc.title.replace(/\.pdf$/i, ''));
                  }}
                  aria-label={`Rename ${doc.title}`}
                  className="w-10 h-10 rounded-full flex items-center justify-center cursor-pointer hover:opacity-75"
                  title="Rename"
                >
                  <Edit3 size={17} />
                </button>
                <button
                  type="button"
                  onClick={() => onDownloadDoc(doc)}
                  aria-label={`Download ${doc.title}`}
                  className="w-10 h-10 rounded-full hidden sm:flex items-center justify-center cursor-pointer hover:opacity-75"
                  title="Download PDF"
                >
                  <Download size={17} />
                </button>
                <button
                  type="button"
                  onClick={() => onShareDoc(doc)}
                  aria-label={`Share ${doc.title}`}
                  className="w-10 h-10 rounded-full flex items-center justify-center cursor-pointer hover:opacity-75"
                  title="Share"
                >
                  <Share2 size={17} />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteDoc(doc)}
                  aria-label={`Delete ${doc.title}`}
                  className="w-10 h-10 rounded-full flex items-center justify-center cursor-pointer text-rose-500 hover:opacity-75"
                  title="Delete"
                >
                  <Trash2 size={17} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
