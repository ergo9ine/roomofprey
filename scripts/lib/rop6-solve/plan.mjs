/**
 * rop6-solve / plan — the DSL v1 (+v1.1 additions) artefact and its REFERENCE
 * EXECUTOR.
 *
 * `buildPlan` replays a solved macro-action path on a fresh recording Sim and
 * cuts the recorded steps at the step whose settled state shows the new map.
 * `executePlan` then plays ONLY the DSL steps — never the macro path — through
 * the same public facade verbs, WITHOUT any auto-advance (a text / popup wait
 * is answered only by an explicit `advance` step, exactly like a finger), and
 * asserts every step's `expect`. That executor is the machine-checkable
 * statement of what each DSL step means; the touch-executor track implements
 * the same semantics with fingers.
 *
 * DSL v1 (brief) steps used unchanged: tap / pan / use / merge / advance /
 * choice / minigame / qte(+kinds) / menu. v1.1 ADDITIONS (every one is an
 * optional field or a new kind an unaware executor can refuse by name):
 *   - step.at {x,y}     tap/use: a design-px screen point that resolves to the uid at the
 *                       camera in force (a hint; the live rect wins);
 *   - pan.expect.cam    the camera after the pan (a check for the finger's sign convention);
 *   - advance.wait      'itempop' | 'printpopup' (the tap that closes that popup);
 *   - use (no uid)      arm only: the USE press itself fired a script;
 *   - {a:'disarm'}      drop the use-cursor (inventory close, leg-0 @0x1aa268-72);
 *   - qte.kind 'tab'    a single-press quick-time (Play_Tab, op141); qte.outcome 'lose';
 *   - minigame.outcome  'cancel' (the lose/escape leg);
 *   - {a:'talent',answer:0|1}  the talent yes/no press; {a:'talent',answer:2} the countdown X leg (wait it
 *     out, no press); {a:'talent-swipe',dx,dy} the talk-stop swipe (> 99 px on one axis, design px);
 *     {a:'talent-skip'} let the stop window pass unswiped; {a:'menu',mode:2} the op196 close;
 *     {a:'menu',row:N} (v1) the mission-row tap — only a row the menu LISTS now (GetClearGoalState != 0);
 *     {a:'menu',episode:N} (v1.1) the episode-hub entry (the FALSE arm: StartGame(epi,-1) -> hub map -> hub
 *     prologue RAW — entering the hub is what LISTS the episode's first mission row);
 *   - {a:'pass',item,char}  the inventory PASS of `item` to pass slot `char` (PassItem @0x159844): select the item,
 *     tap `_sgPassBut<char>` — shown for EVERY stored slot char < CheckCntExistPassChar() (SV3; CheckNShowPassTxt
 *     @0x159094 only picks the pass text). With `uid` (+ `at`) the pass-armed cursor then taps that object in the
 *     same step (an item with no PASS script: the inventory closes keeping the arm; op208 reads the char);
 *   - minigame scratch `input {rub:'serpentine', strokes, dabs}`  the rub's stroke count and the running dab
 *     total it reached (fed against the production area, form 10: 164,400 px);
 *   - start.setup / start.checkpoint  the host verbs / carried store the plan starts from.
 * THE RE-OPENED INVENTORY (SV3 fix, reverify:SV3 MF1): a script that ends in op251 leaves the inventory open
 * (`sim.inven`: 1 = USE type, 0 = OK type). The executor then FAILS a field tap made with an item still armed
 * (`tap:<uid>:inven-reopened`: the only field exit, GoGame, drops the arm), and every field / HUD step (tap, pan,
 * menu, disarm) while an OK-type one is up (`...:inven-open-ok-type`: no GoGame). A use / pass press (or a merge that
 * fires) leaves the form; with nothing armed a USE-type inventory costs the touch layer one GoGame and nothing else.
 */
import { Sim } from './sim.mjs';
import { makeRoot, startSimForExecution } from './search.mjs';
import * as hands from './hands.mjs';

export const DSL_VERSION = '1.1';

