/** RoP2 (pack 2) native-parity pins — SCRIPTED CAMERA and CURSOR moves, and
 *  the rest of the Map_procCamera state machine they share.
 *
 *  Native: .analysis/rop2/native/assets/guest/libroomofprey2.arm32 (text VA ==
 *  file offset). Golden vectors: tests/fixtures/rop2-parity-camera-moves/
 *  native-vectors.json, produced by tools/rop-audit/rop2-camera-moves-cpu.py —
 *  unicorn running the guest's OWN EventMgr_onFunctions case bodies, one
 *  EventMgr_tickMovie per event frame (movieSkip under the skip byte) and
 *  GameFrame_Render's Map_procCamera on room-idle frames, over every corpus
 *  function chunk that carries ops 1-9 / 49-55 / 58 / 60-62 (1,028 unique
 *  (map size, op list) sequences) plus 400 seeded stress sequences, each in
 *  three skip modes. The VM replays every one through RoP2GameSession.execute
 *  + tick and must reproduce the per-frame camera/cursor block tuple exactly.
 *
 *  What this file pins as FIXED (each against the instruction words):
 *   1. ops 1/2/3/4/6 now MOVE: EventMgr_setMovePos @0x3b23c → Map_setEvtDirect
 *      Camera (state 2), Map_setEvtSmoothCamera (state 1, [+0x30] px/frame from
 *      the 2/5/10/20 table), Map_setZoomIn (state 11 spotlight squeeze),
 *      Map_setZoomOut (state 12), Map_setFlashLightZoom (state 17) — the
 *      camera arm holds the script for the real frame count, not one frame;
 *   2. ops 7/8/9 move the cursor block: Cursor_moveDirectX/Y (op7), the
 *      Cursor_setNextMove walk parked on Cursor_isCursorMoving (op8: step =
 *      max(|dx|,|dy|)/speed px, done the frame after landing), Cursor_move
 *      Center(0) (op9); the camera follows through Cursor_moveX/Y's dead band;
 *   3. op5 Map_setFlashLight + [+0x2f] is painted: DM_MaskShape around the
 *      cursor BEFORE Cursor_drawCursor (@0x5f6d4 → @0x603ac), and the zoom
 *      spotlight (@0x5fcf8 / @0x5fcb0 / the [+0x2e] latch @0x5f948);
 *   4. the host world cursor and camera ARE the VM blocks (touch converts
 *      through the camera a script moved);
 *   6. the drawMap-side flashes: op63's udada fills (@0x5f9b0) and op58's
 *      pinlight (state 20 @0x5fadc — i/IMG_PL halves, bars, the 0xa37c66
 *      multiply, the white fade), both pinned to the emulated arm;
 *   5. procCamera exactness beyond the moves: only the state-16 terminal
 *      applies the [+0x50] reveal (@0x60978), circle-in ends on a frame that
 *      STARTS at count <= progress (@0x609bc), the tone terminal applies one
 *      more step (@0x60834 → @0x60854), the circle/pinlight/tone counters do
 *      not wrap at 0, and the skip arms are the guest's own.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { createRoP2CameraFx } from '../src/game/rop2/state2.js';
import {
  createCursorBlock, procCameraMove, cursorProcCursor, mapSetEvtSmoothCamera, cursorSetNextMove,
} from '../src/game/rop2/camera2.js';
import { rop2MapViewRect } from '../src/game/rop2/cursor2.js';
import { decodeRoP2Function } from '../src/game/rop2/scenario.js';
import { planCameraFxOverlays, planPinLight } from '../src/render/rop2/effects.js';
import { createRoP2Boot } from '../src/game/rop2/boot.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const ELF = fs.readFileSync(BIN);
/** Pack-2 guest symbol addresses, read from the ELF section headers
 *  (SHT_SYMTAB/SHT_DYNSYM entries resolved through the linked SHT_STRTAB —
 *  the same tables tools/rop-audit/native_elf.py reads) so the test needs
 *  only the shipped binary. The gitignored guest-symbols2.json is NOT the
 *  source of truth: its shape drifted (2026-09-12: a top-level array of
 *  { name, value, size } instead of { symbols: { NAME: { addr } } }), and a
 *  clean checkout has no copy at all. A present JSON file in either shape
 *  still fills names the ELF tables lack; on conflict the ELF wins so the
 *  B()/BL() math stays consistent with the words read from the same binary. */
