import { askAi, type AiConfig } from './ai';
import { AI_PROVIDERS } from './aiProviders';
import type { AiProviderId } from '../types';

export interface NutritionEstimate {
  calories: number;
  proteinGrams: number;
  note: string;
}

interface FoodReference {
  keywords: string[];
  perUnitCalories: number;
  perUnitProtein: number;
  unitLabel: string;
  gramsPerUnit: number;
}

// Common Indian & gym foods (approximate average cooked/ready-to-eat values)
const COMMON_FOODS: FoodReference[] = [
  { keywords: ['black channa', 'black chana', 'kala chana', 'channa', 'chana'], perUnitCalories: 130, perUnitProtein: 7.5, unitLabel: 'fistful / ~35g dry eq.', gramsPerUnit: 35 },
  { keywords: ['chickpea', 'chole', 'kabuli chana'], perUnitCalories: 160, perUnitProtein: 8.5, unitLabel: '1/2 cup cooked', gramsPerUnit: 80 },
  { keywords: ['boiled egg', 'egg white', 'eggs', 'egg'], perUnitCalories: 72, perUnitProtein: 6.3, unitLabel: '1 egg', gramsPerUnit: 50 },
  { keywords: ['chicken breast', 'chicken'], perUnitCalories: 165, perUnitProtein: 31, unitLabel: '100g cooked', gramsPerUnit: 100 },
  { keywords: ['paneer'], perUnitCalories: 265, perUnitProtein: 18, unitLabel: '100g', gramsPerUnit: 100 },
  { keywords: ['tofu'], perUnitCalories: 145, perUnitProtein: 15, unitLabel: '100g', gramsPerUnit: 100 },
  { keywords: ['soya chunk', 'soy chunk', 'soya'], perUnitCalories: 170, perUnitProtein: 26, unitLabel: '50g dry', gramsPerUnit: 50 },
  { keywords: ['whey', 'protein shake', 'protein powder'], perUnitCalories: 120, perUnitProtein: 24, unitLabel: '1 scoop', gramsPerUnit: 30 },
  { keywords: ['dal', 'lentil', 'sambar'], perUnitCalories: 150, perUnitProtein: 9, unitLabel: '1 bowl', gramsPerUnit: 150 },
  { keywords: ['rajma'], perUnitCalories: 180, perUnitProtein: 10, unitLabel: '1 bowl cooked', gramsPerUnit: 150 },
  { keywords: ['rice'], perUnitCalories: 205, perUnitProtein: 4.3, unitLabel: '1 bowl cooked', gramsPerUnit: 155 },
  { keywords: ['roti', 'chapati', 'phulka'], perUnitCalories: 105, perUnitProtein: 3, unitLabel: '1 roti', gramsPerUnit: 35 },
  { keywords: ['oats', 'oatmeal'], perUnitCalories: 150, perUnitProtein: 5, unitLabel: '40g dry', gramsPerUnit: 40 },
  { keywords: ['banana'], perUnitCalories: 105, perUnitProtein: 1.3, unitLabel: '1 medium', gramsPerUnit: 118 },
  { keywords: ['milk'], perUnitCalories: 150, perUnitProtein: 8, unitLabel: '1 cup / 240ml', gramsPerUnit: 240 },
  { keywords: ['greek yogurt', 'hung curd'], perUnitCalories: 100, perUnitProtein: 10, unitLabel: '100g', gramsPerUnit: 100 },
  { keywords: ['curd', 'dahi', 'yogurt'], perUnitCalories: 98, perUnitProtein: 5, unitLabel: '150g bowl', gramsPerUnit: 150 },
  { keywords: ['peanut butter'], perUnitCalories: 95, perUnitProtein: 4, unitLabel: '1 tbsp', gramsPerUnit: 16 },
  { keywords: ['peanut', 'groundnut'], perUnitCalories: 165, perUnitProtein: 7.5, unitLabel: '1 fistful / 30g', gramsPerUnit: 30 },
  { keywords: ['almond', 'badam'], perUnitCalories: 170, perUnitProtein: 6, unitLabel: '1 fistful / 28g', gramsPerUnit: 28 },
  { keywords: ['sprout'], perUnitCalories: 90, perUnitProtein: 7, unitLabel: '1 cup', gramsPerUnit: 100 },
  { keywords: ['idli'], perUnitCalories: 60, perUnitProtein: 2, unitLabel: '1 idli', gramsPerUnit: 40 },
  { keywords: ['dosa'], perUnitCalories: 165, perUnitProtein: 4, unitLabel: '1 plain dosa', gramsPerUnit: 80 },
  { keywords: ['poha'], perUnitCalories: 250, perUnitProtein: 5, unitLabel: '1 plate', gramsPerUnit: 150 },
  { keywords: ['bread'], perUnitCalories: 75, perUnitProtein: 2.5, unitLabel: '1 slice', gramsPerUnit: 28 },
  { keywords: ['fish', 'salmon', 'tuna'], perUnitCalories: 180, perUnitProtein: 25, unitLabel: '100g cooked', gramsPerUnit: 100 },
];

