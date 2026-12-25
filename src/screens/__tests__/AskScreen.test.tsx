import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AskScreen } from '../AskScreen';
import { db } from '../../db/database';
import { EXERCISE_SEED } from '../../db/exerciseSeed';

describe('AskScreen', () => {
  beforeEach(async () => {
    localStorage.clear();
    await db.chatSessions.clear();
  });

  it('test_ask_screen_always_shows_feedback_and_safety_banner', () => {
    render(
      <AskScreen
        profile={null}
        exercises={EXERCISE_SEED}
        workoutSets={[]}
        foodEntries={[]}
        bodyWeights={[]}
        warnings={[
          { id: 'w1', category: 'balance', severity: 'warning', title: 'Missing legs', detail: 'Add leg work.' },
        ]}
      />,
    );

    expect(screen.getByText(/not medical advice/i)).toBeInTheDocument();
    expect(screen.getByText('Missing legs')).toBeInTheDocument();
  });

  it('test_ask_screen_preserves_question_on_error', async () => {
    localStorage.setItem(
      'my_gym_app_ai_settings_v2',
      JSON.stringify({
        provider: 'openai',
        apiKeys: { gemini: '', openai: 'bad', claude: '', groq: '', custom: '' },
        models: {
          gemini: 'gemini-2.5-flash',
          openai: 'gpt-4o-mini',
          claude: 'claude-3-5-haiku-latest',
          groq: 'llama-3.3-70b-versatile',
          custom: 'gpt-4o-mini',
        },
        customEndpoint: '',
      }),
    );
    const mockFetch = vi.fn().mockRejectedValue(new Error('Network offline'));

    render(
      <AskScreen
        profile={null}
        exercises={EXERCISE_SEED}
        workoutSets={[]}
        foodEntries={[]}
        bodyWeights={[]}
        warnings={[]}
        fetchImpl={mockFetch as unknown as typeof fetch}
      />,
    );

    const input = screen.getByLabelText(/ask a question/i) as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: 'Should I deload this week?' } });
    fireEvent.click(screen.getByRole('button', { name: /send/i }));

    await waitFor(() => {
      expect(screen.getByText(/network offline/i)).toBeInTheDocument();
    });
    expect(input.value).toBe('Should I deload this week?');
    expect(await db.chatSessions.count()).toBe(0);
  });

  it('test_switching_provider_preserves_each_providers_api_key', () => {
    render(
      <AskScreen
        profile={null}
        exercises={EXERCISE_SEED}
        workoutSets={[]}
        foodEntries={[]}
        bodyWeights={[]}
        warnings={[]}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /settings/i }));
    fireEvent.change(screen.getByLabelText(/provider/i), { target: { value: 'gemini' } });
    fireEvent.change(screen.getByLabelText(/api key/i), { target: { value: 'gem-key-123' } });

    fireEvent.change(screen.getByLabelText(/provider/i), { target: { value: 'groq' } });
    expect((screen.getByLabelText(/api key/i) as HTMLInputElement).value).toBe('');
    fireEvent.change(screen.getByLabelText(/api key/i), { target: { value: 'groq-key-456' } });

    fireEvent.change(screen.getByLabelText(/provider/i), { target: { value: 'gemini' } });
    expect((screen.getByLabelText(/api key/i) as HTMLInputElement).value).toBe('gem-key-123');

    // Explicit Save Settings commits and closes the panel
    fireEvent.click(screen.getByRole('button', { name: /save settings/i }));
    expect(screen.queryByLabelText(/api key/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Saved: Google Gemini/i)).toBeInTheDocument();
  });

  it('test_ask_screen_renders_formatted_bullet_points', async () => {
    await db.chatSessions.put({
      id: 'fmt-1',
      title: 'Protein ideas',
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      messages: [
        {
          role: 'assistant',
          text: 'Try these:\n- **Paneer bowl**: 30g protein\n- **Greek yogurt**: 20g protein',
          createdAt: '2026-12-25T10:00:00.000Z',
        },
      ],
      createdAt: '2026-12-25T10:00:00.000Z',
      updatedAt: '2026-12-25T10:00:00.000Z',
    });

    render(
      <AskScreen
        profile={null}
        exercises={EXERCISE_SEED}
        workoutSets={[]}
        foodEntries={[]}
        bodyWeights={[]}
        warnings={[]}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Paneer bowl').tagName).toBe('STRONG');
    });
    expect(screen.getByText(/30g protein/i).closest('li')).not.toBeNull();
    expect(screen.getByText(/20g protein/i).closest('li')).not.toBeNull();
  });

  it('test_creating_and_switching_chat_sessions_persists_in_indexeddb', async () => {
    localStorage.setItem(
      'my_gym_app_ai_settings_v2',
      JSON.stringify({
        provider: 'openai',
        apiKeys: { gemini: '', openai: 'sk-ok', claude: '', groq: '', custom: '' },
        models: {
          gemini: 'gemini-2.5-flash',
          openai: 'gpt-4o-mini',
          claude: 'claude-3-5-haiku-latest',
          groq: 'llama-3.3-70b-versatile',
          custom: 'gpt-4o-mini',
        },
        customEndpoint: '',
      }),
    );

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: 'Try 3x10.' } }] }),
    });

    render(
      <AskScreen
        profile={null}
        exercises={EXERCISE_SEED}
        workoutSets={[]}
        foodEntries={[]}
        bodyWeights={[]}
        warnings={[]}
        fetchImpl={mockFetch as unknown as typeof fetch}
      />,
    );

    fireEvent.change(screen.getByLabelText(/ask a question/i), { target: { value: 'Leg day tip?' } });
    fireEvent.click(screen.getByRole('button', { name: /send/i }));

    await waitFor(() => {
      expect(screen.getByText('Try 3x10.')).toBeInTheDocument();
    });
    expect(await db.chatSessions.count()).toBe(1);

    // Start a new chat session
    fireEvent.click(screen.getByRole('button', { name: /new chat/i }));
    expect(screen.queryByText('Try 3x10.')).not.toBeInTheDocument();

    // Switch back to saved session
    fireEvent.click(screen.getByRole('button', { name: 'Leg day tip?' }));
    expect(screen.getByText('Try 3x10.')).toBeInTheDocument();
  });

  it('test_deleting_active_session_falls_back_gracefully', async () => {
    await db.chatSessions.put({
      id: 's1',
      title: 'Old chat',
      provider: 'openai',
      model: 'gpt-4o-mini',
      messages: [{ role: 'assistant', text: 'Saved reply', createdAt: '2026-12-25T10:00:00.000Z' }],
      createdAt: '2026-12-25T10:00:00.000Z',
      updatedAt: '2026-12-25T10:00:00.000Z',
    });

    render(
      <AskScreen
        profile={null}
        exercises={EXERCISE_SEED}
        workoutSets={[]}
        foodEntries={[]}
        bodyWeights={[]}
        warnings={[]}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Saved reply')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /delete old chat/i }));
    await waitFor(async () => {
      expect(await db.chatSessions.count()).toBe(0);
    });
    expect(screen.queryByText('Saved reply')).not.toBeInTheDocument();
  });
});
