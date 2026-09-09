// Actual cold host strip provider -> actual mounted view, without RAF/game replay.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { loadMiniExitModules } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { createRasterMiniEnvironment } from '../tools/rop-audit/rop1-ui-cpu-audit.mjs';
import { paintTimerReadout } from '../src/render/native-hud.js';

const root=resolve(import.meta.dirname,'..'),modules=await loadMiniExitModules(root);
const app=readFileSync(resolve(root,'src/app.js'),'utf8');
const remaining=599280;

async function fixture(t,{id=0,cold=true,minutes=10,remainingMs=remaining,standalone=false}={}) {
  const m=modules,env=createRasterMiniEnvironment(root),container=new env.support.El('div');
  const actualLoader=new m.renderer.Renderer(env.raster.createCanvas(240,400));
  const record=m.assets.singleImage(m.manifest,'i/_IMG_TN');
  const strip=await actualLoader.loadImage(record.src,record.format);
  const pending=new Map(),receipts=[];let next=1,loads=0,resolveStrip,rejectStrip;
  const deferred=new Promise((resolve,reject)=>{resolveStrip=resolve;rejectStrip=reject;});
  const c=vm.createContext({bitmapFont:m.bitmapFont,sprites:m.sprites,gameFrame:1,timerRun:{minutes},
    mgTimerStripDecoded:cold?null:strip,mgTimerStripTask:null,manifest:m.manifest,singleImage:m.assets.singleImage,
    renderer:{loadImage(url,format){loads++;assert.equal(url,record.src);assert.equal(format,record.format);return deferred;}},
    childItems:name=>m.assets.groupChildren(m.manifest,name).map(i=>({url:i.src,format:i.format}))});
  vm.runInContext(extractHostFunctions(app,['minigameAssets','minigameTimerStrip']).source,c);
  const session=new m.mini.MiniGameSession({id});let ticks=0,acks=0,frames=0;
  const tick=session.tick.bind(session),ack=session.didRender.bind(session);
  session.tick=(...args)=>{ticks++;return tick(...args);};
  session.didRender=(...args)=>{acks++;return ack(...args);};
  const before=session.snapshot();
  const handle=m.miniView.mountMiniGame(container,{session,assets:standalone?{timerStrip:strip}:c.minigameAssets(),nativeKeyRender:id===0,
    now:()=>566125,onFrame:()=>{frames++;},timerRemainingMs:()=>remainingMs,onTimerPaint:r=>receipts.push(r),
    scheduler:{requestFrame:fn=>{const n=next++;pending.set(n,fn);return n;},cancelFrame:n=>pending.delete(n)}});
  t.after(()=>{handle.destroy();assert.equal(pending.size,0);env.restore();});
  return {env,handle,session,before,receipts,strip,c,pending,loads:()=>loads,
    counts:()=>({ticks,acks,frames}),resolveStrip:(value=strip)=>resolveStrip(value),
    rejectStrip:()=>rejectStrip(new Error('controlled native strip decode failure'))};
}

test('decoded timer art is painted on the synchronous first mount, without a dynamic-import gap',async t=>{
  const f=await fixture(t,{id:1,cold:false,standalone:true});
  assert.ok(f.receipts.length>0,'ready native strip must paint before any import continuation or frame');
  assert.equal(f.receipts[0].strip,f.strip);
  assert.equal(f.receipts[0].remainingMs,remaining);
  assert.deepEqual(f.counts(),{ticks:0,acks:0,frames:0});
});

// LoadFrame_Process calls MiniGame_LoadRes at 0x4d7ec. ID0 loads at
// 0x562f8/0x5633c precede MiniGame_Initialize (call 0x56270), then
// LoadFrame_Finalize installs MiniGame_SetElementFunc at 0x4d69c.
test('cold ID0 first complete art paint includes exact native digits with no additional sync or frame',async t=>{
  const f=await fixture(t);
  await f.env.raster.settle();
  assert.equal(f.loads(),1,'real host strip provider starts exactly one decode');
  const pendingBefore=f.pending.size;
  assert.equal(pendingBefore,0,'loading must not queue a minigame frame');
  assert.equal(f.handle.controller.ready,false,'timer strip decode still owns loading');
  f.resolveStrip();
  await f.env.raster.settle();
  const actual=f.handle.currentCanvas();assert.ok(actual);
  const expected=f.env.raster.createCanvas(240,400),expectedCtx=expected.getContext('2d');
  expectedCtx.fillStyle='#000';expectedCtx.fillRect(0,0,240,400);
  paintTimerReadout(expectedCtx,f.strip,remaining);
  assert.equal(Buffer.compare(Buffer.from(actual.getContext('2d').getImageData(178,6,62,11).data),
    Buffer.from(expectedCtx.getImageData(178,6,62,11).data)),0,'first complete 09:59.28 strip must match every pixel');
  assert.ok(f.receipts.some(r=>r.strip===f.strip&&r.remainingMs===remaining));
  assert.deepEqual(f.session.snapshot(),f.before);
  assert.deepEqual(f.counts(),{ticks:0,acks:0,frames:0});
  assert.equal(f.handle.controller.ready,true,'complete art publication releases loading');
  assert.equal(f.pending.size,1,'readiness queues exactly one frame without executing it');
});

