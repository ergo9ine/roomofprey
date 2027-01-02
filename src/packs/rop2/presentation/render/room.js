// @ts-check
/* GAME-PACK 2 (RoP2) room sprite planner — pack-scoped scene path (pure).
 *
 * Turns a `mf` room record's placed sprites + overlay objects into ordered
 * draw commands via the byte-verified `src/render/rop2/sprite.js` frame/motion
 * model, mirroring how RoP1's `scene.js` emits `{op:'sprite', parts}` and the
 * renderer blits child images (renderer.js `drawSpriteParts`).
 *
 * Binding (sprite-grammar.md §3–§4):
 *   - placed sprite `sprites[].resourceId` = ABSOLUTE `sno/SPR_NO_%02d` def +
 *     `ino/IMG_NO_%02d` container (imageIds in order = children, 16B Gbm stride);
 *   - `object.resourceIndex` = the overlay id BYTE ITSELF (0 = none), which must
 *     be PRESENT in `imageResources`, else `sao/SPR_AO_%02d` +
 *     `iao/IMG_AO_%02d` with (idByte-1). It is NOT an index into the pool:
 *     `Objects_loadObject` stores byte-1 (@0x6dc7c/@0x6de30) and
 *     `Objects_drawObject` matches by VALUE SCAN (@0x6d8cc-0x6d8f0), and a scan
 *     never indexes. Reading it as a subscript nulled 51 of 58 overlays;
 *   - z-order: Y-sorted sprites (def list) first, then Y-sorted overlays
 *     (default/top/bottom all feed the one kind-1 top list), stable —
 *     Map_drawMap walks def @0x5f1f0 before top @0x5f4b8.
 * Room objects draw plain-positioned (ROOM_DRAW_FLAGS 0x12): no extents, no
 * per-part transform guessing. The animation cell comes from the per-object
 * motion state (0 for the first frame).
 *
 * No DOM, no canvas: returns `[{ recordName, parts:[{child,x,y,op,mode,w,h}] }]`
 * in z-order; the host resolves each `child` to its container child canvas.
 */
import { applyObjectEffect as platformApplyObjectEffect } from '../../../../platform/primitives/raster565.js';
import { parseSpriteRecord, resolvePlacedSpriteCollision, drawSpriteCell, stepSprite, createLoadedMotionState, nativeRoomDrawOrder } from './sprite.js';
import { ROP2_VIEWPORT, rop2MapView, rop2WorldToScreen, rop2ScreenToWorld } from '../../../../platform/classic/viewport.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../domain/patches/policy.js';
import { hasFbBlit, blitRop2Image } from './rop2-draw.js';

/**
 * @typedef {object} RoP2RoomRecord
 * @property {Array<Record<string, any>>} [sprites]
 * @property {Record<string, any>} [objects]
 * @property {any} [imageResources]
 * @property {any} [spriteResources]
 *
 * @typedef {object} RoomPlannerDeps
 * @property {(name: string) => Uint8Array|null} [parseDefinition]
 * @property {(name: string) => Array<{width:number, height:number}>} [containerChildren]
 * @property {Map<string, any>} [motionStates]
 * @property {boolean} [advance]
 * @property {number} [action]
 * @property {number} [dir]
 * @property {number} [ox]
 * @property {number} [oy]
 * @property {number} [frameCount]
 * @property {any} [spriteActions]
 * @property {any} [objectMotion]
 * @property {number} [shakeX]
 * @property {number} [shakeY]
 * @property {number} [reverse]
 * @property {{blend:number, alpha255:number}|null} [effect]
 * @property {boolean} [effectRedraw]
 * @property {any} [cull]
 * @property {any} [shown]
 * @property {any} [policy]
 *
 * @typedef {object} RoomPlannerCtx
 * @property {Map<string, any>} records
 * @property {Map<string, any>} containers
 * @property {(name: string) => any} parseDefinition
 * @property {(name: string) => any} containerChildren
 * @property {Map<string, any>} motionStates
 * @property {any[]} spriteRes
 * @property {any} objectMotion
 * @property {boolean} advance
 * @property {number} dir
 * @property {number} ox
 * @property {number} oy
 * @property {number} frameCount
 * @property {number} action
 * @property {any} policy
 * @property {any} spriteActions
 * @property {any} cull
 * @property {any} shown
 * @property {boolean} effectRedraw
 * @property {any} imageResources
 * @property {Set<string>} seen
 *
 * @typedef {object} RoP2FgiState
 * @property {number} id
 * @property {number} type
 * @property {number} w
 * @property {number} h
 * @property {number} offset
 *
 * @typedef {object} RoP2TimerReadoutValues
 * @property {number} minutes
 * @property {number} minutesTens
 * @property {number} minutesOnes
 * @property {number} seconds
 * @property {number} secondsTens
 * @property {number} secondsOnes
 * @property {number} centis
 * @property {number} centisTens
 * @property {number} centisOnes
 */

/** @type {(id: number) => string} */
const pad2 = (id) => String(id).padStart(2, '0');
/** @type {(v: number) => number} */
export const signed16 = (v) => (v >= 0x8000 ? v - 0x10000 : v);

/** Resolve a placed-sprite / overlay reference to its def + container names.
 * @param {number} id
 * @returns {{definition:string, container:string}} */
export function spriteResourceNames(id) {
  return { definition: `sno/SPR_NO_${pad2(id)}`, container: `ino/IMG_NO_${pad2(id)}` };
}
/**
 * @param {Record<string, any>} object
 * @param {number[]} imageResources
 * @returns {{definition:string, container:string}|null}
 */
export function overlayResourceNames(object, imageResources) {
  // The byte is the id, and the pool is a membership set — not a lookup table.
  // If this ever becomes `imageResources[object.resourceIndex]` again, 21 pack-2
  // rooms and 12 pack-3 rooms silently stop drawing their overlays.
  const AOid = imageResources?.includes(object.resourceIndex) ? object.resourceIndex : null;
  if (!Number.isInteger(AOid) || AOid === 0) return null; // id 0 = none
  const idx = AOid - 1; // native `sub r4,ip,#1`
  return { definition: `sao/SPR_AO_${pad2(idx)}`, container: `iao/IMG_AO_${pad2(idx)}` };
}

/** Build the `images` array a `SP_loadSprite` caller supplies (slot 0 holds the
 *  paired container's children with their pixel sizes). */
/**
 * @param {Array<{width:number, height:number}>} childMeta
 * @returns {Array<{children:Array<{width:number, height:number}>}>}
 */
export function containerImages(childMeta) {
  return [{ children: childMeta.map((c) => ({ width: c.width, height: c.height })) }];
}

