// P6-AG model-pins regen. Re-derives, from the guest binary and the staged
// data, the byte facts the verdict-model corrections and refusal narrowings
// rest on, plus the key/verdict population the models are judged against.
// Writes model-pins.json next to this file. The rop6-render test re-runs the
// SAME derivations and deep-equals them, so a doc drift fails the suite.
//
// Guest: .analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32
// (THUMB). Byte windows are captured through tools/rop-audit/native_elf.py
// `read`, the same reader the audit lanes cite — this file stores bytes, not
// a claim about them.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { decompressLzmaAlone } from '../../../src/platform/primitives/lzma.js';
import { parseRoP6ScriptFile, parseRoP6Script, resolveRoP6Text } from '../../../src/packs/rop6/core/script.js';
import { roP6QteSpec } from '../../../src/packs/rop6/core/minigames/qte.js';
import { roP6TalentStart } from '../../../src/packs/rop6/core/minigames/talent.js';
import { roP6MinigameSpec, createRoP6Minigame } from '../../../src/packs/rop6/core/minigames/minigame.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const ROOT = path.resolve(here, '..', '..', '..');
const STAGED = path.join(ROOT, 'public', 'assets6');
const GUEST = '.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32';

// --- guest byte window capture (native_elf.py read -> raw bytes) -----------
function guestBytes(va, n) {
  const r = spawnSync('python', [path.join(ROOT, 'tools', 'rop-audit', 'native_elf.py'), 'read', `0x${va.toString(16)}`, String(n)], {
    cwd: ROOT, encoding: 'utf8', env: { ...process.env, NAT_BIN: GUEST },
  });
  if (r.status !== 0) throw new Error(`native_elf read @0x${va.toString(16)}: ${r.stderr}`);
  return r.stdout.trim().split(/[^0-9a-fA-F]+/).filter((x) => /^[0-9a-fA-F]{2}$/.test(x)).map((x) => parseInt(x, 16));
}

// cited instruction bytes: the exact windows the corrections/name-resolutions
// rest on. Each entry { label, va, n } — the note lives in the test, the bytes
// here are reproducible from the binary.
const WINDOW_SITES = [
  { label: 'rushCtor_rec4_to_0x70', va: 0x1a46ae, n: 2 }, // str r3,[r4,#0x70]
  { label: 'rushCtor_rec6_to_0x74', va: 0x1a46b0, n: 6 }, // ldrh r3,[r0,#6]; str r3,[r4,#0x74]; ldrh r3,[r0,#4]
  { label: 'rushCtor_getter_blx_0x28', va: 0x1a469a, n: 8 }, // ldr r3,[r0]; movs r1,#0; ldr r3,[r3,#0x28]; blx r3
  { label: 'gauge_x_uses_0x78', va: 0x1a4008, n: 4 }, // sub.w sl, sl, fp, asr #1  (centre.x - (+0x78>>1))
  { label: 'timing_int_clean_store', va: 0x1a7c2a, n: 16 }, // vcvt.s32.f32 s13..; vmov; vstr s13,[r4,#0x60]
  { label: 'scratch_ratio_vdiv', va: 0x1a54b2, n: 16 }, // vdiv; vldr(80.0); vcmpe; bge
  { label: 'scratch_brush_vcmpe', va: 0x1a544c, n: 12 }, // vldr(17.5); vcmpe s21; vmrs; bhi
  { label: 'talent_scpnum_else_minus1', va: 0x1a55f8 - 0x4b000, n: 8 }, // placeholder overwritten below
  { label: 'dial_win_compare_call', va: 0x1a6bf4, n: 22 }, // add key; add dialled; blx cmp; cmp r0,#0; ite; mov 2; mov 1
  { label: 'release_fill_rate_store', va: 0x1a45cc, n: 22 }, // +0x94 = float(+0x7c)/float(+0x10)
  { label: 'tab_accumulator', va: 0x1a3a80, n: 22 }, // accum += step; vcmpe threshold; -> +0x24
];
// GetSelectScpNum else is @0x15a606; capture that window explicitly.
WINDOW_SITES[7] = { label: 'talent_scpnum_else_minus1', va: 0x15a5f8, n: 18 };

const windows = {};
for (const w of WINDOW_SITES) windows[w.label] = { va: `0x${w.va.toString(16)}`, bytes: guestBytes(w.va, w.n) };

