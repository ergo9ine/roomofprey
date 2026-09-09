/** GAME-PACK 4 (RoP4) navigation tests: the script-side doors.
 *
 * The scene-record job proved no scene-table field is a portal (no domain
 * matches scene 0..171 or map 0..163) — so transitions must be script-side.
 * This file proves the answer:
 *
 * - THE TRANSITION OPCODE IS op80 (native case @0x8b32c): 2 token bytes ->
 *   `UM_ByteToInt16 @0xd2818` -> `strh [GOT+0x328]+2`, and that cell is
 *   exactly what `GameFrame::ChangeLoadRes @0x96944` reads (`ldrsh r1,[r4,#2]`
 *   from the same GOT+0x328 struct) into `Scene::LoadScene @0xab4bc`
 *   (`add r0,r8,#0xac`: operand v loads asset 172+v). The onFunction extent
 *   holds no other `strh [.., #2]` to that struct (full-extent audit; the
 *   only other `strh` is op46's register-offset game-data store @0x8b11c),
 *   so op80 is the SOLE writer: a single opcode, not a family, not a cond
 *   code, not C-band-driven. Return `mov r5,#0` yield matches the RoP2 op46
 *   / RoP3 op61 deferred-`_mapToLoad` shape (different number AND width).
 * - CENSUS (live from the fixture, tallies hard-coded so content drift
 *   fails loudly): 554 op80 sites across all 311 banks (307 Band-B + 247
 *   Band-C); every s16 value lands in 0..310 (the 311-bank index space:
 *   value v -> asset 172+v, max 310 -> df482_0 = the last system bank);
 *   Band-B sites target scenes 0..171 all but 18; Band-C sites chain among
 *   the system banks.
 * - TRIGGER SHAPE (RoP2-like, not RoP3-like): op80 sits in function-chunk
 *   tails reached by cond-chunk dispatch — 325 B-band dispatch sites, 39 via
 *   the entry chunk and 286 via event chunks, guards dominated by cond-3
 *   event-switch triples (122). No door table is rebuilt from switches at
 *   runtime (RoP3's shape); the A-band door/zone/object attribution is still
 *   UNKNOWN, as is the input-side trigger (hotspot OK vs edge).
 * - END-TO-END on the live VM over real bytes: scene 0 entry (buyItems
 *   armed) runs F1 = op90 + op80[48] and the tick consumes the pending map —
 *   the session ARRIVES in scene 48 (mapId 48), whose default entry F0 then
 *   arms the onward hop to 163.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4, CONDITION_NAMES_ROP4 } from '../src/game/rop4/opcode.js';
import { loadRoP4Scenario, decodeRoP4Function, decodeRoP4Condition } from '../src/game/rop4/scenario.js';
import { ROP4_FUNCTION_ROUTES, RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import { setSwitchEvent } from '../src/game/state.js';
import { setSwitchKeyword4 } from '../src/game/rop4/state4.js';

const scenarioFile = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', import.meta.url));

function loadScenario() {
  return loadRoP4Scenario(JSON.parse(fs.readFileSync(scenarioFile, 'utf8')));
}

function sceneMap(record) {
  return {
    id: record.id,
    imageId: 0,
    entry: record.header?.entry,
    doors: [],
    functions: record.functions,
    conditions: record.conditions,
    strings: record.strings,
  };
}

function freshSession(maps) {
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

/** Every op80 site: { scene/system id, chunk, raw bytes, s16 target }. */
function censusOp80(scenario) {
  const sites = [];
  const walk = (record, band) => {
    for (const chunk of record.functions.chunks) {
      const ins = decodeRoP4Function(chunk.hex, { mapId: record.id, chunkId: chunk.id });
      for (const item of ins) {
        if (item.opcode !== 80) continue;
        const ops = Array.from(item.operands);
        sites.push({ band, bank: record.id, chunk: chunk.id, ops, target: s16(ops[0], ops[1]) });
      }
    }
  };
  for (const [, record] of scenario.byScene) walk(record, 'B');
  for (const [, record] of scenario.bySystem) walk(record, 'C');
  return sites;
}

test('rop4 nav: op80 @0x8b32c is the transition route (width 2, yields)', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[80], 2);
  assert.equal(ROP4_FUNCTION_ROUTES[80].addr, 0x8b32c);
  assert.equal(ROP4_FUNCTION_ROUTES[80].route, 'run');
});