/*
 * Planner over a room's placed sprites + overlay objects.
 * `deps`:
 *   - `parseDefinition(name)` -> Uint8Array wire bytes (or null) for a def name
 *   - `containerChildren(name)` -> [{ width, height }] in child order (or [])
 *   - `motionStates` Map keyed by a stable placement key (persists cell/hold)
 *   - `advance` (bool) animate one tick (default false -> current frame)
 *   - `ox`, `oy` viewport origin applied to every placement
 *   - `frameCount` MainFrame counter for the kind-1 overlay half-rate gate
 *     (advance when (frameCount&1)===0, 0x6d97c-0x6d9a8; default 0)
 *   - `spriteActions` optional placement-index -> live kind-3 action byte
 *     (VM `game.spriteMotions`, written by op33/Objects_setMotion @0x6d2b4
 *     `strb action,[r1,#0x17]`). A picked-up sprite's action-1 collision
 *     frame is empty AND its cell chain is (acquire-once: the SAME byte
 *     selects what Map_drawMap draws — pinning every sprite at action 0
 *     kept consumed hotspots visible). Out-of-range actions resolve per
 *     `resolveRuntimeTarget` (skipped, never UB). Default: the global
 *     `action` (0).
 *   - `objectMotion` optional (kind, index) => { action, hold, gen } | null
 *     (VM `game.objMotion`, written by the same op33): the live desc bytes
 *     for kinds 1 AND 3 — overlays draw their scripted action (native reads
 *     +0x17 at @0x6d940), and a NEW generation applies the hold byte + the
 *     native counter reset (kind 1: [0x1a] := 0 @0x6d364; kind 3: resource
 *     slot [index]+0x44 := 0 when index < spriteResources.length,
 *     @0x6d318-@0x6d384). Default null = the loader/action-only behavior
 *     (overlays at the global action, hold 1).
 *   - `shakeX`, `shakeY` (F4 p2a-screen-effect-ops-unmodelled): the s8 object-
 *     origin jitter the op60 shake (@0x60af0 writes [camera+0x22]/[+0x23]) and
 *     op61 shake-move (MAP_SHAKE_PATTERN into the same cells) drive; Map_drawMap
 *     @0x5f338/@0x5f664 `ldrsb [+0x23],[+0x22]` ADDS them to every object blit.
 *     Default 0 = unchanged.
 *   - `reverse` (op51 Map_setMapReverse [camera+0x36]): non-zero makes
 *     Map_drawMap pass Objects_drawObject effect 0x11 / alpha 0xff
 *     (@0x5f26c-0x5f288 `mov ip,#0x11; mov lr,#0xff`), which SP_drawSpriteEff
 *     @0x71a20 feeds to DM_DrawEffect as the BLEND slot ([sp+0x1c] = ip =
 *     effect @0x71d5c/@0x71ea8) with the effect alpha ([sp+0x20] @0x71d70) —
 *     blend 17 = the 565 INVERT (31-s), opaque. Every part keeps its own
 *     flip/angle/scale (narrow: flip from the part type, 100/100, angle 0).
 *     It is a colour NEGATIVE, never an H-mirror. Default 0 = unchanged.
 *   - `effect` { blend, alpha255 }: the same SP_drawSpriteEff transform for
 *     an explicit effect (op18 Map_EffdrawMap redraws objects with
 *     effect = kind, alpha = param @0x5e8d0-0x5e8e4). Wins over `reverse`.
 *   - `effectRedraw` (bool, default false): this call IS the op18
 *     Map_EffdrawMap object pass. Native runs Objects_drawObject a SECOND time
 *     per frame after the normal walk: kind 3 reads the counter at rec+0x44
 *     (@0x6d7cc ldrsb) and kind 1 the cell at desc+0x1a (@0x6d948 ldrsb) —
 *     already stored back by the normal draw (@0x6da14/@0x6da64) and
 *     incremented (@0x6d828-0x6d830 / @0x6d9a0-0x6d9a8) — draws that cell
 *     through SP_drawSpriteEff and stores its return (@0x6d7f4/@0x6d970)
 *     WITHOUT a second increment (the final-flag arm @0x6d7f8-0x6d7fc /
 *     @0x6d974-@0x6d978). The planner therefore uses the post-walk counter
 *     (state.cell), not the base pass's cached drawnCell, and writes the
 *     normalised return back so the next frame's walk continues from it.
 *   - `cull` { camX, camY, showW, showH } (the LIVE camera + show size):
 *     Map_drawMap's per-object visibility test (rop2ObjectCulled) — a culled
 *     object is neither drawn nor walked (Objects_drawObject is not called).
 *     Default null = every object planned (paint-free callers, old tests).
 *   - `shown` Map `${kind}:${index}` → 0/1 (the VM's op36 objShow) or a
 *     predicate: Objects_drawObject's +0xa gate — a hidden kind-1/3 object
 *     is neither drawn nor walked. Default: all shown (the loader's 1).
 */
/**
 * Parsed-record cache lookup (parse once per definition name).
 * @param {RoomPlannerCtx} ctx
 * @param {string} defName
 * @returns {any}
 */
function recordOfName(ctx, defName) {
  if (ctx.records.has(defName)) return ctx.records.get(defName);
  const bytes = ctx.parseDefinition(defName);
  const rec = bytes ? parseSpriteRecord(bytes, defName, { policy: ctx.policy }) : null;
  ctx.records.set(defName, rec);
  return rec;
}

/**
 * Container child-meta cache lookup.
 * @param {RoomPlannerCtx} ctx
 * @param {string} contName
 * @returns {any}
 */
function childrenOfName(ctx, contName) {
  if (ctx.containers.has(contName)) return ctx.containers.get(contName);
  const meta = ctx.containerChildren(contName) || [];
  ctx.containers.set(contName, meta);
  return meta;
}

/**
 * Motion-state lookup, seeding the loader default on first sight.
 * @param {RoomPlannerCtx} ctx
 * @param {string} key
 * @returns {any}
 */
function stateOfKey(ctx, key) {
  let st = ctx.motionStates.get(key);
  if (!st) {
    st = createLoadedMotionState();
    ctx.motionStates.set(key, st);
  }
  return st;
}

/*
 * Kind-3 resource ordinal by value scan (Objects_drawObject
 * @0x6d728-0x6d794: s16[entry+0] == s16(rec.s16[4]) over s16[0xc] entries;
 * placements sharing a resourceId share [entry+0x44]). */
/**
 * @param {any[]} spriteRes
 * @param {number} resourceId
 * @returns {number}
 */
function spriteResOrdinalOf(spriteRes, resourceId) {
  const target = signed16(resourceId);
  for (let ord = 0; ord < spriteRes.length; ord += 1) {
    if (signed16(spriteRes[ord]) === target) return ord;
  }
  return -1;
}

/*
 * The `images` resource list behind the kind-3 slot table
 * (Objects_loadObject @0x6df7c-0x6e07c allocates _iIDAniSpr[0..s16[0xc]-1],
 * s16 resourceId at +0; synthetic callers without room.spriteResources
 * fall back to the placement list). */
/**
 * @param {any} room
 * @param {Array<Record<string, any>>} spriteList
 * @returns {any[]}
 */
function resolveSpriteResourceList(room, spriteList) {
  return Array.isArray(room?.spriteResources)
    ? room.spriteResources
    : spriteList.map((s) => s.resourceId);
}

/**
 * Overlay (kind-1) entries in wire order: default -> top -> bottom feed
 * the one kind-1 table (Objects_loadObject 0x6dd70); index = table slot.
 * @param {any} room
 * @returns {Array<Record<string, any>>}
 */
