import type { Exercise, MuscleGroup, Profile, RoutineDay, RoutineItem } from '../types';

const DAY_TEMPLATES: Record<number, Array<{ name: string; groups: MuscleGroup[] }>> = {
  1: [{ name: 'Full Body', groups: ['legs', 'chest', 'back', 'shoulders', 'core'] }],
  2: [
    { name: 'Full Body A', groups: ['legs', 'chest', 'back', 'arms', 'core'] },
    { name: 'Full Body B', groups: ['legs', 'shoulders', 'back', 'chest', 'core'] },
  ],
  3: [
    { name: 'Full Body A', groups: ['legs', 'chest', 'back', 'core'] },
    { name: 'Full Body B', groups: ['legs', 'shoulders', 'back', 'arms'] },
    { name: 'Full Body C', groups: ['chest', 'back', 'legs', 'arms', 'core'] },
  ],
  4: [
    { name: 'Upper A', groups: ['chest', 'back', 'shoulders', 'arms'] },
    { name: 'Lower A', groups: ['legs', 'legs', 'core'] },
    { name: 'Upper B', groups: ['back', 'chest', 'shoulders', 'arms'] },
    { name: 'Lower B', groups: ['legs', 'legs', 'core'] },
  ],
  5: [
    { name: 'Push', groups: ['chest', 'shoulders', 'arms'] },
    { name: 'Pull', groups: ['back', 'back', 'arms'] },
    { name: 'Legs', groups: ['legs', 'legs', 'core'] },
    { name: 'Upper', groups: ['chest', 'back', 'shoulders'] },
    { name: 'Lower & Core', groups: ['legs', 'legs', 'core'] },
  ],
  6: [
    { name: 'Push A', groups: ['chest', 'shoulders', 'arms'] },
    { name: 'Pull A', groups: ['back', 'back', 'arms'] },
    { name: 'Legs A', groups: ['legs', 'legs', 'core'] },
    { name: 'Push B', groups: ['chest', 'shoulders', 'arms'] },
    { name: 'Pull B', groups: ['back', 'back', 'arms'] },
    { name: 'Legs B', groups: ['legs', 'legs', 'core'] },
  ],
};

function getSetsAndReps(profile: Profile): { sets: number; reps: string } {
  const baseSets = profile.timePerSession <= 35 ? 2 : profile.timePerSession <= 60 ? 3 : 4;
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

export function suggestRoutine(profile: Profile, exercises: Exercise[]): RoutineDay[] {
  const clampedDays = Math.min(6, Math.max(1, Math.round(profile.daysPerWeek || 3)));
  const template = DAY_TEMPLATES[clampedDays];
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
      const candidates = pool.filter((e) => e.muscleGroup === group && !pickedIds.has(e.id));
      if (candidates.length === 0) continue;
      const chosen = candidates[dayIndex % candidates.length];
      pickedIds.add(chosen.id);
      items.push({
        id: `suggested-${dayIndex + 1}-${items.length + 1}`,
        exerciseId: chosen.id,
        sets,
        reps,
      });
    }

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

export function applyRoutineSuggestion(
  current: RoutineDay[],
  suggested: RoutineDay[],
  accepted: boolean,
): RoutineDay[] {
  return accepted ? suggested : current;
}
