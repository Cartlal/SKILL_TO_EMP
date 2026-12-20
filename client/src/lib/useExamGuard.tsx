import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { IntegritySignals } from 'shared';
import { FACE_RULES, FaceMonitor, emptyFaceCounters, yawFromKeypoints, type FaceCounters, type FaceStatus } from './faceMonitor';
import {
  VISION_RULES, VisionMonitor, deviceInView, emptyVisionCounters, gazeFromBlendshapes, handIssue, isBlocked, isGazeAway, meanLuma,
  type Box, type Category, type VisionCounters, type VisionStatus
} from './visionRules';

/** Minimal slice of the MediaPipe detector we use, so the heavy package is only loaded when an exam starts. */
interface Detector {
  detectForVideo(
    video: HTMLVideoElement,
    ts: number
  ): { detections: Array<{ keypoints?: Array<{ x: number; y: number }>; boundingBox?: { originX: number; originY: number; width: number; height: number } }> };
  close(): void;
}

/** Optional extra models. Each one is skipped on its own when its file is missing, and the basic face check still runs. */
interface VisionModels {
  face: { detectForVideo(video: HTMLVideoElement, ts: number): { faceBlendshapes?: Array<{ categories: Category[] }> }; close(): void } | null;
  hands: { detectForVideo(video: HTMLVideoElement, ts: number): { landmarks: Array<Array<{ x: number; y: number }>> }; close(): void } | null;
  objects: { detectForVideo(video: HTMLVideoElement, ts: number): { detections: Array<{ categories: Category[] }> }; close(): void } | null;
}

type CameraState = 'idle' | 'starting' | 'loading' | 'on' | 'denied' | 'missing' | 'error';

interface StoredGuard {
  fullscreenExits: number;
  cameraOn: boolean;
  counters: FaceCounters;
  vision: VisionCounters;
}

const TICK_MS = 400;
const storageKey = (sessionKey: string) => `skillemp:proctor:${sessionKey}`;

function readStored(sessionKey: string): StoredGuard {
  try {
    const raw = sessionStorage.getItem(storageKey(sessionKey));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredGuard>;
      return {
        fullscreenExits: parsed.fullscreenExits ?? 0,
        cameraOn: parsed.cameraOn ?? false,
        counters: { ...emptyFaceCounters(), ...(parsed.counters ?? {}) },
        vision: { ...emptyVisionCounters(), ...(parsed.vision ?? {}) }
      };
    }
  } catch {
    // Fall through to a fresh record.
  }
  return { fullscreenExits: 0, cameraOn: false, counters: emptyFaceCounters(), vision: emptyVisionCounters() };
}

function writeStored(sessionKey: string, value: StoredGuard): void {
  try {
    sessionStorage.setItem(storageKey(sessionKey), JSON.stringify(value));
  } catch {
    // Storage can be full or blocked; the live counters still work.
  }
}

export function clearStoredGuard(sessionKey: string | null): void {
  if (!sessionKey) return;
  try {
    sessionStorage.removeItem(storageKey(sessionKey));
  } catch {
    // Ignore storage errors.
  }
}

const fullscreenSupported = () =>
  typeof document !== 'undefined' && typeof document.documentElement.requestFullscreen === 'function';

async function loadDetector(): Promise<Detector> {
  const vision = await import('@mediapipe/tasks-vision');
  const files = await vision.FilesetResolver.forVisionTasks('/mediapipe');
  return (await vision.FaceDetector.createFromOptions(files, {
    baseOptions: { modelAssetPath: '/mediapipe/blaze_face_short_range.tflite', delegate: 'CPU' },
    runningMode: 'VIDEO',
    minDetectionConfidence: 0.5
  })) as unknown as Detector;
}

async function loadVision(): Promise<VisionModels> {
  const vision = await import('@mediapipe/tasks-vision');
  const files = await vision.FilesetResolver.forVisionTasks('/mediapipe');
  const optional = async <T,>(make: () => Promise<T>): Promise<T | null> => {
    try {
      return await make();
    } catch {
      return null;
    }
  };
  const [face, hands, objects] = await Promise.all([
    optional(() =>
      vision.FaceLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: '/mediapipe/face_landmarker.task', delegate: 'CPU' },
        runningMode: 'VIDEO',
        numFaces: 1,
        outputFaceBlendshapes: true
      })
    ),
    optional(() =>
      vision.HandLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: '/mediapipe/hand_landmarker.task', delegate: 'CPU' },
        runningMode: 'VIDEO',
        numHands: 4
      })
    ),
    optional(() =>
      vision.ObjectDetector.createFromOptions(files, {
        baseOptions: { modelAssetPath: '/mediapipe/efficientdet_lite0.tflite', delegate: 'CPU' },
        runningMode: 'VIDEO',
        scoreThreshold: 0.4,
        maxResults: 5,
        categoryAllowlist: [...VISION_RULES.deviceNames]
      })
    )
  ]);
  return { face, hands, objects } as unknown as VisionModels;
}

