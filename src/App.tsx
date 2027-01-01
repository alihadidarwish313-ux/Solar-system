import { useCallback, useEffect, useRef, useState } from 'react';
import { AppTab, Quest, SystemState } from './types';
import {
  createInitialState,
  ensureCurrentDayState,
  loadSystemState,
  resetDayProgress,
  saveSystemState,
  toggleQuestCompletion,
} from './lib/systemLogic';
import { playMissionCompleteChime, playQuestTick, triggerVibration, unlockAudio } from './lib/audio';
import { BottomNav } from './components/BottomNav';
import { QuestsView } from './components/QuestsView';
import { CameraCounterView } from './components/CameraCounterView';
import { HunterCardView } from './components/HunterCardView';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>(AppTab.QUESTS);
  const [state, setState] = useState<SystemState>(() => loadSystemState().state);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 2400);
  }, []);

  // Persist every state change to localStorage
  useEffect(() => {
    saveSystemState(state);
  }, [state]);

  // Auto-reset check when user returns to the app on a new day
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        setState((prev) => {
          const checked = ensureCurrentDayState(prev);
          if (checked.didReset) {
            showToast('بدأ يوم جديد — تم تحديث المهام والمهارات');
          }
          return checked.state;
        });
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [showToast]);

  const handleToggleQuest = useCallback(
    (questId: string) => {
      unlockAudio();
      setState((prev) => {
        const { state: next, xpDelta, leveledUp } = toggleQuestCompletion(prev, questId);
        if (xpDelta > 0) {
          if (leveledUp) {
            playMissionCompleteChime(prev.settings.soundEnabled);
            triggerVibration(prev.settings.vibrationEnabled, [35, 50, 70]);
            showToast(`مستوى جديد Lv ${next.level} · +${xpDelta} XP`);
          } else {
            playQuestTick(prev.settings.soundEnabled);
            triggerVibration(prev.settings.vibrationEnabled, 20);
            showToast(`+${xpDelta} XP`);
          }
        }
        return next;
      });
    },
    [showToast],
  );

  const handleSaveQuest = useCallback(
    (data: {
      id?: string;
      title: string;
      timeLabel: string;
      subtitle: string;
      category: Quest['category'];
      xp: number;
      linkedToCamera?: boolean;
      targetReps?: number;
    }) => {
      setState((prev) => {
        if (data.id) {
          const updatedQuests = prev.quests.map((q) =>
            q.id === data.id
              ? {
                  ...q,
                  title: data.title,
                  timeLabel: data.timeLabel,
                  subtitle: data.subtitle || undefined,
                  category: data.category,
                  xp: data.xp,
                  linkedToCamera: data.linkedToCamera,
                  targetReps: data.targetReps,
                }
              : q,
          );
          return {
            ...prev,
            quests: updatedQuests,
            settings:
              data.linkedToCamera && data.targetReps
                ? { ...prev.settings, dailyPushupTarget: data.targetReps }
                : prev.settings,
          };
        }

        const newQuest: Quest = {
          id: `q-${Date.now()}`,
          title: data.title,
          timeLabel: data.timeLabel,
          subtitle: data.subtitle || undefined,
          category: data.category,
          xp: data.xp,
          completed: false,
          isDefault: false,
          linkedToCamera: data.linkedToCamera,
          targetReps: data.targetReps,
        };
        return {
          ...prev,
          quests: [...prev.quests, newQuest],
        };
      });
      showToast(data.id ? 'تم حفظ التعديل' : 'تمت إضافة المهمة');
    },
    [showToast],
  );

  const handleDeleteQuest = useCallback(
    (questId: string) => {
      setState((prev) => ({
        ...prev,
        quests: prev.quests.filter((q) => q.id !== questId),
      }));
      showToast('تم حذف المهمة');
    },
    [showToast],
  );

  const handleResetDay = useCallback(() => {
    setState((prev) => resetDayProgress(prev));
    showToast('تم تصفير مهام اليوم');
  }, [showToast]);

  const handleRepRecorded = useCallback(
    (newTodayTotal: number, hitTargetJustNow: boolean) => {
      setState((prev) => {
        const delta = Math.max(0, newTodayTotal - prev.todayPushups);
        let next: SystemState = {
          ...prev,
          todayPushups: newTodayTotal,
          totalPushups: prev.totalPushups + delta,
        };

        // Auto-complete the linked camera workout quest when daily goal is reached
        if (hitTargetJustNow) {
          const linked = next.quests.find((q) => q.linkedToCamera && !q.completed);
          if (linked) {
            const toggled = toggleQuestCompletion(next, linked.id);
            next = toggled.state;
            showToast(
              toggled.leveledUp
                ? `مكتمل! مستوى جديد Lv ${next.level}`
                : `أكملت هدف الضغط · +${linked.xp} XP`,
            );
          } else {
            showToast('أكملت هدف الضغط اليومي');
          }
        }
        return next;
      });
    },
    [showToast],
  );

  const handleResetSessionReps = useCallback(() => {
    setState((prev) => ({
      ...prev,
      todayPushups: 0,
    }));
    showToast('تم تصفير عدّات اليوم');
  }, [showToast]);

  const handleChangeTarget = useCallback((target: number) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        dailyPushupTarget: target,
      },
      quests: prev.quests.map((q) =>
        q.linkedToCamera
          ? {
              ...q,
              targetReps: target,
              subtitle: `تمرين ضغط بالكاميرا — الهدف ${target} عدة`,
            }
          : q,
      ),
    }));
  }, []);

  const handleUpdateSettings = useCallback((patch: Partial<SystemState['settings']>) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ...patch,
      },
    }));
  }, []);

  const handleResetAllData = useCallback(() => {
    const fresh = createInitialState();
    setState(fresh);
    showToast('تمت إعادة التعيين');
  }, [showToast]);

  const completedCount = state.quests.filter((q) => q.completed).length;

  return (
    <div className="min-h-dvh bg-[#070B12] text-[#F1F5F9]">
      <BottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        completedCount={completedCount}
        totalCount={state.quests.length}
      />

      <main className="mx-auto max-w-5xl px-4 pt-5 pb-24 lg:px-6 lg:pt-8 lg:pb-12">
        {activeTab === AppTab.QUESTS && (
          <QuestsView
            state={state}
            onToggleQuest={handleToggleQuest}
            onSaveQuest={handleSaveQuest}
            onDeleteQuest={handleDeleteQuest}
            onResetDay={handleResetDay}
            onOpenCamera={() => setActiveTab(AppTab.CAMERA)}
          />
        )}

        {activeTab === AppTab.CAMERA && (
          <CameraCounterView
            state={state}
            onRepRecorded={handleRepRecorded}
            onResetSessionReps={handleResetSessionReps}
            onChangeTarget={handleChangeTarget}
            onToggleSound={() =>
              handleUpdateSettings({ soundEnabled: !state.settings.soundEnabled })
            }
          />
        )}

        {activeTab === AppTab.PROFILE && (
          <HunterCardView
            state={state}
            onUpdateSettings={handleUpdateSettings}
            onResetDay={handleResetDay}
            onResetAllData={handleResetAllData}
          />
        )}
      </main>

      {/* Subtle XP / Feedback Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed bottom-20 left-1/2 -translate-x-1/2 lg:bottom-6 z-50 rounded-xl border border-sky-400/30 bg-[#0E1522]/95 px-4 py-2.5 text-xs font-bold text-slate-100 shadow-lg backdrop-blur-md whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
