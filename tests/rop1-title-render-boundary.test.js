import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import { installHostInputState } from './helpers/host-input-source.js';
import {parse} from 'espree';
import {createNativeTitleMenu} from '../src/ui/native-title-menu.js';
import {Renderer} from '../src/render/renderer.js';
import {rgb565Of} from '../src/resources/assets.js';
import {createSoftwareCanvas} from '../tools/rop-audit/rop1-cpu-render-harness.mjs';

// Original ARM counter observations: _mainSprite+12 in menu-current v3.
// Enter 0 -> render 1; down resets 0 -> render 1; a no-game options leaf
// freezes 1; closing it retains 1 until the next render advances to 2.
// These host boundary regressions do not substitute for the actual pixel run.
const source=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
const names=new Set(['requestTitlePaint','paintTitleMenuOverlay','dispatchTitleKey','handleTitleIntent','frameLoop','secondaryCloseReason','nativeTitleDismissOwnsInput','reserveNativeTitleDismiss','processNativeTitleDismiss']);
for(const name of ['nativeTitleContinueOwnsInput','reserveNativeTitleContinue','processNativeTitleContinue'])names.add(name);
const ast=parse(source,{ecmaVersion:'latest',sourceType:'module',range:true});
const bodies=ast.body.map(node=>node.type==='ExportNamedDeclaration'?node.declaration:node)
  .filter(node=>node?.type==='FunctionDeclaration'&&names.has(node.id.name));
assert.equal(bodies.length,names.size);
const extracted=bodies.map(node=>source.slice(...node.range)).join('\n');
const settle=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};

function harness(pack=1){
  let clock=100000;
  const titleMenu=createNativeTitleMenu({hasCheckpoint:false,endings:[],deferTitleDismiss:pack===1});titleMenu.skipTitleGate();
  const paints=[],paintOptions=[],errors=[];
  const c={GAME_PACK:{id:pack},screen:'title',titleMenu,pendingNativeTitleDismiss:null,pendingNativeTitleContinue:null,titleMount:null,secondary:null,
    request:7,rankingOverlay:null,exitOverlay:null,titlePaintBusy:false,titlePaintWanted:false,
    lastPanelSig:null,lastTick:100000,gameFrame:11,titleFrame:0,TITLE_FRAME_COUNT:41,TITLE_CADENCE_MS:50,
    Date:{now:()=>clock},
    // Approved ROP1-B66 (S18-02): the pack-1 frame pump samples gameTouchClock.
    gameTouchClock:()=>clock,appHidden:false,gate:{isCurrent:token=>token===7},renderer:{invalidate(){},present(){}},resolveTitleArt:()=>({}),
    audioOwner:{stopBgm(){}},playingBgmKey:'bgm:8',bgmPlayOk:true,ensureTrack(){},
    buildTitleMenuPlan:s=>({owner:s.owner,revision:s.revision,view:s.view,ops:[],anim:s.anim}),
    prepareAndPaintMenu:async(_renderer,_assets,plan,_identity,options)=>{paints.push(plan.anim);paintOptions.push(options);return 'painted';},
    refreshTitleMount(){},syncChrome(){},syncTitleDestinationMusic(){},
    requestAnimationFrame(){},nextTickAnchor:(prior,now,period)=>Math.max(prior+period,now-period),
    drawTitle:async()=>{},reportError:error=>errors.push(error),notify:()=>{},
    resolveSecondaryReturn:()=>({action:'close-title'}),
    closeSecondary:()=>{c.secondary=null;},
    openSecondary:(kind,options)=>{c.secondary={kind,phase:options.phase,returnTo:options.returnTo};},
  };
  vm.createContext(c);installHostInputState(c);vm.runInContext(extracted,c);
  return {c,paints,paintOptions,errors,async frame(now){clock=now;c.frameLoop(now);await settle();assert.deepEqual(errors,[]);}};
}

test('Pack1 Enter and direction callbacks preserve the canvas until one due render',async()=>{
  const h=harness();h.c.dispatchTitleKey('ok');await settle();
  // The title key reserves loader4; its next Process installs main before paint.
  assert.equal(h.c.titleMenu.state.view,'title');assert.equal(h.c.nativeTitleDismissOwnsInput(),true);assert.equal(h.c.titleMenu.state.anim,0);assert.deepEqual(h.paints,[]);
  await h.frame(100020);assert.deepEqual(h.paints,[]);
  await h.frame(100055);assert.deepEqual(h.paints,[0]);assert.equal(h.c.titleMenu.state.anim,1);
  h.c.dispatchTitleKey('down');await settle();
  assert.equal(h.c.titleMenu.state.mainSelected,1);assert.equal(h.c.titleMenu.state.anim,0);assert.deepEqual(h.paints,[0]);
  await h.frame(100110);assert.deepEqual(h.paints,[0,0]);assert.equal(h.c.titleMenu.state.anim,1);
});