function pack2SymbolsFromElf(elf) {
  const syms = {};
  if (elf.length < 0x34 || elf[0] !== 0x7f || elf[1] !== 0x45 || elf[2] !== 0x4c || elf[3] !== 0x46) return syms;
  const shoff = elf.readUInt32LE(0x20);
  const shentsize = elf.readUInt16LE(0x2e);
  const shnum = elf.readUInt16LE(0x30);
  const secs = [];
  for (let i = 0; i < shnum; i += 1) {
    const o = shoff + i * shentsize;
    secs.push({
      type: elf.readUInt32LE(o + 4),
      off: elf.readUInt32LE(o + 0x10),
      size: elf.readUInt32LE(o + 0x14),
      link: elf.readUInt32LE(o + 0x18),
    });
  }
  for (const s of secs) {
    if (s.type !== 2 && s.type !== 11) continue; // SHT_SYMTAB / SHT_DYNSYM
    const st = secs[s.link];
    if (!st || st.type !== 3) continue; // linked SHT_STRTAB
    for (let o = s.off; o + 16 <= s.off + s.size; o += 16) {
      const nm = elf.readUInt32LE(o);
      if (!nm) continue;
      const start = st.off + nm;
      const end = elf.indexOf(0, start);
      if (end < 0 || end >= st.off + st.size) continue;
      const name = elf.toString('utf8', start, end);
      if (!(name in syms)) syms[name] = { addr: elf.readUInt32LE(o + 4) };
    }
  }
  return syms;
}

function pack2SymbolsFromJsonFile() {
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'guest-symbols2.json'), 'utf8'));
  } catch {
    return {};
  }
  const raw = parsed?.symbols ?? parsed;
  if (Array.isArray(raw)) {
    return Object.fromEntries(raw
      .filter((e) => e && typeof e.name === 'string')
      .map((e) => [e.name, { addr: e.value ?? e.addr }]));
  }
  if (raw && typeof raw === 'object') return raw;
  return {};
}

const SYMS = { ...pack2SymbolsFromJsonFile(), ...pack2SymbolsFromElf(ELF) };
const FIXTURE = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop2-parity-camera-moves', 'native-vectors.json'), 'utf8'));
const ASSETS = path.join(ROOT, 'public', 'assets2');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const bootSrc = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop2', 'boot.js'), 'utf8');

const word = (va) => ELF.readUInt32LE(va);
const P2STR = (va) => ELF.toString('latin1', va, ELF.indexOf(0, va));
const at = (name) => SYMS[name].addr;
const B = (from, to) => (0xea000000 | (((to - from - 8) >> 2) & 0xffffff)) >>> 0;
const BL = (from, to) => (0xeb000000 | (((to - from - 8) >> 2) & 0xffffff)) >>> 0;
const s8 = (v) => ((v & 0xff) << 24) >> 24;

/* ------------------------------------------------------------ native words */

test('native words: the fixture is the shipped guest', () => {
  assert.equal(crypto.createHash('sha256').update(ELF).digest('hex'), FIXTURE.source.sha256);
});

test('native words: onFunctions ops 0-9 and EventMgr_setMovePos route into the camera / cursor setters', () => {
  const table = 0x3e9f0; // `addls pc,pc,r0,lsl #2` @0x3e9e8
  const body = [0x3eec8, 0x3eebc, 0x3eebc, 0x3eebc, 0x3ee9c, 0x3ee8c, 0x3ee38, 0x3eebc, 0x3eebc, 0x3ee28];
  body.forEach((to, op) => assert.equal(word(table + 4 * op), B(table + 4 * op, to), `op${op} → @0x${to.toString(16)}`));
  assert.equal(word(0x3eec0), BL(0x3eec0, at('EventMgr_setMovePos')), 'ops 1/2/3/7/8 → EventMgr_setMovePos');
  assert.equal(word(0x3b328), B(0x3b328, at('Map_setEvtDirectCamera')), 'op1');
  assert.equal(word(0x3b348), B(0x3b348, at('Map_setEvtSmoothCamera')), 'op2');
  assert.equal(word(0x3b368), B(0x3b368, at('Map_setZoomIn')), 'op3');
  assert.equal(word(0x3b374), BL(0x3b374, at('Cursor_moveDirectX')), 'op7 X');
  assert.equal(word(0x3b384), B(0x3b384, at('Cursor_moveDirectY')), 'op7 Y');
  assert.equal(word(0x3b310), B(0x3b310, at('Cursor_setNextMove')), 'op8');
  assert.equal(word(0x3eeb4), BL(0x3eeb4, at('Map_setZoomOut')), 'op4');
  assert.equal(word(0x3ee84), BL(0x3ee84, at('Map_setFlashLightZoom')), 'op6');
  assert.equal(word(0x3b15c), B(0x3b15c, at('Map_setFlashLight')), 'op5 = setParam1 case 5');
  assert.equal(word(0x3ee2c), BL(0x3ee2c, at('Cursor_moveCenter')), 'op9');
  assert.equal(word(0x3ee28), 0xe3a00000, 'op9: mov r0,#0 (no inside test)');
});

