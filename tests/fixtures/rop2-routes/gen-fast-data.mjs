/** Regenerate tests/headless/rop2-fast-routes-data.mjs — the G6 FAST full-
 *  playthrough embeds: for every frozen VERIFIED-MODEL route, the walked
 *  prefix is replayed ONCE on the model to produce the game's own pack room
 *  checkpoint (exportCheckpoint), and the divergent tail is compiled into a
 *  one-click fast-plan JSON (tick-accel + skip-drive) whose per-step banks
 *  are the SAME frozen oracles. Run: node tests/fixtures/rop2-routes/gen-fast-data.mjs
 */
import fs from 'node:fs';
import { playerAt, WORLD } from './derive.mjs';
import { newSession } from './lib.mjs';
import { vmHash, vmHeaderLine } from '../lib/vm-hash.mjs';

const HERE = new URL('.', import.meta.url);
const ids = [];
for (let id = 0; id < 30; id += 1) {
  if (fs.existsSync(new URL(`ending-${id}.json`, HERE))) ids.push(id);
}

const stepToSeq = (step) => {
  const a = step.action;
  if (a.opening) return null;
  if (a.door !== undefined) return { door: a.door };
  if (a.use !== undefined) return { use: a.use };
  if (a.edge !== undefined) return { edge: a.edge };
  if (a.mix !== undefined) return { mix: a.mix };
  if (a.disasm !== undefined) return { disasm: a.disasm };
  if (a.charMenu !== undefined) return { charMenu: a.charMenu };
  if (a.enter !== undefined) return { enter: a.enter };
  if (a.waitTimer !== undefined) return { waitTimer: a.waitTimer };
  if (a.dispatch !== undefined) return { do: a.dispatch, t: a.trigger ?? 1 };
  throw new Error(`unknown action ${JSON.stringify(a)}`);
};
const stepToPlan = (step) => {
  const a = step.action;
  if (a.door !== undefined) return { door: a.door };
  if (a.use !== undefined) return { use: a.use };
  if (a.edge !== undefined) return { edge: a.edge };
  if (a.charMenu !== undefined) return { charMenu: a.charMenu };
  if (a.mix !== undefined) return { mix: a.mix.slots };
  if (a.disasm !== undefined) return { disasm: { slot: a.disasm.slot } };
  if (a.enter !== undefined) return { enter: a.enter };
  if (a.waitTimer !== undefined) return { waitTimer: a.waitTimer };
  if (a.dispatch !== undefined) return { dispatch: a.dispatch, trigger: a.trigger ?? 1 };
  throw new Error(`unknown plan action ${JSON.stringify(a)}`);
};

