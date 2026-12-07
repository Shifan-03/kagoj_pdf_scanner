import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  Camera,
  Check,
  FolderOpen,
  GraduationCap,
  Layers,
  Lock,
  Minimize2,
  Sliders,
  Sparkles,
  Split,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import type { DocRecord, Lang, QualityPreset, ToolType } from '../types/kagoj';
import { ErrorBoundary } from './ErrorBoundary';
import type { BinarySearchCompressionProgress } from '../utils/pdfEngineCore';
import { COPY, formatBytes, formatPages, type ThemeTokens } from '../utils/themeTokens';

const CoverPageBuilderModal = lazy(() =>
  import('./CoverPageBuilderModal').then((m) => ({ default: m.CoverPageBuilderModal }))
);

interface PdfToolsViewProps {
  tokens: ThemeTokens;
  liteMode: boolean;
  lang: Lang;
  docs: DocRecord[];
  activeTool: ToolType;
  preselectedDocId?: string;
  onSelectTool: (tool: ToolType) => void;
  onAddDoc: (doc: DocRecord) => void;
  onUpdateDoc: (doc: DocRecord) => void;
  onOpenViewer: (doc: DocRecord) => void;
  onFilterDoc?: (doc: DocRecord) => void;
  onOpenScan?: () => void;
  onShowToast: (msg: string) => void;
}

