import { badge, button, dateName, e, effort, effortMet, fmt, icon, iconButton, integer, intro, macros, meals, modes, units, weekdays } from './views.js?v=54';
import { measurements } from './exercise-measures.js?v=54';
import { searchFoods } from './food-search.js?v=54';
import {quickLibraryItems} from './library.js?v=54';
import {fitDialogToViewport} from './workout-navigation.js?v=54';
import {baseCalories,macroCalories,fitMacros,macrosMatch,macroTargetFormat} from './macro-plan.js?v=54';

const foodMatches = (results, attribute) => results.slice(0, 8).map(({item,approximate}) =>
  `<button type="button" class="button food-search-result" ${attribute}="${e(item.id)}"><span><strong>${e(item.name)}</strong>${item.unit?`<small>${fmt(item.referenceAmount)} ${e(item.unit)} de referencia</small>`:''}</span>${approximate?'<span class="search-near">Similar</span>':''}</button>`).join('');

export const text = (label, name, value = '', placeholder = '', { required = true } = {}) => `<label class="field"><span>${label}</span>
  <input name="${name}" value="${e(value)}" placeholder="${e(placeholder)}" maxlength="120" ${required ? 'required' : ''}></label>`;
export const number = (label, name, value, { min = 0, max = 10000, step = '0.01', required = true, placeholder = '' } = {}) =>
  `<label class="field"><span>${label}</span><input type="number" inputmode="${step === '1' ? 'numeric' : 'decimal'}"
  name="${name}" min="${min}" max="${max}" step="${step}" value="${e(value)}" placeholder="${e(placeholder)}" ${required ? 'required' : ''}></label>`;
export const select = (label, name, options, value) => `<label class="field"><span>${label}</span><select name="${name}" aria-label="${e(label)}" required>
  ${Object.entries(options).map(([key, caption]) => `<option value="${e(key)}" ${key === value ? 'selected' : ''}>${e(caption)}</option>`).join('')}</select></label>`;
const amount = (label, name, value) => number(label, name, value, { min: .01 });
export const weight = (value, placeholder = '') => number('Peso corporal (kg)', 'weightKg', value,
  { min: 1, max: 650, placeholder });
const value = (scope, name) => (scope.elements ? scope.elements.namedItem(name) : scope.querySelector(`[name="${name}"]`))?.value ?? '';
const numeric = (form, name) => Number(value(form, name));
const names = list => Object.fromEntries(list.map(item => [item.id, item.name]));
const byId = (list, id) => list.find(item => item.id === id);
const estimate = (symbol, label) => `<div class="estimate"><span>${icon(symbol)}${label}</span><strong data-estimate>—</strong></div>`;

function nutritionFields(nutrition) {
  return `<fieldset class="macro-inputs"><legend>Valores por cantidad de referencia</legend><div class="fields-4">
    ${number('Energía (kcal)', 'calories', nutrition?.calories, { max: 100000 })}
    ${macros.map(([key, label]) => number(`${label} (g)`, key, nutrition?.[key] ?? 0)).join('')}</div></fieldset>`;
}

function readNutrition(form) {
  return Object.fromEntries(['calories', ...macros.map(([key]) => key)].map(key => [key, numeric(form, key)]));
}

function nutritionValue(nutrition, factor) {
  if (!nutrition || !Number.isFinite(factor) || factor <= 0) return '—';
  return `${integer(nutrition.calories * factor)} kcal · ${macros.map(([key, , short]) => `${short} ${fmt(nutrition[key] * factor)} g`).join(' · ')}`;
}

function foodEditor(food) {
  return {
    title: food ? 'Editar alimento' : 'Nuevo alimento',
    copy: 'Usá los datos de la etiqueta para la cantidad que indiques.',
    fields: `${text('Nombre', 'name', food?.name, 'Ej. Avena')}
      <div class="fields-2">${amount('Cantidad de referencia', 'referenceAmount', food?.referenceAmount ?? 100)}
      ${select('Unidad', 'unit', units, food?.unit ?? 'g')}</div>${nutritionFields(food?.nutrition)}`,
    read: form => ({ name: value(form, 'name'), referenceAmount: numeric(form, 'referenceAmount'),
      unit: value(form, 'unit'), nutrition: readNutrition(form) }),
  };
}

