import { useState } from 'react';
import { Flame, AlertCircle, Plus } from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  ReferenceLine,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { db } from '../db/database';
import { addDaysISO, getTodayISO } from '../lib/dates';
import { computeWeightRollingAverage } from '../lib/feedback';
import { calculateDailyTotals } from '../lib/food';
import { getBestWorkingSet } from '../lib/workouts';
import type {
  BodyWeightEntry,
  Exercise,
  FeedbackWarning,
  FoodEntry,
  MuscleGroup,
  Profile,
  StepEntry,
  StreakStats,
  WorkoutSet,
} from '../types';

const MUSCLE_GROUPS: MuscleGroup[] = ['chest', 'back', 'legs', 'shoulders', 'arms', 'core'];

interface ProgressScreenProps {
  profile: Profile | null;
  exercises: Exercise[];
  workoutSets: WorkoutSet[];
  foodEntries: FoodEntry[];
  bodyWeights: BodyWeightEntry[];
  stepLogs?: StepEntry[];
  warnings: FeedbackWarning[];
  streaks: StreakStats;
  onDataChanged: () => Promise<void>;
}

export function ProgressScreen({
  profile,
  exercises,
  workoutSets,
  foodEntries,
  bodyWeights,
  stepLogs = [],
  warnings,
  streaks,
  onDataChanged,
}: ProgressScreenProps) {
  const [weightInput, setWeightInput] = useState<string>('');
  const firstLoggedExerciseId =
    workoutSets.find((s) => !s.isWarmup)?.exerciseId ?? exercises[0]?.id ?? 'bench-press';
  const [selectedExId, setSelectedExId] = useState<string>(firstLoggedExerciseId);
  const unit = profile?.unit ?? 'kg';
  const goalDays = profile?.daysPerWeek ?? 3;
  const exById = new Map(exercises.map((e) => [e.id, e]));
  const today = getTodayISO();

  const weightChartData = computeWeightRollingAverage(bodyWeights, 7);

  // Total working-set volume (weight × reps) per session (last 7 logged sessions)
  const volumeByDate = new Map<string, number>();
  for (const s of workoutSets) {
    if (s.isWarmup) continue;
    volumeByDate.set(s.date, (volumeByDate.get(s.date) ?? 0) + s.weight * s.reps);
  }
  const volumeChartData = Array.from(volumeByDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-7)
    .map(([date, volume]) => ({ date: date.slice(5), volume: Math.round(volume) }));

  // Muscle group balance (working sets over the last 7 days)
  const sevenDaysAgo = addDaysISO(today, -6);
  const setsByMuscle = new Map<MuscleGroup, number>();
  for (const mg of MUSCLE_GROUPS) setsByMuscle.set(mg, 0);
  for (const s of workoutSets) {
    if (s.isWarmup || s.date < sevenDaysAgo || s.date > today) continue;
    const mg = exById.get(s.exerciseId)?.muscleGroup;
    if (mg) setsByMuscle.set(mg, (setsByMuscle.get(mg) ?? 0) + 1);
  }
  const muscleChartData = MUSCLE_GROUPS.map((mg) => ({
    muscle: mg.charAt(0).toUpperCase() + mg.slice(1),
    sets: setsByMuscle.get(mg) ?? 0,
  }));

  // Lift trend for selected exercise
  const setsForEx = workoutSets.filter((s) => s.exerciseId === selectedExId && !s.isWarmup);
  const byDate = new Map<string, WorkoutSet[]>();
  for (const s of setsForEx) {
    const list = byDate.get(s.date) ?? [];
    list.push(s);
    byDate.set(s.date, list);
  }
  const liftData = Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, sets]) => {
      const best = getBestWorkingSet(sets);
      return { date: date.slice(5), weight: best?.weight ?? 0, reps: best?.reps ?? 0 };
    });

  // Food trend (last 7 logged days)
  const foodByDate = new Map<string, FoodEntry[]>();
  for (const f of foodEntries) {
    const list = foodByDate.get(f.date) ?? [];
    list.push(f);
    foodByDate.set(f.date, list);
  }
  const foodChartData = Array.from(foodByDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-7)
    .map(([date, entries]) => {
      const t = calculateDailyTotals(entries);
      return { date: date.slice(5), calories: t.calories, protein: t.proteinGrams };
    });

  const stepTarget = profile?.stepTarget ?? 8000;
  const stepsChartData = [...stepLogs]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-14)
    .map((s) => ({ date: s.date.slice(5), steps: s.steps }));

  async function handleLogWeight(e: React.FormEvent) {
    e.preventDefault();
    const num = Number(weightInput);
    if (!Number.isFinite(num) || num <= 0) return;
    await db.bodyWeights.add({ date: getTodayISO(), weight: num });
    setWeightInput('');
    await onDataChanged();
  }

  return (
    <div className="space-y-4 pb-8">
      <header>
        <h1 className="font-heading text-2xl font-bold uppercase tracking-wide text-stone-50">
          Progress & Streaks
        </h1>
        <p className="text-xs text-stone-300">Consistency beats perfection. Rest days keep your streak safe.</p>
      </header>

      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-orange-500/40 bg-orange-500/15 p-4 shadow-md">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-orange-400">
            <Flame className="h-4 w-4 text-orange-500" />
            Workout streak
          </div>
          <p className="font-stat mt-1 text-3xl font-bold text-stone-50">
            {streaks.workoutWeekStreak} <span className="text-sm font-medium text-stone-200">weeks</span>
          </p>
          <p className="mt-0.5 text-[11px] text-stone-200">
            {streaks.workoutsThisWeek}/{goalDays} this week · Best: {streaks.bestWorkoutWeekStreak}w
          </p>
        </div>

        <div className="rounded-2xl border border-sky-400/40 bg-sky-500/15 p-4 shadow-md">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-sky-400">
            <Flame className="h-4 w-4 text-sky-400" />
            Food log streak
          </div>
          <p className="font-stat mt-1 text-3xl font-bold text-stone-50">
            {streaks.foodDayStreak} <span className="text-sm font-medium text-stone-200">days</span>
          </p>
          <p className="mt-0.5 text-[11px] text-stone-200">Best: {streaks.bestFoodDayStreak} days</p>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="space-y-3 rounded-2xl border border-stone-800 bg-stone-900 p-4">
          <div>
            <h2 className="text-sm font-semibold text-stone-200">Session Volume ({unit})</h2>
            <p className="text-[11px] text-stone-400">
              Total working-set load (weight × reps) across your last 7 sessions.
            </p>
          </div>
          {volumeChartData.length === 0 ? (
            <p className="text-xs text-stone-500">Log working sets in Log → Workout to see your volume trend.</p>
          ) : (
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={volumeChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#292524" />
                  <XAxis dataKey="date" tick={{ fill: '#a8a29e', fontSize: 11 }} />
                  <YAxis tick={{ fill: '#a8a29e', fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: '#1c1917', borderColor: '#44403c' }} />
                  <Bar
                    dataKey="volume"
                    fill="#F97316"
                    maxBarSize={40}
                    radius={[6, 6, 0, 0]}
                    name={`Volume (${unit})`}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="space-y-3 rounded-2xl border border-stone-800 bg-stone-900 p-4">
          <div>
            <h2 className="text-sm font-semibold text-stone-200">Muscle Balance (Last 7 Days)</h2>
            <p className="text-[11px] text-stone-400">
              Working sets per muscle group so you can spot what is trained or missed.
            </p>
          </div>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={muscleChartData} layout="vertical" margin={{ left: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#292524" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fill: '#a8a29e', fontSize: 11 }} />
                <YAxis type="category" dataKey="muscle" width={72} tick={{ fill: '#a8a29e', fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: '#1c1917', borderColor: '#44403c' }} />
                <Bar
                  dataKey="sets"
                  fill="#38BDF8"
                  maxBarSize={18}
                  radius={[0, 6, 6, 0]}
                  name="Working sets"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <section className="space-y-3 rounded-2xl border border-stone-800 bg-stone-900 p-4">
        <div>
          <h2 className="text-sm font-semibold text-stone-200">Body Weight ({unit})</h2>
          <p className="text-[11px] text-stone-400">
            Tracks your scale weight + 7-day average to smooth out daily water changes.
          </p>
        </div>
        <form onSubmit={handleLogWeight} className="flex gap-2">
          <input
            type="number"
            step="0.1"
            value={weightInput}
            onChange={(e) => setWeightInput(e.target.value)}
            placeholder={`Log today's weight (${unit})`}
            className="flex-1 rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-sm text-stone-100"
          />
          <button
            type="submit"
            className="inline-flex min-h-[44px] items-center gap-1 rounded-lg bg-orange-500 px-3.5 py-2 text-xs font-bold text-stone-950"
          >
            <Plus className="h-4 w-4" />
            Save
          </button>
        </form>

        {weightChartData.length === 0 ? (
          <p className="text-xs text-stone-500">Log your body weight to see your 7-day average trend.</p>
        ) : (
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={weightChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#292524" />
                <XAxis dataKey="date" tick={{ fill: '#a8a29e', fontSize: 11 }} />
                <YAxis domain={['auto', 'auto']} tick={{ fill: '#a8a29e', fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: '#1c1917', borderColor: '#44403c' }} />
                <Line type="monotone" dataKey="weight" stroke="#78716c" dot={{ r: 3 }} name="Weight" />
                <Line type="monotone" dataKey="avg" stroke="#F97316" strokeWidth={2} dot={false} name="7d avg" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      <section className="space-y-3 rounded-2xl border border-stone-800 bg-stone-900 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-stone-200">Lift Trend (Best Set)</h2>
            <p className="text-[11px] text-stone-400">
              Heaviest working set over time for the selected exercise.
            </p>
          </div>
          <select
            value={selectedExId}
            onChange={(e) => setSelectedExId(e.target.value)}
            className="w-full max-w-[200px] min-w-0 rounded-lg border border-stone-700 bg-stone-950 px-2 py-1 text-xs text-stone-100"
          >
            {exercises.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.name}
              </option>
            ))}
          </select>
        </div>

        {liftData.length === 0 ? (
          <p className="text-xs text-stone-500">No working sets logged for this exercise yet.</p>
        ) : (
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={liftData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#292524" />
                <XAxis dataKey="date" tick={{ fill: '#a8a29e', fontSize: 11 }} />
                <YAxis domain={['auto', 'auto']} tick={{ fill: '#a8a29e', fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: '#1c1917', borderColor: '#44403c' }} />
                <Line
                  type="monotone"
                  dataKey="weight"
                  stroke="#38bdf8"
                  strokeWidth={2}
                  dot={{ r: 3.5 }}
                  name={`Best (${unit})`}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
      </div>

      <section className="space-y-3 rounded-2xl border border-stone-800 bg-stone-900 p-4">
        <h2 className="text-sm font-semibold text-stone-200">Calories & Protein (Last 7 Logged Days)</h2>
        {foodChartData.length === 0 ? (
          <p className="text-xs text-stone-500">Log meals to view your nutrition trend.</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div>
              <p className="mb-1 text-xs text-stone-400">
                Calories (kcal){profile?.calorieTarget ? ` · target ${profile.calorieTarget}` : ''}
              </p>
              <div className="h-40 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={foodChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#292524" />
                    <XAxis dataKey="date" tick={{ fill: '#a8a29e', fontSize: 11 }} />
                    <YAxis
                      tick={{ fill: '#a8a29e', fontSize: 11 }}
                      domain={[0, (dataMax: number) => Math.max(dataMax, profile?.calorieTarget ?? 0)]}
                    />
                    <Tooltip contentStyle={{ backgroundColor: '#1c1917', borderColor: '#44403c' }} />
                    {profile?.calorieTarget ? (
                      <ReferenceLine y={profile.calorieTarget} stroke="#fbbf24" strokeDasharray="4 4" />
                    ) : null}
                    <Bar
                      dataKey="calories"
                      fill="#F97316"
                      maxBarSize={42}
                      radius={[6, 6, 0, 0]}
                      name="Calories"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div>
              <p className="mb-1 text-xs text-stone-400">
                Protein (g){profile?.proteinTarget ? ` · target ${profile.proteinTarget}g` : ''}
              </p>
              <div className="h-40 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={foodChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#292524" />
                    <XAxis dataKey="date" tick={{ fill: '#a8a29e', fontSize: 11 }} />
                    <YAxis
                      tick={{ fill: '#a8a29e', fontSize: 11 }}
                      domain={[0, (dataMax: number) => Math.max(dataMax, profile?.proteinTarget ?? 0)]}
                    />
                    <Tooltip contentStyle={{ backgroundColor: '#1c1917', borderColor: '#44403c' }} />
                    {profile?.proteinTarget ? (
                      <ReferenceLine y={profile.proteinTarget} stroke="#fbbf24" strokeDasharray="4 4" />
                    ) : null}
                    <Bar
                      dataKey="protein"
                      fill="#38BDF8"
                      maxBarSize={42}
                      radius={[6, 6, 0, 0]}
                      name="Protein (g)"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="space-y-3 rounded-2xl border border-stone-800 bg-stone-900 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-stone-200">Steps (Last 14 Logged Days)</h2>
          <span className="text-xs text-stone-400">Goal: {stepTarget.toLocaleString()} / day</span>
        </div>
        {stepsChartData.length === 0 ? (
          <p className="text-xs text-stone-500">Log your daily steps in Log → Steps to see your trend.</p>
        ) : (
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stepsChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#292524" />
                <XAxis dataKey="date" tick={{ fill: '#a8a29e', fontSize: 11 }} />
                <YAxis
                  tick={{ fill: '#a8a29e', fontSize: 11 }}
                  domain={[0, (dataMax: number) => Math.max(dataMax, stepTarget)]}
                />
                <Tooltip contentStyle={{ backgroundColor: '#1c1917', borderColor: '#44403c' }} />
                {stepTarget > 0 ? (
                  <ReferenceLine y={stepTarget} stroke="#fbbf24" strokeDasharray="4 4" />
                ) : null}
                <Bar
                  dataKey="steps"
                  fill="#F97316"
                  maxBarSize={36}
                  radius={[6, 6, 0, 0]}
                  name="Steps"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      <section className="space-y-2 rounded-2xl border border-stone-800 bg-stone-900 p-4">
        <h2 className="text-sm font-semibold text-stone-200">Feedback Warnings</h2>
        {warnings.length === 0 ? (
          <p className="text-xs text-sky-300">No issues flagged right now. Keep going!</p>
        ) : (
          warnings.map((w) => (
            <div key={w.id} className="flex items-start gap-2 rounded-xl bg-stone-950 p-3 text-xs">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div>
                <p className="font-medium text-stone-100">{w.title}</p>
                <p className="text-stone-400">{w.detail}</p>
              </div>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
