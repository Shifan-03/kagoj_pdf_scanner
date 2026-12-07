import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  Check,
  Edit3,
  FilePlus2,
  FileScan,
  FileText,
  ImagePlus,
  Layers,
  Loader2,
  Lock,
  Minimize2,
  MoreVertical,
  Share2,
  Sliders,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { DocRecord, Lang, ToolType } from '../types/kagoj';
import { triggerHaptic } from '../utils/haptics';
import { GlassSpotlightCard } from './GlassSpotlightCard';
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
  onOpenShareOptions?: (doc: DocRecord) => void;
  sharingDocId?: string | null;
  onFilterDoc?: (doc: DocRecord) => void;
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
  onOpenShareOptions,
  sharingDocId,
  onFilterDoc,
  onRenameDoc,
  onAddPageToDoc,
  onDeleteDoc,
}) => {
  const t = COPY[lang];
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [heroPreviewMode, setHeroPreviewMode] = useState<'after' | 'before'>('after');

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
    Icon: React.ElementType;
    onClick: () => void;
  }> = [
    {
      id: 'scan',
      title: t.qaScanNotes,
      sub: t.qaScanNotesSub,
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
      Icon: Layers,
      onClick: () => onOpenTool('merge'),
    },
    {
      id: 'compress',
      title: t.qaCompress,
      sub: t.qaCompressSub,
      Icon: Minimize2,
      onClick: () => onOpenTool('compress'),
    },
  ];

  return (
    <div className="space-y-9 relative">
      {/* Executive Split Hero Showcase */}
      <section className="relative z-10 grid grid-cols-1 md:grid-cols-12 gap-6 lg:gap-10 items-center pt-1">
        {/* Left: Status Pill, Confident Headline & Tactile CTAs */}
        <div className="md:col-span-7 space-y-4">
          <div
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-[11px] font-medium tracking-[0.06em] uppercase leading-[1.6] ${
              liteMode ? '' : 'backdrop-blur-xl'
            }`}
            style={{
              backgroundColor: tokens.card,
              color: tokens.muted,
              borderColor: tokens.inkBorder,
              borderTopColor: tokens.specularBorderTop,
              boxShadow: liteMode ? 'none' : tokens.ambientShadowSm,
            }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ backgroundColor: tokens.accent }}
              aria-hidden="true"
            />
            <span>{t.noAdsTag}</span>
          </div>

          <h1
            className={`text-3xl sm:text-4xl lg:text-[42px] font-semibold tracking-[-0.025em] text-balance py-1.5 ${
              lang === 'bn' ? 'leading-[1.38]' : 'leading-[1.22]'
            }`}
            style={{ color: tokens.text }}
          >
            {t.heroTitleBefore}{' '}
            <span className="bg-gradient-to-r from-emerald-600 to-teal-500 dark:from-emerald-400 dark:to-emerald-300 bg-clip-text text-transparent py-1.5 -my-1.5 inline-block leading-[1.4]">
              {t.heroTitleHighlight}
            </span>{' '}
            {t.heroTitleAfter}
          </h1>

          <p
            className={`text-sm sm:text-base max-w-xl ${
              lang === 'bn' ? 'leading-[1.65]' : 'leading-relaxed'
            }`}
            style={{ color: tokens.muted }}
          >
            {t.heroSub}
          </p>

          {/* Primary Action Pair (Mobile + Desktop) with Inner Top Gloss & 48px Touch Targets */}
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                onDismissMultiPageTip();
                onOpenCameraScan();
              }}
              className="kagoj-bx apple-tactile active:scale-[0.96] transition-transform duration-150 min-h-[48px] px-5 py-2.5 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-semibold leading-[1.6] cursor-pointer whitespace-nowrap flex-1 sm:flex-none"
              style={{
                background: tokens.ctaBg,
                color: tokens.accentText,
                borderColor: tokens.accent,
                boxShadow: liteMode ? 'none' : tokens.ctaShadow,
              }}
            >
              <Camera size={17} strokeWidth={1.75} />
              <span>{t.scanNow}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                onDismissMultiPageTip();
                fileInputRef.current?.click();
              }}
              className={`kagoj-bx apple-tactile active:scale-[0.96] transition-transform duration-150 min-h-[48px] px-4 py-2.5 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-medium leading-[1.6] cursor-pointer whitespace-nowrap flex-1 sm:flex-none ${
                liteMode ? '' : 'backdrop-blur-2xl'
              }`}
              style={{
                backgroundColor: tokens.card,
                color: tokens.text,
                borderColor: tokens.inkBorder,
                borderTopColor: tokens.specularBorderTop,
                boxShadow: liteMode ? 'none' : tokens.ambientShadowSm,
              }}
            >
              <ImagePlus size={17} strokeWidth={1.75} style={{ color: tokens.muted }} />
              <span>{t.galleryPdfCta}</span>
            </button>
          </div>
        </div>

        {/* Right / Mobile Compact Showcase: Live Before/After Document Preview Stage */}
        <div className="md:col-span-5">
          <GlassSpotlightCard
            liteMode={liteMode}
            className={`w-full text-left kagoj-bx kagoj-ceramic-hover rounded-2xl p-3.5 sm:p-5 relative ${
              liteMode ? '' : 'backdrop-blur-2xl'
            }`}
            style={{
              backgroundColor: tokens.card,
              borderColor: tokens.inkBorder,
              borderTopColor: tokens.specularBorderTop,
              boxShadow: liteMode ? 'none' : tokens.ambientShadow,
            }}
          >
            {/* Soft Studio Backlight */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-2xl overflow-hidden"
            >
              <div
                className="absolute -top-12 -right-12 w-44 h-44 rounded-full blur-2xl opacity-35"
                style={{ backgroundColor: tokens.accentSoft }}
              />
            </div>

            {/* Top Interactive Before / After Comparison Switch */}
            <div className="mb-3 flex items-center justify-between gap-2 relative z-10">
              <span className="text-[11px] font-medium leading-[1.6]" style={{ color: tokens.muted }}>
                {lang === 'bn' ? 'লাইভ ডকুমেন্ট প্রিভিউ' : 'Live Before / After'}
              </span>
              <div
                role="group"
                aria-label={lang === 'bn' ? 'আগে এবং পরে প্রিভিউ' : 'Before and After preview'}
                className="inline-flex items-center p-0.5 rounded-xl border"
                style={{ backgroundColor: tokens.cardAlt, borderColor: tokens.inkBorder }}
              >
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setHeroPreviewMode('before');
                  }}
                  className="active:scale-[0.96] transition-transform duration-150 px-2.5 py-1 rounded-lg text-[11px] font-medium leading-[1.6] cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: heroPreviewMode === 'before' ? tokens.cardSolid : 'transparent',
                    color: heroPreviewMode === 'before' ? tokens.text : tokens.muted,
                  }}
                >
                  {lang === 'bn' ? 'আগে (Raw)' : 'Before'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setHeroPreviewMode('after');
                  }}
                  className="active:scale-[0.96] transition-transform duration-150 px-2.5 py-1 rounded-lg text-[11px] font-semibold leading-[1.6] cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: heroPreviewMode === 'after' ? tokens.accentSoft : 'transparent',
                    color: heroPreviewMode === 'after' ? tokens.accent : tokens.muted,
                  }}
                >
                  {lang === 'bn' ? 'ম্যাজিক প্রো' : 'After'}
                </button>
              </div>
            </div>

            {/* Crisp Mini A4 Page Sheet (Tap to Scan) */}
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                onDismissMultiPageTip();
                onOpenCameraScan();
              }}
              aria-label={t.scanNow}
              className="w-full text-left block relative mx-auto rounded-xl p-3 sm:p-4 border overflow-hidden cursor-pointer active:scale-[0.98] transition-transform duration-200"
              style={{
                backgroundColor: heroPreviewMode === 'before' ? '#ECE5D5' : '#FFFFFF',
                borderColor:
                  heroPreviewMode === 'before'
                    ? 'rgba(120, 113, 108, 0.28)'
                    : 'rgba(15, 23, 42, 0.08)',
                boxShadow: liteMode
                  ? 'none'
                  : '0 2px 6px rgba(15, 23, 42, 0.05), 0 16px 32px -6px rgba(15, 23, 42, 0.10)',
              }}
            >
              {/* Raw shadow gradient in Before mode */}
              {heroPreviewMode === 'before' && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(135deg, rgba(68, 64, 60, 0.26) 0%, rgba(120, 113, 108, 0.08) 55%, rgba(41, 37, 36, 0.22) 100%)',
                  }}
                />
              )}

              {/* Animated Optical Scan Line (After / Magic Pro mode) */}
              {!liteMode && heroPreviewMode === 'after' && (
                <div
                  aria-hidden="true"
                  className="kagoj-scan-line pointer-events-none absolute inset-x-0 top-0 h-8 z-10"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(16, 185, 129, 0) 0%, rgba(16, 185, 129, 0.16) 82%, rgba(16, 185, 129, 0.65) 100%)',
                    borderBottom: '1.5px solid rgba(16, 185, 129, 0.78)',
                  }}
                />
              )}

              {/* Subtle Optical Corner Anchors */}
              <span
                aria-hidden="true"
                className={`absolute top-2.5 left-2.5 w-2.5 h-2.5 border-t-2 border-l-2 rounded-tl-[2px] ${
                  heroPreviewMode === 'before' ? 'border-amber-600/60' : 'border-emerald-500/70'
                }`}
              />
              <span
                aria-hidden="true"
                className={`absolute top-2.5 right-2.5 w-2.5 h-2.5 border-t-2 border-r-2 rounded-tr-[2px] ${
                  heroPreviewMode === 'before' ? 'border-amber-600/60' : 'border-emerald-500/70'
                }`}
              />
              <span
                aria-hidden="true"
                className={`absolute bottom-2.5 left-2.5 w-2.5 h-2.5 border-b-2 border-l-2 rounded-bl-[2px] ${
                  heroPreviewMode === 'before' ? 'border-amber-600/60' : 'border-emerald-500/70'
                }`}
              />
              <span
                aria-hidden="true"
                className={`absolute bottom-2.5 right-2.5 w-2.5 h-2.5 border-b-2 border-r-2 rounded-br-[2px] ${
                  heroPreviewMode === 'before' ? 'border-amber-600/60' : 'border-emerald-500/70'
                }`}
              />

              {/* Crisp Note Content Mockup */}
              <div
                className={`space-y-2.5 sm:space-y-3 px-1.5 py-0.5 transition-transform duration-200 ${
                  heroPreviewMode === 'before' ? '-rotate-1 opacity-75' : 'rotate-0 opacity-100'
                }`}
              >
                <div className="flex items-center justify-between gap-2 pb-1.5 sm:pb-2 border-b border-slate-200/70">
                  <div className="space-y-1">
                    <div
                      className={`h-2 sm:h-2.5 w-24 sm:w-28 rounded-full ${
                        heroPreviewMode === 'before' ? 'bg-stone-600/70' : 'bg-slate-800/85'
                      }`}
                    />
                    <div className="h-1.5 w-14 sm:w-16 rounded-full bg-slate-400/70" />
                  </div>
                  <span
                    className={`text-[10px] font-semibold tracking-wider uppercase px-2 py-0.5 rounded-md tabular-nums border ${
                      heroPreviewMode === 'before'
                        ? 'text-stone-700 bg-stone-200/80 border-stone-400/50'
                        : 'text-emerald-700 bg-emerald-50 border-emerald-200/80'
                    }`}
                  >
                    A4
                  </span>
                </div>

                <div className="space-y-1.5 sm:space-y-2">
                  <div
                    className={`h-1.5 w-full rounded-full ${
                      heroPreviewMode === 'before' ? 'bg-stone-500/45' : 'bg-slate-200'
                    }`}
                  />
                  <div
                    className={`h-1.5 w-[92%] rounded-full ${
                      heroPreviewMode === 'before' ? 'bg-stone-500/45' : 'bg-slate-200'
                    }`}
                  />
                  <div
                    className={`h-1.5 w-[84%] rounded-full hidden sm:block ${
                      heroPreviewMode === 'before' ? 'bg-stone-500/45' : 'bg-slate-200'
                    }`}
                  />
                </div>

                <div
                  className={`rounded-lg border px-2.5 py-1.5 sm:py-2 space-y-1.5 ${
                    heroPreviewMode === 'before'
                      ? 'bg-stone-400/20 border-stone-500/30'
                      : 'bg-emerald-50/75 border-emerald-200/60'
                  }`}
                >
                  <div
                    className={`h-1.5 w-20 sm:w-24 rounded-full ${
                      heroPreviewMode === 'before' ? 'bg-stone-600/55' : 'bg-emerald-700/70'
                    }`}
                  />
                  <div
                    className={`h-1.5 w-[88%] rounded-full ${
                      heroPreviewMode === 'before' ? 'bg-stone-500/35' : 'bg-emerald-600/35'
                    }`}
                  />
                </div>
              </div>
            </button>

            {/* Bottom Stage Caption & Magic Pro Badge */}
            <div className="mt-3 flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium leading-[1.6] py-0.5" style={{ color: tokens.muted }}>
                {heroPreviewMode === 'before'
                  ? lang === 'bn'
                    ? 'ছায়া ও বাঁকা ছবি'
                    : 'Raw shadow & skew'
                  : lang === 'bn'
                  ? 'অটো ক্রপ ও পরিষ্কার কাগজ'
                  : 'Auto-cropped · Crisp ink'}
              </span>
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold leading-[1.6] shrink-0"
                style={{
                  backgroundColor: tokens.accentSoft,
                  color: tokens.accent,
                  borderColor: tokens.accentBorder,
                }}
              >
                <Sparkles size={11} strokeWidth={1.75} />
                <span>Magic Pro · 300 DPI</span>
              </span>
            </div>
          </GlassSpotlightCard>
        </div>
      </section>

      {/* First-Time Inline Tooltip Guide (Desktop & Tablet) */}
      {showMultiPageTip && (
        <div
          role="status"
          className={`hidden md:flex kagoj-bx rounded-xl px-4 py-3 items-center justify-between gap-3 ${
            liteMode ? '' : 'backdrop-blur-2xl'
          }`}
          style={{
            backgroundColor: tokens.card,
            color: tokens.text,
            borderColor: tokens.inkBorder,
            borderTopColor: tokens.specularBorderTop,
            boxShadow: liteMode ? 'none' : tokens.ambientShadowSm,
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: tokens.accent }}
              aria-hidden="true"
            />
            <p className="text-sm font-medium leading-[1.65]">{t.tipHomeMultiPage}</p>
          </div>
          <button
            type="button"
            onClick={onDismissMultiPageTip}
            className="apple-tactile px-3 py-1.5 rounded-lg text-xs font-medium leading-[1.6] inline-flex items-center gap-1 cursor-pointer shrink-0"
            style={{ backgroundColor: tokens.iconBg, color: tokens.muted }}
          >
            <X size={13} strokeWidth={1.75} />
            <span>{t.actionClose}</span>
          </button>
        </div>
      )}

      {/* 4 Clean Bento Quick Action Cards with Cursor Spotlight */}
      <section className="space-y-3.5" aria-labelledby="quick-actions-heading">
        <h2
          id="quick-actions-heading"
          className="text-base sm:text-lg font-semibold tracking-[-0.02em] leading-[1.38] py-0.5"
          style={{ color: tokens.text }}
        >
          {t.quickActionsHeading}
        </h2>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {quickActions.map(({ id, title, sub, Icon, onClick }) => (
            <GlassSpotlightCard
              as="button"
              key={id}
              type="button"
              liteMode={liteMode}
              onClick={() => {
                triggerHaptic(10);
                onClick();
              }}
              className="kagoj-bx kagoj-ceramic-hover apple-tactile active:scale-[0.96] transition-transform duration-150 min-h-[72px] rounded-2xl p-3.5 sm:p-5 flex items-center gap-3 sm:gap-3.5 text-left cursor-pointer"
              style={{
                backgroundColor: tokens.card,
                color: tokens.text,
                borderColor: tokens.inkBorder,
                borderTopColor: tokens.specularBorderTop,
                boxShadow: liteMode ? 'none' : tokens.ambientShadow,
              }}
            >
              <span
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  background: tokens.iconGradientBg,
                  color: tokens.text,
                  border: `1px solid ${tokens.iconBorder}`,
                  boxShadow:
                    !tokens.isDark && !liteMode ? tokens.iconShadow : undefined,
                }}
              >
                <Icon size={19} strokeWidth={1.75} />
              </span>
              <span className="min-w-0 flex-1 overflow-x-clip">
                <span className="block text-sm sm:text-[15px] font-semibold leading-[1.6] py-0.5 tracking-[-0.01em] break-words">
                  {title}
                </span>
                <span
                  className="block text-xs leading-[1.6] py-0.5 break-words"
                  style={{ color: tokens.muted }}
                >
                  {sub}
                </span>
              </span>
            </GlassSpotlightCard>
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

      {/* Recent Scans List */}
      <section className="space-y-3.5" aria-labelledby="recent-scans-heading">
        <div className="flex items-center justify-between">
          <h2
            id="recent-scans-heading"
            className="text-base sm:text-lg font-semibold tracking-[-0.02em] leading-[1.38] py-0.5"
            style={{ color: tokens.text }}
          >
            {t.recentDocsHeading}
          </h2>
          {docs.length > 0 && (
            <button
              type="button"
              onClick={onSeeAllFiles}
              className="apple-tactile px-2.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium leading-[1.6] cursor-pointer transition-opacity hover:opacity-75 whitespace-nowrap"
              style={{ color: tokens.muted }}
            >
              {t.viewAllFiles}
            </button>
          )}
        </div>

        {recentDocs.length === 0 ? (
          <GlassSpotlightCard
            liteMode={liteMode}
            className="kagoj-bx kagoj-ceramic-hover rounded-2xl px-6 py-10 sm:py-12 text-center space-y-5"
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
              <FileScan size={22} strokeWidth={1.75} />
            </div>
            <div className="space-y-1.5 max-w-md mx-auto">
              <h3
                className="text-base sm:text-[17px] font-semibold tracking-[-0.015em] leading-[1.38] py-0.5"
                style={{ color: tokens.text }}
              >
                {t.emptyDocsTitle}
              </h3>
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
                  onDismissMultiPageTip();
                  onOpenCameraScan();
                }}
                className="kagoj-bx apple-tactile active:scale-[0.96] transition-transform duration-150 min-h-[48px] px-5 py-2.5 rounded-xl inline-flex items-center gap-2 text-sm font-semibold leading-[1.6] cursor-pointer whitespace-nowrap shrink-0"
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
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  onDismissMultiPageTip();
                  fileInputRef.current?.click();
                }}
                className="kagoj-bx apple-tactile active:scale-[0.96] transition-transform duration-150 min-h-[48px] px-4 py-2.5 rounded-xl inline-flex items-center gap-2 text-sm font-medium leading-[1.6] cursor-pointer whitespace-nowrap shrink-0"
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
            </div>
          </GlassSpotlightCard>
        ) : (
          <div className="space-y-3">
            {recentDocs.map((doc) => {
              const menuOpen = openMenuId === doc.id;
              const isRenaming = renamingId === doc.id;

              return (
                <GlassSpotlightCard
                  key={doc.id}
                  liteMode={liteMode}
                  className={`kagoj-bx kagoj-ceramic-hover apple-tactile relative rounded-2xl p-3.5 sm:p-4 flex items-center gap-3.5 ${
                    menuOpen ? 'z-30' : 'kagoj-list-item'
                  }`}
                  style={{
                    backgroundColor: tokens.card,
                    borderColor: tokens.inkBorder,
                    borderTopColor: tokens.specularBorderTop,
                    boxShadow: liteMode ? 'none' : tokens.ambientShadowSm,
                  }}
                >
                  {/* Document Thumbnail */}
                  <button
                    type="button"
                    onClick={() => onOpenDoc(doc)}
                    aria-label={`${t.actionOpen} ${doc.title}`}
                    className="w-11 h-14 shrink-0 rounded-lg overflow-hidden border relative cursor-pointer"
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
                      <div className="w-full h-full flex items-center justify-center">
                        <FileText size={18} strokeWidth={1.75} style={{ color: tokens.muted }} />
                      </div>
                    )}
                    {doc.isLocked && (
                      <span
                        className="absolute bottom-1 right-1 w-4 h-4 rounded flex items-center justify-center border"
                        style={{
                          backgroundColor: tokens.cardSolid,
                          borderColor: tokens.inkBorder,
                          color: tokens.muted,
                        }}
                      >
                        <Lock size={9} strokeWidth={1.75} />
                      </span>
                    )}
                  </button>

                  {/* Title + Clean Metadata */}
                  <div className="flex-1 min-w-0">
                    {isRenaming ? (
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
                        <button
                          type="button"
                          onClick={() => onOpenDoc(doc)}
                          className="text-left block w-full cursor-pointer group overflow-x-clip"
                        >
                          <p className="text-sm sm:text-[15px] font-semibold leading-[1.6] py-0.5 tracking-[-0.01em] break-words group-hover:underline">
                            {doc.title.replace(/\.pdf$/i, '')}
                          </p>
                        </button>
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

                  {/* Share + Filter + Quick Menu */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onFilterDoc && !doc.isLocked && (
                      <button
                        type="button"
                        onClick={() => onFilterDoc(doc)}
                        className="hidden sm:inline-flex kagoj-bx apple-tactile px-3 py-1.5 rounded-lg items-center gap-1.5 text-xs font-medium leading-[1.6] cursor-pointer whitespace-nowrap"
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
                      className="kagoj-bx apple-tactile px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium leading-[1.6] cursor-pointer whitespace-nowrap disabled:opacity-70"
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

                    <div className="relative">
                      <button
                        type="button"
                        aria-haspopup="menu"
                        aria-expanded={menuOpen}
                        aria-label={t.actionMore}
                        onClick={(e) => {
                          e.stopPropagation();
                          triggerHaptic(10);
                          setOpenMenuId((curr) => (curr === doc.id ? null : doc.id));
                        }}
                        className="kagoj-bx apple-tactile active:scale-[0.96] transition-transform duration-150 min-h-[40px] min-w-[40px] p-2.5 rounded-lg inline-flex items-center justify-center cursor-pointer"
                        style={{
                          backgroundColor: tokens.cardSolid,
                          color: tokens.muted,
                          borderColor: tokens.inkBorder,
                        }}
                      >
                        <MoreVertical size={15} strokeWidth={1.75} />
                      </button>

                      {menuOpen && (
                        <>
                          {/* Desktop / Tablet Anchored Popover */}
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
                                onOpenTool('compress', doc.id);
                              }}
                              className="w-full px-3 py-2 rounded-lg text-xs font-medium leading-[1.6] flex items-center gap-2.5 cursor-pointer hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-left"
                            >
                              <Minimize2 size={14} strokeWidth={1.75} style={{ color: tokens.muted }} />
                              <span>{t.actionCompress}</span>
                            </button>

                            {!doc.isLocked && (
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  triggerHaptic(10);
                                  setOpenMenuId(null);
                                  onAddPageToDoc(doc);
                                }}
                                className="w-full px-3 py-2 rounded-lg text-xs font-medium leading-[1.6] flex items-center gap-2.5 cursor-pointer hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-left"
                              >
                                <FilePlus2 size={14} strokeWidth={1.75} style={{ color: tokens.muted }} />
                                <span>{t.actionAddPage}</span>
                              </button>
                            )}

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

                          {/* Mobile (< 640px) Native Glassmorphic Bottom Sheet (Portaled to escape card blur/transform) */}
                          {typeof document !== 'undefined' &&
                            createPortal(
                              <div
                                className="sm:hidden fixed inset-0 z-50 flex items-end bg-black/55 backdrop-blur-sm"
                                onClick={() => setOpenMenuId(null)}
                              >
                            <div
                              role="menu"
                              onClick={(e) => e.stopPropagation()}
                              className={`kagoj-bx kagoj-sheet-enter w-full rounded-t-3xl px-4 pt-3 space-y-1.5 border-t ${
                                liteMode ? '' : 'backdrop-blur-2xl backdrop-saturate-150'
                              }`}
                              style={{
                                backgroundColor: tokens.cardSolid,
                                color: tokens.text,
                                borderColor: tokens.inkBorder,
                                borderTopColor: tokens.specularBorderTop,
                                paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))',
                              }}
                            >
                              <div
                                className="w-10 h-1.5 rounded-full mx-auto mb-2"
                                style={{ backgroundColor: tokens.inkBorder }}
                                aria-hidden="true"
                              />
                              <div className="px-2 pb-2 border-b" style={{ borderColor: tokens.inkBorder }}>
                                <p className="text-sm font-semibold leading-[1.6] break-words">
                                  {doc.title.replace(/\.pdf$/i, '')}
                                </p>
                              </div>

                              {onOpenShareOptions && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    triggerHaptic(10);
                                    setOpenMenuId(null);
                                    onOpenShareOptions(doc);
                                  }}
                                  className="w-full min-h-[48px] px-3 py-2.5 rounded-xl text-sm font-medium leading-[1.6] flex items-center gap-3 cursor-pointer active:scale-[0.96] transition-transform duration-150 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-left"
                                >
                                  <Share2 size={16} strokeWidth={1.75} style={{ color: tokens.accent }} />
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
                                  className="w-full min-h-[48px] px-3 py-2.5 rounded-xl text-sm font-medium leading-[1.6] flex items-center gap-3 cursor-pointer active:scale-[0.96] transition-transform duration-150 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-left"
                                >
                                  <Sliders size={16} strokeWidth={1.75} style={{ color: tokens.muted }} />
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
                                className="w-full min-h-[48px] px-3 py-2.5 rounded-xl text-sm font-medium leading-[1.6] flex items-center gap-3 cursor-pointer active:scale-[0.96] transition-transform duration-150 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-left"
                              >
                                <Edit3 size={16} strokeWidth={1.75} style={{ color: tokens.muted }} />
                                <span>{t.actionRename}</span>
                              </button>

                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  triggerHaptic(10);
                                  setOpenMenuId(null);
                                  onOpenTool('compress', doc.id);
                                }}
                                className="w-full min-h-[48px] px-3 py-2.5 rounded-xl text-sm font-medium leading-[1.6] flex items-center gap-3 cursor-pointer active:scale-[0.96] transition-transform duration-150 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-left"
                              >
                                <Minimize2 size={16} strokeWidth={1.75} style={{ color: tokens.muted }} />
                                <span>{t.actionCompress}</span>
                              </button>

                              {!doc.isLocked && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    triggerHaptic(10);
                                    setOpenMenuId(null);
                                    onAddPageToDoc(doc);
                                  }}
                                  className="w-full min-h-[48px] px-3 py-2.5 rounded-xl text-sm font-medium leading-[1.6] flex items-center gap-3 cursor-pointer active:scale-[0.96] transition-transform duration-150 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-left"
                                >
                                  <FilePlus2 size={16} strokeWidth={1.75} style={{ color: tokens.muted }} />
                                  <span>{t.actionAddPage}</span>
                                </button>
                              )}

                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  triggerHaptic(10);
                                  setOpenMenuId(null);
                                  onDeleteDoc(doc);
                                }}
                                className="w-full min-h-[48px] px-3 py-2.5 rounded-xl text-sm font-medium leading-[1.6] flex items-center gap-3 cursor-pointer active:scale-[0.96] transition-transform duration-150 text-red-600 dark:text-red-400 hover:bg-red-500/10 text-left"
                              >
                                <Trash2 size={16} strokeWidth={1.75} />
                                <span>{t.actionDelete}</span>
                              </button>
                            </div>
                          </div>,
                              document.body
                            )}
                        </>
                      )}
                    </div>
                  </div>
                </GlassSpotlightCard>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
