import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TodayScreen } from '../TodayScreen';
import { getTodayISO } from '../../lib/dates';
import type { Exercise, Profile, StreakStats, WorkoutSet } from '../../types';

const today = getTodayISO();
const todayWeekday = new Date().toLocaleDateString('en-US', { weekday: 'long' });

const exercises: Exercise[] = [
  { id: 'incline-db-press', name: 'Incline Dumbbell Press', muscleGroup: 'chest', equipment: 'dumbbells' },
  { id: 'pec-dec-fly', name: 'Pec Dec Fly', muscleGroup: 'chest', equipment: 'machine' },
];

const profile: Profile = {
  id: 'me',
  name: 'Rahul',
  heightCm: 173.7,
  weightKg: 56,
  age: 22,
  sex: 'male',
  goal: 'muscle gain',
  experience: 'beginner',
  medicalIssues: '',
  injuries: '',
  diet: 'veg',
  allergies: '',
  daysPerWeek: 5,
  timePerSession: 60,
  availableEquipment: ['dumbbells', 'machine'],
  unit: 'kg',
  calorieTarget: 2910,
  proteinTarget: 101,
  stepTarget: 8000,
  routine: [
    {
      id: 'd1',
      name: `${todayWeekday} - Push Day`,
      items: [
        { id: 'i1', exerciseId: 'incline-db-press', sets: 3, reps: '8-12' },
        { id: 'i2', exerciseId: 'pec-dec-fly', sets: 3, reps: '8-12' },
      ],
    },
  ],
  updatedAt: '2026-12-28T00:00:00.000Z',
};

const streaks: StreakStats = {
  workoutWeekStreak: 0,
  bestWorkoutWeekStreak: 0,
  workoutsThisWeek: 0,
  foodDayStreak: 0,
  bestFoodDayStreak: 0,
  isActiveToday: false,
};

describe('TodayScreen planned workout completion', () => {
  it('strikes through exercises with working sets logged today and shows set progress', () => {
    const workoutSets: WorkoutSet[] = [
      { id: 1, date: today, exerciseId: 'incline-db-press', setNumber: 1, reps: 10, weight: 15, isWarmup: false, notes: '', createdAt: '' },
      { id: 2, date: today, exerciseId: 'incline-db-press', setNumber: 2, reps: 10, weight: 15, isWarmup: false, notes: '', createdAt: '' },
      { id: 3, date: today, exerciseId: 'incline-db-press', setNumber: 3, reps: 10, weight: 15, isWarmup: false, notes: '', createdAt: '' },
    ];

    render(
      <TodayScreen
        profile={profile}
        exercises={exercises}
        workoutSets={workoutSets}
        foodEntries={[]}
        stepLogs={[]}
        warnings={[]}
        streaks={streaks}
        onNavigate={vi.fn()}
      />,
    );

    expect(screen.getByText('Incline Dumbbell Press').className).toContain('line-through');
    expect(screen.getByText('Done · 3/3')).toBeInTheDocument();
    expect(screen.getByText('Pec Dec Fly').className).not.toContain('line-through');
    expect(screen.getByText('3 × 8-12')).toBeInTheDocument();
    expect(screen.getByText('1/2 done · 6 sets')).toBeInTheDocument();
  });

  it('does not mark an exercise done from warmup sets alone', () => {
    const workoutSets: WorkoutSet[] = [
      { id: 1, date: today, exerciseId: 'pec-dec-fly', setNumber: 1, reps: 12, weight: 10, isWarmup: true, notes: '', createdAt: '' },
    ];

    render(
      <TodayScreen
        profile={profile}
        exercises={exercises}
        workoutSets={workoutSets}
        foodEntries={[]}
        stepLogs={[]}
        warnings={[]}
        streaks={streaks}
        onNavigate={vi.fn()}
      />,
    );

    expect(screen.getByText('Pec Dec Fly').className).not.toContain('line-through');
    expect(screen.getByText('2 exercises · 6 sets')).toBeInTheDocument();
  });
});
