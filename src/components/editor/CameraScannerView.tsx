import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Flashlight,
  Grid3X3,
  ImagePlus,
  Layers,
  RefreshCw,
  Timer,
} from 'lucide-react';
import type { DocumentQuad, Lang, ScannedPage } from '../../types/kagoj';
import {
  detectDocumentQuadFromFrame,
  quadMaxCornerDisplacement,
} from '../../utils/imageFilters';
import { COPY, type ThemeTokens } from '../../utils/themeTokens';

interface CameraScannerViewProps {
  tokens: ThemeTokens;
  lang: Lang;
  pages: ScannedPage[];
  onCaptureDataUrl: (dataUrl: string) => Promise<void>;
  onCaptureSample: () => Promise<void>;
  onOpenPhoneCamera: () => void;
  onOpenGallery: () => void;
  onFinishToEditor: () => void;
  onCancel: () => void;
}

const AUTO_SHUTTER_STABILITY_MS = 1200;
const AUTO_SHUTTER_COOLDOWN_MS = 1800;
const QUAD_STEADY_THRESHOLD = 0.035;

function projectQuadToCoverBox(
  quad: DocumentQuad,
  videoW: number,
  videoH: number,
  boxW: number,
  boxH: number
): DocumentQuad {
  if (videoW <= 0 || videoH <= 0 || boxW <= 0 || boxH <= 0) return quad;
  const scale = Math.max(boxW / videoW, boxH / videoH);
  const renderedW = videoW * scale;
  const renderedH = videoH * scale;
  const offsetX = (boxW - renderedW) / 2;
  const offsetY = (boxH - renderedH) / 2;

  return quad.map((pt) => ({
    x: (pt.x * renderedW + offsetX) / boxW,
    y: (pt.y * renderedH + offsetY) / boxH,
  })) as DocumentQuad;
}

