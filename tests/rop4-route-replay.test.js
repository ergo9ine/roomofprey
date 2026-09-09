/** RoP4 route replay — the 36 derived routes walked on the live VM (no browser).
 *
 * Uses tests/fixtures/rop4-routes/_replay.mjs: loader-frame scene/bank entry,
 * corpus-recorded guard satisfiers through the VM's own bank writers, tap (2)
 * or dynamic (255) dispatch of the gate cond chunk, drain with the per-opcode
 * wait seams, stall limit 9000. Arrival = op111[N] ending effect after the
 * dispatch mark + profile end-bit — never the drain state alone.
 *
 * Gameover scope (settled): the drain resolves EVERY op26 hold through
 * session.resolveGameOver — entry drain as well as run drain — exactly as
 * the browser host does (boot.js runToIdle parks honestly at any host-gated
 * wait; resolveGameover is the unconditional release verb after any park,
 * entry or run, followed by presentEndingIfReached over the pre-resolve
 * window). Each park and each resolve is counted (log.gameovers /
 * log.gameoverResolves); a route that parks reports its hold only if the
 * resolve throws. Exempting entry would model a player who confirms
 * gameovers mid-route but not on entry — an incoherent host.
 *
 * Headline (locked below, drift fails loudly):
 *  - unconditional 25: ARRIVED 20/25 — 3 direct (37, 38, 39, no gameover on
 *    the path) + 2 gallery credits (35, 36) + 15 past the resolved op26 hold
 *    (0, 3, 4, 7, 8, 10, 15, 18, 19, 20, 27, 28, 31, 33, 34: the chunk parks
 *    op26 one instruction before the site, the mapped FreeGameOver release
 *    resumes the chunk, op111 fires live; routes 18/20/35/36/37/38 complete
 *    during loader entry and terminate at op39's ChangeFrame(1, 0) titleReturn
 *    without re-dispatching on the terminated GameFrame);
 *    ENTRY-THROW 0/25; ENTRY-NAVIGATED 4/25 (5, 6, 12, 30);
 *    ENTRY-TITLE-RETURN 1/25 (ending 21 on scene 86: the bar-0 entry battle
 *    routes F0 -> F5 -> F7 -> BattleEnd(20) -> C20 -> F2 and terminates the
 *    GameFrame at ending 20's op39 ChangeFrame(1, 0) before C5 can run; C5 ->
 *    F1 is proven on an explicit fresh-session boundary fixture below).
 *  - PARKED-GAMEOVER 0/25, ENTRY-GAMEOVER 0/25: the resolve scope closed
 *    both groups. Any reappearance means the gameover gate re-closed over
 *    a site (or the resolve regressed) — a VM regression, never silent
 *    drift.
 *  - satisfiable 11 (satisfy:true): ARRIVED 11/11 (every recorded satisfier
 *    latched — zero GATE-HELD, zero SATISFIER-FAILED — including 13/26/29/32
 *    past their cleared op117/op116 walls and 17 past its scripted return,
 *    then past the resolved hold to the site); ENTRY-THROW 0/11.
 * No route hit the stall limit; no dispatch queued the wrong chunk.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  loadReplayScenario,
  freshReplaySession,
  drainSession,
  replayEnding,
  REPLAY_STALL_LIMIT,
} from './fixtures/rop4-routes/_replay.mjs';
import { setSwitchEvent } from '../src/game/state.js';
import { getSwitchEnd } from '../src/game/profile.js';
import { ROP4_ENDING_LAYOUT } from '../src/game/rop4/state4.js';

const scenario = loadReplayScenario();

const UNCONDITIONAL = [0, 3, 4, 5, 6, 7, 8, 10, 12, 15, 18, 19, 20, 21, 27, 28, 30, 31, 33, 34, 35, 36, 37, 38, 39];
const SATISFIABLE = [1, 2, 9, 11, 13, 14, 16, 17, 26, 29, 32];

const unconResults = new Map(UNCONDITIONAL.map((n) => [n, replayEnding(n, { scenario })]));
const satResults = new Map(SATISFIABLE.map((n) => [n, replayEnding(n, { satisfy: true, scenario })]));

/* Former loader-entry fail-closed walls, all landed with creditstaff/screen95:
 * ending-5's op95 wall (map 19 chunk 0 offset 109, case @0x8b2fc) and
 * endings-35/36's op43 walls (maps 455/456, case @0x8b65c). No unconditional
 * route walls on loader entry anymore (asserted in the no-ENTRY-THROW test,
 * not just unlisted). */

