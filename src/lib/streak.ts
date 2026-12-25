import type { FoodEntry, StreakStats, WorkoutSet } from '../types';
import { addDaysISO, getMondayOfWeekISO } from './dates';

export interface StreakInput {
  workoutSets: WorkoutSet[];
  foodEntries: FoodEntry[];
  daysPerWeek: number;
  today: string;
}

function computeBestConsecutiveDays(dates: Set<string>): number {
  if (dates.size === 0) return 0;
  const sorted = Array.from(dates).sort();
  let best = 1;
  let current = 1;
  for (let i = 1; i < sorted.length; i++) {
    if (addDaysISO(sorted[i - 1], 1) === sorted[i]) {
      current++;
      if (current > best) best = current;
    } else {
      current = 1;
    }
  }
  return best;
}

function computeBestConsecutiveWeeks(weeks: Set<string>): number {
  if (weeks.size === 0) return 0;
  const sorted = Array.from(weeks).sort();
  let best = 1;
  let current = 1;
  for (let i = 1; i < sorted.length; i++) {
    if (addDaysISO(sorted[i - 1], 7) === sorted[i]) {
      current++;
      if (current > best) best = current;
    } else {
      current = 1;
    }
  }
  return best;
}

export function computeStreaks(input: StreakInput): StreakStats {
  const { workoutSets, foodEntries, today } = input;
  const goalDays = Math.max(1, Math.round(input.daysPerWeek || 3));

  // Workout weekly streaks (Mon-Sun calendar weeks so rest days don't break streak; working sets only)
  const workoutDates = new Set(workoutSets.filter((s) => !s.isWarmup).map((s) => s.date));
  const daysByWeek = new Map<string, Set<string>>();
  for (const date of workoutDates) {
    const monday = getMondayOfWeekISO(date);
    const set = daysByWeek.get(monday) ?? new Set<string>();
    set.add(date);
    daysByWeek.set(monday, set);
  }

  const qualifyingWeeks = new Set<string>();
  for (const [week, days] of daysByWeek.entries()) {
    if (days.size >= goalDays) qualifyingWeeks.add(week);
  }

  const thisWeek = getMondayOfWeekISO(today);
  const workoutsThisWeek = daysByWeek.get(thisWeek)?.size ?? 0;

  // Keep streak alive mid-week if last week met the goal
  let workoutWeekStreak = 0;
  let cursorWeek = qualifyingWeeks.has(thisWeek) ? thisWeek : addDaysISO(thisWeek, -7);
  while (qualifyingWeeks.has(cursorWeek)) {
    workoutWeekStreak++;
    cursorWeek = addDaysISO(cursorWeek, -7);
  }
  const bestWorkoutWeekStreak = computeBestConsecutiveWeeks(qualifyingWeeks);

  // Daily food-log streak
  const foodDates = new Set(foodEntries.map((f) => f.date));
  const yesterday = addDaysISO(today, -1);
  let foodDayStreak = 0;
  let cursorDay = foodDates.has(today) ? today : foodDates.has(yesterday) ? yesterday : '';
  while (cursorDay && foodDates.has(cursorDay)) {
    foodDayStreak++;
    cursorDay = addDaysISO(cursorDay, -1);
  }
  const bestFoodDayStreak = computeBestConsecutiveDays(foodDates);

  const isActiveToday = workoutDates.has(today) || foodDates.has(today);

  return {
    workoutWeekStreak,
    bestWorkoutWeekStreak,
    workoutsThisWeek,
    foodDayStreak,
    bestFoodDayStreak,
    isActiveToday,
  };
}
