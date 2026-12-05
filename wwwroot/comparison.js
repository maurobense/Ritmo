import { badge, e, fmt, icon, integer } from './views.js?v=54';
import { borgZone, legacyBorgMetric, wellnessMetrics } from './wellness.js?v=54';

const dateLabel = new Intl.DateTimeFormat('es-UY', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const dateText = day => dateLabel.format(new Date(`${day}T00:00:00Z`));
const timestamp = day => Date.parse(`${day}T00:00:00Z`);
const normalize = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
const palettes = {
  activity: ['#54e0ef', '#83aaff', '#89e3df'],
  exercise: ['#ffa478', '#ffd575', '#fc9477', '#ffc4a2'],
  nutrition: ['#b8ff45', '#7ae5a3', '#d7de7e'],
  wellness: ['#b59aff', '#f49dd4', '#e0b0ff'],
};
const emptyPair = { first: '', second: '' };
const categories = [
  ['activity', 'Peso y actividad', 'Ej. peso, pasos'],
  ['exercise', 'Ejercicios', 'Ej. press, sentadilla'],
  ['nutrition', 'Nutrición', 'Ej. calorías, proteína'],
  ['wellness', 'Wellness', 'Ej. sueño, energía'],
];
const valueText = (value, unit) => unit.startsWith('/') ? `${fmt(value)}${unit}`
  : `${['pasos', 'kcal'].includes(unit) ? integer(value) : fmt(value)} ${unit}`;
const dayPoint = (row, value) => ({ day: row.day, value });
const resizeObservers = new Map();

export function clearTimeCharts(container) {
  for (const [host, observer] of resizeObservers) {
    if (container && !container.contains(host)) continue;
    observer.disconnect();
    resizeObservers.delete(host);
  }
}

function seriesCatalog({ weights, loads }, catalog, summary, start, through) {
  const series = new Map();
  const add = (id, label, unit, category, points, details = {}) => {
    series.set(id, { id, label, unit, category, ...details, points: points.filter(point => Number.isFinite(point.value))
      .sort((a, b) => a.day.localeCompare(b.day)) });
  };
  const inRange = row => row.day >= start && row.day <= through;
  add('weight', 'Peso corporal', 'kg', 'activity', weights.filter(inRange).map(row => dayPoint(row, row.weightKg)));
  const rows = (summary.rows ?? []).filter(inRange);
  for (const [id, label, unit, category, read] of [
    ['steps', 'Pasos diarios', 'pasos', 'activity', row => row.steps],
    ['training', 'Tiempo de entrenamiento', 'min', 'activity', row => row.trainingMinutes || null],
    ['strength', 'Calorías de fuerza', 'kcal', 'activity', row => row.balance.activity?.strengthCalories || null],
    ['cardio', 'Calorías de cardio', 'kcal', 'activity', row => row.balance.activity?.cardioCalories || null],
    ['calories', 'Calorías consumidas', 'kcal', 'nutrition', row => row.balance.mealsLogged ? row.balance.consumed.calories : null],
    ['budget', 'Meta calórica ajustada', 'kcal', 'nutrition', row => row.balance.budget],
    ['protein', 'Proteína', 'g', 'nutrition', row => row.balance.mealsLogged ? row.balance.consumed.protein : null],
    ['carbs', 'Carbohidratos', 'g', 'nutrition', row => row.balance.mealsLogged ? row.balance.consumed.carbs : null],
    ['fat', 'Grasas', 'g', 'nutrition', row => row.balance.mealsLogged ? row.balance.consumed.fat : null],
  ]) add(id, label, unit, category, rows.map(row => dayPoint(row, read(row))));
  for (const [key, label, unit] of wellnessMetrics) {
    add(`wellness:${key}`, label, unit, 'wellness', rows.map(row => dayPoint(row, row.wellness?.[key])));
  }
  const [oldKey, oldLabel, oldUnit] = legacyBorgMetric;
  const oldScores = rows.filter(row => row.wellness?.[oldKey] != null);
  if (oldScores.length) add(`wellness:${oldKey}`, oldLabel, oldUnit, 'wellness', oldScores.map(row => dayPoint(row, row.wellness[oldKey])));

  const days = new Map(catalog.routinePlans.flatMap(plan => plan.days.map(day => [day.id,
    { label: `${plan.name} · ${day.name}`, names: new Map(day.exercises.map(exercise => [exercise.id, exercise.name])) }])));
  const exerciseSeries = new Map();
  for (const load of loads.filter(row => row.day <= through)) {
    const routine = days.get(load.routineId);
    const group = routine?.label ?? load.routineName;
    const routineKey = load.routineId ?? `libre:${load.routineName}`;
    const exerciseKey = load.routineExerciseId ?? load.exerciseName;
    for (const [key, unit] of [['loadKg', 'kg'], ['loadPlates', 'placas']]) {
      const values = [load[key], ...(load.completedSets ?? []).map(set => set[key])].filter(value => value != null);
      if (!values.length) continue;
      const id = `exercise:${JSON.stringify([routineKey, exerciseKey, unit])}`;
      if (!exerciseSeries.has(id)) exerciseSeries.set(id, { routineKey, group, unit,
        label: routine?.names.get(load.routineExerciseId) ?? load.exerciseName, byDay: new Map() });
      if (inRange(load)) {
        const { byDay } = exerciseSeries.get(id);
        byDay.set(load.day, Math.max(byDay.get(load.day) ?? 0, ...values));
      }
    }
  }
  const routines = new Map([...days].map(([id, day]) => [id, day.label]));
  const withLoads = new Set();
  for (const [id, item] of exerciseSeries) {
    add(id, item.label, item.unit, 'exercise', [...item.byDay].map(([day, value]) => ({ day, value })),
      { routineKey: item.routineKey, group: item.group });
    routines.set(item.routineKey, item.group);
    withLoads.add(item.routineKey);
  }
  for (const id of routines.keys()) if (!withLoads.has(id)) routines.delete(id);
  return { series, routines };
}

export function comparisonView(periodOptions) {
  return `<section class="card comparison" aria-labelledby="comparison-title">
    <div class="comparison-head"><div class="card-heading">${badge('layers')}<div><h2 id="comparison-title">Compará tus datos</h2>
      <p class="card-subtitle">Por ejemplo, compará tu peso corporal con las cargas de un ejercicio o con tus horas de sueño.</p></div></div></div>
    <div class="comparison-choose">
      <div class="comparison-choose-head"><div><h3>¿Qué querés ver?</h3>
        <p class="hint">Marcá los datos que quieras. Podés elegir de varias categorías.</p></div>
        <label class="field"><span>Cuántos días ver</span><select id="comparison-period">${periodOptions}</select></label></div>
      <div class="comparison-categories" role="group" aria-label="Categorías de datos">
        ${categories.map(([id, name]) => `<button type="button" data-comparison-category="${id}" aria-pressed="false">${name}</button>`).join('')}</div>
      <div class="comparison-controls">
        <label class="field"><span>Buscar en esta categoría</span><input type="search" data-comparison-search></label>
        <label class="field" data-comparison-routine-field><span>Ver ejercicios de un día de rutina</span><select data-comparison-routine></select></label>
      </div>
      <p class="hint" data-comparison-load-hint>El gráfico muestra la carga más alta que registraste cada día para ese ejercicio.</p>
      <div class="comparison-options" data-comparison-options role="group" aria-label="Datos que podés mostrar"></div>
    </div>
    <div class="comparison-selection"><h3>En el gráfico</h3>
      <div class="comparison-chips" data-comparison-chips aria-label="Datos seleccionados"></div></div>
    <div id="comparison-chart" data-comparison-plot></div>
    <details class="comparison-detail" data-comparison-display><summary>Cómo se muestran los datos</summary>
      <div class="comparison-detail-body"><label class="field"><span>Mostrar</span><select data-comparison-scale>
        <option value="units">Valores tal como los registraste</option><option value="change">Cuánto cambiaron en %</option></select></label>
        <p class="hint">Usá el porcentaje para comparar cuánto subió o bajó cada dato desde su primer registro en estas fechas.</p></div>
    </details><div data-comparison-insight></div></section>`;
}

function datedPairs(first, second) {
  const secondByDay = new Map(second.points.map(point => [point.day, point.value]));
  return first.points.filter(point => secondByDay.has(point.day)).map(point => [point.value, secondByDay.get(point.day)]);
}

function ranks(values) {
  const sorted = values.map((value, index) => ({ value, index })).sort((a, b) => a.value - b.value);
  const scores = [];
  for (let from = 0; from < sorted.length;) {
    let to = from + 1;
    while (to < sorted.length && sorted[to].value === sorted[from].value) to++;
    for (let index = from; index < to; index++) scores[sorted[index].index] = (from + to - 1) / 2;
    from = to;
  }
  return scores;
}

function rankCorrelation(pairs) {
  const center = (pairs.length - 1) / 2;
  const x = ranks(pairs.map(([a]) => a)).map(score => score - center);
  const y = ranks(pairs.map(([, b]) => b)).map(score => score - center);
  const variance = values => values.reduce((sum, value) => sum + value ** 2, 0);
  const denominator = Math.sqrt(variance(x) * variance(y));
  return denominator ? x.reduce((sum, value, i) => sum + value * y[i], 0) / denominator : null;
}

function insightText(first, second) {
  const pairs = datedPairs(first, second);
  if (pairs.length < 5) return `Hay ${pairs.length} días con ambos datos. Hacen falta al menos 5 para ver si tienden a cambiar juntos.`;
  const correlation = rankCorrelation(pairs);
  if (correlation == null) return `Hay ${pairs.length} días en común. Una serie quedó constante y no se puede calcular la asociación.`;
  const magnitude = Math.abs(correlation);
  const reading = magnitude < .3 ? 'Las dos series muestran poca asociación en estas fechas.'
    : correlation >= 0 ? 'Los valores más altos de una serie suelen coincidir con valores más altos de la otra.'
    : 'Los valores más altos de una serie suelen coincidir con valores más bajos de la otra.';
  return `${reading} ${pairs.length} días en común · Spearman ${fmt(correlation)}. Es una asociación de tus registros, no una causa.`;
}

export function renderTimeChart(host, active, { mode = 'units', label = 'Gráfico de comparación' } = {}) {
  clearTimeCharts(host);
  const omitted = active.filter(item => item.points.length && mode === 'change' && item.points[0].value === 0);
  const plotted = active.filter(item => item.points.length && !omitted.includes(item));
  if (!plotted.length) {
    const message = omitted.length ? 'Los datos elegidos empiezan en cero. Elegí «Valores tal como los registraste» para verlos.'
      : active.length ? 'No hay registros para los datos elegidos en estas fechas. Probá con más días o marcá otro dato.'
        : 'Marcá un dato arriba para verlo en el gráfico.';
    host.innerHTML = `<p class="comparison-empty">${message}</p>`;
    return;
  }

  const days = [...new Set(plotted.flatMap(item => item.points.map(point => point.day)))].sort();
  const minDay = timestamp(days[0]);
  const maxDay = timestamp(days.at(-1));
  const domains = new Map();
  const getUnit = item => mode === 'change' ? '%' : item.unit;
  const chartValue = (item, point) => mode === 'change' ? (point.value / item.points[0].value - 1) * 100 : point.value;
  const byDay = new Map(days.map(day => [day, []]));
  for (const item of plotted) {
    const unit = getUnit(item);
    const domain = domains.get(unit) ?? { low: Infinity, high: -Infinity };
    for (const point of item.points) {
      const value = chartValue(item, point);
      domain.low = Math.min(domain.low, value);
      domain.high = Math.max(domain.high, value);
      byDay.get(point.day).push({ item, raw: point.value, value });
    }
    domains.set(unit, domain);
  }
  for (const domain of domains.values()) {
    const extra = domain.low === domain.high ? Math.max(Math.abs(domain.low) * .06, .5) : (domain.high - domain.low) * .085;
    domain.low = mode === 'change' ? domain.low - extra : Math.max(0, domain.low - extra);
    domain.high += extra;
  }
  const singleScale = domains.size === 1;
  const instructions = `${host.id}-instructions`;
  host.innerHTML = `<div class="comparison-plot" tabindex="0" role="group" aria-label="${e(label)}"
    ${singleScale ? '' : `data-mixed-units style="--chart-units:${domains.size}"`}
    aria-describedby="${instructions}"><canvas aria-hidden="true"></canvas><div class="comparison-tooltip" hidden></div></div>
    <p class="hint comparison-instructions" id="${instructions}">Pasá por el gráfico, tocá un punto o usá las flechas del teclado para ver valores.
      ${singleScale ? '' : 'Cada unidad tiene su propio panel y eje vertical. Las fechas se alinean entre paneles.'}</p>
    ${omitted.length ? `<p class="hint">Sin cambio porcentual desde 0: ${omitted.map(item => e(item.label)).join(', ')}.</p>` : ''}
    <div class="sr-only" data-comparison-announcement aria-live="polite"></div>`;
  const field = host.querySelector('.comparison-plot');
  const canvas = field.querySelector('canvas');
  const tooltip = field.querySelector('.comparison-tooltip');
  const announce = host.querySelector('[data-comparison-announcement]');
  let selected = -1;
  let highlighted;
  let pointerY;
  let geometry;
  const draw = () => {
    const { clientWidth: width, clientHeight: height } = field;
    if (!width || !height) return;
    const screen = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * screen);
    canvas.height = Math.round(height * screen);
    const pen = canvas.getContext('2d');
    if (!pen) return;
    pen.scale(screen, screen);
    pen.font = '11px system-ui';
    const x1 = 53;
    const x2 = width - 20;
    const top = 18;
    const bottom = height - 30;
    const panels = new Map([...domains.keys()].map((unit, index) => {
      const step = (bottom - top) / domains.size;
      return [unit, { top: top + index * step + (singleScale ? 0 : 15),
        bottom: top + (index + 1) * step - (singleScale ? 0 : 8) }];
    }));
    const toX = day => minDay === maxDay ? (x1 + x2) / 2 : x1 + (timestamp(day) - minDay) / (maxDay - minDay) * (x2 - x1);
    const toY = (item, value) => {
      const { low, high } = domains.get(getUnit(item));
      const panel = panels.get(getUnit(item));
      return panel.bottom - (value - low) / (high - low) * (panel.bottom - panel.top);
    };
    geometry = { toX, width };
    pen.strokeStyle = '#2c394d';
    pen.fillStyle = '#b7c4d8';
    pen.textBaseline = 'middle';
    pen.textAlign = 'right';
    for (const [unit, domain] of domains) {
      const panel = panels.get(unit);
      const lines = singleScale ? 4 : 2;
      pen.textAlign = 'right';
      for (let i = 0; i <= lines; i++) {
        const y = panel.bottom - (panel.bottom - panel.top) * i / lines;
        pen.beginPath(); pen.moveTo(x1, y); pen.lineTo(x2, y); pen.stroke();
        const value = domain.low + (domain.high - domain.low) * i / lines;
        pen.fillText(`${fmt(value)}${unit === '%' ? '%' : ''}`, x1 - 7, y, x1 - 10);
      }
      if (unit !== '%') {
        pen.textAlign = 'left';
        pen.fillText(unit.startsWith('/') ? `sobre ${unit.slice(1)}` : unit, x1, panel.top - 8);
      }
    }
    for (const [index, day] of days.entries()) {
      if (index !== 0 && index !== days.length - 1 && (width < 450 || index !== Math.floor(days.length / 2))) continue;
      pen.textAlign = index === 0 ? 'left' : index === days.length - 1 ? 'right' : 'center';
      pen.fillText(dateText(day), toX(day), height - 12);
    }
    if (selected >= 0) {
      const x = toX(days[selected]);
      pen.strokeStyle = '#a3b4cc';
      pen.setLineDash([3, 4]);
      pen.beginPath(); pen.moveTo(x, top); pen.lineTo(x, bottom); pen.stroke();
    }
    for (const item of plotted) {
      pen.strokeStyle = pen.fillStyle = item.color;
      pen.globalAlpha = !highlighted || item.id === highlighted ? 1 : .22;
      pen.lineWidth = item.id === highlighted ? 3.4 : 2.5;
      pen.lineJoin = 'round';
      pen.setLineDash(item.dashed ? [5, 4] : []);
      if (plotted.length === 1 && item.points.length > 1) {
        const fill = pen.createLinearGradient(0, top, 0, bottom);
        fill.addColorStop(0, `${item.color}40`);
        fill.addColorStop(1, `${item.color}04`);
        pen.fillStyle = fill;
        pen.beginPath();
        pen.moveTo(toX(item.points[0].day), bottom);
        for (const point of item.points) pen.lineTo(toX(point.day), toY(item, chartValue(item, point)));
        pen.lineTo(toX(item.points.at(-1).day), bottom);
        pen.closePath();
        pen.fill();
        pen.fillStyle = item.color;
      }
      pen.beginPath();
      item.points.forEach((point, i) => {
        const x = toX(point.day);
        const y = toY(item, chartValue(item, point));
        if (i) pen.lineTo(x, y); else pen.moveTo(x, y);
      });
      pen.stroke();
      for (const point of item.points) {
        pen.beginPath();
        pen.arc(toX(point.day), toY(item, chartValue(item, point)), point.day === days[selected] ? 5 : 2.7, 0, 2 * Math.PI);
        pen.fill();
      }
    }
  };
  const show = (index, fromKeyboard = false) => {
    selected = index;
    if (index < 0) { tooltip.hidden = true; draw(); return; }
    const day = days[index];
    const entries = byDay.get(day);
    tooltip.innerHTML = `<strong>${dateText(day)}</strong>${entries.map(({ item, raw, value }) => {
      const zone = item.id === 'wellness:borgCr10' ? borgZone(raw) : null;
      return `<div><i style="--series:${item.color}"></i><span>${e(item.label)}</span>
        <b${zone ? ` data-borg-tone="${zone.tone}" title="${zone.label}"` : ''}>${valueText(raw, item.unit)}
        ${mode === 'change' ? ` (${fmt(value)}%)` : ''}</b></div>`;
    }).join('')}`;
    tooltip.hidden = false;
    draw();
    if (geometry) {
      tooltip.style.left = `${Math.max(6, Math.min(geometry.width - tooltip.offsetWidth - 6, geometry.toX(day) + 10))}px`;
      placeTooltip();
    }
    if (fromKeyboard) announce.textContent = tooltip.textContent;
  };
  const placeTooltip = () => {
    tooltip.style.top = `${Math.max(7, Math.min(field.clientHeight - tooltip.offsetHeight - 7, (pointerY ?? 0) + 12))}px`;
  };
  const pointAt = event => {
    if (!geometry) return;
    const bounds = field.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    pointerY = singleScale ? undefined : event.clientY - bounds.top;
    const closest = days.reduce((best, day, index) => Math.abs(geometry.toX(day) - x) < Math.abs(geometry.toX(days[best]) - x) ? index : best, 0);
    if (closest !== selected || tooltip.hidden) show(closest);
    else placeTooltip();
  };
  field.addEventListener('pointermove', event => { if (event.pointerType !== 'touch') pointAt(event); });
  field.addEventListener('pointerdown', pointAt);
  field.addEventListener('pointerleave', event => { if (event.pointerType !== 'touch') show(-1); });
  field.addEventListener('keydown', event => {
    if (event.key === 'Escape') { show(-1); return; }
    const next = { ArrowLeft: selected - 1, ArrowRight: selected + 1, Home: 0, End: days.length - 1 }[event.key];
    if (next == null) return;
    event.preventDefault();
    pointerY = undefined;
    show(Math.max(0, Math.min(days.length - 1, next)), true);
  });
  const observer = new ResizeObserver(() => selected >= 0 ? show(selected) : draw());
  resizeObservers.set(host, observer);
  observer.observe(field);
  draw();
  return id => { highlighted = id; draw(); };
}