function mealEditor(day, catalog, entry, data) {
  const sources = {};
  if (entry) sources.original = 'Mantener valores registrados';
  if (catalog.foods.length) sources.food = 'Biblioteca de alimentos';
  if (catalog.recipes.length) sources.recipe = 'Mis recetas';
  sources.manual = 'Carga manual';
  const initialSource = entry ? 'original' : data.source ?? Object.keys(sources)[0];
  const ingredientFields = (ingredients, servings = 1) => ingredients?.length ? `<details class="meal-ingredients" open>
    <summary>Cantidades por porción</summary><div class="form-grid">
    ${ingredients.map(item => {
      const food = item.food ?? item;
      const quantity = Math.round(item.quantity / servings * 10000) / 10000;
      return `<div data-ingredient-id="${e(item.id)}">${number(`${e(food.name)} (${e(food.unit)})`, 'ingredientAmount', quantity,
        { max: 1000000, step: '0.0001' })}</div>`;
    }).join('')}
    <p class="hint">Podés poner 0 si no comiste un ingrediente. Los cambios se guardan en este registro.</p>
    </div></details>` : '';
  const recipeFields = selectedId => {
    const recipe = byId(catalog.recipes, selectedId);
    return recipe ? ingredientFields(recipe.ingredients, recipe.servings) : '';
  };
  const sourceFields = (source, selectedId) => {
    if (source === 'original') return `<p class="hint">${e(entry.name)} · Referencia de ${fmt(entry.referenceAmount)} ${e(entry.unit)}</p>
      ${ingredientFields(entry.ingredients)}`;
    if (source === 'manual') return `${text('Nombre', 'name', entry?.name, 'Ej. Tostadas con queso')}
      <div class="fields-2">${amount('Cantidad de referencia', 'referenceAmount', entry?.referenceAmount ?? 1)}
      ${select('Unidad', 'unit', units, entry?.unit ?? 'porción')}</div>${nutritionFields(entry?.nutrition)}`;
    const list = source === 'food' ? catalog.foods : catalog.recipes;
    const search = `<div class="meal-search">
      <label class="field"><span>${source === 'food' ? 'Buscar alimento' : 'Buscar receta'}</span><input type="search" data-meal-search
      placeholder="${source === 'food' ? 'Ej. pollo o tomate' : 'Nombre de la receta'}" autocomplete="off"></label>
      <small class="hint">Podés buscar sin tildes o con una parte del nombre.</small>
      <div class="meal-matches" data-meal-matches aria-live="polite" hidden></div></div>`;
    const quick=quickLibraryItems(data.accountId,source,list);
    const picks=quick.length?`<div class="meal-quick-picks"><span class="field-label">A mano</span>${foodMatches(quick.map(item=>({item,approximate:false})),'data-meal-pick')}</div>`:'';
    return search + picks + select(source === 'food' ? 'Alimento' : 'Receta', 'sourceId', { '': 'Seleccioná una opción', ...names(list) }, selectedId ?? '')
      + (source === 'recipe' ? `<div data-recipe-fields>${recipeFields(selectedId)}</div>` : '');
  };
  const ingredientAmounts = row => {
    const fields = [...row.querySelectorAll('[data-ingredient-id]')];
    const changed = fields.some(field => {
      const input = field.querySelector('input');
      return input.value !== '' && Number(input.value) !== Number(input.defaultValue);
    });
    return changed ? Object.fromEntries(fields.map(field => [field.dataset.ingredientId, numeric(field, 'ingredientAmount')])) : null;
  };
  const getReference = row => {
    const source = value(row, 'source');
    if (source === 'manual') return { referenceAmount: numeric(row, 'referenceAmount'), unit: value(row, 'unit'), nutrition: readNutrition(row) };
    const item = source === 'original' ? entry : byId(source === 'food' ? catalog.foods : catalog.recipes, value(row, 'sourceId'));
    if (!item || source === 'food') return item;
    const amounts = ingredientAmounts(row);
    const nutrition = amounts ? Object.fromEntries(['calories', ...macros.map(([key]) => key)].map(key => [key,
      item.ingredients.reduce((sum, ingredient) => {
        const food = ingredient.food ?? ingredient;
        return sum + food.nutrition[key] * amounts[ingredient.id] / food.referenceAmount;
      }, 0),
    ])) : item.nutrition;
    return { referenceAmount: source === 'recipe' ? 1 : item.referenceAmount, unit: source === 'recipe' ? 'porción' : item.unit, nutrition };
  };
  const rowMarkup = preselected => {
    const source = preselected ? initialSource : Object.keys(sources)[0];
    const selectedId = preselected ? data.sourceId : undefined;
    const quantity = entry?.quantity ?? (source === 'food' ? byId(catalog.foods, selectedId)?.referenceAmount : 1);
    return `<div class="nested-row" data-meal-item><div class="nested-top">${select('Agregar desde', 'source', sources, source)}
      ${entry ? '' : removeRow('Quitar ítem')}</div><div class="form-grid" data-source-fields>${sourceFields(source, selectedId)}</div>
      <div class="fields-2">${number('Cantidad consumida', 'quantity', quantity, { min: .01, step: '0.0001' })}</div><p class="hint" data-item-estimate></p></div>`;
  };
  return {
    title: entry ? 'Editar ítem' : 'Registrar comida', copy: dateName(day),
    focusHeading: true,
    fields: `${select('¿En qué comida?', 'mealType', Object.fromEntries(Object.entries(meals).map(([k, v]) => [k, v.name])), entry?.mealType ?? data.meal ?? 'breakfast')}
      ${entry ? rowMarkup(true) : repeatFields([true], rowMarkup, 'Agregar otro ítem')}
      ${estimate('utensils', 'Total de este registro')}`,
    init: form => {
      form.classList.add('meal-form');
      const update = () => {
        const total = { calories: 0, protein: 0, carbs: 0, fat: 0 };
        let ready = true;
        for (const row of form.querySelectorAll('[data-meal-item]')) {
          const reference = getReference(row);
          const factor = numeric(row, 'quantity') / reference?.referenceAmount;
          row.querySelector('[data-item-estimate]').textContent = nutritionValue(reference?.nutrition, factor);
          row.querySelector('[name="quantity"]').closest('label').firstElementChild.textContent = reference?.unit
            ? `Cantidad consumida (${reference.unit})` : 'Cantidad consumida';
          if (reference?.nutrition && Number.isFinite(factor) && factor > 0) {
            for (const key of Object.keys(total)) total[key] += reference.nutrition[key] * factor;
          } else ready = false;
        }
        form.querySelector('[data-estimate]').textContent = ready ? nutritionValue(total, 1) : '—';
      };
      const search = input => {
        const row = input.closest('[data-meal-item]');
        const matches = row.querySelector('[data-meal-matches]');
        const query = input.value.trim();
        matches.hidden = !query.length;
        if (!query.length) return;
        const list = value(row, 'source') === 'food' ? catalog.foods : catalog.recipes;
        const items = searchFoods(list, query);
        matches.innerHTML = items.length ? foodMatches(items,'data-meal-pick') +
          (items.length > 8 ? '<p class="hint">Mostrando los 8 más cercanos. Escribí un poco más para afinar.</p>' : '')
          : '<p class="hint" role="status">Sin coincidencias. Probá con otro nombre.</p>';
      };
      form.addEventListener('click', event => {
        const pick = event.target.closest('[data-meal-pick]');
        if (!pick) return;
        const row = pick.closest('[data-meal-item]');
        const source = row.querySelector('[name="sourceId"]');
        source.value = pick.dataset.mealPick;
        source.dispatchEvent(new Event('change', { bubbles: true }));
        row.querySelector('[data-meal-search]').value = '';
        row.querySelector('[data-meal-matches]').hidden = true;
        row.querySelector('[name="quantity"]').focus();
      });
      form.addEventListener('change', event => {
        const row = event.target.closest('[data-meal-item]');
        if (!row) return;
        if (event.target.name === 'source') {
          row.querySelector('[data-source-fields]').innerHTML = sourceFields(event.target.value);
        }
        if (event.target.name === 'sourceId') {
          const details = row.querySelector('[data-recipe-fields]');
          if (details) details.innerHTML = recipeFields(event.target.value);
        }
        if (event.target.name === 'source' || event.target.name === 'sourceId')
          row.querySelector('[name="quantity"]').value = getReference(row)?.referenceAmount ?? '';
        update();
      });
      form.addEventListener('input', event => {
        if (event.target.hasAttribute('data-meal-search')) search(event.target);
        else update();
      });
      if (entry) update();
      else repeater(form, rowMarkup, update);
    },
    read: form => {
      const items = [...form.querySelectorAll('[data-meal-item]')].map(row => ({
        day, mealType: value(form, 'mealType'), quantity: numeric(row, 'quantity'), source: value(row, 'source'),
        sourceId: value(row, 'sourceId') || null, name: value(row, 'name'), referenceAmount: numeric(row, 'referenceAmount'),
        unit: value(row, 'unit'), nutrition: readNutrition(row), ingredientAmounts: ingredientAmounts(row),
      }));
      return entry ? items[0] : items;
    },
  };
}

