import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
import { appSource, hostContext, settle } from './helpers/s07-host.js';
import { createNativeTitleMenu } from '../src/ui/native-title-menu.js';

function fixture(pack=1, view='main') {
  const players=[],events=[];
  const titleMenu=createNativeTitleMenu({endings:[1]});
  if(view!=='title'){titleMenu.skipTitleGate();titleMenu.pressKey('ok');}
  if(['new','confirm','delete-notice','endings','ending-detail'].includes(view)) titleMenu.pressKey('ok');
  if(['confirm','delete-notice'].includes(view)) titleMenu.pressKey('ok');
  if(view==='delete-notice') titleMenu.showDeleteNotice('삭제완료');
  if(['endings','ending-detail'].includes(view)){titleMenu.pressKey('up');titleMenu.pressKey('ok');}
  if(view==='ending-detail'){titleMenu.pressKey('right');titleMenu.pressKey('ok');}
  const c=hostContext(['createAudioGuard','isAutoplayBlockError','releaseAudioElement','mediaErrorOf',
    'createAudioOwner','ensureTrack','desiredTrackKey','titleTrackKeyForView','syncTitleDestinationMusic','unlockAudio','drawTitle','frameLoop','nextTickAnchor'], {
    GAME_PACK:{id:pack},screen:'title',request:7,titleMenu,session:null,lastSnap:null,mg:null,paused:false,
    muted:false,bgmEnabled:true,playingBgmKey:null,bgmPlayOk:false,manifest:{},bgmAudio:()=>({src:'bgm8.ogg'}),
    gate:{isCurrent:token=>token===7},nativeTitleDismissOwnsInput:()=>false,isOptionsAudioHeld:()=>false,
    notify(){},pauseTimerForAppHide(){},resumeTimerAfterAppShow(){},pack1HostBoundary:null,
    retainedNativePlaytimePaused:false,retainedNativePlaytimeAnchor:0,pendingCheckpointPlaytimeResume:null,
    lastPlaytimeTick:0,gameTouchClock:()=>c.now,performance:{now:()=>c.now},now:1000,
    appHidden:false,lastTick:1000,gameFrame:12,TITLE_CADENCE_MS:50,titleMount:null,
    rankingOverlay:null,exitOverlay:null,secondary:view==='help'?{kind:'help',phase:'nogame'}:null,
    processNativeTitleContinue:()=>false,processNativeTitleDismiss(){},requestAnimationFrame(){},
    paintTitleMenuOverlay:async()=>{events.push('render','present');return 'painted';},
    reportError(error){throw error;},
    titleFrame:0,TITLE_FRAME_COUNT:41,singleImage:()=>({src:'image',format:'png'}),childItems:()=>[],
    titleLayout:{background:{}},titleOps:()=>[],renderer:{render:async()=> 'painted',present(){}},
  });
  c.audioOwner=c.createAudioOwner({noticeSeqOf:()=>0,createPlayer(src){
    const player={src,currentTime:0,paused:true,
      play(){this.paused=false;events.push('play');return Promise.resolve();},
      pause(){this.paused=true;events.push('pause');},removeAttribute(){this.src='';events.push('release');},load(){}};
    players.push(player);return player;
  }});
  const start=appSource.indexOf('let bgmHiddenLive = false;');
  const arrow=name=>{
    const begin=appSource.indexOf(`const ${name} = () => {`,start);
    const end=appSource.indexOf('\n  };',begin);
    assert.ok(begin>=0 && end>begin);
    return appSource.slice(appSource.indexOf('() => {',begin),end+4);
  };
  // Keep the production lexical names: the lifecycle callbacks share the
  // onAppHidden.delivered latch (MainFrame_ShowNotify 0x4e234).
  vm.runInContext(`let bgmHiddenLive=false;
    const onAppHidden=${arrow('onAppHidden')};
    const onAppVisible=${arrow('onAppVisible')};
    globalThis.hide=onAppHidden; globalThis.show=onAppVisible;`,c);
  return {c,players,events};
}

// MainFrame_ShowNotify0x4e254 invokes the owner Show callback, then ResumeSound.
// Null-Show menus cannot recreate a released DEX MediaPlayer (0x3beac..0x3bece).
// timerCB0x568c8 calls CheckPlayBGM0x5cabc -> CheckAndPlayBGM0x5c9f0 AFTER flush.
// StopBgmSound0x5c608 clears _bBgmPlaying; 0x5ca54 calls PlayBgmSound, whose
// 0x5c718 -> MC_mdaPlay0x62b9c requests clipPlayMusic. DEX playMusic0x3bc46
// constructs another MediaPlayer and 0x3bc8a starts it after failed resume.
test('S07-07: actual ARM timer audio service restarts the released player once',()=>{
  // CheckPlayBGM (0x5cabc -> CheckAndPlayBGM 0x5c9f0), without shell setup or a root cwd.
  const env={...process.env};
  delete env.PYTHONPATH;
  const output=execFileSync(process.execPath,['../../scripts/run-python.mjs','s07-native-resume.py'],
    {cwd:new URL('helpers/',import.meta.url),env,encoding:'utf8',timeout:120000});
  const {trace,entryService}=JSON.parse(output);
  assert.equal(trace[1].player,false);
  assert.deepEqual(trace[1].events.at(-1),{call:'clipResumeMusic',result:-1});
  assert.equal(trace[2].player,true);
  assert.deepEqual(trace[2].events.at(-1),{call:'clipPlayMusic',handle:123,repeat:1,recreatesReleasedPlayer:true});
  assert.equal(trace[3].events.filter(event=>event.call==='clipPlayMusic').length,1);
  assert.equal(entryService.player,true,'the freshly installed title clip also starts in the callback audio service');
});

