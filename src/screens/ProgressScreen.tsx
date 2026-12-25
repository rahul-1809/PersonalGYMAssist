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
import { getTodayISO } from '../lib/dates';
import { computeWeightRollingAverage } from '../lib/feedback';
import { calculateDailyTotals } from '../lib/food';
import { getBestWorkingSet } from '../lib/workouts';
import type {
  BodyWeightEntry,
  Exercise,
  FeedbackWarning,
  FoodEntry,
  Profile,
  StreakStats,
  WorkoutSet,
} from '../types';

interface ProgressScreenProps {
  profile: Profile | null;
  exercises: Exercise[];
  workoutSets: WorkoutSet[];
  foodEntries: FoodEntry[];
  bodyWeights: BodyWeightEntry[];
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
  warnings,
  streaks,
  onDataChanged,
}: ProgressScreenProps) {
  const [weightInput, setWeightInput] = useState<string>('');
  const [selectedExId, setSelectedExId] = useState<string>(exercises[0]?.id ?? 'bench-press');
  const unit = profile?.unit ?? 'kg';
  const goalDays = profile?.daysPerWeek ?? 3;

  const weightChartData = computeWeightRollingAverage(bodyWeights, 7);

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
        <h1 className="text-xl font-bold text-slate-100">Progress & Streaks</h1>
        <p className="text-xs text-slate-400">Consistency beats perfection. Rest days keep your streak safe.</p>
      </header>

      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-orange-500/30 bg-orange-500/10 p-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-orange-300">
            <Flame className="h-4 w-4" />
            Workout streak
          </div>
          <p className="mt-1 text-2xl font-bold text-slate-100">
            {streaks.workoutWeekStreak} <span className="text-xs font-normal text-slate-300">weeks</span>
          </p>
          <p className="mt-0.5 text-[11px] text-slate-300">
            {streaks.workoutsThisWeek}/{goalDays} this week · Best: {streaks.bestWorkoutWeekStreak}w
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-300">
            <Flame className="h-4 w-4" />
            Food log streak
          </div>
          <p className="mt-1 text-2xl font-bold text-slate-100">
            {streaks.foodDayStreak} <span className="text-xs font-normal text-slate-300">days</span>
          </p>
          <p className="mt-0.5 text-[11px] text-slate-300">Best: {streaks.bestFoodDayStreak} days</p>
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4">
        <h2 className="text-sm font-semibold text-slate-200">Body Weight ({unit})</h2>
        <form onSubmit={handleLogWeight} className="flex gap-2">
          <input
            type="number"
            step="0.1"
            value={weightInput}
            onChange={(e) => setWeightInput(e.target.value)}
            placeholder={`Log today's weight (${unit})`}
            className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-slate-950"
          >
            <Plus className="h-4 w-4" />
            Save
          </button>
        </form>

        {weightChartData.length === 0 ? (
          <p className="text-xs text-slate-500">Log your body weight to see your 7-day average trend.</p>
        ) : (
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={weightChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="date" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <YAxis domain={['auto', 'auto']} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155' }} />
                <Line type="monotone" dataKey="weight" stroke="#64748b" dot={{ r: 3 }} name="Weight" />
                <Line type="monotone" dataKey="avg" stroke="#34d399" strokeWidth={2} dot={false} name="7d avg" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-200">Lift Trend</h2>
          <select
            value={selectedExId}
            onChange={(e) => setSelectedExId(e.target.value)}
            className="max-w-[190px] rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100"
          >
            {exercises.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.name}
              </option>
            ))}
          </select>
        </div>

        {liftData.length === 0 ? (
          <p className="text-xs text-slate-500">No working sets logged for this exercise yet.</p>
        ) : (
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={liftData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="date" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <YAxis domain={['auto', 'auto']} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155' }} />
                <Line type="monotone" dataKey="weight" stroke="#38bdf8" strokeWidth={2} name={`Best (${unit})`} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4">
        <h2 className="text-sm font-semibold text-slate-200">Calories & Protein (Last 7 Logged Days)</h2>
        {foodChartData.length === 0 ? (
          <p className="text-xs text-slate-500">Log meals to view your nutrition trend.</p>
        ) : (
          <div className="space-y-4">
            <div>
              <p className="mb-1 text-xs text-slate-400">
                Calories (kcal){profile?.calorieTarget ? ` · target ${profile.calorieTarget}` : ''}
              </p>
              <div className="h-36 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={foodChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="date" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155' }} />
                    {profile?.calorieTarget ? (
                      <ReferenceLine y={profile.calorieTarget} stroke="#f59e0b" strokeDasharray="4 4" />
                    ) : null}
                    <Bar dataKey="calories" fill="#38bdf8" name="Calories" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div>
              <p className="mb-1 text-xs text-slate-400">
                Protein (g){profile?.proteinTarget ? ` · target ${profile.proteinTarget}g` : ''}
              </p>
              <div className="h-36 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={foodChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="date" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155' }} />
                    {profile?.proteinTarget ? (
                      <ReferenceLine y={profile.proteinTarget} stroke="#f59e0b" strokeDasharray="4 4" />
                    ) : null}
                    <Bar dataKey="protein" fill="#34d399" name="Protein (g)" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="space-y-2 rounded-2xl border border-slate-800 bg-slate-900 p-4">
        <h2 className="text-sm font-semibold text-slate-200">Feedback Warnings</h2>
        {warnings.length === 0 ? (
          <p className="text-xs text-emerald-300">No issues flagged right now. Keep going!</p>
        ) : (
          warnings.map((w) => (
            <div key={w.id} className="flex items-start gap-2 rounded-xl bg-slate-950 p-3 text-xs">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div>
                <p className="font-medium text-slate-100">{w.title}</p>
                <p className="text-slate-400">{w.detail}</p>
              </div>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
