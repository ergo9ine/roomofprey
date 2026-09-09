// Actual host/controller boundaries. Native burst evidence lives under title-loader4-20261004-v1.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import { installHostInputState } from './helpers/host-input-source.js';
import {createNativeTitleMenu,mountNativeTitleMenu} from '../src/ui/native-title-menu.js';
import {Renderer} from '../src/render/renderer.js';
import {extractHostFunctions} from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
const source=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
const actual=extractHostFunctions(source,[
 'nativeTitleDismissOwnsInput','reserveNativeTitleDismiss','processNativeTitleDismiss',
 'nativeTitleContinueOwnsInput','reserveNativeTitleContinue','processNativeTitleContinue',
 'dispatchTitleKey','dispatchTitleTouch','handleTitleIntent','requestTitlePaint','paintTitleMenuOverlay',
 'desiredTrackKey','titleTrackKeyForView','syncTitleDestinationMusic','frameLoop','nextTickAnchor',
]).source;
const settle=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
function fixture(pack=1){
 let now=103410,live=true;const log=[],errors=[];
 const menu=createNativeTitleMenu({createdAt:102805,now:()=>now,hasCheckpoint:false,endings:[],deferTitleDismiss:pack===1,
  getProcessFrame:pack===1?()=>c.gameFrame:undefined});
 const c=vm.createContext({GAME_PACK:{id:pack},screen:'title',request:7,titleMenu:menu,pendingNativeTitleDismiss:null,pendingNativeTitleContinue:null,
  gameFrame:11,titleFrame:11,titleMount:null,TITLE_FRAME_COUNT:41,TITLE_CADENCE_MS:50,lastTick:103410,lastPlaytimeTick:103410,appHidden:false,
  rankingOverlay:null,exitOverlay:null,secondary:null,titlePaintBusy:false,titlePaintWanted:false,lastPanelSig:null,
  playingBgmKey:'bgm:8',bgmPlayOk:true,gate:{isCurrent:token=>live&&token===c.request},
  gameTouchClock:()=>now,
  renderer:{generation:0,invalidate:Renderer.prototype.invalidate,present(){}},audioOwner:{stopBgm(){log.push(['stop',now]);}},
  ensureTrack:(key,token)=>log.push(['music',now,key,token]),syncChrome(){},refreshTitleMount(){log.push(['mount',now]);},
  requestAnimationFrame(){},notify(){},reportError:error=>errors.push(error),
  buildTitleMenuPlan:state=>({owner:state.owner,revision:state.revision,view:state.view,anim:state.anim,ops:[]}),
  resolveTitleArt:()=>({}),prepareAndPaintMenu:async(_renderer,_art,plan)=>{log.push(['paint',now,plan.view,plan.anim]);return 'painted';},
  drawTitle:async()=>{log.push(['title-paint',now]);},
 });
 installHostInputState(c);
 vm.runInContext(actual,c);
 return {c,menu,log,errors,set:value=>{now=value;},stale:()=>{live=false;},
  async frame(value){now=value;c.frameLoop(value);await settle();assert.deepEqual(errors,[]);}};
}
// Approved ROP1-B109 (S16-03, round 9): TitleFrame_KeyPressed 0x5e208 and TitleFrame_Finalize 0x5e1dc stop and free BG08 before MenuFrame reloads it at 0x51f24; pack 1 keeps a live BG08 playing across title dismissal.
test('loader4 callback retains title and its last surface, keeps BG08 unstopped, and blocks rapid input',async()=>{
 const f=fixture();f.c.dispatchTitleKey('ok');await settle();
 assert.equal(f.c.nativeTitleDismissOwnsInput(),true);assert.equal(f.menu.state.view,'title');assert.equal(f.menu.state.mainSelected,0);
 assert.equal(f.c.lastTick,103410);assert.equal(f.c.renderer.generation,1);assert.equal(f.c.desiredTrackKey(),'bgm:8');
 assert.deepEqual(f.log.filter(x=>x[0]==='stop'),[]);assert.equal(f.log.some(x=>x[0]==='paint'||x[0]==='music'),false);
 for(const key of ['down','ok','up','any'])f.c.dispatchTitleKey(key);
 f.c.dispatchTitleTouch(120,150);await settle();
 assert.equal(f.menu.state.view,'title');assert.equal(f.menu.state.mainSelected,0);assert.equal(f.c.renderer.generation,1);
 assert.equal(f.log.filter(x=>x[0]==='stop').length,0);
});
test('loader4 is consumed only on next due Process then paints main0 once and accepts input',async()=>{
 const f=fixture();f.c.dispatchTitleKey('ok');await f.frame(103450);
 assert.equal(f.menu.state.view,'title');assert.equal(f.log.some(x=>x[0]==='paint'),false);
 await f.frame(103465);assert.equal(f.c.pendingNativeTitleDismiss,null);assert.equal(f.menu.state.view,'main');
 assert.equal(f.menu.state.mainSelected,0);assert.equal(f.menu.state.anim,1);assert.equal(f.c.titleFrame,11);
 assert.deepEqual(f.log.filter(x=>x[0]==='music'||x[0]==='paint'),[['music',103465,'bgm:8',7],['paint',103465,'main',0]]);
 f.c.dispatchTitleKey('down');assert.equal(f.menu.state.mainSelected,1);assert.equal(f.menu.state.anim,0);
 await f.frame(103520);assert.deepEqual(f.log.filter(x=>x[0]==='paint').map(x=>x.slice(1)),[[103465,'main',0],[103520,'main',0]]);
 assert.equal(f.log.filter(x=>x[0]==='music').length,1);
});
test('loader4 touch and mounted intent use the same pending owner without premature main controls',()=>{
 for(const route of ['touch','mounted']){
  const f=fixture();
  if(route==='touch')f.c.dispatchTitleTouch(120,200);
  else {const result=f.menu.pressKey('ok');assert.equal(result.changed,false);f.c.handleTitleIntent(result.intent);}
  assert.equal(f.menu.state.view,'title');assert.equal(f.c.nativeTitleDismissOwnsInput(),true);assert.equal(f.c.desiredTrackKey(),'bgm:8');
 }
});
for(const stale of ['request','controller','screen','gate'])test(`loader4 drops stale ${stale} owner without completing or starting music`,()=>{
 const f=fixture();f.c.dispatchTitleKey('ok');
 if(stale==='request')f.c.request++;
 if(stale==='controller')f.c.titleMenu=createNativeTitleMenu({hasCheckpoint:false,endings:[],deferTitleDismiss:true});
 if(stale==='screen')f.c.screen='game';
 if(stale==='gate')f.stale();
 assert.equal(f.c.processNativeTitleDismiss(),false);assert.equal(f.c.pendingNativeTitleDismiss,null);
 assert.equal(f.menu.state.view,'title');assert.equal(f.log.some(x=>x[0]==='music'||x[0]==='paint'),false);
});
test('loader4 controller completion is idempotent and resets main animation exactly once',()=>{
 const f=fixture();f.c.dispatchTitleKey('ok');assert.equal(f.c.processNativeTitleDismiss(),true);
 f.menu.pressKey('down');const revision=f.menu.state.revision;
 assert.equal(f.c.processNativeTitleDismiss(),false);assert.equal(f.menu.completeTitleDismiss().changed,false);
 assert.equal(f.menu.state.mainSelected,1);assert.equal(f.menu.state.revision,revision);
});
for(const pack of [2,3,4,5,6])test(`loader4 Pack${pack} preserves immediate title dismissal and repaint`,async()=>{
 const f=fixture(pack);f.c.dispatchTitleKey('ok');await settle();
 assert.equal(f.menu.state.view,'main');assert.equal(f.c.pendingNativeTitleDismiss,null);assert.equal(f.c.nativeTitleDismissOwnsInput(),false);
 // Legacy handleTitleIntent and dispatchTitleKey both request paint; its busy
 // drain paints the second frame. Keep that existing non-Pack1 behavior.
 assert.equal(f.log.filter(x=>x[0]==='music').length,1);assert.deepEqual(f.log.filter(x=>x[0]==='paint').map(x=>x[3]),[0,1]);
});