function collectOverlayEntries(room) {
  /** @type {Array<Record<string, any>>} */
  const overlayEntries = [];
  for (const group of ['default', 'top', 'bottom']) {
    (/** @type {Array<Record<string, any>>} */ (room.objects?.[group] || [])).forEach((object) => {
      overlayEntries.push({ y: signed16(object.y), object, group, index: overlayEntries.length });
    });
  }
  return overlayEntries;
}

/*
 * Objects_drawObject's +0xa shown gate (@0x6d708 kind 3 / @0x6d88c kind 1,
 * written by op36 Objects_setShow @0x6d2a0): a hidden object is neither
 * drawn nor walked. */
/**
 * @param {any} shown
 * @param {number} kind
 * @param {number} index
 * @returns {boolean}
 */
function isNativePlacementShown(shown, kind, index) {
  if (typeof shown === 'function') return shown(kind, index) !== false;
  if (shown instanceof Map) return shown.get(`${kind}:${index}`) !== 0;
  return true;
}

/*
 * F4 camera-effect object transform (op60/op61 shake s8 cells
 * [camera+0x22]/[+0x23], added @0x5f338/@0x5f664). No-op at 0,0. */
/**
 * @param {Array<Record<string, any>>} plans
 * @param {number} shakeX
 * @param {number} shakeY
 * @returns {void}
 */
function applyShakeToPlans(plans, shakeX, shakeY) {
  if (shakeX === 0 && shakeY === 0) return;
  for (const p of plans) {
    for (const part of /** @type {Array<Record<string, any>>} */ (p.parts)) {
      if (Number.isInteger(part.left)) part.left += shakeX;
      if (Number.isInteger(part.top)) part.top += shakeY;
      if (Number.isFinite(part.x)) part.x += shakeX;
      if (Number.isFinite(part.y)) part.y += shakeY;
    }
  }
}

/**
 * SP_drawSpriteEff object transform for an explicit effect / reverse
 * (op18 Map_EffdrawMap, op51 reverse). No-op without an effect.
 * @param {Array<Record<string, any>>} plans
 * @param {{blend:number, alpha255:number}|null} eff
 * @returns {void}
 */
function applyEffectToPlans(plans, eff) {
  if (!eff) return;
  for (const p of plans) {
    p.parts = p.parts.map((/** @type {any} */ part) => applyObjectEffect(part, eff));
  }
}

/**
 * @param {RoomPlannerCtx} ctx
 * @param {Array<Record<string, any>>} spriteList
 * @returns {void}
 */
function applyKind3MotionResets(ctx, spriteList) {
  if (!ctx.objectMotion || ctx.spriteRes.length === 0) return;
  const pending = [];
  for (let i = 0; i < spriteList.length; i += 1) {
    const mot = ctx.objectMotion(3, i);
    if (!mot) continue;
    const plcState = stateOfKey(ctx, `sp:${i}:${spriteList[i].resourceId}`);
    if (plcState.gen !== mot.gen) pending.push({ i, mot, plcState });
  }
  pending.sort((a, b) => (a.mot.gen ?? 0) - (b.mot.gen ?? 0));
  const resetOrds = new Set();
  for (const { i, mot, plcState } of pending) {
    plcState.gen = mot.gen;
    plcState.hold = mot.hold & 0xff;
    plcState.drawnCell = null;
    // ORIGINAL-BUG P2-S03-R2-01 (gated under Approved ROP2-B22): Objects_setMotion @0x6d318-0x6d384 zeroes _iIDAniSpr[rec.s16[8]].cell (slot [object index]) instead of the object's own sprite resource slot
    const resOrd = spriteResOrdinalOf(ctx.spriteRes, spriteList[i].resourceId);
    const useResOrd = resOrd !== i
      ? applyRoP2Patch(ctx.policy, 'ROP2-B22', 'Objects_setMotion:kind3-resource-slot', {
        objectIndex: i,
        resourceOrdinal: resOrd,
        resourceId: spriteList[i].resourceId,
      })
      : true;
    const resetOrd = useResOrd ? resOrd : i;
    if (resetOrd >= 0 && resetOrd < ctx.spriteRes.length) {
      const victim = stateOfKey(ctx, `res3:${resetOrd}`);
      victim.cell = 0;
      victim.drawnCell = null;
      resetOrds.add(resetOrd);
    }
  }
  if (resetOrds.size === 0) return;
  for (let j = 0; j < spriteList.length; j += 1) {
    if (resetOrds.has(spriteResOrdinalOf(ctx.spriteRes, spriteList[j].resourceId))) {
      const victimPlc = ctx.motionStates.get(`sp:${j}:${spriteList[j].resourceId}`);
      if (victimPlc) victimPlc.drawnCell = null;
    }
  }
}

/**
 * @param {any} rec
 * @param {Array<{width:number, height:number}>} meta
 * @param {{live:number, dir:number, x:number, y:number, key:string, isKind3:boolean, state:any, resState:any, policy:any}} o
 * @returns {any}
 */
function resolveEffectRedrawFrame(rec, meta, { live, dir, x, y, key, isKind3, state, resState, policy }) {
  // ORIGINAL-BUG P2-S04-R2-V01 (gated under Approved ROP2-B22): Map_EffdrawMap's second object pass draws the cell the normal walk already advanced to (ghost image).
  const counterState = isKind3 ? resState : state;
  const useDrawnCell = applyRoP2Patch(policy, 'ROP2-B22', 'Map_EffdrawMap:reuse-drawn-cell', {
    key,
    drawnCell: state.drawnCell ?? null,
    counterCell: counterState.cell,
  });
  const redrawCell = useDrawnCell && state.drawnCell != null ? state.drawnCell : counterState.cell;
  const frame = drawSpriteCell(rec, containerImages(meta), {
    action: live, dir, cell: redrawCell, x, y, firstFrame: false,
  });
  if (!frame.skipped && !useDrawnCell) counterState.cell = frame.drawnCell; // SP_drawSpriteEff return (@0x6d7f4/@0x6d970)
  return frame;
}

/**
 * Undefined-only default (destructuring-default equivalent), kept out of
 * the planner signature so each default costs no signature complexity.
 * @template T
 * @param {T|undefined} value
 * @param {T} fallback
 * @returns {T}
 */
function plannerDefault(value, fallback) {
  return value === undefined ? fallback : value;
}

/**
 * Plan one placement (kind 3 sprite or kind 1 overlay) through the native
 * draw / advance / effect-redraw arms. `plc` carries the per-placement
 * call shape; `ctx` the planner-wide deps (caches, motion, origin).
 * @param {RoomPlannerCtx} ctx
 * @param {{key:string, defName:string, contName:string, wx:number, wy:number, kind:string, liveAction?:number, native?:{kind:number, index:number, resourceId?:number}|null}} plc
 * @returns {Record<string, any>|null}
 */
