export enum Rank {
  E = 'E',
  D = 'D',
  C = 'C',
  B = 'B',
  A = 'A',
  S = 'S',
}

export enum QuestCategory {
  SPIRITUAL = 'spiritual',
  STUDY = 'study',
  PROJECT = 'project',
  SKILL = 'skill',
  FITNESS = 'fitness',
  SLEEP = 'sleep',
  CUSTOM = 'custom',
}

export enum AppTab {
  QUESTS = 'quests',
  CAMERA = 'camera',
  PROFILE = 'profile',
}

export enum PosePhase {
  WAITING_START = 'waiting_start',
  READY = 'ready',
  DESCENDING = 'descending',
  BOTTOM_REACHED = 'bottom_reached',
  ASCENDING = 'ascending',
  REP_COMPLETED = 'rep_completed',
}

export enum RepStatusLabel {
  NO_BODY = 'اضبط موضع الجسم',
  READY = 'جاهز',
  GO_LOWER = 'انزل أكثر',
  PUSH_UP = 'اصعد الآن',
  GOOD_REP = 'عدة صحيحة',
  PAUSED_FAST = 'ببطء أكثر',
}

export interface Quest {
  id: string;
  title: string;
  timeLabel: string;
  subtitle?: string;
  category: QuestCategory;
  xp: number;
  completed: boolean;
  isDefault: boolean;
  linkedToCamera?: boolean;
  targetReps?: number;
}

export interface DayRecord {
  date: string; // YYYY-MM-DD local
  completedQuests: number;
  totalQuests: number;
  xpEarned: number;
  pushups: number;
}

export interface SystemSettings {
  hunterName: string;
  dailyPushupTarget: number;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  autoResetDaily: boolean;
  customSkills: string[];
}

export interface SystemState {
  version: number;
  lastActiveDate: string; // YYYY-MM-DD local
  level: number;
  currentXp: number;
  totalXp: number;
  streak: number;
  bestStreak: number;
  lastCompletedAllDate: string | null;
  lastActiveDayHadProgress: string | null;
  totalPushups: number;
  todayPushups: number;
  totalQuestsCompleted: number;
  categoryCounts: Record<QuestCategory, number>;
  quests: Quest[];
  history: DayRecord[];
  settings: SystemSettings;
}

export interface Point2D {
  x: number;
  y: number;
  visibility?: number;
}

export interface PushupMachineState {
  phase: PosePhase;
  reps: number;
  smoothedAngle: number | null;
  rawAngle: number | null;
  status: RepStatusLabel;
  downHoldFrames: number;
  upHoldFrames: number;
  cycleStartMs: number | null;
  lastRepMs: number;
  feedbackUntilMs: number;
  activeSide: 'left' | 'right' | null;
  minAngleInRep: number | null;
}

export interface PushupStepResult {
  nextState: PushupMachineState;
  repIncremented: boolean;
  reachedBottom: boolean;
}
