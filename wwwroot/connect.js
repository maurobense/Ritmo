import { badge, e, fmt, icon } from './views.js?v=54';
import { editedRecords, readableDetails, readExport, recordEditor } from './connect-import.js?v=54';
import { confirmAction, notify } from './feedback.js?v=54';
import { bindConnectMeasurements } from './exercise-measures.js?v=54';
import {bindDurationHints,durationText} from './session-duration.js?v=54';
import {soundFeedback} from './sounds.js?v=54';

const labels = { meal: 'Comida', training: 'Fuerza', cardio: 'Cardio', steps: 'Pasos', weight: 'Peso corporal', wellness: 'Wellness',
  routine:'Rutina',load:'Carga histórica',food:'Alimento de biblioteca',recipe:'Receta de biblioteca',profile:'Perfil',goal:'Objetivo' };
const statuses = { ready: 'Listo para guardar', invalid: 'Revisar', duplicate: 'Ya registrado', saved: 'Guardado', undone:'Deshecho' };
const byDate = new Intl.DateTimeFormat('es-UY', { dateStyle: 'medium', timeStyle: 'short' });
const dayFormat = new Intl.DateTimeFormat('es-UY', { dateStyle: 'medium', timeZone: 'UTC' });
const tasks = {
  diary:['Entrenamientos, comidas y bienestar','Prepará los registros que te cuente de mi día, consultando el contexto actual de Ritmo.'],
  routine:['Crear una rutina desde fotos','Voy a adjuntar fotos de una rutina nueva. Interpretá sus días y ejercicios y prepará su creación completa. Separá las cargas históricas del plan.'],
  complete:['Completar o revisar una rutina','Voy a adjuntar una foto nueva o una parte que falta de una rutina existente. Comparala con el contexto actual, completá lo faltante y mostrámelo antes de exportar. Conservá lo anterior.'],
  history:['Cargas históricas de una planilla','Voy a adjuntar una planilla con cargas históricas. Identificá kilos y placas y preguntame las fechas que falten. Prepará solo las cargas que todavía no estén en Ritmo.'],
  library:['Alimentos y recetas de biblioteca','Prepará alimentos y recetas para mi biblioteca y completá sus ingredientes faltantes. Consultá el contexto y pedime las cantidades o valores nutricionales que no conozcas.'],
  settings:['Mi perfil y mis objetivos','Prepará únicamente los datos de perfil u objetivos que yo te pida cambiar. Mostrame las diferencias antes de exportar.']
};
function taskPicker(info) {
  if (!info.supportedKinds?.includes('routine')) return '';
  const plans=info.routinePlans??[];
  return '<div class="connect-task-picker"><label class="field"><span>¿Qué querés traer a Ritmo?</span><select data-connect-task>'+
    Object.entries(tasks).map(([key,[label]])=>'<option value="'+key+'">'+label+'</option>').join('')+'</select></label>'+
    '<label class="field" data-connect-plan-field hidden><span>¿Qué rutina querés completar?</span><select data-connect-plan>'+
    '<option value="">Elegir por el nombre de la foto</option>'+plans.map(plan=>'<option value="'+e(plan.id)+'">'+e(plan.name)+
      (plan.isActive?' · Activa':'')+'</option>').join('')+'</select></label>'+
    '<p class="connect-photo-help" data-connect-task-help>El mensaje incluye tu rutina actual y la biblioteca para comparar lo que ya tenés.</p></div>';
}

export function connectView(reviewId) {
  return `<section class="connect-cover card">
    <div class="section-kicker">${icon('layers')} Configuración</div>
    <h1>Ritmo Connect<span>.</span></h1>
    <p>Traé rutinas desde fotos, completá lo que falta y registrá tu día con ChatGPT.</p>
    ${reviewId ? '<a href="#connect" class="text-link">Volver a Ritmo Connect</a>' : ''}
  </section><div data-connect-host><p class="hint" role="status">Cargando Ritmo Connect…</p></div>`;
}

