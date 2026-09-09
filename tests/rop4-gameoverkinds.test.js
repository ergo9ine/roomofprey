/** RoP4 gameover kinds: there is exactly one, shared by all 35 death endings.
 *
 * The ticket asked to enumerate every `LoadGameOver @0x80f6c` kind past the
 * two endings that resolve live (19 and 9), say what each presents, and say
 * which endings use which — the data the committed ending-screen module
 * (21/21) needs to be right for all forty rather than two.
 *
 * Answer, proven below (all native reads re-decoded for this port; no
 * images opened anywhere — hard rule):
 * - Kind `death-shared-roll`: op26 (width 0, case @0x8b1fc -> StopSkip then
 *   BL @0x8b208 -> LoadGameOver @0x80f6c, the SOLE caller binary-wide)
 *   always binds def 1535 + img 1499 (`mov r2,#0x5f0` + 0xf @0x80f84/90,
 *   `mov r3,#0x5d0` + 0xb @0x80f88/98), zeroes column [+0x143] (@0x80fa8)
 *   and, via the tail B to ChangeStateGameOver @0x809d8, zeroes frame
 *   [+0x184] with mode [+0x141] = 0. DrawGameOver @0x81864 (draw-table
 *   entry @0x8ac8) paints action [+0x143] of df1535_0, advancing the frame
 *   per call and rolling the column on SP_GetMaxFrame overflow; past
 *   column 3 it tails to FreeGameOver @0x809a0, which stores 0xFF to
 *   [+0x141] (the TickMovie-26 release @0x870c0 polls `!= 0xFF`) and
 *   zeroes the column. The four columns are sequential phases of ONE
 *   shared roll — cells 7/16/40/5 (maxFrames [6,15,39,4], 68 pumps) —
 *   not per-ending kinds: no EventMgr-struct site ever stores a nonzero
 *   start column, and op26 carries no operand.
 * - Kind `none`: gallery endings 35..39 (no op26 on the unlock path;
 *   presentation is ColEnd frame 8, not the overlay).
 * - Mapping: every op111 unlock with id 0..34 shares its chunk with an
 *   earlier op26 (32 immediately before it; endings 6/18/25 with
 *   interleaved run-ops in between: S23:F1, S58:F1, S88:F4); no op111
 *   chunk with id 35..39 carries op26. All interleaved ops route `run`.
 * - Reachability: this mechanism blocks nothing — op26/111 run, the roll
 *   drains identically for every death, and the three non-adjacent shapes
 *   drain opcode-wise (every op in those chunks is `run`).
 *
 * No VM diff: the committed endingscreen.js binding (def/img ids, column
 * register, 68-pump drain, release word) already matches this re-decode.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import { ROP4_FUNCTION_ROUTES } from '../src/game/rop4/vm-rop4.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const FIX = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-gameoverkinds', 'gameover-kinds.json'), 'utf8'));

function sweepCalls() {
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

test('rop4 gameoverkinds: op26 is the sole LoadGameOver caller, argless', () => {
  assert.equal(ROP4_FUNCTION_ROUTES[26].addr, 0x8b1fc);
  assert.equal(ROP4_FUNCTION_ROUTES[26].route, 'run');
  assert.equal(FUNCTION_WIDTHS_ROP4[26], 0);
  const { bl, br } = sweepCalls();
  assert.deepEqual((bl.get(0x80f6c) || []).map(hex), ['0x8b208']);
  assert.deepEqual(br.get(0x80f6c) || [], []);
  assert.deepEqual(FIX.blCallers['0x80f6c'], ['0x8b208']);
  const bin = fs.readFileSync(BIN);
  const w32 = (a) => bin.readUInt32LE(a);
  // op26 body @0x8b1fc: StopSkip @0x7e72c, LoadGameOver @0x80f6c, skip-flag yield.
  assert.equal(w32(0x8b1fc), 0xe1a00004, 'mov r0,r4');
  let off = w32(0x8b208) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  assert.equal((0x8b208 + 8 + off * 4) >>> 0, 0x80f6c);
  assert.equal(w32(0x8b20c), 0xe5d457c5, 'ldrb r5,[r4,#0x7c5] yield');
});

test('rop4 gameoverkinds: LoadGameOver always binds def 1535 + img 1499 at column 0', () => {
  const bin = fs.readFileSync(BIN);
  const w32 = (a) => bin.readUInt32LE(a);
  assert.equal(w32(0x80f84), 0xe3a02e5f, 'mov r2,#0x5f0');
  assert.equal(w32(0x80f90), 0xe282200f, 'add r2,#0xf -> def 0x5ff = 1535');
  assert.equal(w32(0x80f88), 0xe3a03e5d, 'mov r3,#0x5d0');
  assert.equal(w32(0x80f98), 0xe283300b, 'add r3,#0xb -> img 0x5db = 1499');
  assert.equal(w32(0x80fa8), 0xe5c41143, 'strb 0 -> [EventMgr+0x143]: column ALWAYS starts at 0');
  assert.equal(w32(0x80fb0), 0xeafffe88, 'tail B @0x80fb0 heads to ChangeStateGameOver');
  let off = w32(0x80fb0) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  assert.equal((0x80fb0 + 8 + off * 4) >>> 0, 0x809d8);
  // ChangeStateGameOver @0x809d8: frame 0, mode r1 (= 0 from LoadGameOver), r1==2 -> free.
  assert.equal(w32(0x809d8), 0xe3a02000, 'mov r2,#0');
  assert.equal(w32(0x809e0), 0xe5c02184, 'strb r2,[r0,#0x184]: frame 0');
  assert.equal(w32(0x809e4), 0xe5c01141, 'strb r1,[r0,#0x141]: mode 0 (LoadGameOver passes r1 = 0)');
  assert.equal(FIX.binding.defId, 1535);
  assert.equal(FIX.binding.imgId, 1499);
});

test('rop4 gameoverkinds: no site ever starts the roll past column 0', () => {
  // FreeGameOver zeroes the column; ChangeStateGameOver zeroes the frame;
  // the ONLY column-advance is DrawGameOver's +1 roll. The draw-table entry
  // @0x8ac8 (data word) is DrawGameOver's sole dispatch (0 BL callers).
  const { bl, br } = sweepCalls();
  assert.deepEqual(bl.get(0x81864) || [], []);
  assert.deepEqual((br.get(0x81864) || []).map(hex), ['0x8ab6c']);
  // FreeGameOver's three tails: ChangeStateGameOver's r1==2 arm (@0x809ec),
  // DrawGameOver's column>3 arm (@0x8196c), InitGameOver's boot tail (@0x819a4).
  assert.deepEqual((br.get(0x809a0) || []).map(hex).sort(), ['0x809ec', '0x8196c', '0x819a4'].sort());
  assert.deepEqual(FIX.bCallers['0x809a0'].slice().sort(), ['0x809ec', '0x8196c', '0x819a4'].sort());
  // InitGameOver @0x81978 runs once at boot (BL @0x873d4 in InitValue) and
  // frees immediately — setup, not a presentation kind. ChangeStateGameOver
  // @0x809d8 has exactly two entries: LoadGameOver's tail (r1 = 0, show)
  // and QuickSave::QuickQuit (r1 = 2, free on quit-to-title).
  assert.deepEqual((bl.get(0x81978) || []).map(hex), ['0x873d4']);
  assert.deepEqual((bl.get(0x809d8) || []).map(hex), ['0xc5a8c']);
  assert.deepEqual((br.get(0x809d8) || []).map(hex), ['0x80fb0']);
  const bin = fs.readFileSync(BIN);
  const w32 = (a) => bin.readUInt32LE(a);
  assert.equal(w32(0x809b8), 0xe5c10141, 'FreeGameOver: strb 0xFF -> [+0x141] (TickMovie-26 release)');
  assert.equal(w32(0x809c0), 0xe5c10143, 'FreeGameOver: strb 0 -> [+0x143] (column back to 0)');
  assert.equal(w32(0x81938), 0xc5c42143, 'strbgt: column roll +1 on maxFrame overflow (@0x81920-938)');
  // TickMovie-26 @0x870c0: hold while [+0x141] != 0xFF.
  assert.equal(w32(0x870c0), 0xe5d43141, 'ldrb r3,[r4,#0x141]');
  assert.equal(w32(0x870c4), 0xe35300ff, 'cmp r3,#0xff');
  // Boot state is released: InitValue @0x873a8 stores ip (mvn ip,#0 -> 0xFF).
  assert.equal(w32(0x87364), 0xe3e0c000, 'mvn ip,#0');
  assert.equal(w32(0x873a8), 0xe5c4c141, 'strb ip,[r4,#0x141] = 0xFF at boot');
});

test('rop4 gameoverkinds: the sprite is one def with 4 actions (7/16/40/5 cells)', () => {
  const parsed = JSON.parse(fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'spec-sprites', 'sprites-parsed.json'), 'utf8'));
  const g = parsed.sprites['1535'];
  assert.equal(g.family, 'evt/gameover');
  assert.equal(g.imgBase, 1499, 'n==1: image id is the base verbatim');
  assert.equal(g.actions.length, 4, 'four columns for +0x143 values 0..3');
  assert.deepEqual(g.actions.map((a) => a[1][0][1].length - 1), FIX.columns.maxFrames);
  assert.deepEqual(FIX.columns.cells, [7, 16, 40, 5]);
  assert.equal(FIX.columns.pumps, 7 + 16 + 40 + 5);
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json'), 'utf8'));
  const names = new Set(manifest.records.map((r) => r.name));
  assert.ok(names.has('df1535_0') && names.has('df1499_0'));
});

test('rop4 gameoverkinds: every death ending 0..34 shares the roll; gallery 35..39 has none', () => {
  const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8'));
  const banks = [
    ...raw.scenes.map((s) => ({ key: `scene:${s.id}`, r: s })),
    ...(raw.systemBanks || []).map((s) => ({ key: `bank:${s.assetId}`, r: s })),
  ];
  const byId = new Map();
  for (const b of banks) {
    for (const c of b.r.functions.chunks) {
      if (!c.hex) continue;
      const buf = Buffer.from(c.hex, 'hex');
      const seq = [];
      let i = 0;
      while (i < buf.length) {
        const o = buf[i++];
        const args = [...buf.subarray(i, i + FUNCTION_WIDTHS_ROP4[o])];
        i += FUNCTION_WIDTHS_ROP4[o];
        seq.push([o, args]);
      }
      seq.forEach(([o, args], ix) => {
        if (o === 111) {
          const list = byId.get(args[0]) || [];
          list.push({ key: `${b.key}:F${c.id}`, ops: seq.map(([op]) => op), idx26: seq.findIndex(([op]) => op === 26), idx111: ix });
          byId.set(args[0], list);
        }
      });
    }
  }
  for (let id = 0; id <= 34; id++) {
    const sites = byId.get(id) || [];
    assert.ok(sites.length >= 1, `death ending ${id} has an unlock site`);
    for (const s of sites) {
      assert.ok(s.idx26 !== -1 && s.idx26 < s.idx111, `${s.key}: op26 precedes op111 in the same chunk`);
    }
  }
  for (let id = 35; id <= 39; id++) {
    const sites = byId.get(id) || [];
    assert.ok(sites.length >= 1, `gallery ending ${id} has an unlock site`);
    for (const s of sites) assert.equal(s.idx26, -1, `${s.key}: no gameover on the gallery path`);
  }
  assert.deepEqual(FIX.kinds[0].ids, [...Array(35).keys()]);
  assert.deepEqual(FIX.kinds[1].ids, [35, 36, 37, 38, 39]);
});

test('rop4 gameoverkinds: the three non-adjacent death shapes drain opcode-wise', () => {
  // Endings 6 (S23:F1), 18 (S58:F1), 25 (S88:F4) run ops between op26 and
  // op111 under the hold. Every op in those chunks routes `run`, so the
  // shared roll still drains and the unlock still fires after resolve.
  const shapes = {
    'scene:23:F1': [26, 115, 72, 72, 120, 120, 111, 16, 80],
    'scene:58:F1': [108, 109, 26, 115, 111, 72, 72, 39],
    'scene:88:F4': [16, 26, 115, 72, 72, 111, 16, 80],
  };
  const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8'));
  for (const [key, want] of Object.entries(shapes)) {
    const [kind, sid, fid] = key.split(':');
    const id = Number(sid);
    const r = kind === 'scene' ? raw.scenes.find((s) => s.id === id) : raw.systemBanks.find((s) => s.assetId === id);
    const c = r.functions.chunks.find((c) => `F${c.id}` === fid);
    const buf = Buffer.from(c.hex, 'hex');
    const ops = [];
    let i = 0;
    while (i < buf.length) {
      const o = buf[i++];
      i += FUNCTION_WIDTHS_ROP4[o];
      ops.push(o);
    }
    assert.deepEqual(ops, want, `${key} shape`);
    for (const o of ops) assert.equal(ROP4_FUNCTION_ROUTES[o].route, 'run', `${key} op${o} runs`);
  }
});
