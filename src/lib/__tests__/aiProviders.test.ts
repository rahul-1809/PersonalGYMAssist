import { describe, it, expect, vi } from 'vitest';
import { AI_PROVIDERS, fetchProviderModels } from '../aiProviders';

describe('aiProviders', () => {
  it('test_providers_include_gemini_openai_claude_groq_custom', () => {
    for (const id of ['gemini', 'openai', 'claude', 'groq', 'custom'] as const) {
      const p = AI_PROVIDERS[id];
      expect(p).toBeDefined();
      expect(p.label.length).toBeGreaterThan(0);
      expect(p.defaultModel.length).toBeGreaterThan(0);
      expect(p.suggestedModels.length).toBeGreaterThan(0);
    }
  });

  it('test_fetchProviderModels_parses_openai_style_response', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [{ id: 'gpt-4o-mini' }, { id: 'gpt-4o' }],
      }),
    });

    const result = await fetchProviderModels('openai', 'sk-test', mockFetch as unknown as typeof fetch);
    expect(result.live).toBe(true);
    expect(result.models).toEqual(['gpt-4o-mini', 'gpt-4o']);
  });

  it('test_fetchProviderModels_falls_back_to_curated_list_on_error', async () => {
    const mockFetch = vi.fn().mockRejectedValue(new Error('CORS blocked'));

    const result = await fetchProviderModels('groq', 'gsk-test', mockFetch as unknown as typeof fetch);
    expect(result.live).toBe(false);
    expect(result.models).toEqual(AI_PROVIDERS.groq.suggestedModels);
  });

  it('test_fetchProviderModels_strips_models_prefix_for_gemini', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [{ id: 'models/gemini-2.5-flash' }, { id: 'models/gemini-3.5-flash' }],
      }),
    });

    const result = await fetchProviderModels('gemini', 'AIza-test', mockFetch as unknown as typeof fetch);
    expect(result.live).toBe(true);
    expect(result.models).toEqual(['gemini-2.5-flash', 'gemini-3.5-flash']);
  });
});
