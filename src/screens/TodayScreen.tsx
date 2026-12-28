import { Flame, ArrowRight, AlertCircle, Dumbbell, Sparkles, Check, RefreshCw } from 'lucide-react';
import { addDaysISO, getMondayOfWeekISO, getTodayISO } from '../lib/dates';
import { calculateDailyTotals } from '../lib/food';
import { EmptyState } from '../components/EmptyState';
import type { ScreenId } from '../components/BottomNav';
import type { LogTab } from './LogScreen';
import type { Exercise, FeedbackWarning, FoodEntry, Profile, StepEntry, StreakStats, WorkoutSet } from '../types';

const DAILY_QUOTES = [
  'Show up on the days you do not feel like it. Those are the days that build the habit.',
  'Small weight jumps add up faster than chasing a new max every week.',
  'Leave 1 to 3 clean reps in the tank and let consistency do the heavy lifting.',
  'You do not need a perfect workout. You just need to keep the chain unbroken.',
  'Track your numbers, beat last session by one rep, and call it a win.',
  'Muscles grow while you recover. Hit your protein and respect rest days.',
  'One good session today makes tomorrow easier to start.',
];

const WEEK_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

interface TodayScreenProps {
  profile: Profile | null;
  exercises: Exercise[];
  workoutSets: WorkoutSet[];
  foodEntries: FoodEntry[];
  stepLogs?: StepEntry[];
  warnings: FeedbackWarning[];
  streaks: StreakStats;
  onNavigate: (screen: ScreenId, logTab?: LogTab) => void;
  onRefresh?: () => void;
  refreshing?: boolean;
}

