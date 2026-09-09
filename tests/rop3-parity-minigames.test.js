/** Pack 3 (검은방 3) minigame NATIVE-PARITY regressions.
 *
 *  Gold standard: tools/rop-audit/rop3-minigame-cpu.py runs the shipped
 *  guest's MiniGame_Initialize / KeyPressed / KeyReleased / Render (Process →
 *  checkTouchPoint → KeyProc → per-slot renderer → DrawPopUp) under Unicorn
 *  for all 16 slots and writes tests/fixtures/rop3-parity-minigames/
 *  native-traces.json. Every frame pins the gState bytes, ctx timer words,
 *  popup byte, latched _iKeyCode, _lMouseCTime≠0, SM_PlayEff count, the
 *  GameData_setSwitchEvent write, and a digest of the FULL leaf draw-call
 *  stream; each trace pins its UM_Rand (lo,hi) sequence. The port
 *  (src/game/rop3/minigames/native.js) must reproduce all of it.
 *
 *  Mismatches this pass fixed (all proven by the replay; cited inline):
 *   - P3-PUZZLE-SEVENTH-ROW   PUZ_GROUP has 7 rows; Initialize draws UM_Rand(0,6) (0x7e4b0)
 *   - P3-ANA-RANDOM-UNIQUE    Ana_CreateNumber k3 rescans k0..k2 (0x7a298..0x7a308)
 *   - P3-DIGI-UNIQUE          CreateRanNum rescans ALL earlier digits (0x7a45c..0x7a484)
 *   - P3-DIGI-PHASE / INTRO   phase −1 during the intro, input opens at 8+5·len (0x7c480 tail)
 *   - P3-DIGI-RENDER-*        lamps 19×19 @+(10,11) 0xfff5b0, imb by Digi_Render, strip at Y[4]
 *   - P3-ANA-Y-TABLE/CURSOR-X/DPY   Y = 0xa8150, cursor on SelX, y += Map_getDPY
 *   - P3-GRASP-*              header child 28, 0x2a2924 131² backing, HSB held/cursor, letter
 *                             overlay, 3 cursor rects, swap stage 2→1→0 with held cleared
 *   - P3-LIGHT/CAL/RULE/PUZZLE render   native tables + GUI back button (child 0x1c)
 *   - P3-GAUGE-END-PHASE      decay in Press_Release_draw, expiry at remaining<=0 in drawTimer
 *   - P3-MINI-SCREEN-DIM      full-LCD DM_FillRectAlphaRGB 60 %, no top band/HUD
 *   - P3-MINI-POPUP-BANK      DrawPopUp reads t/T_TOUCH_MINI (bank 0xb, _isTouchPhone=1)
 *   - P3-MINI-KEY-LATCH       one latched key per frame; KeyReleased clears; non-consumed keys stay latched
 *   - P3-MINI-TOUCH           checkTouchPoint writes (Ana disarm, Digi halfword @+0x18) + popup release
 *   - P3-MINI-EFFECT-PIXELS   GM_DrawEffect(Clip) pixels: blend0/alpha255 is the plain RotateClip copy (full green)
 *   - P3-MINI-POPUP-TEXT-PIXELS  DrawPopUp text = exact glyph walk + 9-offset outline (was a 4-offset approximation)
 *   - P3-MINI-DOUBLE-BACKDROP rooms 3/0xd/0x30: GM_LoadDoubleImage row + mirrored row (was the plain record)
 *   - P3-MINI-WALL-CLOCK      timers read MC_knlCurrentTime: real elapsed ms, not +50 per slice
 *   - P3-MINI-ROOM-TIMER      drawTimer(1) strip painted in frame order (was a host placeholder)
 *  Pixel gold standards: rop3-minigame-cpu.py --effects / --text / --double over
 *  effect-cases.json (tools/rop-audit/rop3-minigame-effect-cases.mjs).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import * as N from '../src/game/rop3/minigames/native.js';
import { createMiniGame, stepMiniGame, miniKeyPressed, miniKeyReleased, miniFrame, miniTouch, KEY } from '../src/game/rop3/minigames/index.js';
import { changeHsb565 } from '../src/render/rop3/hsb565.js';
import { roP3AnalogKeyFromRng } from '../src/game/rop3/state3.js';

const ROOT = resolve(import.meta.dirname, '..');
const NATIVE = resolve(ROOT, '.analysis/rop3/native/guest3.arm32');
const FIXTURE = resolve(ROOT, 'tests/fixtures/rop3-parity-minigames/native-traces.json');
const fx = JSON.parse(readFileSync(FIXTURE, 'utf8'));
const requiresNative = { skip: !existsSync(NATIVE) && 'original ELF not available' };

const linked = JSON.parse(readFileSync(resolve(ROOT, 'public/assets3/linked-text.json'), 'utf8'));
const banks = { 4: linked.banks['t/T_MINI'].entries.map((e) => e.text), 11: linked.banks['t/T_TOUCH_MINI'].entries.map((e) => e.text) };
const texts = (b, i) => banks[b][i];

const sorted = (v) => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
const digest = (ops) => createHash('sha256').update(JSON.stringify(sorted(ops))).digest('hex').slice(0, 20);

function replay(t) {
  const log = t.rands; let ri = 0; const rngErr = [];
  const rng = (lo, hi) => { const e = log[ri++]; if (!e || e[0] !== lo || e[1] !== hi) rngErr.push([ri - 1, e, lo, hi]); return e ? e[2] : lo; };
  const s = N.createNative(t.slot, { answer: t.analog, rng, nowMs: t.now0, backImgIdx: t.back, dpy: 45, showY: t.showY, touch: 1 });
  const view = (ops) => ({
    st: N.gStateBytes(s).map((v, i) => ((t.slot >= 6 && t.slot <= 9 && i >= 4 && i < 0x44) ? null : v)),
    popup: s.done ? 'exit' : s.popup,
    timer: s.done ? null : (s.timer ? [s.timer.durationMs, s.timer.startMs, s.timer.accumMs, s.timer.paused ? 1 : 0] : [0, 0, 0, 0]),
    key: s.done ? null : s.keyCode, mouse: s.mouseCTime ? 1 : 0, sfx: s.sfxCount | 0,
    sw: s.done && s.exitSwitch !== 0xff ? [[s.exitSwitch, 1]] : [],
    ops: ops ? digest(ops) : null, n: ops ? ops.length : null,
  });
  const nat = (f) => ({
    st: f.st.map((v, i) => ((t.slot >= 6 && t.slot <= 9 && i >= 4 && i < 0x44) ? null : v)),
    popup: f.popup, timer: f.popup === 'exit' ? null : f.timer, key: f.key, mouse: f.mouse, sfx: f.sfx, sw: f.sw, ops: f.ops, n: f.n,
  });
  const init = view(null);
  assert.deepEqual([init.st, init.popup, init.timer], [t.init.st.map((v, i) => ((t.slot >= 6 && t.slot <= 9 && i >= 4 && i < 0x44) ? null : v)), t.init.popup, t.init.timer], `slot ${t.slot} seed ${t.seed} init`);
  let prev = t.now0;
  t.frames.forEach((f, i) => {
    s.nowMs = prev;
    for (const e of f.ev) {
      if (e[0] === 'press') N.nativeKeyPressed(s, e[1]);
      else if (e[0] === 'release') N.nativeKeyReleased(s);
      else s.pendingAct = e[1];
    }
    const ops = N.nativeFrame(s, f.now, texts);
    prev = f.now;
    assert.deepEqual(view(ops), nat(f), `slot ${t.slot} seed ${t.seed} frame ${i} (events ${JSON.stringify(f.ev)})`);
  });
  assert.deepEqual(rngErr, [], `slot ${t.slot} seed ${t.seed}: UM_Rand (lo,hi) sequence`);
  assert.equal(ri, log.length, `slot ${t.slot} seed ${t.seed}: UM_Rand call count`);
}

test('fixture was generated from the reviewed guest3.arm32', requiresNative, () => {
  assert.equal(createHash('sha256').update(readFileSync(NATIVE)).digest('hex'), fx.binary_sha256);
});

for (let slot = 0; slot < 16; slot += 1) {
  test(`slot ${slot}: every Unicorn frame (state, timer, popup, latch, rng, exit switch, leaf draw stream) matches`, () => {
    const ts = fx.traces.filter((t) => t.slot === slot);
    assert.ok(ts.length >= 4);
    for (const t of ts) replay(t);
  });
}

test('fixture coverage: every slot reaches its native exits (both verdict bits where they exist)', () => {
  const seen = new Map();
  for (const t of fx.traces) for (const f of t.frames) for (const [b] of f.sw) seen.set(b, true);
  for (const b of [51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 69, 70, 71, 72, 73, 74]) assert.ok(seen.has(b), `switch ${b} earned in the traces`);
  assert.ok(fx.traces.reduce((n, t) => n + t.frames.length, 0) > 8000);
});

test('DM_ChangeHSB @0x3b0b8: all 65,536 565 words match the native for the minigame (h,s,b)', () => {
  for (const [k, v] of Object.entries(fx.hsb)) {
    const [h, s, b] = k.split(',').map(Number);
    const out = new Uint16Array(65536);
    for (let w = 0; w < 65536; w += 1) out[w] = changeHsb565(w, h, s, b);
    assert.equal(createHash('sha256').update(Buffer.from(out.buffer)).digest('hex'), v.sha, `HSB ${k}`);
    for (const [w, o] of Object.entries(v.sample)) assert.equal(changeHsb565(Number(w), h, s, b), o);
  }
});

test('P3-ANA-RANDOM-UNIQUE: MiniGame_Ana_CreateNumber @0x7a194 rand sequence and key for 600 native runs', () => {
  for (const t of fx.anaKey) {
    let i = 0;
    const key = roP3AnalogKeyFromRng((lo, hi) => { const e = t.log[i++]; assert.deepEqual([lo, hi], [e[0], e[1]]); return e[2]; });
    assert.equal(i, t.log.length);
    assert.deepEqual(key, t.key);
  }
});

/* ------------------------------------------------- pinned native words -- */
function elf() {
  const buf = readFileSync(NATIVE);
  const phoff = buf.readUInt32LE(0x1c); const phnum = buf.readUInt16LE(0x2c); const phent = buf.readUInt16LE(0x2a);
  const segs = [];
  for (let i = 0; i < phnum; i += 1) {
    const o = phoff + i * phent;
    if (buf.readUInt32LE(o) === 1) segs.push({ off: buf.readUInt32LE(o + 4), va: buf.readUInt32LE(o + 8), sz: buf.readUInt32LE(o + 16) });
  }
  const at = (va) => { const s = segs.find((g) => va >= g.va && va < g.va + g.sz); return s.off + va - s.va; };
  return { word: (va) => buf.readUInt32LE(at(va)), byte: (va) => buf[at(va)], s16: (va) => buf.readInt16LE(at(va)) };
}

