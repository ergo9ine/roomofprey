/** [P4-C29] The event sprites of ops 18 / 19 / 20 / 21: EventMgr::DrawEffSprite @0x837d4 (B-S11).
 *
 *  The original under unicorn (B-S11 design §1.5, Appendix B): the shipped game booted to the free-roam room of scene 163 (camera view
 *  x 18, y 0, w 324, h 240), a chunk set through EventMgr::SetEventData and dispatched with CheckAndDoEvent(-1, 1) (the dispatch runs
 *  op20), frames stepped with GameImpl::update + SDKCanvas::paint; logged per frame: every SP_DrawSprite of DrawEffSprite (@0x83944:
 *  slot, action, frame, x, y) and the slot cells. Port: loadMap is the dispatch, tick k is f(k - 1).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { RoP4GameSession, ROP4_EVTSPR_SEQS, rop4EvtSprMaxFrame } from '../src/game/rop4/vm-rop4.js';
import { parseRoP4SpriteDef } from '../src/render/rop4/spritedef.js';
import { decodeRoP4Function } from '../src/game/rop4/scenario.js';
import { evtSprPos4, evtSprUnitOps, paintEvtSprUnit565 } from '../src/render/rop4/effect-sprites.js';
import { spriteResource } from '../src/render/rop4/uisprite.js';
import { Fb565, prepareImage } from '../src/render/rop4/ui565.js';
import { createSurface4 } from '../src/render/rop4/prim565.js';

const BIN = fs.readFileSync(new URL('../.analysis/rop4/native/libroomofprey4.arm32', import.meta.url));
const SCENARIO = JSON.parse(fs.readFileSync(new URL('../public/assets4/scenario.json', import.meta.url), 'utf8'));
const S6 = SCENARIO.scenes.find((s) => s.id === 6);

function branchTarget(at) {
  const w = BIN.readUInt32LE(at);
  const op = (w >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `@${at.toString(16)} is a B / BL`);
  let imm = (w & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}

const mapOf = (id, hex) => ({
  id, imageId: 0, entry: 0, doors: [],
  functions: { count: 1, chunks: [{ id: 0, hex }] },
  conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
  strings: S6.strings,
});
function session(hex, more = []) {
  return new RoP4GameSession({
    maps: [mapOf(420, hex), ...more],
    sprites: [], imageDimensions: new Map([[0, { w: 324, h: 240 }]]), gamePack: { id: 4 }, clearCount: 0,
  });
}

/** f0 .. f(n - 1) after the dispatch: per frame null or the draws as 'slot:sprite:action:frame:pos' joined by '+'. */
function frames(hex, n, events = {}) {
  const s = session(hex);
  assert.equal(s.loadMap(420).wait, 'yield', 'the dispatch runs op20 (a one-frame yield)');
  const out = [];
  for (let f = 0; f < n; f += 1) {
    const ev = events[f];
    if (ev === 'skip') {
      s.setSkipEvent(true); // the host's skip pulse (a skip key released before the frame)
      s.tick();
      s.setSkipEvent(false);
    } else {
      if (ev === 'b1') s.battleText4 = 1;
      if (ev === 'b0') s.battleText4 = 0;
      s.tick();
    }
    out.push(s.evtSprDraw4 === null ? null : s.evtSprDraw4.map((d) => `${d.slot}:${d.sprite}:${d.action}:${d.frame}:${d.pos}`).join('+'));
  }
  return { s, out };
}
const span = (from, to, fn) => Array.from({ length: to - from + 1 }, (_, i) => fn(from + i));

