import React, { useState } from 'react';
import { ArrowRight, ShieldCheck, Sparkles, WifiOff } from 'lucide-react';
import type { Lang } from '../types/kagoj';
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
  const accents = [tokens.lime, tokens.sky, tokens.violet];
  const icons = [Sparkles, WifiOff, ShieldCheck];
  const SlideIcon = icons[step];
  const bg = accents[step];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
    >
      <div
        className="kagoj-bx w-full max-w-md rounded-[28px] p-6 space-y-6"
        style={{
          backgroundColor: tokens.card,
          color: tokens.text,
          borderColor: tokens.inkBorder,
          boxShadow: liteMode ? 'none' : `6px 6px 0 ${tokens.lime}`,
        }}
      >
        <div className="flex items-center justify-between">
          <span
            className="kagoj-bx px-3 py-1 rounded-full text-xs font-bold tracking-wide"
            style={{
              backgroundColor: bg,
              color: '#111111',
              borderColor: tokens.inkBorder,
            }}
          >
            {slide.badge}
          </span>
          <button
            type="button"
            onClick={onFinish}
            className="min-h-10 px-3 text-sm font-bold cursor-pointer hover:opacity-75"
            style={{ color: tokens.muted }}
          >
            {t.skip}
          </button>
        </div>

        <div
          className="kagoj-bx rounded-[24px] p-6 flex items-center justify-center h-40"
          style={{
            backgroundColor: bg,
            borderColor: tokens.inkBorder,
            boxShadow: liteMode ? 'none' : `4px 4px 0 ${tokens.shadowColor}`,
          }}
        >
          <div
            className="w-20 h-20 rounded-2xl flex items-center justify-center"
            style={{
              backgroundColor: '#111111',
              color: bg,
            }}
          >
            <SlideIcon size={40} strokeWidth={2.2} />
          </div>
        </div>

        <div className="space-y-2">
          <h2 id="onboarding-title" className="text-2xl font-bold leading-tight tracking-tight">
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
                className="h-2.5 rounded-full transition-all cursor-pointer"
                style={{
                  width: step === i ? 28 : 10,
                  backgroundColor: step === i ? tokens.pink : tokens.muted,
                  opacity: step === i ? 1 : 0.35,
                }}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              if (step < 2) setStep((s) => s + 1);
              else onFinish();
            }}
            className="kagoj-bx kagoj-bx-press h-12 px-5 rounded-full inline-flex items-center gap-2 text-sm font-bold cursor-pointer"
            style={{
              backgroundColor: '#111111',
              color: tokens.lime,
              borderColor: tokens.inkBorder,
              boxShadow: liteMode ? 'none' : `3px 3px 0 ${tokens.pink}`,
            }}
          >
            {step < 2 ? t.next : t.getStarted}
            <ArrowRight size={17} strokeWidth={2.5} />
          </button>
        </div>
      </div>
    </div>
  );
};
