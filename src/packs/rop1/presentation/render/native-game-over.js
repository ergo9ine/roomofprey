// @ts-check
/** Native game-over render plans + guarded canvas paint.
 *
 * Contract: `.analysis/opencode/native-gameover-presentation-contract.md`
 * plus `native-menu-family-a-gameover-draw.txt` (authoritative instruction
 * order, including alpha reset and black bars). Coordinates are original
 * 240x400 logical px.
 *
 * Plans are pure data over a `createNativeGameOver` snapshot; painting
 * reuses the current Renderer APIs (`drawSpriteParts`, `drawAnchored`,
 * `clear`) with original PNG/color-key decoding and original sprite parts
 * via `directionParts`. No guessed fallback art and no swallowed missing
 * asset errors: absent images/parts throw BEFORE the shared context is
 * touched (zero partial visible writes). Stale/destroyed owners never
 * paint.
 *
 * Provenance (contract "Kind2 sky composition" + draw dump):
 * - drawSky(1) uses REM2 (_titleSprite): REM2[8] at (120,skyY) anchor
 *   0x14, REM2[10] same point anchor 0x11; drawSky(0) uses REM1
 *   (_sprMiniMap): REM1[8] anchor 0x12. GOT literals 0x3ee28/0x3ee34.
 * - Both draw REC1 seq0 dir1 frame0, then seq1 dir1 animated stored
 *   frame, at origin (120,skyY); seq1 counters are SEPARATE per REM
 *   instance (stored returnedFrame+1 each committed drew frame).
 * - H>206 resets alpha and covers top/bottom 97px black; footerY 298.
 * - drawMovieFrame barHeight is 27+(H-206)/2 (124 at H400); mode1 solid
 *   bars, mode0 bars with (255-alpha)&255; bars only, sky owns sprites.
 * - RenderSky 10/11: drawSky(1), movie-frame(1), full white 255-alpha
 *   while alpha<255. State12: drawSky(0), movie-frame(0) fade plus full
 *   backdrop RGB(62,52,39) inverse alpha, then REM1[9] at (203,298)
 *   anchor 0x24 after counter>20. Tick finishes at counter>89.
 * - Non-sky Render: reset alpha + black fill first; flower REM0[5] at
 *   (120,210) anchor 0x12; child7/child6 at (235,395) anchor 0x24;
 *   REC0 seq0 dir1 at (120,200); state9 full white low8 overlay.
 */

import { directionParts } from '../../../../resources/sprites.js';
import { paintNativeAlphaRect } from '../../../../platform/classic/native-alpha.js';
import { getActivePatchPolicy } from '../../../../platform/contracts/patch-policy.js';
import {
  ALPHA_SKY_HOLD,
  BACKDROP_RGB,
  CHILD6,
  CHILD7,
  FLOWER,
  MOVIE_BAR_HEIGHT_400,
  REC0_ORIGIN,
  SKY_COVER_H,
  SKY_FOOTER,
  SKY_FOOTER_Y,
  SKY_REM1,
  SKY_REM2_A,
  SKY_REM2_B,
  alphaDrawKind,
  alphaLow8,
} from '../ui/native-game-over.js';

export const GAMEOVER_W = 240;
export const GAMEOVER_H = 400;

/**
 * Movie bar height for a framebuffer height H (27+(H-206)/2, 124@400).
 * @param {any} height
 * @returns {number}
 */
export function movieBarHeight(height = GAMEOVER_H) {
  if (!Number.isInteger(height) || height < 1) {
    throw new RangeError(`native-gameover-render: height must be >= 1, got ${String(height)}`);
  }
  if (height <= 206) return 27;
  return 27 + ((height - 206) >> 1);
}

/**
 * Alpha for mode0 movie bars: (255-alpha)&255.
 * @param {any} alpha
 * @returns {number}
 */
export function movieBarAlpha(alpha) {
  if (!Number.isInteger(alpha)) throw new TypeError('native-gameover-render: alpha must be an integer');
  return (255 - alphaLow8(alpha)) & 255;
}

/**
 * @param {any} sprites
 * @param {any} name
 * @returns {any}
 */
function requireEntry(sprites, name) {
  const entry = sprites?.[name];
  if (!entry || typeof entry !== 'object' || !entry.parsed) {
    throw new TypeError(`native-gameover-render: sprite entry ${name} required`);
  }
  return entry;
}

