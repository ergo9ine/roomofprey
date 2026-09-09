/** [P3-C07] The see-time clock painter — EventMgr_drawEvtEffSeeTime @0x445a8
 *  (op29 face states 0..2, op35 warp states 10..12). Geometry vectors: the
 *  guest under Unicorn (tools/rop-audit/rop3_dlg_guest.py, real GM_LoadImage,
 *  GM_DrawEffectClip/DM_FillRectRGB logged; 2541 frames reproduced). Pixels:
 *  the 565 guest (real GM_DrawEffectClip -> GM_DrawImageRotateClip @0x5afcc)
 *  vs the staged PNG blitted at rop3SeeTimeDraws' cells. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { rop3SeeTimeDraws, ROP3_SEETIME_IMAGE } from '../src/render/rop3/effects.js';
import { decodeRoP3FunctionChunk } from '../src/game/rop3/opcode.js';
import { decodePngRgba } from './rop2-pixel-oracle.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ELF = fs.readFileSync(path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32'));
const W = 240; const H = 400;
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'manifest.json'), 'utf8'));
const rec = manifest.records.find((r) => r.name === ROP3_SEETIME_IMAGE);
const img = manifest.images.find((i) => i.id === rec.imageIds[0]);
const png = decodePngRgba(path.join(ROOT, 'public', img.src));
const cstr = (va) => { let s = ''; for (let a = va; ELF[a] !== 0; a += 1) s += String.fromCharCode(ELF[a]); return s; };
function seedWords(seed) {
  let s = (seed >>> 0) || 1;
  const out = new Uint16Array(W * H);
  for (let i = 0; i < W * H; i += 1) { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; out[i] = s >>> 16; }
  return out;
}
const sha = (a) => crypto.createHash('sha256').update(Buffer.from(a.buffer, a.byteOffset, a.byteLength)).digest('hex');
const at = (f, lcdH = 400) => rop3SeeTimeDraws(f, { lcdW: 240, lcdH, imgW: 88, imgH: 14 });
const clips = (o) => o.filter((d) => d.op === 'clip');
const X = [82, 94, 102, 110, 122, 130, 138, 150];
function paint(fb, draws) {
  for (const d of draws) {
    if (d.op === 'fill') { for (let y = Math.max(0, d.y); y < Math.min(H, d.y + d.h); y += 1) fb.fill(d.color, y * W + Math.max(0, d.x), y * W + Math.min(W, d.x + d.w)); continue; }
    for (let yy = 0; yy < d.h; yy += 1) {
      for (let xx = 0; xx < d.w; xx += 1) {
        const i = ((d.sy + yy) * png.width + d.sx + xx) * 4;
        if (png.px[i + 3] === 0) continue; // palette index 0 (zeroSkipped) is transparent
        const x = d.x + xx; const y = d.y + yy;
        if (x >= 0 && y >= 0 && x < W && y < H) fb[y * W + x] = ((png.px[i] >> 3) << 11) | ((png.px[i + 1] >> 2) << 5) | (png.px[i + 2] >> 3);
      }
    }
  }
}

test('the art and its loader: "i/IMG_SEETIME_NUM" @0x9fdb8, 88x14 = eleven 8-px cells', () => {
  assert.equal(cstr(0x9fdb8), ROP3_SEETIME_IMAGE);
  assert.deepEqual([img.width, img.height, png.width, png.height], [88, 14, 88, 14]);
});

test('geometry vectors (Unicorn): face states, warp states, LCD height, odd states', () => {
  const row = (f, lcdH) => { const o = at(f, lcdH); const c = clips(o); return [o.some((d) => d.op === 'fill'), c[0]?.y ?? null, c.map((d) => d.x), c.map((d) => d.sx), c.every((d) => d.w === 8 && d.h === 14 && d.sy === 0)]; };
  for (const [f, lcdH, fill, y, sx] of [
    [{ state: 0, hour: 24, min: 0, sec: 0 }, 400, false, 269, [16, 32, 80, 0, 0, 80, 0, 8]],
    [{ state: 1, hour: 24, min: 0, sec: 0 }, 400, false, 270, [16, 32, 80, 0, 0, 80, 0, 16]],
    [{ state: 2, hour: 24, min: 0, sec: 3 }, 400, false, 271, [16, 32, 80, 0, 0, 80, 0, 24]],
    [{ state: 0, hour: 9, min: 30, sec: 0 }, 320, false, 229, [0, 72, 80, 24, 0, 80, 0, 8]],
    [{ state: 2, hour: 23, min: 50, sec: 0 }, 400, false, 271, [16, 24, 80, 40, 0, 80, 0, 24]],
    [{ state: 10, hour: 24, min: 0, sec: 3 }, 400, true, 196, [16, 32, 80, 0, 0, 80, 0, 24]],
    [{ state: 10, hour: 24, min: 0, sec: 0 }, 400, true, 193, [16, 32, 80, 0, 0, 80, 0, 0]],
    [{ state: 11, hour: 0, min: 7, sec: 14 }, 400, true, 193, [0, 0, 80, 0, 56, 80, 8, 32]],
    [{ state: 12, hour: 9, min: 30, sec: 0 }, 400, true, 193, [0, 72, 80, 24, 0, 80, 0, 0]],
    [{ state: 12, hour: 9, min: 30, sec: 3 }, 320, true, 156, [0, 72, 80, 24, 0, 80, 0, 24]],
    [{ state: 3, hour: 5, min: 7, sec: 45 }, 400, false, 269, [0, 40, 80, 0, 56, 80, 0, 0]],
    [{ state: 13, hour: 5, min: 7, sec: 45 }, 400, true, 193, [0, 40, 80, 0, 56, 80, 32, 40]],
    [{ state: 0x80, hour: 5, min: 7, sec: 45 }, 400, false, 269, [0, 40, 80, 0, 56, 80, 0, 0]],
    [{ state: 0, hour: 0xfb, min: 0xf9, sec: 0 }, 400, false, 269, [0, -40, 80, 0, -56, 80, 0, 8]],
    [{ state: 10, hour: 99, min: 59, sec: 0xfe }, 400, true, 191, [72, 72, 80, 40, 72, 80, 0, -16]],
  ]) assert.deepEqual(row(f, lcdH), [fill, y, X, sx, true], JSON.stringify(f));
  assert.deepEqual(at({ state: 0xff, hour: 1, min: 2, sec: 3 }), [], 'state -1 draws nothing (@0x445ec)');
  assert.deepEqual(at({ state: 10, hour: 1, min: 2, sec: 3 })[0], { op: 'fill', x: 0, y: 0, w: 240, h: 400, color: 0 });
  assert.deepEqual(rop3SeeTimeDraws({ state: 0, hour: 1, min: 2, sec: 3 }, { lcdW: 240, lcdH: 400 }).map((d) => [d.w, d.h]), Array(8).fill([0, 0]), 'unstaged art: GM_LoadImage failed -> 0-size cells');
});

test('pixels: the staged PNG at rop3SeeTimeDraws cells == the native GM_DrawEffectClip / DM_FillRectRGB frames (Unicorn sha256)', () => {
  const face = at({ state: 0, hour: 24, min: 0, sec: 0 });
  const black = new Uint16Array(W * H); paint(black, face);
  assert.equal(sha(black), '7082cce11036dd527da0dad9c14b2f8113b01f11d25db46353c099670879b527', 'setEvtEffSeeTime(1,24,0), first frame, black LCD');
  assert.equal(black.reduce((n, v) => n + (v !== 0 ? 1 : 0), 0), 354);
  const seeded = seedWords(0x1234); paint(seeded, face);
  assert.equal(sha(seeded), '7878a98a2ea820d8ef18211719c81d33c3ca4263ca47f98fb08f8b3bdd6b8e8c', 'the same over seed 0x1234 (index 0 transparent)');
  const warp = seedWords(0x1234); paint(warp, at({ state: 10, hour: 24, min: 0, sec: 3 }));
  assert.equal(sha(warp), '6f03060d111794a855604bfaf9ccbdd64c5988729b5b46fe51a8383ec32d30e5', 'setEvtEffWrapTime(24,0,9,30), first frame: black LCD + 24:00:03');
});

test('every shipped op29 time draws eight in-LCD cells of the strip', () => {
  const maps = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'maps.json'), 'utf8'));
  let n = 0;
  for (const s of maps.scenes) {
    for (const c of s.functions.chunks) {
      let ins;
      try { ins = decodeRoP3FunctionChunk(c.hex); } catch { continue; } // the census decoder's own rule
      for (const i of ins) {
        if (i.opcode !== 29 || i.operands[0] === 0) continue;
        n += 1;
        for (const state of [0, 1, 2]) {
          for (const d of clips(at({ state, hour: i.operands[1], min: i.operands[2], sec: 0 }))) {
            assert.ok(d.x >= 0 && d.x + d.w <= W && d.y >= 0 && d.y + d.h <= H && d.sx >= 0 && d.sx <= 80 && d.sx % 8 === 0);
          }
        }
      }
    }
  }
  assert.equal(n, 38, '38 op29 on-sites');
});
