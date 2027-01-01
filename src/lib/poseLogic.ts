import {
  Point2D,
  PosePhase,
  PushupMachineState,
  PushupStepResult,
  RepStatusLabel,
} from '../types';

export const POSE_LANDMARK = {
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
} as const;

export const PUSHUP_THRESHOLDS = {
  /** Elbow angle must drop strictly below this angle (degrees) to confirm bottom depth */
  DOWN_ANGLE: 90,
  /** Elbow angle must rise strictly above this angle (degrees) to confirm full lockout */
  UP_ANGLE: 160,
  /** Angle below this shows user they have started descending and need more depth */
  DESCEND_HINT_ANGLE: 145,
  /** Minimum joint visibility required before trusting angle measurement */
  MIN_VISIBILITY: 0.45,
  /** Consecutive frames required to confirm bottom (< 90°) to filter single-frame noise */
  MIN_DOWN_FRAMES: 2,
  /** Consecutive frames required to confirm top (> 160°) to filter single-frame noise */
  MIN_UP_FRAMES: 2,
  /** Minimum duration in milliseconds from descending/ready to completion to block rapid glitches */
  MIN_REP_DURATION_MS: 550,
  /** Minimum cooldown between consecutive counted reps */
  MIN_REP_COOLDOWN_MS: 450,
  /** Exponential moving average weight for new angle readings (higher = snappier) */
  EMA_ALPHA: 0.42,
  /** Duration the "عدة صحيحة" status remains shown after completing a rep */
  FEEDBACK_DURATION_MS: 1100,
} as const;

export function calculateAngleDegrees(
  a: Point2D,
  b: Point2D,
  c: Point2D,
): number | null {
  const baX = a.x - b.x;
  const baY = a.y - b.y;
  const bcX = c.x - b.x;
  const bcY = c.y - b.y;

  const magBA = Math.hypot(baX, baY);
  const magBC = Math.hypot(bcX, bcY);

  if (magBA < 1e-6 || magBC < 1e-6) {
    return null;
  }

  const dot = baX * bcX + baY * bcY;
  const cosAngle = Math.max(-1, Math.min(1, dot / (magBA * magBC)));
  const radians = Math.acos(cosAngle);
  return (radians * 180) / Math.PI;
}

export interface SelectedArm {
  side: 'left' | 'right';
  shoulder: Point2D;
  elbow: Point2D;
  wrist: Point2D;
  avgVisibility: number;
}

export function selectBestArm(landmarks: Point2D[]): SelectedArm | null {
  if (!landmarks || landmarks.length < 17) return null;

  const leftS = landmarks[POSE_LANDMARK.LEFT_SHOULDER];
  const leftE = landmarks[POSE_LANDMARK.LEFT_ELBOW];
  const leftW = landmarks[POSE_LANDMARK.LEFT_WRIST];

  const rightS = landmarks[POSE_LANDMARK.RIGHT_SHOULDER];
  const rightE = landmarks[POSE_LANDMARK.RIGHT_ELBOW];
  const rightW = landmarks[POSE_LANDMARK.RIGHT_WRIST];

  const leftVis =
    ((leftS?.visibility ?? 1) + (leftE?.visibility ?? 1) + (leftW?.visibility ?? 1)) / 3;
  const rightVis =
    ((rightS?.visibility ?? 1) + (rightE?.visibility ?? 1) + (rightW?.visibility ?? 1)) / 3;

  const leftValid =
    Boolean(leftS && leftE && leftW) && leftVis >= PUSHUP_THRESHOLDS.MIN_VISIBILITY;
  const rightValid =
    Boolean(rightS && rightE && rightW) && rightVis >= PUSHUP_THRESHOLDS.MIN_VISIBILITY;

  if (!leftValid && !rightValid) {
    return null;
  }

  if (leftValid && (!rightValid || leftVis >= rightVis)) {
    return {
      side: 'left',
      shoulder: leftS,
      elbow: leftE,
      wrist: leftW,
      avgVisibility: leftVis,
    };
  }

  return {
    side: 'right',
    shoulder: rightS,
    elbow: rightE,
    wrist: rightW,
    avgVisibility: rightVis,
  };
}

