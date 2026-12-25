# My Gym App

A personal, mobile-first web app (PWA) to plan workouts, log sets and food, track progress and motivation streaks, and ask an AI model questions grounded in your own data. Single-user and local-first—all data stays on your device with JSON backup export/import.

## Features

- **Today Dashboard:** Planned workout hero card with one-tap start, daily motivation quote + dynamic streak nudge, weekly `M–S` consistency tracker, daily calorie/protein progress with remaining targets, and top rule-based alerts.
- **Log (Workout, Food & Routine):**
  - **Workout:** Per-set logging with last session's working sets shown, warmup toggle, notes, custom exercises, and a built-in **Rest Timer** (`60s` / `90s` / `120s` / `180s`).
  - **Food:** Calories & protein logging, one-tap saved meals, non-destructive "Repeat yesterday," and live daily totals.
  - **Routine:** Dedicated evidence-based routine editor and suggestion preview (compound-first ordering, 2×/week frequency, volume guidance, 1–3 RIR, double progression). Suggestions are only applied when you explicitly accept them.
- **Progress & Streaks:** Rest-day-friendly weekly workout streak + daily food-log streak, body weight chart with 7-day rolling average, lift trends, separate Calorie & Protein bar charts with target reference lines, and rule-based feedback warnings (missing muscle groups, too few rest days, stalled lifts, nutrition off-target).
- **Ask & Feedback:** Multi-provider AI chat (**Google Gemini**, **OpenAI / ChatGPT**, **Anthropic Claude**, **Groq**, **Custom OpenAI-compatible**), per-provider API keys stored locally in your browser, curated + live model lists, **SSE streaming**, formatted markdown output, and persistent **session-based chat** in IndexedDB grounded in your profile, routine, and last 14 days of logs.
- **Profile & Backup:** Height, weight (with `kg ↔ lb` conversion), age, sex, goal, experience, medical issues, injuries, diet, allergies, equipment, editable daily targets, and one-click JSON export/import.

## Safety Notice

- Get a doctor's clearance before training with a serious medical condition.
- Stop and seek medical help for chest pain, fainting, or unusual breathlessness.
- Treat AI answers as suggestions, not medical advice.

## Tech Stack

React 18 · TypeScript · Vite · Tailwind CSS · Dexie (IndexedDB) · Recharts · Lucide Icons · `vite-plugin-pwa` · Vitest

## Local Development

```bash
npm install
npm run dev       # Start local dev server
npm test          # Run Vitest unit & integration suite
npm run build     # Type-check and build production PWA to dist/
```

## Deploy to Your Phone (Free)

1. Push this repo to GitHub.
2. Import `rahul-1809/PersonalGYMAssist` into **Vercel** or **Netlify**:
   - Build command: `npm run build`
   - Output directory: `dist`
3. Open the deployed URL on your phone and tap **Add to Home Screen** to install it as a standalone PWA.

## Data Privacy

All workout logs, food logs, body weight entries, routines, and chat sessions are stored locally in IndexedDB inside your browser. API keys are saved only in `localStorage` and sent directly to your chosen provider endpoint.
