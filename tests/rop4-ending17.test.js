/** RoP4 ending 17: 79 -> 78 navigation verdict (consumed arrival, not a wrong edge).
 *
 * Frozen route (tests/fixtures/rop4-routes/ending-17.json, read-only here):
 * enter 79 -> tap dispatch cond 24 (gate selectSwitchEq [11,0]) -> run F5
 * to op111[17] @153 (raw 6f11). This file decides which of the two it is:
 * a wrong derivation, or a correct route whose arrival is consumed.
 *
 * Verdict pinned below: CONSUMED ARRIVAL. The site, gate and recorded
 * answer are all byte-correct and the full native chain walks live; what
 * fails is the harness-shaped first step, because loader-frame entry of a
 * fresh 79 always leaves via its own chunk-final op80 before any dispatch
 * can run in 79. No browser, no images, no VM/derivation edits.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadRoP4Scenario, decodeRoP4Function } from '../src/game/rop4/scenario.js';
import { parseRoP4ConditionChunk } from '../src/game/rop4/cond.js';
import { ROP4_GEOMETRY } from '../src/game/rop4/opcode.js';
import { resolveEvtIdx } from '../src/game/rop4/events4.js';
import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import { getSwitchSelect4, ROP4_ENDING_LAYOUT } from '../src/game/rop4/state4.js';
import { getSwitchEvent } from '../src/game/state.js';
import { getSwitchEnd } from '../src/game/profile.js';
import { replayEnding } from './fixtures/rop4-routes/_replay.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const SCENARIO_FILE = path.join(HERE, 'fixtures', 'rop4-scenario', 'scenario.json');
const ROUTE_FILE = path.join(HERE, 'fixtures', 'rop4-routes', 'ending-17.json');
const HANDWALK_FILE = path.join(HERE, 'fixtures', 'rop4-ending17', 'handwalk.json');

const hexToBytes = (s) => Uint8Array.from(Buffer.from(s, 'hex'));
const s16 = (lo, hi) => {
  const w = (lo & 0xff) | ((hi & 0xff) << 8);
  return w > 32767 ? w - 65536 : w;
};

function loadScenario() {
  return loadRoP4Scenario(JSON.parse(fs.readFileSync(SCENARIO_FILE, 'utf8')));
}

function freshSession(scenario) {
  const sceneMap = (record) => ({
    id: record.id,
    imageId: 0,
    doors: [],
    functions: record.functions,
    conditions: record.conditions,
    strings: record.strings,
  });
  const maps = [
    ...[...scenario.byScene.values()].map(sceneMap),
    ...[...scenario.bySystem.values()].map(sceneMap),
  ];
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

/** Drain to idle like the corpus replay driver (selects answered bar 0). */
function drain(session, cap = 9000) {
  const selects = [];
  let steps = 0;
  for (;;) {
    if (session.error) return { stopped: 'halt', message: session.error.message, steps, selects };
    const snap = session.snapshot();
    const queueEmpty = (snap.queue ?? []).length === 0;
    if (snap.wait === null && queueEmpty && session.pendingMapId == null && session.rop4PendingGoto == null) {
      return { stopped: 'idle', steps, selects };
    }
    steps += 1;
    if (steps > cap) return { stopped: 'stall', steps, selects };
    const w = snap.wait;
    if (w === 'dialogue') session.advanceDialogue();
    else if (w === 'popup') session.dismissPopup();
    else if (w === 'select') {
      selects.push({
        opcode: session.select?.opcode ?? null,
        chunkId: session.select?.chunkId ?? null,
        groupBase: session.select?.groupBase ?? null,
        options: session.select?.options?.length ?? null,
      });
      session.respondSelect(0);
    } else if (w === 'route') session.respondRoute(0);
    else if (w === 'showTitle') session.advanceShowTitle();
    else if (w === 'itemPopup') session.dismissItemPopup();
    else if (w === 'minigame') session.resolveMinigame(true);
    else if (w === 'qte') session.resolveQte(true);
    else if (w === 'battle') session.resolveBattle(2);
    else if (w === 'gameover') return { stopped: 'gameover', steps, selects };
    else session.tick();
  }
}

function condFuncRefs(record, condId) {
  const fc = record.functions.chunks.length;
  const chunk = record.conditions.chunks.find((c) => c.id === condId);
  const nodes = parseRoP4ConditionChunk(hexToBytes(chunk.hex), fc, { mapId: record.id, chunkId: condId }, ROP4_GEOMETRY);
  const refs = [];
  const walk = (list, preds) => {
    for (const n of list) {
      if (n.kind === 'func') refs.push({ func: n.id, offset: n.offset, preds: preds.slice() });
      else if (n.kind === 'cond') preds.push(n);
      else if (n.kind === 'branch') for (const b of n.branches) walk(b, preds.slice());
    }
  };
  walk(nodes, []);
  return refs;
}

