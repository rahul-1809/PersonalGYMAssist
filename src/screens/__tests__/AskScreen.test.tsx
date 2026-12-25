import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AskScreen } from '../AskScreen';
import { EXERCISE_SEED } from '../../db/exerciseSeed';

describe('AskScreen', () => {
  beforeEach(() => {
    localStorage.clear();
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
      'my_gym_app_ai_config',
      JSON.stringify({ endpoint: 'https://example.com/v1/chat/completions', model: 'm', apiKey: 'bad' }),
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
  });
});
