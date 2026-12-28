import type { SavedMeal } from '../types';

export type FoodSource = 'Saved' | 'Local' | 'USDA' | 'OFF';

export interface FoodDbItem {
  id: string;
  name: string;
  source: FoodSource;
  caloriesPer100g: number;
  proteinPer100g: number;
  servingLabel: string;
  servingGrams: number;
  exactCalories?: number;
  exactProtein?: number;
}

interface LocalFoodEntry {
  id: string;
  name: string;
  keywords: string[];
  caloriesPer100g: number;
  proteinPer100g: number;
  servingLabel: string;
  servingGrams: number;
}

// Deterministic per-100g reference values for common Indian & gym staples
const LOCAL_FOOD_DB: LocalFoodEntry[] = [
  { id: 'loc-black-chana-dry', name: 'Black chana (raw/dry)', keywords: ['black chana', 'black channa', 'kala chana', 'chana'], caloriesPer100g: 364, proteinPer100g: 19, servingLabel: '1 fistful (~35g dry)', servingGrams: 35 },
  { id: 'loc-black-chana-boiled', name: 'Black chana (boiled)', keywords: ['boiled chana', 'black chana boiled', 'kala chana boiled'], caloriesPer100g: 164, proteinPer100g: 8.9, servingLabel: '1 cup cooked (~160g)', servingGrams: 160 },
  { id: 'loc-idli', name: 'Idli (plain, steamed)', keywords: ['idli', 'idly', 'idlies'], caloriesPer100g: 145, proteinPer100g: 4.5, servingLabel: '1 idli (~40g)', servingGrams: 40 },
  { id: 'loc-sambar', name: 'Sambar (vegetable dal)', keywords: ['sambar', 'sambhar'], caloriesPer100g: 55, proteinPer100g: 2.5, servingLabel: '1 bowl (~150g)', servingGrams: 150 },
  { id: 'loc-dosa', name: 'Dosa (plain)', keywords: ['dosa', 'dosai'], caloriesPer100g: 168, proteinPer100g: 4, servingLabel: '1 plain dosa (~80g)', servingGrams: 80 },
  { id: 'loc-poha', name: 'Poha (cooked)', keywords: ['poha', 'aval'], caloriesPer100g: 130, proteinPer100g: 2.6, servingLabel: '1 plate (~150g)', servingGrams: 150 },
  { id: 'loc-roti', name: 'Roti / Chapati (whole wheat)', keywords: ['roti', 'chapati', 'phulka'], caloriesPer100g: 297, proteinPer100g: 8.5, servingLabel: '1 roti (~35g)', servingGrams: 35 },
  { id: 'loc-white-rice', name: 'White rice (cooked)', keywords: ['rice', 'white rice', 'steamed rice'], caloriesPer100g: 130, proteinPer100g: 2.7, servingLabel: '1 bowl (~155g)', servingGrams: 155 },
  { id: 'loc-dal', name: 'Dal (cooked toor/moong)', keywords: ['dal', 'lentil', 'moong dal', 'toor dal'], caloriesPer100g: 105, proteinPer100g: 6.2, servingLabel: '1 bowl (~150g)', servingGrams: 150 },
  { id: 'loc-rajma', name: 'Rajma (cooked)', keywords: ['rajma', 'kidney beans'], caloriesPer100g: 127, proteinPer100g: 8.7, servingLabel: '1 bowl (~150g)', servingGrams: 150 },
  { id: 'loc-chole', name: 'Chole / Chickpeas (cooked)', keywords: ['chole', 'chickpea', 'kabuli chana'], caloriesPer100g: 164, proteinPer100g: 8.9, servingLabel: '1 bowl (~150g)', servingGrams: 150 },
  { id: 'loc-paneer', name: 'Paneer (full fat)', keywords: ['paneer', 'cottage cheese'], caloriesPer100g: 265, proteinPer100g: 18, servingLabel: '100g', servingGrams: 100 },
  { id: 'loc-tofu', name: 'Tofu (firm)', keywords: ['tofu'], caloriesPer100g: 144, proteinPer100g: 15.8, servingLabel: '100g', servingGrams: 100 },
  { id: 'loc-soya-chunks', name: 'Soya chunks (dry)', keywords: ['soya', 'soy chunk', 'soya chunk', 'meal maker'], caloriesPer100g: 345, proteinPer100g: 52, servingLabel: '50g dry', servingGrams: 50 },
  { id: 'loc-boiled-egg', name: 'Boiled egg (whole)', keywords: ['egg', 'eggs', 'boiled egg'], caloriesPer100g: 155, proteinPer100g: 12.6, servingLabel: '1 egg (~50g)', servingGrams: 50 },
  { id: 'loc-egg-white', name: 'Egg white (cooked)', keywords: ['egg white'], caloriesPer100g: 52, proteinPer100g: 10.9, servingLabel: '1 egg white (~33g)', servingGrams: 33 },
  { id: 'loc-chicken-breast', name: 'Chicken breast (cooked)', keywords: ['chicken', 'chicken breast'], caloriesPer100g: 165, proteinPer100g: 31, servingLabel: '100g cooked', servingGrams: 100 },
  { id: 'loc-whey', name: 'Whey protein powder', keywords: ['whey', 'protein powder', 'protein shake'], caloriesPer100g: 400, proteinPer100g: 80, servingLabel: '1 scoop (~30g)', servingGrams: 30 },
  { id: 'loc-oats', name: 'Rolled oats (dry)', keywords: ['oats', 'oatmeal'], caloriesPer100g: 389, proteinPer100g: 16.9, servingLabel: '40g dry', servingGrams: 40 },
  { id: 'loc-milk', name: 'Milk (toned / 3% fat)', keywords: ['milk', 'toned milk'], caloriesPer100g: 60, proteinPer100g: 3.2, servingLabel: '1 cup (~240ml)', servingGrams: 240 },
  { id: 'loc-curd', name: 'Curd / Dahi (plain)', keywords: ['curd', 'dahi', 'yogurt'], caloriesPer100g: 65, proteinPer100g: 3.5, servingLabel: '1 bowl (~150g)', servingGrams: 150 },
  { id: 'loc-greek-yogurt', name: 'Greek yogurt / Hung curd', keywords: ['greek yogurt', 'hung curd'], caloriesPer100g: 97, proteinPer100g: 10, servingLabel: '100g', servingGrams: 100 },
  { id: 'loc-peanut-butter', name: 'Peanut butter (unsweetened)', keywords: ['peanut butter'], caloriesPer100g: 588, proteinPer100g: 25, servingLabel: '1 tbsp (~16g)', servingGrams: 16 },
  { id: 'loc-peanuts', name: 'Peanuts / Groundnuts (roasted)', keywords: ['peanut', 'peanuts', 'groundnut'], caloriesPer100g: 567, proteinPer100g: 25.8, servingLabel: '1 fistful (~30g)', servingGrams: 30 },
  { id: 'loc-almonds', name: 'Almonds / Badam', keywords: ['almond', 'almonds', 'badam'], caloriesPer100g: 579, proteinPer100g: 21.2, servingLabel: '1 fistful (~28g)', servingGrams: 28 },
  { id: 'loc-banana', name: 'Banana (raw)', keywords: ['banana'], caloriesPer100g: 89, proteinPer100g: 1.1, servingLabel: '1 medium (~118g)', servingGrams: 118 },
  { id: 'loc-sprouts', name: 'Moong sprouts', keywords: ['sprout', 'sprouts', 'moong sprouts'], caloriesPer100g: 90, proteinPer100g: 7, servingLabel: '1 cup (~100g)', servingGrams: 100 },
  { id: 'loc-bread', name: 'Bread (whole wheat)', keywords: ['bread', 'brown bread'], caloriesPer100g: 265, proteinPer100g: 9, servingLabel: '1 slice (~28g)', servingGrams: 28 },
];

