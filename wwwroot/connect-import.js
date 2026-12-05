import { e, fmt } from './views.js?v=54';
import { planningDetails, planningEditor } from './connect-plans.js?v=54';
import { measurements, normalizeRoutineMeasures, exerciseCaption, setCaption } from './exercise-measures.js?v=54';
import {clockMinutes,durationText} from './session-duration.js?v=54';

const maxBytes = 100 * 1024;
const byteLength = text => new TextEncoder().encode(text).length;
const isExport = value => value && typeof value === 'object' && Array.isArray(value.records);
const badReply = 'Pedile a ChatGPT «Exportá mis registros para Ritmo», tocá «Copiar» en el recuadro y pegalo acá.';

export function readExport(text) {
  const reply = text.replace(/^\uFEFF/, '').trim();
  if (!reply) throw new Error('Pegá acá la respuesta de ChatGPT para continuar.');
  if (byteLength(reply) > maxBytes + 8192) throw new Error('La respuesta es muy larga. Pedile a ChatGPT que exporte menos registros por vez.');
  const plain = readPlainText(reply);
  const candidates = plain.length ? plain.map(file => ({ file })) : readStructured(reply);
  if (candidates.length > 1) throw new Error('Hay más de una exportación en el texto. Copiá solo la que querés guardar.');
  if (!candidates.length) throw new Error(badReply);
  const match = candidates[0];
  match.file.records?.forEach(normalizeRoutineMeasures);
  if (match.file.version !== 1) throw new Error('Volvé a copiar el mensaje de Ritmo y pedile a ChatGPT una nueva exportación.');
  if (!match.file.records.length) throw new Error('La respuesta está vacía. Contale a ChatGPT qué querés registrar y pedile que lo exporte.');
  if (match.file.records.length > 30 || byteLength(match.raw ?? JSON.stringify(match.file)) > maxBytes)
    throw new Error('La respuesta es muy larga. Pedile a ChatGPT que exporte hasta 30 registros por vez.');
  return match;
}

function readStructured(reply) {
  const candidates = [];
  const collect = raw => {
    try {
      const file = JSON.parse(raw);
      if (isExport(file)) candidates.push({ file, raw });
    } catch { /* Outside the export, ChatGPT may include regular prose. */ }
  };
  try {
    const file = JSON.parse(reply);
    if (isExport(file)) candidates.push({ file, raw: reply });
  } catch {
    let start = -1;
    let depth = 0;
    let quoted = false;
    let escaped = false;
    for (let i = 0; i < reply.length; i++) {
      const char = reply[i];
      if (quoted) {
        if (escaped) escaped = false;
        else if (char === '\\') escaped = true;
        else if (char === '"') quoted = false;
      } else if (char === '{') {
        if (depth++ === 0) start = i;
      } else if (depth > 0) {
        if (char === '"') quoted = true;
        if (char === '}' && --depth === 0) collect(reply.slice(start, i + 1));
      }
    }
  }
  return candidates;
}

const mealTypes = { breakfast: 'Desayuno', lunch: 'Almuerzo', snack: 'Merienda', dinner: 'Cena' };
const efforts = { light: 'Suave', moderate: 'Moderado', hard: 'Intenso' };
const activities = { walking: 'Caminata', running: 'Trote o carrera', cycling: 'Bicicleta', elliptical: 'Elíptico',
  rowing: 'Remo', swimming: 'Natación', stairs: 'Escaladora o escaleras', other: 'Otro cardio' };
const wellness = { sleepHours: 'Horas de sueño', sleepQuality: 'Calidad de sueño', energy: 'Energía', mood: 'Ánimo',
  stress: 'Estrés', fatigue: 'Fatiga', soreness: 'Dolor muscular', recovery: 'Recuperación', motivation: 'Motivación',
  borgCr10: 'Esfuerzo Borg' };
const read = (object, path) => path.split('.').reduce((value, key) => value?.[key], object);
const caption = (value, unit) => Number.isFinite(value) ? `${fmt(value)} ${unit}` : '';

