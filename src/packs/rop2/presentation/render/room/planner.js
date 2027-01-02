// @ts-check
/** room planner — split module (see facade for the full native-source header). */
import { parseSpriteRecord, resolvePlacedSpriteCollision, drawSpriteCell, stepSprite, createLoadedMotionState, nativeRoomDrawOrder } from '../sprite.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../../domain/patches/policy.js';
import { signed16, spriteResourceNames, overlayResourceNames, containerImages, ROP2_REVERSE_EFFECT, applyObjectEffect, rop2ObjectCullBounds, rop2ObjectCulled } from './shared.js';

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