export function bindComparison(container, progress, catalog, summary, start, through, filters) {
  const { series, routines } = seriesCatalog(progress, catalog, summary, start, through);
  const categoryButtons = [...container.querySelectorAll('[data-comparison-category]')];
  const routineField = container.querySelector('[data-comparison-routine-field]');
  const loadHint = container.querySelector('[data-comparison-load-hint]');
  const routine = container.querySelector('[data-comparison-routine]');
  const scale = container.querySelector('[data-comparison-scale]');
  const display = container.querySelector('[data-comparison-display]');
  const optionsList = container.querySelector('[data-comparison-options]');
  const search = container.querySelector('[data-comparison-search]');
  const chips = container.querySelector('[data-comparison-chips]');
  const host = container.querySelector('[data-comparison-plot]');
  const insight = container.querySelector('[data-comparison-insight]');
  const selected = filters.comparisonSeries ??= ['weight'];
  const pair = filters.comparisonPair ??= { ...emptyPair };
  let category = categories.some(([id])=>id===filters.comparisonCategory)?filters.comparisonCategory:(routines.size ? 'exercise' : 'activity');
  const option = (id, label) => `<option value="${e(id)}">${e(label)}</option>`;
  const unitLabel = unit => unit.startsWith('/') ? `Escala ${unit === '/10' ? '0' : unit === '/20' ? '6' : '1'} a ${unit.slice(1)}` : unit;
  const seriesLabel = item => [item.label, unitLabel(item.unit), item.group].filter(Boolean).join(' · ');
  const labelMemory = filters.comparisonLabels ??= {};
  let highlight;
  routine.innerHTML = option('', 'Todos los días') + [...routines].map(([id, label]) => option(id, label)).join('');
  if (routines.has(filters.comparisonRoutine)) routine.value = filters.comparisonRoutine;
  scale.value = filters.comparisonScale ?? 'units';
  display.open = !!filters.comparisonDisplayOpen;
  search.value = filters.comparisonSearch ?? '';

  const renderPicker = () => {
    for (const control of categoryButtons) {
      control.setAttribute('aria-pressed', String(control.dataset.comparisonCategory === category));
    }
    const exercises = category === 'exercise';
    routineField.hidden = !exercises || !routines.size;
    loadHint.hidden = !exercises || !routines.size;
    search.placeholder = categories.find(([id]) => id === category)[2];
    const words = normalize(search.value).split(/\s+/).filter(Boolean);
    const items = [...series.values()].filter(item => {
      if (item.category !== category || (exercises && routine.value && item.routineKey !== routine.value)) return false;
      const searchable = normalize(seriesLabel(item));
      return words.every(word => searchable.includes(word));
    });
    if (exercises) items.sort((a, b) => a.label.localeCompare(b.label, 'es', { sensitivity: 'base' }));
    optionsList.innerHTML = items.length ? items.map(item => {
      const detail = [unitLabel(item.unit), item.group, item.points.length ? '' : 'Sin registros en estas fechas'].filter(Boolean).join(' · ');
      return `<label class="comparison-option"><input type="checkbox" value="${e(item.id)}"${selected.includes(item.id) ? ' checked' : ''}>
        <span><strong>${e(item.label)}</strong><small>${e(detail)}</small></span></label>`;
    }).join('') : `<p class="hint" role="status">${exercises && !routines.size ? 'Los ejercicios aparecen acá cuando registrás sus cargas.'
      : 'No hay coincidencias. Probá con otra búsqueda o cambiá el filtro.'}</p>`;
    optionsList.scrollTop = 0;
  };
  const render = () => {
    const count = new Map();
    const active = selected.map(id => {
      const item = series.get(id) ?? { id, label: labelMemory[id] ?? 'Dato seleccionado', points: [], unit: '' };
      const category = item.category ?? 'activity';
      const shades = palettes[category];
      const index = count.get(category) ?? 0;
      count.set(category, index + 1);
      return { ...item, color: shades[index % shades.length], dashed: index >= shades.length };
    });
    chips.innerHTML = active.map(item => `<button type="button" data-remove-series="${e(item.id)}" class="comparison-chip"
      aria-label="Quitar ${e(seriesLabel(item))}" style="--series:${item.color}"><i></i><span>${e(seriesLabel(item))}
      ${item.points.length ? '' : '<small>Sin registros</small>'}</span>${icon('close')}</button>`).join('')
      || '<p class="hint">Todavía no elegiste datos.</p>';
    highlight = renderTimeChart(host, active, { mode: scale.value });
    const comparable = active.filter(item => item.points.length);
    if (comparable.length < 2) { insight.innerHTML = ''; return; }
    if (!comparable.some(item => item.id === pair.first)) pair.first = comparable[0].id;
    if (pair.second === pair.first || !comparable.some(item => item.id === pair.second)) pair.second = comparable.find(item => item.id !== pair.first).id;
    const options = comparable.map(item => option(item.id, seriesLabel(item))).join('');
    insight.innerHTML = `<details class="comparison-detail"${filters.comparisonInsightOpen ? ' open' : ''}><summary>¿Dos datos tienden a cambiar juntos?</summary>
      <div class="comparison-detail-body"><p class="hint">Elegí dos datos para buscar patrones en los días en que registraste ambos.</p>
      <div class="fields-2"><label class="field"><span>Primer dato</span><select data-insight-first>${options}</select></label>
      <label class="field"><span>Segundo dato</span><select data-insight-second>${options}</select></label></div>
      <p class="hint" data-insight-text></p></div></details>`;
    const detail = insight.firstElementChild;
    detail.addEventListener('toggle', () => { filters.comparisonInsightOpen = detail.open; });
    const first = insight.querySelector('[data-insight-first]');
    const second = insight.querySelector('[data-insight-second]');
    first.value = pair.first;
    second.value = pair.second;
    const update = () => {
      pair.first = first.value;
      pair.second = second.value;
      insight.querySelector('[data-insight-text]').textContent = pair.first === pair.second ? 'Elegí dos series distintas.'
        : insightText(series.get(pair.first), series.get(pair.second));
    };
    first.addEventListener('change', update);
    second.addEventListener('change', update);
    update();
  };
  for (const control of categoryButtons) {
    control.addEventListener('click', () => {
      if (category === control.dataset.comparisonCategory) return;
      category = filters.comparisonCategory = control.dataset.comparisonCategory;
      filters.comparisonSearch = search.value = '';
      renderPicker();
    });
  }
  routine.addEventListener('change', () => { filters.comparisonRoutine = routine.value; renderPicker(); });
  search.addEventListener('input', () => { filters.comparisonSearch = search.value; renderPicker(); });
  scale.addEventListener('change', () => { filters.comparisonScale = scale.value; render(); });
  display.addEventListener('toggle', () => { filters.comparisonDisplayOpen = display.open; });
  const pickHighlight = event => highlight?.(event.target.closest('button')?.dataset.removeSeries);
  chips.addEventListener('pointerover', pickHighlight);
  chips.addEventListener('pointerleave', () => highlight?.());
  chips.addEventListener('focusin', pickHighlight);
  chips.addEventListener('focusout', () => highlight?.());
  optionsList.addEventListener('change', ({ target }) => {
    const index = selected.indexOf(target.value);
    if (target.checked && index === -1) {
      labelMemory[target.value] = seriesLabel(series.get(target.value));
      selected.push(target.value);
    } else if (!target.checked && index >= 0) {
      selected.splice(index, 1);
    }
    render();
  });
  chips.addEventListener('click', event => {
    const control = event.target.closest('[data-remove-series]');
    if (!control) return;
    const index = selected.indexOf(control.dataset.removeSeries);
    if (index >= 0) selected.splice(index, 1);
    const checkbox = [...optionsList.querySelectorAll('input')].find(input => input.value === control.dataset.removeSeries);
    if (checkbox) checkbox.checked = false;
    render();
    const remaining = chips.querySelectorAll('button');
    (remaining[index] ?? remaining[remaining.length - 1]
      ?? categoryButtons.find(button => button.dataset.comparisonCategory === category)).focus();
  });
  renderPicker();
  render();
}
