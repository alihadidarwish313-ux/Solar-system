import {
  DayRecord,
  Quest,
  QuestCategory,
  Rank,
  SystemSettings,
  SystemState,
} from '../types';

export const STORAGE_KEY = 'solo_system_ar_state_v1';
export const STATE_VERSION = 1;

export const DEFAULT_SKILLS_POOL: string[] = [
  'القراءة المركّزة (20 دقيقة)',
  'مراجعة لغة إنجليزية',
  'تصميم واجهة أو رسم تخطيطي',
  'برمجة أو منطق حل المشكلات',
  'الكتابة والتلخيص اليومي',
  'تطوير مهارات التواصل',
];

export const CATEGORY_LABELS: Record<QuestCategory, string> = {
  [QuestCategory.SPIRITUAL]: 'روحاني',
  [QuestCategory.STUDY]: 'دراسة',
  [QuestCategory.PROJECT]: 'مشاريع',
  [QuestCategory.SKILL]: 'مهارات',
  [QuestCategory.FITNESS]: 'لياقة',
  [QuestCategory.SLEEP]: 'نوم',
  [QuestCategory.CUSTOM]: 'إضافية',
};

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDayIndexFromKey(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return Math.floor(Date.UTC(y, (m || 1) - 1, d || 1) / 86_400_000);
}

export function getDailySkillPair(
  dateKey: string,
  skillsPool: string[] = DEFAULT_SKILLS_POOL,
): [string, string] {
  const pool = skillsPool.length >= 2 ? skillsPool : DEFAULT_SKILLS_POOL;
  const dayIdx = Math.abs(getDayIndexFromKey(dateKey));
  const firstIdx = (dayIdx * 2) % pool.length;
  const secondIdx = (firstIdx + 1) % pool.length;
  return [pool[firstIdx], pool[secondIdx]];
}

export function getXpForNextLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return 100 + (safeLevel - 1) * 50;
}

export function getRankForLevel(level: number): Rank {
  if (level >= 30) return Rank.S;
  if (level >= 22) return Rank.A;
  if (level >= 15) return Rank.B;
  if (level >= 9) return Rank.C;
  if (level >= 4) return Rank.D;
  return Rank.E;
}

export const RANK_TITLES: Record<Rank, string> = {
  [Rank.E]: 'صياد مبتدئ',
  [Rank.D]: 'صياد متدرب',
  [Rank.C]: 'صياد منضبط',
  [Rank.B]: 'صياد متقدم',
  [Rank.A]: 'صياد نخبة',
  [Rank.S]: 'سيد الالتزام',
};

export function applyXpDelta(
  currentLevel: number,
  currentXp: number,
  totalXp: number,
  delta: number,
): { level: number; currentXp: number; totalXp: number; leveledUp: boolean } {
  let lvl = Math.max(1, Math.floor(currentLevel));
  let xp = Math.floor(currentXp) + Math.floor(delta);
  const nextTotal = Math.max(0, Math.floor(totalXp) + Math.floor(delta));
  let leveledUp = false;

  if (delta >= 0) {
    let needed = getXpForNextLevel(lvl);
    while (xp >= needed) {
      xp -= needed;
      lvl += 1;
      leveledUp = true;
      needed = getXpForNextLevel(lvl);
    }
  } else {
    while (xp < 0 && lvl > 1) {
      lvl -= 1;
      xp += getXpForNextLevel(lvl);
    }
    if (xp < 0) xp = 0;
  }

  return {
    level: lvl,
    currentXp: xp,
    totalXp: nextTotal,
    leveledUp,
  };
}

export function createDefaultQuests(
  dateKey: string,
  pushupTarget = 20,
  skillsPool: string[] = DEFAULT_SKILLS_POOL,
): Quest[] {
  const [skillA, skillB] = getDailySkillPair(dateKey, skillsPool);
  return [
    {
      id: 'q-fajr',
      title: 'صلاة الصبح ودعاء العهد القصير',
      timeLabel: '5:00 ص',
      subtitle: 'بداية هادئة وثابتة لليوم',
      category: QuestCategory.SPIRITUAL,
      xp: 35,
      completed: false,
      isDefault: true,
    },
    {
      id: 'q-school',
      title: 'دروس الصف السابع أونلاين',
      timeLabel: '9:30 ص',
      subtitle: 'حضور وتركيز وتدوين النقاط المهمة',
      category: QuestCategory.STUDY,
      xp: 45,
      completed: false,
      isDefault: true,
    },
    {
      id: 'q-dsn',
      title: 'العمل على Digital Smile Network',
      timeLabel: '1:30 م',
      subtitle: 'تقدّم ملموس في المشروع اليوم',
      category: QuestCategory.PROJECT,
      xp: 50,
      completed: false,
      isDefault: true,
    },
    {
      id: 'q-skill',
      title: 'مهارة اليوم',
      timeLabel: '3:30 م',
      subtitle: `${skillA} · ${skillB}`,
      category: QuestCategory.SKILL,
      xp: 30,
      completed: false,
      isDefault: true,
    },
    {
      id: 'q-workout',
      title: 'التمرين الرياضي',
      timeLabel: '5:00 م',
      subtitle: `تمرين ضغط بالكاميرا — الهدف ${pushupTarget} عدة`,
      category: QuestCategory.FITNESS,
      xp: 60,
      completed: false,
      isDefault: true,
      linkedToCamera: true,
      targetReps: pushupTarget,
    },
    {
      id: 'q-sleep',
      title: 'إبعاد الهاتف والنوم',
      timeLabel: '11:00 م',
      subtitle: 'نوم مبكر لاستعادة الطاقة ليوم الغد',
      category: QuestCategory.SLEEP,
      xp: 30,
      completed: false,
      isDefault: true,
    },
  ];
}

