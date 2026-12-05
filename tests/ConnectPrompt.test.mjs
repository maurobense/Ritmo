import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readExport} from '../wwwroot/connect-import.js';

test('the food example in the copied prompt imports with numeric quantities and preserves its estimate',()=>{
  const source=readFileSync(new URL('../src/Ritmo.Application/Connect/ConnectFormat.cs',import.meta.url),'utf8');
  const start=source.indexOf('        Comida — {today:dd/MM/yyyy}');
  assert.ok(start>0,'The prompt must include a complete manual meal example');
  const end=source.indexOf('\n        Para cada ejercicio',start);
  assert.ok(end>start);
  const example=source.slice(start,end).replaceAll('{today:dd/MM/yyyy}','18/11/2026').replace(/^        /gm,'');
  const record=readExport('Registros para Ritmo\n\n'+example).file.records[0];
  assert.equal(record.kind,'meal');assert.equal(record.day,'2026-11-18');
  assert.equal(record.data.quantity,1);assert.equal(record.data.referenceAmount,1);
  assert.equal(record.data.unit,'porción');assert.equal(record.estimated,true);
  assert.match(record.estimateNote,/250 ml/);
  assert.equal(record.data.nutrition.calories*record.data.quantity/record.data.referenceAmount,215);
});

test('reference quantities accept bare numbers and reject prose or embedded units',()=>{
  const meal=reference=>['Registros para Ritmo','Comida — 18/11/2026','Momento: Cena','Cantidad: 1',
    'Origen: Manual','Alimento: Media tortilla','Cantidad de referencia: '+reference,'Unidad: porción',
    'Calorías: 384','Proteína (g): 33','Carbohidratos (g): 31','Grasas (g): 11'].join('\n');
  for(const invalid of ['1 taza','1 unidad','Media preparación','1 tostada + 1 huevo + 250 ml de bebida'])
    assert.throws(()=>readExport(meal(invalid)));
  const correct=readExport(meal('1')).file.records[0].data;
  assert.equal(correct.nutrition.calories*correct.quantity/correct.referenceAmount,384);
});
