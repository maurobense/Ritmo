import { badge, button, e, effort, fmt, icon, iconButton, integer, intro, loadCaption, macros, modes, setBreakdown, progressNavigation } from './views.js?v=54';
import { bindComparison, clearTimeCharts, comparisonView, renderTimeChart } from './comparison.js?v=54';
import { trainingObject } from './objects.js?v=54';
import { exerciseCaption } from './exercise-measures.js?v=54';

export { clearTimeCharts };

const dateFormat = new Intl.DateTimeFormat('es-UY', { dateStyle: 'medium', timeZone: 'UTC' });
const historyDate = day => dateFormat.format(new Date(`${day}T00:00:00Z`));
const routineKey = row => row.routineId ?? `libre:${row.routineName}`;
const exerciseKey = row => row.routineExerciseId ?? row.exerciseName;
const option = (key, label, selected = false) => `<option value="${e(key)}"${selected ? ' selected' : ''}>${e(label)}</option>`;
const millisecondsPerDay = 86400000;
const dayTime = day => Date.parse(`${day}T00:00:00Z`);
const signed = value => `${value > 0 ? '+' : ''}${fmt(value)}`;
const weightFormat = new Intl.NumberFormat('es-UY', { maximumFractionDigits: 2 }).format;
const roundWeight = value => Math.sign(value) * Math.round(Math.abs(value) * 100) / 100;
const average = values => values.reduce((sum, value) => sum + value, 0) / values.length;
const periodStart = (day, days) => new Date(Math.max(dayTime('0001-01-01'), dayTime(day) - (days - 1) * millisecondsPerDay)).toISOString().slice(0, 10);
const within = (row, start, through) => row.day >= start && row.day <= through;
const stat = (label, value, detail) => `<div class="progress-stat"><span>${label}</span><strong>${value}</strong><small>${detail}</small></div>`;
function nutritionSummary(summary) {
  if (summary.error) return `<p role="alert" class="hint">${e(summary.error)}</p>`;
  if (!summary.rows) return '<p class="hint" role="status">Cargando tu seguimiento…</p>';
  const logged = summary.rows.filter(row => row.balance.mealsLogged > 0);
  const activity = summary.rows.filter(row => row.steps != null);
  const steps = activity.length ? stat('Promedio de pasos', integer(average(activity.map(row => row.steps))),
    `${activity.length} ${activity.length === 1 ? 'día registrado' : 'días registrados'}`) : '';
  if (!logged.length) return `<p class="hint">Registrá una comida para ver tus promedios de calorías y macros.</p>${steps}`;
  const withGoals = logged.filter(row => row.balance.budget != null);
  const metric = (label, key, unit, target) => {
    const relevant = logged.filter(row => target(row) != null && target(row) > 0);
    const value = average(logged.map(row => row.balance.consumed[key]));
    const matchedAverage = relevant.length ? average(relevant.map(row => row.balance.consumed[key])) : null;
    const targetAverage = relevant.length ? average(relevant.map(target)) : null;
    const percentage = targetAverage == null ? null : Math.round(100 * matchedAverage / targetAverage);
    const format = unit === 'kcal' ? integer : fmt;
    return `<div class="progress-metric"><div><strong>${label}</strong><span>${format(value)} ${unit}/día</span></div>
      ${percentage == null ? '' : `<div class="progress-meter" aria-hidden="true"><i style="width:${Math.min(100, percentage)}%"></i></div>
      <small>${percentage}% de la meta promedio de ${format(targetAverage)} ${unit} en días con meta</small>`}</div>`;
  };
  return `${withGoals.length ? `<p class="hint">Dentro del presupuesto ajustado en ${withGoals.filter(row => row.balance.remaining >= 0).length} de ${withGoals.length} días con comidas y meta.</p>` : ''}
    <div class="progress-metrics">${metric('Calorías consumidas', 'calories', 'kcal', row => row.balance.budget)}
    ${macros.map(([key, label]) => metric(label, key, 'g', row => row.targetMacros?.[key])).join('')}</div>
    <p class="hint">${logged.length} ${logged.length === 1 ? 'día con comidas registradas' : 'días con comidas registradas'}.</p>${steps}`;
}