export function smoothAngle(prev: number | null, next: number, alpha: number = PUSHUP_THRESHOLDS.EMA_ALPHA): number {
  if (prev === null || Number.isNaN(prev)) return next;
  return prev + alpha * (next - prev);
}

export function createInitialPushupState(initialReps = 0): PushupMachineState {
  return {
    phase: PosePhase.WAITING_START,
    reps: initialReps,
    smoothedAngle: null,
    rawAngle: null,
    status: RepStatusLabel.READY,
    downHoldFrames: 0,
    upHoldFrames: 0,
    cycleStartMs: null,
    lastRepMs: 0,
    feedbackUntilMs: 0,
    activeSide: null,
    minAngleInRep: null,
  };
}

/**
 * Pure strict push-up state machine:
 * 1) Requires starting position (> 160° lockout) before arming a rep.
 * 2) Transitions to BOTTOM_REACHED only after dropping strictly below 90° for MIN_DOWN_FRAMES.
 * 3) Counts +1 rep ONLY after rising strictly above 160° for MIN_UP_FRAMES AND passing minimum rep timing.
 */
export function stepPushupStateMachine(
  state: PushupMachineState,
  angleDeg: number | null,
  nowMs: number,
  side: 'left' | 'right' | null = state.activeSide,
  options?: {
    minDownFrames?: number;
    minUpFrames?: number;
    minRepDurationMs?: number;
    minRepCooldownMs?: number;
    alpha?: number;
  },
): PushupStepResult {
  const minDownFrames = options?.minDownFrames ?? PUSHUP_THRESHOLDS.MIN_DOWN_FRAMES;
  const minUpFrames = options?.minUpFrames ?? PUSHUP_THRESHOLDS.MIN_UP_FRAMES;
  const minRepDurationMs = options?.minRepDurationMs ?? PUSHUP_THRESHOLDS.MIN_REP_DURATION_MS;
  const minRepCooldownMs = options?.minRepCooldownMs ?? PUSHUP_THRESHOLDS.MIN_REP_COOLDOWN_MS;
  const alpha = options?.alpha ?? PUSHUP_THRESHOLDS.EMA_ALPHA;

  if (angleDeg === null || !Number.isFinite(angleDeg)) {
    return {
      nextState: {
        ...state,
        rawAngle: null,
        downHoldFrames: 0,
        upHoldFrames: 0,
        status:
          nowMs < state.feedbackUntilMs ? RepStatusLabel.GOOD_REP : RepStatusLabel.NO_BODY,
      },
      repIncremented: false,
      reachedBottom: false,
    };
  }

  const smoothed = smoothAngle(state.smoothedAngle, angleDeg, alpha);
  let phase = state.phase;
  let reps = state.reps;
  let downHoldFrames = state.downHoldFrames;
  let upHoldFrames = state.upHoldFrames;
  let cycleStartMs = state.cycleStartMs;
  let lastRepMs = state.lastRepMs;
  let feedbackUntilMs = state.feedbackUntilMs;
  let minAngleInRep = state.minAngleInRep;
  let repIncremented = false;
  let reachedBottom = false;
  let status = state.status;

  if (smoothed < PUSHUP_THRESHOLDS.DOWN_ANGLE) {
    downHoldFrames += 1;
    upHoldFrames = 0;
  } else if (smoothed > PUSHUP_THRESHOLDS.UP_ANGLE) {
    upHoldFrames += 1;
    downHoldFrames = 0;
  } else {
    downHoldFrames = 0;
    upHoldFrames = 0;
  }

  switch (phase) {
    case PosePhase.WAITING_START: {
      if (upHoldFrames >= minUpFrames) {
        phase = PosePhase.READY;
        status = RepStatusLabel.READY;
        minAngleInRep = smoothed;
      } else if (smoothed < PUSHUP_THRESHOLDS.DESCEND_HINT_ANGLE) {
        status = RepStatusLabel.PUSH_UP;
      } else {
        status = RepStatusLabel.READY;
      }
      break;
    }

    case PosePhase.READY:
    case PosePhase.REP_COMPLETED: {
      if (smoothed < PUSHUP_THRESHOLDS.DESCEND_HINT_ANGLE) {
        phase = PosePhase.DESCENDING;
        cycleStartMs = nowMs;
        minAngleInRep = smoothed;
        status = RepStatusLabel.GO_LOWER;
      } else {
        status =
          nowMs < feedbackUntilMs ? RepStatusLabel.GOOD_REP : RepStatusLabel.READY;
      }
      break;
    }

    case PosePhase.DESCENDING: {
      if (minAngleInRep === null || smoothed < minAngleInRep) {
        minAngleInRep = smoothed;
      }

      if (downHoldFrames >= minDownFrames) {
        phase = PosePhase.BOTTOM_REACHED;
        reachedBottom = true;
        status = RepStatusLabel.PUSH_UP;
      } else if (upHoldFrames >= minUpFrames) {
        // User returned to top without reaching < 90° — reset cleanly without counting
        phase = PosePhase.READY;
        cycleStartMs = null;
        minAngleInRep = smoothed;
        status = RepStatusLabel.READY;
      } else {
        status = RepStatusLabel.GO_LOWER;
      }
      break;
    }

    case PosePhase.BOTTOM_REACHED:
    case PosePhase.ASCENDING: {
      if (minAngleInRep === null || smoothed < minAngleInRep) {
        minAngleInRep = smoothed;
      }

      if (smoothed > PUSHUP_THRESHOLDS.DOWN_ANGLE && upHoldFrames < minUpFrames) {
        phase = PosePhase.ASCENDING;
        status = RepStatusLabel.PUSH_UP;
      } else if (upHoldFrames >= minUpFrames) {
        const repDuration = cycleStartMs !== null ? nowMs - cycleStartMs : minRepDurationMs;
        const sinceLastRep = lastRepMs > 0 ? nowMs - lastRepMs : minRepCooldownMs;

        if (repDuration >= minRepDurationMs && sinceLastRep >= minRepCooldownMs) {
          reps += 1;
          repIncremented = true;
          phase = PosePhase.REP_COMPLETED;
          lastRepMs = nowMs;
          feedbackUntilMs = nowMs + PUSHUP_THRESHOLDS.FEEDBACK_DURATION_MS;
          status = RepStatusLabel.GOOD_REP;
        } else {
          // Reject abnormally fast bounce to prevent false reps
          phase = PosePhase.READY;
          status = RepStatusLabel.PAUSED_FAST;
        }
        cycleStartMs = null;
        minAngleInRep = smoothed;
      } else {
        status = RepStatusLabel.PUSH_UP;
      }
      break;
    }
  }

  return {
    nextState: {
      phase,
      reps,
      smoothedAngle: smoothed,
      rawAngle: angleDeg,
      status,
      downHoldFrames,
      upHoldFrames,
      cycleStartMs,
      lastRepMs,
      feedbackUntilMs,
      activeSide: side,
      minAngleInRep,
    },
    repIncremented,
    reachedBottom,
  };
}

/**
 * Compute normalized progress 0..1 between top (160°) and bottom (90°)
 */
export function getRepDepthProgress(angleDeg: number | null): number {
  if (angleDeg === null) return 0;
  const clamped = Math.max(
    PUSHUP_THRESHOLDS.DOWN_ANGLE,
    Math.min(PUSHUP_THRESHOLDS.UP_ANGLE, angleDeg),
  );
  return (
    (PUSHUP_THRESHOLDS.UP_ANGLE - clamped) /
    (PUSHUP_THRESHOLDS.UP_ANGLE - PUSHUP_THRESHOLDS.DOWN_ANGLE)
  );
}