/**
 * Exam focus mode for the browser: the question stays hidden behind a gate until the page is full screen and, when
 * required, the camera is running. Face checks run on the device; only counters are returned by `snapshot`.
 * The desktop app passes `fullscreen: false` because its own exam mode locks the window; the camera check still applies.
 */
export function useExamGuard(sessionKey: string | null, options: { enabled: boolean; cameraRequired: boolean; fullscreen?: boolean }) {
  const { t: tr } = useTranslation();
  const { enabled, cameraRequired, fullscreen = true } = options;
  const active = enabled && sessionKey !== null;

  const [isFullscreen, setIsFullscreen] = useState(() => typeof document !== 'undefined' && !!document.fullscreenElement);
  const [camera, setCamera] = useState<CameraState>('idle');
  const [faceStatus, setFaceStatus] = useState<FaceStatus>('ok');
  const [visionStatus, setVisionStatus] = useState<VisionStatus>('ok');
  const [skipCamera, setSkipCamera] = useState(false);

  const keyRef = useRef<string | null>(null);
  const storedRef = useRef<StoredGuard>({ fullscreenExits: 0, cameraOn: false, counters: emptyFaceCounters(), vision: emptyVisionCounters() });
  const monitorRef = useRef<FaceMonitor>(new FaceMonitor());
  const visionMonitorRef = useRef<VisionMonitor>(new VisionMonitor());
  const visionRef = useRef<VisionModels | null>(null);
  const lumaCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const tickRef = useRef(0);
  const heldRef = useRef({ gaze: false, hands: false, device: false, handsWait: VISION_RULES.handsAfterMs as number });
  const everFullscreenRef = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const detectorRef = useRef<Detector | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraRef = useRef<CameraState>('idle');
  const activeRef = useRef(active);
  activeRef.current = active;

  const setCameraState = useCallback((next: CameraState) => {
    cameraRef.current = next;
    setCamera(next);
  }, []);

  const persist = useCallback(() => {
    const k = keyRef.current;
    if (!k) return;
    storedRef.current = { ...storedRef.current, counters: { ...monitorRef.current.counters }, vision: { ...visionMonitorRef.current.counters } };
    writeStored(k, storedRef.current);
  }, []);

  // Each challenge item has its own counters; the camera stream itself carries over between items.
  useEffect(() => {
    if (keyRef.current) persist();
    keyRef.current = active ? sessionKey : null;
    everFullscreenRef.current = typeof document !== 'undefined' && !!document.fullscreenElement;
    setSkipCamera(false);
    if (!active || !sessionKey) return;
    const stored = readStored(sessionKey);
    stored.cameraOn = stored.cameraOn || cameraRef.current === 'on';
    storedRef.current = stored;
    monitorRef.current = new FaceMonitor(stored.counters);
    visionMonitorRef.current = new VisionMonitor(stored.vision);
    heldRef.current = { gaze: false, hands: false, device: false, handsWait: VISION_RULES.handsAfterMs };
    persist();
  }, [active, sessionKey, persist]);

  useEffect(() => {
    const onChange = () => {
      const now = !!document.fullscreenElement;
      setIsFullscreen(now);
      if (now) {
        everFullscreenRef.current = true;
      } else if (everFullscreenRef.current && activeRef.current) {
        everFullscreenRef.current = false;
        storedRef.current.fullscreenExits += 1;
        persist();
      }
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, [persist]);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    detectorRef.current?.close();
    detectorRef.current = null;
    const extra = visionRef.current;
    visionRef.current = null;
    extra?.face?.close();
    extra?.hands?.close();
    extra?.objects?.close();
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraState('idle');
    setFaceStatus('ok');
    setVisionStatus('ok');
  }, [setCameraState]);

  const startCamera = useCallback(async () => {
    if (cameraRef.current === 'starting' || cameraRef.current === 'loading' || cameraRef.current === 'on') return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraState('error');
      return;
    }
    setCameraState('starting');
    try {
      // Some laptop camera drivers refuse a fixed small size; retry once with the camera's own default.
      const stream = await navigator.mediaDevices
        .getUserMedia({ video: { width: 320, height: 240, facingMode: 'user' }, audio: false })
        .catch((err: { name?: string }) => {
          if (err?.name !== 'NotReadableError' && err?.name !== 'OverconstrainedError') throw err;
          return navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        });
      streamRef.current = stream;
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (streamRef.current === stream) setCameraState('error');
      });
      setCameraState('loading');
      detectorRef.current = await loadDetector();
      if (streamRef.current !== stream) return;
      storedRef.current.cameraOn = true;
      monitorRef.current.reset();
      visionMonitorRef.current.reset();
      setCameraState('on');
      persist();
      // The extra checks load after the camera is already on, so a slow or missing model never holds the exam back.
      void loadVision()
        .then((models) => {
          if (streamRef.current === stream) visionRef.current = models;
          else {
            models.face?.close();
            models.hands?.close();
            models.objects?.close();
          }
        })
        .catch(() => undefined);
    } catch (err) {
      stopCamera();
      const name = (err as { name?: string }).name;
      setCameraState(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : name === 'NotFoundError' || name === 'OverconstrainedError' ? 'missing' : 'error');
    }
  }, [persist, setCameraState, stopCamera]);

  // Release the camera as soon as no attempt is open.
  useEffect(() => {
    if (!active) stopCamera();
  }, [active, stopCamera]);
  useEffect(() => () => stopCamera(), [stopCamera]);

  // Detection loop.
  useEffect(() => {
    if (!active || camera !== 'on') return undefined;
    const timer = window.setInterval(() => {
      const video = videoRef.current;
      const detector = detectorRef.current;
      const stream = streamRef.current;
      if (!video || !detector || !stream) return;
      const tracks = stream.getVideoTracks();
      const live = tracks.some((track) => track.readyState === 'live');
      let faces = 0;
      let yaw: number | null = null;
      let faceBox: Box | null = null;
      if (live && video.readyState >= 2) {
        try {
          const found = detector.detectForVideo(video, performance.now()).detections;
          faces = found.length;
          if (faces === 1) {
            yaw = yawFromKeypoints(found[0]?.keypoints ?? []);
            const b = found[0]?.boundingBox;
            if (b && video.videoWidth > 0 && video.videoHeight > 0) {
              faceBox = { x: b.originX / video.videoWidth, y: b.originY / video.videoHeight, w: b.width / video.videoWidth, h: b.height / video.videoHeight };
            }
          }
        } catch {
          return;
        }
      } else if (live) {
        return;
      }
      const now = Date.now();
      const status = monitorRef.current.update({ faces, yaw }, now);
      setFaceStatus(status);

      // Extra checks. Each model runs on its own beat to keep the load low, and its last answer is held in between.
      tickRef.current += 1;
      const tick = tickRef.current;
      const held = heldRef.current;
      const models = visionRef.current;
      let blocked = tracks.some((track) => track.muted);
      if (live && video.readyState >= 2) {
        try {
          const canvas = lumaCanvasRef.current ?? document.createElement('canvas');
          lumaCanvasRef.current = canvas;
          canvas.width = 16;
          canvas.height = 12;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, 16, 12);
            blocked = blocked || isBlocked(meanLuma(ctx.getImageData(0, 0, 16, 12).data));
          }
        } catch {
          // A frame that cannot be read is not counted as a blocked lens.
        }
      }
      if (models) {
        try {
          const facing = faces === 1 && (yaw === null || Math.abs(yaw) <= FACE_RULES.yawLimit);
          if (tick % 2 === 0 && models.face) {
            const cats = facing ? models.face.detectForVideo(video, performance.now()).faceBlendshapes?.[0]?.categories : undefined;
            held.gaze = cats ? isGazeAway(gazeFromBlendshapes(cats)) : false;
          }
          if (tick % 2 === 1 && models.hands) {
            const issue = handIssue(models.hands.detectForVideo(video, performance.now()).landmarks, faceBox);
            held.hands = issue !== null;
            held.handsWait = issue === 'many' ? VISION_RULES.handsAfterMs : VISION_RULES.handOnFaceAfterMs;
          }
          if (tick % 3 === 0 && models.objects) {
            held.device = deviceInView(models.objects.detectForVideo(video, performance.now()).detections);
          }
        } catch {
          // A failed frame keeps the last answer for one more beat.
        }
      }
      const extra = visionMonitorRef.current.update({ gaze: held.gaze, hands: held.hands, device: held.device, blocked }, now, { hands: held.handsWait });
      setVisionStatus(extra);
      persist();
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [active, camera, persist]);

  const enterFullscreen = useCallback(() => {
    if (!fullscreenSupported() || document.fullscreenElement) return;
    void document.documentElement.requestFullscreen().catch(() => undefined);
  }, []);

  const begin = useCallback(() => {
    if (fullscreen) enterFullscreen();
    void startCamera();
  }, [enterFullscreen, fullscreen, startCamera]);

  const snapshot = useCallback((): Partial<IntegritySignals> => {
    const c = monitorRef.current.counters;
    return {
      fullscreenExits: storedRef.current.fullscreenExits,
      cameraOn: storedRef.current.cameraOn || cameraRef.current === 'on',
      faceMissingCount: c.faceMissingCount,
      faceMissingMs: c.faceMissingMs,
      multiFaceCount: c.multiFaceCount,
      lookAwayCount: c.lookAwayCount,
      gazeAwayCount: visionMonitorRef.current.counters.gazeAwayCount,
      handAnomalyCount: visionMonitorRef.current.counters.handAnomalyCount,
      deviceSeenCount: visionMonitorRef.current.counters.deviceSeenCount,
      cameraBlockedCount: visionMonitorRef.current.counters.cameraBlockedCount
    };
  }, []);

  const fullscreenOk = !fullscreen || !fullscreenSupported() || isFullscreen;
  const cameraOk = camera === 'on' || (!cameraRequired && skipCamera);
  const blocked = active && (!fullscreenOk || !cameraOk);

  let overlay: ReactNode = null;
  if (active) {
    const cameraMessage =
      camera === 'denied' ? tr('exam.cameraDenied')
        : camera === 'missing' ? tr('exam.cameraMissing')
          : camera === 'error' ? tr('exam.cameraError')
            : camera === 'starting' ? tr('exam.cameraStarting')
              : camera === 'loading' ? tr('exam.cameraLoading')
                : null;
    const busy = camera === 'starting' || camera === 'loading';
    const chipText =
      faceStatus === 'missing' ? tr('exam.faceMissing')
        : faceStatus === 'multiple' ? tr('exam.faceMultiple')
          : faceStatus === 'away' ? tr('exam.faceAway')
            : visionStatus === 'gaze' ? tr('exam.gazeAway')
              : visionStatus === 'hands' ? tr('exam.handsOdd')
                : visionStatus === 'device' ? tr('exam.deviceSeen')
                  : visionStatus === 'blocked' ? tr('exam.lensBlocked')
                    : tr('exam.cameraOn');
    overlay = (
      <>
        <div className={`exam-cam ${faceStatus === 'ok' && visionStatus === 'ok' ? '' : 'warn'}`} role="status" aria-live="polite" style={camera === 'on' && !blocked ? undefined : { display: 'none' }}>
          <video
            ref={(el) => {
              videoRef.current = el;
              if (el && streamRef.current && el.srcObject !== streamRef.current) {
                el.srcObject = streamRef.current;
                void el.play().catch(() => undefined);
              }
            }}
            muted
            playsInline
            aria-hidden="true"
          />
          <span className="exam-cam-label">{chipText}</span>
        </div>
        {camera === 'on' && !blocked && (faceStatus !== 'ok' || visionStatus !== 'ok') && (
          <div className="exam-blur" role="alert" aria-live="assertive">
            <div className="exam-blur-card">
              <strong>{chipText}</strong>
              <span className="small">{tr('exam.blurNote')}</span>
            </div>
          </div>
        )}
        {blocked && (
          <div className="exam-gate" role="dialog" aria-modal="true" aria-label={tr('exam.gateTitle')}>
            <div className="exam-gate-card stack">
              <div className="eyebrow">{tr('exam.gateKicker')}</div>
              <h2 style={{ margin: 0 }}>{tr('exam.gateTitle')}</h2>
              <p className="small muted">{tr('exam.gateIntro')}</p>
              <div className="stack" style={{ gap: 8 }}>
                {fullscreen && (
                  <div className="notice between">
                    <span>{tr('exam.rowFullscreen')}</span>
                    <span className={`badge ${fullscreenOk ? 'ok' : 'warn'}`}>{fullscreenOk ? tr('exam.ready') : tr('exam.needed')}</span>
                  </div>
                )}
                <div className="notice between">
                  <span>{tr(cameraRequired ? 'exam.rowCamera' : 'exam.rowCameraOptional')}</span>
                  <span className={`badge ${cameraOk ? 'ok' : 'warn'}`}>{cameraOk ? tr('exam.ready') : tr('exam.needed')}</span>
                </div>
              </div>
              {cameraMessage && <p className="small" role="alert">{cameraMessage}</p>}
              <p className="small muted">{tr('exam.privacy')}</p>
              <div className="row" style={{ flexWrap: 'wrap' }}>
                <button type="button" className="btn primary" onClick={begin} disabled={busy}>
                  {camera === 'denied' || camera === 'missing' || camera === 'error' ? tr('exam.tryAgain') : tr('exam.enterFocus')}
                </button>
                {!cameraRequired && camera !== 'on' && !skipCamera && (
                  <button type="button" className="btn" onClick={() => { if (fullscreen) enterFullscreen(); setSkipCamera(true); }} disabled={busy}>
                    {tr('exam.continueNoCamera')}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  return { overlay, snapshot, blocked };
}
