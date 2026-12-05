import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readExport} from '../wwwroot/connect-import.js';
import {exerciseCaption,noteTarget,setCaption,completedExercise,plannedSet} from '../wwwroot/exercise-measures.js';

test('routine import represents intervals, time and distance without invented repetitions',()=>{
  const file=readExport([
    'Registros para Ritmo','Rutina — 17/11/2026','Nombre de rutina: Mixto','Día de rutina: Circuito','Día de la semana: Lunes',
    'Ejercicio: Airbike','Medición: Intervalos','Pasadas: 10','Trabajo (segundos): 30','Pausa (segundos): 15',
    'Ejercicio: Cinta','Medición: Tiempo','Duración (minutos): 25',
    'Ejercicio: Remo','Medición: Distancia','Distancia (metros): 500',
    'Ejercicio: Press','Medición: Repeticiones','Series: 4','Repeticiones: 8','Repeticiones máximas: 10'
  ].join('\n')).file;
  const [airbike,cinta,remo,press]=file.records[0].data.days[0].exercises;
  assert.equal(airbike.measurement,'intervals');
  assert.equal(airbike.sets,10);
  assert.equal(airbike.durationSeconds,30);
  assert.equal(airbike.restSeconds,15);
  assert.equal(airbike.reps,undefined);
  assert.equal(cinta.durationSeconds,1500);
  assert.equal(cinta.sets,1);
  assert.equal(remo.distanceMeters,500);
  assert.equal(press.reps,8);
  assert.match(exerciseCaption(airbike),/10 pasadas.*30 s.*15 s/);
  assert.equal(exerciseCaption(cinta),'25 min');
  assert.equal(exerciseCaption(remo),'500 m');
});

test('only clear standalone legacy notes become structured targets',()=>{
  assert.deepEqual(noteTarget('10 pasadas de 30 segundos de trabajo y 15 segundos de pausa',1),
    {measurement:'intervals',sets:10,durationSeconds:30,restSeconds:15,reps:0});
  assert.equal(noteTarget('25 minutos',1).durationSeconds,1500);
  assert.equal(noteTarget('1,5 km',1).distanceMeters,1500);
  assert.equal(noteTarget('500 metros o 30 segundos',1),null);
  assert.equal(noteTarget('30 segundos',12),null);
  assert.equal(noteTarget('Pausa de 30 segundos entre series',1),null);
});

test('completed intervals retain actual durations and pauses without adding fake reps',()=>{
  const result=completedExercise({name:'Airbike',measurement:'intervals',durationSeconds:30,restSeconds:15,effort:'hard',
    sets:[{number:1,duration:'30',restSeconds:'15',done:true},{number:2,duration:'28',restSeconds:'10',done:true},
      {number:3,duration:'30',restSeconds:'15',done:false}]});
  assert.equal(result.sets,2);
  assert.deepEqual(result.completedSets.map(s=>[s.reps,s.durationSeconds,s.restSeconds]),[[0,30,15],[0,28,10]]);
  assert.equal(setCaption(result.completedSets[1],'intervals'),'28 s · 10 s de pausa');
});

test('actual time and distance may differ from their planned targets',()=>{
  const timed=completedExercise({name:'Cinta',measurement:'time',durationSeconds:1500,durationUnit:'min',effort:'moderate',
    sets:[{number:1,duration:'20',done:true}]});
  assert.equal(timed.durationSeconds,1500);
  assert.equal(timed.completedSets[0].durationSeconds,1200);
  assert.equal(timed.completedSets[0].reps,0);
  const distance=completedExercise({name:'Remo',measurement:'distance',distanceMeters:500,effort:'moderate',
    sets:[{number:1,distance:'750',done:true}]});
  assert.equal(distance.distanceMeters,500);
  assert.equal(distance.completedSets[0].distanceMeters,750);
  const strength=completedExercise({name:'Press',effort:'hard',
    sets:[{number:1,reps:'8',load:'20',unit:'kg',done:true}]});
  assert.equal(strength.measurement,'reps');
  assert.equal(strength.completedSets[0].reps,8);
  assert.equal(strength.completedSets[0].loadKg,20);
});

test('routine minimum reps and previous load are real editable defaults, preserving plates',()=>{
  const set=plannedSet(1,{reps:12,loadPlates:7},{measurement:'reps',reps:8,repsMax:10});
  assert.equal(set.reps,'8');assert.equal(set.load,'7');assert.equal(set.unit,'plates');assert.equal(set.done,false);
  set.done=true;set.reps='9';set.load='8';
  const restored=JSON.parse(JSON.stringify(set));
  const result=completedExercise({name:'Press',measurement:'reps',effort:'hard',sets:[restored]});
  assert.equal(restored.done,true);
  assert.equal(result.completedSets[0].reps,9);assert.equal(result.completedSets[0].loadPlates,8);
  assert.equal(result.completedSets[0].loadKg,null);
  assert.equal(plannedSet(1,{loadKg:0},{reps:12}).load,'0');
});
