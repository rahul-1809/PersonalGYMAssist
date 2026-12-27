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

  it('test_suggestTargets_clamps_unrealistic_height_typos', () => {
    const typo = suggestTargets({
      ...baseProfile,
      heightCm: 1773.7,
      weightKg: 56,
      age: 22,
      daysPerWeek: 5,
      goal: 'muscle gain',
    });

    expect(typo.calories).toBeLessThanOrEqual(6000);
    expect(typo.calories).toBeGreaterThan(1200);
    expect(typo.proteinGrams).toBe(101);
  });
});
