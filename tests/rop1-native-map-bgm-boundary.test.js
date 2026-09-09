// Real host effects + AudioOwner + GameSession component regressions.
// GameFrame_Process 0x3dd94 checks before firstDraw's 0x3ddb0 reservation;
// timerCB 0x568c8 reloads at that frame's tail, then frame2 Process plays.
// Fake media calls are observable API boundaries, not audible/playhead proof.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { installHostInputState } from './helpers/host-input-source.js';
import {parse} from 'espree';
import {GameSession} from '../src/game/vm.js';
import * as registry from '../src/game/registry.js';
import {MiniGameSession} from '../src/minigames/session.js';
import {isRoomIdle} from '../src/game/player-actions.js';
import {loadManifest,bgmAudio} from '../src/resources/assets.js';
import {extractHostFunctions} from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const source=fs.readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
const functions=extractHostFunctions(source,[
 'createAudioGuard','isAutoplayBlockError','releaseAudioElement','mediaErrorOf','createAudioOwner',
 'trackKeyFor','ensureTrack','processEffects','gameStep','consumeEntryEffects','afterCoreResume',
 'desiredTrackKey','unlockAudio','gameTouchClock','nativeMapBgmKey','serviceNativeMapBgm','mountMinigame',
]).source;
const ast=parse(source,{ecmaVersion:'latest',sourceType:'module',range:true});
const constants=['NATIVE_EFFECT_HANDLES','SFX_GATED_BY_SFX_OPTION'].map(name=>{
 const declarations=ast.body.map(n=>n.type==='ExportNamedDeclaration'?n.declaration:n)
  .filter(n=>n?.type==='VariableDeclaration'&&n.declarations.some(d=>d.id.name===name));
 assert.equal(declarations.length,1);return source.slice(...declarations[0].range);
}).join('\n');
const manifest=loadManifest(JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json',import.meta.url),'utf8')),{base:'/'});
const map=(id,musicId,entry,func='')=>({id,musicId,imageId:0,doors:[],
 conditions:{chunks:[{id:0,hex:entry}]},functions:{chunks:[{id:0,hex:func}]},strings:{entries:[]}});
const maps=[map(105,7,'fd0701'),map(106,7,'00','2f00051c'),map(0,2,'fd0201'),
 map(1,2,'00','2f00051c'),map(2,2,'00','2f00051c'),map(3,7,'fd0201'),map(4,2,'fd0200')];
const flush=async()=>{for(let i=0;i<6;i++)await Promise.resolve();};

function fixture(pack=1,{playMode='resolve'}={}){
 let now=100000,noticeSeq=0;const calls=[],players=[],notices=[];
 const session=new GameSession({gamePack:registry[`ROP${pack}_PACK`],mapsJson:{maps},spritesJson:{sprites:[]},imageDimensions:{0:{w:240,h:206}}});
 const noop=()=>{};
 const c={session,GAME_PACK:{id:pack,audio:null},manifest,bgmAudio,isRoomIdle,
  request:1,gate:{isCurrent:token=>token===c.request},screen:'game',muted:false,bgmEnabled:true,
  playingBgmKey:null,bgmPlayOk:false,pendingScriptBgm:null,installFirstGestureHooks:noop,
  notify:message=>{noticeSeq++;notices.push({clock:now,message});},
  timerRun:{running:false,remainingMs:0,minutes:0},mg:null,paused:false,halt:false,secondary:null,
  nativeMenu:{isOpen:()=>false},minimapController:{isOpen:()=>false},paintOwner:{busy:()=>false},
  quickSaveOwnsInput:()=>false,frameErrorOwnsGameplay:()=>false,pendingQuickSaveIsCurrent:()=>false,
  pendingNativeQuickSave:null,pendingNativeMenuOpen:null,pendingRoomTimerResume:null,miniLoaderOwner:null,
  nativeTitleDismissOwnsInput:()=>false,isOptionsAudioHeld:()=>false,
  consumeNativeChoicePoint:noop,
  retainedNativePlaytimePaused:false,retainedNativePlaytimeAnchor:0,pendingCheckpointPlaytimeResume:null,
  armedUseSlot:null,armedCombineSlot:null,transferDraft:null,useCursorArmed:false,timerExpired:false,
  placedSprites:{reset:noop},portraits:{reset:noop},lastPlacedMapId:null,lastSnap:null,lastMapId:null,
  lastDialogueKey:null,gameFrame:0,pageIndex:0,revealShown:0,lastPanelSig:null,pagesCache:{key:null,pages:[]},
  Date:{now:()=>now},performance:{now:()=>now},resumeTimer:noop,syncChrome:noop,syncPlacedBank:noop,
  dialogueKeyOf:()=>null,tickDialogueReveal:()=>false,mapTitleText:()=>null,
  // Raster IO is omitted, but the real VM must receive its normal completed
  // paint notification (e.g. cover/fade release waits). No phase assignment.
  renderGame(){session.didRender();},
  pauseWithBoundary:error=>{throw error;},wrapHalt:error=>error,
 };
 vm.createContext(c);installHostInputState(c);vm.runInContext(functions+'\n'+constants,c);
 c.audioOwner=c.createAudioOwner({notify:c.notify,noticeSeqOf:()=>noticeSeq,
  createPlayer(src){
   let resolve,reject;const promise=new Promise((ok,bad)=>{resolve=ok;reject=bad;});
   const player={src,originalSrc:src,currentTime:37,paused:true,loop:false,resolve,reject,
    play(){this.paused=false;calls.push({clock:now,op:'play',src});if(playMode==='resolve')return Promise.resolve();return promise;},
    pause(){this.paused=true;calls.push({clock:now,op:'stop',src});},
    removeAttribute(name){assert.equal(name,'src');this.src='';calls.push({clock:now,op:'free',src});},load(){},
   };players.push(player);calls.push({clock:now,op:'load',src});return player;
  },
 });
 return{c,session,calls,players,notices,set:time=>{now=time;},
  enter(id,time){now=time;session.enterMap(id);c.afterCoreResume();assert.equal(session.error,null);},
  // The real frameLoop tail delivery is covered by rop1-s16-bgm-ownership.
  step(time){now=time;c.gameStep(c.request);c.serviceNativeMapBgm(c.request);assert.equal(session.error,null);},
  at(time){return calls.filter(row=>row.clock===time).map(({op,src})=>({op,src}));},
 };
}
const src=id=>bgmAudio(manifest,id).src;
const events=(id,...ops)=>ops.map(op=>({op,src:src(id)}));

test('ROP1-B58 / ROP1-B75 Pack1 map transitions keep an equal live index and reload a different index',async()=>{
 const f=fixture();f.enter(105,100000);await flush();
 assert.deepEqual(f.at(100000),events(7,'load','play'));
 const first=f.players[0];first.currentTime=12.5;
 f.enter(106,118205);await flush();assert.deepEqual(f.at(118205),[],'equal index keeps the live clip under ROP1-B245');
 assert.equal(f.players.length,1);assert.equal(f.players.at(-1),first);assert.equal(first.currentTime,12.5);
 for(const time of [118260,118315]){f.set(time);f.c.unlockAudio();f.c.ensureTrack(f.c.trackKeyFor(f.c.lastSnap),1);assert.deepEqual(f.at(time),[]);}
 f.enter(0,135915);await flush();assert.deepEqual(f.at(135915),[...events(7,'stop','free'),...events(2,'load','play')],'old07 must not play before destination02');
 const second=f.players.at(-1);second.currentTime=4.25;
 f.enter(1,156155);await flush();assert.deepEqual(f.at(156155),[],'equal index keeps clip 02');
 assert.equal(f.players.at(-1),second);assert.equal(second.currentTime,4.25);
 f.enter(2,176120);await flush();assert.deepEqual(f.at(176120),[],'equal index keeps clip 02');
 assert.equal(f.players.at(-1),second);
});

test('Approved ROP1-B245 (corrected ROP1-B58 / ROP1-B75): mapEnter handles a missing lastPlacedMapId and keeps an equal live index',async()=>{
 // SM_CheckReloadBg 0x5c2e0 returns 1 on cold 0xff, 0 on an unchanged _iBgIdx;
 // the port keeps the live equal-index clip instead of restarting it at 0:00.
 const f=fixture();delete f.c.lastPlacedMapId;
 f.enter(106,100000);await flush();
 assert.deepEqual(f.at(100000),events(7,'load','play'));
 assert.equal(f.c.lastPlacedMapId,106);
 const clip=f.players.at(-1);clip.currentTime=8.75;
 f.enter(106,110000);await flush();
 assert.deepEqual(f.at(110000),[],'106->106 keeps equal-index BGM7');
 assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase,'playing');
 f.enter(105,120000);await flush();
 assert.deepEqual(f.at(120000),[],'106->105 keeps equal-index BGM7');
 assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase,'playing');
 f.enter(106,130000);await flush();
 assert.deepEqual(f.at(130000),[],'105->106 keeps BGM7');
 assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase,'playing');
 assert.equal(f.players.length,1);assert.equal(clip.currentTime,8.75);
});