test('native words: the tickMovie / movieSkip arms and the procCamera move switch', () => {
  const movie = 0x3dd2c;
  for (const op of [7, 8]) assert.equal(word(movie + 4 * op), B(movie + 4 * op, 0x3df84), `tickMovie case ${op} → the cursor arm`);
  assert.equal(word(0x3df84), BL(0x3df84, at('Cursor_isCursorMoving')));
  assert.equal(word(0x3df90), BL(0x3df90, at('Cursor_procCursor')));
  assert.equal(word(0x3df94), 0xe3a00001, 'mov r0,#1 — busy through the completing step');
  assert.equal(word(0x3b5e0), BL(0x3b5e0, at('Map_isEffOn')), 'movieSkip 7/8 test Map_isEffOn (raised by setNextMove)');
  assert.equal(word(0x3b5ec), BL(0x3b5ec, at('Cursor_procCursor')));
  assert.equal(word(0x31c0c), BL(0x31c0c, at('Map_setEffOn')), 'Cursor_setNextMove: Map_setEffOn(1)');
  // procCamera switch (`addls pc,pc,r2,lsl #2` @0x606c8, r2 = state-1)
  const sw = 0x606d0;
  const arms = { 1: 0x60be4, 2: 0x60b98, 9: 0x60c4c, 10: 0x60a20, 11: 0x60a20, 12: 0x609d0, 13: 0x60744, 14: 0x60994, 15: 0x60ab8, 16: 0x60924, 17: 0x60898, 20: 0x60748 };
  for (const [state, to] of Object.entries(arms)) {
    const va = sw + 4 * (Number(state) - 1);
    assert.equal(word(va), B(va, to), `state ${state} → @0x${to.toString(16)}`);
  }
  // Map_setEvtSmoothCamera speed table → [+0x30]; Map_setRadius → [+0x34]
  assert.deepEqual([word(0x5e384), word(0x5e398), word(0x5e3ac), word(0x5e310)], [0xe3a02014, 0xe3a0200a, 0xe3a02005, 0xe3a02002], '20/10/5/2 px');
  assert.deepEqual([word(0x5c808), word(0x5c7f0), word(0x5c7d8), word(0x5c7c0)], [0xe3a02032, 0xe3a02019, 0xe3a02014, 0xe3a0200a], 'radius 50/25/20/10');
  assert.equal(word(0x605ec), 0xe5d34030, 'MoveGapXY ldrb r4,[r3,#0x30]');
  assert.equal(word(0x605f4), 0x13a04005, 'movne r4,#5 (a byte with bit 7 → 5)');
  assert.equal(word(0x31bfc), 0xe1560000, 'setNextMove cmp r6,r0');
  assert.equal(word(0x31c00), 0xb1a06000, 'movlt r6,r0 — the step is the LARGER per-axis quotient');
  assert.equal(word(0x31c04), 0xe5c36022, 'strb r6,[r3,#0x22]');
  assert.equal(word(0x3198c), 0xe3120001, 'procCursor completion needs a frame that STARTS on target (tst r2,#1)');
  assert.equal(word(0x60bd4), BL(0x60bd4, at('Cursor_moveCenter')), 'state 1/2 terminal re-centres the cursor');
  assert.equal(word(0x60d10), 0xe5c3002e, 'zoom-in terminal latches [+0x2e]');
  // fresh blocks per map load
  assert.equal(word(0x60fa4), 0xe3a00064, 'Map_loadMap MC_knlCalloc(0x64) — the camera block');
  assert.equal(word(0x322bc), 0xe3a00024, 'Cursor_loadRes MC_knlCalloc(0x24) — the cursor block');
});

test('native words: Map_drawMap paints the flashlight before the cursor and the zoom spotlights', () => {
  assert.equal(word(0x5f6d4), 0xe5d3302f, 'ldrb r3,[r3,#0x2f] (flashlight)');
  assert.equal(word(0x5f6dc), 0x1a000332, 'bne @0x603ac');
  assert.equal(word(0x603ac), BL(0x603ac, at('Cursor_getCursorX')));
  assert.equal(word(0x603e8), 0xe1d333f8, 'ldrsh r3,[r3,#0x38] (radius)');
  assert.equal(word(0x603f0), BL(0x603f0, at('DM_MaskShape')));
  assert.equal(word(0x603f4), B(0x603f4, 0x5f6e0), '→ Cursor_drawCursor (@0x5f6e4) after the mask');
  assert.equal(word(0x5fd00), 0xe5dc3028, 'states 9-11: ldrb [+0x28]');
  assert.equal(word(0x5fd04), 0xe3530001, 'cmp r3,#1 — phase 1 only');
  assert.equal(word(0x5fd28), 0xe0030391, 'mul r3,r1,r3 ([+0x27] * [+0x34])');
  assert.equal(word(0x5fd38), 0xe283303c, 'add r3,r3,#0x3c');
  assert.equal(word(0x5fcd8), 0xe0030397, 'state 12: mul r3,r7,r3');
  assert.equal(word(0x5fce8), 0xe283303c, 'add r3,r3,#0x3c');
  assert.equal(word(0x5f948), 0xe5dc302e, 'ldrb [+0x2e] after the switch');
  assert.equal(word(0x60398), 0xe3a0303c, 'the zoomed-in latch radius 60');
  // the reveal write is state 16's only
  assert.equal(word(0x60b94), B(0x60b94, 0x6098c), 'shared ramp terminal → effOff, NOT @0x60978');
  assert.equal(word(0x609c0), 0x9a00013c, 'circle-in `bls` terminal before the increment');
});

/* ---------------------------------------------- emulated guest vs the VM */

const TUPLE = FIXTURE.fields;
const progressCompared = (op) => op[0] === 58 || op[0] === 61 || (op[0] === 50 && op[1] === 1);

