import { badge, button, e, fmt, icon, iconButton, dateName } from './views.js?v=54';
import { number } from './forms.js?v=54';
import { trainingObject } from './objects.js?v=54';

const groups = [
  { id: 'day', title: 'Tu día', icon: 'sun', questions: [
    ['mood', 'Ánimo', '¿Cómo estuvo tu ánimo?', 'Muy bajo', 'Muy alto', 'sun'],
    ['energy', 'Energía', '¿Cuánta energía tuviste?', 'Muy baja', 'Muy alta', 'bolt'],
    ['stress', 'Estrés', '¿Cuánto estrés sentiste?', 'Nada', 'Mucho', 'pulse'],
    ['motivation', 'Motivación', '¿Cuántas ganas tuviste de entrenar?', 'Ninguna', 'Muchas', 'target'],
  ] },
  { id: 'rest', title: 'Descanso', icon: 'moon', questions: [
    ['sleepQuality', 'Calidad de sueño', '¿Cómo dormiste?', 'Muy mal', 'Muy bien', 'moon'],
    ['recovery', 'Recuperación', '¿Qué tan recuperado te sentís?', 'Nada', 'Totalmente', 'pulse'],
    ['soreness', 'Dolor muscular', '¿Cuánto dolor muscular sentís?', 'Nada', 'Mucho', 'dumbbell'],
    ['fatigue', 'Fatiga', '¿Cuánto cansancio acumulado sentís?', 'Nada', 'Mucho', 'bolt'],
  ] },
  { id: 'training', title: 'Entreno', icon: 'dumbbell', questions: [] },
];
const questions = groups.flatMap(group => group.questions);

export const wellnessMetrics = [
  ['sleepHours', 'Horas de sueño', 'h'],
  ...questions.map(([name, label]) => [name, label, '/7']),
  ['borgCr10', 'Intensidad · Borg', '/10'],
];

export const legacyBorgMetric = ['borgRpe', 'Intensidad · Borg anterior', '/20'];
const borgZones = [
  { value: 0, tone: 'rest', label: 'Sin esfuerzo' },
  { value: 1, tone: 'easy', label: 'Muy suave' },
  { value: 3, tone: 'steady', label: 'Moderado' },
  { value: 5, tone: 'strong', label: 'Intenso' },
  { value: 7, tone: 'heavy', label: 'Muy intenso' },
  { value: 9, tone: 'peak', label: 'Casi máximo' },
  { value: 10, tone: 'peak', label: 'Máximo' },
];

export function borgZone(value) {
  if (!Number.isFinite(value) || value < 0 || value > 10) return null;
  if (value > 0 && value < 1) return { tone: 'easy', label: 'Apenas perceptible' };
  return borgZones.findLast(zone => value >= zone.value);
}

const recordedMetrics = entry => [...wellnessMetrics, legacyBorgMetric].filter(([name]) => entry[name] != null);

const measurement = ([name, label, unit], entry) => {
  const value = entry[name];
  if (value == null) return '';
  const zone = name === 'borgCr10' ? borgZone(value) : null;
  return `<span class="wellness-value"${zone ? ` data-borg-tone="${zone.tone}"` : ''}>${label}
    <strong>${fmt(value)}${unit === 'h' ? ' h' : unit}</strong>${zone ? ` · ${zone.label}` : ''}</span>`;
};

function rating([name, label, prompt, low, high, symbol], entry) {
  return `<fieldset class="wellness-question"><legend class="sr-only">${label}</legend>
    <div class="wellness-question-head"><strong>${icon(symbol)} ${label}</strong>
      <button type="button" class="text-link wellness-clear" data-clear-rating="${name}" aria-label="Quitar respuesta de ${label.toLowerCase()}" hidden>Quitar</button></div>
    <p class="hint">${prompt}</p>
    <div class="wellness-scale" aria-label="${label}">${Array.from({ length: 7 }, (_, i) => {
      const value = i + 1;
      const description = value === 1 ? `, ${low}` : value === 7 ? `, ${high}` : '';
      return `<label><input type="radio" name="${name}" value="${value}" aria-label="${value}${description}"${entry?.[name] === value ? ' checked' : ''}><span>${value}</span></label>`;
    }).join('')}</div><div class="wellness-anchors hint"><span>${low}</span><span>${high}</span></div></fieldset>`;
}

