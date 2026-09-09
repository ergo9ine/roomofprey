// Controlled host fixture: actual shipped close/tick/frame scheduling and
// real GameSession. Device/paint seams are recorded, not a native/web replay
// or a framebuffer-parity certificate.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { createPack1NativeRandom } from '../src/game/native-random.js';
import { createNativeMenu } from '../src/ui/native-menu.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { extractRoomHost, loadRoomModules, makeRoomHost } from '../tools/rop-audit/rop1-room-effects-fast-audit.mjs';
import { readReviewedNative } from '../tools/rop-audit/rop1-minigame-fast-audit.mjs';

const root=resolve(import.meta.dirname,'..');
const source=readFileSync(resolve(root,'src/app.js'),'utf8');
const modules=await loadRoomModules(root);
const noop=()=>{};
function room() {
  const map={id:105,imageId:0,musicId:0,sprites:[],doors:[],zones:[],
    conditions:{chunks:[{id:0,hex:'01'}]},functions:{chunks:[{id:0,hex:''},{id:1,hex:''}]},strings:{entries:[]}};
  const session=new GameSession({mapsJson:{maps:[map]},spritesJson:{sprites:[]},
    imageDimensions:{0:{w:275,h:206}},nativeRandom:createPack1NativeRandom()});
  session.loadMap(105);session.drainEffects();return session;
}
function make(appSource=source) {
  const h=makeRoomHost(extractRoomHost(appSource),modules,275,206),c=h.ctx,session=room();
  let now=1000;const paints=[],steps=[];
  const menu=createNativeMenu();menu.open(0,{timerRunning:true});
  Object.assign(c,{session,request:1,lastSnap:session.snapshot(),nativeMenu:menu,screen:'game',
    paused:false,halt:false,appHidden:false,mg:null,secondary:null,miniLoaderOwner:null,
    pendingActions:[],menuRepaintWanted:null,lastGeometry:null,
    pendingNativeQuickSave:null,pendingNativeTitleReturn:null,quickSaveState:null,
    gameTickMs:55,lastTick:1000,lastPlaytimeTick:1000,lastMenuTick:1000,lastQuickRetry:0,playtimeMs:0,
    menuTickCount:0,MENU_CADENCE_MS:50,Date:{now:()=>now},requestAnimationFrame:noop,
    timerRun:{running:false,minutes:5,endsAt:0,remainingMs:12345},timerExpired:false,
    gate:{isCurrent:t=>t===c.request},paintOwner:{busy:()=>false},
    quickSaveOwnsInput:()=>false,frameErrorOwnsGameplay:()=>false,quickSaveRetryDue:()=>false,
    closeSecondary:()=>{c.secondary=null;},clearMenuDrafts:noop,syncChrome:noop,focusCanvas:noop,
    resetOverviewPresentation:noop,armedCombineSlot:null,transferDraft:null,
    ensureNativeMenuLayer:()=>null,minimapController:{isOpen:()=>false,isPainting:()=>false,repaint:noop},
    renderer:{invalidate:noop},revalidateMenuOwnership:noop,
    renderGame:async()=>{paints.push({clock:now,remaining:c.timerRemainingMs(),running:c.timerRun.running});},
    pauseWithBoundary:e=>{throw e;},reportError:e=>{throw e;},
  });
  vm.runInContext(extractHostFunctions(appSource,[
    'closeNativeMenu','closeNativeMenuSilent','commitNativeMenuOpen','pauseTimer','timerRemainingMs',
    'shouldResumeTimer','resumeTimer','tickTimer','nextTickAnchor','frameLoop',
    'gameTouchClock','pendingQuickSaveIsCurrent','nativeTitleReturnOwnsInput','processNativeTitleReturn',
  ]).source,c);
  const tick=session.tick.bind(session);
  session.tick=()=>{steps.push({clock:now,running:c.timerRun.running,remaining:c.timerRemainingMs()});return tick();};
  assert.equal(c.isRoomIdle(session.snapshot()),true);
  return {c,session,menu,paints,steps,setTime:t=>{now=t;},frame:t=>{now=t;c.frameLoop(t);}};
}
const paused=(h,ms=12345)=>{assert.equal(h.c.timerRun.running,false);assert.equal(h.c.timerRemainingMs(),ms);};

