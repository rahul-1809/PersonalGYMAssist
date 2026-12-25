import type { AiProviderId } from '../types';

export interface AiProviderMeta {
  id: AiProviderId;
  label: string;
  chatEndpoint: string;
  modelsEndpoint?: string;
  defaultModel: string;
  suggestedModels: string[];
  keyPlaceholder: string;
  format: 'openai' | 'anthropic';
}

export const AI_PROVIDER_LIST: AiProviderId[] = ['gemini', 'openai', 'claude', 'groq', 'custom'];

export const AI_PROVIDERS: Record<AiProviderId, AiProviderMeta> = {
  gemini: {
    id: 'gemini',
    label: 'Google Gemini',
    chatEndpoint: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    modelsEndpoint: 'https://generativelanguage.googleapis.com/v1beta/openai/models',
    defaultModel: 'gemini-2.5-flash',
    suggestedModels: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'],
    keyPlaceholder: 'AIza...',
    format: 'openai',
  },
  openai: {
    id: 'openai',
    label: 'OpenAI (ChatGPT)',
    chatEndpoint: 'https://api.openai.com/v1/chat/completions',
    modelsEndpoint: 'https://api.openai.com/v1/models',
    defaultModel: 'gpt-4o-mini',
    suggestedModels: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'],
    keyPlaceholder: 'sk-...',
    format: 'openai',
  },
  claude: {
    id: 'claude',
    label: 'Anthropic Claude',
    chatEndpoint: 'https://api.anthropic.com/v1/messages',
    modelsEndpoint: 'https://api.anthropic.com/v1/models',
    defaultModel: 'claude-3-5-haiku-latest',
    suggestedModels: [
      'claude-3-5-haiku-latest',
      'claude-3-5-sonnet-latest',
      'claude-sonnet-4-20250514',
    ],
    keyPlaceholder: 'sk-ant-...',
    format: 'anthropic',
  },
  groq: {
    id: 'groq',
    label: 'Groq',
    chatEndpoint: 'https://api.groq.com/openai/v1/chat/completions',
    modelsEndpoint: 'https://api.groq.com/openai/v1/models',
    defaultModel: 'llama-3.3-70b-versatile',
    suggestedModels: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'mixtral-8x7b-32768'],
    keyPlaceholder: 'gsk_...',
    format: 'openai',
  },
  custom: {
    id: 'custom',
    label: 'Custom (OpenAI-compatible)',
    chatEndpoint: '',
    defaultModel: 'gpt-4o-mini',
    suggestedModels: ['gpt-4o-mini'],
    keyPlaceholder: 'API key',
    format: 'openai',
  },
};

export async function fetchProviderModels(
  providerId: AiProviderId,
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ models: string[]; live: boolean }> {
  const provider = AI_PROVIDERS[providerId];
  const fallback = { models: provider.suggestedModels, live: false };

  if (!provider.modelsEndpoint || !apiKey.trim()) {
    return fallback;
  }

  try {
    const headers: Record<string, string> =
      provider.format === 'anthropic'
        ? {
            'x-api-key': apiKey.trim(),
            'anthropic-version': '2023-06-01',
            'anthropic-dangerous-direct-browser-access': 'true',
          }
        : {
            Authorization: `Bearer ${apiKey.trim()}`,
          };

    const res = await fetchImpl(provider.modelsEndpoint, { method: 'GET', headers });
    if (!res.ok) return fallback;

    const data = (await res.json()) as { data?: Array<{ id?: string }> };
    const ids = (data.data ?? [])
      .map((item) => item.id?.trim())
      .filter((id): id is string => Boolean(id))
      .map((id) => (providerId === 'gemini' ? id.replace(/^models\//, '') : id));

    if (ids.length === 0) return fallback;
    return { models: Array.from(new Set(ids)), live: true };
  } catch {
    return fallback;
  }
}