test('ROP1-B245 first room Processes retain a kept equal-index clip',async()=>{
 const f=fixture();f.enter(0,135915);await flush();f.enter(1,156155);
 // This small VM fixture is not the full original route. Its ordinary fade
 // is serviced to completion, then the scheduler holds before the three
 // source-observed room checkpoints; no VM fields or phase are supplied.
 let time=156155,steps=0;
 while(!isRoomIdle(f.session.snapshot())){assert.ok(++steps<80);time+=55;f.step(time);}
 assert.ok(time<160225);assert.deepEqual(f.calls.filter(r=>r.clock>156155),[]);
 f.step(160225);await flush();assert.deepEqual(f.at(160225),[],'entry already kept the clip');
 assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase,'playing');
 f.step(160280);await flush();assert.deepEqual(f.at(160280),[]);
 assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase,'playing');
 f.step(160335);await flush();assert.deepEqual(f.at(160335),[]);
 assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase,'playing');
 f.enter(2,176120);assert.deepEqual(f.at(176120),[]);
});

test('destination C0 override is selected after the destination header, never the previous stash',async()=>{
 const f=fixture();f.enter(105,100000);await flush();f.enter(3,135915);await flush();
 assert.deepEqual(f.at(135915),[...events(7,'stop','free'),...events(2,'load','play')]);
 assert.equal(f.c.audioOwner.snapshot().nativeRoomKey,'bgm:2');assert.equal(f.c.pendingScriptBgm,null);
});