export function scaleFoodMacros(
  item: FoodDbItem,
  grams: number,
): { calories: number; proteinGrams: number } {
  const safeGrams = Math.max(0, Number.isFinite(grams) ? grams : 100);
  const factor = safeGrams / 100;
  return {
    calories: Math.round(item.caloriesPer100g * factor),
    proteinGrams: Math.round(item.proteinPer100g * factor * 10) / 10,
  };
}

export function searchLocalAndSavedFoods(
  query: string,
  savedMeals: SavedMeal[] = [],
): FoodDbItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const savedMatches: FoodDbItem[] = savedMeals
    .filter((m) => m.name.toLowerCase().includes(q))
    .map((m) => ({
      id: `saved-${m.id ?? m.name}`,
      name: m.name,
      source: 'Saved',
      caloriesPer100g: m.calories,
      proteinPer100g: m.proteinGrams,
      servingLabel: m.quantity || '1 serving',
      servingGrams: 100,
      exactCalories: m.calories,
      exactProtein: m.proteinGrams,
    }));

  const localMatches: FoodDbItem[] = LOCAL_FOOD_DB.filter(
    (entry) =>
      entry.name.toLowerCase().includes(q) ||
      entry.keywords.some((kw) => kw.includes(q) || q.includes(kw)),
  ).map((entry) => ({
    id: entry.id,
    name: entry.name,
    source: 'Local',
    caloriesPer100g: entry.caloriesPer100g,
    proteinPer100g: entry.proteinPer100g,
    servingLabel: entry.servingLabel,
    servingGrams: entry.servingGrams,
  }));

  return [...savedMatches, ...localMatches];
}

