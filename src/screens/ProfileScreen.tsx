import { useState, useRef } from 'react';
import { Download, Sparkles, Trash2, Upload } from 'lucide-react';
import { db } from '../db/database';
import { exportBackup, importBackup } from '../db/backup';
import { supabase } from '../lib/supabase';
import { clearAllLocalLogs, clearCloudLogs } from '../lib/cloudSync';
import { suggestTargets } from '../lib/targets';
import { SafetyBanner } from '../components/SafetyBanner';
import { CloudSyncCard } from '../components/CloudSyncCard';
import { Toast, type ToastMessage } from '../components/Toast';
import type {
  BackupPayload,
  Diet,
  Equipment,
  Experience,
  Goal,
  Profile,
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
    stepTarget: 8000,
    routine: [],
    updatedAt: new Date().toISOString(),
  };
}

interface ProfileScreenProps {
  profile: Profile | null;
  onDataChanged: () => Promise<void>;
}

export function ProfileScreen({ profile, onDataChanged }: ProfileScreenProps) {
  const [form, setForm] = useState<Profile>(() => profile ?? defaultProfile());
  const [errorText, setErrorText] = useState<string>('');
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [confirmClear, setConfirmClear] = useState<boolean>(false);
  const [clearProfileToo, setClearProfileToo] = useState<boolean>(false);
  const [clearing, setClearing] = useState<boolean>(false);
  const fileRef = useRef<HTMLInputElement>(null);

  function showToast(text: string, tone: 'success' | 'error' = 'success') {
    setToast({ id: Date.now(), text, tone });
  }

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
      routine: profile?.routine ?? form.routine,
      updatedAt: new Date().toISOString(),
    };
    await db.profile.put(record);
    await onDataChanged();
    setErrorText('');
    showToast('Profile saved.');
  }

  function handleUseSuggestedTargets() {
    if (form.heightCm < 100 || form.heightCm > 250) {
      setErrorText('Check Height (cm) — enter a value between 100 and 250 cm before suggesting targets.');
      return;
    }
    if (form.weightKg < 25 || form.weightKg > 300) {
      setErrorText('Check Weight — enter a realistic body weight before suggesting targets.');
      return;
    }
    const suggested = suggestTargets(form);
    setForm((prev) => ({
      ...prev,
      calorieTarget: suggested.calories,
      proteinTarget: suggested.proteinGrams,
    }));
    setErrorText('');
    showToast(`Suggested: ${suggested.calories} kcal, ${suggested.proteinGrams}g protein. Click Save to keep.`);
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
    showToast('Backup downloaded.');
  }

  async function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as BackupPayload;
      await importBackup(parsed);
      await onDataChanged();
      const refreshed = await db.profile.get('me');
      setForm(refreshed ?? defaultProfile());
      setErrorText('');
      showToast('Backup restored.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to import backup.', 'error');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function handleClearAllLogs() {
    setClearing(true);
    try {
      if (supabase) {
        const { data } = await supabase.auth.getUser();
        if (data.user) {
          await clearCloudLogs(supabase, data.user.id, clearProfileToo);
        }
      }
      await clearAllLocalLogs(clearProfileToo);
      if (clearProfileToo) {
        setForm(defaultProfile());
      }
      await onDataChanged();
      setConfirmClear(false);
      setClearProfileToo(false);
      setErrorText('');
      showToast(clearProfileToo ? 'All logs and profile cleared.' : 'All workout, food, weight, and chat logs cleared.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to clear logs.', 'error');
    } finally {
      setClearing(false);
    }
  }

  return (
    <div className="space-y-5 pb-8">
      <header>
        <h1 className="font-heading text-2xl font-bold uppercase tracking-wide text-stone-50">
          Profile
        </h1>
        <p className="text-sm text-stone-300">Entered once, editable anytime. Manage your workout routine in Log → Routine.</p>
      </header>

      <SafetyBanner />

      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="space-y-3 rounded-2xl border border-stone-800 bg-stone-900 p-4">
          <h2 className="font-heading text-base font-bold uppercase tracking-wide text-stone-300">Basics</h2>

          <label className="block text-sm">
            <span className="text-stone-300">Name</span>
            <input
              type="text"
              value={form.name}
              onChange={(e) => updateField('name', e.target.value)}
              placeholder="Your name"
              className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
            />
          </label>

          <div className="grid grid-cols-3 gap-2">
            <label className="block text-sm">
              <span className="text-stone-300">Height (cm)</span>
              <input
                type="number"
                min={100}
                max={250}
                step="0.1"
                value={form.heightCm}
                onChange={(e) => updateField('heightCm', Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
              />
            </label>
            <label className="block text-sm">
              <span className="text-stone-300">Weight ({form.unit})</span>
              <input
                type="number"
                min={form.unit === 'lb' ? 55 : 25}
                max={form.unit === 'lb' ? 660 : 300}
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
                className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
              />
            </label>
            <label className="block text-sm">
              <span className="text-stone-300">Age</span>
              <input
                type="number"
                min={12}
                max={100}
                value={form.age}
                onChange={(e) => updateField('age', Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="block text-sm">
              <span className="text-stone-300">Sex</span>
              <select
                value={form.sex}
                onChange={(e) => updateField('sex', e.target.value as Sex)}
                className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="text-stone-300">Unit</span>
              <select
                value={form.unit}
                onChange={(e) => updateField('unit', e.target.value as Unit)}
                className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
              >
                <option value="kg">kg</option>
                <option value="lb">lb</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="block text-sm">
              <span className="text-stone-300">Goal</span>
              <select
                value={form.goal}
                onChange={(e) => updateField('goal', e.target.value as Goal)}
                className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
              >
                <option value="muscle gain">Muscle gain</option>
                <option value="fat loss">Fat loss</option>
                <option value="strength">Strength</option>
                <option value="general fitness">General fitness</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="text-stone-300">Experience</span>
              <select
                value={form.experience}
                onChange={(e) => updateField('experience', e.target.value as Experience)}
                className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
              >
                <option value="beginner">Beginner</option>
                <option value="mid">Mid</option>
                <option value="experienced">Experienced</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="block text-sm">
              <span className="text-stone-300">Days / week</span>
              <input
                type="number"
                min={1}
                max={7}
                value={form.daysPerWeek}
                onChange={(e) => updateField('daysPerWeek', Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
              />
            </label>
            <label className="block text-sm">
              <span className="text-stone-300">Minutes / session</span>
              <input
                type="number"
                min={15}
                max={180}
                value={form.timePerSession}
                onChange={(e) => updateField('timePerSession', Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
              />
            </label>
          </div>

          <div className="text-sm">
            <span className="text-stone-300">Available equipment</span>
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
                        ? 'bg-orange-500 text-stone-950'
                        : 'border border-stone-700 bg-stone-950 text-stone-300'
                    }`}
                  >
                    {eq}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

          <div className="space-y-4">
        <section className="space-y-3 rounded-2xl border border-stone-800 bg-stone-900 p-4">
          <h2 className="font-heading text-base font-bold uppercase tracking-wide text-stone-300">Health & Diet</h2>
          <label className="block text-sm">
            <span className="text-stone-300">Medical issues</span>
            <textarea
              rows={2}
              value={form.medicalIssues}
              onChange={(e) => updateField('medicalIssues', e.target.value)}
              placeholder="Any conditions to keep in mind"
              className="mt-1 w-full resize-none rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
            />
          </label>
          <label className="block text-sm">
            <span className="text-stone-300">Injuries</span>
            <textarea
              rows={2}
              value={form.injuries}
              onChange={(e) => updateField('injuries', e.target.value)}
              placeholder="Past or current injuries (e.g. left knee, shoulder)"
              className="mt-1 w-full resize-none rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
            />
          </label>
          <div className="grid grid-cols-2 items-start gap-2">
            <label className="block text-sm">
              <span className="block text-xs font-medium text-stone-300">Diet</span>
              <select
                value={form.diet}
                onChange={(e) => updateField('diet', e.target.value as Diet)}
                className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
              >
                <option value="veg">Veg</option>
                <option value="non-veg">Non-veg</option>
                <option value="eggetarian">Eggetarian</option>
                <option value="vegan">Vegan</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="block text-xs font-medium text-stone-300">Allergies</span>
              <input
                type="text"
                value={form.allergies}
                onChange={(e) => updateField('allergies', e.target.value)}
                placeholder="e.g. peanuts, dairy"
                className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
              />
            </label>
          </div>
        </section>

        <section className="space-y-3 rounded-2xl border border-stone-800 bg-stone-900 p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-base font-bold uppercase tracking-wide text-stone-300">Daily Targets</h2>
            <button
              type="button"
              onClick={handleUseSuggestedTargets}
              className="inline-flex items-center gap-1 rounded-lg border border-orange-500/40 bg-orange-500/15 px-2.5 py-1 text-xs font-medium text-orange-400"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Use suggested
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <label className="block text-sm">
              <span className="text-stone-300">Calories (kcal)</span>
              <input
                type="number"
                value={form.calorieTarget}
                onChange={(e) => updateField('calorieTarget', Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
              />
            </label>
            <label className="block text-sm">
              <span className="text-stone-300">Protein (g)</span>
              <input
                type="number"
                value={form.proteinTarget}
                onChange={(e) => updateField('proteinTarget', Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
              />
            </label>
            <label className="block text-sm">
              <span className="text-stone-300">Steps / day</span>
              <input
                type="number"
                min={0}
                step={500}
                value={form.stepTarget ?? 8000}
                onChange={(e) => updateField('stepTarget', Math.max(0, Number(e.target.value)))}
                className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
              />
            </label>
          </div>
        </section>
          </div>
        </div>

        <div className="space-y-2">
          <button
            type="submit"
            className="min-h-[44px] w-full rounded-xl bg-orange-500 px-6 py-3 text-sm font-bold text-stone-950 transition hover:bg-orange-400 sm:w-auto sm:min-w-[200px]"
          >
            Save Profile
          </button>

          {errorText && (
            <p role="alert" className="text-xs font-medium text-rose-300">
              {errorText}
            </p>
          )}
        </div>
      </form>

      <CloudSyncCard onDataChanged={onDataChanged} />

      <section className="space-y-3 rounded-2xl border border-stone-800 bg-stone-900 p-4">
        <h2 className="font-heading text-base font-bold uppercase tracking-wide text-stone-300">Backup Data</h2>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-xs font-semibold text-stone-100 hover:bg-stone-800"
          >
            <Download className="h-4 w-4 shrink-0" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-xs font-semibold text-stone-100 hover:bg-stone-800"
          >
            <Upload className="h-4 w-4 shrink-0" />
            Import JSON
          </button>
          <input ref={fileRef} type="file" accept="application/json" onChange={handleImport} className="hidden" />
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-rose-500/30 bg-rose-500/5 p-4">
        <div className="flex items-center gap-1.5">
          <Trash2 className="h-4 w-4 text-rose-400" />
          <h2 className="font-heading text-base font-bold uppercase tracking-wide text-rose-300">
            Clear All Logs
          </h2>
        </div>
        <p className="text-xs text-stone-300">
          Remove all workout sets, food entries, saved meals, body weights, and chat sessions (from this device and Supabase if signed in).
        </p>

        {!confirmClear ? (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="min-h-[44px] w-full rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
          >
            Delete all logs
          </button>
        ) : (
          <div className="space-y-2.5 rounded-xl border border-rose-500/40 bg-stone-950 p-3">
            <p className="text-xs font-semibold text-rose-200">
              This cannot be undone. Are you sure?
            </p>
            <label className="flex items-center gap-2 text-xs text-stone-300">
              <input
                type="checkbox"
                checked={clearProfileToo}
                onChange={(e) => setClearProfileToo(e.target.checked)}
              />
              Also reset profile &amp; routine
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={clearing}
                onClick={handleClearAllLogs}
                className="min-h-[44px] flex-1 rounded-lg bg-rose-500 px-3 text-xs font-bold text-stone-950 hover:bg-rose-400 disabled:opacity-60"
              >
                {clearing ? 'Deleting...' : 'Yes, delete all'}
              </button>
              <button
                type="button"
                disabled={clearing}
                onClick={() => {
                  setConfirmClear(false);
                  setClearProfileToo(false);
                }}
                className="min-h-[44px] flex-1 rounded-lg border border-stone-700 px-3 text-xs font-medium text-stone-200 hover:bg-stone-800"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
