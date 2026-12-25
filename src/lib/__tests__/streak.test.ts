import { describe, it, expect } from 'vitest';
import { computeStreaks } from '../streak';
import type { FoodEntry, WorkoutSet } from '../../types';

const w = (date: string, id: number): WorkoutSet => ({
  id,
  date,
  exerciseId: 'bench-press',
  setNumber: 1,
  reps: 8,
  weight: 60,
  isWarmup: false,
  notes: '',
  createdAt: '',
});

const f = (date: string, id: number): FoodEntry => ({
  id,
  date,
  food: 'Meal',
  quantity: '1',
  calories: 500,
  proteinGrams: 30,
  createdAt: '',
});

describe('computeStreaks', () => {
  it('test_computeStreaks_handles_empty_logs', () => {
    expect(
      computeStreaks({ workoutSets: [], foodEntries: [], daysPerWeek: 3, today: '2026-12-25' }),
    ).toEqual({
      workoutWeekStreak: 0,
      bestWorkoutWeekStreak: 0,
      workoutsThisWeek: 0,
      foodDayStreak: 0,
      bestFoodDayStreak: 0,
      isActiveToday: false,
    });
  });

  it('test_workout_week_streak_respects_rest_days', () => {
    // 2026-12-25 is a Friday. Week of 2026-12-14 (Mon-Sun) and week of 2026-12-21 (Mon-Sun).
    const workoutSets = [
      w('2026-12-14', 1),
      w('2026-12-16', 2),
      w('2026-12-18', 3),
      w('2026-12-21', 4),
      w('2026-12-23', 5),
      w('2026-12-25', 6),
    ];
    const stats = computeStreaks({
      workoutSets,
      foodEntries: [],
      daysPerWeek: 3,
      today: '2026-12-25',
    });
    expect(stats.workoutWeekStreak).toBe(2);
    expect(stats.bestWorkoutWeekStreak).toBe(2);
    expect(stats.workoutsThisWeek).toBe(3);
    expect(stats.isActiveToday).toBe(true);
  });

  it('test_workout_week_streak_stays_alive_mid_week', () => {
    // Last week hit 3/3, this week is only 1/3 so far on Friday -> streak stays 1 (not 0).
    const workoutSets = [
      w('2026-12-14', 1),
      w('2026-12-16', 2),
      w('2026-12-18', 3),
      w('2026-12-22', 4),
    ];
    const stats = computeStreaks({
      workoutSets,
      foodEntries: [],
      daysPerWeek: 3,
      today: '2026-12-25',
    });
    expect(stats.workoutWeekStreak).toBe(1);
    expect(stats.workoutsThisWeek).toBe(1);
    expect(stats.isActiveToday).toBe(false);
  });

  it('test_food_day_streak_counts_consecutive_days_and_best', () => {
    const foodEntries = [
      // Older 4-day streak
      f('2026-12-01', 1),
      f('2026-12-02', 2),
      f('2026-12-03', 3),
      f('2026-12-04', 4),
      // Current 3-day streak ending today
      f('2026-12-23', 5),
      f('2026-12-24', 6),
      f('2026-12-25', 7),
    ];
    const stats = computeStreaks({
      workoutSets: [],
      foodEntries,
      daysPerWeek: 3,
      today: '2026-12-25',
    });
    expect(stats.foodDayStreak).toBe(3);
    expect(stats.bestFoodDayStreak).toBe(4);
    expect(stats.isActiveToday).toBe(true);
  });

  it('test_workout_streak_ignores_warmup_only_days', () => {
    const workoutSets: WorkoutSet[] = [
      { ...w('2026-12-21', 1), isWarmup: true },
      { ...w('2026-12-23', 2), isWarmup: true },
      { ...w('2026-12-25', 3), isWarmup: false },
    ];
    const stats = computeStreaks({
      workoutSets,
      foodEntries: [],
      daysPerWeek: 3,
      today: '2026-12-25',
    });
    expect(stats.workoutsThisWeek).toBe(1);
    expect(stats.workoutWeekStreak).toBe(0);
  });
});