const out = {};
const TIMER_ROUTES = new Set([3, 4, 6, 22, 27]);
// Endings whose tracked ending-N.json is a NOT-DERIVED status record (see
// tests/rop2-ending-invariants.test.js NOT_DERIVED record) carry no route —
// they are excluded LOUDLY here; if one ever derives, delete its record and
// restore it to the embed. The guard below fails the regen if derived.json
// ever claims one derives while this exclusion stands. (History: 8/16/19
// were recorded here under the per-enter loader-hop gate and later derived
// honestly; 9, the last one, derived via the within-site rung niche.)
//
// This set is READ FROM THE FIXTURES, not hardcoded. It used to be a literal
// `new Set([9])`, and when the per-enter loader-hop gate added 8/16/19 to the
// recorded-unreachable set, this generator crashed on the first of them with
// `Cannot read properties of undefined (reading 'findIndex')` — a marker
// fixture has no `steps`. Three files now agree on which endings are
// not-derived (freeze.mjs RECORDED_NOT_DERIVED, the invariants test's
// NOT_DERIVED, and this); deriving it from the marker keeps them from drifting
// apart again.
const NOT_DERIVED = new Set(ids.filter((id) => {
  const doc = JSON.parse(fs.readFileSync(new URL(`ending-${id}.json`, HERE), 'utf8'));
  return doc.status === 'NOT-DERIVED';
}));
// derived.json is gitignored scratch, absent on a clean checkout; only a
// NOT-DERIVED marker needs it as evidence, so skip the read when there is none.
if (NOT_DERIVED.size > 0) {
  const derived = JSON.parse(fs.readFileSync(new URL('derived.json', HERE), 'utf8'));
  for (const id of NOT_DERIVED) {
    const d = derived[String(id)];
    if (d?.ok) {
      throw new Error(`ending ${id} now derives but its fixture is still a NOT-DERIVED marker — re-freeze it and delete the record from freeze.mjs RECORDED_NOT_DERIVED and the invariants test`);
    }
  }
}
const idsHere = ids.filter((id) => {
  if (NOT_DERIVED.has(id)) {
    console.log(`ending ${id}: SKIPPED (recorded not-derived — no honest fresh route found yet; see NOT_DERIVED above)`);
    return false;
  }
  return true;
});
// A checkpoint is only resumable at a room-idle stop whose room RE-ENTRY is
// non-interactive: importCheckpoint re-enters the saved room through the
// native map-load entry chunk and REFUSES to install state when that entry
// parks on a select/minigame (the guard must never be relaxed — resuming
// into an interactive wait produces a checkpoint that cannot round-trip).
// On the corrected engine the scene-0 entry runs the prologue quiz select,
// so every map-0 savepoint (post-opening checkpoints of fully-navigated
// routes, pre-enter stops) fails the import round trip. tryResumable()
// answers that by moving the savepoint to the NEAREST prefix end (downward
// first, then upward from the canonical savepoint) whose export round-trips
// import -> export -> import -> export byte-identically at the SECOND cycle
// (modulo the timer2 re-arm word) — the fixed point the browser re-export
// assert actually needs (D8: the walked first export may legitimately differ
// on base fields the RoP2 format never persists; see tryResumable).
const stripTimer2 = (o) => JSON.stringify({ ...o, rop2: { ...o.rop2, state: { ...o.rop2.state, timer2: null } } });
function tryResumable(doc, steps, f) {
  try {
    const prefixActions = steps.slice(1, f).map(stepToSeq).filter(Boolean);
    const player = playerAt(prefixActions, doc.picks);
    if (!player || player.session.wait === 'gameover') return null;
    const cp = player.session.exportCheckpoint();
    const norm = newSession(WORLD);
    norm.importCheckpoint(JSON.parse(JSON.stringify(cp)));
    const cp2 = norm.exportCheckpoint();
    // FIXED-POINT ROUND 2 (D8): the stored envelope is the IMPORTED session's
    // export, and the browser's `#rop2-qs-save` re-export assert is
    // export(import(cp2)) === cp2 — so the candidate is resumable iff cp2 is a
    // fixed point of the seam. The FIRST cycle's walked-vs-rebuilt delta on the
    // base top-level REMNANTS is deliberate D8 non-persistence (RoP2's
    // importCheckpoint reads only `rop2.*`; the base block's `minimapBytes`
    // walks back as walk-history while the imported session's is the fresh
    // enterMap marking, and explicit-zero `npcSwitches` container entries are
    // invisible in the 2-bit raw bank by construction) — demanding first-cycle
    // equality on fields the format never persisted would reject every deep
    // savepoint, which is not what the seam promises. Every field the import
    // DOES restore must still be byte-stable across round 2; only the timer2
    // re-arm word may differ. An interactive room entry (or any other seam
    // refusal) rejects the candidate — it is never snapshotted. The savepoint
    // bank sanity below re-anchors cp2's banks to the frozen route oracle.
    const norm2 = newSession(WORLD);
    norm2.importCheckpoint(JSON.parse(JSON.stringify(cp2)));
    const cp3 = norm2.exportCheckpoint();
    if (stripTimer2(cp2) !== stripTimer2(cp3)) return null;
    if (TIMER_ROUTES.has(doc.ending) && !(cp2.timerRemainingMs > 0)) return null;
    return { player, cp: cp2 };
  } catch {
    return null;
  }
}
for (const id of idsHere) {
  const doc = JSON.parse(fs.readFileSync(new URL(`ending-${id}.json`, HERE), 'utf8'));
  const steps = doc.steps;
  // savepoint = the step before the FIRST loader enter (the walked prefix
  // end); a fully navigated route checkpoints right after the opening.
  let f0 = steps.findIndex((s, i) => i > 0 && s.action.enter !== undefined);
  if (f0 < 0) f0 = 1;
  // HONEST TIMER routes: the checkpoint must be taken at the FIRST room-idle
  // point where the chapter clock is already ARMED (an op28 minute store ran
  // — the walk crossed 24/31/109/115/126 or entered one). The pack
  // checkpoint carries `timerRemainingMs` through the import (native
  // loadTimer(remaining) re-arm, paused until the first room-idle tick), so
  // the tail's {waitTimer:'expire'} fires the VM's own clock to zero exactly
  // like the walked run did — never a re-dispatched door/facade.
  if (TIMER_ROUTES.has(id)) {
    let armedAt = -1;
    for (let i = f0; i < steps.length; i += 1) {
      const acts = steps.slice(1, i + 1).map(stepToSeq).filter(Boolean);
      if (acts.some((a) => a.waitTimer !== undefined)) break; // the expiry itself stays in the tail
      const probe = playerAt(acts, doc.picks);
      if (!probe) throw new Error(`ending ${id}: timer prefix replay failed at step ${i}`);
      if (probe.session.wait === 'gameover') break;
      if (probe.session.game.timer2.limitMs > 0) { armedAt = i + 1; break; }
    }
    if (armedAt < 0) {
      throw new Error(`ending ${id}: TIME route prefix never carries an armed chapter clock before the expiry step (op28 missing on the walked path)`);
    }
    f0 = armedAt;
  }
  // RESUMABLE SAVEPOINT SEARCH: the canonical f0 may sit in a room whose
  // native entry is interactive (scene 0's prologue quiz select on the
  // corrected engine), so its export can never round-trip the import seam.
  // Search outward from f0 (downward first — keep the tail maximal and the
  // loader enters in it — then upward) for the nearest prefix end that
  // replays idle AND whose re-export is a FIXED POINT of the seam (import ->
  // export -> import -> export byte-identical, modulo the timer2 re-arm
  // word). The stored envelope is then byte-identical to what the browser's
  // own `#rop2-qs-save` re-export publishes after loading it (the fixed
  // point the QA case asserts), and the savepoint bank sanity below re-anchors
  // its banks to the frozen route oracle. The importCheckpoint guard
  // itself is never relaxed: a candidate whose entry parks on a
  // select/minigame is rejected, never snapshotted.
  // (Envelope canonicalisation note: `importCheckpoint` re-arms an armed
  // chapter clock PAUSED — native `GameData_LoadGame @0x42640` +
  // `loadTimer(remaining) @0x431cc`, first room-idle tick resumes it.)
  const order = [f0];
  for (let d = 1; order.length < steps.length; d += 1) {
    if (f0 - d >= 1) order.push(f0 - d);
    if (f0 + d <= steps.length) order.push(f0 + d);
  }
  let f = -1, player = null, cp = null;
  for (const cand of order) {
    const r = tryResumable(doc, steps, cand);
    if (r) { f = cand; player = r.player; cp = r.cp; break; }
  }
  if (f < 0 || !player || !cp) {
    throw new Error(`ending ${id}: no resumable savepoint — no walked-prefix end round-trips importCheckpoint (entry interactive or bank drift at every candidate)`);
  }
  if (f !== f0) {
    console.log(`ending ${id}: savepoint moved ${f0 - 1} -> ${f - 1} (canonical room entry is interactive on the corrected engine; nearest resumable stop)`);
  }
  const savepointBank = steps[f - 1].bank;
  const bankAfterImport = JSON.parse(JSON.stringify(cp.rop2.state));
  // PICK-QUEUE ALIGNMENT (the spare-pick guard): the tail's mounted picks
  // must be the EXACT unconsumed remainder of the fixture's picks FIFO —
  // a strict proper suffix. The browser answers the opening select inside
  // the start-click drain BEFORE any queue mounts (boot.js drainOpening
  // hardcodes respondSelect(0)), so mounting the full fixture picks would
  // leave a spare leading 0 and shift every later pick by one (ending 24:
  // 95/ch4 takes 1 instead of 0, branches 95 -> 122, then `respondSelect:
  // index 2 out of range for 2 options`). playerAt() replays the opening +
  // prefix through doc.picks, so picksLeft already excludes them — but if a
  // future edit ever re-mounts consumed picks, the tail would branch
  // somewhere plausible and still find *an* ending. Fail the regen here
  // instead (and see the freshness-test suffix gate + the fast driver's
  // pick-exhaustion assert, which catch it without a regen).
  {
    const full = doc.picks ?? [];
    const tail = player.picksLeft ?? [];
    const consumed = full.length - tail.length;
    if (!(consumed >= 1 && tail.length <= full.length)) {
      throw new Error(`ending ${id}: pick-queue misalignment — consumed ${consumed} of ${full.length} fixture picks (the opening alone must be consumed; full re-mount is the spare-pick defect)`);
    }
    const expectTail = full.slice(consumed);
    if (JSON.stringify(expectTail) !== JSON.stringify(tail)) {
      throw new Error(`ending ${id}: pick-queue misalignment — mounted tail ${JSON.stringify(tail)} is not the fixture suffix ${JSON.stringify(expectTail)}`);
    }
  }
  // sanity: the checkpoint state must equal the savepoint oracle's core fields
  for (const [k, v] of Object.entries({ events: savepointBank.events, select: savepointBank.select, situ: savepointBank.situ })) {
    const trimmed = [...(bankAfterImport[k === 'events' ? 'eventBytes' : k === 'select' ? 'selectBytes' : 'situBytes'] ?? [])];
    while (trimmed.length && trimmed[trimmed.length - 1] === 0) trimmed.pop();
    if (JSON.stringify(trimmed) !== JSON.stringify(v)) throw new Error(`ending ${id}: checkpoint ${k} drift`);
  }
  if (bankAfterImport.itemSlots.length !== savepointBank.inventory.length) throw new Error(`ending ${id}: checkpoint inventory drift`);
  out[id] = {
    ending: id,
    title: doc.title,
    site: doc.site,
    terminal: doc.terminal,
    navigation: doc.navigation,
    steps,
    picks: doc.picks,
    savepointStep: f - 1,
    savepointBank,
    envelope: {
      format: 'roomofprey2-checkpoint-v1',
      version: 1,
      routeEndMap: savepointBank.mapId,
      checkpoint: cp,
    },
    plan: {
      steps: steps.slice(f).map(stepToPlan),
      picks: player.picksLeft,
      fast: { skip: true },
    },
  };
  console.log(`ending ${id}: savepoint step ${f - 1} (map ${savepointBank.mapId}) tail=${out[id].plan.steps.length} steps leftPicks=${JSON.stringify(player.picksLeft)}`);
}

