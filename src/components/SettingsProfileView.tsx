import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Download,
  Heart,
  Layers,
  Palette,
  RotateCcw,
  Shield,
  Sliders,
  Smartphone,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { AppSettings, Lang, PaletteId, QualityPreset } from '../types/kagoj';
import { triggerHaptic } from '../utils/haptics';
import { COPY, type ThemeTokens } from '../utils/themeTokens';

interface SettingsProfileViewProps {
  tokens: ThemeTokens;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onReplayOnboarding: () => void;
  onShowToast: (msg: string) => void;
}

export const SettingsProfileView: React.FC<SettingsProfileViewProps> = ({
  tokens,
  settings,
  onUpdateSettings,
  onReplayOnboarding,
  onShowToast,
}) => {
  const t = COPY[settings.lang];
  const [infoModal, setInfoModal] = useState<'privacy' | 'licenses' | 'support' | 'iosInstall' | null>(null);
  const [showDesignTokens, setShowDesignTokens] = useState(false);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  useEffect(() => {
    if (!infoModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInfoModal(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [infoModal]);

  const handleCopySupportNumber = async () => {
    triggerHaptic(10);
    const num = '01700-000000';
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(num);
        copied = true;
      }
    } catch {
      // Fallback below
    }
    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = num;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        ta.remove();
      } catch {
        copied = false;
      }
    }
    if (copied) {
      onShowToast(settings.lang === 'bn' ? 'নম্বর কপি হয়েছে!' : 'Number copied!');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1
            className="text-2xl sm:text-3xl font-semibold tracking-[-0.02em]"
            style={{ color: tokens.text }}
          >
            {t.settingsTitle}
          </h1>
          <p className="text-xs sm:text-sm mt-0.5" style={{ color: tokens.muted }}>
            100% Free · Ad-free · On-device student toolkit
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowDesignTokens((v) => !v)}
          className="kagoj-bx kagoj-bx-press h-9 px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
          style={{
            backgroundColor: showDesignTokens ? tokens.accentSoft : tokens.card,
            color: showDesignTokens ? tokens.accent : tokens.text,
            borderColor: showDesignTokens ? tokens.accentBorder : tokens.inkBorder,
            boxShadow: settings.liteMode ? 'none' : tokens.ambientShadowSm,
          }}
        >
          <Layers size={14} strokeWidth={1.75} />
          <span>{showDesignTokens ? 'Hide Tokens' : t.openUiKit}</span>
        </button>
      </div>

      {/* Studio Design Tokens Reference */}
      {showDesignTokens && (
        <section
          className={`kagoj-bx rounded-xl p-5 space-y-5 ${
            settings.liteMode ? '' : 'backdrop-blur-2xl'
          }`}
          style={{
            backgroundColor: tokens.card,
            borderColor: tokens.inkBorder,
            boxShadow: settings.liteMode ? 'none' : tokens.ambientShadow,
          }}
        >
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-base font-semibold tracking-[-0.02em]">
              Kagoj Studio Design System
            </h2>
            <span className="text-xs font-medium" style={{ color: tokens.muted }}>
              1px Hairline · Emerald Accent
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              ['Canvas', tokens.canvas],
              ['Surface', tokens.card],
              ['Hairline', tokens.inkBorder],
              ['Emerald Accent', tokens.accent],
              ['Primary Text', tokens.text],
            ].map(([label, hex]) => (
              <div key={label} className="space-y-1.5">
                <div
                  className="kagoj-bx h-12 rounded-xl"
                  style={{
                    backgroundColor: hex,
                    borderColor: tokens.inkBorder,
                  }}
                />
                <div className="text-xs font-medium leading-tight">{label}</div>
                <div className="text-[11px] font-mono truncate" style={{ color: tokens.muted }}>
                  {hex}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div
              className="kagoj-bx rounded-xl p-4"
              style={{ backgroundColor: tokens.cardAlt, borderColor: tokens.inkBorder }}
            >
              <div className="text-[11px] font-medium uppercase tracking-wider" style={{ color: tokens.muted }}>
                Inter
              </div>
              <div className="text-3xl font-semibold tracking-[-0.02em] mt-1">Aa 123</div>
              <div className="text-xs mt-1" style={{ color: tokens.muted }}>
                Clean studio hierarchy with tabular numerals.
              </div>
            </div>
            <div
              className="kagoj-bx rounded-xl p-4"
              style={{ backgroundColor: tokens.cardAlt, borderColor: tokens.inkBorder }}
            >
              <div className="text-[11px] font-medium uppercase tracking-wider" style={{ color: tokens.muted }}>
                Hind Siliguri / Noto Sans Bengali
              </div>
              <div className="text-3xl font-semibold leading-snug mt-1">আ কা ১২৩</div>
              <div className="text-xs mt-1" style={{ color: tokens.muted }}>
                বিজ্ঞাপন নেই, লগইন নেই।
              </div>
            </div>
          </div>

          <div
            className="kagoj-bx rounded-xl p-3.5 flex items-center gap-3"
            style={{
              backgroundColor: tokens.cardAlt,
              borderColor: tokens.inkBorder,
            }}
          >
            <span
              className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
              style={{ backgroundColor: tokens.accentSoft, color: tokens.accent }}
            >
              <Check size={16} strokeWidth={2} />
            </span>
            <div>
              <div className="text-sm font-semibold">Done! Your PDF is ready.</div>
              <div className="text-xs" style={{ color: tokens.muted }}>
                হয়ে গেছে! তোমার PDF রেডি।
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Main Settings Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
        {/* Appearance & Theme */}
        <section
          className={`kagoj-bx rounded-xl p-5 space-y-5 ${
            settings.liteMode ? '' : 'backdrop-blur-2xl'
          }`}
          style={{
            backgroundColor: tokens.card,
            borderColor: tokens.inkBorder,
            boxShadow: settings.liteMode ? 'none' : tokens.ambientShadow,
          }}
        >
          <h2 className="text-base font-semibold tracking-[-0.01em] flex items-center gap-2.5">
            <span
              className="w-8 h-8 rounded-lg flex items-center justify-center"
              style={{ backgroundColor: tokens.iconBg, color: tokens.text }}
            >
              <Palette size={16} strokeWidth={1.75} />
            </span>
            <span>{t.themeLabel}</span>
          </h2>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                onUpdateSettings({ darkMode: false });
              }}
              className="kagoj-bx active:scale-[0.96] transition-transform duration-150 min-h-[44px] h-10 rounded-xl text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: !settings.darkMode ? tokens.accentSoft : tokens.cardAlt,
                color: !settings.darkMode ? tokens.accent : tokens.text,
                borderColor: !settings.darkMode ? tokens.accentBorder : tokens.inkBorder,
              }}
            >
              {t.paperLight}
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                onUpdateSettings({ darkMode: true });
              }}
              className="kagoj-bx active:scale-[0.96] transition-transform duration-150 min-h-[44px] h-10 rounded-xl text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: settings.darkMode ? tokens.accentSoft : tokens.cardAlt,
                color: settings.darkMode ? tokens.accent : tokens.text,
                borderColor: settings.darkMode ? tokens.accentBorder : tokens.inkBorder,
              }}
            >
              {t.inkDark}
            </button>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-medium block" style={{ color: tokens.muted }}>
              {t.paletteLabel}
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              {([
                { id: 'kagojLime', label: t.paletteLime, swatch: '#059669' },
                { id: 'dhakaMint', label: t.paletteMint, swatch: '#0D9488' },
              ] as Array<{ id: PaletteId; label: string; swatch: string }>).map((p) => {
                const active = settings.palette === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      onUpdateSettings({ palette: p.id });
                    }}
                    className="kagoj-bx active:scale-[0.96] transition-transform duration-150 min-h-[44px] h-10 px-3 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                    style={{
                      backgroundColor: active ? tokens.accentSoft : tokens.cardAlt,
                      color: active ? tokens.accent : tokens.text,
                      borderColor: active ? tokens.accentBorder : tokens.inkBorder,
                    }}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: p.swatch }}
                    />
                    <span className="truncate">{p.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-medium block" style={{ color: tokens.muted }}>
              {t.languageLabel}
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              {([
                { id: 'en', label: 'English' },
                { id: 'bn', label: 'বাংলা (তুমি)' },
              ] as Array<{ id: Lang; label: string }>).map((l) => {
                const active = settings.lang === l.id;
                return (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      onUpdateSettings({ lang: l.id });
                    }}
                    className="kagoj-bx active:scale-[0.96] transition-transform duration-150 min-h-[44px] h-10 rounded-xl text-xs font-medium cursor-pointer"
                    style={{
                      backgroundColor: active ? tokens.accentSoft : tokens.cardAlt,
                      color: active ? tokens.accent : tokens.text,
                      borderColor: active ? tokens.accentBorder : tokens.inkBorder,
                    }}
                  >
                    {l.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Performance, Quality & Privacy */}
        <section
          className={`kagoj-bx rounded-xl p-5 space-y-5 ${
            settings.liteMode ? '' : 'backdrop-blur-2xl'
          }`}
          style={{
            backgroundColor: tokens.card,
            borderColor: tokens.inkBorder,
            boxShadow: settings.liteMode ? 'none' : tokens.ambientShadow,
          }}
        >
          <h2 className="text-base font-semibold tracking-[-0.01em] flex items-center gap-2.5">
            <span
              className="w-8 h-8 rounded-lg flex items-center justify-center"
              style={{ backgroundColor: tokens.iconBg, color: tokens.text }}
            >
              <Sliders size={16} strokeWidth={1.75} />
            </span>
            <span>{t.qualityLabel}</span>
          </h2>

          <div className="grid grid-cols-3 gap-2">
            {([
              { id: 'low', label: t.qualityLow },
              { id: 'medium', label: t.qualityMedium },
              { id: 'high', label: t.qualityHigh },
            ] as Array<{ id: QualityPreset; label: string }>).map((q) => {
              const active = settings.defaultQuality === q.id;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    onUpdateSettings({ defaultQuality: q.id });
                  }}
                  className="kagoj-bx active:scale-[0.96] transition-transform duration-150 min-h-[44px] h-10 px-2 rounded-xl text-[11px] font-medium cursor-pointer"
                  style={{
                    backgroundColor: active ? tokens.accentSoft : tokens.cardAlt,
                    color: active ? tokens.accent : tokens.text,
                    borderColor: active ? tokens.accentBorder : tokens.inkBorder,
                  }}
                >
                  {q.label}
                </button>
              );
            })}
          </div>

          <div className="space-y-4 pt-1">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-sm font-medium block">{t.liteModeLabel}</span>
                <span className="text-xs leading-relaxed block mt-0.5" style={{ color: tokens.muted }}>
                  {t.liteModeDesc}
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.liteMode}
                aria-label={t.liteModeLabel}
                onClick={() => {
                  triggerHaptic(10);
                  onUpdateSettings({ liteMode: !settings.liteMode });
                }}
                className="w-10 h-6 rounded-full p-0.5 shrink-0 cursor-pointer transition-colors duration-150 flex items-center"
                style={{
                  backgroundColor: settings.liteMode ? tokens.accent : tokens.cardAlt,
                  border: `1px solid ${settings.liteMode ? tokens.accent : tokens.inkBorder}`,
                }}
              >
                <span
                  className="w-4 h-4 rounded-full transition-transform duration-150"
                  style={{
                    backgroundColor: settings.liteMode ? tokens.accentText : tokens.muted,
                    transform: settings.liteMode ? 'translateX(16px)' : 'translateX(0px)',
                  }}
                />
              </button>
            </div>

            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-sm font-medium block">{t.scale13Label}</span>
                <span className="text-xs leading-relaxed block mt-0.5" style={{ color: tokens.muted }}>
                  {t.scale13Desc}
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.scale13}
                aria-label={t.scale13Label}
                onClick={() => {
                  triggerHaptic(10);
                  onUpdateSettings({ scale13: !settings.scale13 });
                }}
                className="w-10 h-6 rounded-full p-0.5 shrink-0 cursor-pointer transition-colors duration-150 flex items-center"
                style={{
                  backgroundColor: settings.scale13 ? tokens.accent : tokens.cardAlt,
                  border: `1px solid ${settings.scale13 ? tokens.accent : tokens.inkBorder}`,
                }}
              >
                <span
                  className="w-4 h-4 rounded-full transition-transform duration-150"
                  style={{
                    backgroundColor: settings.scale13 ? tokens.accentText : tokens.muted,
                    transform: settings.scale13 ? 'translateX(16px)' : 'translateX(0px)',
                  }}
                />
              </button>
            </div>
          </div>

          {!isInstalled && (isInstallable || isIOS) && (
            <div
              className="kagoj-bx rounded-xl p-3.5 flex items-center justify-between gap-3"
              style={{
                backgroundColor: tokens.accentSoft,
                borderColor: tokens.accentBorder,
              }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                  style={{ backgroundColor: tokens.accent, color: tokens.accentText }}
                >
                  <Smartphone size={17} strokeWidth={1.75} />
                </span>
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-semibold leading-[1.45] truncate">
                    {settings.lang === 'bn' ? 'অ্যাপ হিসেবে ইনস্টল করো' : 'Install Kagoj App'}
                  </p>
                  <p className="text-[11px] leading-[1.45] truncate" style={{ color: tokens.muted }}>
                    {settings.lang === 'bn'
                      ? 'ফুল-স্ক্রিন ও অফলাইন অ্যাক্সেসের জন্য'
                      : 'Full-screen offline home screen app'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  triggerHaptic(12);
                  if (isInstallable) {
                    const accepted = await install();
                    if (accepted) {
                      onShowToast(
                        settings.lang === 'bn'
                          ? 'Kagoj অ্যাপ ইনস্টল হয়েছে!'
                          : 'Kagoj installed to home screen!'
                      );
                    }
                  } else if (isIOS) {
                    setInfoModal('iosInstall');
                  }
                }}
                className="active:scale-[0.96] transition-transform duration-150 min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                style={{
                  backgroundColor: tokens.accent,
                  color: tokens.accentText,
                }}
              >
                <Download size={14} strokeWidth={1.75} />
                <span>{settings.lang === 'bn' ? 'ইনস্টল' : 'Install'}</span>
              </button>
            </div>
          )}

          <div className="pt-2 flex flex-wrap gap-2 border-t" style={{ borderColor: tokens.inkBorder }}>
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                onReplayOnboarding();
              }}
              className="kagoj-bx active:scale-[0.96] transition-transform duration-150 min-h-[40px] px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: tokens.cardAlt, borderColor: tokens.inkBorder }}
            >
              <RotateCcw size={13} strokeWidth={1.75} style={{ color: tokens.muted }} />
              <span>{t.replayOnboarding}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                setInfoModal('privacy');
              }}
              className="kagoj-bx active:scale-[0.96] transition-transform duration-150 min-h-[40px] px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: tokens.cardAlt, borderColor: tokens.inkBorder }}
            >
              <Shield size={13} strokeWidth={1.75} style={{ color: tokens.muted }} />
              <span>{t.privacyTitle}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                setInfoModal('licenses');
              }}
              className="kagoj-bx active:scale-[0.96] transition-transform duration-150 min-h-[40px] px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: tokens.cardAlt, borderColor: tokens.inkBorder }}
            >
              {t.licensesTitle}
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                setInfoModal('support');
              }}
              className="kagoj-bx active:scale-[0.96] transition-transform duration-150 min-h-[40px] px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: tokens.cardAlt, borderColor: tokens.inkBorder }}
            >
              <Heart size={13} strokeWidth={1.75} style={{ color: tokens.accent }} />
              <span>{t.supportTitle}</span>
            </button>
          </div>
        </section>
      </div>

      {/* Info Modal (Privacy / Licenses / Support / iOS Install) -> Mobile Glassmorphic Bottom Sheet */}
      {infoModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setInfoModal(null)}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-sm"
          >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`kagoj-bx kagoj-sheet-enter w-full max-w-md rounded-t-3xl sm:rounded-2xl p-6 space-y-4 ${
              settings.liteMode ? '' : 'backdrop-blur-2xl backdrop-saturate-150'
            }`}
            style={{
              backgroundColor: tokens.glassBg,
              color: tokens.text,
              borderColor: tokens.inkBorder,
              borderTopColor: tokens.specularBorderTop,
              boxShadow: settings.liteMode ? 'none' : tokens.ambientShadow,
              paddingBottom: 'calc(1.5rem + env(safe-area-inset-bottom, 0px))',
            }}
          >
            <div
              className="w-10 h-1.5 rounded-full mx-auto sm:hidden"
              style={{ backgroundColor: tokens.inkBorder }}
            />
            <h3 className="text-lg font-semibold tracking-[-0.02em] leading-[1.38] py-0.5">
              {infoModal === 'privacy'
                ? t.privacyTitle
                : infoModal === 'licenses'
                ? t.licensesTitle
                : infoModal === 'iosInstall'
                ? settings.lang === 'bn'
                  ? 'হোম স্ক্রিনে যোগ করো'
                  : 'Add Kagoj to Home Screen'
                : t.supportTitle}
            </h3>
            {infoModal === 'privacy' && (
              <p className="text-sm leading-relaxed" style={{ color: tokens.muted }}>
                {t.privacyBody}
              </p>
            )}
            {infoModal === 'iosInstall' && (
              <ol className="text-sm space-y-2 leading-relaxed list-decimal pl-5" style={{ color: tokens.muted }}>
                <li>
                  {settings.lang === 'bn'
                    ? 'Safari-র নিচের Share আইকনে ট্যাপ করো।'
                    : 'Tap the Share button in Safari.'}
                </li>
                <li>
                  {settings.lang === 'bn'
                    ? '"Add to Home Screen" বেছে নাও।'
                    : 'Scroll down and tap "Add to Home Screen".'}
                </li>
                <li>
                  {settings.lang === 'bn'
                    ? 'ডানদিকে "Add" চাপলে অ্যাপের মতো চালু হবে।'
                    : 'Tap "Add" to launch Kagoj full-screen offline.'}
                </li>
              </ol>
            )}
            {infoModal === 'licenses' && (
              <div className="text-xs space-y-2 leading-relaxed" style={{ color: tokens.muted }}>
                <p>
                  <strong style={{ color: tokens.text }}>Kagoj App:</strong> MIT License.
                </p>
                <p>
                  <strong style={{ color: tokens.text }}>Web PDF Engine:</strong> pdf-lib (MIT),
                  lucide-react (ISC).
                </p>
                <p>
                  <strong style={{ color: tokens.text }}>Flutter Android/iOS Build:</strong>{' '}
                  cunning_document_scanner (MIT), pdf / printing (Apache-2.0), pdfx (MIT), sqflite
                  (MIT), syncfusion_flutter_pdf (Syncfusion Community License — free for individual
                  devs & orgs &lt;$1M revenue).
                </p>
              </div>
            )}
            {infoModal === 'support' && (
              <div className="space-y-3 text-sm" style={{ color: tokens.muted }}>
                <p>
                  Kagoj is free forever for students. Optional coffee support keeps open-source
                  releases maintained:
                </p>
                <div
                  className="kagoj-bx rounded-xl p-3 flex items-center justify-between"
                  style={{ backgroundColor: tokens.cardAlt, borderColor: tokens.inkBorder }}
                >
                  <span className="font-medium tabular-nums" style={{ color: tokens.text }}>
                    bKash / Nagad: 01700-000000
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopySupportNumber()}
                    className="active:scale-[0.96] transition-transform duration-150 h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer"
                    style={{ backgroundColor: tokens.accent, color: tokens.accentText }}
                  >
                    Copy
                  </button>
                </div>
              </div>
            )}
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  setInfoModal(null);
                }}
                className="kagoj-bx active:scale-[0.96] transition-transform duration-150 w-full sm:w-auto min-h-[48px] sm:min-h-0 sm:h-9 px-4 rounded-xl text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: tokens.accent,
                  color: tokens.accentText,
                  borderColor: tokens.accent,
                }}
              >
                {t.actionClose}
              </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
