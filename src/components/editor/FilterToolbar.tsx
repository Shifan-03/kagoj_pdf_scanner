import React from 'react';
import { Check, ChevronDown, ChevronUp, Sliders, Sparkles } from 'lucide-react';
import type { FilterMode, Lang, QualityPreset, ScannedPage } from '../../types/kagoj';
import { triggerHaptic } from '../../utils/haptics';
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
      className="rounded-xl p-3 border space-y-3"
      style={{ backgroundColor: tokens.card, borderColor: tokens.inkBorder }}
    >
      {/* Header row: Title + Apply to All + Manual Adjust */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className="text-xs font-semibold inline-flex items-center gap-1.5"
          style={{ color: tokens.text }}
        >
          <Sparkles size={13} strokeWidth={1.75} style={{ color: tokens.accent }} />
          <span>{lang === 'bn' ? 'ডকুমেন্ট ফিল্টার' : 'Document Filters'}</span>
        </span>

        <div className="flex items-center gap-1.5">
          {pageCount > 1 && (
            <button
              type="button"
              disabled={applyingAll !== null}
              onClick={() => {
                triggerHaptic(10);
                onApplyStyleToAll();
              }}
              className="kagoj-bx kagoj-bx-press active:scale-[0.96] transition-transform duration-150 py-1.5 px-3 rounded-lg text-[11px] font-semibold leading-[1.6] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              style={{
                backgroundColor: tokens.accent,
                color: tokens.accentText,
                borderColor: tokens.accent,
              }}
            >
              <Check size={12} strokeWidth={2} />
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
            onClick={() => {
              triggerHaptic(10);
              onToggleFineTune();
            }}
            className="kagoj-bx active:scale-[0.96] transition-transform duration-150 py-1.5 px-3 rounded-lg text-[11px] font-medium leading-[1.6] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: fineTuneOpen ? tokens.accentSoft : tokens.cardAlt,
              color: fineTuneOpen ? tokens.accent : tokens.text,
              borderColor: fineTuneOpen ? tokens.accentBorder : tokens.inkBorder,
            }}
          >
            <Sliders size={12} strokeWidth={1.75} />
            <span>{t.actionFineTune}</span>
            {fineTuneOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>
        </div>
      </div>

      {/* Filter Strength Slider */}
      {activePage && currentFilter !== 'original' && (
        <label
          className="block rounded-xl px-3 py-2 border space-y-1.5"
          style={{ backgroundColor: tokens.cardAlt, borderColor: tokens.inkBorder }}
        >
          <div className="flex items-center justify-between text-xs font-medium">
            <span>{t.filterStrengthLabel}</span>
            <span className="tabular-nums" style={{ color: tokens.muted }}>
              {Math.round(currentIntensity)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={currentIntensity}
            onChange={(e) => onUpdateActivePage({ intensity: Number(e.target.value) })}
            aria-label={t.filterStrengthLabel}
            className="w-full accent-emerald-600 cursor-pointer"
          />
        </label>
      )}

      {/* Horizontal Scrollable Live Mini-Preview Carousel */}
      <div className="flex gap-2 overflow-x-auto pb-1 snap-x sm:grid sm:grid-cols-6 sm:overflow-visible">
        {filterChoices.map((fc) => {
          const active = currentFilter === fc.id;
          const thumb = filterThumbs[fc.id];
          const defaults = getFilterPresetDefaults(fc.id);
          return (
            <button
              key={fc.id}
              type="button"
              onClick={() => {
                triggerHaptic(10);
                onUpdateActivePage({
                  filter: fc.id,
                  intensity: defaults.intensity,
                  brightness: defaults.brightness,
                  contrast: defaults.contrast,
                  sharpness: defaults.sharpness,
                });
              }}
              className="kagoj-bx apple-tactile active:scale-[0.96] transition-transform duration-150 shrink-0 w-[76px] sm:w-auto snap-start rounded-xl p-1.5 flex flex-col items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: active ? tokens.accentSoft : tokens.cardAlt,
                color: active ? tokens.accent : tokens.text,
                borderColor: active ? tokens.accentBorder : tokens.inkBorder,
                borderTopColor: active ? tokens.accentBorder : tokens.specularBorderTop,
                boxShadow: liteMode ? 'none' : tokens.ambientShadowSm,
              }}
            >
              <div
                className="w-full h-11 sm:h-12 rounded-lg overflow-hidden bg-white border flex items-center justify-center"
                style={{ borderColor: tokens.inkBorder }}
              >
                {thumb ? (
                  <img
                    src={thumb}
                    alt=""
                    className="w-full h-full object-contain bg-white"
                  />
                ) : (
                  <span className="text-[10px] font-medium text-neutral-400">...</span>
                )}
              </div>
              <span className="text-[10px] font-medium leading-[1.6] py-0.5 w-full text-center px-0.5 break-words">
                {fc.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Collapsible Manual Adjust Drawer */}
      {fineTuneOpen && activePage && (
        <div
          className="rounded-xl p-3 space-y-3 border"
          style={{ backgroundColor: tokens.cardAlt, borderColor: tokens.inkBorder }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium">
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
              className="text-[11px] font-medium underline cursor-pointer"
              style={{ color: tokens.muted }}
            >
              {lang === 'bn' ? 'রিসেট' : 'Reset'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block space-y-1 text-xs font-medium">
              <div className="flex justify-between">
                <span>{lang === 'bn' ? 'ব্রাইটনেস' : 'Brightness'}</span>
                <span className="tabular-nums" style={{ color: tokens.muted }}>
                  {activePage.brightness}
                </span>
              </div>
              <input
                type="range"
                min={-40}
                max={40}
                value={activePage.brightness}
                onChange={(e) => onUpdateActivePage({ brightness: Number(e.target.value) })}
                className="w-full accent-emerald-600 cursor-pointer"
              />
            </label>

            <label className="block space-y-1 text-xs font-medium">
              <div className="flex justify-between">
                <span>{lang === 'bn' ? 'কনট্রাস্ট' : 'Contrast'}</span>
                <span className="tabular-nums" style={{ color: tokens.muted }}>
                  {activePage.contrast}
                </span>
              </div>
              <input
                type="range"
                min={-40}
                max={40}
                value={activePage.contrast}
                onChange={(e) => onUpdateActivePage({ contrast: Number(e.target.value) })}
                className="w-full accent-emerald-600 cursor-pointer"
              />
            </label>

            <label className="block space-y-1 text-xs font-medium">
              <div className="flex justify-between">
                <span>{lang === 'bn' ? 'শার্পনেস' : 'Sharpness'}</span>
                <span className="tabular-nums" style={{ color: tokens.muted }}>
                  {activePage.sharpness ?? 0}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={40}
                value={activePage.sharpness ?? 0}
                onChange={(e) => onUpdateActivePage({ sharpness: Number(e.target.value) })}
                className="w-full accent-emerald-600 cursor-pointer"
              />
            </label>
          </div>

          <div
            className="flex items-center justify-between gap-2 pt-2 border-t"
            style={{ borderColor: tokens.inkBorder }}
          >
            <span className="text-xs font-medium shrink-0">
              {lang === 'bn' ? 'PDF কোয়ালিটি' : 'PDF Quality'}
            </span>
            <div className="flex items-center gap-1.5">
              {(['low', 'medium', 'high'] as QualityPreset[]).map((q) => {
                const active = quality === q;
                return (
                  <button
                    key={q}
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      onChangeQuality(q);
                    }}
                    className="active:scale-[0.96] transition-transform duration-150 py-1.5 px-3 rounded-lg text-xs font-medium leading-[1.6] border cursor-pointer capitalize"
                    style={{
                      backgroundColor: active ? tokens.accentSoft : tokens.card,
                      color: active ? tokens.accent : tokens.text,
                      borderColor: active ? tokens.accentBorder : tokens.inkBorder,
                    }}
                  >
                    {q}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