test('pinned words: PUZ_GROUP seven rows + UM_Rand(0,6); Ana tables; DIM 0x3c; touch bank 0xb', requiresNative, () => {
  const { word, byte, s16 } = elf();
  assert.equal(word(0x7e4b0), 0xe3a01006, 'mov r1,#6 → UM_Rand(0,6)');
  for (let r = 0; r < 7; r += 1) assert.deepEqual(Array.from({ length: 9 }, (_, i) => byte(0xa04cc + 9 * r + i)), [...N.PUZ_GROUP[r]]);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((i) => s16(0xa8150 + 2 * i)), [...N.ANALOG_Y], '_iAnalog_Y (GOT+0xc80 → 0xa8150)');
  assert.deepEqual([0, 1, 2].map((i) => s16(0xa8148 + 2 * i)), [...N.ANALOG_SELX]);
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => s16(0xa816c + 2 * i)), [...N.LIGHT_X]);
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => s16(0xa8178 + 2 * i)), [...N.LIGHT_Y]);
  assert.deepEqual([0, 1, 2, 3].map((i) => s16(0xa8184 + 2 * i)), [...N.DIGIT_X]);
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => s16(0xa818c + 2 * i)), [...N.DIGIT_Y]);
  assert.equal(word(0x7de84), 0xe3a0c03c, 'MiniGame_Render dim: mov ip,#0x3c (60 %)');
  assert.equal(word(0x7ade8), 0x13a0700b, 'DrawPopUp: movne r7,#0xb (touch bank)');
});

