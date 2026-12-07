import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, GripVertical, Trash2 } from 'lucide-react';
import type { Lang, ScannedPage } from '../../types/kagoj';
import { COPY, type ThemeTokens } from '../../utils/themeTokens';

interface PageReorderDrawerProps {
  tokens: ThemeTokens;
  lang: Lang;
  pages: ScannedPage[];
  activeIdx: number;
  onSelectPage: (idx: number) => void;
  onMovePage: (idx: number, dir: -1 | 1) => void;
  onReorderPages: (fromIdx: number, toIdx: number) => void;
  onDeletePage: (idx: number) => void;
}

export const PageReorderDrawer: React.FC<PageReorderDrawerProps> = ({
  tokens,
  lang,
  pages,
  activeIdx,
  onSelectPage,
  onMovePage,
  onReorderPages,
  onDeletePage,
}) => {
  const t = COPY[lang];
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dropIdx, setDropIdx] = useState<number | null>(null);

  if (pages.length <= 1) return null;

  return (
    <div className="space-y-1.5 shrink-0">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] sm:text-xs font-bold" style={{ color: tokens.muted }}>
          {lang === 'bn'
            ? `পেজ তালিকা (${pages.length}) · টেনে সাজাও`
            : `Pages (${pages.length}) · Drag or tap to switch`}
        </span>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {pages.map((p, idx) => {
          const selected = idx === activeIdx;
          const isDropTarget = dropIdx === idx && dragIdx !== null && dragIdx !== idx;
          return (
            <div
              key={p.id}
              draggable
              onDragStart={(e) => {
                setDragIdx(idx);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', String(idx));
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dropIdx !== idx) setDropIdx(idx);
              }}
              onDragLeave={() => {
                if (dropIdx === idx) setDropIdx(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const from = dragIdx ?? Number(e.dataTransfer.getData('text/plain'));
                if (!Number.isNaN(from)) {
                  onReorderPages(from, idx);
                }
                setDragIdx(null);
                setDropIdx(null);
              }}
              onDragEnd={() => {
                setDragIdx(null);
                setDropIdx(null);
              }}
              className={`kagoj-bx rounded-2xl p-1.5 shrink-0 flex flex-col items-center gap-1 transition-transform ${
                dragIdx === idx ? 'opacity-55 scale-95' : ''
              } ${isDropTarget ? 'ring-2 ring-[#FF5FA2]' : ''}`}
              style={{
                backgroundColor: selected ? tokens.lime : tokens.card,
                borderColor: isDropTarget ? tokens.pink : tokens.inkBorder,
              }}
            >
              <button
                type="button"
                onClick={() => onSelectPage(idx)}
                className="w-12 h-16 sm:w-14 sm:h-[72px] rounded-xl overflow-hidden cursor-pointer border border-black/20 bg-white relative group"
                aria-label={`Select page ${idx + 1}`}
              >
                <img
                  src={p.processedDataUrl}
                  alt={`Page ${idx + 1}`}
                  draggable={false}
                  className="w-full h-full object-contain bg-white"
                />
                <span className="absolute top-1 left-1 w-4 h-4 rounded bg-black/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <GripVertical size={10} />
                </span>
              </button>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => onMovePage(idx, -1)}
                  disabled={idx === 0}
                  aria-label={`Move page ${idx + 1} left`}
                  className="w-6 h-6 rounded flex items-center justify-center text-[#111111] disabled:opacity-30 cursor-pointer"
                >
                  <ArrowLeft size={11} />
                </button>
                <span className="text-[11px] font-bold text-[#111111] tabular-nums px-0.5">
                  P{idx + 1}
                </span>
                <button
                  type="button"
                  onClick={() => onMovePage(idx, 1)}
                  disabled={idx === pages.length - 1}
                  aria-label={`Move page ${idx + 1} right`}
                  className="w-6 h-6 rounded flex items-center justify-center text-[#111111] disabled:opacity-30 cursor-pointer"
                >
                  <ArrowRight size={11} />
                </button>
                <button
                  type="button"
                  onClick={() => onDeletePage(idx)}
                  aria-label={`${t.actionDelete} page ${idx + 1}`}
                  className="w-6 h-6 rounded flex items-center justify-center text-[#111111] hover:text-red-600 cursor-pointer"
                >
                  <Trash2 size={11} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