function repeater(form, markup, update = () => {}) {
  const list = form.querySelector('[data-rows]');
  const refresh = () => {
    updateMeasurementFields(form);
    list.querySelectorAll('[data-remove-row]').forEach(button => { button.disabled = list.children.length === 1; });
    form.querySelector('[data-add-row]').disabled = list.children.length === 50;
    update();
  };
  form.querySelector('[data-add-row]').addEventListener('click', () => {
    list.insertAdjacentHTML('beforeend', markup());
    refresh();
    list.lastElementChild.querySelector('input, select').focus();
  });
  list.addEventListener('click', event => {
    const control = event.target.closest('[data-remove-row]');
    if (!control || list.children.length <= 1) return;
    const row = control.closest('.nested-row');
    const focus = row.nextElementSibling ?? row.previousElementSibling;
    row.remove();
    refresh();
    focus.querySelector('input, select').focus();
  });
  refresh();
}

function repeatFields(rows, row, addLabel) {
  return `<div class="nested-list" data-rows>${(rows.length ? rows : [undefined]).map(item => row(item)).join('')}</div>
    <button type="button" class="button" data-add-row>${icon('plus')}${addLabel}</button>`;
}

const removeRow = label => `<button type="button" class="icon-button danger-text" data-remove-row aria-label="${label}" title="${label}">${icon('trash')}</button>`;

function recipeEditor(catalog, recipe) {
  const ids=new Set(catalog.foods.map(food=>food.id));
  catalog={...catalog,foods:[...catalog.foods,...(recipe?.ingredients??[]).filter(item=>!ids.has(item.foodId)).map(item=>({...item.food,name:item.food.name+' · en esta receta'}))]};
  if (!catalog.foods.length) return {
    title: 'Nueva receta', copy: 'Primero guardá al menos un alimento para usarlo como ingrediente.',
    fields: '<a class="button primary" href="#nutricion/alimentos" data-action="close">Ir a alimentos</a>', noSubmit: true,
  };
  const row = (ingredient = {}) => `<div class="nested-row"><div class="meal-search"><label class="field"><span>Buscar ingrediente</span><input type="search" data-ingredient-search placeholder="Ej. té, pollo o tomate" autocomplete="off"></label><div class="meal-matches" data-ingredient-matches aria-live="polite" hidden></div></div><div class="nested-top">${select('Ingrediente', 'foodId',
    { '': 'Seleccioná un alimento', ...names(catalog.foods) }, ingredient.foodId ?? '')}${removeRow('Quitar ingrediente')}</div>
    <div class="fields-2">${amount('Cantidad', 'quantity', ingredient.quantity)}<span class="hint" data-unit></span></div></div>`;
  const ingredients = form => [...form.querySelector('[data-rows]').children].map(item => ({
    foodId: item.querySelector('[name="foodId"]').value, quantity: Number(item.querySelector('[name="quantity"]').value),
  }));
  return {
    title: recipe ? 'Editar receta' : 'Nueva receta', copy: 'Agregá las cantidades para toda la preparación.',
    fields: `${text('Nombre de la receta', 'name', recipe?.name, 'Ej. Yogur con avena')}
      ${amount('Porciones que rinde', 'servings', recipe?.servings ?? 1)}
      ${select('Visibilidad','visibility',{private:'Privada',public:'Pública · Recetas de la comunidad'},recipe?.isPublic?'public':'private')}
      <p class="hint">Las privadas se ven en tu biblioteca y podés enviarlas a un amigo. Las públicas se pueden ver y guardar desde la comunidad.</p>
      ${repeatFields(recipe?.ingredients ?? [], row, 'Agregar ingrediente')}${estimate('utensils', 'Por porción')}`,
    init: form => {
      const update = () => {
        const sum = { calories: 0, protein: 0, carbs: 0, fat: 0 };
        const rows = [...form.querySelector('[data-rows]').children];
        ingredients(form).forEach(({ foodId, quantity }, index) => {
          const food = byId(catalog.foods, foodId);
          rows[index].querySelector('[data-unit]').textContent = food ? `Unidad: ${food.unit}` : '';
          if (!food) return;
          Object.keys(sum).forEach(key => { sum[key] += food.nutrition[key] * quantity / food.referenceAmount; });
        });
        form.querySelector('[data-estimate]').textContent = nutritionValue(sum, 1 / numeric(form, 'servings'));
      };
      form.addEventListener('input', update);
      form.addEventListener('input',event=>{
        if(!event.target.matches('[data-ingredient-search]'))return;
        const host=event.target.closest('.nested-row').querySelector('[data-ingredient-matches]');
        host.hidden=!event.target.value.trim();
        if(!host.hidden){const results=searchFoods(catalog.foods,event.target.value);host.innerHTML=results.length?foodMatches(results,'data-ingredient-pick'):'<p class="hint">Sin coincidencias. Probá otro nombre.</p>';}
      });
      form.addEventListener('click',event=>{
        const pick=event.target.closest('[data-ingredient-pick]');if(!pick)return;
        const row=pick.closest('.nested-row');row.querySelector('[name="foodId"]').value=pick.dataset.ingredientPick;
        row.querySelector('[data-ingredient-matches]').hidden=true;row.querySelector('[data-ingredient-search]').value='';
        update();row.querySelector('[name="quantity"]').focus();
      });
      repeater(form, row, update);
    },
    read: form => ({ name: value(form, 'name'), servings: numeric(form, 'servings'), ingredients: ingredients(form), isPublic:value(form,'visibility')==='public' }),
  };
}

