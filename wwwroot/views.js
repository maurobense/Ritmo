import { pulseMark, trainingObject } from './objects.js?v=54';
import { exerciseCaption, setCaption } from './exercise-measures.js?v=54';
import {durationText} from './session-duration.js?v=54';
import {waterView,waterMini} from './water.js?v=54';
import {dailyMacroTargets,macroTargetFormat} from './macro-plan.js?v=54';

const icons = {
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
  refresh: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6.1 7a7 7 0 0 1 11.6-2L20 8M4 16l2.3 3A7 7 0 0 0 17.9 17"/>',
  sound: '<path d="m11 4-6 5H2v6h3l6 5V4Zm4 4a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  drop: '<path d="M12 2S4 10 4 15a8 8 0 0 0 16 0c0-5-8-13-8-13Z"/><path d="M8 15a4 4 0 0 0 4 4"/>',
  home: '<rect x="3" y="3" width="7" height="7" rx="1.3"/><rect x="14" y="3" width="7" height="7" rx="1.3"/><rect x="3" y="14" width="7" height="7" rx="1.3"/><rect x="14" y="14" width="7" height="7" rx="1.3"/>',
  utensils: '<path d="M4 3v6a3 3 0 0 0 6 0V3M7 3v18m13-18c-3 1-5 4-5 8v2h5m0-10v18"/>',
  dumbbell: '<path d="M2 12h2m16 0h2M8 12h8"/><rect x="4" y="7" width="4" height="10" rx="1"/><rect x="16" y="7" width="4" height="10" rx="1"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  bolt: '<path d="m13 2-9 12h7l-1 8 10-12h-7l1-8Z"/>',
  pulse: '<path d="M2 12h5l3-7 4 14 3-7h5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  left: '<path d="m14 6-6 6 6 6"/>',
  right: '<path d="m10 6 6 6-6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  coffee: '<path d="M3 8h13v6a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V8Zm13 2h2a2 2 0 0 1 0 4h-2M2 21h17M7 3v2m5-2v2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  apple: '<path d="M12 7c-2 0-3-2-6-1-6 2-3 13 1 15 2 1 3-1 5-1s3 2 5 1c4-2 7-13 1-15-3-1-4 1-6 1Zm0 0c0-3 2-4 4-4"/>',
  moon: '<path d="M20 15a8 8 0 0 1-11-11 8.7 8.7 0 1 0 11 11Z"/>',
  edit: '<path d="m14 5 5 5M4 20l4-1 12-12a2 2 0 0 0-3-3L5 16l-1 4Z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2m-11 0 1 14h12l1-14M10 10v6m4-6v6"/>',
  hide: '<path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9 5.4A11 11 0 0 1 12 5c6 0 10 7 10 7a16 16 0 0 1-4.1 4.5M6.2 6.2A18 18 0 0 0 2 12s4 7 10 7c1.3 0 2.6-.3 3.8-.8"/>',
  clipboard: '<rect x="5" y="5" width="14" height="16" rx="2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6m-6 4h6"/>',
  shield: '<path d="M12 22s7-3 7-9V6l-7-3-7 3v7c0 6 7 9 7 9Z"/><path d="m9 12 2 2 4-4"/>',
  logout: '<path d="M10 4H5v16h5m4-13 5 5-5 5m-5-5h10"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 4v2"/>',
  connect: '<path d="m10 13 4-4m-5 6-2 2a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0m2 1 2-2a3.5 3.5 0 0 1 5 5l-4 4a3.5 3.5 0 0 1-5 0"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  flame: '<path d="M12 22c-4 0-7-3-7-7 0-3 2-5 3-6 0 2 1 3 2 3 2-2 3-5 2-10 4 3 7 8 7 13 0 4-3 7-7 7Z"/>',
};

