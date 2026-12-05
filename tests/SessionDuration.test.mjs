import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clockMinutes,durationText} from '../wwwroot/session-duration.js';
import {readExport} from '../wwwroot/connect-import.js';
import {trainingToday} from '../wwwroot/views.js';

test('clock duration and decimal minutes keep their different meanings',()=>{
  assert.equal(clockMinutes('32:58'),32.9667);
  assert.equal(clockMinutes('1:02:30'),62.5);
  for(const invalid of ['32:99','1:60:00','abc'])assert.throws(()=>clockMinutes(invalid));
  assert.equal(durationText(32.58),'32 min 35 s');
  assert.equal(durationText(clockMinutes('32:58')),'32 min 58 s');
  const lines=['Registros para Ritmo','Cardio — 18/11/2026','Actividad: Caminata','Minutos: 32,58','Peso corporal (kg): 105,3','Esfuerzo de la sesión: Intenso','Distancia (km): 4'];
  assert.equal(readExport(lines.join('\n')).file.records[0].data.minutes,32.58);
  lines[3]='Duración de la sesión: 32:58';
  assert.equal(readExport(lines.join('\n')).file.records[0].data.minutes,32.9667);
});

test('home uses actual completed work and edit action; a current draft still takes priority',()=>{
  const session={id:'saved-session',name:'Piernas realizadas',minutes:60,calories:400,
    exercises:[{name:'Prensa realizada',sets:4,completedSets:[{number:1}]}]};
  const day={day:'2026-11-18',workouts:[session]};
  const routine={name:'Rutina planeada',exercises:[{name:'Prensa planeada'}]};
  const done=trainingToday(day,null,routine);
  assert.match(done,/Entrenamiento completado/);assert.match(done,/Prensa realizada/);
  assert.match(done,/Editar sesión/);assert.match(done,/data-id="saved-session"/);assert.doesNotMatch(done,/Empezar entrenamiento/);
  assert.match(trainingToday(day,{day:day.day,name:'Borrador',exercises:[]},routine),/Continuar entrenamiento/);
  assert.match(trainingToday({...day,workouts:[]},null,routine),/Empezar entrenamiento/);
});
