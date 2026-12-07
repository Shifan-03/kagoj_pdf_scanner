import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Flashlight,
  Grid3X3,
  ImagePlus,
  Layers,
  RefreshCw,
} from 'lucide-react';
import type { DocumentQuad, Lang, ScannedPage } from '../../types/kagoj';
import { triggerHaptic } from '../../utils/haptics';
import {
  capImageBlobToJpegDataUrl,
  detectDocumentQuadFromFrame,
  isQuadStable,
  isReasonableDocumentQuad,
  projectQuadToCoverViewport,
  smoothDocumentQuad,
} from '../../utils/imageFilters';
import { COPY, type ThemeTokens } from '../../utils/themeTokens';

export interface LiveCaptureHint {
  quad: DocumentQuad;
  videoWidth: number;
  videoHeight: number;
}

interface CameraScannerViewProps {
  tokens: ThemeTokens;
  lang: Lang;
  pages: ScannedPage[];
  onCaptureDataUrl: (dataUrl: string, liveHint?: LiveCaptureHint) => Promise<void>;
  onOpenPhoneCamera: () => void;
  onOpenGallery: () => void;
  onFinishToEditor: () => void;
  onCancel: () => void;
}

interface ExtendedCapabilities extends MediaTrackCapabilities {
  torch?: boolean;
  focusMode?: string[];
  exposureMode?: string[];
  whiteBalanceMode?: string[];
}

interface ExtendedConstraintSet extends MediaTrackConstraintSet {
  torch?: boolean;
  focusMode?: string;
  exposureMode?: string;
  whiteBalanceMode?: string;
  pointsOfInterest?: Array<{ x: number; y: number }>;
}

interface ImageCaptureApi {
  takePhoto: () => Promise<Blob>;
  grabFrame?: () => Promise<ImageBitmap>;
}

const PROBE_MAX_WIDTH = 320;
const CAPTURE_MAX_EDGE = 2200;
const CAPTURE_JPEG_QUALITY = 0.82;
const DETECT_INTERVAL_MS = 33; // ~30 FPS downscaled worker loop
const QUAD_GRACE_HOLD_MS = 220;
const AUTO_SHUTTER_STABILITY_MS = 1200;
const AUTO_SHUTTER_COOLDOWN_MS = 1800;
const QUAD_STEADY_THRESHOLD = 0.02; // < 2% frame jitter
const ANCHOR_DRIFT_THRESHOLD = 0.032; // prevents slow continuous drift from falsely locking

