import type {
  BodyWeightEntry,
  Exercise,
  FeedbackWarning,
  FoodEntry,
  MuscleGroup,
  Profile,
  WorkoutSet,
} from '../types';
import { addDaysISO } from './dates';
import { calculateDailyTotals } from './food';
import { estimateOneRepMax, getBestWorkingSet } from './workouts';

const MAJOR_GROUPS: MuscleGroup[] = ['chest', 'back', 'legs', 'shoulders'];

export interface FeedbackInput {
  profile: Profile | null;
  exercises: Exercise[];
  workoutSets: WorkoutSet[];
  foodEntries: FoodEntry[];
  today: string;
}

export function analyzeFeedback(input: FeedbackInput): FeedbackWarning[] {
  const { profile, exercises, workoutSets, foodEntries, today } = input;
  const warnings: FeedbackWarning[] = [];
  const exById = new Map(exercises.map((e) => [e.id, e]));

  // 1. Missing muscle groups over the last 7 days
  const weekStart = addDaysISO(today, -6);
  const recentWorkingSets = workoutSets.filter(
    (s) => !s.isWarmup && s.date >= weekStart && s.date <= today,
  );
  if (recentWorkingSets.length > 0) {
    const trainedGroups = new Set<MuscleGroup>();
    for (const s of recentWorkingSets) {
      const ex = exById.get(s.exerciseId);
      if (ex) trainedGroups.add(ex.muscleGroup);
    }
    const missing = MAJOR_GROUPS.filter((g) => !trainedGroups.has(g));
    if (missing.length > 0) {
      warnings.push({
        id: 'missing-muscle-groups',
        category: 'balance',
        severity: 'warning',
        title: 'Missing muscle groups this week',
        detail: `No working sets logged in the last 7 days for: ${missing.join(', ')}.`,
      });
    }
  }

  // 2. Too few rest days (7 consecutive workout days)
  const workoutDates = new Set(workoutSets.filter((s) => !s.isWarmup).map((s) => s.date));
  let allSeven = true;
  for (let i = 0; i < 7; i++) {
    if (!workoutDates.has(addDaysISO(today, -i))) {
      allSeven = false;
      break;
    }
  }
  if (allSeven) {
    warnings.push({
      id: 'too-few-rest-days',
      category: 'rest',
      severity: 'warning',
      title: 'Take a rest day',
      detail: 'You logged workouts on all 7 of the last 7 days. Recovery helps muscles grow and prevents burnout.',
    });
  }

  // 3. Stalled lifts (last 3+ sessions of same exercise with flat or declining best working set)
  const setsByExercise = new Map<string, Map<string, WorkoutSet[]>>();
  for (const s of workoutSets) {
    if (s.isWarmup) continue;
    let byDate = setsByExercise.get(s.exerciseId);
    if (!byDate) {
      byDate = new Map();
      setsByExercise.set(s.exerciseId, byDate);
    }
    const list = byDate.get(s.date) ?? [];
    list.push(s);
    byDate.set(s.date, list);
  }

  for (const [exerciseId, byDate] of setsByExercise.entries()) {
    const sortedDates = Array.from(byDate.keys()).sort();
    if (sortedDates.length < 3) continue;
    const lastThree = sortedDates.slice(-3);
    const scores = lastThree.map((date) => {
      const best = getBestWorkingSet(byDate.get(date) ?? []);
      return best ? estimateOneRepMax(best.weight, best.reps) : 0;
    });
    if (scores[0] > 0 && scores[1] <= scores[0] && scores[2] <= scores[1]) {
      const exName = exById.get(exerciseId)?.name ?? exerciseId;
      warnings.push({
        id: `stall-${exerciseId}`,
        category: 'stall',
        severity: 'info',
        title: `Stalled lift: ${exName}`,
        detail: 'Your best working set has been flat or lower over your last 3 sessions. Consider checking recovery, protein, or adjusting weight/reps.',
      });
    }
  }

  // 4. Protein & calories consistently off target (4+ of last 5 logged days > 15% off)
  if (profile && (profile.calorieTarget > 0 || profile.proteinTarget > 0)) {
    const byDate = new Map<string, FoodEntry[]>();
    for (const entry of foodEntries) {
      if (entry.date > today) continue;
      const list = byDate.get(entry.date) ?? [];
      list.push(entry);
      byDate.set(entry.date, list);
    }
    const recentDates = Array.from(byDate.keys()).sort().slice(-5);
    if (recentDates.length >= 4) {
      const totals = recentDates.map((date) => calculateDailyTotals(byDate.get(date) ?? []));

      if (profile.calorieTarget > 0) {
        const offDays = totals.filter(
          (t) => Math.abs(t.calories - profile.calorieTarget) / profile.calorieTarget > 0.15,
        ).length;
        if (offDays >= 4) {
          const avg = Math.round(totals.reduce((s, t) => s + t.calories, 0) / totals.length);
          const dir = avg < profile.calorieTarget ? 'below' : 'above';
          warnings.push({
            id: 'calories-off-target',
            category: 'nutrition',
            severity: 'warning',
            title: `Calories consistently ${dir} target`,
            detail: `${offDays} of your last ${recentDates.length} logged days were over 15% ${dir} ${profile.calorieTarget} kcal (avg: ${avg} kcal).`,
          });
        }
      }

      if (profile.proteinTarget > 0) {
        const offDays = totals.filter(
          (t) => Math.abs(t.proteinGrams - profile.proteinTarget) / profile.proteinTarget > 0.15,
        ).length;
        if (offDays >= 4) {
          const avg = Math.round(totals.reduce((s, t) => s + t.proteinGrams, 0) / totals.length);
          const dir = avg < profile.proteinTarget ? 'below' : 'above';
          warnings.push({
            id: 'protein-off-target',
            category: 'nutrition',
            severity: 'warning',
            title: `Protein consistently ${dir} target`,
            detail: `${offDays} of your last ${recentDates.length} logged days were over 15% ${dir} ${profile.proteinTarget}g (avg: ${avg}g).`,
          });
        }
      }
    }
  }

  return warnings;
}

export function computeWeightRollingAverage(
  entries: BodyWeightEntry[],
  windowDays = 7,
): Array<{ date: string; weight: number; avg: number }> {
  const sorted = entries.slice().sort((a, b) => a.date.localeCompare(b.date));
  return sorted.map((entry, idx) => {
    const startDate = addDaysISO(entry.date, -(windowDays - 1));
    let sum = 0;
    let count = 0;
    for (let j = idx; j >= 0; j--) {
      if (sorted[j].date < startDate) break;
      sum += sorted[j].weight;
      count++;
    }
    return {
      date: entry.date,
      weight: entry.weight,
      avg: Math.round((sum / count) * 10) / 10,
    };
  });
}
