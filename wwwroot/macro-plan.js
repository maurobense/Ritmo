export const macroCalories = ({ protein = 0, carbs = 0, fat = 0 }) =>
  4 * protein + 4 * carbs + 9 * fat;
export const baseCalories = (goal) =>
  goal.maintenanceCalories +
  (goal.mode === "lose"
    ? -goal.adjustment
    : goal.mode === "gain"
      ? goal.adjustment
      : 0);
export const macrosMatch = (calories, macros) =>
  Number.isFinite(calories) &&
  calories > 0 &&
  ["protein", "carbs", "fat"].every(
    (key) => Number.isFinite(macros[key]) && macros[key] >= 0,
  ) &&
  Math.abs(macroCalories(macros) - calories) <= 0.050000001;
export function fitMacros(calories, { protein, carbs, fat }) {
  if (
    !Number.isInteger(calories) ||
    calories <= 0 ||
    ![protein, carbs, fat].every(
      (value) => Number.isFinite(value) && value >= 0,
    )
  )
    return null;
  const energy = macroCalories({ protein, carbs, fat });
  if (energy <= 0) return null;
  if (protein + carbs === 0)
    return {
      calories,
      protein: 0,
      carbs: 0,
      fat: Math.round((calories / 9) * 100) / 100,
    };
  let fatUnits = Math.round((fat * calories * 100) / energy / 4) * 4;
  fatUnits = Math.max(
    0,
    Math.min(fatUnits, Math.floor((calories * 100) / 36) * 4),
  );
  const remainingUnits = (calories * 100 - 9 * fatUnits) / 4;
  const proteinUnits = Math.round(
    (remainingUnits * protein) / (protein + carbs),
  );
  return {
    calories,
    protein: proteinUnits / 100,
    carbs: (remainingUnits - proteinUnits) / 100,
    fat: fatUnits / 100,
  };
}
export const dailyMacroTargets = (day) =>
  day.goal
    ? fitMacros(
        Number.isFinite(day.budget) ? day.budget : day.goal.baseCalories,
        day.goal,
      )
    : null;
export const macroTargetFormat = new Intl.NumberFormat("es-UY", {
  maximumFractionDigits: 2,
}).format;
