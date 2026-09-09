/** GAME-PACK 4 (RoP4) evtIdx resolution: the tap-to-room joint, reversed + swept.
 *
 * Reverses `Interpreter::DoEvent @0xa0010` -> `Scripts::getToken @0x9fa74`
 * (cond bank @ interp+0x18) -> `Interpreter::doEvent @0x9fc94` (no-op aux
 * advance @0x9fcd0 via `onInitEvent @0x7ddc4` = 0; walk @0x9fd04+;
 * predicates via `onCondition @0x8ba6c`), closing the H1/H2 fork as H1
 * (cond index) with a per-scene bound (see `src/game/rop4/events4.js` for
 * the address-per-step note), then proves it against the whole corpus:
 * every door/zone/colAni of every scene's own map resolved against that
 * scene's cond bank (2885 placements: 2349 chunk / 536 dangle, tallies
 * hard-coded from `tests/fixtures/rop4-events/tally.json` so drift fails
 * loudly), plus the tap-to-dispatch drive on the live VM for a third link
 * from untouched scene 115 (door#0 E8 -> cond#8 -> func#10 -> op80@12 ->
 * 116), which runs to the documented op89 wall with a failing-by-design
 * transition test carrying the wiring note.
 *
 * Reads only: RAW A-band dumps + the committed scenario fixture + the two
 * owned fixtures. Imports (never edits) the sibling-owned VM for the drive.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { decodeRoP4MapFile } from '../src/game/rop4/scene4.js';
import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';
import {
  resolveEvtIdx,
  condFuncRefs,
  reachableTransitions,
  tapPlacement,
  tapToResolution,
  TRIGGER_TAP_ROP4,
  EVT_VTABLE_ROP4,
  DANGLE_ROP4,
} from '../src/game/rop4/events4.js';
import { doorsOf, zonesOf, colAniOf, findOp80Targets } from '../src/game/rop4/mapfile4.js';
import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const SCENARIO = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const TALLY = path.join(ROOT, 'tests', 'fixtures', 'rop4-events', 'tally.json');
const LINKS = path.join(ROOT, 'tests', 'fixtures', 'rop4-events', 'links.json');

const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(manifest.records.map((r) => [r.name, r]));
const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(SCENARIO, 'utf8')));
const tally = JSON.parse(fs.readFileSync(TALLY, 'utf8'));
const links = JSON.parse(fs.readFileSync(LINKS, 'utf8'));

function readRecord(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} missing from manifest`);
  return new Uint8Array(fs.readFileSync(path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`)));
}

const maps = new Map();
for (let aid = 0; aid <= 171; aid += 1) {
  maps.set(aid, decodeRoP4MapFile(readRecord(`df${aid}_0`), { name: `df${aid}_0` }));
}

const sceneMap = (record) => ({
  id: record.id, imageId: 0, doors: [],
  functions: record.functions, conditions: record.conditions, strings: record.strings,
});
const freshSession = (records) => new RoP4GameSession({
  maps: records, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
  gamePack: { id: 4 }, clearCount: 0,
});

/* ------------------------- resolution units ------------------------- */

test('rop4 events: trigger + vtable constants pin the native addresses', () => {
  assert.equal(TRIGGER_TAP_ROP4, 2); // mov r1,#2 @0x8a42c
  assert.deepEqual({ ...EVT_VTABLE_ROP4 }, {
    table: 0xf1050, onInitScene: 0x7ddbc, onInitEvent: 0x7ddc4,
    onEvent: 0x7ddcc, onCondition: 0x8ba6c, onFunction: 0x8add8,
  });
});

test('rop4 events: every miss path dangles by name, never chunk 0', () => {
  const sc51 = scenario.byScene.get(51); // nc=8
  assert.deepEqual(resolveEvtIdx(sc51, 7), { status: 'chunk', condId: 7 });
  assert.deepEqual(resolveEvtIdx(sc51, 10).status, 'dangle');
  assert.equal(resolveEvtIdx(sc51, 10).reason, DANGLE_ROP4.OUT_OF_RANGE);
  assert.equal(resolveEvtIdx(sc51, -1).reason, DANGLE_ROP4.NEGATIVE);
  assert.equal(resolveEvtIdx(sc51, 1.5).reason, DANGLE_ROP4.NOT_INTEGER);
  // Empty-chunk miss (native offsets[i]==offsets[i+1] -> getToken 0):
  // scene 149 cond#0 is the empty entry.
  const sc149 = scenario.byScene.get(149);
  assert.equal(sc149.conditions.chunks.find((c) => c.id === 0).hex, '');
  assert.equal(resolveEvtIdx(sc149, 0).reason, DANGLE_ROP4.EMPTY_CHUNK);
  assert.throws(() => resolveEvtIdx(null, 3), /conditions/);
  assert.throws(() => condFuncRefs(sc51, 10), /not a runnable chunk/);
});

