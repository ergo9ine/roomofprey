/** GAME-PACK 4 (RoP4) op81 (showtitle) + op6 (zoom-out) reversal pins.
 *
 * Native ground (all `libroomofprey4.arm32`, re-derived via r4dis this session):
 * - op81: case `@0x8b314` (width 0 — no token read in the 14 B extent):
 *   `StopSkip @0x7e72c`, then `LoadShowTitle @0x81058` (arms `[evmgr+#0x18c] := 0`
 *   via `ChangeStateShowTitle @0x7e854`, motion `GetShowTitleMotionEs @0x7e7fc`
 *   over the live 12-stride node table into `+0x18e`), yields the cleared skip
 *   flag. `TickMovie` case 81 `@0x86fb4` holds while `+0x18c != 0xff` — a
 *   DIFFERENT park from op97's `+0x764`. Releasers: `FreeShowTitle @0x80a28`
 *   (Draw completion `@0x82a6c/@0x82a78`) and MovieSkip case 81 `@0x86a0c`.
 *   Verdict: STATE the VM must bank (`+0x18c`, reader `@0x86fb4`).
 * - op6: case `@0x8b5ac` (width 1, s8 via `ldrsb [evmgr+#0xd6] @0x8b5c0`):
 *   `Camera::SetZoomOut @0xa7434` on `[global+#0x98]`, yields the skip flag.
 *   `TickMovie` case 6 `@0x87194` polls render-side `IsEffOn @0xa79c4`
 *   (same arm as ops 0/2/4/5/8): DISCLOSED COLLAPSE like ops 0-5/89/91.
 *   Verdict: EFFECT, no VM cell (reader reads camera-object state only).
 * - op81 takes NO operand (434/434 sites bare `0x51`): its input is the
 *   scene-header byte-5 node id (`[_cGVar+4]`, writer `@0xab48c`) — an in-range
 *   node value proves nothing about op81, there is no operand position for it.
 * - op6 operand is s8: full corpus 515 sites {0:1, 1:126, 2:1, 5:387};
 *   reachable 208 sites / 201 chunks {0:1, 1:53, 5:154}. Ids 0/1 take the
 *   `SetRadius @0xa73a8` default arm `@0xa740c` (still consumed): no range halt.
 *
 * GREEN NOW: census pins recomputed live over `rop4-scenario` + `closure.json`
 * against `tests/fixtures/rop4-showtitle/census.json` (operand domains, 131/213
 * + 52/201 unblock with union 183, zero op80/op111 in newly-draining chunks so
 * no new scene or ending becomes reachable).
 * RED BY DESIGN: behavior pins for the §7 VM diff in
 * `.analysis/rop4/spec-scene/showtitle.md` — each currently fails on the
 * fail-closed halt (`unsupported function opcode 81/6` with the case address)
 * and goes green the moment the diff lands. Not weakened to match the halt.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import {
  ROP4_FUNCTION_ROUTES,
  ROP4_WAIT_SLOTS,
  ROP4_ROOM_EPISODES,
  ROP4_SHOWTITLE_SEQS,
  RoP4GameSession,
  rop4ShowTitleMotion,
} from '../src/game/rop4/vm-rop4.js';
import { loadRoP4SpriteDef } from '../src/render/rop4/spritedef.js';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const readJSON = (rel) => JSON.parse(fs.readFileSync(new URL(rel, import.meta.url), 'utf8'));
const census = readJSON('./fixtures/rop4-showtitle/census.json');
const scenario = readJSON('./fixtures/rop4-scenario/scenario.json');
const closure = readJSON('./fixtures/rop4-entry-edges/closure.json');

/** Base-51 implemented set (pre-diff; the census is measured against this). */
const BASE_OPS = new Set([
  0, 1, 2, 3, 4, 5, 7, 9, 10, 11, 12,
  14, 16, 17, 26, 28, 33, 35, 55, 56, 57, 58, 61, 63,
  66, 67, 69, 71, 72, 73, 74, 75, 76, 77,
  78, 79, 80, 89, 90, 91, 97, 101, 104, 105, 106, 107, 108, 109, 110, 111, 112,
]);

