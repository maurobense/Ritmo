import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createSoundFeedback} from '../wwwroot/sounds.js';

function harness(overrides={}) {
 let created=0,time=0,shown=true;
 const saved=new Map(),voices=[];
 const param=()=>({setValueAtTime(){},setTargetAtTime(){},exponentialRampToValueAtTime(){}});
 const context={state:'suspended',currentTime:0,destination:{},
  async resume(){this.state='running';},
  createGain(){return {gain:param(),connect(){},disconnect(){}};},
  createOscillator(){const voice={frequency:param(),connect(){},disconnect(){},start(){voice.started=true;},stop(){voice.stops=(voice.stops??0)+1;}};voices.push(voice);return voice;}};
 const storage={getItem:key=>saved.get(key)??null,setItem:(key,value)=>saved.set(key,value)};
 const options={storage:()=>storage,makeContext:()=>{created++;return context;},now:()=>time,visible:()=>shown,...overrides};
 return {sounds:createSoundFeedback(options),options,context,voices,get created(){return created;},advance:ms=>{time+=ms;},hide:()=>{shown=false;}};
}

test('a cue unlocks audio at the action but plays only once after confirmation',async()=>{
 const h=harness(),success=h.sounds.cue('water');
 assert.equal(h.created,1);assert.equal(h.voices.length,0);
 assert.equal(await success(),true);assert.ok(h.voices.length>0);const count=h.voices.length;
 assert.equal(await success(),false);assert.equal(h.voices.length,count);
 assert.equal(await h.sounds.cue('food')(),true);assert.equal(h.created,1);
});
test('mute and volume persist without creating audio or playing on page load',async()=>{
 const h=harness();h.sounds.setVolume(.25);h.sounds.setEnabled(false);
 const reopened=createSoundFeedback(h.options);
 assert.deepEqual(reopened.settings,{enabled:false,volume:.25});
 assert.equal(await reopened.cue('water')(),false);assert.equal(h.created,0);
});
test('muting or leaving the page cancels pending cues, even after enabling again',async()=>{
 const h=harness(),pending=h.sounds.cue('food');
 h.sounds.setEnabled(false);h.sounds.setEnabled(true);
 assert.equal(await pending(),false);assert.equal(h.voices.length,0);
 const second=h.sounds.cue('water');h.sounds.cancel();assert.equal(await second(),false);
 const third=h.sounds.cue('water');h.hide();assert.equal(await third(),false);
});
test('late confirmations, zero volume and unsupported browsers stay silent',async()=>{
 const h=harness(),old=h.sounds.cue('food');h.advance(15001);assert.equal(await old(),false);
 h.sounds.setVolume(0);assert.equal(await h.sounds.cue('water')(),false);
 assert.equal(await harness({makeContext:()=>null}).sounds.cue('water')(),false);
 assert.equal(await harness({makeContext:()=>{throw new Error('blocked');}}).sounds.cue('food')(),false);
});
test('audio or preference failures never reject a save confirmation',async()=>{
 const h=harness({storage:()=>{throw new Error('storage disabled');}});
 h.sounds.setEnabled(true);h.sounds.setVolume(.5);
 h.context.resume=async()=>{throw new Error('autoplay blocked');};
 assert.equal(await h.sounds.cue('food')(),false);
});

test('a rest cue stays armed for the countdown but respects mute and visibility',async()=>{
 const h=harness(),rest=h.sounds.cue('rest',{maxAgeMs:60000});h.advance(60000);
 assert.equal(await rest(),true);assert.equal(h.voices.length,3);
 const hidden=h.sounds.cue('rest',{maxAgeMs:60000});h.hide();assert.equal(await hidden(),false);
});