// SP_GetActionCnt / SP_GetMaxFrame + 1 of the 31 shipped sprites, read from the running original (design §1.5 T)
const NATIVE_SEQS = {
  0: [1, 19], 3: [1, 10, 10], 5: [4, 2, 10, 3, 2, 10, 3, 2, 10, 3, 2, 10, 3, 2, 10, 3, 2, 10, 3, 2, 10, 3, 2, 10, 3],
  6: [36, 1, 1, 1, 39, 39], 7: [19, 19, 19, 19, 1], 10: [1, 26, 1, 4, 13, 1], 11: [11], 12: [25, 1, 25], 13: [25, 1, 25], 14: [11],
  15: [25, 1, 25], 16: [10], 17: [25, 1, 25], 18: [10], 19: [1], 20: [1], 21: [3, 1, 3], 22: [1, 1, 1], 23: [1, 1, 1, 1], 24: [1],
  25: [1, 1, 1, 1, 1, 1, 1], 26: [1, 34, 1, 5, 5, 5, 11, 5, 5], 27: [9, 5, 5, 5, 7, 7], 28: [1], 29: [30], 30: [30],
  31: [5, 1, 5, 5, 1, 5, 5, 1, 5, 5, 1, 5, 5, 1, 5], 32: [5, 1, 5, 5, 1, 5, 5, 1, 5, 5, 1, 5, 5, 1, 5],
  33: [5, 1, 5, 5, 1, 5, 5, 1, 5, 5, 1, 5, 5, 1, 5], 34: [5, 1, 5, 5, 1, 5, 5, 1, 5, 5, 1, 5, 5, 1, 5],
  35: [5, 1, 5, 5, 1, 5, 5, 1, 5, 5, 1, 5, 5, 1, 5, 8, 1, 8, 1, 8],
};

test('[P4-C29] the native chain: PreRender -> DrawScreenEffect -> DrawEffSprite -> SP_DrawSprite; the loaders and the frees', () => {
  assert.equal(branchTarget(0x8abfc), 0x83b54, 'EventMgr::PreRender @0x8abfc: bl DrawScreenEffect');
  assert.equal(branchTarget(0x83b54), 0x837d4, 'DrawScreenEffect @0x83b54 is `b DrawEffSprite`');
  assert.equal(branchTarget(0x83944), 0xca4bc, 'DrawEffSprite @0x83944: bl SP_DrawSprite');
  assert.equal(BIN.readUInt32LE(0x8392c), 0xe3a0c012, 'mov ip,#0x12 @0x8392c: anchor 0x12');
  assert.equal(BIN.readUInt32LE(0x839a8), 0xe3550002, 'cmp r5,#2 @0x839a8: two slots');
  assert.equal(BIN.readUInt32LE(0x83ac4), 0xe08110cc, 'add r1,r1,ip,asr #1 @0x83ac4: t3 4 X = viewX + (viewW >> 1), no lr');
  assert.equal(branchTarget(0x8b168), 0x87a0c, 'onFunction 18..21 -> SetEffectImage');
  for (const at of [0x87a68, 0x87aa4, 0x87ac0]) assert.equal(branchTarget(at), 0x81100, `@${at.toString(16)} -> LoadEvtSpr`);
  assert.equal(branchTarget(0x87ae8), 0x7de24, 'op19 -> ChangeMotEvtSpr');
  assert.equal(branchTarget(0x87af4), 0x80d10, 'op18 -> FreeAllSpr');
  assert.equal(branchTarget(0x81cb8), 0x80d10, 'ReleaseRes -> FreeAllSpr (the script end, FreeScene)');
  assert.equal(branchTarget(0x81178), 0xcb094, 'LoadEvtSpr -> SP_LoadSpriteRes');
});

test('[P4-C29] the sequence table equals the staged definitions and the original', () => {
  assert.equal(ROP4_EVTSPR_SEQS.length, 36);
  for (let t = 0; t < 36; t += 1) {
    const doc = JSON.parse(fs.readFileSync(new URL(`../public/assets4/defs/df${1527 + t}_0.json`, import.meta.url), 'utf8'));
    const def = parseRoP4SpriteDef(new Uint8Array(Buffer.from(doc.payloadB64, 'base64')));
    assert.deepEqual([...ROP4_EVTSPR_SEQS[t]], def.actions.map((a) => a.subs[0].seqs.length), `df${1527 + t}_0`);
  }
  for (const [t, seqs] of Object.entries(NATIVE_SEQS)) assert.deepEqual([...ROP4_EVTSPR_SEQS[t]], seqs, `sprite ${t}: the original's counts`);
  assert.deepEqual([rop4EvtSprMaxFrame(7, 0), rop4EvtSprMaxFrame(29, 0), rop4EvtSprMaxFrame(29, 1)], [18, 29, -1]);
});

