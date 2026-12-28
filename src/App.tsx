import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { db, ensureSeeded } from './db/database';
import { getTodayISO } from './lib/dates';
import { analyzeFeedback } from './lib/feedback';
import { computeStreaks } from './lib/streak';
import { supabase } from './lib/supabase';
import { pushLocalToCloud, syncWithCloud } from './lib/cloudSync';
import { BottomNav, type ScreenId } from './components/BottomNav';
import { TodayScreen } from './screens/TodayScreen';
import { LogScreen, type LogTab } from './screens/LogScreen';
import { ProgressScreen } from './screens/ProgressScreen';
import { AskScreen } from './screens/AskScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import type { BodyWeightEntry, Exercise, FoodEntry, Profile, SavedMeal, StepEntry, WorkoutSet } from './types';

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
  const [stepLogs, setStepLogs] = useState<StepEntry[]>([]);
  const cloudUserIdRef = useRef<string | null>(null);
  const pushTimerRef = useRef<number | null>(null);
  const lastSyncAttemptRef = useRef<number>(0);
  const [refreshing, setRefreshing] = useState(false);

  const reloadLocal = useCallback(async () => {
    const [p, ex, ws, fe, sm, bw, sl] = await Promise.all([
      db.profile.get('me'),
      db.exercises.toArray(),
      db.workoutSets.toArray(),
      db.foodEntries.toArray(),
      db.savedMeals.toArray(),
      db.bodyWeights.toArray(),
      db.stepLogs.toArray(),
    ]);
    setProfile(p ?? null);
    setExercises(ex.sort((a, b) => a.name.localeCompare(b.name)));
    setWorkoutSets(ws);
    setFoodEntries(fe);
    setSavedMeals(sm);
    setBodyWeights(bw);
    setStepLogs(sl);
  }, []);

  const reload = useCallback(async () => {
    await reloadLocal();
    const uid = cloudUserIdRef.current;
    if (supabase && uid) {
      if (pushTimerRef.current) window.clearTimeout(pushTimerRef.current);
      pushTimerRef.current = window.setTimeout(() => {
        if (supabase && cloudUserIdRef.current) {
          void pushLocalToCloud(supabase, cloudUserIdRef.current).catch(() => {});
        }
      }, 1500);
    }
  }, [reloadLocal]);

  const runCloudSync = useCallback(
    async (force = false) => {
      const uid = cloudUserIdRef.current;
      if (!supabase || !uid) return;
      const now = Date.now();
      if (!force && now - lastSyncAttemptRef.current < 10_000) return;
      lastSyncAttemptRef.current = now;
      try {
        await syncWithCloud(supabase, uid);
        await reloadLocal();
      } catch {
        // keep local data working seamlessly offline
      }
    },
    [reloadLocal],
  );

  const handleManualRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      if ('serviceWorker' in navigator && navigator.onLine) {
        const reg = await navigator.serviceWorker.getRegistration();
        await reg?.update();
      }
      await runCloudSync(true);
      await reloadLocal();
    } finally {
      setRefreshing(false);
    }
  }, [runCloudSync, reloadLocal]);

  useEffect(() => {
    void (async () => {
      await ensureSeeded();
      await reloadLocal();
      setReady(true);

      if (supabase) {
        const { data } = await supabase.auth.getUser();
        const uid = data.user?.id ?? null;
        cloudUserIdRef.current = uid;
        if (uid) {
          await runCloudSync(true);
        }
      }
    })();

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void runCloudSync(false);
      }
    };
    const onOnline = () => {
      void runCloudSync(false);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('online', onOnline);

    if (!supabase) {
      return () => {
        document.removeEventListener('visibilitychange', onVisibilityChange);
        window.removeEventListener('online', onOnline);
      };
    }

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const uid = session?.user?.id ?? null;
      const changed = uid !== cloudUserIdRef.current;
      cloudUserIdRef.current = uid;
      if (supabase && uid && changed) {
        void runCloudSync(true);
      }
    });
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('online', onOnline);
      sub.subscription.unsubscribe();
      if (pushTimerRef.current) window.clearTimeout(pushTimerRef.current);
    };
  }, [reloadLocal, runCloudSync]);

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
        Loading GYM Assist...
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
            stepLogs={stepLogs}
            warnings={warnings}
            streaks={streaks}
            onNavigate={handleNavigate}
            onRefresh={handleManualRefresh}
            refreshing={refreshing}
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
            stepLogs={stepLogs}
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
            stepLogs={stepLogs}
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
            stepLogs={stepLogs}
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