test('Pack1 no-game option close retains its counter until the next scheduled render',async()=>{
  const h=harness();h.c.dispatchTitleKey('ok');await h.frame(100055);
  h.c.dispatchTitleKey('down');await h.frame(100110);
  h.c.dispatchTitleKey('ok');await settle();
  assert.equal(h.c.secondary.kind,'options');assert.equal(h.c.titleMenu.state.anim,1);assert.deepEqual(h.paints,[0,0]);
  h.c.secondaryCloseReason('title-main');await settle();
  assert.equal(h.c.secondary,null);assert.equal(h.c.titleMenu.state.anim,1);assert.deepEqual(h.paints,[0,0]);
  await h.frame(100165);assert.deepEqual(h.paints,[0,0,1]);assert.equal(h.c.titleMenu.state.anim,2);
});

test('Pack1 busy title painter waits for a later cadence instead of recursively advancing',async()=>{
  const h=harness();h.c.dispatchTitleKey('ok');let release;
  h.c.prepareAndPaintMenu=(_renderer,_assets,plan)=>{h.paints.push(plan.anim);return new Promise(resolve=>{release=resolve;});};
  await h.frame(100055);await h.frame(100110);assert.equal(h.c.titlePaintBusy,true);
  assert.equal(h.c.titlePaintWanted,false);assert.deepEqual(h.paints,[0]);
  release('painted');await settle();assert.equal(h.c.titleMenu.state.anim,1);assert.deepEqual(h.paints,[0]);
  h.c.prepareAndPaintMenu=async(_renderer,_assets,plan)=>{h.paints.push(plan.anim);return 'painted';};
  await h.frame(100165);assert.deepEqual(h.paints,[0,1]);assert.equal(h.c.titleMenu.state.anim,2);
});

test('Pack1 duplicate input paint requests cannot advance a main label',async()=>{
  const h=harness();h.c.dispatchTitleKey('ok');
  for(let i=0;i<5;i++)h.c.requestTitlePaint(7);await settle();
  assert.equal(h.c.titleMenu.state.anim,0);assert.deepEqual(h.paints,[]);
  await h.frame(100055);assert.equal(h.c.titleMenu.state.anim,1);assert.deepEqual(h.paints,[0]);
});

test('other pack ids retain the existing immediate request behavior',async()=>{
  for(const pack of [2,3,4,5,6]){
    const h=harness(pack);h.c.titleMenu.pressKey('ok');h.c.requestTitlePaint(7);await settle();
    assert.deepEqual(h.paints,[0]);assert.equal(h.c.titleMenu.state.anim,1);
  }
});

test('the actual title painter opts into native alpha only for Pack1',async()=>{
  for(const pack of [1,2,3,4,5,6]){
    const h=harness(pack);
    if(pack===1)h.c.dispatchTitleKey('ok');
    else {h.c.titleMenu.pressKey('ok');h.c.requestTitlePaint(7);}
    await settle();
    if(pack===1)await h.frame(100055);
    assert.equal(h.paintOptions.length,1);
    assert.deepEqual(Object.keys(h.paintOptions[0]),['nativeAlpha']);
    assert.equal(h.paintOptions[0].nativeAlpha,pack===1);
  }
});

test('actual title asset resolution removes gamma only for Pack1 RMM and i/RTBP',async()=>{
  const node=ast.body.find(n=>n.type==='FunctionDeclaration'&&n.id.name==='resolveTitleArt');
  for(const pack of [1,2,3,4,5,6]){
    const loads=[];
    const c={GAME_PACK:{id:pack},manifest:{},
      singleImage:(_manifest,name)=>({src:name,format:'png'}),
      childItems:name=>[{url:name,format:'png'}],
      loadMenuImagesBounded:(items,load)=>Promise.all(items.map(load)),
      renderer:{loadImage:async(url,format,options)=>{loads.push({url,format,options});return {};}}};
    vm.createContext(c);vm.runInContext(source.slice(...node.range),c);
    await c.resolveTitleArt();assert.equal(loads.length,7);
    for(const load of loads){
      if(pack===1&&(load.url==='s/RMM'||load.url==='i/RTBP')){assert.equal(load.options?.discardGamma,true);assert.equal(Object.keys(load.options).join(),'discardGamma');}
      else if(load.url==='i/RTBP'){assert.equal(load.options?.discardGamma,false);assert.equal(Object.keys(load.options).join(),'discardGamma');}
      else assert.equal(load.options,undefined);
    }
  }
});

test('Pack1 selected option pixel retains its original PNG sample before RGB565 conversion',async()=>{
  // Saved actual original (100,146) = RMM[3] local (22,0), word4226.
  // Canvas gAMA changes sample16 to7, producing the observed wrong word32.
  const env=createSoftwareCanvas(process.cwd());
  try{
    const renderer=new Renderer(env.createCanvas(240,400));
    const url='/assets/images/5f08da048aac41c43d405025e6d3c22f3ae19ff2fdd169c89f4e0a2e2a12427e.png';
    const ordinary=await renderer.loadImage(url,'png');
    const native=await renderer.loadImage(url,'png',{discardGamma:true});
    const sample=image=>[...image.getContext('2d').getImageData(22,0,1,1).data];
    assert.deepEqual(sample(native),[16,16,16,255]);
    assert.equal(rgb565Of(...sample(native)),4226);
    assert.equal(rgb565Of(...sample(ordinary)),32);
  }finally{env.restore();}
});