/**
 * @param {any} alpha
 * @returns {any}
 */
function alphaField(alpha) {
  const kind = alphaDrawKind(alpha);
  if (kind === 'skip') return { skip: true };
  if (kind === 'full') return { skip: false, alpha: null };
  return { skip: false, alpha: alpha / 255 };
}

/**
 * @param {any} state
 * @param {any} options
 * @returns {any}
 */
function gameOverPolicy(state, options) {
  return options?.patchPolicy ?? state?.patchPolicy ?? getActivePatchPolicy();
}

/**
 * ROP1-B61: the native -6 tick still draws the full REC0 caption under the
 * white cover with the alpha low byte 250. The approved port omits both so
 * the held last frame stays black; strict-original restores the native pair.
 * @param {any} ops
 * @param {any} state
 * @param {any} rec0
 * @param {any} policy
 * @returns {void}
 */
function pushState9LastFrame(ops, state, rec0, policy) {
  if (state.alpha > 0) {
    const inherited = alphaField(state.alpha).alpha ?? 1;
    ops.push({
      op: 'sprite', group: 'rec0', seq: REC0_ORIGIN.seq, direction: REC0_ORIGIN.direction,
      frame: state.rec0Frame,
      parts: directionParts(rec0, REC0_ORIGIN.seq, state.rec0Frame, REC0_ORIGIN.direction),
      x: REC0_ORIGIN.x, y: REC0_ORIGIN.y, alpha: inherited,
    });
    ops.push({ op: 'fill-white', alpha: state.alpha / 255 });
    return;
  }
  if (!policy.isEnabled('ROP1-B61')) {
    ops.push({
      op: 'sprite', group: 'rec0', seq: REC0_ORIGIN.seq, direction: REC0_ORIGIN.direction,
      frame: state.rec0Frame,
      parts: directionParts(rec0, REC0_ORIGIN.seq, state.rec0Frame, REC0_ORIGIN.direction),
      x: REC0_ORIGIN.x, y: REC0_ORIGIN.y, alpha: 1,
    });
    ops.push({ op: 'fill-white', alpha: alphaLow8(state.alpha) / 255 });
    return;
  }
  policy.patchFired({
    id: 'ROP1-B61',
    site: 'gameOver.state9.lastFrame',
    detail: { alpha: state.alpha, rec0Frame: state.rec0Frame },
  });
}

/**
 * @param {any} state
 * @returns {any}
 */
function planHeader(state) {
  if (!state || typeof state !== 'object' || !state.owner || typeof state.owner !== 'object') {
    throw new TypeError('native-gameover-render: plans require a state with an opaque owner identity');
  }
  if (!Number.isInteger(state.revision) || !Number.isInteger(state.generation)) {
    throw new TypeError('native-gameover-render: plans require integer revision/generation');
  }
  if (!Number.isInteger(state.nativeState) || state.nativeState < 0 || state.nativeState > 12) {
    throw new RangeError(`native-gameover-render: native state 0..12 required, got ${String(state.nativeState)}`);
  }
  return {
    owner: state.owner,
    revision: state.revision,
    generation: state.generation,
    kind: state.kind,
    nativeState: state.nativeState,
    counter: state.counter,
    alpha: state.alpha,
    skyY: state.skyY,
    rec0Frame: state.rec0Frame,
    skyFrameREM1: state.skyFrameREM1,
    skyFrameREM2: state.skyFrameREM2,
  };
}

/**
 * @param {any} ops
 * @param {any} spec
 * @param {any} alpha
 * @returns {void}
 */
function pushRem0Image(ops, spec, alpha) {
  ops.push({
    op: 'image', group: 'rem0', child: spec.child,
    x: spec.x, y: spec.y, anchor: spec.anchor, alpha,
  });
}

/**
 * @param {any} ops
 * @param {any} flower
 * @returns {void}
 */
function pushFlowerFaded(ops, flower) {
  if (flower.skip) return;
  ops.push({
    op: 'image', group: 'rem0', child: FLOWER.child,
    x: FLOWER.x, y: FLOWER.y, anchor: FLOWER.anchor, alpha: flower.alpha,
    // First kind1 alpha8 paint matches ARM RGB565 only through the native
    // integer image blend, not Canvas RGBA8 source-over. Other art stays
    // on its existing path until separately paired native evidence exists.
    nativeAlpha: true,
  });
}

