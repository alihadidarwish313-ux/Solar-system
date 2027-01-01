import { useState } from 'react';
import {
  Check,
  Flame,
  Pencil,
  RotateCcw,
  Trash2,
  Trophy,
  Vibrate,
  Volume2,
} from 'lucide-react';
import { QuestCategory, SystemState } from '../types';
import {
  buildLast7DaysHistory,
  CATEGORY_LABELS,
  getArabicShortWeekday,
  getRankForLevel,
  getXpForNextLevel,
  RANK_TITLES,
} from '../lib/systemLogic';
import { ConfirmDialog } from './ConfirmDialog';

interface HunterCardViewProps {
  state: SystemState;
  onUpdateSettings: (patch: Partial<SystemState['settings']>) => void;
  onResetDay: () => void;
  onResetAllData: () => void;
}

const STAT_CATEGORIES: QuestCategory[] = [
  QuestCategory.SPIRITUAL,
  QuestCategory.STUDY,
  QuestCategory.PROJECT,
  QuestCategory.SKILL,
  QuestCategory.FITNESS,
  QuestCategory.SLEEP,
];

export function HunterCardView({
  state,
  onUpdateSettings,
  onResetDay,
  onResetAllData,
}: HunterCardViewProps) {
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(state.settings.hunterName);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const [confirmResetDay, setConfirmResetDay] = useState(false);

  const rank = getRankForLevel(state.level);
  const xpNeeded = getXpForNextLevel(state.level);
  const xpPercent = Math.min(100, Math.round((state.currentXp / xpNeeded) * 100));

  const last7Days = buildLast7DaysHistory(state);
  const maxDayXp = Math.max(
    100,
    ...last7Days.map((d) => d.xpEarned),
  );

  const maxCategoryCount = Math.max(
    1,
    ...STAT_CATEGORIES.map((cat) => state.categoryCounts[cat] ?? 0),
  );

  const handleSaveName = () => {
    const clean = nameDraft.trim();
    if (clean) {
      onUpdateSettings({ hunterName: clean });
    } else {
      setNameDraft(state.settings.hunterName);
    }
    setEditingName(false);
  };

  return (
    <div className="space-y-6 lg:grid lg:grid-cols-12 lg:gap-8 lg:space-y-0">
      {/* Hunter Identity Card */}
      <section aria-label="بطاقة الصياد" className="lg:col-span-5 space-y-5">
        <div className="rounded-3xl border border-slate-800/90 bg-gradient-to-b from-[#111A2B] to-[#0E1522] p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-xs text-slate-400">بطاقة الصياد</p>
              {editingName ? (
                <div className="mt-1.5 flex items-center gap-2">
                  <input
                    type="text"
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveName();
                      if (e.key === 'Escape') {
                        setNameDraft(state.settings.hunterName);
                        setEditingName(false);
                      }
                    }}
                    aria-label="اسم الصياد"
                    className="h-10 min-w-0 flex-1 rounded-xl border border-sky-400/60 bg-[#070B12] px-3 text-base font-bold text-slate-100 focus:outline-none"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={handleSaveName}
                    aria-label="حفظ الاسم"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-400 text-[#070B12] cursor-pointer"
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <div className="mt-1 flex items-center gap-2">
                  <h1 className="text-2xl font-bold text-slate-100 truncate">
                    {state.settings.hunterName}
                  </h1>
                  <button
                    type="button"
                    onClick={() => {
                      setNameDraft(state.settings.hunterName);
                      setEditingName(true);
                    }}
                    aria-label="تعديل اسم الصياد"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-800/70 hover:text-slate-200 transition-colors cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              <p className="mt-1 text-xs text-slate-400">
                {RANK_TITLES[rank]}
                <span aria-hidden="true" className="mx-1.5 text-slate-600">
                  ·
                </span>
                <span dir="ltr" className="inline-block font-mono tabular-nums text-sky-400">
                  Lv {state.level}
                </span>
              </p>
            </div>

            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-sky-400/35 bg-sky-400/10 font-mono text-3xl font-bold text-sky-400">
              {rank}
            </div>
          </div>

          <div className="mt-6">
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="text-slate-300 font-semibold">الخبرة (XP)</span>
              <span dir="ltr" className="inline-block font-mono tabular-nums text-slate-400">
                {state.currentXp} / {xpNeeded}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-sky-400 transition-transform duration-300 origin-right"
                style={{ transform: `scaleX(${xpPercent / 100})` }}
              />
            </div>
            <p className="mt-2 text-[11px] text-slate-500 tabular-nums">
              الإجمالي:{' '}
              <span dir="ltr" className="inline-block font-mono">
                {state.totalXp} XP
              </span>
            </p>
          </div>

          <div className="mt-6 pt-5 border-t border-slate-800/80 grid grid-cols-2 gap-4">
            <div>
              <p className="text-xs text-slate-400 flex items-center gap-1.5">
                <Flame className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                <span>الالتزام الحالي</span>
              </p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-100">
                {state.streak}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400 flex items-center gap-1.5">
                <Trophy className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                <span>أفضل سلسلة</span>
              </p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-100">
                {state.bestStreak}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">مجموع الضغط</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-100">
                {state.totalPushups}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">المهام المنجزة</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-100">
                {state.totalQuestsCompleted}
              </p>
            </div>
          </div>
        </div>

        {/* Settings */}
        <div className="rounded-2xl border border-slate-800/80 bg-[#0E1522] divide-y divide-slate-800/70">
          <div className="flex items-center justify-between px-5 py-3.5">
            <span className="flex items-center gap-2.5 text-sm text-slate-200">
              <Volume2 className="h-4 w-4 text-slate-400" aria-hidden="true" />
              <span>التنبيه الصوتي</span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={state.settings.soundEnabled}
              onClick={() =>
                onUpdateSettings({ soundEnabled: !state.settings.soundEnabled })
              }
              className={`h-8 w-14 rounded-full p-1 transition-colors cursor-pointer ${
                state.settings.soundEnabled ? 'bg-sky-400' : 'bg-slate-700'
              }`}
            >
              <span
                className={`block h-6 w-6 rounded-full bg-[#070B12] transition-transform ${
                  state.settings.soundEnabled ? '-translate-x-6' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between px-5 py-3.5">
            <span className="flex items-center gap-2.5 text-sm text-slate-200">
              <Vibrate className="h-4 w-4 text-slate-400" aria-hidden="true" />
              <span>اهتزاز الهاتف</span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={state.settings.vibrationEnabled}
              onClick={() =>
                onUpdateSettings({
                  vibrationEnabled: !state.settings.vibrationEnabled,
                })
              }
              className={`h-8 w-14 rounded-full p-1 transition-colors cursor-pointer ${
                state.settings.vibrationEnabled ? 'bg-sky-400' : 'bg-slate-700'
              }`}
            >
              <span
                className={`block h-6 w-6 rounded-full bg-[#070B12] transition-transform ${
                  state.settings.vibrationEnabled ? '-translate-x-6' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between px-5 py-3.5">
            <span className="flex items-center gap-2.5 text-sm text-slate-200">
              <RotateCcw className="h-4 w-4 text-slate-400" aria-hidden="true" />
              <span>تصفير اليوم تلقائياً</span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={state.settings.autoResetDaily}
              onClick={() =>
                onUpdateSettings({ autoResetDaily: !state.settings.autoResetDaily })
              }
              className={`h-8 w-14 rounded-full p-1 transition-colors cursor-pointer ${
                state.settings.autoResetDaily ? 'bg-sky-400' : 'bg-slate-700'
              }`}
            >
              <span
                className={`block h-6 w-6 rounded-full bg-[#070B12] transition-transform ${
                  state.settings.autoResetDaily ? '-translate-x-6' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>
      </section>

      {/* Stats & History Column */}
      <section aria-label="الإحصائيات والسجل" className="lg:col-span-7 space-y-5">
        {/* 7-day activity chart */}
        <div className="rounded-2xl border border-slate-800/80 bg-[#0E1522] p-5 sm:p-6">
          <div className="flex items-baseline justify-between gap-2 mb-5">
            <h2 className="text-base font-bold text-slate-100">نشاط آخر 7 أيام</h2>
            <span className="text-xs text-slate-400">نقاط XP المكتسبة</span>
          </div>

          <div className="grid grid-cols-7 gap-2 items-end h-40">
            {last7Days.map((day, idx) => {
              const isToday = idx === last7Days.length - 1;
              const heightPct = day.xpEarned > 0 ? Math.max(8, Math.round((day.xpEarned / maxDayXp) * 100)) : 4;
              return (
                <div
                  key={day.date}
                  className="flex flex-col items-center justify-end gap-2 h-full"
                >
                  <span className="font-mono text-[10px] tabular-nums text-slate-400">
                    {day.xpEarned > 0 ? day.xpEarned : ''}
                  </span>
                  <div className="w-full flex-1 flex items-end justify-center">
                    <div
                      title={`${day.date}: ${day.xpEarned} XP`}
                      className={`w-full max-w-[34px] rounded-t-lg transition-all duration-300 ${
                        day.xpEarned === 0
                          ? 'bg-slate-800/70'
                          : isToday
                            ? 'bg-sky-400'
                            : 'bg-sky-400/50'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span
                    className={`text-[11px] font-semibold ${
                      isToday ? 'text-sky-400' : 'text-slate-400'
                    }`}
                  >
                    {getArabicShortWeekday(day.date)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Category Progress (Real Completions) */}
        <div className="rounded-2xl border border-slate-800/80 bg-[#0E1522] p-5 sm:p-6">
          <h2 className="text-base font-bold text-slate-100 mb-4">
            توزيع الإنجاز حسب المجالات
          </h2>
          <div className="space-y-4">
            {STAT_CATEGORIES.map((cat) => {
              const count = state.categoryCounts[cat] ?? 0;
              const ratio = count > 0 ? count / maxCategoryCount : 0;
              return (
                <div key={cat}>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-slate-200">
                      {CATEGORY_LABELS[cat]}
                    </span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {count} إنجاز
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800/90">
                    <div
                      className="h-full rounded-full bg-sky-400 transition-transform duration-300 origin-right"
                      style={{ transform: `scaleX(${ratio})` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Data Actions */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setConfirmResetDay(true)}
            className="flex h-11 flex-1 min-w-[140px] items-center justify-center gap-2 rounded-xl border border-slate-800 bg-[#0E1522] hover:bg-slate-800/60 text-xs font-semibold text-slate-300 transition-colors cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>تصفير مهام اليوم</span>
          </button>

          <button
            type="button"
            onClick={() => setConfirmResetAll(true)}
            className="flex h-11 flex-1 min-w-[140px] items-center justify-center gap-2 rounded-xl border border-red-500/25 bg-red-500/10 hover:bg-red-500/20 text-xs font-semibold text-red-300 transition-colors cursor-pointer"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>مسح البيانات المحلية</span>
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={confirmResetDay}
        title="تصفير مهام اليوم"
        description="سيتم إلغاء علامات الإكمال عن مهام اليوم وتصفير عدّات الضغط اليومية فقط."
        confirmLabel="تصفير اليوم"
        onConfirm={() => {
          onResetDay();
          setConfirmResetDay(false);
        }}
        onCancel={() => setConfirmResetDay(false)}
      />

      <ConfirmDialog
        open={confirmResetAll}
        title="مسح جميع البيانات المحلية"
        description="سيتم حذف المستوى ونقاط XP والسجل والمهام المضافة والعودة للبداية. لا يمكن التراجع عن هذا الإجراء."
        confirmLabel="مسح البيانات"
        destructive
        onConfirm={() => {
          onResetAllData();
          setConfirmResetAll(false);
        }}
        onCancel={() => setConfirmResetAll(false)}
      />
    </div>
  );
}
