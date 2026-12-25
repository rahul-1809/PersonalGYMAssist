import { describe, it, expect } from 'vitest';
import { getLastSessionSets, getBestWorkingSet, formatLastSessionSummary } from '../workouts';
import type { WorkoutSet } from '../../types';

const makeSet = (overrides: Partial<WorkoutSet>): WorkoutSet => ({
  id: 1,
  date: '2026-12-23',
  exerciseId: 'bench-press',
  setNumber: 1,
  reps: 8,
  weight: 60,
  isWarmup: false,
  notes: '',
  createdAt: '2026-12-23T10:00:00.000Z',
  ...overrides,
});

describe('workout helpers', () => {
  it('test_getLastSessionSets_picks_most_recent_prior_date', () => {
    const allSets: WorkoutSet[] = [
      makeSet({ id: 1, date: '2026-12-20', setNumber: 1, weight: 55 }),
      makeSet({ id: 2, date: '2026-12-23', setNumber: 2, weight: 65, reps: 6 }),
      makeSet({ id: 3, date: '2026-12-23', setNumber: 1, weight: 60, reps: 8 }),
      makeSet({ id: 4, date: '2026-12-25', setNumber: 1, weight: 70 }),
    ];

    const last = getLastSessionSets(allSets, 'bench-press', '2026-12-25');
    expect(last).not.toBeNull();
    expect(last!.date).toBe('2026-12-23');
    expect(last!.sets.map((s) => s.setNumber)).toEqual([1, 2]);
  });

  it('test_getLastSessionSets_returns_null_when_no_history', () => {
    expect(getLastSessionSets([], 'bench-press', '2026-12-25')).toBeNull();
  });

  it('test_getBestWorkingSet_ignores_warmup_sets', () => {
    const sets: WorkoutSet[] = [
      makeSet({ id: 1, weight: 100, reps: 5, isWarmup: true }),
      makeSet({ id: 2, weight: 60, reps: 8, isWarmup: false }),
      makeSet({ id: 3, weight: 65, reps: 8, isWarmup: false }),
    ];

    const best = getBestWorkingSet(sets);
    expect(best?.id).toBe(3);
  });

  it('test_formatLastSessionSummary_formats_sets_with_unit', () => {
    const sets: WorkoutSet[] = [
      makeSet({ setNumber: 1, weight: 60, reps: 8 }),
      makeSet({ setNumber: 2, weight: 60, reps: 8 }),
      makeSet({ setNumber: 3, weight: 65, reps: 6 }),
    ];

    expect(formatLastSessionSummary(sets, 'kg')).toBe('60kg × 8, 60kg × 8, 65kg × 6');
  });

  it('test_getLastSessionSets_excludes_warmups_and_warmup_only_dates', () => {
    const allSets: WorkoutSet[] = [
      makeSet({ id: 1, date: '2026-12-20', setNumber: 1, weight: 60, reps: 8, isWarmup: false }),
      makeSet({ id: 2, date: '2026-12-23', setNumber: 1, weight: 40, reps: 10, isWarmup: true }),
      makeSet({ id: 3, date: '2026-12-24', setNumber: 1, weight: 45, reps: 5, isWarmup: true }),
    ];

    const last = getLastSessionSets(allSets, 'bench-press', '2026-12-25');
    expect(last).not.toBeNull();
    expect(last!.date).toBe('2026-12-20');
    expect(last!.sets).toHaveLength(1);
    expect(last!.sets[0].isWarmup).toBe(false);
  });

  it('test_formatLastSessionSummary_labels_warmup_if_passed', () => {
    const sets: WorkoutSet[] = [
      makeSet({ setNumber: 1, weight: 40, reps: 10, isWarmup: true }),
      makeSet({ setNumber: 2, weight: 60, reps: 8, isWarmup: false }),
    ];
    expect(formatLastSessionSummary(sets, 'kg')).toBe('40kg × 10 (W), 60kg × 8');
  });
});
