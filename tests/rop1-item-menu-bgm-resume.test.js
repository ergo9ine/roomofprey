// Fresh ROP1 ARM: OptionMenu_OnMsgOpen @0x5a930 frees BGM; GameFrame_Process
// checks/reloads @0x3dd94 before firstDraw's SM_PlayBg @0x3ddb0. These tests
// check host API timing against that order, not decoded or device audio.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {isRoomIdle} from '../src/game/player-actions.js';
import {extractHostFunctions} from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const source=fs.readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
const functions=extractHostFunctions(source,[
  'createAudioGuard','isAutoplayBlockError','releaseAudioElement','mediaErrorOf',
  'createAudioOwner','closeNativeMenu','serviceNativeMapBgm','stopBgmPlayback',
  'openSecondary','ensureTrack','setBgmEnabled','isOptionsAudioHeld',
]).source;

function fixture(pack=1,{wait=null,open=true,pendingPlay=false}={}) {
  let now=100000,menuOpen=open;const calls=[],players=[],noop=()=>{};
  const snap={mapId:19,status:'done',wait,error:null,queue:[],cursorCameraTarget:null};
  const c={GAME_PACK:{id:pack,audio:{}},isRoomIdle,request:1,gate:{isCurrent:t=>t===c.request},
    screen:'game',muted:false,bgmEnabled:true,playingBgmKey:null,bgmPlayOk:false,
    session:{gamePack:{id:pack},wait,nativeCursorInput:{point:null},snapshot:()=>snap},
    nativeMenu:{isOpen:()=>menuOpen,close:()=>{menuOpen=false;}},
    closeSecondary:()=>{c.secondary=null;},clearMenuDrafts:noop,renderer:{invalidate:noop},
    timerRun:{running:false,remainingMs:0},pendingRoomTimerResume:null,menuRepaintWanted:null,
    lastMenuTick:1000,MENU_CADENCE_MS:50,gameTickMs:55,lastTick:1000,
    lastPlaytimeTick:0,lastPanelSig:null,resumeTimer:noop,syncChrome:noop,focusCanvas:noop,
    paintOwner:{busy:()=>false},renderGame:noop,Date:{now:()=>now},
    // ROP1-B66 (S18-02): closeNativeMenu samples the pack-1 playtime clock.
    gameTouchClock:()=>now,
    catalogs:{},secondary:null,createMenuOwner:()=>({detach:noop}),advanceOwner:noop,
    restampState:x=>x,secondarySourceIngame:()=>({options:[5,0,0,3,0],endings:[0,0,0]}),
    createOptionsMenu:x=>x,requestMenuPaint:noop,requestTitlePaint:noop,notify:noop,
    manifest:{},bgmAudio:(_manifest,id)=>({src:`/bg${String(id).padStart(2,'0')}.ogg`}),
    unlockAudio:()=>c.ensureTrack(c.audioOwner.snapshot().nativeRoomKey,1,{retry:true}),
  };
  vm.createContext(c);vm.runInContext(functions,c);
  c.audioOwner=c.createAudioOwner({notify:noop,noticeSeqOf:()=>0,createPlayer(src){
    const player={src,currentTime:0,play(){calls.push({clock:now,op:'play'});return pendingPlay?new Promise(()=>{}):Promise.resolve();},
      pause(){calls.push({clock:now,op:'stop'});},removeAttribute(){this.src='';calls.push({clock:now,op:'free'});},load(){}};
    players.push(player);calls.push({clock:now,op:'load'});return player;
  }});
  return {c,calls,players,set:t=>{now=t;},at:t=>calls.filter(x=>x.clock===t).map(x=>x.op),
    service(t,token=1){now=t;c.serviceNativeMapBgm(token,true);},
    prepareReleased(){
      c.audioOwner.startBgm('bgm:3','/bg03.ogg');now=587850;
      c.audioOwner.markRoomTransition({nativePack1:true,inherit:true});
      c.audioOwner.startBgm('bgm:3','/bg03.ogg',{nativeRoom:true});
      c.audioOwner.markNativeRoomReturn();
    },
  };
}

for(const pendingPlay of [false,true])test(`menu return first Process reloads and plays requested clip together (pending=${pendingPlay})`,()=>{
  const f=fixture(1,{pendingPlay});f.prepareReleased();
  f.service(588895);assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase,'requested');
  assert.deepEqual(f.at(588895),[]);
  f.set(589060);assert.equal(f.c.closeNativeMenu(),true);
  assert.equal(f.c.lastTick+f.c.gameTickMs,1050,'room inherits the outstanding menu callback deadline');
  assert.deepEqual(f.at(589060),[],'close callback must not load/play');
  f.service(589115);assert.deepEqual(f.at(589115),['load','play']);
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase,'playing');
  f.service(589170);assert.deepEqual(f.at(589170),[],'not delayed/duplicated on next Process');
});

test('ordinary released first Process retains requested then load-only then play stages',()=>{
  const f=fixture();f.prepareReleased();
  f.service(588895);assert.deepEqual(f.at(588895),[]);
  f.service(588950);assert.deepEqual(f.at(588950),['load']);
  f.service(589005);assert.deepEqual(f.at(589005),['play']);
});

test('reference choice close does not reserve a GameFrame first-draw BGM service',()=>{
  const f=fixture(1,{wait:'select'});f.prepareReleased();f.service(588895);
  f.set(589060);f.c.closeNativeMenu();f.service(589115);
  assert.deepEqual(f.at(589115),['load']);
});