function exerciseRow(exercise = {}, isRoutine, legacyEffort) {
  const unit = exercise.loadPlates != null ? 'plates' : 'kg';
  const mode=exercise.measurement??'reps';
  const durationUnit=mode==='time'&&exercise.durationSeconds%60===0?'min':'s';
  const distanceUnit=exercise.distanceMeters>=1000?'km':'m';
  return `<div class="nested-row"><div class="nested-top">${text('Ejercicio', 'exerciseName', exercise.name, 'Ej. Sentadilla')}
    ${removeRow('Quitar ejercicio')}</div><input type="hidden" name="exerciseId" value="${e(exercise.id)}">
    <input type="hidden" name="routineExerciseId" value="${e(exercise.routineExerciseId)}">
    <div class="exercise-target-fields" data-measurement-fields>
      ${select('¿Cómo se mide este ejercicio?', 'measurement', measurements, mode)}
      ${number(mode==='intervals'?'Pasadas':'Series', 'sets', exercise.sets ?? 3, { min: 1, max: 100, step: '1' })}
      <div class="fields-2" data-measure-show="reps">${number('Repeticiones por serie', 'reps', exercise.reps || 10, { min: 1, max: 1000, step: '1' })}
        ${number('Hasta (repeticiones)', 'repsMax', exercise.repsMax, { min: 1, max: 1000, step: '1', required: false, placeholder: 'Opcional' })}</div>
      <div class="fields-2" data-measure-show="time intervals">${number('Duración por serie', 'durationAmount', exercise.durationSeconds==null?'':exercise.durationSeconds/(durationUnit==='min'?60:1), {min:.01,max:86400,step:'any'})}
        ${select('Unidad de tiempo','durationUnit',{s:'Segundos',min:'Minutos'},durationUnit)}</div>
      <div data-measure-show="intervals">${number('Pausa entre pasadas (segundos)','restSeconds',exercise.restSeconds??0,{max:3600,step:'1'})}</div>
      <div class="fields-2" data-measure-show="distance">${number('Distancia por serie','distanceAmount',exercise.distanceMeters==null?'':exercise.distanceMeters/(distanceUnit==='km'?1000:1),{min:.1,max:1000000,step:'any'})}
        ${select('Unidad de distancia','distanceUnit',{m:'Metros',km:'Kilómetros'},distanceUnit)}</div>
      <p class="hint" data-measure-hint></p>
    </div>
    ${isRoutine ? `<label class="superset-link"><input type="checkbox" data-superset-previous> <span><strong>Superserie con el ejercicio anterior</strong><small>Se completan juntos, vuelta por vuelta.</small></span></label>
    <input type="hidden" name="supersetGroup" value="${e(exercise.supersetGroup)}">${text('Notas del ejercicio', 'loadNote', exercise.loadNote, 'Ej. 500 metros o 30 segundos por pasada', { required: false })}` : `<div class="fields-2">${number('Carga', 'load', exercise.loadKg ?? exercise.loadPlates, { max: 2000, required: false, placeholder: 'Opcional' })}
    ${select('Unidad de carga', 'loadUnit', { kg: 'kg', plates: 'Placas' }, unit)}</div>
    ${text('Nota de carga', 'loadNote', exercise.loadNote, 'Ej. Por mancuerna', { required: false })}
    ${select('Esfuerzo del ejercicio', 'exerciseEffort', legacyEffort ? { legacy: `Conservar esfuerzo anterior (${effort[legacyEffort]})`, ...effort }
      : { '': 'Elegí el esfuerzo', ...effort }, exercise.effort ?? (legacyEffort ? 'legacy' : ''))}`}</div>`;
}

