import type {
  AiProviderId,
  BodyWeightEntry,
  ChatMessage,
  Exercise,
  FeedbackWarning,
  FoodEntry,
  Profile,
  WorkoutSet,
} from '../types';
import { addDaysISO } from './dates';
import { calculateDailyTotals } from './food';
import { getBestWorkingSet } from './workouts';

export interface AiConfig {
  provider?: AiProviderId;
  endpoint: string;
  model: string;
  apiKey: string;
}

export interface AiContextInput {
  profile: Profile | null;
  exercises: Exercise[];
  workoutSets: WorkoutSet[];
  foodEntries: FoodEntry[];
  bodyWeights: BodyWeightEntry[];
  warnings: FeedbackWarning[];
  today: string;
}

const MAX_HISTORY_MESSAGES = 12;
const REQUEST_TIMEOUT_MS = 30000;

async function readErrorDetail(res: Response): Promise<string> {
  try {
    const raw = await res.text();
    if (!raw) return '';
    try {
      const parsed = JSON.parse(raw) as { error?: { message?: string } | string; message?: string };
      if (typeof parsed.error === 'string') return parsed.error;
      if (parsed.error && typeof parsed.error.message === 'string') return parsed.error.message;
      if (typeof parsed.message === 'string') return parsed.message;
    } catch {
      return raw.slice(0, 200);
    }
  } catch {
    return '';
  }
  return '';
}

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Request timed out after 30s. Check your internet connection, provider, and model.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export const AI_SYSTEM_PROMPT =
  'You are a practical personal gym and nutrition assistant. Use the user profile and recent log summaries provided. Keep answers concise, clear, and actionable. Always treat your answers as suggestions, not medical advice. Recommend seeing a doctor for serious medical conditions, chest pain, fainting, or unusual breathlessness.';

export function buildAiContext(input: AiContextInput): string {
  const { profile, exercises, workoutSets, foodEntries, bodyWeights, warnings, today } = input;
  const exById = new Map(exercises.map((e) => [e.id, e.name]));
  const lines: string[] = [`Today: ${today}`];

  if (profile) {
    lines.push(
      `Profile: ${profile.age}yo ${profile.sex}, ${profile.heightCm}cm, ${profile.weightKg}kg, goal=${profile.goal}, experience=${profile.experience}, diet=${profile.diet}, allergies=${profile.allergies || 'none'}, medical=${profile.medicalIssues || 'none'}, injuries=${profile.injuries || 'none'}, ${profile.daysPerWeek} days/week, ${profile.timePerSession} min/session, targets=${profile.calorieTarget} kcal / ${profile.proteinTarget}g protein.`,
    );
  } else {
    lines.push('Profile: not filled out yet.');
  }

  if (warnings.length > 0) {
    lines.push('Active rule-based warnings:');
    for (const w of warnings) {
      lines.push(`- ${w.title}: ${w.detail}`);
    }
  }

  const twoWeeksAgo = addDaysISO(today, -13);
  const recentByEx = new Map<string, WorkoutSet[]>();
  for (const s of workoutSets) {
    if (s.isWarmup || s.date < twoWeeksAgo || s.date > today) continue;
    const list = recentByEx.get(s.exerciseId) ?? [];
    list.push(s);
    recentByEx.set(s.exerciseId, list);
  }
  if (recentByEx.size > 0) {
    const unit = profile?.unit ?? 'kg';
    lines.push('Recent best working sets (last 14 days):');
    for (const [exerciseId, sets] of recentByEx.entries()) {
      const best = getBestWorkingSet(sets);
      if (best) {
        lines.push(`- ${exById.get(exerciseId) ?? exerciseId}: ${best.weight}${unit} x ${best.reps} (${best.date})`);
      }
    }
  }

  const weekAgo = addDaysISO(today, -6);
  const recentFood = foodEntries.filter((f) => f.date >= weekAgo && f.date <= today);
  if (recentFood.length > 0) {
    const byDate = new Map<string, FoodEntry[]>();
    for (const f of recentFood) {
      const list = byDate.get(f.date) ?? [];
      list.push(f);
      byDate.set(f.date, list);
    }
    const dayTotals = Array.from(byDate.values()).map(calculateDailyTotals);
    const avgCal = Math.round(dayTotals.reduce((s, t) => s + t.calories, 0) / dayTotals.length);
    const avgPro = Math.round(dayTotals.reduce((s, t) => s + t.proteinGrams, 0) / dayTotals.length);
    lines.push(`Food avg (last ${dayTotals.length} logged days): ${avgCal} kcal, ${avgPro}g protein.`);
  }

  if (bodyWeights.length > 0) {
    const sorted = bodyWeights.slice().sort((a, b) => a.date.localeCompare(b.date));
    const latest = sorted[sorted.length - 1];
    lines.push(`Latest body weight: ${latest.weight} ${profile?.unit ?? 'kg'} (${latest.date}).`);
  }

  return lines.join('\n');
}

