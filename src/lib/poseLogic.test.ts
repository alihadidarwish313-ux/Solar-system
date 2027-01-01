import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAngleDegrees,
  createInitialPushupState,
  getRepDepthProgress,
  selectBestArm,
  stepPushupStateMachine,
} from './poseLogic';
import { PosePhase, RepStatusLabel } from '../types';

test('calculateAngleDegrees computes exact geometric angles', () => {
  // 90 degrees elbow bend
  const rightAngle = calculateAngleDegrees(
    { x: 0, y: 1 },
    { x: 0, y: 0 },
    { x: 1, y: 0 },
  );
  assert.ok(rightAngle !== null && Math.abs(rightAngle - 90) < 0.01);

  // 180 degrees straight arm
  const straight = calculateAngleDegrees(
    { x: -1, y: 0 },
    { x: 0, y: 0 },
    { x: 1, y: 0 },
  );
  assert.ok(straight !== null && Math.abs(straight - 180) < 0.01);

  // Degenerate zero-length vector returns null
  assert.equal(
    calculateAngleDegrees({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 }),
    null,
  );
});

test('selectBestArm chooses side with higher average visibility and rejects low visibility', () => {
  const makeLandmarks = (leftVis: number, rightVis: number) => {
    const arr = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.1 }));
    arr[11] = { x: 0.2, y: 0.2, visibility: leftVis };
    arr[13] = { x: 0.2, y: 0.4, visibility: leftVis };
    arr[15] = { x: 0.2, y: 0.6, visibility: leftVis };
    arr[12] = { x: 0.8, y: 0.2, visibility: rightVis };
    arr[14] = { x: 0.8, y: 0.4, visibility: rightVis };
    arr[16] = { x: 0.8, y: 0.6, visibility: rightVis };
    return arr;
  };

  assert.equal(selectBestArm(makeLandmarks(0.2, 0.3)), null);
  assert.equal(selectBestArm(makeLandmarks(0.9, 0.5))?.side, 'left');
  assert.equal(selectBestArm(makeLandmarks(0.6, 0.95))?.side, 'right');
});

test('strict state machine counts exactly one rep for full >160 -> <90 -> >160 cycle', () => {
  let state = createInitialPushupState(0);
  const opts = { alpha: 1, minDownFrames: 2, minUpFrames: 2, minRepDurationMs: 500, minRepCooldownMs: 400 };

  // Start locked out > 160°
  let res = stepPushupStateMachine(state, 170, 0, 'right', opts);
  state = res.nextState;
  res = stepPushupStateMachine(state, 172, 100, 'right', opts);
  state = res.nextState;
  assert.equal(state.phase, PosePhase.READY);
  assert.equal(state.reps, 0);

  // Start descending
  res = stepPushupStateMachine(state, 130, 200, 'right', opts);
  state = res.nextState;
  assert.equal(state.phase, PosePhase.DESCENDING);
  assert.equal(state.status, RepStatusLabel.GO_LOWER);

  // Hit depth < 90° for 2 consecutive frames
  res = stepPushupStateMachine(state, 82, 400, 'right', opts);
  state = res.nextState;
  assert.equal(res.reachedBottom, false);
  res = stepPushupStateMachine(state, 78, 500, 'right', opts);
  state = res.nextState;
  assert.equal(res.reachedBottom, true);
  assert.equal(state.phase, PosePhase.BOTTOM_REACHED);
  assert.equal(state.status, RepStatusLabel.PUSH_UP);

  // Ascend past 160° for 2 consecutive frames with valid duration (900ms - 200ms = 700ms >= 500ms)
  res = stepPushupStateMachine(state, 165, 800, 'right', opts);
  state = res.nextState;
  assert.equal(res.repIncremented, false);
  res = stepPushupStateMachine(state, 168, 900, 'right', opts);
  state = res.nextState;
  assert.equal(res.repIncremented, true);
  assert.equal(state.reps, 1);
  assert.equal(state.status, RepStatusLabel.GOOD_REP);
});

test('shallow rep (stops at 95 degrees) does NOT count', () => {
  let state = createInitialPushupState(0);
  const opts = { alpha: 1, minDownFrames: 2, minUpFrames: 2, minRepDurationMs: 500, minRepCooldownMs: 400 };

  state = stepPushupStateMachine(state, 170, 0, 'left', opts).nextState;
  state = stepPushupStateMachine(state, 170, 100, 'left', opts).nextState;
  state = stepPushupStateMachine(state, 120, 200, 'left', opts).nextState;
  state = stepPushupStateMachine(state, 95, 400, 'left', opts).nextState;
  state = stepPushupStateMachine(state, 92, 500, 'left', opts).nextState;
  state = stepPushupStateMachine(state, 170, 900, 'left', opts).nextState;
  const res = stepPushupStateMachine(state, 170, 1000, 'left', opts);

  assert.equal(res.repIncremented, false);
  assert.equal(res.nextState.reps, 0);
});

test('abnormally fast bounce rep is rejected', () => {
  let state = createInitialPushupState(0);
  const opts = { alpha: 1, minDownFrames: 2, minUpFrames: 2, minRepDurationMs: 550, minRepCooldownMs: 450 };

  state = stepPushupStateMachine(state, 170, 0, 'left', opts).nextState;
  state = stepPushupStateMachine(state, 170, 50, 'left', opts).nextState;
  state = stepPushupStateMachine(state, 130, 100, 'left', opts).nextState;
  state = stepPushupStateMachine(state, 80, 150, 'left', opts).nextState;
  state = stepPushupStateMachine(state, 80, 200, 'left', opts).nextState;
  state = stepPushupStateMachine(state, 170, 250, 'left', opts).nextState;
  const res = stepPushupStateMachine(state, 170, 300, 'left', opts); // only 200ms elapsed

  assert.equal(res.repIncremented, false);
  assert.equal(res.nextState.reps, 0);
  assert.equal(res.nextState.status, RepStatusLabel.PAUSED_FAST);
});

test('getRepDepthProgress clamps between 0 (top 160+) and 1 (bottom 90-)', () => {
  assert.equal(getRepDepthProgress(null), 0);
  assert.equal(getRepDepthProgress(175), 0);
  assert.equal(getRepDepthProgress(160), 0);
  assert.equal(getRepDepthProgress(125), 0.5);
  assert.equal(getRepDepthProgress(90), 1);
  assert.equal(getRepDepthProgress(60), 1);
});
