import React from 'react';
import { Moon, Scan, Sun } from 'lucide-react';
import type { AppTab, Lang } from '../types/kagoj';
import { COPY, type ThemeTokens } from '../utils/themeTokens';

interface TopHeaderProps {
  tokens: ThemeTokens;
  darkMode: boolean;
  liteMode: boolean;
  lang: Lang;
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onOpenScan: () => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  tokens,
  darkMode,
  liteMode,
  lang,
  activeTab,
  onSelectTab,
  onToggleLang,
  onToggleTheme,
  onOpenScan,
}) => {
  const t = COPY[lang];

  const navItems: Array<{ id: AppTab; label: string }> = [
    { id: 'home', label: t.navHome },
    { id: 'files', label: t.navFiles },
    { id: 'tools', label: t.navTools },
    { id: 'profile', label: t.navProfile },
  ];

  return (
    <header
      className="sticky top-0 z-30 border-b backdrop-blur-md"
      style={{
        backgroundColor: darkMode ? 'rgba(14,14,19,0.88)' : 'rgba(243,239,228,0.9)',
        borderColor: tokens.inkBorder,
      }}
    >
      <div className="mx-auto max-w-6xl px-4 md:px-6 h-14 md:h-16 flex items-center justify-between gap-4 md:gap-8">
        {/* Zone 1: Brand mark */}
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          className="flex items-center gap-2.5 cursor-pointer shrink-0 whitespace-nowrap"
          aria-label="Kagoj Home"
        >
          <span
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={{
              backgroundColor: '#111111',
              border: `2px solid ${tokens.inkBorder}`,
            }}
          >
            <Scan size={20} color={tokens.lime} strokeWidth={2.5} />
          </span>
          <span
            className="text-2xl font-bold tracking-tight whitespace-nowrap"
            style={{ color: tokens.text }}
          >
            {t.brand}
          </span>
        </button>

        {/* Zone 2: Desktop single-line navigation */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className="min-h-10 px-2 text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 transition-opacity hover:opacity-80 relative"
                style={{ color: tokens.text }}
              >
                {item.label}
                {active && (
                  <span
                    className="absolute left-1 right-1 bottom-0.5 h-1 rounded-full"
                    style={{ backgroundColor: tokens.lime }}
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Quick Actions (Lang + Theme + Desktop Scan CTA) */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onToggleLang}
            aria-label="Switch language"
            className="kagoj-bx kagoj-bx-press h-10 px-3.5 rounded-full text-xs md:text-sm font-bold cursor-pointer whitespace-nowrap shrink-0"
            style={{
              backgroundColor: tokens.card,
              color: tokens.text,
              borderColor: tokens.inkBorder,
              boxShadow: liteMode ? 'none' : `2px 2px 0 ${tokens.shadowColor}`,
            }}
          >
            {t.langButton}
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={darkMode ? 'Switch to paper light mode' : 'Switch to ink dark mode'}
            className="kagoj-bx kagoj-bx-press h-10 px-3 rounded-full inline-flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer shrink-0 whitespace-nowrap"
            style={{
              backgroundColor: tokens.sun,
              color: '#111111',
              borderColor: tokens.inkBorder,
              boxShadow: liteMode ? 'none' : `2px 2px 0 ${tokens.shadowColor}`,
            }}
          >
            {darkMode ? <Sun size={16} strokeWidth={2.5} /> : <Moon size={16} strokeWidth={2.5} />}
            <span>{darkMode ? t.themeLightShort : t.themeDarkShort}</span>
          </button>

          <button
            type="button"
            onClick={onOpenScan}
            className="hidden md:inline-flex items-center gap-2 h-10 px-4 rounded-full text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 transition-transform active:translate-y-0.5"
            style={{
              backgroundColor: '#111111',
              color: tokens.lime,
              border: `2px solid ${tokens.inkBorder}`,
              boxShadow: liteMode ? 'none' : `3px 3px 0 ${tokens.pink}`,
            }}
          >
            <Scan size={16} strokeWidth={2.5} />
            {t.scanNow}
          </button>
        </div>
      </div>
    </header>
  );
};
