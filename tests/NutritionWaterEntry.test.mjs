import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nutritionView} from '../wwwroot/views.js';

const day={day:'2026-11-21',consumed:{calories:0,protein:0,carbs:0,fat:0},meals:[],water:null,waterTargetMl:2000};
const catalog={foods:[],recipes:[]};
test('water has a dedicated entry and Plan is the last nutrition tab',()=>{
 const html=nutritionView(day,catalog,'');
 const nav=html.match(/<nav class="tabs nutrition-nav"[\s\S]*?<\/nav>/)[0];
 assert.doesNotMatch(nav,/#nutricion\/agua/);
 const destinations=[...nav.matchAll(/href="([^"]+)"/g)].map(match=>match[1]);
 assert.deepEqual(destinations,['#nutricion','#nutricion/alimentos','#nutricion/recetas','#nutricion/plan']);
 assert.match(html,/<a class="water-mini" href="#nutricion\/agua"/);
  assert.ok(html.includes('class="nutrition-overview"'));
  assert.ok(html.indexOf('class="water-mini"')>html.indexOf('class="tabs nutrition-nav"'));
});
test('water opens its own space with a back link and concise copy',()=>{
 const html=nutritionView(day,catalog,'agua',null,null,{rows:[]});
 assert.match(html,/class="water-back" href="#nutricion"/);
 assert.doesNotMatch(html,/nutrition-nav|De a un vaso|Vos elegís tu ritmo|Tocá lo que acabás/);
 assert.match(html,/class="water-liquid"/);
});