/* ------------------------- H1 anchors + H2 refutation ------------------------- */

test('rop4 events: scene-51 anchor resolves cond#7 -> func#7 -> op80@268 -> 41', () => {
  const sc51 = scenario.byScene.get(51);
  const link = links.links[0];
  assert.equal(link.condHex, sc51.conditions.chunks.find((c) => c.id === 7).hex);
  const refs = condFuncRefs(sc51, 7);
  assert.deepEqual(refs.map((r) => r.func), [7]);
  const full = reachableTransitions(sc51, 7);
  assert.equal(full.status, 'chunk');
  assert.deepEqual(full.refs.map((r) => r.func), [7]);
  assert.deepEqual(full.refs[0].targets.map((t) => [t.offset, t.target]), [[268, 41]]);
});

test('rop4 events: scene-6 door#0 E13 resolves to cond#13 (no op80) — H2 refuted', () => {
  // The old "E13 -> func#13 -> op80 -> 27" reading indexed the WRONG bank:
  // DoEvent getTokens interp+0x18 (cond). cond#13 is the branch
  // `ff020301fc012f21` -> funcs {47, 33}, neither carrying op80.
  const sc6 = scenario.byScene.get(6);
  assert.equal(sc6.conditions.chunks.find((c) => c.id === 13).hex, 'ff020301fc012f21');
  assert.deepEqual(condFuncRefs(sc6, 13).map((r) => r.func), [47, 33]);
  const full = reachableTransitions(sc6, 13);
  assert.equal(full.status, 'chunk');
  assert.ok(full.refs.every((r) => r.targets.length === 0), 'no reachable op80: no native transition');
  // ...while func#13 DOES hold op80 -> 27, unreachable from evtIdx 13.
  assert.deepEqual(
    findOp80Targets(sc6.functions.chunks[13].hex).map((t) => [t.offset, t.target]),
    [[522, 27]],
  );
});

test('rop4 events: scene-22 unbracketed extras dangle (the H1/H2 fork case)', () => {
  // Scene 22: nc=3/nf=16 on shared map 1 whose extras run to 27.
  // getToken's count(3) bound misses everything >= 3: silent no-op.
  const sc22 = scenario.byScene.get(22);
  assert.equal(sc22.header.mapFile, 1);
  assert.equal(sc22.conditions.count, 3);
  const map1 = maps.get(1);
  const extras = [
    ...doorsOf(map1).map((p) => p.evtIdx),
    ...zonesOf(map1).map((p) => p.evtIdx),
    ...colAniOf(map1).map((p) => p.evtIdx),
  ].filter((e) => e !== null);
  assert.ok(extras.length > 0 && extras.every((e) => e >= 3));
  for (const e of new Set(extras)) {
    assert.equal(resolveEvtIdx(sc22, e).reason, DANGLE_ROP4.OUT_OF_RANGE, `scene-22 evt ${e} must dangle`);
  }
  // Same map under scene 2 (nc=33) resolves the small extras: per-scene bound.
  const sc2 = scenario.byScene.get(2);
  assert.ok(sc2.header.mapFile === 1 && sc2.conditions.count === 33);
  assert.equal(resolveEvtIdx(sc2, 14).status, 'chunk');
  assert.equal(resolveEvtIdx(sc2, 27).status, 'chunk');
});

/* ------------------------- corpus sweep ------------------------- */