/**
 * @param {any} ops
 * @param {any} spec
 * @param {any} flower
 * @returns {void}
 */
function pushChildFaded(ops, spec, flower) {
  if (flower.skip) return;
  pushRem0Image(ops, spec, flower.alpha);
}

/**
 * Native GameOver_Render 0x3ec88..90: the dispatch passes
 * drawFlower(state==2 ? 0 : 1). State2 draws the flower with NO
 * alpha (full, from the frame-start reset); child7 alone consumes
 * the current tick alpha. State3 draws both with the current alpha.
 * @param {any} ops
 * @param {any} st
 * @param {any} state
 * @returns {void}
 */
function pushCharacterStateOps(ops, st, state) {
  const flower = alphaField(state.alpha);
  if (st === 0 || st === 1 || st === 3 || st === 6 || st === 7) pushFlowerFaded(ops, flower);
  else if (st === 2) pushRem0Image(ops, FLOWER, 1);
  if (st === 2 || st === 3) pushChildFaded(ops, CHILD7, flower);
  else if (st === 4 || st === 5) pushChildFaded(ops, CHILD6, flower);
}

/**
 * @param {any} ops
 * @param {any} state
 * @param {any} rec0
 * @returns {void}
 */
function pushState8Ops(ops, state, rec0) {
  pushFlowerFaded(ops, alphaField(state.alpha));
  ops.push({ op: 'reset-alpha' });
  ops.push({
    op: 'sprite', group: 'rec0', seq: REC0_ORIGIN.seq, direction: REC0_ORIGIN.direction,
    frame: state.rec0Frame,
    parts: directionParts(rec0, REC0_ORIGIN.seq, state.rec0Frame, REC0_ORIGIN.direction),
    x: REC0_ORIGIN.x, y: REC0_ORIGIN.y, alpha: 1,
  });
}

/**
 * @param {any} ops
 * @param {any} state
 * @param {any} rec0
 * @param {any} policy
 * @returns {void}
 */
function pushState9Ops(ops, state, rec0, policy) {
  // Native 0x3eba0..0x3ebd0: faded flower, then REC0 with no alpha
  // reset (only state8 resets at 0x3ec28). The sprite inherits
  // setAlpha: blend for 1..254, full after the frame-start reset
  // when GameOver_setAlpha 0x3e730 returns 0 for alpha<=0.
  // 0x3ebe4 then passes ldrb(alpha) to the white fill, so the drawn
  // -6 frame is that full REC0 under white 250.
  // Approved ROP1-B61 (S17-02): APK draws that full REC0 under white 250; the port omits both so the held last frame stays black.
  pushFlowerFaded(ops, alphaField(state.alpha));
  pushState9LastFrame(ops, state, rec0, policy);
}

/**
 * @param {any} ops
 * @param {any} state
 * @param {any} rec1
 * @param {any} skyY
 * @returns {void}
 */
function pushSky1Ops(ops, state, rec1, skyY) {
  ops.push({
    op: 'image', group: 'rem2', child: SKY_REM2_A.child, x: 120, y: skyY, anchor: SKY_REM2_A.anchor, alpha: 1,
  });
  ops.push({
    op: 'image', group: 'rem2', child: SKY_REM2_B.child, x: 120, y: skyY, anchor: SKY_REM2_B.anchor, alpha: 1,
  });
  ops.push({
    op: 'sprite', group: 'rec1-rem2', seq: 0, direction: 1, frame: 0,
    parts: directionParts(rec1, 0, 0, 1), x: 120, y: skyY, alpha: 1,
  });
  ops.push({
    op: 'sprite', group: 'rec1-rem2', seq: 1, direction: 1, frame: state.skyFrameREM2,
    parts: directionParts(rec1, 1, state.skyFrameREM2, 1), x: 120, y: skyY, alpha: 1,
  });
}

/**
 * @param {any} ops
 * @param {any} state
 * @param {any} rec1
 * @param {any} skyY
 * @returns {void}
 */
function pushSky0Ops(ops, state, rec1, skyY) {
  ops.push({
    op: 'image', group: 'rem1', child: SKY_REM1.child, x: 120, y: skyY, anchor: SKY_REM1.anchor, alpha: 1,
  });
  ops.push({
    op: 'sprite', group: 'rec1-rem1', seq: 0, direction: 1, frame: 0,
    parts: directionParts(rec1, 0, 0, 1), x: 120, y: skyY, alpha: 1,
  });
  ops.push({
    op: 'sprite', group: 'rec1-rem1', seq: 1, direction: 1, frame: state.skyFrameREM1,
    parts: directionParts(rec1, 1, state.skyFrameREM1, 1), x: 120, y: skyY, alpha: 1,
  });
}

