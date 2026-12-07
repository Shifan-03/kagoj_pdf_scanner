import React, { useEffect, useRef, useState } from 'react';
import type { CropRect } from '../types/kagoj';
import {
  adjustCropRectByHandle,
  displayCropToSourceCrop,
  sourceCropToDisplayCrop,
  type CropHandle,
} from '../utils/imageFilters';

interface ManualCropOverlayProps {
  imageSrc: string;
  alt: string;
  rotation: number;
  sourceCrop: CropRect;
  onCommitCrop: (nextSourceCrop: CropRect) => void;
}

export const ManualCropOverlay: React.FC<ManualCropOverlayProps> = ({
  imageSrc,
  alt,
  rotation,
  sourceCrop,
  onCommitCrop,
}) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({ w: 595, h: 842 });
  const [boxSize, setBoxSize] = useState<{ w: number; h: number } | null>(null);
  const [draftDisplay, setDraftDisplay] = useState<CropRect>(() =>
    sourceCropToDisplayCrop(sourceCrop, rotation)
  );
  const [draggingHandle, setDraggingHandle] = useState<CropHandle | null>(null);

  const dragStateRef = useRef<{
    handle: CropHandle;
    startClientX: number;
    startClientY: number;
    startRect: CropRect;
    boxW: number;
    boxH: number;
  } | null>(null);

  // Sync display rectangle when page/crop/rotation changes externally while not dragging
  useEffect(() => {
    if (!dragStateRef.current) {
      setDraftDisplay(sourceCropToDisplayCrop(sourceCrop, rotation));
    }
  }, [sourceCrop, rotation]);

  // Measure available stage container so the crop box matches exact rendered image bounds
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const recompute = () => {
      const rect = stage.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const scale = Math.min(rect.width / naturalSize.w, rect.height / naturalSize.h);
      setBoxSize({
        w: Math.max(80, Math.floor(naturalSize.w * scale)),
        h: Math.max(80, Math.floor(naturalSize.h * scale)),
      });
    };

    recompute();
    const ro = new ResizeObserver(recompute);
    ro.observe(stage);
    return () => ro.disconnect();
  }, [naturalSize]);

  const startDrag = (e: React.PointerEvent<HTMLElement>, handle: CropHandle) => {
    e.preventDefault();
    e.stopPropagation();
    const box = boxRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      handle,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startRect: draftDisplay,
      boxW: rect.width,
      boxH: rect.height,
    };
    setDraggingHandle(handle);
  };

  const moveDrag = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragStateRef.current;
    if (!drag) return;
    e.preventDefault();
    const dx = (e.clientX - drag.startClientX) / drag.boxW;
    const dy = (e.clientY - drag.startClientY) / drag.boxH;
    const next = adjustCropRectByHandle(drag.startRect, drag.handle, dx, dy);
    setDraftDisplay(next);
  };

  const endDrag = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragStateRef.current;
    if (!drag) return;
    const dx = (e.clientX - drag.startClientX) / drag.boxW;
    const dy = (e.clientY - drag.startClientY) / drag.boxH;
    const finalDisplay = adjustCropRectByHandle(drag.startRect, drag.handle, dx, dy);
    dragStateRef.current = null;
    setDraggingHandle(null);
    setDraftDisplay(finalDisplay);
    onCommitCrop(displayCropToSourceCrop(finalDisplay, rotation));
  };

  const leftPct = draftDisplay.x * 100;
  const topPct = draftDisplay.y * 100;
  const widthPct = draftDisplay.w * 100;
  const heightPct = draftDisplay.h * 100;
  const rightPct = 100 - (leftPct + widthPct);
  const bottomPct = 100 - (topPct + heightPct);

  const cornerHandles: Array<{
    id: CropHandle;
    label: string;
    style: React.CSSProperties;
    cursor: string;
  }> = [
    {
      id: 'nw',
      label: 'Resize top-left crop corner',
      style: { left: `${leftPct}%`, top: `${topPct}%` },
      cursor: 'nwse-resize',
    },
    {
      id: 'ne',
      label: 'Resize top-right crop corner',
      style: { left: `${leftPct + widthPct}%`, top: `${topPct}%` },
      cursor: 'nesw-resize',
    },
    {
      id: 'sw',
      label: 'Resize bottom-left crop corner',
      style: { left: `${leftPct}%`, top: `${topPct + heightPct}%` },
      cursor: 'nesw-resize',
    },
    {
      id: 'se',
      label: 'Resize bottom-right crop corner',
      style: { left: `${leftPct + widthPct}%`, top: `${topPct + heightPct}%` },
      cursor: 'nwse-resize',
    },
  ];

  const edgeHandles: Array<{
    id: CropHandle;
    label: string;
    style: React.CSSProperties;
    barClass: string;
    cursor: string;
  }> = [
    {
      id: 'n',
      label: 'Resize top crop edge',
      style: { left: `${leftPct + widthPct / 2}%`, top: `${topPct}%` },
      barClass: 'w-7 h-1.5',
      cursor: 'ns-resize',
    },
    {
      id: 's',
      label: 'Resize bottom crop edge',
      style: { left: `${leftPct + widthPct / 2}%`, top: `${topPct + heightPct}%` },
      barClass: 'w-7 h-1.5',
      cursor: 'ns-resize',
    },
    {
      id: 'w',
      label: 'Resize left crop edge',
      style: { left: `${leftPct}%`, top: `${topPct + heightPct / 2}%` },
      barClass: 'w-1.5 h-7',
      cursor: 'ew-resize',
    },
    {
      id: 'e',
      label: 'Resize right crop edge',
      style: { left: `${leftPct + widthPct}%`, top: `${topPct + heightPct / 2}%` },
      barClass: 'w-1.5 h-7',
      cursor: 'ew-resize',
    },
  ];

  return (
    <div
      ref={stageRef}
      data-testid="manual-crop-stage"
      className="w-full h-full min-h-[110px] md:min-h-[310px] flex items-center justify-center relative overflow-hidden"
    >
      <div
        ref={boxRef}
        data-testid="manual-crop-bounds"
        className="relative shrink-0 select-none touch-none rounded-lg overflow-visible"
        style={
          boxSize
            ? { width: `${boxSize.w}px`, height: `${boxSize.h}px` }
            : { maxWidth: '100%', maxHeight: '100%' }
        }
      >
        <img
          ref={imgRef}
          src={imageSrc}
          alt={alt}
          onLoad={(e) => {
            const img = e.currentTarget;
            if (img.naturalWidth > 0 && img.naturalHeight > 0) {
              setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
            }
          }}
          className="w-full h-full block rounded-lg pointer-events-none select-none border border-black/15"
        />

        {/* Darkened outer crop masks */}
        <div
          className="pointer-events-none absolute left-0 right-0 top-0 bg-black/55 rounded-t-lg"
          style={{ height: `${topPct}%` }}
        />
        <div
          className="pointer-events-none absolute left-0 right-0 bottom-0 bg-black/55 rounded-b-lg"
          style={{ height: `${bottomPct}%` }}
        />
        <div
          className="pointer-events-none absolute left-0 bg-black/55"
          style={{ top: `${topPct}%`, height: `${heightPct}%`, width: `${leftPct}%` }}
        />
        <div
          className="pointer-events-none absolute right-0 bg-black/55"
          style={{ top: `${topPct}%`, height: `${heightPct}%`, width: `${rightPct}%` }}
        />

        {/* Active selection rectangle (draggable interior to reposition) */}
        <div
          role="region"
          aria-label="Move crop area"
          onPointerDown={(e) => startDrag(e, 'move')}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          className="absolute border-2 border-[#C6FF3D] cursor-move touch-none"
          style={{
            left: `${leftPct}%`,
            top: `${topPct}%`,
            width: `${widthPct}%`,
            height: `${heightPct}%`,
            boxShadow: '0 0 0 1px rgba(17,17,17,0.85)',
          }}
        >
          {/* Rule-of-thirds guides */}
          <div className="pointer-events-none absolute inset-x-0 top-1/3 border-t border-white/45" />
          <div className="pointer-events-none absolute inset-x-0 top-2/3 border-t border-white/45" />
          <div className="pointer-events-none absolute inset-y-0 left-1/3 border-l border-white/45" />
          <div className="pointer-events-none absolute inset-y-0 left-2/3 border-l border-white/45" />

          {draggingHandle && (
            <span className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 px-2 py-0.5 rounded-full bg-black/80 text-[#C6FF3D] text-[10px] font-bold tabular-nums whitespace-nowrap">
              {Math.round(widthPct)}% × {Math.round(heightPct)}%
            </span>
          )}
        </div>

        {/* 4 Edge Drag Bars */}
        {edgeHandles.map((eh) => (
          <button
            key={eh.id}
            type="button"
            aria-label={eh.label}
            onPointerDown={(e) => startDrag(e, eh.id)}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            className="absolute -translate-x-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center touch-none focus:outline-none"
            style={{ ...eh.style, cursor: eh.cursor }}
          >
            <span
              className={`${eh.barClass} rounded-full bg-[#C6FF3D] border border-[#111111] shadow`}
            />
          </button>
        ))}

        {/* 4 Corner Drag Circles (44px touch target) */}
        {cornerHandles.map((ch) => (
          <button
            key={ch.id}
            type="button"
            aria-label={ch.label}
            data-crop-handle={ch.id}
            onPointerDown={(e) => startDrag(e, ch.id)}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            className="absolute -translate-x-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center touch-none focus:outline-none"
            style={{ ...ch.style, cursor: ch.cursor }}
          >
            <span className="w-4 h-4 rounded-full bg-[#C6FF3D] border-2 border-[#111111] shadow-md" />
          </button>
        ))}
      </div>
    </div>
  );
};