test('S07-07 / S07-02: main menu resumes held BG08 inside Show and repeated gestures/frames coalesce', async()=>{
  const h=fixture();h.c.ensureTrack('bgm:8',7);await settle();
  assert.equal(h.players.length,1);assert.equal(h.c.audioOwner.snapshot().ok,true);
  h.players[0].currentTime=12.5;h.c.hide();h.c.hide();h.c.show();h.c.show();await settle();
  // Approved ROP1-B95 (S16-02) + S07-02: MainFrame_ShowNotify 0x4e280 tail-calls
  // ResumeSound 0x5c3c8 -> AudioBridge.resumeMusic 0x3be9c, resuming the held
  // player inside Show before any timerCB flush.
  assert.equal(h.players.length,1);
  assert.equal(h.players[0].paused,false);
  assert.equal(h.players[0].currentTime,12.5);
  assert.equal(h.events.includes('present'),false);
  assert.equal(h.events.filter(x=>x==='play').length,2);
  h.c.unlockAudio();h.c.unlockAudio();await settle();
  h.c.now=1041;h.c.frameLoop(h.c.now);await settle();
  assert.equal(h.players.length,1);
  assert.equal(h.events.filter(x=>x==='play').length,2);
  assert.equal(h.players[0].src,'bgm8.ogg');
  assert.equal(h.players[0].currentTime,12.5);
  assert.equal(h.players[0].paused,false);
  assert.ok(h.events.lastIndexOf('play')<h.events.indexOf('present'));
});

for(const view of ['new','confirm','delete-notice','help','ending-detail']) {
  test(`S07-07 / S07-02: Null-Show ${view} resumes held BG08 inside MainFrame_ShowNotify tail`,async()=>{
    const h=fixture(1,view);h.c.ensureTrack('bgm:8',7);await settle();
    h.players[0].currentTime=9;
    h.c.hide();h.c.show();await settle();
    // S07-02: the leaf's Null Show callback cannot suppress MainFrame_ShowNotify
    // 0x4e280 -> ResumeSound 0x5c3c8 on the B95-held player.
    assert.equal(h.players.length,1);
    assert.equal(h.players[0].currentTime,9);
    assert.equal(h.players[0].paused,false);
    assert.equal(h.events.includes('present'),false);
    h.c.now=1041;h.c.frameLoop(h.c.now);await settle();
    assert.equal(h.players.length,1);
    assert.ok(h.events.lastIndexOf('play')<h.events.indexOf('present'));
    h.c.now=1082;h.c.frameLoop(h.c.now);await settle();
    assert.equal(h.players.length,1);
  });
}

// Approved ROP1-B133 (S21-V01): period-50 title waits for deadline 1050 (not deadline-9 at 1041).
// timerCB 0x568c8 CheckPlayBGM runs after flush; stale Render cannot restart the released player early.
test('S07-07/B133: a released player waits for a successful flush; an in-flight or stale menu Render cannot restart it early',async()=>{
  const h=fixture();h.c.ensureTrack('bgm:8',7);await settle();
  // Simulate an actually-released player at Show (AudioBridge.resumeMusic 0x3becc -> -1).
  h.c.hide();h.c.audioOwner.pauseBgm();h.c.show();
  let finish;
  h.c.paintTitleMenuOverlay=()=>new Promise(resolve=>{finish=resolve;});
  h.c.now=1050;h.c.frameLoop(h.c.now);await settle();
  assert.equal(h.players.length,1);
  finish('stale');await settle();assert.equal(h.players.length,1);
  h.c.paintTitleMenuOverlay=async()=>{h.events.push('present');return 'painted';};
  h.c.now=1091;h.c.frameLoop(h.c.now);await settle();
  assert.equal(h.players.length,2);
  assert.equal(h.players[1].paused,false);
  assert.equal(h.players[1].src,'bgm8.ogg');
});

test('S07-07: ending grid ShowNotifySM keeps immediate replay; ranking stays silent',async()=>{
  const h=fixture(1,'endings');h.c.ensureTrack('bgm:8',7);await settle();
  h.players[0].currentTime=4;
  h.c.hide();h.c.show();await settle();
  assert.equal(h.players.length,1);
  assert.equal(h.players[0].currentTime,4);
  assert.equal(h.players[0].paused,false);
  assert.equal(h.events.includes('present'),false);
  h.c.titleMenu.pressKey('back');h.c.titleMenu.pressKey('back');
  h.c.audioOwner.stopBgm();h.c.playingBgmKey='stop';h.c.rankingOverlay={};
  h.c.unlockAudio();h.c.hide();h.c.show();await settle();
  assert.equal(h.players.length,1);
  assert.equal(h.players[0].src,'');
});

test('S07-V02: Pack2 retains the existing visibility audio recovery',async()=>{
  const h=fixture(2);h.c.ensureTrack('bgm:8',7);await settle();h.c.hide();h.c.show();await settle();
  assert.equal(h.players.length,2);
});
