/** RoP4 route replay driver — walks a derived route on the live VM (ANALYSIS ONLY).
 *
 * Takes a derived route from tests/fixtures/rop4-routes/ending-N.json and walks
 * it on a live RoP4GameSession:
 *  - scene routes: loadMap(enter scene) [loader-frame entry, drained], preset
 *    the recorded guard satisfiers through the VM's own bank writers, then
 *    dispatchEvent(tap trigger 2, condChunk) for `tap` arrivals or
 *    dispatchEvent(255, condChunk) for `entry` re-dispatch, and drain.
 *  - system routes: loadMap(system asset) as the harness stand-in for the
 *    native op80/chain arrival (documented per route, not hidden), drain, then
 *    dispatchEvent(255, condChunk); `system-entry` routes (ending 35) arrive
 *    through the loadMap itself and need no dispatch.
 * Arrival = an `ending` effect with endingId === N observed strictly AFTER the
 * dispatch mark (entry-side unlocks of other endings do not count) AND the
 * profile end-bit set via getSwitchEnd. The op111 site is additionally proven
 * statically (op111[N] decoded bytes-in-chunk at the recorded offset), RoP2
 * replay style.
 *
 * How this differs from RoP2's tests/fixtures/rop2-routes/_replay.mjs:
  *  - waits are keyed by OPCODE contract, not slots: dialogue/popup/select/
  *    route/showTitle/itemPopup/minigame/qte/battle/tone/cutin/delay/yield/
  *    credits/screen are each released through their own host seam
  *    (advanceDialogue/dismissPopup/respondSelect/respondRoute/
  *    advanceShowTitle/dismissItemPopup/resolveMinigame/resolveQte/
  *    resolveBattle/resolveCredits/tick). The credits roll (op43,
  *    LoadStaff @0x83630, hold while [evmgr+#0x77c] != 0) resolves via
  *    session.resolveCredits (Draw-side FreeStaff @0x7ff90, exactly the
  *    render host call — the op81-bare-hold contract); gameover is
  *    terminal-but-releasable (FreeGameOver @0x809a0
  *    release via session.resolveGameOver, exactly the boot/app host call) —
  *    a route that parks gameover reports PARKED-GAMEOVER only if the resolve
  *    throws; otherwise the drain continues to the ARRIVED / NO-ARRIVAL
  *    scoring unchanged.
 *  - no bank oracle: RoP2 asserts a frozen per-step bank view. Pack 4's route
 *    steps carry no bank snapshots (static derivation only), so the driver
 *    asserts the dispatch queued the recorded run chunk + the terminal op111
 *    arrival. It never weakens a route to make it walk: GATE-HELD,
 *    WRONG-CHUNK, NO-ARRIVAL and ENTRY-* outcomes are returned as data.
 *  - guard satisfaction uses the corpus-recorded satisfiers through the VM's
 *    own writers: gainItem4+selectItem4 (op15 select arm) for useItemEq,
 *    setSwitchSelect4((base<<2)+row := 1) for selectSwitchEq (exactly the
 *    commitSelect4 latch shape), setSwitchEvent(id := 1) per non-(-1) s16-LE
 *    id for defaultSwTriple (the @0x88d4c UM_ByteToInt16 shape — see the
 *    corpus-label note in replay.md: fixture prose prints byte pairs as
 *    "id:value", the native reads s16-LE ids).
 *  - stall limit 9000 steps per drain (RoP2's number): a silently looping
 *    route returns STALL instead of hanging the session.
 *
 * Never imports or touches the frozen corpus writers (derive.mjs/freeze.mjs);
 * reads ending-N.json + scenario bytes only.
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadRoP4Scenario, decodeRoP4Function } from '../../../src/packs/rop4/domain/scenario.js';
import { RoP4GameSession } from '../../../src/packs/rop4/application/vm.js';
import { TRIGGER_ENTRY } from '../../../src/packs/rop1/application/vm.js';
import { getSwitchEnd } from '../../../src/platform/classic/profile.js';
import { ROP4_ENDING_LAYOUT, setSwitchSelect4 } from '../../../src/packs/rop4/domain/state.js';
import { setSwitchEvent } from '../../../src/platform/classic/state.js';
import { gainItem4, selectItem4 } from '../../../src/packs/rop4/domain/inventory.js';

const ROUTE_DIR = fileURLToPath(new URL('.', import.meta.url));
const SCENARIO_FILE = fileURLToPath(new URL('../rop4-scenario/scenario.json', import.meta.url));

/** Stall limit: max pump steps per drain phase (RoP2's 9000 — fail loudly). */
export const REPLAY_STALL_LIMIT = 9000;