function checkArrived(n, res, { resolved }) {
  assert.equal(res.status, 'ARRIVED', `ending-${n}: ${res.status} — ${res.detail}`);
  assert.match(res.detail, new RegExp(`op111\\[${n}\\] F\\d+@\\d+ unlocked (via .+ )?\\(profile bit 1\\)`), `ending-${n} unlocks its site with the profile bit`);
  // The resolve path is pinned, not just the arrival: a resolved arrival
  // parked at least once (gameover count) and every park resolved; a
  // direct arrival never parked. A resolve that starts throwing would move
  // the route out of this group instead of hiding inside it.
  assert.equal(res.log?.gameovers ?? null, resolved ? res.log?.gameoverResolves : 0, `ending-${n} parks and resolves pair up`);
  if (resolved) {
    assert.ok((res.log?.gameovers ?? 0) >= 1, `ending-${n} arrived past a resolved hold — the park must be counted`);
  }
  assert.equal(res.entryDrain?.stopped ?? null, 'idle', `ending-${n} entry settles idle`);
  if (res.runDrain !== null && res.runDrain !== undefined) {
    assert.equal(res.runDrain.stopped, 'idle', `ending-${n} run settles idle past the unlock`);
  }
}

test('rop4 replay: unconditional routes that arrive with no gameover on the path (3/25)', () => {
  // Movement out of this group (into the resolved group) means a gameover
  // hold appeared over the site — a VM change, never silent drift.
  for (const n of [37, 38, 39]) {
    const res = unconResults.get(n);
    checkArrived(n, res, { resolved: false });
    assert.equal(res.titleReturn?.type ?? null, 'titleReturn', `ending-${n} terminates at op39 titleReturn`);
    assert.equal(res.titleReturn?.due ?? null, true, `ending-${n} titleReturn is due on the idle tick`);
  }
  assert.equal(unconResults.get(37).via, 'entry');
  assert.equal(unconResults.get(38).via, 'entry');
  assert.equal(unconResults.get(39).runDrain?.stopped, 'idle');
});

test('rop4 replay: unconditional routes that arrive past the resolved op26 hold (15/25)', () => {
  // Movement out of this group back to PARKED-GAMEOVER means the resolve
  // regressed; movement to ENTRY-THROW means a loader wall re-appeared.
  // Either is VM progress or regress — the park counts stay pinned here.
  for (const n of [0, 3, 4, 7, 8, 10, 15, 18, 19, 20, 27, 28, 31, 33, 34]) {
    checkArrived(n, unconResults.get(n), { resolved: true });
  }
  // Routes whose ending chunk closes with op39 (27 42) leave pendingRequest
  // at titleReturn; routes closing with 72 72 42 (save tail, no op39) leave
  // pendingRequest null. Routes 18 and 20 complete in the entry drain itself
  // (single gameover park/resolve, no second dispatch on a dead GameFrame).
  for (const n of [0, 10, 15, 18, 20, 27, 28, 34]) {
    assert.equal(unconResults.get(n).titleReturn?.type ?? null, 'titleReturn', `ending-${n} ends at op39 titleReturn`);
  }
  for (const n of [3, 4, 7, 8, 19, 31, 33]) {
    assert.equal(unconResults.get(n).titleReturn, null, `ending-${n} ends at op42 save tail without titleReturn`);
  }
  for (const n of [18, 20]) {
    const res = unconResults.get(n);
    assert.equal(res.via, 'entry', `ending-${n} arrives via entry auto-chain before op39 titleReturn`);
    assert.equal(res.runDrain, null, `ending-${n} does not re-dispatch on the terminated GameFrame`);
    assert.equal(res.log?.gameovers, 1, `ending-${n} parks gameover once`);
    assert.equal(res.log?.gameoverResolves, 1, `ending-${n} resolves gameover once`);
  }
});

