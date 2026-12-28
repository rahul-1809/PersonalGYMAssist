import { describe, expect, it, vi } from 'vitest';
import {
  scaleFoodMacros,
  searchLocalAndSavedFoods,
  searchRemoteFoodDatabases,
} from '../foodDatabase';

describe('foodDatabase', () => {
  it('returns saved meals first and deterministic local Indian foods', () => {
    const results = searchLocalAndSavedFoods('idli', [
      { id: 1, name: '6 idlies with sambar', quantity: '1 plate', calories: 450, proteinGrams: 14 },
    ]);

    expect(results[0].source).toBe('Saved');
    expect(results[0].exactCalories).toBe(450);
    expect(results.some((r) => r.source === 'Local' && r.name.toLowerCase().includes('idli'))).toBe(true);
  });

  it('scales per-100g macros cleanly for any gram amount', () => {
    const scaled = scaleFoodMacros(
      {
        id: 'loc-paneer',
        name: 'Paneer',
        source: 'Local',
        caloriesPer100g: 265,
        proteinPer100g: 18,
        servingLabel: '100g',
        servingGrams: 100,
      },
      150,
    );

    expect(scaled).toEqual({ calories: 398, proteinGrams: 27 });
  });

  it('parses USDA and Open Food Facts responses gracefully', async () => {
    const mockFetch = vi.fn(async (url: string | URL | Request) => {
      const s = String(url);
      if (s.includes('api.nal.usda.gov')) {
        return new Response(
          JSON.stringify({
            foods: [
              {
                fdcId: 12345,
                description: 'Egg, whole, cooked, hard-boiled',
                foodNutrients: [
                  { nutrientName: 'Energy', unitName: 'KCAL', value: 155 },
                  { nutrientName: 'Protein', unitName: 'G', value: 12.6 },
                ],
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          products: [
            {
              code: '999',
              product_name: 'Rolled Oats',
              brands: 'Quaker, India',
              nutriments: { 'energy-kcal_100g': 380, proteins_100g: 13.5 },
            },
          ],
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;

    const results = await searchRemoteFoodDatabases('oats', mockFetch);
    expect(results).toHaveLength(2);
    expect(results.find((r) => r.source === 'USDA')?.caloriesPer100g).toBe(155);
    expect(results.find((r) => r.source === 'OFF')?.name).toBe('Rolled Oats (Quaker)');
  });
});
