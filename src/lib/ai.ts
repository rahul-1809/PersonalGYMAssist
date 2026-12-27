import type {
  AiProviderId,
  BodyWeightEntry,
  ChatMessage,
  Exercise,
  FeedbackWarning,
  FoodEntry,
  Profile,
  SavedMeal,
  StepEntry,
  StreakStats,
  WorkoutSet,
} from '../types';
import { addDaysISO } from './dates';
import { computeWeightRollingAverage } from './feedback';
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
  savedMeals?: SavedMeal[];
  bodyWeights: BodyWeightEntry[];
  stepLogs?: StepEntry[];
  streaks?: StreakStats;
  warnings: FeedbackWarning[];
  today: string;
}

const MAX_HISTORY_MESSAGES = 12;
const REQUEST_TIMEOUT_MS = 30000;

export const AI_SYSTEM_PROMPT = [
  'You are a practical, encouraging personal gym and nutrition coach inside a single-user fitness tracker.',
  'Always ground your advice in the user data provided (profile, goals, equipment, injuries, diet, allergies, routine, last 14 days of workouts/food, weight trend, streaks, and warnings).',
  'Response style:',
  '- Keep answers simple, direct, and easy to scan on a phone.',
  '- Use short bullet points for steps, exercises, meal ideas, or comparisons.',
  '- Use **bold** sparingly for key numbers or action items. Avoid long walls of text or unnecessary disclaimers.',
  '- Cite the user\'s actual numbers when relevant (e.g., last best set, daily protein gap, remaining calories).',
  '- Respect diet, allergies, equipment, and injuries strictly when suggesting food or exercises.',
  'Safety rules:',
  '- Treat all answers as suggestions, not medical advice.',
  '- Recommend doctor\'s clearance before training with a serious medical condition.',
  '- Advise stopping and seeking medical help for chest pain, fainting, or unusual breathlessness.',
].join('\n');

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

