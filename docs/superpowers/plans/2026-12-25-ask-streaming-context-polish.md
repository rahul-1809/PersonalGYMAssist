# Ask Streaming, Rich Context & UI Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upgrade the **Ask** experience with safe formatted markdown rendering, a stronger coaching system prompt grounded in the full profile + routine + last 14 days of workout/food/weight/streak data, token-by-token streaming across providers, explicit **Save Settings** UX with tidier session placement, and clean dash-free daily quotes on **Today**.

**Architecture:**
- Add a tiny, zero-dependency, XSS-safe React message renderer (`src/components/AiMessageText.tsx`) supporting headings, bullet/numbered lists, bold, and clean paragraph spacing.
- Expand `buildAiContext()` and `AI_SYSTEM_PROMPT` in `src/lib/ai.ts` to include the full profile (including equipment, injuries, allergies, targets), current routine, saved meals, last 14 days of workout sets & daily food totals, body weight latest + 7-day rolling average, streaks, and active warnings.
- Add `askAiStream()` in `src/lib/ai.ts` supporting SSE streaming for Gemini (`streamGenerateContent?alt=sse`), OpenAI/Groq/Custom (`stream: true`), and Claude (`stream: true`), with graceful fallback to non-streaming `askAi()` when a response body has no reader or a mock test returns JSON.
- Update `src/screens/AskScreen.tsx` to stream replies live into the chat thread, stage provider/model/key edits as a draft with an explicit **Save Settings** button (closing the panel with confirmation), and tidy **Chat Sessions** placement.
- Clean up dashes (`—`, `–`) in `DAILY_QUOTES` in `src/screens/TodayScreen.tsx`.

**Tech Stack:** React 18, TypeScript, Tailwind CSS (`stone`/`orange`/`sky`), Dexie (IndexedDB), Vitest + React Testing Library.

**Spec:** [my-gym-app.md](file:///Users/patnalarahul/Downloads/GYMPersonal/my-gym-app.md)

## Global Constraints

- History window sent to the AI is **last 14 days** (user confirmed).
- Zero new npm dependencies for markdown rendering (use safe React JSX elements, never `dangerouslySetInnerHTML`).
- Safety rules stay prominently enforced both in `AI_SYSTEM_PROMPT` and in the `SafetyBanner` UI.
- Preserve existing `askAi()` non-streaming signature and all existing tests.
- Keep **Iron Charcoal (`stone-*`) + Athletic Orange (`orange-*`) + Steel Blue (`sky-*`)** theme and `44px+` touch targets.

## Review Focus

1. **XSS safety in formatted AI replies:** Must render plain React elements only (no `dangerouslySetInnerHTML`); raw HTML tags from a model reply display safely as text.
2. **Incomplete SSE chunks split across network reads:** Line buffering inside the stream reader must carry partial lines across chunks so no tokens are dropped or misparsed.
3. **Stream abort/error mid-reply:** If streaming fails after partial text arrived, keep the user's question available and do not persist a broken partial session.
4. **Settings draft cancel/save:** Editing provider/key/model inside Settings does not take effect until **Save Settings** is clicked; reopening Settings shows the saved values.
5. **Empty data in 14-day context:** Missing profile, routine, food, weight, or saved meals must produce clean readable text without `NaN` or `undefined`.

---

## File Structure

```text
src/
├── components/
│   └── AiMessageText.tsx             # Zero-dependency safe formatter (headings, bullets, bold)
├── lib/
│   ├── ai.ts                         # Expanded system prompt, full 14-day context, askAiStream()
│   └── __tests__/ai.test.ts          # Tests for rich context, system prompt, SSE streaming
├── screens/
│   ├── TodayScreen.tsx               # Remove em/en dashes from DAILY_QUOTES
│   ├── AskScreen.tsx                 # Streaming UI, AiMessageText, Save Settings draft, tidy sessions
│   └── __tests__/AskScreen.test.tsx  # Tests for Save Settings, formatted output, streaming
└── App.tsx                           # Pass savedMeals & streaks to AskScreen
```

---

### Task 1: Safe Formatted AI Message Component (`AiMessageText.tsx`)

**Files:**
- Create: `src/components/AiMessageText.tsx`
- Test: `src/components/__tests__/AiMessageText.test.tsx`

- [x] **Step 1: Write failing tests**
  - Renders `-` / `*` bullet lines as `<ul><li>` elements.
  - Renders `**bold**` spans as `<strong>` elements.
  - Renders literal `<script>` tags safely as text (no injected HTML).
- [x] **Step 2: Run test to verify failure**
- [x] **Step 3: Implement `AiMessageText({ text }: { text: string })`**
- [x] **Step 4: Run test to verify pass**
- [x] **Step 5: Commit**

---

### Task 2: Stronger System Prompt, Full 14-Day Context & Streaming `askAiStream()`

**Files:**
- Modify: `src/lib/ai.ts`
- Modify: `src/App.tsx` (pass `savedMeals` and `streaks` to `AskScreen`)
- Test: `src/lib/__tests__/ai.test.ts`

- [x] **Step 1: Write failing tests**
  - `test_buildAiContext_includes_routine_equipment_saved_meals_streaks_and_14d_food`
  - `test_askAiStream_streams_openai_sse_chunks_in_order`
  - `test_askAiStream_streams_gemini_sse_chunks`
  - `test_askAiStream_falls_back_to_json_when_response_has_no_stream_body`
- [x] **Step 2: Run test to verify failure**
- [x] **Step 3: Implement updated `AI_SYSTEM_PROMPT`, expanded 14-day `buildAiContext()`, and `askAiStream()` in `src/lib/ai.ts`**
- [x] **Step 4: Run test to verify pass**
- [x] **Step 5: Commit**

---

### Task 3: `AskScreen` Streaming, `Save Settings`, Tidy Sessions & Quote Cleanup

**Files:**
- Modify: `src/screens/AskScreen.tsx`
- Modify: `src/screens/TodayScreen.tsx` (remove em/en dashes from `DAILY_QUOTES`)
- Test: `src/screens/__tests__/AskScreen.test.tsx`

- [x] **Step 1: Write failing tests**
  - `test_settings_changes_require_save_button`
  - `test_ask_screen_renders_formatted_bullet_points`
- [x] **Step 2: Run test to verify failure**
- [x] **Step 3: Implement updated `AskScreen.tsx` and dash-free `DAILY_QUOTES` in `TodayScreen.tsx`**
- [x] **Step 4: Run full suite + production build**
  - Run: `npm test && npm run build`
  - Expected: All tests PASS and `tsc --noEmit && vite build` succeeds cleanly.
- [x] **Step 5: Commit**