test('original room Process resumes paused gas before key/player/event processing',()=>{
  const n=readReviewedNative(readFileSync(resolve(root,'.analysis/rop4/native/libroomofprey1.arm32')));
  const b=n.read(0x3dd60,144);
  assert.equal(createHash('sha256').update(b).digest('hex'),'af276d6c1892857e0ec59d8b22900935ec112703b05a67692d56502aac8159cf');
  assert.equal(n.read(0x3dde4,4).readUInt32LE(),0xe3a00000);
  const branch=at=>{const w=n.read(at,4).readUInt32LE();return at+8+((w<<8)>>8)*4;};
  assert.equal(branch(0x3dde8),0x3d0cc);
  assert.equal(branch(0x3ddec),0x3dd74);
  assert.equal(branch(0x3dd84),0x3d784,'room key processing is after the resume branch');
});
test('actual menu close holds gas through input, under-cadence RAF, and resumes at the next due Process',()=>{
  const h=make();assert.equal(h.c.closeNativeMenu(),true);paused(h);
  assert.equal(h.paints.length,0,'close callback preserves the notebook surface');
  h.frame(1049);paused(h);assert.equal(h.steps.length,0);assert.equal(h.paints.length,0);
  h.frame(1050);assert.equal(h.steps.length,1);assert.equal(h.steps[0].running,true);
  assert.equal(h.steps[0].remaining,12345,'resume occurs at Process start, before VM.tick');
  assert.equal(h.paints.length,1);assert.equal(h.paints[0].remaining,12345);
  assert.equal(h.c.timerRun.endsAt,1050+12345);
  h.frame(1105);assert.equal(h.c.timerRemainingMs(),12290);
});

test('menu counters follow original MainFrame wrap after 1001 during continuous menu ownership',()=>{
  const h=make();h.c.gameFrame=0;const counters=[];
  for(let tick=1;tick<=1004;tick++){
    h.frame(1000+50*tick);
    if(tick>=999)counters.push(h.c.gameFrame);
  }
  assert.deepEqual(counters,[999,1000,1001,0,1,2]);
  assert.equal(h.c.menuTickCount,1004);
  assert.equal(h.steps.length,0,'menu frames do not borrow room Process');
  paused(h);
});

test('mid-menu close preserves the outstanding menu deadline despite a later RAF',()=>{
  const h=make();h.frame(1050);h.frame(1060);h.setTime(1070);
  h.c.closeNativeMenu();paused(h);
  assert.equal(h.c.lastTick+h.c.gameTickMs,1100);
  const before=h.paints.length;
  h.frame(1099);assert.equal(h.steps.length,0);assert.equal(h.paints.length,before);paused(h);
  h.frame(1100);assert.equal(h.steps.length,1);
  assert.deepEqual(h.steps[0],{clock:1100,running:true,remaining:12345});
  assert.equal(h.paints.length,before+1);
});