const weekLabel = new Intl.DateTimeFormat('es-UY', { weekday: 'short', timeZone: 'UTC' });
function energyWeek(day, history) {
  const records = new Map((history.rows ?? []).map(row => [row.day, row.wellness]));
  records.set(day.day, day.wellness);
  const lastDay = Date.parse(`${day.day}T00:00:00Z`);
  const week = Array.from({ length: 7 }, (_, index) => {
    const time = new Date(lastDay - (6 - index) * 86400000);
    const date = time.toISOString().slice(0, 10);
    const entry = records.get(date);
    const energy = entry?.energy;
    return `<button type="button" data-action="wellness-day" data-day="${date}" class="energy-day"
      ${index === 6 ? 'aria-current="date"' : ''}
      aria-label="${dateName(date)}, ${energy == null ? 'sin energía registrada' : `energía ${energy} de 7`}"
      title="${energy == null ? 'Sin energía registrada' : `Energía ${energy}/7`}">
      <span class="energy-day-track" aria-hidden="true"><i style="--energy:${energy ?? 0}"></i><b>${energy ?? '·'}</b></span>
      <span aria-hidden="true">${weekLabel.format(time).replace('.', '')}</span></button>`;
  }).join('');
  return `<div class="energy-week"><h2>Energía en 7 días</h2><div class="energy-days">${week}</div>
    <p>${history.rows ? 'Tocá un día para ver su registro.' : history.error ? 'El historial de energía no está disponible.' : 'Cargando tu semana…'}</p></div>`;
}

export function wellnessView(day, history) {
  const entry = day.wellness;
  const previous = history.rows?.filter(row => row.wellness && row.day !== day.day) ?? [];
  return `<section class="wellness-cover" aria-labelledby="wellness-title">
    <div class="wellness-cover-copy">${trainingObject('wellness', 'wellness-art')}<time datetime="${e(day.day)}">${icon('calendar')} ${dateName(day.day)}</time>
      <h1 id="wellness-title">Wellness<span>.</span></h1><p>¿Cómo te sentiste?</p>
      <div class="wellness-cover-actions">${button(entry ? 'Editar check-in' : 'Hacer check-in', 'wellness-edit', entry ? 'edit' : 'sun', 'primary')}
        <a href="#progreso" class="button">Comparar datos ${icon('arrow')}</a></div></div>
    ${energyWeek(day, history)}</section>
    <div class="wellness-layout"><section class="card wellness-today" aria-labelledby="wellness-today-title">
      <div class="card-header"><div class="card-heading">${badge(entry ? 'check' : 'clipboard', 'lilac')}<div>
      <h2 id="wellness-today-title">Tu registro</h2><p class="card-subtitle">${dateName(day.day)}</p></div></div></div>
      ${entry ? `<div class="wellness-values">${recordedMetrics(entry).map(item => measurement(item, entry)).join('')}</div>
        ${entry.notes ? `<p class="wellness-notes">${e(entry.notes)}</p>` : ''}`
        : '<p class="hint">Todavía no hay registro. Podés empezar con tu ánimo, el descanso o cómo sentiste el entrenamiento.</p>'}</section>
    <section class="card" aria-labelledby="wellness-history-title"><div class="card-header"><div class="card-heading">${badge('calendar')}
      <div><h2 id="wellness-history-title">Registros anteriores</h2><p class="card-subtitle">30 días hasta la fecha elegida</p></div></div></div>
      ${history.error ? `<p class="error" role="alert">${e(history.error)}</p>` : !history.rows ? '<p class="hint" role="status">Cargando registros…</p>'
        : previous.length ? previous.map(({ day, wellness }) => `<details class="wellness-record"><summary><strong>${dateName(day)}</strong>
          <span class="hint">${recordedMetrics(wellness).length} mediciones</span></summary>
          <div class="wellness-record-body"><div class="wellness-values">${recordedMetrics(wellness).map(item => measurement(item, wellness)).join('')}</div>
          ${wellness.notes ? `<p class="wellness-notes">${e(wellness.notes)}</p>` : ''}
          ${iconButton(`Editar wellness del ${dateName(day)}`, 'wellness-edit', 'edit', `data-day="${e(day)}"`)}</div></details>`).join('')
          : '<p class="hint">Todavía no hay otros registros en este período.</p>'}</section></div>`;
}

