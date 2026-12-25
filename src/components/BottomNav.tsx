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
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-0 left-0 right-0 z-20 border-t border-stone-800 bg-stone-950/95 backdrop-blur pb-[env(safe-area-inset-bottom)]"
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
  );
}