test('[P4-C29] census: 203 / 223 / 188 / 18 sites of ops 18 / 19 / 20 / 21, every one naming a sprite and an action it holds', () => {
  const n = { 18: 0, 19: 0, 20: 0, 21: 0 };
  const holds = (t0, action, where) => assert.ok(action < (ROP4_EVTSPR_SEQS[t0]?.length ?? 0), `${where}: sprite ${t0} action ${action}`);
  for (const bank of [...SCENARIO.scenes, ...SCENARIO.systemBanks]) {
    for (const ch of bank.functions.chunks) {
      for (const ins of decodeRoP4Function(ch.hex, {})) {
        const o = ins.operands;
        const where = `bank ${bank.id} F${ch.id} @${ins.byteOffset}`;
        if (ins.opcode in n) n[ins.opcode] += 1;
        if (ins.opcode === 19 || ins.opcode === 20) holds(o[0], o[1], where);
        if (ins.opcode === 21) { holds(o[0], o[1], where); holds(o[4], o[5], where); }
      }
    }
  }
  assert.deepEqual(n, { 18: 203, 19: 223, 20: 188, 21: 18 });
});

test('[P4-C29] a type-0 sprite plays once and holds its last frame; a type-1 sprite loops; the script end frees (unicorn C, D, H)', () => {
  const c = frames('1407000004' + '1016', 23); // 20(7,0,0,4) 16(22)
  assert.deepEqual(c.out, [...span(0, 18, (f) => `0:7:0:${f}:4`), ...span(19, 21, () => '0:7:0:18:4'), null]);
  assert.deepEqual([c.s.evtSpr4.slots[0].loaded, c.s.evtSpr4.count], [false, 0], 'f22: InitTemp + ChangeGameState -> FreeAllSpr');
  const c19 = frames('1407000004' + '1016', 19).s.evtSpr4.slots[0]; // after f18
  assert.deepEqual([c19.type, c19.frame], [2, 19], 'after f18: type 2, frame byte 19 (the original\'s cells)');
  const d = frames('141d000104' + '1020', 33); // 20(29,0,1,4) 16(32)
  assert.deepEqual(d.out, [...span(0, 29, (f) => `0:29:0:${f}:4`), '0:29:0:0:4', '0:29:0:1:4', null]);
  assert.deepEqual(frames('1407000104' + '1002', 5).out, ['0:7:0:0:4', '0:7:0:1:4', null, null, null], 'H: no draw in the end frame');
});

test('[P4-C29] op19 changes the motion of the slot holding the id and draws it in its own frame; op18 frees in its frame (unicorn E, F)', () => {
  const e = frames('1403000004' + '1003' + '13030100' + '1004' + '13030201' + '1004', 16);
  assert.deepEqual(e.out, [
    ...span(0, 2, () => '0:3:0:0:4'), '0:3:1:0:4', ...span(4, 7, (f) => `0:3:1:${f - 3}:4`),
    '0:3:2:0:4', ...span(9, 12, (f) => `0:3:2:${f - 8}:4`), null, null, null,
  ]);
  const f = frames('1407000104' + '1002' + '12' + '1003', 8);
  assert.deepEqual(f.out, ['0:7:0:0:4', '0:7:0:1:4', null, null, null, null, null, null]);
  // ChangeMotEvtSpr keys on the id byte of each slot independently (@0x7de2c / @0x7de48)
  const s = session('15070001040700010410' + '03'); // 21(7,0,1,4, 7,0,1,4) 16(3)
  s.loadMap(420);
  s.changeMotEvtSpr4(7, 2, 0);
  assert.deepEqual(s.evtSpr4.slots.map((x) => [x.action, x.type, x.frame]), [[2, 0, 0], [2, 0, 0]]);
});