test('actual menu entry anchors its pending callback before the first menu tick',()=>{
  const h=make();h.menu.close(false);h.setTime(1070);
  h.c.commitNativeMenuOpen(0,false,false);
  assert.equal(h.c.lastMenuTick,1070);
  h.frame(1075);assert.equal(h.c.menuTickCount,0);
  h.setTime(1080);h.c.closeNativeMenu();
  assert.equal(h.c.lastTick+h.c.gameTickMs,1120);
  h.frame(1119);assert.equal(h.steps.length,0);paused(h);
  h.frame(1120);assert.equal(h.steps.length,1);assert.equal(h.steps[0].remaining,12345);
});
test('room-idle Process resumes before an actual same-tick VM event transition',()=>{
  const h=make();h.c.closeNativeMenu();
  const tick=h.session.tick.bind(h.session);let atTick;
  h.session.tick=()=>{atTick={running:h.c.timerRun.running,remaining:h.c.timerRemainingMs()};
    const result=tick();h.session.wait='select';h.session.pendingSelect={id:1};return result;};
  // Stop after the actual post-tick current-session guard, not by inventing
  // an event render. The timer must already be running at the VM boundary.
  const effects=h.c.processEffects;h.c.processEffects=(fx,t)=>{effects(fx,t);h.c.request=2;};
  h.setTime(1055);h.c.gameStep(1);
  assert.deepEqual(atTick,{running:true,remaining:12345});
});
for(const [name,block] of [
  ['host pause',h=>{h.c.paused=true;}],
  ['notebook reopened',h=>{h.menu.open(0,{timerRunning:false});}],
  ['secondary modal',h=>{h.c.secondary={kind:'char'};}],
  ['minimap',h=>{h.c.minimapController={isOpen:()=>true,isPainting:()=>false,repaint:noop};}],
  ['quicksave',h=>{h.c.quickSaveOwnsInput=()=>true;}],
  ['save recovery error',h=>{h.c.frameErrorOwnsGameplay=()=>true;}],
  ['minigame instructions',h=>{h.c.mg={miniPaused:true};h.c.checkMiniRoomExpiry=noop;}],
]) test(`closed-menu pending room timer remains paused under ${name}`,()=>{
  const h=make();h.c.closeNativeMenu();block(h);h.frame(1055);paused(h);
});
test('choice reference return retains gas pause across the following EventMgr tick',()=>{
  const h=make();h.session.wait='select';h.session.pendingSelect={id:9};
  h.c.closeNativeMenu();paused(h);h.setTime(1055);
  // Ownership/render seams are neutral for this isolated choice fixture.
  h.session.tick=noop;h.c.syncChoiceOwner=()=>null;h.c.tickDialogueReveal=noop;
  h.c.gameStep(1);
  // EventMgr_OnMsgEvent0x37810 installs Null Process, so returning to
  // this choice cannot run GameFrame_Process0x3dde4 or resume its clock.
  assert.equal(h.c.timerRun.running,false);
  assert.equal(h.c.timerRun.remainingMs,12345);
});
test('stale tick token never resumes old closed-menu gas after request replacement',()=>{
  const h=make();h.c.closeNativeMenu();h.c.request=2;h.setTime(1055);h.c.gameStep(1);
  paused(h);assert.equal(h.steps.length,0);
});
test('session replacement during actual Process leaves a replacement timer untouched',()=>{
  const h=make();h.c.closeNativeMenu();const replacement=room();
  const tick=h.session.tick.bind(h.session);
  h.session.tick=()=>{const result=tick();h.c.session=replacement;
    h.c.timerRun={running:false,minutes:0,endsAt:0,remainingMs:0};return result;};
  h.setTime(1055);h.c.gameStep(1);paused(h,0);
  assert.equal(h.c.session,replacement);assert.equal(h.paints.length,0,'neither close input nor stale Process renders after replacement');
});
test('disabled zero gas and silent lifecycle close stay disabled/paused',()=>{
  for(const remaining of [0,12345]){const h=make();h.c.timerRun.remainingMs=remaining;
    assert.equal(h.c.closeNativeMenuSilent(),true);paused(h,remaining);assert.equal(h.paints.length,0);}
  const h=make();h.c.timerRun={running:false,minutes:0,endsAt:0,remainingMs:0};
  h.c.closeNativeMenu();h.frame(1055);paused(h,0);
});
for(const pack of [2,3,4]) test(`shared host Pack${pack} preserves immediate normal-menu return resume`,()=>{
  const h=make();h.session.gamePack={...h.session.gamePack,id:pack};
  h.c.closeNativeMenu();assert.equal(h.c.timerRun.running,true);assert.equal(h.c.timerRun.endsAt,13345);
  h.setTime(1055);assert.equal(h.c.timerRemainingMs(),12290);
});
test('negative control input-time resume consumes one forbidden50ms before first room Process',()=>{
  const needle='  nativeMenu.close(true);';assert.equal(source.split(needle).length,2);
  const h=make(source.replace(needle,needle+'\n  resumeTimer();'));
  h.c.closeNativeMenu();assert.equal(h.c.timerRun.running,true);h.frame(1050);
  assert.equal(h.steps[0].remaining,12295,'regression detector uses actual shipped functions with only the bad resume reintroduced');
});