export const meals = {
  breakfast: { name: 'Desayuno', icon: 'coffee', theme: 'peach' },
  lunch: { name: 'Almuerzo', icon: 'sun', theme: '' },
  snack: { name: 'Merienda', icon: 'apple', theme: 'peach' },
  dinner: { name: 'Cena', icon: 'moon', theme: 'lilac' },
};
export const macros = [
  ['protein', 'Proteínas', 'P', '#8becb0'],
  ['carbs', 'Carbohidratos', 'C', '#ffb37d'],
  ['fat', 'Grasas', 'G', '#bc9afa'],
];
export const modes = { lose: 'Bajar de peso', maintain: 'Mantener peso', gain: 'Ganar peso' };
export const effort = { light: 'Suave', moderate: 'Moderado', hard: 'Intenso' };
export const effortMet = { light: 3, moderate: 3.5, hard: 6 };
export const units = { g: 'g', ml: 'ml', unidad: 'unidad', porción: 'porción' };
export const weekdays = { 1: 'Lunes', 2: 'Martes', 3: 'Miércoles', 4: 'Jueves', 5: 'Viernes', 6: 'Sábado', 7: 'Domingo' };
export const fmt = new Intl.NumberFormat('es-UY', { maximumFractionDigits: 1 }).format;
export const integer = new Intl.NumberFormat('es-UY', { maximumFractionDigits: 0 }).format;
const dateFormat = new Intl.DateTimeFormat('es-UY', { weekday: 'short', month: 'short', day: 'numeric' });
export const dateName = day => dateFormat.format(new Date(`${day}T12:00:00`));
export const e = value => String(value ?? '').replace(/[&<>"']/g,
  char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
export const icon = (name, extra = '') => `<svg class="icon ${extra}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
export const badge = (symbol, theme = '') => `<span class="badge ${theme}">${icon(symbol)}</span>`;
export const button = (label, action, symbol = 'plus', style = '', data = '') =>
  `<button type="button" class="button ${style}" data-action="${action}" ${data}>${icon(symbol)}${label}</button>`;
export const iconButton = (label, action, symbol, data = '', style = '') =>
  `<button type="button" class="icon-button ${style}" aria-label="${e(label)}" title="${e(label)}" data-action="${action}" ${data}>${icon(symbol)}</button>`;
const link = (label, href) => `<a class="text-link" href="${href}">${label}${icon('arrow')}</a>`;
const brand = `<a href="#inicio" class="brand" aria-label="Ritmo, Inicio">${pulseMark()}<span><strong>ritmo<span>.</span></strong></span></a>`;

export function shell(state, sidebar, topbar) {
  const nav = [['inicio', 'Inicio', 'home'], ['nutricion', 'Nutrición', 'utensils'],
    ['entrenamiento', 'Entrenamiento', 'dumbbell'], ['progreso', 'Progreso', 'pulse'], ['wellness', 'Wellness', 'sun'],
    ['connect', 'Ritmo Connect', 'connect'], ['objetivos', 'Objetivos', 'target']];
  sidebar.hidden = !state.access?.user;
  sidebar.innerHTML = `${brand}<nav class="nav" aria-label="Principal">${nav.map(([href, label, symbol]) =>
    `<a href="#${href}" data-nav="${href}" ${['wellness','objetivos'].includes(href)?'data-mobile-secondary':''} ${href==='progreso'&&state.page==='wellness'?'data-mobile-current':''} aria-label="${label}" ${state.page === href ? 'aria-current="page"' : ''}>${icon(symbol)}
      <span class="nav-label">${label}</span>${href === 'entrenamiento' || href === 'connect' ? '<span class="nav-short-label" aria-hidden="true">' + (href === 'connect' ? 'Connect' : 'Entreno') + '</span>' : ''}</a>`).join('')}</nav>
    <div class="sidebar-footer"><a href="#cuenta" class="device-card account-link" aria-label="Mi cuenta">${badge('user')}<div><strong>${e(state.access?.user?.username)}</strong><span>Mi cuenta</span></div></a></div>`;
  topbar.innerHTML = `${brand}<div class="top-context"><span class="status-dot"></span> ${e(state.access?.user?.username ?? 'Mi diario')}</div>
    <div class="top-actions">${sidebar.hidden ? '' : `${['connect', 'cuenta', 'amigos','notificaciones'].includes(state.page)||state.page==='progreso'&&state.tab==='reportes' ? '' : `<div class="date-control" aria-label="Fecha del registro">
      <button type="button" data-action="date-prev" aria-label="Día anterior">${icon('left')}</button>
      <label class="date-label">${icon('calendar')}<span>${dateName(state.day)}</span><input type="date" id="day-picker" aria-label="Elegir fecha" value="${e(state.day)}"></label>
      <button type="button" data-action="date-next" aria-label="Día siguiente">${icon('right')}</button>
      <button type="button" class="journal-refresh" data-refresh-journal aria-label="Actualizar datos" title="Actualizar datos">${icon('refresh')}</button>
    </div>`}<a href="#amigos" class="social-link" data-social-link aria-label="Amigos y recetas" title="Amigos y recetas" ${state.page==='amigos'?'aria-current="page"':''}>${icon('users')}<span class="social-label">Amigos</span><span class="social-count" data-social-count hidden></span></a>
    <a href="#notificaciones" class="notification-link" data-notification-link aria-label="Notificaciones" title="Notificaciones" ${state.page==='notificaciones'?'aria-current="page"':''}>${icon('bell')}<span data-notification-count hidden></span></a>
    <a href="#cuenta" class="icon-button account-link" aria-label="Mi cuenta" title="Mi cuenta" ${state.page === 'cuenta' ? 'aria-current="page"' : ''}>${icon('user')}</a>`}</div>`;
}

export function socialStatus(root,activity) {
  const requests=activity?.pendingRequests??0,recipes=activity?.unseenRecipes??0,count=requests+recipes;
  for(const link of root.querySelectorAll('[data-social-link]')) {
    const badge=link.querySelector('[data-social-count]');badge.hidden=!count;badge.textContent=count>99?'99+':String(count);
    const name='Amigos y recetas'+(count?' · '+requests+' solicitudes y '+recipes+' recetas nuevas':'');
    link.setAttribute('aria-label',name);link.title=name;link.href=requests||!recipes?'#amigos':'#amigos/recetas';
  }
  for(const badge of root.querySelectorAll('[data-received-count]')){badge.hidden=!recipes;badge.textContent=String(recipes);}
}

export function intro(kicker, title, caption, actions = '', art = '') {
  if (art) return `<section class="intro feature-intro"><div class="intro-copy"><div class="eyebrow">${icon('pulse')}${kicker}</div>
    <h1>${title}</h1><p>${caption}</p>${actions ? `<div class="intro-actions">${actions}</div>` : ''}</div>${art}</section>`;
  return `<section class="intro"><div class="intro-copy"><div class="eyebrow">${icon('pulse')}${kicker}</div>
    <h1>${title}</h1><p>${caption}</p></div>${actions ? `<div class="intro-actions">${actions}</div>` : ''}</section>`;
}

function header(title, caption, symbol, right = '', theme = '') {
  return `<div class="card-header"><div class="card-heading">${badge(symbol, theme)}<div><h2>${title}</h2><p class="card-subtitle">${caption}</p></div></div>${right}</div>`;
}

function empty(title, caption, symbol, action = '') {
  return `<div class="empty">${badge(symbol)}<h3>${title}</h3><p>${caption}</p>${action}</div>`;
}

function balance(day) {
  const percentage = day.goal && day.budget > 0 ? Math.round(100 * day.consumed.calories / day.budget) : 0;
  const calories = amount => amount == null ? '—' : `${integer(amount)} <small>kcal</small>`;
  const activity = day.activity;
  const activityCredit = day.goal ? day.credited + day.stepCredited : null;
  const activityRows = [
    ['Fuerza', activity.strengthCalories, activity.strengthCredit],
    ['Cardio', activity.cardioCalories, activity.cardioCredit],
    ['Pasos', day.stepCalories, day.goal && day.stepCalories != null ? day.stepCredited : null],
  ];
  const countedSteps = activity.walkingSteps != null && activity.walkingSteps < day.steps?.totalSteps;
  return `<section class="card hero"${day.goal && day.remaining < 0 ? ' data-balance="over"' : ''} aria-labelledby="balance-title">
    <div class="hero-top"><h2 id="balance-title">${icon('bolt')} Tu balance de hoy</h2><a href="#objetivos" class="pill hero-goal" aria-label="Ver mis objetivos">${day.goal ? modes[day.goal.mode] : 'Definir meta'}${icon('right')}</a></div>
    <div class="hero-body"><div>
      <div class="big-number">${day.goal ? `<strong data-animated-metric="remaining" data-value="${Math.abs(day.remaining)}">${integer(Math.abs(day.remaining))}</strong> <span>kcal</span>` : '—'}</div>
      <div class="hero-label">${day.goal ? (day.remaining < 0 ? 'Por encima de tu meta ajustada' : 'Disponibles para consumir') : 'Configurá una meta para ver tu margen'}</div>
      ${day.goal ? '' : `<a href="#objetivos" class="hero-link">Configurar objetivo ${icon('arrow')}</a>`}
    </div><div class="ring" style="--pct:${Math.min(100, percentage)}%" ${day.goal && day.budget > 0 ? `data-animated-metric="ring" data-animated-ring data-value="${Math.min(100, percentage)}" role="img" aria-label="${percentage}% de la meta ajustada consumida"` : 'aria-hidden="true"'}>
      <div class="ring-inner"><strong>${day.goal && day.budget > 0 ? `${percentage}%` : '—'}</strong><small>consumido</small></div></div></div>
    <div class="hero-consumption"><span><strong>${integer(day.consumed.calories)}</strong> kcal consumidas</span><span>de ${day.budget==null?'—':integer(day.budget)} kcal</span></div>
    <details class="hero-details"><summary>Cómo se calcula tu meta ${icon('down')}</summary>
    <dl class="hero-stats"><div><dt>Meta base</dt><dd>${calories(day.goal?.baseCalories)}</dd></div>
      <div><dt>Sumadas por actividad</dt><dd>${activityCredit == null ? '—' : `+${calories(activityCredit)}`}</dd></div>
      <div><dt>Meta ajustada</dt><dd>${calories(day.budget)}</dd></div>
      <div><dt>Consumidas</dt><dd>${calories(day.consumed.calories)}</dd></div></dl>
    <table class="hero-activity" aria-label="Desglose de actividad">
      <thead><tr><th scope="col">Actividad</th><th scope="col">Gasto estimado</th><th scope="col">Suma a tu meta</th></tr></thead>
      <tbody>${activityRows.map(([label, burned, credit]) => `<tr><th scope="row">${label}</th>
        <td>${calories(burned)}</td><td>${credit == null ? '—' : `+${calories(credit)}`}</td></tr>`).join('')}</tbody>
    </table>
    ${day.goal ? `<p class="hero-note">Se acredita el ${day.goal.exerciseCredit}% de fuerza y cardio y el ${day.goal.stepCredit}% de pasos.</p>` : ''}
    ${countedSteps ? `<p class="hero-note">El gasto por pasos usa ${integer(activity.walkingSteps)} de ${integer(day.steps.totalSteps)} pasos para evitar el doble conteo.</p>` : ''}</details>
    <div class="hero-actions"><a href="#inicio/historial" class="hero-link">Ver historial ${icon('arrow')}</a>
      ${button(day.steps ? `${integer(day.steps.totalSteps)} pasos` : 'Registrar pasos', 'steps', day.steps ? 'edit' : 'plus', 'hero-step')}</div>
  </section>`;
}

function macroCard(day) {
  const targets=dailyMacroTargets(day);
  return `<section class="card dashboard-macros">${header('Macronutrientes', targets?`Metas para ${integer(targets.calories)} kcal`:'Totales del día', 'layers', link('Metas', '#objetivos'))}
    <div class="macros">${macros.map(([key, label, , color]) => {
      const amount = day.consumed[key];
      const target = targets?.[key] ?? null;
      const percent = target > 0 ? Math.min(100, amount / target * 100) : 0;
      return `<div style="--macro:${color}"><div class="macro-head">
        <span class="macro-name"><span class="macro-dot"></span>${label}</span>
        <span class="macro-value"><strong>${fmt(amount)}</strong>${target === null ? ' g · Sin meta' : ` / ${macroTargetFormat(target)} g`}</span></div>
        <div class="track" aria-hidden="true"><span data-macro-key="${key}" style="--progress:${percent}%"></span></div></div>`;
    }).join('')}</div>${day.goal?'':'<p class="macro-note">Configurá tus metas en gramos para seguir tu progreso.</p>'}</section>`;
}

const mealItems = (day, type) => day.meals.filter(meal => meal.mealType === type);
function mealOverview(day) {
  return `<section class="card dashboard-meals">${header('Comidas del día', 'Organizá lo que comés por momento', 'utensils', link('Ver registro', '#nutricion'), 'peach')}
    ${Object.entries(meals).map(([type, info]) => {
      const items = mealItems(day, type);
      return `<div class="meal-row">${badge(info.icon, info.theme)}<div><div class="row-name">${info.name}</div>
        <div class="row-detail">${items.length ? items.map(item => e(item.name)).join(' · ') : 'Sin registros'}</div></div>
        <span class="row-amount"><strong>${integer(items.reduce((total, item) => total + item.total.calories, 0))}</strong> kcal</span>
        ${iconButton(`Agregar a ${info.name.toLowerCase()}`, 'meal', 'plus', `data-meal="${type}"`)}</div>`;
    }).join('')}</section>`;
}

function workoutRow(workout, full = false) {
  const cardio = Boolean(workout.cardioActivity);
  const details = cardio ? `Cardio · ${durationText(workout.minutes)}${workout.effort?` · ${effort[workout.effort]}`:''}${workout.distanceKm ? ` · ${fmt(workout.distanceKm)} km` : ''}`
    : `${durationText(workout.minutes)} · ${workout.exercises.length} ej.${workout.effort && !workout.exercises.some(exercise => exercise.effort) ? ` · ${effort[workout.effort]}` : ''}`;
  return `<div class="record-row">${badge(cardio ? 'pulse' : 'dumbbell')}<div class="record-info"><div class="row-name">${e(workout.name)}</div>
    <div class="row-detail">${details}${workout.reportedCalories!=null?' · Calorías del equipo':''}</div>${full&&cardio?`<div class="row-detail">${[workout.averageMet?`${fmt(workout.averageMet)} MET promedio`:null,workout.maxSpeedKph?`Máxima ${fmt(workout.maxSpeedKph)} km/h`:null,workout.averagePaceSecondsPerKm?`Ritmo ${Math.floor(workout.averagePaceSecondsPerKm/60)}:${String(workout.averagePaceSecondsPerKm%60).padStart(2,'0')} min/km`:null].filter(Boolean).join(' · ')}</div>`:''}${full && workout.notes ? `<div class="row-detail">${e(workout.notes)}</div>` : ''}</div>
    <span class="row-amount burned"><strong>+${integer(workout.calories)}</strong> kcal</span>
    ${full ? recordActions(cardio ? 'cardio' : 'workout', workout) : ''}</div>`;
}

function workoutOverview(day, hasDraft) {
  return `<section class="card dashboard-workouts">${header('Entrenamientos', 'Esfuerzo y gasto de tus sesiones', 'dumbbell', link('Ver sesiones', '#entrenamiento'))}
    ${day.workouts.length ? day.workouts.map(workout => workoutRow(workout)).join('') : empty('Todavía sin sesiones',
      'Empezá desde cero o cargá una de tus rutinas.', 'dumbbell', button(hasDraft ? 'Continuar sesión' : 'Registrar sesión', 'workout'))}</section>`;
}

export function trainingToday(day, draft, scheduled) {
  const completed=!draft?day.workouts.filter(row=>!row.cardioActivity).at(-1)??day.workouts.at(-1):null;
  if(completed) return `<section class="card training-today" data-session-state="completed">
    <div class="section-kicker">${icon('check')} Entrenamiento completado</div>${trainingObject(completed.cardioActivity?'cardio':'strength','training-art')}
    <h2>${e(completed.name)}</h2><p>${durationText(completed.minutes)} · ${integer(completed.calories)} kcal estimadas${completed.pending?' · Guardado en este teléfono':''}</p>
    <div class="profile-actions">${button('Editar sesión',completed.cardioActivity?'cardio':'workout','edit','primary',`data-id="${completed.id}"`)}
    ${button('Registrar otra sesión','workout','plus','subtle')}</div>
    ${completed.exercises?.length?`<details class="routine-preview" open><summary>Ver lo entrenado ${icon('down')}</summary><ul>${completed.exercises.map(ex=>`<li>${e(ex.name)} · ${ex.completedSets?.length??ex.sets} ${ex.measurement==='intervals'?'pasadas':'series'}</li>`).join('')}</ul></details>`:''}</section>`;
  const date = draft?.day && draft.day !== day.day ? dateName(draft.day) : '';
  const exercises = (draft ?? scheduled)?.exercises ?? [];
  const title = draft?.name || (draft ? 'Sesión en curso' : scheduled?.name ?? 'Entrenamiento');
  const description = draft ? `Borrador en este navegador${date ? ` · ${date}` : ''}`
    : scheduled ? `${exercises.length} ${exercises.length === 1 ? 'ejercicio' : 'ejercicios'} en la rutina` : 'No hay rutina programada para este día.';
  return `<section class="card training-today">
    <div class="section-kicker">${icon('dumbbell')} ${draft ? 'En curso' : 'Entrenamiento del día'}</div>
    ${trainingObject('strength', 'training-art')}
    <h2>${e(title)}</h2><p>${description}</p>
    ${button(draft ? 'Continuar entrenamiento' : scheduled ? 'Empezar entrenamiento' : 'Empezar sesión libre', 'workout', 'arrow', 'primary')}
    ${exercises.length?`<details class="routine-preview" open><summary>Ver ejercicios ${icon('down')}</summary><ul>${exercises.map(row=>`<li>${e(row.name||'Ejercicio sin nombre')}</li>`).join('')}</ul></details>`:''}
    ${scheduled || draft ? '' : link('Ver rutinas', '#entrenamiento/rutinas')}</section>`;
}

export function dashboard(day, draft, scheduled, user, today) {
  const completed=!draft?day.workouts.filter(row=>!row.cardioActivity).at(-1):null;
  const shortcuts = [
    ['meal', 'Registrar comida', 'Nutrición', trainingObject('apple', 'shortcut-object')],
    ['workout', draft ? 'Continuar sesión' : completed?'Editar sesión':'Registrar fuerza', 'Entrenamiento', trainingObject('strength', 'shortcut-object')],
    ['cardio', 'Registrar cardio', 'Actividad', trainingObject('cardio', 'shortcut-object')],
    ['wellness-edit', day.wellness ? 'Editar check-in' : 'Check-in Wellness', 'Bienestar', trainingObject('wellness', 'shortcut-object')],
  ];
  return `<header class="day-heading"><div>
    <time datetime="${e(day.day)}">${icon('calendar')} ${dateName(day.day)}</time>
    <h1>${day.day === today ? 'Tu día, a tu ritmo' : 'Tu diario'}<span>.</span></h1><p class="day-greeting">${e(user)}</p></div></header>
    <div class="day-shortcuts" role="group" aria-label="Acciones del día">${shortcuts.map(([action, label, category, art]) =>
      `<button type="button" class="day-shortcut" data-action="${action}" ${action==='workout'&&completed?`data-id="${completed.id}"`:''} aria-label="${label}"><span class="shortcut-copy"><small>${category}</small>
      <strong>${label}</strong><b class="shortcut-short">${({'meal':'Comida','workout':completed?'Editar':'Entrenar','cardio':'Cardio','wellness-edit':'Check-in'})[action]}</b></span>${art}${icon('arrow', 'shortcut-arrow')}</button>`).join('')}</div>
    <div class="dashboard dashboard-product"><div class="dashboard-summary">${balance(day)}${macroCard(day)}</div>${trainingToday(day, draft, scheduled)}
      <div class="daily-column">${mealOverview(day)}${workoutOverview(day, Boolean(draft))}</div>
      <a class="day-review card" href="#progreso/reportes"><span class="badge">${icon('layers')}</span><div><strong>Tu evolución, con perspectiva</strong><p>Revisá tus comparaciones y reportes.</p></div>${icon('arrow')}</a></div>`;
}

export function progressNavigation(current='') {
  return `<nav class="section-navigation" aria-label="Tu evolución">${[['#progreso','Resumen',''],['#progreso/reportes','Reportes','reportes'],['#wellness','Bienestar','wellness']].map(([href,label,key])=>`<a href="${href}" ${current===key?'aria-current="page"':''}>${label}</a>`).join('')}<a href="#objetivos" class="section-goals">${icon('target')}<span>Objetivos</span></a></nav>`;
}

const libraryControls = () => `<div class="library-controls" role="group" aria-label="Mostrar en mi biblioteca">${[['all','Todos'],['favorites','Favoritos'],['recent','Recientes']].map(([key,label])=>`<button type="button" data-library-filter="${key}" aria-pressed="${key==='all'}">${label}</button>`).join('')}</div>`;
const favoriteButton = (kind,id,name) => `<button type="button" class="icon-button library-favorite" data-library-favorite="${kind}:${e(id)}" aria-pressed="false" aria-label="Guardar ${e(name)} en favoritos"><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z"/></svg></button>`;

const tabs = (page, current, items) => `<nav class="tabs" aria-label="Secciones">${items.map(([key, name]) =>
  `<a href="#${page}${key ? '/' + key : ''}" ${current === key ? 'aria-current="page"' : ''}>${name}</a>`).join('')}</nav>`;

const nutrientChips = nutrition => `<div class="nutrient-chips">${macros.map(([key, label, short]) =>
  `<span class="pill" title="${label}">${short} ${fmt(nutrition[key])} g</span>`).join('')}</div>`;

const recordActions = (kind, item) => `<div class="record-actions">
  ${kind==='food'&&item.canEdit===false?'':iconButton(`Editar ${item.name}`, kind, 'edit', `data-id="${item.id}"`)}
  ${iconButton(`${kind==='food'?'Ocultar':'Eliminar'} ${item.name}`, 'delete', kind==='food'?'hide':'trash', `data-kind="${kind}" data-id="${item.id}"`, 'danger-text')}</div>`;

function foodCard(food) {
  return `<article class="card catalog-entry" data-food-name="${e(food.name)}" data-library-key="food:${e(food.id)}">${header(e(food.name), `${fmt(food.referenceAmount)} ${e(food.unit)} de referencia`, 'apple', favoriteButton('food',food.id,food.name), 'peach')}
    <span class="search-near" data-food-approximate hidden>Coincidencia similar</span>
    <strong>${integer(food.nutrition.calories)} kcal</strong>${nutrientChips(food.nutrition)}
    <div class="catalog-footer">${button('Registrar', 'meal', 'plus', '', `data-source="food" data-source-id="${food.id}"`)}${recordActions('food', food)}</div></article>`;
}

function recipeCard(recipe) {
  return `<article class="card catalog-entry" data-recipe-name="${e(recipe.name)}" data-library-key="recipe:${e(recipe.id)}">${header(e(recipe.name), `Rinde ${fmt(recipe.servings)} ${recipe.servings === 1 ? 'porción' : 'porciones'}`, 'utensils',
    `<span class="pill recipe-privacy" data-public="${Boolean(recipe.isPublic)}">${recipe.isPublic?'Pública':'Privada'}</span>`, 'peach')}
    ${recipe.sourceAuthor?`<p class="hint">Guardada de ${e(recipe.sourceAuthor)} · Tu copia</p>`:''}
    <strong>${integer(recipe.nutrition.calories)} kcal por porción</strong>${nutrientChips(recipe.nutrition)}
    <details class="recipe-ingredients"><summary>${recipe.ingredients.length} ingredientes ${icon('down')}</summary><ul class="exercise-list">${recipe.ingredients.map(i => `<li><span>${e(i.food.name)}</span><span>${fmt(i.quantity)} ${e(i.food.unit)}</span></li>`).join('')}</ul></details>
    <div class="catalog-footer">${button('Registrar', 'meal', 'plus', '', `data-source="recipe" data-source-id="${recipe.id}"`)}
      ${favoriteButton('recipe',recipe.id,recipe.name)}${iconButton(`Compartir ${recipe.name}`,'share-recipe','connect',`data-id="${recipe.id}"`)}${recordActions('recipe', recipe)}</div></article>`;
}

function mealSections(day) {
  return `<div class="page-stack">${Object.entries(meals).map(([type, info]) => {
    const entries = mealItems(day, type);
    const total = entries.reduce((sum, entry) => sum + entry.total.calories, 0);
    return `<section class="card">${header(info.name, `${integer(total)} kcal registradas`, info.icon,
      button('Agregar', 'meal', 'plus', '', `data-meal="${type}"`), info.theme)}
      ${entries.length ? entries.map(entry => `<div class="record-row"><div class="record-info"><div class="row-name">${e(entry.name)}</div>
      <div class="row-detail">${fmt(entry.quantity)} ${e(entry.unit)} · P ${fmt(entry.total.protein)} g · C ${fmt(entry.total.carbs)} g · G ${fmt(entry.total.fat)} g</div></div>
      <span class="row-amount"><strong>${integer(entry.total.calories)}</strong> kcal</span>${recordActions('meal', entry)}</div>`).join('') : '<p class="card-subtitle">Sin ítems registrados.</p>'}</section>`;
  }).join('')}</div>`;
}

export function nutritionView(day, catalog, tab, mealPlan, renderMealPlan, waterHistory) {
  const nav=tabs('nutricion', ['recetas','comunidad','compartidas'].includes(tab)?'recetas':tab,
    [['', 'Registro'], ['alimentos','Alimentos'], ['recetas','Recetas'], ['plan','Plan']]).replace('class="tabs"','class="tabs nutrition-nav"');
  if(tab==='agua')return `<a class="water-back" href="#nutricion">${icon('left')}Nutrición</a><div class="water-page" data-water-content>${waterView(day,waterHistory)}</div>`;
  const pages = {
    '': ['Nutrición', 'Registrá alimentos y seguí tus calorías y macros.', 'Registrar comida', 'meal'],
    alimentos: ['Alimentos de todos', 'Una biblioteca compartida: lo que agregás queda disponible para todos.', 'Nuevo alimento', 'food'],
    recetas: ['Mis recetas', 'Combiná ingredientes y calculá los valores por porción.', 'Nueva receta', 'recipe'],
    comunidad: ['Recetas de la comunidad', 'Ideas compartidas por otras personas. Guardá las que te gusten.', 'Nueva receta', 'recipe'],
    compartidas: ['Compartidas conmigo', 'Las recetas que te mandaron tus amigos, listas para tu diario.', 'Nueva receta', 'recipe'],
    plan: ['Plan semanal', 'Organizá tus recetas, porciones y compras de la semana.', 'Nueva receta', 'recipe'],
  };
  const [title, caption, actionLabel, action] = pages[tab];
  let body = mealSections(day);
  if (tab === 'alimentos') body = catalog.foods.length ? `<label class="field food-search"><span>Buscar alimentos</span>
    <input id="food-search" type="search" placeholder="Ej. té, pollo o tomate" autocomplete="off" maxlength="120"><small>Sin tildes y con tolerancia a errores. Las coincidencias más cercanas aparecen primero.</small></label>
    <p id="food-count" class="hint food-count" role="status">${catalog.foods.length} alimentos</p>
    <p id="food-search-empty" class="comparison-empty" hidden>Probá otro nombre o borrá la búsqueda para ver toda tu biblioteca.</p>
    <div class="catalog-layout">${catalog.foods.map(foodCard).join('')}</div>`
    : empty('Todavía no hay alimentos compartidos', 'Agregá un alimento con los datos de su etiqueta o porción para que todos puedan usarlo.', 'apple', button('Crear alimento', 'food'));
  if (tab === 'recetas') body = catalog.recipes.length ? `<p class="hint recipe-count" data-recipe-count role="status">${catalog.recipes.length} recetas</p><p class="comparison-empty" data-recipe-search-empty hidden>No encontramos esa receta. Probá otro nombre.</p><div class="catalog-layout" data-own-recipes>${catalog.recipes.map(recipeCard).join('')}</div>`
    : empty('Todavía no hay recetas', 'Usá alimentos de tu biblioteca para armar una receta.', 'utensils',
      catalog.foods.length ? button('Crear receta', 'recipe') : link('Ir a alimentos', '#nutricion/alimentos'));
  const recipeTabs=['recetas','comunidad','compartidas'].includes(tab);
  if(['comunidad','compartidas'].includes(tab)) body='<section class="social-recipes" data-social-recipes><p role="status">Buscando recetas…</p></section>';
  if(tab==='plan')body=renderMealPlan(mealPlan,catalog);
  const scopes=recipeTabs?`<div class="recipe-discovery"><nav class="recipe-scopes" aria-label="Elegir recetas">${[['recetas','Mías','utensils','Mis recetas'],['comunidad','Comunidad','users','Recetas de la comunidad'],
    ['compartidas','Compartidas','connect','Compartidas conmigo']].map(([key,label,symbol,full])=>`<a href="#nutricion/${key}" aria-label="${full}" ${tab===key?'aria-current="page"':''}>${icon(symbol)}<span>${label}</span></a>`).join('')}</nav>
    <label class="recipe-search field"><span>Buscar ${tab==='recetas'?'en mis recetas':tab==='comunidad'?'en la comunidad':'entre las compartidas'}</span><input data-recipe-search type="search" maxlength="120" placeholder="Pollo, ensalada, desayuno…" autocomplete="off"></label></div>`:'';
  const consumed = `<div class="nutrition-totals">${[['Calorías', integer(day.consumed.calories), 'kcal'],
    ...macros.map(([key, label]) => [label, fmt(day.consumed[key]), 'g'])].map(([label, number, unit]) =>
    `<div><span>${label}</span><strong>${number} <small>${unit}</small></strong></div>`).join('')}</div>`;
  return `${intro(tab ? 'Nutrición' : 'Registro del día', title, caption, button(actionLabel, action, 'plus', 'primary')+
    (recipeTabs?`<a href="#amigos" class="button subtle">${icon('user')}Mis amigos</a>`:''),
    trainingObject('apple', 'section-object')).replace('class="intro feature-intro"',`class="intro feature-intro${recipeTabs?' recipes-intro':''}"`)}
    ${nav}${scopes}${tab==='recetas'&&catalog.recipes.length||tab==='alimentos'&&catalog.foods.length?libraryControls():''}${tab?'':`<div class="nutrition-overview">${consumed}${waterMini(day)}</div>`}${body}`;
}

export const loadCaption = item => item.loadPlates != null ? `${fmt(item.loadPlates)} ${item.loadPlates === 1 ? 'placa' : 'placas'}`
  : item.loadKg != null ? `${fmt(item.loadKg)} kg` : '';

export const setBreakdown = (sets,measurement='reps') => sets?.length ? `<ul class="set-breakdown">${sets.map(set => {
  const load = loadCaption(set);
  return `<li>${measurement==='intervals'?'Pasada':'Serie'} ${set.number} · ${e(setCaption(set,measurement))}${load ? ` · ${load}` : ''}</li>`;
}).join('')}</ul>` : '';

const exerciseList = exercises => `<ul class="exercise-list">${exercises.map(x => {
  const load = loadCaption(x);
  return `<li data-superset="${Boolean(x.supersetGroup)}"><div>${e(x.name)}${x.supersetGroup?'<div class="row-detail superset-label">Superserie</div>':''}${x.effort ? `<div class="row-detail">Esfuerzo ${effort[x.effort].toLowerCase()}</div>` : ''}
    ${x.loadNote ? `<div class="row-detail">${e(x.loadNote)}</div>` : ''}${setBreakdown(x.completedSets,x.measurement)}</div>
    <span>${e(exerciseCaption(x))}${load ? ` · ${load}` : ''}</span></li>`;
}).join('')}</ul>`;

function routineCard(plan) {
  const days = plan.days.map(day => `<details class="plan-day">
    <summary><strong>${e(day.name)}</strong> <span class="row-detail">${day.weekday ? weekdays[day.weekday] : 'Sin día fijo'}</span></summary>
    <div class="plan-day-body">${exerciseList(day.exercises)}
      ${button('Usar este día', 'workout', 'plus', '', `data-routine="${day.id}"`)}</div></details>`).join('');
  return `<article class="card page-stack">${header(e(plan.name), `${plan.days.length} ${plan.days.length === 1 ? 'día' : 'días'}`, 'clipboard',
    plan.isActive ? '<span class="pill">Activa</span>' : '')}
    ${plan.objective ? `<p class="plan-objective"><strong>Objetivo:</strong> ${e(plan.objective)}</p>` : ''}
    <div class="catalog-footer">
    ${plan.days.length < 50 ? button('Agregar día', 'plan', 'plus', '', `data-id="${plan.id}" data-start-with-day="true"`) : ''}
    ${plan.isActive ? '' : button('Activar rutina', 'activate-plan', 'check', '', `data-id="${plan.id}"`)}
    ${recordActions('plan', plan)}</div><div class="page-stack">${days}</div></article>`;
}

export function trainingView(day, catalog, tab, hasDraft) {
  const routine = tab === 'rutinas';
  const body = routine ? (catalog.routinePlans.length ? `<div class="page-stack">${catalog.routinePlans.map(routineCard).join('')}</div>`
    : empty('Todavía no hay rutinas', 'Armá una rutina con sus días y ejercicios.', 'clipboard', button('Crear rutina', 'plan')))
    : (day.workouts.length ? `<div class="page-stack">${day.workouts.map(w => `<section class="card">${workoutRow(w, true)}
      ${w.cardioActivity ? '' : `<details class="workout-detail"><summary>Ver ejercicios</summary>${exerciseList(w.exercises)}</details>`}</section>`).join('')}</div>`
      : empty('Todavía sin sesiones', 'Registrá una sesión de fuerza o cardio.', 'dumbbell'));
  const heading = routine ? ['Mis rutinas', 'Armá una rutina para cada objetivo y organizala por días.', 'Nueva rutina', 'plan']
      : ['Entrenamientos', 'Registrá tus sesiones y su gasto calórico estimado.', hasDraft ? 'Continuar sesión' : 'Registrar sesión', 'workout'];
  const actions = button(heading[2], heading[3], 'plus', 'primary') + (!tab ? button('Registrar cardio', 'cardio', 'pulse') : '');
  return `${intro(routine ? 'Entrenamiento' : 'Registro del día', heading[0], heading[1], actions, trainingObject('strength', 'section-object'))}
    ${tabs('entrenamiento', tab, [['', 'Sesiones'], ['rutinas', 'Rutinas']])}${body}`;
}

export function accessView(access, registering) {
  if (access.needsSetup && !access.canSetup)
    return `<section class="card center-card">${badge('shield')}<h1>Configuración inicial</h1><p>Creá la primera cuenta desde la PC donde corre Ritmo.</p></section>`;
  const action = access.needsSetup ? 'setup' : registering ? 'register' : 'login';
  const creating = action !== 'login';
  const title = access.needsSetup ? 'Configurá tu cuenta' : creating ? 'Creá tu cuenta' : 'Entrá a Ritmo';
  const caption = access.needsSetup ? 'Tu diario actual va a quedar asociado a esta cuenta.' : creating
    ? 'Empezá tu propio diario de entrenamiento y nutrición.' : 'Tu entrenamiento, nutrición y progreso en un solo lugar.';
  return `<section class="card center-card account-card">${badge('shield')}<h1>${title}</h1><p>${caption}</p>
    <form id="login-form" data-mode="${action}" class="form-grid">
      <label class="field"><span>Usuario</span><input name="username" required minlength="3" maxlength="32"
        autocomplete="username" autocapitalize="none" spellcheck="false"></label>
      <label class="field"><span>Contraseña</span><input name="password" type="password" required minlength="10" maxlength="128"
        autocomplete="${creating ? 'new-password' : 'current-password'}">${creating ? '<small>Al menos 10 caracteres.</small>' : ''}</label>
      <div class="error" role="alert"></div><button class="button primary" type="submit">${creating ? 'Crear cuenta' : 'Entrar'}</button>
    </form>${access.needsSetup ? '' : button(creating ? 'Ya tengo cuenta' : 'Crear otra cuenta', 'switch-access', 'arrow', 'subtle')}</section>`;
}