test('ending17 static: frozen route matches the hand-walked bytes', () => {
  const route = JSON.parse(fs.readFileSync(ROUTE_FILE, 'utf8'));
  const hand = JSON.parse(fs.readFileSync(HANDWALK_FILE, 'utf8'));
  assert.equal(route.site.scene, 79);
  assert.equal(route.site.funcChunk, 5);
  assert.equal(route.site.byteOffset, 153);
  assert.equal(route.site.rawHex, '6f11');
  assert.equal(route.gate.condChunk, 24);
  assert.deepEqual(route.steps.find((s) => s.dispatch !== undefined).gate, [
    { code: 10, name: 'selectSwitchEq', operands: [11, 0] },
  ]);
  // Hand-walk fixture agrees with the frozen route on site/gate/answer.
  assert.equal(hand.site.funcChunk, route.site.funcChunk);
  assert.equal(hand.site.byteOffset, route.site.byteOffset);
  assert.equal(hand.c24_79.branches[1].func, 5);
});

test('ending17 static: 79 entry always leaves (C0 else -> F0 -> op80 78)', () => {
  const sc = loadScenario();
  const r79 = sc.byScene.get(79);
  const refs = condFuncRefs(r79, 0);
  // Else arm queues F0 on a fresh event bank (all cond-3 tests need a set
  // bit; the outer cond 18 setEdgeMap is a non-state setter, not a gate).
  const f0ref = refs.find((r) => r.func === 0);
  assert.ok(f0ref, 'C0 routes an arm to F0');
  assert.ok(f0ref.preds.every((p) => p.code === 18), 'F0 arm gated only by non-state cond 18');
  const f0 = r79.functions.chunks.find((c) => c.id === 0);
  const ins = decodeRoP4Function(f0.hex, { mapId: r79.id, chunkId: 0 });
  const last = ins[ins.length - 1];
  assert.equal(last.opcode, 80);
  assert.deepEqual(Array.from(last.operands), [78, 0]);
  assert.equal(last.offset, 229);
});

test('ending17 static: 78 entry holds (C0 else -> F0, no op80) and has no cond 24', () => {
  const sc = loadScenario();
  const r78 = sc.byScene.get(78);
  const refs = condFuncRefs(r78, 0);
  assert.ok(refs.some((r) => r.func === 0 && r.preds.length === 0), '78/C0 else arm queues F0');
  const f0 = r78.functions.chunks.find((c) => c.id === 0);
  const ins = decodeRoP4Function(f0.hex, { mapId: r78.id, chunkId: 0 });
  assert.ok(ins.every((i) => i.opcode !== 80), '78/F0 carries no op80 transition');
  // events4 H1: evtIdx IS the cond index; 78 banks only 0..14 so 24 dangles.
  const res = resolveEvtIdx(r78, 24);
  assert.equal(res.status, 'dangle');
});

test('ending17 static: C24 branch order gives row 0 -> F5, and F5 carries the site after op26', () => {
  const sc = loadScenario();
  const r79 = sc.byScene.get(79);
  const refs = condFuncRefs(r79, 24);
  assert.deepEqual(refs.map((r) => r.func), [6, 5]);
  assert.deepEqual(Array.from(refs[0].preds[0].operands), [11, 1]);
  assert.deepEqual(Array.from(refs[1].preds[0].operands), [11, 0]);
  const f5 = r79.functions.chunks.find((c) => c.id === 5);
  const ins = decodeRoP4Function(f5.hex, { mapId: r79.id, chunkId: 5 });
  // Head drains its own gate latch: op118[11,0,0] writes idx44 := 0.
  assert.equal(ins[0].opcode, 118);
  assert.deepEqual(Array.from(ins[0].operands), [11, 0, 0]);
  const at = ins.findIndex((i) => i.offset === 153);
  assert.equal(ins[at].opcode, 111);
  assert.deepEqual(Array.from(ins[at].operands), [17]);
  assert.equal(ins[at - 1].opcode, 26);
  assert.equal(ins[at - 1].offset, 152);
  // F1 presents the select that feeds this gate, then chains op35[24].
  const f1 = r79.functions.chunks.find((c) => c.id === 1);
  const ins1 = decodeRoP4Function(f1.hex, { mapId: r79.id, chunkId: 1 });
  const sel = ins1.find((i) => i.opcode === 107);
  assert.deepEqual(Array.from(sel.operands.slice(-1)), [11]);
  const tail = ins1[ins1.length - 1];
  assert.equal(tail.opcode, 35);
});

