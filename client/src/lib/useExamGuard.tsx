import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { IntegritySignals } from 'shared';
import { FaceMonitor, emptyFaceCounters, yawFromKeypoints, type FaceCounters, type FaceStatus } from './faceMonitor';

/** Minimal slice of the MediaPipe detector we use, so the heavy package is only loaded when an exam starts. */
interface Detector {
  detectForVideo(video: HTMLVideoElement, ts: number): { detections: Array<{ keypoints?: Array<{ x: number; y: number }> }> };
  close(): void;
}

type CameraState = 'idle' | 'starting' | 'loading' | 'on' | 'denied' | 'missing' | 'error';

interface StoredGuard {
  fullscreenExits: number;
  cameraOn: boolean;
  counters: FaceCounters;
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
        counters: { ...emptyFaceCounters(), ...(parsed.counters ?? {}) }
      };
    }
  } catch {
    // Fall through to a fresh record.
  }
  return { fullscreenExits: 0, cameraOn: false, counters: emptyFaceCounters() };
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
  const [skipCamera, setSkipCamera] = useState(false);

  const keyRef = useRef<string | null>(null);
  const storedRef = useRef<StoredGuard>({ fullscreenExits: 0, cameraOn: false, counters: emptyFaceCounters() });
  const monitorRef = useRef<FaceMonitor>(new FaceMonitor());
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
    storedRef.current = { ...storedRef.current, counters: { ...monitorRef.current.counters } };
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
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraState('idle');
    setFaceStatus('ok');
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
      setCameraState('on');
      persist();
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
      const live = stream.getVideoTracks().some((track) => track.readyState === 'live');
      let faces = 0;
      let yaw: number | null = null;
      if (live && video.readyState >= 2) {
        try {
          const found = detector.detectForVideo(video, performance.now()).detections;
          faces = found.length;
          if (faces === 1) yaw = yawFromKeypoints(found[0]?.keypoints ?? []);
        } catch {
          return;
        }
      } else if (live) {
        return;
      }
      const status = monitorRef.current.update({ faces, yaw }, Date.now());
      setFaceStatus(status);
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
      lookAwayCount: c.lookAwayCount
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
            : tr('exam.cameraOn');
    overlay = (
      <>
        <div className={`exam-cam ${faceStatus === 'ok' ? '' : 'warn'}`} role="status" aria-live="polite" style={camera === 'on' && !blocked ? undefined : { display: 'none' }}>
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
