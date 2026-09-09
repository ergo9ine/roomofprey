// Controlled actual host functions: clock/paint boundaries, not an APK replay.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {extractHostFunctions} from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import {createStartupSplash,splashTickDue,SPLASH_CADENCE_MS,SPLASH_COUNTER_LIMIT} from '../src/ui/native-startup-splash.js';
import {TITLE_FRAME_COUNT,titleLayout} from '../src/render/title.js';
const actual=extractHostFunctions(readFileSync(new URL('../src/app.js',import.meta.url),'utf8'),
 ['paintStartupLoader','commitSplashPaint','splashOwnerTick','handoffSplashToTitle','drawTitle','frameLoop','nextTickAnchor','gameTouchClock','nativeTitleDismissOwnsInput','processNativeTitleDismiss','nativeTitleContinueOwnsInput','processNativeTitleContinue']).source;
function fixture(pack=1,start=100000){
 let now=start,live=true;const calls=[],pending=[],control={failCompose:false,failPresent:false,retireOnCompose:false,surface:null,titlePaints:[],titleResult:'painted',gateLive:true,onRender:null,menuPaints:0,rankingPaints:0};
 const splash=createStartupSplash({token:1});
 const c=vm.createContext({GAME_PACK:{id:pack},request:1,screen:'splash',splash,splashArt:{ea:{},mobile:{}},splashTitleReady:false,
  lastSplashTick:0,lastTick:0,lastPlaytimeTick:0,appHidden:false,SPLASH_CADENCE_MS,SPLASH_COUNTER_LIMIT,splashTickDue,
  gameFrame:0,titleFrame:0,titleMenu:null,titleMount:null,rankingOverlay:null,pendingNativeTitleDismiss:null,pendingNativeTitleContinue:null,TITLE_CADENCE_MS:50,TITLE_FRAME_COUNT,gate:{isCurrent:token=>control.gateLive&&token===1},
  manifest:{},singleImage:()=>({src:'title',format:'png'}),childItems:()=>[],titleLayout,titleOps:phase=>[{phase}],
  paintTitleMenuOverlay:async()=>{control.menuPaints++;},
  paintRankingOverlay:async()=>{control.rankingPaints++;},
  startBtn:{disabled:true},INSPECT:false,lastPanelSig:null,notify(){},syncChrome(){},
  performance:{now:()=>now},Date:{now:()=>now},document:{},canvas:{width:240,height:400},requestAnimationFrame:()=>1,
  splashLive:token=>live&&token===1,
  composeStartupSplashFrame:()=>{if(control.failCompose)throw new Error('compose failed');if(control.retireOnCompose)live=false;return {};},
  renderer:{invalidate(){},present(){},async render(state){
   const phase=state.ops[0].phase;control.titlePaints.push(phase);
   if(control.onRender)await control.onRender();
   if(control.titleResult==='painted')control.surface='title-'+phase;
   return control.titleResult;
  },ctx:{save(){},restore(){},fillRect(x,y,w,h){assert.deepEqual([x,y,w,h],[0,0,240,400]);assert.equal(this.fillStyle,'#000000');control.surface='loader-black';},drawImage(){if(control.failPresent)throw new Error('present failed');calls.push(splash.counter);control.surface='splash-'+splash.counter;}}},
  reportError:error=>{throw error;}});
 c.buildTitleMenu=()=>{c.titleMenu={state:{view:'title'}};};
 vm.runInContext(actual,c);
 const draw=c.drawTitle;c.drawTitle=(...args)=>{const result=draw(...args);pending.push(result);return result;};
 return {c,splash,calls,control,flush:()=>Promise.all(pending.splice(0)),set:time=>{now=time;},paint:()=>c.commitSplashPaint(1),tick:time=>{now=time;c.frameLoop(time);},stale:()=>{live=false;}};
}
for(const origin of [0,100000])test(`startup loader2/3 finishes on two Process ticks before HandsOn at ${origin}`,()=>{
 const f=fixture(1,origin);f.splash.loadWhat=2;f.c.lastSplashTick=origin;f.c.splashTitleReady=true;
 assert.equal(f.c.paintStartupLoader(1),'painted');assert.equal(f.control.surface,'loader-black');
 assert.equal(f.paint(),'not-ready');assert.equal(f.splash.presented,false);
 f.tick(origin+55);assert.equal(f.splash.loadWhat,3);assert.equal(f.c.gameFrame,1);assert.equal(f.control.surface,'loader-black');assert.deepEqual(f.calls,[]);
 f.tick(origin+110);assert.equal(f.splash.loadWhat,0);assert.equal(f.c.gameFrame,0);assert.equal(f.splash.counter,0);assert.equal(f.control.surface,'splash-0');
 f.tick(origin+165);assert.equal(f.splash.counter,1);
});
test('startup title loading keeps NullKey owner and black frame until its asset stage can finish',()=>{
 const f=fixture();f.splash.loadWhat=2;f.c.lastSplashTick=100000;
 f.tick(100055);f.tick(100110);assert.equal(f.splash.loadWhat,3);assert.equal(f.splash.presented,false);
 assert.equal(f.control.surface,'loader-black');assert.equal(f.c.screen,'splash');
 f.c.splashTitleReady=true;f.tick(100165);assert.equal(f.splash.loadWhat,0);assert.deepEqual(f.calls,[0]);
});
for(const anchor of [0,100000])for(const delta of [40,41,49,50,55])test(`first accepted paint at ${anchor} anchors actual RAF delta ${delta}`,()=>{
 const f=fixture(1,anchor);assert.equal(f.paint(),'painted');assert.equal(f.c.lastSplashTick,anchor);
 f.tick(anchor+delta);assert.equal(f.splash.counter,delta<50?0:1);assert.equal(f.calls.length,delta<50?1:2);
});
test('late preflight starts at its first successful paint, not earlier unpainted RAFs',()=>{
 const f=fixture();f.c.splashArt=null;f.tick(100055);f.tick(100110);assert.equal(f.splash.counter,0);
 f.set(100200);f.c.splashArt={ea:{},mobile:{}};assert.equal(f.paint(),'painted');assert.equal(f.c.lastSplashTick,100200);
 f.tick(100249);assert.equal(f.splash.counter,0);f.tick(100250);assert.equal(f.splash.counter,1);
});
for(const failure of ['failCompose','failPresent','retireOnCompose'])test(`failed/stale initial ${failure} cannot start the splash cadence`,()=>{
 const f=fixture();f.control[failure]=true;assert.equal(f.paint(),'stale');assert.equal(f.splash.presented,false);assert.equal(f.c.lastSplashTick,0);
});
test('a stale owner before composition cannot start the splash cadence',()=>{
 const f=fixture();f.stale();assert.equal(f.paint(),'not-ready');assert.equal(f.splash.presented,false);assert.equal(f.c.lastSplashTick,0);
});
test('repainting the same accepted splash does not move its first cadence anchor',()=>{
 const f=fixture();f.paint();f.set(100040);f.paint();assert.equal(f.c.lastSplashTick,100000);
 f.tick(100050);assert.equal(f.splash.counter,1);assert.equal(f.c.lastSplashTick,100050);
 f.set(100090);f.paint();assert.equal(f.c.lastSplashTick,100050);
});
for(const pack of [2,3,4,5,6])test(`Pack${pack} retains first-RAF anchor behavior`,()=>{
 const f=fixture(pack);f.paint();assert.equal(f.c.lastSplashTick,0);f.tick(100055);
 assert.equal(f.c.lastSplashTick,100055);assert.equal(f.splash.counter,0);f.tick(100105);assert.equal(f.splash.counter,1);
});

