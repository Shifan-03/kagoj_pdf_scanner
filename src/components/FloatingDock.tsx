import React from 'react';
import { Folder, Home, LayoutGrid, ScanLine, User } from 'lucide-react';
import type { AppTab, Lang } from '../types/kagoj';
import { COPY, type ThemeTokens } from '../utils/themeTokens';

interface FloatingDockProps {
  tokens: ThemeTokens;
  liteMode: boolean;
  lang: Lang;
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onOpenScan: () => void;
}

export const FloatingDock: React.FC<FloatingDockProps> = ({
  tokens,
  liteMode,
  lang,
  activeTab,
  onSelectTab,
  onOpenScan,
}) => {
  const t = COPY[lang];

  const renderTabButton = (tab: AppTab, label: string, Icon: React.ElementType) => {
    const active = activeTab === tab;
    return (
      <button
        type="button"
        onClick={() => onSelectTab(tab)}
        aria-label={label}
        aria-current={active ? 'page' : undefined}
        className="w-11 h-11 rounded-full flex items-center justify-center cursor-pointer transition-transform active:scale-95"
        style={{
          backgroundColor: active ? tokens.lime : 'transparent',
          color: active ? '#111111' : '#FFFFFF',
        }}
      >
        <Icon size={21} strokeWidth={2.3} />
      </button>
    );
  };

  return (
    <nav
      aria-label="Mobile navigation dock"
      className="md:hidden fixed bottom-2.5 left-4 right-4 z-30 mx-auto max-w-[390px]"
    >
      <div
        className="h-14 rounded-full px-3 flex items-center justify-between"
        style={{
          backgroundColor: tokens.dockBg,
          border: `2px solid ${tokens.inkBorder}`,
          boxShadow: liteMode ? 'none' : `4px 4px 0 ${tokens.dockShadow}`,
        }}
      >
        {renderTabButton('home', t.navHome, Home)}
        {renderTabButton('files', t.navFiles, Folder)}

        <button
          type="button"
          onClick={onOpenScan}
          aria-label={t.navScan}
          className="w-14 h-14 -mt-4 rounded-full flex items-center justify-center cursor-pointer transition-transform active:scale-95 shrink-0"
          style={{
            backgroundColor: tokens.pink,
            color: '#111111',
            border: `3px solid ${tokens.canvas}`,
            boxShadow: liteMode ? 'none' : `0 4px 0 ${tokens.ink}`,
          }}
        >
          <ScanLine size={24} strokeWidth={2.5} />
        </button>

        {renderTabButton('tools', t.navTools, LayoutGrid)}
        {renderTabButton('profile', t.navProfile, User)}
      </div>
    </nav>
  );
};