export function createEmptyCategoryCounts(): Record<QuestCategory, number> {
  return {
    [QuestCategory.SPIRITUAL]: 0,
    [QuestCategory.STUDY]: 0,
    [QuestCategory.PROJECT]: 0,
    [QuestCategory.SKILL]: 0,
    [QuestCategory.FITNESS]: 0,
    [QuestCategory.SLEEP]: 0,
    [QuestCategory.CUSTOM]: 0,
  };
}

export function createInitialState(dateKey: string = getLocalDateKey()): SystemState {
  const settings: SystemSettings = {
    hunterName: 'الصياد',
    dailyPushupTarget: 20,
    soundEnabled: true,
    vibrationEnabled: true,
    autoResetDaily: true,
    customSkills: [...DEFAULT_SKILLS_POOL],
  };

  return {
    version: STATE_VERSION,
    lastActiveDate: dateKey,
    level: 1,
    currentXp: 0,
    totalXp: 0,
    streak: 0,
    bestStreak: 0,
    lastCompletedAllDate: null,
    lastActiveDayHadProgress: null,
    totalPushups: 0,
    todayPushups: 0,
    totalQuestsCompleted: 0,
    categoryCounts: createEmptyCategoryCounts(),
    quests: createDefaultQuests(dateKey, settings.dailyPushupTarget, settings.customSkills),
    history: [],
    settings,
  };
}

export function calculateTodayXp(quests: Quest[]): number {
  return quests.reduce((sum, q) => (q.completed ? sum + q.xp : sum), 0);
}

/**
 * Checks if a new calendar day has arrived.
 * If so, archives yesterday's summary, updates streak continuity, resets quest completion flags,
 * resets today's push-ups, and rotates the 2 daily skills cleanly.
 */
export function ensureCurrentDayState(
  state: SystemState,
  todayKey: string = getLocalDateKey(),
): { state: SystemState; didReset: boolean } {
  if (!state.settings.autoResetDaily || state.lastActiveDate === todayKey) {
    return { state, didReset: false };
  }

  const prevDateIdx = getDayIndexFromKey(state.lastActiveDate);
  const todayIdx = getDayIndexFromKey(todayKey);
  const daysElapsed = todayIdx - prevDateIdx;

  // Guard against clock jumping backwards
  if (daysElapsed <= 0) {
    return { state, didReset: false };
  }

  const prevCompleted = state.quests.filter((q) => q.completed).length;
  const prevXp = calculateTodayXp(state.quests);
  const prevRecord: DayRecord = {
    date: state.lastActiveDate,
    completedQuests: prevCompleted,
    totalQuests: state.quests.length,
    xpEarned: prevXp,
    pushups: state.todayPushups,
  };

  // Merge history keeping last 30 days
  const filteredHistory = state.history.filter((h) => h.date !== state.lastActiveDate);
  const updatedHistory = [...filteredHistory, prevRecord].slice(-30);

  // Streak breaks if user skipped >= 2 days, or if previous day had zero completed quests
  let nextStreak = state.streak;
  if (daysElapsed > 1 || (daysElapsed === 1 && prevCompleted === 0)) {
    nextStreak = 0;
  }

  const [skillA, skillB] = getDailySkillPair(todayKey, state.settings.customSkills);

  const resetQuests = state.quests.map((q) => {
    if (q.id === 'q-skill') {
      return {
        ...q,
        completed: false,
        subtitle: `${skillA} · ${skillB}`,
      };
    }
    return {
      ...q,
      completed: false,
    };
  });

  return {
    didReset: true,
    state: {
      ...state,
      lastActiveDate: todayKey,
      todayPushups: 0,
      streak: nextStreak,
      quests: resetQuests,
      history: updatedHistory,
    },
  };
}

