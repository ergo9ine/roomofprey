/** JOB P3-G2 proof — pack-3 render surfaces (FULL-AUDIT-P3-2026-09-21, B-render):
 *    hud-band-wrong-arms           — GameFrame_drawGameBotUI @0x50cc8 band arms
 *    timer-plate-passes-not-mirrored — GameFrame_drawTimer @0x51430 plate pair
 *    dialogue-typewriter-missing    — EventMgr_tickMovie @0x49f40 / setCurLineLength
 *                                     @0x482f4 / keyPressedInTextBox @0x48c88 cursor
 *    hud-band-painted-during-dialogue — EventMgr_Render @0x4bfe4 frame owner
 *    dialogue-mode-y-arms-unwired   — EventMgr_drawText @0x48874 eight y-arms
 *    hud-room-title-banner-missing  — GameFrame_drawTitle @0x4f978 banner
 *    band-gameover-bake-reference-lcd — live _lcdG derivation everywhere
 *
 *  Every claim is checked against the words re-read from the shipped ELF
 *  (`.analysis/rop3/native/guest3.arm32`, nat1): band y = `ldrh [lcdG,#0x4e]`
 *  minus H(0x16) @0x50cf0, the 0x16 mirrored pair @0x508fc/@0x50968
 *  (desc+0x14 0x10/8, anchor 0x12), children 0/1/2/3 @0x50988-0x509e0, the
 *  `_isTouchPhone` glyph gate @0x509e4-94 (MainFrame_Initialize @0x6e6ec
 *  stores IsTouchPhone()==1 @0x6da7c — the touch arms ARE the live build), the
 *  0x1e right softkey @0x50a74-0x50aa0 anchor 0x21 (RIGHT|TOP -> [W-42..W],
 *  never off-canvas), the plate passes @0x5146c-0x51520, the reveal cells
 *  +0x90/+0x94/+0x98/+0x9c @0x49f40-68/@0x48314/@0x417bc/@0x48c88, the eight
 *  box arms @0x488a8 and the flag=(mode<=1) sheet gate @0x4891c-24/@0x47620,
 *  and the banner states @0x4fa10-0x4fbac (title lines at CY-1 — `[lcdG,#0x4a]`
 *  is CY per DM_Initialize @0x3f644-64; @0x63f3c is HF_SetAlpha per the
 *  verifier, NOT a 50-frame timer).
 *
 *  Images are NEVER opened/attached: PNG children decode to RGBA buffers
 *  inside the test (independent zlib oracle, pack convention).
 *
 *  Run individually: `node --test tests/rop3-audit-G2-render.test.js`.
 */
import test from 'node:test';
import {
  rop3ArrayFb565, rop3Pack565, dmFillRectBlendingRGB3, rop3BlendTableValue, rop3Expand565,
} from '../src/render/rop3/prim565.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

import {
  ROP3_HUD_GB, ROP3_HUD_BANNER, ROP3_HUD_LCD,
  describeHudBandDraw, paintRoP3HudBand, hudBandRect,
  describeHudTitleBannerDraw, paintRoP3HudTitleBanner,
} from '../src/render/rop3/hud.js';
import { applyAnchor } from '../src/render/anchors.js';
import { planRoP3TimerHud, paintRoP3TimerHud, ROP3_TIMER_HUD } from '../src/render/rop3/timerhud.js';
import { rop3DialogueBoxArms, rop3RevealNextGlyph } from '../src/render/rop3/text.js';
import { parseSpriteRecord3 } from '../src/render/rop3/sprite.js';
import {
  ROP3_GAMEOVER_LCD, ROP3_GAMEOVER_STATE, ROP3_GAMEOVER_TIMING, ROP3_GAMEOVER_ART,
  createRoP3GameOverState, roP3GameOverRenderFrame,
  rop3GameOverGraY, rop3GameOverTileCount, rop3GameOverTopBarHeight,
} from '../src/render/rop3/gameover.js';
import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { decodeTouchLayout } from '../src/resources/rop3/touch-layout.js';
import { rop3EffSpriteLayer } from '../src/render/rop3/effects.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const A3 = path.join(ROOT, 'public', 'assets3');

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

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

function bankChildren(name) {
  const rec = manifest.records.find((r) => r.name === name);
  assert.ok(rec, `manifest record ${name}`);
  return rec.imageIds.map((id, i) => {
    const img = manifest.images.find((e) => e.id === id);
    assert.ok(img, `manifest image ${name}[${i}]`);
    const file = path.join(ROOT, 'public', img.src.replace(/^\/+/, ''));
    return decodePngRgba(fs.readFileSync(file));
  });
}

