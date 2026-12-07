import React, { useEffect, useState } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import { PDFDocument } from 'pdf-lib';
import { FilesView } from './components/FilesView';
import { FloatingDock } from './components/FloatingDock';
import { HomeView } from './components/HomeView';
import { OnboardingModal } from './components/OnboardingModal';
import { PdfToolsView } from './components/PdfToolsView';
import { PdfViewerModal } from './components/PdfViewerModal';
import { PostSaveSheet } from './components/PostSaveSheet';
import { ScanEditorModal } from './components/ScanEditorModal';
import { SettingsProfileView } from './components/SettingsProfileView';
import { TopHeader } from './components/TopHeader';
import type { AppSettings, AppTab, DocRecord, FilterMode, ToolType } from './types/kagoj';
import { renderPdfPagesToDataUrls } from './utils/pdfRenderer';
import { createSeedDocuments } from './utils/sampleDocs';
import {
  loadDocumentsFromDb,
  loadSettings,
  loadSettingsFromDb,
  saveDocumentsToDb,
  saveSettings,
} from './utils/storage';
import { COPY, PALETTES } from './utils/themeTokens';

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
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      return { ...loaded, hasSeenOnboarding: true };
    }
    return loaded;
  });

  const [docs, setDocs] = useState<DocRecord[]>([]);
  const [docsReady, setDocsReady] = useState(false);

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [activeTool, setActiveTool] = useState<ToolType>('merge');
  const [toolPreselectedDocId, setToolPreselectedDocId] = useState<string | undefined>(
    undefined
  );

  const [scanModalImages, setScanModalImages] = useState<string[] | undefined>(undefined);
  const [scanModalTitle, setScanModalTitle] = useState<string | undefined>(undefined);
  const [scanModalInitialFilter, setScanModalInitialFilter] = useState<FilterMode>('magic');
  const [scanAutoCamera, setScanAutoCamera] = useState(false);
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [scanOpen, setScanOpen] = useState(false);

  const [postSaveDoc, setPostSaveDoc] = useState<DocRecord | null>(null);
  const [viewerDocId, setViewerDocId] = useState<string | null>(null);
  const [tipsDismissed, setTipsDismissed] = useState<TipsState>(loadTipsState);

  const [toast, setToast] = useState<{
    message: string;
    subtext?: string;
    undoDoc?: DocRecord;
  } | null>(null);

  const tokens = PALETTES[settings.palette][settings.darkMode ? 'dark' : 'light'];
  const t = COPY[settings.lang];

  // Sync Tailwind .dark class on root html element
  useEffect(() => {
    const root = document.documentElement;
    if (settings.darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    saveSettings(settings);
  }, [settings]);

  // Persist first-time inline tooltip dismissals
  useEffect(() => {
    try {
      window.localStorage.setItem(TIPS_STORAGE_KEY, JSON.stringify(tipsDismissed));
    } catch {
      // Ignore storage failures
    }
  }, [tipsDismissed]);

  // Load or seed persistent PDF library & IndexedDB settings
  useEffect(() => {
    let cancelled = false;
    async function hydrate() {
      const dbSettings = await loadSettingsFromDb();
      if (!cancelled) {
        const params = new URLSearchParams(window.location.search);
        setSettings(
          params.get('autostart') === '1'
            ? { ...dbSettings, hasSeenOnboarding: true }
            : dbSettings
        );
      }
      const stored = await loadDocumentsFromDb();
      if (stored && stored.length > 0) {
        if (!cancelled) {
          setDocs(stored.sort((a, b) => b.updatedAt - a.updatedAt));
          setDocsReady(true);
        }
        return;
      }
      const seeded = await createSeedDocuments();
      if (!cancelled) {
        setDocs(seeded);
        setDocsReady(true);
        await saveDocumentsToDb(seeded);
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
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const openNewCameraScan = () => {
    setEditingDocId(null);
    setScanModalImages(undefined);
    setScanModalTitle(undefined);
    setScanModalInitialFilter('magic');
    setScanAutoCamera(true);
    setScanOpen(true);
  };

  const triggerDownload = (doc: DocRecord) => {
    const blob = new Blob([new Uint8Array(doc.pdfBytes)], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = doc.title;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleShareDoc = async (doc: DocRecord) => {
    const blob = new Blob([new Uint8Array(doc.pdfBytes)], { type: 'application/pdf' });
    const file = new File([blob], doc.title, { type: 'application/pdf' });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({
          title: doc.title,
          text: 'Scanned cleanly with Kagoj',
          files: [file],
        });
        return;
      } catch {
        // User canceled or unsupported -> fallback to download
      }
    }
    triggerDownload(doc);
    showToast(
      settings.lang === 'bn' ? 'PDF ডাউনলোড হয়েছে!' : 'PDF downloaded for sharing!',
      doc.title
    );
  };

  const handleImportFilesFromHome = async (files: FileList) => {
    const imageUrls: string[] = [];
    const importedPdfs: DocRecord[] = [];

    for (const file of Array.from(files)) {
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          const pdf = await PDFDocument.load(bytes);
          const count = pdf.getPageCount();
          const { pageThumbnails } = await renderPdfPagesToDataUrls(bytes, {
            targetWidth: 1100,
            maxPagesToRender: 35,
          });
          importedPdfs.push({
            id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            title: file.name,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            pageCount: count,
            sizeBytes: bytes.byteLength,
            accentColor: tokens.sun,
            isLocked: false,
            pageThumbnails,
            pdfBytes: bytes,
          });
        } catch {
          showToast(
            settings.lang === 'bn'
              ? 'এই PDF-টি পড়া যায়নি (সম্ভবত পাসওয়ার্ড লক করা)।'
              : 'Could not read this PDF (it may be password-protected).',
            file.name
          );
        }
      } else if (file.type.startsWith('image/')) {
        const url = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.readAsDataURL(file);
        });
        imageUrls.push(url);
      }
    }

    if (importedPdfs.length > 0) {
      setDocs((prev) => [...importedPdfs, ...prev]);
      setActiveTab('files');
      setViewerDocId(importedPdfs[0].id);
      showToast(
        settings.lang === 'bn' ? 'PDF ইমপোর্ট সম্পন্ন!' : 'Imported PDF to Files!',
        importedPdfs[0].title
      );
    }

    if (imageUrls.length > 0) {
      setEditingDocId(null);
      setScanModalImages(imageUrls);
      setScanModalTitle(undefined);
      setScanModalInitialFilter('magic');
      setScanAutoCamera(false);
      setScanOpen(true);
    }
  };

  const loadDocPageImages = async (doc: DocRecord): Promise<string[]> => {
    const hasAll =
      doc.pageThumbnails.length >= doc.pageCount &&
      doc.pageThumbnails.every((thumb) => Boolean(thumb));
    if (hasAll) return doc.pageThumbnails;
    const rendered = await renderPdfPagesToDataUrls(doc.pdfBytes, {
      targetWidth: 1400,
      maxPagesToRender: 35,
    });
    return rendered.pageThumbnails.filter(Boolean);
  };

  const handleFilterPdfDoc = async (doc: DocRecord) => {
    try {
      const images = await loadDocPageImages(doc);
      if (images.length === 0) return;
      setViewerDocId(null);
      setEditingDocId(null);
      setScanModalImages(images);
      setScanModalTitle(`${doc.title.replace(/\.pdf$/i, '')}_filtered`);
      setScanModalInitialFilter('original');
      setScanAutoCamera(false);
      setScanOpen(true);
    } catch {
      showToast(
        settings.lang === 'bn'
          ? 'এই PDF-টি ফিল্টারের জন্য লোড করা যায়নি।'
          : 'Could not open PDF for filtering.'
      );
    }
  };

  const handleAddPageToDoc = async (doc: DocRecord) => {
    try {
      const images = await loadDocPageImages(doc);
      setViewerDocId(null);
      setEditingDocId(doc.id);
      setScanModalImages(images.length > 0 ? images : undefined);
      setScanModalTitle(doc.title.replace(/\.pdf$/i, ''));
      setScanModalInitialFilter('original');
      setScanAutoCamera(true);
      setScanOpen(true);
    } catch {
      showToast(
        settings.lang === 'bn'
          ? 'নতুন পেজ যোগ করতে PDF লোড করা যায়নি।'
          : 'Could not open PDF to add a page.'
      );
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
      className="min-h-screen kagoj-dots transition-colors duration-200"
      style={{
        backgroundColor: tokens.canvas,
        backgroundImage: `radial-gradient(${tokens.dotColor} 1px, transparent 1px)`,
        color: tokens.text,
        fontSize: settings.scale13 ? '19.5px' : '16px',
      }}
    >
      <TopHeader
        tokens={tokens}
        darkMode={settings.darkMode}
        liteMode={settings.liteMode}
        lang={settings.lang}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onToggleLang={() =>
          updateSettings({ lang: settings.lang === 'en' ? 'bn' : 'en' })
        }
        onToggleTheme={() => updateSettings({ darkMode: !settings.darkMode })}
        onOpenScan={openNewCameraScan}
      />

      <main className="mx-auto max-w-6xl px-4 md:px-6 pt-5 pb-40 md:pb-12">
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
            onShareDoc={handleShareDoc}
            onRenameDoc={handleRenameDoc}
            onAddPageToDoc={handleAddPageToDoc}
            onDeleteDoc={handleDeleteDoc}
          />
        )}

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
            onShareDoc={handleShareDoc}
            onOpenScan={openNewCameraScan}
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
          initialTitle={scanModalTitle}
          initialFilter={scanModalInitialFilter}
          autoStartCamera={scanAutoCamera}
          showMultiPageTip={!tipsDismissed.editorMultiPage}
          onDismissMultiPageTip={() =>
            setTipsDismissed((prev) => ({ ...prev, editorMultiPage: true }))
          }
          onClose={() => {
            setScanOpen(false);
            setEditingDocId(null);
          }}
          onSavePdf={({ title, pdfBytes, thumbnails, accentColor }) => {
            const existing = editingDocId ? docs.find((d) => d.id === editingDocId) : undefined;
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
          onClose={() => setPostSaveDoc(null)}
          onShare={(doc) => handleShareDoc(doc)}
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
          onClose={() => setViewerDocId(null)}
          onDownload={triggerDownload}
          onShare={handleShareDoc}
          onFilterDoc={handleFilterPdfDoc}
          onUpdateDoc={(updated) => {
            setDocs((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
            showToast(t.ocrSearchableDone, updated.title);
          }}
          onJumpToTool={(tool, docId) => {
            setViewerDocId(null);
            setToolPreselectedDocId(docId);
            setActiveTool(tool);
            setActiveTab('tools');
          }}
          onScanMore={openNewCameraScan}
        />
      )}

      {/* Signature Kagoj Done / Undo Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-36 md:bottom-6 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-md rounded-[22px] px-4 py-3.5 bg-[#111111] text-white flex items-center justify-between gap-3"
          style={{
            boxShadow: settings.liteMode ? 'none' : `4px 4px 0 ${tokens.lime}`,
            border: '2px solid #111111',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
              style={{ backgroundColor: tokens.lime, color: '#111111' }}
            >
              <Check size={18} strokeWidth={3} />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-bold truncate">{toast.message}</div>
              {toast.subtext && (
                <div className="text-xs text-neutral-300 truncate">{toast.subtext}</div>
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
              className="h-9 px-3.5 rounded-full text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
              style={{ backgroundColor: tokens.pink, color: '#111111' }}
            >
              <RotateCcw size={13} /> <span>{t.undo}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