export function TodayScreen({
  profile,
  exercises,
  workoutSets,
  foodEntries,
  stepLogs = [],
  warnings,
  streaks,
  onNavigate,
  onRefresh,
  refreshing = false,
}: TodayScreenProps) {
  const today = getTodayISO();
  const exById = new Map(exercises.map((e) => [e.id, e]));
  const todayFood = foodEntries.filter((f) => f.date === today);
  const totals = calculateDailyTotals(todayFood);

  const calTarget = profile?.calorieTarget ?? 0;
  const proTarget = profile?.proteinTarget ?? 0;
  const calPct = calTarget > 0 ? Math.min(100, Math.round((totals.calories / calTarget) * 100)) : 0;
  const proPct = proTarget > 0 ? Math.min(100, Math.round((totals.proteinGrams / proTarget) * 100)) : 0;
  const calLeft = calTarget > 0 ? Math.max(0, calTarget - totals.calories) : 0;
  const proLeft = proTarget > 0 ? Math.max(0, Math.round((proTarget - totals.proteinGrams) * 10) / 10) : 0;

  const todaySteps = stepLogs.find((s) => s.date === today)?.steps ?? 0;
  const stepTarget = profile?.stepTarget ?? 8000;
  const stepPct = stepTarget > 0 ? Math.min(100, Math.round((todaySteps / stepTarget) * 100)) : 0;
  const stepsLeft = stepTarget > 0 ? Math.max(0, stepTarget - todaySteps) : 0;

  const routineDays = profile?.routine ?? [];
  const weekdayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const dayOfWeekIdx = new Date().getDay();
  const todayWeekday = weekdayNames[dayOfWeekIdx];
  const hasNamedWeekdays = routineDays.some((d) =>
    weekdayNames.some((w) => d.name.toLowerCase().includes(w)),
  );
  const plannedDay =
    routineDays.length === 0
      ? null
      : hasNamedWeekdays
        ? routineDays.find((d) => d.name.toLowerCase().includes(todayWeekday)) ?? null
        : routineDays[dayOfWeekIdx % routineDays.length];
  const isScheduledRestDay = routineDays.length > 0 && hasNamedWeekdays && plannedDay === null;
  const goalDays = Math.max(1, profile?.daysPerWeek ?? 3);
  const workoutsLeft = Math.max(0, goalDays - streaks.workoutsThisWeek);

  // Weekly consistency dots (Mon - Sun)
  const monday = getMondayOfWeekISO(today);
  const activeDates = new Set(workoutSets.map((s) => s.date));
  const weekDays = WEEK_LABELS.map((label, idx) => {
    const date = addDaysISO(monday, idx);
    return { label, date, done: activeDates.has(date), isToday: date === today };
  });

  // Deterministic daily quote based on calendar day
  const daySeed = Number(today.replace(/-/g, '')) || 0;
  const quote = DAILY_QUOTES[daySeed % DAILY_QUOTES.length];

  const nudge =
    workoutsLeft === 0
      ? `Weekly goal hit (${streaks.workoutsThisWeek}/${goalDays})! Enjoy your recovery or go for a bonus session.`
      : workoutsLeft === 1
        ? `Just 1 more workout this week to lock in your ${goalDays}-day goal.`
        : `${workoutsLeft} workouts left this week to keep your streak climbing.`;

  const totalSetsPlanned = plannedDay ? plannedDay.items.reduce((s, i) => s + i.sets, 0) : 0;

  // Count working sets logged today per exerciseId
  const workingSetsTodayByEx = new Map<string, number>();
  for (const s of workoutSets) {
    if (s.date !== today || s.isWarmup) continue;
    workingSetsTodayByEx.set(s.exerciseId, (workingSetsTodayByEx.get(s.exerciseId) ?? 0) + 1);
  }
  const plannedItemsStatus = (plannedDay?.items ?? []).map((item) => {
    const loggedSets = workingSetsTodayByEx.get(item.exerciseId) ?? 0;
    const isDone = loggedSets > 0;
    const isComplete = loggedSets >= item.sets;
    return { item, loggedSets, isDone, isComplete };
  });
  const doneExercisesCount = plannedItemsStatus.filter((x) => x.isDone).length;
  const allPlannedDone = plannedDay !== null && plannedDay.items.length > 0 && doneExercisesCount === plannedDay.items.length;

  return (
    <div className="space-y-4 pb-4 md:space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl font-bold uppercase tracking-wide text-stone-50">
            {profile?.name ? `Hi, ${profile.name}` : 'Today'}
          </h1>
          <p className="text-xs text-stone-400">{today} · Ready to make progress</p>
        </div>

        <div className="flex items-center gap-2">
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              aria-label="Sync and check for updates"
              title="Sync data & check for updates"
              className="inline-flex h-[40px] w-[40px] items-center justify-center rounded-full border border-stone-700 bg-stone-900 text-stone-300 transition hover:bg-stone-800 hover:text-stone-50 active:scale-95 disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('progress')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-orange-500/50 bg-orange-500/15 px-4 py-1 text-xs font-bold text-orange-400 transition hover:bg-orange-500/20 active:scale-95"
          >
            <Flame className="h-4 w-4 text-orange-500" />
            <span className="font-stat text-sm">
              {streaks.workoutWeekStreak}w streak · {streaks.workoutsThisWeek}/{goalDays}
            </span>
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
        {/* Left / Primary column: Hero Workout Card */}
        <section className="gym-card flex flex-col justify-between space-y-4 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-lg font-bold uppercase tracking-wide text-stone-100">
              Planned Workout
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('log', 'routine')}
              className="text-xs font-semibold text-sky-400 hover:text-sky-300"
            >
              Edit routine
            </button>
          </div>

          {plannedDay ? (
            <>
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <p className="font-heading text-2xl font-bold uppercase text-stone-50">
                    {plannedDay.name}
                  </p>
                  <span className="text-xs font-medium text-stone-400">
                    {doneExercisesCount > 0
                      ? `${doneExercisesCount}/${plannedDay.items.length} done · ${totalSetsPlanned} sets`
                      : `${plannedDay.items.length} exercises · ${totalSetsPlanned} sets`}
                  </span>
                </div>
                <ul className="mt-3 divide-y divide-stone-800/80 text-sm text-stone-200">
                  {plannedItemsStatus.map(({ item, loggedSets, isDone, isComplete }) => (
                    <li key={item.id} className="flex items-center justify-between gap-2 py-2">
                      <span
                        className={`flex items-center gap-2 font-medium ${
                          isDone ? 'text-stone-500 line-through' : 'text-stone-200'
                        }`}
                      >
                        {isDone && (
                          <Check className="h-4 w-4 shrink-0 text-orange-400" aria-label="Done today" />
                        )}
                        {exById.get(item.exerciseId)?.name ?? item.exerciseId}
                      </span>
                      {isComplete ? (
                        <span className="shrink-0 rounded-md border border-orange-500/40 bg-orange-500/15 px-2 py-0.5 text-xs font-semibold text-orange-400">
                          Done · {loggedSets}/{item.sets}
                        </span>
                      ) : isDone ? (
                        <span className="shrink-0 rounded-md border border-orange-500/30 bg-orange-500/10 px-2 py-0.5 text-xs font-semibold text-orange-300">
                          {loggedSets}/{item.sets} sets
                        </span>
                      ) : (
                        <span className="shrink-0 rounded-md bg-stone-950 px-2 py-0.5 text-xs font-semibold text-stone-300">
                          {item.sets} × {item.reps}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('log', 'workout')}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 py-3 text-sm font-bold text-stone-950 transition hover:bg-orange-400 active:scale-[0.99]"
              >
                <Dumbbell className="h-4 w-4" />
                {allPlannedDone ? 'View / Add More Sets' : 'Start / Log Workout'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </>
          ) : isScheduledRestDay ? (
            <EmptyState
              title="Rest Day"
              description="No workout scheduled today. Recover well, hit your protein target, and come back strong."
              action={
                <button
                  type="button"
                  onClick={() => onNavigate('log', 'workout')}
                  className="min-h-[44px] rounded-xl border border-stone-700 bg-stone-950 px-5 py-2.5 text-xs font-semibold text-stone-200 hover:bg-stone-800"
                >
                  Log extra session
                </button>
              }
            />
          ) : (
            <EmptyState
              title="No routine set up yet"
              description="Fill out your profile, then build your own routine or accept an evidence-based plan."
              action={
                <button
                  type="button"
                  onClick={() => onNavigate('profile')}
                  className="min-h-[44px] rounded-xl bg-orange-500 px-5 py-2.5 text-xs font-bold text-stone-950 hover:bg-orange-400"
                >
                  Set up Profile
                </button>
              }
            />
          )}
        </section>

        {/* Right column: Weekly Consistency + Motivation */}
        <div className="space-y-4 lg:col-span-5">
          <section className="rounded-2xl border border-orange-500/30 bg-gradient-to-br from-orange-500/15 via-stone-900 to-stone-900 p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-orange-400">
                <Sparkles className="h-4 w-4" />
                Daily Motivation
              </div>
              <span className="text-[11px] font-medium text-stone-400">
                Best: {streaks.bestWorkoutWeekStreak}w
              </span>
            </div>

            <p className="mt-2.5 text-sm font-medium leading-relaxed text-stone-100">
              &ldquo;{quote}&rdquo;
            </p>
            <p className="mt-2 text-xs text-orange-300">{nudge}</p>

            <div className="mt-4 grid grid-cols-7 gap-1.5">
              {weekDays.map((day) => (
                <div key={day.date} className="flex flex-col items-center gap-1">
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold transition ${
                      day.done
                        ? 'bg-orange-500 text-stone-950'
                        : day.isToday
                          ? 'border-2 border-orange-400 bg-stone-950 text-orange-300'
                          : 'border border-stone-800 bg-stone-950 text-stone-500'
                    }`}
                  >
                    {day.done ? <Check className="h-4 w-4" /> : null}
                  </div>
                  <span className={`text-[10px] ${day.isToday ? 'font-bold text-orange-400' : 'text-stone-500'}`}>
                    {day.label}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="gym-card space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-lg font-bold uppercase tracking-wide text-stone-100">
                Food Totals
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('log', 'food')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-sky-400 hover:text-sky-300"
              >
                Log food <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-stone-300">Calories</span>
                  <span className="text-stone-100">
                    {totals.calories}
                    {calTarget > 0 ? ` / ${calTarget} kcal` : ' kcal'}
                  </span>
                </div>
                <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-stone-950">
                  <div
                    className="h-full rounded-full bg-orange-500 transition-all duration-300"
                    style={{ width: `${calPct}%` }}
                  />
                </div>
                {calTarget > 0 && (
                  <p className="mt-1 text-[11px] text-stone-400">
                    {calLeft > 0 ? `${calLeft} kcal remaining today` : 'Calorie target reached'}
                  </p>
                )}
              </div>

              <div>
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-stone-300">Protein</span>
                  <span className="text-sky-300">
                    {totals.proteinGrams}g{proTarget > 0 ? ` / ${proTarget}g` : ''}
                  </span>
                </div>
                <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-stone-950">
                  <div
                    className="h-full rounded-full bg-sky-400 transition-all duration-300"
                    style={{ width: `${proPct}%` }}
                  />
                </div>
                {proTarget > 0 && (
                  <p className="mt-1 text-[11px] text-stone-400">
                    {proLeft > 0 ? `${proLeft}g protein remaining` : 'Protein target hit'}
                  </p>
                )}
              </div>

              <div className="border-t border-stone-800 pt-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-stone-300">Steps</span>
                  <div className="flex items-center gap-2">
                    <span className="text-stone-100">
                      {todaySteps.toLocaleString()} / {stepTarget.toLocaleString()}
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate('log', 'steps')}
                      className="text-[11px] font-semibold text-orange-400 hover:text-orange-300"
                    >
                      Log steps
                    </button>
                  </div>
                </div>
                <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-stone-950">
                  <div
                    className="h-full rounded-full bg-orange-400 transition-all duration-300"
                    style={{ width: `${stepPct}%` }}
                  />
                </div>
                <p className="mt-1 text-[11px] text-stone-400">
                  {todaySteps === 0
                    ? 'Not logged yet for today (log any day in Log → Steps)'
                    : stepsLeft > 0
                      ? `${stepsLeft.toLocaleString()} steps remaining`
                      : 'Daily step goal hit'}
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>

      {warnings.length > 0 && (
        <section className="gym-card space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-base font-bold uppercase tracking-wide text-stone-200">
              Heads up
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('progress')}
              className="text-xs font-semibold text-orange-400 hover:text-orange-300"
            >
              View all
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {warnings.slice(0, 2).map((w) => (
              <div key={w.id} className="flex items-start gap-2 rounded-xl bg-stone-950 p-3 text-xs">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <div>
                  <p className="font-semibold text-stone-100">{w.title}</p>
                  <p className="text-stone-400">{w.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
