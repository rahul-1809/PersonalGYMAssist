import { useEffect, useState } from 'react';
import {
  AlertCircle,
  MessageSquarePlus,
  RefreshCw,
  Send,
  Settings,
  Trash2,
} from 'lucide-react';
import { db } from '../db/database';
import { getTodayISO } from '../lib/dates';
import { supabase } from '../lib/supabase';
import { deleteCloudChatSession } from '../lib/cloudSync';
import { askAiStream, buildAiContext } from '../lib/ai';
import {
  AI_PROVIDER_LIST,
  AI_PROVIDERS,
  fetchProviderModels,
} from '../lib/aiProviders';
import { AiMessageText } from '../components/AiMessageText';
import { SafetyBanner } from '../components/SafetyBanner';
import type {
  AiProviderId,
  BodyWeightEntry,
  ChatMessage,
  ChatSession,
  Exercise,
  FeedbackWarning,
  FoodEntry,
  Profile,
  SavedMeal,
  StepEntry,
  StreakStats,
  WorkoutSet,
} from '../types';

const AI_SETTINGS_KEY = 'my_gym_app_ai_settings_v2';

interface AiSettings {
  provider: AiProviderId;
  apiKeys: Record<AiProviderId, string>;
  models: Record<AiProviderId, string>;
  customEndpoint: string;
}

function defaultSettings(): AiSettings {
  return {
    provider: 'gemini',
    apiKeys: {
      gemini: '',
      openai: '',
      claude: '',
      groq: '',
      custom: '',
    },
    models: {
      gemini: AI_PROVIDERS.gemini.defaultModel,
      openai: AI_PROVIDERS.openai.defaultModel,
      claude: AI_PROVIDERS.claude.defaultModel,
      groq: AI_PROVIDERS.groq.defaultModel,
      custom: AI_PROVIDERS.custom.defaultModel,
    },
    customEndpoint: '',
  };
}