/** Transform-aware RGBA sink (translate/scale/globalAlpha/fillRect). */
function makeCanvas(W, H) {
  const px = new Uint8ClampedArray(W * H * 4);
  const fills = [];
  const state = { alpha: 1, a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  const stack = [];
  const sink = {
    px, W, H, fills,
    get globalAlpha() { return state.alpha; },
    set globalAlpha(v) { state.alpha = v; },
    fillStyle: '#000000',
    save() { stack.push({ ...state, fillStyle: sink.fillStyle }); },
    restore() { const s = stack.pop(); if (s) Object.assign(state, s); },
    translate(tx, ty) { state.e += tx * state.a + ty * state.c; state.f += tx * state.b + ty * state.d; },
    scale(sx, sy) { state.a *= sx; state.b *= sy; state.c *= sx; state.d *= sy; },
    fillRect(x, y, w, h) {
      fills.push({ x, y, w, h, alpha: state.alpha });
      const col = String(sink.fillStyle);
      const r = parseInt(col.slice(1, 3), 16);
      const g = parseInt(col.slice(3, 5), 16);
      const b = parseInt(col.slice(5, 7), 16);
      for (let row = 0; row < h; row += 1) {
        const yy = Math.round(y + row);
        if (yy < 0 || yy >= H) continue;
        for (let colx = 0; colx < w; colx += 1) {
          const xx = Math.round(x + colx);
          if (xx < 0 || xx >= W) continue;
          const d = (yy * W + xx) * 4;
          const sa = Math.round(255 * state.alpha);
          const inv = 255 - sa;
          px[d] = Math.round((r * sa + px[d] * inv) / 255);
          px[d + 1] = Math.round((g * sa + px[d + 1] * inv) / 255);
          px[d + 2] = Math.round((b * sa + px[d + 2] * inv) / 255);
          px[d + 3] = Math.max(px[d + 3], sa);
        }
      }
    },
    drawImage(img, ...a) {
      let sx = 0; let sy = 0; let sw = img.width; let sh = img.height; let dx; let dy; let dw; let dh;
      if (a.length === 2) [dx, dy] = a;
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
          const aa = Math.round(sa * state.alpha);
          px[d] = img.px[s];
          px[d + 1] = img.px[s + 1];
          px[d + 2] = img.px[s + 2];
          px[d + 3] = Math.max(px[d + 3], aa);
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
      for (let row = 0; row < img.height; row += 1) {
        for (let col = 0; col < img.width; col += 1) {
          const dx = x + col; const dy = y + row;
          if (dx < 0 || dy < 0 || dx >= W || dy >= H) continue;
          const s = (row * img.width + col) * 4; const d = (dy * W + dx) * 4;
          px[d] = img.data[s]; px[d + 1] = img.data[s + 1]; px[d + 2] = img.data[s + 2]; px[d + 3] = img.data[s + 3];
        }
      }
    },
    canvas: { width: W, height: H },
  };
  return sink;
}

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

const manifest = readJson(path.join(A3, 'manifest.json'));
const GUI = bankChildren('i/MGR_GUI');
const TIMER = bankChildren('i/MGR_TIMER');
const TITLE = bankChildren('i/MGR_TITLE');
const TITLESPR_IMAGES = bankChildren('i/MGR_TITLESPR');
const TITLEBACK_IMAGES = bankChildren('i/IMG_TITLEBACK');
const TITLESPR_REC = (() => {
  const raw = (readJson(path.join(A3, 'sprites.json')).sprites ?? []).find((s) => s.name === 's/SPR_TITLESPR');
  return parseSpriteRecord3(Uint8Array.from(raw.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), raw.name);
})();
const BANNER_ART = {
  banks: { 'i/MGR_TITLESPR': TITLESPR_IMAGES, 'i/IMG_TITLEBACK': TITLEBACK_IMAGES },
  sprites: { TITLESPR: TITLESPR_REC },
  spriteImages: { TITLESPR: TITLESPR_IMAGES },
  font: null,
};

const shellRecords = () => readJson(path.join(A3, 'shell-records.json'));
function decodeRecord(name, expectPages = null) {
  const rec = shellRecords().records[name];
  assert.ok(rec, `shell-records.json has no ${name}`);
  const bytes = Uint8Array.from(rec.payloadHex.match(/../g) || [], (h) => Number.parseInt(h, 16));
  return decodeTouchLayout(bytes, { name, expectPages });
}
const IG = () => decodeRecord('td/T_D_IG', 15);

/* ===================== 1. hud-band-wrong-arms: the plan =================== */

const LCD240 = { W: 240, H: 400, CX: 120, CY: 200 };

test('band plan @240x400 = drawUIBack(CX,y,1)+drawUIBack(W,y,2) — the mirrored 0x16 pair, children 0/1/2/3, the 0x1e RIGHT softkey; the touch glyph arm NEVER emits', () => {
  // i/MGR_GUI IHDR (decoded, never viewed): child 0 20x16, 1 15x18, 2 17x19,
  // 3 12x22, 0x16 120x30, 0x1e 42x18
  assert.deepEqual([GUI[0].width, GUI[0].height], [20, 16]);
  assert.deepEqual([GUI[0x16].width, GUI[0x16].height], [120, 30]);
  assert.deepEqual([GUI[0x1e].width, GUI[0x1e].height], [42, 18]);
  const plan = describeHudBandDraw({ decodedIG: ig240(), barHeight: GUI[0x16].height, frameWidth: GUI[0x16].width, lcd: LCD240 });
  assert.equal(plan.suppressed, false);
  const ops = plan.ops;
  assert.deepEqual(ops.map((o) => `${o.kind}:${o.child ?? 'text'}`), [
    'gbmEffect:22', 'gbmEffect:22', 'gbm:0', 'gbm:1', 'gbm:2', 'gbm:3', 'gbm:30',
  ], 'exactly the children drawGameBotUI reaches: 0x16 x2, child 0 (@0x50988), 1/2/3, 0x1e (@0x50aa0) — NO 0x1d frame, NO glyphs on the touch build');
  const [p1x, p1y] = applyAnchor(ops[0].x, ops[0].y, 120, 30, ops[0].anchor);
  const [p2x, p2y] = applyAnchor(ops[1].x, ops[1].y, 120, 30, ops[1].anchor);
  assert.deepEqual([p1x, p1y, p1x + 120, p1y + 30], [0, 370, 120, 400], 'pass1 box [0..120]x[370..400] (mode word 0x10 @0x508b0, anchor 0x12 @0x508e0)');
  assert.deepEqual([p2x, p2y], [120, 370], 'pass2 box [120..240] H-MIRRORED (mode word 8 @0x5093c)');
  assert.equal(ops[0].mode, 0x10);
  assert.equal(ops[1].mode, 8);
  assert.equal(ops[1].mirror, true);
  assert.deepEqual(applyAnchor(ops[2].x, ops[2].y, 20, 16, ops[2].anchor), [54, 377], 'child 0 at (CX-66, y+7) @0x5097c-0x50988');
  assert.deepEqual(applyAnchor(ops[3].x, ops[3].y, 15, 18, ops[3].anchor), [97, 376], 'child 1 at (CX-23, y+6) @0x50990-0x509a8');
  assert.deepEqual(applyAnchor(ops[4].x, ops[4].y, 17, 19, ops[4].anchor), [133, 376], 'child 2 at (CX+13, y+6) @0x509b8-0x509c4');
  assert.deepEqual(applyAnchor(ops[5].x, ops[5].y, 12, 22, ops[5].anchor), [171, 375], 'child 3 at (CX+51, y+5) @0x509cc-0x509e0');
  const [rx, ry] = applyAnchor(ops[6].x, ops[6].y, 42, 18, ops[6].anchor);
  assert.deepEqual([rx, ry, rx + 42, ry + 18], [198, 382, 240, 400], '0x1e anchor 0x21 RIGHT|TOP @0x50a74: [W-42..W]x[y+12..y+30] — ON canvas (the old [240..282] plan was entirely off-canvas)');
  assert.equal(ops[6].y, 370 + 12, 'r3 = y+12 @0x50a8c');
  void ROP3_HUD_GB;
});
let igCache = null;
function ig240() { if (!igCache) igCache = IG(); return igCache; }

test('band glyphs 0x17..0x1a live ONLY on the non-touch arm; the touch build is the shipped one', () => {
  const touch = describeHudBandDraw({ decodedIG: ig240(), touch: true, lcd: LCD240 });
  assert.ok(!touch.ops.some((o) => o.child >= 0x17 && o.child <= 0x1a), 'touch: glyph children never emit (@0x509e4-94 bne exit — MainFrame_Initialize @0x6e6ec stores IsTouchPhone()==1 @0x6da7c)');
  const non = describeHudBandDraw({ decodedIG: ig240(), touch: false, lcd: LCD240 });
  const glyphs = non.ops.filter((o) => o.child >= 0x17 && o.child <= 0x1a);
  assert.equal(glyphs.length, 4, 'the NON-touch arm carries the glyph children (move-back-means: @0x509f4 `bne 0x507cc` skips this block when _isTouchPhone != 0)');
  for (const o of glyphs) assert.equal(o.y, 370 + 0x10, 'glyphs at y+16 (@0x509fc add r5,r5,#0x10)');
  assert.deepEqual(glyphs.map((o) => o.child), [0x17, 0x18, 0x19, 0x1a]);
});

test('band gates: dialogue suppresses EVERYTHING (EventMgr frame owns it); the select popup skips ONLY the mode-1 block', () => {
  const dialogue = describeHudBandDraw({ decodedIG: ig240(), dialogueOwner: true, lcd: LCD240 });
  assert.equal(dialogue.suppressed, true, 'hud-band-painted-during-dialogue: EventMgr_Render @0x4bfe4 never reaches drawGameBotUI (the band caller is only @0x51e10)');
  assert.equal(dialogue.reason, 'dialogue');
  const popup = describeHudBandDraw({ decodedIG: ig240(), selectPopupOpen: true, lcd: LCD240 });
  assert.equal(popup.suppressed, false);
  assert.equal(popup.mode1Suppressed, true, 'isSelectPopup @0x50cf8/0x50d0c bne 0x50d24 skips mode 1 only (move-back-means: the old full-suppression claimed no native gate reached the 0x1e tail b @0x50d38)');
  assert.deepEqual(popup.ops.map((o) => o.child), [0x1e], 'the 0x1e arm still paints through the tail');
});

test('band name arm = drawUIBack(0,7,3): icon child 2 at (4,11) + outlineText at (30,11), never the band-centred y=400 stub', () => {
  const plan = describeHudBandDraw({ decodedIG: ig240(), charName: '루리', lcd: LCD240 });
  const text = plan.ops.find((o) => o.kind === 'outlineText');
  assert.ok(text, 'charName publishes an outlineText op (ItemData_DrawOutlineText @0x507c8)');
  assert.equal(text.x, 30, 'pen X = X+0x1e @0x507b0 with X=0');
  assert.equal(text.y, 11, 'pen Y = Y+4 @0x50764 with Y=7 — TOP-LEFT, not a band-centred name at y=400 (the old plan sat there at no native address)');
  const icon = plan.ops.find((o) => o.nameArm === true);
  assert.ok(icon && icon.child === 2, 'mode-3 draws the child-2 icon @0x5076c-0x50780');
  assert.deepEqual(applyAnchor(icon.x, icon.y, 17, 19, icon.anchor), [4, 11]);
  const hero = describeHudBandDraw({ decodedIG: ig240(), charName: '루리', curUserIsHero: true, lcd: LCD240 });
  assert.ok(!hero.ops.some((o) => o.kind === 'outlineText'), '@0x50754 bl getCurUserIsHero @0x4c55c / bne exit — the name arm is gated');
});

test('band plan derives from LIVE lcd words (band-gameover-bake-reference-lcd)', () => {
  const wide = describeHudBandDraw({ decodedIG: ig240(), barHeight: 30, lcd: { W: 320, H: 480, CX: 160, CY: 240 } });
  const first = wide.ops[0];
  const [x1, y1] = applyAnchor(first.x, first.y, 120, 30, first.anchor);
  assert.equal(x1, 40);
  assert.deepEqual([y1, y1 + 30], [450, 480], 'y = lcdH - H(0x16) = 480-30 (@0x50cf0 ldrh [r7,#0x4e] — the LIVE word, not 400)');
  const [rx] = applyAnchor(wide.ops.at(-1).x, wide.ops.at(-1).y, 42, 18, wide.ops.at(-1).anchor);
  assert.equal(rx + 42, 320, 'right softkey hugs the LIVE lcdW (@0x50d30 ldrsh [r3,#0x4c])');
});

test('band painter executes the pair: mirrored pass lands H-flipped at [120..240]; plain pass at [0..120]', () => {
  const canvas = makeCanvas(240, 400);
  const plan = describeHudBandDraw({ decodedIG: ig240(), barHeight: GUI[0x16].height, frameWidth: GUI[0x16].width, lcd: LCD240 });
  const audit = paintRoP3HudBand(canvas, plan, { banks: { 'i/MGR_GUI': GUI } });
  assert.equal(audit.suppressed, false);
  assert.equal(audit.painted, 7, '2 pair passes + children 0/1/2/3 + the 0x1e arm');
  assert.deepEqual(audit.missing, []);
  // mirrored pass byte-check: destination (120, row) == source column 119
  const top = 370;
  let flipped = 0;
  for (let row = 0; row < 30 && flipped < 3; row += 1) {
    const srcX = GUI[0x16].width - 1;
    const s = (row * GUI[0x16].width + srcX) * 4;
    if (GUI[0x16].px[s + 3] === 0) continue;
    const d = ((top + row) * 240 + 120) * 4;
    assert.deepEqual(
      [canvas.px[d], canvas.px[d + 1], canvas.px[d + 2]],
      [GUI[0x16].px[s], GUI[0x16].px[s + 1], GUI[0x16].px[s + 2]],
      `mirror row ${row}: the pixel at the pair seam is the ART'S LAST column (an unmirrored blit would show column 0)`,
    );
    flipped += 1;
  }
  assert.ok(flipped > 0, 'the plate art has opaque edge pixels to compare');
  assert.ok(boxCount(canvas, 0, top, 120, 30) > 0 && boxCount(canvas, 120, top, 120, 30) > 0, 'both band halves paint');
  assert.ok(boxCount(canvas, 198, 382, 42, 18) > 0, 'the right softkey is visible (was entirely off-canvas)');
});

/* ===================== 2. timer-plate-passes-not-mirrored ================= */

test('the countdown plate paints as the MIRRORED PAIR straddling CX (pass1 0x10/0x21 -> [CX-50..CX], pass2 8/9 -> [CX..CX+50] flipped)', () => {
  const canvas = makeCanvas(240, 400);
  // A non-zero destination: the plate is blend mode 3 (multiply).
  const [br, bg, bb] = rop3Expand565(0x8410);
  for (let i = 0; i < canvas.px.length; i += 4) { canvas.px[i] = br; canvas.px[i + 1] = bg; canvas.px[i + 2] = bb; canvas.px[i + 3] = 255; }
  const lcd = { CX: 120, CY: 200, W: 240, H: 400, dpy: 45 };
  const p = planRoP3TimerHud({ lcd, remainingMs: 65432, alarm: false, visible: true });
  const audit = paintRoP3TimerHud(canvas, p, { banks: { [ROP3_TIMER_HUD.record]: TIMER } });
  assert.deepEqual(audit.missing, []);
  const plate = TIMER[0];
  const pairs = audit.images.filter((i) => i.child === 0);
  assert.equal(pairs.length, 2);
  assert.deepEqual([pairs[0].x, pairs[0].y], [70, 45], 'pass1 anchor 0x21 RIGHT|TOP -> box [CX-50..CX]x[DPY..DPY+21] (@0x51474 mov #0x21,[sp,#0x30])');
  assert.equal(pairs[0].mirror, false, 'pass1 mode word 0x10 = plain (@0x5146c)');
  assert.deepEqual([pairs[1].x, pairs[1].y], [120, 45], 'pass2 anchor 9 LEFT|TOP -> box [CX..CX+50] (@0x51520 mov #9)');
  assert.equal(pairs[1].mirror, true, 'pass2 mode word 8 = H-mirror (@0x514ec-0x514f0)');
  const leftmost = Math.min(...p.glyphs.map((g) => g.x));
  assert.ok(leftmost >= pairs[0].x && leftmost < 120, `digit chain starts at x=${leftmost} — INSIDE the pair (the old single [CX..CX+50] plate left it half-off)`);
  let checked = 0;
  for (let row = 0; row < plate.height; row += 1) {
    const srcX = 5;
    const s = (row * plate.width + srcX) * 4;
    if (plate.px[s + 3] === 0) continue;
    const dstX = pairs[1].x + (plate.width - 1 - srcX);
    const d = (pairs[1].y + row) * canvas.W + dstX;
    const di = d * 4;
    const dstW = ((canvas.px[di] >> 3) << 11) | ((canvas.px[di + 1] >> 2) << 5) | (canvas.px[di + 2] >> 3);
    // The destination here is the already-painted glyph/plate pixel; compare
    // the MIRRORED source against the same mode-3 table applied to the
    // unmirrored pass? The right half is untouched before pass2 except the
    // shared background, so the expected word is table(mode3, src, bg).
    const tR = rop3BlendTableValue(3, plate.px[s] >> 3, br >> 3);
    const tG = rop3BlendTableValue(3, (plate.px[s + 1] >> 2) >> 1, (bg >> 2) >> 1);
    const tB = rop3BlendTableValue(3, plate.px[s + 2] >> 3, bb >> 3);
    const expected = ((tR << 11) | ((tG << 6) & 0x7e0) | (tB & 0x1f)) & 0xffff;
    assert.equal(dstW, expected, `mirrored plate source column ${srcX} lands at x=${dstX}`);
    checked += 1;
    if (checked > 3) break;
  }
  assert.ok(checked > 0, 'plate art has opaque pixels to compare');
  const auditB = paintRoP3TimerHud(makeCanvas(320, 480), planRoP3TimerHud({ lcd: { CX: 160, CY: 240, W: 320, H: 480, dpy: 85 }, remainingMs: 1000, visible: true }), { banks: { [ROP3_TIMER_HUD.record]: TIMER } });
  const pairsB = auditB.images.filter((i) => i.child === 0);
  assert.deepEqual([pairsB[0].x, pairsB[1].x], [110, 160], 'live CX 160: the pair rides the LIVE word, nothing baked');
});

/* ===================== 3. dialogue-typewriter-missing ====================== */

function fakeBootRenderer(W = 240, H = 400) {
  const dimensions = new Map();
  for (const img of manifest.images) dimensions.set(img.src, { width: img.width, height: img.height });
  const ctx = makeCanvas(W, H);
  ctx.canvas = { width: W, height: H };
  ctx.beginPath = () => {}; ctx.rect = () => {}; ctx.roundRect = () => {}; ctx.fill = () => {};
  ctx.strokeRect = () => {}; ctx.strokeStyle = ''; ctx.lineWidth = 1;
  ctx.getImageData = (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
  ctx.puts = [];
  ctx.putImageData = (img, x, y) => { ctx.puts.push({ x, y, w: img.width, h: img.height }); };
  return {
    ctx,
    async loadImage(src) {
      const dims = dimensions.get(src) ?? { width: 240, height: 320 };
      return { width: dims.width, height: dims.height, px: new Uint8ClampedArray(dims.width * dims.height * 4) };
    },
  };
}

async function bootPack3G2() {
  const fetchJson = async (name) => readJson(path.join(A3, name));
  const renderer = fakeBootRenderer();
  const boot = await createRoP3Boot({
    renderer, fetchJson, href: 'http://localhost/?game=3', setStatus: () => {},
  });
  const pick = (() => {
    for (const m of boot.pack3.vmMaps) {
      const entries = m?.strings?.entries ?? [];
      for (const e of entries) {
        const text = String(e?.text ?? '');
        if (text.replace(/[&$`{}|\\; ]/g, '').length >= 10) return { mapId: m.id, textId: e.id, text };
      }
    }
    return null;
  })();
  assert.ok(pick, 'the served scenario carries a dialogue string');
  return { boot, renderer, pick };
}

function parkDialogue(boot, pick) {
  boot.session.loadMap(pick.mapId);
  boot.session.execute({ id: 0, pc: 0 }, { opcode: 56, operands: [0, pick.textId, 0], offset: 0 });
  assert.equal(boot.session.wait, 'dialogue', 'op56 parks the dialogue wait');
  return boot.session.dialogue;
}

test('typewriter: the live page types one glyph per EventMgr frame, the marker waits for the full page, and the first OK COMPLETES it (@0x48c88)', async () => {
  const { boot, pick } = await bootPack3G2();
  const live = parkDialogue(boot, pick);
  const rawText = live.rawText;
  // [rop3-parity-faces] the box's FIRST Render precedes its first tickMovie
  // (EventMgr_tickEvent @0x4bf08 runs tickMovie, then the interpreter sets the
  // box; Render follows): frame 1 is untyped (tools/rop-audit/rop3-faceloop-cpu.py).
  const first = boot.paintDialogue(rawText, { mode: 0, opcode: 56, frameNo: 0 });
  assert.equal(first.drawn, 0, 'the first frame is untyped');
  assert.equal(first.revealed, 0);
  boot.paintDialogue(rawText, { mode: 0, opcode: 56, frameNo: 0 });
  const st1 = boot.dialogueRevealState();
  assert.equal(st1.armed, true, 'the live wait arms the reveal machine');
  assert.ok(st1.cursor >= 1 && st1.cursor < st1.glyphs, `second frame revealed ${st1.cursor}/${st1.glyphs} — the page DRAINS over frames, not instantly (the audited defect dumped the whole page on frame 1)`);
  const typing = boot.paintDialogue(rawText, { mode: 0, opcode: 56, frameNo: 0 });
  assert.equal(typing.revealComplete, false);
  assert.equal(typing.marker, null, 'the blink arrow is gated on the reveal (isProceedTalk @0x417bc -> @0x475d4 skips the @0x478b4 drawDnArrow arm while typing)');
  const cursors = [];
  for (let i = 0; i < 3; i += 1) {
    boot.paintDialogue(rawText, { mode: 0, opcode: 56, frameNo: i });
    cursors.push(boot.dialogueRevealState().cursor);
  }
  assert.ok(cursors.every((c, i) => i === 0 || c > cursors[i - 1]), `one glyph per frame: ${cursors.join(',')}`);
  const verdict = boot.completeDialogueReveal();
  assert.equal(verdict, 'reveal', 'EventMgr_keyPressedInTextBox @0x48c44-@0x48c90: while (+0x98 < +0x9c) the FIRST OK jumps +0x98 to +0x9c and is SWALLOWED');
  assert.equal(boot.session.wait, 'dialogue', 'the wait still stands — no page turn, no close');
  const st2 = boot.dialogueRevealState();
  assert.equal(st2.cursor, st2.glyphs, 'the full page drains (@0x48c8c str r3,[r4,#0x98])');
  // [rop3-parity-dialogue] the second OK on the fully typed LAST page is the native close
  // (keyPressedInTextBox @0x48c50-0x48c84 -> initTextBox); the host then advances the VM.
  assert.equal(boot.completeDialogueReveal(), 'close', 'a second OK on the typed last page closes the box (@0x48c84)');
  const done = boot.paintDialogue(rawText, { mode: 0, opcode: 56, frameNo: 0 });
  assert.equal(done.revealComplete, true);
  // cursor/glyphs are native BYTE offsets (+0x98/+0x9c) since the machine port; drawn counts glyphs
  assert.ok(done.drawn > 0 && done.revealed === st2.glyphs, 'the completed page paints its full glyph inventory');
  // A one-shot observation that is NOT the live wait paints the whole page
  // at once and never drives typing (static-capture convention).
  const obs = boot.paintDialogue(`${rawText}.`, { mode: 0, opcode: 56, frameNo: 0 });
  assert.equal(obs.revealComplete, true, 'outside the wait the observation paints full');
  assert.equal(obs.arms.sheet !== null, true, 'mode 0 keeps its #4b4a4a sheet (flag=(mode<=1) @0x4891c-24)');
  const spaced = rop3RevealNextGlyph({ lines: [{ items: [{ char: '가' }, { char: ' ' }, { char: '나' }] }] }, 1);
  assert.equal(spaced, 3, 'HF walks the space over (@0x6343c arm of setCurLineLength) — the space lands WITH the next glyph');
});

test('typewriter instant arm: textAuto (interp[0xbc]) drains the page on the first paint (@0x482c8-@0x482dc)', async () => {
  const { boot, pick } = await bootPack3G2();
  boot.session.game.textAuto = 1; // interp[0xbc] — the op59 prep flag the arm reads
  parkDialogue(boot, pick);
  const view = boot.paintDialogue(boot.session.dialogue.rawText, { mode: 0, opcode: 56, frameNo: 0 });
  assert.equal(boot.dialogueRevealState().instant, true, 'textAuto != 0 -> the @0x482c8 arm sets +0x98 = +0x9c at once');
  assert.equal(view.revealComplete, true);
});

/* ===================== 4. dialogue-mode-y-arms-unwired ==================== */

test('box arms per the @0x48874 table: every mode lands on ITS arm, the sheet is (mode<=1)-only, live sizes derive', () => {
  const lcd = { lcdW: 240, lcdH: 400 };
  const show = { x: 0, y: 45, w: 240, h: 280 }; // Map_initVar DP twin (showY=DPY=45, showH=280)
  const arms = (mode, lines = 3) => rop3DialogueBoxArms(mode, { ...lcd, show, lines });
  const a0 = arms(0);
  assert.deepEqual([a0.boxY, a0.penY, a0.align], [325, 330, 'left'], 'mode 0: lcdH-0x4b @0x488dc, pen +5 @0x47478, left +10 @0x474c0');
  assert.deepEqual(a0.sheet, { x: 0, y: 325, w: 240, h: 75 }, 'the bottom sheet @0x47620');
  const a1 = arms(1);
  assert.equal(a1.boxY, 2, 'mode 1 full-screen notice: mov r6,#0x20000 @0x48950 (the old bottom box printed op60 off-canvas)');
  assert.deepEqual(a1.sheet, { x: 0, y: 2, w: 240, h: 398 }, 'mode 1 keeps the sheet (flag=(mode<=1) @0x4891c-24)');
  const a2 = arms(2, 5);
  assert.equal(a2.boxY, 200 - (((5 - 1) * 5) >> 1), 'mode 2 CY-centred 5-line arm @0x48958 (movge #5 clamp @0x48994, asr#17 halve @0x489b4)');
  assert.equal(a2.align, 'center');
  assert.equal(a2.sheet, null, 'modes 2+ NEVER fill the grey sheet (move-back-means: @0x4744c-60 `subs sl,r2 / bne 0x47620` runs the fill only while flag)');
  const a3 = arms(3);
  assert.equal(a3.align, 'right', 'mode 3 right-aligns @0x474a8 -> @0x474d0');
  assert.equal(a3.rightEdge, 230, 'edge = min-side - 0xa @0x474f0');
  assert.equal(a3.sheet, null, 'mode 3 shares the mode-0 BOX but not the sheet');
  const a4 = arms(4);
  assert.deepEqual([a4.boxY, a4.penY, a4.align], [200 - 0x4a, 200 - 0x4a + 15, 'center'], 'mode 4 popup frame @0x489d8 (CY-0x4a) + pen +10 @0x47714');
  assert.equal(a4.sheet, null, 'op57 gets NO grey sheet — it gets the MenuFrame_DrawPopupY @0x784ec frame');
  assert.equal(a4.popupFrame.child, 0x16, 'the popup frame is the 0x16 art centred (CX, boxY+H/2) @0x7853c-@0x785c4');
  assert.deepEqual(a4.marker, { x: 221, y: 168 }, 'the mode-4 marker arm @0x47858-88 (lcdW-0x13, CY-0x20)');
  const a5 = arms(5);
  assert.equal(a5.boxY, 45 + 280 - 0x4d, 'modes 5/6/7: showY+showH-77 @0x489f8-0x48a10');
  assert.equal(arms(6).align, 'center', 'mode 6 centres @0x4784c-0x47854');
  assert.equal(arms(7).align, 'right', 'mode 7 right (@0x474ac-0x474b8)');
  const a8 = arms(8, 4);
  assert.equal(a8.boxY, 45 + 280 - (4 * 5 + 0x13), 'mode 8 lines-based arm @0x48a1c-0x48a54');
  assert.equal(a8.align, 'right');
  const a9 = arms(9);
  assert.equal(a9.boxY, 200 - 0x5d, 'mode 9 CY-93 @0x489cc');
  assert.equal(arms(10).boxY, 325, 'mode 10 (outside the 1..9 table) takes the default @0x488a8 entry = mode-0 arm');
  const big = rop3DialogueBoxArms(1, { lcdW: 320, lcdH: 480, show: null, lines: 21 });
  assert.deepEqual([big.boxY, big.sheet.w, big.sheet.h], [2, 320, 478], 'op60 at 320x480: y=2, the sheet spans the LIVE lcd');
  assert.ok(2 + 5 + (23 - 1) * 16 < 480, '23 budgeted lines at pitch 16 FIT the live canvas from y=2 (bottom-box clipping is gone)');
  assert.throws(() => rop3DialogueBoxArms(0, { lcdW: 'x', lcdH: 400 }), /integer/, 'no baked fallback — the live words are required');
});

test('paintDialogue wires the arms: mode 2/4 pages get NO sheet fill and CENTRED glyphs; mode 0 keeps (10,325,240,75)', async () => {
  const { boot, renderer, pick } = await bootPack3G2();
  const live = parkDialogue(boot, pick);
  boot.paintDialogue(live.rawText, { mode: 0, opcode: 56, frameNo: 0 }); // arm the machine
  boot.completeDialogueReveal(); // drain, then re-paint under each mode arm
  const big = (f) => f.filter((x) => x.w > 4 && x.h > 4);
  renderer.ctx.fills.length = 0;
  const m2 = boot.paintDialogue(live.rawText, { mode: 2, opcode: 48, frameNo: 0 });
  assert.equal(m2.revealComplete, true);
  assert.equal(m2.backdrop, null, 'mode 2 paints no #4b4a4a sheet');
  assert.deepEqual(big(renderer.ctx.fills), [], 'no sheet fillRect on the mode-2 frame (the audited port filled (0,325,240,75) under EVERY mode)');
  assert.equal(m2.origin.x, 120, 'centred pen x = CX (@0x47518-0x47524)');
  assert.equal(m2.origin.y, m2.arms.boxY + 5);
  renderer.ctx.fills.length = 0;
  const m4 = boot.paintDialogue(live.rawText, { mode: 4, opcode: 57, frameNo: 0 });
  assert.equal(m4.backdrop, null, 'op57 never gets the grey bottom box');
  assert.deepEqual(big(renderer.ctx.fills), []);
  assert.equal(m4.origin.y, 200 - 0x4a + 15, 'popup text pen CY-74+15 (@0x489e4 + @0x47714)');
  renderer.ctx.fills.length = 0;
  renderer.ctx.puts.length = 0;
  const m0 = boot.paintDialogue(live.rawText, { mode: 0, opcode: 56, frameNo: 0 });
  assert.deepEqual(m0.backdrop, { x: 0, y: 325, w: 240, h: 75 }, 'mode 0 keeps the audited sheet');
  // [rop3-parity-dialogue] the sheet is DM_FillRectBlendingRGB(…, 3, 0x4b4a4a) @0x47658 through the
  // pack-3 565 table blend (src/render/rop3/prim565.js) — a read-modify-write, not a fillRect.
  assert.equal(big(renderer.ctx.fills).length, 0, 'no fillRect approximation of the sheet');
  assert.ok(renderer.ctx.puts.some((p) => p.x === 0 && p.y === 325 && p.w === 240 && p.h === 75), 'exactly the (0,325,240,75) blend region is written back');
  assert.deepEqual({ ...m0.origin }, { x: 10, y: 330 }, 'and the (10, lcdH-70) pen — unchanged at 240x400 (textOrigin parity)');
});

/* ===================== 5. hud-room-title-banner-missing =================== */

test('GameFrame_drawTitle arms by state: dim 0..20 (edge colours 0/20), sprite 2..17, title 7..17 at (CX, CY-1) with the HF_SetAlpha trio', () => {
  const opsAt = (step) => describeHudTitleBannerDraw({ step, roomTitle: '지하 1층', lcd: LCD240 });
  const s0 = opsAt(0);
  assert.equal(s0.length, 1);
  assert.equal(s0[0].color, '#918a84', 'state 0 fill colour: ip = literal 0x918a84 @0x4fbd4 kept when state is 0 or 20 (cmp/cmpne/movne @0x4f9c8..0x4f9dc); 0x564c42 @0x4fbd0 otherwise');
  const s5 = opsAt(5);
  assert.equal(s5[0].color, ROP3_HUD_BANNER.dimColor, 'state 5 fill 0x00564c42 (literal @0x4fbd0) blend mode 3 @0x4f9ec');
  assert.equal(s5.filter((o) => o.kind === 'centerText').length, 0, 'no title before state 7 (@0x4fb2c sub #7 / bhi skip)');
  const s7 = opsAt(7);
  const txt = s7.find((o) => o.kind === 'centerText');
  assert.ok(txt, 'state 7 draws the room title (Map_drawMapTitle @0x4fb78/@0x4fbac)');
  assert.equal(txt.y, 199, 'y = CY-1 (@0x4fb60-74: ldrh [lcdG,#0x4a] IS CY per DM_Initialize @0x3f644-64 — not lcdH)');
  assert.equal(txt.alphaByte, 30, 'HF_SetAlpha @0x63f3c arm @0x4fb44 mov #0x1e stores the BYTE 30 (not 30 %) @0x63f60');
  assert.equal(txt.alpha255, 30, 'HF_SetAlpha @0x63f3c arm @0x4fb44 mov #0x1e (raw byte) for state 7');
  assert.equal(txt.color, '#cec3a5', 'Map_drawMapTitle 0xccc1a2 through HF_SetColor/MC_grpGetPixelFromRGB 565 expansion');
  assert.equal(opsAt(8).find((o) => o.kind === 'centerText').alphaByte, 80, '@0x4fb50 mov #0x50 for state 8');
  assert.equal(opsAt(8).find((o) => o.kind === 'centerText').alpha255, 80, '@0x4fb50 mov #0x50 for state 8');
  assert.equal(opsAt(10).find((o) => o.kind === 'centerText').alphaByte, 255, 'default 255 between the fade arms');
  assert.equal(opsAt(10).find((o) => o.kind === 'centerText').alpha255, 255, 'no HF_SetAlpha call between the fade arms (@0x4fb60 arm)');
  assert.equal(opsAt(17).find((o) => o.kind === 'centerText').alphaByte, 50, '@0x4fb88 mov #0x32 for state 17');
  assert.equal(opsAt(17).find((o) => o.kind === 'centerText').alpha255, 50, '@0x4fb88 mov #0x32 for state 17');
  const spr = opsAt(2).find((o) => o.kind === 'sprite');
  assert.ok(spr && spr.sprite === 'TITLESPR', 'the banner sprite runs every state 2..17 (SP_drawSprite @0x4fb18, s/SPR_TITLESPR via GameFrame_loadTitleImg @0x4fc04)');
  assert.equal(spr.action, 0, 'floor 0 default in this plan call: action 2*floor');
  assert.equal(opsAt(2).find((o) => o.kind === 'sprite').x, LCD240.CX);
  assert.equal(opsAt(2).find((o) => o.kind === 'sprite').y, LCD240.CY, 'centred (CX, CY) @0x4fb00-0x4fb14');
  assert.equal(opsAt(18).length, 1, 'state 18: ONLY the blend-3 dim survives (@0x4fa10 sub #2 / cmp #0xf misses, @0x4f9b8-0x4f9f8 fill ran for states 0..20)');
  assert.equal(opsAt(18)[0].kind, 'fillBlend');
  assert.equal(opsAt(-1).length, 0, 'the [0x41c] bit-7/negative gate (@0x51e44 tst #0x80) — the VM parks this byte at -1');
  assert.equal(opsAt(20)[0].color, '#918a84', 'state 20 edge colour (literal @0x4fbd4)');
  assert.equal(opsAt(21).length, 0, 'free path @0x4fa34-3c: GameFrame_freeTitleImg + strb -1,[0x41c]');
});

test('banner painter lands real pixels: the dim blends the whole live screen, the title centres on CX, a missing bank fails closed BY NAME', () => {
  const canvas = makeCanvas(240, 400);
  canvas.fillStyle = '#808080';
  canvas.fillRect(0, 0, 240, 400);
  const ops = describeHudTitleBannerDraw({ step: 5, roomTitle: null, lcd: LCD240 });
  const audit = paintRoP3HudTitleBanner(canvas, ops, BANNER_ART);
  assert.equal(audit.painted, 2, 'dim + sprite (no title text op at state 5)');
  assert.deepEqual(audit.missing, []);
  const dimFill = canvas.fills.at(-1);
  assert.equal(dimFill.alpha, 1, 'no-pixel-access double: the audited opaque multiply fallback (the exact 565 path runs wherever getImageData exists)');
  // DM_FillRectBlendingRGB mode 3 (@0x4f9ec) is the MULTIPLY table, not a 50 % mix:
  // over 0x808080, #564c42 lands R5 = 10*16/31 = 5, G6 = 2*(9*16/31) = 8, B5 = 8*16/31 = 4.
  const fb = rop3ArrayFb565(1, 1, new Uint16Array([rop3Pack565(0x808080)]));
  dmFillRectBlendingRGB3(fb, 0, 0, 1, 1, 3, '#564c42');
  assert.equal(fb.data[0], (5 << 11) | (8 << 5) | 4);
  const bigOps = describeHudTitleBannerDraw({ step: 5, roomTitle: null, lcd: { W: 320, H: 480, CX: 160, CY: 240 } });
  assert.equal(bigOps[0].w, 320);
  assert.equal(bigOps[0].h, 480, 'live-size dim spans the LIVE lcd');
  const missAudit = paintRoP3HudTitleBanner(makeCanvas(240, 400), [bigOps[1]], { banks: {} });
  assert.deepEqual(missAudit.missing, ['sprite:TITLESPR'], 'a missing banner sprite bundle is reported by NAME (fail closed, never invented)');
  const childMiss = paintRoP3HudTitleBanner(makeCanvas(240, 400), [{ kind: 'gbmEffect', record: 'i/MGR_TITLESPR', child: 999, x: 120, y: 200, anchor: 0x12 }], { banks: { 'i/MGR_TITLESPR': TITLESPR_IMAGES } });
  assert.deepEqual(childMiss.missing, ['i/MGR_TITLESPR[999]'], 'a missing child is named, never remapped');
});

/* ===================== 6. band-gameover-bake-reference-lcd ================= */

test('gameover derives its strip ladder / bar / centres from LIVE display words (no 240/400/52 baking)', () => {
  const state = createRoP3GameOverState(1);
  const plan = roP3GameOverRenderFrame(state, { lcd: { W: 320, H: 480, CX: 160, CY: 240 } });
  const black = plan.draws[0];
  assert.deepEqual([black.w, black.h], [320, 480], 'the black base rides the LIVE lcd');
  const strips = plan.draws.filter((d) => d.kind === 'gm-strip');
  assert.equal(strips.length, Math.trunc(320 / 18) + 1, 'tiles = live lcdW / live strip width + 1 (@0x44188-@0x44198 __aeabi_uidiv + add #1)');
  assert.equal(strips[0].y, 240 - 0x94, 'graY = live CY-0x94 (@0x441a4/@0x441ac)');
  const bar = plan.draws.find((d) => d.kind === 'fill' && d.color === ROP3_GAMEOVER_TIMING.graTopBarColor);
  assert.equal(bar.h, 240 - 0x94, 'top bar height = the second live sub #0x94 (@0x4426c)');
  assert.equal(bar.w, 320);
  const old = roP3GameOverRenderFrame(state);
  assert.deepEqual(old.draws[0], { kind: 'fill', x: 0, y: 0, w: 240, h: 400, color: '#000000' });
  const oldStrips = old.draws.filter((d) => d.kind === 'gm-strip');
  assert.equal(oldStrips.length, 14, 'the 240x400 model keeps its pixels');
  assert.equal(oldStrips[0].y, 52);
  assert.equal(typeof ROP3_GAMEOVER_TIMING.graY, 'function', 'the timing table exposes FUNCTIONS, not baked numbers');
  assert.equal(typeof ROP3_GAMEOVER_TIMING.graTileCount, 'function');
  assert.equal(rop3GameOverGraY(200), 52);
  assert.equal(rop3GameOverTileCount(240, ROP3_GAMEOVER_ART.strip.width), 13);
  assert.equal(rop3GameOverTopBarHeight(480 >> 1), 92);
  assert.throws(() => ROP3_GAMEOVER_TIMING.graTileCount(undefined), /live lcdW/, 'no silent baked fallback — the live word is REQUIRED');
  void ROP3_GAMEOVER_LCD; void ROP3_GAMEOVER_STATE;
});

/* ================= P3-C05: effect sprites (EventMgr_drawEffSprite @0x43e90) ================= */

test('[P3-C05] layer rule: before drawCloseUp (@0x4c340) unless talk/battle (@0x4c28c)', () => {
  assert.equal(rop3EffSpriteLayer({}), 'preCloseUp');
  assert.equal(rop3EffSpriteLayer({ talk: true }), 'postCloseUp');
  assert.equal(rop3EffSpriteLayer({ battle: true }), 'postCloseUp');
});

test('[P3-C05] renderRoom replays the opening EvtSpr pass: centre slot, under the close-up off-talk, held paints step, skip paints nothing', async () => {
  const ctx = {
    canvas: { width: 240, height: 400 }, save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, fill() {}, stroke() {},
    rect() {}, roundRect() {}, strokeRect() {}, clearRect() {}, fillRect() {}, putImageData() {}, drawImage() {},
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  };
  // software images (.px): the wide-part 565 rasterizer needs no DOM canvas
  const renderer = { ctx, async loadImage(src) { return { __src: String(src), width: 16, height: 16, px: new Uint8ClampedArray(16 * 16 * 4).fill(255) }; } };
  const boot = await createRoP3Boot({ renderer, fetchJson: async (n) => readJson(path.join(A3, n)), href: 'http://localhost/' });
  const s = boot.session;
  s.dialogueRevealProbe = null; // headless: counted boxes close on the VM clock
  s.enterMap(0);
  for (let i = 0; i < 3000 && !(s.evtSprFrame?.length > 0); i += 1) {
    if (s.wait === 'dialogue' && !Number.isInteger(s.dialogue?.dwell)) s.advanceDialogue(); else s.tick();
  }
  assert.equal(s.game.latchedOpcode, 16, 'scene 0 F0 op16[0,0,0,4] @265');
  let r = await boot.renderRoom({ animate: true, closeUp: true });
  const { parts, ...first } = r.evtSpr[0];
  assert.deepEqual(first, { slot: 0, id: 0, name: 's/SPR_EVT_00', container: 'i/MGR_EVT_00', motion: 0, cell: 0, x: 120, y: 200, layer: 'preCloseUp' });
  assert.ok(parts > 0, 'the EVT_00 cell paints through SP_drawSprite flags 0x12');
  assert.ok(!r.mapFx.unpainted.some((u) => u.startsWith('evtSpr')));
  r = await boot.renderRoom({ animate: true, closeUp: true });
  assert.deepEqual(r.evtSpr.map((e) => e.cell), [0], 'a second paint of a ticked frame replays, never steps');
  for (let k = 0; k < 50 && s.wait !== 'dialogue'; k += 1) s.tick();
  assert.equal(Number.isInteger(s.dialogue.dwell), false, 'the first box after op16 is OK-held (op56 t16 @279)');
  const cells = []; const layers = [];
  for (let k = 0; k < 3; k += 1) {
    r = await boot.renderRoom({ animate: true, eventTop: false, closeUp: true });
    cells.push(r.evtSpr[0].cell); layers.push(r.evtSpr[0].layer);
  }
  r = await boot.renderRoom({ animate: false, eventTop: false, closeUp: true });
  cells.push(r.evtSpr[0].cell);
  assert.deepEqual(cells.map((c) => c - cells[0]), [0, 1, 2, 2], 'held frames: one walk per animated paint without a tick; animate:false only replays');
  assert.deepEqual(layers, ['postCloseUp', 'postCloseUp', 'postCloseUp'], 'isTalkState -> after drawCloseUp (@0x4c28c)');
  s.skipping = true;
  const before = s.evtSpr.slots[0].frame;
  r = await boot.renderRoom({ animate: true, eventTop: false });
  assert.deepEqual(r.evtSpr, [], 'Render draws nothing while the skip byte holds (@0x4c034/@0x4c03c)');
  assert.equal(s.evtSpr.slots[0].frame, before, 'and walks nothing');
});

/* ================= P3-C06: offscreen snapshot (EventMgr_setGrayScale @0x42748 / drawOffScreen @0x426b0) ================= */

test('[P3-C06] renderRoom shows the grey snapshot while [em+0x5f8] != 0: captured once, re-blitted, the live room not painted (scene 48 entry op76)', async () => {
  const puts = [];
  const ctx = {
    canvas: { width: 240, height: 400 }, save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, fill() {}, stroke() {},
    rect() {}, roundRect() {}, strokeRect() {}, clearRect() {}, fillRect() {}, drawImage() {},
    putImageData(d) { puts.push(d); },
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  };
  const renderer = { ctx, async loadImage(src) { return { __src: String(src), width: 16, height: 16, px: new Uint8ClampedArray(16 * 16 * 4).fill(255) }; } };
  const boot = await createRoP3Boot({ renderer, fetchJson: async (n) => readJson(path.join(A3, n)), href: 'http://localhost/' });
  const s = boot.session;
  s.dialogueRevealProbe = null;
  s.enterMap(48); // entry chunk 0: op80 @0, op76[1] @9, op1 @11 ... op56 @27 ... op76[0] @43, op61[32] @49
  for (let i = 0; i < 400 && s.offscreenMode !== 2; i += 1) s.tick();
  assert.deepEqual([s.offscreenMode, s.game.latchedOpcode], [2, 76]);
  const a = puts.length;
  const r1 = await boot.renderRoom({ animate: true, closeUp: true });
  assert.deepEqual(r1.offscreen, { mode: 2, seq: s.offscreenLoad.seq, status: 'exact', snapshot: true, captured: true });
  assert.deepEqual(r1.mapFx.ops, [], 'no Map_drawMap @0x4c294: drawOffScreen @0x4c090 replaces it');
  assert.equal(r1.spritesDrawn, 0);
  const p1 = puts.slice(a);
  s.tick();
  const b = puts.length;
  const r2 = await boot.renderRoom({ animate: true, closeUp: true });
  assert.equal(r2.offscreen.captured, false, 'one capture per load');
  assert.equal(r2.frameCount, r1.frameCount + 1, 'MainFrame_Process still steps on offscreen frames');
  assert.deepEqual(p1.filter((d) => puts.slice(b).includes(d)).map((d) => [d.width, d.height]), [[240, 400]], 'the same snapshot is re-blitted');
  const r3 = await boot.renderRoom({ animate: false, closeUp: true });
  assert.equal(r3.frameCount, r2.frameCount, 'a replay paint does not step');
  for (let k = 0; k < 2000 && s.offscreenMode !== 0; k += 1) {
    if (s.wait === 'dialogue' && !Number.isInteger(s.dialogue?.dwell)) s.advanceDialogue(); else s.tick();
  }
  assert.deepEqual([s.offscreenMode, s.mapId], [0, 48], 'op76[0] @43 before the op61 hand-off');
  const r4 = await boot.renderRoom({ animate: true, closeUp: true });
  assert.equal(r4.offscreen, null);
  assert.ok(r4.mapFx.ops.length > 1, 'the live room is painted again');
});

/* ================= P3-C07: the see-time clock in the drawScreenEffect slot ================= */

test('[P3-C07] renderRoom paints the see-time clock after the EvtSpr pass: the opening op29 face (replayed, not stepped) and the op35 warp', async () => {
  const man = readJson(path.join(A3, 'manifest.json'));
  const seeId = man.images.find((im) => im.id === man.records.find((r) => r.name === 'i/IMG_SEETIME_NUM').imageIds[0]).id;
  const blits = [];
  const ctx = {
    canvas: { width: 240, height: 400 }, save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, fill() {}, stroke() {},
    rect() {}, roundRect() {}, strokeRect() {}, clearRect() {}, fillRect() {}, putImageData() {},
    drawImage(image, ...a) { if (image?.__see) blits.push(a); },
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  };
  const renderer = {
    ctx,
    async loadImage(src) {
      const see = String(src).includes(seeId);
      return { __src: String(src), __see: see, width: see ? 88 : 16, height: see ? 14 : 16, px: new Uint8ClampedArray((see ? 88 * 14 : 256) * 4).fill(255) };
    },
  };
  const boot = await createRoP3Boot({ renderer, fetchJson: async (n) => readJson(path.join(A3, n)), href: 'http://localhost/' });
  const s = boot.session;
  s.dialogueRevealProbe = null;
  s.enterMap(0);
  const step = () => { if (s.wait === 'dialogue' && !Number.isInteger(s.dialogue?.dwell)) s.advanceDialogue(); else s.tick(); };
  for (let i = 0; i < 3000 && !s.seeTimeFrame; i += 1) step();
  assert.equal(s.game.latchedOpcode, 29, 'scene 0 F0 op29[1,24,0] @183');
  let r = await boot.renderRoom({ animate: true, closeUp: true });
  assert.deepEqual([r.seeTime.state, r.seeTime.hour, r.seeTime.min, r.seeTime.fills, r.seeTime.clips], [0, 24, 0, 0, 8]);
  assert.deepEqual(blits, [[16, 0, 8, 14, 82, 269, 8, 14], [32, 0, 8, 14, 94, 269, 8, 14], [80, 0, 8, 14, 102, 269, 8, 14], [0, 0, 8, 14, 110, 269, 8, 14],
    [0, 0, 8, 14, 122, 269, 8, 14], [80, 0, 8, 14, 130, 269, 8, 14], [0, 0, 8, 14, 138, 269, 8, 14], [8, 0, 8, 14, 150, 269, 8, 14]], '24:00:01 at CY + 0x45');
  assert.ok(!r.mapFx.unpainted.some((u) => u.startsWith('seeTime')));
  const counter = s.game.seeTime.counter;
  blits.length = 0;
  r = await boot.renderRoom({ animate: false, closeUp: true });
  assert.deepEqual([blits.length, s.game.seeTime.counter], [8, counter], 'a replay paint redraws, never steps');
  for (let i = 0; i < 5000 && s.seeTimeFrame?.state !== 10 && s.wait !== 'select'; i += 1) step();
  blits.length = 0;
  r = await boot.renderRoom({ animate: true, closeUp: true });
  assert.deepEqual([r.seeTime.state, r.seeTime.sec, r.seeTime.fills, r.seeTime.clips], [10, 3, 1, 8], 'op35 F1 @10: DM_FillRectRGB(LCD) @0x44d24 then the digits');
  assert.deepEqual(blits.map((b) => [b[4], b[5], b[0]]), [[82, 196, 16], [94, 196, 32], [102, 196, 80], [110, 196, 0], [122, 196, 0], [130, 196, 80], [138, 196, 0], [150, 196, 24]]);
});

test('[P3-C10] renderRoom paints the VM par draws (scene 1 at idle): po/SPR_PO_00 + po/MGR_PO_00, none unpainted', async () => {
  const renderer = fakeBootRenderer();
  const boot = await createRoP3Boot({ renderer, fetchJson: async (n) => readJson(path.join(A3, n)), href: 'http://localhost/' });
  const s = boot.session;
  s.dialogueRevealProbe = null;
  s.enterMap(1);
  for (let i = 0; i < 400 && !(s.wait === null && s.funcQueue.length === 0); i += 1) {
    if (s.wait === 'dialogue' && !Number.isInteger(s.dialogue?.dwell)) s.advanceDialogue(); else if (s.wait === 'popup') { if (s.popup !== null) s.dismissPopup(); else s.tick(); } else s.tick();
  }
  s.tick();
  const live = s.world3Frame.filter((o) => o.op === 'parParticle');
  assert.ok(live.length > 0);
  assert.ok(live.every((o) => o.definition === 'po/SPR_PO_00' && o.container === 'po/MGR_PO_00'));
  const r = await boot.renderRoom({ animate: false });
  assert.equal(r.mapFx.ops.filter((o) => o === 'parParticle').length, live.length);
  assert.ok(!r.mapFx.unpainted.some((u) => String(u).startsWith('parArt:')), 'staged art paints');
});

test('[P3-C08] renderRoom paints Map_EffdrawMap after the room ops: the inverted map image, the redrawn objects and par draws', async () => {
  const renderer = fakeBootRenderer();
  const boot = await createRoP3Boot({ renderer, fetchJson: async (n) => readJson(path.join(A3, n)), href: 'http://localhost/' });
  const s = boot.session;
  s.dialogueRevealProbe = null;
  s.enterMap(1);
  for (let i = 0; i < 400 && !(s.wait === null && s.funcQueue.length === 0); i += 1) {
    if (s.wait === 'dialogue' && !Number.isInteger(s.dialogue?.dwell)) s.advanceDialogue(); else if (s.wait === 'popup') { if (s.popup !== null) s.dismissPopup(); else s.tick(); } else s.tick();
  }
  s.execute({ id: 0, pc: 0 }, { opcode: 20, operands: [17], offset: 0 });
  s.execute({ id: 0, pc: 0 }, { opcode: 13, operands: [5], offset: 0 }); // an event-owned frame (wait 'delay')
  s.tick();
  assert.equal(s.world3EffFrame[0].op, 'effMapImg');
  const r = await boot.renderRoom({ animate: false });
  assert.equal(r.effDraw.mapImg, 'effect', 'GM_DrawEffectClip blend 17 -> the 565 rasterizer arm');
  assert.equal(r.effDraw.particles, s.world3EffFrame.filter((o) => o.op === 'parParticle').length);
  const effObjects = s.world3EffFrame.filter((o) => o.op === 'effObject' && (o.kind === 1 || o.kind === 3)).length;
  assert.ok(r.effDraw.objects <= effObjects);
  s.execute({ id: 0, pc: 0 }, { opcode: 21, operands: [], offset: 0 });
  s.tick();
  const r2 = await boot.renderRoom({ animate: false });
  assert.equal(r2.effDraw, null, 'latch off: no redraw');
});

test('[P3-C43] a drawCursor-0 surface drops only the cursor ops of the idle frame (bag / GameMenu / MissionMenu / MiniMap)', async () => {
  const dims = new Map(manifest.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', textBaseline: '',
    save() {}, restore() {}, translate() {}, scale() {}, fillRect() {}, drawImage() {}, fillText() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), putImageData() {},
  };
  const renderer = { ctx, loadImage: async (src) => { const d = dims.get(src) ?? { width: 0, height: 0 }; return { width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) }; } };
  const boot = await createRoP3Boot({ renderer, fetchJson: async (n) => readJson(path.join(A3, n)), href: 'http://localhost/?game=3', setStatus: () => {} });
  const s = boot.session;
  boot.enterScene(1);
  for (let guard = 0; ; guard += 1) { // settle the entry (the worldScene1 rule of rop3-audit-G3-host)
    assert.ok(guard < 8000, 'scene 1 settles');
    if (s.wait === 'dialogue' && !((s.dialogue?.dwell ?? 0) > 0)) { s.advanceDialogue(); continue; }
    if (s.wait === 'closeUp') { s.releaseCloseUp(); s.tick(); continue; }
    if (s.wait === 'select') { s.respondSelect(0); continue; }
    if (s.wait === 'popup') { if (s.popup !== null) s.dismissPopup(); else s.tick(50); continue; }
    if (s.wait === null && s.funcQueue.length === 0) break;
    s.tick(50);
  }
  s.tick(50); // one GameFrame_Render frame: Map_drawMap(1) @0x51e08
  assert.ok(s.world3Frame.some((o) => o.op === 'cursor'), 'the idle frame carries the cursor');
  const live = await boot.renderRoom({ animate: false });
  const bag = await boot.renderRoom({ animate: false, drawCursor: 0 });
  assert.ok(live.mapFx.ops.includes('cursor'), 'GameFrame_Render paints it');
  assert.deepEqual(bag.mapFx.ops, live.mapFx.ops.filter((o) => o !== 'cursor'), 'drawCursor 0 drops only the cursor op');
  const q = { bag: Array(16).fill(-1), state: 1, sel: 0, cur0: 0, count4: 0, held6: 0, init8: 0, anim: 0, disasm: -1, mergeItem: -1, partner: -1,
    menuCur: 0, chars: 0, passCur: 0, frame: 1, loop: 0, cursorItem: -1, cm: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]], roster: [] };
  // S04-06 (native): QuickMenu_Render @0x89b78-@0x89b80 calls Map_drawMap(0)
  // EVERY frame — a fresh draw, not the preceding idle frame's replay (the old
  // expectation below pinned that non-native replay). The menu frame also
  // runs MainFrame_Process @0x6e4d8 and the real particle clock
  // (ParticleOnIdle @0x85a78 via Objects_drawObject kind-5 @0x83e8c).
  const beforeClock = s._particleClockMs | 0;
  const r = await boot.paintQuickMenu({ q, snapshot: null, text: () => '', itemName: () => '', itemDsc: () => '', charAt: () => -1, charName: () => '', charJob: () => '' });
  assert.ok(!r.roomOps.includes('cursor'), 'QuickMenu_Render @0x89b78 passes drawCursor 0');
  assert.ok(r.roomOps.includes('mapImg'), 'QuickMenu_Render @0x89b80 draws the live room, not a cached replay');
  // QuickMenu_initFrame @0x87e64 -> MainFrame_InitFrame @0x6e4c4 zeroes the
  // shared counter; the SAME frame's Render reads the bag frame (0, 1, ...),
  // it does not count a second time (review P3L1-INT-01 item 4).
  assert.equal(s._mainFrameCount | 0, q.frame | 0, 'the menu room draw reads QuickMenu\'s MainFrame counter');
  assert.equal((s._particleClockMs | 0) - beforeClock, 50, 'the menu draw idles the par set at the current clock');
  assert.deepEqual(r.roomOps, s.world3Frame.filter((o) => o.op !== 'cursor').map((o) => o.op), 'the painted ops are the fresh Map_drawMap(0) list');
  const src = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop3', 'boot.js'), 'utf8');
  for (const fn of ['async function captureQuickMenuSnapshot()', 'async function captureGameMenuSnapshot(', 'async function paintNotebookHud(']) {
    const at = src.indexOf(fn);
    assert.ok(at > 0, fn);
    assert.match(src.slice(at, src.indexOf('\n  }\n', at)), /renderRoom\(\{[^}]*drawCursor: 0[^}]*\}\)/, `${fn} paints with drawCursor 0`);
  }
});
