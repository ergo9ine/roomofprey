// Platform-only synthetic controls. No app, VM, CPU, Canvas or FP execution.
import test from 'node:test';
import assert from 'node:assert/strict';
import { enhanceNormalDom } from '../tools/rop-audit/rop1-normal-dom.mjs';
import { NORMAL_POINTER_LIMITS, validateLogicalPointerInput, replayLogicalPointerPair } from '../tools/rop-audit/rop1-normal-pointer-tape.mjs';
import { execFileSync } from 'node:child_process';
const input = () => ({ x: 120, y: 200, pointerId: 0, hold_pulses: 1 });
function fixture() {
  class El { constructor(tag) { this.tagName = tag.toUpperCase(); this.children=[]; this._parent=null; this._listeners=[];
    this._attrs=new Map(); this.id=''; this.className=''; this.style={}; }
    addEventListener(type,fn){this._listeners.push({type,fn});} removeEventListener(){} }
  const document = { createElement: tag => new El(tag) }, window = {}, events=[], trace=[], captures=[], delivered=[];
  const dom = enhanceNormalDom({support:{El},dom:{document,window}});
  const target=dom.create('canvas','game'); target.width=240; target.height=400;
  target.getBoundingClientRect=()=>({left:10,top:20,width:480,height:800});
  for(const type of ['pointerdown','pointerup','click']) target.addEventListener(type,e=>{events.push(e);trace.push(type);});
  let pulse=0;const hooks={capture:l=>captures.push(l),async flush(){trace.push('flush');},
    async pulse(){pulse++;trace.push('pulse');},observe(){},delivered:r=>delivered.push(r)};
  return {document,dom,target,events,trace,captures,delivered,hooks,
    options:()=>({document,target,label:'actual-tap',input:input(),hooks}),counts:()=>pulse};
}
test('pointer import is inert and has no clock, game, VM or platform acquisition',()=>{
  const url=new URL('../tools/rop-audit/rop1-normal-pointer-tape.mjs',import.meta.url).href;
  const code=`import assert from 'node:assert/strict';Object.defineProperty(globalThis,'document',{get(){throw Error('DOM');},configurable:true});
  const keys=['document','Date','performance','setTimeout'];const before=keys.map(k=>Object.getOwnPropertyDescriptor(globalThis,k));
  const m=await import(${JSON.stringify(url)});assert.equal(typeof m.replayLogicalPointerPair,'function');
  assert.deepEqual(keys.map(k=>Object.getOwnPropertyDescriptor(globalThis,k)),before);process.stdout.write('INERT');`;
  assert.equal(execFileSync(process.execPath,['--input-type=module','-e',code],{encoding:'utf8',windowsHide:true}),'INERT');
});
test('pointer tuple and limits are cloned frozen exact data',()=>{
  const i=input(),v=validateLogicalPointerInput(i);i.x=0;assert.equal(v.x,120);assert.ok(Object.isFrozen(v));assert.ok(Object.isFrozen(NORMAL_POINTER_LIMITS));
});
for(const [name,mutate] of Object.entries({fraction:i=>i.x=0.1,overflow:i=>i.x=240,negative:i=>i.y=-1,
  largeY:i=>i.y=400,zeroHold:i=>i.hold_pulses=0,unboundedHold:i=>i.hold_pulses=121,
  pointerNegative:i=>i.pointerId=-1,pointerHuge:i=>i.pointerId=2**31,extra:i=>i.action='confirm',hidden:i=>Object.defineProperty(i,'hidden',{value:1}),
  symbol:i=>i[Symbol('extra')]=1})) test('pointer input rejects '+name,()=>{const i=input();mutate(i);assert.throws(()=>validateLogicalPointerInput(i));});