export function describeStart(startState) {
  if (startState.checkpoint) return { checkpoint: true, map: startState.checkpoint.fieldNo };
  const setup = startState.setup ?? [];
  const ep = setup.find((s) => s.startEpisode);
  const out = {};
  if (ep && ep.startEpisode.goalIdx !== undefined) out.episodeRow = ep.startEpisode.goalIdx;
  const blocks = setup.filter((s) => s.startBlock !== undefined);
  if (blocks.length) out.block = blocks[blocks.length - 1].startBlock;
  const lf = setup.find((s) => s.loadField !== undefined);
  if (lf && !ep) out.map = lf.loadField; // an episode row stages through map 0; the map the player plays is the plan's `end`/expect.map
  out.setup = setup.map((s) => ({ ...s }));
  if (startState.inv) {
    // a hand-seeded / loaded inventory: NOT a player route unless it came from a save (kept for the reader)
    const dv = new DataView(startState.inv.buffer, startState.inv.byteOffset, startState.inv.byteLength);
    const items = [];
    for (let i = 0; i < 9; i += 1) { const id = dv.getInt16(i * 3, true); if (id === -1) break; items.push(id); }
    out.hands = items;
  }
  return out;
}

/**
 * Replay `path` from the root, record, and cut at the step that shows the map the goal was reached on, after the
 * LAST step that still shows `home` (SV2: an excursion that returns inside one drain — map 1's 2100 on map 159 and
 * back at 2101, map 5's 135, map 8's 131 — is not the exit; SV1 cut at the first other map, so map 1's plan ended on
 * the excursion and its tap / menu steps fell into `arrival`). Transit maps crossed on the way out stay in the plan.
 */
export function buildPlan(env, startState, path, goal = {}, mkIn = null) {
  const mk = mkIn ?? makeRoot(env, startState);
  const sim = mk();
  const prelude = mk.prelude ?? [];
  const preludeLen = prelude.length;
  const r = path.length ? sim.applyPath(path) : { ok: true };
  if (!r.ok) return { ok: false, why: r.why };
  const home = sim.home;
  const all = prelude.concat(sim.planSteps());
  let cut = all.length;
  const finalMap = sim.fieldNo();
  if (goal.leaveMap !== false && goal.map === undefined && goal.block === undefined && goal.event === undefined && !goal.clear && finalMap !== home && finalMap !== null && finalMap !== undefined) {
    // only the steps AFTER the prelude can be the exit (the prelude's own taps may cross other maps on the way to `home`)
    let from = preludeLen;
    for (let i = preludeLen; i < all.length; i += 1) if (all[i].expect && all[i].expect.map === home) from = i + 1;
    const rel = all.slice(from).findIndex((s) => s.expect && s.expect.map === finalMap);
    if (rel >= 0) cut = from + rel + 1;
  }
  const steps = all.slice(0, cut);
  const arrival = all.slice(cut);
  const last = steps[steps.length - 1];
  return {
    ok: true,
    sim,
    plan: {
      dsl: DSL_VERSION,
      start: describeStart(startState),
      steps,
      end: { map: last?.expect?.map ?? sim.fieldNo(), block: last?.expect?.block ?? sim.loop.block },
    },
    arrival,
    preludeLen,
    home,
  };
}

/**
 * A readable walkthrough of a macro path: after every action the block the
 * tap/merge/verdict fired, the map, the hands and the event bits it newly set.
 * (One replay from the same root the search used; nothing is decided here.)
 */
export function narrate(env, startState, path, mkIn = null) {
  const mk = mkIn ?? makeRoot(env, startState);
  const sim = mk();
  const bitsNow = () => new Set(sim.atoms().filter((a) => /^b\d+$/.test(a)).map((a) => Number(a.slice(1))));
  let before = bitsNow();
  const out = [];
  path.forEach((a, i) => {
    const pathLen = sim.loop.crossState().path.length;
    const r = sim.act(a);
    const after = bitsNow();
    out.push({
      i,
      action: a,
      ok: r.ok,
      fired: sim.loop.crossState().path.slice(pathLen),
      block: sim.loop.block,
      map: sim.fieldNo(),
      items: sim.slots(),
      newBits: [...after].filter((b) => !before.has(b)),
      end: sim.end?.end ?? null,
    });
    before = after;
  });
  return out;
}

