import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Crop,
  MoveHorizontal,
  RotateCcw,
  Sparkles,
  SplitSquareHorizontal,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { CropRect, DocumentQuad, Lang, ScannedPage } from '../../types/kagoj';
import { renderFilteredRgbaToCanvas, type RawPreviewProxy } from '../../utils/imageFilters';
import { COPY, type ThemeTokens } from '../../utils/themeTokens';
import { ManualCropOverlay } from '../ManualCropOverlay';

interface EditorCanvasProps {
  tokens: ThemeTokens;
  lang: Lang;
  activePage: ScannedPage | null;
  activeRawProxy: RawPreviewProxy | null;
  activeIdx: number;
  pageCount: number;
  cropModeActive: boolean;
  uncroppedPreviewUrl: string | null;
  showCompareOriginal: boolean;
  autoEnhancedBanner?: boolean;
  onSetShowCompareOriginal: React.Dispatch<React.SetStateAction<boolean>>;
  onCommitCrop: (nextCrop: CropRect, nextQuad?: DocumentQuad) => void;
  onSelectPage: (idx: number) => void;
  onDeletePage: (idx: number) => void;
}

export const EditorCanvas: React.FC<EditorCanvasProps> = ({
  tokens,
  lang,
  activePage,
  activeRawProxy,
  activeIdx,
  pageCount,
  cropModeActive,
  uncroppedPreviewUrl,
  showCompareOriginal,
  autoEnhancedBanner = false,
  onSetShowCompareOriginal,
  onCommitCrop,
  onSelectPage,
  onDeletePage,
}) => {
  const t = COPY[lang];
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [splitPos, setSplitPos] = useState(50);

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const splitStageRef = useRef<HTMLDivElement>(null);
  const draggingSplitRef = useRef(false);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [activePage?.id, cropModeActive]);

  // Synchronous <16ms 60 FPS canvas update directly from cached 900px RawPreviewProxy
  useEffect(() => {
    if (cropModeActive || !activePage || !activeRawProxy || !previewCanvasRef.current) return;
    const canvas = previewCanvasRef.current;
    const raf = window.requestAnimationFrame(() => {
      renderFilteredRgbaToCanvas(canvas, activeRawProxy, {
        mode: activePage.filter,
        intensity: activePage.intensity ?? 100,
        brightness: activePage.brightness,
        contrast: activePage.contrast,
        sharpness: activePage.sharpness ?? 0,
      });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [
    cropModeActive,
    activeRawProxy,
    activePage?.id,
    activePage?.filter,
    activePage?.intensity,
    activePage?.brightness,
    activePage?.contrast,
    activePage?.sharpness,
  ]);

  const clampZoom = (next: number) => Math.max(1, Math.min(3, Number(next.toFixed(2))));

  const handleZoomChange = (delta: number) => {
    setZoom((prev) => {
      const next = clampZoom(prev + delta);
      if (next === 1) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  const handleResetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const updateSplitFromClientX = (clientX: number) => {
    const stage = splitStageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplitPos(Math.max(4, Math.min(96, Math.round(pct * 10) / 10)));
  };

  const handleSplitPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    draggingSplitRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateSplitFromClientX(e.clientX);
  };

  const handleSplitPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingSplitRef.current) return;
    e.stopPropagation();
    updateSplitFromClientX(e.clientX);
  };

  const handleSplitPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingSplitRef.current) return;
    e.stopPropagation();
    draggingSplitRef.current = false;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (zoom <= 1 || cropModeActive || draggingSplitRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: pan.x,
      originY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const maxOffset = (zoom - 1) * 160;
    const nx = Math.max(-maxOffset, Math.min(maxOffset, drag.originX + (e.clientX - drag.startX)));
    const ny = Math.max(-maxOffset, Math.min(maxOffset, drag.originY + (e.clientY - drag.startY)));
    setPan({ x: nx, y: ny });
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (cropModeActive) return;
    if (!e.ctrlKey && !e.metaKey && zoom === 1) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.25 : -0.25;
    handleZoomChange(delta);
  };

  const proxyReady = Boolean(activeRawProxy);
  const rawCompareSrc = activeRawProxy?.dataUrl || activePage?.originalDataUrl || '';

  return (
    <div
      className="kagoj-bx relative rounded-xl p-2.5 sm:p-3 flex items-center justify-center flex-1 min-h-[190px] overflow-hidden md:flex-none md:h-[380px]"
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
            sourceQuad={activePage.quad}
            onCommitCrop={onCommitCrop}
          />
        ) : (
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            onDoubleClick={() => {
              if (!showCompareOriginal) {
                if (zoom > 1) handleResetView();
                else handleZoomChange(0.75);
              }
            }}
            className={`w-full h-full flex items-center justify-center overflow-hidden touch-none select-none ${
              zoom > 1 && !showCompareOriginal
                ? 'cursor-grab active:cursor-grabbing'
                : 'cursor-default'
            }`}
          >
            <div
              ref={splitStageRef}
              className="relative inline-flex items-center justify-center max-h-full max-w-full rounded-lg overflow-hidden border"
              style={{
                borderColor: tokens.inkBorder,
                transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
                transition: dragRef.current ? 'none' : 'transform 150ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              {proxyReady ? (
                <canvas
                  ref={previewCanvasRef}
                  aria-label={activePage.label}
                  className="max-h-[290px] md:max-h-[350px] max-w-full w-auto h-auto object-contain block pointer-events-none bg-white"
                />
              ) : (
                <img
                  src={activePage.processedDataUrl}
                  alt={activePage.label}
                  draggable={false}
                  className="max-h-[290px] md:max-h-[350px] max-w-full w-auto object-contain block pointer-events-none bg-white"
                />
              )}

              {/* Before layer + interactive draggable Split-Screen Divider */}
              {showCompareOriginal && (
                <>
                  <img
                    src={rawCompareSrc}
                    alt={`${activePage.label} original`}
                    draggable={false}
                    className="absolute inset-0 w-full h-full object-contain pointer-events-none select-none"
                    style={{
                      clipPath: `inset(0 ${100 - splitPos}% 0 0)`,
                    }}
                  />

                  <span
                    className="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-medium pointer-events-none backdrop-blur-md"
                    style={{ backgroundColor: 'rgba(10, 12, 16, 0.78)', color: '#FFFFFF' }}
                  >
                    {t.splitBefore}
                  </span>
                  <span
                    className="absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-semibold pointer-events-none"
                    style={{ backgroundColor: tokens.accent, color: tokens.accentText }}
                  >
                    {t.splitAfter}
                  </span>

                  <div
                    role="slider"
                    aria-label="Before and after comparison divider"
                    aria-valuemin={4}
                    aria-valuemax={96}
                    aria-valuenow={Math.round(splitPos)}
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowLeft') setSplitPos((p) => Math.max(4, p - 4));
                      if (e.key === 'ArrowRight') setSplitPos((p) => Math.min(96, p + 4));
                    }}
                    onPointerDown={handleSplitPointerDown}
                    onPointerMove={handleSplitPointerMove}
                    onPointerUp={handleSplitPointerUp}
                    onPointerCancel={handleSplitPointerUp}
                    className="absolute inset-y-0 z-20 -translate-x-1/2 w-8 flex items-center justify-center cursor-ew-resize touch-none"
                    style={{ left: `${splitPos}%` }}
                  >
                    <div
                      className="w-[2px] h-full shadow-sm"
                      style={{ backgroundColor: '#FFFFFF', boxShadow: '0 0 0 1px rgba(0,0,0,0.3)' }}
                    />
                    <div
                      className="kagoj-bx absolute w-7 h-7 rounded-full flex items-center justify-center shadow-md"
                      style={{
                        backgroundColor: tokens.accent,
                        color: tokens.accentText,
                        borderColor: '#FFFFFF',
                      }}
                    >
                      <MoveHorizontal size={14} strokeWidth={1.75} />
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        ))}

      {/* Top-Left: Auto-crop / Magic Pro confirmation */}
      {activePage && !cropModeActive && (
        <div className="absolute top-2.5 left-2.5 flex flex-wrap items-center gap-1.5 pointer-events-none">
          <div
            className="kagoj-bx px-2.5 py-1 rounded-full text-[11px] font-medium inline-flex items-center gap-1 backdrop-blur-md"
            style={{
              backgroundColor: tokens.dockGlassBg,
              color: tokens.text,
              borderColor: tokens.inkBorder,
            }}
          >
            <Crop
              size={11}
              strokeWidth={1.75}
              style={{ color: activePage.autoCropped ? tokens.accent : tokens.muted }}
            />
            <span>
              {activePage.autoCropped
                ? lang === 'bn'
                  ? `অটো-ক্রপ · ${activePage.paperSizeLabel ?? 'A4'}`
                  : `Auto-Crop · ${activePage.paperSizeLabel ?? 'A4'}`
                : activePage.paperSizeLabel ?? 'A4 Fit'}
            </span>
          </div>

          {autoEnhancedBanner && (
            <div
              className="kagoj-bx px-2.5 py-1 rounded-full text-[11px] font-medium inline-flex items-center gap-1 backdrop-blur-md"
              style={{
                backgroundColor: tokens.accentSoft,
                color: tokens.accent,
                borderColor: tokens.accentBorder,
              }}
            >
              <Sparkles size={11} strokeWidth={1.75} />
              <span>{t.filterMagicPro}</span>
            </div>
          )}
        </div>
      )}

      {/* Top-Right: Labeled Page Switcher + Delete Page Button */}
      {activePage && !cropModeActive && (
        <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
          {pageCount > 1 && (
            <div
              className="kagoj-bx h-8 px-1.5 rounded-full inline-flex items-center gap-1 md:hidden backdrop-blur-md"
              style={{
                backgroundColor: tokens.dockGlassBg,
                color: tokens.text,
                borderColor: tokens.inkBorder,
              }}
            >
              <button
                type="button"
                onClick={() => onSelectPage(Math.max(0, activeIdx - 1))}
                disabled={activeIdx === 0}
                className="h-6 px-1 rounded-full inline-flex items-center gap-0.5 text-[10px] font-medium disabled:opacity-30 cursor-pointer"
              >
                <ChevronLeft size={12} strokeWidth={1.75} />
                <span>{lang === 'bn' ? 'আগে' : 'Prev'}</span>
              </button>
              <span className="text-[11px] font-medium tabular-nums px-1">
                {activeIdx + 1}/{pageCount}
              </span>
              <button
                type="button"
                onClick={() => onSelectPage(Math.min(pageCount - 1, activeIdx + 1))}
                disabled={activeIdx === pageCount - 1}
                className="h-6 px-1 rounded-full inline-flex items-center gap-0.5 text-[10px] font-medium disabled:opacity-30 cursor-pointer"
              >
                <span>{lang === 'bn' ? 'পরে' : 'Next'}</span>
                <ChevronRight size={12} strokeWidth={1.75} />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => onDeletePage(activeIdx)}
            className="kagoj-bx kagoj-bx-press h-8 px-2.5 rounded-full inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer backdrop-blur-md"
            style={{
              backgroundColor: tokens.dangerSoft,
              color: tokens.danger,
              borderColor: tokens.inkBorder,
            }}
          >
            <Trash2 size={12} strokeWidth={1.75} />
            <span>{t.actionDelete}</span>
          </button>
        </div>
      )}

      {/* Bottom-Left: Zoom & Reset Controls */}
      {activePage && !cropModeActive && (
        <div
          className="kagoj-bx absolute bottom-2.5 left-2.5 h-8 px-2 rounded-full inline-flex items-center gap-1 backdrop-blur-md"
          style={{
            backgroundColor: tokens.dockGlassBg,
            color: tokens.text,
            borderColor: tokens.inkBorder,
          }}
        >
          <button
            type="button"
            onClick={() => handleZoomChange(-0.25)}
            disabled={zoom <= 1}
            aria-label="Zoom out"
            className="h-6 px-1 rounded-full inline-flex items-center gap-0.5 text-[10px] font-medium disabled:opacity-30 cursor-pointer"
          >
            <ZoomOut size={12} strokeWidth={1.75} />
            <span>{lang === 'bn' ? 'কম' : 'Out'}</span>
          </button>
          <span className="text-[10px] sm:text-[11px] font-medium tabular-nums px-0.5">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => handleZoomChange(0.25)}
            disabled={zoom >= 3}
            aria-label="Zoom in"
            className="h-6 px-1 rounded-full inline-flex items-center gap-0.5 text-[10px] font-medium disabled:opacity-30 cursor-pointer"
          >
            <ZoomIn size={12} strokeWidth={1.75} />
            <span>{lang === 'bn' ? 'জুম' : 'In'}</span>
          </button>
          {zoom > 1 && (
            <button
              type="button"
              onClick={handleResetView}
              className="h-6 px-1.5 rounded-full inline-flex items-center gap-0.5 text-[10px] font-medium cursor-pointer"
            >
              <RotateCcw size={11} strokeWidth={1.75} />
              <span>{lang === 'bn' ? 'রিসেট' : 'Reset'}</span>
            </button>
          )}
        </div>
      )}

      {/* Bottom-Right: Split-Screen Before/After Compare */}
      {activePage && !cropModeActive && (
        <button
          type="button"
          aria-pressed={showCompareOriginal}
          onClick={() => onSetShowCompareOriginal((v) => !v)}
          className="kagoj-bx kagoj-bx-press absolute bottom-2.5 right-2.5 h-8 px-3 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer backdrop-blur-md"
          style={{
            backgroundColor: showCompareOriginal ? tokens.accent : tokens.dockGlassBg,
            color: showCompareOriginal ? tokens.accentText : tokens.text,
            borderColor: showCompareOriginal ? tokens.accent : tokens.inkBorder,
          }}
        >
          <SplitSquareHorizontal size={13} strokeWidth={1.75} />
          <span>{showCompareOriginal ? `${t.splitBefore} / ${t.splitAfter}` : t.actionCompare}</span>
        </button>
      )}
    </div>
  );
};