function summarize(row) {
  const item = row.record;
  if (!item) return '';
  if(item.ambiguity)return `Elegí una versión de ${item.ambiguity.foodName}`;
  switch (row.kind) {
    case 'routine': return item.name + ' · ' + (item.days?.length??0) + ' días · ' +
      (item.days??[]).reduce((n,d)=>n+(d.exercises?.length??0),0) + ' ejercicios';
    case 'load': return (item.load?.exerciseName??'Ejercicio') + ' · ' + (item.load?.loadKg!=null
      ? fmt(item.load.loadKg)+' kg' : fmt(item.load?.loadPlates)+' placas');
    case 'food': return item.name + ' · '+fmt(item.referenceAmount)+' '+item.unit+' · '+fmt(item.nutrition.calories)+' kcal';
    case 'recipe': return item.name + ' · '+fmt(item.servings)+' porciones · '+(item.ingredients?.length??0)+' ingredientes';
    case 'profile': return 'Altura · '+fmt(item.heightCm)+' cm';
    case 'goal': return fmt(item.baseCalories)+' kcal de meta base';
    case 'meal': return `${item.name} · ${fmt(item.quantity)} ${item.unit} · ${fmt(item.total.calories)} kcal`;
    case 'training': return `${item.name} · ${durationText(item.minutes)} · ${item.exercises.length} ejercicios · ${item.calories} kcal estimadas`;
    case 'cardio': return `${item.name} · ${durationText(item.minutes)} · ${item.calories} kcal ${item.reportedCalories!=null?'del equipo':'estimadas'}`;
    case 'steps': return `${item.totalSteps.toLocaleString('es-UY')} pasos totales`;
    case 'weight': return `${item.weightKg.toLocaleString('es-UY')} kg`;
    default: return [item.sleepHours != null && `Sueño ${fmt(item.sleepHours)} h`, item.energy != null && `Energía ${fmt(item.energy)}/7`,
      item.borgCr10 != null && `Borg ${fmt(item.borgCr10)}/10`].filter(Boolean).join(' · ') || 'Mediciones de bienestar';
  }
}

function friendlyDetail(detail) {
  if (!detail) return '';
  if (detail.includes('formato v1')) return 'Algunos datos quedaron incompletos. Podés corregirlos acá o pedirle a ChatGPT que prepare de nuevo este registro.';
  if (detail.includes('YYYY-MM-DD')) return 'Revisá qué querés registrar y que la fecha sea de hoy o de un día anterior.';
  if (detail.includes('Marcá que querés actualizarlo')) return 'Ya hay un registro para ese día. Si querés cambiarlo, abrí «Corregir datos» y elegí actualizarlo.';
  return detail;
}

function rowCards(rows, editableFile) {
  return rows.map(row => `<article class="connect-row" data-connect-row="${row.index}">
    <div class="connect-row-heading"><div><strong>${e(labels[row.kind] ?? 'Registro')}</strong>
      ${['routine','food','recipe','profile'].includes(row.kind) ? '<span class="hint">Biblioteca y configuración</span>' :
        `<time datetime="${e(row.day)}">${row.day === '0001-01-01' ? 'Revisá la fecha' : e(dayFormat.format(new Date(`${row.day}T12:00:00Z`)))}</time>`}</div>
      <span class="pill" data-connect-status="${e(row.status)}">${e(statuses[row.status])}</span></div>
    ${row.record ? `<p>${e(summarize(row))}</p>` : ''}
    ${row.detail ? `<p class="hint">${e(friendlyDetail(row.detail))}</p>` : ''}
    ${row.estimated ? `<p class="notice">Estimado · ${e(row.estimateNote || 'Revisá la estimación.')}</p>` : ''}
    ${readableDetails(row.kind, row.record)}
    ${editableFile ? recordEditor(editableFile.records[row.index], row) +
      '<label class="connect-check"><input type="checkbox" data-exclude-record> Dejar fuera de esta importación</label>' : ''}
  </article>`).join('');
}

const plural = (count, single, multiple) => `${count} ${count === 1 ? single : multiple}`;

function summary(rows) {
  return ['ready', 'saved', 'invalid', 'duplicate'].map(type => {
    const count = rows.filter(row => row.status === type).length;
    return count ? `${count} · ${statuses[type]}` : '';
  }).filter(Boolean).join(' / ');
}