const body = `/** RoP2 G6 fast-full-playthrough data (SCENARIOS owner; GENERATED).
 *
 * @GENERATED-DO-NOT-EDIT@ by \`npm run rop2:regen\` - review its diff, never hand-edit the body.
${vmHeaderLine('rop2', vmHash('rop2'))}
 *
  * One entry per HONESTLY REPLAYABLE frozen VERIFIED-MODEL route in
  * tests/fixtures/rop2-routes (all 30 endings derive; any future
  * recorded-not-derived id is excluded — see the NOT_DERIVED record in
  * gen-fast-data.mjs):
 *   steps          = the FULL route (same oracles the plain step-by-step
 *                    fresh-chain-rop2-ending cases replay),
 *   savepointStep  = the walked-prefix end index into steps (new game ->
 *                    proven hub-open walk -> guided walk segments, ZERO
 *                    loader enters) whose bank the checkpoint restores,
 *   envelope       = the game's OWN pack room checkpoint (RoP2GameSession
 *                    .exportCheckpoint on the model-replayed prefix; loaded
 *                    through the QA console control = the pack quicksave
 *                    seam),
 *   plan           = the divergent tail as the fast-runner JSON (tick-accel
 *                    + skip-drive; per-step banks must equal steps
 *                    [savepointStep+1..] byte-for-byte).
 * Generated by tests/fixtures/rop2-routes/gen-fast-data.mjs (prefix replayed
 * once on the live VM); the lock test tests/rop2-fast-routes-data.test.js
 * keeps the embed byte-equal to the frozen tracked routes (tests/fixtures/rop2-routes).
 * tests/rop2-routes-freshness.test.js FAILS if the vm-hash stamp goes stale.
 */
export const ROP2_FAST_ROUTES = ${JSON.stringify(out, null, 1).replace(/\n/g, '\n ')};

export const ROP2_FAST_ENDINGS = Object.freeze([${idsHere.join(', ')}]);
`;
fs.writeFileSync(new URL('../../../tests/headless/rop2-fast-routes-data.mjs', HERE), body);
console.log(`wrote tests/headless/rop2-fast-routes-data.mjs (${idsHere.length} endings)`);
