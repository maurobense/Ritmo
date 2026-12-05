import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyPending,canKeep,originalRecord,operationDay,operationLabel} from '../wwwroot/offline-model.js';
const day={day:'2026-11-21',workouts:[],meals:[],goal:null,steps:{totalSteps:10000},water:null,waterGoal:null};
const catalog={cardioActivities:{walking:{name:'Caminata',stepsPerMinute:100,met:{moderate:3.5}}}};
test('water absolute totals replay without double counting or changing calories',()=>{
 const op={path:'water/'+day.day,method:'PUT',day:day.day,payload:{totalMl:750,targetMl:2250}};
 const result=applyPending(day,[op,op],catalog);
 assert.equal(result.water.totalMl,750);assert.equal(result.consumed.calories,0);assert.equal(day.water,null);
 assert.equal(canKeep(op.path,'PUT'),true);assert.equal(operationDay(op.path,op.payload,'other'),day.day);assert.equal(operationLabel(op.path),'Agua');
 assert.equal(originalRecord(op.path,day,null),null);
});
test('offline training and steps adjust water with cardio steps deducted',()=>{
 const goal={path:'water-goals/'+day.day,method:'PUT',day:day.day,payload:{baseMl:2000,trainingHourMl:500,thousandStepsMl:25}};
 const cardio={path:'cardio',method:'POST',day:day.day,id:'cardio1',payload:{activity:'walking',minutes:60,weightKg:80,effort:'moderate'}};
 const result=applyPending(day,[goal,cardio],catalog);
 assert.deepEqual(result.waterTarget,{baseMl:2000,trainingMl:500,stepsMl:100,totalMl:2600});
 const changed=applyPending(result,[{...cardio,path:'cardio/cardio1',method:'DELETE'}],catalog);
 assert.equal(changed.waterTargetMl,2250);assert.equal(changed.water,null);
});
test('water goal dates isolate past days and disabled adjustments stay zero',()=>{
 const op={path:'water-goals/'+day.day,method:'PUT',day:day.day,payload:{baseMl:2200,trainingHourMl:0,thousandStepsMl:0}};
 assert.equal(applyPending(day,[op],catalog).waterTargetMl,2200);
 assert.equal(applyPending({...day,day:'2026-11-20'},[op],catalog).waterTargetMl,2250);
 assert.equal(canKeep(op.path,'PUT'),true);assert.equal(originalRecord(op.path,{...day,waterGoal:{day:'2026-11-20'}},null),null);
});