test('rop4 events: corpus tally — 2885 placements resolve 2349 chunk / 536 dangle', () => {
  let tot = 0; let resolved = 0;
  const dangle = { 'out-of-range': 0, 'null': 0, 'empty-chunk': 0 };
  const perKind = { door: [0, 0], zone: [0, 0], colAni: [0, 0] };
  let reachFunc = 0; let reachOp80 = 0;
  const doorOp80Scenes = new Set();
  let evtMin = Infinity; let evtMax = -Infinity; let inLow = 0;
  for (const scene of scenario.byScene.values()) {
    const map = maps.get(scene.header.mapFile);
    const groups = [['door', doorsOf(map)], ['zone', zonesOf(map)], ['colAni', colAniOf(map)]];
    for (const [kind, list] of groups) {
      for (const p of list) {
        tot += 1; perKind[kind][0] += 1;
        const e = p.evtIdx;
        if (e === null || e === undefined) { dangle.null += 1; continue; }
        evtMin = Math.min(evtMin, e); evtMax = Math.max(evtMax, e);
        if (e >= 0 && e <= 5) inLow += 1;
        const r = resolveEvtIdx(scene, e);
        if (r.status !== 'chunk') {
          dangle[r.reason === 'out-of-range' ? 'out-of-range' : 'empty-chunk'] += 1;
          continue;
        }
        resolved += 1; perKind[kind][1] += 1;
        const full = reachableTransitions(scene, e);
        assert.equal(full.status, 'chunk');
        const refs = full.refs.map((x) => x.func);
        if (refs.length > 0) reachFunc += 1;
        if (full.refs.some((x) => x.targets.length > 0)) {
          reachOp80 += 1;
          if (kind === 'door') doorOp80Scenes.add(scene.id);
        }
        for (const ref of full.refs) {
          for (const t of ref.targets) {
            assert.ok(t.target >= 0 && t.target <= 310, `op80 target ${t.target} outside 0..310 (sc${scene.id} evt${e})`);
          }
        }
      }
    }
  }
  assert.equal(tot, tally.totals.placements);
  assert.equal(resolved, tally.resolved.placements);
  assert.deepEqual([dangle['out-of-range'], dangle.null, dangle['empty-chunk']],
    [tally.dangling.outOfRange, tally.dangling.nullExtra, tally.dangling.emptyChunk]);
  assert.deepEqual({ door: perKind.door[0], zone: perKind.zone[0], colAni: perKind.colAni[0] },
    { door: tally.totals.doors, zone: tally.totals.zones, colAni: tally.totals.colAni });
  assert.deepEqual({ door: perKind.door[1], zone: perKind.zone[1], colAni: perKind.colAni[1] },
    { door: tally.resolved.doors, zone: tally.resolved.zones, colAni: tally.resolved.colAni });
  assert.equal(reachFunc, tally.reachability.withFuncRef);
  assert.equal(reachOp80, tally.reachability.withOp80.placements);
  assert.equal(doorOp80Scenes.size, tally.reachability.withOp80.doorScenes);
  // Domain fence: evtIdx lives in 6..33 with 38 nulls; cond rows 0..5 are
  // never placement-targeted (entry/edge rows, not hotspot rows).
  assert.deepEqual([evtMin, evtMax], [tally.evtDomain.min, tally.evtDomain.max]);
  assert.equal(inLow, tally.evtDomain.inZeroToFive);
});

/* ------------------------- third link: scene-115 door#0 ------------------------- */

test('rop4 events: tap inside scene-115 door#0 picks it and resolves E8 -> cond#8', () => {
  const sc115 = scenario.byScene.get(115);
  assert.equal(sc115.header.mapFile, 95);
  const map95 = maps.get(95);
  const link = links.links[2];
  // Static link (fixture-pinned, decoder-reproduced):
  const doors = doorsOf(map95);
  assert.deepEqual([doors[0].x, doors[0].y, doors[0].w, doors[0].h, doors[0].evtIdx],
    [link.placement.x, link.placement.y, link.placement.w, link.placement.h, link.placement.evtIdx]);
  // Tap at the rect centre: doors phase first, index 0 hits first.
  const hit = tapPlacement(map95, link.tap.x, link.tap.y);
  assert.deepEqual([hit.kind, hit.index, hit.evtIdx], ['doors', 0, 8]);
  const both = tapToResolution(map95, sc115, link.tap.x, link.tap.y);
  assert.deepEqual([both.placement.kind, both.placement.index], ['doors', 0]);
  assert.deepEqual(both.resolution, { status: 'chunk', condId: 8 });
  // ...and a clean miss far from every placement stays a miss.
  assert.equal(tapPlacement(map95, 0, 0), null);
  // Cond#8 walk: branch [cursorTypeEq(1), F15] / [F10]; F10 ends op80 -> 116.
  assert.equal(sc115.conditions.chunks.find((c) => c.id === 8).hex, link.condHex);
  const full = reachableTransitions(sc115, 8);
  assert.deepEqual(full.refs.map((r) => r.func), link.funcRefs);
  const f10 = full.refs.find((r) => r.func === 10);
  assert.deepEqual(f10.targets.map((t) => [t.offset, t.target]), [[12, 116]]);
});

