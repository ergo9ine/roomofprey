import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {parse} from 'espree';

// Actual original run menu-options-234-master-727782b: speed3 ->4 ->0 ->4
// changes each receive a render at the same 55ms boundary. Native
// OptionMenu_SetValue 0x5af94 calls MyTimer_changeDefaultFps 0x56720,
// which writes only the default-FPS field (+0x10), not the menu anchor.
const source=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
const names=new Set(['sanitizeOptionValues','applyOptionsLive','setGameFps',
  'frameLoop','nextTickAnchor','runOptionIntents',
  // frameLoop's scheduled title/game owners (queue-and-schedule): real owners, no pending reservation here.
  'processNativeTitleContinue','nativeTitleContinueOwnsInput','processNativeTitleDismiss','nativeTitleDismissOwnsInput',
  'processNativeTitleReturn','nativeTitleReturnOwnsInput']);
const ast=parse(source,{ecmaVersion:'latest',sourceType:'module',range:true});
const bodies=ast.body.map(n=>n.type==='ExportNamedDeclaration'?n.declaration:n)
  .filter(n=>n?.type==='FunctionDeclaration'&&names.has(n.id.name));
assert.equal(bodies.length,names.size);
const extracted=bodies.map(n=>source.slice(...n.range)).join('\n');

function harness(pack=1,screen='title'){
  let clock=105115;
  const paints=[],errors=[];
  const c={GAME_PACK:{id:pack},Date:{now:()=>clock},screen,lastTick:105115,gameTickMs:55,
    // ROP1-B66 (S18-02): the pack-1 frame pump samples gameTouchClock, not RAF.
    gameTouchClock:()=>clock,
    GAME_TICK_MS:55,OPTION_FPS:[6,10,14,18,22],OPTION_FPS_PERIODS:[166,100,71,55,45],
    audioOwner:{setVolume(){}},setBgmEnabled(){},sfxEnabled:true,textRevealMode:'basic',
    requestAnimationFrame(){},appHidden:false,TITLE_CADENCE_MS:50,TITLE_FRAME_COUNT:41,
    titleFrame:40,titleMenu:{state:{view:'main'}},rankingOverlay:null,request:7,
    pendingNativeTitleContinue:null,pendingNativeTitleDismiss:null,pendingNativeTitleReturn:null,
    titleMount:null,gameFrame:0,gate:{isCurrent:token=>token===7},
    paintTitleMenuOverlay:async()=>{paints.push({period:c.gameTickMs,frame:pack===1?c.gameFrame:c.titleFrame});},
    reportError:error=>errors.push(error),
    commitOptionsTransaction(values){c.applyOptionsLive(values);return {ok:true};},
  };
  vm.createContext(c);vm.runInContext(extracted,c);
  return {c,paints,errors,frame(at){clock=at;c.frameLoop(at);}};
}

test('Pack1 title speed intents keep the due menu paint for 3 ->4 ->0 ->4',async()=>{
  const h=harness();
  for(const [i,value]of [4,0,4].entries()){
    const anchor=h.c.lastTick;
    h.c.runOptionIntents({},[
      {type:'timer-default-fps',fps:h.c.OPTION_FPS[value]},
      {type:'options-save',options:[5,0,1,value,0],endings:[]},
    ]);
    assert.equal(h.c.lastTick,anchor,'default FPS must not reset the independent title anchor');
    h.frame(105170+i*55); // Pack1 title phase is MainFrame's gameFrame, advanced by Process before each paint
    // timerCB0x568d0 rearms after Render; let this paint double complete.
    await Promise.resolve();
  }
  assert.deepEqual(h.paints,[{period:45,frame:1},{period:166,frame:2},{period:45,frame:3}]);
  assert.deepEqual(h.errors,[]);
});

test('Pack1 title profile application preserves the anchor independently of direct FPS intents',()=>{
  const h=harness();h.c.applyOptionsLive([5,0,1,0,1]);
  assert.equal(h.c.lastTick,105115);assert.equal(h.c.gameTickMs,166);
  assert.equal(h.c.textRevealMode,'word');
  h.frame(105170);assert.deepEqual(h.paints,[{period:166,frame:1}]);
});

test('Pack1 game and every other pack keep their previous FPS re-anchor behavior',()=>{
  for(const [pack,screen]of [[1,'game'],...[2,3,4,5,6].flatMap(pack=>[[pack,'title'],[pack,'game']])]){
    for(const path of ['direct','profile']){
      const h=harness(pack,screen);
      if(path==='direct')h.c.setGameFps(22);else h.c.applyOptionsLive([5,0,0,4,0]);
      assert.equal(h.c.gameTickMs,45);assert.equal(h.c.lastTick,0,`${pack}/${screen}/${path}`);
    }
  }
});

test('unknown or unchanged FPS choices do not disturb any anchor',()=>{
  for(const [pack,screen]of [[1,'title'],[1,'game'],[2,'title']]){
    const h=harness(pack,screen);
    assert.equal(h.c.setGameFps(999),55);assert.equal(h.c.setGameFps(18),55);
    h.c.applyOptionsLive([5,0,0,3,0]);assert.equal(h.c.lastTick,105115);
  }
});