function loadSettings(): AiSettings {
  const base = defaultSettings();
  try {
    const raw = localStorage.getItem(AI_SETTINGS_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<AiSettings>;
    const provider: AiProviderId =
      parsed.provider && parsed.provider in AI_PROVIDERS ? parsed.provider : base.provider;
    return {
      provider,
      apiKeys: { ...base.apiKeys, ...(parsed.apiKeys ?? {}) },
      models: { ...base.models, ...(parsed.models ?? {}) },
      customEndpoint: typeof parsed.customEndpoint === 'string' ? parsed.customEndpoint : '',
    };
  } catch {
    return base;
  }
}

function makeTitle(question: string): string {
  const clean = question.trim().replace(/\s+/g, ' ');
  return clean.length > 42 ? `${clean.slice(0, 42)}…` : clean;
}

interface AskScreenProps {
  profile: Profile | null;
  exercises: Exercise[];
  workoutSets: WorkoutSet[];
  foodEntries: FoodEntry[];
  savedMeals?: SavedMeal[];
  bodyWeights: BodyWeightEntry[];
  stepLogs?: StepEntry[];
  streaks?: StreakStats;
  warnings: FeedbackWarning[];
  fetchImpl?: typeof fetch;
}

export function AskScreen({
  profile,
  exercises,
  workoutSets,
  foodEntries,
  savedMeals = [],
  bodyWeights,
  stepLogs = [],
  streaks,
  warnings,
  fetchImpl,
}: AskScreenProps) {
  const [settings, setSettings] = useState<AiSettings>(loadSettings);
  const [draft, setDraft] = useState<AiSettings>(loadSettings);
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [settingsStatus, setSettingsStatus] = useState<string>('');
  const [modelLists, setModelLists] = useState<Record<AiProviderId, string[]>>(() => ({
    gemini: AI_PROVIDERS.gemini.suggestedModels,
    openai: AI_PROVIDERS.openai.suggestedModels,
    claude: AI_PROVIDERS.claude.suggestedModels,
    groq: AI_PROVIDERS.groq.suggestedModels,
    custom: AI_PROVIDERS.custom.suggestedModels,
  }));
  const [modelNote, setModelNote] = useState<string>('');
  const [refreshingModels, setRefreshingModels] = useState<boolean>(false);

  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [question, setQuestion] = useState<string>('');
  const [streamingText, setStreamingText] = useState<string>('');
  const [pendingQuestion, setPendingQuestion] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);

  const activeProviderMeta = AI_PROVIDERS[settings.provider];
  const activeModel = settings.models[settings.provider] || activeProviderMeta.defaultModel;

  const draftProviderMeta = AI_PROVIDERS[draft.provider];
  const draftApiKey = draft.apiKeys[draft.provider] ?? '';
  const draftModel = draft.models[draft.provider] || draftProviderMeta.defaultModel;
  const availableModels = Array.from(
    new Set([draftModel, ...(modelLists[draft.provider] ?? draftProviderMeta.suggestedModels)]),
  );

  const activeSession = sessions.find((s) => s.id === activeSessionId) ?? null;
  const messages: ChatMessage[] = activeSession?.messages ?? [];

  useEffect(() => {
    let mounted = true;
    void (async () => {
      const stored = await db.chatSessions.orderBy('updatedAt').reverse().toArray();
      if (!mounted) return;
      setSessions(stored);
      if (stored.length > 0) {
        setActiveSessionId(stored[0].id);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  function openSettings() {
    setDraft(settings);
    setModelNote('');
    setSettingsStatus('');
    setShowSettings(true);
  }

  function handleSaveSettings() {
    setSettings(draft);
    localStorage.setItem(AI_SETTINGS_KEY, JSON.stringify(draft));
    setShowSettings(false);
    setSettingsStatus(`Saved: ${AI_PROVIDERS[draft.provider].label} · ${draft.models[draft.provider]}`);
  }

  async function handleRefreshModels() {
    setRefreshingModels(true);
    setModelNote('');
    const result = await fetchProviderModels(draft.provider, draftApiKey, fetchImpl);
    setModelLists((prev) => ({ ...prev, [draft.provider]: result.models }));
    if (result.live) {
      setModelNote(`Loaded ${result.models.length} live models from ${draftProviderMeta.label}.`);
    } else {
      setModelNote('Using curated model list (enter a valid key or provider may block browser listing).');
    }
    setRefreshingModels(false);
  }

  function handleNewChat() {
    setActiveSessionId(null);
    setError('');
  }

  async function handleDeleteSession(id: string) {
    await db.chatSessions.delete(id);
    if (supabase) {
      try {
        await deleteCloudChatSession(supabase, id);
      } catch {
        // local delete already succeeded
      }
    }
    const remaining = sessions.filter((s) => s.id !== id);
    setSessions(remaining);
    if (activeSessionId === id) {
      setActiveSessionId(remaining.length > 0 ? remaining[0].id : null);
    }
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed) return;
    setError('');
    setLoading(true);
    setPendingQuestion(trimmed);
    setStreamingText('');

    try {
      const endpoint =
        settings.provider === 'custom'
          ? settings.customEndpoint.trim()
          : activeProviderMeta.chatEndpoint;

      const context = buildAiContext({
        profile,
        exercises,
        workoutSets,
        foodEntries,
        savedMeals,
        bodyWeights,
        stepLogs,
        streaks,
        warnings,
        today: getTodayISO(),
      });

      const reply = await askAiStream(
        {
          provider: settings.provider,
          endpoint,
          model: activeModel,
          apiKey: settings.apiKeys[settings.provider] ?? '',
        },
        context,
        trimmed,
        (chunk) => setStreamingText((prev) => prev + chunk),
        fetchImpl,
        messages,
      );

      const now = new Date().toISOString();
      const userMsg: ChatMessage = { role: 'user', text: trimmed, createdAt: now };
      const assistantMsg: ChatMessage = { role: 'assistant', text: reply, createdAt: now };

      const updatedSession: ChatSession = activeSession
        ? {
            ...activeSession,
            provider: settings.provider,
            model: activeModel,
            messages: [...activeSession.messages, userMsg, assistantMsg],
            updatedAt: now,
          }
        : {
            id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            title: makeTitle(trimmed),
            provider: settings.provider,
            model: activeModel,
            messages: [userMsg, assistantMsg],
            createdAt: now,
            updatedAt: now,
          };

      await db.chatSessions.put(updatedSession);
      setSessions((prev) => {
        const rest = prev.filter((s) => s.id !== updatedSession.id);
        return [updatedSession, ...rest];
      });
      setActiveSessionId(updatedSession.id);
      setQuestion('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setLoading(false);
      setPendingQuestion('');
      setStreamingText('');
    }
  }

  return (
    <div className="space-y-4 pb-6">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="font-heading text-2xl font-bold uppercase tracking-wide text-stone-50">
            Ask & Feedback
          </h1>
          <p className="text-xs text-stone-400">
            {activeProviderMeta.label} · {activeModel}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleNewChat}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-orange-500 px-3 py-1.5 text-xs font-bold text-stone-950 transition hover:bg-orange-400"
          >
            <MessageSquarePlus className="h-4 w-4" />
            New chat
          </button>
          <button
            type="button"
            onClick={() => (showSettings ? setShowSettings(false) : openSettings())}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-stone-700 bg-stone-900 px-3 py-1.5 text-xs font-semibold text-stone-200 hover:bg-stone-800"
          >
            <Settings className="h-4 w-4" />
            Settings
          </button>
        </div>
      </header>

      <SafetyBanner compact />

      {settingsStatus && !showSettings && (
        <p className="text-xs text-sky-300">{settingsStatus}</p>
      )}

      {showSettings && (
        <section className="space-y-3 rounded-2xl border border-stone-800 bg-stone-900 p-4 text-xs">
          <p className="text-stone-400">
            Choose a provider, enter your key, pick a model, and tap Save Settings. Keys stay only in this browser.
          </p>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <label className="block">
              <span className="block font-medium text-stone-300">Provider</span>
              <select
                value={draft.provider}
                onChange={(e) => {
                  setModelNote('');
                  setDraft((prev) => ({ ...prev, provider: e.target.value as AiProviderId }));
                }}
                className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
              >
                {AI_PROVIDER_LIST.map((id) => (
                  <option key={id} value={id}>
                    {AI_PROVIDERS[id].label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block font-medium text-stone-300">API Key ({draftProviderMeta.label})</span>
              <input
                type="password"
                value={draftApiKey}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    apiKeys: { ...prev.apiKeys, [prev.provider]: e.target.value },
                  }))
                }
                placeholder={draftProviderMeta.keyPlaceholder}
                className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="flex items-end gap-2">
              <label className="flex-1">
                <span className="block font-medium text-stone-300">Model</span>
                {draft.provider === 'custom' ? (
                  <input
                    type="text"
                    value={draftModel}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        models: { ...prev.models, custom: e.target.value },
                      }))
                    }
                    placeholder="model-name"
                    className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
                  />
                ) : (
                  <select
                    value={draftModel}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        models: { ...prev.models, [prev.provider]: e.target.value },
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
                  >
                    {availableModels.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                )}
              </label>
              {draft.provider !== 'custom' && (
                <button
                  type="button"
                  onClick={handleRefreshModels}
                  disabled={refreshingModels}
                  className="inline-flex h-[44px] shrink-0 items-center gap-1 rounded-lg border border-stone-700 bg-stone-950 px-3 text-xs font-medium text-stone-200 hover:bg-stone-800 disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${refreshingModels ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              )}
            </div>

            {draft.provider === 'custom' && (
              <label className="block">
                <span className="block font-medium text-stone-300">Custom Endpoint</span>
                <input
                  type="url"
                  value={draft.customEndpoint}
                  onChange={(e) => setDraft((prev) => ({ ...prev, customEndpoint: e.target.value }))}
                  placeholder="https://api.example.com/v1/chat/completions"
                  className="mt-1 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-stone-100"
                />
              </label>
            )}
          </div>

          {modelNote && <p className="text-[11px] text-sky-300">{modelNote}</p>}

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={handleSaveSettings}
              className="min-h-[44px] rounded-xl bg-orange-500 px-5 py-2 text-xs font-bold text-stone-950 transition hover:bg-orange-400"
            >
              Save Settings
            </button>
            <button
              type="button"
              onClick={() => setShowSettings(false)}
              className="min-h-[44px] rounded-xl border border-stone-700 px-4 py-2 text-xs font-medium text-stone-200 hover:bg-stone-800"
            >
              Cancel
            </button>
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left column: Sessions & Feedback */}
        <div className="order-2 space-y-4 lg:order-1 lg:col-span-4">
          <section className="space-y-2 rounded-2xl border border-stone-800 bg-stone-900 p-4">
            <h2 className="font-heading text-sm font-bold uppercase tracking-wide text-stone-300">
              Chat Sessions
            </h2>
            {sessions.length === 0 ? (
              <p className="text-xs text-stone-500">
                No saved chats yet. Your first reply will create a session automatically.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {sessions.map((s) => {
                  const isActive = s.id === activeSessionId;
                  return (
                    <li key={s.id} className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSessionId(s.id);
                          setError('');
                        }}
                        className={`flex-1 truncate rounded-lg px-2.5 py-2 text-left text-xs font-medium transition ${
                          isActive
                            ? 'bg-orange-500/15 text-orange-300 ring-1 ring-orange-500/40'
                            : 'bg-stone-950 text-stone-300 hover:bg-stone-800'
                        }`}
                      >
                        {s.title}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSession(s.id)}
                        aria-label={`Delete ${s.title}`}
                        className="rounded-lg p-2 text-stone-500 hover:bg-stone-800 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {warnings.length > 0 && (
            <section className="space-y-2 rounded-2xl border border-stone-800 bg-stone-900 p-4">
              <h2 className="font-heading text-sm font-bold uppercase tracking-wide text-stone-300">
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
        </div>

        {/* Right column: Active Chat Thread */}
        <section className="order-1 flex flex-col justify-between space-y-3 rounded-2xl border border-stone-800 bg-stone-900 p-4 lg:order-2 lg:col-span-8">
          <div className="space-y-2.5">
            {messages.length === 0 && !pendingQuestion ? (
              <p className="text-xs text-stone-400">
                Start a conversation—e.g. &ldquo;Why did my bench press stall?&rdquo; or &ldquo;Suggest a quick veg high-protein dinner.&rdquo; Follow-up questions remember this session.
              </p>
            ) : (
              <>
                {messages.map((m, idx) => (
                  <div
                    key={`${m.createdAt}-${idx}`}
                    className={`rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                      m.role === 'user'
                        ? 'ml-8 bg-orange-500/20 text-orange-100'
                        : 'mr-4 bg-stone-950 text-stone-100'
                    }`}
                  >
                    {m.role === 'assistant' ? <AiMessageText text={m.text} /> : m.text}
                  </div>
                ))}

                {pendingQuestion && (
                  <>
                    <div className="ml-8 rounded-xl bg-orange-500/20 px-3.5 py-2.5 text-sm leading-relaxed text-orange-100">
                      {pendingQuestion}
                    </div>
                    <div className="mr-4 rounded-xl bg-stone-950 px-3.5 py-2.5 text-sm leading-relaxed text-stone-100">
                      {streamingText ? (
                        <AiMessageText text={streamingText} />
                      ) : (
                        <span className="text-xs text-stone-400">Thinking…</span>
                      )}
                    </div>
                  </>
                )}
              </>
            )}
          </div>

          <div className="space-y-2 pt-2">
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
                className="w-full resize-none rounded-xl border border-stone-700 bg-stone-950 px-3 py-2 text-sm text-stone-100"
              />
              <button
                type="submit"
                disabled={loading}
                className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-orange-500 py-2.5 text-sm font-bold text-stone-950 transition hover:bg-orange-400 disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                {loading ? 'Streaming...' : 'Send'}
              </button>
            </form>
          </div>
        </section>
      </div>
    </div>
  );
}