function weeklyPulse(summary,weights,loads,through){
  if(summary?.error)return `<section class="card weekly-pulse"><h2>Tu resumen semanal</h2><p class="hint" role="alert">${e(summary.error)}</p><button type="button" class="button" data-action="retry-progress">Volver a intentar</button></section>`;
  if(!summary?.rows)return `<section class="card weekly-pulse"><p class="hint">Preparando tu resumen de 7 días…</p></section>`;
  const start=periodStart(through,7),previousStart=periodStart(start,8);
  const rows=summary.rows.filter(row=>within(row,start,through));
  const recentWeights=weights.filter(row=>within(row,start,through)).reverse();
  const weightChange=recentWeights.length>1?roundWeight(recentWeights.at(-1).weightKg-recentWeights[0].weightKg):null;
  const proteinDays=rows.filter(row=>row.balance.mealsLogged>0&&row.targetMacros?.protein>0);
  const protein=proteinDays.length?Math.round(100*average(proteinDays.map(row=>row.balance.consumed.protein/row.targetMacros.protein))):null;
  const wellness=rows.map(row=>row.wellness).filter(Boolean);
  const sleep=wellness.filter(row=>row.sleepHours!=null);const energy=wellness.filter(row=>row.energy!=null);
  const best=new Map();
  for(const load of loads.filter(row=>within(row,start,through))){const values=[load.loadKg,...(load.completedSets??[]).map(set=>set.loadKg)].filter(value=>value!=null);if(values.length)best.set(exerciseKey(load),Math.max(best.get(exerciseKey(load))??0,...values));}
  const previous=new Map();
  for(const load of loads.filter(row=>row.day>=previousStart&&row.day<start)){const values=[load.loadKg,...(load.completedSets??[]).map(set=>set.loadKg)].filter(value=>value!=null);if(values.length)previous.set(exerciseKey(load),Math.max(previous.get(exerciseKey(load))??0,...values));}
  const improved=[...best].filter(([key,value])=>previous.has(key)&&value>previous.get(key)).length;
  const tile=(tone,label,value,detail)=>`<article data-tone="${tone}"><span>${label}</span><strong>${value}</strong><small>${detail}</small></article>`;
  return `<section class="card weekly-pulse"><div class="weekly-pulse-head"><div><span class="section-kicker">Tu semana en una mirada</span><h2>Señales que cuentan una historia</h2></div><span class="pill">Últimos 7 días</span></div>
    <div class="weekly-pulse-grid">${tile('weight','Peso',weightChange==null?'Falta otra medición':`${signed(weightChange)} kg`,weightChange==null?'Registrá dos pesos para ver tendencia':'Cambio entre tus mediciones de la semana')}
    ${tile('strength','Fuerza',best.size?`${improved} mejoras`:'Sin cargas',best.size?`${best.size} ejercicios con carga esta semana`:'Registrá una sesión para comparar')}
    ${tile('protein','Proteína',protein==null?'Sin datos':`${protein}%`,protein==null?'Registrá comidas y una meta':`${proteinDays.length} días comparados con tu objetivo`)}
    ${tile('recovery','Recuperación',sleep.length?`${fmt(average(sleep.map(row=>row.sleepHours)))} h`:'Sin check-ins',energy.length?`Energía promedio ${fmt(average(energy.map(row=>row.energy)))}/7`:'Completá sueño y energía')}</div></section>`;
}

function exerciseHistory(loads) {
  if (!loads.length) return '<p class="card-subtitle">Todavía no hay cargas para esta selección.</p>';
  return loads.map(row => {
    const repetitions = row.repsMax ? `${row.reps}–${row.repsMax}` : row.reps;
    const details = row.source === 'sheet' ? 'Planilla' : exerciseCaption(row)+' · Sesión';
    return `<div class="record-row"><div class="record-info"><div class="row-name">${e(row.exerciseName)}</div>
      <div class="row-detail">${historyDate(row.day)} · ${e(row.routineName)} · ${details}${row.effort ? ` · ${effort[row.effort]}` : ''}</div>
      ${row.loadNote ? `<div class="row-detail">${e(row.loadNote)}</div>` : ''}${setBreakdown(row.completedSets,row.measurement)}</div>
      <span class="row-amount"><strong>${loadCaption(row) || '—'}</strong></span></div>`;
  }).join('');
}