function tupleOf(s, flag, progress) {
  const c = s.camFx;
  const k = s.cursorBlock;
  const t = c.tone;
  return [
    s8(c.state), c.camX, c.camY, c.nextX, c.nextY, c.zoomX, c.zoomY, c.count & 0xff, c.phase & 0xff, c.effOn & 0xff,
    c.zoomHold & 0xff, c.flashLight & 0xff, c.smoothSpeed & 0xff, c.zoomSpeed & 0xff, c.zoomOutTarget & 0xff,
    c.zoomRadius, c.flashRadius, s8(c.flashStep), k.x, k.y, k.targetX, k.targetY, k.moving & 0xff, s8(k.step),
    c.flashMode & 0xff, c.step & 0xff, progress ? c.progress & 0xff : null, c.circleRadius & 0xff, c.coverSpeed & 0xff,
    c.covered & 0xff, c.reverse & 0xff, s.mapDelete.on & 0xff, t.on & 0xff, t.alpha & 0xff, s8(t.step), t.color >>> 0,
    t.target & 0xff, s.mapDelete.color >>> 0, s.mapFade.level & 0xff, s8(s.mapFade.step), t.tail & 0xff,
    c.reveal & 0xff, s8(c.shakeMoveAxis), s8(c.shakeX), s8(c.shakeY), flag,
  ];
}

/** One scenario through the REAL VM: execute() the op, tick() one event
 *  frame at a time until the script would resume, then two room-idle frames.
 *  UM_Random is 0 in the emulation (UM_Rand(lo,hi) = lo): the session RNG
 *  returns lo. */
function replay(caseDef, mode) {
  const s = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0, rng: (lo) => lo,
  });
  s.camFx = createRoP2CameraFx(rop2MapViewRect(caseDef.map[0], caseDef.map[1]));
  s.cursorBlock = createCursorBlock(s.camFx);
  if (caseDef.init) {
    const w = (v) => ((v & 0xffff) << 16) >> 16;
    s.cursorBlock.x = w(caseDef.init.curX);
    s.cursorBlock.y = w(caseDef.init.curY);
    s.camFx.camX = w(caseDef.init.camX);
    s.camFx.camY = w(caseDef.init.camY);
  }
  const ops = [];
  for (const o of caseDef.ops) {
    s.skipping = mode === 'all';
    s.wait = null;
    const ins = { opcode: o[0], operands: Uint8Array.from(o.slice(1)), offset: 0 };
    const ret = s.execute({ id: 0, pc: 0, instructions: [ins] }, ins);
    const p = progressCompared(o);
    const rec = [ret, tupleOf(s, ret, p), []];
    if (ret === 0) {
      s.funcQueue = [];
      for (let f = 0; f < FIXTURE.source.cap; f += 1) {
        if (mode === 'mid' && f === 2) s.skipping = true;
        s.tick();
        const busy = s.wait !== null ? 1 : 0;
        rec[2].push(tupleOf(s, busy, p));
        if (!busy) break;
      }
      s.wait = null;
      s.mapFadeWait = false;
      s.cursorMoveWait = false;
    }
    ops.push(rec);
  }
  s.skipping = false;
  const idle = [];
  for (let k = 0; k < 2; k += 1) { s.tick(); idle.push(tupleOf(s, 0, false)); }
  return { ops, idle };
}
const digest = (trace) => crypto.createHash('sha256').update(JSON.stringify(trace)).digest('hex').slice(0, 16);

/** The generator's corpus derivation (tools/rop-audit/rop2-camera-moves-cpu.py
 *  corpus_cases): chunk order, the op filter and the (size, ops) dedupe. */
function corpusCases() {
  const m = readJson(path.join(ASSETS, 'maps.json'));
  const man = readJson(path.join(ASSETS, 'manifest.json'));
  const imgs = new Map(man.images.map((i) => [i.id, i]));
  const dims = new Map();
  for (const r of man.records) {
    if (!r.name?.startsWith('mt/IMG_M_')) continue;
    const f = imgs.get(r.imageIds[0]);
    dims.set(Number(r.name.slice(9)), [f.width, f.height]);
  }
  const roomImage = new Map(m.maps.map((r) => [r.id, r.imageId]));
  const OPS = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 49, 50, 51, 52, 53, 54, 55, 58, 60, 61, 62]);
  const seen = new Map();
  for (const sc of m.scenes) {
    const d = dims.get(roomImage.get(sc.header.scene));
    if (!d) continue;
    for (const ch of sc.functions?.chunks ?? []) {
      let ins;
      try { ins = decodeRoP2Function(ch.hex, { mapId: sc.id, chunkId: ch.id }); } catch { continue; }
      const ops = ins.filter((i) => OPS.has(i.opcode)).map((i) => [i.opcode, ...i.operands]);
      if (!ops.some((o) => o[0] !== 5 && o[0] !== 9 && o[0] !== 51 && o[0] !== 53)) continue;
      const key = JSON.stringify([d, ops]);
      if (!seen.has(key)) seen.set(key, { label: `corpus ${sc.id}/F${ch.id}`, map: d, init: null, ops });
    }
  }
  return [...seen.values()];
}

