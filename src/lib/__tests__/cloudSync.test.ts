import { describe, expect, it } from 'vitest';
import { feId, normalizeTimestamp, wsId } from '../cloudSync';

describe('cloudSync deterministic IDs', () => {
  it('normalizes PostgREST +00:00 and JS Z timestamps to the same canonical ISO string', () => {
    expect(normalizeTimestamp('2026-12-28T04:00:43.018+00:00')).toBe('2026-12-28T04:00:43.018Z');
    expect(normalizeTimestamp('2026-12-28T04:00:43.018Z')).toBe('2026-12-28T04:00:43.018Z');
  });

  it('generates identical workout_set and food_entry IDs before and after cloud pull', () => {
    const wsLocal = wsId({
      date: '2026-12-28',
      exerciseId: 'bench-press',
      setNumber: 1,
      reps: 10,
      weight: 40,
      isWarmup: false,
      notes: '',
      createdAt: '2026-12-28T04:00:43.018Z',
    });
    const wsPulled = wsId({
      date: '2026-12-28',
      exerciseId: 'bench-press',
      setNumber: 1,
      reps: 10,
      weight: 40,
      isWarmup: false,
      notes: '',
      createdAt: '2026-12-28T04:00:43.018+00:00',
    });
    expect(wsPulled).toBe(wsLocal);

    const feLocal = feId({
      date: '2026-12-28',
      food: '6 idlies with sambar',
      quantity: '1 serving',
      calories: 450,
      proteinGrams: 12,
      createdAt: '2026-12-28T04:00:43.018Z',
    });
    const fePulled = feId({
      date: '2026-12-28',
      food: '6 idlies with sambar',
      quantity: '1 serving',
      calories: 450,
      proteinGrams: 12,
      createdAt: '2026-12-28T04:00:43.018+00:00',
    });
    expect(fePulled).toBe(feLocal);
  });
});
