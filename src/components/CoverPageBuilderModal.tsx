import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, FilePlus2, GraduationCap, Loader2, X } from 'lucide-react';
import type { DocRecord, Lang } from '../types/kagoj';
import {
  renderCoverPageDataUrl,
  renderCoverPageToCanvas,
  type CoverPageData,
  type CoverPageTemplateId,
} from '../utils/coverPageRenderer';
import { COPY, formatPages, type ThemeTokens } from '../utils/themeTokens';

interface CoverPageBuilderModalProps {
  tokens: ThemeTokens;
  liteMode: boolean;
  lang: Lang;
  docs: DocRecord[];
  initialTargetDocId?: string;
  onClose: () => void;
  onCreateDoc: (doc: DocRecord) => void;
}

const ACCENT_SWATCHES = [
  { label: 'Royal Blue', color: '#1D4ED8' },
  { label: 'Emerald', color: '#0F766E' },
  { label: 'Deep Ink', color: '#111111' },
  { label: 'Crimson', color: '#BE123C' },
  { label: 'Violet', color: '#6D28D9' },
];

export const CoverPageBuilderModal: React.FC<CoverPageBuilderModalProps> = ({
  tokens,
  liteMode,
  lang,
  docs,
  initialTargetDocId,
  onClose,
  onCreateDoc,
}) => {
  const t = COPY[lang];
  const unlockedDocs = docs.filter((d) => !d.isLocked);
  const [targetDocId, setTargetDocId] = useState<string>(
    initialTargetDocId && unlockedDocs.some((d) => d.id === initialTargetDocId)
      ? initialTargetDocId
      : unlockedDocs[0]?.id ?? 'standalone'
  );

  const [form, setForm] = useState<CoverPageData>(() => ({
    template: 'classic',
    universityName: 'Begum Rokeya University, Rangpur',
    department: 'Department of Computer Science & Engineering',
    courseCode: 'CSE-3201',
    courseTitle: 'Operating Systems & Concurrency',
    assignmentTopic: 'CPU Scheduling & Deadlock Avoidance Analysis',
    submittedByName: 'Shifanur Rahman',
    studentId: '12222025',
    batch: '14th Batch (2022–23)',
    submittedToName: 'Dr. Mahmudul Hasan',
    designation: 'Assistant Professor',
    submissionDate: new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
    accentColor: '#1D4ED8',
  }));

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (previewCanvasRef.current) {
      renderCoverPageToCanvas(previewCanvasRef.current, form, 540);
    }
  }, [form]);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    return () => {
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busy, onClose]);

  const updateField = <K extends keyof CoverPageData>(key: K, value: CoverPageData[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleGenerateAndPrepend = async () => {
    if (!form.universityName.trim() || !form.assignmentTopic.trim()) {
      setErrorMsg(
        lang === 'bn'
          ? 'বিশ্ববিদ্যালয়ের নাম ও অ্যাসাইনমেন্টের বিষয় লেখো।'
          : 'Please enter University Name and Assignment Topic.'
      );
      return;
    }

    setErrorMsg(null);
    setBusy(true);
    try {
      const coverDataUrl = renderCoverPageDataUrl(form, 1654);
      const targetDoc =
        targetDocId !== 'standalone'
          ? unlockedDocs.find((d) => d.id === targetDocId)
          : undefined;

      const cleanTopicSlug = form.assignmentTopic
        .trim()
        .replace(/[^a-zA-Z0-9\u0980-\u09FF]+/g, '_')
        .slice(0, 32);

      const outputTitle = targetDoc
        ? `${targetDoc.title.replace(/\.pdf$/i, '')}_with_cover.pdf`
        : `${form.courseCode.trim() || 'Assignment'}_${cleanTopicSlug || 'Cover'}.pdf`;

      const { prependCoverPageToPdfCore } = await import('../utils/pdfEngine');
      const { pdfBytes, pageCount } = await prependCoverPageToPdfCore(
        coverDataUrl,
        targetDoc?.pdfBytes,
        outputTitle.replace(/\.pdf$/i, '')
      );

      const newDoc: DocRecord = {
        id: `cover-${Date.now()}`,
        title: outputTitle,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        pageCount,
        sizeBytes: pdfBytes.byteLength,
        accentColor: tokens.accent,
        isLocked: false,
        pageThumbnails: [coverDataUrl, ...(targetDoc?.pageThumbnails ?? [])],
        pdfBytes,
      };

      onCreateDoc(newDoc);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to build cover page PDF.');
    } finally {
      setBusy(false);
    }
  };

  const templates: Array<{ id: CoverPageTemplateId; label: string }> = [
    { id: 'classic', label: lang === 'bn' ? 'ক্লাসিক বর্ডার' : 'Classic' },
    { id: 'modern', label: lang === 'bn' ? 'মডার্ন ব্যানার' : 'Modern' },
    { id: 'minimal', label: lang === 'bn' ? 'মিনিমাল' : 'Minimal' },
  ];

  const inputStyle: React.CSSProperties = {
    backgroundColor: tokens.cardAlt,
    color: tokens.text,
    borderColor: tokens.inkBorder,
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.toolCoverTitle}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="kagoj-bx w-full max-w-5xl h-[100dvh] sm:h-[92dvh] sm:rounded-2xl overflow-hidden flex flex-col"
        style={{
          backgroundColor: tokens.canvas,
          color: tokens.text,
          borderColor: tokens.inkBorder,
          boxShadow: liteMode ? 'none' : tokens.ambientShadow,
        }}
      >
        {/* Sticky Header */}
        <header
          className="px-4 sm:px-6 py-3.5 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ backgroundColor: tokens.card, borderColor: tokens.inkBorder }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
              style={{ backgroundColor: tokens.iconBg, color: tokens.text }}
            >
              <GraduationCap size={18} strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-semibold tracking-[-0.02em] truncate">
                {t.toolCoverTitle}
              </h2>
              <p className="text-xs truncate" style={{ color: tokens.muted }}>
                {t.toolCoverSub}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={busy}
              onClick={handleGenerateAndPrepend}
              className="kagoj-bx kagoj-bx-press h-10 px-4 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              style={{
                backgroundColor: tokens.accent,
                color: tokens.accentText,
                borderColor: tokens.accent,
              }}
            >
              {busy ? (
                <Loader2 size={15} strokeWidth={1.75} className="animate-spin" />
              ) : (
                <Check size={15} strokeWidth={2} />
              )}
              <span>
                {targetDocId === 'standalone'
                  ? lang === 'bn'
                    ? 'কভার সেভ'
                    : 'Save Cover'
                  : lang === 'bn'
                  ? 'PDF-এ যোগ করো'
                  : 'Prepend PDF'}
              </span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="kagoj-bx h-10 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: tokens.cardAlt,
                color: tokens.text,
                borderColor: tokens.inkBorder,
              }}
            >
              <X size={15} strokeWidth={1.75} />
              <span>{t.actionClose}</span>
            </button>
          </div>
        </header>

        {/* Main 2-Column Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Form */}
          <div className="lg:col-span-7 space-y-4">
            {/* Template + Accent Color */}
            <div
              className="kagoj-bx rounded-xl p-4 space-y-3"
              style={{ backgroundColor: tokens.card, borderColor: tokens.inkBorder }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className="text-xs font-semibold uppercase tracking-wider"
                  style={{ color: tokens.muted }}
                >
                  {lang === 'bn' ? 'টেমপ্লেট ও রঙ' : 'Template & Accent'}
                </span>
                <div className="flex items-center gap-2">
                  {ACCENT_SWATCHES.map((sw) => {
                    const selected = form.accentColor === sw.color;
                    return (
                      <button
                        key={sw.color}
                        type="button"
                        aria-label={sw.label}
                        onClick={() => updateField('accentColor', sw.color)}
                        className="w-6 h-6 rounded-full border-2 cursor-pointer transition-transform duration-150"
                        style={{
                          backgroundColor: sw.color,
                          borderColor: selected ? tokens.accent : tokens.card,
                          outline: selected ? `2px solid ${tokens.accent}` : 'none',
                          transform: selected ? 'scale(1.12)' : 'scale(1)',
                        }}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {templates.map((tpl) => {
                  const active = form.template === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => updateField('template', tpl.id)}
                      className="kagoj-bx h-9 px-2 rounded-lg text-xs font-medium cursor-pointer"
                      style={{
                        backgroundColor: active ? tokens.accentSoft : tokens.cardAlt,
                        color: active ? tokens.accent : tokens.text,
                        borderColor: active ? tokens.accentBorder : tokens.inkBorder,
                      }}
                    >
                      {tpl.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Target PDF to Prepend */}
            <div
              className="kagoj-bx rounded-xl p-4 space-y-2"
              style={{ backgroundColor: tokens.card, borderColor: tokens.inkBorder }}
            >
              <label className="text-xs font-medium flex items-center gap-1.5">
                <FilePlus2 size={14} strokeWidth={1.75} />
                <span>
                  {lang === 'bn'
                    ? 'কোন PDF-এর সামনে কভার যুক্ত করবে?'
                    : 'Attach cover before which PDF?'}
                </span>
              </label>
              <select
                value={targetDocId}
                onChange={(e) => setTargetDocId(e.target.value)}
                className="kagoj-bx w-full h-10 px-3 rounded-lg text-xs sm:text-sm font-medium cursor-pointer"
                style={inputStyle}
              >
                {unlockedDocs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title} ({formatPages(d.pageCount, lang)})
                  </option>
                ))}
                <option value="standalone">
                  {lang === 'bn' ? 'শুধু ১-পৃষ্ঠার কভার PDF বানাও' : 'Standalone 1-Page Cover PDF Only'}
                </option>
              </select>
            </div>

            {/* Institutional & Course Details */}
            <div
              className="kagoj-bx rounded-xl p-4 sm:p-5 space-y-3"
              style={{ backgroundColor: tokens.card, borderColor: tokens.inkBorder }}
            >
              <label className="block space-y-1">
                <span className="text-xs font-medium" style={{ color: tokens.muted }}>
                  {lang === 'bn' ? 'বিশ্ববিদ্যালয় / কলেজের নাম' : 'University / College Name'}
                </span>
                <input
                  type="text"
                  value={form.universityName}
                  onChange={(e) => updateField('universityName', e.target.value)}
                  className="kagoj-bx w-full h-10 px-3 rounded-lg text-sm font-normal"
                  style={inputStyle}
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium" style={{ color: tokens.muted }}>
                  {lang === 'bn' ? 'বিভাগ (Department)' : 'Department'}
                </span>
                <input
                  type="text"
                  value={form.department}
                  onChange={(e) => updateField('department', e.target.value)}
                  className="kagoj-bx w-full h-10 px-3 rounded-lg text-sm font-normal"
                  style={inputStyle}
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-xs font-medium" style={{ color: tokens.muted }}>
                    {lang === 'bn' ? 'কোর্স কোড' : 'Course Code'}
                  </span>
                  <input
                    type="text"
                    value={form.courseCode}
                    onChange={(e) => updateField('courseCode', e.target.value)}
                    className="kagoj-bx w-full h-10 px-3 rounded-lg text-sm font-normal"
                    style={inputStyle}
                  />
                </label>
                <label className="block space-y-1 sm:col-span-2">
                  <span className="text-xs font-medium" style={{ color: tokens.muted }}>
                    {lang === 'bn' ? 'কোর্সের নাম' : 'Course Title'}
                  </span>
                  <input
                    type="text"
                    value={form.courseTitle}
                    onChange={(e) => updateField('courseTitle', e.target.value)}
                    className="kagoj-bx w-full h-10 px-3 rounded-lg text-sm font-normal"
                    style={inputStyle}
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium" style={{ color: tokens.muted }}>
                  {lang === 'bn' ? 'অ্যাসাইনমেন্টের বিষয়' : 'Assignment Topic'}
                </span>
                <input
                  type="text"
                  value={form.assignmentTopic}
                  onChange={(e) => updateField('assignmentTopic', e.target.value)}
                  className="kagoj-bx w-full h-10 px-3 rounded-lg text-sm font-normal"
                  style={inputStyle}
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-2">
                  <span
                    className="text-xs font-semibold uppercase tracking-wider"
                    style={{ color: tokens.muted }}
                  >
                    {lang === 'bn' ? 'জমাদানকারী (Submitted By)' : 'Submitted By'}
                  </span>
                  <input
                    type="text"
                    placeholder={lang === 'bn' ? 'শিক্ষার্থীর নাম' : 'Student Name'}
                    value={form.submittedByName}
                    onChange={(e) => updateField('submittedByName', e.target.value)}
                    className="kagoj-bx w-full h-10 px-3 rounded-lg text-sm font-normal"
                    style={inputStyle}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="ID / Roll"
                      value={form.studentId}
                      onChange={(e) => updateField('studentId', e.target.value)}
                      className="kagoj-bx w-full h-10 px-3 rounded-lg text-sm font-normal"
                      style={inputStyle}
                    />
                    <input
                      type="text"
                      placeholder="Batch"
                      value={form.batch}
                      onChange={(e) => updateField('batch', e.target.value)}
                      className="kagoj-bx w-full h-10 px-3 rounded-lg text-sm font-normal"
                      style={inputStyle}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <span
                    className="text-xs font-semibold uppercase tracking-wider"
                    style={{ color: tokens.muted }}
                  >
                    {lang === 'bn' ? 'শিক্ষকের তথ্য (Submitted To)' : 'Submitted To'}
                  </span>
                  <input
                    type="text"
                    placeholder={lang === 'bn' ? 'শিক্ষকের নাম' : 'Teacher Name'}
                    value={form.submittedToName}
                    onChange={(e) => updateField('submittedToName', e.target.value)}
                    className="kagoj-bx w-full h-10 px-3 rounded-lg text-sm font-normal"
                    style={inputStyle}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder={lang === 'bn' ? 'পদবি' : 'Designation'}
                      value={form.designation}
                      onChange={(e) => updateField('designation', e.target.value)}
                      className="kagoj-bx w-full h-10 px-3 rounded-lg text-sm font-normal"
                      style={inputStyle}
                    />
                    <input
                      type="text"
                      placeholder={lang === 'bn' ? 'তারিখ' : 'Date'}
                      value={form.submissionDate}
                      onChange={(e) => updateField('submissionDate', e.target.value)}
                      className="kagoj-bx w-full h-10 px-3 rounded-lg text-sm font-normal"
                      style={inputStyle}
                    />
                  </div>
                </div>
              </div>
            </div>

            {errorMsg && (
              <p role="alert" className="text-xs font-medium" style={{ color: tokens.danger }}>
                {errorMsg}
              </p>
            )}
          </div>

          {/* Right: Live A4 Preview */}
          <div className="lg:col-span-5 flex flex-col items-center gap-2.5">
            <span
              className="text-xs font-semibold uppercase tracking-wider"
              style={{ color: tokens.muted }}
            >
              {lang === 'bn' ? 'লাইভ A4 প্রিভিউ' : 'Live A4 Preview'}
            </span>
            <div
              className="kagoj-bx rounded-xl p-2 bg-white w-full max-w-[360px]"
              style={{
                borderColor: tokens.inkBorder,
                boxShadow: liteMode ? 'none' : tokens.ambientShadowSm,
              }}
            >
              <canvas ref={previewCanvasRef} className="w-full h-auto block rounded-lg" />
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
