import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { db, ensureSeeded } from '../../db/database';
import { EXERCISE_SEED } from '../../db/exerciseSeed';
import { ProfileScreen } from '../ProfileScreen';
import { RoutineScreen } from '../RoutineScreen';
import { LogScreen } from '../LogScreen';
import { getTodayISO, addDaysISO } from '../../lib/dates';

describe('ProfileScreen, RoutineScreen, and Workout LogScreen', () => {
  beforeEach(async () => {
    await db.transaction(
      'rw',
      [db.profile, db.exercises, db.workoutSets, db.foodEntries, db.savedMeals, db.bodyWeights],
      async () => {
        await db.profile.clear();
        await db.exercises.clear();
        await db.workoutSets.clear();
        await db.foodEntries.clear();
        await db.savedMeals.clear();
        await db.bodyWeights.clear();
      },
    );
    await ensureSeeded();
  });

  it('test_profile_save_persists_and_shows_safety_notice', async () => {
    render(
      <ProfileScreen
        profile={null}
        onDataChanged={async () => {}}
      />,
    );

    expect(screen.getByText(/not medical advice/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /suggest routine/i })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/name/i), { target: { value: 'Rahul' } });
    fireEvent.click(screen.getByRole('button', { name: /save profile/i }));

    await waitFor(async () => {
      const saved = await db.profile.get('me');
      expect(saved?.name).toBe('Rahul');
    });
  });

  it('test_routine_suggestion_requires_accept', async () => {
    const existingRoutine = [
      { id: 'orig-1', name: 'Original Day', items: [{ id: 'i1', exerciseId: 'push-up', sets: 3, reps: '10' }] },
    ];
    await db.profile.put({
      id: 'me',
      name: 'Rahul',
      heightCm: 175,
      weightKg: 72,
      age: 24,
      sex: 'male',
      goal: 'muscle gain',
      experience: 'beginner',
      medicalIssues: '',
      injuries: '',
      diet: 'non-veg',
      allergies: '',
      daysPerWeek: 3,
      timePerSession: 45,
      availableEquipment: ['barbell', 'dumbbells', 'bodyweight'],
      unit: 'kg',
      calorieTarget: 2500,
      proteinTarget: 130,
      routine: existingRoutine,
      updatedAt: '2026-12-25T00:00:00.000Z',
    });
    const profile = (await db.profile.get('me'))!;

    render(
      <RoutineScreen
        profile={profile}
        exercises={EXERCISE_SEED}
        onDataChanged={async () => {}}
        onGoToProfile={() => {}}
      />,
    );

    expect(screen.getByText(/evidence-based guidance/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^suggest$/i }));
    expect(screen.getByText(/suggested routine preview/i)).toBeInTheDocument();

    // Dismissing keeps original routine intact
    fireEvent.click(screen.getByRole('button', { name: /dismiss/i }));
    expect(screen.getByDisplayValue('Original Day')).toBeInTheDocument();

    // Suggest again and accept
    fireEvent.click(screen.getByRole('button', { name: /^suggest$/i }));
    fireEvent.click(screen.getByRole('button', { name: /accept suggestion/i }));
    expect(screen.queryByDisplayValue('Original Day')).not.toBeInTheDocument();
  });

  it('test_workout_log_shows_last_session_numbers', async () => {
    const today = getTodayISO();
    const yesterday = addDaysISO(today, -1);

    await db.workoutSets.add({
      date: yesterday,
      exerciseId: 'bench-press',
      setNumber: 1,
      reps: 8,
      weight: 60,
      isWarmup: false,
      notes: '',
      createdAt: '',
    });

    const sets = await db.workoutSets.toArray();
    render(
      <LogScreen
        initialTab="workout"
        profile={null}
        exercises={EXERCISE_SEED}
        workoutSets={sets}
        foodEntries={[]}
        savedMeals={[]}
        onDataChanged={async () => {}}
      />,
    );

    fireEvent.change(screen.getByLabelText(/exercise/i), { target: { value: 'bench-press' } });
    expect(screen.getByText(/60kg × 8/i)).toBeInTheDocument();
  });

  it('test_profile_converts_lb_weight_to_kg_on_save', async () => {
    render(
      <ProfileScreen
        profile={null}
        onDataChanged={async () => {}}
      />,
    );

    fireEvent.change(screen.getByLabelText(/^unit$/i), { target: { value: 'lb' } });
    fireEvent.change(screen.getByLabelText(/weight \(lb\)/i), { target: { value: '154' } });
    fireEvent.click(screen.getByRole('button', { name: /save profile/i }));

    await waitFor(async () => {
      const saved = await db.profile.get('me');
      expect(saved?.unit).toBe('lb');
      expect(saved?.weightKg).toBeCloseTo(69.9, 1);
    });
  });

  it('test_profile_saves_injuries_separately_from_medical_issues', async () => {
    render(
      <ProfileScreen
        profile={null}
        onDataChanged={async () => {}}
      />,
    );

    fireEvent.change(screen.getByLabelText(/medical issues/i), { target: { value: 'Asthma' } });
    fireEvent.change(screen.getByLabelText(/injuries/i), { target: { value: 'Left knee' } });
    fireEvent.click(screen.getByRole('button', { name: /save profile/i }));

    await waitFor(async () => {
      const saved = await db.profile.get('me');
      expect(saved?.medicalIssues).toBe('Asthma');
      expect(saved?.injuries).toBe('Left knee');
    });
  });
});