function weightSummary(first, last, mode) {
  const paired = first && first.day !== last.day;
  const change = paired ? roundWeight(last.weightKg - first.weightKg) : null;
  const milestone = (label, amount) => `<div class="weight-milestone"><span>${label}</span>
    <strong>${amount == null ? '—' : `${weightFormat(amount)} <small>kg</small>`}</strong></div>`;
  let highlights;
  let message = 'Cada medición cuenta. Registrá otra para ver tu evolución.';
  let direction = 'neutral';
  if (mode === 'lose' || mode === 'gain') {
    const losing = mode === 'lose';
    const towardGoal = change != null && (losing ? change < 0 : change > 0);
    const opposite = change != null && change !== 0 && !towardGoal;
    const label = opposite ? (losing ? 'Peso ganado' : 'Peso perdido') : (losing ? 'Peso perdido' : 'Peso ganado');
    highlights = milestone(label, change == null ? null : Math.abs(change));
    if (towardGoal) {
      direction = 'toward';
      message = 'Vas en la dirección de tu objetivo.';
    } else if (opposite) {
      message = 'Seguí registrando para ver cómo cambia la tendencia.';
    } else if (change === 0) {
      message = 'Tu peso está en el mismo punto que al inicio.';
    }
  } else {
    highlights = milestone('Peso perdido', change == null ? null : Math.max(0, -change)) +
      milestone('Peso ganado', change == null ? null : Math.max(0, change));
    if (change === 0) {
      direction = mode === 'maintain' ? 'toward' : 'neutral';
      message = 'Estás en tu peso inicial.';
    } else if (change != null) {
      message = `Estás ${change < 0 ? 'por debajo' : 'por encima'} de tu peso inicial.`;
    }
  }
  return `<div class="weight-result weight-result--${direction}"><div class="weight-result-head">
    ${icon(direction === 'toward' ? 'check' : 'pulse')}<span>Cambio neto desde el inicio</span></div>
    <div class="weight-milestones">${highlights}</div><p>${message}</p></div>`;
}

function weightPanel(weights, day, start) {
  const measurements = weights.filter(row => row.day <= day.day);
  const recorded = measurements.filter(row => row.day >= start);
  const first = measurements.at(-1);
  const last = measurements[0];
  const firstInPeriod = recorded.at(-1);
  const span = firstInPeriod ? (dayTime(recorded[0].day) - dayTime(firstInPeriod.day)) / millisecondsPerDay : 0;
  const weekly = span >= 7 ? (recorded[0].weightKg - firstInPeriod.weightKg) * 7 / span : null;
  const goal = day.goal;
  const target = goal?.weeklyWeightChangeKg && goal.mode !== 'maintain'
    ? (goal.mode === 'lose' ? -1 : 1) * goal.weeklyWeightChangeKg : null;
  const weightPoint = (label, row) => `<div class="weight-point"><dt>${label}</dt>
    <dd>${weightFormat(row.weightKg)} <small>kg</small></dd><dd><time datetime="${e(row.day)}">${historyDate(row.day)}</time></dd></div>`;
  const historyRows = rows => rows.map(row => `<div class="record-row"><div class="record-info">
    <time class="row-name" datetime="${e(row.day)}">${historyDate(row.day)}</time></div>
    <span class="row-amount"><strong>${weightFormat(row.weightKg)} kg</strong></span>
    ${iconButton(`Editar peso del ${historyDate(row.day)}`, 'weight', 'edit', `data-day="${e(row.day)}"`)}</div>`).join('');
  return `<section class="card progress-panel weight-panel" aria-labelledby="weight-title">
    <div class="card-header"><div class="card-heading">${badge('pulse')}<div><h2 id="weight-title">Peso corporal</h2>
    <p class="card-subtitle">${goal ? modes[goal.mode] : 'Sin objetivo configurado'}</p></div></div></div>
    ${last ? `<dl class="weight-points">${weightPoint('Peso inicial', first)}${weightPoint('Peso actual', last)}</dl>
    ${weightSummary(first, last, goal?.mode)}
    <div class="weight-history"><div class="weight-history-head"><div><h3>Historial de peso</h3>
      <p class="hint">${recorded.length} ${recorded.length === 1 ? 'medición' : 'mediciones'} en el período</p></div>
      ${recorded.length ? `<button class="button" type="button" data-weight-chart-toggle aria-expanded="false" aria-controls="weight-chart">
        ${icon('pulse')}<span>Ver gráfico</span></button>` : ''}</div>
      ${recorded.length ? `<div id="weight-chart" class="weight-chart" hidden></div>
        <p class="hint">${weekly == null ? 'Para calcular el ritmo semanal, hacen falta dos mediciones separadas por al menos 7 días.'
          : `Ritmo del período: ${signed(weekly)} kg por semana.`}${target == null ? '' : ` Meta: ${signed(target)} kg por semana.`}</p>
        ${historyRows(recorded.slice(0, 3))}
        ${recorded.length > 3 ? `<details class="progress-history"><summary>Ver mediciones anteriores</summary>${historyRows(recorded.slice(3))}</details>` : ''}`
        : '<p class="hint">No hay mediciones en este período.</p>'}</div>`
    : '<p class="hint">Registrá tu peso para marcar tu punto de partida.</p>'}</section>`;
}