function readExercises(form, isRoutine) {
  const rows=[...form.querySelector('[data-rows]').children];
  const result=rows.map(row => {
    const field = name => row.querySelector(`[name="${name}"]`).value;
    const optionalNumber = name => field(name) === '' ? null : Number(field(name));
    const mode=field('measurement');
    const exercise = { name: field('exerciseName'), sets: Number(field('sets')), measurement:mode,
      reps: mode==='reps'?Number(field('reps')):0, repsMax:mode==='reps'?optionalNumber('repsMax'):null,
      durationSeconds:['time','intervals'].includes(mode)?Math.round(Number(field('durationAmount'))*(field('durationUnit')==='min'?60:1)):null,
      restSeconds:mode==='intervals'?Number(field('restSeconds')):null,
      distanceMeters:mode==='distance'?Number(field('distanceAmount'))*(field('distanceUnit')==='km'?1000:1):null };
    if (isRoutine) return { ...exercise, id: field('exerciseId') || null, loadNote: field('loadNote'), supersetGroup:null };
    const load = optionalNumber('load');
    const inPlates = field('loadUnit') === 'plates';
    return { ...exercise, loadKg: inPlates ? null : load, loadPlates: inPlates ? load : null,
      loadNote: field('loadNote'), routineExerciseId: field('routineExerciseId') || null,
      effort: Object.hasOwn(effort, field('exerciseEffort')) ? field('exerciseEffort') : null };
  });
  if(isRoutine) rows.forEach((row,index)=>{
    if(index<1||!row.querySelector('[data-superset-previous]')?.checked)return;
    const group=`superset-${index}`;
    result[index-1].supersetGroup=group;result[index].supersetGroup=group;
  });
  return result;
}

function legacyWorkoutEditor(entry) {
  const row = exercise => exerciseRow(exercise, false, entry.effort);
  return {
    title: 'Editar entrenamiento',
    copy: dateName(entry.day),
    fields: `${text('Nombre de la sesión', 'name', entry.name, 'Ej. Piernas y core')}<div class="fields-2">
      ${number('Duración (min)', 'minutes', entry.minutes, { min: .01, max: 1440, step: 'any' })}${weight(entry.weightKg)}</div>
      <p class="hint">Indicá la duración de toda la sesión, incluidas las pausas.</p>
      ${estimate('flame', 'Calorías activas estimadas')}
      ${repeatFields(entry.exercises, row, 'Agregar ejercicio')}`,
    init: form => {
      const update = () => {
        const minutes = numeric(form, 'minutes');
        const kg = numeric(form, 'weightKg');
        const exercises = readExercises(form, false);
        const sets = exercises.reduce((sum, exercise) => sum + exercise.sets, 0);
        const activeMet = exercises.reduce((sum, exercise) =>
          sum + (effortMet[exercise.effort ?? entry.effort] - 1) * exercise.sets, 0) / sets;
        form.querySelector('[data-estimate]').textContent = minutes > 0 && kg > 0 && Number.isFinite(activeMet)
          ? `${integer(Math.round(activeMet * 3.5 * kg * minutes / 200))} kcal` : '—';
      };
      repeater(form, row, update);
      form.addEventListener('input', update);
    },
    read: form => {
      const exercises = readExercises(form, false);
      return { name: value(form, 'name'), exercises, day: entry.day, minutes: numeric(form, 'minutes'),
        weightKg: numeric(form, 'weightKg'), effort: exercises.some(exercise => !exercise.effort) ? entry.effort : null,
        routineId: entry.routineId };
    },
  };
}

export function routineForDay(catalog, day, id) {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay() || 7;
  return id ? byId(catalog.routines, id) : catalog.routinePlans.find(plan => plan.isActive)?.days.find(day => day.weekday === weekday);
}

function routinePlanEditor(plan, startWithDay) {
  const exercise = item => exerciseRow(item, true);
  const dayOptions = { ...weekdays, unscheduled: 'Sin día fijo' };
  const dayMarkup = (day, index, open) => `<details class="plan-day" data-plan-day ${open ? 'open' : ''}>
    <summary><strong data-day-title>${e(day.name)}</strong></summary><div class="form-grid plan-day-body">
    <input type="hidden" name="dayId" value="${e(day.id)}">
    <div class="fields-2">${text('Nombre del día', 'dayName', day.name, `Ej. Día ${index + 1}`)}
    ${select('Día de la semana', 'weekday', dayOptions, String(day.weekday ?? 'unscheduled'))}</div>
    ${repeatFields(day.exercises ?? [], exercise, 'Agregar ejercicio')}
    <button type="button" class="button subtle danger-text" data-remove-day>${icon('trash')} Quitar día</button></div></details>`;
  return {
    title: startWithDay ? 'Agregar día a la rutina' : plan ? 'Editar rutina' : 'Nueva rutina',
    copy: 'Definí el objetivo de la rutina y organizá sus días. Podés asignar un día de la semana o dejarlo sin día fijo.',
    fields: `${text('Nombre de la rutina', 'name', plan?.name, 'Ej. Rutina semanal')}
      ${text('Objetivo de la rutina (opcional)', 'objective', plan?.objective, 'Ej. Ganar fuerza', { required: false })}
      <div class="form-grid" data-plan-days>${(plan?.days ?? [{ name: 'Día 1', weekday: 1 }]).map((day, index) =>
        dayMarkup(day, index, !startWithDay && index === 0)).join('')}</div><button type="button" class="button" data-add-day>${icon('plus')} Agregar día</button>`,
    initialFocus: startWithDay ? '[data-plan-day]:last-child [name="dayName"]' : undefined,
    init: form => {
      const days = form.querySelector('[data-plan-days]');
      const add = form.querySelector('[data-add-day]');
      const refresh = () => {
        days.querySelectorAll('[data-remove-day]').forEach(control => { control.disabled = days.children.length <= 1; });
        add.disabled = days.children.length >= 50;
        for(const day of days.querySelectorAll('[data-plan-day]')) {
          const rows=[...day.querySelector('[data-rows]').children];
          rows.forEach((row,index)=>{
            const control=row.querySelector('[data-superset-previous]');
            if(!control)return;
            control.disabled=index===0;
            if(index===0)control.checked=false;
            else {
              const current=row.querySelector('[name="supersetGroup"]')?.value;
              const previous=rows[index-1].querySelector('[name="supersetGroup"]')?.value;
              if(current&&current===previous)control.checked=true;
            }
          });
        }
      };
      [...days.children].forEach(day => repeater(day, exercise, refresh));
      const appendDay = () => {
        if (days.children.length >= 50) return;
        const used = new Set([...days.querySelectorAll('[name="weekday"]')].map(field => Number(field.value)));
        const weekday = [1, 2, 3, 4, 5, 6, 7].find(day => !used.has(day));
        const index = days.children.length;
        days.insertAdjacentHTML('beforeend', dayMarkup({ name: `Día ${index + 1}`, weekday }, index, true));
        const day = days.lastElementChild;
        repeater(day, exercise, refresh);
        refresh();
        return day.querySelector('[name="dayName"]');
      };
      add.addEventListener('click', () => {
        appendDay()?.focus();
      });
      if (startWithDay) appendDay();
      days.addEventListener('click', event => {
        const control = event.target.closest('[data-remove-day]');
        if (!control) return;
        control.closest('[data-plan-day]').remove();
        refresh();
        add.focus();
      });
      days.addEventListener('input', event => {
        if (event.target.name === 'dayName')
          event.target.closest('[data-plan-day]').querySelector('[data-day-title]').textContent = event.target.value || 'Día de rutina';
      });
      days.addEventListener('change',event=>{
        if(!event.target.matches('[data-superset-previous]')||!event.target.checked)return;
        const rows=[...event.target.closest('[data-rows]').children];
        const index=rows.indexOf(event.target.closest('.nested-row'));
        rows[index-1]?.querySelector('[data-superset-previous]')?.removeAttribute('checked');
        if(rows[index-1]?.querySelector('[data-superset-previous]'))rows[index-1].querySelector('[data-superset-previous]').checked=false;
        if(rows[index+1]?.querySelector('[data-superset-previous]'))rows[index+1].querySelector('[data-superset-previous]').checked=false;
      });
      form.addEventListener('invalid', event => {
        const panel = event.target.closest('[data-plan-day]');
        if (panel) panel.open = true;
      }, true);
      refresh();
    },
    read: form => ({ name: value(form, 'name'), objective: value(form, 'objective'), days: [...form.querySelectorAll('[data-plan-day]')].map(day => ({
      id: day.querySelector('[name="dayId"]').value || null, name: day.querySelector('[name="dayName"]').value,
      weekday: Number(day.querySelector('[name="weekday"]').value) || null, exercises: readExercises(day, true),
    })) }),
  };
}

