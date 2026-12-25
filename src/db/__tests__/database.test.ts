import { describe, it, expect, beforeEach } from 'vitest';
import { db, ensureSeeded } from '../database';
import { exportBackup, importBackup } from '../backup';
import type { BackupPayload, Profile } from '../../types';

const sampleProfile: Profile = {
  id: 'me',
  name: 'Rahul',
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
  routine: [
    {
      id: 'day-1',
      name: 'Upper A',
      items: [{ id: 'item-1', exerciseId: 'bench-press', sets: 3, reps: '8-10' }],
    },
  ],
  updatedAt: '2026-12-25T00:00:00.000Z',
};

describe('database and backup', () => {
  beforeEach(async () => {
    await db.transaction(
      'rw',
      [db.profile, db.exercises, db.workoutSets, db.foodEntries, db.savedMeals, db.bodyWeights],
      async () => {
        await db.profile.clear();
        await db.exercises.clear();
        await db.workoutSets.clear();
        await db.foodEntries.clear();
        await db.savedMeals.clear();
        await db.bodyWeights.clear();
      },
    );
  });

  it('test_ensureSeeded_is_idempotent', async () => {
    await ensureSeeded();
    const firstCount = await db.exercises.count();
    await ensureSeeded();
    const secondCount = await db.exercises.count();

    expect(firstCount).toBeGreaterThan(20);
    expect(secondCount).toBe(firstCount);

    const groups = new Set((await db.exercises.toArray()).map((e) => e.muscleGroup));
    expect(groups.has('chest')).toBe(true);
    expect(groups.has('back')).toBe(true);
    expect(groups.has('legs')).toBe(true);
    expect(groups.has('shoulders')).toBe(true);
    expect(groups.has('arms')).toBe(true);
    expect(groups.has('core')).toBe(true);
  });

  it('test_export_and_import_roundtrip', async () => {
    await ensureSeeded();
    await db.profile.put(sampleProfile);
    await db.workoutSets.add({
      date: '2026-12-25',
      exerciseId: 'bench-press',
      setNumber: 1,
      reps: 8,
      weight: 60,
      isWarmup: false,
      notes: 'Felt solid',
      createdAt: '2026-12-25T10:00:00.000Z',
    });
    await db.foodEntries.add({
      date: '2026-12-25',
      food: 'Chicken rice bowl',
      quantity: '1 bowl',
      calories: 650,
      proteinGrams: 48,
      createdAt: '2026-12-25T13:00:00.000Z',
    });
    await db.savedMeals.add({
      name: 'Protein oats',
      quantity: '1 bowl',
      calories: 420,
      proteinGrams: 32,
    });
    await db.bodyWeights.add({
      date: '2026-12-25',
      weight: 72.1,
    });

    const exported = await exportBackup();
    expect(exported.version).toBe(1);

    await db.transaction(
      'rw',
      [db.profile, db.exercises, db.workoutSets, db.foodEntries, db.savedMeals, db.bodyWeights],
      async () => {
        await db.profile.clear();
        await db.exercises.clear();
        await db.workoutSets.clear();
        await db.foodEntries.clear();
        await db.savedMeals.clear();
        await db.bodyWeights.clear();
      },
    );

    await importBackup(exported);

    expect(await db.profile.get('me')).toEqual(sampleProfile);
    expect(await db.workoutSets.count()).toBe(1);
    expect(await db.foodEntries.count()).toBe(1);
    expect(await db.savedMeals.count()).toBe(1);
    expect(await db.bodyWeights.count()).toBe(1);
  });

  it('test_importBackup_rejects_invalid_payload', async () => {
    await db.profile.put(sampleProfile);
    const bad = { foo: 'bar' } as unknown as BackupPayload;

    await expect(importBackup(bad)).rejects.toThrow(/invalid backup/i);
    expect(await db.profile.get('me')).toEqual(sampleProfile);
  });
});