const normalize = text => text.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();
const choose = options => value =>
  Object.entries(options).find(([, label]) => normalize(label) === normalize(value))?.[0] ?? value;
const types = { comida: 'meal', fuerza: 'training', cardio: 'cardio', pasos: 'steps', 'peso corporal': 'weight', bienestar: 'wellness',
  rutina: 'routine', 'carga historica': 'load', 'alimento de biblioteca': 'food', 'receta de biblioteca': 'recipe', perfil: 'profile', objetivo: 'goal' };
const weekdays = { 1:'Lunes', 2:'Martes', 3:'Miércoles', 4:'Jueves', 5:'Viernes', 6:'Sábado', 7:'Domingo' };
const goalModes = { lose:'Bajar de peso', maintain:'Mantener peso', gain:'Ganar peso' };
const dayValue = value => {
  const match = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(value);
  if (!match) throw badText();
  return match[3] + '-' + match[2] + '-' + match[1];
};
const badText = () => new Error('La respuesta quedó incompleta o tiene un dato que no se entiende. Pedile a ChatGPT que la exporte de nuevo y copiá el recuadro completo.');
const numberValue = text => {
  if (!/^-?\d+(?:[,.]\d+)?$/.test(text)) throw badText();
  const value = Number(text.replace(',', '.'));
  if (!Number.isFinite(value)) throw badText();
  return value;
};
const weight = ['weightKg', numberValue];
const duration = {
  'peso corporal (kg)': weight, minutos: ['minutes', numberValue], 'esfuerzo de la sesion': ['effort', choose(efforts)],
  'duracion de la sesion':['minutes',clockMinutes]
};
const labelsFor = {
  meal: {
    momento: ['mealType', choose(mealTypes)], cantidad: ['quantity', numberValue],
    origen: ['source', choose({ manual: 'Manual', food: 'Alimento', recipe: 'Receta' })],
    'identificador de biblioteca': ['sourceId'], 'nombre de biblioteca': ['sourceName'], alimento: ['name'], 'cantidad de referencia': ['referenceAmount', numberValue],
    unidad: ['unit'], calorias: ['nutrition.calories', numberValue], 'proteina (g)': ['nutrition.protein', numberValue],
    'carbohidratos (g)': ['nutrition.carbs', numberValue], 'grasas (g)': ['nutrition.fat', numberValue],
    'guardar como receta':['saveAsRecipe',value=>{const answer=normalize(value);if(!['si','no'].includes(answer))throw badText();return answer==='si';}]
  },
  training: { ...duration, sesion: ['name'], 'identificador de rutina': ['routineId'],
    'nombre de rutina': ['planName'], 'dia de rutina': ['routineName'] },
  cardio: { ...duration, actividad: ['activity', choose(activities)], 'distancia (km)': ['distanceKm', numberValue], notas: ['notes'],
    'calorias del equipo':['reportedCalories',numberValue], 'mets promedio':['averageMet',numberValue],
    'velocidad maxima (km/h)':['maxSpeedKph',numberValue], 'ritmo promedio (min/km)':['averagePaceSecondsPerKm',value=>{const match=/^(\d{1,3}):([0-5]\d)$/.exec(value.trim());if(!match)throw badText();return Number(match[1])*60+Number(match[2]);}] },
  steps: { 'pasos totales': ['totalSteps', numberValue] },
  weight: { 'peso corporal (kg)': weight },
  wellness: { ...Object.fromEntries(Object.entries(wellness).map(([field, label]) => [normalize(label), [field, numberValue]])), notas: ['notes'] },
  routine: { 'nombre de rutina': ['name'], objetivo: ['objective'], 'identificador de plan': ['id'] },
  load: { 'nombre de rutina': ['planName'], 'dia de rutina': ['routineName'], ejercicio: ['exerciseName'],
    'identificador de rutina': ['routineId'], 'identificador de ejercicio': ['routineExerciseId'],
    'carga (kg)': ['loadKg',numberValue], 'carga (placas)': ['loadPlates',numberValue],
    'esfuerzo del ejercicio': ['effort',choose(efforts)], 'nota de carga': ['loadNote'] },
  food: { alimento:['name'], unidad:['unit'], 'cantidad de referencia':['referenceAmount',numberValue],
    calorias:['nutrition.calories',numberValue], 'proteina (g)':['nutrition.protein',numberValue],
    'carbohidratos (g)':['nutrition.carbs',numberValue], 'grasas (g)':['nutrition.fat',numberValue], 'identificador de biblioteca':['id'] },
  recipe: { receta:['name'], porciones:['servings',numberValue], 'identificador de receta':['id'],
    visibilidad:['isPublic',value=>{const normalized=normalize(value);if(!['publica','privada'].includes(normalized))throw badText();return normalized==='publica';}] },
  profile: { 'altura (cm)':['heightCm',numberValue] },
  goal: { modo:['mode',choose(goalModes)], 'calorias de mantenimiento':['maintenanceCalories',numberValue],
    'ajuste de calorias':['adjustment',numberValue], 'porcentaje de entrenamiento':['exerciseCredit',numberValue],
    'porcentaje de pasos':['stepCredit',numberValue], 'peso corporal (kg)':weight,
    'proteina objetivo (g)':['protein',numberValue], 'carbohidratos objetivo (g)':['carbs',numberValue],
    'grasas objetivo (g)':['fat',numberValue], 'cambio semanal (kg)':['weeklyWeightChangeKg',numberValue] }
};
const exerciseFields = { series: ['sets', numberValue], repeticiones: ['reps', numberValue], 'repeticiones maximas': ['repsMax', numberValue],
  'carga (kg)': ['loadKg', numberValue], 'carga (placas)': ['loadPlates', numberValue],
  'esfuerzo del ejercicio': ['effort', choose(efforts)], 'identificador de ejercicio': ['routineExerciseId'], superserie:['supersetGroup'] };
