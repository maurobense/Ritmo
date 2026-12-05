import {dailyMacroTargets} from './macro-plan.js?v=54';
const zero = () => ({ calories: 0, protein: 0, carbs: 0, fat: 0 });
const scale = (nutrition, factor) => Object.fromEntries(Object.keys(zero()).map(key => [key, Math.round(nutrition[key] * factor * 100) / 100]));
const sum = items => items.reduce((total, item) => {
  for (const key of Object.keys(total)) total[key] += item[key];
  return total;
}, zero());

export const canKeep = (path, method) => ['POST', 'PUT', 'DELETE'].includes(method) &&
  /^(meals(?:\/batch|\/[0-9a-f-]+)?|(?:live-workouts|workouts|cardio)(?:\/[0-9a-f-]+)?|(?:steps|water|water-goals|weights|wellness|goals)\/\d{4}-\d{2}-\d{2}|profile)$/.test(path);

export function originalRecord(path, day, progress) {
  const [kind, id] = path.split('/');
  if (kind === 'meals') return day?.meals.find(row => row.id === id) ?? null;
  if (['workouts', 'live-workouts', 'cardio'].includes(kind)) return day?.workouts.find(row => row.id === id) ?? null;
  if (kind === 'weights') return progress?.weights.find(row => row.day === id) ?? null;
  if (kind === 'steps') return day?.day === id ? day.steps : null;
  if (kind === 'water') return day?.day === id ? day.water ?? null : null;
  if (kind === 'water-goals') return day?.waterGoal?.day === id ? day.waterGoal : null;
  if (kind === 'wellness') return day?.day === id ? day.wellness : null;
  if (kind === 'goals') return day?.goal?.day === id ? day.goal : null;
  if (kind === 'profile') return day?.heightCm ? { id: 1, heightCm: day.heightCm } : null;
  return null;
}

