import React from 'react';
import { Check, ChevronDown, ChevronUp, Sliders, Sparkles } from 'lucide-react';
import type { FilterMode, Lang, QualityPreset, ScannedPage } from '../../types/kagoj';
import { COPY, type ThemeTokens } from '../../utils/themeTokens';
import { getFilterPresetDefaults, type SavingProgressState } from './useScanEditorState';

interface FilterToolbarProps {
  tokens: ThemeTokens;
  liteMode: boolean;
  lang: Lang;
  activePage: ScannedPage | null;
  pageCount: number;
  filterThumbs: Partial<Record<FilterMode, string>>;
  applyingAll: SavingProgressState | null;
  fineTuneOpen: boolean;
  quality: QualityPreset;
  onToggleFineTune: () => void;
  onChangeQuality: (quality: QualityPreset) => void;
  onUpdateActivePage: (patch: Partial<ScannedPage>) => void;
  onApplyStyleToAll: () => void;
}

export const FilterToolbar: React.FC<FilterToolbarProps> = ({
  tokens,
  liteMode,
  lang,
  activePage,
  pageCount,
  filterThumbs,
  applyingAll,
  fineTuneOpen,
  quality,
  onToggleFineTune,
  onChangeQuality,
  onUpdateActivePage,
  onApplyStyleToAll,
}) => {
  const t = COPY[lang];

  const filterChoices: Array<{ id: FilterMode; label: string }> = [
    { id: 'original', label: t.filterOriginal },
    { id: 'magic', label: t.filterMagicPro },
    { id: 'khataPro', label: t.filterKhataClean },
    { id: 'vivid', label: t.filterVividColor },
    { id: 'bw', label: t.filterXeroxBw },
    { id: 'bookShadow', label: t.filterBookShadow },
  ];

  const currentFilter = activePage?.filter ?? 'magic';
  const currentIntensity = activePage?.intensity ?? 100;

  return (
    <div
      className="rounded-2xl p-2.5 sm:p-3 border space-y-2.5"
      style={{ backgroundColor: tokens.card, borderColor: tokens.inkBorder }}
    >
      {/* Header row: Title + Apply to All + Manual Adjust */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className="text-xs font-bold inline-flex items-center gap-1.5"
          style={{ color: tokens.text }}
        >
          <Sparkles size={13} />
          <span>{lang === 'bn' ? 'ডকুমেন্ট ফিল্টার' : 'Document Filters'}</span>
        </span>

        <div className="flex items-center gap-1.5">
          {pageCount > 1 && (
            <button
              type="button"
              disabled={applyingAll !== null}
              onClick={onApplyStyleToAll}
              className="kagoj-bx kagoj-bx-press h-8 px-3 rounded-full text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              style={{
                backgroundColor: tokens.lime,
                color: '#111111',
                borderColor: tokens.inkBorder,
              }}
            >
              <Check size={12} strokeWidth={2.8} />
              <span>
                {applyingAll
                  ? lang === 'bn'
                    ? `চলছে (${applyingAll.done}/${applyingAll.total})`
                    : `Applying (${applyingAll.done}/${applyingAll.total})`
                  : `${t.filterApplyAll} (${pageCount})`}
              </span>
            </button>
          )}

          <button
            type="button"
            aria-expanded={fineTuneOpen}
            onClick={onToggleFineTune}
            className="kagoj-bx h-8 px-3 rounded-full text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: fineTuneOpen ? tokens.violet : tokens.cardAlt,
              color: fineTuneOpen ? '#111111' : tokens.text,
              borderColor: tokens.inkBorder,
            }}
          >
            <Sliders size={12} />
            <span>{t.actionFineTune}</span>
            {fineTuneOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>
        </div>
      </div>

      {/* Single Tactile Filter Strength Slider (0–100%) */}
      {activePage && currentFilter !== 'original' && (
        <label
          className="block rounded-xl px-3 py-2 border space-y-1"
          style={{ backgroundColor: tokens.cardAlt, borderColor: tokens.inkBorder }}
        >
          <div className="flex items-center justify-between text-xs font-bold">
            <span>{t.filterStrengthLabel}</span>
            <span className="tabular-nums">{Math.round(currentIntensity)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={currentIntensity}
            onChange={(e) => onUpdateActivePage({ intensity: Number(e.target.value) })}
            aria-label={t.filterStrengthLabel}
            className="w-full accent-[#111111] dark:accent-[#C6FF3D] cursor-pointer"
          />
        </label>
      )}

      {/* Horizontal Scrollable Live Mini-Preview Carousel (6 Studio Presets) */}
      <div className="flex gap-2 overflow-x-auto pb-1 snap-x sm:grid sm:grid-cols-6 sm:overflow-visible">
        {filterChoices.map((fc) => {
          const active = currentFilter === fc.id;
          const thumb = filterThumbs[fc.id];
          const defaults = getFilterPresetDefaults(fc.id);
          return (
            <button
              key={fc.id}
              type="button"
              onClick={() =>
                onUpdateActivePage({
                  filter: fc.id,
                  intensity: defaults.intensity,
                  brightness: defaults.brightness,
                  contrast: defaults.contrast,
                  sharpness: defaults.sharpness,
                })
              }
              className="kagoj-bx kagoj-bx-press shrink-0 w-[76px] sm:w-auto snap-start rounded-xl p-1 flex flex-col items-center gap-1 cursor-pointer transition-colors"
              style={{
                backgroundColor: active ? tokens.lime : tokens.cardAlt,
                color: active ? '#111111' : tokens.text,
                borderColor: tokens.inkBorder,
                boxShadow: liteMode ? 'none' : `2px 2px 0 ${tokens.shadowColor}`,
              }}
            >
              <div className="w-full h-11 sm:h-12 rounded-lg overflow-hidden bg-white border border-black/15 flex items-center justify-center">
                {thumb ? (
                  <img
                    src={thumb}
                    alt=""
                    className="w-full h-full object-contain bg-white"
                  />
                ) : (
                  <span className="text-[10px] font-bold text-neutral-400">...</span>
                )}
              </div>
              <span className="text-[10px] font-bold leading-tight truncate w-full text-center px-0.5">
                {fc.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Collapsible Manual Adjust Drawer (Brightness, Contrast, Sharpness, PDF Quality) */}
      {fineTuneOpen && activePage && (
        <div
          className="rounded-xl p-3 space-y-2.5 border"
          style={{ backgroundColor: tokens.cardAlt, borderColor: tokens.inkBorder }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold">
              {lang === 'bn' ? 'ব্রাইটনেস, কনট্রাস্ট ও শার্পনেস' : 'Brightness, Contrast & Sharpness'}
            </span>
            <button
              type="button"
              onClick={() => {
                const d = getFilterPresetDefaults(activePage.filter);
                onUpdateActivePage({
                  intensity: d.intensity,
                  brightness: d.brightness,
                  contrast: d.contrast,
                  sharpness: d.sharpness,
                });
              }}
              className="text-[11px] font-bold underline cursor-pointer"
              style={{ color: tokens.muted }}
            >
              {lang === 'bn' ? 'রিসেট' : 'Reset'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <label className="block space-y-1 text-xs font-medium">
              <div className="flex justify-between">
                <span>{lang === 'bn' ? 'ব্রাইটনেস' : 'Brightness'}</span>
                <span className="tabular-nums">{activePage.brightness}</span>
              </div>
              <input
                type="range"
                min={-40}
                max={40}
                value={activePage.brightness}
                onChange={(e) => onUpdateActivePage({ brightness: Number(e.target.value) })}
                className="w-full accent-[#FF5FA2]"
              />
            </label>

            <label className="block space-y-1 text-xs font-medium">
              <div className="flex justify-between">
                <span>{lang === 'bn' ? 'কনট্রাস্ট' : 'Contrast'}</span>
                <span className="tabular-nums">{activePage.contrast}</span>
              </div>
              <input
                type="range"
                min={-40}
                max={40}
                value={activePage.contrast}
                onChange={(e) => onUpdateActivePage({ contrast: Number(e.target.value) })}
                className="w-full accent-[#B8A4FF]"
              />
            </label>

            <label className="block space-y-1 text-xs font-medium">
              <div className="flex justify-between">
                <span>{lang === 'bn' ? 'শার্পনেস' : 'Sharpness'}</span>
                <span className="tabular-nums">{activePage.sharpness ?? 0}</span>
              </div>
              <input
                type="range"
                min={0}
                max={40}
                value={activePage.sharpness ?? 0}
                onChange={(e) => onUpdateActivePage({ sharpness: Number(e.target.value) })}
                className="w-full accent-[#C6FF3D]"
              />
            </label>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1 border-t border-black/10 dark:border-white/10">
            <span className="text-xs font-bold shrink-0">
              {lang === 'bn' ? 'PDF কোয়ালিটি' : 'PDF Quality'}
            </span>
            <div className="flex items-center gap-1.5">
              {(['low', 'medium', 'high'] as QualityPreset[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onChangeQuality(q)}
                  className="h-8 px-3 rounded-full text-xs font-bold border cursor-pointer capitalize"
                  style={{
                    backgroundColor: quality === q ? tokens.lime : tokens.card,
                    color: quality === q ? '#111111' : tokens.text,
                    borderColor: tokens.inkBorder,
                  }}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