const seriesFields = { 'repeticiones realizadas': ['reps', numberValue],
  'carga de la serie (kg)': ['loadKg', numberValue], 'carga de la serie (placas)': ['loadPlates', numberValue],
  'duracion realizada (segundos)':['durationSeconds',numberValue], 'pausa realizada (segundos)':['restSeconds',numberValue],
  'distancia realizada (metros)':['distanceMeters',numberValue] };
const routineDayFields = { 'dia de la semana':['weekday',value=>numberValue(String(choose(weekdays)(value)))], 'identificador de dia':['id'] };
const routineExerciseFields = { series:['sets',numberValue], repeticiones:['reps',numberValue],
  'repeticiones maximas':['repsMax',numberValue], 'identificador de ejercicio':['id'],
  notas:['notes'], 'nota de carga':['loadNote'], superserie:['supersetGroup'] };
const measurementFields = { medicion:['measurement',choose(measurements)], 'tipo de ejercicio':['measurement',choose(measurements)],
  pasadas:['sets',numberValue], 'duracion (segundos)':['durationSeconds',numberValue], 'trabajo (segundos)':['durationSeconds',numberValue],
  'duracion (minutos)':['durationSeconds',value=>numberValue(value)*60],
  'pausa (segundos)':['restSeconds',numberValue], 'distancia (metros)':['distanceMeters',numberValue],
  'distancia (km)':['distanceMeters',value=>numberValue(value)*1000] };
Object.assign(routineExerciseFields,measurementFields);
Object.assign(exerciseFields,measurementFields,{notas:['loadNote'],'nota de carga':['loadNote']});
const historyFields = { 'carga (kg)':['loadKg',numberValue], 'carga (placas)':['loadPlates',numberValue],
  'esfuerzo del ejercicio':['effort',choose(efforts)], 'nota de carga':['loadNote'] };
const ingredientFields = { 'cantidad del ingrediente':['quantity',numberValue], 'identificador de alimento':['foodId'] };

function assignValue(target, field, value) {
  if (Object.hasOwn(target, field)) throw badText();
  target[field] = value;
}

function assignLabel(target, labels, label, value) {
  if (!target || !Object.hasOwn(labels, label)) return false;
  const [path, convert = text => text] = labels[label];
  const [field, nested] = path.split('.');
  const assigned = convert(value);
  if (nested) assignValue(target[field] ??= {}, nested, assigned);
  else assignValue(target, field, assigned);
  return true;
}

