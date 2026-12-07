import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Check, Loader2, RotateCcw, X } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FloatingDock } from './components/FloatingDock';
import { HomeView } from './components/HomeView';
import type { EditorDrawer } from './components/ScanEditorModal';
import { TopHeader } from './components/TopHeader';
import type { AppSettings, AppTab, DocRecord, FilterMode, ToolType } from './types/kagoj';
import { buildFilteredTitle } from './utils/pdfProcessorCore';
import { sharePdfDocument, triggerPdfDownload } from './utils/shareHelper';
import {
  loadDocumentsFromDb,
  loadSettings,
  loadSettingsFromDb,
  saveDocumentsToDb,
  saveSettings,
} from './utils/storage';
import { COPY, PALETTES } from './utils/themeTokens';
import { useLiveCommunityCounter } from './utils/telemetryCounter';
import { triggerHaptic } from './utils/haptics';

const FilesView = lazy(() =>
  import('./components/FilesView').then((m) => ({ default: m.FilesView }))
);
const PdfToolsView = lazy(() =>
  import('./components/PdfToolsView').then((m) => ({ default: m.PdfToolsView }))
);
const SettingsProfileView = lazy(() =>
  import('./components/SettingsProfileView').then((m) => ({ default: m.SettingsProfileView }))
);
const ScanEditorModal = lazy(() =>
  import('./components/ScanEditorModal').then((m) => ({ default: m.ScanEditorModal }))
);
const PdfViewerModal = lazy(() =>
  import('./components/PdfViewerModal').then((m) => ({ default: m.PdfViewerModal }))
);
const PostSaveSheet = lazy(() =>
  import('./components/PostSaveSheet').then((m) => ({ default: m.PostSaveSheet }))
);
const ShareSheetModal = lazy(() =>
  import('./components/ShareSheetModal').then((m) => ({ default: m.ShareSheetModal }))
);
const OnboardingModal = lazy(() =>
  import('./components/OnboardingModal').then((m) => ({ default: m.OnboardingModal }))
);

const TIPS_STORAGE_KEY = 'kagoj_tips_dismissed_v1';

interface TipsState {
  homeMultiPage: boolean;
  editorMultiPage: boolean;
}