/* ------------------------------------------------- host input seam ------ */
test('P3-MINI-KEY-LATCH: MiniGame_KeyPressed latches only while NOKEY; the frame KeyProc consumes it; release clears', () => {
  let s = createMiniGame(13, { nowMs: 0, texts });
  s = miniFrame(miniKeyPressed(s, KEY.OK), 50).state;            // intro closes
  assert.equal(s.popup, 'play');
  s = miniKeyPressed(s, KEY.DOWN); s = miniKeyPressed(s, KEY.DOWN); // two keys before one frame
  s = miniFrame(s, 100).state;
  assert.equal(s.cursor, 1, 'only the first latched key survives (0x7d758 streq)');
  s = miniKeyPressed(s, 0x37);                                     // a key Ana ignores is still consumed (0x7d8b4)
  s = miniFrame(s, 150).state;
  assert.equal(s.keyCode, N.NOKEY);
  let i = miniFrame(miniKeyPressed(createMiniGame(13, { nowMs: 0 }), KEY.UP), 50).state; // non-gate key on the intro
  assert.equal(i.keyCode, KEY.UP, 'PopKeyProc returns 0 and KeyProc exits WITHOUT clearing the latch (0x7d7bc)');
  i = miniFrame(miniKeyPressed(i, KEY.OK), 100).state;
  assert.equal(i.popup, 'intro', 'the stuck key blocks the OK until a release');
  i = miniFrame(miniKeyPressed(miniKeyReleased(i), KEY.OK), 150).state;
  assert.equal(i.popup, 'play');
});

test('P3-MINI-KEY-LATCH: slots 6/7 bypass the latch — Press_KeyProc runs at the KeyPressed instant', () => {
  let s = miniKeyPressed(createMiniGame(6, { nowMs: 0 }), KEY.OK, 10);
  assert.equal(s.popup, 'play'); assert.equal(s.timer.paused, false); assert.equal(s.timer.startMs, 10);
  s = miniKeyPressed(s, KEY.OK, 20); s = miniKeyPressed(s, KEY.OK, 30);
  assert.equal(s.gauge, 12, 'two presses inside one frame both count');
});

test('P3-MINI-TOUCH: a tap is consumed by the next frame\'s checkTouchPoint; popup taps release + inject OK', () => {
  let s = createMiniGame(0, { answer: [1, 2, 3, 4], nowMs: 0 });
  s = miniFrame(miniTouch(miniKeyPressed(s, KEY.UP), -1), 50).state;
  assert.equal(s.popup, 'play', 'KeyReleased clears the stuck UP, KeyPressed(−5) closes the intro');
  s = miniFrame(miniTouch(s, 15003), 100).state;
  assert.deepEqual([s.cursor, s.cells[3], s.count], [3, 1, 1], 'zone 3: cursor := 3, armed := 0, OK toggles');
  let n = 0; const d = stepMiniGame(createMiniGame(4, { rng: (lo, hi) => lo + (n++ % (hi - lo + 1)) }), KEY.OK).state;
  const t = miniFrame(miniTouch(d, 15002), 50).state;
  assert.deepEqual([t.input[5], t.input[6]], [2, 0], 'Digi taps n≤5 fall into the Light arm: halfword write at gState+0x18');
});