test('all other cold mini families join the same strip decode before their existing art-ready paint',async t=>{
  for(let id=1;id<=6;id++) await t.test(`ID${id}`,async t=>{
    const f=await fixture(t,{id});
    await f.env.raster.settle();
    assert.equal(f.loads(),1);
    assert.equal(f.receipts.length,0,'decode-pending placeholder is not a native timer paint');
    const pending=f.pending.size;
    f.resolveStrip();await f.env.raster.settle();
    assert.ok(f.receipts.length>0,'the existing complete-art paint includes the strip');
    assert.ok(f.receipts.every(r=>r.strip===f.strip&&r.remainingMs===remaining));
    assert.deepEqual(f.session.snapshot(),f.before);
    assert.deepEqual(f.counts(),{ticks:0,acks:0,frames:0});
    assert.equal(f.pending.size,pending);
  });
});

test('warm armed-zero strip cannot acknowledge expiry from any family placeholder',async t=>{
  for(let id=0;id<=6;id++) await t.test(`ID${id}`,async t=>{
    const f=await fixture(t,{id,cold:false,remainingMs:0});
    assert.equal(f.loads(),0,'cached strip needs no new decode');
    assert.equal(f.c.mgTimerStripTask,null,'warm readiness also handles a null task');
    assert.equal(f.receipts.length,0,'no receipt before native-equivalent family LoadRes');
    await f.env.raster.settle();
    assert.ok(f.receipts.length>0);
    assert.ok(f.receipts.every(r=>r.remainingMs===0&&r.strip===f.strip));
    assert.deepEqual(f.counts(),{ticks:0,acks:0,frames:0});
  });
});

test('unarmed timer performs no strip load or receipt',async t=>{
  const f=await fixture(t,{minutes:0,remainingMs:null});
  await f.env.raster.settle();
  assert.equal(f.loads(),0);
  assert.equal(f.receipts.length,0);
  assert.deepEqual(f.counts(),{ticks:0,acks:0,frames:0});
});

test('failed or malformed timer decoding does not forge a real strip receipt',async t=>{
  for(const failure of ['reject','null','wrong-dimensions']) await t.test(failure,async t=>{
    const f=await fixture(t,{remainingMs:0});
    await f.env.raster.settle();
    if(failure==='reject') f.rejectStrip();
    else f.resolveStrip(failure==='null'?null:{width:106,height:11});
    await f.env.raster.settle();
    assert.equal(f.loads(),1);
    assert.equal(f.c.mgTimerStripDecoded,null);
    assert.equal(f.receipts.length,0);
    assert.deepEqual(f.counts(),{ticks:0,acks:0,frames:0});
  });
});

test('cold armed-zero waits for the real decoded strip before its first receipt',async t=>{
  const f=await fixture(t,{remainingMs:0});
  await f.env.raster.settle();
  assert.equal(f.receipts.length,0);
  f.resolveStrip();await f.env.raster.settle();
  assert.ok(f.receipts.length>0);
  assert.ok(f.receipts.every(r=>r.remainingMs===0&&r.strip===f.strip));
  assert.deepEqual(f.counts(),{ticks:0,acks:0,frames:0});
});

test('destroy before cold strip resolution makes the existing async art completion inert',async t=>{
  const f=await fixture(t,{remainingMs:0});
  await f.env.raster.settle();
  const canvas=f.handle.currentCanvas(),pixels=Buffer.from(canvas.getContext('2d').getImageData(0,0,240,400).data);
  f.handle.destroy();f.resolveStrip();await f.env.raster.settle();
  assert.equal(f.receipts.length,0);
  assert.equal(Buffer.compare(Buffer.from(canvas.getContext('2d').getImageData(0,0,240,400).data),pixels),0);
  assert.equal(f.pending.size,0);
  assert.deepEqual(f.counts(),{ticks:0,acks:0,frames:0});
});
