import Dexie, { type Table } from 'dexie';
import type {
  BodyWeightEntry,
  ChatSession,
  Exercise,
  FoodEntry,
  Profile,
  SavedMeal,
  WorkoutSet,
} from '../types';
import { EXERCISE_SEED } from './exerciseSeed';

export class GymDatabase extends Dexie {
  profile!: Table<Profile, string>;
  exercises!: Table<Exercise, string>;
  workoutSets!: Table<WorkoutSet, number>;
  foodEntries!: Table<FoodEntry, number>;
  savedMeals!: Table<SavedMeal, number>;
  bodyWeights!: Table<BodyWeightEntry, number>;
  chatSessions!: Table<ChatSession, string>;

  constructor() {
    super('MyGymAppDB');
    this.version(1).stores({
      profile: 'id',
      exercises: 'id, muscleGroup, equipment',
      workoutSets: '++id, date, exerciseId, [date+exerciseId]',
      foodEntries: '++id, date',
      savedMeals: '++id, name',
      bodyWeights: '++id, date',
    });
    this.version(2).stores({
      profile: 'id',
      exercises: 'id, muscleGroup, equipment',
      workoutSets: '++id, date, exerciseId, [date+exerciseId]',
      foodEntries: '++id, date',
      savedMeals: '++id, name',
      bodyWeights: '++id, date',
      chatSessions: 'id, updatedAt',
    });
  }
}

export const db = new GymDatabase();

export async function ensureSeeded(): Promise<void> {
  const existing = await db.exercises.count();
  if (existing === 0) {
    await db.exercises.bulkPut(EXERCISE_SEED);
  }
}
