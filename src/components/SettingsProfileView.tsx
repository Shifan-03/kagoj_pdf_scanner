import React, { useState } from 'react';
import {
  Check,
  Heart,
  Palette,
  RotateCcw,
  Shield,
  Sliders,
  Sparkles,
} from 'lucide-react';
import type { AppSettings, Lang, PaletteId, QualityPreset } from '../types/kagoj';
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
  const [infoModal, setInfoModal] = useState<'privacy' | 'licenses' | 'support' | null>(null);
  const [showUiKit, setShowUiKit] = useState(false);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight" style={{ color: tokens.text }}>
            {t.settingsTitle}
          </h1>
          <p className="text-xs sm:text-sm" style={{ color: tokens.muted }}>
            100% Free · Ad-free · On-device student toolkit
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowUiKit((v) => !v)}
          className="kagoj-bx kagoj-bx-press h-10 px-4 rounded-full text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
          style={{
            backgroundColor: showUiKit ? tokens.lime : tokens.card,
            color: showUiKit ? '#111111' : tokens.text,
            borderColor: tokens.inkBorder,
            boxShadow: settings.liteMode ? 'none' : `3px 3px 0 ${tokens.shadowColor}`,
          }}
        >
          <Sparkles size={15} />
          {showUiKit ? 'Hide UI Kit' : t.openUiKit}
        </button>
      </div>

      {/* Interactive Kagoj UI Kit Reference Showcase */}
      {showUiKit && (
        <section
          className="kagoj-bx rounded-[26px] p-5 space-y-5"
          style={{
            backgroundColor: tokens.cardAlt,
            borderColor: tokens.inkBorder,
            boxShadow: settings.liteMode ? 'none' : `5px 5px 0 ${tokens.shadowColor}`,
          }}
        >
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-2xl font-bold tracking-tight">
              kagoj{' '}
              <span
                className="inline-block px-2.5 py-0.5 rounded-xl text-[#111111]"
                style={{ backgroundColor: tokens.lime }}
              >
                ui kit
              </span>
            </h2>
            <span
              className="kagoj-bx px-3 py-1 rounded-full text-xs font-bold rotate-2"
              style={{ backgroundColor: tokens.pink, color: '#111111', borderColor: '#111111' }}
            >
              STUDENTS FIRST
            </span>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
            {[
              ['Lime (hero)', tokens.lime],
              ['Violet', tokens.violet],
              ['Hot pink', tokens.pink],
              ['Sky', tokens.sky],
              ['Orange', tokens.orange],
              ['Ink', '#111111'],
            ].map(([label, hex]) => (
              <div key={label} className="space-y-1.5">
                <div
                  className="kagoj-bx h-14 rounded-2xl"
                  style={{
                    backgroundColor: hex,
                    borderColor: tokens.inkBorder,
                    boxShadow: settings.liteMode ? 'none' : `3px 3px 0 ${tokens.shadowColor}`,
                  }}
                />
                <div className="text-xs font-bold leading-tight">{label}</div>
                <div className="text-[11px] font-mono" style={{ color: tokens.muted }}>
                  {hex}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div
              className="kagoj-bx rounded-[22px] p-4"
              style={{ backgroundColor: tokens.card, borderColor: tokens.inkBorder }}
            >
              <div className="text-[11px] font-bold" style={{ color: tokens.muted }}>
                SPACE GROTESK
              </div>
              <div className="text-5xl font-bold tracking-tight leading-tight">Aa 123</div>
              <div className="text-xs mt-1">No ads. No login. No cap.</div>
            </div>
            <div
              className="kagoj-bx rounded-[22px] p-4"
              style={{ backgroundColor: tokens.card, borderColor: tokens.inkBorder }}
            >
              <div className="text-[11px] font-bold" style={{ color: tokens.muted }}>
                HIND SILIGURI
              </div>
              <div className="text-4xl font-bold leading-snug">আ কা ১২৩</div>
              <div className="text-xs mt-1">বিজ্ঞাপন নেই, লগইন নেই।</div>
            </div>
          </div>

          <div
            className="rounded-[22px] p-4 bg-[#111111] text-white flex items-center gap-3.5"
            style={{ boxShadow: settings.liteMode ? 'none' : `4px 4px 0 ${tokens.lime}` }}
          >
            <span
              className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
              style={{ backgroundColor: tokens.lime, color: '#111111' }}
            >
              <Check size={20} strokeWidth={3} />
            </span>
            <div>
              <div className="text-sm font-bold">Done! Your PDF is ready.</div>
              <div className="text-xs text-neutral-300">হয়ে গেছে! তোমার PDF রেডি।</div>
            </div>
          </div>
        </section>
      )}

      {/* Main Settings Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Appearance & Palettes */}
        <section
          className="kagoj-bx rounded-[24px] p-5 space-y-4"
          style={{
            backgroundColor: tokens.card,
            borderColor: tokens.inkBorder,
            boxShadow: settings.liteMode ? 'none' : `4px 4px 0 ${tokens.shadowColor}`,
          }}
        >
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Palette size={18} /> {t.themeLabel}
          </h2>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onUpdateSettings({ darkMode: false })}
              className="kagoj-bx h-11 rounded-full text-xs font-bold cursor-pointer"
              style={{
                backgroundColor: !settings.darkMode ? tokens.sun : tokens.cardAlt,
                color: !settings.darkMode ? '#111111' : tokens.text,
                borderColor: tokens.inkBorder,
              }}
            >
              {t.paperLight}
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ darkMode: true })}
              className="kagoj-bx h-11 rounded-full text-xs font-bold cursor-pointer"
              style={{
                backgroundColor: settings.darkMode ? tokens.violet : tokens.cardAlt,
                color: settings.darkMode ? '#111111' : tokens.text,
                borderColor: tokens.inkBorder,
              }}
            >
              {t.inkDark}
            </button>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-bold block" style={{ color: tokens.muted }}>
              {t.paletteLabel}
            </span>
            <div className="grid grid-cols-2 gap-2">
              {([
                { id: 'kagojLime', label: t.paletteLime, swatch: '#C6FF3D' },
                { id: 'dhakaMint', label: t.paletteMint, swatch: '#3BF5B0' },
              ] as Array<{ id: PaletteId; label: string; swatch: string }>).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onUpdateSettings({ palette: p.id })}
                  className="kagoj-bx h-11 px-3 rounded-full text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                  style={{
                    backgroundColor: settings.palette === p.id ? p.swatch : tokens.cardAlt,
                    color: settings.palette === p.id ? '#111111' : tokens.text,
                    borderColor: tokens.inkBorder,
                  }}
                >
                  <span
                    className="w-3 h-3 rounded-full border border-[#111111]"
                    style={{ backgroundColor: p.swatch }}
                  />
                  <span className="truncate">{p.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-bold block" style={{ color: tokens.muted }}>
              {t.languageLabel}
            </span>
            <div className="grid grid-cols-2 gap-2">
              {([
                { id: 'en', label: 'English' },
                { id: 'bn', label: 'বাংলা (তুমি)' },
              ] as Array<{ id: Lang; label: string }>).map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => onUpdateSettings({ lang: l.id })}
                  className="kagoj-bx h-11 rounded-full text-xs font-bold cursor-pointer"
                  style={{
                    backgroundColor: settings.lang === l.id ? tokens.lime : tokens.cardAlt,
                    color: settings.lang === l.id ? '#111111' : tokens.text,
                    borderColor: tokens.inkBorder,
                  }}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Performance, Quality & Privacy */}
        <section
          className="kagoj-bx rounded-[24px] p-5 space-y-4"
          style={{
            backgroundColor: tokens.card,
            borderColor: tokens.inkBorder,
            boxShadow: settings.liteMode ? 'none' : `4px 4px 0 ${tokens.shadowColor}`,
          }}
        >
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Sliders size={18} /> {t.qualityLabel}
          </h2>

          <div className="grid grid-cols-3 gap-2">
            {([
              { id: 'low', label: t.qualityLow },
              { id: 'medium', label: t.qualityMedium },
              { id: 'high', label: t.qualityHigh },
            ] as Array<{ id: QualityPreset; label: string }>).map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => onUpdateSettings({ defaultQuality: q.id })}
                className="kagoj-bx h-11 px-2 rounded-full text-[11px] font-bold cursor-pointer"
                style={{
                  backgroundColor: settings.defaultQuality === q.id ? tokens.sky : tokens.cardAlt,
                  color: settings.defaultQuality === q.id ? '#111111' : tokens.text,
                  borderColor: tokens.inkBorder,
                }}
              >
                {q.label}
              </button>
            ))}
          </div>

          <label className="flex items-start justify-between gap-3 pt-1 cursor-pointer">
            <div>
              <span className="text-sm font-bold block">{t.liteModeLabel}</span>
              <span className="text-xs" style={{ color: tokens.muted }}>
                {t.liteModeDesc}
              </span>
            </div>
            <input
              type="checkbox"
              checked={settings.liteMode}
              onChange={(e) => onUpdateSettings({ liteMode: e.target.checked })}
              className="w-5 h-5 mt-1 accent-[#111111]"
            />
          </label>

          <label className="flex items-start justify-between gap-3 cursor-pointer">
            <div>
              <span className="text-sm font-bold block">{t.scale13Label}</span>
              <span className="text-xs" style={{ color: tokens.muted }}>
                {t.scale13Desc}
              </span>
            </div>
            <input
              type="checkbox"
              checked={settings.scale13}
              onChange={(e) => onUpdateSettings({ scale13: e.target.checked })}
              className="w-5 h-5 mt-1 accent-[#FF5FA2]"
            />
          </label>

          <div className="pt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onReplayOnboarding}
              className="kagoj-bx h-10 px-3.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: tokens.cardAlt, borderColor: tokens.inkBorder }}
            >
              <RotateCcw size={14} /> {t.replayOnboarding}
            </button>
            <button
              type="button"
              onClick={() => setInfoModal('privacy')}
              className="kagoj-bx h-10 px-3.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: tokens.cardAlt, borderColor: tokens.inkBorder }}
            >
              <Shield size={14} /> {t.privacyTitle}
            </button>
            <button
              type="button"
              onClick={() => setInfoModal('licenses')}
              className="kagoj-bx h-10 px-3.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: tokens.cardAlt, borderColor: tokens.inkBorder }}
            >
              {t.licensesTitle}
            </button>
            <button
              type="button"
              onClick={() => setInfoModal('support')}
              className="kagoj-bx h-10 px-3.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: tokens.pink, color: '#111111', borderColor: tokens.inkBorder }}
            >
              <Heart size={14} /> {t.supportTitle}
            </button>
          </div>
        </section>
      </div>

      {/* Info Modal (Privacy / Licenses / Support) */}
      {infoModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
        >
          <div
            className="kagoj-bx w-full max-w-md rounded-[26px] p-6 space-y-4"
            style={{
              backgroundColor: tokens.card,
              color: tokens.text,
              borderColor: tokens.inkBorder,
              boxShadow: settings.liteMode ? 'none' : `5px 5px 0 ${tokens.lime}`,
            }}
          >
            <h3 className="text-xl font-bold">
              {infoModal === 'privacy'
                ? t.privacyTitle
                : infoModal === 'licenses'
                ? t.licensesTitle
                : t.supportTitle}
            </h3>
            {infoModal === 'privacy' && (
              <p className="text-sm leading-relaxed" style={{ color: tokens.muted }}>
                {t.privacyBody}
              </p>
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
                  className="kagoj-bx rounded-2xl p-3 flex items-center justify-between"
                  style={{ backgroundColor: tokens.cardAlt, borderColor: tokens.inkBorder }}
                >
                  <span className="font-bold" style={{ color: tokens.text }}>
                    bKash / Nagad: 01700-000000
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText('01700-000000');
                      onShowToast('Number copied!');
                    }}
                    className="h-8 px-3 rounded-full text-xs font-bold cursor-pointer"
                    style={{ backgroundColor: tokens.lime, color: '#111111' }}
                  >
                    Copy
                  </button>
                </div>
              </div>
            )}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                className="kagoj-bx h-10 px-5 rounded-full text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: tokens.lime,
                  color: '#111111',
                  borderColor: tokens.inkBorder,
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