let cachedScenario = null;
export function loadReplayScenario() {
  if (!cachedScenario) {
    cachedScenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(SCENARIO_FILE, 'utf8')));
  }
  return cachedScenario;
}

export function loadRoute(N) {
  return JSON.parse(fs.readFileSync(`${ROUTE_DIR}ending-${N}.json`, 'utf8'));
}

function sceneMap(record) {
  return {
    id: record.id,
    imageId: 0,
    doors: [],
    functions: record.functions,
    conditions: record.conditions,
    strings: record.strings,
  };
}

export function freshReplaySession(scenario) {
  // Map-id space mirrors the browser host (boot.js: the full 311-bank
  // space, scenes 0..171 by record.id, systems as op80 values 172..310 via
  // asset-172 — `add r0,r8,#0xac` makes op80 operand v load asset 172+v).
  // The derivation addresses system entry by asset id (site.asset, e.g.
  // 455), so the harness keeps that key AND registers the value-space
  // alias the VM actually transitions through (both point at the same
  // record). Without the alias every op80 hop into a system bank halts
  // "unknown map" — e.g. ending 6's entry tail 171->172 (= asset 344,
  // the first Band-C system bank, NOT one past the end).
  const sceneMaps = [...scenario.byScene.values()].map(sceneMap);
  const systemMaps = [...scenario.bySystem.entries()].flatMap(([asset, record]) => {
    const base = sceneMap(record);
    return [base, { ...base, id: asset - 172 }];
  });
  const maps = [...sceneMaps, ...systemMaps];
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

const s16 = (lo, hi) => {
  const word = (lo & 0xff) | ((hi & 0xff) << 8);
  return word > 32767 ? word - 65536 : word;
};

/** Trigger per arrival verb (tap = DoingOkKey @0x5f38c = 2; dynamics = 0xFF). */
export function triggerForVerb(verb) {
  if (verb === 'tap') return 2;
  return TRIGGER_ENTRY; // 255: entry re-dispatch, system-chain, system-entry
}

/**
 * Drain the session to idle, releasing every RoP4 wait through its own host
 * seam. Entry selects/routes are answered with bar 0, minigames/QTEs resolved
 * to their WIN verdict (observed + logged — the transient one-shot router
 * warning applies: the verdict dispatch is sampled synchronously, never
 * re-read after the drain). Returns a drain record; never throws for VM
 * halts (they are evidence: { stopped: 'halt'|'throw', ... }).
 */
export function drainSession(session, log, limit = REPLAY_STALL_LIMIT) {
  let steps = 0;
  for (;;) {
    if (session.error) {
      return { stopped: 'halt', wait: session.wait, message: session.error.message };
    }
    const snap = session.snapshot();
    const queueEmpty = (snap.queue ?? []).length === 0;
    if (snap.wait === null && queueEmpty && session.pendingMapId == null && session.rop4PendingGoto == null) {
      return { stopped: 'idle', steps };
    }
    steps += 1;
    if (steps > limit) {
      return { stopped: 'stall', wait: snap.wait, queue: snap.queue ?? null, steps };
    }
    const w = snap.wait;
    try {
      if (w === 'dialogue') { session.advanceDialogue(); log.dialogues += 1; }
      else if (w === 'popup') { session.dismissPopup(); log.popups += 1; }
      else if (w === 'select') {
        const sel = session.select;
        log.selects.push({ opcode: sel?.opcode ?? null, chunkId: sel?.chunkId ?? null, options: sel?.options?.length ?? null, groupBase: sel?.groupBase ?? null, answered: 0 });
        session.respondSelect(0);
      } else if (w === 'route') {
        const r = session.route;
        log.routes.push({ routeId: r?.routeId ?? null, count: r?.count ?? null, answered: 0 });
        session.respondRoute(0);
      } else if (w === 'showTitle') { session.advanceShowTitle(); log.showTitles += 1; }
      else if (w === 'itemPopup') { session.dismissItemPopup(); log.itemPopups += 1; }
      else if (w === 'minigame') {
        const mg = session.minigame;
        log.minigames.push({ gameIdx: mg?.gameIdx ?? null, verdict: true });
        session.resolveMinigame(true);
      } else if (w === 'qte') {
        log.qtes.push({ kind: session.qte?.kind ?? null, verdict: true });
        session.resolveQte(true);
      } else if (w === 'battle') {
        log.battles.push({ outcome: 2 });
        session.resolveBattle(2);
      } else if (w === 'gameover') {
        // Host-gated hold with a mapped release: resolveGameOver models
        // FreeGameOver @0x809a0 (+0x141 := 0xFF @0x809b8) and resumes the
        // same chunk, exactly the boot/app host call. Record the park,
        // then keep draining — arrival is still the op111 ending effect +
        // profile end-bit, never the drain state alone.
        log.gameovers = (log.gameovers ?? 0) + 1;
        session.resolveGameOver();
        log.gameoverResolves = (log.gameoverResolves ?? 0) + 1;
      } else if (w === 'credits') {
        // Host-completed hold with a mapped release: resolveCredits models
        // the Draw-side FreeStaff @0x7ff90 (+0x77c := 0 @0x7ffbc) and
        // resumes the same chunk, exactly the render host call (the
        // op81-bare-hold contract — the roll fires only where the script
        // puts op43, never per-ending). Recorded like the gameover pair.
        log.credits = (log.credits ?? 0) + 1;
        session.resolveCredits();
        log.creditsResolves = (log.creditsResolves ?? 0) + 1;
      } else if (w === 'battleCheck') {
        // Host-gated hold with a mapped release (H1 `camera-effect-ops-
        // collapse` op25 twin): TickMovie-25 @0x870d0 holds while
        // [evmgr+#0xf7] != 0, cleared ONLY Draw-side (@0x80a18 teardown),
        // minigame-side or bulk init — no script clearer. resolveBattleCheck
        // mirrors the Draw teardown exactly like resolveGameOver mirrors
        // FreeGameOver. Recorded as the park/resolve pair.
        log.battleChecks = (log.battleChecks ?? 0) + 1;
        session.resolveBattleCheck();
        log.battleCheckResolves = (log.battleCheckResolves ?? 0) + 1;
      }
      else session.tick(); // delay/yield/tone/cutin/hold/camera parks + op35/op45 tails
      log.ticks += 1;
    } catch (e) {
      return { stopped: 'throw', wait: w, message: e?.message ?? String(e), steps };
    }
  }
}

function blankLog() {
  return { ticks: 0, dialogues: 0, popups: 0, selects: [], routes: [], showTitles: 0, itemPopups: 0, minigames: [], qtes: [], battles: [], gameovers: 0, gameoverResolves: 0, credits: 0, creditsResolves: 0 };
}

/**
 * Apply the corpus-recorded satisfiers for a dispatch step's gate through the
 * VM's own bank writers. Returns { applied: [...], failures: [...] } — a
 * failure (e.g. selectItem4 refuses: item not held) is corpus evidence, never
 * patched around.
 */
export function applySatisfiers(session, gate) {
  const applied = [];
  const failures = [];
  for (const pred of gate ?? []) {
    if (pred.code === 14) {
      const item = pred.operands[0];
      const gained = gainItem4(session.game, item);
      const armed = selectItem4(session.game, item);
      if (armed.selected === true) {
        applied.push(`useItemEq: gain+select item ${item} (slot ${gained.slot}, cursorType 1)`);
      } else {
        failures.push(`useItemEq: selectItem4 refused item ${item} (not held — recorded "arm + use item ${item}" does not arm)`);
      }
    } else if (pred.code === 10) {
      const index = (pred.operands[1] & 0xff) + ((pred.operands[0] & 0xff) << 2);
      setSwitchSelect4(session.game, index, 1);
      applied.push(`selectSwitchEq: select switch ${index} (switch ${pred.operands[0]} row ${pred.operands[1]}) := 1`);
    } else if (pred.code === 3) {
      const ops = Array.from(pred.operands);
      const ids = [s16(ops[0], ops[1]), s16(ops[2], ops[3]), s16(ops[4], ops[5])].filter((id) => id !== -1);
      for (const id of ids) setSwitchEvent(session.game, id, 1);
      applied.push(`defaultSwTriple: event switches ${ids.join(', ')} := 1 (s16-LE @0x88d4c shape)`);
    } else if (pred.code === 18) {
      applied.push('setEdgeMap: no preset (always-true setter, evaluated at dispatch)');
    }
  }
  return { applied, failures };
}

function endingEffectIn(session, fromIndex, id) {
  return session.effects.slice(fromIndex).find((e) => e.type === 'ending' && e.endingId === id) ?? null;
}

function titleReturnOf(session) {
  return session.pendingRequest?.type === 'titleReturn' ? session.pendingRequest : null;
}

/**
 * Walk a scripted-approach route (derive.mjs entry-hop audit): the loader
 * entry already hopped to the return scene. Satisfy the recorded return gate
 * through the VM's own bank writers, tap-dispatch the return cond, drain
 * through the re-entry (select answered bar 0, op35 chain into the gate
 * func), and score the terminal exactly like the single-dispatch path.
 * Never throws for route outcomes; throws only for harness misuse.
 */
export function replayApproach(N, { scenario, session, entryDrain, log, route, site, runStep, returnStep, reenterStep }) {
  const { guardClass } = route;
  const { applied, failures } = applySatisfiers(session, returnStep.gate);
  if (failures.length > 0) {
    return { ending: N, guardClass, status: 'RETURN-SATISFIER-FAILED', titleReturn: titleReturnOf(session), entryDrain, log, applied, detail: failures.join('; ') };
  }
  const fxMark = session.effects.length;
  let dispatched;
  try {
    dispatched = session.dispatchEvent(triggerForVerb(returnStep.via ?? 'tap'), returnStep.returnDispatch);
  } catch (e) {
    return { ending: N, guardClass, status: 'RETURN-DISPATCH-THROW', titleReturn: titleReturnOf(session), entryDrain, log, applied, detail: e?.message ?? String(e) };
  }
  if (dispatched !== true) {
    return { ending: N, guardClass, status: 'RETURN-GATE-HELD', titleReturn: titleReturnOf(session), entryDrain, log, applied, detail: `return dispatchEvent(${returnStep.returnDispatch}) queued nothing — gate ${JSON.stringify(returnStep.gate)} holds shut` };
  }
  const queuedIds = session.funcQueue.map((e) => e.id);
  if (!queuedIds.includes(returnStep.returnRun)) {
    return { ending: N, guardClass, status: 'RETURN-WRONG-CHUNK', titleReturn: titleReturnOf(session), entryDrain, log, applied, detail: `return dispatched queued F[${queuedIds.join(', ')}], route returns via F${returnStep.returnRun}` };
  }
  const runDrain = drainSession(session, log);
  const titleReturn = titleReturnOf(session);
  if (session.mapId !== returnStep.returnTo) {
    return { ending: N, guardClass, status: 'RETURN-NAVIGATED', titleReturn, entryDrain, runDrain, log, applied, detail: `return transitioned ${returnStep.from} -> ${session.mapId}, expected ${returnStep.returnTo}` };
  }
  const answered = log.selects.map((s) => s.groupBase);
  if (!answered.includes(reenterStep.selectAnswer.switch)) {
    return { ending: N, guardClass, status: 'RETURN-NO-SELECT', titleReturn, entryDrain, runDrain, log, applied, detail: `re-entry presented selects [${answered.join(', ')}], expected groupBase ${reenterStep.selectAnswer.switch} (F${reenterStep.runFunc} op107)` };
  }
  const hit = endingEffectIn(session, fxMark, N);
  const bit = getSwitchEnd(session.profile, N, ROP4_ENDING_LAYOUT);
  if (hit && bit === 1) {
    const tail = runDrain.stopped === 'idle' ? '' : ` (return drain stopped ${runDrain.stopped}${runDrain.message ? `: ${runDrain.message}` : ''})`;
    return { ending: N, guardClass, status: 'ARRIVED', via: 'approach', titleReturn, entryDrain, runDrain, log, applied, detail: `op111[${N}] F${site.funcChunk}@${site.byteOffset} unlocked via scripted approach (profile bit 1)${tail}` };
  }
  if (runDrain.stopped === 'gameover') {
    let parkNote = 'gameover';
    try {
      const runRec = site.bank === 'scene' ? scenario.byScene.get(site.scene) : scenario.bySystem.get(site.asset);
      const runChunk = runRec.functions.chunks.find((c) => c.id === runStep.run);
      const ins = decodeRoP4Function(runChunk.hex, { mapId: runRec.id, chunkId: runChunk.id });
      const at = ins.findIndex((i) => i.offset === site.byteOffset);
      const prev = at > 0 ? ins[at - 1] : null;
      if (prev) parkNote = `op${prev.opcode}@${prev.offset} parks gameover, site op111[${N}]@${site.byteOffset} is the next instruction`;
    } catch { /* static note best-effort; live outcome stands */ }
    return { ending: N, guardClass, status: 'PARKED-GAMEOVER', via: 'approach', titleReturn, entryDrain, runDrain, log, applied, detail: `${parkNote} (no op111[${N}] ending effect, bit ${bit})` };
  }
  if (runDrain.stopped !== 'idle') {
    return { ending: N, guardClass, status: `RETURN-${runDrain.stopped.toUpperCase()}`, titleReturn, entryDrain, runDrain, log, applied, detail: `${runDrain.message ?? runDrain.stopped} (no op111[${N}] ending effect, bit ${bit})` };
  }
  return { ending: N, guardClass, status: 'NO-ARRIVAL', via: 'approach', titleReturn, entryDrain, runDrain, log, applied, detail: `approach drained idle with no op111[${N}] ending effect (bit ${bit})` };
}

/**
 * Walk route N on the live VM. Options: { satisfy: bool, scenario }.
 * Returns a result record (status ARRIVED iff the op111 site ran live).
 * Never throws for route outcomes; throws only for harness misuse.
 */
export function replayEnding(N, { satisfy = false, scenario = null } = {}) {
  const sc = scenario ?? loadReplayScenario();
  const route = loadRoute(N);
  if (route.status !== 'VERIFIED-STATIC' || !route.site) {
    return { ending: N, guardClass: null, status: 'NOT-DERIVED', detail: route.fail ?? route.status };
  }
  const { site, steps, arrival, guardClass } = route;
  const log = blankLog();

  // Static site proof (RoP2 shape): op111[N] really sits at the recorded offset.
  const record = site.bank === 'scene' ? sc.byScene.get(site.scene) : sc.bySystem.get(site.asset);
  if (!record) return { ending: N, guardClass, status: 'SITE-MISSING-BANK', detail: `bank ${site.bank}:${site.bank === 'scene' ? site.scene : site.asset} absent` };
  const chunk = record.functions.chunks.find((c) => c.id === site.funcChunk);
  if (!chunk) return { ending: N, guardClass, status: 'SITE-MISSING-CHUNK', detail: `F${site.funcChunk} absent` };
  const siteIns = decodeRoP4Function(chunk.hex, { mapId: record.id, chunkId: chunk.id })
    .find((i) => i.offset === site.byteOffset);
  if (!siteIns || siteIns.opcode !== 111 || siteIns.operands[0] !== N) {
    return { ending: N, guardClass, status: 'SITE-MISMATCH', detail: `F${site.funcChunk}@${site.byteOffset} decodes op${siteIns?.opcode} not op111[${N}]` };
  }

  const dispatchStep = steps.find((s) => s.dispatch !== undefined);
  const runStep = steps.find((s) => s.op === 111);
  const enterStep = steps.find((s) => s.enter !== undefined);
  const entryId = enterStep !== undefined ? enterStep.enter : site.asset;

  const session = freshReplaySession(sc);
  let entryDrain;
  try {
    session.loadMap(entryId);
  } catch (e) {
    return { ending: N, guardClass, status: 'ENTRY-HALT', entryDrain: null, log, detail: e?.message ?? String(e) };
  }
  entryDrain = drainSession(session, log);
  if (entryDrain.stopped !== 'idle') {
    let detail = entryDrain.message ?? null;
    if (entryDrain.stopped === 'gameover') {
      // Name the parking instruction live (queue head pc-1), the entry-side
      // twin of the run-drain park note below — a null detail would be an
      // invisible pin.
      try {
        const head = session.funcQueue.find((e) => e.pc > 0 && e.pc <= e.instructions.length) ?? session.funcQueue[0];
        const prev = head && head.pc > 0 ? head.instructions[head.pc - 1] : null;
        if (prev) detail = `entry gameover parks at op${prev.opcode}@${prev.offset} (F${head.id} map ${session.mapId})`;
      } catch { /* live note best-effort; the status stands */ }
    }
    return { ending: N, guardClass, status: `ENTRY-${entryDrain.stopped.toUpperCase()}`, titleReturn: titleReturnOf(session), entryDrain, log, detail };
  }
  if (session.mapId !== entryId) {
    // Scripted-approach routes (derive.mjs entry-hop audit) EXPECT this hop:
    // the first-enter lands in the hop target, and the route walks back via
    // the recorded return dispatch + re-entry chain. Bare-enter routes with
    // no scripted return keep the ENTRY-NAVIGATED pin.
    const returnStep = steps.find((s) => s.returnTo !== undefined);
    const reenterStep = steps.find((s) => s.reenter !== undefined);
    if (returnStep === undefined || reenterStep === undefined || session.mapId !== returnStep.from) {
      // An entry-phase unlock of this route's own ending can happen under
      // the boot-mirror resolve (ending 6: the entry gameover hold sits one
      // instruction before its op111 site, so resolving walks the site
      // before the dispatch). Arrival still needs a post-dispatch unlock —
      // entry-side unlocks of any ending never count — but the fact is
      // recorded so the pin names it instead of burying it.
      const preHit = endingEffectIn(session, 0, N);
      const pre = (preHit && getSwitchEnd(session.profile, N, ROP4_ENDING_LAYOUT) === 1)
        ? `; note: op111[${N}] fired during entry (pre-dispatch unlock, profile bit 1 — the scene loss still stands)`
        : '';
      return { ending: N, guardClass, status: 'ENTRY-NAVIGATED', titleReturn: titleReturnOf(session), entryDrain, log, detail: `entry transitioned ${entryId} -> ${session.mapId} (op80); route dispatch scene lost${pre}` };
    }
    return replayApproach(N, { scenario: sc, session, entryDrain, log, route, site, runStep, returnStep, reenterStep });
  }
  // Entry-completed routes (ending 35 system-entry, plus routes 18/20/36/37/38
  // whose loader-entry C0 -> F0 auto-chain already ran F_site, unlocked
  // op111[N], and ended at op39's ChangeFrame(1, 0) titleReturn) arrive
  // through the entry drain itself without erasing pendingRequest or
  // re-dispatching on the terminated GameFrame.
  const entryTitleReturn = titleReturnOf(session);
  const earlyHit = endingEffectIn(session, 0, N);
  if (earlyHit && (dispatchStep === undefined || arrival?.verb === 'system-entry' || entryTitleReturn !== null)) {
    const bit = getSwitchEnd(session.profile, N, ROP4_ENDING_LAYOUT);
    return { ending: N, guardClass, status: bit === 1 ? 'ARRIVED' : 'NO-ARRIVAL', via: 'entry', titleReturn: entryTitleReturn, entryDrain, runDrain: null, applied: [], log, detail: `op111[${N}] F${site.funcChunk}@${site.byteOffset} unlocked via entry (profile bit ${bit})` };
  }
  // If the entry drain ended at an op39 titleReturn without unlocking N (e.g.
  // ending 21 on scene 86, whose bar-0 entry battle routes F0 -> F5 -> F7 ->
  // BattleEnd(20) -> C20 -> F2 and terminates at ending 20's op39), retain
  // pendingRequest and report ENTRY-TITLE-RETURN: natively ChangeFrame(1, 0)
  // frees the GameFrame so C5 cannot be dispatched on this session.
  if (entryTitleReturn !== null) {
    return { ending: N, guardClass, status: 'ENTRY-TITLE-RETURN', titleReturn: entryTitleReturn, entryDrain, runDrain: null, applied: [], log, detail: `entry terminated at titleReturn on map ${session.mapId} (op39 -> ChangeFrame(1, 0)); route dispatch C${dispatchStep?.dispatch ?? '?'} unreachable on terminated GameFrame` };
  }

  let applied = [];
  if (satisfy) {
    const { applied: did, failures } = applySatisfiers(session, dispatchStep.gate);
    applied = did;
    if (failures.length > 0) {
      return { ending: N, guardClass, status: 'SATISFIER-FAILED', titleReturn: titleReturnOf(session), entryDrain, log, applied, detail: failures.join('; ') };
    }
  }

  const fxMark = session.effects.length;
  let dispatched;
  try {
    dispatched = session.dispatchEvent(triggerForVerb(dispatchStep.via ?? arrival.verb), dispatchStep.dispatch);
  } catch (e) {
    return { ending: N, guardClass, status: 'DISPATCH-THROW', titleReturn: titleReturnOf(session), entryDrain, log, applied, detail: e?.message ?? String(e) };
  }
  if (dispatched !== true) {
    return { ending: N, guardClass, status: 'GATE-HELD', titleReturn: titleReturnOf(session), entryDrain, log, applied, detail: `dispatchEvent(${dispatchStep.dispatch}) queued nothing — gate ${JSON.stringify(dispatchStep.gate)} holds shut` };
  }
  const queuedIds = session.funcQueue.map((e) => e.id);
  if (!queuedIds.includes(runStep.run)) {
    return { ending: N, guardClass, status: 'WRONG-CHUNK', titleReturn: titleReturnOf(session), entryDrain, log, applied, detail: `dispatched queued F[${queuedIds.join(', ')}], route runs F${runStep.run}` };
  }
  const runDrain = drainSession(session, log);
  const titleReturn = titleReturnOf(session);
  // Arrival is checked on EVERY post-dispatch outcome: a run chunk that
  // unlocks op111[N] and then parks gameover (or halts later on a sibling
  // queued func) still walked the route — the ending effect + profile bit
  // are the arrival proof, not the drain state.
  const hit = endingEffectIn(session, fxMark, N);
  const bit = getSwitchEnd(session.profile, N, ROP4_ENDING_LAYOUT);
  if (hit && bit === 1) {
    const tail = runDrain.stopped === 'idle' ? '' : ` (run drain stopped ${runDrain.stopped}${runDrain.message ? `: ${runDrain.message}` : ''})`;
    return { ending: N, guardClass, status: 'ARRIVED', titleReturn, entryDrain, runDrain, log, applied, detail: `op111[${N}] F${site.funcChunk}@${site.byteOffset} unlocked (profile bit 1)${tail}` };
  }
  if (runDrain.stopped === 'gameover') {
    // Name the parking instruction and its distance to the site: the corpus
    // pattern is op26 immediately before op111 (gameover screen, then the
    // unlock on confirm) — gameover resolution is unmapped on this VM, so
    // the site never executes. Host-gated park, not a derivation error.
    let parkNote = 'gameover';
    try {
      const runRec = site.bank === 'scene' ? sc.byScene.get(site.scene) : sc.bySystem.get(site.asset);
      const runChunk = runRec.functions.chunks.find((c) => c.id === runStep.run);
      const ins = decodeRoP4Function(runChunk.hex, { mapId: runRec.id, chunkId: runChunk.id });
      const at = ins.findIndex((i) => i.offset === site.byteOffset);
      const prev = at > 0 ? ins[at - 1] : null;
      if (prev) parkNote = `op${prev.opcode}@${prev.offset} parks gameover, site op111[${N}]@${site.byteOffset} is the next instruction`;
    } catch { /* static note best-effort; live outcome stands */ }
    return { ending: N, guardClass, status: 'PARKED-GAMEOVER', titleReturn, entryDrain, runDrain, log, applied, detail: `${parkNote} (no op111[${N}] ending effect, bit ${bit})` };
  }
  if (runDrain.stopped !== 'idle') {
    return { ending: N, guardClass, status: `RUN-${runDrain.stopped.toUpperCase()}`, titleReturn, entryDrain, runDrain, log, applied, detail: `${runDrain.message ?? runDrain.stopped} (no op111[${N}] ending effect, bit ${bit})` };
  }
  return { ending: N, guardClass, status: 'NO-ARRIVAL', titleReturn, entryDrain, runDrain, log, applied, detail: `drained idle with no op111[${N}] ending effect (bit ${bit})` };
}