function planPlacement(ctx, plc) {
  const { key, defName, contName, wx, wy, kind, native = null } = plc;
  const rec = recordOfName(ctx, defName);
  if (!rec) return null;
  const meta = childrenOfName(ctx, contName);
  if (meta.length === 0) return null;
  // Native loader seeds hold=1 (endless loop, 0x6de0c/0x6e1cc) — never the
  // fresh hold=0 play-once regime.
  const state = stateOfKey(ctx, key);
  const isKind3 = native?.kind === 3;
  const resOrd = isKind3 ? spriteResOrdinalOf(ctx.spriteRes, /** @type {number} */ (native?.resourceId)) : -1;
  const resState = resOrd >= 0 ? stateOfKey(ctx, `res3:${resOrd}`) : state;
  // Live scripted motion: a NEW generation applies the hold byte AND the
  // counter reset (kind 1: [0x1a] := 0 @0x6d364; kind 3: handled in the
  // pre-walk pass above); between writes advanceMotion owns the state (the
  // hold-0 end path freezes hold at 0xff @0x6d858), so a repeat read applies
  // nothing.
  let live = plc.liveAction === undefined ? ctx.action : plc.liveAction;
  const mot = native && ctx.objectMotion ? ctx.objectMotion(native.kind, native.index) : null;
  if (mot) {
    live = mot.action | 0;
    if (!isKind3 && state.gen !== mot.gen) {
      state.gen = mot.gen;
      state.hold = mot.hold & 0xff;
      state.cell = 0;
      state.drawnCell = null;
    }
  }
  const x = ctx.ox + signed16(wx);
  const y = ctx.oy + signed16(wy);
  let frame;
  if (ctx.advance) {
    // Sprites are kind 3 (every frame); overlays are kind 1 (half-rate,
    // MainFrame&1 gate, 0x6d97c-0x6d9a8).
    // S03-01: SP_drawSprite @0x72024 / Objects_drawObject @0x6d6b4: native
    // preserves authored empty cells (returns with zero parts without redirecting).
    if (isKind3) {
      const stepState = { cell: resState.cell, hold: state.hold };
      frame = stepSprite(rec, stepState, containerImages(meta), {
        action: live, dir: ctx.dir, x, y, kind, gateOpen: (ctx.frameCount & 1) === 0,
        firstFrame: false,
      });
      if (!frame.skipped) {
        resState.cell = stepState.cell;
        state.hold = stepState.hold;
        state.drawnCell = frame.drawnCell;
      }
    } else {
      frame = stepSprite(rec, state, containerImages(meta), {
        action: live, dir: ctx.dir, x, y, kind, gateOpen: (ctx.frameCount & 1) === 0,
        firstFrame: false,
      });
    }
  } else if (ctx.effectRedraw) {
    frame = resolveEffectRedrawFrame(rec, meta, {
      live, dir: ctx.dir, x, y, key, isKind3, state, resState, policy: ctx.policy,
    });
  } else {
    // S03-11: Objects_drawObject @0x6d6b4 draws the current cell (0x6d9f4-0x6da14)
    // and increments afterwards (0x6d820-0x6d830). When advancing during tick,
    // state.drawnCell captures what was drawn for live room painting.
    const liveCell = isKind3 ? resState.cell : state.cell;
    const cell = state.drawnCell != null ? state.drawnCell : liveCell;
    frame = drawSpriteCell(rec, containerImages(meta), { action: live, dir: ctx.dir, cell, x, y, firstFrame: false });
  }
  const parts = frame.parts.map((/** @type {any} */ p) => ({
    child: p.child,
    x: p.x, y: p.y,                                 // native ANCHOR POINT (unchanged)
    left: p.left, top: p.top,                        // native draw box: blit HERE (narrow: centred 0x12; wide: per-case §1.3)
    width: p.width ?? meta[p.child]?.width ?? null,
    height: p.height ?? meta[p.child]?.height ?? null,
    anchorWidth: p.anchorWidth ?? null,
    anchorHeight: p.anchorHeight ?? null,
    op: p.op, mode: p.mode,
    // Wide-part (drawEffect) paint args — the room painter routes these to
    // the shared 565 rasterizer exactly like the effect layer.
    scale: p.scale ?? null,
    alpha255: p.alpha255 ?? null,
    angle: p.angle ?? null,
    transposed: p.transposed ?? false,
    boxW: p.boxW ?? null,
    boxH: p.boxH ?? null,
    effectParams: p.effectParams ?? null,
  }));
  return { key, definition: defName, container: contName, drawnCell: frame.drawnCell, parts, box: frame.box };
}

/**
 * One def-list slot (kind 3 sprite): shown gate, live-action collision
 * cull, then the placement plan. Null plans nothing (hidden/culled).
 * @param {RoomPlannerCtx} ctx
 * @param {{entry:{s:Record<string, any>, i:number}}} slot
 * @returns {Record<string, any>|null}
 */
function planSpriteSlot(ctx, slot) {
  const { s, i } = slot.entry;
  const names = spriteResourceNames(s.resourceId);
  const key = `sp:${i}:${s.resourceId}`;
  // Per-sprite LIVE kind-3 action: a consumed pickup draws its action-1
  // cell chain (empty collision box + empty draw cell), never a frozen
  // action-0 frame (acquire-once fix §4).
  const live = Number.isInteger(ctx.spriteActions?.[i]) ? ctx.spriteActions[i] : ctx.action;
  if (!isNativePlacementShown(ctx.shown, 3, i)) return null;
  if (ctx.cull) {
    // Map_drawMap @0x5f450 → Objects_getEvtObjCol(0..3, 3, idx): the
    // record's collision box of its LIVE action (SP_getColX/Y/W/H).
    const rec = recordOfName(ctx, names.definition);
    const col = resolvePlacedSpriteCollision(rec, live, s.eventId, ctx.policy);
    if (rop2ObjectCulled(rop2ObjectCullBounds(3, s.x, s.y, col), ctx.cull)) return null;
  }
  const p = planPlacement(ctx, {
    key, defName: names.definition, contName: names.container, wx: s.x, wy: s.y,
    kind: 'object', liveAction: live, native: { kind: 3, index: i, resourceId: s.resourceId },
  });
  return p ? { ...p, kind: 3, index: i } : null;
}

/**
 * One top-list slot (kind 1 overlay): membership-named resources, the
 * seen-dedup + shown gates, the 1x1 cull box, then the placement plan.
 * @param {RoomPlannerCtx} ctx
 * @param {{entry:{object:Record<string, any>, group:string, index:number}}} slot
 * @returns {Record<string, any>|null}
 */
function planOverlaySlot(ctx, slot) {
  const { object, group, index } = slot.entry;
  const names = overlayResourceNames(object, ctx.imageResources);
  if (!names) return null;
  const key = `ov:${group}:${object.offset ?? object.x}:${object.y}:${object.resourceIndex}`;
  if (ctx.seen.has(key)) return null;
  ctx.seen.add(key);
  if (!isNativePlacementShown(ctx.shown, 1, index)) return null;
  if (ctx.cull && rop2ObjectCulled(rop2ObjectCullBounds(1, object.x, object.y, null), ctx.cull)) return null;
  const p = planPlacement(ctx, {
    key, defName: names.definition, contName: names.container, wx: object.x, wy: object.y,
    kind: 'cursor', liveAction: ctx.action, native: { kind: 1, index },
  });
  return p ? { ...p, kind: 1, index } : null;
}

/**
 * @param {RoP2RoomRecord} room
 * @param {RoomPlannerDeps} [deps]
 * @returns {Array<Record<string, any>>}
 */
