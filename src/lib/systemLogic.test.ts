import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyXpDelta,
  createInitialState,
  ensureCurrentDayState,
  getDailySkillPair,
  getRankForLevel,
  getXpForNextLevel,
  toggleQuestCompletion,
} from './systemLogic';
import { Rank } from '../types';

test('rank progression starts at E and scales cleanly to S', () => {
  assert.equal(getRankForLevel(1), Rank.E);
  assert.equal(getRankForLevel(3), Rank.E);
  assert.equal(getRankForLevel(4), Rank.D);
  assert.equal(getRankForLevel(9), Rank.C);
  assert.equal(getRankForLevel(15), Rank.B);
  assert.equal(getRankForLevel(22), Rank.A);
  assert.equal(getRankForLevel(30), Rank.S);
});

test('applyXpDelta handles single and multi-level ups and safe undo', () => {
  assert.equal(getXpForNextLevel(1), 100);
  assert.equal(getXpForNextLevel(2), 150);

  // Level 1 (0xp) + 275xp -> Level 2 needs 150 -> reaches Level 3 with 25xp
  const up = applyXpDelta(1, 0, 0, 275);
  assert.equal(up.level, 3);
  assert.equal(up.currentXp, 25);
  assert.equal(up.totalXp, 275);
  assert.equal(up.leveledUp, true);

  // Undo 275xp returns cleanly to Level 1 (0xp)
  const down = applyXpDelta(up.level, up.currentXp, up.totalXp, -275);
  assert.equal(down.level, 1);
  assert.equal(down.currentXp, 0);
  assert.equal(down.totalXp, 0);
});

test('initial state includes all 6 requested default daily quests', () => {
  const state = createInitialState('2026-12-31');
  assert.equal(state.quests.length, 6);
  const titles = state.quests.map((q) => q.title).join(' ');
  assert.ok(titles.includes('صلاة الصبح'));
  assert.ok(titles.includes('دروس الصف السابع أونلاين'));
  assert.ok(titles.includes('Digital Smile Network'));
  assert.ok(titles.includes('مهارة اليوم'));
  assert.ok(titles.includes('التمرين الرياضي'));
  assert.ok(titles.includes('إبعاد الهاتف والنوم'));

  const workout = state.quests.find((q) => q.linkedToCamera);
  assert.ok(workout);
  assert.equal(workout?.targetReps, 20);
});

test('daily skill pair rotates deterministically by day', () => {
  const day1 = getDailySkillPair('2026-12-30');
  const day2 = getDailySkillPair('2026-12-31');
  assert.equal(day1.length, 2);
  assert.notEqual(day1[0], day1[1]);
  assert.notDeepEqual(day1, day2);
});

test('toggleQuestCompletion updates XP, streak, and category stats', () => {
  let state = createInitialState('2026-12-30');
  const res1 = toggleQuestCompletion(state, 'q-fajr', '2026-12-30');
  state = res1.state;
  assert.equal(state.streak, 1);
  assert.equal(state.totalXp, 35);
  assert.equal(state.totalQuestsCompleted, 1);

  // Completing second quest on same day keeps streak = 1
  const res2 = toggleQuestCompletion(state, 'q-school', '2026-12-30');
  state = res2.state;
  assert.equal(state.streak, 1);
  assert.equal(state.totalXp, 80);
  assert.equal(state.totalQuestsCompleted, 2);

  // Advance to next day -> auto reset preserves streak = 1, archives history
  const nextDay = ensureCurrentDayState(state, '2026-12-31');
  assert.equal(nextDay.didReset, true);
  assert.equal(nextDay.state.streak, 1);
  assert.equal(nextDay.state.history.length, 1);
  assert.equal(nextDay.state.history[0].completedQuests, 2);
  assert.equal(nextDay.state.quests.every((q) => !q.completed), true);

  // Completing a quest on consecutive day increments streak to 2
  const res3 = toggleQuestCompletion(nextDay.state, 'q-fajr', '2026-12-31');
  assert.equal(res3.state.streak, 2);
  assert.equal(res3.state.bestStreak, 2);
});

test('skipping a day breaks streak on auto reset', () => {
  let state = createInitialState('2026-12-28');
  state = toggleQuestCompletion(state, 'q-fajr', '2026-12-28').state;
  assert.equal(state.streak, 1);

  const jumped = ensureCurrentDayState(state, '2026-12-31');
  assert.equal(jumped.didReset, true);
  assert.equal(jumped.state.streak, 0);
});
