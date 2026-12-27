import type { Profile } from '../types';

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function suggestTargets(profile: Profile): { calories: number; proteinGrams: number } {
  const weightKg = profile.weightKg > 0 ? clamp(profile.weightKg, 25, 300) : 70;
  const heightCm = profile.heightCm > 0 ? clamp(profile.heightCm, 100, 250) : 170;
  const age = profile.age > 0 ? clamp(profile.age, 12, 100) : 25;

  const sexOffset = profile.sex === 'female' ? -161 : profile.sex === 'male' ? 5 : -78;
  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + sexOffset;

  const activityMultiplier =
    profile.daysPerWeek <= 2 ? 1.375 : profile.daysPerWeek <= 4 ? 1.55 : profile.daysPerWeek <= 6 ? 1.725 : 1.8;

  const tdee = bmr * activityMultiplier;

  const goalAdjustment =
    profile.goal === 'muscle gain'
      ? 250
      : profile.goal === 'fat loss'
        ? -400
        : profile.goal === 'strength'
          ? 100
          : 0;

  const calories = clamp(Math.round((tdee + goalAdjustment) / 10) * 10, 1200, 6000);
  const proteinPerKg = profile.goal === 'general fitness' ? 1.4 : 1.8;
  const proteinGrams = Math.max(50, Math.round(weightKg * proteinPerKg));

  return { calories, proteinGrams };
}