export function planRoomSprites(room, deps = {}) {
  const parseDefinition = plannerDefault(deps.parseDefinition, () => null);
  const containerChildren = plannerDefault(deps.containerChildren, () => []);
  const motionStates = plannerDefault(deps.motionStates, new Map());
  const advance = plannerDefault(deps.advance, false);
  const action = plannerDefault(deps.action, 0);
  const dir = plannerDefault(deps.dir, 0);
  const ox = plannerDefault(deps.ox, 0);
  const oy = plannerDefault(deps.oy, 0);
  const frameCount = plannerDefault(deps.frameCount, 0);
  const spriteActions = plannerDefault(deps.spriteActions, null);
  // Live scripted motion (op33/Objects_setMotion @0x6d2b4): (kind, index)
  // => { action, hold, gen } | null. The room walk reads it for kinds 1 AND
  // 3; without it the walk keeps the loader/action-only behavior (kind-3
  // live action via spriteActions, overlays at the global action, hold 1).
  const objectMotion = plannerDefault(deps.objectMotion, null);
  const shakeX = plannerDefault(deps.shakeX, 0);
  const shakeY = plannerDefault(deps.shakeY, 0);
  const reverse = plannerDefault(deps.reverse, 0);
  const effect = plannerDefault(deps.effect, null);
  const effectRedraw = plannerDefault(deps.effectRedraw, false);
  const cull = plannerDefault(deps.cull, null);
  const shown = plannerDefault(deps.shown, null);
  const policy = plannerDefault(deps.policy, null);
  const resolvedPolicy = resolveRoP2PatchPolicy(policy);

  const spriteList = room?.sprites || [];
  const spriteRes = resolveSpriteResourceList(room, spriteList);

  /** @type {RoomPlannerCtx} */
  const ctx = {
    records: new Map(),
    containers: new Map(),
    parseDefinition,
    containerChildren,
    motionStates,
    spriteRes,
    objectMotion,
    advance,
    dir,
    ox,
    oy,
    frameCount,
    action,
    policy: resolvedPolicy,
    spriteActions,
    cull,
    shown,
    effectRedraw,
    imageResources: room?.imageResources,
    seen: new Set(),
  };

  // Objects_setMotion @0x6d2b4 (kind-3 arm @0x6d2d8-0x6d328, @0x6d37c-0x6d388)
  // runs at op33 command time before Map_drawMap's Y-sorted object walk, even
  // when the scripted placement is hidden (op36) or camera-culled.
  applyKind3MotionResets(ctx, spriteList);

  // Native draw order (Map_drawMap walks def @0x5f1f0 before top @0x5f4b8):
  // Y-sorted sprites first, then Y-sorted overlays — stable, wire order wins
  // ties (addNodes appends at equal keys). Doors (kind 2) never draw.
  const plans = [];
  const spriteEntries = (room.sprites || []).map((s, i) => ({ y: signed16(s.y), s, i }));
  const overlayEntries = collectOverlayEntries(room);
  const ordered = nativeRoomDrawOrder({ sprites: spriteEntries, overlays: overlayEntries });
  for (const slot of ordered) {
    const p = slot.layer === 'objects' ? planSpriteSlot(ctx, slot) : planOverlaySlot(ctx, slot);
    if (p) plans.push(p);
  }
  // F4 camera-effect object transform (p2a-screen-effect-ops-unmodelled). Both
  // are no-ops at their defaults so existing callers/tests are byte-identical.
  applyShakeToPlans(plans, shakeX, shakeY);
  const eff = effect ?? (reverse !== 0 ? ROP2_REVERSE_EFFECT : null);
  applyEffectToPlans(plans, eff);
  return plans;
}

/* Map_drawMap's reverse arm: Objects_drawObject(..., 0x11, 0xff, 0)
 *  (@0x5f26c/@0x5f270) → blend 17 (invert), alpha 255. */
export const ROP2_REVERSE_EFFECT = Object.freeze({ blend: 0x11, alpha255: 0xff });

/*
 * SP_drawSpriteEff @0x71a20 with effect != -1: every part goes through
 * DM_DrawEffect with blend = effect (@0x71d5c `ldreq lr,[sp,#0x34]` → ip;
 * narrow @0x71ea8) and alpha = the effect alpha (@0x71d70 `andeq lr,fp,#0xff`
 * / @0x71e84 `andeq lr,sl,#0xff`). Narrow parts: flip from the part type
 * (0x10/8/4 @0x71e88-0x71e9c), angle 0, scale 100/100 (@0x71eac `mov r0,#0x64`),
 * anchor 0x12 → the same centred box. Wide parts keep flip/angle/scale. */
/**
 * @param {Record<string, any>} part
 * @param {{blend:number, alpha255:number}} opts
 * @returns {Record<string, any>}
 */
export function applyObjectEffect(part, opts) {
  return /** @type {Record<string, any>} */ (platformApplyObjectEffect(part, opts));
}

/* ------------------------------------------------------ Map_drawMap cull */

/** @type {(v: number) => number} */
const u16 = (v) => v & 0xffff;
/** @type {(v: number) => number} */
const s16v = (v) => ((v & 0xffff) << 16) >> 16;

/*
 * The culling box Map_drawMap builds per list node (tests/fixtures/
 * rop2-parity-room-visuals: Unicorn-executed Map_drawMap + the REAL
 * Objects_getEvtObjCol @0x6d3f8). getEvtObjCol already adds the base record
 * x/y to the collision X/Y (@0x6d67c/@0x6d634) and Map_drawMap adds the node
 * x/y AGAIN (@0x5f39c `add fp,r0,r6`, @0x5f3b8 `add sl,r0,sl`) — the box sits
 * at 2x + colX / 2y + colY (native quirk, kept). All sums wrap to u16 and
 * compare as s16.
 *   kind 3 (sno sprites): colX/Y/W/H of the LIVE action (SP_getColX/Y/W/H
 *     @0x719e0.., the arrays SP_loadSprite fills — every placed sno record
 *     carries them);
 *   kind 2/4 (doors/zones): x/y then the record +0x16/+0x18 w/h;
 *   kind 1 (top-list overlays): getEvtObjCol returns 0xffff for every field
 *     (@0x6d50c) → x-1, y-1, x-2, y-2 (@0x5f59c-0x5f62c). */
/**
 * @param {number} kind
 * @param {number} x
 * @param {number} y
 * @param {{colX:number, colY:number, colW:number, colH:number}|null} [col]
 * @param {{w:number, h:number}|null} [wh]
 * @returns {{left:number, top:number, right:number, bottom:number}}
 */
export function rop2ObjectCullBounds(kind, x, y, col = null, wh = null) {
  const X = u16(x);
  const Y = u16(y);
  if (kind === 1) {
    const left = u16(X - 1);
    const top = u16(Y - 1);
    return { left: s16v(left), top: s16v(top), right: s16v(left - 1), bottom: s16v(top - 1) };
  }
  let cx; let cy; let cw; let ch;
  if (kind === 3) {
    cx = s16v(u16((col?.colX ?? 0) + X));
    cy = s16v(u16((col?.colY ?? 0) + Y));
    cw = s16v(col?.colW ?? 0);
    ch = s16v(col?.colH ?? 0);
  } else {
    cx = s16v(X);
    cy = s16v(Y);
    cw = s16v(wh?.w ?? 0);
    ch = s16v(wh?.h ?? 0);
  }
  const left = u16(cx + X);
  const top = u16(cy + Y);
  return { left: s16v(left), top: s16v(top), right: s16v(u16(cw + left)), bottom: s16v(u16(ch + top)) };
}