function previewSection(preview, file, mode, result) {
  const rows = result?.rows ?? preview.rows;
  const ready = rows.filter(row => row.status === 'ready').length;
  const needsReview = rows.some(row => row.status === 'invalid');
  return `<div class="card-header"><div class="card-heading">${badge('clipboard')}
    <div><h2 tabindex="-1">${result?.status === 'saved' ? 'Guardado en tu diario' : 'Revisá tus registros'}</h2>
    <p class="card-subtitle">${e(summary(rows))}</p></div></div></div>
    ${mode === 'mcp' && ready ? '<p class="hint">Aprobá los registros listos de esta vista previa. ChatGPT puede guardarlos después de que los confirmes.</p>' : ''}
    ${!result && file && needsReview ? `<p class="hint">${ready ? 'Podés guardar los que están listos o corregir los que necesitan revisión.'
      : 'Corregí los datos marcados para poder guardarlos.'}</p>` : ''}
    <div class="connect-review-list">${rowCards(rows, result ? null : file)}</div>
    ${result?.status === 'approved' ? '<p class="notice" role="status">Aprobado. Volvé a ChatGPT y decile que ya autorizaste el lote para que lo guarde.</p>' : ''}
    ${result?.status === 'saved' ? `<p class="notice" role="status">${plural(rows.filter(row => row.status === 'saved').length, 'registro guardado', 'registros guardados')} en tu diario.</p>` : ''}
    ${!result ? `<p class="hint" data-connect-edits role="status" hidden>Actualizá la revisión para ver cómo quedan los cambios.</p>
    <div class="connect-controls">
    ${file ? '<button class="button" type="button" data-revalidate hidden>Actualizar revisión</button>' : ''}
    ${preview.previewId && ready ? `<button class="button primary" type="button" data-confirm-preview>
      ${mode === 'mcp' ? 'Aprobar' : 'Guardar'} ${plural(ready, 'registro', 'registros')}</button>` : ''}
    </div>` : file ? '<button class="button" type="button" data-connect-reset>Importar otra respuesta</button>' : ''}
    <p class="error" data-review-error role="alert"></p>`;
}

function connectionView(info) {
  const linked = info.connections.length;
  return `<details class="card connect-pane connect-advanced">
    <summary>Conexión directa con ChatGPT <span class="hint" data-connect-link-status>${linked ? plural(linked, 'conexión autorizada', 'conexiones autorizadas')
        : info.mcpUrl ? 'Por conectar' : 'Requiere configuración'}</span></summary>
    ${info.mcpUrl ? `<div class="connect-controls"><a class="button primary" href="https://chatgpt.com/plugins" target="_blank" rel="noopener noreferrer">Abrir Plugins en ChatGPT ${icon('arrow')}</a></div>
      <label class="field"><span>URL del servidor MCP</span><input readonly data-mcp-url value="${e(info.mcpUrl)}"></label>
      <button class="button" type="button" data-copy="mcp-url">Copiar URL</button>
      <details><summary>Cómo instalarlo y qué permisos pide</summary>
      <ol><li>Desde ChatGPT web, agregá un servidor MCP personalizado si tu cuenta y espacio de trabajo lo permiten.</li>
      <li>Usá la URL de Ritmo y OAuth. Si administrás el servidor, configurá las credenciales del cliente y el redirect indicado por ChatGPT.</li>
      <li>Iniciá sesión en Ritmo y autorizá los permisos. Luego elegí el plugin en una conversación.</li></ol>
      <p class="hint"><code>ritmo.read</code> consulta datos de tu cuenta. <code>ritmo.write</code> prepara lotes y guarda los que apruebes en Ritmo.</p></details>`
      : '<p class="hint">Esta opción requiere que Ritmo esté configurado para conectarse a ChatGPT. Para importar ahora, usá los pasos de arriba.</p>'}
    ${info.connections.map(connection => `<div class="connect-grant">
      <div><strong>ChatGPT autorizado</strong><p class="hint">${e(connection.scopes.join(' · '))}</p></div>
      <button class="button" type="button" data-revoke="${e(connection.id)}">Revocar</button></div>`).join('')}
    <p class="error" data-connect-link-error role="alert"></p></details>`;
}