export function operationDay(path, payload, selectedDay) {
  return payload?.day ?? (Array.isArray(payload) ? payload[0]?.day : null) ??
    (/^(steps|water|water-goals|weights|wellness|goals)\//.test(path) ? path.split('/')[1] : selectedDay);
}

export function operationLabel(path, payload) {
  if (path.startsWith('meals')) return Array.isArray(payload) ? `Comida · ${payload.length} ítems` : 'Comida';
  return ({ workouts: 'Entrenamiento', 'live-workouts': 'Entrenamiento', cardio: 'Cardio', steps: 'Pasos',
    water: 'Agua', 'water-goals':'Meta de agua', weights: 'Peso corporal', wellness: 'Wellness', goals: 'Objetivos', profile: 'Altura' })[path.split('/')[0]];
}

export function mealView(input, id, catalog, previous) {
  let source;
  if (input.source === 'manual') source = input;
  if (input.source === 'original') source = previous;
  if (input.source === 'food') source = catalog.foods.find(row => row.id === input.sourceId);
  if (input.source === 'recipe') {
    const recipe = catalog.recipes.find(row => row.id === input.sourceId);
    if (recipe) source = { ...recipe, referenceAmount: 1, unit: 'porción',
      ingredients: recipe.ingredients.map(ingredient => ({ ...ingredient.food, id: ingredient.id,
        quantity: ingredient.quantity / recipe.servings })) };
  }
  if (!source) throw new Error('Abrí este alimento con conexión antes de cargarlo sin internet.');
  let nutrition = source.nutrition;
  let ingredients = source.ingredients ?? [];
  if (input.ingredientAmounts && ingredients.length) {
    ingredients = ingredients.map(ingredient => ({ ...ingredient,
      quantity: input.ingredientAmounts[ingredient.id] ?? ingredient.quantity }));
    nutrition = sum(ingredients.map(ingredient => scale(ingredient.nutrition, ingredient.quantity / ingredient.referenceAmount)));
  }
  return { ...source, id, day: input.day, mealType: input.mealType, quantity: input.quantity,
    referenceAmount: source.referenceAmount, unit: source.unit, ingredients, nutrition,
    total: scale(nutrition, input.quantity / source.referenceAmount), pending: true };
}

function workoutView(input, id, catalog, cardio) {
  const activity = cardio ? catalog.cardioActivities[input.activity] : null;
  const exercises = (input.exercises ?? []).map((exercise, index) => {
    const sets = exercise.completedSets;
    const last = sets?.findLast(set => set.loadKg != null || set.loadPlates != null);
    return { ...exercise, id: `${id}-${index}`, completedSets: sets ?? [], sets: sets?.length ?? exercise.sets,
      reps: sets?.length ? Math.min(...sets.map(set => set.reps)) : exercise.reps,
      loadKg: last?.loadKg ?? exercise.loadKg ?? null, loadPlates: last?.loadPlates ?? exercise.loadPlates ?? null };
  });
  const mets = { light: 3, moderate: 3.5, hard: 6 };
  const effort = exercises.length ? exercises.reduce((total, exercise) =>
    total + (mets[exercise.effort ?? input.effort] ?? 3.5) * exercise.sets, 0) / exercises.reduce((total, exercise) => total + exercise.sets, 0) : 0;
  const met = cardio ? activity.met[input.effort] : effort;
  return { ...input, id, name: cardio ? activity.name : input.name, routineId: input.routineId ?? null,
    cardioActivity: cardio ? input.activity : null, distanceKm: input.distanceKm ?? null,
    calories: cardio&&input.reportedCalories!=null?input.reportedCalories:Math.max(0, Math.round((((cardio?input.averageMet:null)??met) - 1) * 3.5 * input.weightKg * input.minutes / 200)), exercises, pending: true };
}

export function applyPending(day, operations, catalog) {
  const result = structuredClone(day);
  for (const op of operations) {
    const [kind, id] = op.path.split('/');
    if (kind === 'profile') result.heightCm = op.payload.heightCm;
    if (op.day !== day.day) continue;
    const payload = op.payload;
    if (kind === 'steps') result.steps = { day: op.day, ...payload };
    if (kind === 'water') { result.water = { day: op.day, ...payload }; result.waterTargetMl = payload.targetMl; }
    if (kind === 'water-goals') result.waterGoal = {day:op.day,...payload};
    if (kind === 'wellness') result.wellness = { ...result.wellness, day: op.day, ...payload };
    if (kind === 'weights') result.weightKg = payload.weightKg;
    if (kind === 'goals') result.goal = { ...payload, day: op.day,
      baseCalories: payload.maintenanceCalories + (payload.mode === 'lose' ? -payload.adjustment : payload.mode === 'gain' ? payload.adjustment : 0) };
    if (['workouts', 'live-workouts', 'cardio'].includes(kind)) {
      result.workouts = result.workouts.filter(row => row.id !== id);
      if (op.method !== 'DELETE') result.workouts.push(workoutView(payload, id ?? op.id, catalog, kind === 'cardio'));
    }
    if (kind === 'meals') {
      const previous = result.meals.find(row => row.id === id);
      result.meals = result.meals.filter(row => row.id !== id);
      if (op.method !== 'DELETE') {
        const items = Array.isArray(payload) ? payload : [payload];
        result.meals.push(...items.map((input, index) => mealView(input, id && id !== 'batch' ? id : `${op.id}-${index}`, catalog, previous)));
      }
    }
  }
  result.consumed = sum(result.meals.map(meal => meal.total));
  const goal = result.goal;
  result.burned = result.workouts.reduce((total, workout) => total + workout.calories, 0);
  const credited = Math.round(result.burned * (goal?.exerciseCredit ?? 100) / 100);
  result.credited = goal ? credited : null;
  const walkingSteps = result.workouts.reduce((total, workout) =>
    total + (catalog.cardioActivities[workout.cardioActivity]?.stepsPerMinute ?? 0) * workout.minutes, 0);
  const steps = Math.max(0, (result.steps?.totalSteps ?? 0) - walkingSteps);
  const waterGoal = result.waterGoal ?? {baseMl:2000,trainingHourMl:500,thousandStepsMl:25};
  const trainingWater = Math.min(2000,Math.round(result.workouts.reduce((total,workout)=>total+workout.minutes,0)*waterGoal.trainingHourMl/60));
  const stepsWater = Math.min(1000,Math.round(steps*waterGoal.thousandStepsMl/1000));
  result.waterTarget = {baseMl:waterGoal.baseMl,trainingMl:trainingWater,stepsMl:stepsWater,totalMl:waterGoal.baseMl+trainingWater+stepsWater};
  result.waterTargetMl=result.waterTarget.totalMl;
  result.stepCalories = result.steps && result.weightKg ? Math.round(steps * result.weightKg * 0.00035) : null;
  result.stepCredited = Math.round((result.stepCalories ?? 0) * (goal?.stepCredit ?? 50) / 100);
  result.budget = goal ? goal.baseCalories + credited + result.stepCredited : null;
  result.macroTargets = dailyMacroTargets(result);
  result.remaining = goal ? result.budget - result.consumed.calories : null;
  const strength = result.workouts.filter(workout => !workout.cardioActivity).reduce((total, workout) => total + workout.calories, 0);
  const strengthCredit = goal ? Math.round(strength * goal.exerciseCredit / 100) : null;
  result.activity = { strengthCalories: strength, cardioCalories: result.burned - strength,
    strengthCredit, cardioCredit: goal ? credited - strengthCredit : null, walkingSteps: result.steps ? steps : null };
  return result;
}
