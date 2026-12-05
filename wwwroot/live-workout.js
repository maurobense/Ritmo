import { dialogScroller, number, routineForDay, select, text, weight } from './forms.js?v=54';
import { dateName, e, effort, icon, loadCaption } from './views.js?v=54';
import { confirmAction, notify } from './feedback.js?v=54';
import { exerciseCaption, measurements, completedExercise, plannedSet } from './exercise-measures.js?v=54';
import { createRestAlert } from './rest-alert.js?v=54';
import { soundFeedback } from './sounds.js?v=54';
import {revealWorkoutBlock,fitDialogToViewport} from './workout-navigation.js?v=54';

const legacyStorageKey = 'ritmo.workout-draft.v1';
const originalOwner = '00000000-0000-4000-8000-000000000001';
const storageKey = (userId, entryId) => entryId ? `ritmo.workout-edit.v1.${userId}.${entryId}` : `ritmo.workout-draft.v2.${userId}`;
const loadUnits = { kg: 'kg', plates: 'Placas' };
const memoryDrafts = new Map();
const restAlerts = new Map();

export function activeWorkout(userId, entryId) {
  const key = storageKey(userId, entryId);
  if (memoryDrafts.has(key)) return memoryDrafts.get(key);
  try {
    if (userId === originalOwner && !entryId) {
      const legacy = localStorage.getItem(legacyStorageKey);
      if (legacy) {
        if (!localStorage.getItem(key)) localStorage.setItem(key, legacy);
        localStorage.removeItem(legacyStorageKey);
      }
    }
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function saveDraft(userId, draft, editing) {
  const key = storageKey(userId, editing ? draft.id : null);
  memoryDrafts.set(key, draft);
  try {
    localStorage.setItem(key, JSON.stringify(draft));
    memoryDrafts.delete(key);
    return true;
  } catch {
    return false;
  }
}

export function clearWorkoutDraft(userId, id, editing = false) {
  if (activeWorkout(userId, editing ? id : null)?.id !== id) return;
  const key = storageKey(userId, editing ? id : null);
  memoryDrafts.delete(key);
  try { localStorage.removeItem(key); } catch { /* Storage may be disabled. */ }
  if (!editing) {
    const alertKey=`${userId}:${id}`;
    void restAlerts.get(alertKey)?.update(null,false);
    restAlerts.delete(alertKey);
  }
}

function workoutId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const asText = value => value == null ? '' : String(value);
const blankSet = plannedSet;
const emptyExercise = () => ({ name: '', note: '', sets: [blankSet(1)] });

function plannedExercises(routine, day, history) {
  if (!routine) return [emptyExercise()];
  return routine.exercises.map(exercise => {
    const last = history.find(row => row.day <= day && row.routineId === routine.id && row.routineExerciseId === exercise.id);
    const previousSets = new Map(last?.completedSets?.map(set => [set.number, set]));
    const target={measurement:exercise.measurement??'reps',reps:exercise.reps,durationSeconds:exercise.durationSeconds,restSeconds:exercise.restSeconds,
      distanceMeters:exercise.distanceMeters,durationUnit:exercise.measurement==='time'&&exercise.durationSeconds%60===0?'min':'s'};
    return { ...target, name: exercise.name, routineExerciseId: exercise.id, supersetGroup:exercise.supersetGroup??null, reps: exercise.reps, repsMax: exercise.repsMax,
      note: exercise.loadNote ?? '', sets: Array.from({ length: exercise.sets }, (_, index) => {
        const number = index + 1;
        const prior=previousSets.get(number);
        const previous=prior&&(prior.loadKg!=null||prior.loadPlates!=null)?prior:last;
        return blankSet(number, previous && { loadKg: previous.loadKg, loadPlates: previous.loadPlates,
          reps: previousSets.size ? previous.reps : null },target);
      }) };
  });
}

function createDraft(state, routineId) {
  const routine = routineForDay(state.catalog, state.day, routineId);
  const previousWeight = state.progress.weights.find(row => row.day <= state.day)?.weightKg;
  return { id: workoutId(), day: state.day, routineId: routine?.id ?? '', name: routine?.name ?? '',
    prefillVersion: 1, elapsedMs: 0, minutes: '', weightKg: asText(previousWeight ?? state.data.goal?.weightKg),
    restSeconds: '90', restEndsAt: null, exercises: plannedExercises(routine, state.day, state.progress.loads) };
}

function editWorkout(entry) {
  return { ...entry, minutes: asText(entry.minutes), weightKg: asText(entry.weightKg), exercises: entry.exercises.map(exercise => ({
    name: exercise.name, routineExerciseId: exercise.routineExerciseId, supersetGroup:exercise.supersetGroup??null, reps: exercise.reps, repsMax: exercise.repsMax,
    note: exercise.loadNote ?? '', effort: exercise.effort,
    measurement:exercise.measurement??'reps',durationSeconds:exercise.durationSeconds,restSeconds:exercise.restSeconds,
    distanceMeters:exercise.distanceMeters,durationUnit:exercise.measurement==='time'&&exercise.durationSeconds%60===0?'min':'s',
    legacy: exercise.completedSets?.length ? null : exercise,
    sets: exercise.completedSets?.map(set => ({ number: set.number, reps: asText(set.reps),
      duration:asText(set.durationSeconds==null?null:set.durationSeconds/(exercise.measurement==='time'&&exercise.durationSeconds%60===0?60:1)),
      distance:asText(set.distanceMeters),restSeconds:asText(set.restSeconds??exercise.restSeconds),
      load: asText(set.loadKg ?? set.loadPlates), unit: set.loadPlates == null ? 'kg' : 'plates', done: true })) ?? [],
  })) };
}

const formatTime = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
const restRemaining = draft => Math.max(0, Math.ceil((draft.restEndsAt - Date.now()) / 1000));
const liveButton = (label, action, style = '') =>
  `<button class="button ${style}" type="button" data-live-action="${action}">${label}</button>`;
const reviewButton=(exercise,index)=>`<button type="button" class="button exercise-review-button" data-live-action="review-exercise" data-review-index="${index}">${icon(exercise.effort?'check':'pulse')}<span>${exercise.effort?`Esfuerzo ${e(effort[exercise.effort])}${exercise.note?' · Con nota':''}`:'Esfuerzo y nota al terminar'}</span>${icon('edit')}</button>`;

function setMarkup(set, target, exercise, grouped=false) {
  const mode=exercise.measurement??'reps';
  const last = set.previous && [loadCaption(set.previous), set.previous.reps ? `${set.previous.reps} reps` : ''].filter(Boolean).join(' · ');
  return `<div class="live-set" data-set="${set.number}"><div class="live-set-top"><strong>${mode==='intervals'?'Pasada':'Serie'} ${set.number}</strong>
    ${last ? `<span class="hint">Anterior: ${e(last)}</span>` : ''}</div>
    <div class="live-set-fields" data-measure="${mode}">
      ${mode==='reps'?`<div data-live-metric>${number('Reps', 'reps', set.reps, { min: 1, max: 1000, step: '1', required: false, placeholder: target })}</div>
      ${number('Carga', 'load', set.load, { max: 2000, required: false, placeholder: '—' })}${select('Unidad', 'unit', loadUnits, set.unit)}`:mode==='distance'?
        `<div data-live-metric>${number('Distancia (m)','distance',set.distance,{min:.1,max:1000000,step:'any',required:false})}</div>`:
        `<div data-live-metric>${number(mode==='intervals'?'Trabajo (s)':exercise.durationUnit==='min'?'Tiempo (min)':'Tiempo (s)','duration',set.duration,
        {min:exercise.durationUnit==='min'?.01:1,max:86400,step:exercise.durationUnit==='min'?'any':'1',required:false})}</div>
        ${mode==='intervals'?`<div data-live-metric>${number('Pausa (s)','restSeconds',set.restSeconds,{max:3600,step:'1',required:false})}</div>`:''}`}
      ${grouped?'':`<button type="button" class="button live-check" data-live-action="check" aria-label="Marcar ${mode==='intervals'?'pasada':'serie'} ${set.number} hecha" aria-pressed="${set.done}">${icon('check')}<span>${set.done ? 'Hecha' : 'Marcar'}</span></button>`}
    </div>${mode==='reps'?'':`<details class="live-load-extra"><summary>Agregar carga (opcional)</summary><div class="fields-2">
      ${number('Carga','load',set.load,{max:2000,required:false,placeholder:'—'})}${select('Unidad','unit',loadUnits,set.unit)}</div></details>`}</div>`;
}

function seriesSummary(set,exercise){
  const mode=exercise.measurement??'reps';
  const metric=mode==='reps'?`${set.reps||'—'} reps`:mode==='distance'?`${set.distance||'—'} m`:`${set.duration||'—'} ${exercise.durationUnit==='min'?'min':'s'}`;
  return `${metric}${set.load?` · ${set.load} ${set.unit==='plates'?'placas':'kg'}`:''}`;
}
function seriesMarkup(set,target,exercise,active){
  return `<details class="live-series" data-series="${set.number}" ${set.number===active?'open':''}><summary><span><strong>${exercise.measurement==='intervals'?'Pasada':'Serie'} ${set.number}</strong><small data-series-summary>${e(seriesSummary(set,exercise))}</small></span><span class="series-state" data-series-state>${set.done?'Hecha':'Pendiente'}</span>${icon('down')}</summary>${setMarkup(set,target,exercise)}</details>`;
}

function exerciseMarkup(exercise, index, open, legacyEffort, editing, grouped=false) {
  const target = exercise.reps ? `${exercise.reps}${exercise.repsMax ? `–${exercise.repsMax}` : ''}` : '';
  const name = exercise.name || 'Ejercicio nuevo';
  const legacy = exercise.legacy;
  const placeholder = legacyEffort ? `Conservar esfuerzo anterior (${effort[legacyEffort]})` : 'Elegí el esfuerzo';
  return `<details class="live-exercise" data-exercise="${index}" ${open ? 'open' : ''}>
    <summary><strong data-exercise-name>${e(name)}</strong><span data-exercise-count class="pill"></span></summary>
    <div class="live-exercise-body">${legacy ? `<p class="hint">Registro anterior · ${e(exerciseCaption(legacy))} ${e(loadCaption(legacy))}</p>` : `
    ${!exercise.routineExerciseId ? text('Ejercicio', 'exerciseName', exercise.name, 'Ej. Remo', { required: false }) : ''}
    ${exercise.routineExerciseId?`<details class="exercise-options"><summary><span>${e(exerciseCaption({...exercise,sets:exercise.sets.length}))}</span><small>Opciones ${icon('down')}</small></summary>${select('¿Cómo se mide?', 'measurement', measurements, exercise.measurement??'reps')}</details>`:select('¿Cómo se mide?', 'measurement', measurements, exercise.measurement??'reps')}
    ${(exercise.measurement??'reps')!=='reps'?'<p class="hint">Ajustá el tiempo o la distancia si hiciste algo distinto y marcá cada pasada hecha.</p>':''}
    <div class="live-sets">${exercise.sets.map(set => seriesMarkup(set,target,exercise,(exercise.sets.find(set=>!set.done)??exercise.sets[0])?.number)).join('')}</div>
    ${exercise.routineExerciseId?'':
      `<div class="live-tools">${liveButton(exercise.measurement==='intervals'?'Agregar pasada':'Agregar serie', 'add-set')}${liveButton(exercise.measurement==='intervals'?'Quitar última pasada':'Quitar última serie', 'remove-set', 'subtle')}</div>`}
    `}
    ${reviewButton(exercise,index)}
    </div></details>`;
}

function supersetMarkup(first,second,firstIndex,secondIndex,open,legacyEffort,editing){
  const pair=[first,second],indexes=[firstIndex,secondIndex];
  const placeholder=legacyEffort?`Conservar esfuerzo (${effort[legacyEffort]})`:'Elegí el esfuerzo';
  return `<details class="live-superset" data-superset="${e(first.supersetGroup)}" data-group-index="${firstIndex}" ${open.includes(firstIndex)||open.includes(secondIndex)?'open':''}>
    <summary class="superset-summary"><span class="superset-badge">Superserie</span><strong>${e(first.name)} <span>+</span> ${e(second.name)}</strong><span class="pill" data-superset-count></span></summary>
    <div class="superset-content"><p class="superset-instruction">${icon('layers')} Primero A, después B. Un tick cuando terminás los dos.</p>
    <div class="superset-round-list">${first.sets.map((set,index)=>`<details class="superset-round" data-superset-round="${set.number}" ${set.number===(first.sets.find((set,i)=>!set.done||!second.sets[i]?.done)??first.sets[0])?.number?'open':''}><summary class="series-heading"><strong>Serie ${set.number}</strong><span data-round-summary>${set.done&&second.sets[index]?.done?'Hecha':'A + B'}</span>${icon('down')}</summary><div class="superset-round-body">
      ${pair.map((exercise,p)=>`<div class="superset-entry" data-exercise="${indexes[p]}"><div class="superset-exercise-name"><span>${p?'B':'A'}</span><strong>${e(exercise.name)}</strong></div>
        ${setMarkup(exercise.sets[index],String(exercise.reps??''),exercise,true)}</div>`).join('')}
      <button type="button" class="button superset-check" data-live-action="check-superset" data-first="${firstIndex}" data-second="${secondIndex}" data-round="${set.number}" aria-pressed="false">${icon('check')}<span>Marcar los dos ejercicios</span></button></div></details>`).join('')}</div>
    <div class="superset-review-actions">${pair.map((exercise,p)=>reviewButton(exercise,indexes[p])).join('')}</div></div></details>`;
}

export function liveWorkout(state, entry, routineId) {
  const editing = Boolean(entry);
  const userId = state.access.user.id;
  const draft = activeWorkout(userId, entry?.id) ?? (editing ? editWorkout(entry) : createDraft(state, routineId));
  if (!editing && !draft.prefillVersion) {
    const routine = state.catalog.routines.find(item => item.id === draft.routineId);
    const defaults = plannedExercises(routine, draft.day, state.progress.loads);
    for (const exercise of draft.exercises) {
      const planned = defaults.find(item => item.routineExerciseId && item.routineExerciseId === exercise.routineExerciseId);
      if (!planned) continue;
      for (const set of exercise.sets.filter(item => !item.done)) {
        const preset = planned.sets.find(item => item.number === set.number);
        if (!preset) continue;
        if (set.reps == null || set.reps === '') set.reps = preset.reps;
        if (set.load == null || set.load === '') { set.load = preset.load; set.unit = preset.unit; }
      }
    }
    draft.prefillVersion = 1;
  }
  const legacyEffort = editing ? entry.effort : null;
  draft.startedAt ??= Date.now() - (draft.elapsedMs ?? 0);
  const elapsed = () => Math.max(0, Date.now() - draft.startedAt);
  const routineOptions = Object.fromEntries(state.catalog.routinePlans.flatMap(plan =>
    plan.days.map(day => [day.id, `${plan.name} · ${day.name}`])));
  if (draft.routineId && !Object.hasOwn(routineOptions, draft.routineId)) routineOptions[draft.routineId] = draft.name;
  const metadata = `<div class="form-grid">
    ${!editing && Object.keys(routineOptions).length ? select('Día de rutina', 'routineId', { free: 'Sesión libre', ...routineOptions }, draft.routineId || 'free') : ''}
    ${text('Nombre de la sesión', 'name', draft.name, 'Ej. Pectoral y espalda')}
    ${weight(draft.weightKg)}
    <div class="fields-2">${number('Duración (min)', 'minutes', draft.minutes,
    { min: .01, max: 1440, step: 'any', required: editing, placeholder: 'Automática' })}
    ${editing ? '' : number('Descanso (segundos)', 'restSeconds', draft.restSeconds, { max: 600, step: '1' })}</div></div>`;

  return {
    id: draft.id,
    userId,
    title: editing ? 'Editar entrenamiento' : 'Tu entrenamiento',
    copy: dateName(draft.day),
    closeLabel: editing ? 'Cancelar' : 'Salir del borrador',
    focusHeading: true,
    presentation: 'workout-screen',
    fields: `<p class="sr-only" data-workout-announcement role="status"></p><div class="live-overview"><div class="live-status"><div><div class="section-kicker">Sesión de entrenamiento</div>
    <strong data-live-title>${e(draft.name || 'Sesión libre')}</strong><div data-draft-status class="hint"></div></div>
    ${editing ? '' : '<div><span class="hint">En sesión</span><strong data-elapsed></strong></div>'}</div>
    <div class="live-progress"><p data-live-count aria-live="polite"></p><progress data-live-progress aria-label="Series completadas" max="1" value="0"></progress></div></div>
    ${editing ? '' : `<div class="live-rest" data-rest hidden><div><span class="hint">Descanso</span><strong data-rest-clock></strong></div>
    <div class="live-tools">${liveButton('+15 s', 'rest-add')}${liveButton('Omitir', 'rest-end', 'subtle')}</div>
    <div class="rest-alert-options"><label><input type="checkbox" data-rest-alert ${draft.restAlertEnabled?'checked':''}> Avisarme al terminar</label>
    <small data-rest-alert-status role="status">Aviso en Ritmo al terminar.</small><div class="rest-alert-help" data-rest-help hidden>
    ${liveButton('Reintentar','rest-retry','subtle')}${liveButton('Configurar avisos','rest-configure','subtle')}</div></div></div>`}
    <div class="form-grid" data-live-exercises></div>${liveButton('Agregar ejercicio', 'add-exercise')}
    <details class="live-settings"><summary>Datos de la sesión</summary>${metadata}</details>
    ${editing ? '' : liveButton('Descartar borrador', 'discard', 'danger-text subtle')}`,
    init: form => bindLiveForm(form, draft, state, editing, elapsed, legacyEffort),
    read: form => {
      const completed = draft.exercises.map(completedExercise);
      const exercises = completed.filter(Boolean);
      const error = form.querySelector('.error');
      if (!exercises.length || exercises.some(exercise => !exercise.name.trim())) {
        error.textContent = 'Completá al menos una serie y poné un nombre a los ejercicios hechos.';
        return null;
      }
      const missingEffort = completed.findIndex(exercise => exercise && !exercise.effort);
      if (missingEffort >= 0 && !legacyEffort) {
        error.textContent = 'Elegí el esfuerzo de cada ejercicio que hiciste.';
        void form.openExerciseReview?.([missingEffort],false);
        return null;
      }
      return { day: draft.day, routineId: draft.routineId || null, name: draft.name,
        minutes: draft.minutes ? Number(draft.minutes) : Math.min(1440, Math.max(.01, Math.round(elapsed() / 60000 * 10000) / 10000)),
        weightKg: Number(draft.weightKg), effort: missingEffort >= 0 ? legacyEffort : null, exercises };
    },
  };
}

function bindLiveForm(form, draft, state, editing, elapsed, legacyEffort) {
  const userId = state.access.user.id;
  const exerciseList = form.querySelector('[data-live-exercises]');
  const settings = form.querySelector('.live-settings');
  const dialog = form.closest('dialog');
  const scroller = dialogScroller(dialog);
  form.classList.add('live-form');
  const error = form.querySelector('.error');
  let syncRest=()=>{};
  const persist = () => {
    draft.ui = { scroll: scroller.scrollTop, settings: settings.open,
      exercises: [...exerciseList.querySelectorAll('[data-exercise][open], [data-group-index][open]')].map(panel => Number(panel.dataset.exercise??panel.dataset.groupIndex)) };
    form.querySelector('[data-draft-status]').textContent = saveDraft(userId, { ...draft, elapsedMs: elapsed() }, editing)
      ? 'Guardado en este dispositivo' : 'No se pudo guardar el borrador';
    syncRest();
  };
  let restStamp,restCue;
  if(!editing){
    const status=form.querySelector('[data-rest-alert-status]');
    const alert=createRestAlert({account:userId,workoutId:draft.id,api:state.notificationApi,initialRevision:draft.restAlertRevision??0,
      changed:result=>{
        if(activeWorkout(userId)?.id!==draft.id||restAlerts.get(`${userId}:${draft.id}`)!==alert)return;
        draft.restAlertRevision=result.revision;
        saveDraft(userId,{...draft,elapsedMs:elapsed()},false);
        status.dataset.status=result.status;
        status.textContent=result.status==='failed'?(result.message||'No se pudo preparar el aviso. Volvé a intentar.'):
          ({preparing:'Preparando aviso…',scheduled:'✓ Aviso listo para este descanso.',offline:'Sin conexión · aviso solo con Ritmo abierta.',permission:'Activá los avisos de este teléfono en Notificaciones.',local:draft.restAlertEnabled?'El aviso se prepara al marcar una serie.':'Aviso en Ritmo al terminar.'})[result.status];
        form.querySelector('[data-rest-help]').hidden=!['failed','permission'].includes(result.status);
      }});
    restAlerts.set(`${userId}:${draft.id}`,alert);
    syncRest=()=>{
      const stamp=`${draft.restEndsAt??''}:${Boolean(draft.restAlertEnabled)}`;
      if(stamp===restStamp)return;
      const previous=restStamp;restStamp=stamp;
      restCue=draft.restEndsAt>Date.now()?soundFeedback.cue('rest',{maxAgeMs:3600000}):null;
      // Do not create cancellation records for users who never requested a push.
      if(draft.restAlertEnabled||previous?.endsWith(':true')||draft.restAlertRevision)void alert.update(draft.restEndsAt,draft.restAlertEnabled);
    };
    form.querySelector('[data-rest-alert]').addEventListener('change',event=>{draft.restAlertEnabled=event.target.checked;persist();});
  }
  let navigationVersion=0,keyboardInteraction=false;
  form.addEventListener('keydown',()=>{keyboardInteraction=true;},true);
  form.addEventListener('pointerdown',()=>{keyboardInteraction=false;},true);
  scroller.addEventListener('pointerdown',()=>{navigationVersion++;},{passive:true});
  scroller.addEventListener('wheel',()=>{navigationVersion++;},{passive:true});
  const advance = async indexes => {
    const version=++navigationVersion;
    const current=exerciseList.querySelector(`[data-exercise="${indexes[0]}"]`)?.closest('[data-superset]')
      ??exerciseList.querySelector(`[data-exercise="${indexes[0]}"]`);
    const blocks=[...exerciseList.children];const next=blocks[blocks.indexOf(current)+1];
    if(current)current.open=false;
    if(next){next.open=true;await revealWorkoutBlock(scroller,next,{focusHeading:keyboardInteraction,isCurrent:()=>version===navigationVersion&&dialog.open&&form.isConnected});form.querySelector('[data-workout-announcement]').textContent=next.querySelector('summary')?.textContent??'';}
    persist();
  };
  const advanceSeries=(block,completed)=>{
    const current=block.querySelector(`[data-series="${completed}"],[data-superset-round="${completed}"]`);
    const next=[...block.querySelectorAll('.live-series,.superset-round')].find(row=>Number(row.dataset.series??row.dataset.supersetRound)>completed&&row.dataset.done!=='true');
    if(next){if(current)current.open=false;next.open=true;const version=++navigationVersion;void revealWorkoutBlock(scroller,next,{focusHeading:keyboardInteraction,isCurrent:()=>version===navigationVersion&&dialog.open&&form.isConnected});}
  };
  let reviewing=false;
  const reviewExercises=async(indexes,goNext=true)=>{
    if(reviewing)return;reviewing=true;persist();
    const popup=document.createElement('dialog');popup.className='exercise-finish-sheet';
    const titleId=`finish-${draft.id}`;popup.setAttribute('aria-labelledby',titleId);
    popup.innerHTML=`<form><header><span class="section-kicker">${indexes.length>1?'Superserie completada':'Tu esfuerzo cuenta'}</span><h2 id="${titleId}" tabindex="-1">${indexes.length>1?'¿Cómo se sintieron?':'¿Cómo se sintió?'}</h2><p>Elegí el esfuerzo. La nota es opcional.</p></header>
      ${indexes.map(index=>{const exercise=draft.exercises[index];return `<fieldset data-review-exercise="${index}"><legend>${e(exercise.name||'Ejercicio')}</legend><div class="exercise-effort-choices">${Object.entries(effort).map(([key,label])=>`<label data-tone="${key}"><input type="radio" name="effort-${index}" value="${key}" required ${exercise.effort===key?'checked':''}><span>${icon(key==='hard'?'flame':key==='moderate'?'pulse':'sun')}<strong>${label}</strong><small>${({light:'Cómodo',moderate:'Desafiante',hard:'Muy exigente'})[key]}</small></span></label>`).join('')}</div><details class="review-note" ${exercise.note?'open':''}><summary>Agregar una nota</summary><label class="field"><span class="sr-only">Nota opcional</span><textarea name="note-${index}" maxlength="120" rows="2" placeholder="Ej. Me costaron las últimas repeticiones">${e(exercise.note)}</textarea></label></details></fieldset>`;}).join('')}
      <footer><button type="button" class="button subtle" data-review-back>Volver al ejercicio</button><button class="button primary" type="submit">${goNext?'Guardar y seguir':'Guardar'}</button></footer></form>`;
    document.body.append(popup);
    popup.addEventListener('keydown',()=>{keyboardInteraction=true;},true);popup.addEventListener('pointerdown',()=>{keyboardInteraction=false;},true);
    const capture=()=>{for(const index of indexes){const radio=popup.querySelector(`input[name="effort-${index}"]:checked`);if(radio)draft.exercises[index].effort=radio.value;draft.exercises[index].note=popup.querySelector(`[name="note-${index}"]`).value;}persist();};
    popup.addEventListener('input',capture);
    await new Promise(resolve=>{
      let accepted=false;
      popup.querySelector('form').addEventListener('submit',event=>{event.preventDefault();capture();accepted=true;popup.querySelector(':focus')?.blur();popup.close();});
      popup.querySelector('[data-review-back]').addEventListener('click',()=>popup.close());
      popup.addEventListener('close',async()=>{popup.remove();reviewing=false;renderExercises(indexes[0]);if(accepted){error.textContent='';if(goNext)await advance(indexes);}persist();resolve();},{once:true});
      popup.showModal();fitDialogToViewport(popup);popup.querySelector('h2')?.focus({preventScroll:true});
    });
  };
  form.openExerciseReview=reviewExercises;

  const updateRows = () => {
    let done = 0;
    let total = 0;
    for (const [index, exercise] of draft.exercises.entries()) {
      const panels = [...exerciseList.querySelectorAll(`[data-exercise="${index}"]`)];
      const panel=panels[0];
      const checked = exercise.legacy?.sets ?? exercise.sets.filter(set => set.done).length;
      const planned = exercise.legacy?.sets ?? exercise.sets.length;
      done += checked;
      total += planned;
      const count=panel.querySelector('[data-exercise-count]');
      if(count)count.textContent = `${checked}/${planned} ${exercise.measurement==='intervals'?'pasadas':'series'}`;
      const modeField=panel.querySelector('[name="measurement"]');
      if(modeField) modeField.disabled=checked>0;
      for (const row of panels.flatMap(panel=>[...panel.querySelectorAll('[data-set]')])) {
        const set = exercise.sets.find(item => item.number === Number(row.dataset.set));
        row.dataset.done = set.done;
        const series=row.closest('[data-series]');if(series){series.dataset.done=String(set.done);series.querySelector('[data-series-summary]').textContent=seriesSummary(set,exercise);series.querySelector('[data-series-state]').textContent=set.done?'Hecha':'Pendiente';}
        row.querySelectorAll('input, select').forEach(field => { field.disabled = false; });
        row.querySelectorAll('[data-live-metric] input').forEach(field=>{field.required=set.done;});
        const control = row.querySelector('[data-live-action="check"]');
        if(control){control.setAttribute('aria-pressed', set.done);control.querySelector('span').textContent = set.done ? 'Hecha' : 'Marcar';}
      }
      const last = exercise.sets.at(-1);
      if (last && !exercise.routineExerciseId && panel.querySelector('[data-live-action="add-set"]')) {
        panel.querySelector('[data-live-action="add-set"]').disabled = last.number >= 100;
        panel.querySelector('[data-live-action="remove-set"]').disabled = exercise.sets.length <= 1 || last.done;
      }
    }
    for(const control of exerciseList.querySelectorAll('[data-live-action="check-superset"]')){
      const round=Number(control.dataset.round);
      const pair=[draft.exercises[Number(control.dataset.first)],draft.exercises[Number(control.dataset.second)]];
      const complete=pair.every(ex=>ex.sets.find(set=>set.number===round)?.done);
      control.setAttribute('aria-pressed',String(complete));
      control.closest('[data-superset-round]').dataset.done=String(complete);
      control.closest('[data-superset-round]').querySelector('[data-round-summary]').textContent=complete?'Hecha':'A + B';
      control.querySelector('span').textContent=complete?'Serie hecha':'Marcar los dos ejercicios';
    }
    for(const group of exerciseList.querySelectorAll('[data-superset]')){
      const checks=[...group.querySelectorAll('[data-live-action="check-superset"]')];
      group.querySelector('[data-superset-count]').textContent=`${checks.filter(control=>control.getAttribute('aria-pressed')==='true').length}/${checks.length} series`;
    }
    form.querySelector('[data-live-count]').textContent = `${done} de ${total} ${draft.exercises.some(ex=>ex.measurement==='intervals')?'series y pasadas':'series'} hechas`;
    const progress = form.querySelector('[data-live-progress]');
    progress.max = total || 1;
    progress.value = done;
    form.querySelector('[data-live-action="add-exercise"]').disabled = draft.exercises.length >= 50;
  };

  const renderExercises = (opened) => {
    const open = opened == null ? draft.ui?.exercises ??
      [draft.exercises.findIndex(exercise => exercise.sets.some(set => !set.done))] : [opened];
    const rendered=[];const used=new Set();
    for(const [index,exercise] of draft.exercises.entries()){
      if(used.has(index))continue;
      const partnerIndex=exercise.supersetGroup?draft.exercises.findIndex((candidate,i)=>i!==index&&!used.has(i)&&candidate.supersetGroup===exercise.supersetGroup):-1;
      if(partnerIndex>=0&&!exercise.legacy&&!draft.exercises[partnerIndex].legacy&&exercise.sets.length===draft.exercises[partnerIndex].sets.length){used.add(index);used.add(partnerIndex);rendered.push(supersetMarkup(exercise,draft.exercises[partnerIndex],index,partnerIndex,open,legacyEffort,editing));}
      else{used.add(index);rendered.push(exerciseMarkup(exercise,index,open.includes(index),legacyEffort,editing));}
    }
    exerciseList.innerHTML = rendered.join('');
    updateRows();
  };

  const updateClock = () => {
    form.querySelector('[data-elapsed]').textContent = formatTime(Math.floor(elapsed() / 1000));
    const rest = form.querySelector('[data-rest]');
    rest.hidden = !draft.restEndsAt;
    const seconds = restRemaining(draft);
    rest.querySelector('[data-rest-clock]').textContent = seconds ? formatTime(seconds) : 'Terminado';
    if(draft.restEndsAt&&!seconds&&!document.hidden&&draft.restNotifiedAt!==draft.restEndsAt){
      draft.restNotifiedAt=draft.restEndsAt;
      if(Date.now()-draft.restEndsAt<90000){notify('Descanso terminado. ¡Vamos con la próxima serie!',{tone:'success'});void restCue?.();}
      saveDraft(userId,{...draft,elapsedMs:elapsed()},false);
    }
  };

  form.addEventListener('invalid', event => {
    const panel = event.target.closest('details');
    if (panel) panel.open = true;
  }, true);
  const recordInput = event => {
    const field = event.target;
    const panel = field.closest('[data-exercise]');
    if (panel) {
      const exercise = draft.exercises[Number(panel.dataset.exercise)];
      if(field.name==='measurement') {
        if(event.type!=='change') return;
        exercise.measurement=field.value; exercise.reps=0;exercise.repsMax=null;
        exercise.durationSeconds=null;exercise.distanceMeters=null;exercise.restSeconds=field.value==='intervals'?0:null;
        exercise.durationUnit=field.value==='time'?'min':'s';
        exercise.sets=exercise.sets.map(set=>({...blankSet(set.number,set.previous,exercise),load:set.load,unit:set.unit}));
        renderExercises(Number(panel.dataset.exercise));persist();return;
      }
      const row = field.closest('[data-set]');
      if (row) {const set=exercise.sets.find(set=>set.number===Number(row.dataset.set));set[field.name]=field.value;const summary=row.closest('[data-series]')?.querySelector('[data-series-summary]');if(summary)summary.textContent=seriesSummary(set,exercise);}
      if (field.name === 'exerciseName') {
        exercise.name = field.value;
        panel.querySelector('[data-exercise-name]').textContent = field.value || 'Ejercicio nuevo';
      }
      if (field.name === 'note') exercise.note = field.value;
    } else if (field.name !== 'routineId' && Object.hasOwn(draft, field.name)) {
      draft[field.name] = field.value;
      if (field.name === 'name') form.querySelector('[data-live-title]').textContent = field.value || 'Sesión libre';
    }
    persist();
  };
  form.addEventListener('input', recordInput);
  form.addEventListener('change', recordInput);
  form.elements.routineId?.addEventListener('change', async event => {
    const field = event.target;
    const selectedId = field.value;
    const hasEntries = draft.exercises.some(exercise => exercise.note || exercise.effort || exercise.sets.some(set => set.reps || set.load || set.duration || set.distance || set.done));
    if (hasEntries && !await confirmAction({
      title: '¿Cambiar de rutina?',
      message: 'Los ejercicios y las series cargadas en este borrador se reemplazarán por los del día elegido.',
      confirmLabel: 'Cambiar rutina', cancelLabel: 'Conservar borrador', danger: true
    })) {
      field.value = draft.routineId || 'free';
      return;
    }
    if (!form.isConnected || !dialog.open) return;
    const routine = state.catalog.routines.find(item => item.id === selectedId);
    draft.routineId = routine?.id ?? '';
    draft.name = routine?.name ?? '';
    form.elements.name.value = draft.name;
    form.querySelector('[data-live-title]').textContent = draft.name || 'Sesión libre';
    draft.exercises = plannedExercises(routine, draft.day, state.progress.loads);
    draft.restEndsAt = null;
    draft.restFor = null;
    renderExercises();
    updateClock();
    persist();
  });

  form.addEventListener('click', async event => {
    const control = event.target.closest('[data-live-action]');
    if (!control) return;
    const action = control.dataset.liveAction;
    if(action==='rest-retry'){restStamp=null;persist();return;}
    if(action==='rest-configure'){persist();dialog.close();location.hash='#cuenta/notificaciones';return;}
    const panel = control.closest('[data-exercise]');
    const index = Number(panel?.dataset.exercise);
    const exercise = draft.exercises[index];
    if (action === 'discard') {
      if (await confirmAction({
        title: '¿Descartar el entrenamiento?',
        message: 'Se borrarán los ejercicios y las series de este borrador guardado en el teléfono.',
        confirmLabel: 'Descartar borrador', cancelLabel: 'Seguir entrenando', danger: true
      }) && form.isConnected && dialog.open) {
        clearWorkoutDraft(userId, draft.id);
        dialog.close();
        notify('Borrador descartado.', { tone: 'success' });
      }
      return;
    }
    if (action === 'check') {
      const row = control.closest('[data-set]');
      const set = exercise.sets.find(item => item.number === Number(row.dataset.set));
      const metrics=[...row.querySelectorAll('[data-live-metric] input')];
      metrics.forEach(field=>{field.required=!set.done;});
      const valid=set.done || (metrics.every(field=>field.reportValidity()) && row.querySelector('[name="load"]').reportValidity());
      metrics.forEach(field=>{field.required=false;});
      if (!valid) return;
      set.done = !set.done;
      const key = `${index}:${set.number}`;
      const pause=exercise.measurement==='intervals'?Number(set.restSeconds??exercise.restSeconds??0):Number(draft.restSeconds);
      if (!editing && set.done && pause > 0) {
        draft.restEndsAt = Date.now() + Math.min(exercise.measurement==='intervals'?3600:600, pause) * 1000;
        draft.restFor = key;
      } else if (draft.restFor === key) {
        draft.restEndsAt = null;
        draft.restFor = null;
      }
      updateRows();
      if (set.done && document.documentElement.dataset.motion === 'on') {
        row.animate([{ transform: 'scale(.985)', boxShadow: '0 0 0 2px #ffad80' },
          { transform: 'none', boxShadow: 'none' }], { duration: 260, easing: 'ease-out' });
      }
      if(set.done&&exercise.sets.every(item=>item.done)){
        await reviewExercises([index]);
      }else if(set.done)advanceSeries(panel,set.number);
    }
    if(action==='check-superset'){
      const round=Number(control.dataset.round);
      const indexes=[Number(control.dataset.first),Number(control.dataset.second)];
      const rows=indexes.map(i=>exerciseList.querySelector(`[data-exercise="${i}"] [data-set="${round}"]`));
      const sets=indexes.map((i,p)=>draft.exercises[i].sets.find(set=>set.number===round));
      const completing=!sets.every(set=>set?.done);
      if(completing){
        for(const row of rows){
          const metrics=[...row.querySelectorAll('[data-live-metric] input')];
          metrics.forEach(field=>field.required=true);
          const valid=metrics.every(field=>field.reportValidity())&&row.querySelector('[name="load"]').reportValidity();
          metrics.forEach(field=>field.required=false);
          if(!valid)return;
        }
      }
      sets.forEach(set=>{set.done=completing;});
      const key=`superset:${control.dataset.first}:${control.dataset.second}:${round}`;
      if(!editing&&completing&&Number(draft.restSeconds)>0){draft.restEndsAt=Date.now()+Math.min(600,Number(draft.restSeconds))*1000;draft.restFor=key;}
      else if(draft.restFor===key){draft.restEndsAt=null;draft.restFor=null;}
      updateRows();
      if(completing&&document.documentElement.dataset.motion==='on')control.closest('.live-superset').animate([{transform:'scale(.99)',boxShadow:'0 0 0 2px #ffad80'},{transform:'none',boxShadow:'none'}],{duration:260,easing:'ease-out'});
      if(completing&&indexes.every(i=>draft.exercises[i].sets.every(set=>set.done)))await reviewExercises(indexes);
      else if(completing)advanceSeries(control.closest('[data-superset]'),round);
    }
    if(action==='review-exercise')await reviewExercises([Number(control.dataset.reviewIndex)],false);
    if (action === 'add-exercise') {
      draft.exercises.push(emptyExercise());
      renderExercises(draft.exercises.length - 1);
      exerciseList.lastElementChild.querySelector('input').focus();
    }
    if (action === 'add-set' || action === 'remove-set') {
      if(exercise.routineExerciseId) return;
      if (action === 'add-set') exercise.sets.push(blankSet(exercise.sets.at(-1).number + 1,null,exercise));
      else exercise.sets.pop();
      renderExercises(index);
      exerciseList.querySelector(`[data-exercise="${index}"] [data-live-action="${action}"]`).focus();
    }
    if (action === 'rest-add') draft.restEndsAt = Math.min(Date.now()+3600000,Math.max(Date.now(), draft.restEndsAt) + 15000);
    if (action === 'rest-end') {
      draft.restEndsAt = null;
      draft.restFor = null;
    }
    if (!editing) updateClock();
    error.textContent = '';
    persist();
  });

  const savedScroll = draft.ui?.scroll ?? 0;
  settings.open = draft.ui?.settings ?? (!draft.name || !draft.weightKg || editing);
  renderExercises();
  requestAnimationFrame(() => { if (dialog.open) scroller.scrollTop = savedScroll; });
  persist();
  {
    if (!editing) updateClock();
    const clock = editing ? null : setInterval(updateClock, 250);
    const pause = () => { if (activeWorkout(userId, editing ? draft.id : null)?.id === draft.id) persist(); };
    const visibility = () => { pause(); if (!editing && !document.hidden) updateClock(); };
    const reconnect = () => { if(!editing&&draft.restAlertEnabled){restStamp=null;persist();} };
    const savePosition = () => { if (dialog.open) pause(); };
    window.addEventListener('pagehide', pause);
    window.addEventListener('online', reconnect);
    window.addEventListener('offline', reconnect);
    document.addEventListener('visibilitychange', visibility);
    scroller.addEventListener('scroll', savePosition, { passive: true });
    exerciseList.addEventListener('toggle', savePosition, true);
    settings.addEventListener('toggle', savePosition);
    dialog.addEventListener('close', () => {
      clearInterval(clock);
      window.removeEventListener('pagehide', pause);
      window.removeEventListener('online', reconnect);
      window.removeEventListener('offline', reconnect);
      document.removeEventListener('visibilitychange', visibility);
      scroller.removeEventListener('scroll', savePosition);
      pause();
    }, { once: true });
  }
}
