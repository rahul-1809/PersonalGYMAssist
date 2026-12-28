import type { SupabaseClient } from '@supabase/supabase-js';
import { db } from '../db/database';
import type {
  BodyWeightEntry,
  ChatSession,
  Exercise,
  FoodEntry,
  Profile,
  SavedMeal,
  StepEntry,
  WorkoutSet,
} from '../types';

function dedupeById<T extends { id: string }>(rows: T[]): T[] {
  const map = new Map<string, T>();
  for (const row of rows) {
    map.set(row.id, row);
  }
  return Array.from(map.values());
}

export function normalizeTimestamp(ts?: string): string {
  if (!ts) return '';
  const parsed = Date.parse(ts);
  return Number.isNaN(parsed) ? ts : new Date(parsed).toISOString();
}

export function wsId(s: WorkoutSet): string {
  return `ws-${s.date}-${s.exerciseId}-${s.setNumber}-${s.reps}-${s.weight}-${normalizeTimestamp(s.createdAt) || s.id || 0}`;
}

export function feId(f: FoodEntry): string {
  return `fe-${f.date}-${f.food.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${normalizeTimestamp(f.createdAt) || f.id || 0}`;
}

function smId(m: SavedMeal): string {
  return `sm-${m.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
}

function bwId(b: BodyWeightEntry): string {
  return `bw-${b.date}-${b.weight}`;
}

function slId(userId: string, s: StepEntry): string {
  return `sl-${userId}-${s.date}`;
}

export async function pushLocalToCloud(client: SupabaseClient, userId: string): Promise<void> {
  const [profile, exercises, workoutSets, foodEntries, savedMeals, bodyWeights, stepLogs, chatSessions] =
    await Promise.all([
      db.profile.get('me'),
      db.exercises.toArray(),
      db.workoutSets.toArray(),
      db.foodEntries.toArray(),
      db.savedMeals.toArray(),
      db.bodyWeights.toArray(),
      db.stepLogs.toArray(),
      db.chatSessions.toArray(),
    ]);

  if (profile) {
    const { error } = await client.from('profiles').upsert({
      user_id: userId,
      name: profile.name,
      height_cm: profile.heightCm,
      weight_kg: profile.weightKg,
      age: profile.age,
      sex: profile.sex,
      goal: profile.goal,
      experience: profile.experience,
      medical_issues: profile.medicalIssues,
      injuries: profile.injuries,
      diet: profile.diet,
      allergies: profile.allergies,
      days_per_week: profile.daysPerWeek,
      time_per_session: profile.timePerSession,
      available_equipment: profile.availableEquipment,
      unit: profile.unit,
      calorie_target: profile.calorieTarget,
      protein_target: profile.proteinTarget,
      step_target: profile.stepTarget ?? 8000,
      routine: profile.routine,
      updated_at: profile.updatedAt,
    });
    if (error) throw new Error(`Profile sync failed: ${error.message}`);
  }

  const customExercises = exercises.filter((e) => e.isCustom);
  if (customExercises.length > 0) {
    const { error } = await client.from('exercises').upsert(
      customExercises.map((e) => ({
        id: e.id,
        user_id: userId,
        name: e.name,
        muscle_group: e.muscleGroup,
        equipment: e.equipment,
        is_custom: true,
      })),
    );
    if (error) throw new Error(`Exercises sync failed: ${error.message}`);
  }

  if (workoutSets.length > 0) {
    const rows = dedupeById(
      workoutSets.map((s) => ({
        id: wsId(s),
        user_id: userId,
        date: s.date,
        exercise_id: s.exerciseId,
        set_number: s.setNumber,
        reps: s.reps,
        weight: s.weight,
        is_warmup: s.isWarmup,
        notes: s.notes,
        created_at: s.createdAt || new Date().toISOString(),
      })),
    );
    const { error } = await client.from('workout_sets').upsert(rows);
    if (error) throw new Error(`Workout sets sync failed: ${error.message}`);
  }

  if (foodEntries.length > 0) {
    const rows = dedupeById(
      foodEntries.map((f) => ({
        id: feId(f),
        user_id: userId,
        date: f.date,
        food: f.food,
        quantity: f.quantity,
        calories: f.calories,
        protein_grams: f.proteinGrams,
        created_at: f.createdAt || new Date().toISOString(),
      })),
    );
    const { error } = await client.from('food_entries').upsert(rows);
    if (error) throw new Error(`Food sync failed: ${error.message}`);
  }

  if (savedMeals.length > 0) {
    const rows = dedupeById(
      savedMeals.map((m) => ({
        id: smId(m),
        user_id: userId,
        name: m.name,
        quantity: m.quantity,
        calories: m.calories,
        protein_grams: m.proteinGrams,
      })),
    );
    const { error } = await client.from('saved_meals').upsert(rows);
    if (error) throw new Error(`Saved meals sync failed: ${error.message}`);
  }

  if (bodyWeights.length > 0) {
    const rows = dedupeById(
      bodyWeights.map((b) => ({
        id: bwId(b),
        user_id: userId,
        date: b.date,
        weight: b.weight,
      })),
    );
    const { error } = await client.from('body_weights').upsert(rows);
    if (error) throw new Error(`Body weights sync failed: ${error.message}`);
  }

  if (stepLogs.length > 0) {
    const rows = dedupeById(
      stepLogs.map((s) => ({
        id: slId(userId, s),
        user_id: userId,
        date: s.date,
        steps: s.steps,
        updated_at: s.updatedAt || new Date().toISOString(),
      })),
    );
    const { error } = await client.from('step_logs').upsert(rows);
    if (error) throw new Error(`Step logs sync failed: ${error.message}`);
  }

  if (chatSessions.length > 0) {
    const rows = dedupeById(
      chatSessions.map((c) => ({
        id: c.id,
        user_id: userId,
        title: c.title,
        provider: c.provider,
        model: c.model,
        messages: c.messages,
        created_at: c.createdAt,
        updated_at: c.updatedAt,
      })),
    );
    const { error } = await client.from('chat_sessions').upsert(rows);
    if (error) throw new Error(`Chat sessions sync failed: ${error.message}`);
  }
}

const LAST_SYNC_KEY = 'my_gym_app_last_synced_at';

export function hasSyncedBefore(): boolean {
  try {
    return Boolean(localStorage.getItem(LAST_SYNC_KEY));
  } catch {
    return false;
  }
}

function markSynced(): void {
  try {
    localStorage.setItem(LAST_SYNC_KEY, new Date().toISOString());
  } catch {
    // ignore storage errors
  }
}

export async function pullCloudToLocal(
  client: SupabaseClient,
  userId: string,
  clearEmptyTables = false,
): Promise<void> {
  const [profRes, exRes, wsRes, feRes, smRes, bwRes, slRes, csRes] = await Promise.all([
    client.from('profiles').select('*').eq('user_id', userId).maybeSingle(),
    client.from('exercises').select('*').eq('user_id', userId),
    client.from('workout_sets').select('*').eq('user_id', userId),
    client.from('food_entries').select('*').eq('user_id', userId),
    client.from('saved_meals').select('*').eq('user_id', userId),
    client.from('body_weights').select('*').eq('user_id', userId),
    client.from('step_logs').select('*').eq('user_id', userId),
    client.from('chat_sessions').select('*').eq('user_id', userId),
  ]);

  for (const r of [profRes, exRes, wsRes, feRes, smRes, bwRes, slRes, csRes]) {
    if (r.error) throw new Error(`Cloud pull failed: ${r.error.message}`);
  }

  await db.transaction(
    'rw',
    [db.profile, db.exercises, db.workoutSets, db.foodEntries, db.savedMeals, db.bodyWeights, db.stepLogs, db.chatSessions],
    async () => {
      if (profRes.data) {
        const p = profRes.data;
        const local: Profile = {
          id: 'me',
          name: p.name ?? '',
          heightCm: Number(p.height_cm ?? 170),
          weightKg: Number(p.weight_kg ?? 70),
          age: Number(p.age ?? 24),
          sex: p.sex ?? 'male',
          goal: p.goal ?? 'general fitness',
          experience: p.experience ?? 'beginner',
          medicalIssues: p.medical_issues ?? '',
          injuries: p.injuries ?? '',
          diet: p.diet ?? 'non-veg',
          allergies: p.allergies ?? '',
          daysPerWeek: Number(p.days_per_week ?? 3),
          timePerSession: Number(p.time_per_session ?? 60),
          availableEquipment: Array.isArray(p.available_equipment) ? p.available_equipment : [],
          unit: p.unit ?? 'kg',
          calorieTarget: Number(p.calorie_target ?? 2200),
          proteinTarget: Number(p.protein_target ?? 110),
          stepTarget: Number(p.step_target ?? 8000),
          routine: Array.isArray(p.routine) ? p.routine : [],
          updatedAt: p.updated_at ?? new Date().toISOString(),
        };
        await db.profile.put(local);
      } else if (clearEmptyTables) {
        await db.profile.clear();
      }

      if (exRes.data && exRes.data.length > 0) {
        const mapped: Exercise[] = exRes.data.map((e) => ({
          id: e.id,
          name: e.name,
          muscleGroup: e.muscle_group,
          equipment: e.equipment,
          isCustom: Boolean(e.is_custom),
        }));
        await db.exercises.bulkPut(mapped);
      }

      if (wsRes.data && (wsRes.data.length > 0 || clearEmptyTables)) {
        await db.workoutSets.clear();
        if (wsRes.data.length > 0) {
          await db.workoutSets.bulkAdd(
            wsRes.data.map((s) => ({
              date: s.date,
              exerciseId: s.exercise_id,
              setNumber: Number(s.set_number),
              reps: Number(s.reps),
              weight: Number(s.weight),
              isWarmup: Boolean(s.is_warmup),
              notes: s.notes ?? '',
              createdAt: normalizeTimestamp(s.created_at),
            })),
          );
        }
      }

      if (feRes.data && (feRes.data.length > 0 || clearEmptyTables)) {
        await db.foodEntries.clear();
        if (feRes.data.length > 0) {
          await db.foodEntries.bulkAdd(
            feRes.data.map((f) => ({
              date: f.date,
              food: f.food,
              quantity: f.quantity ?? '1 serving',
              calories: Number(f.calories),
              proteinGrams: Number(f.protein_grams),
              createdAt: normalizeTimestamp(f.created_at),
            })),
          );
        }
      }

      if (smRes.data && (smRes.data.length > 0 || clearEmptyTables)) {
        await db.savedMeals.clear();
        if (smRes.data.length > 0) {
          await db.savedMeals.bulkAdd(
            smRes.data.map((m) => ({
              name: m.name,
              quantity: m.quantity ?? '1 serving',
              calories: Number(m.calories),
              proteinGrams: Number(m.protein_grams),
            })),
          );
        }
      }

      if (bwRes.data && (bwRes.data.length > 0 || clearEmptyTables)) {
        await db.bodyWeights.clear();
        if (bwRes.data.length > 0) {
          await db.bodyWeights.bulkAdd(
            bwRes.data.map((b) => ({
              date: b.date,
              weight: Number(b.weight),
            })),
          );
        }
      }

      if (slRes.data && (slRes.data.length > 0 || clearEmptyTables)) {
        if (clearEmptyTables) await db.stepLogs.clear();
        if (slRes.data.length > 0) {
          await db.stepLogs.bulkPut(
            slRes.data.map((s) => ({
              date: s.date,
              steps: Number(s.steps),
              updatedAt: s.updated_at ?? new Date().toISOString(),
            })),
          );
        }
      }

      if (csRes.data && (csRes.data.length > 0 || clearEmptyTables)) {
        if (clearEmptyTables) await db.chatSessions.clear();
        if (csRes.data.length > 0) {
          const mapped: ChatSession[] = csRes.data.map((c) => ({
            id: c.id,
            title: c.title,
            provider: c.provider,
            model: c.model,
            messages: Array.isArray(c.messages) ? c.messages : [],
            createdAt: c.created_at,
            updatedAt: c.updated_at,
          }));
          await db.chatSessions.bulkPut(mapped);
        }
      }
    },
  );
}

export async function syncWithCloud(client: SupabaseClient, userId: string): Promise<void> {
  if (hasSyncedBefore()) {
    // Cloud is authoritative once a device has synced: pull first so deletes/clears propagate
    await pullCloudToLocal(client, userId, true);
  } else {
    // First-time sign-in on a device: upload any local data first, then pull merged state
    await pushLocalToCloud(client, userId);
    await pullCloudToLocal(client, userId, false);
  }
  markSynced();
}

export async function clearAllLocalLogs(includeProfile = false): Promise<void> {
  await db.transaction(
    'rw',
    [db.profile, db.workoutSets, db.foodEntries, db.savedMeals, db.bodyWeights, db.stepLogs, db.chatSessions],
    async () => {
      await Promise.all([
        db.workoutSets.clear(),
        db.foodEntries.clear(),
        db.savedMeals.clear(),
        db.bodyWeights.clear(),
        db.stepLogs.clear(),
        db.chatSessions.clear(),
        includeProfile ? db.profile.clear() : Promise.resolve(),
      ]);
    },
  );
}

export async function clearCloudLogs(
  client: SupabaseClient,
  userId: string,
  includeProfile = false,
): Promise<void> {
  const tables = ['workout_sets', 'food_entries', 'saved_meals', 'body_weights', 'step_logs', 'chat_sessions'];
  if (includeProfile) tables.push('profiles');

  for (const table of tables) {
    const { error } = await client.from(table).delete().eq('user_id', userId);
    if (error) throw new Error(`Failed clearing ${table}: ${error.message}`);
  }
}

export async function deleteCloudWorkoutSet(
  client: SupabaseClient,
  entry: WorkoutSet,
): Promise<void> {
  const { data } = await client.auth.getUser();
  if (!data.user) return;
  await client.from('workout_sets').delete().eq('user_id', data.user.id).eq('id', wsId(entry));
}

export async function deleteCloudFoodEntry(
  client: SupabaseClient,
  entry: FoodEntry,
): Promise<void> {
  const { data } = await client.auth.getUser();
  if (!data.user) return;
  await client.from('food_entries').delete().eq('user_id', data.user.id).eq('id', feId(entry));
}

export async function deleteCloudChatSession(
  client: SupabaseClient,
  sessionId: string,
): Promise<void> {
  const { data } = await client.auth.getUser();
  if (!data.user) return;
  await client.from('chat_sessions').delete().eq('user_id', data.user.id).eq('id', sessionId);
}
