import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CropRect,
  DocRecord,
  DocumentQuad,
  FilterMode,
  Lang,
  QualityPreset,
  ScannedPage,
} from '../../types/kagoj';
import {
  autoDetectAndProcessToBlob,
  buildRawPreviewProxy,
  classifyPaperSize,
  processImageBatch,
  processImageToBlob,
  rectToQuad,
  renderFilterThumbnailBlobFromProxy,
  type RawPreviewProxy,
} from '../../utils/imageFilters';
import { buildPdfFromImages, qualityToJpegScale } from '../../utils/pdfEngine';
import { extractOcrPagesFromImages } from '../../utils/ocrExtractor';
import {
  renderCameraCaptureSampleDataUrl,
  renderSampleNoteDataUrl,
} from '../../utils/sampleDocs';
import { clearScanHistoryDraft, saveScanHistoryDraft } from '../../utils/storage';
import { buildFilteredTitle } from '../../utils/pdfProcessor';
import { buildAutoNoteTitle, COPY, type ThemeTokens } from '../../utils/themeTokens';

export const DEFAULT_CROP: CropRect = { x: 0, y: 0, w: 1, h: 1 };

export const SMART_MAGIC_PRESET = {
  filter: 'magic' as FilterMode,
  intensity: 94,
  brightness: 0,
  contrast: 4,
  sharpness: 10,
};

export function getFilterPresetDefaults(mode: FilterMode): {
  intensity: number;
  brightness: number;
  contrast: number;
  sharpness: number;
} {
  switch (mode) {
    case 'magic':
      return {
        intensity: SMART_MAGIC_PRESET.intensity,
        brightness: SMART_MAGIC_PRESET.brightness,
        contrast: SMART_MAGIC_PRESET.contrast,
        sharpness: SMART_MAGIC_PRESET.sharpness,
      };
    case 'khataPro':
      return { intensity: 100, brightness: 0, contrast: 8, sharpness: 14 };
    case 'vivid':
      return { intensity: 94, brightness: 2, contrast: 4, sharpness: 8 };
    case 'bw':
      return { intensity: 100, brightness: 0, contrast: 6, sharpness: 12 };
    case 'bookShadow':
      return { intensity: 96, brightness: 2, contrast: 6, sharpness: 10 };
    case 'notes':
      return { intensity: 100, brightness: 2, contrast: 8, sharpness: 10 };
    case 'original':
    default:
      return { intensity: 100, brightness: 0, contrast: 0, sharpness: 0 };
  }
}

export function getFilterDisplayName(mode: FilterMode, lang: Lang): string {
  const t = COPY[lang];
  switch (mode) {
    case 'magic':
      return t.filterMagicPro;
    case 'khataPro':
      return t.filterKhataClean;
    case 'vivid':
      return t.filterVividColor;
    case 'bw':
      return t.filterXeroxBw;
    case 'bookShadow':
      return t.filterBookShadow;
    case 'original':
    default:
      return t.filterOriginal;
  }
}

function buildGeometryKey(page: ScannedPage): string {
  const quadKey = page.quad
    ? page.quad.map((pt) => `${pt.x.toFixed(4)},${pt.y.toFixed(4)}`).join(';')
    : '';
  return `${page.id}|${page.rotation}|${page.crop.x.toFixed(4)},${page.crop.y.toFixed(4)},${page.crop.w.toFixed(4)},${page.crop.h.toFixed(4)}|${quadKey}`;
}

export interface SavingProgressState {
  stage: 'filtering' | 'building';
  done: number;
  total: number;
}

export interface UseScanEditorStateOptions {
  tokens: ThemeTokens;
  lang: Lang;
  defaultQuality: QualityPreset;
  initialImages?: string[];
  initialPageMeta?: Array<{ width: number; height: number }>;
  skipAutoCropOnInit?: boolean;
  initialTitle?: string;
  initialFilter?: FilterMode;
  autoStartCamera?: boolean;
  canReplaceOriginal?: boolean;
  sourceTitle?: string;
  initialSaveMode?: 'copy' | 'replace';
  onSavePdf: (payload: {
    title: string;
    pdfBytes: Uint8Array;
    thumbnails: string[];
    accentColor: string;
    saveMode: 'copy' | 'replace';
  }) => void;
}

