import { e, icon, integer, dateName } from './views.js?v=54';
import {soundFeedback} from './sounds.js?v=54';
import {bindWaterMotion} from './water-motion.js?v=54';

const amount = ml => ml < 1000 ? `${integer(ml)} ml` : `${new Intl.NumberFormat('es-UY', {maximumFractionDigits:2}).format(ml/1000)} L`;
const target = day => day.waterTargetMl ?? day.water?.targetMl ?? 2000;

export function waterGoalsView(day){
  const goal=day.waterGoal??{baseMl:2000,trainingHourMl:500,thousandStepsMl:25};
  const input=(label,name,max,min=0)=>`<label class="field"><span>${label}</span><div class="water-input"><input type="number" inputmode="numeric" name="${name}" value="${goal[name]}" min="${min}" max="${max}" step="1" required><span>ml</span></div></label>`;
  return `<section class="card water-goals" id="agua"><div class="water-section-head"><div><span class="section-kicker">Tu hidratación</span><h2>Una meta que se mueve con vos</h2><p class="hint">Vigencia desde ${e(dateName(day.day))}. Conservamos los objetivos anteriores.</p></div>${icon('drop')}</div>
    <form id="water-goal-form"><div class="water-goal-fields">${input('Agua base del día','baseMl',6000,250)}${input('Extra por hora de entrenamiento','trainingHourMl',800)}${input('Extra por 1.000 pasos de caminata','thousandStepsMl',100)}</div>
    <p class="water-goal-example" data-water-example></p><p class="hint">Se ajusta con tus sesiones de fuerza, cardio y pasos registrados. Los pasos estimados del cardio se descuentan de la caminata para no sumarlos dos veces. Podés poner un extra en 0 para desactivarlo.</p>
    <details class="water-guidance"><summary>Cómo usar esta referencia</summary><p>La base inicial de 2 L es un punto de partida editable para el agua que registrás, no una necesidad calculada para tu cuerpo. Las bebidas y los alimentos también aportan agua.</p><p>Los extras son estimaciones, no una obligación de beber: ajustalos según tu sed, calor y transpiración. No hace falta tomar de golpe lo que falta para completar la barra. En un día, el extra se limita a 2 L por las sesiones y 1 L por los pasos.</p><p>Para personalizarlo con un profesional, podés usar estas metas. El registro no mide tu estado de hidratación ni reemplaza una evaluación nutricional.</p><a class="text-link" href="https://pubmed.ncbi.nlm.nih.gov/17277604/" target="_blank" rel="noopener">Referencia: ejercicio y reposición de líquidos ${icon('arrow')}</a></details>
    <p class="error" role="alert"></p><div class="water-shortcuts"><a class="button subtle" href="#nutricion/agua">Ver mi agua ${icon('arrow')}</a><button class="button primary" type="submit">${icon('check')}Guardar meta de agua</button></div></form></section>`;
}

export function bindWaterGoals(container){
  const form=container.querySelector('#water-goal-form');if(!form)return;
  const update=()=>{const value=name=>Number(form.elements[name].value)||0;form.querySelector('[data-water-example]').textContent=`Ejemplo: con 1 hora de entrenamiento y 10.000 pasos fuera del cardio, tu meta sería ${amount(value('baseMl')+value('trainingHourMl')+10*value('thousandStepsMl'))}.`;};
  form.addEventListener('input',update);update();
}

export function waterMini(day) {
  const total=day.water?.totalMl??0,goal=target(day),percent=Math.min(100,100*total/goal);
  return `<a class="water-mini" href="#nutricion/agua" aria-label="Registrar agua. ${e(amount(total))} de ${e(amount(goal))}"><span class="water-mini-drop" aria-hidden="true"><i style="--mini-fill:${12+.76*percent}%"></i><b></b><b></b></span>
    <span class="water-mini-copy"><strong>Tu agua de hoy</strong><small>${amount(total)} <span>de ${amount(goal)}</span></small><i class="water-mini-track" aria-hidden="true"><b style="width:${percent}%"></b></i></span><span class="water-mini-action">${icon('plus')}<span>Registrar</span></span></a>`;
}