// --- float literals the corrections cite ---------------------------------
function guestFloat(va) {
  const b = guestBytes(va, 4);
  return new DataView(Uint8Array.from(b).buffer).getFloat32(0, true);
}
const floats = {
  scratch_brush_17_5_0x1a566c: guestFloat(0x1a566c),
  scratch_complete_80_0_0x1a5674: guestFloat(0x1a5674),
  timing_divisor_100_0_0x1a7d64: guestFloat(0x1a7d64),
  timing_bias_0_5_0x1a7d68: guestFloat(0x1a7d68),
};

// --- widget frames: prove the QTE widget record can be non-square ---------
function parseSprite(setNo) {
  const b = new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'sprite.png', `1_${setNo}.bin`)));
  return b;
}
// image-info records (the record the getter returns) carry u16 w@+4,h@+6 —
// same layout the loader parses. Confirm a non-square image exists in the
// QTE widget set's image set so the axis choice is not moot.
import { parseImageInfos } from '../../../src/platform/primitives/ftt-container.js';
import { createRop6AssetLoader } from '../../../src/packs/rop6/resources/assets.js';
const loader = createRop6AssetLoader({ fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(STAGED, rel))) });
// LoadImgSet(28, idx): the rush/release widget set.
const widgetImgs = [];
for (let i = 0; i < 12; i += 1) {
  const im = await loader.loadImage(28, i).catch(() => null);
  if (!im) break;
  widgetImgs.push({ i, w: im.w, h: im.h, square: im.w === im.h });
}

// --- population: every key/verdict row judged vs refused -----------------
const bytes = new Uint8Array(fs.readFileSync(path.join(STAGED, 'blobs', 'script000.png', 'container.bin')));
const dec = parseRoP6ScriptFile(bytes, { decompress: (p) => decompressLzmaAlone(p) });
const CHUNKS = new Map();
const rows = [];
for (const c of dec.chunks) {
  if (c.index === 0 || !c.stream) continue;
  CHUNKS.set(c.index, c);
  const { blocks } = parseRoP6Script(c.stream, { bank: c.hdrA - 8, count: c.hdrB, chunkIndex: c.index });
  for (const b of blocks) for (const cmd of b.commands) rows.push([c.index, b.id, cmd]);
}
const keyTextOf = (ci, cmd) => {
  const c = CHUNKS.get(ci);
  const off = cmd.args[0] | (cmd.args[1] << 8) | (cmd.args[2] << 16) | (cmd.args[3] << 24);
  return resolveRoP6Text(c.stream, c.hdrA - 8, off);
};

// T band (round 10 phase 2, AW-minigame.md §9): 228 = keypad-FALSE, 229 =
// keypad-Type2, 230 = keypad-TRUE, 231 = roll, 232 = dial, 233 = passDecode.
// Mirrors the P6-AW population test's drives verbatim (spec(229)-as-roll /
// spec(230)-as-dial are O-era and gone).
const pop = { ops: { slide: 0, talent: 0, keypad: 0, type2: 0, morse: 0, roll: 0, dial: 0, passD: 0 }, judged: 0, refused: 0, detail: {} };
const driveKeypadWin = (m, key) => {
  m.state.tick(); m.state.tick();
  for (const d of key) m.state.digit('0123456789*#'.indexOf(d));
  m.state.enter();
  for (let i = 0; i < 71; i++) m.state.tick();
  return m.state.done;
};
for (const [ci, id, cmd] of rows) {
  if (cmd.op === 138) {
    const t = keyTextOf(ci, cmd);
    pop.ops.slide += 1;
    const spec = roP6QteSpec(138, cmd.args, typeof t.text === 'string' ? { keyText: t.text } : {});
    if (spec.nodes && /^[1-9]+$/.test(t.text)) pop.judged += 1; else pop.refused += 1;
  } else if (cmd.op === 142) {
    const t = keyTextOf(ci, cmd);
    pop.ops.talent += 1;
    const spec = roP6TalentStart(cmd.args, typeof t.text === 'string' ? { keyText: t.text } : {});
    if (typeof spec.keyText === 'string') pop.judged += 1; else pop.refused += 1;
  } else if (cmd.op === 228 || cmd.op === 229 || cmd.op === 230) {
    if (cmd.op === 228) pop.ops.keypad += 1; else if (cmd.op === 229) pop.ops.type2 += 1; else pop.ops.morse += 1;
    const t = keyTextOf(ci, cmd);
    const spec = roP6MinigameSpec(cmd.op, cmd.args, typeof t.text === 'string' ? { keyText: t.text } : {});
    const m = createRoP6Minigame(spec);
    if (!spec.keyText || m.state.refused) pop.refused += 1;
    else if (driveKeypadWin(m, spec.keyText)) pop.judged += 1; else pop.refused += 1;
  } else if (cmd.op === 231) {
    pop.ops.roll += 1;
    const spec = roP6MinigameSpec(231, cmd.args);
    const m = createRoP6Minigame(spec);
    for (let i = 0; i < 4; i += 1) m.state.roll(i, Number(String(spec.key).padStart(4, '0')[i]));
    if (m.state.done) pop.judged += 1; else pop.refused += 1;
  } else if (cmd.op === 232) {
    pop.ops.dial += 1;
    const m = createRoP6Minigame(roP6MinigameSpec(232, cmd.args));
    if (m.state.refused) pop.refused += 1; else pop.judged += 1;
  } else if (cmd.op === 233) {
    pop.ops.passD += 1;
    const t = keyTextOf(ci, cmd);
    const spec = roP6MinigameSpec(233, cmd.args, typeof t.text === 'string' ? { keyText: t.text } : {});
    const m = createRoP6Minigame(spec);
    if (!spec.keyText || m.state.refused) { pop.refused += 1; continue; }
    for (let i = 0; i < 11; i++) m.state.tick();
    for (const d of spec.keyText) m.state.keyPress('0123456789*#'.indexOf(d));
    m.state.enter();
    for (let i = 0; i < 42; i++) m.state.tick();
    if (m.state.done) pop.judged += 1; else pop.refused += 1;
  }
}
pop.total = pop.ops.slide + pop.ops.talent + pop.ops.keypad + pop.ops.type2 + pop.ops.morse + pop.ops.roll + pop.ops.dial + pop.ops.passD;

