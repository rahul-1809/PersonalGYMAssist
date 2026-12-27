import { useState } from 'react';
import { Copy, Plus, Sparkles, Trash2 } from 'lucide-react';
import { db } from '../db/database';
import { getTodayISO } from '../lib/dates';
import { calculateDailyTotals, cloneFoodEntriesForDate, getPreviousDate } from '../lib/food';
import {
  estimateFoodLocally,
  estimateFoodWithAi,
  loadSavedAiConfig,
} from '../lib/nutritionEstimate';
import { formatLastSessionSummary, getLastSessionSets } from '../lib/workouts';
import { RoutineScreen } from './RoutineScreen';
import { RestTimer } from '../components/RestTimer';
import type { Exercise, FoodEntry, MuscleGroup, Profile, SavedMeal, WorkoutSet } from '../types';

export type LogTab = 'workout' | 'food' | 'routine';

interface LogScreenProps {
  initialTab?: LogTab;
  profile: Profile | null;
  exercises: Exercise[];
  workoutSets: WorkoutSet[];
  foodEntries: FoodEntry[];
  savedMeals: SavedMeal[];
  onDataChanged: () => Promise<void>;
  onGoToProfile?: () => void;
}

export function LogScreen({
  initialTab = 'workout',
  profile,
  exercises,
  workoutSets,
  foodEntries,
  savedMeals,
  onDataChanged,
  onGoToProfile = () => {},
}: LogScreenProps) {
  const [tab, setTab] = useState<LogTab>(initialTab);
  const [date, setDate] = useState<string>(getTodayISO());

  // Workout form state
  const [exerciseId, setExerciseId] = useState<string>(exercises[0]?.id ?? 'bench-press');
  const [weight, setWeight] = useState<string>('');
  const [reps, setReps] = useState<string>('8');
  const [isWarmup, setIsWarmup] = useState<boolean>(false);
  const [notes, setNotes] = useState<string>('');
  const [newExName, setNewExName] = useState<string>('');
  const [newExGroup, setNewExGroup] = useState<MuscleGroup>('chest');
  const [showCustomEx, setShowCustomEx] = useState<boolean>(false);

  // Food form state
  const [food, setFood] = useState<string>('');
  const [quantity, setQuantity] = useState<string>('1 serving');
  const [calories, setCalories] = useState<string>('');
  const [protein, setProtein] = useState<string>('');
  const [saveAsMeal, setSaveAsMeal] = useState<boolean>(false);
  const [foodMessage, setFoodMessage] = useState<string>('');
  const [estimating, setEstimating] = useState<boolean>(false);

  const unit = profile?.unit ?? 'kg';
  const exById = new Map(exercises.map((e) => [e.id, e]));

  const todaySets = workoutSets
    .filter((s) => s.date === date)
    .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));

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
    await onDataChanged();
  }

  async function handleDeleteSet(id?: number) {
    if (id === undefined) return;
    await db.workoutSets.delete(id);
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
    await db.foodEntries.delete(id);
    await onDataChanged();
  }

  return (
    <div className="space-y-4 pb-8">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold uppercase tracking-wide text-stone-50">Log</h1>
          <p className="text-xs text-stone-300">Track sets, food, and saved meals.</p>
        </div>
        <input
          type="date"
          value={date}
          onChange={(e) => {
            setDate(e.target.value);
            setFoodMessage('');
          }}
          aria-label="Log date"
          className="rounded-lg border border-stone-700 bg-stone-900 px-2.5 py-1.5 text-xs text-stone-100"
        />
      </header>

      <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-stone-800 bg-stone-900 p-1">
        <button
          type="button"
          onClick={() => setTab('workout')}
          className={`min-h-[44px] rounded-lg py-2 text-sm font-bold tracking-wide transition ${
            tab === 'workout' ? 'bg-orange-500 text-stone-950' : 'text-stone-200 hover:bg-stone-800'
          }`}
        >
          Workout
        </button>
        <button
          type="button"
          onClick={() => setTab('food')}
          className={`min-h-[44px] rounded-lg py-2 text-sm font-bold tracking-wide transition ${
            tab === 'food' ? 'bg-sky-400 text-stone-950' : 'text-stone-200 hover:bg-stone-800'
          }`}
        >
          Food
        </button>
        <button
          type="button"
          onClick={() => setTab('routine')}
          className={`min-h-[44px] rounded-lg py-2 text-sm font-bold tracking-wide transition ${
            tab === 'routine' ? 'bg-orange-500 text-stone-950' : 'text-stone-200 hover:bg-stone-800'
          }`}
        >
          Routine
        </button>
      </div>

      {tab === 'routine' ? (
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
                <span className="block text-xs font-medium text-stone-300">Exercise</span>
                <select
                  value={exerciseId}
                  onChange={(e) => setExerciseId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
                >
                  {exercises.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name} ({ex.muscleGroup})
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={() => setShowCustomEx((v) => !v)}
                className="h-[44px] shrink-0 rounded-lg border border-stone-700 bg-stone-950 px-3 text-xs font-medium text-stone-200 hover:bg-stone-800"
              >
                + New
              </button>
            </div>

            {showCustomEx && (
              <div className="flex gap-2 rounded-lg border border-stone-800 bg-stone-950 p-2">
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
            <h2 className="text-sm font-semibold text-stone-300">Logged on {date}</h2>
            {todaySets.length === 0 ? (
              <p className="text-xs text-stone-500">No sets logged for this date yet.</p>
            ) : (
              <ul className="space-y-2">
                {todaySets.map((s) => (
                  <li
                    key={s.id}
                    className="flex items-center justify-between rounded-xl border border-stone-800 bg-stone-900 px-3 py-2 text-sm"
                  >
                    <div>
                      <p className="font-medium text-stone-100">
                        {exById.get(s.exerciseId)?.name ?? s.exerciseId}{' '}
                        {s.isWarmup && (
                          <span className="ml-1 rounded bg-stone-800 px-1.5 py-0.5 text-[10px] text-stone-400">
                            warmup
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-stone-400">
                        Set {s.setNumber}: {s.weight}
                        {unit} × {s.reps}
                        {s.notes ? ` · ${s.notes}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteSet(s.id)}
                      aria-label="Delete set"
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
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-stone-400">Not sure of macros?</span>
              <button
                type="button"
                disabled={estimating}
                onClick={handleEstimateFood}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 px-3 py-1 text-xs font-semibold text-sky-300 transition hover:bg-sky-500/20 disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {estimating ? 'Estimating...' : 'Estimate kcal & protein'}
              </button>
            </div>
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