function infoView(info) {
  return `<section class="card connect-pane connect-guide" aria-labelledby="import-title">
    <div class="card-heading">${badge('clipboard')}<div><h2 id="import-title">Importar desde ChatGPT</h2>
      <p class="card-subtitle">Fotos, rutinas, comidas y progreso. Vos revisás antes de guardar.</p></div></div>
    <ol class="connect-guide-steps">
    <li data-connect-step="1" aria-current="step">
      <div class="connect-step-heading"><span aria-hidden="true">1</span><h3>Contale a ChatGPT qué querés registrar</h3></div>
      <div class="connect-step-body">
        ${taskPicker(info)}
        <p>Pegá el mensaje en ChatGPT y adjuntá ahí las fotos de tu rutina, planilla o alimentos. También podés contárselo con tus palabras.</p>
        <div class="connect-controls">
          <button class="button primary" type="button" data-copy="export-prompt">${icon('clipboard')} Copiar mensaje para ChatGPT</button>
          <a class="button" href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">Abrir ChatGPT ${icon('arrow')}</a>
        </div>
        <p class="hint" data-connect-copy-note role="status"></p>
        <p>Cuando termines, decile <strong>«Exportá mis registros para Ritmo»</strong>.</p>
        <details><summary>Ver mensaje para copiarlo a mano</summary>
          <label class="sr-only" for="connect-prompt">Mensaje para ChatGPT</label>
          <textarea readonly id="connect-prompt" rows="4" data-export-prompt>${e(info.exportPrompt)}</textarea></details>
      </div></li>
    <li data-connect-step="2">
      <div class="connect-step-heading"><span aria-hidden="true">2</span><h3>Copiá y pegá la respuesta</h3></div>
      <div class="connect-step-body">
        <p>Tocá <strong>Copiar</strong> en el recuadro de ChatGPT y después <strong>Pegar respuesta</strong> acá.</p>
        <form class="form-grid" data-connect-import>
          <div class="connect-controls">
            <button class="button primary" type="button" data-connect-paste>${icon('clipboard')} <span>Pegar respuesta</span></button>
            <button class="button subtle" type="button" data-connect-clear hidden>${icon('trash')} Borrar lo pegado</button>
          </div>
          <p class="hint" data-connect-paste-note role="status"></p>
          <details data-connect-reply hidden>
            <summary>Ver lo que pegué</summary>
            <pre tabindex="0" aria-label="Contenido de la respuesta" data-connect-raw></pre>
          </details>
          <details data-connect-manual>
            <summary>Pegar manualmente</summary>
            <p class="hint">Mantené pulsado el campo y elegí «Pegar», o usá el atajo de tu teclado.</p>
            <label class="field"><span>Respuesta de ChatGPT</span><textarea name="paste" rows="3" spellcheck="false"
              placeholder="Pegá acá lo que copiaste"></textarea></label>
          </details>
          <div class="connect-controls"><button class="button primary" type="submit" hidden>Revisar mis registros</button></div>
        </form>
        <p class="error" data-connect-error role="alert"></p>
      </div></li>
    <li data-connect-step="3">
      <div class="connect-step-heading"><span aria-hidden="true">3</span><h3>Revisá y guardá</h3></div>
      <div class="connect-step-body"><p>Vas a ver qué se puede guardar, qué es una estimación y qué necesita corrección.</p></div>
    </li></ol>
    </section>
    <section class="card connect-preview" data-connect-preview hidden></section>
    ${connectionView(info)}
    <section class="card connect-history" data-connect-history></section>`;
}

function historyView(history) {
  return `<h2>Historial de importaciones</h2>${history.length ? history.map(batch =>
    `<details><summary>${e(byDate.format(new Date(batch.savedAt)))} · ${batch.source === 'mcp' ? 'Conexión directa' : 'Respuesta de ChatGPT'}
      · ${batch.undoneAt?'Deshecha':plural(batch.rows.filter(row => row.status === 'saved').length, 'guardado', 'guardados')}</summary>${rowCards(batch.rows)}
      ${batch.canUndo?`<button class="button subtle danger-text" type="button" data-undo-import="${e(batch.id)}">Deshacer lo agregado</button>`:''}</details>`).join('')
    : '<p class="hint">Las operaciones confirmadas van a aparecer acá.</p>'}`;
}