export const CameraScannerView: React.FC<CameraScannerViewProps> = ({
  tokens: _tokens,
  lang,
  pages,
  onCaptureDataUrl,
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
  const [focusReticle, setFocusReticle] = useState<{
    x: number;
    y: number;
    key: number;
  } | null>(null);

  const viewportRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const imageCaptureRef = useRef<ImageCaptureApi | null>(null);
  const probeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const detectInFlightRef = useRef(false);

  // Real-time smoothing & stability lock refs
  const targetRawQuadRef = useRef<DocumentQuad | null>(null);
  const smoothedRawQuadRef = useRef<DocumentQuad | null>(null);
  const lastValidQuadAtRef = useRef<number>(0);
  const prevSteadyQuadRef = useRef<DocumentQuad | null>(null);
  const anchorQuadRef = useRef<DocumentQuad | null>(null);
  const stableSinceRef = useRef<number | null>(null);
  const lastAutoCaptureRef = useRef<number>(0);
  const focusTimerRef = useRef<number | null>(null);
  const capturingRef = useRef(false);
  const batchModeRef = useRef(batchMode);
  batchModeRef.current = batchMode;

  const langRef = useRef(lang);
  langRef.current = lang;
  const onCaptureDataUrlRef = useRef(onCaptureDataUrl);
  onCaptureDataUrlRef.current = onCaptureDataUrl;
  const onOpenPhoneCameraRef = useRef(onOpenPhoneCamera);
  onOpenPhoneCameraRef.current = onOpenPhoneCamera;
  const onFinishToEditorRef = useRef(onFinishToEditor);
  onFinishToEditorRef.current = onFinishToEditor;

  const lastProjectedQuadRef = useRef<DocumentQuad | null>(null);
  const lastStabilityPctRef = useRef<number>(0);

  const updateStabilityProgress = useCallback((pct: number) => {
    const quantized = pct <= 0 ? 0 : Math.round(pct * 40) / 40;
    if (lastStabilityPctRef.current !== quantized) {
      lastStabilityPctRef.current = quantized;
      setStabilityProgress(quantized);
    }
  }, []);

  const resetQuadTracking = useCallback(() => {
    targetRawQuadRef.current = null;
    smoothedRawQuadRef.current = null;
    lastValidQuadAtRef.current = 0;
    prevSteadyQuadRef.current = null;
    anchorQuadRef.current = null;
    stableSinceRef.current = null;
    lastProjectedQuadRef.current = null;
    setDetectedQuad(null);
    updateStabilityProgress(0);
  }, [updateStabilityProgress]);

  const stopCameraStream = useCallback(() => {
    if (focusTimerRef.current !== null) {
      window.clearTimeout(focusTimerRef.current);
      focusTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    if (probeCanvasRef.current) {
      probeCanvasRef.current.width = 0;
      probeCanvasRef.current.height = 0;
      probeCanvasRef.current = null;
    }
    imageCaptureRef.current = null;
    setCameraReady(false);
    setTorchOn(false);
    setTorchSupported(false);
    setFocusReticle(null);
    resetQuadTracking();
  }, [resetQuadTracking]);

  useEffect(() => {
    let cancelled = false;

    async function acquireBestStream(): Promise<MediaStream> {
      const constraintLadder: MediaStreamConstraints[] = [
        {
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 3840, min: 1920 },
            height: { ideal: 2160, min: 1080 },
          },
          audio: false,
        },
        {
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        },
        {
          video: {
            facingMode: { ideal: facingMode },
          },
          audio: false,
        },
        {
          video: true,
          audio: false,
        },
      ];

      let lastErr: unknown;
      for (const constraints of constraintLadder) {
        try {
          return await navigator.mediaDevices.getUserMedia(constraints);
        } catch (err) {
          lastErr = err;
        }
      }
      throw lastErr instanceof Error ? lastErr : new Error('Camera unavailable');
    }

    async function attachStream() {
      stopCameraStream();
      setCameraError(null);

      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Camera API unavailable');
        }

        const stream = await acquireBestStream();
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }

        streamRef.current = stream;
        const track = stream.getVideoTracks()[0];

        if (track) {
          const caps = (track.getCapabilities?.() ?? {}) as ExtendedCapabilities;
          setTorchSupported(Boolean(caps.torch));

          // Apply continuous autofocus, exposure & white balance where hardware supports it
          const continuousAdv: ExtendedConstraintSet = {};
          if (caps.focusMode?.includes('continuous')) {
            continuousAdv.focusMode = 'continuous';
          }
          if (caps.exposureMode?.includes('continuous')) {
            continuousAdv.exposureMode = 'continuous';
          }
          if (caps.whiteBalanceMode?.includes('continuous')) {
            continuousAdv.whiteBalanceMode = 'continuous';
          }
          if (Object.keys(continuousAdv).length > 0 && track.applyConstraints) {
            track
              .applyConstraints({ advanced: [continuousAdv] })
              .catch(() => undefined);
          }

          // Initialize ImageCapture API for full-sensor takePhoto() grabs
          const ImageCaptureCtor = (
            window as unknown as {
              ImageCapture?: new (t: MediaStreamTrack) => ImageCaptureApi;
            }
          ).ImageCapture;
          if (ImageCaptureCtor) {
            try {
              imageCaptureRef.current = new ImageCaptureCtor(track);
            } catch {
              imageCaptureRef.current = null;
            }
          }
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          try {
            await videoRef.current.play();
          } catch {
            // Ignore muted inline autoplay notice
          }
          if (!cancelled) {
            setCameraReady(true);
          }
        }
      } catch {
        if (!cancelled) {
          setCameraReady(false);
          setCameraError(
            langRef.current === 'bn'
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
  }, [facingMode, stopCameraStream]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as ExtendedConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleTapToFocus = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (cameraError || !cameraReady) return;
      if ((e.target as HTMLElement).closest('button')) return;
      const box = viewportRef.current;
      if (!box) return;

      const rect = box.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const nx = Math.max(0, Math.min(1, px / Math.max(1, rect.width)));
      const ny = Math.max(0, Math.min(1, py / Math.max(1, rect.height)));

      setFocusReticle({ x: px, y: py, key: Date.now() });
      if (focusTimerRef.current !== null) {
        window.clearTimeout(focusTimerRef.current);
      }
      focusTimerRef.current = window.setTimeout(() => {
        setFocusReticle(null);
      }, 1100);

      const track = streamRef.current?.getVideoTracks()[0];
      if (!track?.applyConstraints) return;
      const caps = (track.getCapabilities?.() ?? {}) as ExtendedCapabilities;

      const tapConstraints: ExtendedConstraintSet = {
        pointsOfInterest: [{ x: nx, y: ny }],
      };
      if (caps.focusMode?.includes('single-shot')) {
        tapConstraints.focusMode = 'single-shot';
      } else if (caps.focusMode?.includes('continuous')) {
        tapConstraints.focusMode = 'continuous';
      }

      track
        .applyConstraints({ advanced: [tapConstraints] })
        .then(() => {
          if (caps.focusMode?.includes('continuous') && tapConstraints.focusMode === 'single-shot') {
            window.setTimeout(() => {
              track
                .applyConstraints({
                  advanced: [{ focusMode: 'continuous' } as ExtendedConstraintSet],
                })
                .catch(() => undefined);
            }, 1500);
          }
        })
        .catch(() => undefined);
    },
    [cameraError, cameraReady]
  );

  const captureFromLiveVideo = useCallback(async () => {
    if (capturingRef.current) return;
    capturingRef.current = true;
    try {
      const video = videoRef.current;
      const stream = streamRef.current;

      // Subtle tactile haptic feedback
      try {
        navigator.vibrate?.(40);
      } catch {
        // Ignore on unsupported browsers
      }

      setShutterFlash(true);
      window.setTimeout(() => setShutterFlash(false), 180);

      if (!video || !stream || video.videoWidth === 0) {
        onOpenPhoneCameraRef.current();
        return;
      } else {
        const lockedRawQuad = targetRawQuadRef.current ?? smoothedRawQuadRef.current;
        const liveHint: LiveCaptureHint | undefined =
          lockedRawQuad && isReasonableDocumentQuad(lockedRawQuad)
            ? {
                quad: lockedRawQuad,
                videoWidth: video.videoWidth,
                videoHeight: video.videoHeight,
              }
            : undefined;

        let capturedDataUrl: string | null = null;

        // Primary path: full-sensor grab downscaled intelligently to crisp 2200px bounds
        if (imageCaptureRef.current) {
          try {
            const photoBlob = await imageCaptureRef.current.takePhoto();
            if (photoBlob && photoBlob.size > 0) {
              capturedDataUrl = await capImageBlobToJpegDataUrl(
                photoBlob,
                CAPTURE_MAX_EDGE,
                CAPTURE_JPEG_QUALITY
              );
            }
          } catch {
            capturedDataUrl = null;
          }
        }

        // Bounded offscreen canvas fallback (max 2200px longest edge)
        if (!capturedDataUrl) {
          const canvas = document.createElement('canvas');
          try {
            const scale = Math.min(
              1,
              CAPTURE_MAX_EDGE / Math.max(1, video.videoWidth, video.videoHeight)
            );
            canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
            canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              capturedDataUrl = canvas.toDataURL('image/jpeg', CAPTURE_JPEG_QUALITY);
            }
          } finally {
            canvas.width = 0;
            canvas.height = 0;
          }
        }

        if (capturedDataUrl) {
          await onCaptureDataUrlRef.current(capturedDataUrl, liveHint);
        }
      }

      if (!batchModeRef.current) {
        onFinishToEditorRef.current();
      }
    } finally {
      capturingRef.current = false;
    }
  }, []);

  // 30 FPS real-time 320px worker document edge tracking + 60 FPS EMA overlay interpolation + 1.2s stability auto-capture
  useEffect(() => {
    if (!cameraReady || cameraError) return;
    let active = true;
    let rafId = 0;
    let lastProbeAt = 0;

    const runDetectionFrame = async (now: number) => {
      const video = videoRef.current;
      const box = viewportRef.current;
      if (!video || !box || video.videoWidth === 0 || video.videoHeight === 0) return;

      detectInFlightRef.current = true;
      try {
        const scale = Math.min(1, PROBE_MAX_WIDTH / Math.max(video.videoWidth, video.videoHeight));
        const pw = Math.max(64, Math.round(video.videoWidth * scale));
        const ph = Math.max(64, Math.round(video.videoHeight * scale));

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
          bounds.autoCropped &&
          bounds.confidence >= 0.42 &&
          Boolean(bounds.quad) &&
          isReasonableDocumentQuad(bounds.quad!);

        const probeNow = performance.now();
        if (!hasConfidentDoc || !bounds.quad) {
          if (probeNow - lastValidQuadAtRef.current > QUAD_GRACE_HOLD_MS) {
            targetRawQuadRef.current = null;
            smoothedRawQuadRef.current = null;
            prevSteadyQuadRef.current = null;
            anchorQuadRef.current = null;
            stableSinceRef.current = null;
            if (lastProjectedQuadRef.current !== null) {
              lastProjectedQuadRef.current = null;
              setDetectedQuad(null);
            }
            updateStabilityProgress(0);
          }
          return;
        }

        lastValidQuadAtRef.current = probeNow;
        targetRawQuadRef.current = bounds.quad;

        if (!autoShutter) {
          stableSinceRef.current = null;
          anchorQuadRef.current = bounds.quad;
          prevSteadyQuadRef.current = bounds.quad;
          updateStabilityProgress(0);
          return;
        }

        if (probeNow - lastAutoCaptureRef.current < AUTO_SHUTTER_COOLDOWN_MS) {
          stableSinceRef.current = null;
          anchorQuadRef.current = bounds.quad;
          prevSteadyQuadRef.current = bounds.quad;
          updateStabilityProgress(0);
          return;
        }

        const prev = prevSteadyQuadRef.current;
        const anchor = anchorQuadRef.current;
        prevSteadyQuadRef.current = bounds.quad;

        if (!prev || !anchor) {
          anchorQuadRef.current = bounds.quad;
          stableSinceRef.current = probeNow;
          updateStabilityProgress(0.06);
          return;
        }

        const stepStable = isQuadStable(prev, bounds.quad, QUAD_STEADY_THRESHOLD);
        const anchorStable = isQuadStable(anchor, bounds.quad, ANCHOR_DRIFT_THRESHOLD);

        if (stepStable && anchorStable) {
          if (stableSinceRef.current === null) {
            stableSinceRef.current = probeNow;
          }
          const elapsed = probeNow - stableSinceRef.current;
          const pct = Math.min(1, elapsed / AUTO_SHUTTER_STABILITY_MS);
          updateStabilityProgress(pct);

          if (pct >= 1) {
            lastAutoCaptureRef.current = probeNow;
            stableSinceRef.current = null;
            anchorQuadRef.current = null;
            updateStabilityProgress(0);
            await captureFromLiveVideo();
          }
        } else {
          anchorQuadRef.current = bounds.quad;
          stableSinceRef.current = probeNow;
          updateStabilityProgress(0.04);
        }
      } catch {
        // Ignore transient camera probe errors
      } finally {
        detectInFlightRef.current = false;
      }
    };

    const tick = (now: number) => {
      if (!active) return;
      const video = videoRef.current;
      const box = viewportRef.current;

      // 30 FPS Web Worker edge detection dispatch
      if (
        !detectInFlightRef.current &&
        !capturingRef.current &&
        now - lastProbeAt >= DETECT_INTERVAL_MS
      ) {
        lastProbeAt = now;
        void runDetectionFrame(now);
      }

      // Smooth 60 FPS overlay interpolation onto the rendered cover box
      if (targetRawQuadRef.current && video && box && video.videoWidth > 0) {
        const nextSmooth = smoothDocumentQuad(
          smoothedRawQuadRef.current,
          targetRawQuadRef.current,
          0.34
        );
        smoothedRawQuadRef.current = nextSmooth;
        const projected = projectQuadToCoverViewport(
          nextSmooth,
          video.videoWidth,
          video.videoHeight,
          box.clientWidth,
          box.clientHeight
        );
        const prevProj = lastProjectedQuadRef.current;
        const moved =
          !prevProj ||
          projected.some(
            (pt, i) =>
              Math.abs(pt.x - prevProj[i].x) > 0.002 ||
              Math.abs(pt.y - prevProj[i].y) > 0.002
          );
        if (moved) {
          lastProjectedQuadRef.current = projected;
          setDetectedQuad(projected);
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      active = false;
      window.cancelAnimationFrame(rafId);
    };
  }, [cameraReady, cameraError, autoShutter, captureFromLiveVideo, updateStabilityProgress]);

  const quadPointsStr = detectedQuad
    ? detectedQuad.map((p) => `${(p.x * 100).toFixed(2)},${(p.y * 100).toFixed(2)}`).join(' ')
    : '';

  const ringRadius = 27;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - stabilityProgress);

  return (
    <div
      className="flex-1 flex flex-col justify-between bg-[#0A0C10] text-white px-3 sm:p-5 overflow-hidden"
      style={{
        paddingTop: 'max(0.75rem, env(safe-area-inset-top, 0px))',
        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))',
      }}
    >
      <div
        ref={viewportRef}
        onClick={handleTapToFocus}
        className="relative flex-1 min-h-[260px] rounded-2xl overflow-hidden bg-black border border-white/10 flex items-center justify-center select-none"
      >
        {cameraError ? (
          <div className="p-6 text-center space-y-4 max-w-md">
            <div className="w-14 h-14 mx-auto rounded-2xl flex items-center justify-center border border-white/10 bg-white/[0.06] text-emerald-400">
              <Camera size={24} strokeWidth={1.75} />
            </div>
            <p className="text-sm leading-relaxed text-[#F3F4F6]">{cameraError}</p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onOpenPhoneCamera}
                className="h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 cursor-pointer bg-[#10B981] text-[#042F2E]"
              >
                <Camera size={15} strokeWidth={1.75} />
                <span>{lang === 'bn' ? 'ফোনের ক্যামেরা খোলো' : 'Open Phone Camera'}</span>
              </button>
              <button
                type="button"
                onClick={onOpenGallery}
                className="h-10 px-4 rounded-xl text-xs font-medium inline-flex items-center gap-2 cursor-pointer bg-white/10 text-white border border-white/15"
              >
                <ImagePlus size={15} strokeWidth={1.75} />
                <span>{lang === 'bn' ? 'গ্যালারি থেকে নাও' : 'Pick from Gallery'}</span>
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
              <div className="pointer-events-none absolute inset-4 sm:inset-8 border border-dashed border-emerald-400/55 rounded-xl">
                <div className="absolute inset-x-0 top-1/3 border-t border-white/15" />
                <div className="absolute inset-x-0 top-2/3 border-t border-white/15" />
                <div className="absolute inset-y-0 left-1/3 border-l border-white/15" />
                <div className="absolute inset-y-0 left-2/3 border-l border-white/15" />
              </div>
            )}

            {/* Real-time 30 FPS interpolated emerald document quadrilateral overlay */}
            {detectedQuad && (
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 w-full h-full"
              >
                <defs>
                  <filter id="kagoj-quad-glow" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="0.55" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>
                <polygon
                  points={quadPointsStr}
                  fill="rgba(16, 185, 129, 0.14)"
                  stroke="#10B981"
                  strokeWidth="0.65"
                  strokeLinejoin="round"
                  filter="url(#kagoj-quad-glow)"
                />
                {detectedQuad.map((pt, i) => (
                  <g key={i} filter="url(#kagoj-quad-glow)">
                    <circle
                      cx={pt.x * 100}
                      cy={pt.y * 100}
                      r="2.2"
                      fill="rgba(16, 185, 129, 0.28)"
                    />
                    <circle
                      cx={pt.x * 100}
                      cy={pt.y * 100}
                      r="1.25"
                      fill="#10B981"
                      stroke="#ECFDF5"
                      strokeWidth="0.35"
                    />
                  </g>
                ))}
              </svg>
            )}

            {/* Tap-to-focus reticle */}
            {focusReticle && (
              <div
                key={focusReticle.key}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-14 h-14 rounded-full border-2 border-[#10B981] shadow-[0_0_14px_rgba(16,185,129,0.55)] animate-ping"
                style={{ left: focusReticle.x, top: focusReticle.y, animationDuration: '950ms', animationIterationCount: 1 }}
              />
            )}
            {focusReticle && (
              <div
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-12 h-12 rounded-xl border border-[#10B981]/90 flex items-center justify-center"
                style={{ left: focusReticle.x, top: focusReticle.y }}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
              </div>
            )}
          </>
        )}

        {shutterFlash && (
          <div className="pointer-events-none absolute inset-0 bg-white/80 transition-opacity" />
        )}

        {/* Top Viewfinder Controls */}
        {!cameraError && (
          <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'));
                }}
                aria-label="Flip camera"
                className="active:scale-[0.96] transition-transform duration-150 h-9 px-3 rounded-full bg-black/65 backdrop-blur-md text-white text-xs font-medium inline-flex items-center gap-1.5 border border-white/15 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw size={13} strokeWidth={1.75} />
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
                  onClick={() => {
                    triggerHaptic(10);
                    void toggleTorch();
                  }}
                  aria-label="Toggle flash"
                  className="active:scale-[0.96] transition-transform duration-150 h-9 px-3 rounded-full text-xs font-medium inline-flex items-center gap-1.5 border backdrop-blur-md cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: torchOn ? '#10B981' : 'rgba(0,0,0,0.65)',
                    color: torchOn ? '#042F2E' : '#FFFFFF',
                    borderColor: torchOn ? '#10B981' : 'rgba(255,255,255,0.15)',
                  }}
                >
                  <Flashlight size={13} strokeWidth={1.75} />
                  <span>{torchOn ? 'Flash On' : 'Flash'}</span>
                </button>
              )}
            </div>

            {/* Auto / Manual Segmented Pill Toggle */}
            <div
              role="group"
              aria-label="Capture mode"
              className="inline-flex items-center p-0.5 rounded-full bg-black/65 backdrop-blur-md border border-white/15"
            >
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  setAutoShutter(true);
                  setStabilityProgress(0);
                  stableSinceRef.current = null;
                }}
                className="active:scale-[0.96] transition-transform duration-150 h-8 px-3 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: autoShutter ? '#10B981' : 'transparent',
                  color: autoShutter ? '#042F2E' : '#E5E7EB',
                }}
              >
                {t.camModeAuto}
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  setAutoShutter(false);
                  setStabilityProgress(0);
                  stableSinceRef.current = null;
                }}
                className="active:scale-[0.96] transition-transform duration-150 h-8 px-3 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: !autoShutter ? '#10B981' : 'transparent',
                  color: !autoShutter ? '#042F2E' : '#E5E7EB',
                }}
              >
                {t.camModeManual}
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  setBatchMode((b) => !b);
                }}
                aria-label={t.camBatchMode}
                className="active:scale-[0.96] transition-transform duration-150 h-9 px-3 rounded-full text-xs font-medium inline-flex items-center gap-1.5 border backdrop-blur-md cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: batchMode ? 'rgba(16,185,129,0.2)' : 'rgba(0,0,0,0.65)',
                  color: batchMode ? '#34D399' : '#FFFFFF',
                  borderColor: batchMode ? 'rgba(16,185,129,0.45)' : 'rgba(255,255,255,0.15)',
                }}
              >
                <Layers size={13} strokeWidth={1.75} />
                <span>{batchMode ? t.camBatchMode : t.camSingleMode}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  setShowGrid((g) => !g);
                }}
                aria-label="Toggle alignment grid"
                className="active:scale-[0.96] transition-transform duration-150 h-9 px-3 rounded-full text-xs font-medium inline-flex items-center gap-1.5 border backdrop-blur-md cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: showGrid ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.65)',
                  color: '#FFFFFF',
                  borderColor: 'rgba(255,255,255,0.15)',
                }}
              >
                <Grid3X3 size={13} strokeWidth={1.75} />
                <span>{lang === 'bn' ? 'গ্রিড' : 'Grid'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Center-Bottom Hold Steady Ring & Subtle Status Pill */}
        {!cameraError && detectedQuad && (
          <div className="pointer-events-none absolute bottom-16 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2">
            {autoShutter && stabilityProgress > 0 && (
              <div className="relative w-12 h-12 flex items-center justify-center rounded-full bg-black/55 backdrop-blur-md">
                <svg width="48" height="48" viewBox="0 0 48 48" className="-rotate-90">
                  <circle
                    cx="24"
                    cy="24"
                    r="19"
                    fill="none"
                    stroke="rgba(255,255,255,0.18)"
                    strokeWidth="3"
                  />
                  <circle
                    cx="24"
                    cy="24"
                    r="19"
                    fill="none"
                    stroke="#10B981"
                    strokeWidth="3"
                    strokeDasharray={2 * Math.PI * 19}
                    strokeDashoffset={2 * Math.PI * 19 * (1 - stabilityProgress)}
                    strokeLinecap="round"
                  />
                </svg>
                <span className="absolute text-[10px] font-semibold tabular-nums text-emerald-300">
                  {Math.round(stabilityProgress * 100)}%
                </span>
              </div>
            )}

            <div className="px-3.5 py-1 rounded-full bg-black/70 backdrop-blur-md border border-emerald-400/45 text-[11px] font-medium text-emerald-300 flex items-center gap-2 whitespace-nowrap tabular-nums">
              <span>
                {autoShutter && stabilityProgress > 0 ? t.camHoldSteady : t.camDocFound}
              </span>
            </div>
          </div>
        )}

        {/* Instant Batch Thumbnail Stack */}
        {pages.length > 0 && (
          <button
            type="button"
            onClick={onFinishToEditor}
            className="absolute bottom-3 left-3 flex items-center gap-2.5 bg-black/75 backdrop-blur-md px-3 py-1.5 rounded-xl border border-white/15 cursor-pointer"
          >
            <div className="relative w-8 h-9 shrink-0">
              {pages.slice(-3).map((pg, idx, arr) => (
                <img
                  key={pg.id}
                  src={pg.processedDataUrl}
                  alt=""
                  className="absolute inset-0 w-7 h-9 rounded object-cover border border-white/40 shadow"
                  style={{
                    transform: `translateX(${(idx - (arr.length - 1)) * 3}px) rotate(${
                      (idx - (arr.length - 1)) * 4
                    }deg)`,
                  }}
                />
              ))}
            </div>
            <span className="text-xs font-medium text-emerald-400 tabular-nums">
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
            triggerHaptic(10);
            if (pages.length > 0) onFinishToEditor();
            else onCancel();
          }}
          className="active:scale-[0.96] transition-transform duration-150 min-h-[48px] px-4 rounded-xl text-xs font-medium bg-white/10 text-white border border-white/15 cursor-pointer whitespace-nowrap"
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
              width="70"
              height="70"
              viewBox="0 0 70 70"
              className="pointer-events-none absolute -rotate-90"
            >
              <circle
                cx="35"
                cy="35"
                r={ringRadius}
                fill="none"
                stroke="#10B981"
                strokeWidth="3.5"
                strokeDasharray={ringCirc}
                strokeDashoffset={ringOffset}
                strokeLinecap="round"
              />
            </svg>
          )}
          <button
            type="button"
            onClick={cameraReady ? captureFromLiveVideo : onOpenPhoneCamera}
            aria-label="Capture photo"
            className="min-h-[48px] h-12 px-6 rounded-full flex items-center justify-center gap-2 cursor-pointer border-2 border-white/80 transition-transform duration-150 active:scale-[0.96] text-sm font-semibold whitespace-nowrap bg-[#10B981] text-[#042F2E]"
          >
            <Camera size={19} strokeWidth={1.75} />
            <span>{lang === 'bn' ? 'ছবি তুলো' : 'Capture'}</span>
          </button>
        </div>

        <button
          type="button"
          disabled={pages.length === 0}
          onClick={() => {
            triggerHaptic(10);
            onFinishToEditor();
          }}
          className="active:scale-[0.96] transition-transform duration-150 min-h-[48px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap bg-white text-[#111827]"
        >
          <Check size={15} strokeWidth={2} />
          <span>{lang === 'bn' ? `সম্পন্ন (${pages.length})` : `Done (${pages.length})`}</span>
        </button>
      </div>
    </div>
  );
};