export function weightEditor(day, entry) {
  return {
    title: entry ? 'Editar peso corporal' : 'Registrar peso corporal',
    copy: dateName(day),
    fields: weight(entry?.weightKg),
    read: form => ({ weightKg: numeric(form, 'weightKg') }),
  };
}

export function stepsEditor(day) {
  return {
    title: 'Pasos del día', copy: dateName(day.day),
    fields: `${number('Pasos totales', 'totalSteps', day.steps?.totalSteps, { max: 100000, step: '1', placeholder: 'Ej. 10.000' })}
      <p class="hint">El balance ajusta automáticamente la estimación si registraste una caminata, carrera o sesión de escaleras.</p>`,
    read: form => ({ totalSteps: numeric(form, 'totalSteps') }),
  };
}

function cardioEditor(day, activities, entry) {
  const options = Object.fromEntries(Object.entries(activities).map(([key, activity]) => [key, activity.name]));
  return {
    title: entry ? 'Editar cardio' : 'Registrar cardio', copy: dateName(day.day),
    fields: `${select('Actividad', 'activity', { '': 'Elegí una actividad', ...options }, entry?.cardioActivity ?? '')}
      <div class="fields-2">${number('Duración (min)', 'minutes', entry?.minutes, { min: .01, max: 1440, step: 'any' })}
      ${select('Intensidad', 'effort',{'':'Sin indicar · con lectura del equipo',...effort},entry?entry.effort??'':'moderate')}</div>
      <div class="fields-2">${weight(entry?.weightKg ?? day.weightKg)}
      ${number('Distancia (km)', 'distanceKm', entry?.distanceKm, { min: .01, max: 1000, required: false })}</div>
      ${number('Calorías que muestra el equipo (opcional)', 'reportedCalories', entry?.reportedCalories,{max:20000,step:'1',required:false,placeholder:'Ej. 235'})}
      <p class="hint">Si las indicás, usamos ese valor en lugar del cálculo por esfuerzo. Sigue siendo una estimación del equipo; tu porcentaje de actividad se aplica después.</p>
      <details><summary>Más datos del equipo (opcional)</summary><div class="form-grid">
      ${number('MET promedio','averageMet',entry?.averageMet,{min:.1,max:40,step:'any',required:false})}
      ${number('Velocidad máxima (km/h)','maxSpeedKph',entry?.maxSpeedKph,{min:.1,max:150,step:'any',required:false})}
      ${text('Ritmo promedio (min:seg por km)','averagePace',entry?.averagePaceSecondsPerKm?`${Math.floor(entry.averagePaceSecondsPerKm/60)}:${String(entry.averagePaceSecondsPerKm%60).padStart(2,'0')}`:'','Ej. 7:42',{required:false})}</div></details>
      ${text('Notas (opcional)', 'notes', entry?.notes, 'Ej. En cinta con inclinación', { required: false })}
      ${estimate('pulse', 'Gasto estimado')}`,
    init: form => {
      const update = () => {
        const activity = activities[value(form, 'activity')];
        const met = numeric(form,'averageMet')||activity?.met[value(form, 'effort')];
        const minutes = numeric(form, 'minutes');
        const kg = numeric(form, 'weightKg');
        form.querySelector('[data-estimate]').textContent = value(form,'reportedCalories')!==''?`${integer(numeric(form,'reportedCalories'))} kcal · Equipo`:met && minutes > 0 && kg > 0
          ? `${integer(Math.round((met - 1) * 3.5 * kg * minutes / 200))} kcal` : '—';
      };
      form.addEventListener('input', update);
      update();
    },
    read: form => ({ day: day.day, activity: value(form, 'activity'), minutes: numeric(form, 'minutes'),
      effort: value(form, 'effort')||null, weightKg: numeric(form, 'weightKg'),
      distanceKm: value(form, 'distanceKm') === '' ? null : numeric(form, 'distanceKm'), notes: value(form, 'notes'),
      ...Object.fromEntries(['reportedCalories','averageMet','maxSpeedKph'].map(key=>[key,value(form,key)===''?null:numeric(form,key)])),
      averagePaceSecondsPerKm:value(form,'averagePace')===''?null:(()=>{const match=/^(\d{1,3}):([0-5]\d)$/.exec(value(form,'averagePace'));return match?Number(match[1])*60+Number(match[2]):0;})() }),
  };
}