function readPlainText(reply) {
  // Markdown hard line breaks may be included when copying a message instead of its code block.
  reply = reply.replace(/\\[ \t]*(?=\r?$)/gm, '');
  const hasTitle = block => normalize(block.split(/\r?\n/, 1)[0]) === 'registros para ritmo';
  const blocks = hasTitle(reply) ? [reply] :
    [...reply.matchAll(/^[ \t]*```[^\r\n]*\r?\n([\s\S]*?)^[ \t]*```[ \t]*\r?$/gm)].map(match => match[1].trim()).filter(hasTitle);
  return blocks.map(block => {
    const records = [];
    let record, exercise, series, routineDay, historyPoint, ingredient;
    for (const line of block.split(/\r?\n/).slice(1).map(value => value.trim()).filter(Boolean)) {
      const header = /^([^:]+?)\s*(?:—|\|)\s*(\d\d)\/(\d\d)\/(\d{4})$/.exec(line);
      if (header) {
        const type = normalize(header[1]);
        if (!Object.hasOwn(types, type)) throw badText();
        record = { kind: types[type], day: `${header[4]}-${header[3]}-${header[2]}`, data: {} };
        records.push(record);
        exercise = series = routineDay = historyPoint = ingredient = null;
        continue;
      }
      const field = /^([^:]+):\s*(.+)$/.exec(line);
      if (!record || !field) throw badText();
      const label = normalize(field[1]);
      const value = field[2].trim();
      if (!value) throw badText();
      if (label === 'estimacion') {
        assignValue(record, 'estimateNote', value);
        record.estimated = true;
      } else if (label === 'actualizar el registro') {
        if (normalize(value) !== 'si') throw badText();
        assignValue(record, 'replaceExisting', true);
      } else if (record.kind === 'routine' && label === 'dia de rutina') {
        routineDay = {name:value,exercises:[]};
        (record.data.days ??= []).push(routineDay);
        exercise = historyPoint = null;
      } else if (record.kind === 'routine' && label === 'ejercicio') {
        if (!routineDay) throw badText();
        exercise = {name:value};
        routineDay.exercises.push(exercise);
        historyPoint = null;
      } else if (record.kind === 'routine' && label === 'carga historica') {
        if (!exercise) throw badText();
        historyPoint = {day:dayValue(value)};
        (exercise.history ??= []).push(historyPoint);
      } else if (record.kind === 'recipe' && label === 'ingrediente') {
        ingredient = {foodName:value};
        (record.data.ingredients ??= []).push(ingredient);
      } else if (record.kind === 'training' && label === 'ejercicio') {
        exercise = { name: value };
        (record.data.exercises ??= []).push(exercise);
        series = null;
      } else if (record.kind === 'training' && exercise && label === 'serie realizada') {
        series = { number: numberValue(value) };
        (exercise.completedSets ??= []).push(series);
      } else if (record.kind === 'meal' && label === 'ajuste de ingrediente') {
        const parts = /^([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})\s*\|\s*(.+)$/i.exec(value);
        if (!parts) throw badText();
        assignValue(record.data.ingredientAmounts ??= {}, parts[1].toLowerCase(), numberValue(parts[2]));
      } else if (!assignLabel(record.data, labelsFor[record.kind], label, value) &&
        !(record.kind === 'routine' && (assignLabel(historyPoint,historyFields,label,value) ||
          assignLabel(exercise,routineExerciseFields,label,value) || assignLabel(routineDay,routineDayFields,label,value))) &&
        !(record.kind === 'recipe' && assignLabel(ingredient,ingredientFields,label,value)) &&
        !(record.kind === 'training' && (assignLabel(exercise, exerciseFields, label, value) || assignLabel(series, seriesFields, label, value)))) {
        throw new Error('No reconozco el campo «' + field[1].trim() + '»' +
          (exercise?.name ? ' en «' + exercise.name + '»' : '') +
          '. Volvé a copiar el mensaje actualizado de Connect y pedile a ChatGPT que revise esa línea.');
      }
    }
    return { version: 1, records };
  });
}

