/** GAME-PACK 2 (RoP2) PINNED ZEROS — the four corpus-absent opcodes.
 *
 * Pack 3 already publishes its zeros (`tests/rop3-vm.test.js:140-158`,
 * `tests/rop3-cond.test.js:157`); this is pack 2's equivalent, shaped alike:
 * over `public/assets2/maps.json` (156 scenes) decoded with the pack's own
 * `decodeRoP2Function` (incl. the documented `90:53` op33 1-byte variant),
 * exactly 2,595 chunks walk to exact EOF and the zero-site opcode set is
 * exactly [0, 9, 35, 47].
 *
 * All four are CORPUS-ABSENT, not native-dead — each native case body is real
 * (read directly in `.analysis/rop2/native/dispatch-bodies.txt`):
 *  - op0  `Map_setFocusObject` @0x3eec8: Token_get:2 + `bl Map_setFocusObject`.
 *  - op9  `Cursor_moveCenter`  @0x3ee28: `mov r0,#0` + `bl Cursor_moveCenter`.
 *  - op35 `EventMgr_setObjScript` @0x3f01c: shared body with LIVE siblings
 *    op33/34/36 (640/134/185 sites) — the same bytes run daily.
 *  - op47 `Map_changeMapImage` @0x3f058: Token_get:1 + `bl Map_changeMapImage`.
 * None is a bare return or stub; the port's execute arms have real counterparts.
 *
 * CAVEAT (same shape as pack 4's drain caveat): the 2,595/2,595 exact-EOF
 * walk proves bytes are consumed, NOT that conds pass or that play reaches
 * each chunk. Zero sites is a static corpus fact, not proof the native game
 * never runs the opcode.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP2 } from '../src/game/rop2/opcode.js';
import { loadRoP2Scenario, decodeRoP2Function } from '../src/game/rop2/scenario.js';
import { ROP2_FUNCTION_ROUTES, RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK, ROP3_PACK } from '../src/game/registry.js';

const root = new URL('..', import.meta.url);
const maps2File = ['public/assets2/maps.json', '.analysis/rop2/assets/maps.json']
  .map((p) => fileURLToPath(new URL(p, root)))
  .find((p) => fs.existsSync(p));
const maps3File = ['public/assets3/maps.json', '.analysis/rop3/assets/maps.json']
  .map((p) => fileURLToPath(new URL(p, root)))
  .find((p) => fs.existsSync(p));

function loadScenario2() {
  return loadRoP2Scenario(JSON.parse(fs.readFileSync(maps2File, 'utf8')));
}

// The pinned zero-site set. Per-op one-liner: what a future move would mean.
// (A pin that gains a site means the corpus changed or the decoder did —
// both deserve a look before the pin is touched.)
//  - op0  @0x3eec8 (Map_setFocusObject, w2): a site means a focus-object beat
//    entered the corpus or the width-2 parse drifted — check the stager first.
//  - op9  @0x3ee28 (Cursor_moveCenter, w0): a site means a cursor-centering
//    beat entered the corpus — width 0 cannot drift, so suspect data first.
//  - op35 @0x3f01c (setObjScript, w6): shares its body with live op33/34/36,
//    so a site almost certainly means the corpus changed, not the decoder.
//  - op47 @0x3f058 (Map_changeMapImage, w1): a site means a map-image swap
//    beat entered the corpus or the width-1 parse drifted.
const ROP2_ZEROS = [0, 9, 35, 47];

test('rop2 func corpus: usage histogram + pinned zero-site opcodes match the census', (t) => {
  if (!maps2File) return t.skip('RoP2 maps.json not staged/analysed');
  const scenario = loadScenario2();
  const hist = new Map();
  let total = 0;
  let exact = 0;
  let sites = 0;
  const failures = [];
  for (const scene of scenario.byScene.values()) {
    for (const chunk of scene.functions.chunks) {
      total += 1;
      try {
        for (const ins of decodeRoP2Function(chunk.hex, { mapId: scene.sceneId, chunkId: chunk.id })) {
          hist.set(ins.opcode, (hist.get(ins.opcode) ?? 0) + 1);
          sites += 1;
        }
        exact += 1;
      } catch (error) {
        failures.push({ scene: scene.sceneId, chunk: chunk.id, why: String(error.message).slice(0, 120) });
      }
    }
  }
  assert.equal(total, 2595, 'function chunk count');
  assert.equal(exact, 2595, `all func chunks exact-EOF under the one frozen table; failures: ${JSON.stringify(failures.slice(0, 5))}`);
  // F4 p2a-op55-width: op55's token is 2 bytes (Token_get `mov r2,#2` @0x3a748),
  // not 3. Re-walking the 7 chunks that held the `37 xx yy 0a 05` op55->op10
  // pattern turns 28 fabricated garbage instructions into 48 real ones: +20 net
  // sites (26105->26125) and op2 1571->1564 (7 garbage op2 setMovePos removed).
  // MOVE-BACK-MEANS (26105 / 1571): revert FUNCTION_WIDTHS_ROP2[55] to 3.
  // [vm-parity] 26128 = 26125 + 3: SCR_M_90 func#53 bytes 34..52 decode as the
  // native op33[3,14,1,0] op10 op43 op66 op55 op67 op10 (7) instead of the
  // removed exemption's op33[3] op14 op6 op1 (4) — op33 is `mov r2,#4` @0x3ae48.
  assert.equal(sites, 26128, 'total decoded sites');
  assert.equal(hist.get(2) ?? 0, 1564, 'op2 movePos (largest bucket)');
  assert.equal(hist.get(33) ?? 0, 640, 'op33 setObjScript (live sibling of zero-site op35)');
  assert.equal(hist.get(46) ?? 0, 399, 'op46 scene transition (live neighbour of zero-site op47)');
  for (const dead of ROP2_ZEROS) assert.equal(hist.get(dead) ?? 0, 0, `op${dead} must be corpus-absent`);
  let live = 0;
  for (let op = 0; op <= 77; op += 1) if ((hist.get(op) ?? 0) > 0) live += 1;
  assert.equal(live, 74, '74 live of 78 (zero-site set {0,9,35,47})');
  assert.equal(ROP2_FUNCTION_ROUTES.length, 78, 'all four zeros stay routed/implemented');
});

test('rop2 op20 slot guard: 12 corpus sites all inside 0..9 — the guard never fires', (t) => {
  if (!maps2File) return t.skip('RoP2 maps.json not staged/analysed');
  const scenario = loadScenario2();
  const slots = [];
  for (const scene of scenario.byScene.values()) {
    for (const chunk of scene.functions.chunks) {
      for (const ins of decodeRoP2Function(chunk.hex, { mapId: scene.sceneId, chunkId: chunk.id })) {
        if (ins.opcode === 20) slots.push(ins.operands[0]);
      }
    }
  }
  assert.equal(slots.length, 12, 'op20 site count');
  assert.deepEqual([...slots].sort((a, b) => a - b), [1, 2, 3, 4, 4, 5, 6, 6, 7, 8, 8, 9], 'op20 slot domain (slot 0 = the dead Ana variant, never launched)');
  for (const s of slots) assert.ok(s >= 0 && s <= 9, `slot ${s} inside the guard bound`);
  // The guard exists (vm-rop2.js `case 20` halts outside 0..9) — prove it
  // without loosening it: an out-of-range slot must fail closed.
  const maps = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
  const session = new RoP2GameSession({
    maps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.mapId = maps[0].id;
  assert.throws(
    () => session.execute(
      { id: 0, pc: 0, instructions: [] },
      { opcode: 20, operands: Uint8Array.from([10, 255]), offset: 0 },
    ),
    /outside 0\.\.9/,
    'slot 10 fails closed (guard bound matches the 10-entry native SUC/FAIL tables @0x8642c/@0x86438)',
  );
});

test('rop3 op23 slot guard spot-check: 35 corpus sites all inside 0..15 — the guard never fires', async (t) => {
  if (!maps3File) return t.skip('RoP3 maps.json not staged/analysed');
  const { loadRoP3Scenario } = await import('../src/game/rop3/scenario.js');
  const { decodeRoP3FunctionChunk, ROP3_GEOMETRY } = await import('../src/game/rop3/opcode.js');
  const scenario = loadRoP3Scenario(JSON.parse(fs.readFileSync(maps3File, 'utf8')));
  const slots = [];
  for (const scene of scenario.byScene.values()) {
    for (const chunk of scene.functions.chunks) {
      for (const ins of decodeRoP3FunctionChunk(Buffer.from(chunk.hex, 'hex'), { mapId: scene.sceneId, chunkId: chunk.id }, ROP3_GEOMETRY)) {
        if (!ins.escape && ins.opcode === 23) slots.push(ins.operands[0]);
      }
    }
  }
  assert.equal(slots.length, 35, 'op23 site count');
  for (const s of slots) assert.ok(s >= 0 && s <= 15, `slot ${s} inside the 16-slot bound`);
  assert.deepEqual([...new Set(slots)].sort((a, b) => a - b), [0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], 'op23 slot domain (slot 5 simply never requested)');
});
