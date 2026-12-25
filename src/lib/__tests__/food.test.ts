import { describe, it, expect } from 'vitest';
import { calculateDailyTotals, getPreviousDate, cloneFoodEntriesForDate } from '../food';
import type { FoodEntry } from '../../types';

describe('food helpers', () => {
  it('test_calculateDailyTotals_sums_entries_and_handles_empty', () => {
    expect(calculateDailyTotals([])).toEqual({ calories: 0, proteinGrams: 0 });

    const entries: FoodEntry[] = [
      { id: 1, date: '2026-12-25', food: 'Eggs', quantity: '3', calories: 210, proteinGrams: 18, createdAt: '' },
      { id: 2, date: '2026-12-25', food: 'Rice & Dal', quantity: '1 plate', calories: 520, proteinGrams: 22, createdAt: '' },
    ];
    expect(calculateDailyTotals(entries)).toEqual({ calories: 730, proteinGrams: 40 });
  });

  it('test_getPreviousDate_crosses_month_boundary', () => {
    expect(getPreviousDate('2026-12-01')).toBe('2026-11-30');
    expect(getPreviousDate('2026-01-01')).toBe('2025-12-31');
  });

  it('test_cloneFoodEntriesForDate_strips_ids_and_updates_date', () => {
    const entries: FoodEntry[] = [
      { id: 9, date: '2026-12-24', food: 'Oats', quantity: '80g', calories: 300, proteinGrams: 12, createdAt: 'old' },
    ];
    const cloned = cloneFoodEntriesForDate(entries, '2026-12-25');
    expect(cloned).toHaveLength(1);
    expect('id' in cloned[0]).toBe(false);
    expect(cloned[0].date).toBe('2026-12-25');
    expect(cloned[0].food).toBe('Oats');
  });
});
