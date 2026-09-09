/** RoP6 (grey-city 2) Save/Load corner paint: the form-17 Save/Load button art.
 *
 * The device paints the two sprites (set 81 data ? save, set 80 data ? load)
 * at their blob rects whenever `[0x1bc]==0` (`Show @0x178c6a-@0x178c98`),
 * resting at state 0 = data 1 (`Construct: ChangeState(0) sticks when its
 * runner exists @0x1bc852-5a`; data 1 = 9 cuts), and hides them after the
 * Cancel ChangeState(2) hide-anim (10-cut data 2 → `ChangeState(-1)` +
 * `Show(0) @0x1bc650-66`). The twins are never painted (always hidden).
 * Dialog pixels belong to P6-CA popup-paint (imported by the host, not here).
 *
 * Pure canvas-2d-shaped calls (`setFill`, `fillRect`, `drawImage`) so tests
 * drive a software raster and count ink (trap #7: hidden paints nothing; a
 * blank buffer fails). Frames carry the real set/data ids; when the loader
 * has no pixels the sprite paints as a flagged outline stand-in, never blank.
 * @module render/rop6/saveload-paint
 */
import { ROP6_SAVELOAD_MEMBERS, roP6SaveLoadCornerVisible } from '../../ui/rop6/saveload.js';

/** Stand-in fill styles (flagged: loader had no pixels for the frame). */
export const ROP6_SAVELOAD_STANDIN = Object.freeze({
  save: 'saveload-save-standin',
  load: 'saveload-load-standin',
});

/** Build the corner plan (no canvas needed): one frame op per shown sprite. */
export function planRoP6SaveLoadCorner(state) {
  const visible = roP6SaveLoadCornerVisible(state);
  const sprites = [];
  if (visible) {
    for (const m of ROP6_SAVELOAD_MEMBERS) {
      if (m.key !== 'saveSprite' && m.key !== 'loadSprite') continue;
      sprites.push({
        key: m.key,
        set: m.sprite.set,
        data: m.sprite.restData,
        state: m.sprite.rest,
        frame: 0,
        cuts: m.sprite.restCuts,
        rect: { ...m.abs },
      });
    }
  }
  return {
    shown: visible,
    sprites,
    anim: state.hiddenByCancel
      ? { sprites: ['saveSprite', 'loadSprite'], cuts: 10, endsHidden: true }
      : null,
  };
}

/**
 * Paint the plan. `assets.get(set, data, frame)` returns pixels (opaque to
 * this module) or null; null paints the flagged outline stand-in. Returns
 * `{ ops, ink, standIn }` for numeric tests.
 */
export function paintRoP6SaveLoadCorner(ctx, plan, assets = { get: () => null }) {
  let ops = 0;
  let ink = 0;
  let standIn = 0;
  for (const s of plan.sprites) {
    const art = assets.get(s.set, s.data, s.frame);
    if (art) {
      ctx.drawImage(art, s.rect.x, s.rect.y, s.rect.w, s.rect.h);
      ops += 1;
      ink += Math.max(0, s.rect.w) * Math.max(0, s.rect.h);
    } else {
      ctx.setFill(s.key === 'saveSprite' ? ROP6_SAVELOAD_STANDIN.save : ROP6_SAVELOAD_STANDIN.load);
      ctx.fillRect(s.rect.x, s.rect.y, s.rect.w, s.rect.h);
      ops += 1;
      standIn += 1;
      ink += Math.max(0, s.rect.w) * Math.max(0, s.rect.h);
    }
  }
  return { ops, ink, standIn };
}