/*
 * Map_drawMap's draw test (def list @0x5f2d8-0x5f328, top list
 * @0x5f600-0x5f654, Map_EffdrawMap @0x5e854-0x5e890 the same), verbatim:
 *   draw  ⇔  camX <= left
 *         ||  (camX + showW > right  &&  camY <= top)
 *         ||  camY + showH > bottom
 * camX/camY = the live [camera+0x14]/[+0x16]; the two far edges are the
 * u16 sums [sp+0x5c]/[sp+0x58] (@0x5f19c/@0x5f1a0) read back as s16.
 * Returns true when the object is SKIPPED (no draw, no cell walk). */
/**
 * @param {{left:number, top:number, right:number, bottom:number}} b
 * @param {{camX?:number, camY?:number, showW?:number, showH?:number}} [cam]
 * @returns {boolean}
 */
export function rop2ObjectCulled(b, { camX = 0, camY = 0, showW = 0, showH = 0 } = {}) {
  const cx = s16v(camX);
  const cy = s16v(camY);
  if (cx <= b.left) return false;
  if (!(s16v(camX + showW) <= b.right) && cy <= b.top) return false;
  return s16v(camY + showH) <= b.bottom;
}

/* -------------------------------------------------------------- Map_drawFgi */

/* The foreground image layer (Map_setFgi @0x5dd6c / Map_drawFgi @0x5d45c):
 *  loaded by Map_eventSceneInfo @0x5de70 from the scene header (byte 5 =
 *  fgi id → "fgi/IMG_FGI_%02d" @0x5dd9c, 0xff = none; byte 6 = type), drawn
 *  by Map_drawMap @0x603f8 right after the object lists — ONLY while the
 *  맵효과 option byte _iOptionSel[4] is set (@0x5f6c0 and again @0x5d47c). */
export const ROP2_FGI = Object.freeze({
  none: 0xff,
  record: (/** @type {number} */ id) => `fgi/IMG_FGI_${pad2(id)}`,
  flip: 0x10, scale: 100, mode: 5, anchor: 9, // every GM_DrawEffect(Clip) call
  optionIndex: 4, // _iOptionSel[4] 맵효과
});

/* Map_setFgi @0x5dd6c: the scroll offset [map+0x38] starts at the image
 *  height for type 2 (@0x5de50), its width for type 4 (@0x5de08), else 0;
 *  Map_setFgiRgbType(1,0,0) (@0x5de24) → blend 0, alpha 0xff. `id` 0xff
 *  (Map_eventSceneInfo @0x5dee0) → no fgi. */
/**
 * @param {{id?:number, type?:number, w?:number, h?:number}} [state]
 * @returns {RoP2FgiState} */
export function createRoP2FgiState({ id = 0xff, type = 0, w = 0, h = 0 } = {}) {
  const t = ((type & 0xff) << 24) >> 24;
  const offset = t === 2 ? u16(h) : t === 4 ? u16(w) : 0;
  return { id: id & 0xffff, type: t, w: u16(w), h: u16(h), offset };
}

/*
 * Second-ribbon test (@0x5d64c / @0x5da54): when the span covers the
 * show extent, the wrap copy hides behind the remaining tail. */
/**
 * @param {number} r8
 * @param {number} off
 * @param {number} showAlong
 * @returns {boolean}
 */
function fgiHasSecondRibbon(r8, off, showAlong) {
  return r8 >= showAlong ? (r8 - off) < showAlong : true;
}

/*
 * Ribbon wrap blits (Map_drawFgi @0x5d64c-0x5dc44): the second copy at
 * W-off (or H-off), plus the third at 2W-off when the remainder overflows. */
/**
 * @param {{draws:any[], clip:(x:number, y:number, cw:number, ch:number, sx:number, sy:number)=>any[], horizontal:boolean, r8:number, offset:number, span:number, showAlong:number, acrossS:number, showX:number, showY:number}} o
 * @returns {void}
 */
function pushFgiWrapBlits(o) {
  const offU = u16(o.offset);
  const rem = s16v(u16(u16(o.showAlong) + offU - o.span)); // @0x5d67c-0x5d698
  const at = o.r8 - s16v(offU);
  if (o.horizontal) o.draws.push(o.clip(at, o.showY, o.r8 >= rem ? rem : o.r8, o.acrossS, 0, 0)); // @0x5d714 movge
  else o.draws.push(o.clip(o.showX, at, o.acrossS, rem <= o.r8 ? rem : o.r8, 0, 0)); // @0x5d8fc strle/strgt
  if (o.r8 < rem) { // @0x5d734 blt / @0x5d974 blt
    const rem3 = s16v(u16(offU - 2 * o.span + u16(o.showAlong))); // @0x5dc24 / @0x5db20
    const at3 = 2 * o.r8 - s16v(offU); // @0x5dc44 / @0x5db7c
    if (o.horizontal) o.draws.push(o.clip(at3, o.showY, rem3, o.acrossS, 0, 0));
    else o.draws.push(o.clip(o.showX, at3, o.acrossS, rem3, 0, 0));
  }
}

/*
 * Ribbon offset walk on even frames only: types 4/2 walk down to 0 then
 * back to span (@0x5d75c); types 3/5 walk up to span then 0 (@0x5d99c). */
/**
 * @param {number} type
 * @param {number} offset
 * @param {number} span
 * @param {boolean} even
 * @returns {number}
 */
function fgiNextOffset(type, offset, span, even) {
  if (!even) return offset;
  if (type === 4 || type === 2) return s16v(offset) > 0 ? u16(offset - 1) : u16(span);
  return s16v(span) > s16v(offset) ? u16(offset + 1) : 0;
}

/*
 * One Map_drawFgi call (@0x5d45c), verbatim: the GM_DrawEffect(Clip) calls it
 * makes — tuples in the golden-vector format ['clip', x, y, clipW, clipH,
 * srcX, srcY, flip, angle, scaleX, scaleY, blend, alpha, mode, anchor] /
 * ['effect', x, y, imgW, imgH, flip, angle, scaleX, scaleY, blend, alpha,
 * mode, anchor] — and the offset after the walk. `show` = [showX, showY,
 * showW, showH]; `counter` = the MainFrame counter (the walk only runs on
 * even frames, @0x5d738-0x5d744 `ands #1; bne`).
 *   type 0: one GM_DrawEffect at the show origin (@0x5d9b8);
 *   types 4/5: a horizontal ribbon — the tail [off, W) at showX, then the
 *     wrap copies at W-off and 2W-off (@0x5d654/@0x5dbb0: NO showX there,
 *     native quirk kept); type 4 walks off down to 0 then back to W
 *     (@0x5d75c), type 5 up to W then 0 (@0x5d99c);
 *   types 2/3: the vertical twin (@0x5d77c; the wrap copies at H-off/2H-off
 *     without showY); type 2 walks down (@0x5d75c), type 3 up;
 *   types 1/6: SP_drawSprite "s/SPR_FGI_%02d" arms — no such record is
 *     staged (the corpus uses fgi 0 with types 4/5 only): reported, not drawn. */
