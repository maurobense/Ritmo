import {test} from 'node:test';
import assert from 'node:assert/strict';
globalThis.document={addEventListener(){}};
globalThis.window={addEventListener(){}};
globalThis.MutationObserver=class{observe(){}};
const {bindReports}=await import('../wwwroot/notifications.js');

async function render(data,{view='current',after}={}){
  const previous=globalThis.location;globalThis.location={hash:'#progreso/reportes'};
  let listener;
  const host={innerHTML:'',addEventListener(name,callback){listener=callback;},removeEventListener(){},querySelectorAll(){return [];}};
  const dispose=bindReports({querySelector:()=>host},async()=>structuredClone(data));
  await new Promise(resolve=>setTimeout(resolve,0));
  const select=(name,value)=>listener({target:{closest:selector=>selector==='[data-report-'+name+']'?{dataset:{[name==='view'?'reportView':'reportFilter']:value}}:null}});
  if(view==='saved')select('view','saved');
  if(after)await after({host,dispose,select});
  const html=host.innerHTML;dispose();globalThis.location=previous;return html;
}
test('automatic reports show actual coverage and initial comparisons without calling them confirmed patterns',async()=>{
  const html=await render({coverage:{metrics:[{key:'steps',label:'Pasos registrados',registeredDays:12}],combinations:240,eligible:0,
    comparisons:[{first:'Pasos',second:'Calorías',samples:10,spanDays:11,missingSamples:2,missingSpanDays:10,eligible:false,lagDays:0}]},
    reports:[{id:'demo',kind:'observation',from:'2026-11-13',through:'2026-11-24',summary:'Comparación de registros, no un patrón confirmado.',evidence:{
      method:'Dos grupos',note:'Los días pueden estar incompletos.',observation:{first:'Pasos <prueba>',second:'Calorías',firstUnit:'pasos',secondUnit:'kcal',samples:6,cutoff:5000,lagDays:0,
        lower:{days:3,secondAverage:1800},higher:{days:3,secondAverage:2100},evidence:[{day:'2026-11-13',otherDay:'2026-11-13',first:3000,second:1800},{day:'2026-11-14',otherDay:'2026-11-14',first:7000,second:2100}]}}}]},{view:'saved'});
  assert.match(html,/240 cruces/);assert.match(html,/12<\/b> días/);assert.match(html,/10 pares/);assert.match(html,/Faltan 2 pares/);
  assert.match(html,/Comparación guardada/);assert.match(html,/todavía no confirma un patrón/);assert.match(html,/1.800/);assert.match(html,/2.100/);
  assert.match(html,/Pasos &lt;prueba&gt;/);assert.doesNotMatch(html,/Pasos <prueba>/);
});
test('new report screen remains compatible with older backend responses lacking coverage',async()=>{
  const html=await render({reports:[]});assert.match(html,/actualizar el backend/);assert.match(html,/Ver guardados/);
});

const observation={first:'Sueño',second:'Energía',firstUnit:'h',secondUnit:'/7',samples:9,cutoff:7,lagDays:0,
 lower:{days:4,secondAverage:5},higher:{days:5,secondAverage:5.2},evidence:[{day:'2026-11-21',otherDay:'2026-11-21',first:6,second:5}]};
test('current and archived evidence stay separate when refreshing, without sending writes',async()=>{
 const data={current:{through:'2026-11-30',updatedAt:'2026-12-01T15:00:00Z',comparisons:[{id:'live',from:'2026-11-21',through:'2026-11-29',observation}]},
 reports:[{id:'saved',createdAt:'2026-11-25T20:00:00Z',kind:'observation',from:'2026-11-14',through:'2026-11-24',evidence:{observation,method:'Grupos',note:'Original'}}]};
 const html=await render(data,{after:async({host,dispose,select})=>{
  assert.match(host.innerHTML,/Tus datos al día/);assert.match(host.innerHTML,/Datos hasta 30 nov/);
  assert.match(host.innerHTML,/Registros: 21 nov\. 2026 — 29 nov/);
  assert.doesNotMatch(host.innerHTML,/report-saved|Guardado el/);
  select('view','saved');assert.match(host.innerHTML,/Guardado el/);assert.match(host.innerHTML,/24 nov/);
  data.current.comparisons[0].observation={...observation,samples:10};await dispose.refresh();
  assert.match(host.innerHTML,/Hallazgos guardados/);assert.doesNotMatch(host.innerHTML,/Tus datos al día/);
  select('view','current');assert.match(host.innerHTML,/tus 10 pares/);
 }});
 assert.match(html,/Comparación descriptiva/);assert.match(html,/no confirma un patrón/);
});
test('current empty state explains missing pairs without substituting old reports',async()=>{
 const html=await render({current:{through:'2026-11-30',updatedAt:'2026-12-01T15:00:00Z',comparisons:[]},reports:[]});
 assert.match(html,/seis pares/);assert.match(html,/variación/);assert.match(html,/hasta 30 nov/);
 assert.doesNotMatch(html,/Comparación guardada|Patrón guardado/);
});