test('handoff retains the final accepted splash and first paints phase0 at the next due RAF',async()=>{
 const f=fixture();f.paint();f.c.splashTitleReady=true;
 for(let tick=1;tick<=51;tick++)f.tick(100000+tick*50);
 assert.equal(f.splash.retired,true);assert.equal(f.c.splash,null);assert.equal(f.c.screen,'title');
 assert.equal(f.c.titleFrame,0);assert.equal(f.c.lastTick,102550);assert.equal(f.control.surface,'splash-51');assert.deepEqual(f.control.titlePaints,[]);
 f.tick(102599);assert.equal(f.c.titleFrame,0);assert.equal(f.control.surface,'splash-51');
 f.tick(102600);assert.equal(f.c.titleFrame,0);await f.flush();
 assert.equal(f.c.titleFrame,1);assert.equal(f.control.surface,'title-0');assert.deepEqual(f.control.titlePaints,[0]);
});

test('handoff from origin zero preserves 51 real ticks and the next phase0 RAF',async()=>{
 const f=fixture(1,0);f.paint();f.c.splashTitleReady=true;
 for(let tick=1;tick<=51;tick++)f.tick(tick*50);
 assert.equal(f.c.screen,'title');assert.equal(f.c.lastTick,2550);assert.equal(f.control.surface,'splash-51');
 f.tick(2599);assert.equal(f.c.titleFrame,0);f.tick(2600);await f.flush();
 assert.equal(f.c.titleFrame,1);assert.deepEqual(f.control.titlePaints,[0]);
});

test('handoff waits for title preflight while keeping the final splash visible',()=>{
 const f=fixture();f.paint();
 for(let tick=1;tick<=51;tick++)f.tick(100000+tick*50);
 assert.equal(f.c.screen,'splash');assert.equal(f.splash.counter,51);assert.equal(f.control.surface,'splash-51');assert.deepEqual(f.control.titlePaints,[]);
 f.c.splashTitleReady=true;f.tick(102600);assert.equal(f.c.screen,'title');assert.equal(f.control.surface,'splash-52');assert.deepEqual(f.control.titlePaints,[]);
});

