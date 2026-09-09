/** Pack-3 TIMER HUD proof — the countdown strip GameFrame_drawTimer @0x5129c
 *  paints (paint block @0x51430, bank `i/MGR_TIMER` = `_cTimerImage @0xbcbb0`
 *  GOT+0x5d4) is BUILT and CALLED in the port: `src/render/rop3/timerhud.js`
 *  (plan + paint, every value with its address) and the seam
 *  `describeChapterClock`/`paintChapterClock` in `src/render/rop3/hud.js`.
 *
 *  Proven here at the native 240x400 AND a second live size (320x480):
 *  the 8 MM:SS:CC cells land on the LIVE anchors (x = CX-0x22 with the
 *  +T/+7 advance chain @0x515a0/@0x518f8, y = the Map_getDPY @0x72408 value
 *  the reader passes), each digit is byte-exact the strip child cropped at
 *  cell*(W/11) (@0x51560 magic 0x2e8ba2e9: 99/11 = 9; colon = cell 10,
 *  crop 90 @0x51830-4), a known time renders the right digits, the alarm
 *  state flips strictly at tickSecs*1000 (> only @0x5134c-@0x51364) and
 *  agrees with the VM poll's own firing line, the strip is HIDDEN for the
 *  silent style-0 clock / unarmed clock / EventMgr-owned frames (dialogue,
 *  select, popup) and VISIBLE through the minigame PLAY frame (the block is
 *  above the @0x51330 arg gate), the expiry handoff (bit 44 + TimerOff +
 *  checkAndDoEvent(255,3)) still fires — then the strip disappears.
 *  A blank canvas scores 0; missing bank/children fail closed BY NAME.
 *  Images are NEVER opened/attached: dimensions, sha256 and pixel counts
 *  decoded straight from the served PNG bytes (independent zlib oracle,
 *  same pattern as tests/rop3-select-paint-clock.test.js).
 *
 *  Run individually: `node --test tests/rop3-timer-hud-built.test.js`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { getSwitchEventRop3 } from '../src/game/rop3/state3.js';
import {
  ROP3_TIMER_HUD,
  rop3ClockDigits,
  rop3ClockStripRead,
  planRoP3TimerHud,
  paintRoP3TimerHud,
} from '../src/render/rop3/timerhud.js';
import * as rop3Hud from '../src/render/rop3/hud.js';
import { describeChapterClock, paintChapterClock } from '../src/render/rop3/hud.js';
import { rop3BlendTableValue as blendTable, rop3Expand565 } from '../src/render/rop3/prim565.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');

/* ---------------- served-record oracle (manifest + PNG bytes) ---------------- */

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'manifest.json'), 'utf8'));
const timerRec = manifest.records.find((r) => r.name === ROP3_TIMER_HUD.record) ?? { imageIds: [] };

function servedChild(idx) {
  const entry = manifest.images.find((e) => e.id === timerRec.imageIds[idx]);
  assert.ok(entry, `manifest images entry for child ${idx}`);
  const file = path.join(ROOT, 'public', entry.src.replace(/^\/+/, ''));
  const raw = fs.readFileSync(file);
  const sha = createHash('sha256').update(raw).digest('hex');
  assert.equal(sha, entry.sha256, `served PNG child ${idx} sha256 matches`);
  return decodePngRgba(raw);
}