export function toggleQuestCompletion(
  state: SystemState,
  questId: string,
  todayKey: string = getLocalDateKey(),
): { state: SystemState; xpDelta: number; leveledUp: boolean } {
  const quest = state.quests.find((q) => q.id === questId);
  if (!quest) {
    return { state, xpDelta: 0, leveledUp: false };
  }

  const nextCompleted = !quest.completed;
  const xpDelta = nextCompleted ? quest.xp : -quest.xp;
  const updatedQuests = state.quests.map((q) =>
    q.id === questId ? { ...q, completed: nextCompleted } : q,
  );

  const xpResult = applyXpDelta(state.level, state.currentXp, state.totalXp, xpDelta);
  const categoryCounts = { ...state.categoryCounts };
  categoryCounts[quest.category] = Math.max(
    0,
    (categoryCounts[quest.category] ?? 0) + (nextCompleted ? 1 : -1),
  );

  const totalQuestsCompleted = Math.max(
    0,
    state.totalQuestsCompleted + (nextCompleted ? 1 : -1),
  );

  const completedTodayCount = updatedQuests.filter((q) => q.completed).length;
  let nextStreak = state.streak;
  let nextBestStreak = state.bestStreak;
  let lastActiveDayHadProgress = state.lastActiveDayHadProgress;

  // Increment streak on the first completed quest of a new day
  if (nextCompleted && completedTodayCount >= 1 && lastActiveDayHadProgress !== todayKey) {
    const yesterdayKeyDiff = lastActiveDayHadProgress
      ? getDayIndexFromKey(todayKey) - getDayIndexFromKey(lastActiveDayHadProgress)
      : null;
    if (yesterdayKeyDiff === 1) {
      nextStreak = state.streak + 1;
    } else {
      nextStreak = 1;
    }
    lastActiveDayHadProgress = todayKey;
    if (nextStreak > nextBestStreak) {
      nextBestStreak = nextStreak;
    }
  } else if (!nextCompleted && completedTodayCount === 0 && lastActiveDayHadProgress === todayKey) {
    // Undo today's streak credit if user unchecked all quests today
    nextStreak = Math.max(0, state.streak - 1);
    lastActiveDayHadProgress = null;
  }

  const allDoneToday =
    updatedQuests.length > 0 && updatedQuests.every((q) => q.completed);

  return {
    xpDelta,
    leveledUp: xpResult.leveledUp,
    state: {
      ...state,
      level: xpResult.level,
      currentXp: xpResult.currentXp,
      totalXp: xpResult.totalXp,
      streak: nextStreak,
      bestStreak: nextBestStreak,
      lastActiveDayHadProgress,
      lastCompletedAllDate: allDoneToday ? todayKey : state.lastCompletedAllDate,
      totalQuestsCompleted,
      categoryCounts,
      quests: updatedQuests,
    },
  };
}

export function resetDayProgress(
  state: SystemState,
  todayKey: string = getLocalDateKey(),
): SystemState {
  const [skillA, skillB] = getDailySkillPair(todayKey, state.settings.customSkills);
  const resetQuests = state.quests.map((q) => ({
    ...q,
    completed: false,
    subtitle: q.id === 'q-skill' ? `${skillA} · ${skillB}` : q.subtitle,
  }));

  return {
    ...state,
    todayPushups: 0,
    quests: resetQuests,
  };
}

export function buildLast7DaysHistory(state: SystemState): DayRecord[] {
  const todayKey = state.lastActiveDate;
  const todayIdx = getDayIndexFromKey(todayKey);
  const byDate = new Map(state.history.map((r) => [r.date, r]));

  const days: DayRecord[] = [];
  for (let offset = 6; offset >= 1; offset--) {
    const d = new Date((todayIdx - offset) * 86_400_000);
    const key = getLocalDateKey(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    days.push(
      byDate.get(key) ?? {
        date: key,
        completedQuests: 0,
        totalQuests: state.quests.length,
        xpEarned: 0,
        pushups: 0,
      },
    );
  }

  days.push({
    date: todayKey,
    completedQuests: state.quests.filter((q) => q.completed).length,
    totalQuests: state.quests.length,
    xpEarned: calculateTodayXp(state.quests),
    pushups: state.todayPushups,
  });

  return days;
}

export function getArabicShortWeekday(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, d || 1);
  const names = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
  return names[date.getDay()] ?? '';
}

export function loadSystemState(): { state: SystemState; didAutoReset: boolean } {
  const todayKey = getLocalDateKey();
  if (typeof window === 'undefined') {
    return { state: createInitialState(todayKey), didAutoReset: false };
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { state: createInitialState(todayKey), didAutoReset: false };
    }
    const parsed = JSON.parse(raw) as Partial<SystemState>;
    if (!parsed || !Array.isArray(parsed.quests) || !parsed.settings) {
      return { state: createInitialState(todayKey), didAutoReset: false };
    }

    const base = createInitialState(todayKey);
    const merged: SystemState = {
      ...base,
      ...parsed,
      categoryCounts: {
        ...createEmptyCategoryCounts(),
        ...(parsed.categoryCounts ?? {}),
      },
      settings: {
        ...base.settings,
        ...parsed.settings,
      },
      quests: parsed.quests.length > 0 ? parsed.quests : base.quests,
      history: Array.isArray(parsed.history) ? parsed.history : [],
    };

    const checked = ensureCurrentDayState(merged, todayKey);
    return { state: checked.state, didAutoReset: checked.didReset };
  } catch {
    return { state: createInitialState(todayKey), didAutoReset: false };
  }
}

export function saveSystemState(state: SystemState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
