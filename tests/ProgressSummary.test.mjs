import {test} from 'node:test';
import assert from 'node:assert/strict';
import {progressView} from '../wwwroot/progress.js';
test('loaded weekly summary with previous and current exercise loads renders on repeated visits',()=>{
 const day={day:'2026-11-21',goal:null};
 const catalog={routinePlans:[],routines:[]};
 const progress={weights:[],loads:[{day:'2026-11-19',routineId:'one',routineName:'Pecho',exerciseName:'Press',loadKg:25},{day:'2026-11-10',routineId:'one',routineName:'Pecho',exerciseName:'Press',loadKg:20}]};
 const summary={rows:[{day:day.day,balance:{mealsLogged:0,consumed:{calories:0,protein:0,carbs:0,fat:0}},wellness:null}]};
 for(let visit=0;visit<3;visit++){
  const html=progressView(progress,catalog,day,30,summary);
  assert.match(html,/1 mejoras/);assert.doesNotMatch(html,/Preparando tu resumen|Cargando tu seguimiento/);
 }
});
test('failed weekly summaries show retry instead of a permanent loading message',()=>{
 const html=progressView({loads:[],weights:[]},{routinePlans:[],routines:[]},{day:'2026-11-21',goal:null},30,{error:'Sin conexión'});
 assert.match(html,/retry-progress/);assert.doesNotMatch(html,/Preparando tu resumen/);
});