/* ---------------------------------------------- pixels, backdrop, clock -- */
import { inflateSync } from 'node:zlib';
import { paintRoP3Minigame, describeRoP3MinigameDraw } from '../src/render/rop3/minigame.js';

const manifest3 = JSON.parse(readFileSync(resolve(ROOT, 'public/assets3/manifest.json'), 'utf8'));
function decodePng(raw) {
  const w = raw.readUInt32BE(16), h = raw.readUInt32BE(20); assert.deepEqual([raw[24], raw[25]], [8, 6]);
  const idat = []; let o = 8;
  while (o < raw.length) { const n = raw.readUInt32BE(o), t = raw.subarray(o + 4, o + 8).toString(); if (t === 'IDAT') idat.push(raw.subarray(o + 8, o + 8 + n)); o += 12 + n; if (t === 'IEND') break; }
  const d = inflateSync(Buffer.concat(idat)), st = w * 4, px = new Uint8ClampedArray(w * h * 4); let p = 0;
  for (let y = 0; y < h; y += 1) {
    const f = d[p++];
    for (let x = 0; x < st; x += 1) {
      const i = y * st + x, a = x >= 4 ? px[i - 4] : 0, b = y ? px[i - st] : 0, c = x >= 4 && y ? px[i - st - 4] : 0; let r = d[p++];
      if (f === 1) r += a; else if (f === 2) r += b; else if (f === 3) r += (a + b) >> 1;
      else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); r += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[i] = r & 0xff;
    }
  }
  return { width: w, height: h, px };
}
const stagedChild = (name, c) => {
  const rec = manifest3.records.find((r) => r.name === name), im = manifest3.images.find((i) => i.id === rec.imageIds[c]);
  return decodePng(readFileSync(resolve(ROOT, 'public', im.src.slice(1))));
};
function raster565(words, W = 240, H = 400) {
  const up5 = (v) => (v << 3) | (v >> 2), up6 = (v) => (v << 2) | (v >> 4), data = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i += 1) { const w = words[i]; data.set([up5(w >> 11), up6((w >> 5) & 0x3f), up5(w & 0x1f), 255], i * 4); }
  return {
    canvas: { width: W, height: H }, save() {}, restore() {}, globalAlpha: 1,
    getImageData(x, y, w, h) { const out = new Uint8ClampedArray(w * h * 4); for (let yy = 0; yy < h; yy += 1) for (let xx = 0; xx < w; xx += 1) { const sx = x + xx, sy = y + yy; if (sx >= 0 && sy >= 0 && sx < W && sy < H) out.set(data.subarray((sy * W + sx) * 4, (sy * W + sx) * 4 + 4), (yy * w + xx) * 4); } return { width: w, height: h, data: out }; },
    putImageData(img, x, y) { for (let yy = 0; yy < img.height; yy += 1) for (let xx = 0; xx < img.width; xx += 1) { const sx = x + xx, sy = y + yy; if (sx >= 0 && sy >= 0 && sx < W && sy < H) data.set(img.data.subarray((yy * img.width + xx) * 4, (yy * img.width + xx) * 4 + 4), (sy * W + sx) * 4); } },
    fillStyle: '#000000',
    fillRect(x, y, w, h) {
      const n = Number.parseInt(String(this.fillStyle).slice(1), 16), wd = (((n >> 19) & 31) << 11) | (((n >> 10) & 63) << 5) | ((n >> 3) & 31);
      for (let yy = y; yy < y + h; yy += 1) for (let xx = x; xx < x + w; xx += 1) if (xx >= 0 && yy >= 0 && xx < W && yy < H) data.set([up5(wd >> 11), up6((wd >> 5) & 0x3f), up5(wd & 0x1f), 255], (yy * W + xx) * 4);
    },
    drawImage() { throw new Error('pixel leaves never fall back to drawImage'); },
    bytes() { const o = Buffer.alloc(W * H * 2); for (let i = 0; i < W * H; i += 1) o.writeUInt16LE(((data[i * 4] >> 3) << 11) | ((data[i * 4 + 1] >> 2) << 5) | (data[i * 4 + 2] >> 3), i * 2); return o; },
  };
}
function seedWords(seed, n = 240 * 400) { // the CPU tool's LCG seed framebuffer
  const out = new Uint16Array(n); let x = seed >>> 0;
  for (let i = 0; i < n; i += 1) { x = (Math.imul(x, 1103515245) + 12345) >>> 0; out[i] = x >>> 16; }
  return out;
}