test('pointer accessors never run before input',async()=>{
  const f=fixture(),i=input();let reads=0;Object.defineProperty(i,'x',{enumerable:true,get(){reads++;return 0;}});
  await assert.rejects(replayLogicalPointerPair({...f.options(),input:i}));assert.equal(reads,0);assert.equal(f.events.length,0);
  const o=f.options();Object.defineProperty(o,'target',{enumerable:true,get(){reads++;return f.target;}});
  await assert.rejects(replayLogicalPointerPair(o));assert.equal(reads,0);
});
test('exact pointer sequence has no click, focus repair, clock mutation or automatic frame',async()=>{
  const f=fixture();const result=await replayLogicalPointerPair({...f.options(),input:{...input(),hold_pulses:3}});
  assert.deepEqual(f.events.map(e=>e.type),['pointerdown','pointerup']);assert.equal(f.counts(),3);
  assert.deepEqual(f.trace,['pointerdown','flush','pulse','pulse','pulse','pointerup','flush']);
  assert.equal(f.document.activeElement,f.document.body);assert.equal(f.delivered.length,2);
  for(const e of f.events){assert.equal(e.isTrusted,false);assert.equal(e.pointerType,'touch');assert.equal(e.button,0);assert.equal(e.clientX,251);assert.equal(e.clientY,421);}
  assert.equal(result.completed_pairs,1);assert.equal(result.physical_touch,'NOT_PROVEN');assert.ok(Object.isFrozen(result));
});
test('surface resize uses the live rect but retains declared integer logical point',async()=>{
  const f=fixture();f.hooks.flush=async()=>{f.target.getBoundingClientRect=()=>({left:-25,top:1,width:240,height:400});};
  await replayLogicalPointerPair(f.options());assert.equal(f.events[0].clientX,251);assert.equal(f.events[1].clientX,95.5);
  assert.deepEqual(f.delivered.map(e=>e.logical),[{x:120,y:200},{x:120,y:200}]);
});
test('current pointer capture retargeting comes only from the host DOM adapter',async()=>{
  const f=fixture(),other=f.dom.create('div','capture');let up=0;
  f.target.addEventListener('pointerdown',e=>other.setPointerCapture(e.pointerId));other.addEventListener('pointerup',()=>up++);
  await replayLogicalPointerPair(f.options());assert.equal(up,1);assert.equal(f.delivered[1].actual_target.id,'capture');
});
for(const [name,mutate] of Object.entries({hidden:f=>f.target.hidden=true,inert:f=>f.target.setAttribute('inert',''),
  parentHidden:f=>f.document.body.hidden=true,wrongSize:f=>f.target.width=480,zeroRect:f=>f.target.getBoundingClientRect=()=>({left:0,top:0,width:0,height:400}),
  nonfinite:f=>f.target.getBoundingClientRect=()=>({left:NaN,top:0,width:240,height:400}),disconnected:f=>f.target.remove()}))
  test('pointer rejects '+name+' before capture/input',async()=>{const f=fixture();mutate(f);await assert.rejects(replayLogicalPointerPair(f.options()));assert.equal(f.events.length,0);assert.equal(f.captures.length,0);});
test('disconnection after press is retained partial input, not synthetic release at a new owner',async()=>{
  const f=fixture();f.hooks.pulse=async()=>f.target.remove();await assert.rejects(replayLogicalPointerPair(f.options()));assert.deepEqual(f.events.map(e=>e.type),['pointerdown']);
});
test('failure and abort retain partial observations without cleanup input or retry',async()=>{
  const f=fixture();f.hooks.flush=async()=>{throw Error('fixture flush');};await assert.rejects(replayLogicalPointerPair(f.options()),/fixture flush/);assert.equal(f.events.length,1);assert.equal(f.counts(),0);
  const g=fixture(),c=new AbortController();g.hooks.pulse=async()=>c.abort('test stop');
  await assert.rejects(replayLogicalPointerPair({...g.options(),signal:c.signal}));assert.equal(g.events.length,1);
});
test('pointer replay cannot receive state/controller/frame replacements',async()=>{
  const f=fixture();await assert.rejects(replayLogicalPointerPair({...f.options(),controller:{}}));
  const hooks={...f.hooks,advance(){}};await assert.rejects(replayLogicalPointerPair({...f.options(),hooks}));assert.equal(f.events.length,0);
});
test('capturing listeners cannot alter coordinates or pointer identity after validation',async()=>{
  for(const [key,value] of Object.entries({clientX:731,clientY:1221,pointerId:7,type:'click',isTrusted:true,button:2})) {
    const f=fixture();f.document.addEventListener('pointerdown',e=>{e[key]=value;},{capture:true});
    await assert.rejects(replayLogicalPointerPair(f.options()),TypeError);
    assert.equal(f.events.length,0);assert.equal(f.delivered.length,0);assert.equal(f.counts(),0);
  }
});
test('removed capture fails before release instead of reporting a completed pair',async()=>{
  const f=fixture(),other=f.dom.create('div','retired-capture');let up=0;
  f.target.addEventListener('pointerdown',e=>other.setPointerCapture(e.pointerId));other.addEventListener('pointerup',()=>up++);
  f.hooks.flush=async()=>other.remove();
  await assert.rejects(replayLogicalPointerPair(f.options()),/Retired pointer capture/);
  assert.equal(up,0);assert.equal(f.events.length,1);assert.equal(f.delivered.length,1);
});
test('pointer literal bounds and hook accessors fail before input',async()=>{
  for(const label of ['', 'a'.repeat(129),'../escape','x\ny',false]) {
    const f=fixture();await assert.rejects(replayLogicalPointerPair({...f.options(),label}));assert.equal(f.events.length,0);
  }
  const f=fixture();let reads=0;Object.defineProperty(f.hooks,'capture',{enumerable:true,get(){reads++;return ()=>{};}});
  await assert.rejects(replayLogicalPointerPair(f.options()));assert.equal(reads,0);assert.equal(f.events.length,0);
});
