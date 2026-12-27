export type Goal = 'muscle gain' | 'fat loss' | 'strength' | 'general fitness';
export type Experience = 'beginner' | 'mid' | 'experienced';
export type Diet = 'veg' | 'non-veg' | 'eggetarian' | 'vegan';
export type Sex = 'male' | 'female' | 'other';
export type Unit = 'kg' | 'lb';
export type Equipment = 'barbell' | 'dumbbells' | 'cable' | 'machine' | 'bodyweight';
export type MuscleGroup = 'chest' | 'back' | 'legs' | 'shoulders' | 'arms' | 'core';

export interface RoutineItem {
  id: string;
  exerciseId: string;
  sets: number;
  reps: string;
}

export interface RoutineDay {
  id: string;
  name: string;
  items: RoutineItem[];
}

export interface Profile {
  id: 'me';
  name: string;
  heightCm: number;
  weightKg: number;
  age: number;
  sex: Sex;
  goal: Goal;
  experience: Experience;
  medicalIssues: string;
  injuries: string;
  diet: Diet;
  allergies: string;
  daysPerWeek: number;
  timePerSession: number;
  availableEquipment: Equipment[];
  unit: Unit;
  calorieTarget: number;
  proteinTarget: number;
  stepTarget?: number;
  routine: RoutineDay[];
  updatedAt: string;
}

export interface Exercise {
  id: string;
  name: string;
  muscleGroup: MuscleGroup;
  equipment: Equipment;
  isCustom?: boolean;
}

export interface WorkoutSet {
  id?: number;
  date: string; // YYYY-MM-DD
  exerciseId: string;
  setNumber: number;
  reps: number;
  weight: number;
  isWarmup: boolean;
  notes: string;
  createdAt: string;
}

export interface FoodEntry {
  id?: number;
  date: string; // YYYY-MM-DD
  food: string;
  quantity: string;
  calories: number;
  proteinGrams: number;
  createdAt: string;
}

export interface SavedMeal {
  id?: number;
  name: string;
  quantity: string;
  calories: number;
  proteinGrams: number;
}

export interface BodyWeightEntry {
  id?: number;
  date: string; // YYYY-MM-DD
  weight: number;
}

export interface StepEntry {
  date: string; // YYYY-MM-DD (primary key - one entry per day)
  steps: number;
  updatedAt: string;
}

export interface FeedbackWarning {
  id: string;
  category: 'balance' | 'rest' | 'stall' | 'nutrition';
  severity: 'info' | 'warning';
  title: string;
  detail: string;
}

export interface StreakStats {
  workoutWeekStreak: number;
  bestWorkoutWeekStreak: number;
  workoutsThisWeek: number;
  foodDayStreak: number;
  bestFoodDayStreak: number;
  isActiveToday: boolean;
}

export type AiProviderId = 'gemini' | 'openai' | 'claude' | 'groq' | 'custom';

export interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
}

export interface ChatSession {
  id: string;
  title: string;
  provider: AiProviderId;
  model: string;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface BackupPayload {
  version: 1;
  exportedAt: string;
  tables: {
    profile: Profile[];
    exercises: Exercise[];
    workoutSets: WorkoutSet[];
    foodEntries: FoodEntry[];
    savedMeals: SavedMeal[];
    bodyWeights: BodyWeightEntry[];
    stepLogs?: StepEntry[];
    chatSessions?: ChatSession[];
  };
}