test('emulated guest: the corpus scenarios are exactly the fixture\'s (1,028 chunk sequences)', () => {
  const corpus = corpusCases();
  assert.equal(corpus.length, FIXTURE.corpusCount);
  assert.deepEqual(corpus.map((c) => c.label), FIXTURE.cases.slice(0, corpus.length).map((c) => c.label));
  assert.deepEqual(corpus.map((c) => c.map), FIXTURE.cases.slice(0, corpus.length).map((c) => c.map));
  const sites = corpus.flatMap((c) => c.ops).reduce((h, o) => { h[o[0]] = (h[o[0]] ?? 0) + 1; return h; }, {});
  for (const op of [1, 2, 3, 4, 6, 7, 8]) assert.ok(sites[op] > 0, `corpus sequences cover op${op}`);
});

test('emulated guest: every corpus + stress sequence replays frame-exact through the VM, in all three skip modes', () => {
  const corpus = corpusCases();
  const cases = FIXTURE.cases.map((c, i) => (i < corpus.length ? { ...c, ops: corpus[i].ops, init: null } : c));
  const bad = [];
  for (const c of cases) {
    for (const mode of ['none', 'all', 'mid']) {
      const trace = replay(c, mode === 'none' ? null : mode);
      const frames = trace.ops.reduce((n, o) => n + o[2].length, 0);
      if (digest(trace) !== c.digest[mode] || frames !== c.frames[mode]) bad.push(`${c.label} [${mode}] frames ${frames}/${c.frames[mode]}`);
    }
  }
  assert.deepEqual(bad.slice(0, 20), [], `${bad.length} of ${cases.length * 3} scenario traces differ from the emulated guest`);
});

test('emulated guest: one readable full trace per scripted move op (smallest corpus chunk carrying it)', () => {
  assert.deepEqual(FIXTURE.samples.map((s) => s.op), [1, 2, 3, 4, 6, 7, 8]);
  for (const sample of FIXTURE.samples) {
    const trace = replay({ map: sample.map, ops: sample.ops, init: null }, null);
    for (let i = 0; i < sample.trace.ops.length; i += 1) {
      const [nRet, nAt, nFrames] = sample.trace.ops[i];
      const [jRet, jAt, jFrames] = trace.ops[i];
      const label = `${sample.label} op${sample.ops[i][0]}[${sample.ops[i].slice(1)}]`;
      assert.equal(jRet, nRet, `${label}: onFunctions return`);
      assert.deepEqual(Object.fromEntries(TUPLE.map((k, j) => [k, jAt[j]])), Object.fromEntries(TUPLE.map((k, j) => [k, nAt[j]])), `${label}: after the op`);
      assert.equal(jFrames.length, nFrames.length, `${label}: event frames until the script resumes`);
      nFrames.forEach((nf, f) => {
        assert.deepEqual(Object.fromEntries(TUPLE.map((k, j) => [k, jFrames[f][j]])), Object.fromEntries(TUPLE.map((k, j) => [k, nf[j]])), `${label}: frame ${f + 1}`);
      });
    }
  }
});

/* ------------------------------------------------- explicit behaviour pins */

function block(w = 320, h = 220) {
  const cam = createRoP2CameraFx(rop2MapViewRect(w, h));
  const cur = createCursorBlock(cam);
  return { cam, cur, skip: false };
}

test('op2 smooth camera: 20/10/5/2 px a frame, clamped to the scroll range, the terminal frame on the target', () => {
  const ctx = block(360, 220); // camX seed 60, maxCamX 120
  mapSetEvtSmoothCamera(ctx, 0, 110, 5); // → origin clamp(0 - 120) = 0
  assert.deepEqual([ctx.cam.state, ctx.cam.smoothSpeed, ctx.cam.nextX, ctx.cam.effOn], [1, 10, 0, 1]);
  const xs = [];
  while (ctx.cam.state !== 0) { procCameraMove(ctx); xs.push(ctx.cam.camX); }
  assert.deepEqual(xs, [50, 40, 30, 20, 10, 0, 0], '10 px/frame; the frame that starts on the target ends it');
  mapSetEvtSmoothCamera(ctx, 400, 110, 7); // speed 7 is not in the table: [+0x30] keeps 10
  assert.equal(ctx.cam.smoothSpeed, 10);
  assert.equal(ctx.cam.nextX, 120, 'target clamped to maxCamX (Map_setNextCameraXY @0x5c524)');
});