function borgPicker(entry) {
  return `<fieldset class="borg-question" data-borg-tone="rest"><legend class="sr-only">Esfuerzo percibido · Borg</legend>
    <div class="borg-meter"><div class="borg-meter-copy">
      <p class="borg-caption">${icon('pulse')} Esfuerzo percibido · Borg</p>
      <div class="borg-value"><strong data-borg-value>—</strong><span>/10</span></div>
      <p data-borg-label>Sin marcar</p></div>
      <div class="borg-bars" aria-hidden="true">${Array.from({ length: 11 }, (_, level) =>
        `<i data-borg-bar="${level}" data-borg-tone="${borgZone(level).tone}" style="--level:${level}"></i>`).join('')}</div></div>
    <label class="borg-slider"><strong>¿Qué tan exigente sentiste la sesión completa?</strong>
      <input type="range" data-borg-slider min="0" max="10" step=".1" aria-label="Esfuerzo Borg de 0 a 10" aria-describedby="borg-hint">
    </label>
    <div class="borg-anchors" role="group" aria-label="Referencias de esfuerzo">
      ${borgZones.filter(({ value }) => value !== 9).map(({ value, tone, label }) =>
        `<button type="button" data-borg-score="${value}" data-borg-tone="${tone}" aria-pressed="false"><strong>${value}</strong><span>${label}</span></button>`).join('')}</div>
    <div class="borg-exact">${number('Valor exacto', 'borgCr10', entry?.borgCr10, { min: 0, max: 10, step: '0.1', required: false, placeholder: 'Ej. 7,5' })}
      <button type="button" class="text-link" data-borg-clear hidden>Quitar intensidad</button></div>
    <p class="hint" id="borg-hint">Deslizá o tocá una referencia. Si no entrenaste, podés dejarlo vacío.</p>
    ${entry?.borgRpe == null ? '' : `<p class="hint">Registro en la escala anterior: ${fmt(entry.borgRpe)}/20.</p>`}</fieldset>`;
}

function bindBorg(form) {
  const picker = form.querySelector('.borg-question');
  const score = form.elements.borgCr10;
  const slider = picker.querySelector('[data-borg-slider]');
  const references = picker.querySelectorAll('[data-borg-score]');
  const bars = picker.querySelectorAll('[data-borg-bar]');
  const clear = picker.querySelector('[data-borg-clear]');
  const valueText = picker.querySelector('[data-borg-value]');
  const label = picker.querySelector('[data-borg-label]');
  const refresh = () => {
    const value = score.valueAsNumber;
    const zone = borgZone(value);
    picker.dataset.borgTone = zone?.tone ?? 'rest';
    valueText.textContent = zone ? fmt(value) : '—';
    label.textContent = zone?.label ?? 'Sin marcar';
    slider.value = zone ? value : 0;
    slider.setAttribute('aria-valuetext', zone ? `${fmt(value)} de 10, ${zone.label}` : 'Sin marcar');
    clear.hidden = !score.value;
    for (const bar of bars) bar.classList.toggle('is-lit', Number(bar.dataset.borgBar) <= value);
    for (const reference of references) {
      reference.setAttribute('aria-pressed', String(value === Number(reference.dataset.borgScore)));
    }
  };
  const select = value => {
    score.value = value;
    refresh();
  };
  for (const reference of references) reference.addEventListener('click', () => select(reference.dataset.borgScore));
  slider.addEventListener('input', () => select(slider.value));
  slider.addEventListener('change', () => select(slider.value));
  clear.addEventListener('click', () => { select(''); score.focus(); });
  score.addEventListener('input', refresh);
  refresh();
}