export function readableDetails(kind, item) {
  if (!item) return '';
  const planned = planningDetails(kind,item);
  if (planned !== null) return planned;
  const lines = [];
  switch (kind) {
    case 'meal':
      lines.push(mealTypes[item.mealType], caption(item.total?.protein, 'g de proteína'),
        caption(item.total?.carbs, 'g de carbohidratos'), caption(item.total?.fat, 'g de grasas'));
      for (const ingredient of item.ingredients ?? []) lines.push(`${ingredient.name} · ${fmt(ingredient.quantity)} ${ingredient.unit} por porción`);
      break;
    case 'training':
      for (const exercise of item.exercises ?? []) {
        const load = caption(exercise.loadKg, 'kg') || caption(exercise.loadPlates, 'placas');
        const sets = exercise.completedSets?.length ? exercise.completedSets.map(set =>
          [`Serie ${set.number} · ${setCaption(set,exercise.measurement)}`, caption(set.loadKg, 'kg') || caption(set.loadPlates, 'placas')].filter(Boolean).join(' · ')) : [];
        lines.push([exercise.name, exerciseCaption(exercise),
          efforts[exercise.effort ?? item.effort], !sets.length && load].filter(Boolean).join(' · '), ...sets);
      }
      break;
    case 'cardio':
      lines.push(efforts[item.effort], caption(item.distanceKm, 'km'),
        item.reportedCalories!=null?`${fmt(item.reportedCalories)} kcal indicadas por el equipo`:null,
        caption(item.averageMet,'MET promedio'),caption(item.maxSpeedKph,'km/h de velocidad máxima'),
        item.averagePaceSecondsPerKm?`${Math.floor(item.averagePaceSecondsPerKm/60)}:${String(item.averagePaceSecondsPerKm%60).padStart(2,'0')} min/km de ritmo promedio`:null,item.notes);
      break;
    case 'wellness':
      for (const [key, name] of Object.entries(wellness)) {
        if (item[key] == null) continue;
        const unit = key === 'sleepHours' ? ' h' : key === 'borgCr10' ? '/10' : '/7';
        lines.push(`${name} · ${fmt(item[key])}${unit}`);
      }
      lines.push(item.notes);
      break;
  }
  return lines.some(Boolean) ? `<details><summary>Ver detalles</summary>
    <ul class="connect-detail-list">${lines.filter(Boolean).map(line => `<li>${e(line)}</li>`).join('')}</ul></details>` : '';
}

