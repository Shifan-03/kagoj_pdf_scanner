import React, { useEffect, useRef, useState } from 'react';
import type { CropRect, DocumentQuad, Point2D } from '../types/kagoj';
import {
  displayQuadToSourceQuad,
  normalizeQuad,
  quadToBoundingCrop,
  rectToQuad,
  sourceQuadToDisplayQuad,
} from '../utils/imageFilters';

type QuadHandle = 'c0' | 'c1' | 'c2' | 'c3' | 'e0' | 'e1' | 'e2' | 'e3' | 'move';

interface ManualCropOverlayProps {
  imageSrc: string;
  alt: string;
  rotation: number;
  sourceCrop: CropRect;
  sourceQuad?: DocumentQuad;
  onCommitCrop: (nextSourceCrop: CropRect, nextSourceQuad?: DocumentQuad) => void;
}

function clamp01(n: number): number {
  return n < 0 ? 0 : n > 1 ? 1 : n;
}

function lerpPoint(a: Point2D, b: Point2D, t: number): Point2D {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function adjustQuadByHandle(
  start: DocumentQuad,
  handle: QuadHandle,
  dx: number,
  dy: number
): DocumentQuad {
  const next: DocumentQuad = [
    { ...start[0] },
    { ...start[1] },
    { ...start[2] },
    { ...start[3] },
  ];

  if (handle === 'move') {
    const xs = next.map((p) => p.x);
    const ys = next.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const clampedDx = Math.max(-minX, Math.min(1 - maxX, dx));
    const clampedDy = Math.max(-minY, Math.min(1 - maxY, dy));
    for (let i = 0; i < 4; i++) {
      next[i].x += clampedDx;
      next[i].y += clampedDy;
    }
    return normalizeQuad(next);
  }

  if (handle === 'c0' || handle === 'c1' || handle === 'c2' || handle === 'c3') {
    const idx = Number(handle.slice(1)) as 0 | 1 | 2 | 3;
    next[idx].x = clamp01(next[idx].x + dx);
    next[idx].y = clamp01(next[idx].y + dy);

    // Keep corners well-ordered without crossing opposite sides
    const minGap = 0.08;
    if (idx === 0) {
      next[0].x = clamp01(Math.min(next[0].x, next[1].x - minGap, next[2].x - minGap));
      next[0].y = clamp01(Math.min(next[0].y, next[3].y - minGap, next[2].y - minGap));
    } else if (idx === 1) {
      next[1].x = clamp01(Math.max(next[1].x, next[0].x + minGap, next[3].x + minGap));
      next[1].y = clamp01(Math.min(next[1].y, next[2].y - minGap, next[3].y - minGap));
    } else if (idx === 2) {
      next[2].x = clamp01(Math.max(next[2].x, next[3].x + minGap, next[0].x + minGap));
      next[2].y = clamp01(Math.max(next[2].y, next[1].y + minGap, next[0].y + minGap));
    } else if (idx === 3) {
      next[3].x = clamp01(Math.min(next[3].x, next[2].x - minGap, next[1].x - minGap));
      next[3].y = clamp01(Math.max(next[3].y, next[0].y + minGap, next[1].y + minGap));
    }
    return normalizeQuad(next);
  }

  // Edge midpoint drags translate both adjacent vertices while clamping within bounds
  const edgePairs: Record<'e0' | 'e1' | 'e2' | 'e3', [number, number]> = {
    e0: [0, 1], // top
    e1: [1, 2], // right
    e2: [2, 3], // bottom
    e3: [3, 0], // left
  };
  const [a, b] = edgePairs[handle as 'e0' | 'e1' | 'e2' | 'e3'];
  if (handle === 'e0' || handle === 'e2') {
    const minGap = 0.08;
    const minY =
      handle === 'e0' ? 0 : Math.max(next[0].y, next[1].y) + minGap;
    const maxY =
      handle === 'e0' ? Math.min(next[3].y, next[2].y) - minGap : 1;
    const dyA = Math.max(minY - next[a].y, Math.min(maxY - next[a].y, dy));
    const dyB = Math.max(minY - next[b].y, Math.min(maxY - next[b].y, dy));
    const appliedDy = Math.abs(dyA) < Math.abs(dyB) ? dyA : dyB;
    next[a].y = clamp01(next[a].y + appliedDy);
    next[b].y = clamp01(next[b].y + appliedDy);
  } else {
    const minGap = 0.08;
    const minX =
      handle === 'e3' ? 0 : Math.max(next[0].x, next[3].x) + minGap;
    const maxX =
      handle === 'e3' ? Math.min(next[1].x, next[2].x) - minGap : 1;
    const dxA = Math.max(minX - next[a].x, Math.min(maxX - next[a].x, dx));
    const dxB = Math.max(minX - next[b].x, Math.min(maxX - next[b].x, dx));
    const appliedDx = Math.abs(dxA) < Math.abs(dxB) ? dxA : dxB;
    next[a].x = clamp01(next[a].x + appliedDx);
    next[b].x = clamp01(next[b].x + appliedDx);
  }
  return normalizeQuad(next);
}

export const ManualCropOverlay: React.FC<ManualCropOverlayProps> = ({
  imageSrc,
  alt,
  rotation,
  sourceCrop,
  sourceQuad,
  onCommitCrop,
}) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({ w: 595, h: 842 });
  const [boxSize, setBoxSize] = useState<{ w: number; h: number } | null>(null);
  const [draftDisplay, setDraftDisplay] = useState<DocumentQuad>(() =>
    sourceQuadToDisplayQuad(sourceQuad ?? rectToQuad(sourceCrop), rotation)
  );
  const [draggingHandle, setDraggingHandle] = useState<QuadHandle | null>(null);

  const dragStateRef = useRef<{
    handle: QuadHandle;
    startClientX: number;
    startClientY: number;
    startQuad: DocumentQuad;
    boxW: number;
    boxH: number;
  } | null>(null);

  useEffect(() => {
    if (!dragStateRef.current) {
      setDraftDisplay(
        sourceQuadToDisplayQuad(sourceQuad ?? rectToQuad(sourceCrop), rotation)
      );
    }
  }, [sourceQuad, sourceCrop, rotation]);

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

  const startDrag = (e: React.PointerEvent<HTMLElement>, handle: QuadHandle) => {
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
      startQuad: draftDisplay,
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
    setDraftDisplay(adjustQuadByHandle(drag.startQuad, drag.handle, dx, dy));
  };

  const endDrag = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragStateRef.current;
    if (!drag) return;
    const dx = (e.clientX - drag.startClientX) / drag.boxW;
    const dy = (e.clientY - drag.startClientY) / drag.boxH;
    const finalDisplay = adjustQuadByHandle(drag.startQuad, drag.handle, dx, dy);
    dragStateRef.current = null;
    setDraggingHandle(null);
    setDraftDisplay(finalDisplay);
    const nextSourceQuad = displayQuadToSourceQuad(finalDisplay, rotation);
    const nextSourceCrop = quadToBoundingCrop(nextSourceQuad);
    onCommitCrop(nextSourceCrop, nextSourceQuad);
  };

  const [tl, tr, br, bl] = draftDisplay;
  const polyPoints = `${tl.x * 100},${tl.y * 100} ${tr.x * 100},${tr.y * 100} ${br.x * 100},${br.y * 100} ${bl.x * 100},${bl.y * 100}`;
  const maskPath = `M0,0 H100 V100 H0 Z M${tl.x * 100},${tl.y * 100} L${tr.x * 100},${tr.y * 100} L${br.x * 100},${br.y * 100} L${bl.x * 100},${bl.y * 100} Z`;

  // Perspective grid lines (1/3 and 2/3)
  const top1 = lerpPoint(tl, tr, 1 / 3);
  const bot1 = lerpPoint(bl, br, 1 / 3);
  const top2 = lerpPoint(tl, tr, 2 / 3);
  const bot2 = lerpPoint(bl, br, 2 / 3);
  const left1 = lerpPoint(tl, bl, 1 / 3);
  const right1 = lerpPoint(tr, br, 1 / 3);
  const left2 = lerpPoint(tl, bl, 2 / 3);
  const right2 = lerpPoint(tr, br, 2 / 3);

  const cornerHandles: Array<{
    id: QuadHandle;
    testId: string;
    label: string;
    pt: Point2D;
    cursor: string;
  }> = [
    { id: 'c0', testId: 'nw', label: 'Top-left corner handle', pt: tl, cursor: 'nwse-resize' },
    { id: 'c1', testId: 'ne', label: 'Top-right corner handle', pt: tr, cursor: 'nesw-resize' },
    { id: 'c2', testId: 'se', label: 'Bottom-right corner handle', pt: br, cursor: 'nwse-resize' },
    { id: 'c3', testId: 'sw', label: 'Bottom-left corner handle', pt: bl, cursor: 'nesw-resize' },
  ];

  const edgeHandles: Array<{
    id: QuadHandle;
    label: string;
    pt: Point2D;
    barClass: string;
    cursor: string;
  }> = [
    {
      id: 'e0',
      label: 'Top edge handle',
      pt: lerpPoint(tl, tr, 0.5),
      barClass: 'w-7 h-1.5',
      cursor: 'ns-resize',
    },
    {
      id: 'e1',
      label: 'Right edge handle',
      pt: lerpPoint(tr, br, 0.5),
      barClass: 'w-1.5 h-7',
      cursor: 'ew-resize',
    },
    {
      id: 'e2',
      label: 'Bottom edge handle',
      pt: lerpPoint(bl, br, 0.5),
      barClass: 'w-7 h-1.5',
      cursor: 'ns-resize',
    },
    {
      id: 'e3',
      label: 'Left edge handle',
      pt: lerpPoint(tl, bl, 0.5),
      barClass: 'w-1.5 h-7',
      cursor: 'ew-resize',
    },
  ];

  const activeRect = quadToBoundingCrop(draftDisplay);

  return (
    <div
      ref={stageRef}
      data-testid="manual-crop-stage"
      className="w-full h-full min-h-[140px] md:min-h-[320px] flex items-center justify-center relative overflow-hidden"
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

        {/* SVG Perspective Polygon Overlay & Outer Mask */}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 w-full h-full rounded-lg overflow-hidden"
        >
          <path d={maskPath} fill="rgba(0,0,0,0.56)" fillRule="evenodd" />
          <polygon
            points={polyPoints}
            fill="transparent"
            stroke="#10B981"
            strokeWidth="0.85"
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1={top1.x * 100}
            y1={top1.y * 100}
            x2={bot1.x * 100}
            y2={bot1.y * 100}
            stroke="rgba(255,255,255,0.4)"
            strokeWidth="0.5"
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1={top2.x * 100}
            y1={top2.y * 100}
            x2={bot2.x * 100}
            y2={bot2.y * 100}
            stroke="rgba(255,255,255,0.4)"
            strokeWidth="0.5"
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1={left1.x * 100}
            y1={left1.y * 100}
            x2={right1.x * 100}
            y2={right1.y * 100}
            stroke="rgba(255,255,255,0.4)"
            strokeWidth="0.5"
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1={left2.x * 100}
            y1={left2.y * 100}
            x2={right2.x * 100}
            y2={right2.y * 100}
            stroke="rgba(255,255,255,0.4)"
            strokeWidth="0.5"
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        {/* Interior Drag Hitbox */}
        <div
          role="region"
          aria-label="Move crop quad"
          onPointerDown={(e) => startDrag(e, 'move')}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          className="absolute cursor-move touch-none"
          style={{
            left: `${activeRect.x * 100}%`,
            top: `${activeRect.y * 100}%`,
            width: `${activeRect.w * 100}%`,
            height: `${activeRect.h * 100}%`,
          }}
        >
          {draggingHandle && (
            <span className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 px-2 py-0.5 rounded-full bg-black/80 text-emerald-400 text-[10px] font-medium tabular-nums whitespace-nowrap">
              {Math.round(activeRect.w * 100)}% × {Math.round(activeRect.h * 100)}%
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
            className="absolute -translate-x-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center touch-none focus:outline-none"
            style={{ left: `${eh.pt.x * 100}%`, top: `${eh.pt.y * 100}%`, cursor: eh.cursor }}
          >
            <span className={`${eh.barClass} rounded-full bg-emerald-500 border border-white shadow`} />
          </button>
        ))}

        {/* 4 Freeform Perspective Corner Handles (44px touch targets) */}
        {cornerHandles.map((ch) => (
          <button
            key={ch.id}
            type="button"
            aria-label={ch.label}
            data-crop-handle={ch.testId}
            onPointerDown={(e) => startDrag(e, ch.id)}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            className="absolute -translate-x-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center touch-none focus:outline-none"
            style={{ left: `${ch.pt.x * 100}%`, top: `${ch.pt.y * 100}%`, cursor: ch.cursor }}
          >
            <span
              className={`w-4 h-4 rounded-full border-2 shadow-md transition-transform ${
                draggingHandle === ch.id
                  ? 'scale-125 bg-white border-emerald-500'
                  : 'bg-emerald-500 border-white'
              }`}
            />
          </button>
        ))}
      </div>
    </div>
  );
};
