import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Quest, QuestCategory } from '../types';
import { CATEGORY_LABELS } from '../lib/systemLogic';

interface QuestModalProps {
  open: boolean;
  editingQuest: Quest | null;
  onClose: () => void;
  onSave: (data: {
    id?: string;
    title: string;
    timeLabel: string;
    subtitle: string;
    category: QuestCategory;
    xp: number;
    linkedToCamera?: boolean;
    targetReps?: number;
  }) => void;
}

const CATEGORIES = [
  QuestCategory.SPIRITUAL,
  QuestCategory.STUDY,
  QuestCategory.PROJECT,
  QuestCategory.SKILL,
  QuestCategory.FITNESS,
  QuestCategory.SLEEP,
  QuestCategory.CUSTOM,
];

export function QuestModal({ open, editingQuest, onClose, onSave }: QuestModalProps) {
  const [title, setTitle] = useState('');
  const [timeLabel, setTimeLabel] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [category, setCategory] = useState<QuestCategory>(QuestCategory.CUSTOM);
  const [xp, setXp] = useState('25');
  const [linkedToCamera, setLinkedToCamera] = useState(false);
  const [targetReps, setTargetReps] = useState('20');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingQuest) {
      setTitle(editingQuest.title);
      setTimeLabel(editingQuest.timeLabel);
      setSubtitle(editingQuest.subtitle ?? '');
      setCategory(editingQuest.category);
      setXp(String(editingQuest.xp));
      setLinkedToCamera(Boolean(editingQuest.linkedToCamera));
      setTargetReps(String(editingQuest.targetReps ?? 20));
    } else {
      setTitle('');
      setTimeLabel('7:00 م');
      setSubtitle('');
      setCategory(QuestCategory.CUSTOM);
      setXp('30');
      setLinkedToCamera(false);
      setTargetReps('20');
    }
    setError('');
  }, [open, editingQuest]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('يرجى كتابة عنوان المهمة.');
      return;
    }
    const numericXp = Math.max(5, Math.min(500, Math.round(Number(xp) || 0)));
    const numericReps = Math.max(1, Math.min(300, Math.round(Number(targetReps) || 20)));

    onSave({
      id: editingQuest?.id,
      title: cleanTitle,
      timeLabel: timeLabel.trim() || 'اليوم',
      subtitle: subtitle.trim(),
      category,
      xp: numericXp,
      linkedToCamera: linkedToCamera ? true : undefined,
      targetReps: linkedToCamera ? numericReps : undefined,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quest-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-800 bg-[#0E1522] p-5 pb-safe sm:p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1 rounded-full bg-slate-700 mx-auto mb-4" aria-hidden="true" />

        <div className="flex items-center justify-between gap-4 mb-5">
          <h2 id="quest-modal-title" className="text-lg font-bold text-slate-100">
            {editingQuest ? 'تعديل المهمة' : 'مهمة يومية جديدة'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق النافذة"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-800/70 hover:text-slate-100 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="quest-title" className="block text-xs font-semibold text-slate-300 mb-1.5">
              اسم المهمة
            </label>
            <input
              id="quest-title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError('');
              }}
              placeholder="مثال: مراجعة حفظ القرآن"
              className="w-full h-11 rounded-xl border border-slate-700/80 bg-[#070B12] px-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none focus:ring-1 focus:ring-sky-400"
              autoFocus
            />
            {error && <p className="mt-1.5 text-xs text-red-400">{error}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="quest-time" className="block text-xs font-semibold text-slate-300 mb-1.5">
                الوقت
              </label>
              <input
                id="quest-time"
                type="text"
                value={timeLabel}
                onChange={(e) => setTimeLabel(e.target.value)}
                placeholder="5:00 م"
                className="w-full h-11 rounded-xl border border-slate-700/80 bg-[#070B12] px-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none focus:ring-1 focus:ring-sky-400"
              />
            </div>

            <div>
              <label htmlFor="quest-xp" className="block text-xs font-semibold text-slate-300 mb-1.5">
                نقاط XP
              </label>
              <input
                id="quest-xp"
                type="number"
                min={5}
                max={500}
                step={5}
                value={xp}
                onChange={(e) => setXp(e.target.value)}
                className="w-full h-11 rounded-xl border border-slate-700/80 bg-[#070B12] px-3.5 text-sm font-mono tabular-nums text-slate-100 focus:border-sky-400 focus:outline-none focus:ring-1 focus:ring-sky-400"
              />
            </div>
          </div>

          <div>
            <label htmlFor="quest-category" className="block text-xs font-semibold text-slate-300 mb-1.5">
              الفئة
            </label>
            <select
              id="quest-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as QuestCategory)}
              className="w-full h-11 rounded-xl border border-slate-700/80 bg-[#070B12] px-3.5 text-sm text-slate-100 focus:border-sky-400 focus:outline-none focus:ring-1 focus:ring-sky-400"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="quest-subtitle" className="block text-xs font-semibold text-slate-300 mb-1.5">
              ملاحظة مختصرة (اختياري)
            </label>
            <input
              id="quest-subtitle"
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="تفاصيل تساعدك على التنفيذ"
              className="w-full h-11 rounded-xl border border-slate-700/80 bg-[#070B12] px-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none focus:ring-1 focus:ring-sky-400"
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <label
              htmlFor="quest-camera-link"
              className="flex items-center gap-2.5 text-sm text-slate-300 cursor-pointer select-none min-h-[44px]"
            >
              <input
                id="quest-camera-link"
                type="checkbox"
                checked={linkedToCamera}
                onChange={(e) => setLinkedToCamera(e.target.checked)}
                className="h-4 w-4 accent-sky-400 rounded cursor-pointer"
              />
              <span>ربط بعدّاد الكاميرا (ضغط)</span>
            </label>

            {linkedToCamera && (
              <div className="flex items-center gap-2">
                <label htmlFor="quest-target-reps" className="text-xs text-slate-400">
                  الهدف:
                </label>
                <input
                  id="quest-target-reps"
                  type="number"
                  min={1}
                  max={300}
                  value={targetReps}
                  onChange={(e) => setTargetReps(e.target.value)}
                  className="w-20 h-9 rounded-lg border border-slate-700/80 bg-[#070B12] px-2.5 text-sm font-mono tabular-nums text-slate-100 text-center focus:border-sky-400 focus:outline-none"
                />
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              className="flex-1 h-12 rounded-xl bg-sky-400 hover:bg-sky-300 text-[#070B12] text-sm font-bold transition-colors cursor-pointer"
            >
              {editingQuest ? 'حفظ التعديل' : 'إضافة المهمة'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-12 px-5 rounded-xl border border-slate-700 text-slate-300 hover:bg-slate-800/60 text-sm font-semibold transition-colors cursor-pointer"
            >
              إلغاء
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