test('rop4 nav census: 554 op80 sites, every target in the 311-bank space 0..310', () => {
  const scenario = loadScenario();
  const sites = censusOp80(scenario);
  assert.equal(sites.length, 554);
  const bandB = sites.filter((s) => s.band === 'B');
  const bandC = sites.filter((s) => s.band === 'C');
  assert.equal(bandB.length, 307);
  assert.equal(bandC.length, 247);
  const targets = sites.map((s) => s.target);
  assert.equal(Math.min(...targets), 1);
  assert.equal(Math.max(...targets), 310);
  for (const site of sites) {
    assert.ok(site.target >= 0 && site.target <= 310,
      `op80 target ${site.target} outside 0..310 at ${site.band}${site.bank} F${site.chunk}`);
  }
  // Value v loads asset 172+v (Scene::LoadScene `add r0,r8,#0xac`): the top
  // of the range is the last Band-C bank, the bottom of the scenes is never
  // targeted (scene 0 is the boot funnel, never a destination).
  assert.ok(!targets.includes(0));
  assert.ok(targets.includes(310));
});

test('rop4 nav fingerprint: Band-B sites name scenes 0..171, Band-C sites chain system banks', () => {
  const scenario = loadScenario();
  const sites = censusOp80(scenario);
  const bandB = sites.filter((s) => s.band === 'B').map((s) => s.target);
  const bandC = sites.filter((s) => s.band === 'C').map((s) => s.target);
  const bInScene = bandB.filter((v) => v >= 0 && v <= 171).length;
  assert.equal(bInScene, 289);
  const bOut = [...new Set(bandB.filter((v) => v < 0 || v > 171))].sort((a, b) => a - b);
  assert.deepEqual(bOut, [172, 176, 177, 208, 211, 266, 287, 288, 290, 291, 293]);
  // Band-B out-of-scene values still land on real banks (asset 172+v within
  // the 172..482 joined range); Band-C is overwhelmingly system-bank chaining.
  for (const v of bOut) assert.ok(v >= 172 && v <= 310);
  const cInScene = bandC.filter((v) => v >= 0 && v <= 171).length;
  assert.equal(cInScene, 14);
});

test('rop4 nav unit: op80 arms pendingMapId + transition effect, then yields', () => {
  const session = freshSession([{
    id: 900, imageId: 0, doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: '503000' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  }]);
  const snap = session.loadMap(900);
  assert.equal(snap.wait, 'yield');
  assert.equal(session.pendingMapId, 48);
  const hop = session.effects.find((e) => e.type === 'transition');
  assert.deepEqual([hop.targetMapId, hop.via], [48, 'op80']);
});

test('rop4 nav guard: targets outside the 311-bank space halt, never load', () => {
  const mk = (id, funcHex) => freshSession([{
    id, imageId: 0, doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  }]);
  // 0x0137 = 311: one past the last system bank (asset 483 does not exist).
  assert.throws(() => mk(901, '503701').loadMap(901), /op80 transition target 311 outside the 311-bank space/);
  // 0xFFFF = -1 signed: no negative scene exists.
  assert.throws(() => mk(902, '50ffff').loadMap(902), /op80 transition target -1 outside the 311-bank space/);
});

test('rop4 nav end-to-end: scene 0 F1 transitions, the tick arrives in scene 48', () => {
  const scenario = loadScenario();
  const session = freshSession([sceneMap(scenario.byScene.get(0)), sceneMap(scenario.byScene.get(48))]);
  // Arm the cond-0 getBuyItem[2] flag so the scene-0 entry (C0) takes the F1
  // arm (op90 + op80[48,0], real bytes `5a0100000000503000`). No writer opcode
  // maps the buy flags yet, so the bank is armed directly (same standing as
  // the switch/item arming in rop4-vm.test.js).
  session.game.buyItems = [0, 1];
  assert.equal(scenario.byScene.get(0).functions.chunks[1].hex, '5a0100000000503000');
  const snap = session.loadMap(0);
  assert.equal(snap.wait, 'yield');
  assert.deepEqual(snap.queue, [{ id: 1, pc: 2, length: 2 }]);
  assert.equal(session.pendingMapId, 48);
  assert.deepEqual(
    session.effects.find((e) => e.type === 'transition'),
    { type: 'transition', mapId: 0, targetMapId: 48, via: 'op80' },
  );
  // The tick releases the one-frame yield, drains, and the base postDrain
  // consumes the pending map: the session ARRIVES in scene 48. Scene 48's
  // default entry (F0 = op90 + op80[163,0]) then arms the onward hop — the
  // port proves both the consumption (mapId 48) and the next arming (163).
  const after = session.tick();
  assert.equal(session.mapId, 48);
  assert.equal(after.mapId, 48);
  assert.equal(session.pendingMapId, 163);
  const loads = session.effects.filter((e) => e.type === 'mapLoad');
  assert.equal(loads.length, 1);
  assert.deepEqual([loads[0].mapId, loads[0].targetMapId], [0, 48]);
});

