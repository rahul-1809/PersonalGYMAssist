import { useState } from 'react';
import { Check, ChevronDown, Footprints, Copy, Pencil, Plus, Search, Sparkles, Trash2, X } from 'lucide-react';
import { db } from '../db/database';
import { getTodayISO } from '../lib/dates';
import { supabase } from '../lib/supabase';
import { deleteCloudFoodEntry, deleteCloudWorkoutSet } from '../lib/cloudSync';
import { calculateDailyTotals, cloneFoodEntriesForDate, getPreviousDate } from '../lib/food';
import {
  estimateFoodLocally,
  estimateFoodWithAi,
  loadSavedAiConfig,
} from '../lib/nutritionEstimate';
import {
  scaleFoodMacros,
  searchLocalAndSavedFoods,
  searchRemoteFoodDatabases,
  type FoodDbItem,
} from '../lib/foodDatabase';
import { formatLastSessionSummary, getLastSessionSets } from '../lib/workouts';
import { RoutineScreen } from './RoutineScreen';
import { RestTimer } from '../components/RestTimer';
import type { Exercise, FoodEntry, MuscleGroup, Profile, SavedMeal, StepEntry, WorkoutSet } from '../types';

export type LogTab = 'workout' | 'food' | 'steps' | 'routine';

interface LogScreenProps {
  initialTab?: LogTab;
  profile: Profile | null;
  exercises: Exercise[];
  workoutSets: WorkoutSet[];
  foodEntries: FoodEntry[];
  savedMeals: SavedMeal[];
  stepLogs?: StepEntry[];
  onDataChanged: () => Promise<void>;
  onGoToProfile?: () => void;
}

function getPlannedDayForDate(profile: Profile | null, dateISO: string) {
  const routineDays = profile?.routine ?? [];
  if (routineDays.length === 0) return null;
  const weekdayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const parsed = new Date(`${dateISO}T00:00:00`);
  const dayOfWeekIdx = Number.isNaN(parsed.getTime()) ? new Date().getDay() : parsed.getDay();
  const weekday = weekdayNames[dayOfWeekIdx];
  const hasNamedWeekdays = routineDays.some((d) =>
    weekdayNames.some((w) => d.name.toLowerCase().includes(w)),
  );
  if (hasNamedWeekdays) {
    return routineDays.find((d) => d.name.toLowerCase().includes(weekday)) ?? null;
  }
  return routineDays[dayOfWeekIdx % routineDays.length];
}