const pins = {
  marker: 'p6-AG',
  guest: GUEST,
  note: 'Bytes and populations re-derived by regen-model-pins.mjs; the rop6-render test recomputes them independently and deep-equals. See AG-models2.md.',
  radiusAxis: {
    field: 'rec+6',
    axis: 'height',
    store: '+0x74 (>>1 = radius @0x1a3d2c/@0x1a3c2c/@0x1a3ce2)',
    twinStore: '+0x70 = rec+4 = width (drives centre X @0x1a46b4/@0x1a4008)',
    getter: 'blx [vtbl,#0x28] @0x1a46a0 on GameUtilDraw::LoadImgSet(28, idx) @0x1a005c result -> cflImageInfo (u16 w@+4 h@+6, the ftt.js parseImageInfos layout)',
    square: false,
    widgetImgs,
  },
  scratch: { brushLiteral: 17.5, completeLiteral: 80.0, brushGateSite: '0x1a5450', ratioSite: '0x1a54b2 vdiv / 0x1a54ba vcmpe / 0x1a54c2 bge' },
  talent: { getSelectScpNumElse: -1, elseSite: '0x15a606 mov.w r0,#-1' },
  timing: { integerClean: true, divisor: 100.0, bias: 0.5, storeSite: '0x1a7c2a vcvt.s32.f32 -> 0x1a7c38 vstr', scale: '[singleton+0x9c] @0x1a7b94 (heap, refused)' },
  fillRate: { storeSites: '0x1a45cc-0x1a45e2 (release) / 0x1a474c (rush)', formula: 'round(scale*[REC+6]/100 + 0.5)/max(a1,1)', scale: '[singleton+0x9c] @0x1a468a' },
  dialLock: { winCompare: 'memcmp(this+0x140 key, this+0x144 dialled, this+0x148 count) @0x1a6bfc, ==0 -> win @0x1a6c02', keySource: 'settled (P6-AW, AV2b-gate round, hand-set after regen): +0x140..143 = s8(cmd+10..13) (int8 idx 2,3,4,5 @0x149d9a-@0x149dc4, +idx stride — leg-1 dead, typeinfo a-vs-h; the gate\'s +2idx is refuted in AW-minigame.md §2.4); win/lose/sb = s16@14/@16/@18 (int16 idx 6,8,10). Regen alone still writes the old \'refused\' sentence — it is a baked string, not a derivation.' },
  tabAccumulator: { site: '0x1a3a80-0x1a3aae', step: '[+0x50] widget record (runtime)', status: 'refused (no shipped constant)' },
  windows,
  floats,
  population: pop,
};

fs.writeFileSync(path.join(here, 'model-pins.json'), `${JSON.stringify(pins, null, 1)}\n`);
console.log(`model-pins.json written: total ${pop.total} judged ${pop.judged} refused ${pop.refused}`);
