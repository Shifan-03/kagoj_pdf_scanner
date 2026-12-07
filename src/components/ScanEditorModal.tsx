import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Crop,
  Eye,
  Flashlight,
  Grid3X3,
  ImagePlus,
  RefreshCw,
  RotateCw,
  Sliders,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { CropRect, FilterMode, Lang, QualityPreset, ScannedPage } from '../types/kagoj';
import {
  autoDetectAndProcessDataUrl,
  classifyPaperSize,
  processImageDataUrl,
} from '../utils/imageFilters';
import { ManualCropOverlay } from './ManualCropOverlay';
import { buildPdfFromImages, qualityToJpegScale } from '../utils/pdfEngine';
import {
  renderCameraCaptureSampleDataUrl,
  renderSampleNoteDataUrl,
} from '../utils/sampleDocs';
import { formatBytes, type ThemeTokens } from '../utils/themeTokens';

interface ScanEditorModalProps {
  tokens: ThemeTokens;
  liteMode: boolean;
  lang: Lang;
  defaultQuality: QualityPreset;
  initialImages?: string[];
  initialTitle?: string;
  initialFilter?: FilterMode;
  autoStartCamera?: boolean;
  onClose: () => void;
  onSavePdf: (payload: {
    title: string;
    pdfBytes: Uint8Array;
    thumbnails: string[];
    accentColor: string;
  }) => void;
}

const DEFAULT_CROP: CropRect = { x: 0, y: 0, w: 1, h: 1 };