export function buildAiContext(input: AiContextInput): string {
  const {
    profile,
    exercises,
    workoutSets,
    foodEntries,
    savedMeals = [],
    bodyWeights,
    stepLogs = [],
    streaks,
    warnings,
    today,
  } = input;
  const exById = new Map(exercises.map((e) => [e.id, e.name]));
  const unit = profile?.unit ?? 'kg';
  const lines: string[] = [`Today: ${today}`];

  if (profile) {
    const equip = profile.availableEquipment.length > 0 ? profile.availableEquipment.join(', ') : 'none listed';
    lines.push(
      `Profile: ${profile.name || 'User'}, ${profile.age}yo ${profile.sex}, ${profile.heightCm}cm, ${profile.weightKg}kg, goal=${profile.goal}, experience=${profile.experience}, diet=${profile.diet}, allergies=${profile.allergies || 'none'}, medical=${profile.medicalIssues || 'none'}, injuries=${profile.injuries || 'none'}, ${profile.daysPerWeek} days/week, ${profile.timePerSession} min/session, equipment=${equip}, targets=${profile.calorieTarget} kcal / ${profile.proteinTarget}g protein.`,
    );

    if (profile.routine.length > 0) {
      lines.push('Current routine:');
      for (const day of profile.routine) {
        const items = day.items
          .map((it) => `${exById.get(it.exerciseId) ?? it.exerciseId} ${it.sets}x${it.reps}`)
          .join(', ');
        lines.push(`- ${day.name}: ${items}`);
      }
    }
  } else {
    lines.push('Profile: not filled out yet.');
  }

  if (streaks) {
    lines.push(
      `Streaks: workout ${streaks.workoutWeekStreak}w streak (best ${streaks.bestWorkoutWeekStreak}w, ${streaks.workoutsThisWeek} done this week), food log ${streaks.foodDayStreak}d streak (best ${streaks.bestFoodDayStreak}d).`,
    );
  }

  if (warnings.length > 0) {
    lines.push('Active rule-based warnings:');
    for (const w of warnings) {
      lines.push(`- ${w.title}: ${w.detail}`);
    }
  }

  // Last 14 days workout best working sets + recent sessions
  const twoWeeksAgo = addDaysISO(today, -13);
  const recentWorkoutSets = workoutSets.filter((s) => s.date >= twoWeeksAgo && s.date <= today);
  const recentByEx = new Map<string, WorkoutSet[]>();
  for (const s of recentWorkoutSets) {
    if (s.isWarmup) continue;
    const list = recentByEx.get(s.exerciseId) ?? [];
    list.push(s);
    recentByEx.set(s.exerciseId, list);
  }
  if (recentByEx.size > 0) {
    lines.push('Recent best working sets (last 14 days):');
    for (const [exerciseId, sets] of recentByEx.entries()) {
      const best = getBestWorkingSet(sets);
      if (best) {
        const note = best.notes ? ` | note: ${best.notes}` : '';
        lines.push(`- ${exById.get(exerciseId) ?? exerciseId}: ${best.weight}${unit} x ${best.reps} (${best.date})${note}`);
      }
    }
  }

  // Last 14 days food totals per day + average
  const recentFood = foodEntries.filter((f) => f.date >= twoWeeksAgo && f.date <= today);
  if (recentFood.length > 0) {
    const byDate = new Map<string, FoodEntry[]>();
    for (const f of recentFood) {
      const list = byDate.get(f.date) ?? [];
      list.push(f);
      byDate.set(f.date, list);
    }
    const sortedDates = Array.from(byDate.keys()).sort();
    const dayTotals = sortedDates.map((d) => ({ date: d, ...calculateDailyTotals(byDate.get(d) ?? []) }));
    const avgCal = Math.round(dayTotals.reduce((s, t) => s + t.calories, 0) / dayTotals.length);
    const avgPro = Math.round(dayTotals.reduce((s, t) => s + t.proteinGrams, 0) / dayTotals.length);
    lines.push(`Food avg (last 14d, ${dayTotals.length} logged days): ${avgCal} kcal, ${avgPro}g protein.`);
    lines.push('Daily food totals (last 14d):');
    for (const t of dayTotals) {
      lines.push(`- ${t.date}: ${t.calories} kcal, ${t.proteinGrams}g protein`);
    }
  }

  if (savedMeals.length > 0) {
    lines.push(
      `Saved meals: ${savedMeals.map((m) => `${m.name} (${m.calories} kcal, ${m.proteinGrams}g P)`).join('; ')}.`,
    );
  }

  if (bodyWeights.length > 0) {
    const trend = computeWeightRollingAverage(bodyWeights, 7);
    const latest = trend[trend.length - 1];
    lines.push(`Latest body weight: ${latest.weight} ${unit} (${latest.date}, 7d avg: ${latest.avg} ${unit}).`);
  }

  const recentSteps = stepLogs
    .filter((s) => s.date >= twoWeeksAgo && s.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (recentSteps.length > 0) {
    const avgSteps = Math.round(recentSteps.reduce((sum, s) => sum + s.steps, 0) / recentSteps.length);
    const target = profile?.stepTarget ?? 8000;
    lines.push(`Steps avg (last 14d, ${recentSteps.length} logged days): ${avgSteps.toLocaleString()} / ${target.toLocaleString()} goal.`);
    lines.push('Daily steps (last 14d):');
    for (const s of recentSteps) {
      lines.push(`- ${s.date}: ${s.steps.toLocaleString()} steps`);
    }
  }

  return lines.join('\n');
}

function parseJsonReply(provider: AiProviderId | undefined, data: unknown): string {
  if (provider === 'gemini') {
    const d = data as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    return (
      d.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? '')
        .join('')
        .trim() ?? ''
    );
  }
  if (provider === 'claude') {
    const d = data as { content?: Array<{ type?: string; text?: string }> };
    return d.content?.find((c) => c.type === 'text' || typeof c.text === 'string')?.text?.trim() ?? '';
  }
  const d = data as { choices?: Array<{ message?: { content?: string } }> };
  return d.choices?.[0]?.message?.content?.trim() ?? '';
}

function extractSseChunkText(provider: AiProviderId | undefined, payload: string): string {
  if (!payload || payload === '[DONE]') return '';
  try {
    const parsed = JSON.parse(payload) as Record<string, unknown>;
    if (provider === 'gemini') {
      const candidates = parsed.candidates as Array<{ content?: { parts?: Array<{ text?: string }> } }> | undefined;
      return candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
    }
    if (provider === 'claude') {
      if (parsed.type === 'content_block_delta') {
        const delta = parsed.delta as { text?: string } | undefined;
        return delta?.text ?? '';
      }
      return '';
    }
    const choices = parsed.choices as Array<{ delta?: { content?: string }; message?: { content?: string } }> | undefined;
    return choices?.[0]?.delta?.content ?? choices?.[0]?.message?.content ?? '';
  } catch {
    return '';
  }
}

