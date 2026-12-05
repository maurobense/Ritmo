import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRestAlert} from '../wwwroot/rest-alert.js';
import {ensureCurrentPushDevice} from '../wwwroot/push-client.js';

function fixture(){
  let time=100000,connected=true;const writes=[],markers=[],states=[];
  const alert=createRestAlert({account:'a',workoutId:'w',now:()=>time,online:()=>connected,deviceId:()=> 'd',canPush:()=>true,
    ensureDevice:async()=>{},marker:async(...args)=>markers.push(args),changed:value=>states.push(value),api:async(path,method,payload)=>{
      if(!method)return {csrfToken:'csrf'};writes.push({path,payload});return {scheduled:payload.endsAt!==null};
    }});
  return {alert,writes,markers,states,set connected(value){connected=value;},set time(value){time=value;}};
}

test('desktop schedules and cancels a native rest offline without contacting Web Push',async()=>{
  const previous=globalThis.ritmoDesktop,calls=[],states=[];
  globalThis.ritmoDesktop={scheduleRest:async value=>{calls.push(value);return {scheduled:Boolean(value.endsAt)};}};
  try{
    const alert=createRestAlert({account:'a',workoutId:'w',now:()=>100000,online:()=>false,marker:async()=>{},changed:value=>states.push(value),
      api:async()=>{throw new Error('Desktop must not call the remote push API');},canPush:()=>false});
    await alert.update(160000,true);assert.equal(states.at(-1).status,'scheduled');
    await alert.update(null,false);assert.equal(states.at(-1).status,'local');
    assert.equal(calls.length,2);assert.equal(calls[0].account,'a');assert.equal(calls[1].endsAt,null);
    assert(calls[1].revision>calls[0].revision);
  }finally{if(previous===undefined)delete globalThis.ritmoDesktop;else globalThis.ritmoDesktop=previous;}
});
test('rest alerts persist local cancellation offline without queuing a stale push',async()=>{
  const f=fixture();f.connected=false;await f.alert.update(160000,true);
  assert.equal(f.writes.length,0);assert.equal(f.markers[0][2].endsAt,160000);assert.equal(f.states.at(-1).status,'offline');
  f.connected=true;f.time=170000;await f.alert.update(160000,true);
  assert.equal(f.writes[0].payload.endsAt,null,'Expired rests must cancel, not be replayed after reconnecting');
});
test('extending and cancelling rest keeps monotonic revisions and a single newest request',async()=>{
  const f=fixture();await Promise.all([f.alert.update(160000,true),f.alert.update(175000,true)]);
  assert.equal(f.writes.length,1);assert.equal(f.writes[0].payload.endsAt,new Date(175000).toISOString());
  await f.alert.update(null,false);
  assert.equal(f.writes.at(-1).payload.endsAt,null);
  assert.ok(f.writes[1].payload.revision>f.writes[0].payload.revision);
  assert.equal(f.markers.at(-1)[2].endsAt,null);
});
test('a superseded CSRF request cannot schedule its old timer',async()=>{
  const writes=[];let release,gets=0;
  const alert=createRestAlert({account:'a',workoutId:'w',now:()=>100000,online:()=>true,deviceId:()=> 'd',canPush:()=>true,marker:async()=>{},ensureDevice:async()=>{},
    api:async(path,method,payload)=>{if(method){writes.push(payload);return {scheduled:false};}if(!gets++){await new Promise(resolve=>release=resolve);}return {csrfToken:'x'};}});
  const first=alert.update(160000,true);await new Promise(resolve=>setTimeout(resolve,0));const cancel=alert.update(null,false);release();await Promise.all([first,cancel]);
  assert.equal(writes.length,1);assert.equal(writes[0].endsAt,null);
});

test('rest scheduling recovers the current device before queuing and displays the actual error on failure',async()=>{
  const calls=[],states=[];const data={csrfToken:'csrf',settings:{pushEnabled:true},push:{configured:true},devices:[{deviceId:'old',enabled:true}]};
  const api=async(path,method,payload)=>{calls.push({path,method,payload});if(!method)return data;if(path.endsWith('subscriptions'))return {deviceId:'new',enabled:true};return {scheduled:true};};
  const alert=createRestAlert({account:'a',workoutId:'w',api,now:()=>100000,online:()=>true,deviceId:()=> 'new',canPush:()=>true,marker:async()=>{},changed:s=>states.push(s),
    ensureDevice:(account,request,overview)=>ensureCurrentPushDevice(account,request,overview,{deviceId:()=> 'new',consent:()=> 'a',permission:()=> 'granted',bind:async()=>{},subscription:async()=>({toJSON:()=>({endpoint:'example',keys:{}})})})});
  await alert.update(160000,true);
  assert.deepEqual(calls.map(c=>c.path),['notifications','notifications/subscriptions','notifications/rest']);
  assert.equal(states.at(-1).status,'scheduled');assert.equal(calls.at(-1).payload.deviceId,'new');
  const failed=createRestAlert({account:'a',workoutId:'w',api,now:()=>100000,online:()=>true,canPush:()=>true,marker:async()=>{},changed:s=>states.push(s),ensureDevice:async()=>{throw new Error('Este dispositivo está desvinculado.');}});
  await failed.update(160000,true);assert.equal(states.at(-1).status,'failed');assert.match(states.at(-1).message,/desvinculado/);
});
