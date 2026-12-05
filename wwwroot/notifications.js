import {badge,e,fmt,icon,intro,progressNavigation} from './views.js?v=54';
import {notify,confirmAction} from './feedback.js?v=54';
import {activatePush,clearPushDevice,currentPushSubscription,notificationDeviceId,pushCapabilities} from './push-client.js?v=54';
import {renderScatter,bindScatters} from './report-scatter.js?v=54';

const groups=['Entrenamiento','Nutrición','Progreso','Bienestar','Reportes','Sistema'];
const weekdays=['D','L','M','X','J','V','S'],dayNames=['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
const date=value=>new Intl.DateTimeFormat('es-UY',{dateStyle:'medium',timeStyle:'short'}).format(new Date(value));
const day=value=>new Intl.DateTimeFormat('es-UY',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z'));
const retry='<button class="button" data-notification-retry>Volver a intentar</button>';
export function notificationView(settings=false){
  return `${intro('Tu espacio',settings?'Tus notificaciones':'Novedades de tu Ritmo',settings?'Elegí qué recibir y cuándo.':'Tus avisos y reportes, en un solo lugar.')}
    <nav class="notification-nav" aria-label="Notificaciones"><a class="button ${settings?'':'primary'}" href="#notificaciones">${icon('bell')}Novedades</a><a class="button" href="#progreso/reportes">${icon('layers')}Reportes</a><a class="button ${settings?'primary':''}" href="#cuenta/notificaciones">${icon('edit')}Preferencias</a></nav>
    <div class="notification-host" aria-live="polite"><section class="card"><p>Preparando tus notificaciones…</p></section></div>`;
}
const check=(label,name,checked,disabled=false)=>`<label class="notification-switch"><span>${e(label)}</span><input type="checkbox" name="${name}" ${checked?'checked':''} ${disabled?'disabled':''}></label>`;
function preferenceCard(category,preference){
  return `<details class="notification-category" data-category="${category.id}" ${!category.available?'data-unavailable':''}>
    <summary><div><strong>${e(category.label)}</strong><span>${e(category.description)}</span></div><span class="pill">${!category.available?'Próximamente':preference.enabled?'Activa':'Opcional'}</span></summary>
    <div class="notification-category-body">${check('Mostrar avisos en Ritmo','enabled',preference.enabled,!category.available)}${check('También avisar en mis dispositivos','pushEnabled',preference.pushEnabled,!category.available)}
    ${category.available&&category.scheduled?`<fieldset class="notification-days"><legend>Días</legend>${weekdays.map((label,index)=>`<label title="${dayNames[index]}"><input type="checkbox" name="day-${index}" aria-label="${dayNames[index]}" ${preference.days&(1<<index)?'checked':''}><span>${label}</span></label>`).join('')}</fieldset>
    <div><span class="field-label">Horarios</span><div class="notification-times">${preference.times.split(',').map(time=>`<label><span class="sr-only">Hora del aviso</span><input type="time" value="${e(time)}" required><button type="button" class="icon-button" data-remove-time aria-label="Quitar horario">${icon('close')}</button></label>`).join('')}<button type="button" class="button" data-add-time>${icon('plus')}Otro horario</button></div></div>`:category.available?'<p class="hint">Se genera cuando cambia tu registro, sin un horario fijo. El silencio y el límite diario siguen aplicando al push.</p>':''}</div></details>`;
}
function settingsMarkup(data){
  const support=pushCapabilities(),permission={granted:'Permitidos',denied:'Bloqueados',default:'Todavía sin permiso',unsupported:'No disponibles en este navegador'}[support.permission];
  const deviceId=notificationDeviceId(),device=data.devices.find(d=>d.deviceId===deviceId&&d.enabled);
  const desktop=Boolean(globalThis.ritmoDesktop);
  const devicePanel=desktop?`<section class="card notification-device-card"><div class="card-heading">${badge('bell')}<div><h2>Avisos en Windows</h2><p class="hint">Recibí tus novedades aunque la ventana esté minimizada.</p></div></div><div class="notification-actions"><button type="button" class="button primary" data-desktop-settings>${icon('bell')}Configurar avisos de escritorio</button><button type="button" class="button" data-desktop-test>Probar aviso</button></div></section>`:`<section class="card notification-device-card"><div class="card-heading">${badge('bell')}<div><h2>Avisos en este dispositivo</h2><p class="hint">Permiso: <strong>${permission}</strong></p></div></div>
    ${!data.push.configured?'<p class="notice">Los avisos en el teléfono todavía no están disponibles. Tus novedades y reportes sí aparecen en Ritmo.</p>':''}
    ${support.installOnIos?`<ol class="push-install"><li><b>1</b><span>Abrí Ritmo en <strong>Safari</strong>.</span></li><li><b>2</b><span>Tocá <strong>Compartir ↑</strong> y elegí <strong>Agregar a inicio</strong>.</span></li><li><b>3</b><span>Abrí el icono de Ritmo y volvé acá para activar los avisos.</span></li></ol>`:''}
    ${!support.supported&&!support.installOnIos?'<p class="hint">Este navegador no tiene Web Push disponible. Podés seguir usando la campana y los reportes.</p>':''}
    ${support.permission==='denied'?'<p class="notice">El permiso lo controla el teléfono o navegador. En sus ajustes, buscá Ritmo o los permisos de este sitio y habilitá Notificaciones. Después volvé a esta pantalla.</p>':''}
    <label class="field"><span>Nombre del dispositivo</span><input data-device-name maxlength="60" value="${e(device?.name??(support.standalone?'Mi Ritmo':'Este navegador'))}"></label>
    <div class="notification-actions"><button class="button primary" data-enable-push ${!support.supported||!data.push.configured||support.installOnIos?'disabled':''}>${icon('bell')}${device?'Volver a vincular':'Activar aquí'}</button>
    <button class="button" data-test-push ${!device?'disabled':''}>Enviar prueba</button>${device?'<button class="button subtle" data-disable-push>Desactivar aquí</button>':''}</div><p data-push-feedback role="status"></p></section>`;
  return `${devicePanel}
    <form class="card notification-settings" data-notification-settings><div class="card-heading">${badge('moon')}<div><h2>A tu ritmo</h2><p class="hint">Los recordatorios son opcionales. Los reportes quedan en Ritmo aunque no actives los avisos del teléfono.</p></div></div>
    ${check(desktop?'Avisos en mis celulares y navegadores':'Avisarme también cuando Ritmo esté cerrada','pushEnabled',data.settings.pushEnabled)}${check('Mostrar datos del diario en la pantalla bloqueada','sensitivePreview',data.settings.sensitivePreview)}
    <div class="fields-2"><label class="field"><span>Zona horaria</span><select name="timeZone">${zoneOptions(data.settings.timeZone)}</select></label><label class="field"><span>Máximo de avisos al teléfono por día</span><input type="number" name="maxDailyPush" min="1" max="10" value="${data.settings.maxDailyPush}" required></label>
    <label class="field"><span>Silencio desde</span><input type="time" name="quietStart" value="${data.settings.quietStart}" required></label><label class="field"><span>Hasta</span><input type="time" name="quietEnd" value="${data.settings.quietEnd}" required></label></div>
    ${groups.map(group=>`<section class="notification-group"><h3>${group}</h3>${data.categories.filter(c=>c.group===group).map(c=>preferenceCard(c,data.preferences.find(p=>p.category===c.id))).join('')}</section>`).join('')}
    <div class="notification-save"><p class="error" data-settings-error role="alert"></p><button class="button primary" type="submit">${icon('check')}Guardar preferencias</button></div></form>
    <section class="card"><div class="card-heading">${badge('shield')}<div><h2>Tus dispositivos</h2><p class="hint">Al cerrar sesión, los avisos se desconectan en ese navegador.</p></div></div>
    <div class="notification-devices">${data.devices.filter(d=>d.enabled).map(d=>`<article><div><strong>${e(d.name)} ${d.deviceId===deviceId?'<span class="pill">Este</span>':''}</strong><p class="hint">Vinculado ${date(d.createdAt)}</p></div><button type="button" class="icon-button danger-text" data-remove-device="${d.id}" aria-label="Desvincular ${e(d.name)}">${icon('trash')}</button></article>`).join('')||'<p class="hint">Todavía no vinculaste dispositivos.</p>'}</div>
    <details class="notification-history"><summary>Historial de entregas</summary><div data-delivery-history>Abriendo historial…</div></details></section>`;
}
function zoneOptions(current){
  const zones=new Set([current,Intl.DateTimeFormat().resolvedOptions().timeZone,...(Intl.supportedValuesOf?.('timeZone')??['America/Montevideo','America/Argentina/Buenos_Aires','America/Sao_Paulo','Europe/Madrid','UTC'])]);
  return [...zones].sort().map(zone=>`<option value="${e(zone)}" ${zone===current?'selected':''}>${e(zone.replaceAll('_',' '))}</option>`).join('');
}
export function bindNotifications(container,api,user,{settings=false,onUpdate=()=>{}}={}){
  const host=container.querySelector('.notification-host'),lifecycle=new AbortController();let disposed=false,csrfToken,busy=false,before=null,rows=[];
  const secured=(path,method,payload)=>api(path,method,payload,{'X-Ritmo-CSRF':csrfToken,'X-Ritmo-Account':user.id});
  const error=failure=>{if(!disposed){host.innerHTML=`<section class="card"><h2>No pudimos abrir esta sección</h2><p>${e(failure.message)}</p>${retry}</section>`;}};
  async function load(append=false){
    if(busy||disposed)return {status:'busy'};busy=true;
    try{
      if(!csrfToken){const data=await api('notifications');if(disposed)return;csrfToken=data.csrfToken;if(settings){host.innerHTML=settingsMarkup(data);bindSettings(data);return;}}
      if(settings)return;
      const data=await api('notifications/inbox'+(append&&before?'?before='+encodeURIComponent(before):''));if(disposed)return;
      rows=append?[...rows,...data.items]:data.items;before=data.items.length===30?data.items.at(-1).createdAt:null;
      const category=new Map();for(const row of rows){const key=new Date(row.createdAt).toLocaleDateString('es-UY');if(!category.has(key))category.set(key,[]);category.get(key).push(row);}
      host.innerHTML=`<section class="card notification-inbox"><div class="card-header"><h2>${data.unread?'Tenés novedades':'Todo al día'}</h2><button class="button subtle" data-read-all ${!data.unread?'disabled':''}>Marcar todo leído</button></div>
      ${rows.length?[...category].map(([date,items])=>`<section class="notification-date-group"><h3>${date}</h3>${items.map(row=>`<article class="notification-item" data-unread="${!row.readAt}"><div class="notification-item-icon">${icon(row.category==='patterns'?'layers':row.category==='weekly'?'clipboard':'bell')}</div><div><span class="notification-kind">${e(row.category==='patterns'?'Patrón':row.category==='weekly'?'Resumen':NotificationLabel(row.category))}</span><a href="${e(safeLink(row.url))}" data-read="${row.id}"><h3>${e(row.title)}</h3></a><p>${e(row.body)}</p><time>${new Date(row.createdAt).toLocaleTimeString('es-UY',{hour:'2-digit',minute:'2-digit'})}</time>${!row.readAt?`<button class="text-link" data-mark-read="${row.id}">Marcar leído</button>`:''}</div><button class="icon-button" data-remove-notification="${row.id}" aria-label="Quitar aviso">${icon('close')}</button></article>`).join('')}</section>`).join(''):'<div class="notification-empty">'+badge('bell')+'<h3>Tu campana está al día</h3><p>Acá van a aparecer tus reportes y los avisos que elijas recibir.</p><a class="button" href="#progreso/reportes">Ver reportes automáticos</a></div>'}${before?'<button class="button" data-more-notifications>Ver anteriores</button>':''}</section>`;
      onUpdate(data);
      return {status:'updated'};
    }catch(failure){error(failure);return {status:'error',error:failure};}finally{busy=false;}
  }
  async function action(button,work){if(button.disabled)return;button.disabled=true;try{await work();}catch(failure){notify(failure.message,{tone:'error'});}finally{if(button.isConnected)button.disabled=false;}}
  host.addEventListener('click',async event=>{
    const button=event.target.closest('button');if(button?.matches('[data-notification-retry]')){csrfToken=null;void load();}
    if(button?.matches('[data-more-notifications]'))void load(true);
    if(button?.matches('[data-read-all]'))void action(button,async()=>{await secured('notifications/read','POST',{ids:null});await load();});
    if(button?.dataset.markRead)void action(button,async()=>{await secured('notifications/read','POST',{ids:[button.dataset.markRead]});await load();});
    if(button?.dataset.removeNotification)void action(button,async()=>{await secured('notifications/inbox/'+button.dataset.removeNotification,'DELETE');await load();});
    const link=event.target.closest('[data-read]');if(link)void secured('notifications/read','POST',{ids:[link.dataset.read]}).then(()=>onUpdate({unread:Math.max(0,rows.filter(r=>!r.readAt).length-1)})).catch(()=>{});
  },{signal:lifecycle.signal});
  function bindSettings(data){
    const form=host.querySelector('[data-notification-settings]');
    host.querySelector('[data-desktop-settings]')?.addEventListener('click',()=>void globalThis.ritmoDesktop.openSettings());
    host.querySelector('[data-desktop-test]')?.addEventListener('click',event=>void action(event.currentTarget,()=>globalThis.ritmoDesktop.testNotification()));
    form.addEventListener('submit',event=>{event.preventDefault();const button=form.querySelector('[type=submit]');void action(button,async()=>{
      const preferences=[...form.querySelectorAll('[data-category]')].map(card=>({category:card.dataset.category,enabled:card.querySelector('[name=enabled]').checked,pushEnabled:card.querySelector('[name=pushEnabled]').checked,
        times:[...card.querySelectorAll('[type=time]')].map(field=>field.value).filter(Boolean),days:weekdays.reduce((mask,_,i)=>mask|(card.querySelector(`[name=day-${i}]`)?.checked?1<<i:0),0)}));
      for(const p of preferences){const original=data.preferences.find(item=>item.category===p.category);if(!p.times.length)p.times=original.times.split(',');if(!p.days){if(p.enabled&&data.categories.find(c=>c.id===p.category)?.scheduled)throw new Error('Elegí al menos un día para los avisos que activaste.');p.days=original.days;}}
      const payload={timeZone:form.elements.timeZone.value,pushEnabled:form.querySelector(':scope > .notification-switch input[name=pushEnabled]').checked,sensitivePreview:form.elements.sensitivePreview.checked,
        maxDailyPush:Number(form.elements.maxDailyPush.value),quietStart:form.elements.quietStart.value,quietEnd:form.elements.quietEnd.value,preferences};
      await secured('notifications/settings','PUT',payload);notify('Tus preferencias quedaron guardadas.',{tone:'success'});
    });});
    host.querySelector('[data-enable-push]')?.addEventListener('click',event=>{const button=event.currentTarget;if(button.disabled)return;
      const promise=activatePush(data.push,api,csrfToken,user.id,host.querySelector('[data-device-name]').value||'Mi Ritmo');
      void action(button,async()=>{await promise;notify('Este dispositivo quedó vinculado.',{tone:'success'});csrfToken=null;await load();});});
    host.querySelector('[data-test-push]')?.addEventListener('click',event=>void action(event.currentTarget,async()=>{await secured('notifications/test','POST',{deviceId:notificationDeviceId()});host.querySelector('[data-push-feedback]').textContent='Prueba preparada. Puede tardar unos segundos en llegar.';}));
    host.querySelector('[data-disable-push]')?.addEventListener('click',event=>void action(event.currentTarget,async()=>{const device=data.devices.find(d=>d.deviceId===notificationDeviceId()&&d.enabled);if(device)await secured('notifications/subscriptions/'+device.id,'DELETE');await clearPushDevice();csrfToken=null;await load();}));
    for(const button of host.querySelectorAll('[data-remove-device]'))button.addEventListener('click',()=>void action(button,async()=>{
      if(!await confirmAction({title:'Desvincular dispositivo',message:'Va a dejar de recibir avisos push. El diario sigue guardado.',confirmLabel:'Desvincular'}))return;
      await secured('notifications/subscriptions/'+button.dataset.removeDevice,'DELETE');if(data.devices.find(d=>d.id===button.dataset.removeDevice)?.deviceId===notificationDeviceId())await clearPushDevice();csrfToken=null;await load();}));
    for(const card of form.querySelectorAll('[data-category]')){
      card.addEventListener('click',event=>{const remove=event.target.closest('[data-remove-time]'),add=event.target.closest('[data-add-time]');
        if(remove&&card.querySelectorAll('[type=time]').length>1)remove.closest('label').remove();
        if(add&&card.querySelectorAll('[type=time]').length<6)add.insertAdjacentHTML('beforebegin',`<label><span class="sr-only">Hora del aviso</span><input type="time" value="18:00" required><button type="button" class="icon-button" data-remove-time aria-label="Quitar horario">${icon('close')}</button></label>`);});
    }
    host.querySelector('.notification-history').addEventListener('toggle',async event=>{if(!event.target.open)return;const target=host.querySelector('[data-delivery-history]');
      try{const deliveries=await api('notifications/deliveries');if(disposed)return;target.innerHTML=deliveries.length?`<ul>${deliveries.map(d=>`<li><span>${deliveryLabel(d.state)}</span><time>${date(d.sentAt??d.nextAttemptAt)}</time></li>`).join('')}</ul>`:'<p class="hint">Todavía no hay envíos.</p>';}catch(failure){if(!disposed)target.textContent=failure.message;}});
    if(!globalThis.ritmoDesktop)void currentPushSubscription().then(subscription=>{if(!disposed&&!subscription&&data.devices.some(d=>d.deviceId===notificationDeviceId()&&d.enabled))host.querySelector('[data-push-feedback]').textContent='El permiso o la suscripción cambió. Tocá Volver a vincular para actualizar este dispositivo.';}).catch(()=>{});
  }
  window.addEventListener('ritmo-notifications-update',()=>{if(!settings&&!before)void load();},{signal:lifecycle.signal});void load();
  const dispose=()=>{disposed=true;lifecycle.abort();};
  dispose.refresh=()=>load();dispose.canRefresh=()=>!disposed&&!busy&&!settings;
  return dispose;
}
function NotificationLabel(category){return {training:'Entrenamiento',records:'Nueva carga',water:'Agua',weight:'Peso',wellness:'Wellness',protein:'Nutrición',routines:'Rutina',milestones:'Progreso',test:'Prueba'}[category]??'Tu diario';}
function deliveryLabel(state){return {pending:'Pendiente',sent:'Aceptado por el servicio push',expired:'Suscripción vencida',limited:'Límite diario',cancelled:'Cancelado',failed:'No entregado'}[state]??'Pendiente';}
function safeLink(url){return /^#(?:notificaciones|progreso|entrenamiento|nutricion|wellness|inicio|cuenta)(?:\/[\w/-]+)?$/.test(url??'')?url:'#notificaciones';}

export function reportsView(){return `${intro('Tu evolución', 'Comparaciones y hallazgos', 'Explorá tus datos y descubrí lo que van contando.')}
  ${progressNavigation('reportes')}
  <div class="report-utilities"><details class="report-about"><summary>Cómo funcionan</summary><p>Al día compara los registros disponibles hasta ayer. Guardados conserva las comparaciones, patrones y resúmenes anteriores. Los avisos se reservan para novedades; abrir esta pantalla no genera notificaciones.</p></details><a class="text-link" href="#cuenta/notificaciones">${icon('bell')}Elegir avisos</a></div>
  <div data-automatic-reports aria-live="polite"><section class="card"><p>Abriendo tus reportes…</p></section></div>`;}
const lagText=lag=>lag===1?'día siguiente':`${lag} días después`;
const scatter=(finding,options)=>renderScatter(finding,options);
function observationMarkup(report,{current=false}={}){
  const o=report.evidence.observation;
  return `<article class="card automatic-report initial-observation${current?' current-comparison':''}" id="${current?'comparison':'report'}-${report.id}"><div class="card-heading">${badge('sun')}<div><span class="notification-kind">${current?'Comparación descriptiva':'Comparación guardada'}</span><h2>${e(o.first)} y ${e(o.second)}</h2><p class="hint">${current?'Registros: ':'Datos analizados: '}${day(report.from)} — ${day(report.through)}${o.lagDays?' · '+lagText(o.lagDays):''}</p>${!current&&report.createdAt?`<p class="report-saved-date">Guardado el ${new Date(report.createdAt).toLocaleDateString('es-UY')}</p>`:''}</div></div>
    <p class="report-summary">Así se distribuyen tus ${o.samples} pares de registros en días con menos y más ${e(o.first.toLowerCase())}.</p><div class="observation-groups">${[['Hasta '+fmt(o.cutoff)+' '+o.firstUnit,o.lower],['Más de '+fmt(o.cutoff)+' '+o.firstUnit,o.higher]].map(([label,g])=>`<div><span>${e(label)}</span><small>${g.days} días registrados</small><strong>${fmt(g.secondAverage)} <small>${e(o.secondUnit)}</small></strong><p>${e(o.second)} en promedio</p></div>`).join('')}</div>
    ${scatter(o,{cutoff:o.cutoff})}<p class="hint">Describe tus registros; todavía no confirma un patrón ni una causa.</p>
    <details class="report-method"><summary>Ver los registros y el contexto</summary><p>${e(report.evidence.method)}</p><p>${e(report.evidence.note)}</p><div class="report-table-scroll"><table><thead><tr><th>Fecha</th><th>${e(o.first)}</th><th>${e(o.second)}</th></tr></thead><tbody>${o.evidence.map(p=>`<tr><td>${day(p.day)}${o.lagDays?' → '+day(p.otherDay):''}</td><td>${fmt(p.first)} ${e(o.firstUnit)}</td><td>${fmt(p.second)} ${e(o.secondUnit)}</td></tr>`).join('')}</tbody></table></div></details></article>`;
}
function coverageMarkup(coverage){
  if(!coverage)return '';
  const featured=['steps','training','calories','sleepHours','water'].map(key=>coverage.metrics.find(m=>m.key===key)).filter(Boolean);
  return `<details class="card report-coverage"><summary><span><strong>Datos disponibles</strong><small>${coverage.metrics.length} medidas · ${coverage.combinations} cruces con fechas coincidentes</small></span>${icon('down')}</summary><div class="coverage-detail"><h2>Lo que Ritmo está cruzando</h2>
    <div class="coverage-metrics">${featured.map(m=>`<span><b>${m.registeredDays}</b> días · ${e(m.label)}</span>`).join('')}</div>
    <p class="hint">Las primeras comparaciones aprovechan lo que ya registraste. Los avisos de patrones requieren más evidencia.</p>
    <details class="report-method"><summary>Ver qué cruces están más cerca</summary><div class="coverage-pairs">${coverage.comparisons.map(c=>`<div><strong>${e(c.first)} ↔ ${e(c.second)}</strong><span>${c.samples} pares · ${c.spanDays} días entre el primero y el último${c.lagDays?' · '+lagText(c.lagDays):''}</span><small>${c.eligible?'Cantidad, período y variación suficientes para evaluar; no implica que exista un patrón.':`${c.missingSamples?`Faltan ${c.missingSamples} pares. `:''}${c.missingSpanDays?`Faltan ${c.missingSpanDays} días de amplitud. `:''}También se necesita variación en las medidas.`}</small></div>`).join('')}</div></details></div></details>`;
}
function reportMarkup(report){
  if(report.kind==='observation'&&report.evidence.observation)return observationMarkup(report);
  const f=report.evidence.finding;
  return `<article class="card automatic-report" id="report-${report.id}"><div class="card-heading">${badge(f?'layers':'clipboard')}<div><span class="notification-kind">${f?'Patrón guardado':'Resumen semanal'}</span><h2>${e(report.title)}</h2><p class="hint">Datos analizados: ${day(report.from)} — ${day(report.through)}</p>${report.createdAt?`<p class="report-saved-date">Guardado el ${new Date(report.createdAt).toLocaleDateString('es-UY')}</p>`:''}</div></div>
    <p class="report-summary">${e(report.summary)}</p>${f?`<div class="pattern-pair"><span>${e(f.first)}</span><b>↔</b><span>${e(f.second)}${f.lagDays?' · '+lagText(f.lagDays):''}</span></div>${scatter(f)}<div class="pattern-confidence"><span>${f.samples} pares registrados</span><span>${f.rho>0?'Mismo sentido':'Sentidos opuestos'}</span><span>Asociación, no causa</span></div>
    <details class="report-method"><summary>Cómo se encontró y qué datos se usaron</summary><p>${e(report.evidence.method)}</p><p>Spearman: ${fmt(f.rho)} · p ajustado por comparaciones: ${Number(f.adjustedP).toPrecision(2)}.</p><p>${e(report.evidence.note)}</p>
    <div class="report-table-scroll"><table><caption>Registros que respaldan esta asociación</caption><thead><tr><th>Fecha</th><th>${e(f.first)}</th><th>${e(f.second)}</th></tr></thead><tbody>${f.evidence.map(p=>`<tr><td>${day(p.day)}${f.lagDays?' → '+day(p.otherDay):''}</td><td>${fmt(p.first)} ${e(f.firstUnit)}</td><td>${fmt(p.second)} ${e(f.secondUnit)}</td></tr>`).join('')}</tbody></table></div></details>`:
    `<div class="automatic-metrics">${report.evidence.metrics.map(m=>`<div><span>${e(m.label)}</span><strong>${m.value==null?'Sin datos suficientes':fmt(m.value)+' <small>'+e(m.unit)+'</small>'}</strong><p>${m.registeredDays} días registrados${m.previousValue==null?'':' · Período anterior: '+fmt(m.previousValue)+' '+e(m.unit)}</p></div>`).join('')}</div><p class="hint">${e(report.evidence.note)}</p>`}</article>`;
}
export function bindReports(container,api){
  const host=container.querySelector('[data-automatic-reports]');let disposed=false,loading=false,loaded=false,linkOpened=false,reports=[],coverage,current,view=/^[\da-f-]{36}$/i.test(location.hash.split('/')[2]??'')?'saved':'current',filter='all',disposeCharts=()=>{};
  const currentMarkup=()=>{
    if(!current)return `<section class="card notification-empty"><h2>Tus comparaciones al día están listas en la nueva versión</h2><p>Para verlas, hace falta actualizar el backend de Ritmo. Tus hallazgos guardados siguen disponibles.</p><button class="button" data-report-view="saved">Ver guardados</button></section>`;
    return `<section class="card report-freshness"><div>${badge('layers')}<div><h2>Tus datos al día</h2><p>Datos hasta ${day(current.through)} · últimos 90 días</p><small data-report-reviewed>Revisado ${date(current.updatedAt)}</small></div></div><button type="button" class="button" data-reload-reports>${icon('refresh')}Actualizar</button><p class="hint">Solo se cruzan fechas con ambos registros. Cada comparación muestra el período que realmente tiene datos.</p></section>`
      +(current.comparisons.length?current.comparisons.map(item=>observationMarkup({...item,evidence:{observation:item.observation,method:'Comparación descriptiva entre dos grupos de al menos tres registros. Se actualiza con tus datos disponibles, sin elegir los cruces por el tamaño de su diferencia.',note:'No confirma un patrón ni una causa. Los días sin datos no se rellenan; las comidas registradas pueden estar incompletas.'}},{current:true})).join(''):`<section class="card notification-empty"><h2>Tus comparaciones se están formando</h2><p>Necesitamos al menos seis pares de registros y variación para formar dos grupos de tres. Registrá las medidas que quieras comparar en las mismas fechas.</p></section>`);
  };
  function draw(){
    disposeCharts();
    const selected=reports.filter(report=>filter==='all'||report.kind===filter);
    host.innerHTML=`<div class="report-mode" role="group" aria-label="Vista de comparaciones"><button type="button" data-report-view="current" aria-pressed="${view==='current'}">${icon('pulse')}Al día</button><button type="button" data-report-view="saved" aria-pressed="${view==='saved'}">${icon('clipboard')}Guardados <span>${reports.length}</span></button></div>`
      +(view==='current'?currentMarkup():`<section class="report-archive-heading"><h2>Hallazgos guardados</h2><p>Cada reporte conserva sus datos y fechas originales.</p></section><div class="report-filters" role="group" aria-label="Tipo de reporte">${[['all','Todos'],['observation','Comparaciones'],['pattern','Patrones'],['weekly','Semanas']].map(([key,label])=>`<button type="button" class="button" data-report-filter="${key}" aria-pressed="${filter===key}">${label}</button>`).join('')}</div>`
      +(selected.length?selected.map(reportMarkup).join(''):'<section class="card notification-empty"><h2>Todavía no hay hallazgos guardados de este tipo</h2><p>Los nuevos hallazgos aparecerán acá después de la revisión automática.</p></section>'))
      +coverageMarkup(coverage);
    disposeCharts=bindScatters(host);
  }
  async function load({quiet=false}={}){
    if(disposed||loading)return {status:'busy'};loading=true;
    try{const data=await api('notifications/reports?includeComparisons=true');if(disposed)return;
      const unchanged=loaded&&JSON.stringify({coverage,reports,current:current?{...current,updatedAt:null}:null})===JSON.stringify({coverage:data.coverage,reports:[...data.reports].sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt)),current:data.current?{...data.current,updatedAt:null}:null});
      coverage=data.coverage;current=data.current;loaded=true;
      reports=[...data.reports].sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt));
      if(unchanged){const reviewed=host.querySelector?.('[data-report-reviewed]');if(reviewed&&current)reviewed.textContent='Revisado '+date(current.updatedAt);}else draw();
      const selected=location.hash.split('/')[2];if(!linkOpened&&view==='saved'&&/^[\da-f-]{36}$/i.test(selected??'')){const target=host.querySelector('#report-'+selected);if(target){target.scrollIntoView({block:'start',behavior:'smooth'});linkOpened=true;}}
      return {status:'updated'};
    }catch(error){if(!disposed){if(current||reports.length){if(!quiet)notify('No pudimos actualizar. Seguís viendo la última consulta.',{tone:'error'});}else host.innerHTML=`<section class="card"><h2>No pudimos abrir los reportes</h2><p>${e(error.message)}</p>${retry}</section>`;}return {status:'error',error};}
    finally{loading=false;}
  }
  const listener=event=>{const reload=event.target.closest('[data-notification-retry],[data-reload-reports]');if(reload){reload.disabled=true;void load().finally(()=>{if(reload.isConnected)reload.disabled=false;});}const tab=event.target.closest('[data-report-view]');if(tab){view=tab.dataset.reportView;draw();}const button=event.target.closest('[data-report-filter]');if(button){filter=button.dataset.reportFilter;draw();}};host.addEventListener('click',listener);void load();
  const autoRefresh=()=>{if(!disposed&&!document.hidden&&navigator.onLine!==false&&!document.querySelector?.('dialog[open]'))void load({quiet:true});};
  const timer=setInterval(()=>{if(view==='current')autoRefresh();},300000);
  window.addEventListener('focus',autoRefresh);window.addEventListener('online',autoRefresh);document.addEventListener('visibilitychange',autoRefresh);
  const dispose=()=>{disposed=true;clearInterval(timer);window.removeEventListener?.('focus',autoRefresh);window.removeEventListener?.('online',autoRefresh);document.removeEventListener?.('visibilitychange',autoRefresh);disposeCharts();host.removeEventListener('click',listener);};
  dispose.refresh=load;dispose.canRefresh=()=>!disposed&&!loading;
  return dispose;
}