test('rop4 nav trigger census: op80 tails reached by cond dispatch, cond-3 dominates', () => {
  const scenario = loadScenario();
  const op80Funcs = new Map();
  for (const [, record] of scenario.byScene) {
    for (const chunk of record.functions.chunks) {
      const ins = decodeRoP4Function(chunk.hex, {});
      if (ins.some((i) => i.opcode === 80)) {
        if (!op80Funcs.has(record.id)) op80Funcs.set(record.id, []);
        op80Funcs.get(record.id).push(chunk.id);
      }
    }
  }
  // 169 of 172 scenes hold at least one transition chunk.
  assert.equal(op80Funcs.size, 169);
  let entry = 0;
  let event = 0;
  const guards = {};
  for (const [, record] of scenario.byScene) {
    const funcs = op80Funcs.get(record.id) ?? [];
    for (const chunk of record.conditions.chunks) {
      const nodes = decodeRoP4Condition(chunk.hex, record.functions.chunks.length, {});
      const visit = (list) => {
        for (const node of list) {
          if (node.kind === 'branch') {
            for (const arm of node.branches) {
              if (arm.some((n) => n.kind === 'func' && funcs.includes(n.id))) {
                if (chunk.id === 0) entry += 1; else event += 1;
                for (const guard of arm.filter((n) => n.kind === 'cond')) {
                  guards[guard.code] = (guards[guard.code] ?? 0) + 1;
                }
              }
            }
          } else if (node.kind === 'func' && funcs.includes(node.id)) {
            if (chunk.id === 0) entry += 1; else event += 1;
          }
        }
      };
      visit(nodes);
    }
  }
  assert.equal(entry, 39);
  assert.equal(event, 286);
  assert.equal(entry + event, 325);
  const named = Object.fromEntries(
    Object.entries(guards).map(([code, n]) => [CONDITION_NAMES_ROP4[code], n]),
  );
  assert.deepEqual(named, {
    getBuyItem: 3,
    defaultSwTriple: 122,
    contextFlag: 1,
    endBit: 1,
    haveItem: 3,
    keywordSwitchEq: 2,
    contextByte: 1,
    selectSwitchEq: 9,
    useItemEq: 8,
  });
});