test('[P4-C29] a reload starts at frame 0, a third load is dropped, two slots draw in slot order (unicorn K)', () => {
  const k = frames('1407000104' + '1003' + '12' + '1407000104' + '1406000104' + '1403000104' + '1002', 12);
  assert.deepEqual(k.out, [
    '0:7:0:0:4', '0:7:0:1:4', '0:7:0:2:4', null, '0:7:0:0:4',
    '0:7:0:1:4+1:6:0:0:4', '0:7:0:2:4+1:6:0:1:4', '0:7:0:3:4+1:6:0:2:4', '0:7:0:4:4+1:6:0:3:4', null, null, null,
  ]);
  const k7 = frames('1407000104' + '1003' + '12' + '1407000104' + '1406000104' + '1403000104' + '1002', 7).s.evtSpr4;
  assert.deepEqual([k7.count, k7.slots[1].id, k7.slots[1].sprite], [2, 6, 6], 'f6: Load(3,0,1,4) returned at @0x81130');
  // FreeAllSpr does nothing while the count is 0 (@0x80d14-@0x80d20)
  const z = session('14070001041003');
  z.loadMap(420);
  z.evtSpr4.count = 0;
  z.freeAllSpr4();
  assert.equal(z.evtSpr4.slots[0].loaded, true);
});

test('[P4-C29] PreRender\'s gates: the skip byte, +0x319, the game-over roll, the staff roll, the route select (unicorn G, J, L)', () => {
  assert.deepEqual(frames('1407000104' + '100a' + '100a', 6, { 3: 'skip' }).out, ['0:7:0:0:4', '0:7:0:1:4', '0:7:0:2:4', null, null, null]);
  const l = frames('1407000104' + '1005' + '150600010403000104' + '1005', 3, { 1: 'skip' });
  assert.deepEqual(l.out, ['0:7:0:0:4', null, null], 'L: op21 loads while skipping, the script ends, nothing drawn');
  assert.deepEqual([l.s.evtSpr4.count, l.s.evtSpr4.slots[1].id, l.s.evtSpr4.slots[1].loaded], [0, 6, false]);
  assert.deepEqual(frames('1407000104' + '1006', 6, { 2: 'b1', 4: 'b0' }).out,
    ['0:7:0:0:4', '0:7:0:1:4', null, null, '0:7:0:2:4', '0:7:0:3:4'], 'J: +0x319 draws nothing and keeps the frame byte');
  const s = session('1407000104' + '100a');
  s.loadMap(420);
  s.tick(); // f0 draws frame 0
  for (const [set, clear] of [
    [() => { s.gameoverHold = { column: 0, frame: 0, busy: 0 }; }, () => { s.gameoverHold = null; }],
    [() => { s.game.staffBusy4 = 1; }, () => { s.game.staffBusy4 = 0; }],
    [() => { s.route = { routeId: 0, count: 1, dsts: [1] }; }, () => { s.route = null; }],
  ]) {
    set();
    assert.equal(s.drawEffSprite4(), null);
    clear();
  }
  assert.equal(s.evtSpr4.slots[0].frame, 1, 'a refused frame does not advance');
  assert.deepEqual(s.drawEffSprite4(), [{ slot: 0, sprite: 7, action: 0, frame: 1, pos: 4 }]);
});

test('[P4-C29] +0x319: op58 raises it, the quarrel select (op104) and the script end clear it; a scene load frees the slots', () => {
  const s = session('3a00000000005200' + '680052535400'); // 58(0,0,0,0,0,82,0) 104(0,82,83,84,0)
  assert.equal(s.loadMap(420).wait, 'dialogue');
  assert.equal(s.battleText4, 1, 'SetTextBox_BattleTwo @0x89c38');
  s.advanceDialogue();
  assert.deepEqual([s.wait, s.battleText4], ['select', 0], 'SetSelect @0x8754c (op 0x68)');
  s.battleText4 = 1;
  s.endEventToIdle();
  assert.equal(s.battleText4, 0, 'InitTemp -> ReleaseBattle @0x80ca8');
  const m = session('1407000104' + '100a', [mapOf(421, '1003')]); // scene 421's entry chunk loads no sprite
  m.loadMap(420);
  m.tick();
  assert.equal(m.evtSpr4.slots[0].loaded, true);
  m.enterMap(421);
  assert.deepEqual([m.evtSpr4.count, m.evtSpr4.slots[0].loaded], [0, false], 'FreeScene -> ReleaseRes -> FreeAllSpr; InitValue');
});

/* ---------------------------- Step 2: the leaf calls and their paint ---------------------------- */