export async function askAi(
  config: AiConfig,
  context: string,
  question: string,
  fetchImpl: typeof fetch = fetch,
  history: ChatMessage[] = [],
): Promise<string> {
  if (!config.apiKey.trim()) {
    throw new Error('Add your API key in Settings above to ask questions.');
  }

  const recentHistory = history.slice(-MAX_HISTORY_MESSAGES);
  const userContent = `My data:\n${context}\n\nQuestion: ${question}`;

  // Google Gemini native REST API (most reliable directly from browsers / Safari)
  if (config.provider === 'gemini') {
    const model = (config.model.trim() || 'gemini-2.5-flash').replace(/^models\//, '');
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model,
    )}:generateContent?key=${encodeURIComponent(config.apiKey.trim())}`;

    const contents = [
      ...recentHistory.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.text }],
      })),
      { role: 'user', parts: [{ text: userContent }] },
    ];

    const res = await fetchWithTimeout(fetchImpl, url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: AI_SYSTEM_PROMPT }] },
        contents,
      }),
    });

    if (!res.ok) {
      const detail = await readErrorDetail(res);
      throw new Error(
        detail
          ? `Gemini error (${res.status}): ${detail}`
          : `Gemini request failed (${res.status}). Check your model and API key.`,
      );
    }

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const reply = data.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? '')
      .join('')
      .trim();
    if (!reply) {
      throw new Error('The AI response was empty. Please try again.');
    }
    return reply;
  }

  if (config.provider === 'claude') {
    const endpoint = config.endpoint.trim() || 'https://api.anthropic.com/v1/messages';
    const model = config.model.trim() || 'claude-3-5-haiku-latest';
    const messages = [
      ...recentHistory.map((m) => ({ role: m.role, content: m.text })),
      { role: 'user' as const, content: userContent },
    ];

    const res = await fetchWithTimeout(fetchImpl, endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': config.apiKey.trim(),
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model,
        max_tokens: 1024,
        system: AI_SYSTEM_PROMPT,
        messages,
      }),
    });

    if (!res.ok) {
      const detail = await readErrorDetail(res);
      throw new Error(
        detail
          ? `AI error (${res.status}): ${detail}`
          : `AI request failed (${res.status}). Check your endpoint, model, and API key.`,
      );
    }

    const data = (await res.json()) as {
      content?: Array<{ type?: string; text?: string }>;
    };
    const reply = data.content?.find((c) => c.type === 'text' || typeof c.text === 'string')?.text?.trim();
    if (!reply) {
      throw new Error('The AI response was empty. Please try again.');
    }
    return reply;
  }

  const endpoint = config.endpoint.trim() || 'https://api.openai.com/v1/chat/completions';
  const model = config.model.trim() || 'gpt-4o-mini';
  const messages = [
    { role: 'system', content: AI_SYSTEM_PROMPT },
    ...recentHistory.map((m) => ({ role: m.role, content: m.text })),
    { role: 'user', content: userContent },
  ];

  const res = await fetchWithTimeout(fetchImpl, endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey.trim()}`,
    },
    body: JSON.stringify({
      model,
      messages,
    }),
  });

  if (!res.ok) {
    const detail = await readErrorDetail(res);
    throw new Error(
      detail
        ? `AI error (${res.status}): ${detail}`
        : `AI request failed (${res.status}). Check your endpoint, model, and API key.`,
    );
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const reply = data.choices?.[0]?.message?.content?.trim();
  if (!reply) {
    throw new Error('The AI response was empty. Please try again.');
  }
  return reply;
}
