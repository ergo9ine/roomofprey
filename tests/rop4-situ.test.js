/** RoP4 situ bank: the script-side writer set is complete, and it is op119 alone.
 *
 * Context: cond 11 (`situSwitchEq` case @0x8bdb0) reads gd+0x36e, and op119
 * was proven to be the writer (SetSwitchSitu @0x93620) after its "costume,
 * no reader" label turned out wrong (APPLY-PLAN C1; sibling has landed
 * op119-as-situ: `situBytes4`/`situBBytes4` in state4.js, case 119 + cond 11
 * in vm-rop4.js — read here, never edited). A bank with a reader and an
 * incomplete writer set is exactly the shape that produced that earlier
 * mistake, so this file sweeps rather than glances: every BL *and* B
 * (tail-call) in libroomofprey4.arm32 is enumerated live and every caller
 * of the situ getters/setters is asserted, plus every generic-bit-accessor
 * site is base-classified and the corpus op119/cond-11 censuses are walked.
 *
 * Verdicts (all green, read-only, no src/ writes):
 * - gd+0x36e (situ-A) script-side writers = { op119 case @0x8b12c } ONLY:
 *   SetSwitchSitu @0x93620 has exactly one caller (BL @0x8b154, inside the
 *   op119 case body; ROP4_FUNCTION_ROUTES[119].addr === 0x8b12c).
 * - gd+0x376 (situ-B) script-side writers = { op119 } ONLY, via the
 *   unconditional tail B @0x93688 inside SetSwitchSitu -> SetEachSituSwitch
 *   @0x93578 (guard sel <= 0xb3 @0x93580). SetEachSituSwitch has no other
 *   caller (0 BL, 1 B).
 * - The bulk clear SetSelectSituAllOff @0x93694 (wipes both banks) has zero
 *   BL and zero B callers: dead in-guest, not a script writer.
 * - All other SetBitSwitch sites (5 BL + 10 B) compute other banks
 *   (0x5d/0x38d/0xc59/0x10c0/0x1131/0x14b6/0x1598/0x1845..47/0x1802):
 *   none touches 0x36e/0x376. Direct-imm #0x36e/#0x376 stores: none in
 *   code (0x376: zero binary-wide; 0x36e: one non-code data word @0x11379c).
 * - CORRECTION to the ticket premise: cond 11 reads gd+0x36e ONLY
 *   (GetSwitchSitu @0x90a88 = add #0x36c + 2 -> GetBitSwitch; sole BL
 *   caller @0x8bdc8 = the cond-11 case). It does NOT read gd+0x376:
 *   GetEachSituSwitch @0x90aa8 is called only from CheckSituSwOn @0x93604,
 *   which runs on the scene-load path (B @0xa7c0c in Scene::ObjectAutoSet),
 *   never from a cond arm. Situ-B is write-only from the script side.
 * - Corpus: 166 op119 sites, ids {0..12,30,32..42,46,47} (max 47, every
 *   site passes the <= 59 guard; flag 1 = 45 sites, 0 = 121). 11 cond-11
 *   sites, ids {0,4,5,9,10,11,12,31,41}. 8 of 9 cond ids share a cell with
 *   an op119 write; id 31 has NO script writer anywhere, so
 *   scene:34:C4's c11[31] arm is permanently false — and it gates F49 =
 *   op17 (inert `mov r5,#1`, route run). Blocks nothing.
 * - Live round trip: op119 set -> cond 11 true; op119 clear -> false;
 *   id > 59 writes nothing (`wrote:false`); situ-B second arm rides the
 *   same op (`selWrote:true`, default sel 0).
 *
 * No VM diff: the committed case-119/cond-11 code matches the re-decode
 * (guard, LSB-first banks, yield). No images opened (hard rule).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import { ROP4_FUNCTION_ROUTES, RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';
import { parseRoP4ConditionChunk } from '../src/game/rop4/cond.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const FIX = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-situ', 'situ-sweep.json'), 'utf8'));

/** Whole-binary BL + B enumeration (same bar as rop4-readers.test.js). */
function sweep() {
  const buf = fs.readFileSync(BIN);
  const bl = new Map();
  const br = new Map();
  const push = (m, k, v) => {
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(v);
  };
  for (let a = 0; a + 4 <= buf.length; a += 4) {
    const w = buf.readUInt32LE(a);
    if ((w >>> 28) === 0xf) continue;
    const top = (w >>> 24) & 0xff;
    if (top === 0xeb || top === 0xfa) {
      let off = w & 0xffffff;
      if (off & 0x800000) off -= 0x1000000;
      let t = (a + 8 + off * 4) >>> 0;
      if (top === 0xfa) t &= 0xfffffffe;
      push(bl, t, a);
    } else if (((w >>> 25) & 7) === 5 && ((w >>> 24) & 1) === 0) {
      let off = w & 0xffffff;
      if (off & 0x800000) off -= 0x1000000;
      push(br, (a + 8 + off * 4) >>> 0, a);
    }
  }
  return { bl, br, bytes: buf.length };
}

