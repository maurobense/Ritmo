import { e, fmt } from './views.js?v=54';
import { exerciseCaption, measurements } from './exercise-measures.js?v=54';

const weekdays = {1:'Lunes',2:'Martes',3:'Miércoles',4:'Jueves',5:'Viernes',6:'Sábado',7:'Domingo'};
const modes = {lose:'Bajar de peso',maintain:'Mantener peso',gain:'Ganar peso'};
const itemsOf = value => Array.isArray(value) ? value : [];
const efforts = {light:'Suave',moderate:'Moderado',hard:'Intenso'};
const prescription = exerciseCaption;
const load = value => value.loadKg != null ? fmt(value.loadKg) + ' kg' : value.loadPlates != null ? fmt(value.loadPlates) + ' placas' : 'Sin carga indicada';
const date = day => day?.split('-').reverse().join('/') ?? '';
const list = lines => '<ul class="connect-detail-list">' + lines.filter(Boolean).map(line=>'<li>' + e(line) + '</li>').join('') + '</ul>';
const changes = entries => {
  if (!entries?.length) return '';
  const render = entry => '<li data-change="' + e(entry.action) + '"><span class="connect-change-tag">' +
    ({add:'Se agrega',update:'Se actualiza',keep:'Se conserva'}[entry.action] ?? 'Cambio') + '</span><div><strong>' + e(entry.item) +
    '</strong>' + (entry.before ? '<span class="connect-change-before">' + e(entry.before) + '</span>' : '') +
    (entry.after ? '<span class="connect-change-after">' + e(entry.after) + '</span>' : '') + '</div></li>';
  return '<div class="connect-changes"><p>Así quedará en Ritmo</p><ul>' + entries.slice(0,6).map(render).join('') + '</ul>' +
    (entries.length>6 ? '<details><summary>Ver los ' + entries.length + ' cambios</summary><ul>' + entries.slice(6).map(render).join('') + '</ul></details>' : '') + '</div>';
};

export function planningDetails(kind,item) {
  if (kind==='routine') {
    const days=(item.days??[]).map(day=>'<details class="connect-plan-day"><summary><strong>' + e(day.name) +
      '</strong><span>' + e(weekdays[day.weekday] ?? 'Sin día fijo') + ' · ' + (day.exercises?.length ?? 0) +
      ' ejercicios</span></summary>' + list((day.exercises??[]).map(ex=>ex.name + ' · ' + prescription(ex) +
        (ex.loadNote ? ' · ' + ex.loadNote : ''))) + '</details>').join('');
    const history = item.loads?.length ? '<details class="connect-plan-history"><summary>Cargas históricas · ' + item.loads.length +
      '</summary>' + list(item.loads.map(entry=>date(entry.day) + ' · ' + entry.exerciseName + ' · ' + load(entry) +
        (entry.effort ? ' · ' + (efforts[entry.effort]??entry.effort) : '') + (entry.loadNote ? ' · ' + entry.loadNote : ''))) + '</details>' : '';
    return '<div class="connect-plan-review"><p class="connect-plan-rule">Se mantienen los días y ejercicios que no aparezcan en esta foto.</p>' +
      changes(item.changes) + '<details><summary>Ver días y ejercicios de la rutina</summary>' + days + '</details>' + history + '</div>';
  }
  if (kind==='load') return changes(item.changes) + list([date(item.load?.day),item.load?.routineName,item.load?.exerciseName,
    item.load && load(item.load),item.load?.effort && efforts[item.load.effort],item.load?.loadNote]);
  if (kind==='food') return list([fmt(item.referenceAmount)+' '+item.unit+' de referencia',
    fmt(item.nutrition?.calories)+' kcal',fmt(item.nutrition?.protein)+' g de proteína',
    fmt(item.nutrition?.carbs)+' g de carbohidratos',fmt(item.nutrition?.fat)+' g de grasas']);
  if (kind==='recipe') return changes(item.changes) + list((item.ingredients??[]).map(i=>i.name+' · '+fmt(i.quantity)+' '+i.unit)) +
    '<p class="hint">Por porción: '+e(fmt(item.nutrition?.calories))+' kcal · '+e(fmt(item.nutrition?.protein))+' g de proteína</p>';
  if (kind==='profile') return list(['Altura · '+fmt(item.heightCm)+' cm']);
  if (kind==='goal') return list([modes[item.mode],fmt(item.baseCalories)+' kcal de meta base',
    fmt(item.protein)+' g de proteína',fmt(item.carbs)+' g de carbohidratos',fmt(item.fat)+' g de grasas',
    'Acredita '+item.exerciseCredit+'% del entrenamiento y '+item.stepCredit+'% de los pasos']);
  return null;
}