test('rop4 nav multi-hop: scene 0 -> 48 -> 163, hub entry to the op35[24] tail, then the evt25 road to 176', () => {
  // The first multi-hop route in pack 4. Scene 0 (buyItems armed) F1 arms
  // 48; scene 48 F0 (`5a010000000050a300` = op90 + op80[163]) arms 163; the
  // hub-163 entry runs its op90/op108[stop]/op28[hero 1]/op110[0,1,1] head
  // (char-switch 1 := 1, one-frame yield), releases into op16[5]'s delay,
  // parks each op97 palette tone for its exact ProcEvt countdown, executes
  // the gated tail (op77/76 face slots, op33 menu triple, op89/91/101
  // camera effects collapsed record-and-continue, op109 sounds, op112
  // event 165, dialogues), and ends at op35's tail-dispatch (operand 24,
  // queue drained, no transition armed — F0 holds no op80).
  // The onward road then runs through live dispatches: the C24 keyword lock
  // (seeded: hub F28's op114 writer is unimplemented) takes F2's lone op81
  // showTitle; advancing it idles the room; dispatching cond-25 with the
  // four hub-event flags latched (seeded: op112 in F3/F6/F8/F10 once their
  // triggers fire) runs F25 end to end and arms bank 176 — the evt25 road
  // the refuted hold model could never express.
  const scenario = loadScenario();
  assert.equal(scenario.byScene.get(48).functions.chunks[0].hex, '5a010000000050a300');
  const session = freshSession([sceneMap(scenario.byScene.get(0)), sceneMap(scenario.byScene.get(48)), sceneMap(scenario.byScene.get(163))]);
  session.game.buyItems = [0, 1];
  const hop0 = session.loadMap(0);
  assert.equal(session.mapId, 0);
  assert.equal(session.pendingMapId, 48);
  assert.equal(hop0.wait, 'yield');
  const hop1 = session.tick();
  assert.equal(session.mapId, 48);
  assert.equal(hop1.mapId, 48);
  assert.equal(session.pendingMapId, 163);
  assert.deepEqual(
    session.effects.filter((e) => e.type === 'transition').map((e) => e.targetMapId),
    [48, 163],
  );
  const hub = session.tick();
  assert.equal(session.mapId, 163);
  assert.equal(hub.mapId, 163);
  assert.equal(session.pendingMapId, null);
  assert.equal(hub.wait, 'yield');
  assert.equal(session.tick().wait, 'delay');
  let guard = 0;
  while (session.rop4PendingGoto !== 24 && guard++ < 1000) {
    if (session.snapshot().wait === 'dialogue') session.advanceDialogue();
    else session.tick();
  }
  const done = session.snapshot();
  assert.equal(session.mapId, 163);
  assert.equal(done.wait, 'yield');
  assert.deepEqual(done.queue, [{ id: 0, pc: 37, length: 37 }]);
  assert.equal(session.rop4PendingGoto, 24);
  assert.equal(session.pendingMapId, null);
  // The bank holds what the hub wrote: hero 1 (+ the InitUseChar
  // @0x90020 mirror into the cond-9 cell), char-switch 1 (+ the gd+0x50
  // mirror), the menu triple, event 165, and the audio head effects.
  assert.equal(session.game.heroChar, 1);
  assert.equal(session.game.contextByte, 1);
  assert.equal(session.effects.find((e) => e.type === 'bgm').mode, 'stop');
  assert.ok(session.effects.some((e) => e.type === 'heroChar'));
  const charFx = session.effects.find((e) => e.type === 'charSwitch');
  assert.deepEqual([charFx.id, charFx.value, charFx.wrote, charFx.mirrored], [1, 1, true, true]);
  // The C24 keyword lock: seed keyword 0 (F28's op114 latch, unimplemented)
  // and the four hub-event flags (op112 in F3/F6/F8/F10). The next tick
  // dispatches cond-24 through the shared helper and takes F2.
  setSwitchKeyword4(session.game, 0, 1);
  for (const id of [167, 168, 169, 170]) setSwitchEvent(session.game, id, 1);
  session.tick();
  assert.equal(session.error, null);
  assert.equal(session.snapshot().wait, 'showTitle');
  const title = session.effects.find((e) => e.type === 'showTitle');
  assert.deepEqual([title.entry, title.motion, title.via], [69, 0x16, 'LoadShowTitle']); // [P4-C27] room 69 has episode 0
  const idle = session.advanceShowTitle();
  assert.equal(idle.wait, null);
  assert.deepEqual(idle.queue, []);
  assert.equal(idle.status, 'done');
  // The C25 event lock: dispatching cond-25 with flags 167-170 latched runs
  // F25 (65 ops, all implemented) end to end — 17 dialogue advances —
  // and arms the bank-176 transition.
  assert.equal(session.dispatchEvent(255, 25), true);
  guard = 0;
  let dialogues = 0;
  while (session.pendingMapId !== 176 && guard++ < 2000) {
    if (session.snapshot().wait === 'dialogue') {
      session.advanceDialogue();
      dialogues += 1;
    } else {
      session.tick();
    }
  }
  assert.equal(dialogues, 17);
  assert.equal(session.pendingMapId, 176);
  assert.deepEqual(
    session.effects.filter((e) => e.type === 'transition').map((e) => e.targetMapId),
    [48, 163, 176],
  );
  assert.deepEqual(
    session.effects.find((e) => e.type === 'transition' && e.targetMapId === 176),
    { type: 'transition', mapId: 163, targetMapId: 176, via: 'op80' },
  );
  // The tick consumes the transition: with only scenes 0/48/163 loaded the
  // arrival halts naming the missing destination (consumption proved — the
  // session tried to enter 176, it did not stay in 163).
  assert.throws(() => session.tick(), /unknown map 176/);
});