export const ScanEditorModal: React.FC<ScanEditorModalProps> = ({
  tokens,
  liteMode,
  lang,
  defaultQuality,
  initialImages,
  initialTitle,
  initialFilter = 'magic',
  autoStartCamera = false,
  onClose,
  onSavePdf,
}) => {
  const [pages, setPages] = useState<ScannedPage[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [quality, setQuality] = useState<QualityPreset>(defaultQuality);
  const [docTitle, setDocTitle] = useState(
    () => initialTitle || `Kagoj_Scan_${new Date().toISOString().slice(0, 10)}`
  );
  const [showCompareOriginal, setShowCompareOriginal] = useState(false);
  const [showCropControls, setShowCropControls] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(
    Boolean(autoStartCamera && (!initialImages || initialImages.length === 0))
  );
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [torchOn, setTorchOn] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [shutterFlash, setShutterFlash] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [savingProgress, setSavingProgress] = useState<{ done: number; total: number } | null>(
    null
  );
  const [applyingAll, setApplyingAll] = useState(false);
  const [filterThumbs, setFilterThumbs] = useState<Partial<Record<FilterMode, string>>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<'filters' | 'adjust' | 'crop' | 'save'>('filters');
  const [cropModeActive, setCropModeActive] = useState(false);
  const [uncroppedPreviewUrl, setUncroppedPreviewUrl] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  // Load initial gallery images if provided with automatic paper detection & auto-crop
  useEffect(() => {
    let cancelled = false;
    async function init() {
      if (!initialImages || initialImages.length === 0) return;
      const built: ScannedPage[] = [];
      const initContrast =
        initialFilter === 'magic' ? 4 : initialFilter === 'notes' ? 6 : 0;
      for (let i = 0; i < initialImages.length; i++) {
        const res = await autoDetectAndProcessDataUrl(initialImages[i], {
          mode: initialFilter,
          brightness: 0,
          contrast: initContrast,
          rotation: 0,
        });
        built.push({
          id: `pg-${Date.now()}-${i}`,
          label: `Page ${i + 1}`,
          originalDataUrl: initialImages[i],
          processedDataUrl: res.dataUrl,
          filter: initialFilter,
          brightness: 0,
          contrast: initContrast,
          rotation: 0,
          crop: res.bounds.crop,
          autoCropRect: res.bounds.crop,
          autoCropped: res.bounds.autoCropped,
          paperSizeLabel: res.bounds.aspectLabel,
          width: res.width,
          height: res.height,
        });
      }
      if (!cancelled) {
        setPages(built);
        setActiveIdx(0);
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, [initialImages, initialFilter]);

  // Manage live camera stream whenever cameraOpen or facingMode changes
  useEffect(() => {
    if (!cameraOpen) {
      stopCameraStream();
      return;
    }

    let cancelled = false;
    async function attachStream() {
      stopCameraStream();
      setCameraError(null);

      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Camera API unavailable');
        }

        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: facingMode },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
            },
            audio: false,
          });
        } catch {
          // Fallback for webcams/browsers that reject resolution or facingMode constraints
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }

        streamRef.current = stream;
        const track = stream.getVideoTracks()[0];
        const caps = track?.getCapabilities?.() as MediaTrackCapabilities & {
          torch?: boolean;
        };
        setTorchSupported(Boolean(caps?.torch));

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          try {
            await videoRef.current.play();
          } catch {
            // Ignore autoplay warning if muted inline handles it
          }
          setCameraReady(true);
        }
      } catch {
        if (!cancelled) {
          setCameraReady(false);
          setCameraError(
            lang === 'bn'
              ? 'লাইভ ক্যামেরা ব্লক করা আছে বা পাওয়া যায়নি। নিচের "ফোনের ক্যামেরা" বা "গ্যালারি" দিয়ে সরাসরি ছবি তোলো!'
              : 'Live camera blocked or unavailable in this browser. Use "Phone Camera" or "Gallery" below!'
          );
        }
      }
    }

    attachStream();
    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [cameraOpen, facingMode, lang, stopCameraStream]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const activePage = pages[activeIdx] ?? null;

  // Lazily render tiny 96px thumbnail previews for all 6 filters on the active page
  useEffect(() => {
    if (!activePage) {
      setFilterThumbs({});
      return;
    }
    let cancelled = false;
    async function buildPreviews() {
      const modes: FilterMode[] = ['original', 'magic', 'notes', 'bw', 'grayscale', 'lighten'];
      const map: Partial<Record<FilterMode, string>> = {};
      for (const mode of modes) {
        const res = await processImageDataUrl(activePage!.originalDataUrl, {
          mode,
          brightness: 0,
          contrast: mode === 'magic' ? 4 : mode === 'notes' ? 6 : 0,
          rotation: activePage!.rotation,
          crop: activePage!.crop,
          maxWidth: 96,
          quality: 0.68,
        });
        if (cancelled) return;
        map[mode] = res.dataUrl;
      }
      if (!cancelled) setFilterThumbs(map);
    }
    buildPreviews();
    return () => {
      cancelled = true;
    };
  }, [activePage?.id, activePage?.crop, activePage?.rotation]);

  // Render full uncropped preview (rotated & filtered) while manual drag-crop is active
  useEffect(() => {
    const page = pages[activeIdx];
    if (!cropModeActive || !page) {
      setUncroppedPreviewUrl(null);
      return;
    }
    let cancelled = false;
    processImageDataUrl(page.originalDataUrl, {
      mode: page.filter,
      brightness: page.brightness,
      contrast: page.contrast,
      rotation: page.rotation,
      crop: DEFAULT_CROP,
      maxWidth: 1000,
      quality: 0.85,
    })
      .then((res) => {
        if (!cancelled) setUncroppedPreviewUrl(res.dataUrl);
      })
      .catch(() => {
        if (!cancelled) setUncroppedPreviewUrl(page.originalDataUrl);
      });
    return () => {
      cancelled = true;
    };
  }, [
    cropModeActive,
    activeIdx,
    pages,
  ]);

  const updateActivePage = async (patch: Partial<ScannedPage>) => {
    if (!activePage) return;
    const merged: ScannedPage = { ...activePage, ...patch };
    const processed = await processImageDataUrl(merged.originalDataUrl, {
      mode: merged.filter,
      brightness: merged.brightness,
      contrast: merged.contrast,
      rotation: merged.rotation,
      crop: merged.crop,
    });
    merged.processedDataUrl = processed.dataUrl;
    merged.width = processed.width;
    merged.height = processed.height;
    if (patch.crop !== undefined || patch.rotation !== undefined) {
      merged.paperSizeLabel = classifyPaperSize(processed.width, processed.height).aspectLabel;
    }

    setPages((prev) => prev.map((p, idx) => (idx === activeIdx ? merged : p)));
  };

  const applyActiveStyleToAllPages = async () => {
    if (!activePage || pages.length <= 1) return;
    setApplyingAll(true);
    try {
      const updated: ScannedPage[] = [];
      for (const p of pages) {
        const res = await processImageDataUrl(p.originalDataUrl, {
          mode: activePage.filter,
          brightness: activePage.brightness,
          contrast: activePage.contrast,
          rotation: p.rotation,
          crop: p.crop,
        });
        updated.push({
          ...p,
          filter: activePage.filter,
          brightness: activePage.brightness,
          contrast: activePage.contrast,
          processedDataUrl: res.dataUrl,
          width: res.width,
          height: res.height,
        });
      }
      setPages(updated);
    } finally {
      setApplyingAll(false);
    }
  };

  const addDataUrlPage = async (
    dataUrl: string,
    preset: { filter?: FilterMode; brightness?: number; contrast?: number } = {}
  ) => {
    const filter = preset.filter ?? 'magic';
    const brightness = preset.brightness ?? 0;
    const contrast = preset.contrast ?? 4;
    const res = await autoDetectAndProcessDataUrl(dataUrl, {
      mode: filter,
      brightness,
      contrast,
      rotation: 0,
    });
    const newPage: ScannedPage = {
      id: `pg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: `Page ${pages.length + 1}`,
      originalDataUrl: dataUrl,
      processedDataUrl: res.dataUrl,
      filter,
      brightness,
      contrast,
      rotation: 0,
      crop: res.bounds.crop,
      autoCropRect: res.bounds.crop,
      autoCropped: res.bounds.autoCropped,
      paperSizeLabel: res.bounds.aspectLabel,
      width: res.width,
      height: res.height,
    };
    setPages((prev) => {
      const next = [...prev, newPage];
      setActiveIdx(next.length - 1);
      return next;
    });
  };

  const handleImportImageFiles = async (files: FileList, closeCam = false) => {
    setErrorMsg(null);
    let added = false;
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) continue;
      const reader = new FileReader();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Could not read image'));
        reader.readAsDataURL(file);
      });
      await addDataUrlPage(dataUrl);
      added = true;
    }
    if (added && closeCam) {
      setCameraOpen(false);
    }
  };

  const captureFromLiveVideo = async () => {
    if (!videoRef.current || !streamRef.current || videoRef.current.videoWidth === 0) {
      // If stream is not ready, capture sample note cleanly
      await captureSamplePage();
      return;
    }
    setShutterFlash(true);
    window.setTimeout(() => setShutterFlash(false), 180);

    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(videoRef.current, 0, 0);
      await addDataUrlPage(canvas.toDataURL('image/jpeg', 0.92));
    }
  };

  const captureSamplePage = async () => {
    setShutterFlash(true);
    window.setTimeout(() => setShutterFlash(false), 180);
    const themes = ['physics', 'whiteboard', 'assignment', 'idcard'] as const;
    const theme = themes[pages.length % themes.length];
    await addDataUrlPage(
      cameraOpen
        ? renderCameraCaptureSampleDataUrl(theme, pages.length + 1)
        : renderSampleNoteDataUrl(theme, pages.length + 1)
    );
  };

  const movePage = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= pages.length) return;
    setPages((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
    setActiveIdx(target);
  };

  const deletePage = (idx: number) => {
    if (pages.length <= 1) {
      setPages([]);
      setActiveIdx(0);
      return;
    }
    setPages((prev) => prev.filter((_, i) => i !== idx));
    setActiveIdx((prev) => Math.max(0, Math.min(prev, pages.length - 2)));
  };

  const handleSavePdf = async () => {
    if (pages.length === 0) {
      setErrorMsg(
        lang === 'bn'
          ? 'আগে অন্তত ১টি ছবি স্ক্যান বা যোগ করো।'
          : 'Scan or add at least 1 page first.'
      );
      return;
    }
    const trimmed = docTitle.trim();
    if (!trimmed) {
      setErrorMsg(lang === 'bn' ? 'PDF-এর একটি নাম দাও।' : 'Please enter a PDF name.');
      return;
    }
    setErrorMsg(null);
    setSavingProgress({ done: 0, total: pages.length });

    try {
      const { jpegQuality, maxWidth } = qualityToJpegScale(quality);
      const exportImages: string[] = [];
      for (let i = 0; i < pages.length; i++) {
        const p = pages[i];
        const res = await processImageDataUrl(p.originalDataUrl, {
          mode: p.filter,
          brightness: p.brightness,
          contrast: p.contrast,
          rotation: p.rotation,
          crop: p.crop,
          maxWidth,
          quality: jpegQuality,
        });
        exportImages.push(res.dataUrl);
        setSavingProgress({ done: i + 1, total: pages.length });
      }

      const finalName = trimmed.toLowerCase().endsWith('.pdf') ? trimmed : `${trimmed}.pdf`;
      const pdfBytes = await buildPdfFromImages(exportImages, {
        title: finalName.replace(/\.pdf$/i, ''),
      });
      const accentPool = [tokens.lime, tokens.sky, tokens.violet, tokens.orange, tokens.pink];
      onSavePdf({
        title: finalName,
        pdfBytes,
        thumbnails: exportImages,
        accentColor: accentPool[pages.length % accentPool.length],
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to build PDF');
    } finally {
      setSavingProgress(null);
    }
  };

  const filterChoices: Array<{ id: FilterMode; label: string; badge?: string }> = [
    { id: 'original', label: lang === 'bn' ? 'আসল' : 'Original' },
    { id: 'magic', label: lang === 'bn' ? 'ম্যাজিক কালার' : 'Magic Color', badge: 'TOP' },
    { id: 'notes', label: lang === 'bn' ? 'খাতা ক্লিন' : 'Khata Clean' },
    { id: 'bw', label: lang === 'bn' ? 'B&W প্রিন্ট' : 'B&W Crisp' },
    { id: 'grayscale', label: lang === 'bn' ? 'সফট গ্রে' : 'Soft Gray' },
    { id: 'lighten', label: lang === 'bn' ? 'উজ্জ্বল বই' : 'Brighten' },
  ];

  const smartPresets: Array<{
    id: string;
    label: string;
    filter: FilterMode;
    brightness: number;
    contrast: number;
    crop?: CropRect;
  }> = [
    {
      id: 'khata',
      label: lang === 'bn' ? 'খাতা / বোর্ড' : 'Khata / Board',
      filter: 'notes',
      brightness: 2,
      contrast: 8,
    },
    {
      id: 'magic',
      label: lang === 'bn' ? 'ম্যাজিক কালার' : 'Magic Color',
      filter: 'magic',
      brightness: 0,
      contrast: 4,
    },
    {
      id: 'id',
      label: lang === 'bn' ? 'আইডি কার্ড' : 'ID Card',
      filter: 'magic',
      brightness: 0,
      contrast: 4,
      crop: activePage?.autoCropRect ?? { x: 0.05, y: 0.14, w: 0.9, h: 0.48 },
    },
    {
      id: 'print',
      label: lang === 'bn' ? 'ফটোকপি B&W' : 'B&W Print',
      filter: 'bw',
      brightness: 0,
      contrast: 6,
    },
  ];

  const dateSuffix = new Date().toISOString().slice(0, 10);
  const nameSuggestions =
    lang === 'bn'
      ? [
          `লেকচার_নোট_${dateSuffix}`,
          `অ্যাসাইনমেন্ট_${dateSuffix}`,
          `ল্যাব_রিপোর্ট_${dateSuffix}`,
          'ID_Card_Copy',
          `এক্সাম_নোট_${dateSuffix}`,
        ]
      : [
          `Lecture_Notes_${dateSuffix}`,
          `Assignment_${dateSuffix}`,
          `Lab_Report_${dateSuffix}`,
          'ID_Card_Copy',
          `Exam_Prep_${dateSuffix}`,
        ];

  const approxKb = activePage
    ? Math.round((activePage.processedDataUrl.length * 0.75) / 1024)
    : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Scan and Page Editor"
      className="fixed inset-0 z-50 flex items-center justify-center p-1.5 sm:p-4 bg-black/75 backdrop-blur-sm"
    >
      <div
        className="kagoj-bx w-full max-w-5xl rounded-[26px] overflow-hidden flex flex-col h-[96dvh] max-h-[96dvh] sm:h-auto sm:max-h-[94dvh]"
        style={{
          backgroundColor: tokens.canvas,
          color: tokens.text,
          borderColor: tokens.inkBorder,
          boxShadow: liteMode ? 'none' : `6px 6px 0 ${tokens.lime}`,
        }}
      >
        {/* Modal Header */}
        <div
          className="px-3.5 sm:px-6 py-2.5 sm:py-3 border-b flex items-center justify-between gap-2 shrink-0"
          style={{ backgroundColor: tokens.card, borderColor: tokens.inkBorder }}
        >
          <div className="flex-1 flex items-center gap-2.5 min-w-0">
            <span
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center shrink-0 border-2"
              style={{ backgroundColor: tokens.lime, color: '#111111', borderColor: '#111111' }}
            >
              <Camera size={17} strokeWidth={2.5} />
            </span>
            <div className="flex-1 min-w-0">
              <h2 className="text-sm sm:text-lg font-bold truncate whitespace-nowrap">
                {cameraOpen ? (
                  lang === 'bn' ? 'ক্যামেরা স্ক্যানার' : 'Camera Scanner'
                ) : (
                  <>
                    <span className="sm:hidden">
                      {lang === 'bn' ? 'স্ক্যান এডিটর' : 'Scan Editor'}
                    </span>
                    <span className="hidden sm:inline">
                      {lang === 'bn' ? 'স্ক্যান ও এডিটর' : 'Scan & Multi-Page Editor'}
                    </span>
                  </>
                )}
              </h2>
              <p
                className="text-[11px] sm:text-xs tabular-nums truncate whitespace-nowrap"
                style={{ color: tokens.muted }}
              >
                {pages.length} {lang === 'bn' ? 'টি পেজ' : pages.length === 1 ? 'page' : 'pages'}
                {approxKb > 0 ? ` · ${formatBytes(approxKb * 1024, lang)}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCameraOpen((v) => !v)}
              aria-label={cameraOpen ? 'Back to editor' : 'Live Camera'}
              className="kagoj-bx kagoj-bx-press h-9 sm:h-10 px-2.5 sm:px-3.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: cameraOpen ? tokens.lime : tokens.sky,
                color: '#111111',
                borderColor: tokens.inkBorder,
              }}
            >
              <Camera size={15} />
              <span>
                {cameraOpen
                  ? lang === 'bn'
                    ? `এডিট (${pages.length})`
                    : `Editor (${pages.length})`
                  : lang === 'bn'
                  ? 'ক্যামেরা'
                  : 'Camera'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => nativeCameraInputRef.current?.click()}
              className="hidden sm:inline-flex kagoj-bx kagoj-bx-press h-10 px-3 rounded-full text-xs font-bold items-center gap-1.5 cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: tokens.pink,
                color: '#111111',
                borderColor: tokens.inkBorder,
              }}
            >
              <Camera size={14} />
              <span>{lang === 'bn' ? 'ফোন ক্যামেরা' : 'Phone Camera'}</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label={lang === 'bn' ? 'গ্যালারি থেকে ছবি নাও' : 'Add from Gallery'}
              className="kagoj-bx kagoj-bx-press w-9 h-9 sm:w-auto sm:h-10 sm:px-3 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: tokens.sun,
                color: '#111111',
                borderColor: tokens.inkBorder,
              }}
            >
              <ImagePlus size={15} />
              <span className="hidden sm:inline">{lang === 'bn' ? 'গ্যালারি' : 'Gallery'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close scanner"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center cursor-pointer hover:opacity-75"
              style={{ backgroundColor: tokens.cardAlt, color: tokens.text }}
            >
              <X size={20} />
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) {
                handleImportImageFiles(e.target.files, true);
                e.target.value = '';
              }
            }}
          />
          <input
            ref={nativeCameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              if (e.target.files) {
                handleImportImageFiles(e.target.files, true);
                e.target.value = '';
              }
            }}
          />
        </div>

        {/* FULL VIEWFINDER CAMERA MODE */}
        {cameraOpen ? (
          <div className="flex-1 flex flex-col justify-between bg-[#0B0B10] text-white p-3 sm:p-5 overflow-hidden">
            {/* Viewfinder Canvas */}
            <div className="relative flex-1 min-h-[260px] rounded-[24px] overflow-hidden bg-black border-2 border-[#C6FF3D] flex items-center justify-center">
              {cameraError ? (
                <div className="p-6 text-center space-y-4 max-w-md">
                  <div
                    className="w-16 h-16 mx-auto rounded-full flex items-center justify-center border-2 border-[#C6FF3D]"
                    style={{ backgroundColor: '#191923', color: tokens.lime }}
                  >
                    <Camera size={28} />
                  </div>
                  <p className="text-sm font-medium leading-relaxed text-[#F5F2EA]">
                    {cameraError}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => nativeCameraInputRef.current?.click()}
                      className="h-11 px-4 rounded-full text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                      style={{ backgroundColor: tokens.pink, color: '#111111' }}
                    >
                      <Camera size={15} />
                      {lang === 'bn' ? 'ফোনের ক্যামেরা খোলো' : 'Open Phone Camera'}
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="h-11 px-4 rounded-full text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                      style={{ backgroundColor: tokens.sun, color: '#111111' }}
                    >
                      <ImagePlus size={15} />
                      {lang === 'bn' ? 'গ্যালারি থেকে নাও' : 'Pick from Gallery'}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                  {showGrid && (
                    <div className="pointer-events-none absolute inset-4 sm:inset-8 border-2 border-dashed border-[#C6FF3D]/90 rounded-2xl">
                      <div className="absolute inset-x-0 top-1/3 border-t border-white/25" />
                      <div className="absolute inset-x-0 top-2/3 border-t border-white/25" />
                      <div className="absolute inset-y-0 left-1/3 border-l border-white/25" />
                      <div className="absolute inset-y-0 left-2/3 border-l border-white/25" />
                    </div>
                  )}
                </>
              )}

              {/* Shutter flash feedback */}
              {shutterFlash && (
                <div className="pointer-events-none absolute inset-0 bg-white/80 transition-opacity" />
              )}

              {/* Floating top camera controls inside viewfinder */}
              {!cameraError && (
                <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
                      }
                      aria-label="Flip camera"
                      className="h-9 px-3 rounded-full bg-black/65 text-white text-xs font-bold inline-flex items-center gap-1.5 border border-white/25 cursor-pointer"
                    >
                      <RefreshCw size={14} />
                      {facingMode === 'environment'
                        ? lang === 'bn'
                          ? 'রিয়ার'
                          : 'Back'
                        : lang === 'bn'
                        ? 'ফ্রন্ট'
                        : 'Front'}
                    </button>
                    {torchSupported && (
                      <button
                        type="button"
                        onClick={toggleTorch}
                        aria-label="Toggle flash"
                        className="h-9 px-3 rounded-full text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer"
                        style={{
                          backgroundColor: torchOn ? tokens.sun : 'rgba(0,0,0,0.65)',
                          color: torchOn ? '#111111' : '#FFFFFF',
                          borderColor: 'rgba(255,255,255,0.25)',
                        }}
                      >
                        <Flashlight size={14} />
                        {torchOn ? 'Flash On' : 'Flash'}
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowGrid((g) => !g)}
                    aria-label="Toggle alignment grid"
                    className="h-9 px-3 rounded-full text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer"
                    style={{
                      backgroundColor: showGrid ? tokens.lime : 'rgba(0,0,0,0.65)',
                      color: showGrid ? '#111111' : '#FFFFFF',
                      borderColor: 'rgba(255,255,255,0.25)',
                    }}
                  >
                    <Grid3X3 size={14} />
                    {lang === 'bn' ? 'গ্রিড' : 'Grid'}
                  </button>
                </div>
              )}

              {/* Bottom count pill inside viewfinder */}
              {pages.length > 0 && (
                <div className="absolute bottom-3 left-3 flex items-center gap-2 bg-black/75 px-3 py-1.5 rounded-full border border-[#C6FF3D]">
                  <img
                    src={pages[pages.length - 1].processedDataUrl}
                    alt=""
                    className="w-7 h-9 rounded object-cover border border-white/30"
                  />
                  <span className="text-xs font-bold text-[#C6FF3D] tabular-nums">
                    {pages.length} {lang === 'bn' ? 'টি তোলা হয়েছে' : 'captured'}
                  </span>
                </div>
              )}
            </div>

            {/* Bottom Shutter Bar */}
            <div className="pt-4 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  if (pages.length > 0) setCameraOpen(false);
                  else onClose();
                }}
                className="h-11 px-4 rounded-full text-xs font-bold bg-white/15 text-white cursor-pointer"
              >
                {pages.length > 0
                  ? lang === 'bn'
                    ? 'এডিটরে যাও'
                    : 'Back to Editor'
                  : lang === 'bn'
                  ? 'বন্ধ করো'
                  : 'Cancel'}
              </button>

              <button
                type="button"
                onClick={cameraReady ? captureFromLiveVideo : captureSamplePage}
                aria-label="Capture photo"
                className="w-16 h-16 rounded-full flex items-center justify-center cursor-pointer border-4 border-white transition-transform active:scale-95"
                style={{ backgroundColor: tokens.lime, color: '#111111' }}
              >
                <Camera size={26} strokeWidth={2.5} />
              </button>

              <button
                type="button"
                disabled={pages.length === 0}
                onClick={() => setCameraOpen(false)}
                className="h-11 px-4 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                style={{ backgroundColor: tokens.pink, color: '#111111' }}
              >
                <Check size={15} strokeWidth={2.8} />
                {lang === 'bn' ? `হয়েছে (${pages.length})` : `Done (${pages.length})`}
              </button>
            </div>
          </div>
        ) : pages.length === 0 ? (
          /* Empty State when no pages captured yet */
          <div className="flex-1 p-6 flex flex-col items-center justify-center text-center space-y-5">
            <div
              className="w-20 h-20 rounded-full flex items-center justify-center border-2 border-[#111111]"
              style={{ backgroundColor: tokens.lime, color: '#111111' }}
            >
              <Camera size={34} strokeWidth={2.4} />
            </div>
            <div className="space-y-1.5 max-w-md">
              <h3 className="text-xl font-bold">
                {lang === 'bn' ? 'প্রথম পেজটা স্ক্যান করো' : 'Ready to scan your pages'}
              </h3>
              <p className="text-sm" style={{ color: tokens.muted }}>
                {lang === 'bn'
                  ? 'লাইভ ক্যামেরা, ফোনের নেটিভ ক্যামেরা, অথবা গ্যালারি থেকে ছবি বেছে নাও।'
                  : 'Capture with Live Camera, Phone Camera, or pick images from your gallery.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setCameraOpen(true)}
                className="kagoj-bx kagoj-bx-press h-12 px-5 rounded-full text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                style={{
                  backgroundColor: tokens.lime,
                  color: '#111111',
                  borderColor: tokens.inkBorder,
                }}
              >
                <Camera size={17} />
                {lang === 'bn' ? 'লাইভ ক্যামেরা খোলো' : 'Open Live Camera'}
              </button>
              <button
                type="button"
                onClick={() => nativeCameraInputRef.current?.click()}
                className="kagoj-bx kagoj-bx-press h-12 px-5 rounded-full text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                style={{
                  backgroundColor: tokens.pink,
                  color: '#111111',
                  borderColor: tokens.inkBorder,
                }}
              >
                <Camera size={17} />
                {lang === 'bn' ? 'ফোন ক্যামেরা' : 'Phone Camera'}
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="kagoj-bx kagoj-bx-press h-12 px-5 rounded-full text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                style={{
                  backgroundColor: tokens.sun,
                  color: '#111111',
                  borderColor: tokens.inkBorder,
                }}
              >
                <ImagePlus size={17} />
                {lang === 'bn' ? 'গ্যালারি' : 'Gallery'}
              </button>
            </div>
          </div>
        ) : (
          /* Editor Body: Desktop 2-col scroll; Mobile pinned live preview + bottom studio tabs */
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden md:overflow-y-auto md:p-5 md:grid md:grid-cols-12 md:gap-5">
            {/* Left / Top: Pinned Live Preview Canvas + Desktop Page Strip */}
            <div className="flex-1 min-h-0 overflow-hidden px-3 pt-2 pb-1.5 flex flex-col md:flex-none md:overflow-visible md:block md:p-0 md:col-span-7 md:space-y-3">
              <div
                className="kagoj-bx relative rounded-[20px] p-2 sm:p-3 flex items-center justify-center flex-1 min-h-[120px] overflow-hidden md:flex-none md:h-[360px]"
                style={{
                  backgroundColor: tokens.card,
                  borderColor: tokens.inkBorder,
                }}
              >
                {activePage &&
                  (cropModeActive ? (
                    <ManualCropOverlay
                      imageSrc={uncroppedPreviewUrl || activePage.originalDataUrl}
                      alt={activePage.label}
                      rotation={activePage.rotation}
                      sourceCrop={activePage.crop}
                      onCommitCrop={(nextCrop) =>
                        updateActivePage({ crop: nextCrop, autoCropped: false })
                      }
                    />
                  ) : (
                    <img
                      src={
                        showCompareOriginal
                          ? activePage.originalDataUrl
                          : activePage.processedDataUrl
                      }
                      alt={activePage.label}
                      className="max-h-full md:max-h-[340px] max-w-full w-auto rounded-xl object-contain border border-black/15"
                    />
                  ))}

                {/* Top-Left: Auto-crop / Paper Size Tag (hidden during active drag-crop so corner handle is unobstructed) */}
                {activePage && !cropModeActive && (
                  <div
                    className="kagoj-bx absolute top-2 left-2 sm:top-2.5 sm:left-2.5 px-2.5 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-[11px] font-bold inline-flex items-center gap-1"
                    style={{
                      backgroundColor: activePage.autoCropped ? tokens.lime : tokens.cardAlt,
                      color: '#111111',
                      borderColor: '#111111',
                    }}
                  >
                    <Crop size={11} />
                    <span>
                      {activePage.autoCropped
                        ? lang === 'bn'
                          ? `অটো-ক্রপ · ${activePage.paperSizeLabel ?? 'A4'}`
                          : `Auto-Crop · ${activePage.paperSizeLabel ?? 'A4'}`
                        : activePage.paperSizeLabel ?? 'A4 Fit'}
                    </span>
                  </div>
                )}

                {/* Top-Right: Compact Page Switcher + Corner Delete Page Button */}
                {activePage && !cropModeActive && (
                  <div className="absolute top-2 right-2 sm:top-2.5 sm:right-2.5 flex items-center gap-1.5">
                    {pages.length > 1 && (
                      <div
                        className="kagoj-bx h-8 px-1 rounded-full inline-flex items-center gap-0.5 md:hidden"
                        style={{
                          backgroundColor: tokens.cardAlt,
                          color: '#111111',
                          borderColor: '#111111',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
                          disabled={activeIdx === 0}
                          aria-label="Previous page"
                          className="w-6 h-6 rounded-full flex items-center justify-center disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowLeft size={12} />
                        </button>
                        <span className="text-[11px] font-bold tabular-nums px-1">
                          {activeIdx + 1}/{pages.length}
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveIdx((i) => Math.min(pages.length - 1, i + 1))}
                          disabled={activeIdx === pages.length - 1}
                          aria-label="Next page"
                          className="w-6 h-6 rounded-full flex items-center justify-center disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowRight size={12} />
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => deletePage(activeIdx)}
                      aria-label={`Delete page ${activeIdx + 1}`}
                      title={lang === 'bn' ? 'এই পেজটি মুছুন' : 'Delete this page'}
                      className="kagoj-bx kagoj-bx-press w-8 h-8 rounded-full flex items-center justify-center cursor-pointer"
                      style={{
                        backgroundColor: '#FFF1F2',
                        color: '#E11D48',
                        borderColor: '#111111',
                      }}
                    >
                      <Trash2 size={14} strokeWidth={2.4} />
                    </button>
                  </div>
                )}

                {/* Bottom-Right: Hold/Tap to Compare Original */}
                {activePage && !cropModeActive && (
                  <button
                    type="button"
                    onMouseDown={() => setShowCompareOriginal(true)}
                    onMouseUp={() => setShowCompareOriginal(false)}
                    onMouseLeave={() => setShowCompareOriginal(false)}
                    onTouchStart={() => setShowCompareOriginal(true)}
                    onTouchEnd={() => setShowCompareOriginal(false)}
                    onClick={() => setShowCompareOriginal((v) => !v)}
                    className="kagoj-bx absolute bottom-2 right-2 sm:bottom-2.5 sm:right-2.5 h-8 sm:h-9 px-2.5 sm:px-3 rounded-full text-[11px] sm:text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    style={{
                      backgroundColor: showCompareOriginal ? tokens.pink : '#111111',
                      color: showCompareOriginal ? '#111111' : '#FFFFFF',
                      borderColor: tokens.inkBorder,
                    }}
                  >
                    <Eye size={13} />
                    {showCompareOriginal
                      ? lang === 'bn'
                        ? 'আসল ছবি'
                        : 'Original'
                      : lang === 'bn'
                      ? 'আসল দেখো'
                      : 'Compare'}
                  </button>
                )}
              </div>

              {/* Desktop Multi-page Strip (on mobile, top-right corner switcher + delete saves 135px!) */}
              <div className="hidden md:block space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-xs font-bold"
                    style={{ color: tokens.muted }}
                  >
                    {lang === 'bn' ? `পেজ তালিকা (${pages.length})` : `Pages (${pages.length})`}
                  </span>
                </div>

                <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                  {pages.map((p, idx) => {
                    const selected = idx === activeIdx;
                    return (
                      <div
                        key={p.id}
                        className="kagoj-bx rounded-2xl p-1.5 shrink-0 flex flex-col items-center gap-1"
                        style={{
                          backgroundColor: selected ? tokens.lime : tokens.card,
                          borderColor: tokens.inkBorder,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setActiveIdx(idx)}
                          className="w-16 h-20 rounded-xl overflow-hidden cursor-pointer border border-black/20 bg-white"
                          aria-label={`Select page ${idx + 1}`}
                        >
                          <img
                            src={p.processedDataUrl}
                            alt={`Page ${idx + 1}`}
                            className="w-full h-full object-contain bg-white"
                          />
                        </button>
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => movePage(idx, -1)}
                            disabled={idx === 0}
                            aria-label={`Move page ${idx + 1} left`}
                            className="w-6 h-6 rounded flex items-center justify-center text-[#111111] disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowLeft size={12} />
                          </button>
                          <span className="text-[11px] font-bold text-[#111111] tabular-nums">
                            {idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => movePage(idx, 1)}
                            disabled={idx === pages.length - 1}
                            aria-label={`Move page ${idx + 1} right`}
                            className="w-6 h-6 rounded flex items-center justify-center text-[#111111] disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowRight size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => deletePage(idx)}
                            aria-label={`Delete thumbnail page ${idx + 1}`}
                            className="w-6 h-6 rounded flex items-center justify-center text-[#111111] hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Mobile Studio Mode Tabs (always keeps pinned preview visible above!) */}
            <div className="md:hidden shrink-0 relative z-10 px-3 pb-2">
              <div
                className="grid grid-cols-4 gap-1 p-1 rounded-2xl border"
                style={{ backgroundColor: tokens.cardAlt, borderColor: tokens.inkBorder }}
              >
                {(
                  [
                    {
                      id: 'filters',
                      label: lang === 'bn' ? 'ফিল্টার' : 'Filters',
                      icon: <Sparkles size={13} />,
                    },
                    {
                      id: 'adjust',
                      label: lang === 'bn' ? 'কাস্টমাইজ' : 'Customize',
                      icon: <Sliders size={13} />,
                    },
                    {
                      id: 'crop',
                      label: lang === 'bn' ? 'ক্রপ' : 'Crop',
                      icon: <Crop size={13} />,
                    },
                    {
                      id: 'save',
                      label: lang === 'bn' ? 'সেভ' : 'Save',
                      icon: <Check size={13} />,
                    },
                  ] as const
                ).map((tab) => {
                  const active = mobileTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setMobileTab(tab.id);
                        setCropModeActive(tab.id === 'crop');
                      }}
                      className="h-9 rounded-xl text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                      style={{
                        backgroundColor: active ? tokens.lime : 'transparent',
                        color: active ? '#111111' : tokens.text,
                        border: active ? `1.5px solid ${tokens.inkBorder}` : '1.5px solid transparent',
                      }}
                    >
                      {tab.icon}
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right / Bottom Studio Controls */}
            <div className="shrink-0 max-h-[215px] sm:max-h-[245px] overflow-y-auto px-3 pb-2.5 space-y-2.5 md:max-h-none md:overflow-visible md:p-0 md:col-span-5 md:space-y-4">
              {/* Quick Presets + Scan Filters (Filters Tab on mobile, always visible on desktop) */}
              <div className={`${mobileTab === 'filters' ? 'block' : 'hidden md:block'} space-y-2.5`}>
                {/* Suggestion Filters */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className="text-[11px] sm:text-xs font-bold flex items-center gap-1"
                      style={{ color: tokens.muted }}
                    >
                      <Sparkles size={12} />
                      {lang === 'bn' ? 'সাজেশন ফিল্টার' : 'Suggested Presets'}
                    </div>
                    {pages.length > 1 && (
                      <button
                        type="button"
                        disabled={applyingAll}
                        onClick={applyActiveStyleToAllPages}
                        className="text-[11px] sm:text-xs font-bold underline cursor-pointer disabled:opacity-50"
                        style={{ color: tokens.pink }}
                      >
                        {applyingAll
                          ? lang === 'bn'
                            ? 'প্রয়োগ হচ্ছে...'
                            : 'Applying...'
                          : lang === 'bn'
                          ? 'সব পেজে দাও'
                          : 'Apply to all'}
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 md:flex-wrap">
                    {smartPresets.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          updateActivePage({
                            filter: preset.filter,
                            brightness: preset.brightness,
                            contrast: preset.contrast,
                            crop:
                              preset.crop ??
                              activePage?.autoCropRect ??
                              DEFAULT_CROP,
                          })
                        }
                        className="kagoj-bx kagoj-bx-press h-7 sm:h-8 px-2.5 sm:px-3 rounded-full text-[11px] sm:text-xs font-bold cursor-pointer shrink-0 whitespace-nowrap"
                        style={{
                          backgroundColor: tokens.cardAlt,
                          color: tokens.text,
                          borderColor: tokens.inkBorder,
                        }}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* CamScanner-Style Visual Filter Grid */}
                <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                  {filterChoices.map((fc) => {
                    const active = activePage?.filter === fc.id;
                    const thumb = filterThumbs[fc.id];
                    return (
                      <button
                        key={fc.id}
                        type="button"
                        onClick={() =>
                          updateActivePage({
                            filter: fc.id,
                            contrast: fc.id === 'magic' ? 4 : fc.id === 'notes' ? 6 : 0,
                            brightness: 0,
                          })
                        }
                        className="kagoj-bx kagoj-bx-press rounded-xl sm:rounded-2xl p-1 sm:p-1.5 flex flex-col items-center gap-0.5 sm:gap-1 cursor-pointer relative"
                        style={{
                          backgroundColor: active ? tokens.lime : tokens.card,
                          color: active ? '#111111' : tokens.text,
                          borderColor: tokens.inkBorder,
                          boxShadow: liteMode ? 'none' : `2px 2px 0 ${tokens.shadowColor}`,
                        }}
                      >
                        {fc.badge && (
                          <span
                            className="absolute -top-1.5 right-1 px-1.5 py-0.5 rounded-full text-[8px] sm:text-[9px] font-bold border border-[#111111]"
                            style={{ backgroundColor: tokens.pink, color: '#111111' }}
                          >
                            {fc.badge}
                          </span>
                        )}
                        <div className="w-full h-10 sm:h-14 rounded-lg sm:rounded-xl overflow-hidden bg-white border border-black/15 flex items-center justify-center">
                          {thumb ? (
                            <img
                              src={thumb}
                              alt=""
                              className="w-full h-full object-contain bg-white"
                            />
                          ) : (
                            <span className="text-[10px] font-bold text-neutral-400">...</span>
                          )}
                        </div>
                        <span className="text-[10px] sm:text-[11px] font-bold leading-tight truncate w-full text-center">
                          {fc.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Rotate, Auto-Crop & Margin Presets (Crop Tab on mobile, always visible on desktop) */}
              <div className={`${mobileTab === 'crop' ? 'block' : 'hidden md:block'} space-y-2.5`}>
                <div className="grid grid-cols-3 md:flex md:flex-wrap gap-1.5 md:gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      activePage && updateActivePage({ rotation: (activePage.rotation + 90) % 360 })
                    }
                    className="kagoj-bx kagoj-bx-press h-9 sm:h-10 px-2 sm:px-3.5 rounded-full text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: tokens.card,
                      color: tokens.text,
                      borderColor: tokens.inkBorder,
                    }}
                  >
                    <RotateCw size={13} />
                    <span>{lang === 'bn' ? '৯০° ঘোরাও' : 'Rotate 90°'}</span>
                  </button>

                  {activePage?.autoCropRect && (
                    <button
                      type="button"
                      onClick={() => {
                        const isCurrentlyFull =
                          activePage.crop.x === 0 &&
                          activePage.crop.y === 0 &&
                          activePage.crop.w === 1 &&
                          activePage.crop.h === 1;
                        const nextCrop = isCurrentlyFull ? activePage.autoCropRect! : DEFAULT_CROP;
                        updateActivePage({
                          crop: nextCrop,
                          autoCropped: isCurrentlyFull && (nextCrop.w < 0.96 || nextCrop.h < 0.96),
                        });
                      }}
                      className="kagoj-bx kagoj-bx-press h-9 sm:h-10 px-2 sm:px-3.5 rounded-full text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                      style={{
                        backgroundColor: activePage.autoCropped ? tokens.lime : tokens.card,
                        color: activePage.autoCropped ? '#111111' : tokens.text,
                        borderColor: tokens.inkBorder,
                      }}
                    >
                      <Sparkles size={13} />
                      <span>
                        {activePage.autoCropped
                          ? lang === 'bn'
                            ? 'অটো-ক্রপ চালু'
                            : 'Auto On'
                          : lang === 'bn'
                          ? 'অটো-ক্রপ'
                          : 'Auto-Crop'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      const next = !cropModeActive;
                      setCropModeActive(next);
                      setShowCropControls(next);
                    }}
                    className="kagoj-bx kagoj-bx-press h-9 sm:h-10 px-2 sm:px-3.5 rounded-full text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: cropModeActive ? tokens.sky : tokens.card,
                      color: cropModeActive ? '#111111' : tokens.text,
                      borderColor: tokens.inkBorder,
                    }}
                  >
                    <Crop size={13} />
                    <span>
                      {cropModeActive
                        ? lang === 'bn'
                          ? 'প্রিভিউ দেখুন'
                          : 'Done Crop'
                        : lang === 'bn'
                        ? 'হাতে ক্রপ'
                        : 'Manual Crop'}
                    </span>
                  </button>
                </div>

                {activePage && (
                  <div
                    className={`${mobileTab === 'crop' ? 'block' : 'hidden'} ${
                      showCropControls || cropModeActive ? 'md:block' : 'md:hidden'
                    } rounded-2xl p-2.5 sm:p-3 space-y-2 border`}
                    style={{ backgroundColor: tokens.card, borderColor: tokens.inkBorder }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold">
                        {cropModeActive
                          ? lang === 'bn'
                            ? 'ছবির কোণা বা পাশ টেনে ক্রপ করুন'
                            : 'Drag corners or edges to crop'
                          : lang === 'bn'
                          ? 'ক্রপ প্রিসেট'
                          : 'Crop Margin Presets'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        ...(activePage.autoCropRect
                          ? [
                              {
                                label: lang === 'bn' ? 'অটো ডিটেক্ট' : 'Auto Detected',
                                crop: activePage.autoCropRect,
                                auto: true,
                              },
                            ]
                          : []),
                        { label: 'Full 100%', crop: { x: 0, y: 0, w: 1, h: 1 }, auto: false },
                        {
                          label: 'Edge Trim',
                          crop: { x: 0.05, y: 0.05, w: 0.9, h: 0.9 },
                          auto: false,
                        },
                        {
                          label: 'ID Card Focus',
                          crop: { x: 0.06, y: 0.14, w: 0.88, h: 0.44 },
                          auto: false,
                        },
                        {
                          label: 'Tight Notes',
                          crop: { x: 0.1, y: 0.06, w: 0.82, h: 0.86 },
                          auto: false,
                        },
                      ].map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() =>
                            updateActivePage({ crop: preset.crop, autoCropped: preset.auto })
                          }
                          className="h-8 px-2.5 rounded-full text-xs font-bold border border-black/25 cursor-pointer"
                          style={{ backgroundColor: tokens.cardAlt, color: tokens.text }}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Manual Brightness & Contrast (Customize Tab on mobile, always visible on desktop) */}
              {activePage && (
                <div
                  className={`${mobileTab === 'adjust' ? 'block' : 'hidden md:block'} rounded-2xl p-3 space-y-2.5 border`}
                  style={{ backgroundColor: tokens.card, borderColor: tokens.inkBorder }}
                >
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-bold">
                      <Sliders size={14} />
                      {lang === 'bn' ? 'কাস্টমাইজ (ব্রাইটনেস ও কনট্রাস্ট)' : 'Brightness & Contrast'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateActivePage({
                          brightness: 0,
                          contrast:
                            activePage.filter === 'magic' ? 4 : activePage.filter === 'notes' ? 6 : 0,
                        })
                      }
                      className="text-[11px] font-bold underline cursor-pointer"
                      style={{ color: tokens.muted }}
                    >
                      Reset
                    </button>
                  </div>

                  <label className="block space-y-1 text-xs font-medium">
                    <div className="flex justify-between">
                      <span>{lang === 'bn' ? 'ব্রাইটনেস' : 'Brightness'}</span>
                      <span className="tabular-nums">{activePage.brightness}</span>
                    </div>
                    <input
                      type="range"
                      min={-40}
                      max={40}
                      value={activePage.brightness}
                      onChange={(e) => updateActivePage({ brightness: Number(e.target.value) })}
                      className="w-full accent-[#FF5FA2]"
                    />
                  </label>

                  <label className="block space-y-1 text-xs font-medium">
                    <div className="flex justify-between">
                      <span>{lang === 'bn' ? 'কনট্রাস্ট' : 'Contrast'}</span>
                      <span className="tabular-nums">{activePage.contrast}</span>
                    </div>
                    <input
                      type="range"
                      min={-40}
                      max={40}
                      value={activePage.contrast}
                      onChange={(e) => updateActivePage({ contrast: Number(e.target.value) })}
                      className="w-full accent-[#B8A4FF]"
                    />
                  </label>
                </div>
              )}

              {/* Save PDF Name + Smart Name Suggestions + Quality (Save Tab on mobile, always visible on desktop) */}
              <div
                className={`${mobileTab === 'save' ? 'block' : 'hidden md:block'} rounded-2xl p-3 space-y-2.5 border`}
                style={{ backgroundColor: tokens.card, borderColor: tokens.inkBorder }}
              >
                <label className="block space-y-1">
                  <span className="text-xs font-bold">
                    {lang === 'bn' ? 'ডকুমেন্টের নাম' : 'PDF File Name'}
                  </span>
                  <input
                    type="text"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border-2 text-sm font-medium bg-transparent"
                    style={{ borderColor: tokens.inkBorder, color: tokens.text }}
                  />
                </label>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 md:flex-wrap">
                  {nameSuggestions.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setDocTitle(s)}
                      className="h-7 px-2.5 rounded-full text-[11px] font-bold border border-black/20 cursor-pointer hover:opacity-80 shrink-0 whitespace-nowrap"
                      style={{ backgroundColor: tokens.cardAlt, color: tokens.text }}
                    >
                      {s}
                    </button>
                  ))}
                </div>

                <div className="space-y-1">
                  <span className="text-xs font-bold block">
                    {lang === 'bn' ? 'A4 PDF কোয়ালিটি' : 'A4 PDF Quality'}
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['low', 'medium', 'high'] as QualityPreset[]).map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => setQuality(q)}
                        className="h-9 rounded-full text-xs font-bold border-2 cursor-pointer capitalize"
                        style={{
                          backgroundColor: quality === q ? tokens.lime : tokens.cardAlt,
                          color: quality === q ? '#111111' : tokens.text,
                          borderColor: tokens.inkBorder,
                        }}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>

                {errorMsg && (
                  <p role="alert" className="hidden md:block text-xs font-bold text-red-500">
                    {errorMsg}
                  </p>
                )}

                <button
                  type="button"
                  disabled={savingProgress !== null}
                  onClick={handleSavePdf}
                  className="hidden md:inline-flex kagoj-bx kagoj-bx-press w-full h-12 rounded-full font-bold text-sm items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  style={{
                    backgroundColor: tokens.lime,
                    color: '#111111',
                    borderColor: tokens.inkBorder,
                    boxShadow: liteMode ? 'none' : `3px 3px 0 ${tokens.shadowColor}`,
                  }}
                >
                  <Check size={18} strokeWidth={2.8} />
                  {savingProgress
                    ? `${lang === 'bn' ? 'PDF তৈরি হচ্ছে' : 'Building A4 PDF'} (${savingProgress.done}/${savingProgress.total})...`
                    : lang === 'bn'
                    ? 'A4 PDF হিসেবে সেভ করো'
                    : 'Save A4 PDF'}
                </button>
              </div>
            </div>

            {/* Always-Visible Pinned Mobile Save CTA across ALL 4 tabs */}
            <div
              className="md:hidden shrink-0 relative z-10 px-3 pb-3 pt-2 border-t space-y-1.5"
              style={{ backgroundColor: tokens.card, borderColor: tokens.inkBorder }}
            >
              {errorMsg && (
                <p role="alert" className="text-xs font-bold text-red-500 text-center">
                  {errorMsg}
                </p>
              )}
              <button
                type="button"
                disabled={savingProgress !== null}
                onClick={handleSavePdf}
                className="kagoj-bx kagoj-bx-press w-full h-11 rounded-full font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                style={{
                  backgroundColor: tokens.lime,
                  color: '#111111',
                  borderColor: tokens.inkBorder,
                  boxShadow: liteMode ? 'none' : `2px 2px 0 ${tokens.shadowColor}`,
                }}
              >
                <Check size={17} strokeWidth={2.8} />
                {savingProgress
                  ? `${lang === 'bn' ? 'PDF তৈরি হচ্ছে' : 'Building A4 PDF'} (${savingProgress.done}/${savingProgress.total})...`
                  : lang === 'bn'
                  ? 'A4 PDF হিসেবে সেভ করো'
                  : 'Save A4 PDF'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