test('rop4 replay: no unconditional route walls on loader entry (0/25)', () => {
  // The three entry walls (ending-5 op95, endings-35/36 op43) all drained
  // with the creditstaff/screen95 landing: any ENTRY-THROW here means a
  // loader opcode broke under a landed route — the wall names itself,
  // re-pin only from a fresh measurement.
  for (const n of UNCONDITIONAL) {
    const res = unconResults.get(n);
    assert.notEqual(res.status, 'ENTRY-THROW', `ending-${n} still walled: ${res.detail}`);
  }
  assert.deepEqual(
    [...unconResults.values()].filter((r) => r.status === 'ENTRY-THROW').length,
    0,
    'no unconditional ENTRY-THROW remains',
  );
});

test('rop4 replay: gallery endings arrive past the resolved credits hold (35/36)', () => {
  // Movement out of this group back to ENTRY-THROW means the credits
  // resolve regressed; movement to PARKED means a hold stopped resolving.
  // The resolve path is pinned, not just the arrival: every credits park
  // resolved (FreeStaff @0x7ff90 via resolveCredits) and the entry drain
  // settles idle at op39's titleReturn without re-dispatching on the
  // terminated GameFrame. Neither ending parks gameover (gallery ids, no op26).
  for (const n of [35, 36]) {
    const res = unconResults.get(n);
    assert.equal(res.status, 'ARRIVED', `ending-${n}: ${res.status} — ${res.detail}`);
    assert.equal(res.via, 'entry', `ending-${n} completes during entry drain`);
    assert.match(res.detail, new RegExp(`op111\\[${n}\\] F\\d+@\\d+ unlocked (via .+ )?\\(profile bit 1\\)`), `ending-${n} unlocks its site with the profile bit`);
    assert.equal(res.log?.gameovers ?? 0, 0, `ending-${n} never parks gameover`);
    assert.equal(res.log?.credits, 1, `ending-${n} walks its single credits roll`);
    assert.equal(res.log?.creditsResolves, 1, `ending-${n} resolves its single credits roll`);
    assert.equal(res.entryDrain?.stopped ?? null, 'idle', `ending-${n} entry settles idle`);
    assert.equal(res.runDrain, null, `ending-${n} does not re-dispatch after op39 titleReturn`);
    assert.equal(res.titleReturn?.type ?? null, 'titleReturn', `ending-${n} terminates at op39 titleReturn`);
  }
  assert.match(unconResults.get(35).detail, /op111\[35\] F0@213 unlocked/, 'ending-35 unlocks in-chunk with its roll');
  assert.match(unconResults.get(36).detail, /op111\[36\] F1@22 unlocked/, 'ending-36 unlocks one chunk past its roll');
});

test('rop4 replay: ending-21 default entry terminates at ending-20 op39 titleReturn; fresh-session boundary unlocks op111[21]', () => {
  // On scene 86, C0 -> F0 runs an entry battle whose bar-0 select answers
  // ([0, 0]) route F0 -> F5 -> F7 -> op59(CalcBattleParam) -> BattleEnd(20)
  // -> C20 -> F2, which unlocks op111[20] and executes op39 (ChangeFrame(1, 0)
  // @0x89480 -> @0x895f0). Natively that frees the GameFrame, so replayEnding(21)
  // retains session.pendingRequest = { type: 'titleReturn', mapId: 86, due: true }
  // and reports ENTRY-TITLE-RETURN rather than erasing pendingRequest to
  // dispatch C5 on a dead GameFrame.
  const res = unconResults.get(21);
  assert.equal(res.status, 'ENTRY-TITLE-RETURN', `ending-21: ${res.status} — ${res.detail}`);
  assert.deepEqual(res.titleReturn, { type: 'titleReturn', mapId: 86, due: true });
  assert.equal(res.runDrain, null);
  assert.equal(res.log?.gameovers, 1);
  assert.equal(res.log?.gameoverResolves, 1);
  assert.match(res.detail, /entry terminated at titleReturn on map 86 .* route dispatch C5 unreachable/);

  // Fresh-session boundary fixture (direct C5 facade dispatch on an
  // un-terminated scene-86 session): proves the C5 -> F1@281 terminal chain
  // in isolation without mutating a post-op39 session.
  const session = freshReplaySession(scenario);
  const log = { ticks: 0, dialogues: 0, popups: 0, selects: [], routes: [], showTitles: 0, itemPopups: 0, minigames: [], qtes: [], battles: [], gameovers: 0, gameoverResolves: 0, credits: 0, creditsResolves: 0 };
  session.loadMap(86);
  session.funcQueue.length = 0;
  session.wait = null;
  assert.equal(session.pendingRequest, null, 'boundary session has no prior titleReturn');
  assert.equal(session.dispatchEvent(2, 5), true, 'C5 dispatches on live scene-86 session');
  assert.equal(drainSession(session, log).stopped, 'idle', 'C5 -> F1 drains to idle');
  assert.equal(getSwitchEnd(session.profile, 21, ROP4_ENDING_LAYOUT), 1, 'C5 -> F1 unlocks end-bit 21');
  assert.ok(session.effects.some((e) => e.type === 'ending' && e.endingId === 21), 'C5 -> F1 emits op111[21]');
  assert.equal(log.gameovers, 1, 'F1 parks gameover once before op111[21]');
  assert.equal(log.gameoverResolves, 1, 'F1 resolves gameover once');
  assert.deepEqual(session.pendingRequest, { type: 'titleReturn', mapId: 86, due: true }, 'F1 ends at op39 titleReturn');
});

