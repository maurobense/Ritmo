import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scatterModel,renderScatter,chartAxis} from '../wwwroot/report-scatter.js';

const finding={first:'Pasos',second:'Calorías',firstUnit:'pasos',secondUnit:'kcal',lagDays:0,evidence:[
  {day:'2026-11-12',first:1000,second:1800},{day:'2026-11-13',first:4000,second:1900},{day:'2026-11-14',first:8000,second:2100},{day:'2026-11-15',first:8000,second:2100}]};
test('scatter colors have an explicit meaning and exact overlapping records remain available',()=>{
  const model=scatterModel(finding,{cutoff:4000});assert.equal(model.points.length,4);assert.equal(model.groups.length,3);
  assert.equal(model.groups.at(-1).indexes.length,2);assert.notEqual(model.points[0].color,model.points.at(-1).color);
  const html=renderScatter(finding,{cutoff:4000});assert.match(html,/Color según pasos/);assert.match(html,/Hasta 4.000 pasos/);assert.match(html,/Más de 4.000 pasos/);
  assert.match(html,/data-chart-prev/);assert.match(html,/data-chart-next/);assert.match(html,/15 nov/);assert.match(html,/8.000/);assert.match(html,/2.100/);assert.match(html,/reúnen varios registros/);
});
test('pattern colors vary with the first measure and axes retain readable actual values',()=>{
  const model=scatterModel(finding);assert.equal(new Set(model.points.map(p=>p.color)).size,3);
  assert.ok(model.x.ticks.includes(8000));assert.ok(model.y.ticks.some(v=>v>=2100));
  const flat=chartAxis([5,5,5]);assert.ok(flat.min<5&&flat.max>5);
  assert.equal(renderScatter({...finding,evidence:[]}), '');
});
test('scatter labels are escaped and lagged records show both real dates',()=>{
  const html=renderScatter({...finding,first:'Pasos <img>',lagDays:1,evidence:[{day:'2026-11-12',otherDay:'2026-11-13',first:3000,second:1800}]});
  assert.match(html,/Pasos &lt;img&gt;/);assert.doesNotMatch(html,/Pasos <img>/);assert.match(html,/12 nov/);assert.match(html,/13 nov/);
});
test('wellness axes keep the actual one-to-seven scale',()=>{
  const model=scatterModel({...finding,firstUnit:'/7',secondUnit:'/7',evidence:[{day:'2026-11-12',first:1,second:7},{day:'2026-11-13',first:7,second:1}]});
  assert.equal(model.x.min,1);assert.equal(model.x.max,7);assert.equal(model.y.min,1);assert.equal(model.y.max,7);
});
