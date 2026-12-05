import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ensureCurrentPushDevice} from '../wwwroot/push-client.js';

function fixture(){
  const calls=[],bindings=[];
  const data={csrfToken:'csrf',settings:{pushEnabled:true},push:{configured:true},devices:[{deviceId:'old',enabled:true}]};
  const options={deviceId:()=> 'new',permission:()=> 'granted',consent:()=> 'account',bind:async account=>bindings.push(account),
    subscription:async()=>({toJSON:()=>({endpoint:'https://web.push.apple.com/example',keys:{auth:'test',p256dh:'test'}})})};
  const api=async(path,method,payload,headers)=>{calls.push({path,method,payload,headers});return {deviceId:payload.deviceId,enabled:true};};
  return {data,options,api,calls,bindings};
}
test('a previously authorized subscription recovers a changed local device ID instead of rejecting the rest alert',async()=>{
  const f=fixture();const result=await ensureCurrentPushDevice('account',f.api,f.data,f.options);
  assert.equal(result.deviceId,'new');assert.equal(f.calls.length,1);assert.equal(f.calls[0].path,'notifications/subscriptions');
  assert.equal(f.calls[0].payload.deviceId,'new');assert.equal(f.calls[0].headers['X-Ritmo-CSRF'],'csrf');assert.deepEqual(f.bindings,['account']);
});
test('device recovery never opts in another account, ignores a global opt out, or reactivates a removed device',async()=>{
  const f=fixture();await assert.rejects(ensureCurrentPushDevice('someone-else',f.api,f.data,f.options),/Activá/);
  f.data.settings.pushEnabled=false;await assert.rejects(ensureCurrentPushDevice('account',f.api,f.data,f.options),/desactivados/);
  f.data.settings.pushEnabled=true;f.data.devices.push({deviceId:'new',enabled:false});await assert.rejects(ensureCurrentPushDevice('account',f.api,f.data,f.options),/desvinculado/);
  assert.equal(f.calls.length,0);
});
test('missing native subscription or a changed VAPID key requires explicit renewal',async()=>{
  const f=fixture();await assert.rejects(ensureCurrentPushDevice('account',f.api,f.data,{...f.options,subscription:async()=>null}),/activar/);
  f.data.push.publicKey='AQ';
  await assert.rejects(ensureCurrentPushDevice('account',f.api,f.data,{...f.options,subscription:async()=>({options:{applicationServerKey:new Uint8Array([0]).buffer}})}),/renovarse/);
  assert.equal(f.calls.length,0);
});
