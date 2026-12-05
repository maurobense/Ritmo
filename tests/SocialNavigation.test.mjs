import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseRoute} from '../wwwroot/navigation.js';
import {socialChanges,createSocialLive} from '../wwwroot/social-live.js';
import {shell} from '../wwwroot/views.js';

test('all friends links remain on their section, including mobile hash variants',()=>{
  for(const hash of ['#amigos','#/amigos','#social','#mis-amigos'])assert.equal(parseRoute(hash).page,'amigos');
  assert.equal(parseRoute('#amigos/recetas').tab,'recetas');
  assert.equal(parseRoute('#entrenamiento/progreso').page,'progreso');
  assert.equal(parseRoute('#connect/revisar/00000000-0000-4000-8000-000000000001').reviewId,'00000000-0000-4000-8000-000000000001');
  const sidebar={},topbar={};shell({day:'2026-11-19',page:'inicio',access:{user:{id:'a',username:'QA'}}},sidebar,topbar);
  assert.match(topbar.innerHTML,/data-social-link/);assert.doesNotMatch(sidebar.innerHTML,/href="#amigos"/);
});
test('social notices distinguish new requests, accepted invitations and recipes without repeating old alerts',()=>{
  const before={friendships:[{id:'sent',username:'Amiga demo',status:'outgoing'}],shares:[]};
  const next={friendships:[{id:'sent',username:'Amiga demo',status:'accepted'},{id:'new',username:'Otra',status:'incoming'}],shares:[{id:'recipe',username:'Amiga demo'}]};
  assert.equal(socialChanges(undefined,next).notices.length,0);
  assert.equal(socialChanges(before,next).notices.length,3);
  assert.deepEqual(socialChanges(next,{...next,unseenRecipes:0}),{friendsChanged:false,sharesChanged:false,notices:[]});
});
test('social polling discards a response from a previous account and pauses with visibility',async()=>{
  let release,visible=true;const updates=[],timers=new Map();let serial=0;
  const live=createSocialLive({api:()=>new Promise(resolve=>{release=resolve;}),canPoll:()=>visible,
    onUpdate:data=>updates.push(data),onNotice:()=>{},timer:(fn,ms)=>{const id=++serial;timers.set(id,{fn,ms});return id;},cancel:id=>timers.delete(id)});
  live.setUser('a');live.setUser('b');release({friendships:[],shares:[],who:'a'});
  await new Promise(setImmediate);assert.equal(updates.length,0);
  const scheduled=[...timers.values()][0];assert.equal(scheduled.ms,0);scheduled.fn();release({friendships:[],shares:[],who:'b'});
  await new Promise(setImmediate);assert.equal(updates[0].who,'b');
  visible=false;live.pause();assert.equal(timers.size,0);live.stop();
});
