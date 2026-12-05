import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pushCapabilities,createNotificationLive} from '../wwwroot/push-client.js';
import {parseRoute} from '../wwwroot/navigation.js';

test('notification and automatic-report routes work independently of manual progress charts',()=>{
  assert.equal(parseRoute('#progreso/reportes').tab,'reportes');
  assert.equal(parseRoute('#cuenta/notificaciones').page,'cuenta');
  assert.equal(parseRoute('#notificaciones').page,'notificaciones');
});
test('push support is detected by capabilities and iOS install guidance does not request permission',()=>{
  let asked=false;const scope={isSecureContext:true,navigator:{serviceWorker:{},userAgent:'iPhone'},PushManager:{},Notification:{permission:'default',requestPermission(){asked=true;}},ServiceWorkerRegistration:{prototype:{showNotification(){}}},matchMedia(){return{matches:false};}};
  assert.deepEqual(pushCapabilities(scope),{supported:true,standalone:false,installOnIos:true,permission:'default'});
  assert.equal(asked,false);scope.navigator.standalone=true;assert.equal(pushCapabilities(scope).installOnIos,false);
  scope.PushManager=null;assert.equal(pushCapabilities(scope).supported,false);
  assert.equal(pushCapabilities({navigator:{}}).supported,false);
});
test('notification polling cannot publish a response belonging to a previous account',async()=>{
  let resolve;const updates=[],timers=new Map();let serial=0;
  const live=createNotificationLive({api:()=>new Promise(r=>resolve=r),onUpdate:data=>updates.push(data),canPoll:()=>true,
    timer:(fn,delay)=>{const id=++serial;timers.set(id,{fn,delay});return id;},cancel:id=>timers.delete(id)});
  live.setUser('first');live.setUser(null);resolve({unread:10});await new Promise(r=>setTimeout(r,0));
  assert.deepEqual(updates,[{unread:0}]);assert.equal(timers.size,0);live.stop();
});
test('service worker account-binds pushes and only allows application deep links',async()=>{
  const source=await readFile(new URL('../wwwroot/notification-sw.js',import.meta.url),'utf8');
  const handlers={};const notices=[];const activeAccount='account-a';
  const db={createObjectStore(){},transaction(){const tx={objectStore(){return{get(){const request={};queueMicrotask(()=>{request.result=activeAccount;request.onsuccess();tx.oncomplete?.();});return request;}}}};return tx;},close(){}};
  const indexedDB={open(){const request={};queueMicrotask(()=>{request.result=db;request.onsuccess();});return request;}};
  const self={location:{origin:'https://ritmo.example'},registration:{showNotification:async(title,data)=>notices.push({title,...data})},navigator:{},clients:{matchAll:async()=>[]},addEventListener:(name,fn)=>handlers[name]=fn};
  new Function('self','indexedDB',source)(self,indexedDB);
  let capability;handlers.message({data:{type:'ritmo-push-capability'},ports:[{postMessage:data=>capability=data}]});assert.equal(capability.supported,true);
  async function push(data){let task;handlers.push({data:{json:()=>data},waitUntil:p=>task=p});await task;}
  await push({id:'one',account:'account-b',title:'Privado',body:'No debe aparecer'});assert.equal(notices.length,0);
  await push({id:'two',account:activeAccount,title:'Ritmo',body:'Una novedad',url:'https://evil.example'});
  assert.equal(notices.length,1);assert.equal(notices[0].data.url,'https://ritmo.example/#notificaciones');assert.equal(notices[0].renotify,false);
  await push({id:'two',account:activeAccount,title:'Ritmo',body:'Una novedad',url:'#progreso/reportes/123'});
  assert.equal(notices[1].tag,notices[0].tag);assert.equal(notices[1].data.url,'https://ritmo.example/#progreso/reportes/123');
  let sent,focused=false,navigated=false;
  self.clients.matchAll=async()=>[{url:'https://ritmo.example/#entrenamiento',postMessage:message=>sent=message,focus:async()=>{focused=true;},navigate:async()=>{navigated=true;}}];
  let click;handlers.notificationclick({notification:{data:{id:'12345678-1234-1234-1234-123456789012',account:activeAccount,url:'https://ritmo.example/#progreso/reportes/123'},close(){}},waitUntil:promise=>click=promise});await click;
  assert.equal(focused,true);assert.equal(navigated,false,'Focusing a push must not force a reload of an active workout');assert.equal(sent.type,'ritmo-notification-open');
});

test('rest pushes reject cancelled, superseded and stale timers on the receiving device',async()=>{
  const source=await readFile(new URL('../wwwroot/notification-sw.js',import.meta.url),'utf8');
  const handlers={},notices=[],values=new Map([['account','a'],['rest:a:w',{revision:10,endsAt:Date.now()-1000}]]);
  const db={createObjectStore(){},transaction(){const tx={objectStore(){return {get(key){const request={};queueMicrotask(()=>{request.result=values.get(key);request.onsuccess();tx.oncomplete?.();});return request;}}}};return tx;},close(){}};
  const indexedDB={open(){const request={};queueMicrotask(()=>{request.result=db;request.onsuccess();});return request;}};
  const self={location:{origin:'https://ritmo.example'},registration:{showNotification:async(title,data)=>notices.push({title,...data})},navigator:{},clients:{matchAll:async()=>[]},addEventListener:(name,fn)=>handlers[name]=fn};
  new Function('self','indexedDB',source)(self,indexedDB);
  async function push(revision,expiresAt=Date.now()+60000){let pending;handlers.push({data:{json:()=>({id:'rest-1',account:'a',title:'Descanso terminado',url:'#entrenamiento',rest:{workoutId:'w',revision,expiresAt}})},waitUntil:p=>pending=p});await pending;}
  await push(9);await push(10,Date.now()-1);assert.equal(notices.length,0);
  await push(10);assert.equal(notices.length,1);
  values.set('rest:a:w',{revision:11,endsAt:null});await push(10);await push(11);assert.equal(notices.length,1);
});