// ---------------------------------------------------------------------------
// Reference executor
// ---------------------------------------------------------------------------

function playKeypadFromInput(loop, input) {
  const key = String(input);
  loop.minigameInput(function type() {
    const st = this;
    if (typeof st.tick !== 'function' || typeof st.digit !== 'function') return;
    st.tick(); st.tick();
    for (const c of key) st.digit(c === '*' ? 10 : c === '#' ? 11 : Number(c));
    st.enter();
    for (let t = 0; t < 75 && !st.verdict().decided; t += 1) st.tick();
  });
}

function playMinigameFromStep(env, loop, step) {
  const f = hands.minigameFacts(loop);
  if (!f) return { ok: false, why: 'no-minigame' };
  if (step.outcome === 'cancel') return hands.playMinigameCancel(loop);
  const kind = hands.minigameDslKind(f.game, f.variant);
  if (kind !== step.kind) return { ok: false, why: `minigame-kind:${kind}!=${step.kind}` };
  const scratch = env.scratchGeometry ? env.scratchGeometry() : null;
  switch (kind) {
    case 'scratch': {
      // replay EXACTLY the recorded rub (its stroke count): the running dab total against the production area
      if (!scratch || !scratch.area) return { ok: false, why: 'minigame-scratch-no-geometry' };
      const strokes = Number.isInteger(step.input?.strokes) ? step.input.strokes : hands.SCRATCH_MAX_STROKES;
      const rub = hands.rubScratch(loop, scratch, { maxStrokes: strokes });
      if (Number.isInteger(step.input?.dabs) && rub.dabs !== step.input.dabs) return { ok: false, why: `minigame-scratch-dabs:${rub.dabs}!=${step.input.dabs}` };
      break;
    }
    case 'roll':
      loop.minigameInput(function roll() {
        const st = this;
        for (let i = 0; i < st.wheels.length; i += 1) {
          const delta = (step.input[i] - st.wheels[i] + 10) % 10;
          if (delta) st.roll(i, delta);
        }
      });
      break;
    case 'keypad': case 'type2': case 'morse': playKeypadFromInput(loop, step.input); break;
    case 'passDecode':
      loop.minigameInput(function pass() {
        const st = this;
        for (let i = 0; i < 11; i += 1) st.tick();
        for (const c of String(step.input).slice(0, 3)) st.keyPress(c === '*' ? 10 : c === '#' ? 11 : Number(c));
        st.enter();
        for (let t = 0; t < 46 && !st.verdict().decided; t += 1) st.tick();
      });
      break;
    default: return hands.playMinigameWin(loop, { scratch }); // dial / lockpick: the gesture is model-driven
  }
  return loop.verdictState().minigame === null ? { ok: true } : { ok: false, why: `minigame-inert:${kind}` };
}

/**
 * Execute a plan's DSL steps on a fresh Sim. No auto-advance: between steps the
 * loop only ticks (host duties: record supply) until the VM parks on a player
 * wait. Returns `{ ok, stepsRun, failures, trace, sim }`.
 */
export function executePlan(env, startState, plan, { stopAtFirstFailure = true } = {}) {
  return runSteps(env, startSimForExecution(env, startState), plan, stopAtFirstFailure);
}

function pump(sim) {
  const l = sim.loop;
  for (let n = 0; n < 40000; n += 1) {
    const r = sim.tickOnce();
    if (r.status === 'refused') return { end: 'dead', why: `refused:${r.refusal?.name}` };
    // SV4: pause at an open talent question AND at an armed talk-stop window (the plan's next step answers
    // either; an unaware executor refuses the v1.1 kinds by name)
    const tv = typeof l.talentView === 'function' ? l.talentView() : null;
    if (tv && tv.select && tv.select.phase === 'open') {
      const t = l.verdictState().talent;
      if (t && !t.resolved) return { end: 'talent' };
    }
    const stop = tv && tv.talk && tv.talk.stop;
    if (tv && stop && stop.armed && !stop.act) return { end: 'talent-stop' };
    const w = l.waits();
    if (w.includes('choice') || w.includes('text') || w.includes('itempop') || w.includes('printpopup')) return { end: 'wait' };
    if (r.status === 'seam') return { end: r.refusal?.kind === 'verdict' ? 'verdict' : 'dead', why: r.refusal?.name };
    if (r.status === 'done' || r.status === 'idle') return { end: 'quiet' };
  }
  return { end: 'dead', why: 'tick-budget' };
}