export function profileEditor(day) {
  return {
    title: 'Altura', copy: 'Guardá tu altura como parte de tu perfil.',
    fields: number('Altura (cm)', 'heightCm', day.heightCm, { min: 50, max: 275 }),
    read: form => ({ heightCm: numeric(form, 'heightCm') }),
  };
}

export function editorFor(kind, state, entry, data) {
  if (kind === 'food') return foodEditor(entry);
  if (kind === 'recipe') return recipeEditor(state.catalog, entry);
  if (kind === 'meal') return mealEditor(state.day, state.catalog, entry, data);
  if (kind === 'cardio') return cardioEditor(state.data, state.catalog.cardioActivities, entry);
  return kind === 'plan' ? routinePlanEditor(entry, Boolean(entry && data.startWithDay === 'true')) : legacyWorkoutEditor(entry);
}

export function goalsView(day) {
  const goal = day.goal;
  return `${intro('Plan personal', 'Mis objetivos', 'Configurá la meta de calorías y macros para tu día.')}
    <div class="goal-layout"><section class="card"><div class="card-header"><div class="card-heading">${badge('target')}
      <div><h2>Metas diarias</h2><p class="card-subtitle">Vigencia desde ${dateName(day.day)}</p></div></div></div>
    <form id="goal-form" class="form-grid">
      ${select('Objetivo', 'mode', modes, goal?.mode ?? 'maintain')}
      <div class="fields-2">${number('Mantenimiento (kcal)', 'maintenanceCalories', goal?.maintenanceCalories, { min: 1, max: 15000, step: '1', placeholder: 'kcal por día' })}
      ${weight(day.weightKg ?? goal?.weightKg, 'kg')}</div>
      <p class="hint">Ingresá tus calorías de mantenimiento sin el entrenamiento que vas a registrar.</p>
      <div data-adjustment>${number('Ajuste diario (kcal)', 'adjustment', goal?.adjustment ?? 0, { max: 15000, step: '1' })}</div>
      <div data-weekly-target>${number('Meta de cambio semanal (kg)', 'weeklyWeightChangeKg', goal?.weeklyWeightChangeKg,
        { min: .01, max: 10, required: false, placeholder: 'Opcional' })}</div>
      <fieldset class="macro-inputs"><legend>Macros de la meta base</legend><div class="fields-3">
        ${macros.map(([key, label]) => number(`${label} (g) <small class="goal-macro-share" data-macro-share="${key}"></small>`, key, goal?.[key], { placeholder: 'g' })).join('')}</div>
        <div class="goal-macro-summary"><div><strong data-macro-total></strong><span data-macro-base></span></div><button type="button" class="button" data-macro-fit>Adaptar a mi meta ${icon('refresh')}</button></div>
        <p class="goal-macro-validation" data-macro-validation role="status"></p><p class="hint">Las metas del día acompañan las calorías que sumás por actividad, manteniendo este reparto.</p></fieldset>
      <label class="field"><span>Crédito del entrenamiento · <span data-credit>${goal?.exerciseCredit ?? 100}%</span></span>
        <input name="exerciseCredit" type="range" min="0" max="100" value="${goal?.exerciseCredit ?? 100}">
        <small>Porcentaje de calorías activas que se suma a tu presupuesto.</small></label>
      ${number('Crédito de pasos (%)', 'stepCredit', goal?.stepCredit ?? 50, { max: 100, step: '1' })}
      <p class="hint">Porcentaje del gasto estimado por tus pasos que se suma a tu presupuesto diario.</p>
      ${estimate('bolt', 'Meta base diaria')}<div class="error" role="alert"></div>
      <button class="button primary" type="submit">${icon('check')}Guardar objetivos</button>
    </form></section><aside class="card">${badge('target')}<h2>Tu perfil</h2>
    <p>Altura: <strong>${day.heightCm == null ? 'Sin registrar' : `${fmt(day.heightCm)} cm`}</strong></p>
    <p>Peso de referencia: <strong>${day.weightKg == null ? 'Sin registrar' : `${fmt(day.weightKg)} kg`}</strong></p>
    <div class="profile-actions">${button('Editar altura', 'profile', 'edit')}<a href="#entrenamiento/progreso" class="text-link">Ver peso corporal ${icon('arrow')}</a></div>
    <h2>Cómo se calcula</h2>
    <p>Tu meta base sale de las calorías de mantenimiento y el ajuste que elegís para subir o bajar de peso.</p>
    <p><strong>Disponibles = meta base + crédito de entreno + crédito de pasos − calorías consumidas.</strong></p>
    <p>Las calorías activas de fuerza son una estimación según el tiempo, el peso corporal y el esfuerzo de la sesión.</p>
    <p>Guardá un objetivo con una nueva fecha para conservar las metas de los días anteriores.</p>
    <a href="#nutricion/recetas" class="text-link">Ver recetas del plan ${icon('arrow')}</a></aside></div>`;
}

