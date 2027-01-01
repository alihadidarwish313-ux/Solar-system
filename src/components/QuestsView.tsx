import { useState } from 'react';
import {
  Camera,
  Check,
  Flame,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { Quest, SystemState } from '../types';
import {
  CATEGORY_LABELS,
  getRankForLevel,
  getXpForNextLevel,
  RANK_TITLES,
} from '../lib/systemLogic';
import { QuestModal } from './QuestModal';
import { ConfirmDialog } from './ConfirmDialog';

interface QuestsViewProps {
  state: SystemState;
  onToggleQuest: (questId: string) => void;
  onSaveQuest: (data: {
    id?: string;
    title: string;
    timeLabel: string;
    subtitle: string;
    category: Quest['category'];
    xp: number;
    linkedToCamera?: boolean;
    targetReps?: number;
  }) => void;
  onDeleteQuest: (questId: string) => void;
  onResetDay: () => void;
  onOpenCamera: () => void;
}

export function QuestsView({
  state,
  onToggleQuest,
  onSaveQuest,
  onDeleteQuest,
  onResetDay,
  onOpenCamera,
}: QuestsViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingQuest, setEditingQuest] = useState<Quest | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Quest | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  const rank = getRankForLevel(state.level);
  const xpNeeded = getXpForNextLevel(state.level);
  const xpPercent = Math.min(100, Math.round((state.currentXp / xpNeeded) * 100));

  const completedCount = state.quests.filter((q) => q.completed).length;
  const totalCount = state.quests.length;
  const dayProgressPercent =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const formattedDate = new Intl.DateTimeFormat('ar-EG', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date());

  return (
    <div className="space-y-6 lg:grid lg:grid-cols-12 lg:gap-8 lg:space-y-0">
      {/* Right Column (in RTL) / Top Summary on Mobile: Compact Hunter Status */}
      <section
        aria-label="ملخص الصياد اليومي"
        className="lg:col-span-4 space-y-5"
      >
        <div className="rounded-2xl border border-slate-800/80 bg-[#0E1522] p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs text-slate-400">{formattedDate}</p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-100">
                {state.settings.hunterName}
              </h1>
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

            <div
              aria-label={`الرتبة ${rank}`}
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-sky-400/30 bg-sky-400/10 font-mono text-2xl font-bold text-sky-400"
            >
              {rank}
            </div>
          </div>

          {/* XP Progress Bar */}
          <div className="mt-6">
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="text-slate-300 font-semibold">تقدّم المستوى</span>
              <span dir="ltr" className="inline-block font-mono tabular-nums text-slate-400">
                {state.currentXp} / {xpNeeded} XP
              </span>
            </div>
            <div
              role="progressbar"
              aria-valuenow={xpPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="نسبة نقاط الخبرة للمستوى التالي"
              className="h-2 w-full overflow-hidden rounded-full bg-slate-800/90"
            >
              <div
                className="h-full rounded-full bg-sky-400 transition-transform duration-300 ease-out origin-right"
                style={{ transform: `scaleX(${xpPercent / 100})` }}
              />
            </div>
          </div>

          {/* Quiet divider + Key Metrics */}
          <div className="mt-6 pt-5 border-t border-slate-800/80 grid grid-cols-2 gap-4">
            <div>
              <p className="text-xs text-slate-400 flex items-center gap-1.5">
                <Flame className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                <span>أيام الالتزام</span>
              </p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-100">
                {state.streak}
                <span className="ms-1.5 font-sans text-xs font-normal text-slate-400">
                  يوم
                </span>
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-400">إنجاز اليوم</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-100">
                <span dir="ltr" className="inline-block">{dayProgressPercent}%</span>
                <span dir="ltr" className="ms-1.5 inline-block font-mono text-xs font-normal text-slate-400">
                  ({completedCount}/{totalCount})
                </span>
              </p>
            </div>
          </div>
        </div>

        {/* Desktop quick camera launcher */}
        <button
          type="button"
          onClick={onOpenCamera}
          className="hidden lg:flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-800/80 bg-[#0E1522] hover:border-sky-400/40 px-5 py-4 text-right transition-colors cursor-pointer group"
        >
          <div>
            <p className="text-sm font-bold text-slate-100 group-hover:text-sky-300 transition-colors">
              بدء عدّاد الضغط بالكاميرا
            </p>
            <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
              اليوم:{' '}
              <span dir="ltr" className="inline-block font-mono">
                {state.todayPushups} / {state.settings.dailyPushupTarget}
              </span>{' '}
              عدة
            </p>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-400/12 text-sky-400">
            <Camera className="h-5 w-5" aria-hidden="true" />
          </div>
        </button>
      </section>

      {/* Left Column (in RTL) / Main List on Mobile: Daily Quests */}
      <section aria-label="المهام اليومية" className="lg:col-span-8">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-100">المهام اليومية</h2>
            <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
              {completedCount === totalCount && totalCount > 0
                ? 'أكملت جميع مهام اليوم.'
                : `متبقي ${totalCount - completedCount} من ${totalCount} مهام`}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setResetConfirmOpen(true)}
              aria-label="تصفير مهام اليوم"
              title="تصفير اليوم"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-800 bg-[#0E1522] text-slate-400 hover:text-slate-100 hover:border-slate-700 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingQuest(null);
                setModalOpen(true);
              }}
              className="flex h-11 items-center gap-1.5 rounded-xl bg-sky-400 hover:bg-sky-300 px-4 text-xs font-bold text-[#070B12] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>مهمة جديدة</span>
            </button>
          </div>
        </div>

        {/* Hairline List Container (Zero Cards-Within-Cards) */}
        <div className="rounded-2xl border border-slate-800/80 bg-[#0E1522] overflow-hidden divide-y divide-slate-800/70">
          {state.quests.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm text-slate-400">لا توجد مهام يومية حالياً.</p>
              <button
                type="button"
                onClick={() => {
                  setEditingQuest(null);
                  setModalOpen(true);
                }}
                className="mt-4 inline-flex h-11 items-center gap-2 rounded-xl bg-sky-400 px-5 text-xs font-bold text-[#070B12] cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                إضافة أول مهمة
              </button>
            </div>
          ) : (
            state.quests.map((quest) => {
              const repTarget = quest.targetReps ?? state.settings.dailyPushupTarget;
              return (
                <div
                  key={quest.id}
                  className={`flex items-start gap-3 px-4 py-4 sm:px-5 transition-colors ${
                    quest.completed ? 'bg-slate-900/35' : 'hover:bg-slate-800/20'
                  }`}
                >
                  {/* Accessible completion toggle button */}
                  <button
                    type="button"
                    onClick={() => onToggleQuest(quest.id)}
                    aria-label={
                      quest.completed
                        ? `إلغاء إكمال ${quest.title}`
                        : `إكمال ${quest.title}`
                    }
                    aria-pressed={quest.completed}
                    className={`mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                      quest.completed
                        ? 'bg-emerald-400/15 text-emerald-400 border border-emerald-400/40'
                        : 'bg-[#070B12] text-transparent border border-slate-700/90 hover:border-sky-400/60'
                    }`}
                  >
                    <Check className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
                  </button>

                  {/* Content area */}
                  <div className="min-w-0 flex-1 pt-0.5">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <p
                        className={`text-[15px] font-semibold leading-snug ${
                          quest.completed
                            ? 'text-slate-500 line-through'
                            : 'text-slate-100'
                        }`}
                      >
                        {quest.title}
                      </p>
                    </div>

                    {quest.subtitle && (
                      <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                        {quest.subtitle}
                      </p>
                    )}

                    {/* Zero-pill quiet metadata line */}
                    <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                      <span>{quest.timeLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span dir="ltr" className="inline-block font-mono tabular-nums text-sky-400/90">
                        +{quest.xp} XP
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{CATEGORY_LABELS[quest.category]}</span>
                      {quest.linkedToCamera && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums text-slate-300">
                            <span dir="ltr" className="inline-block font-mono">
                              {state.todayPushups}/{repTarget}
                            </span>{' '}
                            عدة
                          </span>
                        </>
                      )}
                    </div>

                    {/* Camera launcher action for linked workout quest */}
                    {quest.linkedToCamera && (
                      <button
                        type="button"
                        onClick={onOpenCamera}
                        className="mt-3 inline-flex h-11 items-center gap-2 rounded-xl border border-sky-400/35 bg-sky-400/10 hover:bg-sky-400/20 px-4 text-xs font-semibold text-sky-300 transition-colors cursor-pointer"
                      >
                        <Camera className="h-4 w-4" aria-hidden="true" />
                        <span>فتح عدّاد الكاميرا</span>
                      </button>
                    )}
                  </div>

                  {/* Action icons (44px touch targets) */}
                  <div className="flex items-center gap-0.5 shrink-0 pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingQuest(quest);
                        setModalOpen(true);
                      }}
                      aria-label={`تعديل ${quest.title}`}
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-800/70 hover:text-slate-200 transition-colors cursor-pointer"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(quest)}
                      aria-label={`حذف ${quest.title}`}
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-red-500/10 hover:text-red-400 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      <QuestModal
        open={modalOpen}
        editingQuest={editingQuest}
        onClose={() => {
          setModalOpen(false);
          setEditingQuest(null);
        }}
        onSave={onSaveQuest}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="حذف المهمة"
        description={
          deleteTarget
            ? `هل تريد حذف «${deleteTarget.title}» من قائمتك اليومية؟`
            : ''
        }
        confirmLabel="حذف"
        destructive
        onConfirm={() => {
          if (deleteTarget) onDeleteQuest(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={resetConfirmOpen}
        title="تصفير مهام اليوم"
        description="سيتم إلغاء علامة الإكمال عن جميع مهام اليوم وتصفير عدّاد الضغط اليومي، مع الإبقاء على مجموع نقاط XP والمستوى."
        confirmLabel="تصفير اليوم"
        onConfirm={() => {
          onResetDay();
          setResetConfirmOpen(false);
        }}
        onCancel={() => setResetConfirmOpen(false)}
      />
    </div>
  );
}