export function waterView(day, history = {}) {
  const total = day.water?.totalMl ?? 0, goal = target(day), percent = Math.round(100*total/goal);
  const stage = percent >= 100 ? '¡Meta completada!' : total ? 'Cada sorbo suma.' : 'Tu pequeña pausa azul.';
  const through = new Date(`${day.day}T12:00:00`);
  const rows = history.rows ?? [];
  const week = Array.from({length:7},(_,i)=>{ const date=new Date(through);date.setDate(date.getDate()-6+i);
    const key=`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
    const row=key===day.day?(day.water?{...day.water,targetMl:goal}:null):rows.find(item=>item.day===key);
    return `<button type="button" class="water-week-day" data-water-day="${key}" ${key===day.day?'aria-current="date"':''}
      aria-label="${e(dateName(key))}: ${row?amount(row.totalMl):'sin registro'}"><span>${date.toLocaleDateString('es-UY',{weekday:'short'}).replace('.','')}</span>
      <i style="--water-day:${Math.min(100,100*(row?.totalMl??0)/(row?.targetMl??goal))}%" aria-hidden="true"><b></b></i><small>${row?amount(row.totalMl):'—'}</small></button>`;
  }).join('');
  return `<section class="water-world" aria-labelledby="water-title" style="--water-fill:${Math.min(93,8+85*Math.min(1,total/goal))}%" data-complete="${percent>=100}">
    <div class="water-world-copy"><span class="section-kicker">Hidratación · ${e(dateName(day.day))}</span><h1 id="water-title">Dale agua<br>a tu día<span>.</span></h1><button type="button" class="water-motion-toggle" data-water-motion-toggle aria-pressed="false" hidden>${icon('pulse')}<span>Mover con el celu</span></button></div>
    <div class="water-scene" aria-hidden="true"><div class="water-orbit"></div><span class="water-spark spark-one">✦</span><span class="water-spark spark-two">✧</span>
      <div class="water-buddy"><div class="water-liquid"><i></i><i></i><i></i></div><span class="water-shine"></span><div class="water-face"><b></b><b></b><i></i></div><span class="water-cheek cheek-left"></span><span class="water-cheek cheek-right"></span></div><div class="water-shadow"></div><div class="water-effects"></div></div>
    <div class="water-meter"><span class="water-message">${stage}</span><div class="water-amount"><strong>${amount(total)}</strong><span>de ${amount(goal)}</span></div>
      <div class="water-track" role="progressbar" aria-label="Agua registrada" aria-valuenow="${Math.min(100,percent)}" aria-valuemin="0" aria-valuemax="100" aria-valuetext="${amount(total)} de ${amount(goal)}"><i style="width:${Math.min(100,percent)}%"></i></div>
      <p>${percent>=100?'Tu registro sigue disponible si tomaste más.':`${amount(Math.max(0,goal-total))} para tu meta personal`}</p></div>
  </section>
  <section class="card water-controls" aria-labelledby="water-add-title"><div class="water-section-head"><h2 id="water-add-title">Sumar agua</h2>${icon('drop')}</div>
    <div class="water-quick">${[[150,'Chiquito','cup'],[250,'Un vaso','glass'],[500,'Botellita','bottle']].map(([ml,label,shape])=>`<button type="button" data-water-add="${ml}"><span class="water-vessel ${shape}" aria-hidden="true"><i></i></span><strong>+ ${ml} ml</strong><small>${label}</small></button>`).join('')}</div>
    <div class="water-shortcuts"><button type="button" class="button" data-water-mode="add">${icon('plus')}Otra cantidad</button><button type="button" class="button subtle" data-water-mode="total">${icon('edit')}Cargar total del día</button></div>
    <dialog class="water-amount-sheet" aria-labelledby="water-amount-title"><form class="water-custom water-amount-panel" data-water-form hidden>
      <header class="water-section-head"><h2 id="water-amount-title" data-water-form-title></h2><button type="button" class="icon-button" data-water-cancel aria-label="Cerrar cantidad">${icon('close')}</button></header>
      <div class="water-amount-body"><label class="field"><span data-water-form-label>Cantidad en mililitros</span><div class="water-input"><input name="ml" type="number" inputmode="numeric" min="1" max="15000" step="1" required><span>ml</span></div></label><p class="hint" data-water-form-hint></p><p class="error" role="alert"></p></div>
      <footer class="water-amount-actions"><button type="button" class="button subtle" data-water-cancel>Cancelar</button><button type="submit" class="button primary">Guardar</button></footer></form></dialog>
    <p class="water-save-status" role="status" aria-live="polite"></p><button class="button subtle" type="button" data-water-undo hidden>Deshacer última carga</button>
  </section>
  <section class="card water-week"><div class="water-section-head"><div><span class="section-kicker">Tu constancia</span><h2>Siete días, sorbo a sorbo</h2></div>${icon('calendar')}</div>
    ${history.error?`<p class="hint" role="alert">No pudimos traer los días anteriores. <button type="button" class="text-link" data-action="retry-water">Reintentar</button></p>`:''}
    ${!history.rows&&!history.error?'<p class="hint" role="status">Buscando tus días anteriores…</p>':''}<div class="water-week-grid">${week}</div></section>
  <div class="water-personal"><span>${icon('target')}Tu meta de este día: <strong>${amount(goal)}</strong></span><a class="text-link" href="#objetivos">Cambiar en Objetivos ${icon('arrow')}</a>
    <div class="water-breakdown"><span>Base <strong>${amount(day.waterTarget?.baseMl??2000)}</strong></span><span>Entrenamiento <strong>+${amount(day.waterTarget?.trainingMl??0)}</strong></span><span>Pasos de caminata <strong>+${amount(day.waterTarget?.stepsMl??0)}</strong></span></div>
    </div>`;
}

export function bindWater(container, day, history, {save, selectDay, retry,notify=()=>{}}) {
  const disposeMotion=bindWaterMotion(container.querySelector('.water-world'),{notify});
  let busy=false,active=true,previous=null,mode='add',counterFrame,shownTotal=day.water?.totalMl??0;
  const amountSheet=container.querySelector('.water-amount-sheet'),amountForm=amountSheet.querySelector('[data-water-form]');
  const viewport=window.visualViewport;
  let amountTrigger;
  const sizeAmountSheet=()=>{
    if(!amountSheet.open)return;
    const height=viewport?.height??window.innerHeight;
    amountSheet.style.setProperty('--water-viewport-height',`${height}px`);
    amountSheet.style.setProperty('--water-viewport-top',`${viewport?.offsetTop??0}px`);
    amountSheet.dataset.keyboard=String(height<document.documentElement.clientHeight-120);
    amountSheet.dataset.compact=String(height<260);
  };
  const closedAmountSheet=()=>{
    amountForm.hidden=true;
    if(active&&amountTrigger?.isConnected)amountTrigger.focus({preventScroll:true});
  };
  const closeAmountSheet=()=>{if(amountSheet.open){if(amountSheet.contains(document.activeElement))document.activeElement.blur();amountSheet.close();}};
  const cancelAmountSheet=event=>{if(busy)event.preventDefault();};
  amountSheet.addEventListener('close',closedAmountSheet);
  amountSheet.addEventListener('cancel',cancelAmountSheet);
  viewport?.addEventListener('resize',sizeAmountSheet);
  viewport?.addEventListener('scroll',sizeAmountSheet);
  window.addEventListener('resize',sizeAmountSheet);
  const animations=new Set(),effects=new Set();
  const motionAllowed=()=>document.documentElement.dataset.motion!=='off'&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
  const animate=(element,frames,options)=>{
    const animation=element.animate(frames,options);animations.add(animation);
    animation.finished.catch(()=>{}).finally(()=>animations.delete(animation));return animation;
  };
  const react=(delta,completed)=>{
    if(delta<=0||!motionAllowed())return;
    const buddy=container.querySelector('.water-buddy'),scene=container.querySelector('.water-effects');
    const pose=getComputedStyle(buddy).transform;
    animate(buddy,[{transform:pose},{transform:pose+' translateY(6px) scale(1.05,.95)',offset:.25},
      {transform:pose+' translateY(-12px) scale(.97,1.04)',offset:.58},{transform:pose}],{duration:800,easing:'ease-in-out'});
    for(const eye of container.querySelectorAll('.water-face>b'))animate(eye,[{transform:'scaleY(1)'},{transform:'scaleY(.12)',offset:.4},{transform:'scaleY(1)'}],{duration:650});
    const label=document.createElement('span');label.className='water-sip-label';label.textContent=completed?'¡Meta lista!':`+ ${amount(delta)}`;
    scene.append(label);effects.add(label);
    animate(label,[{opacity:0,transform:'translate(-50%,8px) scale(.7)'},{opacity:1,transform:'translate(-50%,-8px) scale(1)',offset:.25},
      {opacity:1,transform:'translate(-50%,-18px) scale(1)',offset:.7},{opacity:0,transform:'translate(-50%,-30px) scale(.95)'}],{duration:1400})
      .finished.catch(()=>{}).finally(()=>{label.remove();effects.delete(label);});
    const drops=completed?12:5;
    for(let i=0;i<drops;i++){
      const drop=document.createElement('i');drop.className='water-sip-drop';scene.append(drop);effects.add(drop);
      const angle=(i/(drops-1))*Math.PI,spread=completed?90:45,x=Math.cos(angle)*spread,y=-25-Math.sin(angle)*spread;
      const frames=completed?[{opacity:0,transform:'translate(0,0) scale(.4)'},{opacity:1,transform:`translate(${x}px,${y}px) scale(1)`,offset:.5},{opacity:0,transform:`translate(${x*1.2}px,${y+60}px) scale(.4)`}]
        :[{opacity:0,transform:`translate(${x*.2}px,-90px) scale(.6)`},{opacity:1,transform:`translate(${x*.2}px,-50px) scale(1)`,offset:.3},{opacity:0,transform:`translate(${x*.1}px,20px) scale(.3)`}];
      animate(drop,frames,{duration:completed?1000:700,delay:i*65,easing:'ease-in'}).finished.catch(()=>{}).finally(()=>{drop.remove();effects.delete(drop);});
    }
  };
  // Keep the character and liquid mounted, so height transitions start at the current level.
  const paint=(totalMl,delta=0)=>{
    const goal=target(day),percent=Math.round(100*totalMl/goal),world=container.querySelector('.water-world');
    const reduced=!motionAllowed();world.dataset.reduced=String(reduced);
    world.style.setProperty('--water-fill',`${Math.min(93,8+85*Math.min(1,totalMl/goal))}%`);
    world.dataset.complete=String(percent>=100);
    container.querySelector('.water-message').textContent=percent>=100?'¡Meta completada!':totalMl?'¡Glup!':'Tu pequeña pausa azul.';
    const meter=container.querySelector('.water-track');meter.setAttribute('aria-valuenow',String(Math.min(100,percent)));
    meter.setAttribute('aria-valuetext',`${amount(totalMl)} de ${amount(goal)}`);meter.firstElementChild.style.width=`${Math.min(100,percent)}%`;
    container.querySelector('.water-meter>p').textContent=percent>=100?'Meta del día registrada.':`${amount(Math.max(0,goal-totalMl))} para tu meta personal`;
    container.querySelector('.water-amount>span').textContent=`de ${amount(goal)}`;
    const counter=container.querySelector('.water-amount>strong'),from=shownTotal,start=performance.now();cancelAnimationFrame(counterFrame);
    const tick=time=>{const fraction=reduced?1:Math.min(1,(time-start)/900);shownTotal=Math.round(from+(totalMl-from)*(1-(1-fraction)**3));
      counter.textContent=amount(shownTotal);if(fraction<1&&active)counterFrame=requestAnimationFrame(tick);};
    tick(start);
    react(delta,totalMl>=goal&&totalMl-delta<goal);
  };
  const refreshDay=()=>{
    const row=container.querySelector(`[data-water-day="${day.day}"]`);if(!row)return;
    const total=day.water?.totalMl??0;row.setAttribute('aria-label',`${dateName(day.day)}: ${amount(total)}`);
    row.querySelector('small').textContent=amount(total);row.querySelector('i').style.setProperty('--water-day',`${Math.min(100,100*total/target(day))}%`);
  };
  const commit=async(totalMl,targetMl,remember=true)=>{
    if(busy)return;busy=true;
    const before={totalMl:day.water?.totalMl??0,targetMl:target(day)};
    const sound=totalMl>before.totalMl?soundFeedback.cue('water'):null;
    const form=container.querySelector('[data-water-form]');
    container.querySelectorAll('[data-water-add], [data-water-mode], [data-water-undo], [data-water-cancel], [type="submit"]').forEach(button=>{button.setAttribute('aria-disabled','true');});
    form.querySelector('[type="submit"]').textContent='Guardando…';
    container.querySelector('.water-save-status').textContent='Guardando tu agua…';
    paint(totalMl,totalMl-before.totalMl);
    try{
      const response=await save({totalMl,targetMl});
      day.water={day:day.day,totalMl,targetMl};
      history.rows=(history.rows??[]).filter(row=>row.day!==day.day).concat(day.water);
      previous=remember?before:null;
      if(!active)return;
      void sound?.();
      refreshDay();closeAmountSheet();container.querySelector('[data-water-undo]').hidden=!previous;
      container.querySelector('.water-save-status').textContent=response?.pending?'Guardado en este teléfono.': 'Agua guardada.';
    }catch(error){if(active){paint(before.totalMl);const message=error.message??'No pudimos guardarlo. Volvé a intentar.';if(!form.hidden)form.querySelector('.error').textContent=message;container.querySelector('.water-save-status').textContent=message;}}
    finally{busy=false;if(active){form.querySelector('[type="submit"]').textContent='Guardar';container.querySelectorAll('[data-water-add], [data-water-mode], [data-water-undo], [data-water-cancel], [type="submit"]').forEach(button=>{button.removeAttribute('aria-disabled');});}}
  };
  const click=event=>{
    if(event.target===amountSheet){if(!busy)closeAmountSheet();return;}
    if(busy&&event.target.closest('[data-water-add], [data-water-mode], [data-water-undo], [data-water-cancel]'))return;
    const add=event.target.closest('[data-water-add]');if(add){mode='add';void commit((day.water?.totalMl??0)+Number(add.dataset.waterAdd),target(day));return;}
    if(event.target.closest('[data-water-undo]')&&previous){mode='total';void commit(previous.totalMl,previous.targetMl,false);return;}
    const date=event.target.closest('[data-water-day]');if(date){selectDay(date.dataset.waterDay);return;}
    if(event.target.closest('[data-action="retry-water"]')){retry();return;}
    const control=event.target.closest('[data-water-mode]'),form=container.querySelector('[data-water-form]');
    if(event.target.closest('[data-water-cancel]')){closeAmountSheet();return;}
    if(!control)return;
    mode=control.dataset.waterMode;form.hidden=false;
    amountTrigger=control;
    form.querySelector('.error').textContent='';
    form.querySelector('[data-water-form-title]').textContent=mode==='total'?'Total del día':'Sumar otra cantidad';
    form.querySelector('[data-water-form-label]').textContent=mode==='total'?'Total en mililitros':'Cantidad en mililitros';
    form.querySelector('[data-water-form-hint]').textContent=mode==='total'?'Reemplaza el total del día.':'';
    const input=form.elements.ml;input.min=mode==='total'?'0':'1';input.max='15000';input.value=mode==='total'?String(day.water?.totalMl??0):'';
    if(!amountSheet.open)amountSheet.showModal();
    sizeAmountSheet();
    input.focus({preventScroll:true});input.select();
  };
  const submit=event=>{if(!event.target.matches('[data-water-form]'))return;event.preventDefault();const ml=Number(event.target.elements.ml.value);
    if(!Number.isInteger(ml)||!event.target.reportValidity())return;
    void commit(mode==='total'?ml:(day.water?.totalMl??0)+ml,target(day));};
  container.addEventListener('click',click);container.addEventListener('submit',submit);
  const dispose=()=>{active=false;disposeMotion();closeAmountSheet();viewport?.removeEventListener('resize',sizeAmountSheet);viewport?.removeEventListener('scroll',sizeAmountSheet);window.removeEventListener('resize',sizeAmountSheet);amountSheet.removeEventListener('close',closedAmountSheet);amountSheet.removeEventListener('cancel',cancelAmountSheet);cancelAnimationFrame(counterFrame);for(const animation of animations)animation.cancel();for(const effect of effects)effect.remove();effects.clear();container.removeEventListener('click',click);container.removeEventListener('submit',submit);};
  dispose.canRefreshDay=()=>active&&!busy&&!amountSheet.open;
  dispose.refreshDay=next=>{if(!dispose.canRefreshDay())return;day=next;previous=null;container.querySelector('[data-water-undo]').hidden=true;paint(day.water?.totalMl??0);};
  dispose.refreshHistory=(next=history)=>{if(!active)return;history=next;const template=document.createElement('template');template.innerHTML=waterView(day,history);container.querySelector('.water-week')?.replaceWith(template.content.querySelector('.water-week'));};
  return dispose;
}
