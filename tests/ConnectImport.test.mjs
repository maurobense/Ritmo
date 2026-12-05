import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readExport, recordEditor, readableDetails, editedRecords} from '../wwwroot/connect-import.js';

const text = lines => ['Registros para Ritmo','',...lines].join('\n');
const weeklyPhoto = readFileSync(new URL('./fixtures/rutina-semanal-notas.txt',import.meta.url),'utf8');

test('cardio equipment photo preserves calories, time, distance and pace without recalculating the reading',()=>{
  const file=readExport(text(['Cardio — 20/11/2026','Actividad: Trote o carrera','Duración de la sesión: 20:00','Peso corporal (kg): 82,4',
    'Esfuerzo de la sesión: Intenso','Distancia (km): 2,6','Calorías del equipo: 235','METs promedio: 8','Velocidad máxima (km/h): 13','Ritmo promedio (min/km): 07:42'])).file;
  assert.deepEqual(file.records[0].data,{activity:'running',minutes:20,weightKg:82.4,effort:'hard',distanceKm:2.6,reportedCalories:235,averageMet:8,maxSpeedKph:13,averagePaceSecondsPerKm:462});
});

test('meal imports offer an explicit private recipe option without requiring a second meal row',()=>{
  const file=readExport(text(['Comida — 18/11/2026','Momento: Cena','Cantidad: 1','Origen: Manual','Alimento: Mi cena',
    'Cantidad de referencia: 1','Unidad: porción','Calorías: 384','Proteína (g): 33','Carbohidratos (g): 31','Grasas (g): 11','Guardar como receta: Sí'])).file;
  assert.equal(file.records.length,1);assert.equal(file.records[0].data.saveAsRecipe,true);
  const markup=recordEditor(file.records[0],{kind:'meal',record:{unit:'porción'}});
  assert.match(markup,/data-connect-field="data.saveAsRecipe" checked/);
  assert.ok(markup.indexOf('Guardar también como receta')<markup.indexOf('<details'));
});
test('the full five-day weekly photo keeps repeated day names, notes and every historical load',()=>{
  const file=readExport(weeklyPhoto).file;
  assert.equal(file.records.length,1);
  const plan=file.records[0].data;
  assert.equal(plan.days.length,5);
  assert.deepEqual(plan.days.map(day=>day.weekday),[1,2,3,4,5]);
  assert.deepEqual(plan.days.filter(day=>day.name==='Piernas').map(day=>day.weekday),[1,3,5]);
  const exercises=plan.days.flatMap(day=>day.exercises);
  assert.equal(exercises.length,34);
  assert.equal(exercises.flatMap(ex=>ex.history??[]).length,19);
  assert.equal(plan.days[0].exercises[5].notes,'10 pasadas de 30 segundos de trabajo y 15 segundos de pausa');
  assert.equal(plan.days[1].exercises[1].loadNote,'Solo peso propio de la máquina, sin peso agregado');
  assert.equal(plan.days[2].exercises[6].notes,'25 minutos');
  assert.equal(plan.days[3].exercises[4].history[0].loadNote,'Realizado en superserie con vuelos laterales');
  assert.equal(plan.days[0].exercises[0].history[0].loadPlates,4);
  assert.equal(plan.days[0].exercises[2].history[0].loadKg,60);
  assert(exercises.every(ex=>ex.loadKg===undefined && ex.loadPlates===undefined));
});

test('routine superseries keep the same explicit group on both exercises',()=>{
  const file=readExport(`Registros para Ritmo\n\nRutina — 20/11/2026\nNombre de rutina: Fuerza\nDía de rutina: Torso\nDía de la semana: Jueves\nEjercicio: Press militar\nMedición: Repeticiones\nSeries: 4\nRepeticiones: 10\nSuperserie: Hombros A\nEjercicio: Vuelos laterales\nMedición: Repeticiones\nSeries: 4\nRepeticiones: 10\nSuperserie: Hombros A`).file;
  assert.equal(file.records[0].data.days[0].exercises[0].supersetGroup,'Hombros A');
  assert.equal(file.records[0].data.days[0].exercises[1].supersetGroup,'Hombros A');
});
test('copying Markdown hard line breaks does not corrupt the same routine',()=>{
  const slash=String.fromCharCode(92);
  assert.deepEqual(readExport(weeklyPhoto.replaceAll('\n',slash+'\n')).file,readExport(weeklyPhoto).file);
});
test('an unknown field identifies the exercise and label that needs review',()=>{
  assert.throws(()=>readExport(text(['Rutina — 17/11/2026','Nombre de rutina: Plan','Día de rutina: Piernas',
    'Ejercicio: Airbike','Series: 10','Repeticiones: 1','Comentario raro: 30 segundos'])),/Comentario raro.*Airbike/);
});
test('photo text keeps routine days, prescriptions, historical dates and units separate',()=>{
  const parsed=readExport(text([
    'Rutina — 17/11/2026','Nombre de rutina: Fuerza','Objetivo: Progresar',
    'Día de rutina: Pecho','Día de la semana: Lunes','Ejercicio: Press',
    'Series: 4','Repeticiones: 8','Repeticiones máximas: 10',
    'Carga histórica: 09/11/2026','Carga (kg): 20',
    'Carga histórica: 16/11/2026','Carga (placas): 7','Esfuerzo del ejercicio: Intenso','Nota de carga: Otra máquina',
    'Día de rutina: Piernas','Día de la semana: Miércoles','Ejercicio: Prensa','Series: 3','Repeticiones: 8'
  ])).file.records[0];
  assert.equal(parsed.kind,'routine');
  assert.equal(parsed.data.days.length,2);
  assert.equal(parsed.data.days[0].weekday,1);
  assert.equal(parsed.data.days[1].weekday,3);
  const exercise=parsed.data.days[0].exercises[0];
  assert.equal(exercise.sets,4);
  assert.equal(exercise.repsMax,10);
  assert.equal(exercise.loadKg,undefined);
  assert.equal(exercise.loadPlates,undefined);
  assert.deepEqual(exercise.history,[{day:'2026-11-09',loadKg:20},
    {day:'2026-11-16',loadPlates:7,effort:'hard',loadNote:'Otra máquina'}]);
});

