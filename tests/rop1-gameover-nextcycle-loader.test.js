// Original GO1 Render only reserves loader6/-3; the next Process resets
// banks and enters105. Synthetic VM/host regression, not native pixel proof.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {parse} from 'acorn';
import {GameSession} from '../src/game/vm.js';
import {createPack1NativeRandom} from '../src/game/native-random.js';
import {getSwitchEvent,insertItem,setSwitchEvent} from '../src/game/state.js';

const map=(id,entry)=>({id,imageId:0,musicId:0,sprites:[],doors:[],zones:[],
  conditions:{chunks:[{id:0,hex:'00'},{id:1,hex:'01'}]},
  functions:{chunks:[{id:0,hex:`37${entry.toString(16).padStart(2,'0')}01`},{id:1,hex:'1201370601'}]},strings:{entries:[]}});
function fixture(pack=1){
  const context={mapsJson:{maps:[map(109,4),map(105,7),map(16,8)]},spritesJson:{sprites:[]},
    imageDimensions:{0:{w:350,h:206}},nativeRandom:createPack1NativeRandom()};
  const s=new GameSession(context);if(pack!==1)s.gamePack={...s.gamePack,id:pack};
  s.loadMap(109);s.inspect(1);s.tick();assert.equal(s.wait,'gameover');
  assert.deepEqual(s.pendingRequest,{type:'gameover',id:1});s.drainEffects();return{s,context};
}
const loader=()=>({kind:6,reason:'gameover-nextcycle',originMapId:109,targetMapId:105,route:1});
function reserve(s){
  const result=s.resolveGameOver();assert.equal(result.mapId,109,'completing GO Render retains original map109');
  assert.equal(result.wait,'loader');assert.deepEqual(result.pendingLoader,loader());
  assert.equal(result.pendingRequest,null);assert.equal(s.pendingMapId,null);assert.deepEqual(s.funcQueue,[]);
}
test('GO1 completion retains old banks/scene and reserves6; next Process resets once and enters105',()=>{
  const {s}=fixture();insertItem(s.game,24);setSwitchEvent(s.game,69,1);
  s.game.useData=[24,0,0];s.profile.endings=[1,2,4];s.profile.options=[4,1,0,2,0];
  s.alpha=210;s.game.titleCounter=8;
  const game=s.game,profile=s.exportProfile(),camera={...s.camera},cursor={...s.game.cursor};
  let entries=0;const enter=s.enterMap.bind(s);s.enterMap=id=>{entries++;return enter(id);};
  reserve(s);assert.equal(entries,0);assert.equal(s.game,game);assert.equal(s.game.clearCount,0);
  assert.equal(getSwitchEvent(s.game,69),1);assert.deepEqual(s.game.itemSlots,[24]);
  assert.deepEqual(s.camera,camera);assert.deepEqual(s.game.cursor,cursor);assert.equal(s.alpha,210);
  assert.equal(s.game.titleCounter,8);assert.deepEqual(s.exportProfile(),profile);assert.deepEqual(s.game.useData,[24,0,0]);
  assert.deepEqual(s.drainEffects(),[{type:'frameBoundary',owner:'loader',phase:'retired',...loader()}]);
  const held=s.serialize();s.tickNormal();s.tickSkipping();s.didRender();s.setSkipEvent(true);
  assert.deepEqual(s.serialize(),held);assert.deepEqual(s.drainEffects(),[]);
  assert.throws(()=>s.resolveGameOver(),/not waiting/);assert.deepEqual(s.serialize(),held);
  s.tick();assert.equal(entries,1);assert.equal(s.mapId,105);assert.equal(s.pendingLoader,null);
  assert.equal(s.game.clearCount,1);assert.notEqual(s.game,game);assert.deepEqual(s.game.itemSlots,[]);
  assert.equal(getSwitchEvent(s.game,69),0);assert.equal(getSwitchEvent(s.game,7),1);assert.equal(getSwitchEvent(s.game,6),0);
  // Approved ROP1-B129: loader Process resets useData to [-1, -1, -1] via startNewGame
  assert.deepEqual(s.game.useData,[-1,-1,-1]);assert.deepEqual(s.exportProfile(),profile);assert.equal(s.alpha,-1);
  const effects=s.drainEffects();
  assert.deepEqual(effects.filter(e=>e.type==='frameBoundary'),[{type:'frameBoundary',owner:'loader',phase:'initialized',
    ...loader(),destinationRenderOwner:'room',dialogueReadyAtRenderStart:false}]);
  assert.deepEqual(effects.filter(e=>e.type==='gameoverResolve'),[{type:'gameoverResolve',mapId:null,kind:1,route:1}]);
  assert.equal(effects.some(e=>e.type==='newGame'),false,'retain typed GO1 host clock seam, not a title new-game effect');
  assert.equal(effects.filter(e=>e.type==='mapEnter').length,1);assert.equal(effects[0].type,'frameBoundary');
  s.tick();assert.equal(entries,1);assert.deepEqual(s.drainEffects(),[]);
});
test('GO1 strict loader debug roundtrip preserves old map until the next Process',()=>{
  const {s,context}=fixture();reserve(s);s.drainEffects();const payload=s.serialize();
  assert.throws(()=>s.exportCheckpoint(),/not idle/);const restored=GameSession.deserialize(payload,context);
  assert.deepEqual(restored.serialize(),payload);assert.notEqual(restored.pendingLoader,payload.pendingLoader);
  restored.tick();assert.equal(restored.mapId,105);assert.equal(restored.game.clearCount,1);assert.equal(s.mapId,109);
});
test('GO1 loader first destination Render services its delay exactly once, including mapless debug origin',()=>{
  const opening=map(105,7);opening.functions.chunks[0].hex='0e14';
  const context={mapsJson:{maps:[opening]},spritesJson:{sprites:[]},imageDimensions:{0:{w:240,h:206}}};
  const s=new GameSession(context);s.fireYieldAction({op:18,id:1});s.drainEffects();s.resolveGameOver();
  assert.equal(s.mapId,null);assert.equal(s.game.clearCount,0);assert.equal(s.delayTicks,0);
  const saved=s.serialize(),restored=GameSession.deserialize(saved,context);
  assert.deepEqual(restored.serialize(),saved);restored.drainEffects();restored.tick();
  assert.equal(restored.mapId,105);assert.equal(restored.game.clearCount,1);assert.equal(restored.wait,'delay');
  assert.equal(restored.delayTicks,19);assert.equal(restored.drainEffects()[0].destinationRenderOwner,'event');
  restored.tick();assert.equal(restored.delayTicks,18);assert.deepEqual(restored.drainEffects(),[]);
});
test('invalid live GO1 loader fails before resetting banks or publishing a destination',()=>{
  const {s}=fixture();reserve(s);s.drainEffects();const priorGame=s.game;
  s.pendingLoader.targetMapId=16;
  assert.throws(()=>s.tick(),/invalid gameover nextcycle loader/);
  assert.equal(s.mapId,109);assert.equal(s.game,priorGame);assert.equal(s.game.clearCount,0);
  assert.deepEqual(s.drainEffects(),[]);
});
for(const [name,change]of[
  ['wrong route',p=>p.pendingLoader.route=0],['wrong target',p=>p.pendingLoader.targetMapId=16],
  ['origin mismatch',p=>p.pendingLoader.originMapId=105],['missing route',p=>delete p.pendingLoader.route],
  ['extra metadata',p=>p.pendingLoader.gameOverId=1],['stale request',p=>p.pendingRequest={type:'gameover',id:1}],
  ['old event',p=>p.funcQueue=[{id:1,pc:0}]],['skip',p=>p.skipping=true],['delay',p=>p.delayTicks=1],
])test(`GO1 loader rejects ${name}`,()=>{
  const {s,context}=fixture();reserve(s);const payload=s.serialize();change(payload);
  assert.throws(()=>GameSession.deserialize(payload,context));
});
for(const pack of[2,3,4,5,6])test(`shared pack${pack} GO1 retains immediate destination`,()=>{
  const {s}=fixture(pack);s.resolveGameOver();assert.equal(s.mapId,105);assert.equal(s.game.clearCount,1);
  // S01-07: pack 2 shares the loader slot in the base snapshot (null after the
  // immediate GO1 reset); packs 3-6 keep the old shape.
  if(pack===2)assert.equal(s.snapshot().pendingLoader,null);else assert.equal(Object.hasOwn(s.snapshot(),'pendingLoader'),false);
  assert.equal(s.drainEffects().some(e=>e.type==='frameBoundary'),false);
});

