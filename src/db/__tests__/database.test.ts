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

  it('test_chat_sessions_persist_and_roundtrip_backup', async () => {
    await db.chatSessions.put({
      id: 'sess-1',
      title: 'Bench press stall',
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      messages: [
        { role: 'user', text: 'Why did my bench stall?', createdAt: '2026-12-25T10:00:00.000Z' },
        { role: 'assistant', text: 'Check protein and sleep.', createdAt: '2026-12-25T10:00:05.000Z' },
      ],
      createdAt: '2026-12-25T10:00:00.000Z',
      updatedAt: '2026-12-25T10:00:05.000Z',
    });

    const exported = await exportBackup();
    expect(exported.tables.chatSessions).toHaveLength(1);

    await db.chatSessions.clear();
    expect(await db.chatSessions.count()).toBe(0);

    await importBackup(exported);
    const restored = await db.chatSessions.get('sess-1');
    expect(restored?.title).toBe('Bench press stall');
    expect(restored?.messages).toHaveLength(2);
  });

  it('test_importBackup_accepts_legacy_v1_without_chatSessions', async () => {
    const legacy = {
      version: 1,
      exportedAt: '2026-12-25T00:00:00.000Z',
      tables: {
        profile: [sampleProfile],
        exercises: [],
        workoutSets: [],
        foodEntries: [],
        savedMeals: [],
        bodyWeights: [],
      },
    } as unknown as BackupPayload;

    await importBackup(legacy);
    expect(await db.profile.get('me')).toEqual(sampleProfile);
    expect(await db.chatSessions.count()).toBe(0);
  });
});
