import {test} from 'node:test';
import assert from 'node:assert/strict';
import {searchFoods,normalizeSearch,editDistance} from '../wwwroot/food-search.js';

const foods=['Manteca','Proteína vegetal','Tomate','Leche entera','Té verde','Té','Pollo cocido','Arroz blanco','Café con leche','Tomate cherry'].map((name,id)=>({id,name}));
const names=query=>searchFoods(foods,query).map(row=>row.item.name);
test('short tea query returns tea first with or without accents, not irrelevant inner substrings',()=>{
  assert.deepEqual(names('te'),names('TÉ'));assert.equal(names('te')[0],'Té');assert.equal(names('te')[1],'Té verde');
  assert.ok(!names('te').includes('Manteca'));
});
test('food search ignores accents, case, extra spaces and punctuation',()=>{
  assert.equal(normalizeSearch('  CAFÉ   con  LECHE! '),'cafe con leche');assert.equal(names('CAFE leche')[0],'Café con leche');
});
test('typos, omitted letters and transpositions produce explicit suggestions',()=>{
  for(const [query,expected]of [['polllo','Pollo cocido'],['tomte','Tomate'],['arorz','Arroz blanco']]){
    const results=searchFoods(foods,query);assert.equal(results[0].item.name,expected);assert.equal(results[0].approximate,true);
  }
  assert.equal(editDistance('arorz','arroz'),1);
});
test('multiple search terms all match and exact results precede approximate ones',()=>{
  assert.equal(names('chery tomate')[0],'Tomate cherry');assert.deepEqual(names('pollo leche'),[]);
  assert.equal(searchFoods([{name:'Polllo'},{name:'Pollo'}],'pollo')[0].item.name,'Pollo');
  assert.deepEqual(names(''),foods.map(row=>row.name));assert.deepEqual(names('zzzzqq'),[]);
});