export function recordEditor(input, row) {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      !input.data || typeof input.data !== 'object' || Array.isArray(input.data)) return '';
  const field = (path, label, type = 'text', options) => {
    const value = read(input, path);
    const multiline=path==='data.notes'||path==='estimateNote';
    return `<label class="field${multiline?' connect-wide':''}"><span>${label}</span>${options
      ? `<select data-connect-field="${path}"${Object.keys(options).every(key => /^\d+$/.test(key)) ? ' data-connect-number' : ''}${Object.keys(options).every(key=>['true','false'].includes(key))?' data-connect-boolean':''}><option value="">Elegí una opción</option>${Object.entries(options)
        .map(([key, name]) => `<option value="${key}"${String(value) === key ? ' selected' : ''}>${name}</option>`).join('')}</select>`
      : multiline?`<textarea data-connect-field="${path}" rows="2" maxlength="${path==='estimateNote'?300:row.kind==='wellness'?500:120}">${e(value)}</textarea>`:
        `<input data-connect-field="${path}" type="${type}"${type === 'number' ? ' step="any" inputmode="decimal"' : ''}
        value="${e(value)}">`}${path==='data.minutes'?`<small data-duration-hint>${e(durationText(value))} · admite decimales</small>`:''}</label>`;
  };
  const number = (path, label) => field(path, label, 'number');
  const training = () => (Array.isArray(input.data.exercises) ? input.data.exercises : [])
    .map((exercise, index) => {
      if (!exercise || typeof exercise !== 'object' || Array.isArray(exercise)) return '';
      const path = `data.exercises.${index}`;
      const sets = Array.isArray(exercise.completedSets) ? exercise.completedSets : [];
      return `<details><summary>${e(exercise.name || `Ejercicio ${index + 1}`)}</summary>
        <div class="fields-2">${field(`${path}.name`, 'Ejercicio')}${field(`${path}.effort`, 'Esfuerzo del ejercicio', 'text', efforts)}
        ${sets.length ? '' : number(`${path}.sets`, 'Series o pasadas') +
          number(`${path}.loadKg`, 'Carga en kg') + number(`${path}.loadPlates`, 'Carga en placas')}</div>
        <div class="connect-measure-fields">${field(path+'.measurement','¿Cómo se mide?','text',measurements)}
        <div data-measure-show="reps">${number(path+'.reps','Repeticiones')}</div>
        <div data-measure-show="time intervals">${number(path+'.durationSeconds','Duración por serie (segundos)')}</div>
        <div data-measure-show="intervals">${number(path+'.restSeconds','Pausa por pasada (segundos)')}</div>
        <div data-measure-show="distance">${number(path+'.distanceMeters','Distancia por serie (metros)')}</div>
        ${sets.map((set, i) => set && typeof set === 'object' && !Array.isArray(set) ? `<fieldset class="connect-editor-set">
          <legend>Serie ${e(set.number ?? i + 1)}</legend><div class="fields-2">
          <div data-measure-show="reps">${number(`${path}.completedSets.${i}.reps`, 'Repeticiones realizadas')}</div>
          <div data-measure-show="time intervals">${number(`${path}.completedSets.${i}.durationSeconds`, 'Duración realizada (segundos)')}</div>
          <div data-measure-show="intervals">${number(`${path}.completedSets.${i}.restSeconds`, 'Pausa realizada (segundos)')}</div>
          <div data-measure-show="distance">${number(`${path}.completedSets.${i}.distanceMeters`, 'Distancia realizada (metros)')}</div>
          ${number(`${path}.completedSets.${i}.loadKg`, 'Carga en kg')}
          ${number(`${path}.completedSets.${i}.loadPlates`, 'Carga en placas')}</div></fieldset>` : '').join('')}</div></details>`;
    }).join('');
  const meal = () => {
    const manual = input.data.source === 'manual';
    const quantity = row.record?.unit ? `Cantidad (${e(row.record.unit)})` : 'Cantidad';
    return field('data.mealType', 'Comida del día', 'text', mealTypes) + number('data.quantity', quantity)
      + (manual ? field('data.name', 'Alimento') + number('data.referenceAmount', 'Cantidad de referencia')
        + field('data.unit', 'Unidad de la referencia', 'text', { g: 'Gramos', ml: 'Mililitros', unidad: 'Unidad', 'porción': 'Porción' })
        + number('data.nutrition.calories', 'Calorías por referencia') + number('data.nutrition.protein', 'Proteína (g)')
        + number('data.nutrition.carbs', 'Carbohidratos (g)') + number('data.nutrition.fat', 'Grasas (g)') : '');
  };
  const duration = () => number('data.minutes', 'Minutos') + number('data.weightKg', 'Peso corporal (kg)')
    + field('data.effort', 'Esfuerzo de la sesión', 'text', efforts);
  const check = (key, label) => `<label class="connect-check"><input type="checkbox" data-connect-field="${key}"${input[key] ? ' checked' : ''}> ${label}</label>`;
  const planning = planningEditor(input,row,field,number);
  let fields = '';
  switch (row.kind) {
    case 'meal': fields = meal(); break;
    case 'training': fields = field('data.name', 'Nombre de la sesión') + duration()
      + field('data.planName','Nombre de la rutina (opcional)') + field('data.routineName','Día de rutina (opcional)'); break;
    case 'cardio': fields = field('data.activity', 'Actividad', 'text', activities) + duration()
      + number('data.distanceKm', 'Distancia (km)') + number('data.reportedCalories','Calorías que muestra el equipo (kcal)')
      + number('data.averageMet','MET promedio') + number('data.maxSpeedKph','Velocidad máxima (km/h)')
      + number('data.averagePaceSecondsPerKm','Ritmo promedio (segundos por km)') + field('data.notes', 'Notas'); break;
    case 'steps': fields = number('data.totalSteps', 'Pasos totales'); break;
    case 'weight': fields = number('data.weightKg', 'Peso corporal (kg)'); break;
    case 'wellness': fields = Object.entries(wellness).map(([key, name]) =>
      number(`data.${key}`, key === 'sleepHours' ? name : `${name} (${key === 'borgCr10' ? '0 a 10' : '1 a 7'})`)).join('')
      + field('data.notes', 'Notas'); break;
    default: if (!planning) return ''; fields = planning.fields;
  }
  const replacement = ['steps', 'weight', 'wellness', 'routine', 'load', 'food', 'recipe', 'profile', 'goal'].includes(row.kind)
    ? check('replaceExisting', ['routine','recipe','food'].includes(row.kind) ? 'Corregir también los datos incluidos que ya existen; conservar lo omitido' : 'Actualizar el registro existente') : '';
  const dateField = ['routine','food','recipe','profile'].includes(row.kind) ? '' : field('day','Fecha','date');
  const saveRecipe=row.kind==='meal'&&input.data.source!=='recipe'?`<label class="connect-save-recipe"><input type="checkbox" data-connect-field="data.saveAsRecipe" ${input.data.saveAsRecipe?'checked':''}>
    <span><strong>Guardar también como receta</strong><small>Queda privada en Mis recetas para volver a usarla. Si faltan cantidades de ingredientes, se conserva como base con estos mismos valores.</small></span></label>`:'';
  return `${saveRecipe}<details class="connect-edit"><summary>Corregir datos</summary>
    <div class="fields-2">${dateField}${fields}</div>
    ${planning?.nested ?? ''}${row.kind === 'training' ? training() : ''}
    ${replacement}${check('estimated', 'Los datos son aproximados')}${field('estimateNote', 'Qué se estimó (si aplica)')}</details>`;
}