const source=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
const ast=parse(source,{ecmaVersion:'latest',sourceType:'module'});
function hostFixture(pack=1){
  const calls=[];let effects=[{type:'frameBoundary',owner:'loader',phase:'retired',...loader()}];
  const snapshot={mapId:109,wait:'loader',pendingLoader:loader()};
  const session={gamePack:{id:pack},snapshot:()=>snapshot,drainEffects:()=>{const e=effects;effects=[];return e;}};
  const c={session,lastSnap:null,request:1,gameFrame:318,pageIndex:4,revealShown:12,lastDialogueKey:'old',lastPanelSig:'old',
    playtimeMs:123456,lastPlaytimeTick:799270,retainedNativePlaytimePaused:false,
    retainedNativePlaytimeAnchor:700000,pendingCheckpointPlaytimeResume:null,gate:{isCurrent:t=>t===1},
    portraits:{reset:()=>calls.push('portraits')},syncChrome:()=>calls.push('chrome'),syncPlacedBank:()=>calls.push('placed'),
    trackKeyFor:()=> 'bgm:1',ensureTrack:()=>calls.push('music'),dialogueKeyOf:()=> 'next',renderGame:()=>calls.push('paint'),
    paintOwner:{busy:()=>false},pauseWithBoundary:()=>calls.push('halt'),gameTouchClock:()=>799380,
    Date:{now:()=>c.gameTouchClock()}};
  vm.createContext(c);
  for(const name of['processEffects','consumeEntryEffects','afterCoreResume','isNewCycleGameoverResolve','handleGameoverResolveClock']){
    const node=ast.body.map(n=>n.type==='ExportNamedDeclaration'?n.declaration:n).find(n=>n?.type==='FunctionDeclaration'&&n.id.name===name);
    assert.ok(node,name);vm.runInContext(source.slice(node.start,node.end),c);
  }
  return{c,calls};
}
test('GO1 loader reservation preserves MainFrame318, playtime and last surface; initialization alone resets phase',()=>{
  const {c,calls}=hostFixture();c.afterCoreResume();assert.deepEqual(calls,['chrome']);
  assert.equal(c.gameFrame,318);assert.equal(c.pageIndex,4);assert.equal(c.revealShown,12);assert.equal(c.lastDialogueKey,'old');
  assert.equal(c.playtimeMs,123456);assert.equal(c.lastPlaytimeTick,799270);
  c.processEffects([{type:'frameBoundary',owner:'loader',phase:'initialized',...loader()},
    {type:'gameoverResolve',mapId:null,kind:1,route:1}],1);
  assert.equal(c.gameFrame,0);assert.equal(c.pageIndex,0);
  assert.equal(c.playtimeMs,0,'ROP1-B63 loader6 starts a fresh elapsed total');
  assert.equal(c.lastPlaytimeTick,799380);assert.equal(c.retainedNativePlaytimeAnchor,799380);
  assert.equal(c.pendingCheckpointPlaytimeResume,null);
  assert.deepEqual(calls,['chrome','portraits']);
});