test('P3-MINI-EFFECT-PIXELS: every GM_DrawEffect(Clip) leaf the minigames emit (97 shapes, HSB included) is pixel-exact vs the ORIGINAL on a 565 framebuffer', () => {
  const cases = JSON.parse(readFileSync(resolve(ROOT, 'tests/fixtures/rop3-parity-minigames/effect-cases.json'), 'utf8')).cases;
  const nat = JSON.parse(readFileSync(resolve(ROOT, 'tests/fixtures/rop3-parity-minigames/effect-native.json'), 'utf8'));
  assert.equal(nat.results.length, cases.length);
  const words = seedWords(nat.seed);
  assert.equal(createHash('sha256').update(Buffer.from(words.buffer)).digest('hex'), nat.seedSha256, 'seed framebuffer is the one the native run used');
  const imgs = new Map(); const img = (src, c) => { const k = `${src}:${c}`; if (!imgs.has(k)) imgs.set(k, stagedChild(src, c)); return imgs.get(k); };
  let bad = 0; const fails = [];
  cases.forEach((cs, i) => {
    const ctx = raster565(words);
    const { slot: _s, hsb, ...op } = cs;
    const draws = [...(hsb ? [{ k: 'hsb', src: cs.src, c: cs.c, h: hsb[0], s: hsb[1], b: hsb[2] }] : []), op];
    const assets = { images: { [cs.src]: Object.assign([], { [cs.c]: img(cs.src, cs.c) }) } };
    paintRoP3Minigame(ctx, { kind: 'rop3-minigame', slot: cs.slot, draws }, assets, { makeTemp: () => null });
    const got = createHash('sha256').update(ctx.bytes()).digest('hex');
    const ctx2 = raster565(words); paintRoP3Minigame(ctx2, { kind: 'rop3-minigame', slot: cs.slot, draws }, assets, { makeTemp: () => null, batch: false });
    assert.equal(createHash('sha256').update(ctx2.bytes()).digest('hex'), got, 'batched frame == per-leaf readback');
    if (got !== nat.results[i].sha256) { bad += 1; if (fails.length < 6) fails.push(`${cs.src}[${cs.c}] ${cs.k} mir${cs.mir} rot${cs.rot} blend${cs.blend} a${cs.alpha255} hsb${hsb}`); }
  });
  assert.equal(bad, 0, `effect pixel mismatches:\n${fails.join('\n')}`);
});

import { createBitmapFont } from '../src/render/font.js';

test('P3-MINI-POPUP-TEXT-PIXELS: every DrawPopUp title/body string (HF_DrawTextOutlineH2 / HF_DrawTextAnchorH2, touch bank) is pixel-exact vs the ORIGINAL', () => {
  const fxp = JSON.parse(readFileSync(resolve(ROOT, 'tests/fixtures/rop3-parity-minigames/effect-cases.json'), 'utf8')).texts;
  const nat = JSON.parse(readFileSync(resolve(ROOT, 'tests/fixtures/rop3-parity-minigames/text-native.json'), 'utf8'));
  assert.equal(nat.results.length, fxp.length);
  const font = createBitmapFont(JSON.parse(readFileSync(resolve(ROOT, 'public/assets3/font-glyphs.json'), 'utf8')));
  const assets = { font: { font }, texts: { 't/T_MINI': banks[4], 't/T_TOUCH_MINI': banks[11] } };
  const words = seedWords(nat.seed); const fails = [];
  fxp.forEach((cs, i) => {
    const ctx = raster565(words);
    const { color, slot, popup, ...op } = cs;
    paintRoP3Minigame(ctx, { kind: 'rop3-minigame', slot, draws: [{ k: 'color', rgb: color }, op] }, assets, { makeTemp: () => null });
    const ctx2 = raster565(words); paintRoP3Minigame(ctx2, { kind: 'rop3-minigame', slot, draws: [{ k: 'color', rgb: color }, op] }, assets, { makeTemp: () => null, batch: false });
    assert.equal(createHash('sha256').update(ctx2.bytes()).digest('hex'), createHash('sha256').update(ctx.bytes()).digest('hex'), 'batched == unbatched');
    if (createHash('sha256').update(ctx.bytes()).digest('hex') !== nat.results[i].sha256) fails.push(`slot ${slot} ${popup} ${op.k} [${op.text}] ${JSON.stringify(banks[op.text[0]][op.text[1]])}`);
  });
  assert.deepEqual(fails, []);
});