export function editedRecords(file, cards) {
  return [...cards].filter(card => !card.querySelector('[data-exclude-record]').checked).map(card => {
    const original = file.records[Number(card.dataset.connectRow)];
    const record = structuredClone(original);
    for (const field of card.querySelectorAll('[data-connect-field]')) {
      if(field.disabled) continue;
      const path = field.dataset.connectField;
      const value = field.type === 'checkbox' ? field.checked
        : field.value === '' ? null : field.type === 'number' ? field.valueAsNumber : field.hasAttribute('data-connect-number') ? Number(field.value) :
          field.hasAttribute('data-connect-boolean')?field.value==='true':field.value;
      if (field.type === 'checkbox' ? field.defaultChecked === value : field.dataset.connectInitial === field.value) continue;
      const keys = path.split('.');
      const key = keys.pop();
      let container = record;
      for (const segment of keys) {
        if (!container[segment] || typeof container[segment] !== 'object') container[segment] = {};
        container = container[segment];
      }
      if (value == null) delete container[key];
      else container[key] = value;
    }
    for(const ex of [...(Array.isArray(record.data.exercises)?record.data.exercises:[]),
      ...(Array.isArray(record.data.days)?record.data.days:[]).flatMap(day=>Array.isArray(day?.exercises)?day.exercises:[])]) {
      if(!ex||typeof ex!=='object') continue;
      const mode=ex.measurement;
      if(!mode) continue;
      if(mode!=='reps') {ex.reps=0;delete ex.repsMax;}
      if(!['time','intervals'].includes(mode)) delete ex.durationSeconds;
      if(mode!=='distance') delete ex.distanceMeters;
      if(mode!=='intervals') delete ex.restSeconds;
      for(const set of Array.isArray(ex.completedSets)?ex.completedSets:[]) {
        if(mode!=='reps') set.reps=0;
        if(!['time','intervals'].includes(mode)) delete set.durationSeconds;
        if(mode!=='distance') delete set.distanceMeters;
        if(mode!=='intervals') delete set.restSeconds;
      }
    }
    return record;
  });
}