function runSteps(env, sim, plan, stopAtFirstFailure) {
  const l = sim.loop;
  const failures = [];
  const trace = [];
  let n = 0;
  // the start: the loop has been armed by `setup`; the first frames run before the first step
  pump(sim);
  for (const step of plan.steps) {
    n += 1;
    let res = { ok: true };
    switch (step.a) {
      case 'advance': {
        const w = l.waits();
        if (w.includes('text')) l.advanceText();
        else if (w.includes('itempop')) l.closePopup();
        else if (w.includes('printpopup')) l.resolvePrintPopup();
        else res = { ok: false, why: `advance:no-tap-wait:[${w.join(',')}]` };
        break;
      }
      case 'pan': {
        // a drag is field input: none while an OK-type inventory (op251, no GoGame) is open; a USE-type one is left by
        // GoGame, which drops an arm (so no arm made before the re-open reaches the field)
        if (sim.inven === 0) { res = { ok: false, why: 'pan:inven-open-ok-type' }; break; }
        if (sim.inven !== null && sim.cursor().armed) { res = { ok: false, why: 'pan:inven-reopened' }; break; }
        sim.inven = null;
        const r = l.fieldPan(step.dx, step.dy);
        res = r.refusal ? { ok: false, why: r.refusal } : { ok: true };
        if (res.ok && step.expect?.cam && (step.expect.cam.x !== r.cam.x || step.expect.cam.y !== r.cam.y)) res = { ok: false, why: `pan-cam:${JSON.stringify(r.cam)}!=${JSON.stringify(step.expect.cam)}` };
        break;
      }
      case 'tap': case 'use': {
        if (step.a === 'use') {
          const slot = sim.slots().lastIndexOf(step.item);
          if (slot < 0) { res = { ok: false, why: `use:not-held:${step.item}` }; break; }
          const u = l.invenUse(slot, sim.useScriptOf(step.item));
          if (u.armed === false) { res = { ok: false, why: `use:not-armed:${step.item}` }; break; }
          sim.inven = null; // the USE / Ok press leaves the form (a fired script's own op251 may re-open it)
        }
        if (step.uid !== undefined) {
          // SV3 fix MF1: after an op251 re-open every tap goes to the inventory. An OK-type one has no GoGame; a USE-type
          // one is left by GoGame, which drops the arm (leg 0 @0x1aa268-72) — so an ARMED tap is impossible there
          if (sim.inven === 0) { res = { ok: false, why: `tap:${step.uid}:inven-open-ok-type` }; break; }
          if (sim.inven !== null && sim.cursor().armed) { res = { ok: false, why: `tap:${step.uid}:inven-reopened` }; break; }
          sim.inven = null; // nothing armed: the touch layer's GoGame changes nothing
          const p = sim.tapPlan(step.uid);
          if (!p) { res = { ok: false, why: `untappable:${step.uid}` }; break; }
          if (p.pan) { res = { ok: false, why: `tap:${step.uid}:needs-pan(${p.pan.dx},${p.pan.dy})` }; break; }
          const r = l.fieldScreenTap(p.at.x, p.at.y);
          if (r.refusal || r.objectId !== step.uid) res = { ok: false, why: `tap:${step.uid}:${r.refusal ?? `hit-${r.objectId}`}` };
        }
        break;
      }
      case 'pass': {
        // the inventory shows `_sgPassBut<c>` for every stored slot c < CheckCntExistPassChar() (inven.js hitsRoP6Inven)
        const slot = sim.slots().lastIndexOf(step.item);
        const pass = l.itemState().pass;
        if (slot < 0) { res = { ok: false, why: `pass:not-held:${step.item}` }; break; }
        if (!pass || !(Math.min(2, pass.count) > step.char)) { res = { ok: false, why: `pass:not-shown:${step.item}@${step.char}` }; break; }
        const u = l.invenPass(slot, sim.passScriptOf(step.item), step.char);
        if (u.armed === false) { res = { ok: false, why: `pass:not-armed:${step.item}` }; break; }
        sim.inven = null; // the PASS press leaves the form
        if (step.uid !== undefined) {
          // the pass-armed tap of the same step (no PASS script fired: nothing to settle in between)
          const p = sim.tapPlan(step.uid);
          if (!p) { res = { ok: false, why: `untappable:${step.uid}` }; break; }
          if (p.pan) { res = { ok: false, why: `pass-tap:${step.uid}:needs-pan(${p.pan.dx},${p.pan.dy})` }; break; }
          const r = l.fieldScreenTap(p.at.x, p.at.y);
          if (r.refusal || r.objectId !== step.uid) res = { ok: false, why: `pass-tap:${step.uid}:${r.refusal ?? `hit-${r.objectId}`}` };
        }
        break;
      }
      case 'merge': {
        const slots = sim.slots();
        const i = slots.indexOf(step.x);
        const j = step.x === step.y ? slots.indexOf(step.y, i + 1) : slots.indexOf(step.y);
        if (i < 0 || j < 0) { res = { ok: false, why: `merge:not-held:${step.x}+${step.y}` }; break; }
        const m = l.invenMerge(i, j);
        if (m.silent || m.rc === -1 || m.rc === null) { res = { ok: false, why: `merge:refused:${step.x}+${step.y}` }; break; }
        let fired = m.fired ?? null;
        if (m.popup && m.popup.itempop) fired = l.invenMergePopClose().fired ?? null;
        if (fired !== null) sim.inven = null; // a fired merge script leaves the form
        break;
      }
      case 'choice': {
        const r = l.answerChoice(step.row);
        if (typeof r.verb !== 'string' || !r.verb.startsWith('choice:')) res = { ok: false, why: `choice:${String(r.verb)}` };
        break;
      }
      case 'qte': {
        const r = step.outcome === 'lose' ? hands.playQteLose(l, () => sim.tickOnce()) : hands.playQteWin(l, () => sim.tickOnce());
        if (!r.ok) res = { ok: false, why: r.why };
        else if ((step.kind === 'tabrush' ? 'tabRush' : step.kind) !== r.kind) res = { ok: false, why: `qte-kind:${r.kind}!=${step.kind}` };
        break;
      }
      case 'minigame': res = playMinigameFromStep(env, l, step); break;
      case 'talent': {
        if (step.answer === 2) {
          // the countdown X leg: no press — the question must resolve itself (the fire is the cross
          // `verdict:talent:*`; the clock's answered count is not on the player-visible view)
          const n0 = l.crossState().path.length;
          for (let i = 0; i < 2000; i += 1) {
            const rr = sim.tickChecked();
            if (rr.end === 'dead') { res = { ok: false, why: rr.why }; break; }
            if (l.crossState().path.length !== n0) break;
          }
          const tail = l.crossState().path.at(-1);
          if (res.ok && l.crossState().path.length === n0) res = { ok: false, why: 'talent:timeout-inert' };
          else if (res.ok && (!tail || !tail.startsWith('verdict:talent:'))) res = { ok: false, why: `talent:timeout-cross:${tail}` };
        } else {
          const r = l.talentPress(step.answer);
          if (r.status !== 'pressed') res = { ok: false, why: `talent:${r.status}` };
        }
        break;
      }
      case 'talent-swipe': {
        const dx = Number(step.dx) || 0;
        const dy = Number(step.dy) || 0;
        // the device rule: the finger leaves its press point by MORE than 99 px on either axis
        if (!(Math.abs(dx) > 99 || Math.abs(dy) > 99)) { res = { ok: false, why: `talent-swipe:under-99px:${dx},${dy}` }; break; }
        const r = l.talentSwipe(dx, dy);
        if (r.status !== 'stopped') res = { ok: false, why: `talent:swipe:${r.status}` };
        break;
      }
      case 'talent-skip': {
        // the window must pass unswiped (no fire: the STOP act never ran)
        for (let i = 0; i < 40000; i += 1) {
          const rr = sim.tickChecked();
          if (rr.end === 'dead') { res = { ok: false, why: rr.why }; break; }
          const st = l.talentView()?.talk?.stop;
          if (!st || !st.armed) break;
        }
        break;
      }
      case 'menu': {
        if (step.episode !== undefined) {
          // the episode-hub entry (the FALSE arm): StartGame(epi,-1) -> hub map -> RunMapFirstScript fires the
          // hub prologue RAW (epi 1: 31 -> 31002 -> 32 -> 32002 op220 lists goal 120) — like the mission-row tap
          const se = l.startEpisode({ epiNum: step.episode, goalIdx: -1 });
          if (se.refusal || se.hubMap === null || se.hubMap === undefined) { res = { ok: false, why: `menu-episode:${se.refusal ?? 'no-hub'}` }; break; }
          const hb = env.slmBytes(se.hubMap);
          if (!hb) { res = { ok: false, why: `menu-episode:no-record:${se.hubMap}` }; break; }
          env.ensureSprites(hb);
          l.loadFieldBytes(hb, se.hubMap);
          const mf = l.mapFirstScript();
          if (mf.refusal) res = { ok: false, why: `menu-episode:${mf.refusal}` };
          sim.inven = null;
          break;
        }
        if (step.row !== undefined) {
          // the mission-row tap: StartGame(1,1,epi,row) -> map 0 -> RunMapFirstScript fires the row RAW
          const row = env.ladder().find((r) => r.goalIdx === step.row);
          if (!row || l.getClearGoalState(row.goalIdx) === 0) { res = { ok: false, why: `menu-row-not-listed:${step.row}` }; break; }
          const se = l.startEpisode({ epiNum: row.epi, goalIdx: row.goalIdx });
          const b0 = env.slmBytes(0);
          if (se.refusal || !b0) { res = { ok: false, why: `menu-row:${se.refusal ?? 'no-map-0'}` }; break; }
          l.loadFieldBytes(b0, 0);
          const mf = l.mapFirstScript();
          if (mf.refusal) res = { ok: false, why: `menu-row:${mf.refusal}` };
          sim.inven = null;
          break;
        }
        // the HUD Talk / Back sit on the state-0 form: an OK-type inventory (no GoGame) cannot get there
        if (sim.inven === 0) { res = { ok: false, why: 'menu:inven-open-ok-type' }; break; }
        sim.inven = null;
        const o = l.openIngameMenu(step.mode ?? 2);
        const c = o.armed ? l.closeIngameMenu() : null;
        if (!c || c.fired === null || c.fired === undefined) res = { ok: false, why: 'menu-fires-nothing' };
        break;
      }
      case 'disarm':
        // GoGame: shown for the USE type only (SetInvenType @0x1a9594 / @0x1a95e6)
        if (sim.inven === 0) { res = { ok: false, why: 'disarm:inven-open-ok-type' }; break; }
        l.invenClose();
        sim.inven = null;
        break;
      default: res = { ok: false, why: `unknown-step:${step.a}` };
    }
    let settled = { end: 'n/a' };
    if (res.ok) settled = pump(sim);
    if (res.ok && settled.end === 'dead') res = { ok: false, why: settled.why };
    if (res.ok && step.expect) {
      const now = sim.expectNow();
      const e = step.expect;
      const bad = [];
      if (e.block !== undefined && e.block !== now.block) bad.push(`block ${now.block}!=${e.block}`);
      if (e.map !== undefined && e.map !== now.map) bad.push(`map ${now.map}!=${e.map}`);
      if (e.waits !== undefined && e.waits !== now.waits) bad.push(`waits "${now.waits}"!="${e.waits}"`);
      if (e.item !== undefined && JSON.stringify(e.item) !== JSON.stringify(now.item)) bad.push(`item ${JSON.stringify(now.item)}!=${JSON.stringify(e.item)}`);
      if (bad.length) res = { ok: false, why: `expect: ${bad.join('; ')}` };
    }
    trace.push({ n, a: step.a, ok: res.ok, why: res.why ?? null });
    if (!res.ok) {
      failures.push({ n, step, why: res.why });
      if (stopAtFirstFailure) break;
    }
  }
  return { ok: failures.length === 0, stepsRun: trace.length, failures, trace, sim };
}