test('op8 scripted cursor walk: step = the larger |d|/speed, completion the frame after landing, camera via the dead band', () => {
  const ctx = block(360, 220); // camX 60, cursor (180, 160)
  cursorSetNextMove(ctx, 1, 43, 125, 20);
  assert.deepEqual([ctx.cur.moving, ctx.cur.step, ctx.cam.effOn], [1, 6, 1], 'max(137/20, 35/20) = 6');
  let frames = 0;
  while (ctx.cur.moving) { cursorProcCursor(ctx); frames += 1; }
  assert.deepEqual([ctx.cur.x, ctx.cur.y, ctx.cam.camX, ctx.cam.effOn], [43, 125, 1, 0], 'the camera scrolled left with the cursor (Cursor_moveX @0x31828)');
  assert.equal(frames, 24, '23 walking frames + the completing one (corpus 63/F0)');
  const tiny = block(240, 220);
  tiny.cur.x = 100; tiny.cur.y = 100;
  cursorSetNextMove(tiny, 1, 103, 100, 5); // |d| < speed → step 0: the guest never arrives
  assert.equal(tiny.cur.step, 0);
  for (let f = 0; f < 10; f += 1) cursorProcCursor(tiny);
  assert.deepEqual([tiny.cur.x, tiny.cur.moving], [100, 1], 'a zero step walks forever (native hazard kept; no corpus site reaches it from the load centre)');
});

test('VM: op3 zoom-in squeezes the spotlight then latches it; op4 widens it again; op6 ramps the flashlight', () => {
  const s = new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0 });
  s.camFx = createRoP2CameraFx(rop2MapViewRect(280, 220));
  s.cursorBlock = createCursorBlock(s.camFx);
  const run = (op, operands) => {
    const ins = { opcode: op, operands: Uint8Array.from(operands), offset: 0 };
    return s.execute({ id: 0, pc: 0, instructions: [ins] }, ins);
  };
  const radii = () => (s.camFx.state >= 9 && s.camFx.state <= 11 && s.camFx.phase === 1) || s.camFx.state === 12
    ? s.camFx.count * s.camFx.zoomRadius + 60 : (s.camFx.zoomHold ? 60 : null);
  assert.equal(run(3, [63, 0, 26, 0, 5]), 0); // corpus 48/F18 point, speed 5 → radius 25
  const seq = [];
  do { s.tick(); seq.push(radii()); } while (s.wait !== null);
  assert.deepEqual(seq, [null, 185, 160, 135, 110, 85, 60, 60], 'lead-in, 5 squeeze frames, the latch (Map_drawMap @0x5fcf8/@0x60374)');
  assert.equal(s.camFx.camX, 0, 'the lead-in frame landed the camera on the zoom point');
  assert.equal(run(4, [5]), 0);
  const out = [];
  do { s.tick(); out.push(radii()); } while (s.wait !== null);
  assert.deepEqual(out, [85, 110, 135, 160, null, null], 'state 12 widens every frame, the latch is dropped');
  s.execute({ id: 0, pc: 0, instructions: [] }, { opcode: 5, operands: Uint8Array.from([1]), offset: 0 });
  assert.deepEqual([s.camFx.flashLight, s.camFx.flashRadius], [1, 60], 'op5 Map_setFlashLight(1): radius 60');
  assert.equal(run(6, [1, 5]), 0);
  const fl = [];
  do { s.tick(); fl.push(s.camFx.flashRadius); } while (s.wait !== null);
  assert.deepEqual(fl, [56, 52, 48, 44, 40, 40, 40], 'step -20/5 per frame, the 0-count frame snaps + re-clamps');
});

test('VM: only the fade terminal applies the reveal; circle-in spans count+1 frames; the tone terminal applies one more step', () => {
  const s = new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0 });
  const run = (op, operands) => {
    const ins = { opcode: op, operands: Uint8Array.from(operands), offset: 0 };
    s.wait = null;
    const r = s.execute({ id: 0, pc: 0, instructions: [ins] }, ins);
    let frames = 0;
    if (r === 0) do { s.tick(); frames += 1; } while (s.wait !== null && frames < 400);
    return frames;
  };
  // corpus 43/F0: a fade-in (reveal latch 1), then 53[0] shows the map, then
  // the pinlight must NOT hide it again at its terminal.
  run(54, [1, 0, 5]);
  assert.equal(s.mapDelete.on, 1, 'fade-in terminal: [map+0x3b] := [map+0x50]');
  run(53, [0, 0, 0, 0, 0]);
  assert.equal(s.mapDelete.on, 0);
  run(60, [2]);
  assert.equal(s.mapDelete.on, 0, 'a shake terminal (@0x607e4 → effOff) leaves [map+0x3b] alone');
  assert.equal(run(50, [1, 5]), 12, 'circle-in: 10 increments, the 11th frame ends it, the 12th resumes');
  assert.equal(s.camFx.covered, 1);
  // corpus 142/F0: tone target 100 over 1 frame (step 100): the terminal
  // snaps to 100 then adds 100 → 200 (s8 -56 is not > 100: no cap).
  run(62, [1, 68, 87, 96, 0, 100, 11, 1]);
  assert.equal(s.camFx.tone.alpha, 200, '@0x60834 then @0x60854: the wrapped byte stands');
});

/* -------------------------------------------------- renderer and host */

