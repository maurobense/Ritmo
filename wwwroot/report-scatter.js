const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const number=new Intl.NumberFormat('es-UY',{maximumFractionDigits:2}).format;
const date=value=>new Intl.DateTimeFormat('es-UY',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z'));
const palette=['#6ee2df','#b5a0ff','#ffb183'];

export function chartAxis(values){
  let min=Math.min(...values),max=Math.max(...values);
  if(min===max){const margin=Math.abs(min)*.05||1;min-=margin;max+=margin;}
  const raw=(max-min)/4,power=10**Math.floor(Math.log10(raw));
  const step=([1,2,2.5,5,10].find(value=>value*power>=raw)??10)*power;
  min=Math.floor(min/step)*step;max=Math.ceil(max/step)*step;
  const ticks=[];for(let value=min;value<=max+step*.01&&ticks.length<12;value+=step)ticks.push(Math.abs(value)<step*.001?0:value);
  return {min,max,step,ticks};
}
export function scatterModel(input,{cutoff=null}={}){
  const points=(input.evidence??[]).filter(p=>Number.isFinite(p.first)&&Number.isFinite(p.second)&&/^\d{4}-\d{2}-\d{2}$/.test(p.day))
    .map(p=>({...p,otherDay:p.otherDay??p.day})).sort((a,b)=>a.day.localeCompare(b.day)||a.otherDay.localeCompare(b.otherDay));
  if(!points.length)return null;
  const metricAxis=(values,unit)=>{
    const scale=/^\/(\d+)$/.exec(unit??''),max=scale?Number(scale[1]):0,min=max===7?1:0;
    if(max&&values.every(value=>value>=min&&value<=max))return {min,max,step:max>7?2:1,ticks:Array.from({length:Math.floor((max-min)/(max>7?2:1))+1},(_,i)=>min+i*(max>7?2:1))};
    return chartAxis(values);
  };
  const x=metricAxis(points.map(p=>p.first),input.firstUnit),y=metricAxis(points.map(p=>p.second),input.secondUnit);
  const grouped=new Map();
  const values=[...new Set(points.map(p=>p.first))].sort((a,b)=>a-b);
  const cuts=[values[Math.floor((values.length-1)/3)],values[Math.floor(2*(values.length-1)/3)]];
  const color=p=>cutoff!==null?(p.first<=cutoff?palette[0]:palette[1]):palette[p.first<=cuts[0]?0:p.first<=cuts[1]?1:2];
  points.forEach((point,index)=>{
    point.x=46+(point.first-x.min)/(x.max-x.min)*292;point.y=186-(point.second-y.min)/(y.max-y.min)*164;point.color=color(point);
    const key=point.first+'|'+point.second;const group=grouped.get(key)??{x:point.x,y:point.y,indexes:[],color:point.color};
    group.indexes.push(index);group.color=point.color;grouped.set(key,group);
  });
  return {points,groups:[...grouped.values()],x,y,cutoff,cuts,first:input.first,second:input.second,firstUnit:input.firstUnit,secondUnit:input.secondUnit,lagDays:input.lagDays??0};
}
function detail(model,index){
  const p=model.points[index];
  return `<div class="scatter-detail-date"><strong>${escape(date(p.day))}${p.otherDay!==p.day?' → '+escape(date(p.otherDay)):''}</strong><span>${index+1} de ${model.points.length}</span></div>
    <dl><div><dt>${escape(model.first)}</dt><dd>${number(p.first)} <small>${escape(model.firstUnit)}</small></dd></div><div><dt>${escape(model.second)}</dt><dd>${number(p.second)} <small>${escape(model.secondUnit)}</small></dd></div></dl>`;
}
export function renderScatter(input,options={}){
  const model=scatterModel(input,options);if(!model)return '';
  const selected=model.points.length-1;
  const legends=model.cutoff!==null?[['Hasta '+number(model.cutoff)+' '+model.firstUnit,palette[0]],['Más de '+number(model.cutoff)+' '+model.firstUnit,palette[1]]]
    :[['Hasta '+number(model.cuts[0])+' '+model.firstUnit,palette[0]],[number(model.cuts[0])+'–'+number(model.cuts[1])+' '+model.firstUnit,palette[1]],['Más de '+number(model.cuts[1])+' '+model.firstUnit,palette[2]]];
  return `<section class="report-scatter" data-report-scatter data-chart-payload="${escape(JSON.stringify(model))}" aria-label="Comparación de ${escape(model.first)} y ${escape(model.second)}">
    <p class="scatter-axis-name">Color según ${escape(model.first.toLowerCase())}</p><div class="scatter-legend">${legends.map(([label,color])=>`<span><i style="background:${color}"></i>${escape(label)}</span>`).join('')}</div>
    <p class="scatter-axis-name">↑ ${escape(model.second)} <span>(${escape(model.secondUnit)})</span></p>
    <svg class="report-scatter-svg" viewBox="0 0 360 224" aria-label="Tocá un punto para ver su fecha y valores">
      ${model.y.ticks.map(value=>{const y=186-(value-model.y.min)/(model.y.max-model.y.min)*164;return `<path d="M46 ${y}H338" class="scatter-grid"/><text x="38" y="${y+4}" text-anchor="end">${number(value)}</text>`;}).join('')}
      ${model.x.ticks.map(value=>{const x=46+(value-model.x.min)/(model.x.max-model.x.min)*292;return `<path d="M${x} 22V186" class="scatter-grid"/><text x="${x}" y="209" text-anchor="middle">${number(value)}</text>`;}).join('')}
      ${model.groups.map((group,index)=>{const size=group.indexes.length>1?Math.min(11,7+Math.log2(group.indexes.length)):6;return `<g data-chart-marker="${index}" tabindex="0" role="button" aria-pressed="${group.indexes.includes(selected)}" aria-label="${group.indexes.length} registro(s): ${number(model.points[group.indexes[0]].first)} ${escape(model.firstUnit)}, ${number(model.points[group.indexes[0]].second)} ${escape(model.secondUnit)}" data-selected="${group.indexes.includes(selected)}" style="--point:${group.color}">
        <circle cx="${group.x}" cy="${group.y}" r="${size+5}" class="scatter-selection"/><circle cx="${group.x}" cy="${group.y}" r="${size}" class="scatter-dot"/>
        ${group.indexes.length>1?`<text class="scatter-cluster-count" x="${group.x}" y="${group.y+3}" text-anchor="middle">${group.indexes.length}</text>`:''}<circle cx="${group.x}" cy="${group.y}" r="17" fill="transparent"/></g>`;}).join('')}
    </svg><p class="scatter-axis-name scatter-axis-bottom">${escape(model.first)} <span>(${escape(model.firstUnit)})</span> →</p>
    <div class="scatter-detail" data-chart-detail role="status" aria-live="polite" aria-atomic="true">${detail(model,selected)}</div>
    <div class="scatter-controls"><button type="button" class="button" data-chart-prev aria-label="Ver registro anterior" ${selected===0?'disabled':''}>← Anterior</button><span>Tocá un punto</span><button type="button" class="button" data-chart-next aria-label="Ver registro siguiente" disabled>Siguiente →</button></div>
    ${model.groups.some(g=>g.indexes.length>1)?'<p class="scatter-overlap-note">Los puntos con número reúnen varios registros con los mismos valores.</p>':''}</section>`;
}
export function bindScatters(container){
  const disposals=[];
  for(const root of container.querySelectorAll('[data-report-scatter]')){
    let model;try{model=JSON.parse(root.dataset.chartPayload);}catch{continue;}
    let selected=model.points.length-1;const svg=root.querySelector('svg'),prev=root.querySelector('[data-chart-prev]'),next=root.querySelector('[data-chart-next]');
    const select=index=>{
      selected=Math.max(0,Math.min(model.points.length-1,index));
      root.querySelector('[data-chart-detail]').innerHTML=detail(model,selected);
      prev.disabled=selected===0;next.disabled=selected===model.points.length-1;
      for(const marker of root.querySelectorAll('[data-chart-marker]')){
        const active=model.groups[Number(marker.dataset.chartMarker)].indexes.includes(selected);marker.dataset.selected=String(active);marker.setAttribute('aria-pressed',String(active));
        if(active)marker.style.setProperty('--point',model.points[selected].color);
      }
    };
    const pick=(group,cycle)=>{const position=group.indexes.indexOf(selected);select(group.indexes[cycle&&position>=0?(position+1)%group.indexes.length:group.indexes.length-1]);};
    const click=event=>{
      if(event.target.closest('[data-chart-prev]'))return select(selected-1);
      if(event.target.closest('[data-chart-next]'))return select(selected+1);
      const marker=event.target.closest('[data-chart-marker]');if(marker)pick(model.groups[Number(marker.dataset.chartMarker)],true);
    };
    const hover=event=>{
      if(event.pointerType!=='mouse')return;
      const box=svg.getBoundingClientRect(),x=(event.clientX-box.left)/box.width*360,y=(event.clientY-box.top)/box.height*224;
      let best,distance=20**2;
      for(const group of model.groups){const d=(group.x-x)**2+(group.y-y)**2;if(d<distance){best=group;distance=d;}}
      if(best&&!best.indexes.includes(selected))pick(best,false);
    };
    const keyboard=event=>{
      if(!event.target.closest('[data-chart-marker]'))return;
      if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();select(selected+(event.key==='ArrowLeft'?-1:1));}
      if(event.key==='Enter'||event.key===' '){event.preventDefault();event.target.closest('[data-chart-marker]').dispatchEvent(new Event('click',{bubbles:true}));}
    };
    root.addEventListener('click',click);root.addEventListener('keydown',keyboard);svg.addEventListener('pointermove',hover);
    disposals.push(()=>{root.removeEventListener('click',click);root.removeEventListener('keydown',keyboard);svg.removeEventListener('pointermove',hover);});
  }
  return ()=>disposals.forEach(dispose=>dispose());
}
