import { describe, it, expect } from 'vitest';
import { analyzeFeedback, computeWeightRollingAverage } from '../feedback';
import { EXERCISE_SEED } from '../../db/exerciseSeed';
import type { FoodEntry, Profile, WorkoutSet } from '../../types';

const profile: Profile = {
  id: 'me',
  name: 'Test',
  heightCm: 175,
  weightKg: 72,
  age: 24,
  sex: 'male',
  goal: 'muscle gain',
  experience: 'beginner',
  medicalIssues: '',
  injuries: '',
  diet: 'non-veg',
  allergies: '',
  daysPerWeek: 4,
  timePerSession: 60,
  availableEquipment: ['barbell', 'dumbbells', 'bodyweight'],
  unit: 'kg',
  calorieTarget: 2500,
  proteinTarget: 130,
  routine: [],
  updatedAt: '2026-12-25T00:00:00.000Z',
};

describe('feedback analyzer', () => {
  it('test_empty_data_returns_no_crash_and_no_false_warnings', () => {
    const warnings = analyzeFeedback({
      profile: null,
      exercises: EXERCISE_SEED,
      workoutSets: [],
      foodEntries: [],
      today: '2026-12-25',
    });
    expect(warnings).toEqual([]);
  });

  it('test_flags_missing_muscle_groups_over_7_days', () => {
    const workoutSets: WorkoutSet[] = [
      { id: 1, date: '2026-12-22', exerciseId: 'bench-press', setNumber: 1, reps: 8, weight: 60, isWarmup: false, notes: '', createdAt: '' },
      { id: 2, date: '2026-12-24', exerciseId: 'db-curl', setNumber: 1, reps: 10, weight: 12, isWarmup: false, notes: '', createdAt: '' },
    ];
    const warnings = analyzeFeedback({
      profile,
      exercises: EXERCISE_SEED,
      workoutSets,
      foodEntries: [],
      today: '2026-12-25',
    });
    const balance = warnings.find((w) => w.category === 'balance');
    expect(balance).toBeDefined();
    expect(balance!.detail.toLowerCase()).toContain('back');
    expect(balance!.detail.toLowerCase()).toContain('legs');
  });

  it('test_flags_too_few_rest_days', () => {
    const dates = ['2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25'];
    const workoutSets: WorkoutSet[] = dates.map((date, i) => ({
      id: i + 1,
      date,
      exerciseId: 'push-up',
      setNumber: 1,
      reps: 15,
      weight: 0,
      isWarmup: false,
      notes: '',
      createdAt: '',
    }));
    const warnings = analyzeFeedback({
      profile,
      exercises: EXERCISE_SEED,
      workoutSets,
      foodEntries: [],
      today: '2026-12-25',
    });
    expect(warnings.some((w) => w.category === 'rest')).toBe(true);
  });

  it('test_flags_stalled_lift', () => {
    const workoutSets: WorkoutSet[] = [
      { id: 1, date: '2026-12-10', exerciseId: 'bench-press', setNumber: 1, reps: 8, weight: 60, isWarmup: false, notes: '', createdAt: '' },
      { id: 2, date: '2026-12-15', exerciseId: 'bench-press', setNumber: 1, reps: 8, weight: 60, isWarmup: false, notes: '', createdAt: '' },
      { id: 3, date: '2026-12-20', exerciseId: 'bench-press', setNumber: 1, reps: 8, weight: 60, isWarmup: false, notes: '', createdAt: '' },
      // Warmup heavier weight should not break stall detection
      { id: 4, date: '2026-12-20', exerciseId: 'bench-press', setNumber: 2, reps: 10, weight: 80, isWarmup: true, notes: '', createdAt: '' },
    ];
    const warnings = analyzeFeedback({
      profile,
      exercises: EXERCISE_SEED,
      workoutSets,
      foodEntries: [],
      today: '2026-12-25',
    });
    const stall = warnings.find((w) => w.category === 'stall');
    expect(stall).toBeDefined();
    expect(stall!.title).toContain('Barbell Bench Press');
  });

  it('test_flags_protein_and_calories_consistently_off_target', () => {
    const foodEntries: FoodEntry[] = [
      { id: 1, date: '2026-12-21', food: 'Light meal', quantity: '1', calories: 1600, proteinGrams: 70, createdAt: '' },
      { id: 2, date: '2026-12-22', food: 'Light meal', quantity: '1', calories: 1700, proteinGrams: 75, createdAt: '' },
      { id: 3, date: '2026-12-23', food: 'Light meal', quantity: '1', calories: 1650, proteinGrams: 80, createdAt: '' },
      { id: 4, date: '2026-12-24', food: 'Light meal', quantity: '1', calories: 1500, proteinGrams: 65, createdAt: '' },
    ];
    const warnings = analyzeFeedback({
      profile,
      exercises: EXERCISE_SEED,
      workoutSets: [],
      foodEntries,
      today: '2026-12-25',
    });
    const nutrition = warnings.filter((w) => w.category === 'nutrition');
    expect(nutrition.length).toBeGreaterThanOrEqual(1);
    expect(nutrition.some((w) => w.title.toLowerCase().includes('protein'))).toBe(true);
    expect(nutrition.some((w) => w.title.toLowerCase().includes('calorie'))).toBe(true);
  });

  it('test_rolling_average_smooths_daily_weight', () => {
    const entries = [
      { id: 1, date: '2026-12-20', weight: 70 },
      { id: 2, date: '2026-12-21', weight: 72 },
      { id: 3, date: '2026-12-22', weight: 71 },
    ];
    const result = computeWeightRollingAverage(entries, 7);
    expect(result).toHaveLength(3);
    expect(result[0].avg).toBeCloseTo(70, 1);
    expect(result[1].avg).toBeCloseTo(71, 1);
    expect(result[2].avg).toBeCloseTo(71, 1);
  });
});