test('ending17 live: fresh enter 79 navigates to 78 (arrival consumed by op80)', () => {
  const sc = loadScenario();
  const session = freshSession(sc);
  session.loadMap(79);
  const d = drain(session);
  assert.equal(d.stopped, 'idle');
  assert.deepEqual(d.selects, []);
  assert.equal(session.mapId, 78);
  assert.equal(session.pendingMapId, null);
  const types = session.effects.map((e) => e.type);
  assert.ok(types.includes('transition'), 'transition effect observed (observe the transition)');
  const tr = session.effects.find((e) => e.type === 'transition');
  assert.equal(tr.mapId, 79);
  assert.equal(tr.targetMapId, 78);
  // The entry chunk ran first: its event-switch writes latch globally.
  assert.equal(getSwitchEvent(session.game, 734), 1);
  // Post-drain select state reads 0 — the latch story needs the effects, not this cell.
  assert.equal(getSwitchSelect4(session.game, 44), 0);
});

test('ending17 live: native chain on re-entry walks to the site and unlocks after gameover resolve', () => {
  const sc = loadScenario();
  const session = freshSession(sc);
  session.loadMap(79);
  drain(session);
  assert.equal(session.mapId, 78);
  assert.equal(getSwitchEvent(session.game, 734), 1);

  // Second entry: C0 arm2 (734) routes to F1, which stays in 79.
  const fxMark = session.effects.length;
  session.loadMap(79);
  assert.deepEqual(session.funcQueue.map((e) => e.id), [1]);
  const d2 = drain(session);
  assert.equal(d2.stopped, 'gameover');
  assert.equal(session.mapId, 79);
  // The recorded answer is the right one: F1's select is groupBase 11, bar 0 latches idx44.
  assert.deepEqual(d2.selects.map((s) => s.groupBase), [11]);
  // C24 dispatched through F1's op35 tail and queued F5 (park head names it).
  const head = session.funcQueue.find((e) => e.pc > 0 && e.pc <= e.instructions.length);
  assert.equal(head.id, 5);
  const prev = head.instructions[head.pc - 1];
  const next = head.instructions[head.pc];
  assert.equal(prev.opcode, 26);
  assert.equal(next.opcode, 111);
  assert.deepEqual(Array.from(next.operands), [17]);
  // One-shot proof: the latch read after the drain is 0, but the effects
  // show it latched (selectResult) then drained (selectWrite idx44 := 0).
  assert.equal(getSwitchSelect4(session.game, 44), 0);
  const post = session.effects.slice(fxMark);
  assert.ok(post.some((e) => e.type === 'eventGoto'), 'op35 chain to C24 observed');
  const clr = post.find((e) => e.type === 'selectWrite');
  assert.equal(clr.index, (11 << 2) + 0);
  assert.equal(clr.value, 0);

  // Host-gated gameover resolve lets the same chunk resume into op111[17].
  const bitMark = session.effects.length;
  session.resolveGameOver();
  const d3 = drain(session);
  assert.equal(d3.stopped, 'idle');
  const hit = session.effects.slice(bitMark).find((e) => e.type === 'ending' && e.endingId === 17);
  assert.ok(hit, 'op111[17] ending effect observed after resolve');
  assert.equal(getSwitchEnd(session.profile, 17, ROP4_ENDING_LAYOUT), 1);
});

test('ending17 replay pin: the corpus driver walks the approach through to the site', () => {
  // Two landings moved this pin in turn. op46 unblocked the walk past the old
  // ENTRY-NAVIGATED stop, leaving it parked at the op26 gameover one step
  // before the op111[17] site; then the replay's drain learned to call
  // resolveGameOver — mirroring what the browser host already did — and the
  // approach now runs through to the site itself. A move back to
  // PARKED-GAMEOVER would mean the resolve was lost; a move to
  // ENTRY-NAVIGATED would mean the scripted 78 -> 79 return regressed.
  const res = replayEnding(17, { satisfy: true });
  assert.equal(res.status, 'ARRIVED');
  assert.equal(res.via, 'approach');
  // s16 helper above is the op80/cond3 operand shape used by the hand walk.
  assert.equal(s16(222, 2), 734);
});