export function LogScreen({
  initialTab = 'workout',
  profile,
  exercises,
  workoutSets,
  foodEntries,
  savedMeals,
  stepLogs = [],
  onDataChanged,
  onGoToProfile = () => {},
}: LogScreenProps) {
  const [tab, setTab] = useState<LogTab>(initialTab);
  const [date, setDate] = useState<string>(getTodayISO());

  const initialPlannedDay = getPlannedDayForDate(profile, getTodayISO());
  const initialExerciseId =
    initialPlannedDay?.items[0]?.exerciseId ?? exercises[0]?.id ?? 'bench-press';

  // Workout form state
  const [exerciseId, setExerciseId] = useState<string>(initialExerciseId);
  const [weight, setWeight] = useState<string>('');
  const [reps, setReps] = useState<string>('8');
  const [isWarmup, setIsWarmup] = useState<boolean>(false);
  const [notes, setNotes] = useState<string>('');
  const [newExName, setNewExName] = useState<string>('');
  const [newExGroup, setNewExGroup] = useState<MuscleGroup>('chest');
  const [showCustomEx, setShowCustomEx] = useState<boolean>(false);
  const [expandedExercises, setExpandedExercises] = useState<Set<string>>(() => new Set());
  const [editingSetId, setEditingSetId] = useState<number | null>(null);
  const [editWeight, setEditWeight] = useState<string>('');
  const [editReps, setEditReps] = useState<string>('');
  const [editIsWarmup, setEditIsWarmup] = useState<boolean>(false);
  const [editNotes, setEditNotes] = useState<string>('');

  // Food form state
  const [food, setFood] = useState<string>('');
  const [quantity, setQuantity] = useState<string>('1 serving');
  const [calories, setCalories] = useState<string>('');
  const [protein, setProtein] = useState<string>('');
  const [saveAsMeal, setSaveAsMeal] = useState<boolean>(false);
  const [foodMessage, setFoodMessage] = useState<string>('');
  const [estimating, setEstimating] = useState<boolean>(false);
  const [dbSearching, setDbSearching] = useState<boolean>(false);
  const [dbResults, setDbResults] = useState<FoodDbItem[]>([]);
  const [selectedDbItem, setSelectedDbItem] = useState<FoodDbItem | null>(null);
  const [dbGrams, setDbGrams] = useState<string>('100');

  // Steps form state
  const existingStepsForDate = stepLogs.find((s) => s.date === date);
  const [stepsInput, setStepsInput] = useState<string>(() =>
    existingStepsForDate ? String(existingStepsForDate.steps) : '',
  );
  const [stepsMessage, setStepsMessage] = useState<string>('');
  const stepTarget = profile?.stepTarget ?? 8000;
  const sortedStepLogs = [...stepLogs].sort((a, b) => b.date.localeCompare(a.date));

  const unit = profile?.unit ?? 'kg';
  const exById = new Map(exercises.map((e) => [e.id, e]));

  const plannedDayForDate = getPlannedDayForDate(profile, date);
  const plannedExercises = plannedDayForDate
    ? plannedDayForDate.items
        .map((item) => exById.get(item.exerciseId))
        .filter((ex): ex is Exercise => Boolean(ex))
    : [];
  const primaryExercises =
    plannedExercises.length > 0
      ? plannedExercises.some((ex) => ex.id === exerciseId)
        ? plannedExercises
        : [
            ...plannedExercises,
            ...(exById.get(exerciseId) ? [exById.get(exerciseId)!] : []),
          ]
      : exercises;

  const todaySets = workoutSets
    .filter((s) => s.date === date)
    .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));

  // Group today's sets by exerciseId for collapsible accordion display
  const groupedTodaySets: Array<{
    exerciseId: string;
    name: string;
    sets: WorkoutSet[];
    bestWorking: WorkoutSet | null;
    warmupCount: number;
  }> = [];
  const groupIndexByEx = new Map<string, number>();
  for (const s of todaySets) {
    let idx = groupIndexByEx.get(s.exerciseId);
    if (idx === undefined) {
      idx = groupedTodaySets.length;
      groupIndexByEx.set(s.exerciseId, idx);
      groupedTodaySets.push({
        exerciseId: s.exerciseId,
        name: exById.get(s.exerciseId)?.name ?? s.exerciseId,
        sets: [],
        bestWorking: null,
        warmupCount: 0,
      });
    }
    const group = groupedTodaySets[idx];
    group.sets.push(s);
    if (s.isWarmup) {
      group.warmupCount += 1;
    } else if (
      !group.bestWorking ||
      s.weight > group.bestWorking.weight ||
      (s.weight === group.bestWorking.weight && s.reps > group.bestWorking.reps)
    ) {
      group.bestWorking = s;
    }
  }

  function toggleExerciseGroup(exId: string) {
    setExpandedExercises((prev) => {
      const next = new Set(prev);
      if (next.has(exId)) {
        next.delete(exId);
      } else {
        next.add(exId);
      }
      return next;
    });
  }

  const lastSession = getLastSessionSets(workoutSets, exerciseId, date);

  const todayFood = foodEntries.filter((f) => f.date === date);
  const foodTotals = calculateDailyTotals(todayFood);
  const calTarget = profile?.calorieTarget ?? 0;
  const proTarget = profile?.proteinTarget ?? 0;

  async function handleAddSet(e: React.FormEvent) {
    e.preventDefault();
    const repsNum = Number(reps);
    const weightNum = Number(weight || 0);
    if (!exerciseId || !Number.isFinite(repsNum) || repsNum <= 0 || !Number.isFinite(weightNum) || weightNum < 0) {
      return;
    }

    const existingForEx = todaySets.filter((s) => s.exerciseId === exerciseId);
    const nextSetNumber = existingForEx.reduce((max, s) => Math.max(max, s.setNumber), 0) + 1;
    await db.workoutSets.add({
      date,
      exerciseId,
      setNumber: nextSetNumber,
      reps: repsNum,
      weight: weightNum,
      isWarmup,
      notes: notes.trim(),
      createdAt: new Date().toISOString(),
    });
    setNotes('');
    setExpandedExercises((prev) => {
      const next = new Set(prev);
      next.add(exerciseId);
      return next;
    });
    await onDataChanged();
  }

  async function handleDeleteSet(id?: number) {
    if (id === undefined) return;
    if (editingSetId === id) setEditingSetId(null);
    const target = workoutSets.find((s) => s.id === id) ?? (await db.workoutSets.get(id));
    await db.workoutSets.delete(id);
    if (supabase && target) {
      try {
        await deleteCloudWorkoutSet(supabase, target);
      } catch {
        // local delete already succeeded
      }
    }
    await onDataChanged();
  }

  function startEditSet(entry: WorkoutSet) {
    if (entry.id === undefined) return;
    setEditingSetId(entry.id);
    setEditWeight(String(entry.weight));
    setEditReps(String(entry.reps));
    setEditIsWarmup(entry.isWarmup);
    setEditNotes(entry.notes);
  }

  async function handleSaveEditSet(entry: WorkoutSet) {
    const repsNum = Number(editReps);
    const weightNum = Number(editWeight || 0);
    if (
      entry.id === undefined ||
      !Number.isFinite(repsNum) ||
      repsNum <= 0 ||
      !Number.isFinite(weightNum) ||
      weightNum < 0
    ) {
      return;
    }

    const updated: WorkoutSet = {
      ...entry,
      weight: weightNum,
      reps: repsNum,
      isWarmup: editIsWarmup,
      notes: editNotes.trim(),
    };

    const idChanged = entry.weight !== weightNum || entry.reps !== repsNum;
    if (supabase && idChanged) {
      try {
        await deleteCloudWorkoutSet(supabase, entry);
      } catch {
        // continue with local update and cloud upsert
      }
    }

    await db.workoutSets.put(updated);
    setEditingSetId(null);
    await onDataChanged();
  }

  async function handleAddCustomExercise() {
    const trimmed = newExName.trim();
    if (!trimmed) return;
    const id = `custom-${trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`;
    await db.exercises.put({
      id,
      name: trimmed,
      muscleGroup: newExGroup,
      equipment: 'bodyweight',
      isCustom: true,
    });
    setExerciseId(id);
    setNewExName('');
    setShowCustomEx(false);
    await onDataChanged();
  }

  async function handleSearchFoodDb() {
    const query = food.trim();
    if (!query) {
      setFoodMessage('Enter a food name first (e.g. oats, paneer, idli, black chana).');
      return;
    }
    setDbSearching(true);
    setSelectedDbItem(null);
    const localHits = searchLocalAndSavedFoods(query, savedMeals);
    setDbResults(localHits);
    setFoodMessage(
      localHits.length > 0
        ? `Found ${localHits.length} local match(es). Checking USDA & Open Food Facts...`
        : 'Searching USDA & Open Food Facts...',
    );

    const remoteHits = await searchRemoteFoodDatabases(query);
    const merged = [...localHits, ...remoteHits];
    setDbResults(merged);
    setDbSearching(false);
    if (merged.length === 0) {
      setFoodMessage('No database matches found. Try a simpler name or use AI Estimate.');
    } else {
      setFoodMessage(`Found ${merged.length} match(es). Tap one to apply exact macros.`);
    }
  }

  function handleSelectDbItem(item: FoodDbItem) {
    if (item.source === 'Saved' && item.exactCalories !== undefined && item.exactProtein !== undefined) {
      setFood(item.name);
      setQuantity(item.servingLabel);
      setCalories(String(item.exactCalories));
      setProtein(String(item.exactProtein));
      setDbResults([]);
      setSelectedDbItem(null);
      setFoodMessage(`Applied saved meal: ${item.name}.`);
      return;
    }
    setSelectedDbItem(item);
    setDbGrams(String(item.servingGrams || 100));
  }

  function handleApplyDbItem() {
    if (!selectedDbItem) return;
    const g = Number(dbGrams);
    if (!Number.isFinite(g) || g <= 0) return;
    const macros = scaleFoodMacros(selectedDbItem, g);
    setFood(selectedDbItem.name);
    setQuantity(`${g}g`);
    setCalories(String(macros.calories));
    setProtein(String(macros.proteinGrams));
    setFoodMessage(`Applied ${selectedDbItem.source}: ${macros.calories} kcal, ${macros.proteinGrams}g protein for ${g}g.`);
    setSelectedDbItem(null);
    setDbResults([]);
  }

  async function handleEstimateFood() {
    const trimmed = food.trim();
    if (!trimmed) {
      setFoodMessage('Type a food name first (e.g. black channa).');
      return;
    }
    setEstimating(true);
    setFoodMessage('');

    const aiConfig = loadSavedAiConfig();
    if (aiConfig) {
      try {
        const est = await estimateFoodWithAi(aiConfig, trimmed, quantity);
        setCalories(String(est.calories));
        setProtein(String(est.proteinGrams));
        setFoodMessage(est.note);
        setEstimating(false);
        return;
      } catch {
        // Fall back smoothly to built-in local table
      }
    }

    const local = estimateFoodLocally(trimmed, quantity);
    if (local) {
      setCalories(String(local.calories));
      setProtein(String(local.proteinGrams));
      setFoodMessage(local.note);
    } else {
      setFoodMessage(
        aiConfig
          ? 'Could not estimate automatically. Enter calories and protein manually.'
          : 'No quick match found. Add an API key in Ask → Settings for AI estimates, or enter values manually.',
      );
    }
    setEstimating(false);
  }

  async function handleAddFood(e: React.FormEvent) {
    e.preventDefault();
    const name = food.trim();
    if (!name || calories.trim() === '' || protein.trim() === '') {
      setFoodMessage('Enter food name, calories, and protein.');
      return;
    }
    const calNum = Number(calories);
    const proNum = Number(protein);
    if (!Number.isFinite(calNum) || calNum < 0 || !Number.isFinite(proNum) || proNum < 0) {
      setFoodMessage('Calories and protein must be 0 or higher.');
      return;
    }

    await db.foodEntries.add({
      date,
      food: name,
      quantity: quantity.trim() || '1 serving',
      calories: calNum,
      proteinGrams: proNum,
      createdAt: new Date().toISOString(),
    });

    if (saveAsMeal) {
      await db.savedMeals.add({
        name,
        quantity: quantity.trim() || '1 serving',
        calories: calNum,
        proteinGrams: proNum,
      });
    }

    setFood('');
    setCalories('');
    setProtein('');
    setSaveAsMeal(false);
    setFoodMessage('');
    await onDataChanged();
  }

  async function handleQuickAddMeal(meal: SavedMeal) {
    await db.foodEntries.add({
      date,
      food: meal.name,
      quantity: meal.quantity,
      calories: meal.calories,
      proteinGrams: meal.proteinGrams,
      createdAt: new Date().toISOString(),
    });
    setFoodMessage(`Added ${meal.name}.`);
    await onDataChanged();
  }

  async function handleRepeatYesterday() {
    const prevDate = getPreviousDate(date);
    const yesterdayEntries = foodEntries.filter((f) => f.date === prevDate);
    if (yesterdayEntries.length === 0) {
      setFoodMessage('No food logged yesterday.');
      return;
    }
    const cloned = cloneFoodEntriesForDate(yesterdayEntries, date);
    await db.foodEntries.bulkAdd(cloned);
    setFoodMessage(`Copied ${cloned.length} item(s) from ${prevDate}.`);
    await onDataChanged();
  }

  async function handleDeleteFood(id?: number) {
    if (id === undefined) return;
    const target = foodEntries.find((f) => f.id === id) ?? (await db.foodEntries.get(id));
    await db.foodEntries.delete(id);
    if (supabase && target) {
      try {
        await deleteCloudFoodEntry(supabase, target);
      } catch {
        // local delete already succeeded
      }
    }
    await onDataChanged();
  }

  function handleDateChange(nextDate: string) {
    setDate(nextDate);
    setFoodMessage('');
    setStepsMessage('');
    setExpandedExercises(new Set());
    setShowCustomEx(false);
    const nextPlanned = getPlannedDayForDate(profile, nextDate);
    if (nextPlanned && nextPlanned.items.length > 0) {
      setExerciseId(nextPlanned.items[0].exerciseId);
    }
    const found = stepLogs.find((s) => s.date === nextDate);
    setStepsInput(found ? String(found.steps) : '');
  }

  async function handleSaveSteps(e: React.FormEvent) {
    e.preventDefault();
    const num = Math.round(Number(stepsInput));
    if (!date || !Number.isFinite(num) || num < 0) {
      setStepsMessage('Enter a valid non-negative step count.');
      return;
    }
    await db.stepLogs.put({
      date,
      steps: num,
      updatedAt: new Date().toISOString(),
    });
    setStepsMessage(`Saved ${num.toLocaleString()} steps for ${date}.`);
    await onDataChanged();
  }

  async function handleDeleteSteps(targetDate: string) {
    await db.stepLogs.delete(targetDate);
    if (supabase) {
      try {
        const { data } = await supabase.auth.getUser();
        if (data.user) {
          await supabase.from('step_logs').delete().eq('user_id', data.user.id).eq('date', targetDate);
        }
      } catch {
        // local delete already succeeded
      }
    }
    if (targetDate === date) setStepsInput('');
    setStepsMessage(`Removed steps for ${targetDate}.`);
    await onDataChanged();
  }

  return (
    <div className="space-y-4 pb-8">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold uppercase tracking-wide text-stone-50">Log</h1>
          <p className="text-xs text-stone-300">Track sets, food, steps, and saved meals.</p>
        </div>
        <input
          type="date"
          value={date}
          onChange={(e) => handleDateChange(e.target.value)}
          aria-label="Log date"
          className="rounded-lg border border-stone-700 bg-stone-900 px-2.5 py-1.5 text-xs text-stone-100"
        />
      </header>

      <div className="grid grid-cols-4 gap-1.5 rounded-xl border border-stone-800 bg-stone-900 p-1">
        <button
          type="button"
          onClick={() => setTab('workout')}
          className={`min-h-[44px] rounded-lg py-2 text-xs font-bold tracking-wide transition sm:text-sm ${
            tab === 'workout' ? 'bg-orange-500 text-stone-950' : 'text-stone-200 hover:bg-stone-800'
          }`}
        >
          Workout
        </button>
        <button
          type="button"
          onClick={() => setTab('food')}
          className={`min-h-[44px] rounded-lg py-2 text-xs font-bold tracking-wide transition sm:text-sm ${
            tab === 'food' ? 'bg-sky-400 text-stone-950' : 'text-stone-200 hover:bg-stone-800'
          }`}
        >
          Food
        </button>
        <button
          type="button"
          onClick={() => setTab('steps')}
          className={`min-h-[44px] rounded-lg py-2 text-xs font-bold tracking-wide transition sm:text-sm ${
            tab === 'steps' ? 'bg-orange-500 text-stone-950' : 'text-stone-200 hover:bg-stone-800'
          }`}
        >
          Steps
        </button>
        <button
          type="button"
          onClick={() => setTab('routine')}
          className={`min-h-[44px] rounded-lg py-2 text-xs font-bold tracking-wide transition sm:text-sm ${
            tab === 'routine' ? 'bg-orange-500 text-stone-950' : 'text-stone-200 hover:bg-stone-800'
          }`}
        >
          Routine
        </button>
      </div>

      {tab === 'steps' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <form
            onSubmit={handleSaveSteps}
            className="space-y-4 rounded-2xl border border-stone-800 bg-stone-900 p-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-heading text-base font-bold uppercase tracking-wide text-stone-200">
                <Footprints className="h-4 w-4 text-orange-400" />
                Log Steps
              </h2>
              <span className="text-xs text-stone-400">
                Goal: {stepTarget.toLocaleString()}
              </span>
            </div>

            <label className="block text-sm">
              <span className="block text-xs font-medium text-stone-300">Date (any day)</span>
              <input
                type="date"
                value={date}
                onChange={(e) => handleDateChange(e.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
              />
            </label>

            <label className="block text-sm">
              <span className="block text-xs font-medium text-stone-300">Step count</span>
              <input
                type="number"
                min={0}
                step={1}
                inputMode="numeric"
                value={stepsInput}
                onChange={(e) => setStepsInput(e.target.value)}
                placeholder="e.g. 8500"
                className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
              />
            </label>

            <div className="flex flex-wrap gap-2">
              {[1000, 2000, 5000].map((inc) => (
                <button
                  key={inc}
                  type="button"
                  onClick={() => {
                    const current = Number(stepsInput) || 0;
                    setStepsInput(String(current + inc));
                  }}
                  className="rounded-lg border border-stone-700 bg-stone-950 px-3 py-1.5 text-xs font-semibold text-stone-200 hover:bg-stone-800"
                >
                  +{inc.toLocaleString()}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setStepsInput('')}
                className="rounded-lg border border-stone-700 bg-stone-950 px-3 py-1.5 text-xs font-semibold text-stone-400 hover:bg-stone-800"
              >
                Clear
              </button>
            </div>

            <button
              type="submit"
              className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-orange-500 py-2.5 text-sm font-bold text-stone-950 transition hover:bg-orange-400"
            >
              <Plus className="h-4 w-4" />
              {existingStepsForDate ? `Update steps for ${date}` : `Save steps for ${date}`}
            </button>

            {stepsMessage && (
              <p className="text-center text-xs text-sky-300">{stepsMessage}</p>
            )}
          </form>

          <section className="space-y-3 rounded-2xl border border-stone-800 bg-stone-900 p-4">
            <h2 className="font-heading text-base font-bold uppercase tracking-wide text-stone-200">
              Recent Step Logs
            </h2>
            {sortedStepLogs.length === 0 ? (
              <p className="text-xs text-stone-400">
                No steps logged yet. Pick any date and save your count whenever you want.
              </p>
            ) : (
              <ul className="space-y-2">
                {sortedStepLogs.slice(0, 14).map((entry) => {
                  const pct =
                    stepTarget > 0
                      ? Math.min(100, Math.round((entry.steps / stepTarget) * 100))
                      : 0;
                  return (
                    <li
                      key={entry.date}
                      className="rounded-xl border border-stone-800 bg-stone-950 px-3 py-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleDateChange(entry.date)}
                          className="text-left"
                        >
                          <p className="text-sm font-semibold text-stone-100">
                            {entry.steps.toLocaleString()} steps
                          </p>
                          <p className="text-xs text-stone-400">
                            {entry.date} · {pct}% of goal
                          </p>
                        </button>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDateChange(entry.date)}
                            className="rounded-lg border border-stone-700 px-2 py-1 text-xs text-stone-200 hover:bg-stone-800"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSteps(entry.date)}
                            aria-label={`Delete steps for ${entry.date}`}
                            className="rounded p-1.5 text-stone-500 hover:text-rose-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone-800">
                        <div
                          className="h-full rounded-full bg-orange-500 transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      ) : tab === 'routine' ? (
        <RoutineScreen
          profile={profile}
          exercises={exercises}
          onDataChanged={onDataChanged}
          onGoToProfile={onGoToProfile}
        />
      ) : tab === 'workout' ? (
        <div className="space-y-4">
          <RestTimer />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <form onSubmit={handleAddSet} className="space-y-3 rounded-2xl border border-stone-800 bg-stone-900 p-4">
            <div className="flex items-end gap-2">
              <label className="flex-1 text-sm">
                <span className="block text-xs font-medium text-stone-300">
                  Exercise
                  {plannedDayForDate && plannedExercises.length > 0 && (
                    <span className="ml-1.5 text-[11px] font-normal text-orange-400">
                      ({plannedDayForDate.name})
                    </span>
                  )}
                </span>
                <select
                  value={exerciseId}
                  onChange={(e) => setExerciseId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
                >
                  {primaryExercises.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name} ({ex.muscleGroup})
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={() => setShowCustomEx((v) => !v)}
                className={`h-[44px] shrink-0 rounded-lg border px-3 text-xs font-medium transition ${
                  showCustomEx
                    ? 'border-orange-500/60 bg-orange-500/15 text-orange-300'
                    : 'border-stone-700 bg-stone-950 text-stone-200 hover:bg-stone-800'
                }`}
              >
                {showCustomEx ? 'Close' : '+ New'}
              </button>
            </div>

            {showCustomEx && (
              <div className="space-y-2.5 rounded-lg border border-stone-800 bg-stone-950 p-3">
                <label className="block text-xs text-stone-300">
                  <span className="mb-1 block font-medium text-stone-300">Pick from all exercises</span>
                  <select
                    value={exerciseId}
                    onChange={(e) => {
                      setExerciseId(e.target.value);
                      setShowCustomEx(false);
                    }}
                    className="w-full rounded-lg border border-stone-700 bg-stone-900 px-2.5 py-1.5 text-xs text-stone-100"
                  >
                    {exercises.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.name} ({ex.muscleGroup})
                      </option>
                    ))}
                  </select>
                </label>

                <div className="border-t border-stone-800 pt-2">
                  <p className="mb-1.5 text-[11px] font-medium text-stone-400">Or create a custom exercise</p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newExName}
                      onChange={(e) => setNewExName(e.target.value)}
                      placeholder="Exercise name"
                      className="flex-1 rounded bg-stone-900 px-2 py-1 text-xs text-stone-100"
                    />
                    <select
                      value={newExGroup}
                      onChange={(e) => setNewExGroup(e.target.value as MuscleGroup)}
                      className="rounded bg-stone-900 px-2 py-1 text-xs text-stone-100"
                    >
                      <option value="chest">chest</option>
                      <option value="back">back</option>
                      <option value="legs">legs</option>
                      <option value="shoulders">shoulders</option>
                      <option value="arms">arms</option>
                      <option value="core">core</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleAddCustomExercise}
                      className="rounded bg-orange-500 px-2.5 py-1 text-xs font-semibold text-stone-950"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="rounded-lg bg-stone-950 px-3 py-2 text-xs text-stone-300">
              {lastSession ? (
                <>
                  <span className="font-medium text-orange-400">Last ({lastSession.date}):</span>{' '}
                  {formatLastSessionSummary(lastSession.sets, unit)}
                </>
              ) : (
                <span className="text-stone-500">No previous session logged for this exercise.</span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="text-sm">
                <span className="text-stone-300">Weight ({unit})</span>
                <input
                  type="number"
                  step="0.5"
                  value={weight}
                  onChange={(e) => setWeight(e.target.value)}
                  placeholder="0 for bodyweight"
                  className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
                />
              </label>
              <label className="text-sm">
                <span className="text-stone-300">Reps</span>
                <input
                  type="number"
                  min={1}
                  value={reps}
                  onChange={(e) => setReps(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
                />
              </label>
            </div>

            <label className="flex items-center gap-2 text-xs text-stone-300">
              <input
                type="checkbox"
                checked={isWarmup}
                onChange={(e) => setIsWarmup(e.target.checked)}
                className="rounded border-stone-600"
              />
              Warmup set (excluded from PR / stall checks)
            </label>

            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional notes"
              className="w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-xs text-stone-100"
            />

            <button
              type="submit"
              className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-orange-500 py-2.5 text-sm font-bold text-stone-950 transition hover:bg-orange-400"
            >
              <Plus className="h-4 w-4" />
              Log Set
            </button>
          </form>

          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-stone-300">Logged on {date}</h2>
              {groupedTodaySets.length > 0 && (
                <span className="text-xs text-stone-400">
                  {groupedTodaySets.length} {groupedTodaySets.length === 1 ? 'exercise' : 'exercises'} · {todaySets.length} sets
                </span>
              )}
            </div>
            {groupedTodaySets.length === 0 ? (
              <p className="text-xs text-stone-500">No sets logged for this date yet.</p>
            ) : (
              <ul className="space-y-2">
                {groupedTodaySets.map((group) => {
                  const isOpen = expandedExercises.has(group.exerciseId);
                  const workingCount = group.sets.length - group.warmupCount;
                  return (
                    <li
                      key={group.exerciseId}
                      className="overflow-hidden rounded-xl border border-stone-800 bg-stone-900"
                    >
                      <button
                        type="button"
                        onClick={() => toggleExerciseGroup(group.exerciseId)}
                        aria-expanded={isOpen}
                        className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition hover:bg-stone-800/60"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-stone-100">
                            {group.name}
                          </p>
                          <p className="text-xs text-stone-400">
                            {group.sets.length} {group.sets.length === 1 ? 'set' : 'sets'}
                            {group.warmupCount > 0 && workingCount > 0
                              ? ` (${group.warmupCount} warmup)`
                              : group.warmupCount > 0
                                ? ' (warmup)'
                                : ''}
                            {group.bestWorking
                              ? ` · Best: ${group.bestWorking.weight}${unit} × ${group.bestWorking.reps}`
                              : ''}
                          </p>
                        </div>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-stone-400 transition-transform duration-200 ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {isOpen && (
                        <ul className="divide-y divide-stone-800/80 border-t border-stone-800 bg-stone-950/60">
                          {group.sets.map((s) => {
                            const isEditing = editingSetId === s.id;
                            return (
                              <li key={s.id} className="px-3 py-2 text-sm">
                                {isEditing ? (
                                  <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                      <span className="text-xs font-semibold text-orange-400">
                                        Edit Set {s.setNumber}
                                      </span>
                                      <div className="flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => handleSaveEditSet(s)}
                                          aria-label="Save set edit"
                                          className="inline-flex items-center gap-1 rounded-lg bg-orange-500 px-2.5 py-1 text-xs font-bold text-stone-950 hover:bg-orange-400"
                                        >
                                          <Check className="h-3.5 w-3.5" />
                                          Save
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setEditingSetId(null)}
                                          aria-label="Cancel set edit"
                                          className="rounded-lg border border-stone-700 p-1 text-stone-400 hover:bg-stone-800 hover:text-stone-100"
                                        >
                                          <X className="h-3.5 w-3.5" />
                                        </button>
                                      </div>
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                      <label className="block text-[11px] text-stone-400">
                                        Weight ({unit})
                                        <input
                                          type="number"
                                          min={0}
                                          step="0.5"
                                          value={editWeight}
                                          onChange={(e) => setEditWeight(e.target.value)}
                                          className="mt-0.5 w-full rounded-lg border border-stone-700 bg-stone-900 px-2 py-1 text-xs text-stone-100"
                                        />
                                      </label>
                                      <label className="block text-[11px] text-stone-400">
                                        Reps
                                        <input
                                          type="number"
                                          min={1}
                                          step={1}
                                          value={editReps}
                                          onChange={(e) => setEditReps(e.target.value)}
                                          className="mt-0.5 w-full rounded-lg border border-stone-700 bg-stone-900 px-2 py-1 text-xs text-stone-100"
                                        />
                                      </label>
                                    </div>
                                    <input
                                      type="text"
                                      value={editNotes}
                                      onChange={(e) => setEditNotes(e.target.value)}
                                      placeholder="Optional notes"
                                      className="w-full rounded-lg border border-stone-700 bg-stone-900 px-2 py-1 text-xs text-stone-100"
                                    />
                                    <label className="flex items-center gap-2 text-xs text-stone-300">
                                      <input
                                        type="checkbox"
                                        checked={editIsWarmup}
                                        onChange={(e) => setEditIsWarmup(e.target.checked)}
                                        className="rounded border-stone-700 bg-stone-900 text-orange-500"
                                      />
                                      Warmup set
                                    </label>
                                  </div>
                                ) : (
                                  <div className="flex items-center justify-between gap-2">
                                    <div>
                                      <p className="text-xs font-medium text-stone-200">
                                        Set {s.setNumber}: {s.weight}
                                        {unit} × {s.reps}
                                        {s.isWarmup && (
                                          <span className="ml-1.5 rounded bg-stone-800 px-1.5 py-0.5 text-[10px] text-stone-400">
                                            warmup
                                          </span>
                                        )}
                                      </p>
                                      {s.notes && (
                                        <p className="mt-0.5 text-[11px] text-stone-400">{s.notes}</p>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => startEditSet(s)}
                                        aria-label="Edit set"
                                        className="rounded p-1.5 text-stone-500 hover:text-orange-400"
                                      >
                                        <Pencil className="h-3.5 w-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteSet(s.id)}
                                        aria-label="Delete set"
                                        className="rounded p-1.5 text-stone-500 hover:text-rose-400"
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 rounded-2xl border border-stone-800 bg-stone-900 p-4">
            <div>
              <p className="text-xs text-stone-400">Calories</p>
              <p className="text-lg font-bold text-stone-100">
                {foodTotals.calories}
                {calTarget > 0 && <span className="text-xs font-normal text-stone-400"> / {calTarget}</span>}
              </p>
            </div>
            <div>
              <p className="text-xs text-stone-400">Protein</p>
              <p className="text-lg font-bold text-sky-400">
                {foodTotals.proteinGrams}g
                {proTarget > 0 && <span className="text-xs font-normal text-stone-400"> / {proTarget}g</span>}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRepeatYesterday}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-700 bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-200"
            >
              <Copy className="h-3.5 w-3.5" />
              Repeat yesterday
            </button>
            {savedMeals.map((meal) => (
              <button
                key={meal.id}
                type="button"
                onClick={() => handleQuickAddMeal(meal)}
                className="rounded-lg border border-sky-400/40 bg-sky-500/15 px-2.5 py-1.5 text-xs font-medium text-sky-300"
              >
                + {meal.name}
              </button>
            ))}
          </div>

          {foodMessage && <p className="text-xs text-amber-300">{foodMessage}</p>}

          <form onSubmit={handleAddFood} className="space-y-3 rounded-2xl border border-stone-800 bg-stone-900 p-4">
            <div className="grid grid-cols-[minmax(0,1fr)_104px] gap-2">
              <label className="text-sm">
                <span className="text-stone-300">Food</span>
                <input
                  type="text"
                  value={food}
                  onChange={(e) => setFood(e.target.value)}
                  placeholder="e.g. Boiled eggs"
                  className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
                />
              </label>
              <label className="text-sm">
                <span className="text-stone-300">Quantity</span>
                <input
                  type="text"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-stone-400">Lookup real macros:</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={dbSearching}
                  onClick={handleSearchFoodDb}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-sky-400/50 bg-sky-500/15 px-3 py-1 text-xs font-semibold text-sky-300 transition hover:bg-sky-500/20 disabled:opacity-60"
                >
                  <Search className="h-3.5 w-3.5" />
                  {dbSearching ? 'Searching...' : 'Search DB'}
                </button>
                <button
                  type="button"
                  disabled={estimating}
                  onClick={handleEstimateFood}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-stone-700 bg-stone-950 px-3 py-1 text-xs font-semibold text-stone-300 transition hover:bg-stone-800 disabled:opacity-60"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {estimating ? 'Estimating...' : 'AI Estimate'}
                </button>
              </div>
            </div>

            {selectedDbItem && (
              <div className="space-y-2 rounded-xl border border-sky-400/40 bg-stone-950 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-stone-100">{selectedDbItem.name}</p>
                    <p className="text-[11px] text-stone-400">
                      {selectedDbItem.source} · {selectedDbItem.caloriesPer100g} kcal, {selectedDbItem.proteinPer100g}g P per 100g
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedDbItem(null)}
                    aria-label="Close food adjuster"
                    className="rounded p-1 text-stone-400 hover:text-stone-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex items-end gap-2">
                  <label className="flex-1 text-xs text-stone-300">
                    Amount (grams)
                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={dbGrams}
                      onChange={(e) => setDbGrams(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-900 px-2.5 py-1.5 text-xs text-stone-100"
                    />
                  </label>
                  <div className="pb-2 text-xs text-sky-300">
                    {(() => {
                      const m = scaleFoodMacros(selectedDbItem, Number(dbGrams) || 0);
                      return `${m.calories} kcal · ${m.proteinGrams}g P`;
                    })()}
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyDbItem}
                    className="h-[38px] rounded-lg bg-sky-400 px-3 text-xs font-bold text-stone-950 hover:bg-sky-300"
                  >
                    Apply
                  </button>
                </div>
              </div>
            )}

            {dbResults.length > 0 && !selectedDbItem && (
              <ul className="max-h-56 space-y-1.5 overflow-y-auto rounded-xl border border-stone-800 bg-stone-950 p-2">
                {dbResults.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectDbItem(item)}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition hover:bg-stone-800"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-stone-100">{item.name}</p>
                        <p className="text-[11px] text-stone-400">
                          {item.source === 'Saved'
                            ? `${item.exactCalories} kcal · ${item.exactProtein}g P (${item.servingLabel})`
                            : `${item.caloriesPer100g} kcal · ${item.proteinPer100g}g P / 100g`}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                          item.source === 'Saved'
                            ? 'bg-orange-500/20 text-orange-300'
                            : item.source === 'Local'
                              ? 'bg-sky-500/20 text-sky-300'
                              : 'bg-stone-800 text-stone-300'
                        }`}
                      >
                        {item.source}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="grid grid-cols-2 gap-2">
              <label className="text-sm">
                <span className="text-stone-300">Calories (kcal)</span>
                <input
                  type="number"
                  value={calories}
                  onChange={(e) => setCalories(e.target.value)}
                  placeholder="250"
                  className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
                />
              </label>
              <label className="text-sm">
                <span className="text-stone-300">Protein (g)</span>
                <input
                  type="number"
                  step="0.5"
                  value={protein}
                  onChange={(e) => setProtein(e.target.value)}
                  placeholder="20"
                  className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
                />
              </label>
            </div>
            <label className="flex items-center gap-2 text-xs text-stone-300">
              <input
                type="checkbox"
                checked={saveAsMeal}
                onChange={(e) => setSaveAsMeal(e.target.checked)}
              />
              Save as reusable meal
            </label>
            <button
              type="submit"
              className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-sky-400 py-2.5 text-sm font-bold text-stone-950 transition hover:bg-sky-300"
            >
              <Plus className="h-4 w-4" />
              Add Food
            </button>
          </form>
          </div>

          <section className="space-y-2 rounded-2xl border border-stone-800 bg-stone-900 p-4 lg:self-start">
            <h2 className="text-sm font-semibold text-stone-300">Food on {date}</h2>
            {todayFood.length === 0 ? (
              <p className="text-xs text-stone-500">No food logged for this date yet.</p>
            ) : (
              <ul className="space-y-2">
                {todayFood.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between rounded-xl border border-stone-800 bg-stone-900 px-3 py-2 text-sm"
                  >
                    <div>
                      <p className="font-medium text-stone-100">
                        {entry.food} <span className="text-xs text-stone-400">({entry.quantity})</span>
                      </p>
                      <p className="text-xs text-stone-400">
                        {entry.calories} kcal · {entry.proteinGrams}g protein
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteFood(entry.id)}
                      aria-label="Delete food entry"
                      className="rounded p-1.5 text-stone-500 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
