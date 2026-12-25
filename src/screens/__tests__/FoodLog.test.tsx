import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { db, ensureSeeded } from '../../db/database';
import { EXERCISE_SEED } from '../../db/exerciseSeed';
import { LogScreen } from '../LogScreen';

describe('Food LogScreen', () => {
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

  it('test_repeat_yesterday_when_empty_shows_message', async () => {
    render(
      <LogScreen
        initialTab="food"
        profile={null}
        exercises={EXERCISE_SEED}
        workoutSets={[]}
        foodEntries={[]}
        savedMeals={[]}
        onDataChanged={async () => {}}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /repeat yesterday/i }));
    await waitFor(() => {
      expect(screen.getByText(/no food logged yesterday/i)).toBeInTheDocument();
    });
  });

  it('test_saved_meal_quick_add_updates_daily_totals', async () => {
    await db.savedMeals.add({
      id: 1,
      name: 'Protein Oats',
      quantity: '1 bowl',
      calories: 420,
      proteinGrams: 32,
    });
    const meals = await db.savedMeals.toArray();
    const onDataChanged = async () => {};

    render(
      <LogScreen
        initialTab="food"
        profile={null}
        exercises={EXERCISE_SEED}
        workoutSets={[]}
        foodEntries={[]}
        savedMeals={meals}
        onDataChanged={onDataChanged}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /\+ protein oats/i }));
    await waitFor(async () => {
      expect(await db.foodEntries.count()).toBe(1);
    });
  });
});
