import { db } from './database';
import type { BackupPayload } from '../types';

export async function exportBackup(): Promise<BackupPayload> {
  const [profile, exercises, workoutSets, foodEntries, savedMeals, bodyWeights] =
    await Promise.all([
      db.profile.toArray(),
      db.exercises.toArray(),
      db.workoutSets.toArray(),
      db.foodEntries.toArray(),
      db.savedMeals.toArray(),
      db.bodyWeights.toArray(),
    ]);

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    tables: {
      profile,
      exercises,
      workoutSets,
      foodEntries,
      savedMeals,
      bodyWeights,
    },
  };
}

function isValidBackupPayload(value: unknown): value is BackupPayload {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<BackupPayload>;
  if (candidate.version !== 1 || !candidate.tables || typeof candidate.tables !== 'object') {
    return false;
  }
  const tables = candidate.tables;
  return (
    Array.isArray(tables.profile) &&
    Array.isArray(tables.exercises) &&
    Array.isArray(tables.workoutSets) &&
    Array.isArray(tables.foodEntries) &&
    Array.isArray(tables.savedMeals) &&
    Array.isArray(tables.bodyWeights)
  );
}

export async function importBackup(payload: BackupPayload): Promise<void> {
  if (!isValidBackupPayload(payload)) {
    throw new Error('Invalid backup payload: expected version 1 with all tables.');
  }

  await db.transaction(
    'rw',
    [db.profile, db.exercises, db.workoutSets, db.foodEntries, db.savedMeals, db.bodyWeights],
    async () => {
      await Promise.all([
        db.profile.clear(),
        db.exercises.clear(),
        db.workoutSets.clear(),
        db.foodEntries.clear(),
        db.savedMeals.clear(),
        db.bodyWeights.clear(),
      ]);

      await Promise.all([
        payload.tables.profile.length ? db.profile.bulkPut(payload.tables.profile) : Promise.resolve(),
        payload.tables.exercises.length ? db.exercises.bulkPut(payload.tables.exercises) : Promise.resolve(),
        payload.tables.workoutSets.length ? db.workoutSets.bulkPut(payload.tables.workoutSets) : Promise.resolve(),
        payload.tables.foodEntries.length ? db.foodEntries.bulkPut(payload.tables.foodEntries) : Promise.resolve(),
        payload.tables.savedMeals.length ? db.savedMeals.bulkPut(payload.tables.savedMeals) : Promise.resolve(),
        payload.tables.bodyWeights.length ? db.bodyWeights.bulkPut(payload.tables.bodyWeights) : Promise.resolve(),
      ]);
    },
  );
}
