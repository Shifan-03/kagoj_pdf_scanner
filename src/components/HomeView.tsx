import React, { useRef } from 'react';
import {
  ArrowRight,
  Download,
  Layers,
  Lock,
  Minimize2,
  Sparkles,
  Split,
} from 'lucide-react';
import type { DocRecord, Lang, ToolType } from '../types/kagoj';
import { COPY, formatBytes, formatPages, type ThemeTokens } from '../utils/themeTokens';

interface HomeViewProps {
  tokens: ThemeTokens;
  liteMode: boolean;
  lang: Lang;
  docs: DocRecord[];
  onOpenCameraScan: () => void;
  onImportFiles: (files: FileList) => void;
  onOpenTool: (tool: ToolType, preselectedDocId?: string) => void;
  onSeeAllTools: () => void;
  onSeeAllFiles: () => void;
  onOpenDoc: (doc: DocRecord) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  tokens,
  liteMode,
  lang,
  docs,
  onOpenCameraScan,
  onImportFiles,
  onOpenTool,
  onSeeAllTools,
  onSeeAllFiles,
  onOpenDoc,
}) => {
  const t = COPY[lang];
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recentDocs = docs.slice(0, 4);
  const cardRotations = ['-2deg', '1.5deg', '-1deg', '1.5deg'];

  const largestDoc =
    docs.length > 0
      ? [...docs].sort((a, b) => b.sizeBytes - a.sizeBytes)[0]
      : undefined;
  const newestUnlockedDoc = docs.find((d) => !d.isLocked) ?? docs[0];

  const smartSuggestions = [
    {
      id: 'notes-preset',
      tag: lang === 'bn' ? 'সবচেয়ে জনপ্রিয়' : 'MOST POPULAR',
      title: lang === 'bn' ? 'হাতের খাতা / বোর্ড স্ক্যান' : 'Crisp Khata & Board Notes',
      desc:
        lang === 'bn'
          ? 'নোটস মোডে ধূসর ছায়া দূর করে ঝকঝকে সাদা-কালো PDF বানাও।'
          : 'Auto-clean shadows with Notes Mode for razor-sharp lecture PDFs.',
      cta: lang === 'bn' ? 'ক্যামেরা খোলো' : 'Scan now',
      accent: tokens.lime,
      onClick: onOpenCameraScan,
    },
    {
      id: 'portal-compress',
      tag: lang === 'bn' ? 'পোর্টাল ও মেসেঞ্জার' : 'CAMPUS WI-FI',
      title: lang === 'bn' ? 'বড় PDF দ্রুত ছোট করো' : 'Shrink Heavy PDFs (-85%)',
      desc: largestDoc
        ? lang === 'bn'
          ? `"${largestDoc.title.replace(/\.pdf$/i, '')}" (${formatBytes(largestDoc.sizeBytes, lang)}) কমিয়ে পাঠাও।`
          : `Trim "${largestDoc.title.replace(/\.pdf$/i, '')}" (${formatBytes(largestDoc.sizeBytes, lang)}) for fast upload.`
        : lang === 'bn'
        ? 'অ্যাসাইনমেন্ট পোর্টালের জন্য ফাইল সাইজ ছোট করো।'
        : 'Shrink PDFs cleanly before submitting on university portals.',
      cta: lang === 'bn' ? 'কমপ্রেস' : 'Compress',
      accent: tokens.violet,
      onClick: () => onOpenTool('compress', largestDoc?.id),
    },
    {
      id: 'id-protect',
      tag: lang === 'bn' ? 'গোপনীয় ডকুমেন্ট' : 'PRIVACY LOCK',
      title: lang === 'bn' ? 'NID বা অ্যাডমিট কার্ড লক করো' : 'Password-Lock Sensitive Docs',
      desc:
        lang === 'bn'
          ? 'অফলাইনেই পাসওয়ার্ড দিয়ে গুরুত্বপূর্ণ PDF নিরাপদ রাখো।'
          : 'Protect admit cards, transcripts, or IDs locally with a password.',
      cta: lang === 'bn' ? 'লক করো' : 'Lock PDF',
      accent: tokens.pink,
      onClick: () => onOpenTool('lock', newestUnlockedDoc?.id),
    },
  ];

  return (
    <div className="space-y-8">
      {/* Main 2-column responsive layout: single mobile column, balanced 2-column desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-8 items-start">
        {/* Left column: Hero Headline + Lime Scan CTA */}
        <section className="lg:col-span-6 space-y-5">
          <div className="space-y-2.5">
            <h1
              className="text-[34px] sm:text-[42px] font-bold leading-[1.06] tracking-[-0.03em] text-balance"
              style={{ color: tokens.text }}
            >
              {t.heroTitleBefore}{' '}
              <mark
                className="inline-block px-2 py-0.5 rounded-xl"
                style={{
                  backgroundColor: tokens.lime,
                  color: '#111111',
                }}
              >
                {t.heroTitleHighlight}
              </mark>{' '}
              {t.heroTitleAfter}
            </h1>
            <p className="text-sm sm:text-base leading-relaxed max-w-lg" style={{ color: tokens.muted }}>
              {t.heroSub}
            </p>
          </div>

          {/* Signature Lime Hero Scan Card */}
          <div
            className="kagoj-bx relative rounded-[26px] p-5 sm:p-6 min-h-[196px] flex flex-col justify-between overflow-visible"
            style={{
              backgroundColor: tokens.lime,
              borderColor: tokens.inkBorder,
              boxShadow: liteMode ? 'none' : `5px 5px 0 ${tokens.shadowColor}`,
            }}
          >
            {/* Rotated NO ADS · NO CAP sticker */}
            <span
              className="kagoj-bx absolute -top-3.5 right-4 px-3 py-1 rounded-full text-[11px] font-bold tracking-wide rotate-[3deg]"
              style={{
                backgroundColor: tokens.pink,
                color: '#111111',
                borderColor: tokens.inkBorder,
                boxShadow: liteMode ? 'none' : `2px 2px 0 ${tokens.shadowColor}`,
              }}
            >
              {t.noAdsTag}
            </span>

            <div className="pr-28 space-y-1">
              <h2 className="text-[28px] sm:text-[32px] font-bold leading-tight tracking-tight text-[#111111]">
                {t.scanNow}
              </h2>
              <p className="text-sm font-medium text-[#111111]/85">{t.scanSub}</p>
            </div>

            <div className="pt-5">
              <button
                type="button"
                onClick={onOpenCameraScan}
                className="kagoj-bx-press h-12 px-5 rounded-full inline-flex items-center gap-2 text-base font-bold cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: '#111111',
                  color: tokens.lime,
                  boxShadow: liteMode ? 'none' : `3px 3px 0 ${tokens.pink}`,
                }}
              >
                {t.openCamera}
                <ArrowRight size={18} strokeWidth={2.8} />
              </button>
            </div>

            {/* Tilted dual-paper graphic matching UI Kit */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute right-4 bottom-3.5 w-24 h-28 sm:w-28 sm:h-32"
            >
              <div
                className="kagoj-bx absolute left-0 top-3.5 w-[72px] h-[90px] sm:w-20 sm:h-24 rounded-[10px] bg-white -rotate-[9deg]"
                style={{ borderColor: '#111111' }}
              />
              <div
                className="kagoj-bx absolute left-5 sm:left-6 top-1 w-[74px] h-[94px] sm:w-20 sm:h-[104px] rounded-[10px] bg-white rotate-[7deg] p-2 sm:p-2.5 flex flex-col gap-1.5"
                style={{ borderColor: '#111111' }}
              >
                <div className="h-1.5 w-2/3 rounded bg-[#111111]" />
                <div className="h-1.5 w-full rounded bg-neutral-300" />
                <div className="h-1.5 w-4/5 rounded bg-neutral-300" />
                <div
                  className="mt-1 h-5 sm:h-6 w-full rounded border-2 border-[#111111]"
                  style={{ backgroundColor: tokens.violet }}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Right column: Bento Tools Grid */}
        <section className="lg:col-span-6 space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="text-xl font-bold tracking-tight" style={{ color: tokens.text }}>
              {t.toolsHeading}
            </h2>
            <button
              type="button"
              onClick={onSeeAllTools}
              className="min-h-10 px-2 text-sm font-bold cursor-pointer hover:opacity-75 whitespace-nowrap"
              style={{ color: tokens.muted }}
            >
              {t.allToolsLink}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* Merge */}
            <button
              type="button"
              onClick={() => onOpenTool('merge')}
              className="kagoj-bx kagoj-bx-press h-[84px] rounded-[22px] px-3.5 flex items-center gap-3 text-left cursor-pointer"
              style={{
                backgroundColor: tokens.sky,
                color: '#111111',
                borderColor: tokens.inkBorder,
                boxShadow: liteMode ? 'none' : `4px 4px 0 ${tokens.shadowColor}`,
              }}
            >
              <span
                className="w-10 h-10 rounded-full bg-white flex items-center justify-center shrink-0 border-2"
                style={{ borderColor: '#111111' }}
              >
                <Layers size={19} strokeWidth={2.4} />
              </span>
              <span className="min-w-0">
                <span className="block text-[17px] font-bold leading-tight truncate">
                  {t.toolMergeTitle}
                </span>
                <span className="block text-xs font-medium text-[#111111]/85 truncate">
                  {t.toolMergeSub}
                </span>
              </span>
            </button>

            {/* Split */}
            <button
              type="button"
              onClick={() => onOpenTool('split')}
              className="kagoj-bx kagoj-bx-press h-[84px] rounded-[22px] px-3.5 flex items-center gap-3 text-left cursor-pointer"
              style={{
                backgroundColor: tokens.orange,
                color: '#111111',
                borderColor: tokens.inkBorder,
                boxShadow: liteMode ? 'none' : `4px 4px 0 ${tokens.shadowColor}`,
              }}
            >
              <span
                className="w-10 h-10 rounded-full bg-white flex items-center justify-center shrink-0 border-2"
                style={{ borderColor: '#111111' }}
              >
                <Split size={19} strokeWidth={2.4} />
              </span>
              <span className="min-w-0">
                <span className="block text-[17px] font-bold leading-tight truncate">
                  {t.toolSplitTitle}
                </span>
                <span className="block text-xs font-medium text-[#111111]/85 truncate">
                  {t.toolSplitSub}
                </span>
              </span>
            </button>

            {/* Compress (Full width 2-column Bento tile) */}
            <button
              type="button"
              onClick={() => onOpenTool('compress')}
              className="kagoj-bx kagoj-bx-press col-span-2 h-[84px] rounded-[22px] px-4 flex items-center gap-3.5 text-left cursor-pointer"
              style={{
                backgroundColor: tokens.violet,
                color: '#111111',
                borderColor: tokens.inkBorder,
                boxShadow: liteMode ? 'none' : `4px 4px 0 ${tokens.shadowColor}`,
              }}
            >
              <span
                className="w-10 h-10 rounded-full bg-white flex items-center justify-center shrink-0 border-2"
                style={{ borderColor: '#111111' }}
              >
                <Minimize2 size={19} strokeWidth={2.4} />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-[17px] font-bold leading-tight">
                  {t.toolCompressTitle}
                </span>
                <span className="block text-xs font-medium text-[#111111]/85 truncate">
                  12 MB → 1.8 MB · {t.toolCompressSub}
                </span>
              </span>
              <span
                className="kagoj-bx px-2.5 py-1 rounded-full text-xs font-bold -rotate-3 shrink-0"
                style={{
                  backgroundColor: tokens.lime,
                  color: '#111111',
                  borderColor: '#111111',
                  boxShadow: liteMode ? 'none' : '2px 2px 0 #111111',
                }}
              >
                -85%
              </span>
            </button>

            {/* Lock */}
            <button
              type="button"
              onClick={() => onOpenTool('lock')}
              className="kagoj-bx kagoj-bx-press h-[84px] rounded-[22px] px-3.5 flex items-center gap-3 text-left cursor-pointer"
              style={{
                backgroundColor: tokens.pink,
                color: '#111111',
                borderColor: tokens.inkBorder,
                boxShadow: liteMode ? 'none' : `4px 4px 0 ${tokens.shadowColor}`,
              }}
            >
              <span
                className="w-10 h-10 rounded-full bg-white flex items-center justify-center shrink-0 border-2"
                style={{ borderColor: '#111111' }}
              >
                <Lock size={19} strokeWidth={2.4} />
              </span>
              <span className="min-w-0">
                <span className="block text-[17px] font-bold leading-tight truncate">
                  {t.toolLockTitle}
                </span>
                <span className="block text-xs font-medium text-[#111111]/85 truncate">
                  {t.toolLockSub}
                </span>
              </span>
            </button>

            {/* Import from Gallery */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="kagoj-bx kagoj-bx-press h-[84px] rounded-[22px] px-3.5 flex items-center gap-3 text-left cursor-pointer"
              style={{
                backgroundColor: tokens.card,
                color: tokens.text,
                borderColor: tokens.inkBorder,
                boxShadow: liteMode ? 'none' : `4px 4px 0 ${tokens.shadowColor}`,
              }}
            >
              <span
                className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 border-2"
                style={{ backgroundColor: tokens.sun, color: '#111111', borderColor: '#111111' }}
              >
                <Download size={19} strokeWidth={2.4} />
              </span>
              <span className="min-w-0">
                <span className="block text-[17px] font-bold leading-tight truncate">
                  {t.toolImportTitle}
                </span>
                <span className="block text-xs font-medium truncate" style={{ color: tokens.muted }}>
                  {t.toolImportSub}
                </span>
              </span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,application/pdf"
              multiple
              aria-label="Import images or PDFs"
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onImportFiles(e.target.files);
                  e.target.value = '';
                }
              }}
            />
          </div>
        </section>
      </div>

      {/* Smart Student Suggestions Strip */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg sm:text-xl font-bold tracking-tight flex items-center gap-2" style={{ color: tokens.text }}>
            <span
              className="w-7 h-7 rounded-full inline-flex items-center justify-center border-2"
              style={{ backgroundColor: tokens.sun, color: '#111111', borderColor: '#111111' }}
            >
              <Sparkles size={14} strokeWidth={2.5} />
            </span>
            {lang === 'bn' ? 'তোমার জন্য স্মার্ট সাজেশন' : 'Smart Student Suggestions'}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {smartSuggestions.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className="kagoj-bx kagoj-bx-press rounded-[22px] p-4 text-left flex flex-col justify-between gap-3 cursor-pointer"
              style={{
                backgroundColor: tokens.card,
                color: tokens.text,
                borderColor: tokens.inkBorder,
                boxShadow: liteMode ? 'none' : `4px 4px 0 ${tokens.shadowColor}`,
              }}
            >
              <div className="space-y-1.5">
                <span
                  className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider border border-[#111111]"
                  style={{ backgroundColor: item.accent, color: '#111111' }}
                >
                  {item.tag}
                </span>
                <h3 className="text-base font-bold leading-snug">{item.title}</h3>
                <p className="text-xs leading-relaxed" style={{ color: tokens.muted }}>
                  {item.desc}
                </p>
              </div>

              <span
                className="inline-flex items-center gap-1 text-xs font-bold"
                style={{ color: tokens.text }}
              >
                {item.cta} <ArrowRight size={13} strokeWidth={2.6} />
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Recent Docs Shelf matching UI Kit tilted cards */}
      <section className="space-y-3 pt-1">
        <div className="flex items-baseline justify-between">
          <h2 className="text-xl font-bold tracking-tight" style={{ color: tokens.text }}>
            {t.recentDocsHeading}
          </h2>
          <button
            type="button"
            onClick={onSeeAllFiles}
            className="min-h-10 px-2 text-sm font-bold cursor-pointer hover:opacity-75 whitespace-nowrap"
            style={{ color: tokens.muted }}
          >
            {t.viewAllFiles}
          </button>
        </div>

        {recentDocs.length === 0 ? (
          <div
            className="kagoj-bx rounded-[22px] p-6 text-center text-sm font-medium"
            style={{
              backgroundColor: tokens.card,
              color: tokens.muted,
              borderColor: tokens.inkBorder,
            }}
          >
            {t.emptyFiles}
          </div>
        ) : (
          <div
            className={`grid grid-cols-2 sm:grid-cols-3 ${
              recentDocs.length >= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
            } gap-4 sm:gap-5`}
          >
            {recentDocs.map((doc, idx) => (
              <button
                key={doc.id}
                type="button"
                onClick={() => onOpenDoc(doc)}
                className="group text-left cursor-pointer focus:outline-none"
              >
                <div
                  className="kagoj-bx rounded-[18px] h-44 p-3.5 flex flex-col justify-between bg-white text-[#111111] transition-transform group-hover:rotate-0"
                  style={{
                    transform: liteMode ? 'none' : `rotate(${cardRotations[idx % cardRotations.length]})`,
                    borderColor: tokens.inkBorder,
                    boxShadow: liteMode ? 'none' : `4px 4px 0 ${tokens.shadowColor}`,
                  }}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="h-2 rounded bg-[#111111] w-3/5" />
                      {doc.isLocked && <Lock size={14} className="shrink-0 text-[#FF5FA2]" />}
                    </div>
                    <div className="h-1.5 rounded bg-neutral-300 w-full" />
                    <div className="h-1.5 rounded bg-neutral-300 w-4/5" />
                    <div className="h-1.5 rounded bg-neutral-300 w-2/3" />
                  </div>
                  <div
                    className="h-14 rounded-lg border-2 border-[#111111] overflow-hidden relative"
                    style={{ backgroundColor: doc.accentColor }}
                  >
                    {doc.pageThumbnails[0] && (
                      <img
                        src={doc.pageThumbnails[0]}
                        alt=""
                        className="w-full h-full object-cover opacity-85 mix-blend-multiply"
                      />
                    )}
                  </div>
                </div>
                <div className="mt-2.5 px-1">
                  <p
                    className="text-sm font-bold truncate"
                    style={{ color: tokens.text }}
                  >
                    {doc.title.replace(/\.pdf$/i, '')}
                  </p>
                  <p className="text-xs tabular-nums" style={{ color: tokens.muted }}>
                    {formatPages(doc.pageCount, lang)} · {formatBytes(doc.sizeBytes, lang)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
