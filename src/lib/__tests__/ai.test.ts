import { describe, it, expect, vi } from 'vitest';
import { buildAiContext, askAi } from '../ai';
import { EXERCISE_SEED } from '../../db/exerciseSeed';
import type { Profile } from '../../types';

const profile: Profile = {
  id: 'me',
  name: 'Rahul',
  heightCm: 175,
  weightKg: 72,
  age: 24,
  sex: 'male',
  goal: 'muscle gain',
  experience: 'beginner',
  medicalIssues: 'none',
  injuries: 'none',
  diet: 'eggetarian',
  allergies: 'peanuts',
  daysPerWeek: 4,
  timePerSession: 60,
  availableEquipment: ['barbell', 'dumbbells'],
  unit: 'kg',
  calorieTarget: 2600,
  proteinTarget: 130,
  routine: [],
  updatedAt: '2026-12-25T00:00:00.000Z',
};

describe('AI context and adapter', () => {
  it('test_buildAiContext_includes_profile_warnings_and_recent_summary', () => {
    const context = buildAiContext({
      profile,
      exercises: EXERCISE_SEED,
      workoutSets: [
        { id: 1, date: '2026-12-24', exerciseId: 'bench-press', setNumber: 1, reps: 8, weight: 60, isWarmup: false, notes: '', createdAt: '' },
      ],
      foodEntries: [
        { id: 1, date: '2026-12-24', food: 'Eggs', quantity: '4', calories: 280, proteinGrams: 24, createdAt: '' },
      ],
      bodyWeights: [{ id: 1, date: '2026-12-24', weight: 72 }],
      warnings: [
        { id: 'w1', category: 'balance', severity: 'warning', title: 'Missing legs', detail: 'No leg sets in 7 days.' },
      ],
      today: '2026-12-25',
    });

    expect(context).toContain('muscle gain');
    expect(context).toContain('eggetarian');
    expect(context).toContain('Missing legs');
    expect(context).toContain('Barbell Bench Press');
    expect(context).toContain('280');
  });

  it('test_askAi_throws_clear_error_without_api_key', async () => {
    await expect(
      askAi({ endpoint: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4o-mini', apiKey: '' }, 'ctx', 'Hi'),
    ).rejects.toThrow('Add your API key in Settings above to ask questions.');
  });

  it('test_askAi_sends_system_safety_instruction_and_returns_reply', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: 'Try adding 2.5kg next session.' } }],
      }),
    });

    const reply = await askAi(
      { endpoint: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4o-mini', apiKey: 'test-key' },
      'Goal: muscle gain',
      'How should I progress my bench press?',
      mockFetch as unknown as typeof fetch,
    );

    expect(reply).toBe('Try adding 2.5kg next session.');
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.messages[0].role).toBe('system');
    expect(body.messages[0].content.toLowerCase()).toContain('not medical advice');
  });
});
