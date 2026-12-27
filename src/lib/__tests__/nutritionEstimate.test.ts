import { describe, it, expect, vi } from 'vitest';
import { estimateFoodLocally, estimateFoodWithAi } from '../nutritionEstimate';

describe('nutritionEstimate', () => {
  it('estimates a fistful of black channa locally', () => {
    const res = estimateFoodLocally('black channa', '1 fistful');
    expect(res).not.toBeNull();
    expect(res!.calories).toBeGreaterThan(80);
    expect(res!.calories).toBeLessThan(200);
    expect(res!.proteinGrams).toBeGreaterThan(4);
    expect(res!.proteinGrams).toBeLessThan(15);
  });

  it('scales estimate by numeric quantity like 2 boiled eggs', () => {
    const one = estimateFoodLocally('boiled egg', '1');
    const two = estimateFoodLocally('boiled egg', '2');
    expect(one).not.toBeNull();
    expect(two).not.toBeNull();
    expect(two!.calories).toBeCloseTo(one!.calories * 2, 0);
    expect(two!.proteinGrams).toBeCloseTo(one!.proteinGrams * 2, 0);
  });

  it('handles gram quantities like 100g paneer', () => {
    const res = estimateFoodLocally('paneer', '100g');
    expect(res).not.toBeNull();
    expect(res!.calories).toBeGreaterThan(200);
    expect(res!.proteinGrams).toBeGreaterThan(15);
  });

  it('returns null for unknown foods when offline', () => {
    expect(estimateFoodLocally('mystery spaceship soup', '1 bowl')).toBeNull();
  });

  it('parses AI JSON response for calorie/protein estimate', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [{ text: '```json\n{"calories": 135, "proteinGrams": 7.5, "note": "About 35g cooked black channa"}\n```' }],
            },
          },
        ],
      }),
    });

    const res = await estimateFoodWithAi(
      { provider: 'gemini', endpoint: '', model: 'gemini-2.5-flash', apiKey: 'AIza-test' },
      'black channa',
      'one fistful',
      mockFetch as unknown as typeof fetch,
    );

    expect(res.calories).toBe(135);
    expect(res.proteinGrams).toBe(7.5);
    expect(res.note).toContain('black channa');
  });
});
