import { describe, it, expect } from 'vitest';
import { suggestRoutine, applyRoutineSuggestion, getRoutineRationale } from '../routine';
import { EXERCISE_SEED } from '../../db/exerciseSeed';
import type { Profile, RoutineDay } from '../../types';

const baseProfile: Profile = {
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
  availableEquipment: ['barbell', 'dumbbells', 'cable', 'machine', 'bodyweight'],
  unit: 'kg',
  calorieTarget: 2600,
  proteinTarget: 130,
  routine: [],
  updatedAt: '2026-12-25T00:00:00.000Z',
};

describe('routine suggestions', () => {
  it('test_suggestRoutine_matches_days_per_week', () => {
    for (const days of [2, 3, 4, 5]) {
      const plan = suggestRoutine({ ...baseProfile, daysPerWeek: days }, EXERCISE_SEED);
      expect(plan).toHaveLength(days);
      for (const day of plan) {
        expect(day.items.length).toBeGreaterThan(0);
      }
    }
  });

  it('test_suggestRoutine_respects_available_equipment', () => {
    const plan = suggestRoutine(
      { ...baseProfile, availableEquipment: ['bodyweight', 'dumbbells'] },
      EXERCISE_SEED,
    );
    const byId = new Map(EXERCISE_SEED.map((e) => [e.id, e]));
    for (const day of plan) {
      for (const item of day.items) {
        const ex = byId.get(item.exerciseId);
        expect(ex).toBeDefined();
        expect(['bodyweight', 'dumbbells']).toContain(ex!.equipment);
      }
    }
  });

  it('test_suggestRoutine_respects_session_time', () => {
    const shortPlan = suggestRoutine({ ...baseProfile, timePerSession: 30 }, EXERCISE_SEED);
    const longPlan = suggestRoutine({ ...baseProfile, timePerSession: 75 }, EXERCISE_SEED);

    const totalSets = (days: RoutineDay[]) =>
      days.reduce((sum, d) => sum + d.items.reduce((s, i) => s + i.sets, 0), 0);

    expect(totalSets(shortPlan)).toBeLessThan(totalSets(longPlan));
  });

  it('test_applyRoutineSuggestion_requires_acceptance', () => {
    const current: RoutineDay[] = [
      { id: 'c1', name: 'My Day', items: [{ id: 'i1', exerciseId: 'push-up', sets: 3, reps: '12' }] },
    ];
    const suggested: RoutineDay[] = [
      { id: 's1', name: 'Suggested', items: [{ id: 'i2', exerciseId: 'bench-press', sets: 4, reps: '8' }] },
    ];

    expect(applyRoutineSuggestion(current, suggested, false)).toBe(current);
    expect(applyRoutineSuggestion(current, suggested, true)).toEqual(suggested);
  });

  it('test_getRoutineRationale_returns_evidence_based_guidance', () => {
    const plan = suggestRoutine({ ...baseProfile, daysPerWeek: 4, experience: 'mid' }, EXERCISE_SEED);
    const rationale = getRoutineRationale({ ...baseProfile, daysPerWeek: 4, experience: 'mid' }, plan, EXERCISE_SEED);

    expect(rationale.splitLabel).toContain('Upper / Lower');
    expect(rationale.frequencyNote).toContain('2×/week');
    expect(rationale.volumeNote).toContain('10–16');
    expect(rationale.orderNote.toLowerCase()).toContain('compound');
    expect(rationale.progressionNote.toLowerCase()).toContain('double progression');
  });
});