export function wellnessEditor(day, entry) {
  return {
    title: entry ? 'Editar check-in' : 'Check-in de Wellness', copy: `${dateName(day)} · Completá solo lo que quieras.`,
    focusHeading: true,
    presentation: 'wellness-sheet',
    fields: `<nav class="checkin-tabs" aria-label="Partes del check-in">${groups.map(({ id, title, icon: symbol }, index) =>
      `<button type="button" data-checkin-tab="${id}" aria-controls="checkin-${id}" aria-pressed="${index === 0}">${icon(symbol)}
        <span>${title}</span><span class="checkin-done" aria-hidden="true" hidden>${icon('check')}</span><span class="sr-only" data-checkin-status></span></button>`).join('')}</nav>
      ${groups.map(({ id, title, questions: items }, index) => `<section id="checkin-${id}" class="checkin-panel" data-checkin-panel="${id}" aria-label="${title}"${index ? ' hidden' : ''}>
        ${id === 'rest' ? number('¿Cuántas horas dormiste?', 'sleepHours', entry?.sleepHours,
          { max: 24, step: '0.01', required: false, placeholder: 'Ej. 7,5' }) : ''}
        ${items.length ? `<div class="wellness-questions">${items.map(item => rating(item, entry)).join('')}</div>` : borgPicker(entry)}
        ${id === 'day' ? `<label class="field"><span>Notas (opcional)</span><textarea name="notes" rows="2" maxlength="500"
          placeholder="Algo que quieras recordar de este día">${e(entry?.notes)}</textarea></label>` : ''}</section>`).join('')}`,
    init: form => {
      form.classList.add('checkin-form');
      bindBorg(form);
      const tabs = [...form.querySelectorAll('[data-checkin-tab]')];
      const panels = [...form.querySelectorAll('[data-checkin-panel]')];
      const activate = id => {
        for (const panel of panels) panel.hidden = panel.dataset.checkinPanel !== id;
        for (const tab of tabs) {
          tab.setAttribute('aria-pressed', String(tab.dataset.checkinTab === id));
        }
      };
      for (const tab of tabs) tab.addEventListener('click', () => activate(tab.dataset.checkinTab));
      if (entry?.borgCr10 != null || entry?.borgRpe != null) activate('training');
      form.addEventListener('invalid', event => {
        const panel = event.target.closest('[data-checkin-panel]');
        if (panel?.hidden) activate(panel.dataset.checkinPanel);
      }, true);
      function refresh() {
        for (const control of form.querySelectorAll('[data-clear-rating]')) {
          control.hidden = !form.querySelector(`[name="${control.dataset.clearRating}"]:checked`);
        }
        for (const [index, panel] of panels.entries()) {
          const answered = [...panel.querySelectorAll('input[name], textarea')].some(input =>
            input.type === 'radio' ? input.checked : input.value.trim() !== '' && input.validity.valid);
          tabs[index].querySelector('.checkin-done').hidden = !answered;
          tabs[index].querySelector('[data-checkin-status]').textContent = answered ? ', con datos' : '';
        }
      }
      form.addEventListener('input', refresh);
      form.addEventListener('change', refresh);
      form.addEventListener('click', event => {
        const control = event.target.closest('[data-clear-rating]');
        const checked = control && form.querySelector(`[name="${control.dataset.clearRating}"]:checked`);
        if (checked) {
          checked.checked = false;
          checked.focus();
        }
        refresh();
      });
      refresh();
    },
    read: form => ({ notes: form.elements.notes.value, ...Object.fromEntries(wellnessMetrics.map(([name]) => {
      const value = form.elements.namedItem(name).value;
      return [name, value === '' ? null : Number(value)];
    })) }),
  };
}