/**
 * @param {any} ops
 * @returns {void}
 */
function pushCoverOps(ops) {
  ops.push({ op: 'cover', x: 0, y: 0, w: 240, h: SKY_COVER_H });
  ops.push({ op: 'cover', x: 0, y: 400 - SKY_COVER_H, w: 240, h: SKY_COVER_H });
}

/**
 * Kind2 sky states; returns the plan skyMode (1 for 10/11, 0 otherwise).
 * @param {any} ops
 * @param {any} state
 * @param {any} rec1
 * @param {any} skyY
 * @returns {number}
 */
function pushSkyStateOps(ops, state, rec1, skyY) {
  if (state.nativeState === 10 || state.nativeState === 11) {
    pushSky1Ops(ops, state, rec1, skyY);
    pushCoverOps(ops);
    ops.push({ op: 'bars', mode: 1, height: MOVIE_BAR_HEIGHT_400 });
    if (state.alpha < 255) {
      ops.push({ op: 'fill-white', alpha: (255 - state.alpha) / 255 });
    }
    return 1;
  }

  pushSky0Ops(ops, state, rec1, skyY);
  pushCoverOps(ops);
  // RenderSky 0x3eec4..cc skips both fades once alpha exceeds 254.
  if (state.alpha < 255) {
    ops.push({ op: 'bars', mode: 0, height: MOVIE_BAR_HEIGHT_400, alpha: movieBarAlpha(state.alpha) / 255 });
    ops.push({
      op: 'fill-rgb', r: BACKDROP_RGB[0], g: BACKDROP_RGB[1], b: BACKDROP_RGB[2],
      alpha: movieBarAlpha(state.alpha) / 255,
    });
  }
  if (state.counter > 20) {
    const footer = alphaField(state.alpha);
    if (!footer.skip) {
      ops.push({
        op: 'image', group: 'rem1', child: SKY_FOOTER.child,
        x: SKY_FOOTER.x, y: SKY_FOOTER.y, anchor: SKY_FOOTER.anchor, alpha: footer.alpha,
      });
    }
  }
  void SKY_FOOTER_Y;
  void ALPHA_SKY_HOLD;
  return 0;
}

/**
 * Pure game-over plan for a controller snapshot.
 * `sprites` is `{ rec0, rec1 }` sprite entries (from loadSprites);
 * REC parts are required exactly when the state draws them.
 * @param {any} state
 * @param {any} sprites
 * @param {any} options
 * @returns {any}
 */
export function gameOverPlan(state, sprites = {}, options = {}) {
  const header = planHeader(state);
  const effectivePolicy = gameOverPolicy(state, options);
  /** @type {any[]} */
  const ops = [{ op: 'reset-alpha' }, { op: 'fill' }];
  const st = state.nativeState;

  if (st <= 9) {
    if (st === 8) pushState8Ops(ops, state, requireEntry(sprites, 'rec0'));
    else if (st === 9) pushState9Ops(ops, state, requireEntry(sprites, 'rec0'), effectivePolicy);
    else pushCharacterStateOps(ops, st, state);
    return Object.freeze({ view: 'gameover', ...header, ops: Object.freeze(ops) });
  }

  const rec1 = requireEntry(sprites, 'rec1');
  const skyY = state.skyY;
  if (!Number.isInteger(skyY)) throw new TypeError('native-gameover-render: sky plan needs integer skyY');
  const skyMode = pushSkyStateOps(ops, state, rec1, skyY);
  return Object.freeze({ view: 'gameover-sky', skyMode, ...header, ops: Object.freeze(ops) });
}