export function progressView({ loads, weights }, catalog, day, days, summary) {
  const start = periodStart(day.day, days);
  const defaultRoutine = catalog.routinePlans.find(plan => plan.isActive)?.days[0]?.id ?? '';
  const routineLabels = new Map(catalog.routinePlans.flatMap(plan => plan.days.map(day => [day.id,
    catalog.routinePlans.length > 1 ? `${plan.name} · ${day.name}` : day.name])));
  for (const row of loads) if (!routineLabels.has(routineKey(row))) routineLabels.set(routineKey(row), row.routineName);
  const periodOptions = [7, 14, 30, 90].map(value => option(value, `Últimos ${value} días`, value === days)).join('');
  return `${intro('Tu evolución', 'Progreso', 'Seguí tu peso, tus cargas y tu alimentación a lo largo del tiempo.',
    button('Registrar peso corporal', 'weight', 'plus', 'primary'), trainingObject('progress', 'section-object'))}
    ${progressNavigation()}
    <div class="progress-period"><label class="field"><span>Período hasta ${historyDate(day.day)}</span><select id="progress-period">
      ${periodOptions}</select></label></div>
    <div class="progress-dashboard">${weeklyPulse(summary,weights,loads,day.day)}${weightPanel(weights, day, start)}
    <section class="card progress-panel"><div class="card-header"><div class="card-heading">${badge('target')}
    <div><h2>Calorías y macros</h2><p class="card-subtitle">Promedios del período</p></div></div><a class="text-link" href="#objetivos">Ver objetivos</a></div>
    ${nutritionSummary(summary)}</section>
    <section class="card progress-loads"><div class="card-header"><div class="card-heading">${badge('dumbbell')}
    <div><h2>Historial de cargas</h2><p class="card-subtitle">Elegí un ejercicio para ver cómo cambió la carga que levantaste.</p></div></div></div>
    <div class="fields-2 progress-filters"><label class="field"><span>Ver ejercicios de</span><select id="progress-routine">
    ${Array.from(routineLabels, ([key, label]) => option(key, label, key === defaultRoutine)).join('')}
    ${option('', 'Todos los días', !defaultRoutine)}</select></label>
    <label class="field"><span>Ejercicio para ver</span><select id="progress-exercise"></select></label></div>
    <div id="progress-charts" class="progress-load-charts"></div>
    <details class="progress-history" open><summary>Ver historial de cargas</summary><div id="progress-loads" aria-live="polite"></div></details></section>
    ${comparisonView(periodOptions)}</div>`;
}