export async function bindConnect(host, api, { reviewId, onSaved, onAuth }) {
  const target = host.querySelector('[data-connect-host]');
  let mode = 'json';
  let info;
  let preview;
  let file;
  let area;
  let busy = false;
  let editing = false;
  let revision = 0;
  const update = () => { if (target.isConnected) target.querySelector('[data-connect-history]').innerHTML = historyView(info.history); };
  const step = number => {
    for (const item of target.querySelectorAll('[data-connect-step]')) {
      if (Number(item.dataset.connectStep) === number) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
    }
  };
  const errorAt = (text, control) => {
    const label = control?.closest('.connect-advanced, [data-connect-preview]')?.querySelector('.error') ??
      target.querySelector('[data-connect-error], [data-review-error]');
    if (label) label.textContent = text;
    else if (text) target.innerHTML = `<p class="error" role="alert">${e(text)}</p><a class="button" href="#connect">Volver a Ritmo Connect</a>`;
  };
  const request = (path, payload, method = 'POST') => api(path, method, payload, { 'X-Ritmo-CSRF': info.csrfToken });
  try {
    info = await api('connect');
    if (!target.isConnected) return;
    if (reviewId) {
      preview = await api(`connect/review/${reviewId}`);
      if (!target.isConnected) return;
      mode = preview.source;
      target.innerHTML = '<section class="card connect-preview" data-connect-preview></section>';
      area = target.querySelector('[data-connect-preview]');
      area.innerHTML = previewSection(preview, null, mode, preview.status === 'pending' ? null : preview);
    } else {
      target.innerHTML = infoView(info);
      area = target.querySelector('[data-connect-preview]');
      update();
    }
  } catch (error) {
    if (error.status === 401) onAuth();
    else errorAt(error.message);
    return;
  }

  const taskControl = target.querySelector('[data-connect-task]');
  const refreshPrompt = (announce = false) => {
    const promptField = target.querySelector('[data-export-prompt]');
    if (!taskControl || !promptField) return;
    const task = taskControl.value;
    const plan = info.routinePlans?.find(p=>p.id===target.querySelector('[data-connect-plan]').value);
    target.querySelector('[data-connect-plan-field]').hidden = !['complete','history'].includes(task);
    promptField.value = info.exportPrompt + '\n\nPara cualquier Objetivo, los macros base deben cerrar con sus calorías: 4 × proteína + 4 × carbohidratos + 9 × grasas = mantenimiento menos ajuste al bajar de peso, mantenimiento al mantener o mantenimiento más ajuste al subir. No incluyas créditos de actividad en los gramos base; Ritmo los ajusta cada día. No cambies mantenimiento, ajuste ni créditos sin mi pedido. Mostrame cualquier corrección de macros antes de exportar.' + '\n\nMI PEDIDO PARA ESTA CONVERSACIÓN: ' + tasks[task][1] +
      (plan && ['complete','history'].includes(task) ? '\nRutina que elegí: '+JSON.stringify(plan.name)+
        '. Identificador de plan: '+plan.id+'. Completá esa misma rutina, conservando los datos anteriores.' : '');
    target.querySelector('[data-connect-task-help]').textContent = ['routine','complete','history'].includes(task)
      ? 'Adjuntá las fotos en ChatGPT. El mensaje lleva el contexto actual para detectar lo que falta y conservar lo que ya registraste.'
      : 'El mensaje incluye el contexto de tu cuenta. Los datos se guardan después de que los revises acá.';
    if (announce) {
      step(1);
      target.querySelector('[data-connect-copy-note]').textContent = 'Mensaje actualizado. Copialo para empezar o continuar la conversación.';
    }
  };
  taskControl?.addEventListener('change',()=>refreshPrompt(true));
  target.querySelector('[data-connect-plan]')?.addEventListener('change',()=>refreshPrompt(true));
  refreshPrompt();

  const refreshContext = async () => {
    if (!taskControl) return;
    const fresh = await api('connect');
    if (!target.isConnected) return;
    const planControl = target.querySelector('[data-connect-plan]');
    const selected = planControl.value;
    info.exportPrompt = fresh.exportPrompt;
    info.routinePlans = fresh.routinePlans;
    info.csrfToken = fresh.csrfToken;
    planControl.innerHTML = '<option value="">Elegir por el nombre de la foto</option>' +
      (fresh.routinePlans??[]).map(plan=>'<option value="'+e(plan.id)+'">'+e(plan.name)+(plan.isActive?' · Activa':'')+'</option>').join('');
    if (fresh.routinePlans?.some(plan=>plan.id===selected)) planControl.value = selected;
    refreshPrompt();
  };

  const run = async (control, work) => {
    if (busy) return;
    busy = true;
    control.disabled = true;
    errorAt('', control);
    try { await work(); }
    catch (error) {
      if (error.status === 401) onAuth();
      else errorAt(error.message.includes('no coincide con el contrato')
        ? 'A esta respuesta le faltan datos o hay algo repetido. Pedile a ChatGPT que la prepare de nuevo y pegala completa.' : error.message, control);
    }
    finally { busy = false; if (!control.matches('[data-confirm-preview]') || !editing) control.disabled = false; }
  };
  const prepare = async (input, raw) => {
    const requestedRevision = revision;
    const reviewed = await request('connect/preview', raw ?? input);
    if (!target.isConnected || requestedRevision !== revision) return;
    preview = reviewed;
    file = input;
    editing = false;
    area.hidden = false;
    area.innerHTML = previewSection(preview, file, mode, null);
    bindConnectMeasurements(area);
    bindDurationHints(area);
    for (const field of area.querySelectorAll('[data-connect-field]')) field.dataset.connectInitial = field.value;
    step(3);
    area.querySelector('h2')?.focus();
  };
  const form = target.querySelector('[data-connect-import]');
  const pasteField = form?.elements.paste;
  const pasteNote = form?.querySelector('[data-connect-paste-note]');
  const manual = form?.querySelector('[data-connect-manual]');
  const rawDetails = form?.querySelector('[data-connect-reply]');
  const rawContent = form?.querySelector('[data-connect-raw]');
  const pasteButton = form?.querySelector('[data-connect-paste]');
  const clearButton = form?.querySelector('[data-connect-clear]');
  const reviewButton = form?.querySelector('[type="submit"]');
  let reply = '';
  let pastedExport = null;
  const invalidate = () => {
    editing = true;
    revision++;
    const confirm = area.querySelector('[data-confirm-preview]');
    if (confirm) confirm.disabled = true;
  };
  const resetReview = () => {
    invalidate();
    preview = null;
    file = null;
    area.hidden = true;
    area.replaceChildren();
    errorAt('');
    step(2);
  };
  const updatePasteActions = () => {
    const typed = pasteField.value.trim();
    const hasText = Boolean(reply || typed);
    pasteButton.classList.toggle('primary', !hasText);
    pasteButton.querySelector('span').textContent = hasText ? 'Volver a pegar' : 'Pegar respuesta';
    clearButton.hidden = !hasText;
    reviewButton.hidden = !(pastedExport || typed);
  };
  const stageReply = (text, message = '') => {
    resetReview();
    reply = text;
    pastedExport = null;
    if (text) {
      try {
        pastedExport = readExport(text);
        message = 'Pegado correctamente.';
      } catch (error) {
        errorAt(error.message);
      }
    }
    pasteField.value = '';
    manual.open = false;
    rawDetails.open = false;
    rawDetails.hidden = !text;
    rawContent.textContent = '';
    pasteNote.textContent = message;
    pasteNote.classList.toggle('connect-paste-ok', Boolean(pastedExport));
    updatePasteActions();
  };
  const receivePaste = text => {
    const fromField = manual.contains(document.activeElement);
    stageReply(text);
    if (fromField) (pastedExport ? reviewButton : pasteButton).focus();
  };
  const pasteFromClipboard = async () => {
    const requestedRevision = revision;
    pasteButton.disabled = true;
    errorAt('');
    let text;
    try {
      text = await navigator.clipboard.readText();
    } catch {
      if (requestedRevision === revision && form.isConnected) {
        manual.open = true;
        pasteField.focus();
      }
      return;
    } finally {
      pasteButton.disabled = false;
    }
    if (requestedRevision !== revision || !form.isConnected) return;
    if (text.trim()) receivePaste(text);
    else errorAt('Copiá primero la respuesta de ChatGPT.');
  };
  rawDetails?.addEventListener('toggle', () => { rawContent.textContent = rawDetails.open ? reply : ''; });
  form?.addEventListener('paste', event => {
    const text = event.clipboardData?.getData('text/plain');
    if (!text?.trim()) return;
    event.preventDefault();
    receivePaste(text);
  });
  pasteField?.addEventListener('input', event => {
    if (event.inputType === 'insertFromPaste' && pasteField.value.trim()) receivePaste(pasteField.value);
    else {
      pasteNote.textContent = '';
      pasteNote.classList.remove('connect-paste-ok');
      resetReview();
      reply = '';
      pastedExport = null;
      rawDetails.open = false;
      rawDetails.hidden = true;
      rawContent.textContent = '';
      updatePasteActions();
    }
  });
  form?.addEventListener('submit', event => {
    event.preventDefault();
    void run(reviewButton, async () => {
      if (pasteField.value.trim()) stageReply(pasteField.value);
      if (!pastedExport) return;
      const { file: input, raw } = pastedExport;
      await prepare(input, raw);
    });
  });
  area.addEventListener('input', event => {
    if (!event.target.matches('[data-connect-field], [data-exclude-record]')) return;
    invalidate();
    area.querySelector('[data-revalidate]').hidden = false;
    area.querySelector('[data-connect-edits]').hidden = false;
    const row = event.target.closest('.connect-row');
    row.classList.toggle('connect-row-excluded', row.querySelector('[data-exclude-record]').checked);
  });
  target.addEventListener('click', async event => {
    const copy = event.target.closest('[data-copy]');
    if (copy) {
      const field = target.querySelector(`[data-${copy.dataset.copy}]`);
      const copyNote = copy.dataset.copy === 'export-prompt' ? target.querySelector('[data-connect-copy-note]') : null;
      void run(copy, async () => {
        try {
          await navigator.clipboard.writeText(field.value);
          if (copyNote) {
            copyNote.textContent = 'Mensaje copiado. Abrí ChatGPT y pegalo al comienzo del chat.';
            step(2);
          } else copy.textContent = 'URL copiada';
        }
        catch {
          field.closest('details')?.setAttribute('open', '');
          field.focus(); field.select();
          if (copyNote) copyNote.textContent = 'El mensaje quedó seleccionado. Copialo y pegalo en ChatGPT.';
          else copy.textContent = 'URL seleccionada';
        }
      });
    }
    const clear = event.target.closest('[data-connect-clear]');
    if (clear || event.target.closest('[data-connect-reset]')) {
      stageReply('', clear ? 'Respuesta borrada.' : '');
      pasteButton.focus();
    }
    if (event.target.closest('[data-connect-paste]')) void pasteFromClipboard();
    const revalidate = event.target.closest('[data-revalidate]');
    if (revalidate) void run(revalidate, async () => {
      const records = editedRecords(file, area.querySelectorAll('[data-connect-row]'));
      if (!records.length) throw new Error('Dejá al menos un registro seleccionado para continuar.');
      const input = { version: file.version, records };
      await prepare(input);
    });
    const confirm = event.target.closest('[data-confirm-preview]');
    if (confirm && preview?.previewId && !editing) void run(confirm, async () => {
      const sound=preview.rows?.some(row=>row.kind==='meal'&&row.status==='ready')?soundFeedback.cue('food'):null;
      const confirmedRevision = revision;
      const result = await request(`connect/confirm/${preview.previewId}`);
      if (result.status === 'saved') {
        if(result.rows?.some(row=>row.kind==='meal'&&row.status==='saved'))void sound?.();
        onSaved();
        void refreshContext().catch(()=>{});
      }
      if (!target.isConnected) return;
      if (!reviewId && mode === 'json') {
        const fresh=await api('connect');
        info.history=fresh.history;info.csrfToken=fresh.csrfToken;
        update();
      }
      if (confirmedRevision !== revision) return;
      area.innerHTML = previewSection(preview, file, mode, result);
      area.querySelector('h2')?.focus();
    });
    const revoke = event.target.closest('[data-revoke]');
    if (revoke && await confirmAction({
      title: '¿Desconectar ChatGPT?',
      message: 'Esta conexión dejará de tener acceso a tu diario de Ritmo. Podés autorizarla de nuevo cuando quieras.',
      confirmLabel: 'Desconectar', cancelLabel: 'Mantener conexión', danger: true
    }) && revoke.isConnected) void run(revoke, async () => {
      await request(`connect/revoke/${revoke.dataset.revoke}`);
      if (!target.isConnected) return;
      const remaining = target.querySelectorAll('[data-revoke]').length - 1;
      revoke.closest('.connect-grant').remove();
      target.querySelector('[data-connect-link-status]').textContent = remaining
        ? plural(remaining, 'conexión autorizada', 'conexiones autorizadas') : 'Por conectar';
      notify('Conexión con ChatGPT revocada.', { tone: 'success' });
    });
    const undo=event.target.closest('[data-undo-import]');
    if(undo&&await confirmAction({title:'¿Deshacer esta importación?',message:'Se quitarán únicamente las comidas, sesiones o recetas nuevas creadas por este lote. Los datos que ya existían no se tocarán.',confirmLabel:'Deshacer lo agregado',cancelLabel:'Conservar todo',danger:true})&&undo.isConnected)
      void run(undo,async()=>{await request(`connect/undo/${undo.dataset.undoImport}`);info=await api('connect');update();onSaved();notify('Se deshizo lo agregado por la importación.',{tone:'success'});});
  });
}