test('P3-MINI-DOUBLE-BACKDROP: rooms 3/0xd/0x30 load GM_LoadDoubleImage (row + mirrored row, 2W wide) and the painter draws exactly that', requiresNative, () => {
  const { word } = elf();
  assert.equal(word(0x76fe8), 0xe3540003, 'Map_loadMapImage: cmp r4,#3'); assert.equal(word(0x76fec), 0x1354000d, 'cmpne r4,#0xd');
  assert.equal(word(0x77054), 0xe3540030, 'cmp r4,#0x30 -> GM_LoadDoubleImage'); assert.equal(word(0x77004) >>> 24, 0xeb, 'bl GM_LoadDoubleImage');
  assert.equal(word(0x5c374), 0xe5621001, 'GM_LoadDoubleImageResID: strb r1,[r2,#-1]! (the reversed second half)');
  const fxd = JSON.parse(readFileSync(resolve(ROOT, 'tests/fixtures/rop3-parity-minigames/double-image.json'), 'utf8')).double;
  for (const r of fxd) {
    const raw = readFileSync(resolve(ROOT, '.analysis/rop3/analysis/records', r.file));
    assert.equal(createHash('sha256').update(raw).digest('hex'), r.recordSha256);
    const W = raw.readUInt16LE(2), H = raw.readUInt16LE(4), off = 6 + 2 * raw[1];
    const pal = Array.from({ length: raw[1] }, (_, i) => raw.readUInt16LE(6 + 2 * i));
    const dbl = Buffer.alloc(2 * W * H);
    for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const v = raw[off + y * W + x]; dbl[y * 2 * W + x] = v; dbl[y * 2 * W + 2 * W - 1 - x] = v; }
    assert.equal(createHash('sha256').update(dbl).digest('hex'), r.indexSha256, `${r.name}: row + mirrored row == the original's buffer`);
    // painter: the 2W image centred at (ox, oy) anchor 0x12, second half mirrored
    const img = stagedChild(r.name, 0);
    const fb = new Uint16Array(240 * 400); let T = { tx: 0, ty: 0, sx: 1 };
    const ctx = { canvas: { width: 240, height: 400 }, save() { this._s = { ...T }; }, restore() { T = this._s; }, globalAlpha: 1,
      translate(x, y) { T.tx += x * 1; T.ty += y; }, scale(sx) { T.sx *= sx; }, fillRect() {},
      drawImage(im, x, y) {
        for (let v = 0; v < im.height; v += 1) for (let u = 0; u < im.width; u += 1) {
          const i = (v * im.width + u) * 4; if (!im.px[i + 3]) continue;
          const dx = T.sx > 0 ? T.tx + x + u : T.tx - 1 - (x + u), dy = T.ty + y + v;
          if (dx >= 0 && dy >= 0 && dx < 240 && dy < 400) fb[dy * 240 + dx] = ((im.px[i] >> 3) << 11) | ((im.px[i + 1] >> 2) << 5) | (im.px[i + 2] >> 3);
        }
      } };
    paintRoP3Minigame(ctx, { kind: 'rop3-minigame', slot: 1, roomImage: r.name, roomDouble: true, draws: [{ k: 'img', src: 'room', c: 0, x: 120, y: 200, anchor: 0x12 }] }, { images: { [r.name]: [img] } }, { makeTemp: () => null });
    let bad = 0; const left = 120 - W, top = 200 - (H >> 1);
    for (let y = 0; y < H; y += 1) for (let x = 0; x < 2 * W; x += 1) {
      const dx = left + x, dy = top + y; if (dx < 0 || dx >= 240 || dy < 0 || dy >= 400) continue;
      const wd = pal[dbl[y * 2 * W + x]]; if (wd === 0 || wd === 0xf81f) continue;
      if (fb[dy * 240 + dx] !== wd) bad += 1;
    }
    assert.equal(bad, 0, `${r.name}: painted double backdrop pixels`);
  }
});

test('P3-MINI-WALL-CLOCK: MiniGame_TimerSet/TimerPause and GameFrame_drawTimer read MC_knlCurrentTime; the host accrues real elapsed ms', requiresNative, () => {
  const { word } = elf();
  const bl = (at, target) => { const w = word(at); assert.equal(w >>> 24, 0xeb); assert.equal((at + 8 + (((w & 0xffffff) << 8) >> 6)) >>> 0, target, `bl @${at.toString(16)}`); };
  bl(0x7919c, 0x938e4); bl(0x79134, 0x938e4); bl(0x79144, 0x938e4);
  const app = readFileSync(resolve(ROOT, 'src/app.js'), 'utf8');
  assert.match(app, /const miniDt = hasWall \? wallDt : rawDt;/, 'the minigame ctx clock takes MC_knlCurrentTime; its own pump never takes the room show anchor');
  assert.match(app, /rop3Mini\.wallPendingMs = \(rop3Mini\.wallPendingMs \?\? 0\) \+ miniDt/, 'the pump feeds the native wall delta');
  assert.match(app, /rop3Mini\.clockMs \+= wallMs;/, 'the mini frame advances by the real elapsed ms (not +50)');
  assert.match(app, /rop3Session\.minigameAdvanceClock\(sliceWallMs\)/, 'the room clock under the minigame accrues the room frame slice');
});

