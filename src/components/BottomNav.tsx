import { CalendarCheck, Dumbbell, LineChart, MessageSquare, User } from 'lucide-react';

export type ScreenId = 'today' | 'log' | 'progress' | 'ask' | 'profile';

interface BottomNavProps {
  active: ScreenId;
  onChange: (screen: ScreenId) => void;
}

const NAV_ITEMS: Array<{ id: ScreenId; label: string; Icon: typeof CalendarCheck }> = [
  { id: 'today', label: 'Today', Icon: CalendarCheck },
  { id: 'log', label: 'Log', Icon: Dumbbell },
  { id: 'progress', label: 'Progress', Icon: LineChart },
  { id: 'ask', label: 'Ask', Icon: MessageSquare },
  { id: 'profile', label: 'Profile', Icon: User },
];

export function BottomNav({ active, onChange }: BottomNavProps) {
  return (
    <>
      {/* Desktop / Tablet Sidebar */}
      <aside
        aria-label="Sidebar navigation"
        className="fixed inset-y-0 left-0 z-20 hidden w-56 flex-col border-r border-stone-800 bg-stone-950 p-4 md:flex"
      >
        <div className="mb-6 flex items-center gap-2.5 px-2 pt-1">
          <img
            src="/pwa-192x192.png"
            alt="My Gym App logo"
            className="h-9 w-9 rounded-xl border border-stone-800 object-cover"
          />
          <div>
            <p className="font-heading text-lg font-bold uppercase leading-none tracking-wide text-stone-50">
              My Gym App
            </p>
            <p className="mt-0.5 text-[11px] text-stone-400">Personal tracker</p>
          </div>
        </div>

        <nav className="flex flex-col gap-1.5">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const isActive = active === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onChange(id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                  isActive
                    ? 'bg-orange-500/15 text-orange-400 ring-1 ring-orange-500/30'
                    : 'text-stone-400 hover:bg-stone-900 hover:text-stone-100'
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Primary navigation"
        className="fixed bottom-0 left-0 right-0 z-20 border-t border-stone-800 bg-stone-950/95 backdrop-blur pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const isActive = active === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onChange(id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex min-h-[56px] flex-col items-center justify-center gap-1 py-2 text-[11px] font-semibold tracking-wide transition-colors ${
                  isActive ? 'text-orange-500' : 'text-stone-400 hover:text-stone-100'
                }`}
              >
                <Icon className={`h-5 w-5 transition-transform ${isActive ? 'scale-110' : ''}`} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