test('planCameraFxOverlays: the zoom squeeze (phase 1), the zoom-out widening, then the latch before the tone', () => {
  const fx = { ...createRoP2CameraFx(), zoomX: 63, zoomY: 26, zoomRadius: 25 };
  const opts = { lcdW: 240, lcdH: 400, showBox: [0, 90, 240, 220], camera: { x: 0, y: 0, maxX: 40, maxY: 0 } };
  assert.deepEqual(planCameraFxOverlays({ ...fx, state: 11, phase: 0, count: 1 }, opts), [], 'lead-in: nothing');
  const squeeze = planCameraFxOverlays({ ...fx, state: 11, phase: 1, count: 3 }, opts);
  assert.deepEqual(squeeze.map((o) => [o.kind, o.mask]), [['zoom', { cx: 63, cy: 116, shape: 0, radius: 135 }]], '[+0x1c] + showX - camX, [+0x1e] + showY - camY');
  const widen = planCameraFxOverlays({ ...fx, state: 12, count: 2, camFx: undefined }, { ...opts, camera: { x: 20, y: 0 } });
  assert.deepEqual(widen[0].mask, { cx: 43, cy: 116, shape: 0, radius: 110 });
  const held = planCameraFxOverlays({ ...fx, state: 0, zoomHold: 1, tone: { on: 1, alpha: 50, color: 0, target: 50, tail: 0 } }, opts);
  assert.deepEqual(held.map((o) => o.kind), ['zoomHold', 'tone'], '@0x5f948 latch precedes the @0x5f954 tone');
  assert.equal(held[0].mask.radius, 60);
});

async function bootPack2() {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect: (x, y, w, h) => ops.push(['fillRect', x, y, w, h]),
    drawImage: (img, ...args) => ops.push(['drawImage', img?.__id ?? 'img', ...args]),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(0, w) * Math.max(0, h) * 4) }),
    putImageData: () => ops.push(['putImageData']),
  };
  const renderer = {
    ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  const boot = await createRoP2Boot({ renderer, fetchJson: async (n) => readJson(path.join(ASSETS, n)), href: 'http://localhost/?game=2' });
  return { boot, ops };
}

test('real corpus scene 63: the scripted walk moves the VM cursor + camera, and renderRoom masks the flashlight around it', async () => {
  const { boot, ops } = await bootPack2();
  const s = boot.session;
  boot.enterScene(63);
  // Drive the entry until the op8 walk to (43,125) is under way.
  for (let n = 0; n < 3000 && !(s.cursorMoveWait && s.cursorBlock.x < 150); n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  assert.equal(s.cursorMoveWait, true, 'parked on the Cursor_isCursorMoving arm');
  assert.deepEqual([s.cursorBlock.targetX, s.cursorBlock.targetY, s.cursorBlock.step], [43, 125, 6]);
  assert.equal(s.camFx.flashLight, 1);
  assert.equal(s.camFx.flashRadius, 40, 'op6[1,5] already narrowed it');
  ops.length = 0;
  const r = await boot.renderRoom();
  const cx = s.cursorBlock.x + r.showBox[0] - r.camera.x;
  const cy = s.cursorBlock.y + r.showBox[1] - r.camera.y;
  assert.equal(r.camera.x, s.camFx.camX, 'painted with the VM camera');
  assert.deepEqual([r.flashLight.cx, r.flashLight.cy, r.flashLight.radius, r.flashLight.mask], [cx, cy, 40, 'circle']);
  assert.ok(ops.some((o) => o[0] === 'fillRect' && o[1] === 0 && o[2] === 0 && o[3] === 240 && o[4] === cy - 40), 'the band above the light is black');
  // the walk ends where the guest ends it
  while (s.cursorMoveWait) s.tick(50);
  assert.deepEqual([s.cursorBlock.x, s.cursorBlock.y], [43, 125]);
});

test('host wiring: the world nav IS the VM camera/cursor; boot paints and publishes through the same words', () => {
  const bindAt = appSrc.indexOf('function rop2BindNavToVmBlocks(');
  const bind = appSrc.slice(bindAt, appSrc.indexOf('\n    }\n', bindAt));
  assert.match(bind, /get: \(\) => session\.getRoomCamera\(\)/, 'nav.camera reads [camera+0x14]/[+0x16]');
  assert.match(bind, /set: \(c\) => \{ session\.setRoomCamera\(c\.x, c\.y\); \}/, 'a tap/key scroll lands in the VM block');
  assert.match(bind, /session\.getRoomCursor\(\)/, 'nav.cursor reads [cursor+0xa]/[+0xc]');
  assert.match(bind, /cursorRefreshRoP2\(/, 'a VM-moved cursor re-runs the checkMapEdge + checkObject tail');
  const resetAt = appSrc.indexOf('function rop2ResetWorldNav(');
  assert.match(appSrc.slice(resetAt, resetAt + 3000), /rop2BindNavToVmBlocks\(rop2WorldNav, session\);/);
  assert.match(bootSrc, /const live = liveCameraBlock\(\);/, 'roomOrigin paints with the VM camera');
  assert.match(bootSrc, /session\.setRoomCamera\(camera\.x \| 0, camera\.y \| 0\)/, 'setRoomCamera writes the VM camera');
  assert.match(bootSrc, /paintMaskShape\(ctx, mask, lcdW, lcdH\)/, 'the flashlight mask');
});

/* ------------------------------------------ drawMap flashes (item 2 pins) */

test('native words + VM: op63 udada fills are the value the drawMap pass painted (@0x5f9c0 switch)', () => {
  assert.equal(word(0x5f9c8), 0x908ff102, 'addls pc,pc,r2,lsl #2 over v-1');
  assert.equal(word(0x5fac8), 0xe3a0c00e, 'v 1/2: mode 0xe');
  assert.equal(word(0x60050), 0x0016585f, 'v 1/2 colour');
  assert.equal(word(0x5fa98), 0xe3a0c001, 'v 4: mode 1');
  assert.equal(word(0x6004c), 0x00300e04, 'v 4 colour');
  assert.deepEqual([word(0x5f9ec), word(0x5f9f4), word(0x5fa08)], [0xe3a0cc4b, 0xe28cc055, 0xe3a0e002], 'v 5: colour 0x4b55, mode 2');
  const s = new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0 });
  const ins = { opcode: 63, operands: Uint8Array.from([]), offset: 0 };
  s.execute({ id: 0, pc: 0, instructions: [ins] }, ins);
  const drawn = [s.camFx.udadaDrawn];
  while (s.wait === 'udada') { s.tick(); drawn.push(s.camFx.udadaDrawn); }
  assert.deepEqual(drawn, [0, 1, 2, 3, 4, 5, 6, 6], 'the op frame paints 0, then one pass per frame to 6');
  const fills = [0, 1, 2, 3, 4, 5, 6].map((v) => planCameraFxOverlays({ ...createRoP2CameraFx(), udadaDrawn: v }, { lcdW: 240, lcdH: 400 })
    .filter((o) => o.kind === 'udada').map((o) => [o.mode, o.color, o.box]));
  assert.deepEqual(fills, [[], [[0xe, 0x16585f, [0, 0, 240, 400]]], [[0xe, 0x16585f, [0, 0, 240, 400]]], [], [[1, 0x300e04, [0, 0, 240, 400]]], [[2, 0x004b55, [0, 0, 240, 400]]], []]);
});