test('all new catalog/settings types and old daily records share the same plain-text flow',()=>{
  const parsed=readExport(text([
    'Alimento de biblioteca — 17/11/2026','Alimento: Huevo','Unidad: g','Cantidad de referencia: 100',
    'Calorías: 143','Proteína (g): 12,6','Carbohidratos (g): 0,7','Grasas (g): 9,5',
    'Receta de biblioteca — 17/11/2026','Receta: Omelette','Porciones: 2','Ingrediente: Huevo','Cantidad del ingrediente: 200',
    'Comida — 17/11/2026','Momento: Almuerzo','Origen: Receta','Nombre de biblioteca: Omelette','Cantidad: 1',
    'Perfil — 17/11/2026','Altura (cm): 182',
    'Objetivo — 17/11/2026','Modo: Bajar de peso','Calorías de mantenimiento: 2470','Ajuste de calorías: 620',
    'Porcentaje de entrenamiento: 50','Porcentaje de pasos: 50','Peso corporal (kg): 105,5',
    'Proteína objetivo (g): 160','Carbohidratos objetivo (g): 110','Grasas objetivo (g): 86','Cambio semanal (kg): 1',
    'Pasos — 17/11/2026','Pasos totales: 10000'
  ])).file.records;
  assert.deepEqual(parsed.map(row=>row.kind),['food','recipe','meal','profile','goal','steps']);
  assert.equal(parsed[0].data.nutrition.protein,12.6);
  assert.equal(parsed[1].data.ingredients[0].foodName,'Huevo');
  assert.equal(parsed[2].data.sourceName,'Omelette');
  assert.equal(parsed[4].data.mode,'lose');
  assert.equal(parsed[5].data.totalSteps,10000);
});

test('a later photo can target one routine load without creating a workout',()=>{
  const record=readExport(text(['Carga histórica — 16/11/2026','Nombre de rutina: Fuerza','Día de rutina: Pecho',
    'Ejercicio: Press','Carga (placas): 7','Actualizar el registro: Sí'])).file.records[0];
  assert.equal(record.kind,'load');
  assert.equal(record.replaceExisting,true);
  assert.equal(record.data.routineName,'Pecho');
  assert.equal(record.data.loadPlates,7);
  assert.equal(record.data.minutes,undefined);
});

test('ambiguous historical dates, duplicate fields and unknown labels are rejected',()=>{
  assert.throws(()=>readExport(text(['Rutina — 17/11/2026','Nombre de rutina: Fuerza','Día de rutina: Pecho',
    'Ejercicio: Press','Series: 4','Repeticiones: 8','Carga histórica: Semana 4','Carga (kg): 20'])));
  assert.throws(()=>readExport(text(['Pasos — 17/11/2026','Pasos totales: 10','Pasos totales: 20'])));
  assert.throws(()=>readExport(text(['Rutina — 17/11/2026','Nombre de rutina: Fuerza','Ejercicio: Press'])));
  assert.throws(()=>readExport(text(['Perfil — 17/11/2026','__proto__: prueba'])));
});

test('routine editors tolerate malformed input and escape imported names',()=>{
  const malicious={kind:'routine',day:'2026-11-17',data:{name:'<img src=x onerror=alert(1)>',days:[null,
    {name:'<script>x</script>',exercises:[null,{name:'<img src=x>',history:[null]}]}]}};
  const html=recordEditor(malicious,{kind:'routine'});
  assert(!html.includes('<script>'));
  assert(!html.includes('<img src=x'));
  assert(html.includes('&lt;img'));
  assert.doesNotThrow(()=>recordEditor({kind:'routine',data:{name:'Plan',days:{}}},{kind:'routine'}));
  const review=readableDetails('routine',{name:'Plan',days:[],changes:[{action:'add',item:'<script>x</script>'}],loads:[]});
  assert(!review.includes('<script>'));
});

test('editing a weekday keeps it numeric for the strict backend contract',()=>{
  const file={version:1,records:[{kind:'routine',day:'2026-11-17',data:{name:'Plan',days:[{name:'Pecho',weekday:1,exercises:[]}]}}]};
  const select={type:'select-one',value:'3',dataset:{connectField:'data.days.0.weekday',connectInitial:'1'},
    hasAttribute:name=>name==='data-connect-number'};
  const card={dataset:{connectRow:'0'},querySelector:()=>({checked:false}),querySelectorAll:()=>[select]};
  const edited=editedRecords(file,[card]);
  assert.equal(edited[0].data.days[0].weekday,3);
  assert.equal(typeof edited[0].data.days[0].weekday,'number');
  assert.equal(file.records[0].data.days[0].weekday,1);
});
