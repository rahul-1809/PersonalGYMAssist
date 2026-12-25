import { useState, useRef } from 'react';
import { Download, Plus, Sparkles, Trash2, Upload } from 'lucide-react';
import { db } from '../db/database';
import { exportBackup, importBackup } from '../db/backup';
import { applyRoutineSuggestion, suggestRoutine } from '../lib/routine';
import { suggestTargets } from '../lib/targets';
import { SafetyBanner } from '../components/SafetyBanner';
import type {
  BackupPayload,
  Diet,
  Equipment,
  Exercise,
  Experience,
  Goal,
  Profile,
  RoutineDay,
  Sex,
  Unit,
} from '../types';

const ALL_EQUIPMENT: Equipment[] = ['barbell', 'dumbbells', 'cable', 'machine', 'bodyweight'];

function defaultProfile(): Profile {
  return {
    id: 'me',
    name: '',
    heightCm: 170,
    weightKg: 70,
    age: 24,
    sex: 'male',
    goal: 'general fitness',
    experience: 'beginner',
    medicalIssues: '',
    injuries: '',
    diet: 'non-veg',
    allergies: '',
    daysPerWeek: 3,
    timePerSession: 60,
    availableEquipment: ['barbell', 'dumbbells', 'cable', 'machine', 'bodyweight'],
    unit: 'kg',
    calorieTarget: 2200,
    proteinTarget: 110,
    routine: [],
    updatedAt: new Date().toISOString(),
  };
}

interface ProfileScreenProps {
  profile: Profile | null;
  exercises: Exercise[];
  onDataChanged: () => Promise<void>;
}

