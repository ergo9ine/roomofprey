import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {parse} from 'espree';
import {arrowLines} from '../src/ui/native-secondary-menu.js';
import {createSoftwareCanvas} from '../tools/rop-audit/rop1-cpu-render-harness.mjs';

const source=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
const ast=parse(source,{ecmaVersion:'latest',sourceType:'module',range:true});
const body=name=>{const node=ast.body.find(n=>n.type==='FunctionDeclaration'&&n.id.name===name);assert.ok(node);return source.slice(...node.range);};

test('Pack1 Help integer arrow lines include forward/reverse endpoints and zero-length points',()=>{
  const env=createSoftwareCanvas(process.cwd());
  try{
    const canvas=env.createCanvas(40,40),ctx=canvas.getContext('2d');
    const c={renderer:{ctx}};vm.createContext(c);vm.runInContext(body('secondaryCanvasAdapter'),c);
    const adapter=c.secondaryCanvasAdapter({}, {nativeInclusiveLines:true});
    const segments=[...arrowLines(1,10,10),...arrowLines(2,25,25),...arrowLines(3,10,25),...arrowLines(4,25,10),
      {x1:35,y1:35,x2:31,y2:35},{x1:35,y1:33,x2:35,y2:30},{x1:33,y1:33,x2:33,y2:33}];
    ctx.fillStyle='white';ctx.fillRect(0,0,40,40);adapter.lines(segments,{r:75,g:75,b:75});
    const expected=new Set();for(const s of segments)for(let y=Math.min(s.y1,s.y2);y<=Math.max(s.y1,s.y2);y++)for(let x=Math.min(s.x1,s.x2);x<=Math.max(s.x1,s.x2);x++)expected.add(y*40+x);
    const d=ctx.getImageData(0,0,40,40).data;for(let p=0;p<1600;p++)assert.deepEqual([...d.slice(p*4,p*4+4)],expected.has(p)?[75,75,75,255]:[255,255,255,255]);
  }finally{env.restore();}
});

test('actual secondary commit opts into inclusive lines for Pack1 leaves and keeps Help pen conversion scoped',()=>{
  for(const pack of [1,2,3,4,5,6])for(const kind of ['help-menu','options-menu']){
    const calls=[],c={GAME_PACK:{id:pack},secondaryCanvasAdapter:(groups,options)=>{calls.push(options);return {};},paintPlan:()=> 'painted'};
    vm.createContext(c);vm.runInContext(body('commitSecondaryOverlay'),c);c.commitSecondaryOverlay({groups:{},plan:{kind},live:{}});
    assert.equal(calls[0].nativeInclusiveLines,pack===1);
    assert.equal(calls[0].nativePens565,pack===1&&kind==='help-menu');
  }
});

function titleHarness(pack=1,kind='help'){
  const calls=[],c={GAME_PACK:{id:pack},screen:'title',rankingOverlay:null,exitOverlay:null,titlePaintBusy:false,titlePaintWanted:false,
    secondary:{phase:'nogame',kind},titleMenu:{state:{view:'main',anim:1},isCurrentPlan:()=>true,paintIdentity:()=>({}),consumePaintIntent:()=>null,commitPaint:()=>{calls.push('counter');return c.titleMenu.state;}},
    gate:{isCurrent:()=>true},renderer:{present(){}},sprites:new Map(),buildTitleMenuPlan:()=>({ops:[]}),
    prepareAndPaintMenu:async()=>{calls.push('main');return 'painted';},resolveTitleArt:async()=>({}),
    nogameNotebookOps:()=>[],paintMenuPlan:()=>calls.push('note'),paintSecondaryOverlay:async()=>{calls.push('help');return {status:'painted',point:null};},
    refreshTitleMount:()=>calls.push('refresh'),notify:error=>{throw Error(error);},reportError:error=>{throw error;}};
  vm.createContext(c);vm.runInContext(body('paintTitleMenuOverlay')+'\n'+body('commitSecondaryRenderPoint'),c);return {c,calls};
}

test('Pack1 Help entry and scrolling retain the prior main canvas; cancel resumes normal painting',async()=>{
  const h=titleHarness();assert.equal(await h.c.paintTitleMenuOverlay(7),'painted');
  assert.deepEqual(h.calls,['note','help']);
  h.calls.length=0;assert.equal(await h.c.paintTitleMenuOverlay(7),'painted');assert.deepEqual(h.calls,['note','help']);
  h.calls.length=0;h.c.secondary=null;assert.equal(await h.c.paintTitleMenuOverlay(7),'painted');
  assert.equal(h.calls[0],'main');assert.ok(h.calls.includes('counter'));
});

test('Pack1 Help asset wait preserves the previous surface and stale resolution paints nothing',async()=>{
  for(const stale of [false,true]){
    const h=titleHarness();let release;h.c.resolveTitleArt=()=>new Promise(resolve=>{release=resolve;});
    const pending=h.c.paintTitleMenuOverlay(7);await Promise.resolve();assert.deepEqual(h.calls,[]);
    if(stale)h.c.gate.isCurrent=()=>false;release({});
    assert.equal(await pending,stale?'stale':'painted');assert.deepEqual(h.calls,stale?[]:['note','help']);
  }
});

// OptionMenu_Render0x5af2c..0x5af40 preserves the no-game main framebuffer.
test('Pack1 options retain the prior main canvas and resume its counter only after cancel',async()=>{
  const h=titleHarness(1,'options');
  assert.equal(await h.c.paintTitleMenuOverlay(7),'painted');assert.deepEqual(h.calls,['note','help']);
  h.calls.length=0;assert.equal(await h.c.paintTitleMenuOverlay(7),'painted');assert.deepEqual(h.calls,['note','help']);
  h.calls.length=0;h.c.secondary=null;assert.equal(await h.c.paintTitleMenuOverlay(7),'painted');
  assert.equal(h.calls[0],'main');assert.ok(h.calls.includes('counter'));
});

test('other packs retain their existing main-base repaint path for options and Help',async()=>{
  for(const [pack,kind]of [2,3,4,5,6].flatMap(pack=>[[pack,'help'],[pack,'options']])){
    const h=titleHarness(pack,kind);assert.equal(await h.c.paintTitleMenuOverlay(7),'painted');assert.deepEqual(h.calls,['main','note','help']);
  }
});
