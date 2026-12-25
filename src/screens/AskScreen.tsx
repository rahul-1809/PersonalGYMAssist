import { useState } from 'react';
import { AlertCircle, Send, Settings } from 'lucide-react';
import { getTodayISO } from '../lib/dates';
import { askAi, buildAiContext, type AiConfig } from '../lib/ai';
import { SafetyBanner } from '../components/SafetyBanner';
import type {
  BodyWeightEntry,
  Exercise,
  FeedbackWarning,
  FoodEntry,
  Profile,
  WorkoutSet,
} from '../types';

const AI_CONFIG_KEY = 'my_gym_app_ai_config';

function loadConfig(): AiConfig {
  try {
    const raw = localStorage.getItem(AI_CONFIG_KEY);
    if (raw) return JSON.parse(raw) as AiConfig;
  } catch {
    // ignore invalid localStorage data
  }
  return {
    endpoint: 'https://api.openai.com/v1/chat/completions',
    model: 'gpt-4o-mini',
    apiKey: '',
  };
}

interface Message {
  role: 'user' | 'assistant';
  text: string;
}

interface AskScreenProps {
  profile: Profile | null;
  exercises: Exercise[];
  workoutSets: WorkoutSet[];
  foodEntries: FoodEntry[];
  bodyWeights: BodyWeightEntry[];
  warnings: FeedbackWarning[];
  fetchImpl?: typeof fetch;
}

export function AskScreen({
  profile,
  exercises,
  workoutSets,
  foodEntries,
  bodyWeights,
  warnings,
  fetchImpl,
}: AskScreenProps) {
  const [config, setConfig] = useState<AiConfig>(loadConfig);
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [question, setQuestion] = useState<string>('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [error, setError] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);

  function saveConfig(next: AiConfig) {
    setConfig(next);
    localStorage.setItem(AI_CONFIG_KEY, JSON.stringify(next));
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed) return;
    setError('');
    setLoading(true);
    try {
      const context = buildAiContext({
        profile,
        exercises,
        workoutSets,
        foodEntries,
        bodyWeights,
        warnings,
        today: getTodayISO(),
      });
      const reply = await askAi(config, context, trimmed, fetchImpl);
      setMessages((prev) => [...prev, { role: 'user', text: trimmed }, { role: 'assistant', text: reply }]);
      setQuestion('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4 pb-8">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold uppercase tracking-wide text-stone-50">
            Ask & Feedback
          </h1>
          <p className="text-xs text-stone-300">Uses your profile and recent log summaries.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowSettings((v) => !v)}
          className="inline-flex items-center gap-1 rounded-lg border border-stone-700 bg-stone-900 px-2.5 py-1.5 text-xs text-stone-200"
        >
          <Settings className="h-3.5 w-3.5" />
          Settings
        </button>
      </header>

      <SafetyBanner compact />

      {showSettings && (
        <section className="space-y-2 rounded-2xl border border-stone-800 bg-stone-900 p-4 text-xs">
          <p className="text-stone-400">
            Stored only in this browser. Works with any OpenAI-compatible chat completions endpoint.
          </p>
          <label className="block">
            <span className="text-stone-300">Endpoint</span>
            <input
              type="url"
              value={config.endpoint}
              onChange={(e) => saveConfig({ ...config, endpoint: e.target.value })}
              className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-2.5 py-1.5 text-stone-100"
            />
          </label>
          <label className="block">
            <span className="text-stone-300">Model</span>
            <input
              type="text"
              value={config.model}
              onChange={(e) => saveConfig({ ...config, model: e.target.value })}
              className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-2.5 py-1.5 text-stone-100"
            />
          </label>
          <label className="block">
            <span className="text-stone-300">API Key</span>
            <input
              type="password"
              value={config.apiKey}
              onChange={(e) => saveConfig({ ...config, apiKey: e.target.value })}
              placeholder="sk-..."
              className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-2.5 py-1.5 text-stone-100"
            />
          </label>
        </section>
      )}

      {warnings.length > 0 && (
        <section className="space-y-2 rounded-2xl border border-stone-800 bg-stone-900 p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-stone-400">
            Current Rule-Based Feedback
          </h2>
          {warnings.map((w) => (
            <div key={w.id} className="flex items-start gap-2 rounded-xl bg-stone-950 p-2.5 text-xs">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div>
                <p className="font-medium text-stone-100">{w.title}</p>
                <p className="text-stone-400">{w.detail}</p>
              </div>
            </div>
          ))}
        </section>
      )}

      <section className="space-y-3 rounded-2xl border border-stone-800 bg-stone-900 p-4">
        <div className="space-y-2">
          {messages.length === 0 ? (
            <p className="text-xs text-stone-500">
              Ask anything, e.g. &ldquo;Why did my bench press stall?&rdquo; or &ldquo;Suggest a quick veg high-protein dinner.&rdquo;
            </p>
          ) : (
            messages.map((m, idx) => (
              <div
                key={idx}
                className={`rounded-xl px-3 py-2 text-sm ${
                  m.role === 'user'
                    ? 'ml-8 bg-orange-500/20 text-orange-100'
                    : 'mr-8 bg-stone-950 text-stone-200'
                }`}
              >
                {m.text}
              </div>
            ))
          )}
        </div>

        {error && (
          <div role="alert" className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSend} className="space-y-2">
          <textarea
            rows={2}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            aria-label="Ask a question"
            placeholder="Ask a question about your training or food..."
            className="w-full rounded-xl border border-stone-700 bg-stone-950 px-3 py-2 text-sm text-stone-100"
          />
          <button
            type="submit"
            disabled={loading}
            className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-orange-500 py-2.5 text-sm font-bold text-stone-950 transition hover:bg-orange-400 disabled:opacity-60"
          >
            <Send className="h-4 w-4" />
            {loading ? 'Thinking...' : 'Send'}
          </button>
        </form>
      </section>
    </div>
  );
}