test('an already closed menu cannot reserve a first-draw service',()=>{
  const f=fixture(1,{open:false});f.prepareReleased();f.service(588895);
  f.set(589060);assert.equal(f.c.closeNativeMenu(),false);f.service(589115);
  assert.deepEqual(f.at(589115),['load']);
});

test('stale request cannot consume the current menu-return BGM service',()=>{
  const f=fixture();f.prepareReleased();f.service(588895);f.set(589060);f.c.closeNativeMenu();
  f.service(589115,0);assert.deepEqual(f.at(589115),[]);
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase,'requested');
  f.service(589170);assert.deepEqual(f.at(589170),['load','play']);
});

test('returning to an already playing native clip does not replay or create a player',()=>{
  const f=fixture();f.prepareReleased();f.service(588895);f.service(588950);f.service(589005);
  const count=f.players.length;f.set(589060);f.c.closeNativeMenu();f.service(589115);
  assert.deepEqual(f.at(589115),[]);assert.equal(f.players.length,count);
});

for(const pack of [2,3,4,5,6])test(`Pack${pack} menu close does not use the ROP1 BGM first-draw marker`,()=>{
  const f=fixture(pack);let marks=0;f.c.audioOwner.markNativeRoomReturn=()=>{marks++;};
  f.set(589060);f.c.closeNativeMenu();f.service(589115);
  assert.equal(marks,0);assert.deepEqual(f.calls,[]);
});

for(const pendingPlay of [false,true])test(`actual options entry keeps a live Pack1 clip and its position (pending=${pendingPlay})`,()=>{
  // Approved ROP1-B96 (S16-03): OptionMenu_OnMsgOpen 0x5a930 calls
  // res_freeBGMSound 0x5c62c (StopBgmSound 0x5c5e4 + FreeBGMSound 0x5c568).
  // Pack 1 keeps the live clip playing instead of freeing it, so leaving
  // Options back into the notebook does not lose the track or its position.
  const f=fixture(1,{pendingPlay});
  f.c.audioOwner.markRoomTransition({nativePack1:true,key:'bgm:3'});
  f.c.ensureTrack('bgm:3',1,{nativeMapLoad:true});
  const player=f.players.at(-1);
  player.currentTime=7.5;
  f.set(1000);assert.equal(f.c.openSecondary('options'),true);
  assert.deepEqual(f.at(1000),[]);
  assert.equal(f.c.audioOwner.snapshot().nativeRoomKey,'bgm:3');
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase,'playing');
  assert.equal(f.c.audioOwner.snapshot().bgmKey,'bgm:3');
  assert.equal(f.c.bgmEnabled,true,'native free does not toggle the option');

  f.set(1010);f.c.closeSecondary();f.c.ensureTrack('bgm:3',1,{retry:true});
  assert.deepEqual(f.at(1010),[],'gesture on notebook cannot reload a kept clip');
  f.set(1020);assert.equal(f.c.closeNativeMenu(),true);
  assert.deepEqual(f.at(1020),[],'close input cannot reload or play');
  f.service(1050);f.c.ensureTrack('bgm:3',1,{retry:true});
  assert.deepEqual(f.at(1050),[]);
  f.service(1105);assert.deepEqual(f.at(1105),[]);
  f.service(1160);assert.deepEqual(f.at(1160),[]);
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase,'playing');
  assert.equal(f.players.length,1,'no replacement player was built');
  assert.equal(player.currentTime,7.5,'the kept clip keeps its position');
});

test('ROP1-B59 OFF, different map, options ON retains the latest requested id through the three Process stages',()=>{
  const f=fixture();
  f.c.audioOwner.markRoomTransition({nativePack1:true,key:'bgm:2'});
  f.c.ensureTrack('bgm:2',1,{nativeMapLoad:true});
  f.set(1000);f.c.setBgmEnabled(false);
  f.c.audioOwner.markRoomTransition({nativePack1:true,key:'bgm:3'});
  f.c.ensureTrack('bgm:3',1,{nativeMapLoad:true});
 assert.equal(f.players.length,1,'OFF requests update selection without loading a player');
  f.set(1010);assert.equal(f.c.openSecondary('options'),true);
  assert.equal(f.c.setBgmEnabled(true),true);
  assert.deepEqual(f.at(1010),[],'ON while options owns audio does not start a clip');
  f.c.closeSecondary();f.set(1020);f.c.closeNativeMenu();
  f.service(1050);f.c.ensureTrack('bgm:3',1);
 assert.equal(f.c.audioOwner.snapshot().nativeRoomKey,'bgm:3','latest map request wins over the previously loaded id');
  assert.deepEqual(f.at(1050),[]);
  f.service(1105);assert.deepEqual(f.at(1105),['load']);
 assert.equal(f.players.at(-1).src,'/bg03.ogg');
  f.service(1160);assert.deepEqual(f.at(1160),['play']);
 assert.equal(f.c.audioOwner.snapshot().bgmKey,'bgm:3');
});

for(const pack of [2,3,4,5,6])test(`Pack${pack} actual options entry keeps its legacy stop path`,()=>{
  const f=fixture(pack);f.c.audioOwner.startBgm('bgm:3','/bg03.ogg');
  let marks=0;const mark=f.c.audioOwner.markRoomTransition;
  f.c.audioOwner.markRoomTransition=(...args)=>{marks++;return mark(...args);};
  f.set(1000);assert.equal(f.c.openSecondary('options'),true);
  assert.deepEqual(f.at(1000),['stop','free']);
  assert.equal(marks,0);assert.equal(f.c.bgmEnabled,true);
  f.set(1050);f.c.ensureTrack('bgm:3',1,{retry:true});
  assert.deepEqual(f.at(1050),['load','play']);
});