test('P3-ROOM-WALL-CLOCK: GameFrame chapter/R timers read MC_knlCurrentTime; the room-idle VM tick gets the slice\'s real ms', requiresNative, () => {
  const { word } = elf();
  const bl = (at) => { const w = word(at); assert.equal(w >>> 24, 0xeb); assert.equal((at + 8 + (((w & 0xffffff) << 8) >> 6)) >>> 0, 0x938e4, `bl MC_knlCurrentTime @${at.toString(16)}`); };
  for (const at of [0x50110, 0x50120, 0x501c4, 0x51c70, 0x51c9c, 0x4fe18, 0x4fe28, 0x4fe7c]) bl(at); // TimerPause/TimerOn/drawTimer/RTimerPause/RTimerOn
  const app = readFileSync(resolve(ROOT, 'src/app.js'), 'utf8');
  assert.match(app, /rop3RoomWallPendingMs = \(rop3RoomWallPendingMs \?\? [^\n]*\) \+ wallDt/, 'the pump accrues the native wall delta');
  assert.match(app, /const sliceWallMs = pendingMs === null \? 50 : Math\.floor\(pendingMs\)/, 'integer ms (MC_knlCurrentTime), the fraction carries');
  assert.match(app, /rop3RoomWallPendingMs = undefined;/, 'consumed every slice (paused waits are never charged later)');
  assert.match(app, /rop3\.session\.tick\(sliceWallMs\)/, 'the room-idle tick advances the VM clock by the real ms');
});

test('P3-SELECT-PLAYTIME-WALL-CLOCK: the select countdown and the play clock read MC_knlCurrentTime; both accrue real whole ms', requiresNative, () => {
  const { word } = elf();
  const bl = (at) => { const w = word(at); assert.equal(w >>> 24, 0xeb); assert.equal((at + 8 + (((w & 0xffffff) << 8) >> 6)) >>> 0, 0x938e4, `bl MC_knlCurrentTime @${at.toString(16)}`); };
  for (const at of [0x428c8, 0x428e4, 0x42a1c, 0x48ec0, 0x48eec]) bl(at); // EventMgr_STimerPause/On, drawSTimer
  for (const at of [0x4fcc4, 0x4fd04, 0x4fd3c]) bl(at);                   // GameFrame_PlaytimePause/Start
  const app = readFileSync(resolve(ROOT, 'src/app.js'), 'utf8');
  assert.match(app, /const playMs = Math\.floor\(playPend\); rop3PlayWallPendingMs = playPend - playMs;/, 'integer ms, fraction carried');
});

test('P3-SELECT-DRAW-CLOCK: production select frames accrue the STimer draw interval, not the pump slice', async () => {
  // Native EventMgr_drawSTimer @0x48ec0-0x48f18 samples MC_knlCurrentTime and
  // accrues elapsed = bank + now - start from the CURRENT draw (bl pins in
  // P3-SELECT-PLAYTIME-WALL-CLOCK above). This behavioral check drives the
  // production host slice (rop3GameSlice extracted from src/app.js) with a
  // slow second draw: key 990, pumps 1000/1050, draws 1010/1101 must accrue
  // 20 then 111 ms. Charging the 50 ms pump slice instead gives 20/70 ms.
  const vm = await import('node:vm');
  const { createRequire } = await import('node:module');
  const { RoP3GameSession } = await import('../src/game/rop3/vm-rop3.js');
  const { ROP3_PACK } = await import('../src/game/registry.js');
  const { createRoP3SelectAdapter } = await import('../src/ui/rop3/select.js');
  const { parse } = createRequire(import.meta.resolve('eslint'))('espree');
  const appSrc = readFileSync(resolve(ROOT, 'src/app.js'), 'utf8');
  const ast = parse(appSrc, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  let fnSlice = null;
  const seamSnippets = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'VariableDeclarator' && node.id?.name === 'rop3Session') {
      for (const p of node.init.properties) {
        if (p.key?.name && p.key.name.startsWith('select')) seamSnippets.push(appSrc.slice(...p.range));
      }
    }
    if (node.type === 'FunctionDeclaration' && node.id?.name === 'rop3GameSlice') fnSlice = appSrc.slice(...node.range);
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  walk(ast);
  assert.ok(fnSlice, 'rop3GameSlice found in app.js');
  const hex = '5a0a012c2d2e01'; // op90 10 s, the shipped ms/SCR_M_01 shape
  const map = {
    id: 0, imageId: 0, doors: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: hex.length / 2, hex }] },
    strings: { count: 0, entries: [] },
  };
  const session = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  session.enterMap(0);
  assert.equal(session.wait, 'select');
  const wall = { now: 990 };
  const seamCtx = vm.createContext({
    rop3: { session }, canvas: { dataset: {} }, rop3StimerImage: () => null,
    rop3Shell: { menu: null, leaf: null }, rop3OpenGameMenu: () => 'menu',
  });
  vm.runInContext(`globalThis.sessionSeam = { ${seamSnippets.join(',\n')} };`, seamCtx);
  const adapter = createRoP3SelectAdapter({
    publish: () => {}, session: seamCtx.sessionSeam, now: () => wall.now,
    deviceSize: () => ({ W: 240, H: 400 }), deviceCenter: () => ({ CX: 120, CY: 200 }),
    selectM: () => 20,
  });
  adapter.mount();
  const noop = () => {};
  const sandbox = {
    rop3: { session, stepMainFrame: noop, prepareDialogueFaces: async () => {}, paintBattleFrame: noop },
    canvas: { dataset: {} }, rop3SliceBusy: false, rop3GameStarted: true,
    rop3Shell: { front: null, collection: null, titleLeaf: null, leaf: null, menu: null },
    rop3Host: { select: { paint: (ms, now) => adapter.paint(ms, now) }, audio: { poll: noop }, saves: {} },
    rop3SelectFrameNo: 0, rop3RoomWallPendingMs: undefined, rop3RoomWallFracMs: 0,
    rop3PlayWallPendingMs: 0, rop3Fx: {}, rop3PumpWallLastMs: null, rop3PumpLastTs: 0,
    rop3WallNow: () => wall.now, rop3PaintRoomAndDialogue: async () => {},
    syncRoP3SelectMount: noop, publishRoP3VmState: noop, rop3PaintWaitOverlays: noop,
    rop3PublishWorld3Dispatch: noop, drainRoP3Audio: noop,
    rop3ConsumeMainMenuHandoff: () => false, rop3FinishWorldDispatchJournal: noop,
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(`${fnSlice}\nglobalThis.slice = rop3GameSlice;`, ctx);
  wall.now = 990;
  adapter.handleKey('down');
  const pumps = [1000, 1050];
  const draws = [1010, 1101];
  let lastPump = pumps[0] - 50;
  for (let i = 0; i < pumps.length; i++) {
    const wallDt = pumps[i] - lastPump;
    sandbox.rop3RoomWallPendingMs = wallDt;
    sandbox.rop3PlayWallPendingMs += wallDt;
    sandbox.rop3PumpWallLastMs = pumps[i];
    lastPump = pumps[i];
    wall.now = draws[i];
    await ctx.slice();
    assert.equal(sandbox.canvas.dataset.rop3HostError, undefined);
  }
  assert.equal(session.select.timerElapsedMs, 111, 'slow draw accrues 1101 - 990 = 111 ms, not 70');
  assert.equal(session.select.displaySeconds, 9);
  assert.equal(session.select.closePhase, 0);
});