function opsOf(hex) {
  const bytes = Buffer.from(hex, 'hex');
  const out = [];
  let i = 0;
  while (i < bytes.length) {
    const op = bytes[i];
    i += 1;
    out.push({ op, raw: bytes.subarray(i, i + FUNCTION_WIDTHS_ROP4[op]) });
    i += FUNCTION_WIDTHS_ROP4[op];
  }
  return out;
}

const s16le = (raw) => {
  const w = raw[0] | (raw[1] << 8);
  return w > 32767 ? w - 65536 : w;
};

/** Synthetic single-chunk map carrying the scene-header entry cell. */
function synthMap(id, funcHex, entry = 0) {
  return {
    id,
    imageId: 0,
    entry,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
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

/* ------------------------- green: native pins ------------------------- */

test('rop4 showtitle: native case addresses + committed widths', () => {
  assert.equal(ROP4_FUNCTION_ROUTES[81].addr, 0x8b314);
  assert.equal(ROP4_FUNCTION_ROUTES[6].addr, 0x8b5ac);
  assert.equal(FUNCTION_WIDTHS_ROP4[81], 0);
  assert.equal(FUNCTION_WIDTHS_ROP4[6], 1);
  assert.deepEqual(census.op81, {
    width: 0, case: '0x8b314', totalSites: 434, allBare: true, reachSites: 213, reachChunks: 213,
  });
});

test('rop4 showtitle: op81 is bare 0x51 at every site (no operand domain exists)', () => {
  let total = 0;
  let bare = 0;
  for (const bank of [...scenario.scenes, ...scenario.systemBanks]) {
    for (const chunk of bank.functions.chunks) {
      for (const { op, raw } of opsOf(chunk.hex)) {
        if (op === 81) {
          total += 1;
          if (raw.length === 0) bare += 1;
        }
      }
    }
  }
  assert.equal(total, 434);
  assert.equal(bare, total);
});

test('rop4 showtitle: op6 s8 domain (full + reachable) matches the fixture', () => {
  const full = {};
  let total = 0;
  for (const bank of [...scenario.scenes, ...scenario.systemBanks]) {
    for (const chunk of bank.functions.chunks) {
      for (const { op, raw } of opsOf(chunk.hex)) {
        if (op === 6) {
          total += 1;
          const s8 = raw[0] > 127 ? raw[0] - 256 : raw[0];
          full[s8] = (full[s8] ?? 0) + 1;
        }
      }
    }
  }
  assert.equal(total, 515);
  assert.deepEqual(full, { 0: 1, 1: 126, 2: 1, 5: 387 });
  const byId = new Map([...scenario.scenes, ...scenario.systemBanks].map((b) => [b.id, b]));
  const reach = new Set([...closure.scenes, ...closure.banks]);
  const rdom = {};
  let rsites = 0;
  const rchunks = new Set();
  for (const bid of reach) {
    const bank = byId.get(bid);
    if (!bank) continue;
    for (const chunk of bank.functions.chunks) {
      const ops = opsOf(chunk.hex);
      if (!ops.some((o) => o.op === 6)) continue;
      rchunks.add(`${bid}:${chunk.id}`);
      for (const { op, raw } of ops) {
        if (op !== 6) continue;
        rsites += 1;
        const s8 = raw[0] > 127 ? raw[0] - 256 : raw[0];
        rdom[s8] = (rdom[s8] ?? 0) + 1;
      }
    }
  }
  assert.equal(rsites, 208);
  assert.deepEqual(rdom, { 0: 1, 1: 53, 5: 154 });
  assert.equal(rchunks.size, 201);
  assert.deepEqual(census.op6.reachDomain, { 0: 1, 1: 53, 5: 154 });
});

test('rop4 showtitle: unblock counts (131/213, 52/201, union 183)', () => {
  const byId = new Map([...scenario.scenes, ...scenario.systemBanks].map((b) => [b.id, b]));
  const reach = new Set([...closure.scenes, ...closure.banks]);
  const neu = new Set([...BASE_OPS, 81, 6]);
  let u81 = 0;
  let u6 = 0;
  let both = 0;
  let bothU = 0;
  for (const bid of reach) {
    const bank = byId.get(bid);
    if (!bank) continue;
    for (const chunk of bank.functions.chunks) {
      const opl = opsOf(chunk.hex).map((o) => o.op);
      const has81 = opl.includes(81);
      const has6 = opl.includes(6);
      if (!has81 && !has6) continue;
      if (has81 && has6) both += 1;
      if (!opl.every((o) => neu.has(o))) continue;
      if (has81) u81 += 1;
      if (has6) u6 += 1;
      if (has81 && has6) bothU += 1;
    }
  }
  assert.equal(u81, 131);
  assert.equal(u6, 52);
  assert.equal(both, 11);
  assert.equal(bothU, 0);
  assert.equal(u81 + u6 - bothU, 183);
  assert.deepEqual(census.unblock, {
    base: 51, with: [81, 6], op81Of213: 131, op6Of201: 52,
    bothChunks: 11, bothUnblocked: 0, union: 183,
    newOp80Hops: [], newOp111Ends: [], newScene: false, newEnding: false,
  });
});

test('rop4 showtitle: no new scene or ending (zero op80/op111 in newly-draining chunks)', () => {
  const byId = new Map([...scenario.scenes, ...scenario.systemBanks].map((b) => [b.id, b]));
  const reach = new Set([...closure.scenes, ...closure.banks]);
  const neu = new Set([...BASE_OPS, 81, 6]);
  const hops = [];
  const ends = [];
  for (const bid of reach) {
    const bank = byId.get(bid);
    if (!bank) continue;
    for (const chunk of bank.functions.chunks) {
      const ops = opsOf(chunk.hex);
      const opl = ops.map((o) => o.op);
      if ((!opl.includes(81) && !opl.includes(6)) || !opl.every((o) => neu.has(o))) continue;
      for (const { op, raw } of ops) {
        if (op === 80) hops.push([bid, chunk.id, s16le(raw)]);
        if (op === 111) ends.push([bid, chunk.id, raw[0]]);
      }
    }
  }
  assert.deepEqual(hops, []);
  assert.deepEqual(ends, []);
});

test('rop4 showtitle: op81 input is header byte 5, not an operand (scene 23 sole -1, max 73)', () => {
  const entries = scenario.scenes.map((s) => s.header.entry);
  assert.equal(Math.min(...entries), -1);
  assert.equal(Math.max(...entries), 73);
  assert.deepEqual(scenario.scenes.filter((s) => s.header.entry < 0).map((s) => s.id), [23]);
  assert.deepEqual(census.entryDomain, {
    note: 'scene-header byte 5 (NOT an op81 operand): scenetables census',
    min: -1, max: 73, soleMinusOne: [23],
  });
});

/* ------------------------- red by design (diff §7) ------------------------- */

test('rop4 showtitle RED: routes 81/6 run (currently fail-closed)', () => {
  assert.equal(ROP4_FUNCTION_ROUTES[81].route, 'run');
  assert.equal(ROP4_FUNCTION_ROUTES[6].route, 'run');
});

test('rop4 showtitle RED: showTitleBusy wait slot +0x18c (reader @0x86fb4)', () => {
  assert.equal(ROP4_WAIT_SLOTS.showTitleBusy, 0x18c);
});

test('rop4 showtitle RED: op81 parks showTitle banking +0x18c := 0', () => {
  const session = freshSession([synthMap(400, '51', 3)]);
  const snap = session.loadMap(400);
  assert.equal(snap.wait, 'showTitle');
  assert.equal(session.game.showTitleBusy4, 0);
  assert.deepEqual(
    session.effects.find((e) => e.type === 'showTitle'),
    {
      type: 'showTitle', mapId: 400, opcode: 81, operands: [],
      entry: 3, motion: 13, via: 'LoadShowTitle', // [P4-C27] room 3 has episode 5: 3 * (5 - 1) + 1
    },
  );
  assert.equal(session.snapshot().queue.length, 1);
  assert.equal(session.tick().wait, 'showTitle');
});

test('rop4 showtitle RED: advanceShowTitle models FreeShowTitle (@0x80a28) and drains', () => {
  const session = freshSession([synthMap(401, '51', 3)]);
  session.loadMap(401);
  const idle = session.advanceShowTitle();
  assert.equal(session.game.showTitleBusy4, 0xff);
  assert.equal(idle.wait, null);
  assert.deepEqual(idle.queue, []);
  assert.equal(idle.status, 'done');
});

test('rop4 showtitle RED: skipping releases showTitle (MovieSkip case 81 @0x86a0c)', () => {
  const session = freshSession([synthMap(402, '51', 3)]);
  session.loadMap(402);
  session.setSkipEvent(true);
  const snap = session.tick();
  assert.equal(session.game.showTitleBusy4, 0xff);
  assert.equal(snap.wait, null);
  assert.equal(snap.status, 'done');
});

test('rop4 showtitle RED: op81 entry outside 0..74 halts naming @0x7e7fc', () => {
  const bad = freshSession([synthMap(403, '51', -1)]);
  assert.throws(() => bad.loadMap(403), /0x7e7fc/);
});

test('rop4 showtitle RED: op6 arms SetZoomOut and parks on IsEffOn (all domain bytes)', () => {
  // H1 `camera-effect-ops-collapse`: the callee arms state 10 with
  // [+0xc8] := u8(id), [+0xbc] := 0, [+0xc3] := 0, [+0xc1] := 1
  // (@0xa7470-0xa748c); TickMovie-6 -> @0x87194 holds while IsEffOn; the
  // pump (@0xa8a30) walks [+0xbc] +1/frame toward s8(+0xc8) (terminus
  // [+0xc3] := 0 + SetCameraEffOff @0xa8a7c-88) — a zoomId of n parks
  // n+1 pumps + the release frame. The SKIP dispatch takes @0xa7458-b:
  // only [+0xc3] := 0, RETURN, continue (the epilogue's flag read).
  for (const [hex, zoomId] of [['0605', 5], ['0601', 1], ['0600', 0], ['0602', 2]]) {
    const session = freshSession([synthMap(410 + zoomId, hex, 0)]);
    const snap = session.loadMap(410 + zoomId);
    assert.equal(snap.wait, 'camera', 'the zoom-out ramp parks');
    assert.deepEqual(
      [session.game.cameraFx4.state, session.game.cameraFx4.zoomTarget, session.game.cameraFx4.effOn, session.game.cameraFx4.zoomBusy],
      [10, zoomId, 1, 0]);
    let frames = 0;
    while (session.snapshot().wait === 'camera' && frames < 12) { session.tick(); frames += 1; }
    assert.equal(session.snapshot().wait, null);
    assert.ok(frames >= 1 && frames <= 6, `zoomId ${zoomId} drains in ${frames} frames`);
    assert.deepEqual(
      session.effects.find((e) => e.type === 'zoomOut'),
      {
        type: 'zoomOut', mapId: 410 + zoomId, opcode: 6, operands: [zoomId > 127 ? zoomId - 256 : zoomId],
        zoomId, via: 'SetZoomOut',
      },
    );
    assert.equal(session.snapshot().status, 'done');
  }
});

/* ------------------------- [P4-C27] the card frame for frame (B-S10) ------------------------- */

// The original under unicorn (B-S10 design Appendix B): in scene 163's free-roam room the chunk `51 1003` (op81, op16(3)) is set
// through EventMgr::SetEventData and dispatched with CheckAndDoEvent(-1, 1) (op81 runs in the call), frames stepped with
// GameImpl::update + SDKCanvas::paint. Each frame's EventMgr::PostRender runs DrawShowTitle once: f0..f18 draw the (action, frame)
// below, f18's Draw frees the card (FreeShowTitle @0x82a78), f19's TickMovie-81 releases and op16 runs. The opening's own op81
// (scene 163 F28, room 69) draws the same 19 frames in f364..f382. Port: loadMap is the dispatch, tick k is f(k - 1).
const CARD_69 = [
  [0, 0], [0, 1], [0, 2], [0, 3], [22, 0], [22, 1],
  [23, 0], [23, 1], [23, 2], [23, 3], [23, 4], [23, 5], [23, 6], [23, 7], [23, 8], [23, 9],
  [24, 0], [24, 1], [24, 2],
];
// [+0x18c, +0x18d, +0x1d0] after each of those frames (the same run)
const CELLS_69 = [
  [0, 0, 1], [0, 0, 2], [0, 0, 3], [1, 22, 0], [1, 22, 1], [1, 23, 0],
  [1, 23, 1], [1, 23, 2], [1, 23, 3], [1, 23, 4], [1, 23, 5], [1, 23, 6], [1, 23, 7], [1, 23, 8], [1, 23, 9], [1, 24, 0],
  [1, 24, 1], [1, 24, 2], [0xff, 0, 0],
];

test('[P4-C27] op81 holds for the 19 DrawShowTitle frames of the original and releases in the 20th (room 69, motion 0x16)', () => {
  const session = freshSession([synthMap(420, '511003', 69)]);
  assert.equal(session.loadMap(420).wait, 'showTitle');
  assert.deepEqual(session.showTitle4, { action: 0, frame: 0, motion: 0x16, entry: 69 });
  assert.equal(session.showTitleDraw4, null, 'no frame has drawn yet');
  const draws = [];
  const cells = [];
  for (let f = 0; f < 19; f += 1) {
    assert.equal(session.tick().wait, 'showTitle', `f${f}`);
    const d = session.showTitleDraw4;
    draws.push([d.action, d.frame]);
    assert.equal(d.text, d.action === 23, `f${f}: the room name on the action motion + 1 only (@0x829c0)`);
    assert.deepEqual([d.motion, d.entry], [0x16, 69]);
    cells.push([session.game.showTitleBusy4, session.showTitle4.action, session.showTitle4.frame]);
  }
  assert.deepEqual(draws, CARD_69);
  assert.deepEqual(cells, CELLS_69);
  assert.equal(session.tick().wait, 'delay', 'f19: TickMovie-81 releases and op16 runs in the same frame');
  assert.equal(session.showTitleDraw4, null, 'the release frame draws no card');
});

test('[P4-C27] the motion is GetShowTitleMotionEs over the room table (room 2 -> 13, room 0 -> 19): actions 0, m, m + 1, m + 2', () => {
  for (const [entry, motion] of [[2, 13], [0, 19], [69, 0x16]]) {
    assert.equal(rop4ShowTitleMotion(entry), motion);
    const session = freshSession([synthMap(421, '51', entry)]);
    session.loadMap(421);
    const seen = [];
    for (let f = 0; f < 19; f += 1) {
      assert.equal(session.tick().wait, 'showTitle');
      seen.push(session.showTitleDraw4.action);
    }
    assert.deepEqual([...new Set(seen)], [0, motion, motion + 1, motion + 2]);
    assert.deepEqual([0, motion, motion + 1, motion + 2].map((a) => seen.filter((x) => x === a).length), [4, 2, 10, 3]);
    assert.equal(session.game.showTitleBusy4, 0xff);
    assert.equal(session.tick().status, 'done');
  }
});

test('[P4-C27] the room and card tables equal the shipped data and the original\'s memory', async () => {
  const content = readJSON('../public/assets4/content.json');
  assert.deepEqual(content.rooms.map((r) => r.id), [...Array(75).keys()]);
  assert.deepEqual([...ROP4_ROOM_EPISODES], content.rooms.map((r) => r.episode));
  // byte 0 of the 75 rows at [[_cGVar+0xa8]+0x3c], read from the running original (Appendix B)
  assert.deepEqual([...ROP4_ROOM_EPISODES], [
    7, 7, 5, 5, 2, 4, 2, 1, 0, 1, 7, 6, 6, 5, 5, 4, 5, 5, 4, 5, 4, 3, 3, 3, 2, 7, 6, 4, 4, 4, 3, 3, 3, 2, 1, 1, 2, 0,
    7, 7, 7, 6, 6, 6, 5, 5, 5, 5, 4, 4, 4, 3, 3, 3, 2, 2, 2, 1, 1, 1, 0, 6, 5, 4, 3, 0, 1, 6, 3, 0, 6, 6, 6, 4, 2,
  ]);
  const fetchPub = async (p) => JSON.parse(fs.readFileSync(new URL(`../public${p}`, import.meta.url), 'utf8'));
  const { def } = await loadRoP4SpriteDef(fetchPub, 'df1536_0');
  assert.deepEqual([...ROP4_SHOWTITLE_SEQS], def.actions.map((a) => a.subs[0].seqs.length));
});

test('[P4-C27] a skip ends the card in its frame (MovieSkip-81) and that frame draws no card', () => {
  const session = freshSession([synthMap(424, '511003', 69)]);
  session.loadMap(424);
  for (let f = 0; f < 5; f += 1) session.tick(); // f0..f4
  assert.deepEqual([session.showTitleDraw4.action, session.showTitleDraw4.frame], [22, 0]);
  session.setSkipEvent(true); // the skip key released before f5 (the host's pulse)
  const snap = session.tick();
  session.setSkipEvent(false);
  assert.equal(session.game.showTitleBusy4, 0xff, 'FreeShowTitle @0x86a0c');
  assert.equal(session.showTitleDraw4, null, 'PostRender returns while the skip byte is up (@0x8a488)');
  assert.deepEqual([snap.wait, snap.status], [null, 'done'], 'op16 is skipped off and the script ends in that frame (the original\'s f5)');
});

test('[P4-C27] a continuation over a parked card runs one TickMovie-81 pass (tickParkOnce4, the B-S03 park hand-off)', () => {
  const mk = () => freshSession([{
    id: 422, imageId: 0, entry: 69, doors: [],
    functions: { count: 2, chunks: [{ id: 0, hex: '51' }, { id: 1, hex: '1003' }] },
    conditions: { count: 3, chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '00' }, { id: 2, hex: '01' }] },
    strings: { count: 0, entries: [] },
  }]);
  const a = mk();
  a.loadMap(422);
  for (let f = 0; f < 4; f += 1) a.tick(); // f0..f3: phase 1, action 22, frame 0
  assert.equal(a.interpreterStopScript4('test'), true);
  assert.equal(a.checkAndDoEvent4(255, 2), true);
  assert.equal(a.wait, 'showTitle', 'H: the pass holds (+0x18c 1); event 2 waits behind the card');
  let held = 0;
  while (a.tick().wait === 'showTitle') held += 1;
  assert.equal(held, 15, 'H: the card draws its 15 remaining frames; the next frame releases');
  assert.equal(a.wait, 'delay', 'H: event 2\'s op16 runs in the release frame');
  const b = mk();
  b.loadMap(422);
  for (let f = 0; f < 19; f += 1) b.tick(); // f0..f18: the last Draw freed the card
  assert.deepEqual([b.wait, b.game.showTitleBusy4], ['showTitle', 0xff]);
  assert.equal(b.interpreterStopScript4('test'), true);
  assert.equal(b.checkAndDoEvent4(255, 2), true);
  assert.equal(b.wait, 'delay', 'I: the pass releases and op16 runs inside the call');
});

test('[P4-C27] a second op81 starts its card in the release frame of the first (51 51 1003: 39 frames)', () => {
  const s = freshSession([synthMap(423, '51511003', 69)]);
  s.loadMap(423);
  for (let f = 0; f < 19; f += 1) s.tick(); // f0..f18
  assert.equal(s.game.showTitleBusy4, 0xff);
  assert.equal(s.tick().wait, 'showTitle', 'f19: the release, the second op81 and its first Draw');
  assert.deepEqual([s.showTitleDraw4.action, s.showTitleDraw4.frame], [0, 0]);
  let held = 0;
  while (s.tick().wait === 'showTitle') held += 1;
  assert.equal(held, 18, 'f20..f37 draw; f38 releases');
  assert.equal(s.wait, 'delay');
});
