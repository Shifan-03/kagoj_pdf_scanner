import React, { useState } from 'react';
import { ArrowRight, ShieldCheck, Sparkles, WifiOff } from 'lucide-react';
import type { Lang } from '../types/kagoj';
import { triggerHaptic } from '../utils/haptics';
import { COPY, type ThemeTokens } from '../utils/themeTokens';

interface OnboardingModalProps {
  tokens: ThemeTokens;
  liteMode: boolean;
  lang: Lang;
  onFinish: () => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  tokens,
  liteMode,
  lang,
  onFinish,
}) => {
  const [step, setStep] = useState(0);
  const t = COPY[lang];
  const slide = t.onboarding[step];
  const icons = [Sparkles, WifiOff, ShieldCheck];
  const SlideIcon = icons[step];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55 backdrop-blur-sm"
    >
      <div
        className={`kagoj-bx kagoj-sheet-enter w-full max-w-md rounded-t-3xl sm:rounded-2xl p-6 space-y-6 ${
          liteMode ? '' : 'backdrop-blur-2xl backdrop-saturate-150'
        }`}
        style={{
          backgroundColor: tokens.glassBg,
          color: tokens.text,
          borderColor: tokens.inkBorder,
          borderTopColor: tokens.specularBorderTop,
          boxShadow: liteMode ? 'none' : tokens.ambientShadow,
          paddingBottom: 'calc(1.5rem + env(safe-area-inset-bottom, 0px))',
        }}
      >
        <div
          className="w-10 h-1.5 rounded-full mx-auto sm:hidden -mt-2"
          style={{ backgroundColor: tokens.inkBorder }}
        />

        <div className="flex items-center justify-between">
          <span
            className="text-[11px] font-semibold uppercase tracking-[0.08em]"
            style={{ color: tokens.accent }}
          >
            {slide.badge}
          </span>
          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              onFinish();
            }}
            className="active:scale-[0.96] transition-transform duration-150 min-h-10 px-3 rounded-lg text-xs font-medium cursor-pointer transition-opacity hover:opacity-75"
            style={{ color: tokens.muted }}
          >
            {t.skip}
          </button>
        </div>

        <div
          className="kagoj-bx rounded-xl p-6 flex items-center justify-center h-40"
          style={{
            backgroundColor: tokens.cardAlt,
            borderColor: tokens.inkBorder,
          }}
        >
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center border"
            style={{
              backgroundColor: tokens.accentSoft,
              color: tokens.accent,
              borderColor: tokens.accentBorder,
            }}
          >
            <SlideIcon size={32} strokeWidth={1.75} />
          </div>
        </div>

        <div className="space-y-2">
          <h2
            id="onboarding-title"
            className="text-2xl font-semibold leading-tight tracking-[-0.02em]"
          >
            {slide.title}
          </h2>
          <p className="text-sm leading-relaxed" style={{ color: tokens.muted }}>
            {slide.body}
          </p>
        </div>

        <div className="flex items-center justify-between pt-1">
          <div className="flex items-center gap-2" aria-label={`Slide ${step + 1} of 3`}>
            {[0, 1, 2].map((i) => (
              <button
                key={i}
                type="button"
                aria-label={`Go to slide ${i + 1}`}
                onClick={() => setStep(i)}
                className="h-2 rounded-full transition-all duration-150 cursor-pointer"
                style={{
                  width: step === i ? 24 : 8,
                  backgroundColor: step === i ? tokens.accent : tokens.muted,
                  opacity: step === i ? 1 : 0.3,
                }}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              if (step < 2) setStep((s) => s + 1);
              else onFinish();
            }}
            className="kagoj-bx kagoj-bx-press active:scale-[0.96] transition-transform duration-150 min-h-[48px] px-5 rounded-full inline-flex items-center gap-2 text-sm font-semibold cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: tokens.accent,
              color: tokens.accentText,
              borderColor: tokens.accent,
              boxShadow: liteMode ? 'none' : tokens.ambientShadowSm,
            }}
          >
            <span>{step < 2 ? t.next : t.getStarted}</span>
            <ArrowRight size={16} strokeWidth={1.75} />
          </button>
        </div>
      </div>
    </div>
  );
};