/**
 * @param {RoP2FgiState} fgi
 * @param {{optionOn?:boolean, counter?:number, show?:number[], blend?:number, alpha?:number}} [opts]
 * @returns {{draws:any[][], offset:number, unstaged?:string}}
 */
export function planRoP2FgiFrame(fgi, { optionOn = false, counter = 0, show = [0, 0, 0, 0], blend = 0, alpha = 0xff } = {}) {
  /** @type {any[][]} */
  const draws = [];
  if (!optionOn || !fgi || s16v(fgi.id) === 0xff) return { draws, offset: fgi?.offset ?? 0 };
  const type = fgi.type;
  if (type < 0 || type > 6) return { draws, offset: fgi.offset }; // `cmp r3,#6; addls` @0x5d49c
  const [showX, showY, showW, showH] = show.map((v) => s16v(v));
  const b = blend & 0xff;
  const a = alpha & 0xff;
  /** @type {(x:number, y:number, cw:number, ch:number, sx:number, sy:number) => any[]} */
  const clip = (x, y, cw, ch, sx, sy) => ['clip', x, y, cw, ch, sx, sy, ROP2_FGI.flip, 0, 100, 100, b, a, ROP2_FGI.mode, ROP2_FGI.anchor];
  let offset = fgi.offset;
  if (type === 0) {
    draws.push(['effect', showX, showY, fgi.w, fgi.h, ROP2_FGI.flip, 0, 100, 100, b, a, ROP2_FGI.mode, ROP2_FGI.anchor]);
    return { draws, offset };
  }
  if (type === 1 || type === 6) return { draws, offset, unstaged: `s/SPR_FGI_${pad2(fgi.id)}` };
  const horizontal = type === 4 || type === 5;
  const span = horizontal ? fgi.w : fgi.h; // [sp+0x54]
  const r8 = s16v(span);
  let across = horizontal ? fgi.h : fgi.w; // clipped to the show extent (@0x5d574 / @0x5d798)
  const showAcross = horizontal ? showH : showW;
  if (across > showAcross) across = u16(showAcross);
  const acrossS = s16v(across);
  const off = s16v(fgi.offset);
  const showAlong = horizontal ? showW : showH;
  // Blit A — the tail of the strip at the show origin.
  if (horizontal) draws.push(clip(showX, showY, r8 - off, acrossS, off, 0));
  else draws.push(clip(showX, showY, acrossS, r8 - off, 0, off));
  if (fgiHasSecondRibbon(r8, off, showAlong)) { // @0x5d64c / @0x5da54
    pushFgiWrapBlits({
      draws, clip, horizontal, r8, offset: fgi.offset, span, showAlong, acrossS, showX, showY,
    });
  }
  offset = fgiNextOffset(type, fgi.offset, span, (counter & 1) === 0);
  return { draws, offset };
}

/* ------------------------------------------------------------------ timer */
/* GameFrame_drawTimer @0x45108 HUD readout. Spec: .analysis/rop2/spec-port/
 * timer.md; every number cited to assets/guest/libroomofprey2.arm32. */

/* Chapter-timer readout geometry (GameFrame_drawTimer 0x45108). The strip is
 *  `i/IMG_TIMER` (GameFrame_TimerOn 0x431c0 GM_LoadImage, name literal
 *  0x431b4->GOT 0x8c168->string 0x86090 "i/IMG_TIMER"), 99x13 px. frameWidth
 *  = imageWidth/11 via the 0xBA2E8BA3 magic (@0x4518c ldrh[G+0x3e]=width,
 *  umull, @0x451a8 lsr #3) -> 9 px cells; cell height = G+0x40 = 13.
 *  Origin x = _lcdG[0x48]-0x1e = 120-30 = 90 (@0x45174-0x45184), y =
 *  Map_getShowY() - 0x13 (@0x4523c). 8 digit/colon cells at +0,+8,+16,+20,
 *  +28,+36,+40,+48 (per GM_DrawEffectClip call at 0x4533c/0x453dc/0x45460/
 *  0x454fc/0x45594/0x4560c/0x456a8/0x4573c). Cell 10 is the ':' separator
 *  (@0x453e8 srcX = 10*fw); the hours quotient is computed then discarded —
 *  the readout is MM:SS:CC (minutes capped at 59, corpus max 20 min). */
export const ROP2_TIMER_HUD = Object.freeze({
  record: 'i/IMG_TIMER',
  width: 99, height: 13, cells: 11, frameWidth: 9,
  colonCell: 10,
  originX: 90, // REFERENCE value only: timerHudOriginX(240). Never read this
  // constant for paint — native derives x live as _lcdG+0x48 (W>>1) minus
  // 0x1e (@0x45174-0x45184), so the planner takes the live lcd width.
  originYdy: 19, // y = Map_getShowY() - 0x13 (@0x4523c)
  cellXOffsets: Object.freeze([0, 8, 16, 20, 28, 36, 40, 48]), // 8 GM_DrawEffectClip call sites above
  layout: Object.freeze(['MM/10', 'MM%10', ':', 'SS/10', 'SS%10', ':', 'CS/10', 'CS%10']),
  msPerMinute: 60000, // mov r2,#0xea00; add #0x60 @0x451cc-0x451d8
  msPerSecond: 1000, // mov r2,#0x3e8 @0x45200
  csDivisor: 10, // mov r2,#0xa @0x4525c
  alpha: 255, // @0x4530c-0x45310 mov lr,#0xff / str lr,[sp,#0x30]
});

/*
 * Readout values for one frame given a signed remaining-ms count.
 * Mirrors GameFrame_drawTimer exactly: signed divisions (@0x451b0, @0x451e8,
 * @0x45218) for hours/minutes/seconds, centiseconds = (ms remainder clamped
 * to >=0)/10 (movlt #0 @0x45254). remain=0 is all zeros; remain=-1000 keeps
 * seconds=-1 so the seconds-ones cell selects srcX=-9 (native overdue draw). */
/**
 * @param {number} remainMs
 * @returns {Readonly<RoP2TimerReadoutValues>}
 */
