import React, { useRef } from 'react';
import { Folder, Home, ImagePlus, LayoutGrid, ScanLine, User, X } from 'lucide-react';
import type { AppTab, Lang } from '../types/kagoj';
import { COPY, type ThemeTokens } from '../utils/themeTokens';

interface FloatingDockProps {
  tokens: ThemeTokens;
  liteMode: boolean;
  lang: Lang;
  activeTab: AppTab;
  showMultiPageTip?: boolean;
  onDismissMultiPageTip?: () => void;
  onSelectTab: (tab: AppTab) => void;
  onOpenScan: () => void;
  onImportFiles: (files: FileList) => void;
}

export const FloatingDock: React.FC<FloatingDockProps> = ({
  tokens,
  liteMode,
  lang,
  activeTab,
  showMultiPageTip = false,
  onDismissMultiPageTip,
  onSelectTab,
  onOpenScan,
  onImportFiles,
}) => {
  const t = COPY[lang];
  const quickImportRef = useRef<HTMLInputElement>(null);

  const tabs: Array<{ id: AppTab; label: string; Icon: React.ElementType }> = [
    { id: 'home', label: t.navHome, Icon: Home },
    { id: 'files', label: t.navFiles, Icon: Folder },
    { id: 'tools', label: t.navTools, Icon: LayoutGrid },
    { id: 'profile', label: t.navProfile, Icon: User },
  ];

  return (
    <div className="md:hidden fixed bottom-2.5 left-3 right-3 z-30 mx-auto max-w-[430px] flex flex-col items-center gap-2 pointer-events-none">
      {/* First-time inline tooltip above Scan Now CTA */}
      {showMultiPageTip && activeTab === 'home' && (
        <div
          role="status"
          className="pointer-events-auto kagoj-bx rounded-2xl px-3.5 py-2 flex items-center gap-2 text-xs font-bold max-w-[330px]"
          style={{
            backgroundColor: '#111111',
            color: tokens.lime,
            borderColor: tokens.lime,
            boxShadow: liteMode ? 'none' : `3px 3px 0 ${tokens.pink}`,
          }}
        >
          <span className="leading-snug flex-1">{t.tipHomeMultiPage}</span>
          {onDismissMultiPageTip && (
            <button
              type="button"
              onClick={onDismissMultiPageTip}
              aria-label={t.actionClose}
              className="shrink-0 h-7 px-2 rounded-full inline-flex items-center gap-1 text-[11px] font-bold bg-white/15 text-white cursor-pointer"
            >
              <X size={12} />
              <span>{t.actionClose}</span>
            </button>
          )}
        </div>
      )}

      {/* Floating Thumb-Zone Primary Action Bar: Scan Now + Gallery/PDF */}
      <div className="pointer-events-auto flex items-center justify-center gap-2 w-full">
        <button
          type="button"
          onClick={() => {
            onDismissMultiPageTip?.();
            onOpenScan();
          }}
          className="kagoj-bx kagoj-bx-press min-h-[46px] px-5 rounded-full inline-flex items-center justify-center gap-2 text-sm font-bold cursor-pointer whitespace-nowrap"
          style={{
            backgroundColor: tokens.lime,
            color: '#111111',
            borderColor: tokens.inkBorder,
            boxShadow: liteMode ? 'none' : `4px 4px 0 ${tokens.shadowColor}`,
          }}
        >
          <ScanLine size={18} strokeWidth={2.5} />
          <span>{t.scanNow}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onDismissMultiPageTip?.();
            quickImportRef.current?.click();
          }}
          className="kagoj-bx kagoj-bx-press min-h-[46px] px-4 rounded-full inline-flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer whitespace-nowrap"
          style={{
            backgroundColor: tokens.card,
            color: tokens.text,
            borderColor: tokens.inkBorder,
            boxShadow: liteMode ? 'none' : `4px 4px 0 ${tokens.shadowColor}`,
          }}
        >
          <ImagePlus size={16} strokeWidth={2.3} />
          <span>{t.galleryPdfCta}</span>
        </button>

        <input
          ref={quickImportRef}
          type="file"
          accept="image/*,application/pdf"
          multiple
          aria-label={t.galleryPdfCta}
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onImportFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />
      </div>

      {/* 4-Tab Labeled Bottom Navigation */}
      <nav
        aria-label="Mobile navigation dock"
        className="pointer-events-auto w-full rounded-[22px] p-1.5 grid grid-cols-4 gap-1"
        style={{
          backgroundColor: tokens.dockBg,
          border: `2px solid ${tokens.inkBorder}`,
          boxShadow: liteMode ? 'none' : `4px 4px 0 ${tokens.dockShadow}`,
        }}
      >
        {tabs.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={active ? 'page' : undefined}
              className="min-h-[46px] rounded-[16px] flex flex-col items-center justify-center gap-0.5 px-1 cursor-pointer transition-transform active:scale-95"
              style={{
                backgroundColor: active ? tokens.lime : 'transparent',
                color: active ? '#111111' : '#FFFFFF',
              }}
            >
              <Icon size={18} strokeWidth={2.3} />
              <span className="text-[11px] font-bold leading-none whitespace-nowrap">
                {label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