export function bindProgress(container, { loads, weights }, catalog, through, filters, summary) {
  const start = periodStart(through, Number(container.querySelector('#progress-period').value));
  bindComparison(container, { loads, weights }, catalog, summary, start, through, filters);
  const weightChart = container.querySelector('#weight-chart');
  const weightToggle = container.querySelector('[data-weight-chart-toggle]');
  if (weightToggle) {
    const toggleChart = visible => {
      weightToggle.setAttribute('aria-expanded', String(visible));
      weightToggle.querySelector('span').textContent = visible ? 'Ocultar gráfico' : 'Ver gráfico';
      weightChart.hidden = !visible;
      if (visible && !weightChart.firstElementChild) {
        const points = weights.filter(row => within(row, start, through)).slice().reverse().map(row => ({ day: row.day, value: row.weightKg }));
        renderTimeChart(weightChart, [{ label: 'Peso corporal', points, unit: 'kg', color: '#54e0ef' }],
          { label: 'Evolución del peso corporal' });
      }
    };
    if (filters.weightChart) toggleChart(true);
    weightToggle.addEventListener('click', () => {
      filters.weightChart = weightChart.hidden;
      toggleChart(filters.weightChart);
    });
  }
  const routine = container.querySelector('#progress-routine');
  const exercise = container.querySelector('#progress-exercise');
  const list = container.querySelector('#progress-loads');
  const chartHost = container.querySelector('#progress-charts');
  if ([...routine.options].some(option => option.value === filters.routine)) routine.value = filters.routine;
  const exerciseNames = new Map(catalog.routines.flatMap(item => item.exercises.map(row => [row.id, row.name])));
  const routineLoads = () => routine.value ? loads.filter(row => routineKey(row) === routine.value) : loads;
  const renderLoads = () => {
    const rows = routineLoads();
    const selected = (exercise.value ? rows.filter(row => exerciseKey(row) === exercise.value) : rows)
      .filter(row => within(row, start, through));
    list.innerHTML = exerciseHistory(selected);
    clearTimeCharts(chartHost);
    chartHost.replaceChildren();
    if (!exercise.value) {
      chartHost.innerHTML = '<p class="hint">Elegí un solo ejercicio para mostrar su gráfico.</p>';
      return;
    }
    for (const [key, unit, color] of [['loadKg', 'kg', '#ffa478'], ['loadPlates', 'placas', '#b59aff']]) {
      const byDay = new Map();
      for (const row of selected) {
        const values = [row[key], ...(row.completedSets ?? []).map(set => set[key])].filter(value => value != null);
        if (values.length) byDay.set(row.day, Math.max(byDay.get(row.day) ?? 0, ...values));
      }
      const points = [...byDay].reverse().map(([day, value]) => ({ day, value }));
      if (!points.length) continue;
      const panel = document.createElement('div');
      panel.className = 'progress-load-panel';
      const exerciseName = exercise.selectedOptions[0].textContent;
      panel.innerHTML = `<h3>${e(exerciseName)} <span>${unit}</span></h3>
        <div class="progress-stats">${stat('Última carga', `${fmt(points.at(-1).value)} ${unit}`, historyDate(points.at(-1).day))}
        ${stat('Mejor carga del período', `${fmt(Math.max(...points.map(point => point.value)))} ${unit}`, 'Máxima carga registrada por día')}</div>
        <div id="load-chart-${unit}"></div>`;
      chartHost.append(panel);
      renderTimeChart(panel.lastElementChild, [{ label: exerciseName, points, unit, color }],
        { label: `Evolución de ${exerciseName} en ${unit}` });
    }
    if (!chartHost.childElementCount) chartHost.innerHTML = '<p class="hint">Este ejercicio no tiene cargas en estas fechas. Probá con más días.</p>';
  };
  const populateExercises = () => {
    const choices = new Map();
    for (const row of routineLoads()) choices.set(exerciseKey(row), exerciseNames.get(row.routineExerciseId) ?? row.exerciseName);
    exercise.innerHTML = option('', choices.size ? 'Todos (solo historial)' : 'Sin ejercicios registrados') +
      Array.from(choices, ([key, label]) => option(key, label)).join('');
    const firstInPeriod = routineLoads().find(row => within(row, start, through) && (row.loadKg != null || row.loadPlates != null));
    if (filters.exercise === '' || choices.has(filters.exercise)) exercise.value = filters.exercise;
    else if (routine.value && firstInPeriod) exercise.value = exerciseKey(firstInPeriod);
    renderLoads();
  };
  routine.addEventListener('change', () => {
    filters.routine = routine.value;
    delete filters.exercise;
    populateExercises();
  });
  exercise.addEventListener('change', () => {
    filters.exercise = exercise.value;
    renderLoads();
  });
  populateExercises();
}