export function bindGoal(form) {
  let previousBase,referenceMacros;
  const readMacros=()=>Object.fromEntries(macros.map(([key])=>[key,numeric(form,key)]));
  const applyMacros=values=>{if(values)for(const [key] of macros)form.elements[key].value=values[key];};
  const update = event => {
    const mode = value(form, 'mode');
    const maintenance = numeric(form, 'maintenanceCalories');
    const adjustment = numeric(form, 'adjustment');
    const base = baseCalories({mode,maintenanceCalories:maintenance,adjustment});
    if(!referenceMacros||macros.some(([key])=>key===event?.target?.name))referenceMacros=readMacros();
    if(previousBase!==undefined&&base!==previousBase&&['mode','maintenanceCalories','adjustment'].includes(event?.target?.name))applyMacros(fitMacros(base,referenceMacros));
    previousBase=base;
    form.querySelector('[data-adjustment]').hidden = mode === 'maintain';
    form.elements.adjustment.disabled = mode === 'maintain';
    form.querySelector('[data-weekly-target]').hidden = mode === 'maintain';
    form.querySelector('[data-credit]').textContent = `${value(form, 'exerciseCredit')}%`;
    form.querySelector('[data-estimate]').textContent = maintenance > 0 && base > 0 ? `${integer(base)} kcal` : '—';
    const values=readMacros(),energy=macroCalories(values),valid=Number.isInteger(base)&&macrosMatch(base,values);
    form.querySelector('[data-macro-total]').textContent=`${macroTargetFormat(energy)} kcal en macros`;
    form.querySelector('[data-macro-base]').textContent=base>0?`Meta base: ${integer(base)} kcal`:'Definí primero tus calorías';
    form.querySelector('[data-macro-fit]').disabled=!(Number.isInteger(base)&&base>0&&energy>0);
    const message=valid?'Tu reparto coincide con la meta base.':base>0?`Los macros deben sumar ${integer(base)} kcal para guardar. Adaptalos a tu meta o corregí los gramos.`:'Completá una meta de calorías válida.';
    const summary=form.querySelector('[data-macro-validation]');summary.textContent=message;summary.dataset.valid=String(valid);
    form.elements.fat.setCustomValidity(valid?'':message);
    form.querySelector('[type=submit]').disabled=!valid;
    for(const [key] of macros)form.querySelector(`[data-macro-share="${key}"]`).textContent=energy>0?`${macroTargetFormat(values[key]*(key==='fat'?9:4)/energy*100)}%`:'';
  };
  form.addEventListener('input', update);
  form.addEventListener('change', update);
  form.querySelector('[data-macro-fit]').addEventListener('click',()=>{applyMacros(fitMacros(previousBase,readMacros()));form.dispatchEvent(new Event('input',{bubbles:true}));});
  update();
}

export function readGoal(form) {
  return { mode: value(form, 'mode'), weeklyWeightChangeKg: numeric(form, 'weeklyWeightChangeKg') || null, ...Object.fromEntries([
    'maintenanceCalories', 'adjustment', 'exerciseCredit', 'stepCredit', 'weightKg', ...macros.map(([key]) => key),
  ].map(name => [name, numeric(form, name)])) };
}

export const dialogScroller = dialog => dialog.querySelector('.dialog-fields') ?? dialog;

function updateMeasurementFields(root) {
  for(const group of root.querySelectorAll('[data-measurement-fields]')) {
    const mode=group.querySelector('[name="measurement"]').value;
    for(const fields of group.querySelectorAll('[data-measure-show]')) {
      const active=fields.dataset.measureShow.split(' ').includes(mode);
      fields.hidden=!active;
      fields.querySelectorAll('input,select').forEach(field=>{field.disabled=!active;});
    }
    group.querySelector('[name="sets"]').closest('label').querySelector('span').textContent=mode==='intervals'?'Pasadas':'Series';
    group.querySelector('[name="durationAmount"]').closest('label').querySelector('span').textContent=mode==='intervals'?'Trabajo por pasada':'Duración por serie';
    group.querySelector('[data-measure-hint]').textContent=({reps:'Contá los movimientos de cada serie.',time:'Por ejemplo, cinta durante 25 minutos o plancha durante 30 segundos.',
      distance:'Por ejemplo, 500 metros de remo o ski.',intervals:'Por ejemplo, 10 pasadas de 30 segundos de trabajo y 15 de pausa.'})[mode];
  }
}

export function showDialog(dialog, model, submit, label = 'Guardar') {
  if (model.presentation) {
    dialog.classList.add(model.presentation);
    dialog.addEventListener('close', () => dialog.classList.remove(model.presentation), { once: true });
  }
  dialog.innerHTML = `<div class="dialog-header"><h2 id="dialog-title" tabindex="-1">${model.title}</h2>${iconButton('Cerrar', 'close', 'close')}</div>
    <div class="dialog-body"><form class="form-grid"><div class="dialog-fields"><p class="dialog-copy">${model.copy}</p>${model.fields}
    ${model.noSubmit ? '' : '<div class="error" role="alert"></div>'}</div>
    ${model.noSubmit ? '' : `<div class="dialog-footer">${button(model.closeLabel ?? 'Cancelar', 'close', 'close', 'subtle')}
    <button class="button ${model.danger ? 'danger' : 'primary'}" type="submit">${label}</button></div>`}</form></div>`;
  const form = dialog.querySelector('form');
  if (!model.noSubmit) form.addEventListener('submit', event => { event.preventDefault(); submit(form, model.read?.(form)); });
  model.init?.(form);
  updateMeasurementFields(form);
  form.addEventListener('change',event=>{if(event.target.name==='measurement') updateMeasurementFields(form);});
  dialog.showModal();
  fitDialogToViewport(dialog);
  dialogScroller(dialog).scrollTop = 0;
  (model.focusHeading ? dialog.querySelector('#dialog-title') : form.querySelector(model.initialFocus ?? 'input, select, a'))?.focus({ preventScroll: true });
}