export const PdfToolsView: React.FC<PdfToolsViewProps> = ({
  tokens,
  liteMode,
  lang,
  docs,
  activeTool,
  preselectedDocId,
  onSelectTool,
  onAddDoc,
  onUpdateDoc,
  onOpenViewer,
  onFilterDoc,
  onOpenScan,
  onShowToast,
}) => {
  const t = COPY[lang];
  const [selectedDocId, setSelectedDocId] = useState<string>(
    preselectedDocId || docs[0]?.id || ''
  );

  // Merge state
  const [mergeIds, setMergeIds] = useState<string[]>(() =>
    docs.slice(0, 2).map((d) => d.id)
  );
  const [mergeName, setMergeName] = useState('Merged_Notes.pdf');

  // Split state
  const [splitMode, setSplitMode] = useState<'range' | 'single'>('range');
  const [splitRange, setSplitRange] = useState('1-2');

  // Compress state
  const [compressMode, setCompressMode] = useState<'target' | 'preset'>('target');
  const [targetSizeMb, setTargetSizeMb] = useState<number>(1);
  const [compressQuality, setCompressQuality] = useState<QualityPreset>('low');
  const [compressProgress, setCompressProgress] = useState<BinarySearchCompressionProgress | null>(null);
  const [compressResult, setCompressResult] = useState<{
    before: number;
    after: number;
    savedPct: number;
    doc: DocRecord;
    summaryLabel?: string;
    targetMet?: boolean;
  } | null>(null);

  // Cover page modal state
  const [coverModalOpen, setCoverModalOpen] = useState(false);

  // Reorder/Delete state
  const [pageOrder, setPageOrder] = useState<number[]>([]);

  // Lock/Unlock state
  const [pwInput, setPwInput] = useState('');
  const [pwConfirm, setPwConfirm] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (preselectedDocId) setSelectedDocId(preselectedDocId);
    else if (!docs.some((d) => d.id === selectedDocId) && docs[0]) {
      setSelectedDocId(docs[0].id);
    }
  }, [preselectedDocId, docs, selectedDocId]);

  const selectedDoc = docs.find((d) => d.id === selectedDocId) ?? docs[0];

  useEffect(() => {
    if (selectedDoc) {
      setPageOrder(Array.from({ length: selectedDoc.pageCount }, (_, i) => i));
      setSplitRange(selectedDoc.pageCount > 1 ? `1-${Math.min(2, selectedDoc.pageCount)}` : '1');
    }
    setCompressResult(null);
    setCompressProgress(null);
    setErrorMsg(null);
  }, [selectedDoc?.id, selectedDoc?.pageCount]);

  const handleImportExternalPdf = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      const [{ PDFDocument }, { renderPdfPagesToDataUrls }] = await Promise.all([
        import('pdf-lib'),
        import('../utils/pdfRenderer'),
      ]);
      for (const file of Array.from(files)) {
        if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
          setErrorMsg('Please choose a valid .pdf file.');
          continue;
        }
        const buf = new Uint8Array(await file.arrayBuffer());
        const loaded = await PDFDocument.load(buf);
        const count = loaded.getPageCount();
        const { pageThumbnails } = await renderPdfPagesToDataUrls(buf, {
          targetWidth: 1100,
          maxPagesToRender: 35,
        });
        const doc: DocRecord = {
          id: `pdf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: file.name,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          pageCount: count,
          sizeBytes: buf.byteLength,
          accentColor: tokens.accent,
          isLocked: false,
          pageThumbnails,
          pdfBytes: buf,
        };
        onAddDoc(doc);
        setSelectedDocId(doc.id);
        setMergeIds((prev) => [...prev, doc.id]);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load imported PDF.');
    } finally {
      setBusy(false);
    }
  };

  const toolTabs: Array<{ id: ToolType; label: string; Icon: React.ElementType }> = [
    { id: 'merge', label: t.toolMergeTitle, Icon: Layers },
    { id: 'split', label: t.toolSplitTitle, Icon: Split },
    { id: 'compress', label: t.toolCompressTitle, Icon: Minimize2 },
    { id: 'cover', label: t.toolCoverTitle, Icon: GraduationCap },
    { id: 'reorder', label: lang === 'bn' ? 'পেজ সাজাও' : 'Reorder', Icon: ArrowUpDown },
    { id: 'lock', label: t.toolLockTitle, Icon: Lock },
  ];

  // Action Handlers
  const lockedNotice =
    lang === 'bn'
      ? 'এই PDF-টি পাসওয়ার্ড লক করা। ব্যবহার করার আগে আনলক করো।'
      : 'This PDF is password-locked. Unlock it first in the Lock tab.';

  const runMerge = async () => {
    setErrorMsg(null);
    const chosen = mergeIds
      .map((id) => docs.find((d) => d.id === id))
      .filter((d): d is DocRecord => Boolean(d && !d.isLocked));
    if (chosen.length < 2) {
      setErrorMsg(
        lang === 'bn'
          ? 'মার্জ করতে কমপক্ষে ২টি আনলক করা PDF বেছে নাও।'
          : 'Select at least 2 unlocked PDFs to merge.'
      );
      return;
    }
    setBusy(true);
    try {
      const { mergePdfBytes } = await import('../utils/pdfEngine');
      const { pdfBytes, pageCount } = await mergePdfBytes(
        chosen.map((d) => d.pdfBytes),
        mergeName
      );
      const thumbs = chosen.flatMap((d) =>
        Array.from({ length: d.pageCount }, (_, i) => d.pageThumbnails[i] ?? '')
      );
      const finalName = mergeName.trim().toLowerCase().endsWith('.pdf')
        ? mergeName.trim()
        : `${mergeName.trim() || 'Merged'}.pdf`;
      const created: DocRecord = {
        id: `merge-${Date.now()}`,
        title: finalName,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        pageCount,
        sizeBytes: pdfBytes.byteLength,
        accentColor: tokens.accent,
        isLocked: false,
        pageThumbnails: thumbs,
        pdfBytes,
      };
      onAddDoc(created);
      onShowToast(t.toastReady);
      onOpenViewer(created);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Merge failed');
    } finally {
      setBusy(false);
    }
  };

  const runSplit = async () => {
    if (!selectedDoc) return;
    if (selectedDoc.isLocked) {
      setErrorMsg(lockedNotice);
      return;
    }
    setErrorMsg(null);
    setBusy(true);
    try {
      const [{ splitPdfBytes }, { renderSinglePdfPageDataUrl }] = await Promise.all([
        import('../utils/pdfEngine'),
        import('../utils/pdfRenderer'),
      ]);
      const results = await splitPdfBytes(selectedDoc.pdfBytes, splitMode, splitRange);
      const baseTitle = selectedDoc.title.replace(/\.pdf$/i, '');
      const createdDocs: DocRecord[] = [];
      for (let i = 0; i < results.length; i++) {
        const r = results[i];
        const thumbs: string[] = [];
        for (const idx of r.pageIndices) {
          const existing = selectedDoc.pageThumbnails[idx];
          thumbs.push(
            existing || (await renderSinglePdfPageDataUrl(selectedDoc.pdfBytes, idx + 1, 1100))
          );
        }
        createdDocs.push({
          id: `split-${Date.now()}-${i}`,
          title: `${baseTitle}_${r.labelSuffix}.pdf`,
          createdAt: Date.now() + i,
          updatedAt: Date.now() + i,
          pageCount: r.pageIndices.length,
          sizeBytes: r.pdfBytes.byteLength,
          accentColor: tokens.accent,
          isLocked: false,
          pageThumbnails: thumbs,
          pdfBytes: r.pdfBytes,
        });
      }
      createdDocs.forEach((d) => onAddDoc(d));
      onShowToast(
        lang === 'bn'
          ? `${createdDocs.length}টি স্প্লিট PDF তৈরি হয়েছে!`
          : `Created ${createdDocs.length} split PDF(s)!`
      );
      if (createdDocs[0]) onOpenViewer(createdDocs[0]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Split failed');
    } finally {
      setBusy(false);
    }
  };

  const runCompress = async () => {
    if (!selectedDoc) return;
    if (selectedDoc.isLocked) {
      setErrorMsg(lockedNotice);
      return;
    }
    setErrorMsg(null);
    setCompressProgress(null);
    setBusy(true);
    try {
      const before = selectedDoc.sizeBytes;
      const baseTitle = `${selectedDoc.title.replace(/\.pdf$/i, '')} (Compressed)`;

      const [
        { buildPdfFromImages, compressPdfToTargetSize, qualityToJpegScale },
        { renderPdfPagesToDataUrls, renderSinglePdfPageDataUrl },
        { processImageBatch },
      ] = await Promise.all([
        import('../utils/pdfEngine'),
        import('../utils/pdfRenderer'),
        import('../utils/imageFilters'),
      ]);

      if (compressMode === 'target') {
        const clampedMb = Math.max(0.15, Math.min(25, Number.isFinite(targetSizeMb) ? targetSizeMb : 1));
        const targetBytes = Math.round(clampedMb * 1024 * 1024);

        const rendered = await renderPdfPagesToDataUrls(selectedDoc.pdfBytes, {
          targetWidth: 1600,
          jpegQuality: 0.82,
          maxPagesToRender: 60,
        });
        const sourceImages =
          rendered.pageThumbnails.length > 0 ? rendered.pageThumbnails : selectedDoc.pageThumbnails;

        const result = await compressPdfToTargetSize(selectedDoc.pdfBytes, {
          targetBytes,
          sourceImages,
          title: baseTitle,
          onProgress: (info) => setCompressProgress(info),
        });

        const after = result.pdfBytes.byteLength;
        const savedPct = before > after ? Math.round(((before - after) / before) * 100) : 0;
        const qualityPct = Math.round(result.finalQuality * 100);

        const compressedDoc: DocRecord = {
          id: `comp-${Date.now()}`,
          title: `${selectedDoc.title.replace(/\.pdf$/i, '')}_under${clampedMb}MB.pdf`,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          pageCount: selectedDoc.pageCount,
          sizeBytes: after,
          accentColor: tokens.accent,
          isLocked: false,
          pageThumbnails: result.thumbnails,
          pdfBytes: result.pdfBytes,
        };
        onAddDoc(compressedDoc);
        setCompressResult({
          before,
          after,
          savedPct,
          doc: compressedDoc,
          targetMet: result.targetMet,
          summaryLabel: `${result.finalWidth}px · ${qualityPct}% JPEG (${result.attempts} passes)`,
        });
        onShowToast(
          result.targetMet
            ? lang === 'bn'
              ? `${clampedMb} MB-এর নিচে কমপ্রেস সম্পন্ন!`
              : `Compressed under ${clampedMb} MB!`
            : t.toastReady
        );
      } else {
        const { jpegQuality, maxWidth } = qualityToJpegScale(compressQuality);
        const sourceImages: string[] = [];
        for (let i = 0; i < selectedDoc.pageCount; i++) {
          const srcImg =
            selectedDoc.pageThumbnails[i] ||
            (await renderSinglePdfPageDataUrl(selectedDoc.pdfBytes, i + 1, 1200));
          sourceImages.push(srcImg);
        }
        const batchResults = await processImageBatch(
          sourceImages.map((sourceDataUrl) => ({
            sourceDataUrl,
            options: {
              mode: 'original',
              brightness: 0,
              contrast: 0,
              rotation: 0,
              crop: { x: 0, y: 0, w: 1, h: 1 },
              maxWidth: Math.min(maxWidth, compressQuality === 'low' ? 760 : maxWidth),
              quality: compressQuality === 'low' ? 0.34 : jpegQuality,
            },
          }))
        );
        const reencoded = batchResults.map((r) => r.dataUrl);
        const compressedBytes = await buildPdfFromImages(reencoded, {
          title: baseTitle,
        });
        const after = compressedBytes.byteLength;
        const savedPct = before > after ? Math.round(((before - after) / before) * 100) : 0;

        const compressedDoc: DocRecord = {
          id: `comp-${Date.now()}`,
          title: `${selectedDoc.title.replace(/\.pdf$/i, '')}_compressed.pdf`,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          pageCount: selectedDoc.pageCount,
          sizeBytes: after,
          accentColor: tokens.accent,
          isLocked: false,
          pageThumbnails: reencoded,
          pdfBytes: compressedBytes,
        };
        onAddDoc(compressedDoc);
        setCompressResult({ before, after, savedPct, doc: compressedDoc });
        onShowToast(t.toastReady);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Compression failed');
    } finally {
      setBusy(false);
      setCompressProgress(null);
    }
  };

  const runReorderSave = async () => {
    if (!selectedDoc) return;
    if (selectedDoc.isLocked) {
      setErrorMsg(lockedNotice);
      return;
    }
    setErrorMsg(null);
    setBusy(true);
    try {
      const { reorderAndDeletePdfBytes } = await import('../utils/pdfEngine');
      const rebuilt = await reorderAndDeletePdfBytes(selectedDoc.pdfBytes, pageOrder);
      const nextThumbs = pageOrder.map((idx) => selectedDoc.pageThumbnails[idx] ?? '');
      const updated: DocRecord = {
        ...selectedDoc,
        updatedAt: Date.now(),
        pageCount: pageOrder.length,
        sizeBytes: rebuilt.byteLength,
        pageThumbnails: nextThumbs,
        pdfBytes: rebuilt,
      };
      onUpdateDoc(updated);
      onShowToast(t.toastReady);
      onOpenViewer(updated);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update pages');
    } finally {
      setBusy(false);
    }
  };

  const runLockToggle = async () => {
    if (!selectedDoc) return;
    setErrorMsg(null);
    try {
      if (!selectedDoc.isLocked) {
        if (pwInput.length < 4) {
          setErrorMsg(lang === 'bn' ? 'কমপক্ষে ৪ অক্ষরের পাসওয়ার্ড দাও।' : 'Use at least 4 characters.');
          return;
        }
        if (pwInput !== pwConfirm) {
          setErrorMsg(lang === 'bn' ? 'পাসওয়ার্ড দুটি মেলেনি।' : 'Passwords do not match.');
          return;
        }
        const { hashPassword } = await import('../utils/pdfEngine');
        const passwordHash = await hashPassword(pwInput);
        onUpdateDoc({ ...selectedDoc, isLocked: true, passwordHash, updatedAt: Date.now() });
        setPwInput('');
        setPwConfirm('');
        onShowToast(lang === 'bn' ? 'PDF লক করা হয়েছে!' : 'PDF password-locked!');
      } else {
        const { verifyPassword } = await import('../utils/pdfEngine');
        const valid = await verifyPassword(pwInput, selectedDoc.passwordHash);
        if (!valid) {
          setErrorMsg(lang === 'bn' ? 'ভুল পাসওয়ার্ড!' : 'Incorrect password.');
          return;
        }
        onUpdateDoc({ ...selectedDoc, isLocked: false, passwordHash: undefined, updatedAt: Date.now() });
        setPwInput('');
        onShowToast(lang === 'bn' ? 'PDF আনলক করা হয়েছে!' : 'PDF unlocked!');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update PDF lock.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.02em]" style={{ color: tokens.text }}>
            {t.toolsHeading}
          </h1>
          <p className="text-xs sm:text-sm mt-0.5" style={{ color: tokens.muted }}>
            {lang === 'bn'
              ? 'সব PDF টুল ১০০% অফলাইন — ডিভাইসেই প্রসেস হয়।'
              : 'All 6 PDF tools run offline on your device.'}
          </p>
        </div>

        <label
          className="kagoj-bx kagoj-bx-press h-10 px-4 rounded-xl text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
          style={{
            backgroundColor: tokens.card,
            color: tokens.text,
            borderColor: tokens.inkBorder,
            boxShadow: liteMode ? 'none' : tokens.ambientShadowSm,
          }}
        >
          <Upload size={15} strokeWidth={1.75} style={{ color: tokens.muted }} />
          <span>{lang === 'bn' ? 'বাইরের PDF আনো' : 'Upload PDF'}</span>
          <input
            type="file"
            accept="application/pdf"
            multiple
            className="hidden"
            onChange={(e) => {
              void handleImportExternalPdf(e.target.files);
              e.target.value = '';
            }}
          />
        </label>
      </div>

      {/* Tool Selector Tabs */}
      <div className="flex flex-wrap gap-2">
        {toolTabs.map(({ id, label, Icon }) => {
          const active = activeTool === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTool(id)}
              className="kagoj-bx kagoj-bx-press h-10 px-4 rounded-full text-xs sm:text-sm font-medium inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: active ? tokens.accent : tokens.card,
                color: active ? tokens.accentText : tokens.text,
                borderColor: active ? tokens.accent : tokens.inkBorder,
                boxShadow: liteMode ? 'none' : tokens.ambientShadowSm,
              }}
            >
              <Icon
                size={15}
                strokeWidth={1.75}
                style={{ color: active ? tokens.accentText : tokens.muted }}
              />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Active Tool Workbench */}
      <div
        className="kagoj-bx rounded-xl p-5 sm:p-6 space-y-5"
        style={{
          backgroundColor: tokens.card,
          borderColor: tokens.inkBorder,
          boxShadow: liteMode ? 'none' : tokens.ambientShadow,
        }}
      >
        {/* Empty library state for document-dependent tools */}
        {docs.length === 0 && activeTool !== 'cover' && (
          <div className="py-8 text-center space-y-5">
            <div
              className="w-12 h-12 mx-auto rounded-xl flex items-center justify-center"
              style={{ backgroundColor: tokens.iconBg, color: tokens.text }}
            >
              <FolderOpen size={22} strokeWidth={1.75} />
            </div>
            <div className="space-y-1.5 max-w-md mx-auto">
              <h2
                className="text-base sm:text-[17px] font-semibold tracking-[-0.015em]"
                style={{ color: tokens.text }}
              >
                {t.emptyDocsTitle}
              </h2>
              <p className="text-xs sm:text-sm leading-relaxed" style={{ color: tokens.muted }}>
                {t.emptyDocsSub}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {onOpenScan && (
                <button
                  type="button"
                  onClick={onOpenScan}
                  className="kagoj-bx kagoj-bx-press h-11 px-5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: tokens.accent,
                    color: tokens.accentText,
                    borderColor: tokens.accent,
                    boxShadow: liteMode ? 'none' : tokens.ambientShadowSm,
                  }}
                >
                  <Camera size={16} strokeWidth={1.75} />
                  <span>{t.emptyActionScan}</span>
                </button>
              )}
              <label
                className="kagoj-bx kagoj-bx-press h-11 px-4 rounded-xl text-sm font-medium inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: tokens.cardAlt,
                  color: tokens.text,
                  borderColor: tokens.inkBorder,
                }}
              >
                <Upload size={16} strokeWidth={1.75} style={{ color: tokens.muted }} />
                <span>{lang === 'bn' ? 'PDF আপলোড' : 'Upload PDF'}</span>
                <input
                  type="file"
                  accept="application/pdf"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    void handleImportExternalPdf(e.target.files);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>
        )}

        {/* Document picker for single-doc tools */}
        {docs.length > 0 && activeTool !== 'merge' && activeTool !== 'cover' && (
          <div className="space-y-2">
            <label
              className="text-xs font-medium uppercase tracking-wider block"
              style={{ color: tokens.muted }}
            >
              {lang === 'bn' ? 'ডকুমেন্ট বেছে নাও' : 'Select Document'}
            </label>
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
              <select
                value={selectedDoc?.id ?? ''}
                onChange={(e) => setSelectedDocId(e.target.value)}
                className="kagoj-bx flex-1 min-w-[200px] h-11 px-3.5 rounded-xl text-sm font-medium cursor-pointer"
                style={{
                  backgroundColor: tokens.cardAlt,
                  color: tokens.text,
                  borderColor: tokens.inkBorder,
                }}
              >
                {docs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title} ({formatPages(d.pageCount, lang)} · {formatBytes(d.sizeBytes, lang)})
                  </option>
                ))}
              </select>

              {onFilterDoc && selectedDoc && !selectedDoc.isLocked && (
                <button
                  type="button"
                  onClick={() => onFilterDoc(selectedDoc)}
                  className="kagoj-bx kagoj-bx-press h-11 px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                  style={{
                    backgroundColor: tokens.cardAlt,
                    color: tokens.text,
                    borderColor: tokens.inkBorder,
                  }}
                >
                  <Sliders size={14} strokeWidth={1.75} style={{ color: tokens.accent }} />
                  <span>{lang === 'bn' ? 'ফিল্টার ও এডিট' : 'Filter & Edit'}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* MERGE TOOL */}
        {activeTool === 'merge' && docs.length > 0 && (() => {
          const validMergeCount = mergeIds.filter((id) =>
            docs.some((d) => d.id === id && !d.isLocked)
          ).length;
          return (
            <div className="space-y-5">
              <h2 className="text-lg font-semibold tracking-[-0.02em]">
                {t.toolMergeTitle} · {t.toolMergeSub}
              </h2>
              <div className="space-y-2">
                {docs.map((doc) => {
                  const checked = !doc.isLocked && mergeIds.includes(doc.id);
                  return (
                    <label
                      key={doc.id}
                      className={`kagoj-bx rounded-xl p-3.5 flex items-center justify-between gap-3 ${
                        doc.isLocked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
                      }`}
                      style={{
                        backgroundColor: checked ? tokens.accentSoft : tokens.cardAlt,
                        borderColor: checked ? tokens.accentBorder : tokens.inkBorder,
                      }}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          disabled={doc.isLocked}
                          checked={checked}
                          onChange={(e) => {
                            if (doc.isLocked) return;
                            if (e.target.checked) setMergeIds((prev) => [...prev, doc.id]);
                            else setMergeIds((prev) => prev.filter((id) => id !== doc.id));
                          }}
                          className="w-4 h-4 rounded accent-emerald-600"
                        />
                        <span className="font-medium text-sm truncate">{doc.title}</span>
                        {doc.isLocked && (
                          <Lock size={13} strokeWidth={1.75} className="shrink-0" style={{ color: tokens.muted }} />
                        )}
                      </div>
                      <span className="text-xs tabular-nums shrink-0" style={{ color: tokens.muted }}>
                        {formatPages(doc.pageCount, lang)}
                      </span>
                    </label>
                  );
                })}
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium" style={{ color: tokens.muted }}>
                  {lang === 'bn' ? 'নতুন ফাইলের নাম' : 'Output File Name'}
                </span>
                <input
                  type="text"
                  value={mergeName}
                  onChange={(e) => setMergeName(e.target.value)}
                  className="kagoj-bx w-full h-11 px-3.5 rounded-xl text-sm"
                  style={{ backgroundColor: tokens.cardAlt, color: tokens.text, borderColor: tokens.inkBorder }}
                />
              </label>

              <button
                type="button"
                disabled={busy}
                onClick={runMerge}
                className="kagoj-bx kagoj-bx-press h-11 px-5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                style={{
                  backgroundColor: tokens.accent,
                  color: tokens.accentText,
                  borderColor: tokens.accent,
                  boxShadow: liteMode ? 'none' : tokens.ambientShadowSm,
                }}
              >
                <Layers size={16} strokeWidth={1.75} />
                <span>
                  {busy
                    ? 'Merging...'
                    : lang === 'bn'
                    ? `মার্জ করো (${validMergeCount} টি)`
                    : `Merge ${validMergeCount} PDFs`}
                </span>
              </button>
            </div>
          );
        })()}

        {/* LOCKED GUARD FOR SPLIT / COMPRESS / REORDER */}
        {(activeTool === 'split' || activeTool === 'compress' || activeTool === 'reorder') &&
          selectedDoc?.isLocked && (
            <div
              className="kagoj-bx rounded-xl p-5 flex flex-wrap items-center justify-between gap-4"
              style={{ backgroundColor: tokens.cardAlt, borderColor: tokens.inkBorder }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: tokens.iconBg, color: tokens.accent }}
                >
                  <Lock size={18} strokeWidth={1.75} />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{selectedDoc.title}</p>
                  <p className="text-xs" style={{ color: tokens.muted }}>
                    {lockedNotice}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSelectTool('lock')}
                className="kagoj-bx kagoj-bx-press h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                style={{
                  backgroundColor: tokens.accent,
                  color: tokens.accentText,
                  borderColor: tokens.accent,
                }}
              >
                <Unlock size={14} strokeWidth={1.75} />
                <span>{lang === 'bn' ? 'এখনই আনলক করো' : 'Unlock PDF'}</span>
              </button>
            </div>
          )}

        {/* SPLIT TOOL */}
        {activeTool === 'split' && selectedDoc && !selectedDoc.isLocked && (
          <div className="space-y-5">
            <h2 className="text-lg font-semibold tracking-[-0.02em]">
              {t.toolSplitTitle} · {t.toolSplitSub}
            </h2>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSplitMode('range')}
                className="kagoj-bx h-10 px-4 rounded-xl text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: splitMode === 'range' ? tokens.accentSoft : tokens.cardAlt,
                  color: splitMode === 'range' ? tokens.accent : tokens.text,
                  borderColor: splitMode === 'range' ? tokens.accentBorder : tokens.inkBorder,
                }}
              >
                {lang === 'bn' ? 'পেজ রেঞ্জ (যেমন 1-2)' : 'Page Range (e.g. 1-2)'}
              </button>
              <button
                type="button"
                onClick={() => setSplitMode('single')}
                className="kagoj-bx h-10 px-4 rounded-xl text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: splitMode === 'single' ? tokens.accentSoft : tokens.cardAlt,
                  color: splitMode === 'single' ? tokens.accent : tokens.text,
                  borderColor: splitMode === 'single' ? tokens.accentBorder : tokens.inkBorder,
                }}
              >
                {lang === 'bn' ? 'প্রতি পেজ আলাদা PDF' : 'Split Into Single Pages'}
              </button>
            </div>

            {splitMode === 'range' && (
              <label className="block space-y-1.5">
                <span className="text-xs font-medium" style={{ color: tokens.muted }}>
                  {lang === 'bn'
                    ? `কোন পেজগুলো নেবে? (মোট ${selectedDoc.pageCount} পেজ)`
                    : `Pages to extract (1–${selectedDoc.pageCount})`}
                </span>
                <input
                  type="text"
                  value={splitRange}
                  onChange={(e) => setSplitRange(e.target.value)}
                  placeholder="1-2, 4"
                  className="kagoj-bx w-full h-11 px-3.5 rounded-xl text-sm"
                  style={{ backgroundColor: tokens.cardAlt, color: tokens.text, borderColor: tokens.inkBorder }}
                />
              </label>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={runSplit}
              className="kagoj-bx kagoj-bx-press h-11 px-5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              style={{
                backgroundColor: tokens.accent,
                color: tokens.accentText,
                borderColor: tokens.accent,
                boxShadow: liteMode ? 'none' : tokens.ambientShadowSm,
              }}
            >
              <Split size={16} strokeWidth={1.75} />
              <span>{busy ? 'Splitting...' : lang === 'bn' ? 'PDF ভাগ করো' : 'Split PDF'}</span>
            </button>
          </div>
        )}

        {/* COMPRESS TOOL */}
        {activeTool === 'compress' && selectedDoc && !selectedDoc.isLocked && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold tracking-[-0.02em]">
                {t.toolCompressTitle} · {t.toolCompressSub}
              </h2>
              <div className="inline-flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setCompressMode('target')}
                  className="kagoj-bx h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: compressMode === 'target' ? tokens.accentSoft : tokens.cardAlt,
                    color: compressMode === 'target' ? tokens.accent : tokens.muted,
                    borderColor: compressMode === 'target' ? tokens.accentBorder : tokens.inkBorder,
                  }}
                >
                  <Sparkles size={12} strokeWidth={1.75} />
                  <span>{lang === 'bn' ? 'LMS টার্গেট সাইজ' : 'LMS Target Size'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCompressMode('preset')}
                  className="kagoj-bx h-8 px-3 rounded-lg text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: compressMode === 'preset' ? tokens.accentSoft : tokens.cardAlt,
                    color: compressMode === 'preset' ? tokens.accent : tokens.muted,
                    borderColor: compressMode === 'preset' ? tokens.accentBorder : tokens.inkBorder,
                  }}
                >
                  {lang === 'bn' ? 'প্রিসেট' : 'Presets'}
                </button>
              </div>
            </div>

            {compressMode === 'target' ? (
              <div className="space-y-3.5">
                <p className="text-xs leading-relaxed" style={{ color: tokens.muted }}>
                  {lang === 'bn'
                    ? 'Google Classroom বা Moodle লিমিট অনুযায়ী টার্গেট বেছে নাও — লেখা ঝাপসা না করে অটো অপ্টিমাইজ হবে।'
                    : 'Pick a Google Classroom / Moodle upload limit. Binary search finds the sharpest DPI & JPEG quality that fits.'}
                </p>
                <div className="grid grid-cols-3 gap-2.5">
                  {[
                    { mb: 1, label: '< 1 MB', sub: lang === 'bn' ? 'সর্বোচ্চ হালকা' : 'Strict LMS' },
                    { mb: 2, label: '< 2 MB', sub: lang === 'bn' ? 'ক্লাসরুম সেরা' : 'Classroom' },
                    { mb: 5, label: '< 5 MB', sub: lang === 'bn' ? 'হাই-রেজ' : 'Moodle HD' },
                  ].map((opt) => {
                    const active = targetSizeMb === opt.mb;
                    return (
                      <button
                        key={opt.mb}
                        type="button"
                        onClick={() => setTargetSizeMb(opt.mb)}
                        className="kagoj-bx apple-tactile py-3 px-2 rounded-xl text-center cursor-pointer"
                        style={{
                          backgroundColor: active ? tokens.accentSoft : tokens.cardAlt,
                          color: active ? tokens.accent : tokens.text,
                          borderColor: active ? tokens.accentBorder : tokens.inkBorder,
                        }}
                      >
                        <div className="text-sm font-semibold tabular-nums">{opt.label}</div>
                        <div className="text-[11px] mt-0.5 opacity-80">{opt.sub}</div>
                      </button>
                    );
                  })}
                </div>

                <label className="flex items-center gap-3 pt-1">
                  <span className="text-xs font-medium shrink-0" style={{ color: tokens.muted }}>
                    {lang === 'bn' ? 'কাস্টম (MB):' : 'Custom Limit (MB):'}
                  </span>
                  <input
                    type="number"
                    min={0.2}
                    max={25}
                    step={0.1}
                    value={targetSizeMb}
                    onChange={(e) => setTargetSizeMb(parseFloat(e.target.value) || 1)}
                    className="kagoj-bx w-28 h-9 px-3 rounded-xl text-xs font-medium tabular-nums"
                    style={{
                      backgroundColor: tokens.cardAlt,
                      color: tokens.text,
                      borderColor: tokens.inkBorder,
                    }}
                  />
                </label>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2.5">
                {([
                  { id: 'low', title: lang === 'bn' ? 'বেশি কমপ্রেস' : 'High (Tiny)' },
                  { id: 'medium', title: lang === 'bn' ? 'ব্যালেন্সড' : 'Medium' },
                  { id: 'high', title: lang === 'bn' ? 'হালকা কমপ্রেস' : 'Light (Sharp)' },
                ] as const).map((p) => {
                  const active = compressQuality === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setCompressQuality(p.id)}
                      className="kagoj-bx h-11 px-2 rounded-xl text-xs font-medium cursor-pointer"
                      style={{
                        backgroundColor: active ? tokens.accentSoft : tokens.cardAlt,
                        color: active ? tokens.accent : tokens.text,
                        borderColor: active ? tokens.accentBorder : tokens.inkBorder,
                      }}
                    >
                      {p.title}
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={runCompress}
              className="kagoj-bx kagoj-bx-press h-11 px-5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              style={{
                backgroundColor: tokens.accent,
                color: tokens.accentText,
                borderColor: tokens.accent,
                boxShadow: liteMode ? 'none' : tokens.ambientShadowSm,
              }}
            >
              <Minimize2 size={16} strokeWidth={1.75} />
              <span>
                {busy
                  ? compressProgress
                    ? `${lang === 'bn' ? 'অপ্টিমাইজ' : 'Pass'} ${compressProgress.attempt}/${compressProgress.maxAttempts} · ${compressProgress.maxWidth}px (${formatBytes(compressProgress.currentBytes, lang)})`
                    : lang === 'bn'
                    ? 'কমপ্রেস হচ্ছে...'
                    : 'Optimizing...'
                  : compressMode === 'target'
                  ? lang === 'bn'
                    ? `< ${targetSizeMb} MB-এ ফিট করো`
                    : `Smart Compress < ${targetSizeMb} MB`
                  : lang === 'bn'
                  ? 'সাইজ কমাও'
                  : 'Compress Now'}
              </span>
            </button>

            {compressResult && (
              <div
                className="kagoj-bx rounded-xl p-4 space-y-2.5"
                style={{
                  backgroundColor: tokens.accentSoft,
                  color: tokens.text,
                  borderColor: tokens.accentBorder,
                }}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div
                    className="text-xs font-semibold tracking-wider uppercase"
                    style={{ color: tokens.accent }}
                  >
                    {compressResult.targetMet === false
                      ? lang === 'bn'
                        ? 'সর্বনিম্ন সম্ভব সাইজ'
                        : 'MINIMUM ACHIEVABLE'
                      : 'COMPRESSED'}
                  </div>
                  {compressResult.summaryLabel && (
                    <span
                      className="text-[11px] font-medium px-2.5 py-0.5 rounded-full border tabular-nums"
                      style={{
                        backgroundColor: tokens.card,
                        borderColor: tokens.inkBorder,
                        color: tokens.muted,
                      }}
                    >
                      {compressResult.summaryLabel}
                    </span>
                  )}
                </div>
                <div className="text-2xl font-semibold tracking-[-0.02em] tabular-nums">
                  {formatBytes(compressResult.before, lang)} →{' '}
                  {formatBytes(compressResult.after, lang)}
                </div>
                <div
                  className="h-2 rounded-full overflow-hidden border"
                  style={{ backgroundColor: tokens.card, borderColor: tokens.inkBorder }}
                >
                  <div
                    className="h-full w-full origin-left rounded-full"
                    style={{
                      backgroundColor: tokens.accent,
                      transform: `scaleX(${Math.max(0.1, Math.min(1, (100 - compressResult.savedPct) / 100))})`,
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-xs font-medium pt-0.5 tabular-nums">
                  <span style={{ color: tokens.muted }}>Saved {compressResult.savedPct}%</span>
                  <button
                    type="button"
                    onClick={() => onOpenViewer(compressResult.doc)}
                    className="font-semibold underline cursor-pointer"
                    style={{ color: tokens.accent }}
                  >
                    Open compressed PDF →
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* COVER PAGE BUILDER TOOL */}
        {activeTool === 'cover' && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold tracking-[-0.02em] flex items-center gap-2.5">
              <span
                className="w-8 h-8 rounded-lg flex items-center justify-center"
                style={{ backgroundColor: tokens.iconBg, color: tokens.text }}
              >
                <GraduationCap size={18} strokeWidth={1.75} />
              </span>
              <span>
                {t.toolCoverTitle} · {t.toolCoverSub}
              </span>
            </h2>
            <p className="text-sm leading-relaxed" style={{ color: tokens.muted }}>
              {lang === 'bn'
                ? 'বিশ্ববিদ্যালয় বা কলেজের অ্যাসাইনমেন্টের জন্য পরিচ্ছন্ন কভার পেজ বানাও এবং যেকোনো স্ক্যান বা PDF-এর সামনে এক ট্যাপেই জুড়ে দাও।'
                : 'Design a crisp academic cover page with your University, Course, Student ID, and Teacher details, then prepend it directly to any scanned note or PDF.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setCoverModalOpen(true)}
                className="kagoj-bx kagoj-bx-press h-11 px-5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                style={{
                  backgroundColor: tokens.accent,
                  color: tokens.accentText,
                  borderColor: tokens.accent,
                  boxShadow: liteMode ? 'none' : tokens.ambientShadowSm,
                }}
              >
                <GraduationCap size={17} strokeWidth={1.75} />
                <span>{lang === 'bn' ? 'কভার পেজ বানাও' : 'Open Cover Page Builder'}</span>
              </button>
            </div>
          </div>
        )}

        {/* REORDER / DELETE PAGES TOOL */}
        {activeTool === 'reorder' && selectedDoc && !selectedDoc.isLocked && (
          <div className="space-y-5">
            <h2 className="text-lg font-semibold tracking-[-0.02em]">
              {t.toolReorderTitle} · {t.toolReorderSub}
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              {pageOrder.map((origIdx, pos) => (
                <div
                  key={`${origIdx}-${pos}`}
                  className="kagoj-bx rounded-xl p-2.5 space-y-2.5"
                  style={{ backgroundColor: tokens.cardAlt, borderColor: tokens.inkBorder }}
                >
                  <div
                    className="h-28 rounded-lg overflow-hidden border bg-white flex items-center justify-center"
                    style={{ borderColor: tokens.inkBorder }}
                  >
                    {selectedDoc.pageThumbnails[origIdx] ? (
                      <img
                        src={selectedDoc.pageThumbnails[origIdx]}
                        alt={`Page ${origIdx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-xs font-semibold tabular-nums text-neutral-500">
                        p.{origIdx + 1}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      disabled={pos === 0}
                      aria-label={`Move page ${origIdx + 1} left`}
                      onClick={() =>
                        setPageOrder((prev) => {
                          const next = [...prev];
                          [next[pos - 1], next[pos]] = [next[pos], next[pos - 1]];
                          return next;
                        })
                      }
                      className="w-7 h-7 rounded-lg flex items-center justify-center disabled:opacity-30 cursor-pointer hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
                    >
                      <ArrowLeft size={14} strokeWidth={1.75} />
                    </button>
                    <span className="text-xs font-medium tabular-nums">p.{origIdx + 1}</span>
                    <button
                      type="button"
                      disabled={pos === pageOrder.length - 1}
                      aria-label={`Move page ${origIdx + 1} right`}
                      onClick={() =>
                        setPageOrder((prev) => {
                          const next = [...prev];
                          [next[pos + 1], next[pos]] = [next[pos], next[pos + 1]];
                          return next;
                        })
                      }
                      className="w-7 h-7 rounded-lg flex items-center justify-center disabled:opacity-30 cursor-pointer hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
                    >
                      <ArrowRight size={14} strokeWidth={1.75} />
                    </button>
                    <button
                      type="button"
                      disabled={pageOrder.length <= 1}
                      aria-label={`Remove page ${origIdx + 1}`}
                      onClick={() =>
                        setPageOrder((prev) => prev.filter((_, idx) => idx !== pos))
                      }
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-red-600 dark:text-red-400 disabled:opacity-30 cursor-pointer hover:bg-red-500/10"
                    >
                      <Trash2 size={14} strokeWidth={1.75} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={runReorderSave}
              className="kagoj-bx kagoj-bx-press h-11 px-5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              style={{
                backgroundColor: tokens.accent,
                color: tokens.accentText,
                borderColor: tokens.accent,
                boxShadow: liteMode ? 'none' : tokens.ambientShadowSm,
              }}
            >
              <Check size={16} strokeWidth={1.75} />
              <span>{lang === 'bn' ? 'নতুন অর্ডার সেভ করো' : 'Save Page Order'}</span>
            </button>
          </div>
        )}

        {/* LOCK / UNLOCK TOOL */}
        {activeTool === 'lock' && selectedDoc && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold tracking-[-0.02em] flex items-center gap-2.5">
              <span
                className="w-8 h-8 rounded-lg flex items-center justify-center"
                style={{ backgroundColor: tokens.iconBg, color: tokens.text }}
              >
                {selectedDoc.isLocked ? (
                  <Unlock size={17} strokeWidth={1.75} />
                ) : (
                  <Lock size={17} strokeWidth={1.75} />
                )}
              </span>
              <span>
                {selectedDoc.isLocked
                  ? lang === 'bn'
                    ? 'PDF আনলক করো'
                    : 'Unlock Protected PDF'
                  : lang === 'bn'
                  ? 'পাসওয়ার্ড দিয়ে লক করো'
                  : 'Lock PDF with Password'}
              </span>
            </h2>

            <div className="space-y-3 max-w-md">
              <input
                type="password"
                value={pwInput}
                onChange={(e) => setPwInput(e.target.value)}
                placeholder={
                  selectedDoc.isLocked
                    ? lang === 'bn'
                      ? 'বর্তমান পাসওয়ার্ড দাও'
                      : 'Enter current password'
                    : lang === 'bn'
                    ? 'নতুন পাসওয়ার্ড (কমপক্ষে ৪ অক্ষর)'
                    : 'New password (min 4 chars)'
                }
                className="kagoj-bx w-full h-11 px-3.5 rounded-xl text-sm"
                style={{ backgroundColor: tokens.cardAlt, color: tokens.text, borderColor: tokens.inkBorder }}
              />
              {!selectedDoc.isLocked && (
                <input
                  type="password"
                  value={pwConfirm}
                  onChange={(e) => setPwConfirm(e.target.value)}
                  placeholder={lang === 'bn' ? 'পাসওয়ার্ড আবার লেখো' : 'Confirm password'}
                  className="kagoj-bx w-full h-11 px-3.5 rounded-xl text-sm"
                  style={{ backgroundColor: tokens.cardAlt, color: tokens.text, borderColor: tokens.inkBorder }}
                />
              )}

              <button
                type="button"
                onClick={runLockToggle}
                className="kagoj-bx kagoj-bx-press h-11 px-5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                style={{
                  backgroundColor: tokens.accent,
                  color: tokens.accentText,
                  borderColor: tokens.accent,
                  boxShadow: liteMode ? 'none' : tokens.ambientShadowSm,
                }}
              >
                {selectedDoc.isLocked ? (
                  <Unlock size={16} strokeWidth={1.75} />
                ) : (
                  <Lock size={16} strokeWidth={1.75} />
                )}
                <span>
                  {selectedDoc.isLocked
                    ? lang === 'bn'
                      ? 'আনলক করো'
                      : 'Unlock PDF'
                    : lang === 'bn'
                    ? 'লক সেট করো'
                    : 'Lock PDF'}
                </span>
              </button>
            </div>
          </div>
        )}

        {errorMsg && (
          <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
            {errorMsg}
          </p>
        )}
      </div>

      {coverModalOpen && (
        <ErrorBoundary lang={lang}>
          <Suspense fallback={null}>
            <CoverPageBuilderModal
              tokens={tokens}
              liteMode={liteMode}
              lang={lang}
              docs={docs}
              initialTargetDocId={selectedDoc?.id}
              onClose={() => setCoverModalOpen(false)}
              onCreateDoc={(newDoc) => {
                onAddDoc(newDoc);
                setCoverModalOpen(false);
                onShowToast(t.toastReady);
                onOpenViewer(newDoc);
              }}
            />
          </Suspense>
        </ErrorBoundary>
      )}
    </div>
  );
};