export function ProfileScreen({ profile, exercises, onDataChanged }: ProfileScreenProps) {
  const [form, setForm] = useState<Profile>(() => profile ?? defaultProfile());
  const [suggestedRoutine, setSuggestedRoutine] = useState<RoutineDay[] | null>(null);
  const [status, setStatus] = useState<string>('');
  const fileRef = useRef<HTMLInputElement>(null);

  const exById = new Map(exercises.map((e) => [e.id, e]));

  function updateField<K extends keyof Profile>(key: K, value: Profile[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function toggleEquipment(eq: Equipment) {
    setForm((prev) => {
      const has = prev.availableEquipment.includes(eq);
      const next = has
        ? prev.availableEquipment.filter((e) => e !== eq)
        : [...prev.availableEquipment, eq];
      return { ...prev, availableEquipment: next };
    });
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const record: Profile = {
      ...form,
      id: 'me',
      updatedAt: new Date().toISOString(),
    };
    await db.profile.put(record);
    await onDataChanged();
    setStatus('Profile saved.');
  }

  function handleUseSuggestedTargets() {
    const suggested = suggestTargets(form);
    setForm((prev) => ({
      ...prev,
      calorieTarget: suggested.calories,
      proteinTarget: suggested.proteinGrams,
    }));
    setStatus(`Suggested targets applied: ${suggested.calories} kcal, ${suggested.proteinGrams}g protein. Click Save to keep.`);
  }

  function handleSuggestRoutine() {
    const preview = suggestRoutine(form, exercises);
    setSuggestedRoutine(preview);
  }

  function handleAcceptSuggestion() {
    if (!suggestedRoutine) return;
    setForm((prev) => ({
      ...prev,
      routine: applyRoutineSuggestion(prev.routine, suggestedRoutine, true),
    }));
    setSuggestedRoutine(null);
    setStatus('Suggested routine accepted. Click Save Profile to store it.');
  }

  function handleDismissSuggestion() {
    setForm((prev) => ({
      ...prev,
      routine: applyRoutineSuggestion(prev.routine, suggestedRoutine ?? [], false),
    }));
    setSuggestedRoutine(null);
  }

  function addRoutineDay() {
    setForm((prev) => ({
      ...prev,
      routine: [
        ...prev.routine,
        { id: `day-${Date.now()}`, name: `Day ${prev.routine.length + 1}`, items: [] },
      ],
    }));
  }

  function removeRoutineDay(dayId: string) {
    setForm((prev) => ({
      ...prev,
      routine: prev.routine.filter((d) => d.id !== dayId),
    }));
  }

  function renameRoutineDay(dayId: string, name: string) {
    setForm((prev) => ({
      ...prev,
      routine: prev.routine.map((d) => (d.id === dayId ? { ...d, name } : d)),
    }));
  }

  function addItemToDay(dayId: string) {
    const defaultExId = exercises[0]?.id ?? 'push-up';
    setForm((prev) => ({
      ...prev,
      routine: prev.routine.map((d) =>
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
    }));
  }

  function updateItem(
    dayId: string,
    itemId: string,
    patch: Partial<{ exerciseId: string; sets: number; reps: string }>,
  ) {
    setForm((prev) => ({
      ...prev,
      routine: prev.routine.map((d) =>
        d.id === dayId
          ? { ...d, items: d.items.map((it) => (it.id === itemId ? { ...it, ...patch } : it)) }
          : d,
      ),
    }));
  }

  function removeItem(dayId: string, itemId: string) {
    setForm((prev) => ({
      ...prev,
      routine: prev.routine.map((d) =>
        d.id === dayId ? { ...d, items: d.items.filter((it) => it.id !== itemId) } : d,
      ),
    }));
  }

  async function handleExport() {
    const payload = await exportBackup();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `my-gym-app-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatus('Backup downloaded.');
  }

  async function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as BackupPayload;
      await importBackup(parsed);
      await onDataChanged();
      const refreshed = await db.profile.get('me');
      if (refreshed) setForm(refreshed);
      setStatus('Backup restored.');
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Failed to import backup.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  return (
    <div className="space-y-5 pb-8">
      <header>
        <h1 className="font-heading text-2xl font-bold uppercase tracking-wide text-slate-50">
          Profile & Routine
        </h1>
        <p className="text-sm text-slate-300">Entered once, editable anytime. Stored on this device.</p>
      </header>

      <SafetyBanner />

      <form onSubmit={handleSave} className="space-y-5">
        <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">Basics</h2>

          <label className="block text-sm">
            <span className="text-slate-300">Name</span>
            <input
              type="text"
              value={form.name}
              onChange={(e) => updateField('name', e.target.value)}
              placeholder="Your name"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
            />
          </label>

          <div className="grid grid-cols-3 gap-2">
            <label className="block text-sm">
              <span className="text-slate-300">Height (cm)</span>
              <input
                type="number"
                value={form.heightCm}
                onChange={(e) => updateField('heightCm', Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
              />
            </label>
            <label className="block text-sm">
              <span className="text-slate-300">Weight ({form.unit})</span>
              <input
                type="number"
                step="0.1"
                value={
                  form.unit === 'lb'
                    ? Math.round(form.weightKg * 2.20462 * 10) / 10
                    : form.weightKg
                }
                onChange={(e) => {
                  const raw = Number(e.target.value);
                  const kg = form.unit === 'lb' ? Math.round((raw / 2.20462) * 10) / 10 : raw;
                  updateField('weightKg', kg);
                }}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
              />
            </label>
            <label className="block text-sm">
              <span className="text-slate-300">Age</span>
              <input
                type="number"
                value={form.age}
                onChange={(e) => updateField('age', Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="block text-sm">
              <span className="text-slate-300">Sex</span>
              <select
                value={form.sex}
                onChange={(e) => updateField('sex', e.target.value as Sex)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="text-slate-300">Unit</span>
              <select
                value={form.unit}
                onChange={(e) => updateField('unit', e.target.value as Unit)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
              >
                <option value="kg">kg</option>
                <option value="lb">lb</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="block text-sm">
              <span className="text-slate-300">Goal</span>
              <select
                value={form.goal}
                onChange={(e) => updateField('goal', e.target.value as Goal)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
              >
                <option value="muscle gain">Muscle gain</option>
                <option value="fat loss">Fat loss</option>
                <option value="strength">Strength</option>
                <option value="general fitness">General fitness</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="text-slate-300">Experience</span>
              <select
                value={form.experience}
                onChange={(e) => updateField('experience', e.target.value as Experience)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
              >
                <option value="beginner">Beginner</option>
                <option value="mid">Mid</option>
                <option value="experienced">Experienced</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="block text-sm">
              <span className="text-slate-300">Days / week</span>
              <input
                type="number"
                min={1}
                max={7}
                value={form.daysPerWeek}
                onChange={(e) => updateField('daysPerWeek', Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
              />
            </label>
            <label className="block text-sm">
              <span className="text-slate-300">Minutes / session</span>
              <input
                type="number"
                min={15}
                max={180}
                value={form.timePerSession}
                onChange={(e) => updateField('timePerSession', Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
              />
            </label>
          </div>

          <div className="text-sm">
            <span className="text-slate-300">Available equipment</span>
            <div className="mt-2 flex flex-wrap gap-2">
              {ALL_EQUIPMENT.map((eq) => {
                const selected = form.availableEquipment.includes(eq);
                return (
                  <button
                    key={eq}
                    type="button"
                    onClick={() => toggleEquipment(eq)}
                    className={`rounded-full px-3 py-1 text-xs font-medium capitalize transition-colors ${
                      selected
                        ? 'bg-emerald-500 text-slate-950'
                        : 'border border-slate-700 bg-slate-950 text-slate-300'
                    }`}
                  >
                    {eq}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">Health & Diet</h2>
          <label className="block text-sm">
            <span className="text-slate-300">Medical issues</span>
            <textarea
              rows={2}
              value={form.medicalIssues}
              onChange={(e) => updateField('medicalIssues', e.target.value)}
              placeholder="Any conditions to keep in mind"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
            />
          </label>
          <label className="block text-sm">
            <span className="text-slate-300">Injuries</span>
            <textarea
              rows={2}
              value={form.injuries}
              onChange={(e) => updateField('injuries', e.target.value)}
              placeholder="Past or current injuries (e.g. left knee, shoulder)"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-sm">
              <span className="text-slate-300">Diet</span>
              <select
                value={form.diet}
                onChange={(e) => updateField('diet', e.target.value as Diet)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
              >
                <option value="veg">Veg</option>
                <option value="non-veg">Non-veg</option>
                <option value="eggetarian">Eggetarian</option>
                <option value="vegan">Vegan</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="text-slate-300">Allergies</span>
              <input
                type="text"
                value={form.allergies}
                onChange={(e) => updateField('allergies', e.target.value)}
                placeholder="e.g. peanuts, dairy"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
              />
            </label>
          </div>
        </section>

        <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">Daily Targets</h2>
            <button
              type="button"
              onClick={handleUseSuggestedTargets}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Use suggested
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-sm">
              <span className="text-slate-300">Calories (kcal)</span>
              <input
                type="number"
                value={form.calorieTarget}
                onChange={(e) => updateField('calorieTarget', Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
              />
            </label>
            <label className="block text-sm">
              <span className="text-slate-300">Protein (g)</span>
              <input
                type="number"
                value={form.proteinTarget}
                onChange={(e) => updateField('proteinTarget', Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
              />
            </label>
          </div>
        </section>

        <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">Workout Routine</h2>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleSuggestRoutine}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Suggest routine
              </button>
              <button
                type="button"
                onClick={addRoutineDay}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs font-medium text-slate-200"
              >
                <Plus className="h-3.5 w-3.5" />
                Add day
              </button>
            </div>
          </div>

          {suggestedRoutine && (
            <div className="space-y-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3">
              <p className="text-xs font-semibold text-emerald-300">
                Suggested routine preview (not applied yet)
              </p>
              <ul className="space-y-1.5 text-xs text-slate-200">
                {suggestedRoutine.map((day) => (
                  <li key={day.id}>
                    <span className="font-semibold">{day.name}:</span>{' '}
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
                  className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950"
                >
                  Accept suggestion
                </button>
                <button
                  type="button"
                  onClick={handleDismissSuggestion}
                  className="rounded-lg border border-slate-600 px-3 py-1.5 text-xs font-medium text-slate-200"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {form.routine.length === 0 ? (
            <p className="text-xs text-slate-400">
              No routine yet. Add your own days or tap &ldquo;Suggest routine&rdquo;.
            </p>
          ) : (
            <div className="space-y-3">
              {form.routine.map((day) => (
                <div key={day.id} className="space-y-2 rounded-xl border border-slate-800 bg-slate-950 p-3">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={day.name}
                      onChange={(e) => renameRoutineDay(day.id, e.target.value)}
                      aria-label="Routine day name"
                      className="flex-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-sm font-medium text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => removeRoutineDay(day.id)}
                      aria-label={`Remove ${day.name}`}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  {day.items.map((item) => (
                    <div key={item.id} className="grid grid-cols-[1fr_52px_68px_32px] items-center gap-1.5">
                      <select
                        value={item.exerciseId}
                        onChange={(e) => updateItem(day.id, item.id, { exerciseId: e.target.value })}
                        className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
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
                        className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
                      />
                      <input
                        type="text"
                        value={item.reps}
                        onChange={(e) => updateItem(day.id, item.id, { reps: e.target.value })}
                        aria-label="Reps"
                        placeholder="8-12"
                        className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
                      />
                      <button
                        type="button"
                        onClick={() => removeItem(day.id, item.id)}
                        aria-label="Remove exercise"
                        className="rounded-md p-1 text-slate-400 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() => addItemToDay(day.id)}
                    className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
                  >
                    + Add exercise
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <button
          type="submit"
          className="w-full rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
        >
          Save Profile
        </button>

        {status && <p className="text-center text-xs text-emerald-300">{status}</p>}
      </form>

      <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">Backup Data</h2>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 py-2 text-xs font-medium text-slate-200"
          >
            <Download className="h-4 w-4" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 py-2 text-xs font-medium text-slate-200"
          >
            <Upload className="h-4 w-4" />
            Import JSON
          </button>
          <input ref={fileRef} type="file" accept="application/json" onChange={handleImport} className="hidden" />
        </div>
      </section>
    </div>
  );
}