const hex = (n) => `0x${n.toString(16)}`;

test('rop4 situ: live resweep matches the fixture binary size', () => {
  const { bytes } = sweep();
  assert.equal(bytes, FIX.binaryBytes);
});

for (const [target, wantBl, wantB] of [
  ['0x93620', ['0x8b154'], []],
  ['0x93578', [], ['0x93688']],
  ['0x93694', [], []],
  ['0x90a88', ['0x8bdc8'], []],
  ['0x90aa8', ['0x93604'], []],
  ['0x935d4', [], ['0xa7c0c']],
  ['0x93e1c', [], ['0x935c8', '0x93614']],
]) {
  test(`rop4 situ: callers of ${target} (BL ${JSON.stringify(wantBl)} / B ${JSON.stringify(wantB)})`, () => {
    const { bl, br } = sweep();
    const t = parseInt(target, 16);
    assert.deepEqual((bl.get(t) || []).map(hex), wantBl);
    assert.deepEqual((br.get(t) || []).map(hex), wantB);
    assert.deepEqual(FIX.blCallers[target] || [], wantBl);
    assert.deepEqual(FIX.bCallers[target] || [], wantB);
  });
}

test('rop4 situ: the sole SetSwitchSitu caller sits inside the op119 case body', () => {
  assert.equal(ROP4_FUNCTION_ROUTES[119].addr, 0x8b12c);
  assert.equal(ROP4_FUNCTION_ROUTES[119].route, 'run');
  const bin = fs.readFileSync(BIN);
  const w32 = (a) => bin.readUInt32LE(a);
  assert.equal(w32(0x8b12c), 0xe1a02005, 'case @0x8b12c head: mov r2,r5 (op119 porch)');
  assert.equal(w32(0x8b138), 0xebfff0d9, 'case reads 2 token bytes (GetFuncByteToken(2) @0x874a4)');
  // BL @0x8b154 -> @0x93620: recompute the target rather than trusting bytes.
  const w = w32(0x8b154);
  assert.equal((w >>> 24) & 0xff, 0xeb, 'BL at @0x8b154');
  let off = w & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  assert.equal((0x8b154 + 8 + off * 4) >>> 0, 0x93620);
  // Guard word @0x9362c: cmp #0x3b0000 (id <= 59).
  assert.equal(w32(0x9362c), 0xe353083b, 'SetSwitchSitu guard: (u8(id)<<16) <= 0x3b0000');
  // Tail B @0x93688 -> SetEachSituSwitch @0x93578.
  assert.equal(w32(0x93688), 0xeaffffba, 'unconditional tail call into the situ-B writer');
});

test('rop4 situ: generic bit-accessor fan-out touches no situ bank except via the two wrappers', () => {
  const { bl, br } = sweep();
  const at = (t) => [...(bl.get(t) || []), ...(br.get(t) || [])].map(hex).sort();
  assert.deepEqual((bl.get(0x8ff2c) || []).map(hex).sort(),
    ['0x9134c', '0x92a90', '0x92e24', '0x935a8', '0x93658'].sort(),
    'SetBitSwitch BL sites: costume-loop/mission/minimap/situ-B/situ-A only');
  const bSites = (br.get(0x8ff2c) || []).map(hex).sort();
  assert.equal(bSites.length, 10, 'SetBitSwitch B tails: event/colani/ncolani/par/zone/door/doorexist/buy x3');
  for (const s of ['0x90454', '0x90b30', '0x90c24', '0x90d00', '0x90d84', '0x90dfc', '0x90e6c', '0x913d0', '0x913ec', '0x91400']) {
    assert.ok(bSites.includes(s), `expected B tail ${s}`);
  }
  assert.deepEqual(at(0x8fefc).filter((s) => s === '0x90a98' || s === '0x90ab4').sort(), ['0x90a98', '0x90ab4'],
    'GetBitSwitch situ readers: situ-A wrapper + situ-B wrapper only');
});

