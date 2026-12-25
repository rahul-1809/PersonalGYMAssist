import { Flame, ArrowRight, AlertCircle } from 'lucide-react';
import { getTodayISO } from '../lib/dates';
import { calculateDailyTotals } from '../lib/food';
import { EmptyState } from '../components/EmptyState';
import type { ScreenId } from '../components/BottomNav';
import type { Exercise, FeedbackWarning, FoodEntry, Profile, StreakStats } from '../types';

interface TodayScreenProps {
  profile: Profile | null;
  exercises: Exercise[];
  foodEntries: FoodEntry[];
  warnings: FeedbackWarning[];
  streaks: StreakStats;
  onNavigate: (screen: ScreenId, logTab?: 'workout' | 'food') => void;
}

export function TodayScreen({
  profile,
  exercises,
  foodEntries,
  warnings,
  streaks,
  onNavigate,
}: TodayScreenProps) {
  const today = getTodayISO();
  const exById = new Map(exercises.map((e) => [e.id, e]));
  const todayFood = foodEntries.filter((f) => f.date === today);
  const totals = calculateDailyTotals(todayFood);

  const calTarget = profile?.calorieTarget ?? 0;
  const proTarget = profile?.proteinTarget ?? 0;
  const calPct = calTarget > 0 ? Math.min(100, Math.round((totals.calories / calTarget) * 100)) : 0;
  const proPct = proTarget > 0 ? Math.min(100, Math.round((totals.proteinGrams / proTarget) * 100)) : 0;

  const routineDays = profile?.routine ?? [];
  const dayOfWeekIdx = new Date().getDay();
  const plannedDay = routineDays.length > 0 ? routineDays[dayOfWeekIdx % routineDays.length] : null;
  const goalDays = profile?.daysPerWeek ?? 3;

  return (
    <div className="space-y-4 pb-8">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold uppercase tracking-wide text-slate-50">
            {profile?.name ? `Hi, ${profile.name}` : 'Today'}
          </h1>
          <p className="text-xs text-slate-400">{today}</p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('progress')}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-primary/50 bg-primary/15 px-3.5 py-1 text-xs font-bold text-primary-soft transition active:scale-95"
        >
          <Flame className="h-4 w-4 text-primary" />
          <span className="font-stat text-sm">
            {streaks.workoutWeekStreak}w · {streaks.workoutsThisWeek}/{goalDays}
          </span>
        </button>
      </header>

      <section className="gym-card space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-heading text-lg font-bold uppercase tracking-wide text-slate-100">Planned Workout</h2>
          <button
            type="button"
            onClick={() => onNavigate('log', 'workout')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary-soft hover:text-primary"
          >
            Log workout <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {plannedDay ? (
          <div className="space-y-2">
            <p className="text-base font-semibold text-slate-100">{plannedDay.name}</p>
            <ul className="space-y-1 text-sm text-slate-300">
              {plannedDay.items.map((item) => (
                <li key={item.id} className="flex justify-between">
                  <span>{exById.get(item.exerciseId)?.name ?? item.exerciseId}</span>
                  <span className="text-xs text-slate-400">
                    {item.sets} × {item.reps}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <EmptyState
            title="No routine set up yet"
            description="Fill out your profile to build your own routine or accept a suggested one."
            action={
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950"
              >
                Set up Profile
              </button>
            }
          />
        )}
      </section>

      <section className="gym-card space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-heading text-lg font-bold uppercase tracking-wide text-slate-100">Food Totals</h2>
          <button
            type="button"
            onClick={() => onNavigate('log', 'food')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-accent"
          >
            Log food <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <div className="flex justify-between text-xs">
              <span className="text-slate-300">Calories</span>
              <span className="text-slate-200">
                {totals.calories}
                {calTarget > 0 ? ` / ${calTarget} kcal` : ' kcal'}
              </span>
            </div>
            <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-surface">
              <div className="h-full rounded-full bg-primary transition-all duration-300" style={{ width: `${calPct}%` }} />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs">
              <span className="text-slate-300">Protein</span>
              <span className="text-emerald-300">
                {totals.proteinGrams}g{proTarget > 0 ? ` / ${proTarget}g` : ''}
              </span>
            </div>
            <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-surface">
              <div className="h-full rounded-full bg-accent transition-all duration-300" style={{ width: `${proPct}%` }} />
            </div>
          </div>
        </div>
      </section>

      {warnings.length > 0 && (
        <section className="space-y-2 rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-200">Heads up</h2>
            <button
              type="button"
              onClick={() => onNavigate('progress')}
              className="text-xs font-medium text-emerald-400"
            >
              View all
            </button>
          </div>
          {warnings.slice(0, 2).map((w) => (
            <div key={w.id} className="flex items-start gap-2 rounded-xl bg-slate-950 p-2.5 text-xs">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div>
                <p className="font-medium text-slate-100">{w.title}</p>
                <p className="text-slate-400">{w.detail}</p>
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
