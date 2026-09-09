/** GAME-PACK 2 (RoP2) G6 fast-QA room checkpoint (pack-scoped save/load).
 *
 * `RoP2GameSession.exportCheckpoint()/importCheckpoint()` extend the base
 * GameData_SaveGame seam with the RoP2 run state (select/situ banks, raw-s8
 * inventory, heroChar, the G5 item cursor/useData, bgImageId and the per-map
 * containers), and import re-enters the saved room (native map-load entry
 * chunk) before installing the snapshot byte-for-byte — the fast-QA
 * PREFIX CHECKPOINT. This test proves the checkpoint contract on the corpus:
 *   1. walk the G7 beam-solved hub-open chain (same verb sequence as
 *      tests/rop2-nav.test.js `G5/G7 hub door` and the browser
 *      fresh-chain-rop2-hubopen case) to the scene-3 idle stop;
 *   2. export -> import into a FRESH session -> the full run bank equals the
 *      walked prefix's bank (every oracle field the route harness snapshots);
 *   3. run the divergent TAIL (enter a timer room + dispatchEvent(13,C13),
 *      the ending-22 shape) on BOTH sessions -> identical terminal gameover
 *      id + terminal instruction + per-step banks.
 * Only the prefix once + the tail per case: coverage preserved. RoP1
 * (vm.js/state.js/script.js/profile.js) is untouched and byte-identical.
 *
 * HONESTY-PASS additions (fast-lane gate audit):
 *   4. every embedded fast-route envelope must be REPRODUCED from scratch by
 *      replaying the route's frozen prefix verbs on a fresh session and
 *      exporting through the game's own `exportCheckpoint` seam — the same
 *      deep-equal the browser case now performs against the `#rop2-qs-save`
 *      export (the checkpoint is proven against the real in-page session,
 *      not just this Node mirror);
 *   5. import -> export of every envelope must round-trip byte-identically
 *      (the savepoint fixed point the browser proof relies on).
 * Note on the dispatchEvent(13,C13) tail shape below: the RoP2 chapter timer is
 * modelled elsewhere (op28/pollTimer + the honest {waitTimer:'expire'} verb),
 * but C13 in the timer scene has no door/zone/sprite hotspot, so this direct
 * dispatch exercises VM model identity between two sessions only — it does
 * not prove the TIME-GAMEOVER endings are reachable in play (see
 * docs/HEADLESS_QA.md "what the fast lane proves / does not prove" and the
 * door-verb audit lock in tests/rop2-fast-routes-data.test.js).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadRoP2Scenario } from '../src/game/rop2/scenario.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { roP2PackState, loadRoP2StagedModel, replayRoutePrefix, newRoP2MirrorSession } from './headless/rop2-scene-model.mjs';
import { ROP2_FAST_ROUTES, ROP2_FAST_ENDINGS } from './headless/rop2-fast-routes-data.mjs';

const root = new URL('..', import.meta.url);
const mapsFile = ['public/assets2/maps.json', '.analysis/rop2/assets/maps.json']
  .map((p) => new URL(p, root)).find((p) => fs.existsSync(p));
const contentFile = ['public/assets2/content.json', '.analysis/rop2/assets/content.json']
  .map((p) => new URL(p, root)).find((p) => fs.existsSync(p));

function corpus() {
  const scenario = loadRoP2Scenario(JSON.parse(fs.readFileSync(mapsFile, 'utf8')));
  const maps = [];
  for (const scene of scenario.byScene.values()) {
    maps.push({ ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings });
  }
  const content = JSON.parse(fs.readFileSync(contentFile, 'utf8'));
  return { maps, recipes: content.recipes ?? [], items: new Map((content.items ?? []).map((r) => [r.id, r])) };
}

function newSession(maps) {
  const imageDimensions = new Map();
  for (const scene of maps) if (!imageDimensions.has(scene.imageId)) imageDimensions.set(scene.imageId, { w: 275, h: 206 });
  return new RoP2GameSession({ maps, sprites: [], imageDimensions, gamePack: ROP2_PACK, clearCount: 0 });
}

function drain(session, picks, limit = 800) {
  let n = 0;
  for (;;) {
    if (n++ > limit) throw new Error(`drain stall: wait=${session.wait}`);
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') { session.advanceDialogue(); continue; }
    if (session.wait === 'popup') { session.dismissPopup(); continue; }
    if (session.wait === 'select') {
      if (!picks.length || typeof picks[0] !== 'number') throw new Error('unanswered select');
      session.respondSelect(picks.shift()); continue;
    }
    if (session.wait === 'minigame') throw new Error('minigame handoff');
    if (session.wait === 'gameover') return;
    if (session.wait === null && session.funcQueue.length === 0) return;
    session.tick();
  }
}

function bankView(session) {
  const g = session.game;
  const trim = (a) => { const x = [...(a || [])]; while (x.length && x[x.length - 1] === 0) x.pop(); return x; };
  return {
    mapId: session.mapId,
    room: session.rop2RoomId,
    wait: session.error ? 'blocked' : session.wait,
    events: trim(g.eventBytes), under: trim(g.underBytes), char: trim(g.charBytes),
    pass: trim(g.passCharBytes), listUp: trim(g.listUpCharBytes),
    keywords: trim(g.keywordBytes), select: trim(g.selectBytes), situ: trim(g.situBytes),
    inventory: [...g.itemSlots],
    heroChar: g.heroChar ?? 0,
    useDataChar: g.useDataChar ?? 0,
    roster: session.charMenuRoster(),
    cursorType: g.cursorType,
    // Corrected model (8ae626c): cursorType is the cursor ENUM; the armed item
    // TYPE/SLOT live in useData[0]/[1]. The checkpoint proof must carry them or
    // it would not distinguish an empty cursor from an armed one.
    useData: Array.isArray(g.useData) ? [...g.useData] : [-1, -1, -1],
    bgImageId: g.bgImageId ?? null,
    clearCount: g.clearCount,
    profileEndings: [...session.profile.endings],
  };
}

// The G7 beam-solved hub walk (re-derived for the CORRECTED condition/opcode
// model, 8ae626c + 559f788; frozen on the same verb alphabet as
// tests/rop2-nav.test.js `G5/G7 hub door opens IN-ENGINE`): new game ->
// coin-arm gumball (C13 useItemEq(0)) -> owner select C14 -> op21[17] box
// (C17 op31[2]) -> copper-key merge -> door 4 into scene 1 -> prologue quiz
// roster (C15 -> F25/F26 op22[1]) -> pipe maze crossed by ACTING AS chars 1/2
// (`charMenuSelect` beats, CharSelMenu OK @0x2ffdc -> setUseChar @0x400d0) ->
// disasm item 10 -> item 11 -> bit 19 -> hub door op46[3] into scene 3. The
// ONLY loadMap ever is the NEW GAME opening.
const HUB_WALK = {
  seq: [
    { door: 1 }, { door: 2 }, { use: 0 }, { dispatch: 13 }, { door: 14 },
    { mix: { slots: [0, 1], recipe: { id: 0, in0: 1, in1: 2, result0: 3, result1: null, heldMix: [0, -1, -1] } } },
    { door: 4 }, { door: 4 }, { door: 9 }, { use: 0 }, { charMenu: 1 }, { door: 3 }, { door: 3 }, { door: 4 },
    { dispatch: 11 }, { use: 0 }, { charMenu: 1 }, { door: 4 }, { door: 4 }, { dispatch: 11 },
    { use: 0 }, { door: 2 }, { door: 6 }, { use: 0 }, { door: 5 }, { dispatch: 11 }, { charMenu: 1 },
    { dispatch: 13 }, { dispatch: 13 }, { use: 0 }, { door: 5 }, { use: 0 }, { door: 7 },
    { disasm: { slot: 0, row: { id: 0, parentItem: 10, outputs: [11], itemDisAsm: 0 } } },
    { charMenu: 2 }, { door: 8 }, { door: 2 },
  ],
  picks: [0, 1, 1, 1, 1, 1, 1, 1],
};

function drainAll(session, picks) {
  let n = 0;
  for (;;) {
    if (n++ > 2000) throw new Error(`drain stall: wait=${session.wait}`);
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') { session.advanceDialogue(); continue; }
    if (session.wait === 'popup') { session.dismissPopup(); continue; }
    if (session.wait === 'select') {
      if (!picks.length || typeof picks[0] !== 'number') throw new Error('unanswered select');
      session.respondSelect(picks.shift()); continue;
    }
    if (session.wait === 'minigame') {
      const head = picks.shift();
      if (!head || !head.mg) throw new Error('unresolved minigame handoff');
      session.resolveMinigame({ id: session.pendingRequest.slot, outcome: head.mg }); continue;
    }
    if (session.wait === 'gameover') return;
    if (session.wait === null && session.funcQueue.length === 0) return;
    session.tick();
  }
}

function walkHub(maps) {
  const s = newSession(maps);
  s.loadMap(0);
  const picks = [...HUB_WALK.picks];
  drainAll(s, picks);
  for (const a of HUB_WALK.seq) {
    if (a.door !== undefined) s.inspect(a.door);
    else if (a.dispatch !== undefined) s.dispatchEvent(2, a.dispatch); // native zone tap (OK-key trigger 2)
    else if (a.use !== undefined) s.selectUseSlot(a.use);
    else if (a.charMenu !== undefined) s.charMenuSelect(a.charMenu);
    else if (a.mix !== undefined) s.combineSlots(a.mix.slots[0], a.mix.slots[1], a.mix.recipe);
    else if (a.disasm !== undefined) s.disassembleSlot(a.disasm.slot, a.disasm.row);
    drainAll(s, picks);
  }
  return s;
}

test('G6 checkpoint: export requires room idle; the walked hub prefix round-trips EXACTLY through a fresh session', (t) => {
  if (!mapsFile || !contentFile) return t.skip('RoP2 corpus/content not staged');
  const { maps, recipes, items } = corpus();
  const walked = walkHub(maps, recipes, items);
  assert.equal(walked.mapId, 3, 'hub walk lands in scene 3 in-engine');
  assert.equal(walked.wait, null);
  // export refuses a busy room (validator fixture: hold the room on a wait):
  const busy = walkHub(maps, recipes, items);
  busy.wait = 'dialogue';
  assert.throws(() => busy.exportCheckpoint(), /not idle/);
  busy.wait = null; busy.funcQueue.push({ id: 0, pc: 0, instructions: [] });
  assert.throws(() => busy.exportCheckpoint(), /not idle/);

  const cp = walked.exportCheckpoint();
  assert.equal(cp.pack, 'roomofprey2', 'pack-tagged room checkpoint (version/kind via the base)');
  assert.ok(cp.rop2 && cp.rop2.state && Array.isArray(cp.rop2.state.selectBytes), 'RoP2 extended state embedded');

  const fresh = newSession(maps);
  fresh.importCheckpoint(cp);
  assert.deepEqual(bankView(fresh), bankView(walked), 'imported bank == walked-prefix bank (all oracle fields)');
  assert.equal(fresh.mapId, 3);
  assert.equal(fresh.rop2RoomId, 3);
  assert.equal(fresh.game.zones.length, walked.game.zones.length, 'per-map containers re-entry-consistent');
});

test('G6 checkpoint: the divergent tail from the checkpoint matches the tail run on the walk step-for-step (ending-22 shape)', (t) => {
  if (!mapsFile || !contentFile) return t.skip('RoP2 corpus/content not staged');
  const { maps, recipes, items } = corpus();
  const walked = walkHub(maps, recipes, items);
  const cp = walked.exportCheckpoint();
  const viaCheckpoint = newSession(maps);
  viaCheckpoint.importCheckpoint(cp);
  const tail = [{ enter: 94 }, { timer: 13 }];
  const runTail = (session) => {
    const seen = [];
    for (const a of tail) {
      if (a.enter !== undefined) { session.loadMap(a.enter); drain(session, []); seen.push(bankView(session)); }
      else { session.dispatchEvent(13, 13); drain(session, []); seen.push(bankView(session)); }
      const head = session.funcQueue[0];
      seen.push({
        wait: session.wait,
        id: session.pendingRequest?.id ?? null,
        chunk: head?.id ?? null,
        offset: head ? head.instructions[head.pc - 1]?.offset ?? null : null,
      });
    }
    return seen;
  };
  const fromWalk = runTail(walked);
  const fromCp = runTail(viaCheckpoint);
  assert.deepEqual(fromCp, fromWalk, 'checkpoint prefix + tail reproduces walk + tail EXACTLY');
  const term = fromWalk.at(-1);
  assert.equal(term.wait, 'gameover', 'the timer tail reached its gameover terminal');
  assert.equal(term.id, 22, 'ending 22 fired (the frozen ending-22 terminal)');
});

// ---------------------------------------------------------------------------
// Honesty pass: the embedded fast-route envelopes are proven against the
// Node replay of the SAME frozen verbs (what the browser does through the
// #rop2-qs-load / #rop2-qs-save controls), and the import -> export
// fixed point the browser proof relies on holds for every envelope.
// Missing-pack policy (HONESTY pass 7a): with the .analysis/rop2 source
// corpus present, an unstaged public/assets2 FAILS (CI cannot silently
// skip); with no corpus either, the skip is legitimate.
// ---------------------------------------------------------------------------
const packState = roP2PackState();
function packDecision(t) {
  if (packState.staged) return true;
  if (packState.sourcePresent) {
    assert.fail(`RoP2 pack MUST be staged in this environment (source corpus present at .analysis/rop2/assets but public/assets2 is missing). ${packState.hint}`);
  }
  t.skip('RoP2 pack not staged and no source corpus present (dev checkout)');
  return false;
}

// Native play time runs on the wall clock between pause edges:
// GameFrame_PlaytimeStart @0x43008 stores the start stamp,
// GameFrame_PlaytimePause(0) @0x42f98 only re-stamps it, and the matching
// PlaytimePause(1) folds now-start into _lPlayTime @0x97fa8; the room pump's
// GameFrame_Process @0x45940 and EventMgr_Render @0x3fcd0 both take the
// pause(0) edge. The port has no wall clock, so each live 50 ms tick is that
// interval, and every embedded prefix envelope must carry the same run.
test('G6 honesty: replaying each fast route prefix with the frozen verbs reproduces the embedded envelope via exportCheckpoint', (t) => {
  if (!packDecision(t)) return;
  const model = loadRoP2StagedModel();
  assert.ok(model, 'staged scenario + content load through the genuine product readers');
  for (const id of ROP2_FAST_ENDINGS) {
    const route = ROP2_FAST_ROUTES[id];
    const exported = replayRoutePrefix(model, route);
    assert.deepEqual(exported, route.envelope.checkpoint,
      `ending ${id}: prefix-replayed exportCheckpoint must deep-equal the embedded envelope`);
  }
});

test('G6 honesty: every embedded envelope round-trips the import -> export fixed point (the browser #rop2-qs-save proof)', (t) => {
  if (!packDecision(t)) return;
  const model = loadRoP2StagedModel();
  for (const id of ROP2_FAST_ENDINGS) {
    const route = ROP2_FAST_ROUTES[id];
    const session = newRoP2MirrorSession(model);
    // Clone: importCheckpoint installs rop2.state BY REFERENCE; the shared
    // embed object must never be mutated by a replay.
    session.importCheckpoint(JSON.parse(JSON.stringify(route.envelope.checkpoint)));
    assert.deepEqual(session.exportCheckpoint(), route.envelope.checkpoint,
      `ending ${id}: importCheckpoint -> exportCheckpoint fixed point`);
  }
});