test('same key while playing or pending coalesces without a duplicate media element',async()=>{
 const f=fixture(1,{playMode:'pending'});f.enter(0,135915);
 for(const time of [135920,135925]){f.set(time);f.c.unlockAudio();f.c.ensureTrack('bgm:2',1);assert.deepEqual(f.at(time),[]);}
 assert.equal(f.players.length,1);f.players[0].resolve();await flush();
 f.set(135930);f.c.unlockAudio();assert.deepEqual(f.at(135930),[]);assert.equal(f.players.length,1);
});

test('released element late rejection cannot revive music or overwrite a later notice',async()=>{
 const f=fixture(1,{playMode:'pending'});f.enter(0,135915);const old=f.players[0];
 f.enter(105,156155);const before=f.notices.length;old.reject(Object.assign(new Error('autoplay'),{name:'NotAllowedError'}));await flush();
 assert.equal(f.notices.length,before);assert.equal(f.c.audioOwner.snapshot().bgmKey,'bgm:7');
 f.set(156210);f.c.unlockAudio();assert.deepEqual(f.at(156210),[]);assert.equal(f.players.length,2);
});

test('stale host token cannot release current music or advance a missing-clip service',async()=>{
 const f=fixture();f.enter(0,135915);await flush();f.set(156155);
 f.c.processEffects([{type:'mapEnter',mapId:1}],0);f.c.ensureTrack('stop',0);f.c.serviceNativeMapBgm(0,true);
 assert.deepEqual(f.at(156155),[]);assert.equal(f.c.audioOwner.snapshot().bgmKey,'bgm:2');
 f.enter(1,156210);f.set(156265);f.c.serviceNativeMapBgm(0,true);
 assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase,'playing');assert.deepEqual(f.at(156265),[]);
});

test('autoplay blocking coalesces background requests; only a valid gesture retries playback',async()=>{
 const f=fixture(1,{playMode:'pending'});f.enter(0,135915);
 f.players[0].reject(Object.assign(new Error('autoplay blocked'),{name:'NotAllowedError'}));await flush();
 assert.equal(f.c.audioOwner.snapshot().blocked,true);assert.equal(f.players.length,1);
 f.set(135970);f.c.ensureTrack('bgm:2',1);assert.deepEqual(f.at(135970),[]);
 f.set(136025);f.c.unlockAudio();assert.deepEqual(f.at(136025),events(2,'load','play'));
 assert.equal(f.players.length,2);f.players[1].resolve();await flush();assert.equal(f.c.audioOwner.snapshot().ok,true);
});

