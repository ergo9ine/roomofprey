import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { createPack1NativeRandom } from '../src/game/native-random.js';
import { Renderer } from '../src/render/renderer.js';
import { createSoftwareCanvas } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { readReviewedNative } from '../tools/rop-audit/rop1-minigame-fast-audit.mjs';
import { makeSoftwareRoom } from '../tools/rop-audit/rop1-scene-cpu-audit.mjs';
import { shakeCommands, shakeMaskCommands, shakeNativeStates } from '../tools/rop-audit/rop1-shake-pixel-cpu-audit.mjs';
import { executeOne } from '../tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs';
const root=resolve(import.meta.dirname,'..');
function session(count) {
  const map={id:900,imageId:0,doors:[],sprites:[],zones:[],conditions:{chunks:[{id:0,hex:'01'}]},
    functions:{chunks:[{id:0,hex:''},{id:1,hex:Buffer.from([49,count,14,1]).toString('hex')}]},strings:{entries:[]}};
  const s=new GameSession({mapsJson:{maps:[map]},spritesJson:{sprites:[]},imageDimensions:{0:{w:240,h:320}},nativeRandom:createPack1NativeRandom()});
  s.loadMap(900);return s;
}
test('Pack1 final shake call consumes both draws, zeroes before paint, and resumes only next tick',()=>{
  for(const count of [0,1,2,3,255]) {
    const s=session(count), witness=createPack1NativeRandom();
    for(let i=0;i<=count;i++) {
      // Approved ROP1-B99 (S03-V01, round 9): Pack1 shakeX draws from [-5, 5].
      const expected=[witness.range(-5,5),witness.range(-5,5)];s.tick();const snap=s.snapshot();
      assert.equal(snap.wait,'shake');assert.equal(snap.shake.callsLeft,count-i);
      assert.deepEqual([snap.shake.dx,snap.shake.dy],i===count?[0,0]:expected);
      assert.equal(s.nativeRandom.snapshot().draws,(i+1)*2);
    }
    s.tick();assert.equal(s.snapshot().wait,'delay');assert.equal(s.snapshot().shake,null);
    assert.deepEqual(s.nativeRandom.snapshot(),witness.snapshot());
  }
});
test('non-Pack1 progressShake keeps its existing LCG and last offset semantics',()=>{
  const s=session(2);s.gamePack={...s.gamePack,id:2};
  for(let i=0;i<3;i++)s.tick();
  assert.equal(s.game.shake.settle,true);assert.notDeepEqual([s.game.shake.dx,s.game.shake.dy],[0,0]);
  assert.equal(s.nativeRandom.snapshot().draws,0);
});
test('Pack1 skip consumes the final shake draws only while the native effect is active',()=>{
  for(const normalTicks of [0,1,4]) {
    const s=session(3),witness=createPack1NativeRandom();
    for(let i=0;i<normalTicks;i++) {
      s.tick();witness.range(-5,5);witness.range(-5,5);
    }
    if(normalTicks<4) { witness.range(-5,5);witness.range(-5,5); }
    s.setSkipEvent(true);s.tick();
    assert.equal(s.snapshot().shake,null);
    assert.deepEqual(s.nativeRandom.snapshot(),witness.snapshot());
  }
});
test('non-Pack1 shake skip leaves the shared native random stream untouched',()=>{
  const s=session(3);s.gamePack={...s.gamePack,id:2};
  const before=s.nativeRandom.snapshot();
  s.setSkipEvent(true);s.tick();
  assert.equal(s.snapshot().shake,null);
  assert.deepEqual(s.nativeRandom.snapshot(),before);
});
test('actual Pack1 builder passes shake to composed renderer without changing logical camera',async()=>{
  const h=await makeSoftwareRoom(root);
  try {
    delete h.session.pump;delete h.session.evaluateAndQueue;h.session.enterMap(103);
    for(let i=0;i<=9;i++){h.session.tick();h.session.didRender();}
    const snap=h.session.snapshot(), scene=h.c.buildSceneState(snap);
    // Approved ROP1-B325 (S04-01): the extracted builder carries the pack flag (this harness stubs GAME_PACK as non-pack-1, so the native strip is kept).
    assert.deepEqual({...scene.map.nativeShake},{dx:-1,dy:2,approvedB325:false});
    const resolved=await h.renderer.resolveSceneAssets(scene);
    assert.equal(resolved.geometry.originX,31);assert.equal(resolved.geometry.originY,99);
    const plain={...scene,map:{...scene.map}};delete plain.map.nativeShake;
    const legacy=await h.renderer.resolveSceneAssets(plain);
    assert.equal(legacy.geometry.originX,32);assert.equal(legacy.geometry.originY,97);
    assert.deepEqual({...scene.map.camera},{x:0,y:0},'shake does not alter logical camera');
  }finally{h.env.restore();}
});
test('a stale shaken scene cannot paint after a newer unshaken generation',async()=>{
  const env=createSoftwareCanvas(root);
  try {
    const canvas=env.createCanvas(240,400),r=new Renderer(canvas),bg=env.createCanvas(20,20);
    bg.getContext('2d').fillStyle='#fff';bg.getContext('2d').fillRect(0,0,20,20);
    let release;r.loadImage=()=>new Promise(done=>{release=()=>done(bg);});
    const state={screen:'scene',map:{mapW:20,mapH:20,camera:{x:0,y:0},nativeShake:{dx:-2,dy:2},background:{url:'local'},sprites:[],markers:[]}};
    const pending=r.render(state);r.invalidate();release();
    assert.equal((await pending).status,'stale');
    assert.deepEqual([...canvas.getContext('2d').getImageData(110,190,1,1).data],[0,0,0,0]);
  }finally{env.restore();}
});
test('Pack1 masks retain the still center while actual cursor/map geometry shakes',async()=>{
  const h=await makeSoftwareRoom(root),centers=[],geometries=[];
  try {
    h.session.enterMap(27);executeOne(h.session,5,[1]);executeOne(h.session,49,[2]);
    const mask=h.renderer.paintMask;
    h.renderer.paintMask=function(...args){centers.push(args.slice(0,3));return mask.apply(this,args);};
    for(let f=0;f<4;f++){
      if(f)h.session.progressShake();
      const r=await h.renderer.render(h.c.buildSceneState(h.session.snapshot()));
      geometries.push([r.geometry.originX,r.geometry.originY]);
    }
    assert.equal(centers.length,4);assert.ok(centers.every(c=>JSON.stringify(c)===JSON.stringify(centers[0])));
    assert.notDeepEqual(geometries[1],geometries[0]);assert.deepEqual(geometries[3],geometries[0]);
    executeOne(h.session,49,[2]);h.session.progressShake();
    const scene=h.c.buildSceneState(h.session.snapshot()),resolved=await h.renderer.resolveSceneAssets(scene);
    const draw=h.renderer.paintMap;
    h.renderer.paintMap=function(g,b,im,s,m,o){return draw.call(this,g,b,im,s,m,{...o,nativeShake:null});};
    h.renderer.paintComposedScene(resolved);
    assert.notDeepEqual(centers.at(-1),centers[0],'omitting the still-origin policy must be detected');
  }finally{h.env.restore();}
});
test('terminal zero is pinned to original stores after the two random calls, not before consumption',()=>{
  const n=readReviewedNative(readFileSync(resolve(root,'.analysis/rop4/native/libroomofprey1.arm32')));
  const word=va=>n.read(va,4).readUInt32LE();
  assert.equal(word(0x50f48),0xe5c32042);assert.equal(word(0x50f4c),0xe5c32043);
  assert.equal(word(0x50f38),0xe3520000);assert.equal(word(0x50f40),0x1affff83);
  for(const va of [0x50f0c,0x50f24])assert.equal(va+8+((word(va)<<8)>>8)*4,0x5e4f8);
});
test('shake CPU probe is bounded and rejects missing or changed heap provenance',()=>{
  const commands=shakeCommands();assert.equal(commands.filter(c=>c.frame).length,18);
  assert.equal(commands.filter(c=>c.call==='MainFrame_Process').length,18);
  assert.ok(commands.every(c=>!c.write));
  assert.equal(shakeMaskCommands().filter(c=>c.call==='procCamera').length,3);
  assert.ok(shakeMaskCommands().every(c=>!c.write));
  assert.throws(()=>shakeNativeStates({observations:[]}));
  assert.throws(()=>shakeNativeStates({observations:Array.from({length:18},()=>({read_heap:{symbol:'_iIDMap',allocation_size:80,size:80},hex:'00'.repeat(80)}))}));
});
