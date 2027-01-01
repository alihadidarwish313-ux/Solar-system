import { Camera, CheckSquare, User } from 'lucide-react';
import { AppTab } from '../types';

interface BottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  completedCount: number;
  totalCount: number;
}

const NAV_ITEMS = [
  { id: AppTab.QUESTS, label: 'المهام', icon: CheckSquare },
  { id: AppTab.CAMERA, label: 'العدّاد', icon: Camera },
  { id: AppTab.PROFILE, label: 'الصياد', icon: User },
] as const;

export function BottomNav({
  activeTab,
  onSelectTab,
  completedCount,
  totalCount,
}: BottomNavProps) {
  return (
    <>
      {/* Desktop Top Bar (Slim 3-zone contract) */}
      <header className="hidden lg:block sticky top-0 z-30 border-b border-slate-800/70 bg-[#070B12]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-8 px-6">
          <button
            type="button"
            onClick={() => onSelectTab(AppTab.QUESTS)}
            className="text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-md px-1"
          >
            النظام
          </button>

          <nav aria-label="التنقل الرئيسي" className="flex items-center gap-6">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectTab(id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative flex items-center gap-2 px-3 py-2 text-sm font-semibold whitespace-nowrap shrink-0 rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                    isActive
                      ? 'text-sky-400'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{label}</span>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-3 -bottom-[17px] h-[2px] rounded-full bg-sky-400"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => onSelectTab(AppTab.CAMERA)}
            className="px-4 py-2 text-xs font-semibold text-[#070B12] bg-sky-400 hover:bg-sky-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 tabular-nums"
          >
            <span dir="ltr" className="inline-block font-mono">
              {completedCount}/{totalCount}
            </span>{' '}
            مكتملة
          </button>
        </div>
      </header>

      {/* Mobile Fixed Bottom Navigation (64px height ≈ 7.6% of 844px viewport) */}
      <nav
        aria-label="التنقل السفلي"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-slate-800/80 bg-[#070B12]/92 backdrop-blur-md pb-safe"
      >
        <div className="grid grid-cols-3 h-16 max-w-lg mx-auto">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-400 ${
                  isActive
                    ? 'text-sky-400'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 h-[2px] w-10 rounded-full bg-sky-400"
                  />
                )}
                <Icon
                  className={`h-5 w-5 transition-transform duration-150 ${
                    isActive ? 'scale-105' : ''
                  }`}
                  strokeWidth={isActive ? 2.4 : 1.9}
                  aria-hidden="true"
                />
                <span className="text-[11px] font-semibold leading-none whitespace-nowrap">
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