const WORD_NUMBERS: Record<string, number> = {
  half: 0.5,
  one: 1,
  a: 1,
  an: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
};

function parseMultiplier(quantity: string, foodRef: FoodReference): number {
  const q = quantity.trim().toLowerCase();
  if (!q) return 1;

  const gramMatch = /(\d+(?:\.\d+)?)\s*(g|gm|gms|gram|grams|ml)\b/.exec(q);
  if (gramMatch) {
    const grams = Number(gramMatch[1]);
    if (Number.isFinite(grams) && grams > 0 && foodRef.gramsPerUnit > 0) {
      return grams / foodRef.gramsPerUnit;
    }
  }

  const numMatch = /(\d+(?:\.\d+)?)/.exec(q);
  if (numMatch) {
    const num = Number(numMatch[1]);
    if (Number.isFinite(num) && num > 0) return num;
  }

  for (const [word, val] of Object.entries(WORD_NUMBERS)) {
    if (new RegExp(`\\b${word}\\b`).test(q)) return val;
  }

  return 1;
}

export function estimateFoodLocally(food: string, quantity: string): NutritionEstimate | null {
  const f = food.trim().toLowerCase();
  const q = quantity.trim().toLowerCase();
  if (!f) return null;

  const combined = `${f} ${q}`;
  const match = COMMON_FOODS.find((entry) => entry.keywords.some((k) => combined.includes(k)));
  if (!match) return null;

  const mult = parseMultiplier(quantity || food, match);
  return {
    calories: Math.round(match.perUnitCalories * mult),
    proteinGrams: Math.round(match.perUnitProtein * mult * 10) / 10,
    note: `Quick local estimate (base: ${match.perUnitCalories} kcal / ${match.perUnitProtein}g P per ${match.unitLabel}). Adjust if needed.`,
  };
}

export function loadSavedAiConfig(): AiConfig | null {
  try {
    const raw = localStorage.getItem('my_gym_app_ai_settings_v2');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      provider?: AiProviderId;
      apiKeys?: Record<string, string>;
      models?: Record<string, string>;
      customEndpoint?: string;
    };
    const provider: AiProviderId =
      parsed.provider && parsed.provider in AI_PROVIDERS ? parsed.provider : 'gemini';
    const apiKey = parsed.apiKeys?.[provider]?.trim() ?? '';
    if (!apiKey) return null;
    const meta = AI_PROVIDERS[provider];
    return {
      provider,
      endpoint: provider === 'custom' ? parsed.customEndpoint ?? '' : meta.chatEndpoint,
      model: parsed.models?.[provider] || meta.defaultModel,
      apiKey,
    };
  } catch {
    return null;
  }
}

export async function estimateFoodWithAi(
  config: AiConfig,
  food: string,
  quantity: string,
  fetchImpl: typeof fetch = fetch,
): Promise<NutritionEstimate> {
  const prompt = `Estimate calories and protein (grams) for: "${food.trim()}", quantity: "${quantity.trim() || '1 serving'}". Respond ONLY with valid JSON like {"calories": 135, "proteinGrams": 7.5, "note": "short portion assumption"}.`;
  const reply = await askAi(config, 'Nutrition estimation request.', prompt, fetchImpl);

  const jsonMatch = /\{[\s\S]*\}/.exec(reply);
  if (!jsonMatch) {
    throw new Error('Could not parse nutrition estimate from AI.');
  }
  const parsed = JSON.parse(jsonMatch[0]) as {
    calories?: number;
    proteinGrams?: number;
    note?: string;
  };
  if (typeof parsed.calories !== 'number' || typeof parsed.proteinGrams !== 'number') {
    throw new Error('AI estimate did not include calories and protein numbers.');
  }

  return {
    calories: Math.max(0, Math.round(parsed.calories)),
    proteinGrams: Math.max(0, Math.round(parsed.proteinGrams * 10) / 10),
    note: typeof parsed.note === 'string' && parsed.note.trim()
      ? `${parsed.note.trim()} (AI estimate)`
      : 'AI estimate — double-check before saving.',
  };
}
