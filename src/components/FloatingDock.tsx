import React from 'react';
import { Folder, Home, LayoutGrid, ScanLine, User, X } from 'lucide-react';
import type { AppTab, Lang } from '../types/kagoj';
import { triggerHaptic } from '../utils/haptics';
import { COPY, type ThemeTokens } from '../utils/themeTokens';
import { GlassSpotlightCard } from './GlassSpotlightCard';

interface FloatingDockProps {
  tokens: ThemeTokens;
  liteMode: boolean;
  lang: Lang;
  activeTab: AppTab;
  showMultiPageTip?: boolean;
  onDismissMultiPageTip?: () => void;
  onSelectTab: (tab: AppTab) => void;
  onOpenScan: () => void;
  onImportFiles?: (files: FileList) => void;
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
}) => {
  const t = COPY[lang];

  const leftTabs: Array<{ id: AppTab; label: string; Icon: React.ElementType }> = [
    { id: 'home', label: t.navHome, Icon: Home },
    { id: 'files', label: t.navFiles, Icon: Folder },
  ];

  const rightTabs: Array<{ id: AppTab; label: string; Icon: React.ElementType }> = [
    { id: 'tools', label: t.navTools, Icon: LayoutGrid },
    { id: 'profile', label: t.navProfile, Icon: User },
  ];

  const renderTabButton = ({ id, label, Icon }: { id: AppTab; label: string; Icon: React.ElementType }) => {
    const active = activeTab === id;
    return (
      <button
        key={id}
        type="button"
        onClick={() => {
          triggerHaptic(10);
          onSelectTab(id);
        }}
        aria-current={active ? 'page' : undefined}
        className="apple-tactile active:scale-[0.96] transition-transform duration-150 min-h-[48px] py-1.5 px-1 rounded-2xl flex flex-col items-center justify-center gap-0.5 cursor-pointer"
        style={{
          backgroundColor: active ? tokens.accentSoft : 'transparent',
          color: active ? tokens.accent : tokens.muted,
        }}
      >
        <Icon size={18} strokeWidth={active ? 2 : 1.75} />
        <span className="text-[10.5px] font-medium leading-[1.6] whitespace-nowrap">
          {label}
        </span>
      </button>
    );
  };

  return (
    <div
      className="md:hidden fixed left-3 right-3 z-30 mx-auto max-w-[440px] flex flex-col items-center gap-2 pointer-events-none"
      style={{ bottom: 'calc(0.65rem + env(safe-area-inset-bottom, 0px))' }}
    >
      {/* First-time inline tooltip above sculpted glass dock */}
      {showMultiPageTip && activeTab === 'home' && (
        <GlassSpotlightCard
          role="status"
          liteMode={liteMode}
          className={`pointer-events-auto kagoj-bx kagoj-sheet-enter rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5 text-xs font-medium max-w-[360px] ${
            liteMode ? '' : 'backdrop-blur-2xl backdrop-saturate-150'
          }`}
          style={{
            backgroundColor: tokens.dockGlassBg,
            color: tokens.text,
            borderColor: tokens.inkBorder,
            borderTopColor: tokens.specularBorderTop,
            boxShadow: liteMode ? 'none' : tokens.ambientShadow,
          }}
        >
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: tokens.accent }}
            aria-hidden="true"
          />
          <span className="leading-[1.65] flex-1">{t.tipHomeMultiPage}</span>
          {onDismissMultiPageTip && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                onDismissMultiPageTip();
              }}
              aria-label={t.actionClose}
              className="apple-tactile active:scale-[0.96] transition-transform duration-150 shrink-0 min-h-[36px] py-1.5 px-2.5 rounded-xl inline-flex items-center gap-1 text-[11px] font-medium leading-[1.6] cursor-pointer"
              style={{ backgroundColor: tokens.iconBg, color: tokens.muted }}
            >
              <X size={12} strokeWidth={1.75} />
              <span>{t.actionClose}</span>
            </button>
          )}
        </GlassSpotlightCard>
      )}

      {/* Sculpted Frosted-Glass Pill Dock with Tactile Center Scan Trigger */}
      <GlassSpotlightCard
        as="nav"
        aria-label="Mobile navigation dock"
        liteMode={liteMode}
        className={`pointer-events-auto w-full rounded-3xl p-1.5 grid grid-cols-5 items-center gap-1 border transition-colors duration-200 ${
          liteMode ? '' : 'backdrop-blur-2xl backdrop-saturate-150'
        }`}
        style={{
          backgroundColor: tokens.dockGlassBg,
          borderColor: tokens.inkBorder,
          borderTopColor: tokens.specularBorderTop,
          boxShadow: liteMode ? 'none' : tokens.ambientShadow,
        }}
      >
        {leftTabs.map(renderTabButton)}

        {/* Tactile Center Scan Trigger in Natural Android Thumb Zone */}
        <button
          type="button"
          onClick={() => {
            triggerHaptic(12);
            onDismissMultiPageTip?.();
            onOpenScan();
          }}
          aria-label={t.scanNow}
          className="apple-tactile active:scale-[0.96] transition-transform duration-150 -mt-2 min-h-[52px] px-2 py-1.5 rounded-2xl flex flex-col items-center justify-center gap-0.5 cursor-pointer border"
          style={{
            background: tokens.ctaBg,
            color: tokens.accentText,
            borderColor: tokens.accent,
            boxShadow: liteMode ? 'none' : tokens.ctaShadow,
          }}
        >
          <ScanLine size={20} strokeWidth={2} />
          <span className="text-[10.5px] font-semibold leading-[1.6] whitespace-nowrap">
            {lang === 'bn' ? 'স্ক্যান' : 'Scan'}
          </span>
        </button>

        {rightTabs.map(renderTabButton)}
      </GlassSpotlightCard>
    </div>
  );
};
