import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Hand,
  Loader2,
  RotateCcw,
  SwitchCamera,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { PoseLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import {
  Point2D,
  PosePhase,
  PushupMachineState,
  RepStatusLabel,
  SystemState,
} from '../types';
import {
  calculateAngleDegrees,
  createInitialPushupState,
  getRepDepthProgress,
  PUSHUP_THRESHOLDS,
  selectBestArm,
  stepPushupStateMachine,
} from '../lib/poseLogic';
import {
  playBottomDepthCue,
  playMissionCompleteChime,
  playRepSuccessChime,
  triggerVibration,
  unlockAudio,
} from '../lib/audio';

interface CameraCounterViewProps {
  state: SystemState;
  onRepRecorded: (newTodayTotal: number, hitTargetJustNow: boolean) => void;
  onResetSessionReps: () => void;
  onChangeTarget: (target: number) => void;
  onToggleSound: () => void;
}

const TARGET_PRESETS = [10, 15, 20, 30, 40];
const MEDIAPIPE_WASM_CDN =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm';
const POSE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

export function CameraCounterView({
  state,
  onRepRecorded,
  onResetSessionReps,
  onChangeTarget,
  onToggleSound,
}: CameraCounterViewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastVideoTimeRef = useRef<number>(-1);
  const machineRef = useRef<PushupMachineState>(
    createInitialPushupState(state.todayPushups),
  );

  // Store latest props in refs so the pose loop never tears down camera
  const propsRef = useRef({
    todayPushups: state.todayPushups,
    target: state.settings.dailyPushupTarget,
    soundEnabled: state.settings.soundEnabled,
    vibrationEnabled: state.settings.vibrationEnabled,
    onRepRecorded,
  });
  useEffect(() => {
    propsRef.current = {
      todayPushups: state.todayPushups,
      target: state.settings.dailyPushupTarget,
      soundEnabled: state.settings.soundEnabled,
      vibrationEnabled: state.settings.vibrationEnabled,
      onRepRecorded,
    };
    if (machineRef.current.reps !== state.todayPushups) {
      machineRef.current = {
        ...machineRef.current,
        reps: state.todayPushups,
      };
    }
  }, [
    state.todayPushups,
    state.settings.dailyPushupTarget,
    state.settings.soundEnabled,
    state.settings.vibrationEnabled,
    onRepRecorded,
  ]);

  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraActive, setCameraActive] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingText, setLoadingText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [statusLabel, setStatusLabel] = useState<RepStatusLabel>(RepStatusLabel.READY);
  const [liveAngle, setLiveAngle] = useState<number | null>(null);
  const [phase, setPhase] = useState<PosePhase>(PosePhase.WAITING_START);
  const [manualFlash, setManualFlash] = useState(false);

  const target = state.settings.dailyPushupTarget;
  const reps = state.todayPushups;
  const progressPercent = Math.min(100, Math.round((reps / Math.max(1, target)) * 100));
  const missionDone = reps >= target;

  const stopCameraAndLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx && canvasRef.current) {
      ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    }
    lastVideoTimeRef.current = -1;
    setCameraActive(false);
    setLiveAngle(null);
  }, []);

  const ensureLandmarker = useCallback(async (): Promise<PoseLandmarker> => {
    if (landmarkerRef.current) return landmarkerRef.current;
    setLoadingText('جارٍ تحميل نموذج تتبع الحركة...');
    const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_CDN);

    try {
      const lm = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: POSE_MODEL_URL,
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
      landmarkerRef.current = lm;
      return lm;
    } catch {
      // Mid-range Android WebGL fallback to CPU
      const lm = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: POSE_MODEL_URL,
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
      landmarkerRef.current = lm;
      return lm;
    }
  }, []);

  const drawSkeletonOverlay = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      width: number,
      height: number,
      arm: ReturnType<typeof selectBestArm>,
      angle: number | null,
      currentPhase: PosePhase,
      mirrored: boolean,
    ) => {
      ctx.clearRect(0, 0, width, height);
      if (!arm) return;

      const toPx = (pt: Point2D) => ({
        x: (mirrored ? 1 - pt.x : pt.x) * width,
        y: pt.y * height,
      });

      const s = toPx(arm.shoulder);
      const e = toPx(arm.elbow);
      const w = toPx(arm.wrist);

      let strokeColor = '#38BDF8'; // sky blue ready
      if (currentPhase === PosePhase.BOTTOM_REACHED) {
        strokeColor = '#34D399'; // green depth hit
      } else if (currentPhase === PosePhase.DESCENDING) {
        strokeColor = '#FBBF24'; // amber go lower
      } else if (currentPhase === PosePhase.REP_COMPLETED) {
        strokeColor = '#34D399';
      }

      // Draw crisp arm line
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.strokeStyle = 'rgba(7, 11, 18, 0.7)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(e.x, e.y);
      ctx.lineTo(w.x, w.y);
      ctx.stroke();

      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(e.x, e.y);
      ctx.lineTo(w.x, w.y);
      ctx.stroke();

      // Joint points
      [s, e, w].forEach((pt, idx) => {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, idx === 1 ? 8 : 6, 0, Math.PI * 2);
        ctx.fillStyle = '#070B12';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = strokeColor;
        ctx.stroke();
      });

      // Angle label beside elbow
      if (angle !== null) {
        const text = `${Math.round(angle)}°`;
        ctx.font = '700 15px "JetBrains Mono", monospace';
        const metrics = ctx.measureText(text);
        const padX = 8;
        const boxW = metrics.width + padX * 2;
        const boxH = 26;
        const bx = e.x + 14;
        const by = e.y - 13;

        ctx.fillStyle = 'rgba(7, 11, 18, 0.85)';
        ctx.beginPath();
        ctx.roundRect(bx, by, boxW, boxH, 8);
        ctx.fill();
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = '#F1F5F9';
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        ctx.fillText(text, bx + boxW / 2, by + boxH / 2 + 0.5);
      }

      ctx.restore();
    },
    [],
  );

  const runDetectionLoop = useCallback(
    (mirrored: boolean) => {
      const detect = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        const landmarker = landmarkerRef.current;

        if (!video || !canvas || !landmarker || !streamRef.current) {
          return;
        }

        if (video.readyState >= 2 && video.currentTime !== lastVideoTimeRef.current) {
          lastVideoTimeRef.current = video.currentTime;

          const rect = video.getBoundingClientRect();
          if (
            canvas.width !== Math.round(rect.width) ||
            canvas.height !== Math.round(rect.height)
          ) {
            canvas.width = Math.max(1, Math.round(rect.width));
            canvas.height = Math.max(1, Math.round(rect.height));
          }

          const nowMs = performance.now();
          let result;
          try {
            result = landmarker.detectForVideo(video, nowMs);
          } catch {
            rafRef.current = requestAnimationFrame(detect);
            return;
          }

          const landmarks = result.landmarks?.[0] as Point2D[] | undefined;
          const arm = landmarks ? selectBestArm(landmarks) : null;
          const rawAngle = arm
            ? calculateAngleDegrees(arm.shoulder, arm.elbow, arm.wrist)
            : null;

          const step = stepPushupStateMachine(
            machineRef.current,
            rawAngle,
            nowMs,
            arm?.side ?? null,
          );
          machineRef.current = step.nextState;

          const ctx = canvas.getContext('2d');
          if (ctx) {
            drawSkeletonOverlay(
              ctx,
              canvas.width,
              canvas.height,
              arm,
              step.nextState.smoothedAngle,
              step.nextState.phase,
              mirrored,
            );
          }

          setLiveAngle(
            step.nextState.smoothedAngle !== null
              ? Math.round(step.nextState.smoothedAngle)
              : null,
          );
          setStatusLabel(step.nextState.status);
          setPhase(step.nextState.phase);

          if (step.reachedBottom) {
            playBottomDepthCue(propsRef.current.soundEnabled);
            triggerVibration(propsRef.current.vibrationEnabled, 18);
          }

          if (step.repIncremented) {
            const nextTotal = propsRef.current.todayPushups + 1;
            const justHitTarget =
              propsRef.current.todayPushups < propsRef.current.target &&
              nextTotal >= propsRef.current.target;

            if (justHitTarget) {
              playMissionCompleteChime(propsRef.current.soundEnabled);
              triggerVibration(propsRef.current.vibrationEnabled, [40, 60, 80]);
            } else {
              playRepSuccessChime(propsRef.current.soundEnabled);
              triggerVibration(propsRef.current.vibrationEnabled, 30);
            }
            propsRef.current.onRepRecorded(nextTotal, justHitTarget);
          }
        }

        rafRef.current = requestAnimationFrame(detect);
      };

      rafRef.current = requestAnimationFrame(detect);
    },
    [drawSkeletonOverlay],
  );

  const startCamera = useCallback(
    async (mode: 'user' | 'environment') => {
      unlockAudio();
      setErrorMsg(null);
      setIsLoading(true);
      setLoadingText('جارٍ تشغيل الكاميرا...');
      stopCameraAndLoop();

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setIsLoading(false);
        setErrorMsg(
          'المتصفح لا يدعم تشغيل الكاميرا أو الاتصال غير آمن (يتطلب HTTPS). يمكنك استخدام زر «تأكيد يدوي» بالأسفل.',
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
        });

        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) {
          stream.getTracks().forEach((t) => t.stop());
          setIsLoading(false);
          return;
        }
        video.srcObject = stream;
        await video.play();

        await ensureLandmarker();

        machineRef.current = createInitialPushupState(propsRef.current.todayPushups);
        setStatusLabel(RepStatusLabel.READY);
        setPhase(PosePhase.WAITING_START);
        setCameraActive(true);
        setIsLoading(false);
        setLoadingText('');

        runDetectionLoop(mode === 'user');
      } catch (err) {
        stopCameraAndLoop();
        setIsLoading(false);
        setLoadingText('');
        const msg = err instanceof Error ? err.message : '';
        if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('denied')) {
          setErrorMsg('تم رفض إذن الكاميرا. اسمح بالوصول من إعدادات المتصفح أو استخدم زر «تأكيد يدوي».');
        } else {
          setErrorMsg('تعذّر تشغيل الكاميرا أو نموذج التتبع حالياً. يمكنك استخدام زر «تأكيد يدوي» للاستمرار.');
        }
      }
    },
    [ensureLandmarker, runDetectionLoop, stopCameraAndLoop],
  );

  const handleToggleCamera = () => {
    if (cameraActive) {
      stopCameraAndLoop();
      setStatusLabel(RepStatusLabel.READY);
    } else {
      startCamera(facingMode);
    }
  };

  const handleSwitchCamera = () => {
    const nextMode = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextMode);
    if (cameraActive) {
      startCamera(nextMode);
    }
  };

  const handleManualConfirm = () => {
    unlockAudio();
    const nextTotal = state.todayPushups + 1;
    const justHitTarget = state.todayPushups < target && nextTotal >= target;

    if (justHitTarget) {
      playMissionCompleteChime(state.settings.soundEnabled);
      triggerVibration(state.settings.vibrationEnabled, [40, 60, 80]);
    } else {
      playRepSuccessChime(state.settings.soundEnabled);
      triggerVibration(state.settings.vibrationEnabled, 25);
    }

    setStatusLabel(RepStatusLabel.GOOD_REP);
    setManualFlash(true);
    window.setTimeout(() => setManualFlash(false), 600);
    onRepRecorded(nextTotal, justHitTarget);
  };

  useEffect(() => {
    return () => {
      stopCameraAndLoop();
      if (landmarkerRef.current) {
        landmarkerRef.current.close();
        landmarkerRef.current = null;
      }
    };
  }, [stopCameraAndLoop]);

  const depthPercent = Math.round(getRepDepthProgress(liveAngle) * 100);

  const statusTone =
    statusLabel === RepStatusLabel.GOOD_REP || phase === PosePhase.BOTTOM_REACHED
      ? 'text-emerald-400'
      : statusLabel === RepStatusLabel.GO_LOWER
        ? 'text-amber-400'
        : statusLabel === RepStatusLabel.PAUSED_FAST
          ? 'text-red-400'
          : 'text-sky-400';

  return (
    <div className="space-y-4 lg:grid lg:grid-cols-12 lg:gap-8 lg:space-y-0 lg:items-start">
      {/* Main Camera Viewport + Minimal Clean HUD */}
      <div className="lg:col-span-8">
        <div
          data-testid="camera-viewport"
          className="relative w-full aspect-[3/4] sm:aspect-[4/3] max-h-[66dvh] overflow-hidden rounded-3xl border border-slate-800/90 bg-[#0B111C]"
        >
          {/* Live Video Element */}
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
              cameraActive ? 'opacity-100' : 'opacity-0'
            } ${facingMode === 'user' ? '-scale-x-100' : ''}`}
          />

          {/* Skeleton Angle Overlay Canvas */}
          <canvas
            ref={canvasRef}
            className="pointer-events-none absolute inset-0 h-full w-full"
          />

          {/* Idle Background & Prompt */}
          {!cameraActive && !isLoading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center bg-gradient-to-b from-[#0E1522] to-[#070B12]">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-sky-400/25 bg-sky-400/10 text-sky-400 mb-4">
                <Camera className="h-7 w-7" aria-hidden="true" />
              </div>
              <h1 className="text-lg font-bold text-slate-100">عدّاد الضغط الذكي</h1>
              <p className="mt-2 max-w-xs text-xs text-slate-400 leading-relaxed">
                ضع الهاتف جانباً بزاوية تُظهر الكتف والكوع والرسغ بوضوح. لا تُحسب العدة إلا بعد النزول تحت 90° ثم الصعود فوق 160°.
              </p>
              {errorMsg && (
                <p
                  role="alert"
                  className="mt-4 max-w-xs rounded-xl border border-red-400/25 bg-red-500/10 px-4 py-2.5 text-xs text-red-300 leading-relaxed"
                >
                  {errorMsg}
                </p>
              )}
              <button
                type="button"
                onClick={handleToggleCamera}
                className="mt-5 inline-flex h-12 items-center gap-2 rounded-xl bg-sky-400 hover:bg-sky-300 px-6 text-sm font-bold text-[#070B12] transition-colors cursor-pointer"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                <span>تشغيل الكاميرا</span>
              </button>
            </div>
          )}

          {/* Loading Overlay */}
          {isLoading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#070B12]/90 backdrop-blur-sm px-6 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-sky-400 mb-3" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-200">{loadingText}</p>
            </div>
          )}

          {/* Top Scrim Overlay Controls */}
          <div className="absolute inset-x-0 top-0 bg-gradient-to-b from-[#070B12]/85 via-[#070B12]/40 to-transparent p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSwitchCamera}
                  aria-label="تبديل الكاميرا الأمامية والخلفية"
                  className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700/70 bg-[#070B12]/70 backdrop-blur-md text-slate-100 hover:border-sky-400/60 transition-colors cursor-pointer"
                >
                  <SwitchCamera className="h-5 w-5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={onToggleSound}
                  aria-label={state.settings.soundEnabled ? 'كتم الصوت' : 'تفعيل الصوت'}
                  className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700/70 bg-[#070B12]/70 backdrop-blur-md text-slate-100 hover:border-sky-400/60 transition-colors cursor-pointer"
                >
                  {state.settings.soundEnabled ? (
                    <Volume2 className="h-5 w-5 text-sky-400" aria-hidden="true" />
                  ) : (
                    <VolumeX className="h-5 w-5 text-slate-400" aria-hidden="true" />
                  )}
                </button>
              </div>

              <div className="flex items-center gap-2">
                {cameraActive && (
                  <button
                    type="button"
                    onClick={handleToggleCamera}
                    aria-label="إيقاف الكاميرا"
                    className="flex h-11 items-center gap-1.5 rounded-xl border border-slate-700/70 bg-[#070B12]/70 backdrop-blur-md px-3.5 text-xs font-semibold text-slate-100 hover:border-red-400/60 hover:text-red-300 transition-colors cursor-pointer"
                  >
                    <CameraOff className="h-4 w-4" aria-hidden="true" />
                    <span>إيقاف</span>
                  </button>
                )}
              </div>
            </div>

            {/* Mission Progress Bar right beneath top controls */}
            <div className="mt-3">
              <div
                role="progressbar"
                aria-valuenow={progressPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="شريط تقدم مهمة الضغط"
                className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800/80"
              >
                <div
                  className={`h-full rounded-full transition-transform duration-200 origin-right ${
                    missionDone ? 'bg-emerald-400' : 'bg-sky-400'
                  }`}
                  style={{ transform: `scaleX(${progressPercent / 100})` }}
                />
              </div>
            </div>
          </div>

          {/* Bottom Scrim HUD: Big Counter + Instant Status + Angle */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#070B12]/92 via-[#070B12]/55 to-transparent p-5">
            <div className="flex items-end justify-between gap-4">
              <div>
                <div className="flex items-baseline gap-2">
                  <span
                    data-testid="rep-count"
                    dir="ltr"
                    className={`inline-block font-mono text-6xl sm:text-7xl font-bold leading-none tabular-nums transition-transform duration-150 ${
                      manualFlash ? 'scale-105 text-emerald-400' : 'text-slate-100'
                    }`}
                  >
                    {reps}
                  </span>
                  <span dir="ltr" className="inline-block font-mono text-lg text-slate-400 tabular-nums">
                    / {target}
                  </span>
                </div>
                <p
                  data-testid="rep-status"
                  className={`mt-2 flex items-center gap-1.5 text-sm font-bold ${statusTone}`}
                >
                  {missionDone ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                      <span className="text-emerald-400">تم إكمال الهدف اليومي</span>
                    </>
                  ) : (
                    <span>{statusLabel}</span>
                  )}
                </p>
              </div>

              <div className="text-left">
                <p className="text-[11px] text-slate-400">زاوية الكوع</p>
                <p dir="ltr" className="font-mono text-2xl font-bold tabular-nums text-slate-100">
                  {liveAngle !== null ? `${liveAngle}°` : '--°'}
                </p>
                {liveAngle !== null && (
                  <p className="text-[11px] text-slate-400 tabular-nums">
                    العمق <span dir="ltr" className="inline-block">{depthPercent}%</span>
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Controls Column (Thumb-Zone Actions on Mobile / Side Panel on Desktop) */}
      <div className="lg:col-span-4 space-y-4">
        {/* Primary Backup Manual Confirm CTA */}
        <button
          type="button"
          onClick={handleManualConfirm}
          className="flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-sky-400 hover:bg-sky-300 active:scale-[0.99] text-[#070B12] text-base font-bold transition-all cursor-pointer"
        >
          <Hand className="h-5 w-5" aria-hidden="true" />
          <span>تأكيد يدوي (+1 عدة)</span>
        </button>

        {/* Target Selector & Reset */}
        <div className="rounded-2xl border border-slate-800/80 bg-[#0E1522] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-100">هدف اليوم</h2>
            <span className="text-xs tabular-nums text-sky-400">
              <span dir="ltr" className="inline-block font-mono">
                {reps} / {target}
              </span>{' '}
              عدة
            </span>
          </div>

          <div
            role="group"
            aria-label="اختيار عدد العدّات المستهدف"
            className="grid grid-cols-5 gap-1.5"
          >
            {TARGET_PRESETS.map((preset) => {
              const active = target === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onChangeTarget(preset)}
                  className={`h-11 rounded-xl font-mono text-sm font-bold tabular-nums transition-colors cursor-pointer ${
                    active
                      ? 'bg-sky-400 text-[#070B12]'
                      : 'bg-[#070B12] text-slate-400 border border-slate-800 hover:text-slate-100'
                  }`}
                >
                  {preset}
                </button>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
            <span>شرط احتساب العدة</span>
            <span className="tabular-nums text-slate-300">
              <span dir="ltr" className="inline-block font-mono">&lt;{PUSHUP_THRESHOLDS.DOWN_ANGLE}°</span>
              {' ثم '}
              <span dir="ltr" className="inline-block font-mono">&gt;{PUSHUP_THRESHOLDS.UP_ANGLE}°</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              machineRef.current = createInitialPushupState(0);
              setStatusLabel(RepStatusLabel.READY);
              onResetSessionReps();
            }}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-700/80 hover:bg-slate-800/60 text-xs font-semibold text-slate-300 transition-colors cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>تصفير عدّات اليوم</span>
          </button>
        </div>

        <p className="text-xs text-slate-500 leading-relaxed px-1">
          عند الوصول إلى الهدف اليومي تُكمل مهمة «التمرين الرياضي» تلقائياً وتُضاف نقاط XP لحسابك.
        </p>
      </div>
    </div>
  );
}