// Reuse the existing title DOM fixture, not a replacement mount implementation.
const domFixture=extractHostFunctions(readFileSync(new URL('./native-title-menu-state.test.js',import.meta.url),'utf8'),['fakeDocument']).source;
const mountHost=extractHostFunctions(source,['syncTitleLayer','titleSignature','refreshTitleMount']).source;
function mountedFixture(){
 const f=fixture();vm.runInContext(domFixture,f.c);const {doc}=f.c.fakeDocument(),layer=doc.createElement('div');
 Object.assign(f.c,{document:doc,ensureTitleLayer:()=>layer,mountNativeTitleMenu,titleMount:null,titleMountSig:null,lastTitleSuspended:false,
  console:{error:error=>f.errors.push(error)}});
 vm.runInContext(mountHost,f.c);f.c.syncTitleLayer();assert.deepEqual(f.errors,[]);
 return {...f,doc,layer};
}
const control=(node,id)=>node.getAttribute?.('data-control')===id?node:(node.children??[]).map(child=>control(child,id)).find(Boolean);
const key=(target,value)=>({key:value,target,repeat:false,preventDefault(){this.defaultPrevented=true;},stopPropagation(){this.cancelBubble=true;}});
for(const route of ['stage-key','native-click'])test(`loader4 actual mounted ${route} reserves once and pending button/key input remains inert`,()=>{
 const f=mountedFixture(),stage=f.c.titleMount.element,button=control(stage,'title-any');assert.ok(button);
 if(route==='stage-key')stage.dispatchKey(key(stage,'Enter'));else button.click();
 assert.equal(f.c.nativeTitleDismissOwnsInput(),true);assert.equal(f.menu.state.view,'title');
 button.click();stage.dispatchKey(key(stage,'ArrowDown'));stage.dispatchKey(key(stage,'Enter'));
 assert.equal(f.menu.state.view,'title');assert.equal(f.menu.state.mainSelected,0);assert.equal(f.log.filter(x=>x[0]==='stop').length,0);
 assert.equal(f.c.renderer.generation,1);assert.equal(f.log.some(x=>x[0]==='music'||x[0]==='paint'),false);
});
for(const replaced of ['controller','screen'])test(`loader4 detached mounted button cannot mutate or reserve a replacement ${replaced}`,()=>{
 const f=mountedFixture(),oldStage=f.c.titleMount.element,oldButton=control(oldStage,'title-any');
 f.c.titleMount.unmount();f.c.titleMount=null;
 if(replaced==='controller')f.c.titleMenu=createNativeTitleMenu({hasCheckpoint:false,endings:[],deferTitleDismiss:true});
 else f.c.screen='game';
 f.c.syncTitleLayer();oldButton.click();oldStage.dispatchKey(key(oldStage,'Enter'));
 assert.equal(f.c.pendingNativeTitleDismiss,null);assert.equal(f.menu.state.view,'title');assert.equal(f.c.titleMenu.state.view,'title');
 assert.equal(f.log.filter(x=>x[0]==='stop').length,0);assert.equal(f.c.renderer.generation,0);
});
