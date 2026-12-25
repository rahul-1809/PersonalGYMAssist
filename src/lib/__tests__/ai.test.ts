import { describe, it, expect, vi } from 'vitest';
import { buildAiContext, askAi, askAiStream } from '../ai';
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

  it('test_buildAiContext_includes_routine_equipment_saved_meals_streaks_and_14d_food', () => {
    const context = buildAiContext({
      profile: {
        ...profile,
        availableEquipment: ['barbell', 'dumbbells'],
        routine: [
          {
            id: 'd1',
            name: 'Push Day',
            items: [{ id: 'i1', exerciseId: 'bench-press', sets: 3, reps: '8-12' }],
          },
        ],
      },
      exercises: EXERCISE_SEED,
      workoutSets: [
        { id: 1, date: '2026-12-20', exerciseId: 'bench-press', setNumber: 1, reps: 8, weight: 60, isWarmup: false, notes: 'Felt strong', createdAt: '' },
      ],
      foodEntries: [
        { id: 1, date: '2026-12-15', food: 'Paneer bowl', quantity: '1', calories: 500, proteinGrams: 30, createdAt: '' },
      ],
      savedMeals: [
        { id: 1, name: 'Protein Oats', quantity: '1 bowl', calories: 420, proteinGrams: 32 },
      ],
      bodyWeights: [
        { id: 1, date: '2026-12-20', weight: 71.5 },
        { id: 2, date: '2026-12-24', weight: 72.5 },
      ],
      streaks: {
        workoutWeekStreak: 3,
        bestWorkoutWeekStreak: 4,
        workoutsThisWeek: 2,
        foodDayStreak: 5,
        bestFoodDayStreak: 7,
        isActiveToday: true,
      },
      warnings: [],
      today: '2026-12-25',
    });

    expect(context).toContain('barbell, dumbbells');
    expect(context).toContain('Push Day');
    expect(context).toContain('Protein Oats');
    expect(context).toContain('3w streak');
    expect(context).toContain('2026-12-15');
    expect(context).toContain('7d avg');
  });

  it('test_askAiStream_streams_openai_sse_chunks_in_order', async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"Hello "}}]}\n\n'));
        controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"world!"}}]}\n\ndata: [DONE]\n\n'));
        controller.close();
      },
    });
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } }),
    );

    const chunks: string[] = [];
    const reply = await askAiStream(
      { provider: 'openai', endpoint: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4o-mini', apiKey: 'sk-test' },
      'Goal: muscle gain',
      'Hi',
      (c) => chunks.push(c),
      mockFetch as unknown as typeof fetch,
    );

    expect(reply).toBe('Hello world!');
    expect(chunks).toEqual(['Hello ', 'world!']);
  });

  it('test_askAiStream_streams_gemini_sse_chunks', async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('data: {"candidates":[{"content":{"parts":[{"text":"Eat "}]}}]}\n\n'));
        controller.enqueue(encoder.encode('data: {"candidates":[{"content":{"parts":[{"text":"protein."}]}}]}\n\n'));
        controller.close();
      },
    });
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } }),
    );

    const chunks: string[] = [];
    const reply = await askAiStream(
      { provider: 'gemini', endpoint: '', model: 'models/gemini-2.5-flash', apiKey: 'AIza-test' },
      'Goal: muscle gain',
      'Tip?',
      (c) => chunks.push(c),
      mockFetch as unknown as typeof fetch,
    );

    expect(reply).toBe('Eat protein.');
    expect(chunks).toEqual(['Eat ', 'protein.']);
    const [url] = mockFetch.mock.calls[0];
    expect(String(url)).toContain('streamGenerateContent?alt=sse');
    expect(String(url)).not.toContain('models%2F');
  });

  it('test_askAiStream_falls_back_to_json_when_response_has_no_stream_body', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      body: null,
      headers: { get: () => 'application/json' },
      json: async () => ({ choices: [{ message: { content: 'Non-stream reply' } }] }),
    });

    const chunks: string[] = [];
    const reply = await askAiStream(
      { provider: 'openai', endpoint: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4o-mini', apiKey: 'sk-test' },
      'ctx',
      'Hi',
      (c) => chunks.push(c),
      mockFetch as unknown as typeof fetch,
    );

    expect(reply).toBe('Non-stream reply');
    expect(chunks).toEqual(['Non-stream reply']);
  });
});