test('rop4 replay: ending-6 entry resolves its hold, fires pre-dispatch, and settles in map 175', () => {
  // The entry gameover hold sits one instruction before the op111[6] site,
  // so the boot-mirror resolve walks the site during ENTRY: the unlock is
  // real (profile bit 1) but pre-dispatch, hence not an arrival. The F1
  // tail then walks 23 -> 29 -> 164 -> ... -> 171 -> 172(= asset 344, first
  // Band-C system bank) -> ... and settles idle in map 175 — dispatch
  // scene lost. Movement to ARRIVED would need a post-dispatch unlock;
  // movement back to ENTRY-GAMEOVER/ENTRY-THROW means the resolve or the
  // system-bank mapping regressed.
  const res = unconResults.get(6);
  assert.equal(res.status, 'ENTRY-NAVIGATED', `ending-6: ${res.status} — ${res.detail}`);
  assert.match(res.detail, /entry transitioned 23 -> 175 \(op80\); route dispatch scene lost/);
  assert.match(res.detail, /op111\[6\] fired during entry \(pre-dispatch unlock, profile bit 1/);
  assert.equal(res.log?.gameovers, 1, 'ending-6 counts its single entry park');
  assert.equal(res.log?.gameoverResolves, 1, 'ending-6 counts its single entry resolve');
  assert.equal(res.entryDrain?.stopped ?? null, 'idle', 'ending-6 entry settles idle in map 175');
});

test('rop4 replay: unconditional entries that navigate away (3/25)', () => {
  // Movement out of this group means a derivable return appeared (as ending
  // 17's did) or the entry hop itself changed shape — check derive.mjs first.
  // Ending-5 joined with the screen95 landing (its op95 entry wall in map
  // 19 chunk 0 drained, and the entry now rides the op80 hop 8 -> 175).
  const res5 = unconResults.get(5);
  assert.equal(res5.status, 'ENTRY-NAVIGATED', `ending-5: ${res5.status} — ${res5.detail}`);
  assert.match(res5.detail, /8 -> 175/);
  const res12 = unconResults.get(12);
  assert.equal(res12.status, 'ENTRY-NAVIGATED', `ending-12: ${res12.status} — ${res12.detail}`);
  assert.match(res12.detail, /51 -> 41/);
  const res30 = unconResults.get(30);
  assert.equal(res30.status, 'ENTRY-NAVIGATED', `ending-30: ${res30.status} — ${res30.detail}`);
  assert.match(res30.detail, /150 -> 151/);
});

test('rop4 replay: satisfiable routes whose recorded satisfiers latch and arrive past the hold (11/11)', () => {
  // Movement out of this group means a satisfier stopped latching
  // (GATE-HELD/SATISFIER-FAILED) or the resolve regressed
  // (PARKED-GAMEOVER) — never silent.
  for (const n of [1, 2, 9, 11, 13, 14, 16, 17, 26, 29, 32]) {
    const res = satResults.get(n);
    if (n === 17) {
      assert.match(res.detail, /via scripted approach/, 'ending-17 walks its scripted return');
    } else {
      assert.match(res.detail, new RegExp(`op111\\[${n}\\] F\\d+@\\d+ unlocked (via .+ )?\\(profile bit 1\\)`));
    }
    checkArrived(n, res, { resolved: true });
    assert.ok((res.applied ?? []).length > 0, `ending-${n} records what it satisfied: ${res.detail}`);
    if (n === 9) {
      assert.equal(res.titleReturn, null, 'ending-9 ends at op42 save tail without titleReturn');
    } else {
      assert.equal(res.titleReturn?.type ?? null, 'titleReturn', `ending-${n} ends at op39 titleReturn`);
    }
  }
});

test('rop4 replay: no satisfiable route walls on loader entry (0/11)', () => {
  // Any ENTRY-THROW here means a loader opcode broke under a recorded
  // satisfier — the wall names itself, re-pin only from a fresh measurement.
  for (const n of [13, 26, 29, 32]) {
    const res = satResults.get(n);
    assert.notEqual(res.status, 'ENTRY-THROW', `ending-${n} still walled: ${res.detail}`);
  }
  assert.deepEqual(
    [...satResults.values()].filter((r) => r.status === 'ENTRY-THROW').length,
    0,
    'no satisfiable ENTRY-THROW remains',
  );
});

test('rop4 replay: ending-17 scripted return reaches its op111 site and unlocks (was ENTRY-NAVIGATED, then PARKED)', () => {
  // The fixed derive.mjs scripted return (78 -> 79) reaches op111[17] live,
  // and the mapped resolve releases the op26 hold one step before the site,
  // so the route unlocks instead of parking. Movement back to
  // ENTRY-NAVIGATED means the return broke; movement to PARKED-GAMEOVER
  // means the resolve regressed.
  const res = satResults.get(17);
  checkArrived(17, res, { resolved: true });
  assert.match(res.detail, /via scripted approach/);
  assert.ok((res.applied ?? []).length > 0, `ending-17 records what it satisfied: ${res.detail}`);
});

test('rop4 replay: headline tallies + stall limit never hit', () => {
  assert.equal(REPLAY_STALL_LIMIT, 9000);
  const count = (map, status) => [...map.values()].filter((r) => r.status === status).length;
  assert.deepEqual(
    [
      count(unconResults, 'ARRIVED'),
      count(unconResults, 'PARKED-GAMEOVER'),
      count(unconResults, 'ENTRY-THROW'),
      count(unconResults, 'ENTRY-NAVIGATED'),
      count(unconResults, 'ENTRY-TITLE-RETURN'),
      count(unconResults, 'ENTRY-GAMEOVER'),
    ],
    [20, 0, 0, 4, 1, 0],
    'unconditional 25 split',
  );
  assert.deepEqual(
    [count(satResults, 'ARRIVED'), count(satResults, 'PARKED-GAMEOVER'), count(satResults, 'ENTRY-THROW'), count(satResults, 'ENTRY-NAVIGATED')],
    [11, 0, 0, 0],
    'satisfiable 11 split',
  );
  for (const [n, res] of [...unconResults, ...satResults]) {
    assert.ok(!String(res.status).includes('STALL'), `ending-${n} hit the stall limit: ${res.detail}`);
    assert.ok((res.log?.ticks ?? 0) < REPLAY_STALL_LIMIT, `ending-${n} tick budget exceeded`);
    assert.ok(!['GATE-HELD', 'SATISFIER-FAILED', 'WRONG-CHUNK', 'SITE-MISMATCH', 'NO-ARRIVAL'].includes(res.status), `ending-${n}: ${res.status} — ${res.detail}`);
  }
});

test('rop4 replay: harness lands all six farside hops (294-298, 303), no single-map boundary', () => {
  // Lands the farside.md section 5 correction in the REPLAY harness instead
  // of one sibling test: the harness stages the whole 311-bank space
  // (freshReplaySession: scenes 0..171 plus every system bank at its
  // value-space id asset-172), so every op80 far side is staged by
  // construction and each hop must ARRIVE — exact mapId, idle wait, empty
  // queue, no pending map, no halt, transition + mapLoad effects present.
  // A test that merely stops throwing has not proven a hop landed, so every
  // target asserts arrival; 295 is not special-cased (all six share the one
  // mechanism). Routes per farside.md section 3. Movement out of this group
  // (any NOT-ARRIVED) means the multi-map staging regressed or a bank's
  // entry/dispatch shape changed — check farside.md section 3 first, then
  // the VM, never the pins.
  const blankLog = () => ({ ticks: 0, dialogues: 0, popups: 0, selects: [], routes: [], showTitles: 0, itemPopups: 0, minigames: [], qtes: [], battles: [], gameovers: 0, gameoverResolves: 0, credits: 0, creditsResolves: 0 });
  const arrive = ({ label, loadValue, dispatch, armSwitch, fromValue, toValue }) => {
    const session = freshReplaySession(scenario);
    const log = blankLog();
    session.game.cursorType = 0;
    session.loadMap(loadValue);
    assert.equal(drainSession(session, log).stopped, 'idle', `${label}: entry settles idle`);
    if (armSwitch != null) setSwitchEvent(session.game, armSwitch, 1);
    if (dispatch != null) {
      assert.equal(session.dispatchEvent(255, dispatch), true, `${label}: C${dispatch} dispatches`);
    }
    assert.equal(drainSession(session, log).stopped, 'idle', `${label}: run settles idle past the hop`);
    assert.equal(session.mapId, toValue, `${label}: arrived at value ${toValue}`);
    assert.equal(session.wait, null, `${label}: far side settles idle (no park, no yield)`);
    assert.equal(session.funcQueue.length, 0, `${label}: no queued work remains`);
    assert.equal(session.pendingMapId, null, `${label}: no onward hop armed`);
    assert.equal(session.snapshot().error, null, `${label}: no halt anywhere on the path`);
    assert.ok(session.effects.some((e) => e.type === 'transition' && e.mapId === fromValue
      && e.targetMapId === toValue && e.via === 'op80'), `${label}: transition effect observed`);
    assert.ok(session.effects.some((e) => e.type === 'mapLoad'
      && e.targetMapId === toValue), `${label}: mapLoad consumed the pending map`);
  };
  // 294: bank-465 entry C0 is a bare F0 (auto-hops on load, no dispatch).
  arrive({ label: '294', loadValue: 293, dispatch: null, fromValue: 293, toValue: 294 });
  // 295: bank 466 at 294, cursor 0 misses the C6 arm-0 c2[1], C6 -> F13.
  arrive({ label: '295', loadValue: 294, dispatch: 6, fromValue: 294, toValue: 295 });
  // 296: bank 469 at 297, C6 -> F18. The switch id is s16-LE 305 (0x0131)
  // from c3[49,1,...], NOT 49: arming the byte-read 49 demonstrably takes
  // the F17 -> 294 arm instead (pinned below), so 305 is the domain check
  // paired with this walk.
  arrive({ label: '296', loadValue: 297, dispatch: 6, armSwitch: 305, fromValue: 297, toValue: 296 });
  // 297: bank 470 at 298, C6 -> F10 (op50/51 prologue, op116[6,+1]).
  arrive({ label: '297', loadValue: 298, dispatch: 6, fromValue: 298, toValue: 297 });
  // 298: bank 467 at 295, C6 -> F23.
  arrive({ label: '298', loadValue: 295, dispatch: 6, fromValue: 295, toValue: 298 });
  // 303: bank 466 at 294, bare C3 runs F12 unguarded.
  arrive({ label: '303', loadValue: 294, dispatch: 3, fromValue: 294, toValue: 303 });
  // s16-trap counterfactual: arming 49 must take the 294 arm, proving the
  // 296 arrival above hangs on the s16 reading and not on staging luck.
  {
    const session = freshReplaySession(scenario);
    const log = blankLog();
    session.game.cursorType = 0;
    session.loadMap(297);
    assert.equal(drainSession(session, log).stopped, 'idle', '296-trap: entry settles idle');
    setSwitchEvent(session.game, 49, 1);
    assert.equal(session.dispatchEvent(255, 6), true, '296-trap: C6 dispatches');
    assert.equal(drainSession(session, log).stopped, 'idle', '296-trap: run settles idle');
    assert.equal(session.mapId, 294, '296-trap: byte-read arming lands the 294 arm, not 296');
    assert.ok(session.effects.some((e) => e.type === 'transition' && e.mapId === 297
      && e.targetMapId === 294 && e.via === 'op80'), '296-trap: F17 -> 294 transition observed');
  }
});
