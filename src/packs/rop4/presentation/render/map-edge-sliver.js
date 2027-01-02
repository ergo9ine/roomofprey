// @ts-check
/*
 * Pack-4 `GameFrame::DrawMapSetBack 0x94a64`: the animated map-edge sliver (sprite def 0x857 = 2135 over image df2123_0, loaded by
 * `GameFrame::LoadMapSetBack 0x94b30` into gameframe+0x138), drawn right after the map while the GameFrame byte [+0x180]
 * (`GameFrame::SetMapSetBack 0x93e14`, written by condition 18: slot == 1) is set.
 *
 *   gate    [G+0x98] camera, [G+0x94] background: `ldrsh [cam+0x18] (curY) + ldrsh [cam+0x10] (viewH) >= ldrsh [bg+8] (image height) - 15`
 *           (0x94a88-0x94aa0, `blt 0x94afc` skips)
 *   call    SP_DrawSprite_Res 0xca404 (-> SP_DrawSpriteEff 0xc9f2c) with the resource at +0x138, action 0 / sub 0, the frame byte
 *           [+0x178] by reference, x = [GameFrame+0x84] (the playfield centre, (lcdW - 40) / 2), y = [+0x80] + [+0x90] - 5
 *           (lcdH - 5), anchor 0x12, then `[+0x178] += 1` (0x94af0-0x94af8, only when drawn)
 * The part kinds, the frame clamp (> max or < 0 -> 0) and the effect blends are the generic definition player (uisprite.js spDrawEff).
 * Vectors: tests/fixtures/rop4-parity-text/mapsetback-vectors.json (tools/rop-audit/rop4-mapsetback-cpu.py).
 */
import { Gfx } from './ui-gfx.js';
import { spDrawEff } from './ui-sprite.js';
import { Fb565, prepareImage } from './ui565.js';

export const MAPSETBACK_DEF = 0x857; // `mov r2,#0x850 0x94b44` + `add r2,r2,#7 0x94b50`
export const MAPSETBACK_IMG = 'df2123_0'; // `mov r3,#0x840 0x94b48` + `add r3,r3,#0xb 0x94b54` = 0x84b

const s16 = /** @param {any} v */ (v) => ((v & 0xffff) << 16) >> 16;
const E5 = /** @param {any} v */ (v) => (v << 3) | (v >> 2);
const E6 = /** @param {any} v */ (v) => (v << 2) | (v >> 4);

/* The gate 0x94a88-0x94aa0. */
/**
 * @param {any} curY
 */
export function mapSetBackShown({ curY, viewH, imgH }) {
  return s16(curY) + s16(viewH) >= s16(imgH) - 0xf;
}

/* `assets`: a createUiAssets() provider (src/ui/rop4/assets.js) or the node helper with the same sync surface. */
/**
 * @param {any} assets
 */
export function createMapSetBack({ assets, lcd = { w: 400, h: 240 } }) {
  const prepared = new Map();
  const frameRef = { value: 0 }; // [GameFrame+0x178] (the native byte is signed in the player's clamp)
  const x = (lcd.w - 0x28) >> 1;
  const y = lcd.h - 5;
  const gbm = /** @param {any} _child @param {any} sub */ (_child, sub) => assets.handle(MAPSETBACK_IMG, sub);
  const imageOf = /** @param {any} rec @param {any} child */ (rec, child) => {
    const k = `${rec}:${child}`;
    if (!prepared.has(k)) prepared.set(k, prepareImage(assets.childData(rec, child)));
    return prepared.get(k);
  };
  const api = {
    lastOps: null, // the ops of the latest step (null while the gate is closed)
    async preload() { await assets.preloadDefs([MAPSETBACK_DEF]); await assets.preloadContainers([MAPSETBACK_IMG]); },
    get counter() { return frameRef.value & 0xff; },
    /* One DrawMapSetBack call: the region ops of this frame, or null when the gate is closed (the counter stays). */
    /**
     * @param {any} cam
     */
    step(cam) {
      if (!mapSetBackShown(cam)) { api.lastOps = null; return null; }
      const g = new Gfx({ width: lcd.w, height: lcd.h });
      spDrawEff(g, assets.def(MAPSETBACK_DEF), gbm, 0, 0, frameRef, x, y, -1, -1, false);
      frameRef.value = (((frameRef.value + 1) & 0xff) << 24) >> 24; // `ldrb; add #1; strb` 0x94af0-0x94af8 (read back signed)
      api.lastOps = g.ops;
      return g.ops;
    },
    /* Blit ops over an RGBA frame (the canvas pixels are quantised to 565 first, like the event layer). */
    /**
     * @param {any} rgba
     * @param {any} ops
     * @param {any} w
     * @param {any} h
     */
    paint(rgba, ops, w = lcd.w, h = lcd.h) {
      if (!ops || ops.length === 0) return;
      const fb = new Fb565(w, h);
      for (let i = 0, p = 0; i < fb.data.length; i += 1, p += 4) fb.data[i] = ((rgba[p] >> 3) << 11) | ((rgba[p + 1] >> 2) << 5) | (rgba[p + 2] >> 3);
      for (const op of ops) {
        if (op.op !== 'region') continue;
        fb.alpha = op.alpha; fb.blendMode = op.mode;
        fb.drawRegion(imageOf(op.rec, op.child), op.sx, op.sy, op.w, op.h, op.t, op.x, op.y, op.anchor);
        fb.alpha = 0xff; fb.blendMode = 0;
      }
      for (let i = 0, p = 0; i < fb.data.length; i += 1, p += 4) {
        const v = fb.data[i];
        rgba[p] = E5((v >> 11) & 31); rgba[p + 1] = E6((v >> 5) & 63); rgba[p + 2] = E5(v & 31); rgba[p + 3] = 255;
      }
    },
  };
  return api;
}