import { parseSpriteRecord3 } from '../src/render/rop3/sprite.js';
test('P3-MINI-SPRITE-PIXELS: every Press/Release SP_drawSprite(s/SPR_MINI_06_1) cell (action 0: 4, action 1: 25) is pixel-exact vs the ORIGINAL', () => {
  const cases = JSON.parse(readFileSync(resolve(ROOT, 'tests/fixtures/rop3-parity-minigames/effect-cases.json'), 'utf8')).sprites;
  const nat = JSON.parse(readFileSync(resolve(ROOT, 'tests/fixtures/rop3-parity-minigames/sprite-native.json'), 'utf8'));
  assert.equal(cases.length, 29); assert.equal(nat.results.length, cases.length);
  const sj = JSON.parse(readFileSync(resolve(ROOT, 'public/assets3/sprites.json'), 'utf8'));
  const raw = sj.sprites.find((x) => x.name === 's/SPR_MINI_06_1' && x.payloadHex);
  const rec = parseSpriteRecord3(Uint8Array.from(raw.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), raw.name);
  const n = manifest3.records.find((r) => r.name === 'i/MGR_MINI_06_1').imageIds.length;
  const cells = Array.from({ length: n }, (_, c) => stagedChild('i/MGR_MINI_06_1', c));
  const words = seedWords(nat.seed); const fails = [];
  cases.forEach((cs, i) => {
    assert.equal(cs.frame, nat.results[i].ret, 'SP_drawSprite returns the drawn (clamped) cell');
    const ctx = raster565(words);
    const { slot, ...op } = cs;
    const sa = { sprites: { 's/SPR_MINI_06_1': rec }, spriteImages: { 's/SPR_MINI_06_1': cells } };
    paintRoP3Minigame(ctx, { kind: 'rop3-minigame', slot, draws: [op] }, sa, { makeTemp: () => null });
    const ctx2 = raster565(words); paintRoP3Minigame(ctx2, { kind: 'rop3-minigame', slot, draws: [op] }, sa, { makeTemp: () => null, batch: false });
    assert.equal(createHash('sha256').update(ctx2.bytes()).digest('hex'), createHash('sha256').update(ctx.bytes()).digest('hex'), 'batched == unbatched');
    if (createHash('sha256').update(ctx.bytes()).digest('hex') !== nat.results[i].sha256) fails.push(`a${op.a} f${op.frame}`);
  });
  assert.deepEqual(fails, []);
});

test('P3-STAGED-IMAGES: every staged rgb565-indexed PNG equals the ORIGINAL GM_LoadImageResID + plain GM_DrawEffect output', () => {
  const v = JSON.parse(readFileSync(resolve(ROOT, 'tests/fixtures/rop3-parity-minigames/image-native.json'), 'utf8'));
  const ids = manifest3.images.filter((i) => i.format === 'rgb565-indexed').map((i) => i.id);
  assert.equal(v.checked, ids.length, 'all indexed images were run natively');
  assert.equal(v.imagesSha256, createHash('sha256').update(ids.join('')).digest('hex'), 'the vectors cover THIS staging (re-run --images after restaging)');
  assert.deepEqual(v.mismatching_images, [], 'decoded index/palette/transparency == the staged RGBA (565 words)');
  assert.ok(v.drawn > 6e6, `${v.drawn} native pixels drawn`);
});