function loadTipsState(): TipsState {
  try {
    const raw = window.localStorage.getItem(TIPS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<TipsState>;
      return {
        homeMultiPage: Boolean(parsed.homeMultiPage),
        editorMultiPage: Boolean(parsed.editorMultiPage),
      };
    }
  } catch {
    // Ignore localStorage restrictions
  }
  return { homeMultiPage: false, editorMultiPage: false };
}

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => {
    const loaded = loadSettings();
    let initialTheme: 'light' | 'dark' = 'dark';
    try {
      initialTheme = window.localStorage.getItem('kagoj_theme') === 'light' ? 'light' : 'dark';
    } catch {
      initialTheme = 'dark';
    }
    const darkMode = initialTheme !== 'light';
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      return { ...loaded, darkMode, hasSeenOnboarding: true };
    }
    return { ...loaded, darkMode };
  });

  const [docs, setDocs] = useState<DocRecord[]>([]);
  const [docsReady, setDocsReady] = useState(false);

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [activeTool, setActiveTool] = useState<ToolType>('merge');
  const [toolPreselectedDocId, setToolPreselectedDocId] = useState<string | undefined>(
    undefined
  );

  const [scanModalImages, setScanModalImages] = useState<string[] | undefined>(undefined);
  const [scanModalPageMeta, setScanModalPageMeta] = useState<
    Array<{ width: number; height: number }> | undefined
  >(undefined);
  const [scanSkipAutoCrop, setScanSkipAutoCrop] = useState(false);
  const [scanModalTitle, setScanModalTitle] = useState<string | undefined>(undefined);
  const [scanSourceTitle, setScanSourceTitle] = useState<string | undefined>(undefined);
  const [scanCanReplaceOriginal, setScanCanReplaceOriginal] = useState(false);
  const [scanInitialSaveMode, setScanInitialSaveMode] = useState<'copy' | 'replace'>('copy');
  const [scanModalInitialFilter, setScanModalInitialFilter] = useState<FilterMode>('magic');
  const [scanModalInitialDrawer, setScanModalInitialDrawer] = useState<EditorDrawer>('none');
  const [scanAutoCamera, setScanAutoCamera] = useState(false);
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [scanOpen, setScanOpen] = useState(false);

  const [filterPrepProgress, setFilterPrepProgress] = useState<{
    title: string;
    done: number;
    total: number;
  } | null>(null);
  const filterPrepAbortRef = useRef<AbortController | null>(null);
  const settingsHydratedRef = useRef(false);
  const userModifiedSettingsRef = useRef(false);

  const [postSaveDoc, setPostSaveDoc] = useState<DocRecord | null>(null);
  const [viewerDocId, setViewerDocId] = useState<string | null>(null);
  const [sharingDocId, setSharingDocId] = useState<string | null>(null);
  const [shareSheetDoc, setShareSheetDoc] = useState<DocRecord | null>(null);
  const [tipsDismissed, setTipsDismissed] = useState<TipsState>(loadTipsState);

  const [toast, setToast] = useState<{
    message: string;
    subtext?: string;
    undoDoc?: DocRecord;
  } | null>(null);

  const paletteEntry = PALETTES[settings.palette] ?? PALETTES.kagojLime;
  const tokens = paletteEntry[settings.darkMode ? 'dark' : 'light'];
  const t = COPY[settings.lang] ?? COPY.en;
  const communityCounter = useLiveCommunityCounter();

  // Sync Tailwind .dark class, document lang attribute, and Android edge-to-edge <meta name="theme-color">
  useEffect(() => {
    const root = document.documentElement;
    if (settings.darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    root.lang = settings.lang;
    root.style.colorScheme = settings.darkMode ? 'dark' : 'light';

    const edgeColor = settings.darkMode ? '#090A0F' : '#E6EBF2';
    document.body.style.backgroundColor = edgeColor;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', edgeColor);
    }

    if (settingsHydratedRef.current) {
      saveSettings(settings);
    }
  }, [settings]);

  // Persist first-time inline tooltip dismissals
  useEffect(() => {
    try {
      window.localStorage.setItem(TIPS_STORAGE_KEY, JSON.stringify(tipsDismissed));
    } catch {
      // Ignore storage failures
    }
  }, [tipsDismissed]);

  // Load persistent PDF library & IndexedDB settings (always starts empty for new users)
  useEffect(() => {
    let cancelled = false;
    async function hydrate() {
      const dbSettings = await loadSettingsFromDb();
      if (!cancelled) {
        settingsHydratedRef.current = true;
        if (!userModifiedSettingsRef.current) {
          let initialTheme: 'light' | 'dark' = 'dark';
          try {
            initialTheme = window.localStorage.getItem('kagoj_theme') === 'light' ? 'light' : 'dark';
          } catch {
            initialTheme = 'dark';
          }
          const darkMode = initialTheme !== 'light';
          const params = new URLSearchParams(window.location.search);
          setSettings(
            params.get('autostart') === '1'
              ? { ...dbSettings, darkMode, hasSeenOnboarding: true }
              : { ...dbSettings, darkMode }
          );
        }
      }
      const stored = await loadDocumentsFromDb();
      if (!cancelled) {
        const sortedDocs =
          stored && stored.length > 0
            ? [...stored].sort((a, b) => b.updatedAt - a.updatedAt)
            : [];
        setDocs(sortedDocs);
        setDocsReady(true);
      }
    }
    hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist document list whenever updated after initial hydration
  useEffect(() => {
    if (docsReady) {
      saveDocumentsToDb(docs);
    }
  }, [docs, docsReady]);

  const showToast = (message: string, subtext?: string, undoDoc?: DocRecord) => {
    setToast({ message, subtext, undoDoc });
  };

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), toast.undoDoc ? 4800 : 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const updateSettings = (patch: Partial<AppSettings>) => {
    userModifiedSettingsRef.current = true;
    settingsHydratedRef.current = true;
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const openNewCameraScan = () => {
    triggerHaptic(10);
    setEditingDocId(null);
    setScanModalImages(undefined);
    setScanModalPageMeta(undefined);
    setScanSkipAutoCrop(false);
    setScanModalTitle(undefined);
    setScanSourceTitle(undefined);
    setScanCanReplaceOriginal(false);
    setScanInitialSaveMode('copy');
    setScanModalInitialFilter('magic');
    setScanModalInitialDrawer('none');
    setScanAutoCamera(true);
    setScanOpen(true);
  };

  const triggerDownload = (doc: DocRecord) => {
    triggerPdfDownload(doc);
  };

  const handleShareDoc = async (doc: DocRecord, forceSheet = false) => {
    if (forceSheet) {
      setShareSheetDoc(doc);
      return;
    }

    setSharingDocId(doc.id);
    try {
      await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
      const outcome = await sharePdfDocument(doc, settings.lang);
      if (outcome === 'fallback-needed') {
        setShareSheetDoc(doc);
      }
    } finally {
      setSharingDocId((curr) => (curr === doc.id ? null : curr));
    }
  };

  const handleImportFilesFromHome = async (files: FileList) => {
    const imageUrls: string[] = [];
    const importedPdfs: Array<{
      doc: DocRecord;
      pages: Array<{ dataUrl: string; width: number; height: number }>;
    }> = [];

    for (const file of Array.from(files)) {
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        filterPrepAbortRef.current?.abort();
        const controller = new AbortController();
        filterPrepAbortRef.current = controller;

        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          const [{ PDFDocument }, { hydratePdfPagesForEditor }] = await Promise.all([
            import('pdf-lib'),
            import('./utils/pdfProcessor'),
          ]);
          const pdf = await PDFDocument.load(bytes);
          const count = pdf.getPageCount();
          setFilterPrepProgress({ title: file.name, done: 0, total: Math.max(1, count) });

          const hydrated = await hydratePdfPagesForEditor(bytes, {
            scale: 2.0,
            jpegQuality: 0.82,
            signal: controller.signal,
            onProgress: ({ done, total }) =>
              setFilterPrepProgress({ title: file.name, done, total }),
          });

          const doc: DocRecord = {
            id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            title: file.name,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            pageCount: count,
            sizeBytes: bytes.byteLength,
            accentColor: tokens.accent,
            isLocked: false,
            pageThumbnails: hydrated.pages.map((p) => p.dataUrl),
            pdfBytes: bytes,
          };
          importedPdfs.push({ doc, pages: hydrated.pages });
        } catch (err) {
          if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
            setFilterPrepProgress(null);
            return;
          }
          showToast(
            settings.lang === 'bn'
              ? 'এই PDF-টি পড়া যায়নি (সম্ভবত পাসওয়ার্ড লক করা)।'
              : 'Could not read this PDF (it may be password-protected).',
            file.name
          );
        } finally {
          setFilterPrepProgress(null);
          if (filterPrepAbortRef.current === controller) {
            filterPrepAbortRef.current = null;
          }
        }
      } else if (file.type.startsWith('image/')) {
        try {
          const { capImageBlobToJpegDataUrl } = await import('./utils/imageFilters');
          const url = await capImageBlobToJpegDataUrl(file, 2200, 0.82);
          imageUrls.push(url);
        } catch {
          showToast(
            settings.lang === 'bn'
              ? 'ছবিটি পড়া যায়নি বা ফাইলটি নষ্ট।'
              : 'Could not read this image file.',
            file.name
          );
        }
      }
    }

    if (importedPdfs.length > 0) {
      const addedDocs = importedPdfs.map((item) => item.doc);
      setDocs((prev) => [...addedDocs, ...prev]);

      const primary = importedPdfs[0];
      if (primary.pages.length > 0) {
        setViewerDocId(null);
        setEditingDocId(primary.doc.id);
        setScanModalImages(primary.pages.map((p) => p.dataUrl));
        setScanModalPageMeta(primary.pages.map((p) => ({ width: p.width, height: p.height })));
        setScanSkipAutoCrop(true);
        setScanSourceTitle(primary.doc.title);
        setScanCanReplaceOriginal(true);
        setScanInitialSaveMode('copy');
        setScanModalTitle(buildFilteredTitle(primary.doc.title));
        setScanModalInitialFilter('original');
        setScanModalInitialDrawer('filter');
        setScanAutoCamera(false);
        setScanOpen(true);
        return;
      }

      setActiveTab('files');
      setViewerDocId(primary.doc.id);
      showToast(
        settings.lang === 'bn' ? 'PDF ইমপোর্ট সম্পন্ন!' : 'Imported PDF to Files!',
        primary.doc.title
      );
    }

    if (imageUrls.length > 0) {
      setEditingDocId(null);
      setScanModalImages(imageUrls);
      setScanModalPageMeta(undefined);
      setScanSkipAutoCrop(false);
      setScanModalTitle(undefined);
      setScanSourceTitle(undefined);
      setScanCanReplaceOriginal(false);
      setScanInitialSaveMode('copy');
      setScanModalInitialFilter('magic');
      setScanModalInitialDrawer('none');
      setScanAutoCamera(false);
      setScanOpen(true);
    }
  };

  const handleFilterPdfDoc = async (doc: DocRecord) => {
    if (doc.isLocked) {
      showToast(
        settings.lang === 'bn'
          ? 'ফিল্টার করতে আগে PDF আনলক করো।'
          : 'Unlock this PDF first to apply filters.',
        doc.title
      );
      return;
    }

    filterPrepAbortRef.current?.abort();
    const controller = new AbortController();
    filterPrepAbortRef.current = controller;
    setFilterPrepProgress({
      title: doc.title,
      done: 0,
      total: Math.max(1, doc.pageCount),
    });

    try {
      const { hydrateDocForEditor } = await import('./utils/pdfProcessor');
      const hydrated = await hydrateDocForEditor(doc, {
        scale: 2.0,
        jpegQuality: 0.82,
        signal: controller.signal,
        onProgress: ({ done, total }) =>
          setFilterPrepProgress({ title: doc.title, done, total }),
      });

      if (hydrated.length === 0) {
        showToast(
          settings.lang === 'bn'
            ? 'এই PDF-টি ফিল্টারের জন্য লোড করা যায়নি।'
            : 'Could not open PDF for filtering.'
        );
        return;
      }

      setViewerDocId(null);
      setEditingDocId(doc.id);
      setScanModalImages(hydrated.map((p) => p.dataUrl));
      setScanModalPageMeta(hydrated.map((p) => ({ width: p.width, height: p.height })));
      setScanSkipAutoCrop(true);
      setScanSourceTitle(doc.title);
      setScanCanReplaceOriginal(true);
      setScanInitialSaveMode('copy');
      setScanModalTitle(buildFilteredTitle(doc.title));
      setScanModalInitialFilter('original');
      setScanModalInitialDrawer('filter');
      setScanAutoCamera(false);
      setScanOpen(true);
    } catch (err) {
      if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) return;
      showToast(
        settings.lang === 'bn'
          ? 'এই PDF-টি ফিল্টারের জন্য লোড করা যায়নি।'
          : 'Could not open PDF for filtering.'
      );
    } finally {
      setFilterPrepProgress(null);
      if (filterPrepAbortRef.current === controller) {
        filterPrepAbortRef.current = null;
      }
    }
  };

  const handleAddPageToDoc = async (doc: DocRecord) => {
    if (doc.isLocked) {
      showToast(
        settings.lang === 'bn'
          ? 'নতুন পেজ যোগ করতে আগে PDF আনলক করো।'
          : 'Unlock this PDF first to add pages.',
        doc.title
      );
      return;
    }
    filterPrepAbortRef.current?.abort();
    const controller = new AbortController();
    filterPrepAbortRef.current = controller;
    setFilterPrepProgress({
      title: doc.title,
      done: 0,
      total: Math.max(1, doc.pageCount),
    });

    try {
      const { hydrateDocForEditor } = await import('./utils/pdfProcessor');
      const hydrated = await hydrateDocForEditor(doc, {
        scale: 2.0,
        jpegQuality: 0.82,
        signal: controller.signal,
        onProgress: ({ done, total }) =>
          setFilterPrepProgress({ title: doc.title, done, total }),
      });
      setViewerDocId(null);
      setEditingDocId(doc.id);
      setScanModalImages(hydrated.length > 0 ? hydrated.map((p) => p.dataUrl) : undefined);
      setScanModalPageMeta(
        hydrated.length > 0 ? hydrated.map((p) => ({ width: p.width, height: p.height })) : undefined
      );
      setScanSkipAutoCrop(true);
      setScanSourceTitle(doc.title);
      setScanCanReplaceOriginal(true);
      setScanInitialSaveMode('replace');
      setScanModalTitle(doc.title.replace(/\.pdf$/i, ''));
      setScanModalInitialFilter('original');
      setScanModalInitialDrawer('none');
      setScanAutoCamera(true);
      setScanOpen(true);
    } catch (err) {
      if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) return;
      showToast(
        settings.lang === 'bn'
          ? 'নতুন পেজ যোগ করতে PDF লোড করা যায়নি।'
          : 'Could not open PDF to add a page.'
      );
    } finally {
      setFilterPrepProgress(null);
      if (filterPrepAbortRef.current === controller) {
        filterPrepAbortRef.current = null;
      }
    }
  };

  const handleRenameDoc = (id: string, newTitle: string) => {
    setDocs((prev) =>
      prev.map((d) => (d.id === id ? { ...d, title: newTitle, updatedAt: Date.now() } : d))
    );
    showToast(settings.lang === 'bn' ? 'নাম পরিবর্তন হয়েছে!' : 'Renamed PDF');
  };

  const handleDeleteDoc = (doc: DocRecord) => {
    setDocs((prev) => prev.filter((d) => d.id !== doc.id));
    if (viewerDocId === doc.id) setViewerDocId(null);
    if (postSaveDoc?.id === doc.id) setPostSaveDoc(null);
    showToast(t.deletedMsg, doc.title, doc);
  };

  const activeViewerDoc = viewerDocId ? docs.find((d) => d.id === viewerDocId) ?? null : null;

  return (
    <div
      className="kagoj-silver-dots min-h-screen relative"
      style={{
        backgroundColor: tokens.canvas,
        color: tokens.text,
        fontSize: settings.scale13 ? '19px' : '15.5px',
      }}
    >
      {/* Subtle atmospheric top radial light bloom (Dark Mode) & Apple Mesh Aura (Light Mode) */}
      {!settings.liteMode && settings.darkMode && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 h-[440px] z-0"
          style={{
            background:
              'radial-gradient(circle at 50% -10%, rgba(16, 185, 129, 0.14), transparent 60%)',
          }}
        />
      )}
      {!settings.liteMode && !settings.darkMode && (
        <div
          aria-hidden="true"
          className="kagoj-daylight-aurora pointer-events-none fixed inset-x-0 top-0 h-[480px] z-0"
        />
      )}

      <TopHeader
        tokens={tokens}
        darkMode={settings.darkMode}
        liteMode={settings.liteMode}
        lang={settings.lang}
        activeTab={activeTab}
        communityCounter={communityCounter}
        onSelectTab={(tab) => {
          triggerHaptic(10);
          setActiveTab(tab);
        }}
        onToggleLang={() => {
          triggerHaptic(10);
          updateSettings({ lang: settings.lang === 'en' ? 'bn' : 'en' });
        }}
        onToggleTheme={() => {
          triggerHaptic(10);
          updateSettings({ darkMode: !settings.darkMode });
        }}
        onOpenScan={openNewCameraScan}
      />

      <main className="relative z-10 mx-auto max-w-6xl px-4 md:px-6 pt-5 sm:pt-6 pb-[calc(7.5rem+env(safe-area-inset-bottom))] md:pb-14">
        {activeTab === 'home' && (
          <HomeView
            tokens={tokens}
            liteMode={settings.liteMode}
            lang={settings.lang}
            docs={docs}
            showMultiPageTip={!tipsDismissed.homeMultiPage}
            onDismissMultiPageTip={() =>
              setTipsDismissed((prev) => ({ ...prev, homeMultiPage: true }))
            }
            onOpenCameraScan={openNewCameraScan}
            onImportFiles={handleImportFilesFromHome}
            onOpenTool={(tool, preselectId) => {
              setToolPreselectedDocId(preselectId);
              setActiveTool(tool);
              setActiveTab('tools');
            }}
            onSeeAllFiles={() => setActiveTab('files')}
            onOpenDoc={(doc) => setViewerDocId(doc.id)}
            onShareDoc={(doc) => {
              void handleShareDoc(doc);
            }}
            onOpenShareOptions={(doc) => {
              void handleShareDoc(doc, true);
            }}
            sharingDocId={sharingDocId}
            onFilterDoc={handleFilterPdfDoc}
            onRenameDoc={handleRenameDoc}
            onAddPageToDoc={handleAddPageToDoc}
            onDeleteDoc={handleDeleteDoc}
          />
        )}

        <ErrorBoundary lang={settings.lang}>
          <Suspense fallback={null}>
            {activeTab === 'files' && (
              <FilesView
                tokens={tokens}
                liteMode={settings.liteMode}
                lang={settings.lang}
                docs={docs}
                onOpenDoc={(doc) => setViewerDocId(doc.id)}
                onFilterDoc={handleFilterPdfDoc}
                onRenameDoc={handleRenameDoc}
                onDeleteDoc={handleDeleteDoc}
                onDownloadDoc={triggerDownload}
                onShareDoc={(doc) => {
                  void handleShareDoc(doc);
                }}
                onOpenShareOptions={(doc) => {
                  void handleShareDoc(doc, true);
                }}
                sharingDocId={sharingDocId}
                onOpenScan={openNewCameraScan}
                onImportFiles={handleImportFilesFromHome}
              />
            )}

            {activeTab === 'tools' && (
              <PdfToolsView
                tokens={tokens}
                liteMode={settings.liteMode}
                lang={settings.lang}
                docs={docs}
                activeTool={activeTool}
                preselectedDocId={toolPreselectedDocId}
                onSelectTool={setActiveTool}
                onAddDoc={(doc) => setDocs((prev) => [doc, ...prev])}
                onUpdateDoc={(updated) =>
                  setDocs((prev) => prev.map((d) => (d.id === updated.id ? updated : d)))
                }
                onOpenViewer={(doc) => setViewerDocId(doc.id)}
                onFilterDoc={handleFilterPdfDoc}
                onOpenScan={openNewCameraScan}
                onShowToast={(msg) => showToast(msg)}
              />
            )}

            {activeTab === 'profile' && (
              <SettingsProfileView
                tokens={tokens}
                settings={settings}
                onUpdateSettings={updateSettings}
                onReplayOnboarding={() => updateSettings({ hasSeenOnboarding: false })}
                onShowToast={(msg) => showToast(msg)}
              />
            )}
          </Suspense>
        </ErrorBoundary>
      </main>

      <FloatingDock
        tokens={tokens}
        liteMode={settings.liteMode}
        lang={settings.lang}
        activeTab={activeTab}
        showMultiPageTip={!tipsDismissed.homeMultiPage}
        onDismissMultiPageTip={() =>
          setTipsDismissed((prev) => ({ ...prev, homeMultiPage: true }))
        }
        onSelectTab={setActiveTab}
        onOpenScan={openNewCameraScan}
        onImportFiles={handleImportFilesFromHome}
      />

      <ErrorBoundary lang={settings.lang}>
        <Suspense fallback={null}>
          {!settings.hasSeenOnboarding && (
          <OnboardingModal
            tokens={tokens}
            liteMode={settings.liteMode}
            lang={settings.lang}
            onFinish={() => updateSettings({ hasSeenOnboarding: true })}
          />
        )}

      {scanOpen && (
        <ScanEditorModal
          tokens={tokens}
          liteMode={settings.liteMode}
          lang={settings.lang}
          defaultQuality={settings.defaultQuality}
          initialImages={scanModalImages}
          initialPageMeta={scanModalPageMeta}
          skipAutoCropOnInit={scanSkipAutoCrop}
          initialTitle={scanModalTitle}
          initialFilter={scanModalInitialFilter}
          initialDrawer={scanModalInitialDrawer}
          autoStartCamera={scanAutoCamera}
          canReplaceOriginal={scanCanReplaceOriginal}
          sourceTitle={scanSourceTitle}
          initialSaveMode={scanInitialSaveMode}
          showMultiPageTip={!tipsDismissed.editorMultiPage}
          onDismissMultiPageTip={() =>
            setTipsDismissed((prev) => ({ ...prev, editorMultiPage: true }))
          }
          onClose={() => {
            setScanOpen(false);
            setEditingDocId(null);
            setScanModalPageMeta(undefined);
            setScanSkipAutoCrop(false);
            setScanCanReplaceOriginal(false);
            setScanSourceTitle(undefined);
          }}
          onShareDoc={(doc) => handleShareDoc(doc)}
          onSavePdf={({ title, pdfBytes, thumbnails, accentColor, saveMode }) => {
            const existing =
              saveMode === 'replace' && editingDocId
                ? docs.find((d) => d.id === editingDocId)
                : undefined;
            const savedDoc: DocRecord = existing
              ? {
                  ...existing,
                  title,
                  updatedAt: Date.now(),
                  pageCount: thumbnails.length,
                  sizeBytes: pdfBytes.byteLength,
                  accentColor,
                  pageThumbnails: thumbnails,
                  pdfBytes,
                }
              : {
                  id: `scan-${Date.now()}`,
                  title,
                  createdAt: Date.now(),
                  updatedAt: Date.now(),
                  pageCount: thumbnails.length,
                  sizeBytes: pdfBytes.byteLength,
                  accentColor,
                  isLocked: false,
                  pageThumbnails: thumbnails,
                  pdfBytes,
                };

            if (existing) {
              setDocs((prev) => [savedDoc, ...prev.filter((d) => d.id !== existing.id)]);
            } else {
              setDocs((prev) => [savedDoc, ...prev]);
            }

            setScanOpen(false);
            setEditingDocId(null);
            setScanModalPageMeta(undefined);
            setScanSkipAutoCrop(false);
            setScanCanReplaceOriginal(false);
            setScanSourceTitle(undefined);
            setPostSaveDoc(savedDoc);
            showToast(t.toastReady, title);
          }}
        />
      )}

      {postSaveDoc && (
        <PostSaveSheet
          tokens={tokens}
          liteMode={settings.liteMode}
          lang={settings.lang}
          doc={postSaveDoc}
          sharingDocId={sharingDocId}
          onClose={() => setPostSaveDoc(null)}
          onShare={(doc) => {
            void handleShareDoc(doc);
          }}
          onOpenShareOptions={(doc) => {
            void handleShareDoc(doc, true);
          }}
          onCompress={(doc) => {
            setPostSaveDoc(null);
            setToolPreselectedDocId(doc.id);
            setActiveTool('compress');
            setActiveTab('tools');
          }}
          onViewPdf={(doc) => {
            setPostSaveDoc(null);
            setViewerDocId(doc.id);
          }}
          onUpdateDoc={(updated) => {
            setDocs((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
            setPostSaveDoc(updated);
            showToast(t.ocrSearchableDone, updated.title);
          }}
        />
      )}

      {activeViewerDoc && (
        <PdfViewerModal
          tokens={tokens}
          liteMode={settings.liteMode}
          lang={settings.lang}
          doc={activeViewerDoc}
          sharingDocId={sharingDocId}
          onClose={() => setViewerDocId(null)}
          onDownload={triggerDownload}
          onShare={(doc) => {
            void handleShareDoc(doc);
          }}
          onOpenShareOptions={(doc) => {
            void handleShareDoc(doc, true);
          }}
          onFilterDoc={handleFilterPdfDoc}
          onUpdateDoc={(updated) => {
            setDocs((prev) => prev.map((d) => (d.id === updated.id ? updated : d)))
            showToast(t.ocrSearchableDone, updated.title);
          }}
          onJumpToTool={(tool, docId) => {
            setViewerDocId(null);
            setToolPreselectedDocId(docId);
            setActiveTool(tool);
            setActiveTab('tools');
          }}
          onScanMore={() => {
            setViewerDocId(null);
            openNewCameraScan();
          }}
        />
      )}

        {shareSheetDoc && (
          <ShareSheetModal
            tokens={tokens}
            liteMode={settings.liteMode}
            lang={settings.lang}
            doc={shareSheetDoc}
            onClose={() => setShareSheetDoc(null)}
            onShowToast={(msg, subtext) => showToast(msg, subtext)}
          />
        )}
        </Suspense>
      </ErrorBoundary>

      {/* Refined Studio Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-[calc(6.25rem+env(safe-area-inset-bottom))] md:bottom-6 left-1/2 -translate-x-1/2 z-[70] w-[92%] max-w-md rounded-xl px-4 py-3 flex items-center justify-between gap-3 border ${
            settings.liteMode ? '' : 'backdrop-blur-xl'
          }`}
          style={{
            backgroundColor: tokens.card,
            color: tokens.text,
            borderColor: tokens.inkBorder,
            boxShadow: settings.liteMode ? 'none' : tokens.ambientShadow,
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
              style={{ backgroundColor: tokens.accentSoft, color: tokens.accent }}
            >
              <Check size={16} strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-semibold truncate">{toast.message}</div>
              {toast.subtext && (
                <div className="text-xs truncate" style={{ color: tokens.muted }}>
                  {toast.subtext}
                </div>
              )}
            </div>
          </div>

          {toast.undoDoc && (
            <button
              type="button"
              onClick={() => {
                const restore = toast.undoDoc!;
                setDocs((prev) => [restore, ...prev]);
                setToast(null);
              }}
              className="apple-tactile h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              style={{
                backgroundColor: tokens.accentSoft,
                color: tokens.accent,
              }}
            >
              <RotateCcw size={13} strokeWidth={1.75} /> <span>{t.undo}</span>
            </button>
          )}
        </div>
      )}
      {/* Sleek Inline PDF Hydration Progress Pill */}
      {filterPrepProgress && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-[calc(4.5rem+env(safe-area-inset-top))] sm:top-20 left-1/2 -translate-x-1/2 z-[60] w-[92%] max-w-md rounded-2xl px-4 py-3 border space-y-2 ${
            settings.liteMode ? '' : 'backdrop-blur-xl'
          }`}
          style={{
            backgroundColor: tokens.card,
            color: tokens.text,
            borderColor: tokens.accentBorder,
            boxShadow: settings.liteMode ? 'none' : tokens.ambientShadow,
          }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                style={{ backgroundColor: tokens.accentSoft, color: tokens.accent }}
              >
                <Loader2 size={15} strokeWidth={2} className="animate-spin" />
              </span>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-semibold truncate">
                  {settings.lang === 'bn'
                    ? `ফিল্টারের জন্য ${filterPrepProgress.total}টি পেজ প্রস্তুত হচ্ছে...`
                    : `Preparing ${filterPrepProgress.total} ${
                        filterPrepProgress.total === 1 ? 'page' : 'pages'
                      } for filtering...`}
                </p>
                <p className="text-[11px] truncate tabular-nums" style={{ color: tokens.muted }}>
                  {filterPrepProgress.title} · {filterPrepProgress.done}/{filterPrepProgress.total}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => filterPrepAbortRef.current?.abort()}
              aria-label={t.actionClose}
              className="h-7 w-7 rounded-lg inline-flex items-center justify-center cursor-pointer shrink-0 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
              style={{ color: tokens.muted }}
            >
              <X size={14} strokeWidth={1.75} />
            </button>
          </div>
          <div
            className="h-1.5 w-full rounded-full overflow-hidden border"
            style={{ backgroundColor: tokens.cardAlt, borderColor: tokens.inkBorder }}
          >
            <div
              className="h-full w-full origin-left rounded-full transition-transform duration-150"
              style={{
                backgroundColor: tokens.accent,
                transform: `scaleX(${Math.max(
                  0.06,
                  Math.min(1, filterPrepProgress.done / Math.max(1, filterPrepProgress.total))
                )})`,
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
