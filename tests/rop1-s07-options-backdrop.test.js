import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {hostContext} from './helpers/s07-host.js';
import {createNativeTitleMenu} from '../src/ui/native-title-menu.js';
import {mainMenuPlan} from '../src/render/native-title-menu.js';

const rcm=JSON.parse(readFileSync(new URL('../public/assets/sprites.json',import.meta.url),'utf8')).sprites.find(s=>s.name==='s/RCM');
function fixture(pack=1){
  const menu=createNativeTitleMenu({endings:[]});menu.skipTitleGate();menu.pressKey('ok');
  for(let i=0;i<11;i++)menu.commitPaint({...menu.paintIdentity(),view:'main'});
  const bases=[];const repaints=[];
  const c=hostContext(['paintTitleMenuOverlay','buildTitleMenuPlan'],{
    GAME_PACK:{id:pack},screen:'title',request:7,rankingOverlay:null,exitOverlay:null,
    titleMenu:menu,titlePaintBusy:false,titlePaintWanted:false,secondary:null,
    gate:{isCurrent:()=>true},sprites:new Map([['s/RCM',rcm]]),mainMenuPlan,
    renderer:{font:{drawGlyph(){}},present(){}},resolveTitleArt:async()=>({}),
    prepareAndPaintMenu:async(_renderer,_assets,plan)=>{bases.push({alpha:plan.ops[1].alpha,frame:plan.ops[2].frame});return 'painted';},
    nogameNotebookOps:()=>[],paintMenuPlan(_renderer,_assets,plan){
      if(plan&&plan.view==='main'){
        const sel=plan.ops.find(op=>op.op==='sprite'&&op.direction===1);
        repaints.push({alpha:plan.ops[1].alpha,frame:sel?sel.frame:null});
      }
      return 'painted';
    },paintSecondaryOverlay:async()=>({status:'painted',point:null}),
    commitSecondaryRenderPoint(){},refreshTitleMount(){},syncChrome(){},lastPanelSig:null,
    notify(error){throw Error(error);},handleTitleIntent(){},reportError(error){throw error;},
  });
  return {c,menu,bases,repaints};
}

// MenuFrame_drawBack0x52070..0x52080 draws alpha150 at counter11;
// MenuFrame_Render0x52170..0x52178 then stores12. OptionMenu_OnMsgOpen0x5a978
// changes owner without repaint; no-game OptionMenu_Render0x5af2c..0x5af40
// draws notebook/options/cancel only, leaving the last displayed base intact.
// Approved ROP1-B289 (S08-03): the correction repaints the retained counter-11
// frame at full alpha with the retained label frame 11 before the notebook.
// The stored counter (12 here) cannot identify the dim frame, so the host
// decides from the retained plan (titleMenu.lastPaintedPlan), never state.anim.
test('S07-V03: options repaint the retained counter11 frame at full alpha while stored counter is12',async()=>{
  const h=fixture();await h.c.paintTitleMenuOverlay(7);
  assert.equal(h.menu.state.anim,12);assert.deepEqual(h.bases,[{alpha:150/255,frame:11}]);
  assert.deepEqual(
    {alpha:h.menu.lastPaintedPlan.ops[1].alpha,frame:h.menu.lastPaintedPlan.ops[2].frame},
    {alpha:150/255,frame:11},'retained plan is the dim counter-11 frame');
  h.c.secondary={kind:'options',phase:'nogame'};
  await h.c.paintTitleMenuOverlay(7);await h.c.paintTitleMenuOverlay(7);
  assert.deepEqual(h.bases,[{alpha:150/255,frame:11}]);assert.equal(h.menu.state.anim,12);
  assert.deepEqual(h.repaints,[{alpha:1,frame:11},{alpha:1,frame:11}],
    'B289: retained counter-11 frame repainted once per leaf paint at full alpha, label frame kept');
  h.c.secondary=null;await h.c.paintTitleMenuOverlay(7);
  assert.deepEqual(h.bases.at(-1),{alpha:1,frame:12});assert.equal(h.menu.state.anim,13);
  assert.deepEqual(h.repaints.length,2,'main paints need no correction repaint');
});

test('S07-V03: Pack2 retains its existing options base repaint',async()=>{
  const h=fixture(2);await h.c.paintTitleMenuOverlay(7);
  h.c.secondary={kind:'options',phase:'nogame'};await h.c.paintTitleMenuOverlay(7);
  assert.deepEqual(h.bases,[{alpha:150/255,frame:11},{alpha:1,frame:12}]);
  assert.deepEqual(h.repaints,[],'B289 correction is pack 1 only');
});
