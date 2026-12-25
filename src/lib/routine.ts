import type { Exercise, MuscleGroup, Profile, RoutineDay, RoutineItem } from '../types';

export interface RoutineRationale {
  splitLabel: string;
  frequencyNote: string;
  volumeNote: string;
  orderNote: string;
  effortNote: string;
  progressionNote: string;
  weeklySetsByGroup: Partial<Record<MuscleGroup, number>>;
}

// Compound-first ordering priority per evidence-based guidelines
const COMPOUND_PRIORITY = new Set<string>([
  'barbell-squat',
  'romanian-deadlift',
  'goblet-squat',
  'db-rdl',
  'walking-lunge',
  'leg-press',
  'bodyweight-squat',
  'bench-press',
  'incline-db-press',
  'db-bench-press',
  'chest-press-machine',
  'push-up',
  'barbell-row',
  'db-row',
  'lat-pulldown',
  'seated-cable-row',
  'pull-up',
  'inverted-row',
  'overhead-press',
  'db-shoulder-press',
  'pike-push-up',
]);

const DAY_TEMPLATES: Record<number, { label: string; days: Array<{ name: string; groups: MuscleGroup[] }> }> = {
  1: {
    label: 'Full Body (1×/week)',
    days: [{ name: 'Full Body', groups: ['legs', 'chest', 'back', 'shoulders', 'core'] }],
  },
  2: {
    label: 'Full Body (2×/week per muscle)',
    days: [
      { name: 'Full Body A', groups: ['legs', 'chest', 'back', 'arms', 'core'] },
      { name: 'Full Body B', groups: ['legs', 'back', 'shoulders', 'chest', 'core'] },
    ],
  },
  3: {
    label: 'Full Body (3×/week per muscle)',
    days: [
      { name: 'Full Body A', groups: ['legs', 'chest', 'back', 'core'] },
      { name: 'Full Body B', groups: ['legs', 'back', 'shoulders', 'arms'] },
      { name: 'Full Body C', groups: ['legs', 'chest', 'back', 'arms', 'core'] },
    ],
  },
  4: {
    label: 'Upper / Lower (2×/week per muscle)',
    days: [
      { name: 'Upper A', groups: ['chest', 'back', 'shoulders', 'arms'] },
      { name: 'Lower A', groups: ['legs', 'legs', 'core'] },
      { name: 'Upper B', groups: ['back', 'chest', 'shoulders', 'arms'] },
      { name: 'Lower B', groups: ['legs', 'legs', 'core'] },
    ],
  },
  5: {
    label: 'Push / Pull / Legs + Upper / Lower (2×/week)',
    days: [
      { name: 'Push', groups: ['chest', 'shoulders', 'arms'] },
      { name: 'Pull', groups: ['back', 'back', 'arms'] },
      { name: 'Legs', groups: ['legs', 'legs', 'core'] },
      { name: 'Upper', groups: ['chest', 'back', 'shoulders'] },
      { name: 'Lower & Core', groups: ['legs', 'legs', 'core'] },
    ],
  },
  6: {
    label: 'Push / Pull / Legs × 2 (2×/week per muscle)',
    days: [
      { name: 'Push A', groups: ['chest', 'shoulders', 'arms'] },
      { name: 'Pull A', groups: ['back', 'back', 'arms'] },
      { name: 'Legs A', groups: ['legs', 'legs', 'core'] },
      { name: 'Push B', groups: ['chest', 'shoulders', 'arms'] },
      { name: 'Pull B', groups: ['back', 'back', 'arms'] },
      { name: 'Legs B', groups: ['legs', 'legs', 'core'] },
    ],
  },
};

function getSetsAndReps(profile: Profile): { sets: number; reps: string } {
  const baseSets =
    profile.timePerSession <= 35
      ? 2
      : profile.timePerSession <= 60
        ? profile.experience === 'experienced'
          ? 4
          : 3
        : 4;

  if (profile.goal === 'strength') {
    return { sets: Math.max(2, baseSets), reps: profile.experience === 'beginner' ? '5-6' : '4-6' };
  }
  if (profile.goal === 'muscle gain') {
    return { sets: baseSets, reps: '8-12' };
  }
  if (profile.goal === 'fat loss') {
    return { sets: baseSets, reps: '10-15' };
  }
  return { sets: baseSets, reps: '8-12' };
}