/**
 * Paint a game-over plan with a Renderer.
 * `assets` maps groups to image arrays: `{ rem0, rem1, rem2, rec0,
 * 'rec1-rem1', 'rec1-rem2' }`. Direct `image` ops resolve against their
 * REM group (`rem0`/`rem1`/`rem2`); `sprite` ops resolve against the
 * exact sprite-image namespace in `op.group` (`rec0` for the
 * REC0+REM0 instance, `rec1-rem1` for the REC1+REM1 instance,
 * `rec1-rem2` for the REC1+REM2 instance). The two kind2 sky sprites
 * are independently loaded native instances (GameOver_load +
 * drawSky); no single `rec1` array satisfies both, so both
 * `rec1-rem1` and `rec1-rem2` must resolve. Every image consumed by
 * the plan must resolve; missing art throws BEFORE any canvas write,
 * keeping the previous frame with zero partial writes. Text/font is not
 * used on this path.
 */
/**
 * @param {any} assets
 * @param {any} group
 * @param {any} child
 * @returns {any}
 */
function requireGameOverImage(assets, group, child) {
  const list = assets[group];
  if (!Array.isArray(list)) throw new Error(`native-gameover-render: image group ${group} missing`);
  const source = list[child];
  if (!source) throw new Error(`native-gameover-render: image ${group}[${child}] missing`);
  return source;
}

/**
 * @param {any} bag
 * @param {any} op
 * @returns {void}
 */
function validateGameOverOp(bag, op) {
  const { assets } = bag;
  if (op.op === 'image') {
    requireGameOverImage(assets, op.group, op.child);
    return;
  }
  if (op.op === 'sprite') {
    const list = assets[op.group];
    if (!Array.isArray(list)) throw new Error(`native-gameover-render: image group ${op.group} missing`);
    for (const part of op.parts) {
      if (!list[part.image]) throw new Error(`native-gameover-render: sprite part ${op.group}[${part.image}] missing`);
    }
    return;
  }
  if (op.op !== 'reset-alpha' && op.op !== 'fill' && op.op !== 'fill-white'
    && op.op !== 'fill-rgb' && op.op !== 'cover' && op.op !== 'bars') {
    throw new Error(`native-gameover-render: unknown plan op ${String(op.op)}`);
  }
}

/**
 * @param {any} bag
 * @param {any} op
 * @returns {void}
 */
function paintGameOverWhiteOp(bag, op) {
  const ctx = bag.renderer.ctx;
  // RenderSky 0x3ef48 and state9 both call DM_FillRectAlphaRGB.
  if (bag.nativeAlpha) {
    paintNativeAlphaRect(ctx, { x: 0, y: 0, w: GAMEOVER_W, h: GAMEOVER_H }, Math.round(op.alpha * 255), [255, 255, 255]);
  } else {
    ctx.globalAlpha = op.alpha;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, GAMEOVER_W, GAMEOVER_H);
  }
  ctx.globalAlpha = 1;
}

/**
 * @param {any} bag
 * @param {any} op
 * @returns {void}
 */
function paintGameOverRgbOp(bag, op) {
  const ctx = bag.renderer.ctx;
  if (bag.nativeAlpha) {
    // RenderSky 0x3efd0: backdrop follows the two fading movie bars.
    paintNativeAlphaRect(ctx, { x: 0, y: 0, w: GAMEOVER_W, h: GAMEOVER_H }, Math.round(op.alpha * 255), [op.r, op.g, op.b]);
  } else {
    ctx.globalAlpha = op.alpha;
    ctx.fillStyle = `rgb(${op.r},${op.g},${op.b})`;
    ctx.fillRect(0, 0, GAMEOVER_W, GAMEOVER_H);
  }
  ctx.globalAlpha = 1;
}

/**
 * @param {any} bag
 * @param {any} op
 * @returns {void}
 */
function paintGameOverBarsOp(bag, op) {
  const ctx = bag.renderer.ctx;
  if (bag.nativeAlpha && op.mode === 0) {
    // drawMovieFrame 0x3e97c/0x3e9b4: blend each bar before the backdrop.
    const alpha = Math.round((op.alpha ?? 1) * 255);
    paintNativeAlphaRect(ctx, { x: 0, y: 0, w: GAMEOVER_W, h: op.height }, alpha);
    paintNativeAlphaRect(ctx, { x: 0, y: GAMEOVER_H - op.height, w: GAMEOVER_W, h: op.height }, alpha);
  } else {
    ctx.globalAlpha = op.mode === 0 ? (op.alpha ?? 1) : 1;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, GAMEOVER_W, op.height);
    ctx.fillRect(0, GAMEOVER_H - op.height, GAMEOVER_W, op.height);
  }
  ctx.globalAlpha = 1;
}

