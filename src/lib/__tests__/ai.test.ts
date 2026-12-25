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

  it('test_askAi_claude_uses_anthropic_headers_and_parses_content_array', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        content: [{ type: 'text', text: 'Increase calories by 200 kcal.' }],
      }),
    });

    const reply = await askAi(
      {
        provider: 'claude',
        endpoint: 'https://api.anthropic.com/v1/messages',
        model: 'claude-3-5-haiku-latest',
        apiKey: 'sk-ant-test',
      },
      'Goal: muscle gain',
      'What should I eat?',
      mockFetch as unknown as typeof fetch,
    );

    expect(reply).toBe('Increase calories by 200 kcal.');
    const [, init] = mockFetch.mock.calls[0];
    expect(init.headers['x-api-key']).toBe('sk-ant-test');
    expect(init.headers['anthropic-dangerous-direct-browser-access']).toBe('true');
    const body = JSON.parse(init.body as string);
    expect(body.system.toLowerCase()).toContain('not medical advice');
  });

  it('test_askAi_includes_sliding_window_history_before_new_question', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: 'Got it.' } }],
      }),
    });

    const history = Array.from({ length: 14 }, (_, i) => ({
      role: (i % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
      text: `msg-${i}`,
      createdAt: '2026-12-25T00:00:00.000Z',
    }));

    await askAi(
      { provider: 'openai', endpoint: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4o-mini', apiKey: 'sk-test' },
      'Goal: strength',
      'Follow up?',
      mockFetch as unknown as typeof fetch,
      history,
    );

    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    // 1 system + 12 history + 1 new user = 14 messages
    expect(body.messages).toHaveLength(14);
    expect(body.messages[1].content).toBe('msg-2');
    expect(body.messages[13].content).toContain('Follow up?');
  });

  it('test_askAi_gemini_uses_native_generateContent_endpoint', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'Hey! Ready to train?' }] } }],
      }),
    });

    const reply = await askAi(
      {
        provider: 'gemini',
        endpoint: '',
        model: 'gemini-2.5-flash',
        apiKey: 'AIza-test',
      },
      'Goal: muscle gain',
      'Hi',
      mockFetch as unknown as typeof fetch,
    );

    expect(reply).toBe('Hey! Ready to train?');
    const [url] = mockFetch.mock.calls[0];
    expect(String(url)).toContain('generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent');
  });

  it('test_askAi_surfaces_provider_error_message', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      text: async () => JSON.stringify({ error: { message: 'API key not valid.' } }),
    });

    await expect(
      askAi(
        { provider: 'gemini', endpoint: '', model: 'gemini-2.5-flash', apiKey: 'bad' },
        'ctx',
        'Hi',
        mockFetch as unknown as typeof fetch,
      ),
    ).rejects.toThrow(/API key not valid/i);
  });

  it('test_askAi_gemini_strips_leading_models_prefix', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'Nice goal!' }] } }],
      }),
    });

    const reply = await askAi(
      {
        provider: 'gemini',
        endpoint: '',
        model: 'models/gemini-3.5-flash',
        apiKey: 'AIza-test',
      },
      'Goal: muscle gain',
      'I am thinking of building muscle',
      mockFetch as unknown as typeof fetch,
    );

    expect(reply).toBe('Nice goal!');
    const [url] = mockFetch.mock.calls[0];
    expect(String(url)).toContain('/v1beta/models/gemini-3.5-flash:generateContent');
    expect(String(url)).not.toContain('models%2F');
  });
});
