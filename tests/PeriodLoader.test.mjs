import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadPeriod} from '../wwwroot/period-loader.js';
import {requestJson} from '../wwwroot/request-json.js';
test('period request settles on failure, can be retried and accepts empty history',async()=>{
 const request={};await loadPeriod(request,()=>Promise.reject(new Error('Sin conexión')));
 assert.equal(request.pending,false);assert.equal(request.error,'Sin conexión');
 await loadPeriod(request,async()=>[]);assert.equal(request.error,undefined);assert.deepEqual(request.rows,[]);
});
test('period never stays loading and a late response cannot overwrite the retry',async()=>{
 const request={};let finish;
 await loadPeriod(request,()=>new Promise(resolve=>{finish=resolve;}),10);
 assert.equal(request.pending,false);assert.ok(request.error);
 await loadPeriod(request,async()=>[{day:'new'}]);finish([{day:'old'}]);await Promise.resolve();assert.equal(request.rows[0].day,'new');
});
test('network deadline includes a stalled JSON body, not only response headers',async()=>{
 const original=globalThis.fetch;let aborted=false;
 globalThis.fetch=async(url,options)=>{options.signal.addEventListener('abort',()=>{aborted=true;});return {status:200,ok:true,json:()=>new Promise(()=>{})};};
 try{await assert.rejects(requestJson('/slow',{},10),/tardó/);assert.equal(aborted,true);}finally{globalThis.fetch=original;}
});