export function roP2TimerReadout(remainMs) {
  let remain = Number(remainMs);
  if (!Number.isFinite(remain)) throw new RangeError('rop2 timer: remain must be finite');
  const policy = arguments.length > 1 ? arguments[1]?.policy : null;
  // ORIGINAL-BUG P2-S18-V02 (gated under Approved ROP2-B24): the overdue countdown draws a negative sprite column (garbled last frame) before expiry
  if (remain < 0 && applyRoP2Patch(resolveRoP2PatchPolicy(policy), 'ROP2-B24', 'GameFrame_drawTimer:clamp-negative-remain', { remainMs: remain })) {
    remain = 0;
  }
  // @0x45198-0x451ac: drop whole hours (hours*3600000), keep the <60-min tail.
  const hours = Math.trunc(remain / 3600000);
  const minuteTail = remain - hours * 3600000;
  let minutes = Math.trunc(minuteTail / ROP2_TIMER_HUD.msPerMinute);
  if (minutes > 59) minutes = 59;
  const secondTail = minuteTail - minutes * ROP2_TIMER_HUD.msPerMinute;
  const seconds = Math.trunc(secondTail / ROP2_TIMER_HUD.msPerSecond);
  let ms = secondTail - seconds * ROP2_TIMER_HUD.msPerSecond;
  if (ms < 0) ms = 0; // @0x45254 movlt r0,#0
  const centis = Math.trunc(ms / ROP2_TIMER_HUD.csDivisor);
  const minutesOut = minutes === 0 ? 0 : minutes;
  const secondsOut = seconds === 0 ? 0 : seconds;
  const centisOut = centis === 0 ? 0 : centis;
  /** @type {(v: number) => number} */
  const tens = (v) => { const q = Math.trunc(v / 10); return q === 0 ? 0 : q; };
  /** @type {(v: number) => number} */
  const ones = (v) => { const r = v % 10; return r === 0 ? 0 : r; };
  return Object.freeze({
    minutes: minutesOut,
    minutesTens: tens(minutesOut), minutesOnes: ones(minutesOut),
    seconds: secondsOut,
    secondsTens: tens(secondsOut), secondsOnes: ones(secondsOut),
    centis: centisOut,
    centisTens: tens(centisOut), centisOnes: ones(centisOut),
  });
}

/*
 * Live HUD x-origin from the lcd width. Native GameFrame_drawTimer reads the
 * pre-halved half-width word _lcdG+0x48 (W>>1: 120 at the 240-wide reference,
 * DM_Initialize @0x37de8 strh W>>1) and subtracts 0x1e (@0x45174-0x45184).
 * The port takes the FULL live canvas width and halves it here, so 240 still
 * yields the 90 reference value but no device-derived constant is baked. */
/**
 * @param {number} lcdW
 * @returns {number}
 */
export function timerHudOriginX(lcdW) {
  if (!Number.isFinite(lcdW) || lcdW <= 0) throw new RangeError('rop2 timer: lcdW must be a positive width');
  return Math.floor(lcdW / 2) - 0x1e;
}

/*
 * Ordered draw ops for the chapter-timer HUD at a given map show-origin Y.
 * `readout` from roP2TimerReadout(remain). The host resolves the
 * `i/IMG_TIMER` frame cells (index*9, 9x13). Returns [] when the timer is
 * off/absent: GameFrame_drawTimer returns at @0x45140 when the HUD image
 * pointer G+0x44 is null, and at @0x4515c when limit==0.
 * `lcdW` is the LIVE canvas width (default 240 = the reference device, which
 * yields the 90 reference origin); callers must pass the live width. */
/**
 * @param {{readout:RoP2TimerReadoutValues, showY:number, visible?:boolean, lcdW?:number}} o
 * @returns {Array<Record<string, any>>}
 */
export function planTimerHud({ readout, showY, visible = true, lcdW = 240 }) {
  if (!visible) return [];
  const originX = timerHudOriginX(lcdW); // @0x45174-0x45184, never the baked 90
  const y = showY - ROP2_TIMER_HUD.originYdy; // @0x4523c
  const t = ROP2_TIMER_HUD;
  const srcX = (/** @type {number} */ cell) => cell * t.frameWidth;
  const cells = [
    readout.minutesTens, readout.minutesOnes, t.colonCell,
    readout.secondsTens, readout.secondsOnes, t.colonCell,
    readout.centisTens, readout.centisOnes,
  ];
  return cells.map((cell, i) => ({
    record: t.record,
    srcX: srcX(cell),
    x: originX + t.cellXOffsets[i],
    y,
    w: t.frameWidth,
    h: t.height,
    alpha255: t.alpha,
  }));
}

/*
 * Paint planned timer cells onto a canvas context (the room-canvas half of
 * the native drawTimer(0) call @0x45880: 8 GM_DrawEffectClip blits through
 * the one draw routine @0x4bcc0, alpha 255, plain 100/100 scale). `strip`
 * is the loaded `i/IMG_TIMER` image (99x13). Returns { painted } — 0 when
 * the plan is empty, so a blank/off timer scores 0. */
/**
 * @param {any} ctx
 * @param {Array<Record<string, any>>} ops
 * @param {any} strip
 * @returns {{painted:number}}
 */
export function paintRoP2TimerHud(ctx, ops, strip) {
  if (!Array.isArray(ops) || ops.length === 0) return { painted: 0 };
  if (!ctx || (!hasFbBlit(ctx) && typeof ctx.drawImage !== 'function')) throw new TypeError('rop2 timer: ctx with drawImage required');
  if (!strip) throw new TypeError('rop2 timer: i/IMG_TIMER strip required');
  let painted = 0;
  for (const o of ops) {
    if (o.srcX < 0) {
      // ORIGINAL-BUG P2-S18-R4-03: overdue timer negative column wraps into previous strip row
      // GM_DrawImageMirrorClip565 @0x51c58..0x5231c: packed 4-bit row addressing
      // reads previous row's end (stride 50 bytes = 100 nibbles). For srcX = -9,
      // rows 1..12 read columns 91..98 of previous rows (strip rows 0..11),
      // painting deterministic 0xd000 colon pixels at destination (x, y).
      const prevX = (strip.width > 99 ? strip.width : 100) + o.srcX;
      const w = Math.min(o.w, strip.width - prevX);
      const h = o.h - 1;
      if (w > 0 && h > 0) {
        blitRop2Image(ctx, strip, Math.round(o.x), Math.round(o.y + 1), { sx: prevX, sy: 0, sw: w, sh: h });
        painted += 1;
      }
      continue;
    }
    const sx = o.srcX;
    const sw = o.w;
    blitRop2Image(ctx, strip, Math.round(o.x), Math.round(o.y), { sx, sy: 0, sw, sh: o.h });
    painted += 1;
  }
  return { painted };
}

/*
 * ME-1 room-timer owner gate: GameFrame_drawTimer @0x45108 runs ONLY on
 * GameFrame-owned frames — GameFrame_Render @0x45880 (arg 0, this room feed)
 * and the MiniGame PLAY tail @0x687a8 (arg 1, its own feed in the minigame
 * painter). EventMgr_Render @0x3fb08 has no drawTimer call, so dialogue,
 * select, popup and script frames paint no chapter digits. Same idle test
 * as the drawUI/situation gating (boot.js renderRoom idleOwner): no wait
 * and an empty function queue. Fail-closed without a session. */
/**
 * @param {any} session
 * @returns {boolean}
 */
export function isRoP2IdleRoomOwner(session) {
  if (!session || session.wait !== null || session.selectRetiredThisFrame === true) return false;
  return !(Array.isArray(session.funcQueue) && session.funcQueue.length > 0);
}

/** RoP2 map view wrapper (Map_initVar 0x5c334 DP rect 0,50,240,300) so the
 *  room renderer and the hit test share ONE world<->screen transform — the
 *  same invariant src/render/viewport.js enforces for RoP1. */
export { ROP2_VIEWPORT, rop2MapView, rop2WorldToScreen, rop2ScreenToWorld };
