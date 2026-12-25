import { useCallback, useEffect, useMemo, useState } from 'react';
import { db, ensureSeeded } from './db/database';
import { getTodayISO } from './lib/dates';
import { analyzeFeedback } from './lib/feedback';
import { computeStreaks } from './lib/streak';
import { BottomNav, type ScreenId } from './components/BottomNav';
import { TodayScreen } from './screens/TodayScreen';
import { LogScreen, type LogTab } from './screens/LogScreen';
import { ProgressScreen } from './screens/ProgressScreen';
import { AskScreen } from './screens/AskScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import type { BodyWeightEntry, Exercise, FoodEntry, Profile, SavedMeal, WorkoutSet } from './types';

export function App() {
  const [screen, setScreen] = useState<ScreenId>('today');
  const [logTab, setLogTab] = useState<LogTab>('workout');
  const [ready, setReady] = useState(false);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [workoutSets, setWorkoutSets] = useState<WorkoutSet[]>([]);
  const [foodEntries, setFoodEntries] = useState<FoodEntry[]>([]);
  const [savedMeals, setSavedMeals] = useState<SavedMeal[]>([]);
  const [bodyWeights, setBodyWeights] = useState<BodyWeightEntry[]>([]);

  const reload = useCallback(async () => {
    const [p, ex, ws, fe, sm, bw] = await Promise.all([
      db.profile.get('me'),
      db.exercises.toArray(),
      db.workoutSets.toArray(),
      db.foodEntries.toArray(),
      db.savedMeals.toArray(),
      db.bodyWeights.toArray(),
    ]);
    setProfile(p ?? null);
    setExercises(ex.sort((a, b) => a.name.localeCompare(b.name)));
    setWorkoutSets(ws);
    setFoodEntries(fe);
    setSavedMeals(sm);
    setBodyWeights(bw);
  }, []);

  useEffect(() => {
    void (async () => {
      await ensureSeeded();
      await reload();
      setReady(true);
    })();
  }, [reload]);

  const today = getTodayISO();

  const warnings = useMemo(
    () => analyzeFeedback({ profile, exercises, workoutSets, foodEntries, today }),
    [profile, exercises, workoutSets, foodEntries, today],
  );

  const streaks = useMemo(
    () =>
      computeStreaks({
        workoutSets,
        foodEntries,
        daysPerWeek: profile?.daysPerWeek ?? 3,
        today,
      }),
    [workoutSets, foodEntries, profile?.daysPerWeek, today],
  );

  function handleNavigate(next: ScreenId, nextLogTab?: LogTab) {
    if (nextLogTab) setLogTab(nextLogTab);
    setScreen(next);
  }

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-950 text-sm text-stone-300">
        Loading My Gym App...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-stone-950 text-stone-50">
      <BottomNav active={screen} onChange={(s) => handleNavigate(s)} />
      <main className="mx-auto max-w-lg px-4 pt-5 pb-28 md:ml-56 md:max-w-5xl md:px-8 md:pt-8 md:pb-12">
        {screen === 'today' && (
          <TodayScreen
            profile={profile}
            exercises={exercises}
            workoutSets={workoutSets}
            foodEntries={foodEntries}
            warnings={warnings}
            streaks={streaks}
            onNavigate={handleNavigate}
          />
        )}
        {screen === 'log' && (
          <LogScreen
            key={logTab}
            initialTab={logTab}
            profile={profile}
            exercises={exercises}
            workoutSets={workoutSets}
            foodEntries={foodEntries}
            savedMeals={savedMeals}
            onDataChanged={reload}
            onGoToProfile={() => handleNavigate('profile')}
          />
        )}
        {screen === 'progress' && (
          <ProgressScreen
            profile={profile}
            exercises={exercises}
            workoutSets={workoutSets}
            foodEntries={foodEntries}
            bodyWeights={bodyWeights}
            warnings={warnings}
            streaks={streaks}
            onDataChanged={reload}
          />
        )}
        {screen === 'ask' && (
          <AskScreen
            profile={profile}
            exercises={exercises}
            workoutSets={workoutSets}
            foodEntries={foodEntries}
            savedMeals={savedMeals}
            bodyWeights={bodyWeights}
            streaks={streaks}
            warnings={warnings}
          />
        )}
        {screen === 'profile' && (
          <ProfileScreen profile={profile} onDataChanged={reload} />
        )}
      </main>
    </div>
  );
}

export default App;