function buildRequest(
  config: AiConfig,
  context: string,
  question: string,
  history: ChatMessage[],
  stream: boolean,
): { url: string; init: RequestInit } {
  const recentHistory = history.slice(-MAX_HISTORY_MESSAGES);
  const userContent = `My data:\n${context}\n\nQuestion: ${question}`;

  if (config.provider === 'gemini') {
    const model = (config.model.trim() || 'gemini-2.5-flash').replace(/^models\//, '');
    const action = stream ? 'streamGenerateContent?alt=sse&key=' : 'generateContent?key=';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model,
    )}:${action}${encodeURIComponent(config.apiKey.trim())}`;
    const contents = [
      ...recentHistory.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.text }],
      })),
      { role: 'user', parts: [{ text: userContent }] },
    ];
    return {
      url,
      init: {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: AI_SYSTEM_PROMPT }] },
          contents,
        }),
      },
    };
  }

  if (config.provider === 'claude') {
    const endpoint = config.endpoint.trim() || 'https://api.anthropic.com/v1/messages';
    const model = config.model.trim() || 'claude-3-5-haiku-latest';
    const messages = [
      ...recentHistory.map((m) => ({ role: m.role, content: m.text })),
      { role: 'user' as const, content: userContent },
    ];
    return {
      url: endpoint,
      init: {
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
          ...(stream ? { stream: true } : {}),
        }),
      },
    };
  }

  const endpoint = config.endpoint.trim() || 'https://api.openai.com/v1/chat/completions';
  const model = config.model.trim() || 'gpt-4o-mini';
  const messages = [
    { role: 'system', content: AI_SYSTEM_PROMPT },
    ...recentHistory.map((m) => ({ role: m.role, content: m.text })),
    { role: 'user', content: userContent },
  ];
  return {
    url: endpoint,
    init: {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model,
        messages,
        ...(stream ? { stream: true } : {}),
      }),
    },
  };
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

  const { url, init } = buildRequest(config, context, question, history, false);
  const res = await fetchWithTimeout(fetchImpl, url, init);

  if (!res.ok) {
    const detail = await readErrorDetail(res);
    const label = config.provider === 'gemini' ? 'Gemini' : 'AI';
    throw new Error(
      detail
        ? `${label} error (${res.status}): ${detail}`
        : `${label} request failed (${res.status}). Check your endpoint, model, and API key.`,
    );
  }

  const reply = parseJsonReply(config.provider, await res.json());
  if (!reply) {
    throw new Error('The AI response was empty. Please try again.');
  }
  return reply;
}

export async function askAiStream(
  config: AiConfig,
  context: string,
  question: string,
  onChunk: (chunk: string) => void,
  fetchImpl: typeof fetch = fetch,
  history: ChatMessage[] = [],
): Promise<string> {
  if (!config.apiKey.trim()) {
    throw new Error('Add your API key in Settings above to ask questions.');
  }

  const { url, init } = buildRequest(config, context, question, history, true);
  const res = await fetchWithTimeout(fetchImpl, url, init);

  if (!res.ok) {
    const detail = await readErrorDetail(res);
    const label = config.provider === 'gemini' ? 'Gemini' : 'AI';
    throw new Error(
      detail
        ? `${label} error (${res.status}): ${detail}`
        : `${label} request failed (${res.status}). Check your endpoint, model, and API key.`,
    );
  }

  const contentType = res.headers?.get?.('content-type') ?? '';
  if (!res.body || !contentType.includes('text/event-stream')) {
    const reply = parseJsonReply(config.provider, await res.json());
    if (!reply) {
      throw new Error('The AI response was empty. Please try again.');
    }
    onChunk(reply);
    return reply;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      const delta = extractSseChunkText(config.provider, payload);
      if (delta) {
        fullText += delta;
        onChunk(delta);
      }
    }
  }

  if (buffer.startsWith('data:')) {
    const delta = extractSseChunkText(config.provider, buffer.slice(5).trim());
    if (delta) {
      fullText += delta;
      onChunk(delta);
    }
  }

  const finalReply = fullText.trim();
  if (!finalReply) {
    throw new Error('The AI response was empty. Please try again.');
  }
  return fullText;
}
