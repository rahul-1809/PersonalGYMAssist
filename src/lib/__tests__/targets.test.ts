import { describe, it, expect } from 'vitest';
import { suggestTargets } from '../targets';
import type { Profile } from '../../types';

const baseProfile: Profile = {
  id: 'me',
  name: 'Test',
  heightCm: 175,
  weightKg: 80,
  age: 25,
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
  proteinTarget: 140,
  routine: [],
  updatedAt: '2026-12-25T00:00:00.000Z',
};

describe('suggestTargets', () => {
  it('test_suggestTargets_fat_loss_lower_than_muscle_gain', () => {
    const bulk = suggestTargets({ ...baseProfile, goal: 'muscle gain' });
    const cut = suggestTargets({ ...baseProfile, goal: 'fat loss' });

    expect(cut.calories).toBeLessThan(bulk.calories);
    expect(Number.isInteger(cut.calories)).toBe(true);
    expect(Number.isInteger(bulk.calories)).toBe(true);
    expect(cut.calories).toBeGreaterThan(1000);
  });

  it('test_suggestTargets_protein_scales_with_weight', () => {
    const light = suggestTargets({ ...baseProfile, weightKg: 60, goal: 'muscle gain' });
    const heavy = suggestTargets({ ...baseProfile, weightKg: 80, goal: 'muscle gain' });

    expect(heavy.proteinGrams).toBeGreaterThan(light.proteinGrams);
    expect(heavy.proteinGrams).toBeGreaterThanOrEqual(Math.round(80 * 1.6));
  });

  it('test_suggestTargets_handles_missing_optional_fields', () => {
    const partial = suggestTargets({
      ...baseProfile,
      heightCm: 0,
      weightKg: 0,
      age: 0,
    });

    expect(Number.isNaN(partial.calories)).toBe(false);
    expect(Number.isNaN(partial.proteinGrams)).toBe(false);
    expect(partial.calories).toBeGreaterThan(0);
    expect(partial.proteinGrams).toBeGreaterThan(0);
  });
});