// the camera cells of the run's room (scene 163 free roam): view 18 / 0 / 324 / 240 in the 360 x 240 GameFrame, screen 400 x 240
const FX = { viewX: 18, viewY: 0, viewW: 324, viewH: 240, frameX: 0, frameY: 0, frameW: 360, frameH: 240 };
const COVERS = [['fill', 360, 0, 40, 240], ['fill', 0, 0, 18, 240], ['fill', 342, 0, 20, 240]];
const DOCS = new Map();
function resOf(t0) {
  const doc = JSON.parse(fs.readFileSync(new URL(`../public/assets4/defs/df${1527 + t0}_0.json`, import.meta.url), 'utf8'));
  const def = parseRoP4SpriteDef(new Uint8Array(Buffer.from(doc.payloadB64, 'base64')));
  const names = spriteResource(def, 1491 + t0).containers;
  for (const n of names) {
    if (DOCS.has(n)) continue;
    for (const dir of ['images', 'rest/images']) {
      const url = new URL(`../public/assets4/${dir}/${n}.json`, import.meta.url);
      if (fs.existsSync(url)) { DOCS.set(n, JSON.parse(fs.readFileSync(url, 'utf8'))); break; }
    }
  }
  return { def, gbm: (child, sub) => { const c = DOCS.get(names[child]).children[sub]; return { rec: names[child], child: sub, w: c.w, h: c.h }; } };
}
const rows = (ops) => ops.map((o) => {
  if (o.op === 'fill') return ['fill', o.x, o.y, o.w, o.h];
  if (o.op === 'region2' || o.op === 'rot2') return [o.op, o.rec, o.child, o.sx, o.sy, o.w, o.h, o.t, o.x, o.y, o.pctW, o.pctH, o.anchor, o.alpha, o.mode];
  return [o.op, o.rec, o.child, o.sx, o.sy, o.w, o.h, o.t, o.x, o.y, o.anchor, o.alpha, o.mode];
});
// the original's leaf calls (SDKGraphics::drawRegion / drawRegion scaled / drawRegionRoatate under unicorn, design §1.5):
// [op, rec, child, sx, sy, w, h, transform, x, y, (pctW, pctH,) anchor, alpha, mode]
const A_F0 = [
  ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 103, 31, 18, 50, 4], ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 260, 30, 18, 20, 4],
  ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 202, 12, 18, 50, 4], ['region2', 'df1520_0', 1, 0, 0, 46, 39, 0, 228, 40, 68, 68, 18, 25, 4],
  ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 146, 36, 18, 50, 4], ['region2', 'df1520_0', 1, 0, 0, 46, 39, 0, 199, 129, 68, 68, 18, 50, 4],
  ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 93, 118, 18, 50, 4], ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 72, 145, 18, 50, 4],
  ['region2', 'df1520_0', 1, 0, 0, 46, 39, 0, 244, 173, 68, 68, 18, 30, 4], ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 83, 189, 18, 50, 4],
  ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 289, 204, 18, 50, 4], ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 75, 204, 18, 50, 4],
  ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 87, 214, 18, 50, 4], ['region', 'df1520_0', 0, 0, 0, 50, 240, 2, 46, 120, 18, 100, 3],
  ['region', 'df1520_0', 0, 0, 0, 50, 240, 2, 43, 120, 18, 255, 3], ['region', 'df1520_0', 0, 0, 0, 50, 240, 0, 312, 120, 18, 100, 3],
  ['region', 'df1520_0', 0, 0, 0, 50, 240, 0, 317, 120, 18, 255, 3],
];
const A_F5 = [
  ['region', 'df1520_0', 2, 0, 0, 240, 240, 0, 180, 120, 18, 10, 3], ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 97, 28, 18, 50, 4],
  ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 267, 31, 18, 20, 4], ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 202, 5, 18, 50, 4],
  ['region2', 'df1520_0', 1, 0, 0, 46, 39, 0, 228, 40, 68, 68, 18, 25, 4], ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 143, 28, 18, 50, 4],
  ['region2', 'df1520_0', 1, 0, 0, 46, 39, 0, 214, 121, 68, 68, 18, 50, 4], ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 79, 110, 18, 50, 4],
  ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 67, 140, 18, 50, 4], ['region2', 'df1520_0', 1, 0, 0, 46, 39, 0, 258, 168, 68, 68, 18, 30, 4],
  ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 71, 179, 18, 50, 4], ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 301, 190, 18, 50, 4],
  ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 75, 183, 18, 50, 4], ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 87, 199, 18, 50, 4],
  ['region2', 'df1520_0', 1, 0, 0, 46, 39, 0, 238, 36, 68, 68, 18, 50, 4], ['region', 'df1520_0', 3, 0, 0, 17, 320, 0, 61, 104, 18, 50, 3],
  ['region', 'df1520_0', 0, 0, 0, 50, 240, 2, 46, 120, 18, 100, 3], ['region', 'df1520_0', 0, 0, 0, 50, 240, 2, 43, 120, 18, 255, 3],
  ['region', 'df1520_0', 0, 0, 0, 50, 240, 0, 312, 120, 18, 100, 3], ['region', 'df1520_0', 0, 0, 0, 50, 240, 0, 317, 120, 18, 255, 3],
];
const T7_POS1 = [['region', 'df1498_0', 5, 0, 0, 261, 176, 0, 346, -8, 18, 255, 4], ['region', 'df1498_0', 0, 0, 0, 40, 27, 0, 342, -9, 18, 255, 0]];
const T22_A2 = [
  ['region', 'df1513_0', 0, 0, 0, 256, 194, 0, 174, 130, 18, 255, 0], ['region', 'df1513_0', 3, 0, 0, 113, 26, 0, 180, 106, 18, 255, 0],
  ['region', 'df1513_0', 2, 0, 0, 177, 213, 0, 134, 120, 18, 255, 0], ['region', 'df1513_0', 4, 0, 0, 162, 216, 2, 237, 144, 18, 150, 0],
  ['rot2', 'df1513_0', 4, 0, 0, 162, 216, 1, 197, 25, 148, 160, 18, 150, 0], ['region', 'df1513_0', 4, 0, 0, 162, 216, 2, 58, 97, 18, 60, 0],
  ['region', 'df1513_0', 4, 0, 0, 162, 216, 0, 84, 146, 18, 70, 0], ['rot', 'df1513_0', 4, 0, 0, 162, 216, 3, 249, 168, 18, 100, 0],
];
const T27_A4 = [
  ['region', 'df1518_0', 1, 0, 0, 240, 240, 0, 180, 120, 18, 255, 0], ['region', 'df1518_0', 2, 0, 0, 21, 28, 0, 249, 164, 18, 60, 4],
  ['region', 'df1518_0', 3, 0, 0, 21, 28, 0, 111, 164, 18, 60, 4], ['region', 'df1518_0', 4, 0, 0, 21, 28, 0, 180, 119, 18, 60, 4],
];
const SYS456 = [ // 21(31,0,0,8, 30,0,1,8): slot 0 then slot 1, both at (342, 120)
  ['region', 'df1522_0', 0, 0, 0, 176, 220, 0, 274, 120, 18, 50, 0], ['region', 'df1522_0', 5, 0, 0, 50, 240, 2, 172, 120, 18, 100, 3],
  ['region', 'df1522_0', 5, 0, 0, 50, 240, 2, 169, 120, 18, 255, 3], ['region', 'df1522_0', 5, 0, 0, 50, 240, 1, 374, 120, 18, 100, 3],
  ['region', 'df1522_0', 5, 0, 0, 50, 240, 0, 379, 120, 18, 255, 3],
  ['region', 'df1521_0', 1, 0, 0, 46, 39, 0, 142, 31, 18, 50, 4], ['region', 'df1521_0', 1, 0, 0, 46, 39, 0, 299, 30, 18, 20, 4],
  ['region', 'df1521_0', 1, 0, 0, 46, 39, 0, 241, 12, 18, 50, 4], ['region2', 'df1521_0', 1, 0, 0, 46, 39, 0, 267, 40, 68, 68, 18, 25, 4],
  ['region', 'df1521_0', 1, 0, 0, 46, 39, 0, 185, 36, 18, 50, 4], ['region2', 'df1521_0', 1, 0, 0, 46, 39, 0, 238, 129, 68, 68, 18, 50, 4],
  ['region', 'df1521_0', 1, 0, 0, 46, 39, 0, 182, 118, 18, 50, 4], ['region', 'df1521_0', 1, 0, 0, 46, 39, 0, 170, 145, 18, 50, 4],
  ['region2', 'df1521_0', 1, 0, 0, 46, 39, 0, 283, 173, 68, 68, 18, 30, 4], ['region', 'df1521_0', 1, 0, 0, 46, 39, 0, 190, 189, 18, 50, 4],
  ['region', 'df1521_0', 1, 0, 0, 46, 39, 0, 328, 204, 18, 50, 4], ['region', 'df1521_0', 1, 0, 0, 46, 39, 0, 191, 204, 18, 50, 4],
  ['region', 'df1521_0', 1, 0, 0, 46, 39, 0, 200, 214, 18, 50, 4], ['region', 'df1521_0', 0, 0, 0, 50, 240, 2, 147, 120, 18, 100, 3],
  ['region', 'df1521_0', 0, 0, 0, 50, 240, 2, 144, 120, 18, 255, 3], ['region', 'df1521_0', 0, 0, 0, 50, 240, 0, 349, 120, 18, 100, 3],
  ['region', 'df1521_0', 0, 0, 0, 50, 240, 0, 354, 120, 18, 255, 3], ['rot', 'df1521_0', 0, 0, 0, 50, 240, 2, 248, -7, 18, 255, 3],
  ['rot', 'df1521_0', 0, 0, 0, 50, 240, 1, 258, 248, 18, 255, 3],
];
const LCD = { w: 400, h: 240 }; // [g+0x20] / [g+0x24]
const unit = (draws) => evtSprUnitOps({ draws, fx: FX, resOf, lcd: LCD });

