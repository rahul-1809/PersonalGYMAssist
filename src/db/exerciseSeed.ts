import type { Exercise } from '../types';

export const EXERCISE_SEED: Exercise[] = [
  // Chest
  { id: 'bench-press', name: 'Barbell Bench Press', muscleGroup: 'chest', equipment: 'barbell' },
  { id: 'incline-db-press', name: 'Incline Dumbbell Press', muscleGroup: 'chest', equipment: 'dumbbells' },
  { id: 'db-bench-press', name: 'Dumbbell Bench Press', muscleGroup: 'chest', equipment: 'dumbbells' },
  { id: 'chest-press-machine', name: 'Chest Press Machine', muscleGroup: 'chest', equipment: 'machine' },
  { id: 'cable-fly', name: 'Cable Chest Fly', muscleGroup: 'chest', equipment: 'cable' },
  { id: 'pec-dec-fly', name: 'Pec Dec Fly', muscleGroup: 'chest', equipment: 'machine' },
  { id: 'push-up', name: 'Push-Up', muscleGroup: 'chest', equipment: 'bodyweight' },

  // Back
  { id: 'barbell-row', name: 'Barbell Row', muscleGroup: 'back', equipment: 'barbell' },
  { id: 'db-row', name: 'One-Arm Dumbbell Row', muscleGroup: 'back', equipment: 'dumbbells' },
  { id: 'lat-pulldown', name: 'Lat Pulldown', muscleGroup: 'back', equipment: 'cable' },
  { id: 'seated-cable-row', name: 'Seated Cable Row', muscleGroup: 'back', equipment: 'cable' },
  { id: 't-bar-row', name: 'T-Bar Row', muscleGroup: 'back', equipment: 'machine' },
  { id: 'pull-up', name: 'Pull-Up', muscleGroup: 'back', equipment: 'bodyweight' },
  { id: 'inverted-row', name: 'Bodyweight Row', muscleGroup: 'back', equipment: 'bodyweight' },

  // Legs
  { id: 'barbell-squat', name: 'Barbell Squat', muscleGroup: 'legs', equipment: 'barbell' },
  { id: 'romanian-deadlift', name: 'Romanian Deadlift', muscleGroup: 'legs', equipment: 'barbell' },
  { id: 'goblet-squat', name: 'Goblet Squat', muscleGroup: 'legs', equipment: 'dumbbells' },
  { id: 'db-rdl', name: 'Dumbbell Romanian Deadlift', muscleGroup: 'legs', equipment: 'dumbbells' },
  { id: 'walking-lunge', name: 'Dumbbell Lunge', muscleGroup: 'legs', equipment: 'dumbbells' },
  { id: 'leg-press', name: 'Leg Press', muscleGroup: 'legs', equipment: 'machine' },
  { id: 'leg-curl', name: 'Hamstring Curl Machine', muscleGroup: 'legs', equipment: 'machine' },
  { id: 'leg-extension', name: 'Leg Extension', muscleGroup: 'legs', equipment: 'machine' },
  { id: 'seated-calf-raise', name: 'Seated Calf Raises', muscleGroup: 'legs', equipment: 'machine' },
  { id: 'bodyweight-squat', name: 'Bodyweight Squat', muscleGroup: 'legs', equipment: 'bodyweight' },

  // Shoulders
  { id: 'overhead-press', name: 'Barbell Overhead Press', muscleGroup: 'shoulders', equipment: 'barbell' },
  { id: 'db-shoulder-press', name: 'Dumbbell Shoulder Press', muscleGroup: 'shoulders', equipment: 'dumbbells' },
  { id: 'lateral-raise', name: 'Dumbbell Lateral Raise', muscleGroup: 'shoulders', equipment: 'dumbbells' },
  { id: 'face-pull', name: 'Cable Face Pull', muscleGroup: 'shoulders', equipment: 'cable' },
  { id: 'rear-delt-fly', name: 'Rear Delt Fly', muscleGroup: 'shoulders', equipment: 'machine' },
  { id: 'pike-push-up', name: 'Pike Push-Up', muscleGroup: 'shoulders', equipment: 'bodyweight' },

  // Arms
  { id: 'barbell-curl', name: 'Barbell Curl', muscleGroup: 'arms', equipment: 'barbell' },
  { id: 'db-curl', name: 'Dumbbell Bicep Curl', muscleGroup: 'arms', equipment: 'dumbbells' },
  { id: 'hammer-curl', name: 'Hammer Curls', muscleGroup: 'arms', equipment: 'dumbbells' },
  { id: 'tricep-pushdown', name: 'Cable Tricep Pushdown', muscleGroup: 'arms', equipment: 'cable' },
  { id: 'db-overhead-ext', name: 'Dumbbell Tricep Extension', muscleGroup: 'arms', equipment: 'dumbbells' },
  { id: 'bench-dip', name: 'Bench Dip', muscleGroup: 'arms', equipment: 'bodyweight' },

  // Core
  { id: 'plank', name: 'Plank', muscleGroup: 'core', equipment: 'bodyweight' },
  { id: 'dead-bug', name: 'Dead Bug', muscleGroup: 'core', equipment: 'bodyweight' },
  { id: 'cable-crunch', name: 'Cable Crunch', muscleGroup: 'core', equipment: 'cable' },
  { id: 'db-russian-twist', name: 'Dumbbell Russian Twist', muscleGroup: 'core', equipment: 'dumbbells' },
];
