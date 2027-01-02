// @ts-check
/* RoP4 cursor sprite resources + the draw environment of src/game/rop4/cursorframe4.js.
 *
 *  `Cursor::LoadRes 0x60508` loads three sprite resources through `SpriteMgr::SP_LoadSpriteRes 0xcb094`:
 *  slot 0 (the hand) definition df1879 / images df1876, slot 1 (the foot / item cursor) df1880 / df1877, slot 2 (the
 *  tap ripple) df1881 / df1878. `SP_DrawSprite 0xca4bc` over them is `spDrawEff` (uisprite.js) with both override
 *  shorts -1 - the same player the room objects use (objectrt.js), replayed against the ARM code by
 *  tests/rop4-parity-room-cursor.test.js.
 */
import { spDrawEff, spMaxFrame, spriteResource } from './ui-sprite.js';
import { Fb565 } from './ui565.js';
import { makeObjectEnv4 } from './object-runtime.js';

export const ROP4_CURSOR_SLOTS = Object.freeze([
  Object.freeze({ def: 1879, img: 1876 }),
  Object.freeze({ def: 1880, img: 1877 }),
  Object.freeze({ def: 1881, img: 1878 }),
]);

/* Fetch + parse the three definitions and the image containers they reference.
 *  `loadDef(id)` -> parsed def; `loadDoc(name)` -> staged image document. */
/**
 * @param {any} loadDef
 */
export async function loadCursorSprites4({ loadDef, loadDoc }) {
  const defs = [];
  const sprites = [];
  const docs = new Map();
  for (const s of ROP4_CURSOR_SLOTS) {
    const def = await loadDef(s.def);
    defs.push(def);
    const spr = spriteResource(def, s.img);
    sprites.push(spr);
    for (const name of spr.containers) if (!docs.has(name)) docs.set(name, await loadDoc(name));
  }
  return { defs, sprites, docs };
}

/* The `env` cursorframe4.js needs, drawing onto the 565 surface `fb` ({ w, h, px }). */
/**
 * @param {any} res
 * @param {any} fb
 * @param {any} imageCache
 */
export function makeCursorDrawEnv4(res, fb, imageCache = new Map()) {
  const oenv = makeObjectEnv4({
    fb: new Fb565(fb.w, fb.h, fb.px), defOf: () => null, docOf: /** @param {any} name */ (name) => res.docs.get(name) ?? null, imageCache,
  });
  return {
    maxFrame: /** @param {any} slot @param {any} action @param {any} sub */ (slot, action, sub) => spMaxFrame(res.defs[slot], action, sub),
    drawSprite: /** @param {any} slot */ ({ slot, action, dir, frame, x, y }) => {
      const frameRef = { value: frame };
      const spr = res.sprites[slot];
      spDrawEff(oenv.gfx, res.defs[slot], /** @param {any} child @param {any} subIdx */ (child, subIdx) => oenv.images.handle(spr.containers[child], subIdx), action, dir, frameRef, x, y, -1, -1, false);
      return frameRef.value & 0xff;
    },
  };
}