/**
 * @param {any} bag
 * @param {any} op
 * @returns {void}
 */
/** @type {Record<string, (bag: any, op: any) => void>} */
const GAMEOVER_OP_PAINTERS = Object.freeze({
  'reset-alpha': (bag) => { bag.renderer.ctx.globalAlpha = 1; },
  fill: (bag) => { bag.renderer.clear(); },
  image: (bag, op) => {
    // GameOver_drawImgAlpha: child6/7 and the sky footer use the same
    // RGB565 integer image blend as the flower. Keep the existing flower
    // flag and make the additional paths opt-in for the Pack1 host.
    bag.renderer.drawAnchored(requireGameOverImage(bag.assets, op.group, op.child), op.x, op.y, op.anchor, op.alpha ?? 1, op.nativeAlpha === true || bag.nativeAlpha);
  },
  sprite: (bag, op) => {
    const list = bag.assets[op.group];
    // State9 inherits the flower's DM alpha for REC0, then applies the
    // white overlay. Both are integer RGB565 blends in the original.
    bag.renderer.drawSpriteParts(list, op.parts, op.x, op.y, op.alpha ?? 1, bag.nativeAlpha && bag.plan.nativeState === 9);
  },
  'fill-white': paintGameOverWhiteOp,
  'fill-rgb': paintGameOverRgbOp,
  cover: (bag, op) => {
    const ctx = bag.renderer.ctx;
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000';
    ctx.fillRect(op.x, op.y, op.w, op.h);
  },
  bars: paintGameOverBarsOp,
});

/**
 * @param {any} bag
 * @param {any} op
 * @returns {void}
 */
function paintGameOverOp(bag, op) {
  const painter = GAMEOVER_OP_PAINTERS[op.op];
  if (painter) painter(bag, op);
}

/**
 * @param {any} renderer
 * @param {any} assets
 * @param {any} plan
 * @param {any} [input]
 * @returns {string}
 */
export function paintGameOverPlan(renderer, assets, plan, { nativeAlpha = false } = {}) {
  if (!renderer || typeof renderer.drawSpriteParts !== 'function' || typeof renderer.drawAnchored !== 'function'
    || typeof renderer.clear !== 'function' || !renderer.ctx) {
    throw new TypeError('native-gameover-render: renderer with sprite/anchor/clear APIs required');
  }
  if (!assets || typeof assets !== 'object') throw new TypeError('native-gameover-render: assets required');
  if (!plan || !Array.isArray(plan.ops)) throw new TypeError('native-gameover-render: plan with ops required');
  const bag = { renderer, assets, plan, nativeAlpha };
  for (const op of plan.ops) validateGameOverOp(bag, op);
  for (const op of plan.ops) paintGameOverOp(bag, op);
  return 'painted';
}

/**
 * Owner-guarded paint: stale owner/revision paints nothing and touches
 * no canvas. Only 'painted' authorizes the host's committed frame.
 * @param {any} renderer
 * @param {any} assets
 * @param {any} plan
 * @param {any} current
 * @param {any} options
 * @returns {string}
 */
export function paintGameOverPlanGuarded(renderer, assets, plan, current, options) {
  if (!isCurrentOwnerPlan(plan, current)) return 'stale';
  return paintGameOverPlan(renderer, assets, plan, options);
}

/**
 * @param {any} plan
 * @param {any} current
 * @returns {boolean}
 */
function isCurrentOwnerPlan(plan, current) {
  if (!plan || typeof plan.owner !== 'object' || !current) return false;
  return plan.owner === current.owner && plan.revision === current.revision;
}

/**
 * Async preparation with post-await owner recheck: resolves assets, then
 * validates against the LIVE owner before any canvas write.
 * @param {any} renderer
 * @param {any} resolveAssets
 * @param {any} plan
 * @param {any} getCurrent
 * @param {any} options
 * @returns {Promise<string>}
 */
export async function prepareAndPaintGameOver(renderer, resolveAssets, plan, getCurrent, options) {
  if (typeof resolveAssets !== 'function') throw new TypeError('native-gameover-render: resolveAssets function required');
  if (typeof getCurrent !== 'function') throw new TypeError('native-gameover-render: getCurrent function required');
  const assets = await resolveAssets();
  const current = getCurrent();
  if (!isCurrentOwnerPlan(plan, current)) return 'stale';
  return paintGameOverPlan(renderer, assets, plan, options);
}