export const CameraScannerView: React.FC<CameraScannerViewProps> = ({
  tokens,
  lang,
  pages,
  onCaptureDataUrl,
  onCaptureSample,
  onOpenPhoneCamera,
  onOpenGallery,
  onFinishToEditor,
  onCancel,
}) => {
  const t = COPY[lang];
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [torchOn, setTorchOn] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [batchMode, setBatchMode] = useState(true);
  const [autoShutter, setAutoShutter] = useState(true);
  const [shutterFlash, setShutterFlash] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [detectedQuad, setDetectedQuad] = useState<DocumentQuad | null>(null);
  const [stabilityProgress, setStabilityProgress] = useState(0);

  const viewportRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const probeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const detectInFlightRef = useRef(false);
  const prevQuadRef = useRef<DocumentQuad | null>(null);
  const stableSinceRef = useRef<number | null>(null);
  const lastAutoCaptureRef = useRef<number>(0);
  const capturingRef = useRef(false);
  const batchModeRef = useRef(batchMode);
  batchModeRef.current = batchMode;

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
    setTorchOn(false);
    setTorchSupported(false);
    setDetectedQuad(null);
    setStabilityProgress(0);
    prevQuadRef.current = null;
    stableSinceRef.current = null;
  }, []);

  useEffect(() => {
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
            // Ignore autoplay warning when muted inline handles it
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
  }, [facingMode, lang, stopCameraStream]);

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

  const captureFromLiveVideo = useCallback(async () => {
    if (capturingRef.current) return;
    capturingRef.current = true;
    try {
      if (!videoRef.current || !streamRef.current || videoRef.current.videoWidth === 0) {
        setShutterFlash(true);
        window.setTimeout(() => setShutterFlash(false), 180);
        await onCaptureSample();
      } else {
        setShutterFlash(true);
        window.setTimeout(() => setShutterFlash(false), 180);

        const canvas = document.createElement('canvas');
        canvas.width = videoRef.current.videoWidth;
        canvas.height = videoRef.current.videoHeight;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(videoRef.current, 0, 0);
          await onCaptureDataUrl(canvas.toDataURL('image/jpeg', 0.92));
        }
        canvas.width = 0;
        canvas.height = 0;
      }

      if (!batchModeRef.current) {
        onFinishToEditor();
      }
    } finally {
      capturingRef.current = false;
    }
  }, [onCaptureDataUrl, onCaptureSample, onFinishToEditor]);

  const triggerSample = async () => {
    if (capturingRef.current) return;
    capturingRef.current = true;
    try {
      setShutterFlash(true);
      window.setTimeout(() => setShutterFlash(false), 180);
      await onCaptureSample();
      if (!batchModeRef.current) {
        onFinishToEditor();
      }
    } finally {
      capturingRef.current = false;
    }
  };

  // Real-time document contour quad tracking + 1.2s stability Auto-Shutter
  useEffect(() => {
    if (!cameraReady || cameraError) return;
    let active = true;

    const timer = window.setInterval(async () => {
      if (!active || detectInFlightRef.current || capturingRef.current) return;
      const video = videoRef.current;
      const box = viewportRef.current;
      if (!video || !box || video.videoWidth === 0 || video.videoHeight === 0) return;

      detectInFlightRef.current = true;
      try {
        const probeMaxW = 240;
        const scale = Math.min(1, probeMaxW / Math.max(video.videoWidth, video.videoHeight));
        const pw = Math.max(48, Math.round(video.videoWidth * scale));
        const ph = Math.max(48, Math.round(video.videoHeight * scale));

        if (!probeCanvasRef.current) {
          probeCanvasRef.current = document.createElement('canvas');
        }
        const probe = probeCanvasRef.current;
        if (probe.width !== pw || probe.height !== ph) {
          probe.width = pw;
          probe.height = ph;
        }
        const ctx = probe.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;

        ctx.drawImage(video, 0, 0, pw, ph);
        const frame = ctx.getImageData(0, 0, pw, ph);
        const bounds = await detectDocumentQuadFromFrame(frame.data, pw, ph);
        if (!active) return;

        const hasConfidentDoc =
          bounds.autoCropped && bounds.confidence >= 0.4 && Boolean(bounds.quad);

        if (!hasConfidentDoc || !bounds.quad) {
          setDetectedQuad(null);
          prevQuadRef.current = null;
          stableSinceRef.current = null;
          setStabilityProgress(0);
          return;
        }

        const projected = projectQuadToCoverBox(
          bounds.quad,
          video.videoWidth,
          video.videoHeight,
          box.clientWidth,
          box.clientHeight
        );
        setDetectedQuad(projected);

        if (!autoShutter) {
          stableSinceRef.current = null;
          setStabilityProgress(0);
          prevQuadRef.current = bounds.quad;
          return;
        }

        const now = performance.now();
        if (now - lastAutoCaptureRef.current < AUTO_SHUTTER_COOLDOWN_MS) {
          stableSinceRef.current = null;
          setStabilityProgress(0);
          prevQuadRef.current = bounds.quad;
          return;
        }

        const prev = prevQuadRef.current;
        prevQuadRef.current = bounds.quad;

        if (!prev) {
          stableSinceRef.current = now;
          setStabilityProgress(0.08);
          return;
        }

        const drift = quadMaxCornerDisplacement(prev, bounds.quad);
        if (drift <= QUAD_STEADY_THRESHOLD) {
          if (stableSinceRef.current === null) {
            stableSinceRef.current = now;
          }
          const elapsed = now - stableSinceRef.current;
          const pct = Math.min(1, elapsed / AUTO_SHUTTER_STABILITY_MS);
          setStabilityProgress(pct);

          if (pct >= 1) {
            lastAutoCaptureRef.current = now;
            stableSinceRef.current = null;
            setStabilityProgress(0);
            await captureFromLiveVideo();
          }
        } else {
          stableSinceRef.current = now;
          setStabilityProgress(0.05);
        }
      } catch {
        // Ignore transient frame probe errors
      } finally {
        detectInFlightRef.current = false;
      }
    }, 200);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [cameraReady, cameraError, autoShutter, captureFromLiveVideo]);

  const quadPointsStr = detectedQuad
    ? detectedQuad.map((p) => `${(p.x * 100).toFixed(2)},${(p.y * 100).toFixed(2)}`).join(' ')
    : '';

  const ringRadius = 26;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - stabilityProgress);

  return (
    <div className="flex-1 flex flex-col justify-between bg-[#0B0B10] text-white p-3 sm:p-5 overflow-hidden">
      <div
        ref={viewportRef}
        className="relative flex-1 min-h-[260px] rounded-[24px] overflow-hidden bg-black border-2 border-[#C6FF3D] flex items-center justify-center"
      >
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
                onClick={onOpenPhoneCamera}
                className="h-11 px-4 rounded-full text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                style={{ backgroundColor: tokens.pink, color: '#111111' }}
              >
                <Camera size={15} />
                {lang === 'bn' ? 'ফোনের ক্যামেরা খোলো' : 'Open Phone Camera'}
              </button>
              <button
                type="button"
                onClick={onOpenGallery}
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
            {showGrid && !detectedQuad && (
              <div className="pointer-events-none absolute inset-4 sm:inset-8 border-2 border-dashed border-[#C6FF3D]/80 rounded-2xl">
                <div className="absolute inset-x-0 top-1/3 border-t border-white/25" />
                <div className="absolute inset-x-0 top-2/3 border-t border-white/25" />
                <div className="absolute inset-y-0 left-1/3 border-l border-white/25" />
                <div className="absolute inset-y-0 left-2/3 border-l border-white/25" />
              </div>
            )}

            {/* Real-time detected document quadrilateral overlay */}
            {detectedQuad && (
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 w-full h-full"
              >
                <polygon
                  points={quadPointsStr}
                  fill="rgba(198, 255, 61, 0.14)"
                  stroke={tokens.lime}
                  strokeWidth="0.8"
                  strokeLinejoin="round"
                />
                {detectedQuad.map((pt, i) => (
                  <circle
                    key={i}
                    cx={pt.x * 100}
                    cy={pt.y * 100}
                    r="1.6"
                    fill={tokens.lime}
                    stroke="#111111"
                    strokeWidth="0.45"
                  />
                ))}
              </svg>
            )}
          </>
        )}

        {shutterFlash && (
          <div className="pointer-events-none absolute inset-0 bg-white/85 transition-opacity" />
        )}

        {/* Top Camera Controls */}
        {!cameraError && (
          <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
                }
                aria-label="Flip camera"
                className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-full bg-black/65 text-white text-xs font-bold inline-flex items-center gap-1 border border-white/25 cursor-pointer"
              >
                <RefreshCw size={13} />
                <span>
                  {facingMode === 'environment'
                    ? lang === 'bn'
                      ? 'রিয়ার'
                      : 'Back'
                    : lang === 'bn'
                    ? 'ফ্রন্ট'
                    : 'Front'}
                </span>
              </button>
              {torchSupported && (
                <button
                  type="button"
                  onClick={toggleTorch}
                  aria-label="Toggle flash"
                  className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-full text-xs font-bold inline-flex items-center gap-1 border cursor-pointer"
                  style={{
                    backgroundColor: torchOn ? tokens.sun : 'rgba(0,0,0,0.65)',
                    color: torchOn ? '#111111' : '#FFFFFF',
                    borderColor: 'rgba(255,255,255,0.25)',
                  }}
                >
                  <Flashlight size={13} />
                  <span>{torchOn ? 'Flash On' : 'Flash'}</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setBatchMode((b) => !b)}
                aria-label={t.camBatchMode}
                className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-full text-xs font-bold inline-flex items-center gap-1 border cursor-pointer"
                style={{
                  backgroundColor: batchMode ? tokens.sky : 'rgba(0,0,0,0.65)',
                  color: batchMode ? '#111111' : '#FFFFFF',
                  borderColor: 'rgba(255,255,255,0.25)',
                }}
              >
                <Layers size={13} />
                <span>{batchMode ? t.camBatchMode : t.camSingleMode}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setAutoShutter((a) => !a);
                  setStabilityProgress(0);
                  stableSinceRef.current = null;
                }}
                aria-label={t.camAutoShutter}
                className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-full text-xs font-bold inline-flex items-center gap-1 border cursor-pointer"
                style={{
                  backgroundColor: autoShutter ? tokens.violet : 'rgba(0,0,0,0.65)',
                  color: autoShutter ? '#111111' : '#FFFFFF',
                  borderColor: 'rgba(255,255,255,0.25)',
                }}
              >
                <Timer size={13} />
                <span>{t.camAutoShutter}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowGrid((g) => !g)}
                aria-label="Toggle alignment grid"
                className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-full text-xs font-bold inline-flex items-center gap-1 border cursor-pointer"
                style={{
                  backgroundColor: showGrid ? tokens.lime : 'rgba(0,0,0,0.65)',
                  color: showGrid ? '#111111' : '#FFFFFF',
                  borderColor: 'rgba(255,255,255,0.25)',
                }}
              >
                <Grid3X3 size={13} />
                <span>{lang === 'bn' ? 'গ্রিড' : 'Grid'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Live Hold Steady / Auto-Shutter Status Pill */}
        {!cameraError && detectedQuad && (
          <div className="pointer-events-none absolute bottom-16 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/80 border border-[#C6FF3D] text-[11px] font-bold text-[#C6FF3D] flex items-center gap-2 whitespace-nowrap">
            <span>
              {autoShutter && stabilityProgress > 0
                ? `${t.camHoldSteady} ${Math.round(stabilityProgress * 100)}%`
                : t.camDocFound}
            </span>
          </div>
        )}

        {/* Instant Batch Thumbnail Stack */}
        {pages.length > 0 && (
          <button
            type="button"
            onClick={onFinishToEditor}
            className="absolute bottom-3 left-3 flex items-center gap-2.5 bg-black/80 px-3 py-1.5 rounded-full border border-[#C6FF3D] cursor-pointer"
          >
            <div className="relative w-8 h-9 shrink-0">
              {pages.slice(-3).map((pg, idx, arr) => (
                <img
                  key={pg.id}
                  src={pg.processedDataUrl}
                  alt=""
                  className="absolute inset-0 w-7 h-9 rounded object-cover border border-white/50 shadow"
                  style={{
                    transform: `translateX(${(idx - (arr.length - 1)) * 3}px) rotate(${
                      (idx - (arr.length - 1)) * 5
                    }deg)`,
                  }}
                />
              ))}
            </div>
            <span className="text-xs font-bold text-[#C6FF3D] tabular-nums">
              {pages.length} {lang === 'bn' ? 'টি তোলা হয়েছে' : 'captured'}
            </span>
          </button>
        )}
      </div>

      {/* Bottom Shutter Bar */}
      <div className="pt-4 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            if (pages.length > 0) onFinishToEditor();
            else onCancel();
          }}
          className="h-11 px-4 rounded-full text-xs font-bold bg-white/15 text-white cursor-pointer whitespace-nowrap"
        >
          {pages.length > 0
            ? lang === 'bn'
              ? 'এডিটরে যাও'
              : 'Editor'
            : lang === 'bn'
            ? 'বন্ধ'
            : 'Close'}
        </button>

        <div className="relative flex items-center justify-center">
          {autoShutter && stabilityProgress > 0 && (
            <svg
              width="68"
              height="68"
              viewBox="0 0 68 68"
              className="pointer-events-none absolute -rotate-90"
            >
              <circle
                cx="34"
                cy="34"
                r={ringRadius}
                fill="none"
                stroke={tokens.lime}
                strokeWidth="4"
                strokeDasharray={ringCirc}
                strokeDashoffset={ringOffset}
                strokeLinecap="round"
              />
            </svg>
          )}
          <button
            type="button"
            onClick={cameraReady ? captureFromLiveVideo : triggerSample}
            aria-label="Capture photo"
            className="h-14 px-6 rounded-full flex items-center justify-center gap-2 cursor-pointer border-4 border-white transition-transform active:scale-95 text-sm font-bold whitespace-nowrap"
            style={{ backgroundColor: tokens.lime, color: '#111111' }}
          >
            <Camera size={22} strokeWidth={2.5} />
            <span>{lang === 'bn' ? 'ছবি তুলো' : 'Capture'}</span>
          </button>
        </div>

        <button
          type="button"
          disabled={pages.length === 0}
          onClick={onFinishToEditor}
          className="h-11 px-4 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap"
          style={{ backgroundColor: tokens.pink, color: '#111111' }}
        >
          <Check size={15} strokeWidth={2.8} />
          <span>{lang === 'bn' ? `সম্পন্ন (${pages.length})` : `Done (${pages.length})`}</span>
        </button>
      </div>
    </div>
  );
};
