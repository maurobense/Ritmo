import { e, fmt, icon } from './views.js?v=54';
import { notify } from './feedback.js?v=54';

const types = { breakfast: 'Desayuno', lunch: 'Almuerzo', snack: 'Merienda', dinner: 'Cena' };
const symbols = { breakfast: 'coffee', lunch: 'sun', snack: 'apple', dinner: 'moon' };
const shortDay = new Intl.DateTimeFormat('es-UY', { weekday: 'short', timeZone: 'UTC' });
const fullDay = new Intl.DateTimeFormat('es-UY', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const monthDay = new Intl.DateTimeFormat('es-UY', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const date = day => new Date(`${day}T12:00:00Z`);
const addDays = (day, amount) => { const value = date(day); value.setUTCDate(value.getUTCDate() + amount); return value.toISOString().slice(0, 10); };
const selection = new Map();
const option = (value, label) => `<option value="${e(value)}">${e(label)}</option>`;
const macros = n => `<span><b>${fmt(n.protein)}</b> g proteína</span><span><b>${fmt(n.carbs)}</b> g carbos</span><span><b>${fmt(n.fat)}</b> g grasas</span>`;

function dayPanel(day, items, selected) {
  const totals = { calories: 0, protein: 0, carbs: 0, fat: 0 };
  for (const item of items) for (const key of Object.keys(totals)) totals[key] += item.nutrition[key] ?? 0;
  return `<section class="planner-day" data-plan-panel="${day}" ${selected === day ? '' : 'hidden'} aria-label="${e(fullDay.format(date(day)))}">
    <header class="planner-day-heading"><div><span class="section-kicker">Tu menú del día</span><h2>${e(fullDay.format(date(day)))}</h2></div>
      <span class="planner-calories">${items.length ? `<strong>${Math.round(totals.calories)}</strong><small>kcal planificadas</small>` : '<span class="planner-blank-mark">✦</span><small>Un día por armar</small>'}</span></header>
    ${items.length ? `<div class="planner-macros">${macros(totals)}</div>` : ''}
    <div class="planner-meals">${Object.entries(types).map(([key, label]) => {
      const entries = items.filter(item => item.mealType === key);
      return `<section class="planner-moment" data-moment="${key}"><div class="planner-moment-heading"><span class="planner-moment-icon">${icon(symbols[key])}</span><h3>${label}</h3>
        <button type="button" class="planner-add-moment" data-plan-moment="${key}" aria-label="Agregar ${label.toLowerCase()}">${icon('plus')}</button></div>
        ${entries.length ? entries.map(item => `<article class="planner-meal"><div class="planner-meal-copy"><strong>${e(item.name)}</strong><span>${fmt(item.servings)} ${item.servings === 1 ? 'porción' : 'porciones'} · ${Math.round(item.nutrition.calories)} kcal</span></div>
          <div class="planner-meal-actions"><button class="button" type="button" data-plan-register="${e(item.id)}" aria-label="Registrar ${e(item.name)} en el diario">${icon('check')}<span>Comí esto</span></button>
          <button class="icon-button danger-text" type="button" aria-label="Quitar ${e(item.name)} del plan" data-plan-delete="${e(item.id)}">${icon('trash')}</button></div></article>`).join('')
        : `<button class="planner-empty-slot" type="button" data-plan-moment="${key}">Elegí algo rico ${icon('arrow')}</button>`}</section>`;
    }).join('')}</div><p class="planner-footnote">${icon('clipboard')} Planificar no suma calorías al diario. Tocá «Comí esto» cuando lo hayas comido.</p></section>`;
}

export function mealPlanView(plan, catalog, currentDay) {
  if (!plan) return '<section class="card planner-loading"><span class="planner-blank-mark">✦</span><p role="status">Preparando tu semana…</p></section>';
  const byDay = {};
  for (const item of plan.items) (byDay[item.day] ??= []).push(item);
  const days = Array.from({ length: 7 }, (_, index) => addDays(plan.start, index));
  const selected = selection.get(plan.start) ?? (days.includes(currentDay) ? currentDay : plan.start);
  return `<div class="meal-planner" data-planner>
    <section class="planner-weekbar"><div><span class="section-kicker">Tu semana, a tu gusto</span><h2>${e(monthDay.format(date(plan.start)))} <span>—</span> ${e(monthDay.format(date(days[6])))}</h2></div>
      <div class="planner-week-score"><span class="planner-week-dots" aria-hidden="true">${days.map(day => `<i ${byDay[day]?.length ? 'data-filled' : ''}></i>`).join('')}</span><span><b>${Object.keys(byDay).length} de 7</b> días con ideas</span></div></section>
    <nav class="planner-days" aria-label="Elegir día del menú">${days.map(day => `<button type="button" data-plan-day="${day}" aria-pressed="${selected === day}" ${day === currentDay ? 'aria-current="date"' : ''}>
      <span>${e(shortDay.format(date(day)).replace('.', ''))}</span><strong>${date(day).getUTCDate()}</strong><small>${byDay[day]?.length ? `${byDay[day].length} ${byDay[day].length === 1 ? 'comida' : 'comidas'}` : 'Por armar'}</small></button>`).join('')}</nav>
    <div class="planner-layout"><div class="card planner-menu">${days.map(day => dayPanel(day, byDay[day] ?? [], selected)).join('')}</div>
      <aside class="card planner-composer"><div class="planner-composer-title"><span>${icon('utensils')}</span><div><span class="section-kicker">De tu biblioteca a la mesa</span><h2>Sumá una receta</h2></div></div>
        ${catalog.recipes.length ? `<form class="form-grid" data-meal-plan-add>
          <label class="field"><span>¿Qué te gustaría comer?</span><select name="recipeId" required>${catalog.recipes.map(recipe => option(recipe.id, recipe.name)).join('')}</select></label>
          <div class="fields-2"><label class="field"><span>Para el día</span><select name="day">${days.map(day => option(day, fullDay.format(date(day)))).join('')}</select></label>
            <label class="field"><span>Momento</span><select name="mealType">${Object.entries(types).map(([key, label]) => option(key, label)).join('')}</select></label></div>
          <div class="planner-portions"><div><label for="planner-servings">¿Cuántas porciones?</label><small>Ajustá a lo que pensás comer.</small></div><div class="planner-stepper"><button type="button" data-plan-portions="-0.5" aria-label="Media porción menos">−</button><input id="planner-servings" name="servings" type="number" value="1" min="0.1" max="100" step="0.1" required><button type="button" data-plan-portions="0.5" aria-label="Media porción más">+</button></div></div>
          <div class="planner-recipe-preview" data-plan-recipe-preview aria-live="polite"></div>
          <button class="button primary planner-submit" type="submit">${icon('plus')} Agregar a este día</button></form>`
        : `<div class="planner-no-recipes">${icon('apple')}<p>Tu menú empieza con una receta.</p><a class="button primary" href="#nutricion/recetas">Ir a mis recetas ${icon('arrow')}</a></div>`}
      </aside></div>
    <details class="card planner-shopping"><summary><span class="planner-shopping-icon">${icon('clipboard')}</span><span><strong>Tu lista de compras</strong><small>${plan.shopping.length ? `${plan.shopping.length} ingredientes · Cantidades de toda la semana` : 'Se arma sola cuando sumás recetas al plan'}</small></span><span class="planner-shopping-toggle">${icon('right')}</span></summary>
      ${plan.shopping.length ? `<ul>${plan.shopping.map(item => `<li><label><input type="checkbox"><span>${e(item.name)}</span><strong>${fmt(item.quantity)} ${e(item.unit)}</strong></label></li>`).join('')}</ul>`
        : '<p class="planner-shopping-empty">Primero elegí tus comidas. Acá vas a encontrar los ingredientes y las cantidades que necesitás.</p>'}</details></div>`;
}

export function bindMealPlan(container, api, plan, onChange, catalog) {
  const root = container.querySelector('[data-planner]');
  const form = root?.querySelector('[data-meal-plan-add]');
  if (!root) return;
  const selectDay = day => {
    selection.set(plan.start, day);
    root.querySelectorAll('[data-plan-day]').forEach(control => control.setAttribute('aria-pressed', String(control.dataset.planDay === day)));
    root.querySelectorAll('[data-plan-panel]').forEach(panel => { panel.hidden = panel.dataset.planPanel !== day; });
    if (form) form.elements.day.value = day;
  };
  selectDay(root.querySelector('[data-plan-day][aria-pressed="true"]').dataset.planDay);
  const preview = () => {
    const recipe = catalog?.recipes.find(recipe => recipe.id === form.elements.recipeId.value);
    const servings = Number(form.elements.servings.value);
    const host = root.querySelector('[data-plan-recipe-preview]');
    if (!recipe || !Number.isFinite(servings) || servings <= 0) { host.replaceChildren(); return; }
    const nutrition = Object.fromEntries(Object.entries(recipe.nutrition).map(([key, value]) => [key, value * servings]));
    host.innerHTML = `<div><span>Así suma a tu plan</span><strong>${Math.round(nutrition.calories)} <small>kcal</small></strong></div><div class="planner-macros">${macros(nutrition)}</div>`;
  };
  const reload = async () => onChange(await api(`meal-plan/${plan.start}`));
  form?.addEventListener('change', event => { if (event.target.name === 'day') selectDay(event.target.value); preview(); });
  form?.addEventListener('input', preview);
  form?.addEventListener('submit', async event => {
    event.preventDefault(); const button = form.querySelector('[type="submit"]'); button.disabled = true;
    try { await api('meal-plan', 'POST', { day: form.elements.day.value, mealType: form.elements.mealType.value, recipeId: form.elements.recipeId.value, servings: Number(form.elements.servings.value) }); await reload(); notify('Una comida menos que pensar. Receta sumada.', { tone: 'success' }); }
    catch (error) { notify(error.message, { tone: 'error' }); } finally { button.disabled = false; }
  });
  root.addEventListener('click', async event => {
    const day = event.target.closest('[data-plan-day]');
    if (day) selectDay(day.dataset.planDay);
    const moment = event.target.closest('[data-plan-moment]');
    if (moment && form) { form.elements.mealType.value = moment.dataset.planMoment; root.querySelector('.planner-composer').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'nearest' }); form.elements.recipeId.focus({ preventScroll: true }); }
    const portions = event.target.closest('[data-plan-portions]');
    if (portions && form) { form.elements.servings.value = Math.min(100, Math.max(.1, Math.round((Number(form.elements.servings.value) + Number(portions.dataset.planPortions)) * 10) / 10)); preview(); }
    const remove = event.target.closest('[data-plan-delete]'); const register = event.target.closest('[data-plan-register]');
    const control = remove ?? register;
    if (!control || control.disabled) return;
    control.disabled = true;
    try {
      if (remove) { await api(`meal-plan/${remove.dataset.planDelete}`, 'DELETE'); await reload(); notify('Se quitó del plan.', { tone: 'success' }); }
      if (register) { const item = plan.items.find(row => row.id === register.dataset.planRegister); await api('meals', 'POST', { day: item.day, mealType: item.mealType, quantity: item.servings, source: 'recipe', sourceId: item.recipeId }); notify('Comida registrada en el diario.', { tone: 'success' }); }
    } catch (error) { notify(error.message, { tone: 'error' }); } finally { control.disabled = false; }
  });
  if (form) preview();
}
