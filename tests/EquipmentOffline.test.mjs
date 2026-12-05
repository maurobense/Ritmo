import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyPending} from '../wwwroot/offline-model.js';

test('offline cardio uses the equipment energy instead of adding a second estimate',()=>{
  const day={day:'2026-11-20',workouts:[],meals:[],goal:null,consumed:{calories:0,protein:0,carbs:0,fat:0}};
  const input={day:day.day,activity:'running',minutes:20,weightKg:105.3,effort:'hard',reportedCalories:235,averageMet:8,distanceKm:2.6};
  const operation={id:'write1',path:'cardio',method:'POST',day:day.day,payload:input};
  const catalog={cardioActivities:{running:{name:'Carrera',met:{hard:9.8},stepsPerMinute:160}}};
  const result=applyPending(day,[operation],catalog);
  assert.equal(result.workouts[0].calories,235);assert.equal(result.workouts[0].reportedCalories,235);
  assert.equal(day.workouts.length,0);
  input.reportedCalories=0;assert.equal(applyPending(day,[operation],catalog).workouts[0].calories,0);
  delete input.reportedCalories;assert.equal(applyPending(day,[operation],catalog).workouts[0].calories,258);
});