test('rop4 situ: corpus op119 census is 166 sites, every id passes the guard', () => {
  const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8'));
  const banks = [
    ...raw.scenes.map((s) => ({ r: s })),
    ...(raw.systemBanks || []).map((s) => ({ r: s })),
  ];
  let n = 0;
  const ids = new Map();
  const flags = new Map();
  for (const b of banks) {
    for (const c of b.r.functions.chunks) {
      if (!c.hex) continue;
      const buf = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < buf.length) {
        const o = buf[i++];
        const args = [...buf.subarray(i, i + FUNCTION_WIDTHS_ROP4[o])];
        i += FUNCTION_WIDTHS_ROP4[o];
        if (o === 119) {
          n += 1;
          ids.set(args[0], (ids.get(args[0]) || 0) + 1);
          flags.set(args[1], (flags.get(args[1]) || 0) + 1);
        }
      }
    }
  }
  assert.equal(n, FIX.op119.counterSites);
  assert.deepEqual([...ids.keys()].sort((a, b) => a - b), FIX.op119.ids);
  assert.ok(Math.max(...ids.keys()) <= 59, 'every corpus id passes the <= 59 guard');
  assert.equal(flags.get(1), FIX.op119.flag1);
  assert.equal(flags.get(0), FIX.op119.flag0);
});

test('rop4 situ: corpus cond-11 census is 11 sites; only id 31 lacks a writer', () => {
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));
  const H = (h) => Uint8Array.from(Buffer.from(h, 'hex'));
  const found = [];
  const walk = (node) => {
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (!node || typeof node !== 'object') return;
    if (node.kind === 'cond' && node.code === 11) found.push(node.operands[0]);
    if (node.kind === 'branch') (node.branches || []).forEach(walk);
  };
  for (const [kind, map] of [['scene', scenario.byScene], ['bank', scenario.bySystem]]) {
    for (const u of map.values()) {
      for (const c of u.conditions.chunks) {
        let nodes;
        try { nodes = parseRoP4ConditionChunk(H(c.hex), u.functions.chunks.length, {}); } catch { continue; }
        walk(nodes);
      }
    }
  }
  assert.equal(found.length, FIX.cond11.sites);
  assert.deepEqual([...new Set(found)].sort((a, b) => a - b), FIX.cond11.ids);
  const writerIds = new Set(FIX.op119.ids);
  assert.deepEqual([...new Set(found)].filter((id) => !writerIds.has(id)).sort((a, b) => a - b), FIX.cond11.unwritable);
});

test('rop4 situ: unwritable id 31 gates only the inert op17 chunk', () => {
  assert.equal(ROP4_FUNCTION_ROUTES[17].route, 'run');
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));
  const H = (h) => Uint8Array.from(Buffer.from(h, 'hex'));
  const u = scenario.byScene.get(34);
  const nodes = parseRoP4ConditionChunk(H(u.conditions.chunks.find((c) => c.id === 4).hex), u.functions.chunks.length, {});
  const arm = nodes[0].branches[0].map((n) => (n.kind === 'cond' ? `c${n.code}[${Array.from(n.operands)}]` : `F${n.id}`));
  assert.deepEqual(arm, ['c11[31]', 'F49']);
  const f49 = u.functions.chunks.find((c) => c.id === 49);
  const buf = Buffer.from(f49.hex, 'hex');
  assert.deepEqual([...buf], [17]);
});

function synthSession(funcHex) {
  return new RoP4GameSession({
    maps: [{
      id: 702,
      imageId: 0,
      doors: [],
      functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
      conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
      strings: { count: 0, entries: [] },
    }],
    sprites: [],
    imageDimensions: new Map([[0, { w: 400, h: 240 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

test('rop4 situ: live op119 set -> cond 11 true; clear -> false; guard rejects', () => {
  const cond = (session, id) => session.evaluateCondition({ code: 11, operands: Uint8Array.from([id]), offset: 0 }, 0);
  const before = synthSession('00');
  assert.equal(cond(before, 5), false);
  const set = synthSession('770501');
  const snap = set.loadMap(702);
  assert.equal(snap.wait, 'yield', 'mov r5,#0 yield; TickMovie-119 DEFAULT @0x86d30');
  const fx = set.effects.find((e) => e.type === 'situSwitch');
  assert.equal(fx.charId, 5);
  assert.equal(fx.set, true);
  assert.equal(fx.wrote, true);
  assert.equal(fx.selWrote, true, 'same op rides the situ-B second arm (default sel 0)');
  assert.equal(cond(set, 5), true, 'cond 11 reads the latch back');
  assert.equal(cond(set, 6), false, 'neighbour bit untouched');
  assert.equal(set.tick().wait, null, 'released next frame');
  const clear = synthSession('770500');
  clear.loadMap(702);
  // Fresh session starts clear; drive set-then-clear through one banked session instead:
  // (loadMap runs the first op and parks yield; tick releases AND runs the second.)
  const both = synthSession('770501770500');
  both.loadMap(702);
  assert.equal(cond(both, 5), true, 'first op latched the bit');
  both.tick();
  assert.equal(cond(both, 5), false, 'clear after set returns the bit');
  const over = synthSession('773c01');
  over.loadMap(702);
  const rej = over.effects.find((e) => e.type === 'situSwitch');
  assert.equal(rej.wrote, false, 'id 60 > 59 guard: no write');
  assert.equal(cond(over, 60), false);
});
