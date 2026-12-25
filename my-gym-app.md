# My Gym App (Personal Use)

## Purpose
A simple web app, used on my phone, to plan workouts, log what I did, track food and get feedback based on my own data. One user: me.

## Features

### 1. Profile (entered once, editable)
- Height, weight, age, sex
- Goal: _muscle gain / fat loss / strength / general fitness_
- Experience: beginner / mid / experienced
- Medical issues and injuries
- Diet: veg / non-veg / eggetarian / vegan, plus allergies
- Days per week, time per session, available equipment

### 2. Workout routine
- If I have a routine, the app follows it.
- Otherwise it suggests one based on my profile.
- Suggestions are changed only when I accept them.

### 3. Daily workout log
- Date, exercise, sets, reps, weight, notes
- Shows last session's numbers for each exercise

### 4. Food log
- Food, quantity, calories, protein
- Saved meals and "repeat yesterday"
- Daily totals against my targets

### 5. Feedback
- Missing muscle groups or too few rest days
- Lifts that have stalled
- Protein or calories consistently off target

### 6. Ask
- Questions answered by an AI model using my profile and recent logs

## Safety rules
- Get a doctor's clearance before training with a serious medical condition.
- Stop and get medical help for chest pain, fainting or unusual breathlessness.
- Treat AI answers as suggestions, not medical advice.

## Screens
1. **Today**: planned workout and food totals
2. **Log**: workout and food entry
3. **Progress**: weight, lifts, protein and calories over time
4. **Ask**: questions and feedback
5. **Profile**: my details and routine

## Data to store
| Record | Fields |
|---|---|
| Profile | details listed in section 1 |
| Routine | day, exercise, sets, reps |
| Workout log | date, exercise, sets, reps, weight, notes |
| Food log | date, food, quantity, calories, protein |
| Body weight | date, weight |

## Build order
1. Profile, routine and workout log
2. Food log
3. Progress and rule-based warnings
4. AI "Ask" feature

## Not needed
Social features, payments, smartwatch support, camera form checking, photo food recognition.
