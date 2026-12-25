# Ask Section: Multi-Provider & Session Chat Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upgrade the **Ask** screen to support choosing between **Gemini**, **OpenAI (ChatGPT)**, **Claude**, **Groq**, and **Custom** providers (with per-provider model lists, live model refresh, and per-provider API keys stored locally) plus persistent **session-based chat** in IndexedDB.

**Architecture:** Extend Dexie (`MyGymAppDB` v2) with a `chatSessions` table storing session metadata and message arrays, keeping backup export/import compatible with v1 backups. Introduce a focused provider registry (`src/lib/aiProviders.ts`) containing endpoints, curated default models, and live model-list fetchers. Extend `src/lib/ai.ts` to send multi-turn history (capped sliding window of the last 12 messages) using either the OpenAI-compatible format (OpenAI, Groq, Gemini OpenAI-compat, Custom) or Anthropic Messages format (Claude with `anthropic-dangerous-direct-browser-access: true`). Rebuild `src/screens/AskScreen.tsx` with a responsive desktop 2-column layout (sessions + settings + warnings on left, chat thread on right) and clean mobile toggle.

**Tech Stack:** React 18, TypeScript, Dexie (IndexedDB), Tailwind CSS (`stone`/`orange`/`sky`), Vitest + React Testing Library + `fake-indexeddb`.