test('[P4-C29] the nine position cases at the run\'s view; an out-of-range case keeps the previous slot\'s (unicorn B, B2, B3)', () => {
  const view = { x: 18, y: 0, w: 324, h: 240 };
  const NATIVE = [[18, 0], [342, 0], [18, 240], [342, 240], [180, 120], [180, 0], [180, 240], [18, 120], [342, 120]];
  for (let p = 0; p < 9; p += 1) assert.deepEqual(evtSprPos4(p, view), { x: NATIVE[p][0], y: NATIVE[p][1] }, `t3 ${p}`);
  assert.deepEqual(evtSprPos4(9, view), { x: 0, y: 0 }, 't3 9 on slot 0: sp+0x20 / sp+0x1c as initialised @0x83804');
  assert.deepEqual(evtSprPos4(9, view, { x: 180, y: 120 }), { x: 180, y: 120 }, 't3 9 on slot 1 after a t3-4 slot 0');
  assert.deepEqual(evtSprPos4(-1, view, { x: 7, y: 8 }), { x: 7, y: 8 }, 'negative: `addls` is unsigned');
  const u = unit([{ slot: 0, sprite: 7, action: 0, frame: 0, pos: 9 }, { slot: 1, sprite: 6, action: 0, frame: 0, pos: 4 }]);
  assert.deepEqual(u.draws.map((d) => [d.x, d.y]), [[0, 0], [180, 120]]);
});

