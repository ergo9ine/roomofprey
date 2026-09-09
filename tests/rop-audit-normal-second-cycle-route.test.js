// Narrow compiler/observer contracts only. No app, VM, Canvas, native guest,
// browser, RAF owner or live game executes. These tests attest no actual route.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'acorn';
import { ENDING10_ROUTE } from './headless/fresh-ending10-data.mjs';
import * as route from '../tools/rop-audit/rop1-normal-earned-id0-route.mjs';
import { runNormalEarnedSecondCycleRoute, NORMAL_SECOND_CYCLE_LIMITS,
  NORMAL_SECOND_CYCLE_CHOICE_SITES, normalEarnedSecondCycleMini6Plan }
  from '../tools/rop-audit/rop1-normal-second-cycle-route.mjs';

const source = () => readFileSync(new URL('../tools/rop-audit/rop1-normal-earned-id0-route.mjs', import.meta.url), 'utf8');
const clone = value => JSON.parse(JSON.stringify(value));
function freeze(value) {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
  return value;
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const need = (ok, code, detail) => {
  if (!ok) { const error = new Error(code); error.code = code; error.detail = clone(detail ?? null); throw error; }
};
const parsedSource = source(), ast = parse(parsedSource, { ecmaVersion: 'latest', sourceType: 'module' });
function findFunction(name, node = ast) {
  if (node?.type === 'FunctionDeclaration' && node.id.name === name) return node;
  if (!node || typeof node !== 'object') return null;
  for (const value of Object.values(node)) {
    for (const child of Array.isArray(value) ? value : [value]) {
      const found = findFunction(name, child); if (found) return found;
    }
  }
  return null;
}
const snippet = name => { const node = findFunction(name); assert.ok(node, name); return parsedSource.slice(node.start, node.end); };
const liveControl = o => o?.connected === true && o.visible === true && o.disabled !== true;
const choiceGuard = new Function('secondCycle', 'need', 'same', 'observationFact', 'integer', 'liveControl', 'servedSecondCycleChoiceLabels',
  'return (' + snippet('checkSecondCycleChoice') + ');')(true, need, same, clone, Number.isSafeInteger, liveControl, route.servedSecondCycleChoiceLabels);
function choiceObservation(site) {
  const id = 'synthetic-choice-' + site.n;
  // Declared approved label corrections: the live snapshot/controller carry
  // the served strings; the site table keeps the shipped strings.
  const served = route.servedSecondCycleChoiceLabels(site.mapId, [...site.labels]);
  return { session_id: 1, snapshot: { mapId: site.mapId, funcId: site.funcId, pc: site.pc, wait: 'select',
    select: { id, bodyTextId: site.body, confirmed: false, selected: 0, options: served.map(labelText => ({ labelText })) } },
    choice_owner: { id, same_session: true, current_request: true, controller_state: {
      id, phase: 9, confirmed: false, closed: false, detached: false, selection: 0, labels: [...served] } },
    dom: { game_canvas: { connected: true, visible: true, disabled: false } }, menu: { open: false }, mini: null };
}

test('bounded second-cycle data has precisely eleven declared choice sites before mini6 entry', () => {
  const prefix = ENDING10_ROUTE.slice(0, 168);
  assert.equal(prefix.length, 168); assert.ok(prefix.every((row, index) => row.n === index + 1));
  const choices = prefix.filter(row => row.action.choice !== undefined);
  assert.deepEqual(choices.map(row => [row.n, row.mapId, row.select.body, row.action.choice]), [
    [4,0,64,1], [30,101,22,0], [38,4,57,0], [54,10,19,0], [81,9,28,0], [85,102,19,1],
    [98,112,52,1], [100,113,12,0], [114,18,13,0], [115,17,6,1], [157,24,24,0],
  ]);
  for (const row of choices) {
    assert.ok(Array.isArray(row.select.labels) && row.select.labels.length >= 2);
    assert.equal(row.select.pick, row.action.choice);
    assert.ok(row.action.choice >= 0 && row.action.choice < row.select.labels.length);
    assert.equal(prefix[row.n - 2].wait, 'select', 'Answer sites follow actual blocked-choice observation');
  }
  assert.equal(ENDING10_ROUTE[171].action.choice, 1, 'Later ending10 choice remains outside this bounded prefix');
});

test('row168 is mini6 entry, not fabricated success or ending10 terminal', () => {
  const row = ENDING10_ROUTE[167];
  assert.equal(row.n, 168); assert.equal(row.mapId, 25); assert.equal(row.after, 25);
  assert.deepEqual(row.action, { inspect: 6 }); assert.deepEqual(row.pend, { type: 'minigame', id: 6 });
  assert.equal(row.wait, 'minigame'); assert.deepEqual(row.inv, [42]); assert.deepEqual(row.expInv, [42]);
  assert.deepEqual(row.useBefore, [-1,-1,-1]); assert.deepEqual(row.expUse, [-1,-1,-1]);
  assert.equal(ENDING10_ROUTE[168].action.mini, 6, 'Success plan follows entry; row168 alone is not completion');
});

test('existing compiler finite per-step and held-key limits are not raised by second-cycle selection', () => {
  assert.equal(route.NORMAL_EARNED_ID0_LIMITS.step_input_pairs, 192);
  assert.equal(route.NORMAL_EARNED_ID0_LIMITS.step_pulses, 512);
  // Existing ID0 popup-ACK lane is 103 in the sealed source epoch; adding
  // the two ID6 attempts must not change that separate first-cycle bound.
  assert.equal(route.NORMAL_EARNED_ID0_LIMITS.mini_input_pairs, 103);
  assert.deepEqual(route.normalEarnedFirstEndingMiniPlan(3).at(-1), { key: -16, frames: 1 });
});

test('new wrapper is fixed, import-inert and mini6 password415 is fifteen literal one-pulse keys', () => {
  assert.match(parsedSource, /runNormalEarnedSecondCycleRoute\(bridge\) \{ return runNormalEarnedRoute\(bridge, false, false, false, false, false, true\); \}/);
  assert.equal(NORMAL_SECOND_CYCLE_LIMITS.route_steps, 169); assert.equal(NORMAL_SECOND_CYCLE_LIMITS.mini6_input_pairs, 15);
  assert.equal(NORMAL_SECOND_CYCLE_LIMITS.step_input_pairs, 192); assert.equal(NORMAL_SECOND_CYCLE_LIMITS.step_pulses, 512);
  assert.equal(NORMAL_SECOND_CYCLE_LIMITS.opening_input_pairs, 1800); assert.equal(NORMAL_SECOND_CYCLE_LIMITS.opening_pulses, 1800);
  assert.deepEqual(normalEarnedSecondCycleMini6Plan(), [53,50,50,50,50,54,50,54,50,50,50,50,50,53,53].map(key => ({ key, frames: 1 })));
  const first = normalEarnedSecondCycleMini6Plan(); first[0].key = -16; assert.equal(normalEarnedSecondCycleMini6Plan()[0].key, 53);
  assert.doesNotMatch(parsedSource, /\b(?:GameSession|resolveMinigame|setCursor|dispatchEvent|spawn|execFile)\s*[.(]/);
});

test('eleven source-qualified choices require exact raw labels, body, map/function/PC and current owner', () => {
  assert.equal(NORMAL_SECOND_CYCLE_CHOICE_SITES.length, 11);
  for (const site of NORMAL_SECOND_CYCLE_CHOICE_SITES) {
    const row = ENDING10_ROUTE[site.n - 1];
    assert.equal(site.body, row.select.body); assert.equal(site.pick, row.action.choice); assert.deepEqual(site.labels, row.select.labels);
    assert.equal(choiceGuard(freeze(choiceObservation(site)), site).selection, 0);
  }
  const site = NORMAL_SECOND_CYCLE_CHOICE_SITES[0];
  for (const mutate of [o => { o.snapshot.select.bodyTextId++; }, o => { o.snapshot.pc++; },
    o => { o.snapshot.select.options[0].labelText += ' '; }, o => { o.snapshot.select.confirmed = true; }]) {
    const o = choiceObservation(site); mutate(o);
    assert.throws(() => choiceGuard(freeze(o), site), error => error.code === 'SECOND_CYCLE_CHOICE_SOURCE_MISMATCH');
  }
  for (const mutate of [o => { o.choice_owner.same_session = false; }, o => { o.choice_owner.current_request = false; },
    o => { o.choice_owner.controller_state.id = 'retired'; }, o => { o.choice_owner.controller_state.phase = 8; },
    o => { o.choice_owner.controller_state.selection = 1; }, o => { o.choice_owner.controller_state.labels.reverse(); },
    o => { o.dom.game_canvas.connected = false; }, o => { o.pending_actions = 1; }]) {
    const o = choiceObservation(site); mutate(o);
    assert.throws(() => choiceGuard(freeze(o), site), error => error.code === 'SECOND_CYCLE_CHOICE_OWNER_NOT_INPUT_READY');
  }
});

// Execute only the actual nested choice compiler with a synthetic current-owner
// observation. It never imports/executes a production owner or a 168-row model.
const chooseOne = new Function('sites', 'need', 'same', 'clone', 'checkSecondCycleChoice', 'body', `
  return async (initial,row,options={}) => {
    const NORMAL_SECOND_CYCLE_CHOICE_SITES=sites, observationFact=clone;
    let current=clone(initial),selectionClosingId=null; const report={inputs:[],choices:[]},calls=[];
    async function key(label,action) {
      calls.push(action); report.inputs.push({label,action});
      if(action==='down'&&!options.noMove) current.snapshot.select.selected=current.choice_owner.controller_state.selection=1;
      if(action==='ok'&&!options.noConfirm) {current.snapshot.select.confirmed=true;
        current.snapshot.select.confirmedIndex=current.snapshot.select.selected;current.choice_owner.controller_state.confirmed=true;}
    }
    async function settle(a,b,c,nextSite) {calls.push(['settle',nextSite?.n??null]);}
    const chooseSecondCycle=eval('('+body+')'); let failure=null;
    try {await chooseSecondCycle(row);} catch(error) {failure={code:error.code,message:error.message};}
    return {report,calls,failure,selectionClosingId};
  };`)(NORMAL_SECOND_CYCLE_CHOICE_SITES, need, same, clone, choiceGuard, snippet('chooseSecondCycle'));

test('choice compiler sends only the declared down-once then native53 confirm, including the 114→115 seam', async () => {
  for (const site of NORMAL_SECOND_CYCLE_CHOICE_SITES) {
    const result = await chooseOne(freeze(choiceObservation(site)), ENDING10_ROUTE[site.n - 1]);
    assert.equal(result.failure, null); assert.equal(result.report.choices[0].status, 'OBSERVED_ONCE');
    assert.deepEqual(result.calls.slice(0, -1), site.pick === 1 ? ['down','ok'] : ['ok']);
    assert.deepEqual(result.calls.at(-1), ['settle', site.n === 114 ? 115 : null]);
  }
  const site = NORMAL_SECOND_CYCLE_CHOICE_SITES[0], row = ENDING10_ROUTE[site.n - 1];
  for (const [options,code,expected] of [[{noMove:true},'SECOND_CYCLE_CHOICE_MOVE_NOT_EXACTLY_ONCE',['down']],
    [{noConfirm:true},'SECOND_CYCLE_CHOICE_CONFIRM_NOT_OBSERVED',['down','ok']]]) {
    const result = await chooseOne(freeze(choiceObservation(site)), row, options);
    assert.equal(result.failure.code, code); assert.deepEqual(result.calls, expected);
    assert.equal(result.report.choices[0].status, 'ATTEMPTED');
  }
  const changed = clone(row); changed.action.choice = 0;
  const rejected = await chooseOne(freeze(choiceObservation(site)), changed);
  assert.equal(rejected.failure.code, 'SECOND_CYCLE_DECLARED_CHOICE_CHANGED'); assert.deepEqual(rejected.calls, []);
});

// Reuse the existing nextcycle test's reset snapshot, rather than inventing a
// whole second-cycle fixture. Only automatic opening/cutoff observations follow.
const resetSource = readFileSync(new URL('./rop-audit-normal-first-ending-nextcycle-route.test.js', import.meta.url), 'utf8');
const resetNode = parse(resetSource, { ecmaVersion:'latest',sourceType:'module' }).body
  .find(node => node.type === 'FunctionDeclaration' && node.id.name === 'resetSnapshot');
const resetSnapshot = new Function('return (' + resetSource.slice(resetNode.start,resetNode.end) + ');')();
function openingFixture({initialMutation,afterPulseMutation,neverReady=false}={}) {
  let elapsed=0; const calls=[];
  function observe() {
    const snapshot=resetSnapshot(); snapshot.switches={events:Array(25).fill(0),keywords:Array(20).fill(0)};
    snapshot.cursor={x:120,y:103,type:0}; snapshot.cursorCameraTarget=null; snapshot.cameraEffOn=false;
    if(elapsed) {snapshot.mapId=neverReady?105:0;snapshot.wait=neverReady?'loader':null;}
    const o={session_id:1,screen:'game',request:2,input_pairs:4000,pulse:10000+elapsed,clock_ms:700000+elapsed*55,
      snapshot,room_idle:!neverReady||!elapsed,menu:{open:false},mini:null,terminal_gameover:null,
      nextcycle:{profile:{endings:[2,0,0],options:[1,1,1,1,1]},completion_receipts:[]},
      geometry:{mapW:240,mapH:206,originX:0,originY:97,camX:0,camY:0,displayedW:240,displayedH:206},
      dom:{game_canvas:{node_id:'original',connected:true,visible:true,disabled:false},menu_controls:[],acquire_layer:null}};
    if(!elapsed) initialMutation?.(o); else afterPulseMutation?.(o); return freeze(o);
  }
  return {calls,elapsed:()=>elapsed,bridge:Object.freeze({observe:async()=>observe(),flush:async()=>{},
    pulse:async label=>{calls.push(['pulse',label]);elapsed++;},capture:async label=>({synthetic_only:true,label}),
    key:async()=>{calls.push(['key']);throw new Error('Synthetic cutoff; no authored actions played');},
    pointer:async()=>{calls.push(['pointer']);throw new Error('Synthetic cutoff; no authored actions played');}})};
}

test('same-session automatic map105→first-room opening uses public RAF before any authored action', async () => {
  const f=openingFixture(),result=await runNormalEarnedSecondCycleRoute(f.bridge);
  assert.equal(result.status,'INCOMPLETE','Deliberate row1 cutoff is never a full-route success');
  assert.equal(result.opening?.status,'OBSERVED_ONCE',JSON.stringify(result.failure));
  assert.equal(result.opening.after.snapshot.mapId,0);assert.equal(result.opening.after.session_id,1);
  assert.ok(f.elapsed()>=1);assert.equal(result.failure.phase,'second-cycle-step-1');
  assert.equal(result.steps[0].status,'FAILED_RETAINED');assert.equal(result.steps.length,169);
});

test('wrong reset/profile, replaced session and unexpected GameOver fail closed without authored input', async () => {
  for(const [options,code] of [[{initialMutation:o=>{o.snapshot.clearCount=0;}},'SECOND_CYCLE_ENTRY_MISMATCH'],
    [{initialMutation:o=>{o.snapshot.inventory=[42];}},'SECOND_CYCLE_ENTRY_MISMATCH'],
    [{initialMutation:o=>{o.nextcycle.profile.endings=[2,4,0];}},'SECOND_CYCLE_ENTRY_MISMATCH'],
    [{afterPulseMutation:o=>{o.session_id=2;}},'SESSION_OWNER_REPLACED'],
    [{afterPulseMutation:o=>{o.snapshot.wait='gameover';o.terminal_gameover={kind:3};}},'UNEXPECTED_SECOND_CYCLE_GAMEOVER']]) {
    const f=openingFixture(options),result=await runNormalEarnedSecondCycleRoute(f.bridge);
    assert.equal(result.status,'INCOMPLETE');assert.equal(result.failure.code,code);
    assert.ok(result.failure.retained_observation);assert.ok(f.calls.every(([kind])=>kind==='pulse'));
    assert.equal(result.summary.oracle_rows_observed,0);
  }
});

test('non-completing opening stops at the original fixed bound without fallback or limit changes', async () => {
  const f=openingFixture({neverReady:true}),result=await runNormalEarnedSecondCycleRoute(f.bridge);
  assert.equal(result.status,'INCOMPLETE');assert.equal(result.failure.code,'STEP_PULSE_BUDGET_EXCEEDED');
  assert.equal(f.elapsed(),1800);assert.ok(f.calls.every(([kind])=>kind==='pulse'));
  assert.equal(result.summary.oracle_rows_observed,0);assert.equal(result.steps.every(row=>row.status==='NOT_ATTEMPTED'),true);
});

// Isolate the existing nested mini driver and postcondition checker. This is
// fifteen scripted input responses, not a new second-cycle/game simulation.
const keyNode=ast.body.find(node=>node.type==='VariableDeclaration'&&node.declarations.some(value=>value.id.name==='KEY'));
const miniOne=new Function('need','same','clone','liveControl','normalEarnedSecondCycleMini6Plan',
  'normalEarnedFirstEndingMiniPlan','NORMAL_EARNED_ID0_LIMITS','parts',`
  return async (row,options={})=>{
    const secondCycle=true,nativeKeys=false,popupConfirmLane=false,integer=Number.isSafeInteger,observationFact=clone;
    const report={inputs:[],ending_mini:[],typed_input_limitations:[],native_key_lane:{popup_acks:[]}},calls=[];
    const bound={input:40,pulse:50};let current={session_id:1,input_pairs:40,pulse:50,clock_ms:100000,
      snapshot:{mapId:25,wait:'minigame',pendingRequest:{type:'minigame',id:6},inventory:[42],useData:[-1,-1,-1],
        switches:{events:Array(25).fill(0),keywords:Array(20).fill(0)}},room_idle:false,menu:{open:false},
      dom:{mini_canvas:{connected:true,visible:true},panel_minigame:{connected:true,visible:true}},
      mini:{id:6,owner_generation:7,snapshot:{id:6,popup:0,result:null,digits:options.badInitial?[1,0,0]:[0,0,0],selectedDigit:0},
        controller:{active:true,destroyed:false}}};
    async function oneInput(kind,label,stimulus){
      calls.push({kind,label,stimulus:clone(stimulus)});report.inputs.push({kind,stimulus:clone(stimulus)});
      current.input_pairs++;current.pulse++;current.clock_ms+=55;
      const index=calls.length-1,s=current.mini.snapshot;
      if(stimulus.code==='ArrowUp'&&!options.dropIncrement)s.digits[s.selectedDigit]=(s.digits[s.selectedDigit]+1)%10;
      if(stimulus.code==='ArrowRight')s.selectedDigit=(s.selectedDigit+1)%3;
      if(index===0)s.popup=-1;
      if(index===13)s.popup=options.wrongSuccessPopup?3:2;
      if(index===14){s.result={outcome:options.wrongOutcome?'return':'success'};current.mini.controller.active=false;current.mini.controller.destroyed=true;}
    }
    async function settle(){
      if(options.keepMini)return;
      current.mini=null;current.room_idle=true;current.snapshot.wait=null;current.snapshot.pendingRequest=null;
      current.snapshot.mapId=options.wrongRoom?24:25;
      for(const [name,width,expected]of[['events',1,row.obsEvents],['keywords',2,row.obsKeywords]])
        for(const [rawId,value]of Object.entries(expected)){const id=Number(rawId);current.snapshot.switches[name][id>>(width===1?3:2)]|=value<<(width===1?(id&7):(6-2*(id&3)));}
      if(options.wrongBank)current.snapshot.switches.events[109>>3]^=1<<(109&7);
    }
    const execute=new Function('current','report','bound','oneInput','settle','secondCycle','nativeKeys','popupConfirmLane',
      'need','same','clone','liveControl','integer','observationFact','normalEarnedSecondCycleMini6Plan',
      'normalEarnedFirstEndingMiniPlan','NORMAL_EARNED_ID0_LIMITS','row',parts+';return(async()=>{await endingMini(row);checkSecondCycleOracle(row,false);})()');
    let failure=null;try{await execute(current,report,bound,oneInput,settle,secondCycle,nativeKeys,popupConfirmLane,
      need,same,clone,liveControl,integer,observationFact,normalEarnedSecondCycleMini6Plan,normalEarnedFirstEndingMiniPlan,NORMAL_EARNED_ID0_LIMITS,row);}
    catch(error){failure={code:error.code,message:error.message};}
    return{report,calls,current:clone(current),failure};
  };`)(need,same,clone,liveControl,normalEarnedSecondCycleMini6Plan,route.normalEarnedFirstEndingMiniPlan,
    route.NORMAL_EARNED_ID0_LIMITS,[parsedSource.slice(keyNode.start,keyNode.end),snippet('endingMiniInput'),
      snippet('inventory'),snippet('readBank'),snippet('readyRoom'),snippet('checkSecondCycleOracle'),snippet('endingMini')].join('\n'));

test('isolated mini6 fifteen-key compiler observes415, typed success ACK and room25 postconditions',async()=>{
  const result=await miniOne(ENDING10_ROUTE[168]);assert.equal(result.failure,null);
  assert.equal(result.calls.length,15);assert.ok(result.calls.every(input=>input.stimulus.hold_pulses===1));
  const mini=result.report.ending_mini[0];assert.equal(mini.id,6);assert.equal(mini.plan_ops,15);assert.equal(mini.held_pulses,15);
  assert.deepEqual(mini.inputs[13].after.mini.snapshot.digits,[4,1,5]);assert.equal(mini.inputs[13].after.mini.snapshot.popup,2);
  assert.equal(mini.retired_observation.mini.snapshot.result.outcome,'success');assert.equal(mini.return_observation.mini,null);
  assert.equal(mini.return_observation.snapshot.mapId,25);assert.equal(mini.return_observation.session_id,1);
  assert.equal(result.report.native_key_lane.popup_acks.length,2);assert.ok(result.report.native_key_lane.popup_acks.every(input=>input.status==='OBSERVED_ONCE'));
  assert.equal(result.calls.some(input=>input.stimulus.code==='Enter'||input.stimulus.code==='Escape'),false);
});

test('mini6 wrong initial/digit/success-popup observations stop before another answer or final ACK',async()=>{
  for(const [options,code,count]of[[{badInitial:true},'SECOND_CYCLE_MINI6_INITIAL_DIGITS_MISMATCH',0],
    [{dropIncrement:true},'SECOND_CYCLE_MINI6_DIGIT_OR_POPUP_MISMATCH',2],
    [{wrongSuccessPopup:true},'SECOND_CYCLE_MINI6_DIGIT_OR_POPUP_MISMATCH',14]]){
    const result=await miniOne(ENDING10_ROUTE[168],options);assert.equal(result.failure.code,code);assert.equal(result.calls.length,count);
    assert.equal(result.report.ending_mini[0].return_observation,null);
  }
});

test('mini6 typed return, unretired owner, wrong room and success-bank mismatch cannot be promoted',async()=>{
  for(const [options,code]of[[{wrongOutcome:true},'END_MINI_ACK_DID_NOT_RESOLVE'],
    [{keepMini:true},'END_MINI_NOT_RETIRED_TO_ROOM'],[{wrongRoom:true},'SECOND_CYCLE_POSTCONDITION_MISMATCH'],
    [{wrongBank:true},'SECOND_CYCLE_BANK_ORACLE_MISMATCH']]){
    const result=await miniOne(ENDING10_ROUTE[168],options);assert.equal(result.failure.code,code);assert.equal(result.calls.length,15);
    assert.equal(result.current.session_id,1);
  }
});
