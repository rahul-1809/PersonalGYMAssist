import { useEffect, useState } from 'react';
import { BookOpen, Plus, Sparkles, Trash2 } from 'lucide-react';
import { db } from '../db/database';
import {
  applyRoutineSuggestion,
  getRoutineRationale,
  suggestRoutine,
} from '../lib/routine';
import { EmptyState } from '../components/EmptyState';
import type { Exercise, Profile, RoutineDay } from '../types';

interface RoutineScreenProps {
  profile: Profile | null;
  exercises: Exercise[];
  onDataChanged: () => Promise<void>;
  onGoToProfile: () => void;
}

export function RoutineScreen({
  profile,
  exercises,
  onDataChanged,
  onGoToProfile,
}: RoutineScreenProps) {
  const [routine, setRoutine] = useState<RoutineDay[]>(() => profile?.routine ?? []);
  const [suggestedRoutine, setSuggestedRoutine] = useState<RoutineDay[] | null>(null);
  const [status, setStatus] = useState<string>('');

  useEffect(() => {
    setRoutine(profile?.routine ?? []);
  }, [profile?.routine]);

  const exById = new Map(exercises.map((e) => [e.id, e]));

  function handleSuggestRoutine() {
    if (!profile) return;
    setSuggestedRoutine(suggestRoutine(profile, exercises));
    setStatus('');
  }

  function handleAcceptSuggestion() {
    if (!suggestedRoutine) return;
    setRoutine((prev) => applyRoutineSuggestion(prev, suggestedRoutine, true));
    setSuggestedRoutine(null);
    setStatus('Suggested routine accepted. Tap "Save Routine" to keep it.');
  }

  function handleDismissSuggestion() {
    setRoutine((prev) => applyRoutineSuggestion(prev, suggestedRoutine ?? [], false));
    setSuggestedRoutine(null);
  }

  function addRoutineDay() {
    setRoutine((prev) => [
      ...prev,
      { id: `day-${Date.now()}`, name: `Day ${prev.length + 1}`, items: [] },
    ]);
  }

  function removeRoutineDay(dayId: string) {
    setRoutine((prev) => prev.filter((d) => d.id !== dayId));
  }

  function renameRoutineDay(dayId: string, name: string) {
    setRoutine((prev) => prev.map((d) => (d.id === dayId ? { ...d, name } : d)));
  }

  function addItemToDay(dayId: string) {
    const defaultExId = exercises[0]?.id ?? 'push-up';
    setRoutine((prev) =>
      prev.map((d) =>
        d.id === dayId
          ? {
              ...d,
              items: [
                ...d.items,
                { id: `item-${Date.now()}`, exerciseId: defaultExId, sets: 3, reps: '8-12' },
              ],
            }
          : d,
      ),
    );
  }

  function updateItem(
    dayId: string,
    itemId: string,
    patch: Partial<{ exerciseId: string; sets: number; reps: string }>,
  ) {
    setRoutine((prev) =>
      prev.map((d) =>
        d.id === dayId
          ? { ...d, items: d.items.map((it) => (it.id === itemId ? { ...it, ...patch } : it)) }
          : d,
      ),
    );
  }

  function removeItem(dayId: string, itemId: string) {
    setRoutine((prev) =>
      prev.map((d) =>
        d.id === dayId ? { ...d, items: d.items.filter((it) => it.id !== itemId) } : d,
      ),
    );
  }

  async function handleSaveRoutine() {
    if (!profile) return;
    await db.profile.put({
      ...profile,
      routine,
      updatedAt: new Date().toISOString(),
    });
    await onDataChanged();
    setStatus('Routine saved.');
  }

  if (!profile) {
    return (
      <EmptyState
        title="Set up your profile first"
        description="Your days per week, equipment, and goal help generate an evidence-based routine."
        action={
          <button
            type="button"
            onClick={onGoToProfile}
            className="min-h-[44px] rounded-xl bg-orange-500 px-5 py-2.5 text-sm font-bold text-stone-950 transition hover:bg-orange-400"
          >
            Go to Profile
          </button>
        }
      />
    );
  }

  const previewTarget = suggestedRoutine ?? routine;
  const rationale = getRoutineRationale(profile, previewTarget, exercises);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-heading text-lg font-bold uppercase tracking-wide text-stone-100">
            Workout Routine
          </h2>
          <p className="text-xs text-stone-400">
            {profile.daysPerWeek} days/week · {profile.timePerSession} min · {profile.goal}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleSuggestRoutine}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-orange-500/40 bg-orange-500/15 px-3 py-1.5 text-xs font-semibold text-orange-400 transition hover:bg-orange-500/20"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Suggest
          </button>
          <button
            type="button"
            onClick={addRoutineDay}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-stone-700 bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-200 hover:bg-stone-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Add day
          </button>
        </div>
      </div>

      {suggestedRoutine && (
        <div className="space-y-3 rounded-2xl border border-orange-500/50 bg-orange-500/10 p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-orange-400">
            Suggested routine preview (not applied yet)
          </p>
          <ul className="space-y-1.5 text-xs text-stone-100">
            {suggestedRoutine.map((day) => (
              <li key={day.id}>
                <span className="font-semibold text-orange-300">{day.name}:</span>{' '}
                {day.items
                  .map((it) => `${exById.get(it.exerciseId)?.name ?? it.exerciseId} (${it.sets}×${it.reps})`)
                  .join(', ')}
              </li>
            ))}
          </ul>
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={handleAcceptSuggestion}
              className="min-h-[40px] rounded-lg bg-orange-500 px-4 py-1.5 text-xs font-bold text-stone-950 hover:bg-orange-400"
            >
              Accept suggestion
            </button>
            <button
              type="button"
              onClick={handleDismissSuggestion}
              className="min-h-[40px] rounded-lg border border-stone-600 px-4 py-1.5 text-xs font-medium text-stone-200 hover:bg-stone-800"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <section className="space-y-2 rounded-2xl border border-stone-800 bg-stone-900 p-4">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-sky-400">
          <BookOpen className="h-4 w-4" />
          Evidence-based guidance
        </div>
        <p className="text-xs font-semibold text-stone-100">{rationale.splitLabel}</p>
        <ul className="space-y-1 text-xs leading-relaxed text-stone-300">
          <li>• {rationale.frequencyNote}</li>
          <li>• {rationale.volumeNote}</li>
          <li>• {rationale.orderNote}</li>
          <li>• {rationale.effortNote}</li>
          <li>• {rationale.progressionNote}</li>
        </ul>
      </section>

      {routine.length === 0 ? (
        <p className="text-xs text-stone-400">
          No routine yet. Tap &ldquo;Suggest&rdquo; for an evidence-based plan or add your own days.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {routine.map((day) => (
            <div key={day.id} className="space-y-2 rounded-2xl border border-stone-800 bg-stone-900 p-3.5">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={day.name}
                  onChange={(e) => renameRoutineDay(day.id, e.target.value)}
                  aria-label="Routine day name"
                  className="flex-1 rounded-lg border border-stone-700 bg-stone-950 px-3 py-1.5 text-sm font-semibold text-stone-100"
                />
                <button
                  type="button"
                  onClick={() => removeRoutineDay(day.id)}
                  aria-label={`Remove ${day.name}`}
                  className="rounded-lg p-2 text-stone-400 hover:bg-stone-800 hover:text-rose-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              {day.items.map((item) => (
                <div key={item.id} className="grid grid-cols-[minmax(0,1fr)_50px_62px_28px] items-center gap-1.5">
                  <select
                    value={item.exerciseId}
                    onChange={(e) => updateItem(day.id, item.id, { exerciseId: e.target.value })}
                    className="min-w-0 rounded-lg border border-stone-700 bg-stone-950 px-2 py-1.5 text-xs text-stone-100"
                  >
                    {exercises.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={item.sets}
                    onChange={(e) => updateItem(day.id, item.id, { sets: Number(e.target.value) })}
                    aria-label="Sets"
                    className="rounded-lg border border-stone-700 bg-stone-950 px-2 py-1.5 text-xs text-stone-100"
                  />
                  <input
                    type="text"
                    value={item.reps}
                    onChange={(e) => updateItem(day.id, item.id, { reps: e.target.value })}
                    aria-label="Reps"
                    placeholder="8-12"
                    className="rounded-lg border border-stone-700 bg-stone-950 px-2 py-1.5 text-xs text-stone-100"
                  />
                  <button
                    type="button"
                    onClick={() => removeItem(day.id, item.id)}
                    aria-label="Remove exercise"
                    className="rounded p-1 text-stone-400 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}

              <button
                type="button"
                onClick={() => addItemToDay(day.id)}
                className="text-xs font-semibold text-orange-400 hover:text-orange-300"
              >
                + Add exercise
              </button>
            </div>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={handleSaveRoutine}
        className="min-h-[44px] w-full rounded-xl bg-orange-500 py-3 text-sm font-bold text-stone-950 transition hover:bg-orange-400"
      >
        Save Routine
      </button>

      {status && <p className="text-center text-xs text-sky-300">{status}</p>}
    </div>
  );
}