test('[P4-C29] the leaf calls equal the original\'s, then GameFrame::PreRender\'s and DrawTape\'s fills (scene 6 F13 f0 / f5, five more)', () => {
  assert.deepEqual(rows(unit([{ slot: 0, sprite: 29, action: 0, frame: 0, pos: 4 }]).ops), [...A_F0, ...COVERS], 'A f0: the native order after DrawCloseUp');
  assert.deepEqual(rows(unit([{ slot: 0, sprite: 29, action: 0, frame: 5, pos: 4 }]).ops), [...A_F5, ...COVERS]);
  assert.deepEqual(rows(unit([{ slot: 0, sprite: 7, action: 0, frame: 0, pos: 1 }]).ops), [...T7_POS1, ...COVERS]);
  const t22 = unit([{ slot: 0, sprite: 22, action: 2, frame: 0, pos: 4 }]);
  assert.deepEqual(rows(t22.ops), [...T22_A2, ...COVERS]);
  assert.deepEqual(t22.unpainted, [], 'every leaf paints (the scaled-rotate leaf since A-01)');
  assert.deepEqual(rows(unit([{ slot: 0, sprite: 27, action: 4, frame: 0, pos: 4 }]).ops), [...T27_A4, ...COVERS], 'relImages [1]: the image id itself');
  const sys = unit([{ slot: 0, sprite: 31, action: 0, frame: 0, pos: 8 }, { slot: 1, sprite: 30, action: 0, frame: 0, pos: 8 }]);
  assert.deepEqual(rows(sys.ops), [...SYS456, ...COVERS]);
  assert.deepEqual(sys.draws.map((d) => [d.def, d.x, d.y]), [['df1558_0', 342, 120], ['df1557_0', 342, 120]]);
  const none = evtSprUnitOps({ draws: [{ slot: 0, sprite: 7, action: 0, frame: 0, pos: 4 }], fx: FX, resOf: () => null, lcd: LCD });
  assert.deepEqual([none.ops, none.missing], [[...COVERS.map(([op, x, y, w, h]) => ({ op, x, y, w, h, rgb: 0 }))], [7]]);
});