test('handoff rejects a stale accepted splash owner without creating or painting title',()=>{
 const f=fixture();f.paint();for(let tick=1;tick<=51;tick++){f.splash.advance();f.paint();}
 f.c.splashTitleReady=true;f.stale();assert.equal(f.c.handoffSplashToTitle(1),false);
 assert.equal(f.c.screen,'splash');assert.equal(f.splash.retired,false);assert.deepEqual(f.control.titlePaints,[]);
});

test('handoff preserves Pack2 immediate title painting and legacy next-RAF anchor',async()=>{
 const f=fixture(2);f.paint();f.c.splashTitleReady=true;
 for(let tick=1;tick<=51;tick++){f.splash.advance();f.paint();}
 assert.equal(f.c.handoffSplashToTitle(1),true);await Promise.resolve();
 assert.equal(f.c.lastTick,0);assert.equal(f.control.surface,'title-0');assert.deepEqual(f.control.titlePaints,[0]);
 f.tick(100055);assert.equal(f.c.titleFrame,0);f.tick(100105);assert.equal(f.c.titleFrame,1);
});

test('title animation advances only after actual drawTitle accepts a painted receipt',async()=>{
 const f=fixture();f.c.screen='title';let release;f.control.onRender=()=>new Promise(resolve=>{release=resolve;});
 const paint=f.c.drawTitle(1);assert.equal(f.c.titleFrame,0);assert.deepEqual(f.control.titlePaints,[0]);
 release();await paint;assert.equal(f.c.titleFrame,1);
});
for(const result of ['stale',null])test(`title animation does not advance after a ${result} renderer receipt`,async()=>{
 const f=fixture();f.c.screen='title';f.control.titleResult=result;await f.c.drawTitle(1);assert.equal(f.c.titleFrame,0);
});
test('title animation does not advance when actual renderer rejects',async()=>{
 const f=fixture();f.c.screen='title';f.control.onRender=()=>{throw new Error('title paint failed');};
 await assert.rejects(f.c.drawTitle(1),/title paint failed/);assert.equal(f.c.titleFrame,0);
});
for(const change of ['token','screen'])test(`title animation does not advance when ${change} changes during paint`,async()=>{
 const f=fixture();f.c.screen='title';f.control.onRender=()=>{if(change==='token')f.control.gateLive=false;else f.c.screen='game';};
 await f.c.drawTitle(1);assert.equal(f.c.titleFrame,0);
});
test('title animation is not advanced while main menu owns scheduled renders',async()=>{
 const f=fixture();f.c.screen='title';f.c.lastTick=100000;f.c.titleFrame=7;f.c.titleMenu={state:{view:'main'}};
 f.tick(100050);await Promise.resolve();assert.equal(f.c.titleFrame,7);assert.equal(f.control.menuPaints,1);assert.deepEqual(f.control.titlePaints,[]);
});

for(const [netState,needsSummaryPaint] of [[5,false],[0,true]])test(`pending ranking page ${netState} owns the due title render`,async()=>{
 // MainFrame_Render 0x4e3d8..0x4e3e0 dispatches the installed Render.
 // NetMenu_Render 0x5935c..0x59364 reads rank data, selects page0, then
 // finishes the loading paint at 0x58be8; summary belongs to the next Render.
 const f=fixture();f.c.screen='title';f.c.lastTick=100000;f.c.titleFrame=7;f.c.titleMenu={state:{view:'main'}};
 f.c.rankingOverlay={controller:{state:{netState}},needsSummaryPaint};
 f.tick(100049);assert.equal(f.control.rankingPaints,0);
 f.tick(100050);await Promise.resolve();
 assert.equal(f.control.rankingPaints,1);assert.equal(f.control.menuPaints,0);
 assert.equal(f.c.titleFrame,7);assert.deepEqual(f.control.titlePaints,[]);
});
test('title animation wraps after accepting phase40 and next paints phase0',async()=>{
 const f=fixture();f.c.screen='title';f.c.titleFrame=40;
 await f.c.drawTitle(1);assert.equal(f.c.titleFrame,0);await f.c.drawTitle(1);
 assert.deepEqual(f.control.titlePaints,[40,0]);assert.equal(f.c.titleFrame,1);
});
for(const pack of [2,3,4,5,6])test(`title animation Pack${pack} preserves pre-render scheduled increment`,async()=>{
 const f=fixture(pack);f.c.screen='title';f.c.lastTick=100000;f.tick(100050);
 assert.equal(f.c.titleFrame,1);await Promise.resolve();assert.equal(f.c.titleFrame,1);assert.deepEqual(f.control.titlePaints,[1]);
});
