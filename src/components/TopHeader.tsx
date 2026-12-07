import React, { useEffect, useRef, useState } from 'react';
import { Eye, Moon, Scan, ShieldCheck, Sun, Users, WifiOff } from 'lucide-react';
import type { AppTab, Lang } from '../types/kagoj';
import type { CommunityCounterSnapshot } from '../utils/telemetryCounter';
import { COPY, type ThemeTokens } from '../utils/themeTokens';
import { GlassSpotlightCard } from './GlassSpotlightCard';

interface TopHeaderProps {
  tokens: ThemeTokens;
  darkMode: boolean;
  liteMode: boolean;
  lang: Lang;
  activeTab: AppTab;
  communityCounter: CommunityCounterSnapshot;
  onSelectTab: (tab: AppTab) => void;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onOpenScan: () => void;
}

function useRollingNumber(target: number, enabled: boolean, liteMode: boolean): number {
  const [display, setDisplay] = useState(enabled ? target : 0);
  const currentRef = useRef(enabled ? target : 0);

  useEffect(() => {
    if (!enabled) {
      currentRef.current = 0;
      setDisplay(0);
      return;
    }
    if (liteMode) {
      currentRef.current = target;
      setDisplay(target);
      return;
    }
    const start = currentRef.current;
    const diff = target - start;
    if (diff === 0) return;

    const duration = 650;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(start + diff * eased);
      currentRef.current = next;
      setDisplay(next);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, enabled, liteMode]);

  return display;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  tokens,
  darkMode,
  liteMode,
  lang,
  activeTab,
  communityCounter,
  onSelectTab,
  onToggleLang,
  onToggleTheme,
  onOpenScan,
}) => {
  const t = COPY[lang];
  const isLive = communityCounter.isOnline && communityCounter.backendConfigured;
  const animatedUsers = useRollingNumber(communityCounter.totalUniqueUsers, isLive, liteMode);
  const animatedVisits = useRollingNumber(communityCounter.totalVisits, isLive, liteMode);

  const numberFormatter = React.useMemo(
    () => new Intl.NumberFormat(lang === 'bn' ? 'bn-BD' : 'en-US'),
    [lang]
  );

  const navItems: Array<{ id: AppTab; label: string }> = [
    { id: 'home', label: t.navHome },
    { id: 'files', label: t.navFiles },
    { id: 'tools', label: t.navTools },
    { id: 'profile', label: t.navProfile },
  ];

  return (
    <header
      className={`sticky top-0 z-30 border-b transition-colors duration-200 ${
        liteMode ? '' : 'backdrop-blur-2xl backdrop-saturate-150'
      }`}
      style={{
        backgroundColor: tokens.glassBg,
        borderColor: tokens.inkBorder,
        paddingTop: 'env(safe-area-inset-top, 0px)',
      }}
    >
      <div className="mx-auto max-w-6xl px-4 md:px-6 min-h-14 md:min-h-16 py-2 flex items-center justify-between gap-4 md:gap-8">
        {/* Zone 1: Brand mark */}
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          className="flex items-center gap-2.5 cursor-pointer shrink-0 whitespace-nowrap group apple-tactile active:scale-[0.96] transition-transform duration-150 py-1.5"
          aria-label="Kagoj Home"
        >
          <span
            className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border transition-colors duration-200"
            style={{
              backgroundColor: tokens.accentSoft,
              borderColor: tokens.accentBorder,
              borderTopColor: tokens.specularBorderTop,
              boxShadow:
                !darkMode && !liteMode
                  ? 'inset 0 1px 0 rgba(255, 255, 255, 0.75), 0 1px 2px rgba(15, 23, 42, 0.04)'
                  : undefined,
            }}
          >
            <Scan size={17} strokeWidth={1.75} style={{ color: tokens.accent }} />
          </span>
          <span
            className="text-lg font-semibold tracking-[-0.02em] leading-[1.6] py-0.5 whitespace-nowrap"
            style={{ color: tokens.text }}
          >
            {t.brand}
          </span>
        </button>

        {/* Zone 2: Desktop single-line navigation */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1.5">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className="px-3.5 py-2 rounded-lg text-sm font-medium leading-[1.6] cursor-pointer whitespace-nowrap shrink-0 apple-tactile relative inline-flex items-center border"
                style={{
                  backgroundColor: active
                    ? darkMode
                      ? tokens.iconBg
                      : tokens.card
                    : 'transparent',
                  borderColor: active && !darkMode ? tokens.inkBorder : 'transparent',
                  boxShadow:
                    active && !darkMode && !liteMode ? tokens.ambientShadowSm : undefined,
                  color: active ? tokens.text : tokens.muted,
                }}
              >
                <span>{item.label}</span>
                {active && (
                  <span
                    className="ml-2 w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: tokens.accent }}
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Quick Actions (Lang + Theme + Desktop Scan CTA) */}
        <div className="flex items-center gap-2 shrink-0">
          <GlassSpotlightCard
            as="button"
            type="button"
            liteMode={liteMode}
            onClick={onToggleLang}
            aria-label="Switch language"
            className={`kagoj-bx kagoj-ceramic-hover apple-tactile px-3 py-1.5 rounded-lg text-xs font-medium leading-[1.6] cursor-pointer whitespace-nowrap shrink-0 ${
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
            {t.langButton}
          </GlassSpotlightCard>

          <GlassSpotlightCard
            as="button"
            type="button"
            liteMode={liteMode}
            onClick={onToggleTheme}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            className={`kagoj-bx kagoj-ceramic-hover apple-tactile px-3 py-1.5 rounded-lg inline-flex items-center justify-center gap-1.5 text-xs font-medium leading-[1.6] cursor-pointer shrink-0 whitespace-nowrap ${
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
            {darkMode ? (
              <Sun size={15} strokeWidth={1.75} style={{ color: tokens.muted }} />
            ) : (
              <Moon size={15} strokeWidth={1.75} style={{ color: tokens.muted }} />
            )}
            <span className="hidden sm:inline leading-[1.6]">
              {darkMode ? t.themeLightShort : t.themeDarkShort}
            </span>
          </GlassSpotlightCard>

          <button
            type="button"
            onClick={onOpenScan}
            className="hidden md:inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold leading-[1.6] cursor-pointer whitespace-nowrap shrink-0 apple-tactile"
            style={{
              background: tokens.ctaBg,
              color: tokens.accentText,
              boxShadow: liteMode ? 'none' : tokens.ctaShadow,
            }}
          >
            <Scan size={15} strokeWidth={1.75} />
            <span>{t.scanNow}</span>
          </button>
        </div>
      </div>

      {/* Corner glassmorphic live community counter pill */}
      <div className="mx-auto max-w-6xl px-4 md:px-6 pb-2.5 flex justify-end">
        {isLive ? (
          <GlassSpotlightCard
            role="status"
            aria-live="polite"
            title={t.counterLiveTooltip}
            liteMode={liteMode}
            className={`inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full text-[11px] font-medium leading-[1.6] border ${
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
            <span className="inline-flex items-center gap-1.5 shrink-0">
              <span className="relative flex h-1.5 w-1.5">
                {!liteMode && (
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                )}
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500" />
              </span>
              <span
                className="text-[10px] font-semibold tracking-wider uppercase leading-[1.6]"
                style={{ color: tokens.accent }}
              >
                {t.counterLive}
              </span>
            </span>

            <span
              className="h-3 w-px opacity-20 shrink-0"
              style={{ backgroundColor: tokens.text }}
              aria-hidden="true"
            />

            {communityCounter.isSyncing && !communityCounter.hasSyncedOnce ? (
              <span className="leading-[1.6]" style={{ color: tokens.muted }}>{t.counterSyncing}</span>
            ) : (
              <span className="inline-flex items-center gap-2 tabular-nums whitespace-nowrap leading-[1.6]">
                <span className="inline-flex items-center gap-1">
                  <Users size={12} strokeWidth={1.75} style={{ color: tokens.muted }} />
                  <span>
                    {numberFormatter.format(animatedUsers)} {t.counterScholarsUnit}
                  </span>
                </span>
                <span style={{ color: tokens.muted }} aria-hidden="true">
                  ·
                </span>
                <span className="inline-flex items-center gap-1">
                  <Eye size={12} strokeWidth={1.75} style={{ color: tokens.muted }} />
                  <span>
                    {numberFormatter.format(animatedVisits)} {t.counterVisitsUnit}
                  </span>
                </span>
              </span>
            )}

            <ShieldCheck
              size={12}
              strokeWidth={1.75}
              className="hidden sm:inline-block shrink-0"
              style={{ color: tokens.accent }}
              aria-hidden="true"
            />
          </GlassSpotlightCard>
        ) : (
          <GlassSpotlightCard
            role="status"
            title={t.counterOfflineTooltip}
            aria-label={t.counterOfflineTooltip}
            liteMode={liteMode}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[11px] font-medium leading-[1.6] border ${
              liteMode ? '' : 'backdrop-blur-2xl'
            }`}
            style={{
              backgroundColor: tokens.card,
              color: tokens.muted,
              borderColor: tokens.inkBorder,
              borderTopColor: tokens.specularBorderTop,
              boxShadow: liteMode ? 'none' : tokens.ambientShadowSm,
            }}
          >
            <WifiOff size={11} strokeWidth={1.75} />
            <span>{t.counterOffline}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[10px] leading-[1.6]">
              {lang === 'bn' ? 'অনলাইনে সিঙ্ক হবে' : 'Syncs when online'}
            </span>
          </GlassSpotlightCard>
        )}
      </div>
    </header>
  );
};