**Spec:** [my-gym-app.md](file:///Users/patnalarahul/Downloads/GYMPersonal/my-gym-app.md)

## Global Constraints

- Single user (`One user: me`), local-first: API keys stay **only** in browser `localStorage` (never committed, never sent anywhere except the chosen provider endpoint).
- Safety banner ("suggestions, not medical advice" + doctor's clearance / emergency symptoms) stays always visible on **Ask**.
- Preserve existing `AskScreen` props compatibility (`fetchImpl` injection for unit tests).
- Theme strictly stays **Iron Charcoal (`stone-*`) + Athletic Orange (`orange-*`) + Steel Blue (`sky-*`)** with `44px+` touch targets and desktop/mobile responsiveness.
- Importing an older v1 backup JSON (without `chatSessions`) must still succeed cleanly.

## Review Focus

1. **Switching providers without losing API keys:** Storing keys per provider (`apiKeys: Record<AiProviderId, string>`) ensures switching from Gemini to Groq and back never erases the Gemini key.
2. **Claude browser CORS header & response shape:** Anthropic Messages API requires `x-api-key`, `anthropic-version`, `anthropic-dangerous-direct-browser-access: true`, and top-level `system` string; replies live in `content[0].text`.
3. **Live model refresh failure (CORS / bad key / offline):** Must gracefully fall back to the provider's curated model list and show a non-blocking status message.
4. **Session deletion & active session reset:** Deleting the currently active session selects the most recent remaining session (or creates a fresh empty draft without crashing).
5. **Follow-up context cap & failed send:** On network/API failure, the user's typed question is preserved and **not** appended as an orphaned user message in the saved session.

---

## File Structure

```text
src/
├── types.ts                            # Add AiProviderId, ChatMessage, ChatSession; update BackupPayload
├── db/
│   ├── database.ts                     # Dexie v2: add chatSessions table
│   ├── backup.ts                       # Export/import chatSessions (accept v1 or v2 backups)
│   └── __tests__/database.test.ts      # Verify v2 chatSessions roundtrip + v1 import compat
├── lib/
│   ├── aiProviders.ts                  # Provider metadata, curated models, fetchProviderModels()
│   ├── ai.ts                           # Multi-provider + multi-turn askAi()
│   └── __tests__/ai.test.ts            # Tests for providers, Claude format, multi-turn window, model list
└── screens/
    ├── AskScreen.tsx                   # Provider/model/key picker + session list + multi-turn chat UI
    └── __tests__/AskScreen.test.tsx    # Integration tests for provider switch, sessions, error handling
```

---

### Task 1: Types, Dexie v2 `chatSessions` Table, and Backup Compatibility

**Files:**
- Modify: `src/types.ts`
- Modify: `src/db/database.ts`
- Modify: `src/db/backup.ts`
- Test: `src/db/__tests__/database.test.ts`

**Interfaces:**
- Produces:
  - `AiProviderId = 'gemini' | 'openai' | 'claude' | 'groq' | 'custom'`
  - `ChatMessage = { role: 'user' | 'assistant'; text: string; createdAt: string }`
  - `ChatSession = { id: string; title: string; provider: AiProviderId; model: string; messages: ChatMessage[]; createdAt: string; updatedAt: string }`
  - `db.chatSessions: Table<ChatSession, string>`

- [x] **Step 1: Write failing tests in `src/db/__tests__/database.test.ts`**
  - `test_chat_sessions_persist_and_roundtrip_backup`: adds a `ChatSession`, exports, clears, imports, verifies session & messages match.
  - `test_importBackup_accepts_legacy_v1_without_chatSessions`: imports a v1 payload with no `chatSessions` array and asserts it succeeds without throwing.
- [x] **Step 2: Run test to verify failure**
  - Run: `npx vitest run src/db/__tests__/database.test.ts`
- [x] **Step 3: Implement types in `src/types.ts`, bump Dexie to `version(2)` in `src/db/database.ts`, and update `src/db/backup.ts`**
- [x] **Step 4: Run test to verify pass**
  - Run: `npx vitest run src/db/__tests__/database.test.ts`
- [x] **Step 5: Commit**
  - `git commit -m "feat(db): add chatSessions table and v1-compatible backup support"`

---

### Task 2: Provider Registry & Live Model Listing (`src/lib/aiProviders.ts`)

**Files:**
- Create: `src/lib/aiProviders.ts`
- Test: `src/lib/__tests__/aiProviders.test.ts`

**Interfaces:**
- Produces:
  - `AI_PROVIDERS: Record<AiProviderId, AiProviderMeta>` (`id`, `label`, `chatEndpoint`, `modelsEndpoint?`, `defaultModel`, `suggestedModels`, `keyPlaceholder`, `format: 'openai' | 'anthropic'`)
  - `fetchProviderModels(providerId: AiProviderId, apiKey: string, fetchImpl?: typeof fetch): Promise<string[]>`

- [x] **Step 1: Write failing tests in `src/lib/__tests__/aiProviders.test.ts`**
  - `test_providers_include_gemini_openai_claude_groq_custom`: verifies all 5 providers exist with non-empty `suggestedModels` and `defaultModel`.
  - `test_fetchProviderModels_parses_openai_style_response`: mocks `{ data: [{ id: 'gpt-4o-mini' }, { id: 'gpt-4o' }] }`.
  - `test_fetchProviderModels_falls_back_to_curated_list_on_error`: mocks network failure and asserts it returns `AI_PROVIDERS[id].suggestedModels` (or throws? Return `{ models, live: boolean }` so UI shows a calm fallback note).
- [x] **Step 2: Run test to verify failure**
- [x] **Step 3: Implement `src/lib/aiProviders.ts`**
  - Providers:
    - **Gemini:** `https://generativelanguage.googleapis.com/v1beta/openai/chat/completions`, models `gemini-2.5-flash`, `gemini-2.5-pro`, `gemini-2.0-flash`.
    - **OpenAI (ChatGPT):** `https://api.openai.com/v1/chat/completions`, models `gpt-4o-mini`, `gpt-4o`, `gpt-4.1-mini`.
    - **Claude (Anthropic):** `https://api.anthropic.com/v1/messages`, `format: 'anthropic'`, models `claude-3-5-sonnet-latest`, `claude-3-5-haiku-latest`, `claude-sonnet-4-20250514`.
    - **Groq:** `https://api.groq.com/openai/v1/chat/completions`, models `llama-3.3-70b-versatile`, `llama-3.1-8b-instant`, `mixtral-8x7b-32768`.
    - **Custom:** OpenAI-compatible user-provided endpoint & model.
- [x] **Step 4: Run test to verify pass**
- [x] **Step 5: Commit**
  - `git commit -m "feat(ai): add multi-provider registry and live model fetcher"`

---

### Task 3: Multi-Provider & Multi-Turn `askAi()` (`src/lib/ai.ts`)

**Files:**
- Modify: `src/lib/ai.ts`
- Test: `src/lib/__tests__/ai.test.ts`

**Interfaces:**
- Produces:
  - `askAi(config: AiConfig, context: string, question: string, fetchImpl?: typeof fetch, history?: ChatMessage[]): Promise<string>`
  - `AiConfig` supports optional `provider?: AiProviderId` (defaults to `'openai'` for backward compatibility).

- [x] **Step 1: Write failing tests in `src/lib/__tests__/ai.test.ts`**
  - `test_askAi_claude_uses_anthropic_headers_and_parses_content_array`
  - `test_askAi_includes_sliding_window_history_before_new_question` (passes 14 messages, verifies at most 12 history turns + system + new user turn are sent)
  - Existing 3 tests continue to pass unchanged.
- [x] **Step 2: Run test to verify failure**
- [x] **Step 3: Implement Anthropic branch + sliding-window history (max 12 prior turns) in `src/lib/ai.ts`**
- [x] **Step 4: Run test to verify pass**
- [x] **Step 5: Commit**
  - `git commit -m "feat(ai): support Claude Anthropic API and multi-turn conversation history"`

---

### Task 4: Multi-Provider & Session-Based `AskScreen` (`src/screens/AskScreen.tsx`)

**Files:**
- Modify: `src/screens/AskScreen.tsx`
- Test: `src/screens/__tests__/AskScreen.test.tsx`

**Interfaces:**
- Consumes: `AI_PROVIDERS`, `fetchProviderModels`, `askAi`, `buildAiContext`, `db.chatSessions`.
- Features:
  - Provider selector (`Gemini`, `OpenAI`, `Claude`, `Groq`, `Custom`) with per-provider API key storage (`my_gym_app_ai_settings_v2` in `localStorage`).
  - Model dropdown populated from curated defaults + **Refresh models** button.
  - **Session list** with **+ New chat**, active session highlight, auto-title from first question (truncated to 42 chars), and delete session button.
  - Persistent save to `db.chatSessions` after every successful assistant reply; failed requests keep the question in the input box and do **not** create an orphaned message.
  - Responsive layout: single-column with collapsible Settings/Sessions on mobile, crisp 2-column split (`lg:grid-cols-12`) on desktop (Sessions + Feedback on left, Chat thread on right).

- [x] **Step 1: Write failing tests in `src/screens/__tests__/AskScreen.test.tsx`**
  - `test_switching_provider_preserves_each_providers_api_key`
  - `test_creating_and_switching_chat_sessions_persists_in_indexeddb`
  - `test_deleting_active_session_falls_back_gracefully`
  - Existing safety banner & error-preservation tests pass.
- [x] **Step 2: Run test to verify failure**
- [x] **Step 3: Implement updated `src/screens/AskScreen.tsx`**
- [x] **Step 4: Run full suite + production build**
  - Run: `npm test && npm run build`
  - Expected: All tests PASS and `tsc --noEmit && vite build` succeeds cleanly.
- [x] **Step 5: Commit**
  - `git commit -m "feat(ask): add multi-provider selector, model picker, and session-based chat UI"`