function buildPreHydratedPages(
  images: string[] | undefined,
  filter: FilterMode,
  meta?: Array<{ width: number; height: number }>
): ScannedPage[] {
  if (!images || images.length === 0) return [];
  const defaults = getFilterPresetDefaults(filter);
  const stamp = Date.now();
  return images.map((img, i) => {
    const w = meta?.[i]?.width ?? 1240;
    const h = meta?.[i]?.height ?? 1754;
    return {
      id: `pg-${stamp}-${i}`,
      label: `Page ${i + 1}`,
      originalDataUrl: img,
      processedDataUrl: img,
      filter,
      intensity: defaults.intensity,
      brightness: defaults.brightness,
      contrast: defaults.contrast,
      sharpness: defaults.sharpness,
      rotation: 0,
      crop: DEFAULT_CROP,
      autoCropRect: DEFAULT_CROP,
      quad: rectToQuad(DEFAULT_CROP),
      autoQuad: rectToQuad(DEFAULT_CROP),
      autoCropped: false,
      paperSizeLabel: classifyPaperSize(w, h).aspectLabel,
      width: w,
      height: h,
    };
  });
}

export function useScanEditorState({
  tokens,
  lang,
  defaultQuality,
  initialImages,
  initialPageMeta,
  skipAutoCropOnInit = false,
  initialTitle,
  initialFilter = 'magic',
  autoStartCamera = false,
  sourceTitle,
  initialSaveMode = 'copy',
  onSavePdf,
}: UseScanEditorStateOptions) {
  const hasSyncInit = Boolean(skipAutoCropOnInit && initialImages && initialImages.length > 0);
  const hasAsyncInit = Boolean(!skipAutoCropOnInit && initialImages && initialImages.length > 0);

  const [pages, setPages] = useState<ScannedPage[]>(() =>
    hasSyncInit ? buildPreHydratedPages(initialImages, initialFilter, initialPageMeta) : []
  );
  const [isPreparingInitialPages, setIsPreparingInitialPages] = useState<boolean>(hasAsyncInit);
  const [preparingProgress, setPreparingProgress] = useState<{ done: number; total: number } | null>(
    () => (hasAsyncInit && initialImages ? { done: 0, total: initialImages.length } : null)
  );
  const [activeIdx, setActiveIdx] = useState(0);
  const [quality, setQuality] = useState<QualityPreset>(defaultQuality);
  const [docTitle, setDocTitleState] = useState(() => initialTitle || buildAutoNoteTitle());
  const [saveMode, setSaveModeState] = useState<'copy' | 'replace'>(initialSaveMode);
  const [showCompareOriginal, setShowCompareOriginal] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(Boolean(autoStartCamera));
  const [savingProgress, setSavingProgress] = useState<SavingProgressState | null>(null);
  const [sharingPdf, setSharingPdf] = useState(false);
  const [applyingAll, setApplyingAll] = useState<SavingProgressState | null>(null);
  const [filterThumbs, setFilterThumbs] = useState<Partial<Record<FilterMode, string>>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cropModeActive, setCropModeActive] = useState(false);
  const [uncroppedPreviewUrl, setUncroppedPreviewUrl] = useState<string | null>(null);
  const [autoEnhancedBanner, setAutoEnhancedBanner] = useState(false);
  const [applyAllToast, setApplyAllToast] = useState<string | null>(null);
  const [activeRawProxy, setActiveRawProxy] = useState<RawPreviewProxy | null>(null);

  const titleManuallyEditedRef = useRef(false);
  const syncInitializedImagesRef = useRef<string[] | undefined>(
    hasSyncInit ? initialImages : undefined
  );

  const setDocTitle = useCallback((nextTitle: string) => {
    titleManuallyEditedRef.current = true;
    setDocTitleState(nextTitle);
  }, []);

  const setSaveMode = useCallback(
    (nextMode: 'copy' | 'replace') => {
      setSaveModeState(nextMode);
      if (!titleManuallyEditedRef.current && sourceTitle) {
        setDocTitleState(
          nextMode === 'replace'
            ? sourceTitle.trim().replace(/\.pdf$/i, '') || 'Document'
            : buildFilteredTitle(sourceTitle)
        );
      }
    },
    [sourceTitle]
  );

  // Track all created blob: URLs so superseded previews and unmounted editor state never leak memory.
  const objectUrlsRef = useRef<Set<string>>(new Set());
  const rawProxyCacheRef = useRef<Map<string, RawPreviewProxy>>(new Map());
  const activeRawProxyRef = useRef<RawPreviewProxy | null>(null);
  const thumbSyncTimerRef = useRef<number | null>(null);

  activeRawProxyRef.current = activeRawProxy;

  const createTrackedObjectUrl = useCallback((blob: Blob): string => {
    const url = URL.createObjectURL(blob);
    objectUrlsRef.current.add(url);
    return url;
  }, []);

  const revokeTrackedUrl = useCallback((url?: string | null) => {
    if (!url || !url.startsWith('blob:')) return;
    if (objectUrlsRef.current.has(url)) {
      URL.revokeObjectURL(url);
      objectUrlsRef.current.delete(url);
    }
  }, []);

  useEffect(() => {
    const tracked = objectUrlsRef.current;
    const proxyCache = rawProxyCacheRef.current;
    return () => {
      if (thumbSyncTimerRef.current !== null) {
        window.clearTimeout(thumbSyncTimerRef.current);
      }
      tracked.forEach((url) => URL.revokeObjectURL(url));
      tracked.clear();
      proxyCache.clear();
    };
  }, []);

  const activePage = pages[activeIdx] ?? null;

  useEffect(() => {
    if (!autoEnhancedBanner) return;
    const timer = window.setTimeout(() => setAutoEnhancedBanner(false), 2800);
    return () => window.clearTimeout(timer);
  }, [autoEnhancedBanner]);

  useEffect(() => {
    if (!applyAllToast) return;
    const timer = window.setTimeout(() => setApplyAllToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [applyAllToast]);

  // Load initial gallery/PDF images off-main-thread when auto-detection is needed,
  // or synchronize immediately without running OpenCV edge detection for already-flat PDF pages.
  useEffect(() => {
    let cancelled = false;
    async function init() {
      if (!initialImages || initialImages.length === 0) {
        setIsPreparingInitialPages(false);
        setPreparingProgress(null);
        return;
      }

      if (skipAutoCropOnInit) {
        if (syncInitializedImagesRef.current !== initialImages) {
          syncInitializedImagesRef.current = initialImages;
          setPages(buildPreHydratedPages(initialImages, initialFilter, initialPageMeta));
          setActiveIdx(0);
        }
        setIsPreparingInitialPages(false);
        setPreparingProgress(null);
        return;
      }

      setIsPreparingInitialPages(true);
      setPreparingProgress({ done: 0, total: initialImages.length });
      const built: ScannedPage[] = [];
      const defaults = getFilterPresetDefaults(initialFilter);

      for (let i = 0; i < initialImages.length; i++) {
        const res = await autoDetectAndProcessToBlob(initialImages[i], {
          mode: initialFilter,
          intensity: defaults.intensity,
          brightness: defaults.brightness,
          contrast: defaults.contrast,
          sharpness: defaults.sharpness,
          rotation: 0,
          maxWidth: 900,
        });
        if (cancelled) return;
        const previewUrl = createTrackedObjectUrl(res.blob);
        built.push({
          id: `pg-${Date.now()}-${i}`,
          label: `Page ${i + 1}`,
          originalDataUrl: initialImages[i],
          processedDataUrl: previewUrl,
          filter: initialFilter,
          intensity: defaults.intensity,
          brightness: defaults.brightness,
          contrast: defaults.contrast,
          sharpness: defaults.sharpness,
          rotation: 0,
          crop: res.bounds.crop,
          autoCropRect: res.bounds.crop,
          quad: res.bounds.quad ?? rectToQuad(res.bounds.crop),
          autoQuad: res.bounds.quad ?? rectToQuad(res.bounds.crop),
          autoCropped: res.bounds.autoCropped,
          paperSizeLabel: res.bounds.aspectLabel,
          width: res.width,
          height: res.height,
        });
        setPreparingProgress({ done: i + 1, total: initialImages.length });
      }
      if (!cancelled) {
        setPages(built);
        setActiveIdx(0);
        setIsPreparingInitialPages(false);
        setPreparingProgress(null);
        if (initialFilter === 'magic') {
          setAutoEnhancedBanner(true);
        }
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, [initialImages, initialFilter, initialPageMeta, skipAutoCropOnInit, createTrackedObjectUrl]);

  // Build / retrieve cached 900px warped RawPreviewProxy whenever page or geometry changes
  const activeGeoKey = activePage ? buildGeometryKey(activePage) : '';

  useEffect(() => {
    if (!activePage || !activeGeoKey) {
      setActiveRawProxy(null);
      return;
    }

    const cached = rawProxyCacheRef.current.get(activeGeoKey);
    if (cached) {
      setActiveRawProxy(cached);
      return;
    }

    let cancelled = false;
    buildRawPreviewProxy(activePage.originalDataUrl, {
      key: activeGeoKey,
      rotation: activePage.rotation,
      crop: activePage.crop,
      quad: activePage.quad,
      maxWidth: 900,
    })
      .then((res) => {
        if (cancelled) return;
        const proxy: RawPreviewProxy = {
          key: res.key,
          dataUrl: createTrackedObjectUrl(res.blob),
          width: res.width,
          height: res.height,
          rgba: res.rgba,
        };
        const cache = rawProxyCacheRef.current;
        if (cache.size >= 12) {
          const oldestKey = cache.keys().next().value;
          if (oldestKey) {
            const old = cache.get(oldestKey);
            cache.delete(oldestKey);
            if (old) revokeTrackedUrl(old.dataUrl);
          }
        }
        cache.set(activeGeoKey, proxy);
        setActiveRawProxy(proxy);
      })
      .catch(() => {
        if (!cancelled) setActiveRawProxy(null);
      });

    return () => {
      cancelled = true;
    };
  }, [activePage?.id, activeGeoKey, createTrackedObjectUrl, revokeTrackedUrl]);

  // Persist lightweight scan history draft in IndexedDB
  useEffect(() => {
    if (pages.length === 0) return;
    const serializable = pages.map((p) => ({
      ...p,
      processedDataUrl: p.processedDataUrl.startsWith('blob:') ? '' : p.processedDataUrl,
    }));
    saveScanHistoryDraft(serializable, docTitle);
  }, [pages, docTitle]);

  // Render all 6 live mini-preview thumbnails directly from the cached 900px proxy (~2ms total!)
  useEffect(() => {
    if (!activeRawProxy || activeRawProxy.key !== activeGeoKey) return;
    let cancelled = false;

    async function buildPreviews() {
      const modes: FilterMode[] = ['original', 'magic', 'khataPro', 'vivid', 'bw', 'bookShadow'];
      const map: Partial<Record<FilterMode, string>> = {};
      for (const mode of modes) {
        const defaults = getFilterPresetDefaults(mode);
        const blob = await renderFilterThumbnailBlobFromProxy(
          activeRawProxy!,
          {
            mode,
            intensity: defaults.intensity,
            brightness: defaults.brightness,
            contrast: defaults.contrast,
            sharpness: defaults.sharpness,
          },
          108
        );
        if (cancelled) {
          Object.values(map).forEach((u) => revokeTrackedUrl(u));
          return;
        }
        map[mode] = createTrackedObjectUrl(blob);
      }

      if (!cancelled) {
        setFilterThumbs((prev) => {
          Object.values(prev).forEach((u) => revokeTrackedUrl(u));
          return map;
        });
      } else {
        Object.values(map).forEach((u) => revokeTrackedUrl(u));
      }
    }

    buildPreviews();
    return () => {
      cancelled = true;
    };
  }, [activeRawProxy, activeGeoKey, createTrackedObjectUrl, revokeTrackedUrl]);

  // Render full uncropped preview (rotated & filtered) while manual drag-crop is active
  useEffect(() => {
    const page = pages[activeIdx];
    if (!cropModeActive || !page) {
      setUncroppedPreviewUrl((prev) => {
        revokeTrackedUrl(prev);
        return null;
      });
      return;
    }
    let cancelled = false;
    processImageToBlob(page.originalDataUrl, {
      mode: page.filter,
      intensity: page.intensity ?? 100,
      brightness: page.brightness,
      contrast: page.contrast,
      sharpness: page.sharpness ?? 0,
      rotation: page.rotation,
      crop: DEFAULT_CROP,
      maxWidth: 1000,
      quality: 0.85,
    })
      .then((res) => {
        if (cancelled) return;
        const nextUrl = createTrackedObjectUrl(res.blob);
        setUncroppedPreviewUrl((prev) => {
          revokeTrackedUrl(prev);
          return nextUrl;
        });
      })
      .catch(() => {
        if (!cancelled) {
          setUncroppedPreviewUrl(page.originalDataUrl);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [
    cropModeActive,
    activeIdx,
    pages,
    createTrackedObjectUrl,
    revokeTrackedUrl,
  ]);

  const scheduleThumbnailSyncFromProxy = useCallback(
    (targetPage: ScannedPage) => {
      if (thumbSyncTimerRef.current !== null) {
        window.clearTimeout(thumbSyncTimerRef.current);
      }
      thumbSyncTimerRef.current = window.setTimeout(async () => {
        const proxy = activeRawProxyRef.current;
        if (!proxy || proxy.key !== buildGeometryKey(targetPage)) return;
        try {
          const blob = await renderFilterThumbnailBlobFromProxy(
            proxy,
            {
              mode: targetPage.filter,
              intensity: targetPage.intensity ?? 100,
              brightness: targetPage.brightness,
              contrast: targetPage.contrast,
              sharpness: targetPage.sharpness ?? 0,
            },
            480
          );
          const nextUrl = createTrackedObjectUrl(blob);
          setPages((prev) =>
            prev.map((p) => {
              if (p.id !== targetPage.id) return p;
              const old = p.processedDataUrl;
              window.setTimeout(() => revokeTrackedUrl(old), 400);
              return { ...p, processedDataUrl: nextUrl };
            })
          );
        } catch {
          // Non-critical thumbnail refresh
        }
      }, 180);
    },
    [createTrackedObjectUrl, revokeTrackedUrl]
  );

  const updateActivePage = useCallback(
    async (patch: Partial<ScannedPage>) => {
      const current = pages[activeIdx];
      if (!current) return;
      const merged: ScannedPage = { ...current, ...patch };

      const geometryChanged =
        patch.crop !== undefined || patch.quad !== undefined || patch.rotation !== undefined;

      // Fast 60 FPS path: only filter/slider parameters changed — store lightweight params immediately,
      // let EditorCanvas draw synchronously (<16ms) from 900px RawPreviewProxy, and defer export to Save!
      if (!geometryChanged) {
        setPages((prev) => prev.map((p, idx) => (idx === activeIdx ? merged : p)));
        scheduleThumbnailSyncFromProxy(merged);
        return;
      }

      const processed = await processImageToBlob(merged.originalDataUrl, {
        mode: merged.filter,
        intensity: merged.intensity ?? 100,
        brightness: merged.brightness,
        contrast: merged.contrast,
        sharpness: merged.sharpness ?? 0,
        rotation: merged.rotation,
        crop: merged.crop,
        quad: merged.quad,
        maxWidth: 900,
      });
      const oldUrl = current.processedDataUrl;
      merged.processedDataUrl = createTrackedObjectUrl(processed.blob);
      merged.width = processed.width;
      merged.height = processed.height;
      merged.paperSizeLabel = classifyPaperSize(processed.width, processed.height).aspectLabel;

      setPages((prev) => prev.map((p, idx) => (idx === activeIdx ? merged : p)));
      window.setTimeout(() => revokeTrackedUrl(oldUrl), 500);
    },
    [pages, activeIdx, createTrackedObjectUrl, revokeTrackedUrl, scheduleThumbnailSyncFromProxy]
  );

  // Immediately perspective-warp and auto-apply Magic Pro whenever user adjusts 4-corner crop
  const commitCropAndEnhance = useCallback(
    async (nextCrop: CropRect, nextQuad?: DocumentQuad) => {
      const current = pages[activeIdx];
      const keepExistingFilter =
        current && current.filter !== 'original' ? current.filter : SMART_MAGIC_PRESET.filter;
      const defaults = getFilterPresetDefaults(keepExistingFilter);
      await updateActivePage({
        crop: nextCrop,
        quad: nextQuad ?? rectToQuad(nextCrop),
        autoCropped: false,
        filter: keepExistingFilter,
        intensity: current?.filter === keepExistingFilter ? current.intensity ?? defaults.intensity : defaults.intensity,
        brightness: current?.filter === keepExistingFilter ? current.brightness : defaults.brightness,
        contrast: current?.filter === keepExistingFilter ? current.contrast : defaults.contrast,
        sharpness: current?.filter === keepExistingFilter ? current.sharpness ?? defaults.sharpness : defaults.sharpness,
      });
      setAutoEnhancedBanner(true);
    },
    [pages, activeIdx, updateActivePage]
  );

  const applyActiveStyleToAllPages = useCallback(async () => {
    if (!activePage || pages.length <= 1) return;
    setApplyingAll({ stage: 'filtering', done: 0, total: pages.length });
    try {
      const activeIntensity = activePage.intensity ?? 100;
      const batchResults = await processImageBatch(
        pages.map((p) => ({
          sourceDataUrl: p.originalDataUrl,
          options: {
            mode: activePage.filter,
            intensity: activeIntensity,
            brightness: activePage.brightness,
            contrast: activePage.contrast,
            sharpness: activePage.sharpness ?? 0,
            rotation: p.rotation,
            crop: p.crop,
            quad: p.quad,
            maxWidth: 900,
          },
        })),
        (done, total) => setApplyingAll({ stage: 'filtering', done, total })
      );

      const oldUrls: string[] = [];
      const updated: ScannedPage[] = pages.map((p, idx) => {
        oldUrls.push(p.processedDataUrl);
        const res = batchResults[idx];
        return {
          ...p,
          filter: activePage.filter,
          intensity: activeIntensity,
          brightness: activePage.brightness,
          contrast: activePage.contrast,
          sharpness: activePage.sharpness ?? 0,
          processedDataUrl: createTrackedObjectUrl(res.blob),
          width: res.width,
          height: res.height,
        };
      });
      setPages(updated);
      window.setTimeout(() => oldUrls.forEach((u) => revokeTrackedUrl(u)), 500);

      const filterLabel = getFilterDisplayName(activePage.filter, lang);
      setApplyAllToast(
        lang === 'bn'
          ? `সব ${pages.length} পেজে ${filterLabel} প্রয়োগ হয়েছে`
          : `Applied ${filterLabel} to all ${pages.length} pages`
      );
    } finally {
      setApplyingAll(null);
    }
  }, [activePage, pages, lang, createTrackedObjectUrl, revokeTrackedUrl]);

  const addDataUrlPage = useCallback(
    async (
      dataUrl: string,
      preset: {
        filter?: FilterMode;
        intensity?: number;
        brightness?: number;
        contrast?: number;
        sharpness?: number;
        liveHint?: {
          quad: DocumentQuad;
          videoWidth: number;
          videoHeight: number;
        };
      } = {}
    ) => {
      const filter = preset.filter ?? SMART_MAGIC_PRESET.filter;
      const defaults = getFilterPresetDefaults(filter);
      const intensity = preset.intensity ?? defaults.intensity;
      const brightness = preset.brightness ?? defaults.brightness;
      const contrast = preset.contrast ?? defaults.contrast;
      const sharpness = preset.sharpness ?? defaults.sharpness;
      const res = await autoDetectAndProcessToBlob(dataUrl, {
        mode: filter,
        intensity,
        brightness,
        contrast,
        sharpness,
        rotation: 0,
        maxWidth: 900,
        fallbackQuad: preset.liveHint?.quad,
        fallbackVideoSize: preset.liveHint
          ? {
              width: preset.liveHint.videoWidth,
              height: preset.liveHint.videoHeight,
            }
          : undefined,
      });
      const previewUrl = createTrackedObjectUrl(res.blob);
      setPages((prev) => {
        const newPage: ScannedPage = {
          id: `pg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          label: `Page ${prev.length + 1}`,
          originalDataUrl: dataUrl,
          processedDataUrl: previewUrl,
          filter,
          intensity,
          brightness,
          contrast,
          sharpness,
          rotation: 0,
          crop: res.bounds.crop,
          autoCropRect: res.bounds.crop,
          quad: res.bounds.quad ?? rectToQuad(res.bounds.crop),
          autoQuad: res.bounds.quad ?? rectToQuad(res.bounds.crop),
          autoCropped: res.bounds.autoCropped,
          paperSizeLabel: res.bounds.aspectLabel,
          width: res.width,
          height: res.height,
        };
        const next = [...prev, newPage];
        setActiveIdx(next.length - 1);
        return next;
      });
      if (filter === 'magic') {
        setAutoEnhancedBanner(true);
      }
    },
    [createTrackedObjectUrl]
  );

  const handleImportImageFiles = useCallback(
    async (files: FileList, closeCam = false) => {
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
    },
    [addDataUrlPage]
  );

  const captureSamplePage = useCallback(
    async (fromCamera: boolean) => {
      const themes = ['physics', 'whiteboard', 'assignment', 'idcard'] as const;
      const theme = themes[pages.length % themes.length];
      await addDataUrlPage(
        fromCamera
          ? renderCameraCaptureSampleDataUrl(theme, pages.length + 1)
          : renderSampleNoteDataUrl(theme, pages.length + 1)
      );
    },
    [pages.length, addDataUrlPage]
  );

  const reorderPages = useCallback(
    (fromIdx: number, toIdx: number) => {
      if (
        fromIdx === toIdx ||
        fromIdx < 0 ||
        toIdx < 0 ||
        fromIdx >= pages.length ||
        toIdx >= pages.length
      ) {
        return;
      }
      setPages((prev) => {
        const copy = [...prev];
        const [item] = copy.splice(fromIdx, 1);
        copy.splice(toIdx, 0, item);
        return copy;
      });
      setActiveIdx((curr) => {
        if (curr === fromIdx) return toIdx;
        if (fromIdx < curr && toIdx >= curr) return curr - 1;
        if (fromIdx > curr && toIdx <= curr) return curr + 1;
        return curr;
      });
    },
    [pages.length]
  );

  const movePage = useCallback(
    (idx: number, dir: -1 | 1) => {
      reorderPages(idx, idx + dir);
    },
    [reorderPages]
  );

  const deletePage = useCallback(
    (idx: number) => {
      const target = pages[idx];
      if (target) {
        window.setTimeout(() => revokeTrackedUrl(target.processedDataUrl), 300);
      }
      if (pages.length <= 1) {
        setPages([]);
        setActiveIdx(0);
        return;
      }
      setPages((prev) => prev.filter((_, i) => i !== idx));
      setActiveIdx((prev) => Math.max(0, Math.min(prev, pages.length - 2)));
    },
    [pages, revokeTrackedUrl]
  );

  const compileCurrentPagesToPdf = useCallback(
    async (withSavingProgress: boolean) => {
      const trimmed = docTitle.trim();
      const { jpegQuality, maxWidth } = qualityToJpegScale(quality);
      const batchResults = await processImageBatch(
        pages.map((p) => ({
          sourceDataUrl: p.originalDataUrl,
          options: {
            mode: p.filter,
            intensity: p.intensity ?? 100,
            brightness: p.brightness,
            contrast: p.contrast,
            sharpness: p.sharpness ?? 0,
            rotation: p.rotation,
            crop: p.crop,
            quad: p.quad,
            maxWidth,
            quality: jpegQuality,
          },
        })),
        withSavingProgress
          ? (done, total) => setSavingProgress({ stage: 'filtering', done, total })
          : undefined
      );

      const exportImages = batchResults.map((r) => r.dataUrl);
      const finalName = trimmed.toLowerCase().endsWith('.pdf') ? trimmed : `${trimmed}.pdf`;

      if (withSavingProgress) {
        setSavingProgress({ stage: 'building', done: 0, total: exportImages.length });
      }
      const ocrPages = await extractOcrPagesFromImages(exportImages).catch(() => []);
      const pdfBytes = await buildPdfFromImages(exportImages, {
        title: finalName.replace(/\.pdf$/i, ''),
        ocrPages,
        onProgress: withSavingProgress
          ? (done, total) => setSavingProgress({ stage: 'building', done, total })
          : undefined,
      });

      const accentPool = [tokens.accent, '#475569', '#0D9488'];
      const accentColor = accentPool[pages.length % accentPool.length];
      return { finalName, pdfBytes, exportImages, accentColor };
    },
    [pages, docTitle, quality, tokens.accent]
  );

  // Full-resolution pixel pipeline inside Web Worker runs ONLY when exporting/saving
  const handleSavePdf = useCallback(async () => {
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
    setSavingProgress({ stage: 'filtering', done: 0, total: pages.length });

    try {
      const { finalName, pdfBytes, exportImages, accentColor } =
        await compileCurrentPagesToPdf(true);

      await clearScanHistoryDraft();
      onSavePdf({
        title: finalName,
        pdfBytes,
        thumbnails: exportImages,
        accentColor,
        saveMode,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to build PDF');
    } finally {
      setSavingProgress(null);
    }
  }, [pages.length, docTitle, lang, saveMode, compileCurrentPagesToPdf, onSavePdf]);

  const handleShareCurrentPdf = useCallback(
    async (onShareDoc: (doc: DocRecord) => Promise<void> | void) => {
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
      setSharingPdf(true);

      try {
        const { finalName, pdfBytes, exportImages, accentColor } =
          await compileCurrentPagesToPdf(false);
        const now = Date.now();
        const docRecord: DocRecord = {
          id: `share-${now}`,
          title: finalName,
          createdAt: now,
          updatedAt: now,
          pageCount: exportImages.length,
          sizeBytes: pdfBytes.byteLength,
          accentColor,
          isLocked: false,
          pageThumbnails: exportImages,
          pdfBytes,
        };
        await onShareDoc(docRecord);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to prepare PDF for sharing');
      } finally {
        setSharingPdf(false);
      }
    },
    [pages.length, docTitle, lang, compileCurrentPagesToPdf]
  );

  return {
    pages,
    isPreparingInitialPages,
    preparingProgress,
    activeIdx,
    setActiveIdx,
    activePage,
    activeRawProxy,
    quality,
    setQuality,
    docTitle,
    setDocTitle,
    saveMode,
    setSaveMode,
    showCompareOriginal,
    setShowCompareOriginal,
    cameraOpen,
    setCameraOpen,
    savingProgress,
    sharingPdf,
    applyingAll,
    applyAllToast,
    filterThumbs,
    errorMsg,
    cropModeActive,
    setCropModeActive,
    uncroppedPreviewUrl,
    autoEnhancedBanner,
    updateActivePage,
    commitCropAndEnhance,
    applyActiveStyleToAllPages,
    addDataUrlPage,
    handleImportImageFiles,
    captureSamplePage,
    reorderPages,
    movePage,
    deletePage,
    handleSavePdf,
    handleShareCurrentPdf,
  };
}