test('rop4 events: live VM drives the scene-115 tap through its whole chunk', () => {
  const sc115 = scenario.byScene.get(115);
  const session = freshSession([sceneMap(sc115)]);
  const entered = session.loadMap(115);
  assert.equal(entered.wait, null); // idle entry: the tap, not the entry, drives
  assert.deepEqual(entered.queue, []);
  // Hit test -> evtIdx -> resolution (same helpers as the static link).
  const hit = tapPlacement(maps.get(95), 80, 137);
  assert.deepEqual([hit.kind, hit.index, hit.evtIdx], ['doors', 0, 8]);
  assert.equal(resolveEvtIdx(sc115, hit.evtIdx).status, 'chunk');
  // Dispatch with the hotspot trigger: cursorType 0 kills window 0, F10 queues.
  assert.equal(session.dispatchEvent(2, 8), true);
  assert.equal(session.error, null);
  const snd = session.effects.find((e) => e.type === 'sound');
  assert.deepEqual([snd.opcode, snd.soundId, snd.via], [109, 0x652 + 31, 'PlaySound']);
  const mv = session.effects.find((e) => e.type === 'movePos');
  assert.deepEqual([mv.opcode, mv.operands], [1, [1, 7, 2]]);
  // op89 ARMS its cover-out ramp and parks (H1 `camera-effect-ops-collapse`:
  // SetEffCoverOut @0xa7e14 state 5 [+0xbc] := 5, TickMovie-89 @0x87194 holds
  // on IsEffOn — the old same-tick run-through let op16 arm under the wipe).
  assert.ok(session.effects.some((e) => e.type === 'screenEffect'));
  assert.equal(session.wait, 'camera');
  assert.equal(session.pendingMapId, null); // op16 and op80 both sit past the park
  // A dangling evt dispatches nothing (native getToken miss -> DoEvent 0).
  const idle = freshSession([sceneMap(sc115)]);
  idle.loadMap(115);
  assert.equal(idle.dispatchEvent(2, 27), false);
});

test('rop4 events: the scene-115 tap arms pendingMapId 116 on the 5th tick', () => {
  // This test was written FAILING BY DESIGN while ops 89/91 were still
  // fail-closed, carrying the wiring note for the VM owner. They landed,
  // and H1 `camera-effect-ops-collapse` MODELLED the park, so the chain
  // E8 -> cond#8 -> F10[op109, op1, op89, op16[5], op80@12 -> 116]
  // completes as: 7 frames of IsEffOn hold (count 5 walks ONE pump per frame,
  // the TickMovie hold arm `bl @0xa85d8 @0x871c4`: the `b @0x9688c` tail is
  // GameFrame::Process state 3 only and an event is state 2, SetGFState(2)
  // @0x88f08; 6 pumps to the terminus, then the release frame 7), then
  // op16's 5-frame counted delay, then op80 on frame 12. The real
  // EventMgr::onFunction/TickMovie/TickEvent under unicorn runs this exact
  // chunk shape (bank 7 chunk 30, bank 10 chunk 8, ...) as op109/op1/op89 at
  // frame 0, op16 at frame 7, op80 at frame 12 (rop4-vm-cpu.py events). The
  // tick count is asserted exactly: an off-by-one in either contract fails
  // here rather than passing on a lenient "eventually".
  const sc115 = scenario.byScene.get(115);
  const session = freshSession([sceneMap(sc115)]);
  session.loadMap(115);
  assert.equal(session.dispatchEvent(2, 8), true);
  assert.equal(session.wait, 'camera', 'F10 parks at the cover-out');
  let armedAt = -1;
  for (let i = 0; i < 12; i += 1) {
    session.tick();
    assert.equal(session.error, null, `tick ${i} errored`);
    if (session.pendingMapId !== null) { armedAt = i; break; }
  }
  assert.equal(armedAt, 11); // tick 12 = frame 12: 7 park frames + op16[5] counts down, then op80 fires
  assert.equal(session.pendingMapId, 116);
});