async function fetchJsonWithTimeout(
  url: string,
  fetchImpl: typeof fetch,
  timeoutMs = 8000,
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, { signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function searchRemoteFoodDatabases(
  query: string,
  fetchImpl: typeof fetch = fetch,
): Promise<FoodDbItem[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const encoded = encodeURIComponent(trimmed);

  const usdaUrl = `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=DEMO_KEY&query=${encoded}&pageSize=6&dataType=Foundation,SR%20Legacy,Survey%20(FNDDS)`;
  const offUrl = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encoded}&search_simple=1&action=process&json=1&page_size=6&fields=code,product_name,brands,nutriments`;

  const [usdaRaw, offRaw] = await Promise.all([
    fetchJsonWithTimeout(usdaUrl, fetchImpl),
    fetchJsonWithTimeout(offUrl, fetchImpl),
  ]);

  const results: FoodDbItem[] = [];

  // Parse USDA FoodData Central
  const usdaData = usdaRaw as {
    foods?: Array<{
      fdcId?: number;
      description?: string;
      foodNutrients?: Array<{ nutrientName?: string; unitName?: string; value?: number }>;
    }>;
  } | null;

  if (Array.isArray(usdaData?.foods)) {
    for (const food of usdaData.foods) {
      const name = food.description?.trim();
      if (!name) continue;
      const nutrients = food.foodNutrients ?? [];
      const energy = nutrients.find(
        (n) =>
          n.nutrientName?.toLowerCase() === 'energy' &&
          (n.unitName?.toUpperCase() === 'KCAL' || !n.unitName),
      );
      const protein = nutrients.find((n) => n.nutrientName?.toLowerCase() === 'protein');
      const calVal = Number(energy?.value ?? 0);
      const proVal = Number(protein?.value ?? 0);
      if (calVal <= 0 && proVal <= 0) continue;

      results.push({
        id: `usda-${food.fdcId ?? name}`,
        name,
        source: 'USDA',
        caloriesPer100g: Math.round(calVal),
        proteinPer100g: Math.round(proVal * 10) / 10,
        servingLabel: '100g',
        servingGrams: 100,
      });
    }
  }

  // Parse Open Food Facts
  const offData = offRaw as {
    products?: Array<{
      code?: string;
      product_name?: string;
      brands?: string;
      nutriments?: {
        'energy-kcal_100g'?: number;
        proteins_100g?: number;
      };
    }>;
  } | null;

  if (Array.isArray(offData?.products)) {
    for (const prod of offData.products) {
      const baseName = prod.product_name?.trim();
      if (!baseName) continue;
      const calVal = Number(prod.nutriments?.['energy-kcal_100g'] ?? 0);
      const proVal = Number(prod.nutriments?.proteins_100g ?? 0);
      if (calVal <= 0 && proVal <= 0) continue;

      const label = prod.brands ? `${baseName} (${prod.brands.split(',')[0].trim()})` : baseName;
      results.push({
        id: `off-${prod.code ?? label}`,
        name: label,
        source: 'OFF',
        caloriesPer100g: Math.round(calVal),
        proteinPer100g: Math.round(proVal * 10) / 10,
        servingLabel: '100g',
        servingGrams: 100,
      });
    }
  }

  return results;
}