export function planningEditor(input,row,field,number) {
  let fields='', nested='';
  const item=input.data;
  if(row.kind==='routine') {
    fields=field('data.name','Nombre de la rutina')+field('data.objective','Objetivo de la rutina');
    nested=itemsOf(item.days).map((day,d)=>{
      if (!day || typeof day!=='object') return '';
      const path='data.days.'+d;
      const exercises=itemsOf(day.exercises).map((exercise,x)=>{
        if (!exercise || typeof exercise!=='object') return '';
        const ep=path+'.exercises.'+x;
        const history=itemsOf(exercise.history).map((point,h)=>{
          if (!point || typeof point!=='object') return '';
          const hp=ep+'.history.'+h;
          return '<fieldset class="connect-editor-set"><legend>Carga histórica '+e(date(point.day))+'</legend><div class="fields-2">'+
            field(hp+'.day','Fecha de la carga','date')+number(hp+'.loadKg','Kilos')+number(hp+'.loadPlates','Placas')+
            field(hp+'.effort','Esfuerzo','text',efforts)+field(hp+'.loadNote','Nota de la carga')+'</div></fieldset>';
        }).join('');
        return '<details class="connect-editor-set"><summary>'+e(exercise.name||'Ejercicio '+(x+1))+'</summary><div class="fields-2">'+
          field(ep+'.name','Ejercicio')+number(ep+'.sets','Series o pasadas')+'</div><div class="connect-measure-fields">'+
          field(ep+'.measurement','¿Cómo se mide?','text',measurements)+'<div class="fields-2" data-measure-show="reps">'+number(ep+'.reps','Repeticiones')+
          number(ep+'.repsMax','Hasta (repeticiones)')+'</div><div data-measure-show="time intervals">'+number(ep+'.durationSeconds','Trabajo o duración por serie (segundos)')+
          '</div><div data-measure-show="intervals">'+number(ep+'.restSeconds','Pausa por pasada (segundos)')+
          '</div><div data-measure-show="distance">'+number(ep+'.distanceMeters','Distancia por serie (metros)')+'</div></div><div class="fields-2">'+field(ep+'.notes','Notas del ejercicio')+
          field(ep+'.supersetGroup','Superserie (misma etiqueta en los dos ejercicios)')+
          field(ep+'.loadNote','Nota de carga sin fecha')+'</div>'+history+'</details>';
      }).join('');
      return '<details class="connect-editor-set"><summary>'+e(day.name||'Día '+(d+1))+'</summary><div class="fields-2">'+
        field(path+'.name','Nombre del día')+field(path+'.weekday','Día de la semana','text',weekdays)+'</div>'+exercises+'</details>';
    }).join('');
  } else if(row.kind==='load') {
    fields=field('data.planName','Nombre de la rutina')+field('data.routineName','Día de rutina')+
      field('data.exerciseName','Ejercicio')+number('data.loadKg','Carga en kg')+number('data.loadPlates','Carga en placas')+
      field('data.effort','Esfuerzo del ejercicio','text',efforts)+field('data.loadNote','Nota de la carga');
  } else if(row.kind==='food') {
    fields=field('data.name','Nombre del alimento')+field('data.unit','Unidad','text',{g:'Gramos',ml:'Mililitros',unidad:'Unidad','porción':'Porción'})+
      number('data.referenceAmount','Cantidad de referencia')+number('data.nutrition.calories','Calorías por referencia')+
      number('data.nutrition.protein','Proteína (g)')+number('data.nutrition.carbs','Carbohidratos (g)')+number('data.nutrition.fat','Grasas (g)');
  } else if(row.kind==='recipe') {
    fields=field('data.name','Nombre de la receta')+number('data.servings','Porciones')+
      field('data.isPublic','Visibilidad (solo si querés definirla)','text',{false:'Privada',true:'Pública · Comunidad'});
    const ambiguity=row.record?.ambiguity;
    nested=itemsOf(item.ingredients).map((ingredient,i)=>ingredient&&typeof ingredient==='object' ? '<fieldset class="connect-editor-set"><legend>Ingrediente '+(i+1)+
      '</legend><div class="fields-2">'+(ambiguity&&ambiguity.foodName===ingredient.foodName
        ?field('data.ingredients.'+i+'.foodId','Elegí la versión correcta','text',Object.fromEntries(ambiguity.candidates.map(food=>[food.id,food.name+' · '+fmt(food.referenceAmount)+' '+food.unit+' · '+fmt(food.nutrition.calories)+' kcal'])))
        :field('data.ingredients.'+i+'.foodName','Alimento de biblioteca'))+
      number('data.ingredients.'+i+'.quantity','Cantidad en su unidad de biblioteca')+'</div></fieldset>' : '').join('');
  } else if(row.kind==='profile') fields=number('data.heightCm','Altura en cm');
  else if(row.kind==='goal') fields=field('data.mode','Objetivo','text',modes)+number('data.maintenanceCalories','Calorías de mantenimiento')+
    number('data.adjustment','Ajuste de calorías')+number('data.exerciseCredit','Porcentaje de entrenamiento')+
    number('data.stepCredit','Porcentaje de pasos')+number('data.weightKg','Peso corporal de referencia (kg)')+
    number('data.protein','Proteína objetivo (g)')+number('data.carbs','Carbohidratos objetivo (g)')+
    number('data.fat','Grasas objetivo (g)')+number('data.weeklyWeightChangeKg','Cambio semanal (kg)');
  else return null;
  return {fields,nested};
}
