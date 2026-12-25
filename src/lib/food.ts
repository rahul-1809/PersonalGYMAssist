import type { FoodEntry } from '../types';
import { addDaysISO } from './dates';

export function calculateDailyTotals(entries: FoodEntry[]): {
  calories: number;
  proteinGrams: number;
} {
  let calories = 0;
  let proteinGrams = 0;
  for (const entry of entries) {
    calories += Number.isFinite(entry.calories) ? entry.calories : 0;
    proteinGrams += Number.isFinite(entry.proteinGrams) ? entry.proteinGrams : 0;
  }
  return {
    calories: Math.round(calories),
    proteinGrams: Math.round(proteinGrams * 10) / 10,
  };
}

export function getPreviousDate(date: string): string {
  return addDaysISO(date, -1);
}

export function cloneFoodEntriesForDate(
  entries: FoodEntry[],
  targetDate: string,
): Omit<FoodEntry, 'id'>[] {
  const now = new Date().toISOString();
  return entries.map((entry) => ({
    date: targetDate,
    food: entry.food,
    quantity: entry.quantity,
    calories: entry.calories,
    proteinGrams: entry.proteinGrams,
    createdAt: now,
  }));
}