function sortCompoundFirst(candidates: Exercise[]): Exercise[] {
  return candidates.slice().sort((a, b) => {
    const aComp = COMPOUND_PRIORITY.has(a.id) ? 0 : 1;
    const bComp = COMPOUND_PRIORITY.has(b.id) ? 0 : 1;
    return aComp - bComp;
  });
}

export function suggestRoutine(profile: Profile, exercises: Exercise[]): RoutineDay[] {
  const clampedDays = Math.min(6, Math.max(1, Math.round(profile.daysPerWeek || 3)));
  const template = DAY_TEMPLATES[clampedDays].days;
  const allowed = new Set(
    profile.availableEquipment.length > 0 ? profile.availableEquipment : ['bodyweight'],
  );

  const usable = exercises.filter((e) => allowed.has(e.equipment));
  const pool = usable.length > 0 ? usable : exercises.filter((e) => e.equipment === 'bodyweight');
  const { sets, reps } = getSetsAndReps(profile);
  const maxExercisesPerDay =
    profile.timePerSession <= 35 ? 3 : profile.timePerSession <= 55 ? 4 : 5;

  return template.map((day, dayIndex) => {
    const pickedIds = new Set<string>();
    const items: RoutineItem[] = [];

    for (const group of day.groups) {
      if (items.length >= maxExercisesPerDay) break;
      const candidates = sortCompoundFirst(
        pool.filter((e) => e.muscleGroup === group && !pickedIds.has(e.id)),
      );
      if (candidates.length === 0) continue;
      const chosen = candidates[dayIndex % Math.min(candidates.length, 2)];
      pickedIds.add(chosen.id);
      items.push({
        id: `suggested-${dayIndex + 1}-${items.length + 1}`,
        exerciseId: chosen.id,
        sets,
        reps,
      });
    }

    // Guarantee compound movements always appear before isolation movements within the day
    items.sort((a, b) => {
      const aComp = COMPOUND_PRIORITY.has(a.exerciseId) ? 0 : 1;
      const bComp = COMPOUND_PRIORITY.has(b.exerciseId) ? 0 : 1;
      return aComp - bComp;
    });

    if (items.length === 0 && pool.length > 0) {
      items.push({
        id: `suggested-${dayIndex + 1}-1`,
        exerciseId: pool[0].id,
        sets,
        reps,
      });
    }

    return {
      id: `suggested-day-${dayIndex + 1}`,
      name: day.name,
      items,
    };
  });
}

export function getRoutineRationale(
  profile: Profile,
  routine: RoutineDay[],
  exercises: Exercise[],
): RoutineRationale {
  const clampedDays = Math.min(6, Math.max(1, Math.round(profile.daysPerWeek || 3)));
  const exById = new Map(exercises.map((e) => [e.id, e]));
  const weeklySetsByGroup: Partial<Record<MuscleGroup, number>> = {};

  for (const day of routine) {
    for (const item of day.items) {
      const ex = exById.get(item.exerciseId);
      if (!ex) continue;
      weeklySetsByGroup[ex.muscleGroup] = (weeklySetsByGroup[ex.muscleGroup] ?? 0) + item.sets;
    }
  }

  const volumeTarget =
    profile.experience === 'beginner'
      ? '6–10 hard sets/week per muscle group (ideal starting range for beginners)'
      : profile.experience === 'mid'
        ? '10–16 hard sets/week per muscle group (evidence-based sweet spot)'
        : '12–20 hard sets/week per muscle group (higher adaptive volume)';

  const effortNote =
    profile.goal === 'strength'
      ? 'Leave 1–3 Reps in Reserve (RIR) on compound lifts and prioritize clean bar speed and full recovery (2–3 min rest).'
      : 'Train most working sets within 1–3 Reps in Reserve (RIR) using full range of motion and controlled eccentrics.';

  return {
    splitLabel: DAY_TEMPLATES[clampedDays].label,
    frequencyNote:
      'Research consensus (Schoenfeld, Helms, Israetel, Nippard) favors hitting each major muscle group 2×/week rather than once for better growth and set quality.',
    volumeNote: `Target: ${volumeTarget}.`,
    orderNote:
      'Compound multi-joint lifts are placed first while fresh, followed by isolation work to limit fatigue and reduce injury risk.',
    effortNote,
    progressionNote:
      'Use double progression: keep weight steady until you hit the top of the rep range for all sets, then add the smallest weight jump next session.',
    weeklySetsByGroup,
  };
}

export function applyRoutineSuggestion(
  current: RoutineDay[],
  suggested: RoutineDay[],
  accepted: boolean,
): RoutineDay[] {
  return accepted ? suggested : current;
}