function decodePngRgba(raw) {
  assert.equal(raw.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  const w = raw.readUInt32BE(16);
  const h = raw.readUInt32BE(20);
  assert.equal(raw[24], 8);
  assert.equal(raw[25], 6);
  const idat = [];
  let offset = 8;
  while (offset < raw.length) {
    const len = raw.readUInt32BE(offset);
    const type = raw.subarray(offset + 4, offset + 8).toString();
    if (type === 'IDAT') idat.push(raw.subarray(offset + 8, offset + 8 + len));
    offset += 12 + len;
    if (type === 'IEND') break;
  }
  const data = zlib.inflateSync(Buffer.concat(idat));
  const stride = w * 4;
  const px = new Uint8ClampedArray(w * h * 4);
  let pos = 0;
  for (let y = 0; y < h; y += 1) {
    const filter = data[pos++];
    for (let x = 0; x < stride; x += 1) {
      const i = y * stride + x;
      const a = x >= 4 ? px[i - 4] : 0;
      const b = y > 0 ? px[i - stride] : 0;
      const c = x >= 4 && y > 0 ? px[i - stride - 4] : 0;
      let recon = data[pos++];
      if (filter === 1) recon = (recon + a) & 0xff;
      else if (filter === 2) recon = (recon + b) & 0xff;
      else if (filter === 3) recon = (recon + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        recon = (recon + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 0xff;
      } else assert.equal(filter, 0);
      px[i] = recon;
    }
  }
  return { width: w, height: h, px };
}

/* Lazy once — proven INSIDE the first test (a top-level throw would kill the file). */
let PLATE = null;
let STRIP = null;
test('served record: i/MGR_TIMER is manifest rec 110 with the two blitted children (50x21 plate + 99x14 strip)', () => {
  assert.ok(manifest.records.some((r) => r.name === ROP3_TIMER_HUD.record), 'i/MGR_TIMER is in the pack-3 manifest');
  assert.equal(timerRec.index, ROP3_TIMER_HUD.recordIndex, 'record index matches the pinned table');
  assert.equal(timerRec.sha256, 'ae9b50fcd30ed5cf4d1dbf077d9d7427b51c91fdd7f13ee7a87c5f2ba35c52bf', 'record sha256 pinned');
  assert.equal(timerRec.imageIds.length, 2, 'the poll blits a 2-child record: plate + strip');
  PLATE = servedChild(0);
  STRIP = servedChild(1);
  assert.deepEqual([PLATE.width, PLATE.height], [50, 21], 'served plate is the 50x21 child');
  assert.deepEqual([STRIP.width, STRIP.height], [99, 14], 'served strip is the 99x14 child');
  assert.equal(STRIP.width % ROP3_TIMER_HUD.cells, 0, `strip divides into ${ROP3_TIMER_HUD.cells} cells (T=${STRIP.width / ROP3_TIMER_HUD.cells} — the @0x51560 magic /11)`);
});

/* ---------------- software canvas (measures LANDED pixels) ---------------- */

function makeCanvas(W, H) {
  const px = new Uint8ClampedArray(W * H * 4);
  // [p3-G2] transform state (translate/scale) + save/restore: the plate's
  // SECOND GM_DrawEffect pass runs with desc+0x14 = 8 (H-mirror, @0x514ec-
  // @0x514f0) through ctx.translate+scale, exactly like the room narrow-mirror
  // path. move-back-means: an identity-only sink cannot model that pass —
  // @0x51520 str #9,[sp,#0x30] pairs with the mirror word, not a plain blit.
  const state = { alpha: 1, a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  const stack = [];
  const sink = {
    px, W, H,
    canvas: { width: W, height: H },
    get globalAlpha() { return state.alpha; },
    set globalAlpha(v) { state.alpha = v; },
    save() { stack.push({ ...state }); },
    restore() { const s = stack.pop(); if (s) Object.assign(state, s); },
    translate(tx, ty) { state.e += tx * state.a + ty * state.c; state.f += tx * state.b + ty * state.d; },
    scale(sx, sy) { state.a *= sx; state.b *= sy; state.c *= sx; state.d *= sy; },
    fillRect(x, y, w, h) {
      const r = parseInt(String(this.fillStyle).slice(1, 3), 16);
      const g = parseInt(String(this.fillStyle).slice(3, 5), 16);
      const b = parseInt(String(this.fillStyle).slice(5, 7), 16);
      for (let row = 0; row < h; row += 1) {
        const yy = Math.round(y + row);
        if (yy < 0 || yy >= H) continue;
        for (let col = 0; col < w; col += 1) {
          const xx = Math.round(x + col);
          if (xx < 0 || xx >= W) continue;
          const d = (yy * W + xx) * 4;
          px[d] = r; px[d + 1] = g; px[d + 2] = b; px[d + 3] = 255;
        }
      }
    },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row += 1) {
        for (let col = 0; col < w; col += 1) {
          const sx = x + col; const sy = y + row;
          if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue;
          const s = (sy * W + sx) * 4; const d = (row * w + col) * 4;
          data[d] = px[s]; data[d + 1] = px[s + 1]; data[d + 2] = px[s + 2]; data[d + 3] = px[s + 3];
        }
      }
      return { width: w, height: h, data };
    },
    putImageData(img, x, y) {
      const w = img.width; const h = img.height;
      for (let row = 0; row < h; row += 1) {
        for (let col = 0; col < w; col += 1) {
          const dx = x + col; const dy = y + row;
          if (dx < 0 || dy < 0 || dx >= W || dy >= H) continue;
          const s = (row * w + col) * 4; const d = (dy * W + dx) * 4;
          px[d] = img.data[s]; px[d + 1] = img.data[s + 1]; px[d + 2] = img.data[s + 2]; px[d + 3] = img.data[s + 3];
        }
      }
    },
    drawImage(img, ...a) {
      let sx = 0; let sy = 0; let sw = img.width; let sh = img.height; let dx; let dy; let dw; let dh;
      if (a.length === 2) [dx, dy] = a;
      else if (a.length === 4) { sx = 0; sy = 0; [dx, dy, dw, dh] = a; }
      else if (a.length === 8) [sx, sy, sw, sh, dx, dy, dw, dh] = a;
      else throw new Error(`canvas sink: unsupported drawImage(${a.length})`);
      dw = dw ?? img.width; dh = dh ?? img.height;
      for (let row = 0; row < dh; row += 1) {
        for (let col = 0; col < dw; col += 1) {
          const ux = dx + col + 0.5;
          const uy = dy + row + 0.5;
          const xx = Math.floor(state.a * ux + state.c * uy + state.e);
          const yy = Math.floor(state.b * ux + state.d * uy + state.f);
          if (xx < 0 || xx >= W || yy < 0 || yy >= H) continue;
          const srcY = sy + Math.min(sh - 1, Math.floor((row * sh) / dh));
          const srcX = sx + Math.min(sw - 1, Math.floor((col * sw) / dw));
          const s = (srcY * img.width + srcX) * 4;
          const sa = img.px[s + 3];
          if (sa === 0) continue;
          const d = (yy * W + xx) * 4;
          px[d] = img.px[s];
          px[d + 1] = img.px[s + 1];
          px[d + 2] = img.px[s + 2];
          px[d + 3] = Math.max(px[d + 3], Math.round(sa * state.alpha));
        }
      }
    },
  };
  return sink;
}

const wordAt = (canvas, x, y) => {
  const d = (y * canvas.W + x) * 4;
  return ((canvas.px[d] >> 3) << 11) | ((canvas.px[d + 1] >> 2) << 5) | (canvas.px[d + 2] >> 3);
};
const setWord = (canvas, x, y, word) => {
  const d = (y * canvas.W + x) * 4;
  const [r, g, b] = rop3Expand565(word);
  canvas.px[d] = r; canvas.px[d + 1] = g; canvas.px[d + 2] = b; canvas.px[d + 3] = 255;
};
const fillWord = (canvas, word) => {
  const [r, g, b] = rop3Expand565(word);
  for (let i = 0; i < canvas.px.length; i += 4) {
    canvas.px[i] = r; canvas.px[i + 1] = g; canvas.px[i + 2] = b; canvas.px[i + 3] = 255;
  }
};

const countLit = (canvas) => {
  let n = 0;
  for (let i = 3; i < canvas.px.length; i += 4) if (canvas.px[i] > 0) n += 1;
  return n;
};
const boxCount = (canvas, x, y, w, h) => {
  let n = 0;
  for (let row = 0; row < h; row += 1) {
    const yy = y + row;
    if (yy < 0 || yy >= canvas.H) continue;
    for (let col = 0; col < w; col += 1) {
      const xx = x + col;
      if (xx < 0 || xx >= canvas.W) continue;
      if (canvas.px[(yy * canvas.W + xx) * 4 + 3] > 0) n += 1;
    }
  }
  return n;
};
const boxBytes = (canvas, x, y, w, h) => {
  const out = [];
  for (let row = 0; row < h; row += 1) for (let col = 0; col < w; col += 1) {
    const d = ((y + row) * canvas.W + x + col) * 4;
    out.push(canvas.px[d], canvas.px[d + 1], canvas.px[d + 2], canvas.px[d + 3]);
  }
  return out;
};
/** What the sink LANDS for one glyph box on a blank canvas: the cropped strip
 *  cell where its alpha > 0 (1:1 crop), the plate pair under the keyed
 *  transparent pixels, else blank. This is the byte-exact oracle for
 *  "the digits ARE the strip children cropped at cell*T". */
const landedCellBytes = (p, g) => {
  const out = [];
  const plate = p.plate;
  for (let row = 0; row < g.h; row += 1) {
    const yy = g.y + row;
    for (let col = 0; col < g.w; col += 1) {
      const xx = g.x + col;
      let px4 = null;
      // reverse draw order: last cell (or plate) with alpha>0 owns the pixel
      for (let i = p.glyphs.length - 1; i >= 0; i -= 1) {
        const q = p.glyphs[i];
        if (xx < q.x || xx >= q.x + q.w || yy < q.y || yy >= q.y + q.h) continue;
        const si = ((yy - q.y) * STRIP.width + q.cropX + (xx - q.x)) * 4;
        if (STRIP.px[si + 3] > 0) { px4 = [STRIP.px[si], STRIP.px[si + 1], STRIP.px[si + 2], STRIP.px[si + 3]]; break; }
      }
      if (!px4) {
        // [p3-G2] the mirrored pair under the keyed digits: pass 1 (plain,
        // 0x10/0x21) covers [CX-50..CX] verbatim, pass 2 (H-mirror, 8/9)
        // covers [CX..CX+50] source-flipped. move-back-means: both halves
        // are the SAME 50x21 child (@0x514e8/@0x5154c bl GM_DrawEffect).
        const py = yy - plate.y;
        if (py >= 0 && py < PLATE.height && xx >= plate.x - PLATE.width && xx < plate.x + PLATE.width) {
          const srcX = xx < plate.x ? xx - (plate.x - PLATE.width) : (plate.x + PLATE.width - 1) - xx;
          const pi = (py * PLATE.width + srcX) * 4;
          if (PLATE.px[pi + 3] > 0) px4 = [PLATE.px[pi], PLATE.px[pi + 1], PLATE.px[pi + 2], PLATE.px[pi + 3]];
        }
        if (!px4) px4 = [0, 0, 0, 0];
      }
      out.push(...px4);
    }
  }
  return out;
};

/* ---------------- live display halves (NEVER baked per-size numbers) ------ */

const lcdFor = (W, H) => Object.freeze({ CX: W >> 1, CY: H >> 1, W, H, dpy: (H - 310) >> 1 }); // Map_initVar DPY (cursor3.js ROP3_DP formula)
const LCD_A = lcdFor(240, 400); // CX 120 / CY 200 / dpy 45 (ROP3_DP.y)
const LCD_B = lcdFor(320, 480); // CX 160 / CY 240 / dpy 85

/* ---------------- session helpers (faithful-suite shapes) ---------------- */

function freshRoP3() {
  return new RoP3GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
}
/** Two scenes with an empty entry chunk (faithful-suite shape) so the
 *  minigame exit can re-enter its ORIGIN (resolveMinigame -> enterMap), plus
 *  an alarm chunk (cond 1 -> empty func 1: a HIT that consumes the tick). */
function navMaps() {
  const mk = (id) => ({
    id, sceneId: id, imageId: 0, doors: [], sprites: [],
    conditions: { count: 2, chunks: [{ id: 0, hex: '' }, { id: 1, position: 0, length: 1, hex: '01' }] },
    functions: {
      count: 2,
      chunks: [
        { id: 0, position: 0, length: 0, hex: '' },
        { id: 1, position: 0, length: 0, hex: '' },
      ],
    },
    strings: { entries: [] },
  });
  return [mk(92), mk(93)];
}
function freshNavRoP3() {
  const sess = new RoP3GameSession({
    maps: navMaps(), sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  sess.enterMap(92);
  return sess;
}
function runOp(session, op, operands) {
  return session.execute({ id: 0, pc: 0 }, { opcode: op, operands: [...operands], offset: 0 });
}
const style1Armed = () => {
  const s = freshRoP3();
  runOp(s, 31, [60, 0, 1]); // 60 s chapter clock, STYLE 1 (frame+0x29)
  s.pauseRoP3Timers(false);
  return s;
};

/* ================================ the plan =============================== */

test('plan @240x400: 65432 ms paints 01:05:32 — cells, crops, x chain, live y', () => {
  const p = planRoP3TimerHud({ lcd: LCD_A, remainingMs: 65432, alarm: false, visible: true });
  assert.equal(p.cellWidth, 9, 'T = 99/11 (magic 0x2e8ba2e9 @0x51560)');
  assert.deepEqual(p.glyphs.map((g) => g.x), [86, 95, 104, 111, 120, 129, 136, 145],
    'x = CX-0x22 @0x515a0, +9 per digit, +7 after each colon @0x518f8/@0x51b08');
  assert.deepEqual(p.glyphs.map((g) => g.cropX), [0, 9, 90, 0, 45, 90, 36, 27],
    'crop = cell*T; colons at cell 10 (crop 90, @0x51830-@0x51838 mul #10)');
  assert.deepEqual(p.glyphs.map((g) => `${g.kind}:${g.cell}`),
    ['digit:0', 'digit:1', 'colon:10', 'digit:0', 'digit:5', 'colon:10', 'digit:4', 'digit:3']);
  assert.equal(p.glyphs[0].y, LCD_A.dpy, 'y = Map_getDPY @0x72408 (live 45 at 400 px)');
  assert.ok(p.glyphs.every((g) => g.w === 9 && g.h === 14), 'cell 9x14 (Gbm_getHeight(global,1) @0x51590)');
  assert.equal(p.plate.x, LCD_A.CX, 'plate x = CX (@0x514e0 r1=(s16)CX)');
  assert.equal(p.plate.y, LCD_A.dpy, 'plate y = DPY (@0x514d4 r2=(s16)Map_getDPY)');
  assert.deepEqual(p.plate.passes.map((x) => [x.mode, x.code]), [[0x10, 0x21], [0x08, 0x09]],
    'both GM_DrawEffect passes @0x514e8/@0x5154c keep their descriptor words');
  assert.deepEqual(rop3ClockDigits(65432), { minTens: 0, minOnes: 1, secTens: 0, secOnes: 5, csTens: 4, csOnes: 3 });
});

test('plan @320x480: the same time rides the LIVE halves (nothing baked)', () => {
  const p = planRoP3TimerHud({ lcd: LCD_B, remainingMs: 65432, alarm: false, visible: true });
  assert.deepEqual(p.glyphs.map((g) => g.x), [126, 135, 144, 151, 160, 169, 176, 185]);
  assert.equal(p.glyphs[0].y, 85, '(480-310)>>1 = 85, live');
  assert.equal(p.plate.x, 160);
  const q = planRoP3TimerHud({ lcd: LCD_B, frames: 1309, alarm: false, visible: true });
  assert.equal(q.remainingMs, 65450, 'frames twin: 50 ms VM tick (ROP3_TICK_MS)');
  assert.throws(() => planRoP3TimerHud({ lcd: LCD_B, remainingMs: 1, frames: 1, visible: true }), /EXACTLY ONE/);
  assert.throws(() => planRoP3TimerHud({ lcd: { CX: 120, CY: 'x', W: 240, H: 400 }, remainingMs: 1 }), /integer/);
});

/* ================================ the paint ============================== */

test('paint @240x400: per-glyph pixel counts > 0, plate pair lands, blank canvas 0', () => {
  const canvas = makeCanvas(240, 400);
  fillWord(canvas, 0x8410); // 0x808080 destination: the multiply plate needs a non-zero base
  const p = planRoP3TimerHud({ lcd: LCD_A, remainingMs: 65432, alarm: false, visible: true });
  const audit = paintRoP3TimerHud(canvas, p, { banks: { [ROP3_TIMER_HUD.record]: [PLATE, STRIP] } });
  assert.equal(audit.painted, 10, '2 plate passes + 8 cells (@0x514e8/@0x5154c + @0x51754..@0x51c2c)');
  assert.deepEqual(audit.missing, []);
  const changedInBox = (x, y, w, h) => {
    let n = 0;
    for (let row = 0; row < h; row += 1) for (let col = 0; col < w; col += 1) {
      const xx = x + col; const yy = y + row;
      if (xx < 0 || yy < 0 || xx >= 240 || yy >= 400) continue;
      if (wordAt(canvas, xx, yy) !== 0x8410) n += 1;
    }
    return n;
  };
  for (const g of p.glyphs) {
    assert.ok(changedInBox(g.x, g.y, g.w, g.h) > 0, `cell x=${g.x} paints non-zero pixels`);
  }
  assert.ok(changedInBox(p.plate.x - PLATE.width, p.plate.y, PLATE.width * 2, PLATE.height) > 0, 'the plate pair paints at [CX-50..CX+50] (pass1 0x10/0x21 + pass2 8/9)');
  // outside EVERY pinned box the canvas stays blank: the ops land WHERE the
  // addresses say and nowhere else. [p3-G2] the plate pair now spans BOTH
  // sides of CX: pass 1 (0x10/0x21) [CX-50..CX], pass 2 (8/9) [CX..CX+50]
  // — move-back-means: @0x51474 `mov r3,#0x21; str r3,[sp,#0x30]` (RIGHT|TOP)
  // puts the first 50x21 blit to the LEFT of the (s16)CX x-word.
  const inBox = (x, y) =>
    (x >= p.plate.x - PLATE.width && x < p.plate.x + PLATE.width && y >= p.plate.y && y < p.plate.y + PLATE.height) ||
    p.glyphs.some((g) => x >= g.x && x < g.x + g.w && y >= g.y && y < g.y + g.h);
  let outside = 0;
  for (let y = 0; y < 400; y += 1) for (let x = 0; x < 240; x += 1) {
    if (wordAt(canvas, x, y) !== 0x8410 && !inBox(x, y)) outside += 1;
  }
  assert.equal(outside, 0, 'no pixel lands outside the plate/glyph boxes');
  const blank = makeCanvas(240, 400);
  const hidden = planRoP3TimerHud({ lcd: LCD_A, remainingMs: 65432, alarm: false, visible: false });
  const hAudit = paintRoP3TimerHud(blank, hidden, { banks: { [ROP3_TIMER_HUD.record]: [PLATE, STRIP] } });
  assert.equal(hAudit.painted, 0, 'an invisible plan paints NOTHING (gate, not art)');
  assert.equal(countLit(blank), 0, 'blank canvas scores 0');
});

test('digits ARE the strip children cropped at cell*T through the packed 565 leaf', () => {
  const canvas = makeCanvas(240, 400);
  fillWord(canvas, 0x8410);
  const p = planRoP3TimerHud({ lcd: LCD_A, remainingMs: 65432, alarm: false, visible: true });
  const audit = paintRoP3TimerHud(canvas, p, { banks: { [ROP3_TIMER_HUD.record]: [PLATE, STRIP] } });
  // The reference starts from the plate-only frame the production painter
  // built, then walks the plan's glyphs in draw order through the native
  // mode-4 table (the same order/overlap a Canvas painter must reproduce).
  const ref = makeCanvas(240, 400);
  fillWord(ref, 0x8410);
  paintRoP3TimerHud(ref, { ...p, glyphs: [] }, { banks: { [ROP3_TIMER_HUD.record]: [PLATE, STRIP] } });
  for (const g of p.glyphs) {
    const img = audit.images.find((i) => i.kind !== undefined && i.x === g.x);
    assert.equal(img.srcX, g.cropX, `cell ${g.kind} ${g.cell} reads source x=${g.cropX}`);
    let painted = 0;
    for (let row = 0; row < g.h; row += 1) {
      for (let col = 0; col < g.w; col += 1) {
        const sx = g.cropX + col;
        if (sx < 0 || sx >= STRIP.width) continue;
        const si = (row * STRIP.width + sx) * 4;
        if (STRIP.px[si + 3] === 0) continue;
        const sr = STRIP.px[si]; const sg = STRIP.px[si + 1]; const sb = STRIP.px[si + 2];
        const xx = g.x + col; const yy = g.y + row;
        const dst = wordAt(ref, xx, yy);
        const tR = blendTable(4, sr >> 3, dst >> 11);
        const tG = blendTable(4, (sg >> 2) >> 1, ((dst >> 5) & 0x3f) >> 1);
        const tB = blendTable(4, sb >> 3, dst & 0x1f);
        const word = ((tR << 11) | ((tG << 6) & 0x7e0) | (tB & 0x1f)) & 0xffff;
        setWord(ref, xx, yy, word);
        assert.equal(wordAt(canvas, xx, yy), word,
          `cell ${g.kind} ${g.cell} row ${row} col ${col} blends strip(${g.cropX + col},${row}) over the live destination`);
        painted += 1;
      }
    }
    assert.ok(painted > 0, `cell ${g.kind} ${g.cell} has opaque pixels in its ${g.w}x${g.h} crop`);
  }
});

test('a known time renders the right digit children (different times, different boxes)', () => {
  const render = (ms) => {
    const c = makeCanvas(240, 400);
    fillWord(c, 0x8410);
    const p = planRoP3TimerHud({ lcd: LCD_A, remainingMs: ms, alarm: false, visible: true });
    paintRoP3TimerHud(c, p, { banks: { [ROP3_TIMER_HUD.record]: [PLATE, STRIP] } });
    return { c, p };
  };
  const a = render(120000); // 02:00:00
  const b = render(340000); // 05:40:00
  assert.deepEqual(a.p.glyphs.map((g) => g.cropX), [0, 18, 90, 0, 0, 90, 0, 0], '02:00:00 cells');
  assert.deepEqual(b.p.glyphs.map((g) => g.cropX), [0, 45, 90, 36, 0, 90, 0, 0], '05:40:00 cells (MM=05, SS=40)');
  assert.deepEqual(b.p.glyphs.slice(0, 2).map((g) => g.cell), [0, 5]);
  assert.deepEqual(b.p.glyphs.slice(3, 5).map((g) => g.cell), [4, 0]);
  const changed = a.p.glyphs.filter((g, i) => g.cropX !== b.p.glyphs[i].cropX).map((g) => g.x);
  assert.deepEqual(changed, [95, 111], 'only the MM-ones and SS-tens boxes differ between 02:00:00 and 05:40:00');
  for (const x of [95, 111]) {
    const g = a.p.glyphs.find((q) => q.x === x);
    assert.notDeepEqual(boxBytes(a.c, g.x, g.y, g.w, g.h), boxBytes(b.c, g.x, g.y, g.w, g.h), `box x=${x} differs`);
  }
  const zero = render(0); // the @0x5165c clamp: 00:00:00 draws cell 0 everywhere
  assert.deepEqual(zero.p.glyphs.map((g) => g.cropX), [0, 0, 90, 0, 0, 90, 0, 0]);
});

/* ================================ the reader ============================== */

test('the strip follows the timer cell the READER reads (chapter style gate, R selector)', () => {
  const armed = style1Armed();
  assert.deepEqual(rop3ClockStripRead(armed.game, null), { visible: true, mode: 0, clock: 'chapter', remainingMs: 60000, alarm: false });
  const silent = freshRoP3();
  runOp(silent, 31, [60, 0, 0]); // style 0: counts SILENTLY (@0x5131c skips the paint block)
  assert.equal(rop3ClockStripRead(silent.game, null).visible, false, 'style-0 chapter clock paints nothing');
  const notOne = freshRoP3();
  runOp(notOne, 31, [60, 0, 2]); // @0x45ba8-@0x45bb0: cmp #1 / movne #0 — only style==1 sets frame+0x29
  assert.equal(notOne.game.timer2.style, 0, 'the cell stores the normalized FLAG, never the raw operand');
  const silentRead = rop3ClockStripRead(notOne.game, null);
  assert.equal(silentRead.visible, false, 'style 2 is a SILENT clock exactly like style 0');
  assert.equal(silentRead.alarm, false, 'quiet while remain is above the line');
  notOne.game.timer2.elapsedMs = 55000; // below the (still unarmed) default? tickTimeS fresh = -1
  runOp(notOne, 34, [8, 0, 18]);
  const silentAlarm = rop3ClockStripRead(notOne.game, null);
  assert.equal(silentAlarm.visible, false, 'still invisible — the paint gate is the style byte alone (@0x5131c)');
  assert.equal(silentAlarm.alarm, true, 'the @0x51334 block sits BELOW the paint gate: a silent clock still arms its alarm');
  const rOn = freshRoP3();
  runOp(rOn, 33, [45, 0]); // GameFrame_RTimerOn @0x4fe5c: sets the frame+0x58 selector
  const read = rop3ClockStripRead(rOn.game);
  assert.equal(rOn.game.rTimerOn, true, 'op33 raises the selector');
  assert.equal(read.clock, 'r', 'digits follow the R cell');
  assert.equal(read.visible, true, 'the R pass paints on the loaded byte alone (@0x512c4 gate, no style check)');
  assert.equal(read.remainingMs, 45000);
  assert.equal(read.alarm, false);
});

test('alarm state flips strictly at tickSecs*1000 and agrees with the VM poll line', () => {
  const s = style1Armed();
  runOp(s, 34, [8, 0, 18]); // _iTimerTickTime 8 s (CONSTANT-RAM until spent)
  assert.equal(rop3ClockStripRead(s.game).alarm, false, 'remain 60000: quiet');
  s.advanceGameClock(52000); // remain 8000 == threshold
  assert.equal(rop3ClockStripRead(s.game).alarm, false, '8000 !< 8000 — STRICT (tick*1000 > remain @0x5134c-@0x51364)');
  assert.equal(s.game.tickTimeS, 8, 'nothing fired at equality');
  s.game.timer2.elapsedMs = 52001; // step one ms over the line, as any delta would
  assert.equal(rop3ClockStripRead(s.game).alarm, true, '7999 < 8000: the reader flips at the SAME line');
  assert.equal(s.advanceGameClock(1), 'alarm-silent', 'the poll trips it on its next pass (chunk 18 has no loaded map)');
  assert.equal(s.game.tickTimeS, 8, 'miss keeps the pair armed (@0x51394 beq skips the @0x51cb4 disarm)');
  assert.equal(s.game.timer2.paused, true, 'the active clock froze (@0x51368 arm)');
  const frozen = rop3ClockStripRead(s.game);
  assert.equal(frozen.alarm, true, 'held: retries on the next room-idle poll');
  assert.equal(frozen.remainingMs, 7998, 'frozen at the crossing frame; a paused clock KEEPS painting its digits');
  assert.equal(frozen.visible, true, 'freeze is not unarm — style 1, loaded, limit > 0');
});

test('hidden when the clock is off / EventMgr owns the frame; VISIBLE through minigame PLAY', () => {
  const fresh = freshRoP3();
  assert.equal(rop3ClockStripRead(fresh.game).visible, false, 'unarmed: limit 0 returns before the paint block (@0x51404)');
  const armed = style1Armed();
  for (const wait of ['dialogue', 'select', 'popup']) {
    assert.equal(rop3ClockStripRead(armed.game, wait).visible, false, `${wait}: no drawTimer runs (EventMgr owns the frame)`);
  }
  for (const wait of [null, 'yield', 'minigame', 'title']) {
    assert.equal(rop3ClockStripRead(armed.game, wait).visible, true, `${wait}: the room poll runs (minigame tail @0x7dff4)`);
  }
  assert.equal(rop3ClockStripRead(armed.game, 'minigame').mode, 1, 'arg 1 marks the PLAY-frame poll (@0x7dfe8)');
});

/* ====================== expiry handoff still fires (pinned) ============== */

test('expiry converts, the pinned handoff fires, and the strip disappears after', () => {
  const s = style1Armed();
  s.game.timer2.elapsedMs = 59900; // 100 ms of chapter time left
  assert.equal(rop3ClockStripRead(s.game).remainingMs, 100, 'derived per frame, never stored');
  s.game.timer2.elapsedMs = 60000; // overspent — the @0x5165c clamp frame
  const last = rop3ClockStripRead(s.game);
  assert.equal(last.visible, true, 'the final frame still paints (00:00:00 before TimerOff runs)');
  const p = planRoP3TimerHud({ ...last, lcd: LCD_A });
  assert.deepEqual(p.glyphs.map((g) => g.cropX), [0, 0, 90, 0, 0, 90, 0, 0], 'clamped 00:00:00');
  const seen = [];
  const orig = s.dispatchEvent.bind(s);
  s.dispatchEvent = (t, e) => { seen.push([t, e]); return orig(t, e); };
  const fired = s.advanceGameClock(50);
  assert.equal(fired, 'expiry');
  assert.equal(getSwitchEventRop3(s.game, 44), 1, 'mov r0,#0x2c @0x502ec');
  assert.equal(s.game.timer2.limitMs, 0, 'bl TimerOff @0x502f8');
  assert.ok(seen.some(([t, e]) => t === 255 && e === 3), 'checkAndDoEvent(0xFF, 3) @0x502fc/@0x50300');
  assert.ok(s.effects.some((e) => e.type === 'timerExpiry' && e.eventBit === 44));
  assert.equal(rop3ClockStripRead(s.game).visible, false, 'TimerOff -> limit 0 -> the poll returns before the paint block');
});

/* ================================ the seam =============================== */

test('hud.js seam: no timer-named export, describe+paint wired, fail closed by NAME', () => {
  assert.deepEqual(Object.keys(rop3Hud).filter((k) => /timer/i.test(k)), [], 'the faithful D2 pin stands: hud.js exports no timer readout');
  const game = style1Armed().game;
  const plan = describeChapterClock(game, LCD_A, null);
  assert.equal(plan.visible, true, 'the seam reads the live cells');
  const canvas = makeCanvas(240, 400);
  const audit = paintChapterClock(canvas, plan, { banks: { [ROP3_TIMER_HUD.record]: [PLATE, STRIP] } });
  assert.equal(audit.painted, 10);
  const suppressed = describeChapterClock(game, LCD_A, 'dialogue');
  assert.equal(suppressed.visible, false);
  assert.equal(paintChapterClock(makeCanvas(240, 400), suppressed, { banks: { [ROP3_TIMER_HUD.record]: [PLATE, STRIP] } }).painted, 0);
  assert.throws(() => paintChapterClock(canvas, plan, { banks: {} }), /i\/MGR_TIMER missing \(fail closed\)/,
    'a missing RECORD fails closed by name');
  const onlyPlate = makeCanvas(240, 400);
  const a2 = paintChapterClock(onlyPlate, plan, { banks: { [ROP3_TIMER_HUD.record]: [PLATE] } });
  assert.deepEqual(a2.missing, ['i/MGR_TIMER[1]'], 'a missing CHILD fails closed BY NAME while the plate still paints');
  assert.equal(a2.painted, 2);
  const a3 = paintChapterClock(makeCanvas(240, 400), plan, { banks: { [ROP3_TIMER_HUD.record]: [PLATE, { width: 33, height: 7, px: new Uint8ClampedArray(33 * 7 * 4) }] } });
  assert.deepEqual(a3.missing, ['i/MGR_TIMER[1]@33x7'], 'foreign strip art is refused by name (never guessed cells)');
});

test('the clock through minigames: PLAY frames accrue, nothing fires mid-play, exit converts', () => {
  // Re-pins the D1 behaviour AT THE DISPLAY LEVEL: while PLAY the strip is
  // visible and its remaining drops every frame (no free time), while the
  // @0x51330 gate keeps alarm and expiry armed-and-silent.
  const s = freshNavRoP3();
  runOp(s, 31, [60, 0, 1]);
  s.pauseRoP3Timers(false);
  runOp(s, 34, [8, 0, 1]); // alarm -> chunk 1 (HIT: consumes on the first room poll)
  runOp(s, 23, [0, -1]); // minigame slot 0 (load pauses the clocks)
  s.tick(50);
  assert.equal(s.wait, 'minigame');
  const first = rop3ClockStripRead(s.game, 'minigame');
  assert.equal(first.visible, true, 'drawTimer(1) paints mid-play (block @0x51430 is above the gate)');
  s.advanceGameClock(50); // TimerPause(0) @0x50114 restamps the first PLAY anchor
  assert.equal(rop3ClockStripRead(s.game, 'minigame').remainingMs, first.remainingMs);
  s.advanceGameClock(500);
  assert.equal(rop3ClockStripRead(s.game, 'minigame').remainingMs, first.remainingMs - 500, 'time SPENT while playing');
  assert.equal(s.game.tickTimeS, 8, 'the alarm stays armed, unconsumed');
  assert.equal(getSwitchEventRop3(s.game, 44), 0, 'no expiry under arg 1');
  assert.equal(s.effects.some((e) => e.type === 'timerAlarm' || e.type === 'timerExpiry'), false);
  s.game.timer2.elapsedMs = 59950;
  s.advanceGameClock(50); // cross the limit mid-play: fires nothing
  assert.equal(getSwitchEventRop3(s.game, 44), 0);
  s.resolveMinigame({ id: 0, outcome: 'success' });
  const pBefore = rop3ClockStripRead(s.game, null);
  assert.equal(pBefore.remainingMs, 0, '00:00:00 is what the first room poll paints');
  s.tick(50); // first room-idle drawTimer(0): the armed alarm converts first (HIT -> consume)
  assert.equal(s.game.tickTimeS, -1, 'alarm consumed on the first room poll (@0x51cb4)');
  assert.equal(getSwitchEventRop3(s.game, 44), 0, 'one poll fires ONE event (@0x51cc8 return, never expiry here)');
  s.tick(50); // second room-idle poll: the pinned expiry handoff
  assert.equal(getSwitchEventRop3(s.game, 44), 1);
  assert.equal(rop3ClockStripRead(s.game, null).visible, false, 'gone after TimerOff');
});