// LoadFrame_Process 0x4d78c skips PlaytimeStart0x4d79c for automatic -3;
// 0x4d844 clears only the accumulator. GameFrame_PlaytimePause0x3d718..738
// subsequently adds now minus that unchanged running anchor.
for(const inheritedPaused of [false,true])test(`ROP1-B63 automatic cycle resets anchor7000 and retains pause${Number(inheritedPaused)}`,()=>{
  const {c}=hostFixture();
  c.gameTouchClock=()=>7000;c.playtimeMs=123456;c.retainedNativePlaytimeAnchor=1000;
  c.retainedNativePlaytimePaused=inheritedPaused;
  assert.equal(c.handleGameoverResolveClock({type:'gameoverResolve',mapId:null,kind:1,route:1}),true);
  assert.equal(c.retainedNativePlaytimeAnchor,7000);
  assert.equal(c.retainedNativePlaytimePaused,inheritedPaused);
  assert.equal(c.playtimeMs,0,'previous cycle running segment is excluded');
  assert.equal(c.lastPlaytimeTick,7000);
});

test('ROP1-B63 paused GO1 loader resets its anchor and pauses C0 under the same session/request',()=>{
  const {c}=hostFixture();c.retainedNativePlaytimePaused=true;
  c.processEffects([{type:'frameBoundary',owner:'loader',phase:'initialized',...loader()},
    {type:'gameoverResolve',mapId:null,kind:1,route:1}],1);
  assert.equal(c.playtimeMs,0);assert.equal(c.lastPlaytimeTick,799380);
  assert.equal(c.retainedNativePlaytimeAnchor,799380);assert.equal(c.retainedNativePlaytimePaused,true);
  assert.equal(c.pendingCheckpointPlaytimeResume.session,c.session);
  assert.equal(c.pendingCheckpointPlaytimeResume.request,1);
});

for(const pack of[2,3,4,5,6])test(`pack${pack} GO1 host clock retains its prior reset policy`,()=>{
  const {c}=hostFixture(pack);
  c.processEffects([{type:'gameoverResolve',mapId:null,kind:1,route:1}],1);
  assert.equal(c.playtimeMs,0);assert.equal(c.lastPlaytimeTick,0);
  assert.equal(c.retainedNativePlaytimeAnchor,700000);assert.equal(c.pendingCheckpointPlaytimeResume,null);
});
test('other-pack afterCoreResume retains its existing immediate refresh',()=>{
  const {c,calls}=hostFixture(2);c.afterCoreResume();assert.equal(c.gameFrame,0);
  assert.ok(calls.includes('paint'));assert.ok(calls.includes('music'));
});