for(const release of ['mute','resetSession','stopBgm'])test(`load-only prepared clip is released without playing on ${release}`,async()=>{
 const f=fixture();f.enter(0,135915);await flush();f.enter(1,156155);
 // Use the inherited release used by mini/menu ownership, independent of
 // ROP1-B58's corrected same-index destination reload.
 f.c.audioOwner.markRoomTransition({nativePack1:true,inherit:true});
 f.c.audioOwner.markNativeRoomReturn();
 let time=156155,steps=0;
 while(!isRoomIdle(f.session.snapshot())){assert.ok(++steps<80);time+=55;f.step(time);}
 f.step(160225);assert.deepEqual(f.at(160225),events(2,'load'));
 const prepared=f.players.at(-1);assert.notEqual(prepared.src,'');
 f.set(160300);
 if(release==='mute')f.c.audioOwner.setMuted(true);else f.c.audioOwner[release]();
 assert.deepEqual(f.at(160300),events(2,'stop','free'));assert.equal(prepared.src,'');
 if(release==='mute'){
  assert.equal(f.c.audioOwner.snapshot().nativeRoomKey,'bgm:2');
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase,'requested');
 }else assert.equal(f.c.audioOwner.snapshot().nativeRoomKey,undefined);
 f.set(160335);f.c.serviceNativeMapBgm(1,true);assert.deepEqual(f.at(160335),[]);
});

test('option off/on while the native clip is released preserves the gate and cannot gesture-restart early',async()=>{
 const f=fixture();f.enter(0,135915);await flush();f.enter(1,156155);
 f.c.audioOwner.markRoomTransition({nativePack1:true,inherit:true});
 f.c.audioOwner.markNativeRoomReturn();
 f.set(156160);f.c.bgmEnabled=false;f.c.ensureTrack('bgm:2',1);await flush();assert.deepEqual(f.at(156160),[]);
 assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase,'released');
 f.set(156165);f.c.bgmEnabled=true;f.c.unlockAudio();await flush();assert.deepEqual(f.at(156165),[]);
 assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase,'released');
});

test('no-BGM C0 releases the clip; retained native loaded ID is requested only by the first room Process',async()=>{
 const f=fixture();f.enter(0,135915);await flush();f.enter(4,156155);await flush();
 assert.deepEqual(f.at(156155),events(2,'stop','free'));assert.equal(f.c.audioOwner.snapshot().nativeRoomKey,null);
 f.set(156210);f.c.unlockAudio();assert.deepEqual(f.at(156210),[]);
 f.step(160225);assert.deepEqual(f.at(160225),events(2,'load'));assert.equal(f.c.audioOwner.snapshot().nativeRoomKey,'bgm:2');
 f.step(160280);assert.deepEqual(f.at(160280),events(2,'play'));
 f.step(160335);assert.deepEqual(f.at(160335),[]);
});

for(const pack of [2,3,4,5,6])test(`Pack${pack} keeps the legacy one-shot same-key restart, with no native map gate`,async()=>{
 const f=fixture(pack);f.set(100000);f.c.ensureTrack('bgm:2',1);await flush();
 // The actual non-Pack1 effect branch keeps its existing one-shot restart
 // and consumes its existing selected-track stash immediately.
 f.set(100055);f.c.pendingScriptBgm='bgm:2';f.c.processEffects([{type:'mapEnter',mapId:0}],1);await flush();
 assert.deepEqual(f.at(100055),[...events(2,'stop','free'),...events(2,'load','play')]);
 assert.equal(f.c.audioOwner.snapshot().nativeRoomKey,undefined);
 f.set(100110);f.c.ensureTrack('bgm:2',1);assert.deepEqual(f.at(100110),[]);
});

for(const [id,cue] of [[1,3],[4,2]])test(`actual mini${id} mount stops the room gate before explicitly selecting BG${cue}`,async()=>{
 const f=fixture();f.enter(105,100000);await flush();
 f.session.fireYieldAction({op:19,id});assert.equal(f.session.wait,'loader');f.session.tick();
 assert.equal(f.session.wait,'minigame');assert.equal(f.session.pendingRequest.id,id);
 Object.assign(f.c,{MiniGameSession,panelMinigame:null,slateLimits:()=>undefined,minigameAssets:()=>({}),
  destroyMinigame(){},closeNativeMenuSilent(){},pauseTimer(){},
  // View/media output are isolated; the actual mount function owns the
  // real MiniGameSession, stop-before-selection order and cue selection.
  mountMiniGame:(_panel,deps)=>({session:deps.session,controller:{}}),
 });
 f.set(100055);f.c.mountMinigame(id);await flush();
 assert.equal(f.c.mg.id,id);assert.equal(f.c.audioOwner.snapshot().nativeRoomKey,undefined);
 assert.deepEqual(f.at(100055),[...events(7,'stop','free'),...events(cue,'load','play')]);
 assert.equal(f.c.audioOwner.snapshot().bgmKey,`bgm:${cue}`);
});
