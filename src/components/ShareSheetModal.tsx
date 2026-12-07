import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileText,
  Loader2,
  Mail,
  MessageCircle,
  Share2,
  X,
} from 'lucide-react';
import type { DocRecord, Lang } from '../types/kagoj';
import { triggerHaptic } from '../utils/haptics';
import {
  buildMailtoShareUrl,
  buildWhatsAppShareUrl,
  copyDocumentDetails,
  normalizePdfFileName,
  openSafeExternalLink,
  shareViaDeviceApps,
  triggerPdfDownload,
} from '../utils/shareHelper';
import { COPY, formatBytes, formatPages, type ThemeTokens } from '../utils/themeTokens';

interface ShareSheetModalProps {
  tokens: ThemeTokens;
  liteMode: boolean;
  lang: Lang;
  doc: DocRecord;
  onClose: () => void;
  onShowToast: (message: string, subtext?: string) => void;
}

export const ShareSheetModal: React.FC<ShareSheetModalProps> = ({
  tokens,
  liteMode,
  lang,
  doc,
  onClose,
  onShowToast,
}) => {
  const t = COPY[lang];
  const [nativeBusy, setNativeBusy] = useState(false);
  const [copiedDetails, setCopiedDetails] = useState(false);

  const fileName = normalizePdfFileName(doc.title);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleDeviceApps = async () => {
    if (nativeBusy) return;
    triggerHaptic(10);
    setNativeBusy(true);
    try {
      const outcome = await shareViaDeviceApps(doc, lang);
      if (outcome === 'shared') {
        onClose();
      } else if (outcome === 'unsupported') {
        triggerPdfDownload(doc);
        onShowToast(t.shareDeviceUnsupportedToast, fileName);
      }
    } finally {
      setNativeBusy(false);
    }
  };

  const handleWhatsApp = () => {
    triggerHaptic(10);
    const savedName = triggerPdfDownload(doc);
    onShowToast(t.shareWhatsAppToast, savedName);
    openSafeExternalLink(buildWhatsAppShareUrl(doc, lang));
    onClose();
  };

  const handleEmail = () => {
    triggerHaptic(10);
    const savedName = triggerPdfDownload(doc);
    onShowToast(t.shareEmailToast, savedName);
    openSafeExternalLink(buildMailtoShareUrl(doc, lang));
    onClose();
  };

  const handleDownload = () => {
    triggerHaptic(10);
    const savedName = triggerPdfDownload(doc);
    onShowToast(lang === 'bn' ? 'PDF ডাউনলোড হয়েছে!' : 'PDF downloaded!', savedName);
    onClose();
  };

  const handleCopyDetails = async () => {
    triggerHaptic(10);
    const ok = await copyDocumentDetails(doc, lang);
    if (ok) {
      setCopiedDetails(true);
      window.setTimeout(() => setCopiedDetails(false), 2000);
    }
  };

  const iconContainerStyle: React.CSSProperties = {
    background: tokens.iconGradientBg,
    color: tokens.text,
    border: `1px solid ${tokens.iconBorder}`,
    boxShadow: !tokens.isDark && !liteMode ? tokens.iconShadow : undefined,
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.shareSheetTitle}
      onClick={onClose}
      className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`kagoj-bx kagoj-sheet-enter w-full max-w-md rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 space-y-4 max-h-[88dvh] overflow-y-auto ${
          liteMode ? '' : 'backdrop-blur-2xl backdrop-saturate-150'
        }`}
        style={{
          backgroundColor: tokens.glassBg,
          color: tokens.text,
          borderColor: tokens.inkBorder,
          borderTopColor: tokens.specularBorderTop,
          boxShadow: liteMode ? 'none' : tokens.ambientShadow,
          paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom, 0px))',
        }}
      >
        <div
          className="w-10 h-1.5 rounded-full mx-auto sm:hidden"
          style={{ backgroundColor: tokens.inkBorder }}
          aria-hidden="true"
        />

        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={iconContainerStyle}
            >
              <FileText size={18} strokeWidth={1.75} style={{ color: tokens.accent }} />
            </span>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-semibold tracking-[-0.02em] leading-[1.38] truncate">
                {fileName}
              </h2>
              <p
                className="text-xs leading-[1.6] tabular-nums truncate"
                style={{ color: tokens.muted }}
              >
                {formatPages(doc.pageCount, lang)} · {formatBytes(doc.sizeBytes, lang)} · PDF
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              onClose();
            }}
            aria-label={t.actionClose}
            className="kagoj-bx apple-tactile min-h-[40px] px-3 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium leading-[1.6] cursor-pointer shrink-0 whitespace-nowrap"
            style={{
              backgroundColor: tokens.card,
              color: tokens.text,
              borderColor: tokens.inkBorder,
              borderTopColor: tokens.specularBorderTop,
            }}
          >
            <X size={14} strokeWidth={1.75} style={{ color: tokens.muted }} />
            <span>{t.actionClose}</span>
          </button>
        </div>

        {/* Primary Native Device Share Trigger */}
        <button
          type="button"
          onClick={handleDeviceApps}
          disabled={nativeBusy}
          className="kagoj-bx apple-tactile active:scale-[0.96] transition-transform duration-150 w-full min-h-[56px] px-4 py-3 rounded-2xl flex items-center gap-3.5 text-left cursor-pointer disabled:opacity-70"
          style={{
            background: tokens.ctaBg,
            color: tokens.accentText,
            borderColor: tokens.accent,
            boxShadow: liteMode ? 'none' : tokens.ctaShadow,
          }}
        >
          <span className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-white/15">
            {nativeBusy ? (
              <Loader2 size={18} strokeWidth={2} className="animate-spin" />
            ) : (
              <Share2 size={18} strokeWidth={1.85} />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold leading-[1.45] truncate">
              {t.shareDeviceApps}
            </span>
            <span className="block text-[11px] leading-[1.45] opacity-85 truncate">
              {t.shareDeviceAppsSub}
            </span>
          </span>
        </button>

        {/* Quick App & Utility Rows */}
        <div className="space-y-2">
          <button
            type="button"
            onClick={handleWhatsApp}
            className="kagoj-bx kagoj-ceramic-hover apple-tactile active:scale-[0.96] transition-transform duration-150 w-full min-h-[54px] px-3.5 py-2.5 rounded-2xl flex items-center gap-3.5 text-left cursor-pointer"
            style={{
              backgroundColor: tokens.card,
              color: tokens.text,
              borderColor: tokens.inkBorder,
              borderTopColor: tokens.specularBorderTop,
              boxShadow: liteMode ? 'none' : tokens.ambientShadowSm,
            }}
          >
            <span
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={iconContainerStyle}
            >
              <MessageCircle size={17} strokeWidth={1.75} style={{ color: tokens.accent }} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold leading-[1.45] truncate">
                {t.shareWhatsApp}
              </span>
              <span
                className="block text-xs leading-[1.45] truncate"
                style={{ color: tokens.muted }}
              >
                {t.shareWhatsAppSub}
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={handleEmail}
            className="kagoj-bx kagoj-ceramic-hover apple-tactile active:scale-[0.96] transition-transform duration-150 w-full min-h-[54px] px-3.5 py-2.5 rounded-2xl flex items-center gap-3.5 text-left cursor-pointer"
            style={{
              backgroundColor: tokens.card,
              color: tokens.text,
              borderColor: tokens.inkBorder,
              borderTopColor: tokens.specularBorderTop,
              boxShadow: liteMode ? 'none' : tokens.ambientShadowSm,
            }}
          >
            <span
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={iconContainerStyle}
            >
              <Mail size={17} strokeWidth={1.75} style={{ color: tokens.muted }} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold leading-[1.45] truncate">
                {t.shareEmail}
              </span>
              <span
                className="block text-xs leading-[1.45] truncate"
                style={{ color: tokens.muted }}
              >
                {t.shareEmailSub}
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="kagoj-bx kagoj-ceramic-hover apple-tactile active:scale-[0.96] transition-transform duration-150 w-full min-h-[54px] px-3.5 py-2.5 rounded-2xl flex items-center gap-3.5 text-left cursor-pointer"
            style={{
              backgroundColor: tokens.card,
              color: tokens.text,
              borderColor: tokens.inkBorder,
              borderTopColor: tokens.specularBorderTop,
              boxShadow: liteMode ? 'none' : tokens.ambientShadowSm,
            }}
          >
            <span
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={iconContainerStyle}
            >
              <Download size={17} strokeWidth={1.75} style={{ color: tokens.muted }} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold leading-[1.45] truncate">
                {t.shareDownloadPdf}
              </span>
              <span
                className="block text-xs leading-[1.45] truncate"
                style={{ color: tokens.muted }}
              >
                {t.shareDownloadPdfSub}
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={handleCopyDetails}
            className="kagoj-bx kagoj-ceramic-hover apple-tactile active:scale-[0.96] transition-transform duration-150 w-full min-h-[54px] px-3.5 py-2.5 rounded-2xl flex items-center gap-3.5 text-left cursor-pointer"
            style={{
              backgroundColor: copiedDetails ? tokens.accentSoft : tokens.card,
              color: tokens.text,
              borderColor: copiedDetails ? tokens.accentBorder : tokens.inkBorder,
              borderTopColor: copiedDetails ? tokens.accentBorder : tokens.specularBorderTop,
              boxShadow: liteMode ? 'none' : tokens.ambientShadowSm,
            }}
          >
            <span
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-150"
              style={
                copiedDetails
                  ? {
                      backgroundColor: tokens.accent,
                      color: tokens.accentText,
                      transform: 'scale(1.05)',
                    }
                  : iconContainerStyle
              }
            >
              {copiedDetails ? (
                <Check size={17} strokeWidth={2.25} />
              ) : (
                <Copy size={17} strokeWidth={1.75} style={{ color: tokens.muted }} />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span
                className="block text-sm font-semibold leading-[1.45] truncate"
                style={{ color: copiedDetails ? tokens.accent : tokens.text }}
              >
                {copiedDetails ? t.shareCopied : t.shareCopyDetails}
              </span>
              <span
                className="block text-xs leading-[1.45] truncate"
                style={{ color: tokens.muted }}
              >
                {t.shareCopyDetailsSub}
              </span>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