test('[P4-C29] the unit paints on a 565 surface: every leaf incl. the scaled-rotate one, the spill under the covers', () => {
  const imageOf = (rec, child) => prepareImage(DOCS.get(rec).children[child]);
  const surf = createSurface4(400, 240);
  const a = paintEvtSprUnit565(surf, unit([{ slot: 0, sprite: 21, action: 0, frame: 0, pos: 4 }]).ops, imageOf);
  assert.deepEqual([a.fills, a.skipped], [3, 0]);
  assert.ok(a.parts > 0);
  let spill = 0;
  for (let y = 0; y < 240; y += 1) for (let x = 0; x < 400; x += 1) if ((x < 18 || x >= 342) && surf.px[y * 400 + x] !== 0) spill += 1;
  assert.equal(spill, 0, 'sprite 21 spans x -303..636: nothing shows outside the playfield, as the original');
  const b = paintEvtSprUnit565(createSurface4(400, 240), unit([{ slot: 0, sprite: 22, action: 2, frame: 0, pos: 4 }]).ops, imageOf);
  assert.deepEqual([b.parts, b.fills, b.skipped], [8, 3, 0], 'all eight parts of sprite 22 / action 2 paint (A-01)');
});

test('[A-01] the shipped bank-453 scaled-rotate leaf (sys 453 F0 @121 op20(22,2,0,4)) reproduces the original framebuffer', () => {
  // tests/fixtures/rop4-parity-ui/evtspr-bank453.json: SDKGraphics::drawRegionRoatate @0x6368c run in Unicorn over df1513_0 child 4
  // (162x216, 4bpp) on a black 400x240 framebuffer with the leaf's shipped arguments; `changed` = every nonzero word as [x, y, rgb565]
  const fx = JSON.parse(fs.readFileSync(new URL('./fixtures/rop4-parity-ui/evtspr-bank453.json', import.meta.url), 'utf8'));
  assert.deepEqual([fx.container, fx.child, fx.args, fx.alpha, fx.mode], ['df1513_0', 4, [0, 0, 162, 216, 1, 197, 25, 148, 160, 0x12], 150, 0]);
  assert.equal(fx.changed.length, 2509, 'the original leaf changes 2,509 pixels (2,473 inside the playfield)');
  resOf(22); // loads df1513_0 into DOCS
  const img = prepareImage(DOCS.get('df1513_0').children[4]);
  const fb = new Fb565(400, 240, new Uint16Array(400 * 240));
  fb.alpha = fx.alpha;
  fb.blendMode = fx.mode;
  fb.drawRegionRotateScaled(img, ...fx.args);
  const got = [];
  for (let i = 0; i < fb.data.length; i += 1) if (fb.data[i] !== 0) got.push([i % 400, (i / 400) | 0, fb.data[i]]);
  assert.deepEqual(got, fx.changed);
});

test('[P4-C29] scene 6 F13: sprite 29 is drawn through the cut-in and the line that follows it (unicorn A)', () => {
  const a = frames('141d000104' + '400105' + '3f01ff52' + '12' + '490253', 9);
  assert.deepEqual(a.out, span(0, 8, (f) => `0:29:0:${f}:4`));
  assert.equal(a.s.wait, 'dialogue', 'f5..f8: op63 parks with the sprite still drawn');
});