test('pinlight: planPinLight reproduces the emulated state-20 arm call list for every progress (84x320 i/IMG_PL)', () => {
  const [iw, ih] = FIXTURE.pinlight.image;
  const [W, H] = FIXTURE.pinlight.lcd;
  for (const [progress, calls] of FIXTURE.pinlight.calls) {
    const op = planPinLight(progress, { lcdW: W, lcdH: H, pinLight: { width: iw, height: ih } });
    const mine = (op?.steps ?? []).map((st) => {
      if (st.prim === 'GM_DrawEffect') return ['GM_DrawEffect', st.x, st.y, st.blit.flip, 0, 100, 100, 3, 255, 5, st.anchor];
      if (st.prim === 'DM_FillRectAlphaRGB') return [st.prim, ...st.alphaFill, st.pct, st.color];
      if (st.prim === 'DM_FillRectRGB') return [st.prim, ...st.fill, st.color];
      return [st.prim, ...st.fill, st.mode, st.color];
    });
    const native = calls.filter((c) => c[0] !== 'Map_freePinLight');
    assert.deepEqual(mine, native, `progress ${progress}`);
  }
  assert.equal(word(0x5d3d4), 0xe5c31027, 'Map_setPinLight: [+0x27] := 0x42 (@0x5d3d0 mov r1,#0x42)');
  assert.equal(P2STR(0x86318), 'i/IMG_PL', 'Map_loadPinLight GM_LoadImage name');
});

test('VM + boot: op58 walks [+0x29] 1..66 (terminal on the 67th frame) and renderRoom paints the pinlight', async () => {
  const { boot } = await bootPack2();
  const s = boot.session;
  boot.enterScene(94);
  for (let n = 0; n < 3000 && !(s.wait === null && s.funcQueue.length === 0); n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  s.funcQueue = [{ id: 0, pc: 0, instructions: [{ opcode: 58, operands: Uint8Array.from([]), offset: 0 }, { opcode: 71, operands: Uint8Array.from([7, 0, 1]), offset: 0 }] }];
  s.pump();
  assert.deepEqual([s.camFx.state, s.camFx.count, s.camFx.progress, s.wait], [20, 0x42, 0, 'screenFx']);
  const r0 = await boot.renderRoom();
  assert.deepEqual(r0.camFx.overlays, ['pinlight'], 'the op frame paints progress 0 (black)');
  const progress = [];
  let painted = null;
  while (s.wait === 'screenFx') {
    s.tick(50);
    progress.push(s.camFx.state === 20 ? s.camFx.progress : -1);
    if (s.camFx.progress === 10 && !painted) painted = await boot.renderRoom();
  }
  assert.deepEqual(progress.slice(0, 3), [1, 2, 3]);
  assert.equal(progress.length, 68, '66 ramp frames, the [+0x27] == 0 terminal (still busy), then the resume frame');
  assert.deepEqual(progress.slice(-3), [66, -1, -1]);
  assert.ok(painted.camFx.overlays.includes('pinlight'));
});
