import type { Unit, WorkoutSet } from '../types';

export function getLastSessionSets(
  allSets: WorkoutSet[],
  exerciseId: string,
  beforeDate: string,
): { date: string; sets: WorkoutSet[] } | null {
  const prior = allSets.filter(
    (s) => s.exerciseId === exerciseId && s.date < beforeDate && !s.isWarmup,
  );
  if (prior.length === 0) return null;

  let latestDate = prior[0].date;
  for (const s of prior) {
    if (s.date > latestDate) latestDate = s.date;
  }

  const sets = prior
    .filter((s) => s.date === latestDate)
    .sort((a, b) => a.setNumber - b.setNumber);

  return { date: latestDate, sets };
}

export function estimateOneRepMax(weight: number, reps: number): number {
  if (weight <= 0 || reps <= 0) return 0;
  return weight * (1 + reps / 30);
}

export function getBestWorkingSet(sets: WorkoutSet[]): WorkoutSet | null {
  const working = sets.filter((s) => !s.isWarmup);
  if (working.length === 0) return null;

  let best = working[0];
  let bestScore = estimateOneRepMax(best.weight, best.reps);

  for (let i = 1; i < working.length; i++) {
    const score = estimateOneRepMax(working[i].weight, working[i].reps);
    if (score > bestScore) {
      best = working[i];
      bestScore = score;
    }
  }
  return best;
}

export function formatLastSessionSummary(sets: WorkoutSet[], unit: Unit): string {
  return sets
    .slice()
    .sort((a, b) => a.setNumber - b.setNumber)
    .map((s) => `${s.weight}${unit} × ${s.reps}${s.isWarmup ? ' (W)' : ''}`)
    .join(', ');
}
