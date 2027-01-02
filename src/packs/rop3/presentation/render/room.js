// @ts-check
/* GAME-PACK 3 (RoP3) room sprite planner — pack-scoped scene path (pure).
 *
 * Turns a `mf` room record's placed sprites + overlay objects into ordered
 * draw commands via the byte-verified `src/render/rop3/sprite.js` frame/motion
 * model, mirroring how RoP2's `src/render/rop2/room.js` emits
 * `{op:'sprite', parts}` and the renderer blits child images.
 *
 * Binding (sprite-grammar.md §3–§4, sprites.js:327-343):
 *   - placed sprite `sprites[].resourceId` = ABSOLUTE `sno/SPR_NO_%02d` def +
 *     `ino/MGR_NO_%02d` container, shifted +230 once in a second-set room
 *     ([P3-C09] Map_isSecondSetFile @0x726a4 = s8 room byte > 99; the two
 *     `addne #0xe6` sites @0x847a4/@0x848b8 — rop3RoomSpritePair);
 *   - `object.resourceIndex` = the overlay id BYTE ITSELF (0 = none), which
 *     must be PRESENT in `imageResources`, else `sao/SPR_AO_%02d` +
 *     `iao/MGR_AO_%02d` with (idByte-1). It is NOT an index into the pool:
 *     `Objects_loadObject` stores byte-1 (pool @0x843fc, placement
 *     @0x845b0) and `Objects_drawObject` matches by VALUE SCAN
 *     (@0x83b68-0x83b90, slot stride 0x48), and a scan never indexes.
 *     Reading it as a subscript resolves 2 of 36 overlays (1 agree, 1
 *     wrong art: room 1 top@30 pool [0,2,3] byte 2 -> pool[2]=3 = AO_02
 *     where native byte 2 = AO_01);
 *   - objects z-order: default (behind) -> bottom -> top, then instances.
 * Room objects draw plain-positioned (ROOM_DRAW_FLAGS 0x12: `mov ip,#0x12`
 * @0x83bf8/0x83d80/0x83efc/0x83f30): no extents, no per-part transform
 * guessing. The animation cell comes from the per-object motion state
 * (0 for the first frame).
 *
 * Name pattern, derived not copied: the definition family matches pack 2
 * (`sao/SPR_AO_%02d`) but the container family is pack 3's renamed bank
 * `iao/MGR_AO_%02d` — pack 2 uses `iao/IMG_AO_%02d`. The pairing is proven
 * by `imageOfDefinition('sao/SPR_AO_30') === 'iao/MGR_AO_30'`
 * (sprites.js:291-302, grammar §3 string-pool pairing).
 *
 * Motion kinds (sprite.js, Objects_drawObject @0x83abc dispatch): overlays
 * are kind 1 (`sao`, desc+0x1A counter, half-rate `MainFrame counter & 1`
 * gate @0x83c1c-0x83c28) and room sprites are kind 3 (`sno`, record+0x44
 * counter, every frame). Pack 2's planner leaves both on the default kind;
 * this planner passes the native kind per placement so each counter home
 * and gate matches the binary.
 *
 * No DOM, no canvas: returns `[{ recordName, parts:[{child,x,y,op,mode,w,h}] }]`
 * in z-order; the host resolves each `child` to its container child canvas.
 * Pixel transparency is untouched here: staged PNGs already carry the
 * packs-1/2/3 rule (first-0xF81F slot plus every 0x0000 entry transparent,
 * scripts/extract_assets.py `decode_packed_image`) — pack 4's opaque-black
 * `decodeChildToRgba` rule is never imported.
 */
import {
  parseSpriteRecord3, drawSpriteCell3, stepSprite3, createLoadedMotionState3,
  nativeRoomDrawOrder3,
} from './sprite.js';
import { overlayNamesForPlacement3, rop3RoomSpritePair } from '../../domain/data/sprites.js';
import { rop3MapViewRect } from '../../domain/cursor.js';
import { applyObjectEffect } from '../../../../platform/primitives/raster565.js';

export const signed16 = (/** @type {any} */ v) => (v >= 0x8000 ? v - 0x10000 : v);

/** Resolve a placed-sprite reference to its def + container names in room
 *  `roomId` ([P3-C09] +230 once when the room is a second-set file — see
 *  rop3RoomSpritePair; no room = the first-set pairing). */
export function spriteResourceNames3(/** @type {any} */ id, /** @type {any} */ roomId = 0) {
  const pair = rop3RoomSpritePair(id, roomId);
  return { definition: pair.definition, container: pair.image };
}

/** Resolve a placed overlay object to its def + container names.
 *
 * This is pack 3's overlay call site: `overlayNamesForPlacement3` was
 * prescriptive-only (nothing in `src/` called it) and this is its first
 * caller. The byte is the id, and the pool is a membership set — not a
 * lookup table. If this ever becomes `imageResources[object.resourceIndex]`,
 * 12 visited pack-3 rooms silently stop drawing their overlays and room 1
 * top@30 paints AO_02 instead of AO_01. */
export function overlayResourceNames3(/** @type {any} */ object, /** @type {any} */ imageResources) {
  return overlayNamesForPlacement3(object.resourceIndex, imageResources);
}

/** Name the reason an overlay placement draws nothing (fail-closed, never
 *  silent): byte 0 = none, byte absent from the pool = unresolvable under
 *  the absolute contract, or a staged-asset gap naming the missing record.
 *  `hasRecord(name)` reports whether the def/container is staged; omit it
 *  to skip the staging check (pure byte/pool reason only). */
export function overlaySkipReason(/** @type {any} */ object, /** @type {any} */ imageResources, /** @type {any} */ { hasRecord = null } = {}) {
  const byte = object?.resourceIndex;
  if (!Number.isInteger(byte) || byte <= 0) return 'byte-0-none';
  if (!Array.isArray(imageResources) || !imageResources.includes(byte)) {
    return `byte-${byte}-absent-from-pool`;
  }
  if (typeof hasRecord === 'function') {
    const pad = String(byte - 1).padStart(2, '0');
    for (const name of [`sao/SPR_AO_${pad}`, `iao/MGR_AO_${pad}`]) {
      if (!hasRecord(name)) return `unstaged-${name}`;
    }
  }
  return null;
}

/** Build the `images` array a `SP_loadSprite` caller supplies (slot 0 holds the
 *  paired container's children with their pixel sizes). */
export function containerImages3(/** @type {any} */ childMeta) {
  return [{ children: childMeta.map((/** @type {any} */ c) => ({ width: c.width, height: c.height })) }];
}

/**
 * @param {any} deps
 * @returns {any}
 */
function resolveRoomDeps(deps) {
  const {
    parseDefinition = () => null,
    containerChildren = () => [],
    motionStates = new Map(),
    advance = false,
    frameCount = 0,
    gateOpen = (frameCount & 1) === 0,
    action = 0, dir = 0,
    ox = 0, oy = 0,
    // [rop3-parity-room] Objects_drawObject @0x83abc model (opt-in):
    //   objectMotion(kind, index) -> { action, hold, gen } | null — the live
    //     record bytes ([+0x17] action, [+0x19] hold) and a reset generation
    //     (Objects_setMotion @0x83694 zeroes the frame);
    //   objectShown(kind, index) -> bool — [+0xa]: a hidden object returns
    //     before the draw (@0x83b2c / @0x83ca8), so it neither draws nor
    //     advances;
    //   advanceOnly: Set of `${kind}:${index}` — the frame step lives INSIDE
    //     Objects_drawObject, so only the nodes Map_drawMap's cull walk kept
    //     advance (a culled object keeps its frame);
    //   sharedSpriteCell: kind-3 frames live on the base sprite resource
    //     (+0x44 of the 0x48-stride table, @0x83d94/@0x83dd0) — placements of
    //     one resource share and each drawn one advances it.
    objectMotion = null, objectShown = null, advanceOnly = null, sharedSpriteCell = false,
    spritePool = null,
  } = deps;
  return {
    parseDefinition, containerChildren, motionStates, advance, frameCount, gateOpen,
    action, dir, ox, oy, objectMotion, objectShown, advanceOnly, sharedSpriteCell, spritePool,
  };
}

/**
 * @param {any} arg
 * @returns {any}
 */
function applyRoomObjectMotion(arg) {
  const { own, shared, mot, spritePool, action } = arg;
  if (!mot) return action;
  if (own.gen !== mot.gen) { // Objects_setMotion: hold, frame 0
    own.gen = mot.gen;
    own.hold = mot.hold & 0xff;
    own.cell = 0;
    // The native reset of the sprite pool slot happens in the SETTER,
    // Objects_setMotion @0x83694 (vm-rop3 _objSetMotion3: it clears slot
    // [placement ordinal] when the pool count is greater — the original's
    // index confusion, ORIGINAL-BUG P3-S03-01). It has already run at
    // command time, so a frame never zeroes the shared cell between two
    // placements of one resource (S03-07). Only the pool-less legacy
    // fallback still resets here.
    if (!spritePool) shared.cell = 0;
  }
  return mot.action | 0;
}

/**
 * @param {any} arg
 * @returns {any}
 */
function planRoomSlot(arg) {
  const { slot, room, plans, seen, nativeOn, sharedSpriteCell, planPlacement } = arg;
  if (slot.layer === 'objects') {
    const { s, i } = slot.entry;
    const names = spriteResourceNames3(s.resourceId, room.roomId ?? room.id); // [P3-C09] the room byte: scene entries carry roomId, a maps.json room core its id
    const key = `sp:${i}:${s.resourceId}`;
    const p = planPlacement({
      key, defName: names.definition, contName: names.container, wx: s.x, wy: s.y, kind: 'object',
      native: nativeOn ? {
        kind: 3, index: i, resourceId: s.resourceId,
        sharedKey: sharedSpriteCell ? `res3:${s.resourceId}` : null,
      } : null,
    });
    if (p) plans.push(p);
    return;
  }
  const { object, group, index } = slot.entry;
  const names = overlayResourceNames3(object, room.imageResources);
  if (!names) return;
  const key = `ov:${group}:${object.offset ?? object.x}:${object.y}:${object.resourceIndex}`;
  if (seen.has(key)) return;
  seen.add(key);
  const p = planPlacement({
    key, defName: names.definition, contName: names.container, wx: object.x, wy: object.y, kind: 'cursor',
    native: nativeOn ? { kind: 1, index } : null,
  });
  if (p) plans.push(p);
}

/*
 * Planner over a room's placed sprites + overlay objects.
 * `deps`:
 *   - `parseDefinition(name)` -> Uint8Array wire bytes (or null) for a def name
 *   - `containerChildren(name)` -> [{ width, height }] in child order (or [])
 *   - `motionStates` Map keyed by a stable placement key (persists hold; the
 *     kind-3 in-frame cell lives on `spritePool` when one is supplied)
 *   - `spritePool` `{ ids, cells }` — the native sprite-resource table
 *     (Objects_loadObject @0x84334: one 0x48-byte slot per `spriteResources`
 *     entry, resource id at slot+0, kind-3 frame byte at slot+0x44). A kind-3
 *     placement draws the slot whose id matches its resource id
 *     (Objects_drawObject @0x83ce8-@0x83d34 value scan) and advances that
 *     slot's cell (@0x83d94/@0x83dd0). Objects_setMotion @0x83694 ORIGINAL BUG:
 *     it clears the slot numbered by the PLACEMENT index (+8), not the slot of
 *     the selected resource (@0x836f8/@0x8375c-@0x83764) — the reset lives in
 *     the setter (vm-rop3 _objSetMotion3), so it lands at command time, never
 *     between two placements of one frame. Omit the pool to keep the old
 *     per-resource key (`sharedKey`) fallback.
 *   - `advance` (bool) animate one tick (default false -> current frame)
 *   - `frameCount` MainFrame counter for the kind-1 overlay half-rate gate:
 *     overlays advance only when `(frameCount & 1) === 0`
 *     (@0x83c1c-0x83c28, `MainFrame_Get()->counter & 1`); default 0
 *   - `gateOpen` explicit override of the gate (back-compat; when omitted it
 *     is derived from `frameCount`)
 *   - `action` (s8) / `dir` (s8) scripted addressing (default 0, 0)
 *   - `ox`, `oy` viewport origin applied to every placement
 *
 * Native z-order (Map_drawMap @0x75340 def list before @0x75604 top list):
 * Y-sorted sprites first, then Y-sorted overlays (stable — equal-Y keeps wire
 * order). The old planner pushed overlays first, unsorted.
 *
 * Fail-closed: a placement whose definition is unstaged (`parseDefinition`
 * null) or whose container has no children draws nothing — `planPlacement`
 * returns null before any state mutation, mirroring that native draws
 * nothing for unresolvable placements. Every skipped overlay names its
 * reason via `overlaySkipReason`.
 */
export function planRoomSprites3(/** @type {any} */ room, /** @type {any} */ deps = {}) {
  const {
    parseDefinition, containerChildren, motionStates, advance, gateOpen,
    action, dir, ox, oy, objectMotion, objectShown, advanceOnly, sharedSpriteCell, spritePool,
  } = resolveRoomDeps(deps);
  const records = new Map(); // definition name -> parsed record (parse once)
  const containers = new Map(); // container name -> child meta

  function recordOf(/** @type {any} */ defName) {
    if (records.has(defName)) return records.get(defName);
    const bytes = parseDefinition(defName);
    const rec = bytes ? parseSpriteRecord3(bytes, defName) : null;
    records.set(defName, rec);
    return rec;
  }
  function childrenOf(/** @type {any} */ contName) {
    if (containers.has(contName)) return containers.get(contName);
    const meta = containerChildren(contName) || [];
    containers.set(contName, meta);
    return meta;
  }

  const stateOf = (/** @type {any} */ k) => motionStates.get(k) || (motionStates.set(k, createLoadedMotionState3()), motionStates.get(k));
  function planPlacement(/** @type {any} */ arg) {
    const { key, defName, contName, wx, wy, kind, native = null } = arg;
    const rec = recordOf(defName);
    if (!rec) return null; // definition unstaged: fail closed (named by overlaySkipReason)
    const meta = childrenOf(contName);
    if (meta.length === 0) return null; // container unstaged/empty: fail closed
    // Native loader seeds hold=1 (endless loop, @0x84598-0x845a0 overlays,
    // @0x84950-0x84978 sprites) — NEVER the fresh hold=0 play-once regime.
    const own = stateOf(key);
    // Kind-3 cells live in the sprite-resource pool slot Objects_drawObject
    // finds by resource id (@0x83ce8-@0x83d34, stride 0x48, cell +0x44).
    const slot = spritePool && native?.kind === 3 && Number.isInteger(native.resourceId)
      ? spritePool.ids.indexOf(native.resourceId) : -1;
    const poolState = slot >= 0 ? {
      get cell() { return spritePool.cells[slot] ?? 0; },
      set cell(/** @type {any} */ v) { spritePool.cells[slot] = v & 0xff; },
      get hold() { return own.hold; },
      set hold(/** @type {any} */ v) { own.hold = v; },
    } : null;
    const shared = poolState ?? (native?.sharedKey ? stateOf(native.sharedKey) : own);
    const mot = native && objectMotion ? objectMotion(native.kind, native.index) : null;
    const act = applyRoomObjectMotion({ own, shared, mot, spritePool, action });
    if (native && objectShown && objectShown(native.kind, native.index) === false) return null;
    const state = shared === own ? own : {
      get cell() { return shared.cell; }, set cell(/** @type {any} */ v) { shared.cell = v; },
      get hold() { return own.hold; }, set hold(/** @type {any} */ v) { own.hold = v; },
    };
    const x = ox + signed16(wx);
    const y = oy + signed16(wy);
    let frame;
    const stepIt = advance && (!native || !advanceOnly || advanceOnly.has(`${native.kind}:${native.index}`));
    if (stepIt) {
      // Sprites are kind 3 (every frame); overlays are kind 1 (half-rate,
      // MainFrame&1 gate @0x83c1c-0x83c28).
      frame = stepSprite3(rec, state, containerImages3(meta), { action: act, dir, x, y, kind, gateOpen, ...(native ? { firstFrame: false } : {}) });
    } else {
      frame = drawSpriteCell3(rec, containerImages3(meta), { action: act, dir, cell: state.cell, x, y, ...(native ? { firstFrame: false } : {}) });
    }
    const parts = frame.parts.map((/** @type {any} */ p) => ({
      child: p.child,
      x: p.x, y: p.y,                                 // native ANCHOR POINT (unchanged)
      left: p.left, top: p.top,                        // native box: uniformly centred on footprint (sprite.js §1.3)
      width: p.width ?? meta[p.child]?.width ?? null,
      height: p.height ?? meta[p.child]?.height ?? null,
      anchorWidth: p.anchorWidth ?? null,
      anchorHeight: p.anchorHeight ?? null,
      op: p.op, mode: p.mode,
      // Wide-part (drawEffect) paint args — the room/title painter routes
      // these to the shared 565 rasterizer (paintWidePartOp) exactly like the
      // effect layer; dropping them was the "no wide fields" defect.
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

  // Native draw order: Y-sorted sprites (def list @0x75340) first, then
  // Y-sorted overlays (top list @0x75604), both stable on equal Y (wire order
  // wins ties). Doors (kind 2) are never drawn by Objects_drawObject.
  const spriteEntries = (room.sprites || []).map((/** @type {any} */ s, /** @type {any} */ i) => ({ y: signed16(s.y), s, i }));
  const /** @type {any} */ overlayEntries = [];
  const overlayKeys = new Set();
  for (const group of ['default', 'bottom', 'top']) {
    (room.objects?.[group] || []).forEach((/** @type {any} */ object) => {
      // the kind-1 record index = the de-duplicated wire order (boot.js
      // roomObjectIndex builds the same enumeration for the top list)
      const key = `ov:${group}:${object.offset ?? object.x}:${object.y}:${object.resourceIndex}`;
      const index = overlayKeys.has(key) ? -1 : overlayKeys.size;
      overlayKeys.add(key);
      overlayEntries.push({ y: signed16(object.y), object, group, index });
    });
  }
  const nativeOn = objectMotion || objectShown || advanceOnly || sharedSpriteCell || spritePool;
  const /** @type {any} */ plans = [];
  const seen = new Set();
  const ordered = nativeRoomDrawOrder3({ sprites: spriteEntries, overlays: overlayEntries });
  for (const slot of ordered) {
    planRoomSlot({ slot, room, plans, seen, nativeOn, sharedSpriteCell, planPlacement });
  }
  return plans;
}

/* Map_loadMapImage @0x76f78(cell, id): which record the room image really
 *  loads and how. ids 0x11 / 0x21 / 0x26 load mt/IMG_M_10 / _20 / _05 and
 *  mirror them (DM_ConvertImageMirror(cell, 8) @0x77018 — the staged _17 /
 *  _33 / _38 records are never read); ids 3 / 0xd / 0x30 use
 *  GM_LoadDoubleImage @0x5c6a4 (@0x76fe8 / @0x77054): every row followed by
 *  the same row reversed, so the room is 2W wide. Returns { name, mode }
 *  with mode 'plain' | 'mirror' | 'double'. */
export function rop3MapImageSource(/** @type {any} */ id) {
  const /** @type {any} */ remapTable = { 0x11: 0x10, 0x21: 0x20, 0x26: 5 };
  const remap = remapTable[id];
  if (remap !== undefined) return { name: `mt/IMG_M_${String(remap).padStart(2, '0')}`, mode: 'mirror' };
  const name = `mt/IMG_M_${String(id).padStart(2, '0')}`;
  return { name, mode: id === 3 || id === 0xd || id === 0x30 ? 'double' : 'plain' };
}

/** The loaded room image size for rop3MapImageSource (the record size, the
 *  width doubled for the double loader). */
export function rop3MapImageDims(/** @type {any} */ id, /** @type {any} */ recordDims) {
  const src = rop3MapImageSource(id);
  const d = recordDims(src.name);
  if (!d) return null;
  return src.mode === 'double' ? { w: d.w * 2, h: d.h } : { w: d.w, h: d.h };
}

/* Native `Map_initVar @0x71600` display rect derived from the LIVE LCD:
 *  DPX=0, DPY=(lcdH-310)>>1 (@0x7164c-0x71664, 45 at 400), DPW=lcdW
 *  (@0x7166c), DPH=0x118=280 (@0x71638). The baked `ROP3_DP` is the 240x400
 *  reference only; room painting must pass the live size so anchors follow
 *  `_lcdG` (device-derived values are never frozen). */
export function rop3RoomDp(/** @type {any} */ lcdW, /** @type {any} */ lcdH) {
  if (!Number.isFinite(lcdW) || lcdW <= 0 || !Number.isFinite(lcdH) || lcdH <= 0) {
    throw new RangeError('rop3 room: lcd dims must be positive');
  }
  return { x: 0, y: (lcdH - 310) >> 1, w: lcdW, h: 0x118 };
}

/** Room view rect from a background's dims and the LIVE lcd size — the
 *  `showX/showY/camX/camY` the room planner maps world -> screen with. */
export function rop3RoomViewRect(/** @type {any} */ bgW, /** @type {any} */ bgH, /** @type {any} */ lcdW, /** @type {any} */ lcdH) {
  return rop3MapViewRect(bgW, bgH, /** @type {any} */ (rop3RoomDp(lcdW, lcdH)));
}

/* RoP3 map view (Map_initVar @0x71600 DP rect 0,45,240,280) so the room
 *  renderer and the hit test share ONE world<->screen transform — the same
 *  invariant RoP2's room.js enforces via ../viewport.js. RoP3's numbers are
 *  its own (DPY 45 / DPH 280, not RoP2's 50 / 300); the camera delta is
 *  computed once per frame from ms+8/ms+0xa minus ms+0x14/ms+0x16
 *  (@0x752e8-0x75308) with the s8 fine bytes at ms+0x6c/ms+0x6d. */
export { ROP3_DP, rop3MapViewRect, rop3MapCameraDelta } from '../../domain/cursor.js';
export { roomObjectDrawOrigin3, nativeRoomDrawOrder3, sortByNativeDrawOrder3 } from './sprite.js';

/* SP_drawSpriteEff @0x8a99c's per-part override for an (effect, alpha) pair
 *  (s16 args; -1 = "the part's own"). Both -1 -> the plain part path
 *  (@0x8ac80 `tst r2,r1` -> @0x8ab08). Otherwise every part takes the effect
 *  path:
 *   - a narrow part (@0x8ae00) becomes DM_DrawEffect with blend = effect, or
 *     0 when effect is -1 (@0x8aed8), alpha = alpha, or 0xff when -1
 *     (@0x8ae04), its flip word 0x10/8/4, 100%/100%, angle 0;
 *   - a wide part (@0x8ac9c) keeps its own blend when effect is -1
 *     (@0x8ace0 `lsrne r1,sl,#2`) and its own alpha byte when alpha is -1
 *     (@0x8acc0), else takes the override.
 *  Used by the reverse objects (effect 0x11, alpha 0xff) and the cursor
 *  particles (Cursor_drawParticle @0x35310: effect -1, the particle alpha). */
export function rop3SpriteEffPart(/** @type {any} */ part, /** @type {any} */ effect, /** @type {any} */ alpha) {
  const e = ((effect & 0xffff) << 16) >> 16;
  const a = ((alpha & 0xffff) << 16) >> 16;
  if (e === -1 && a === -1) return part;
  if (part.op === 'drawEffect') {
    const blend = e === -1 ? part.scale : e & 0xff;
    const alpha255 = a === -1 ? part.alpha255 : a & 0xff;
    return { ...part, scale: blend, alpha255, effectParams: { ...(part.effectParams ?? {}), arg7: alpha255 } };
  }
  return applyObjectEffect(part, { blend: e === -1 ? 0 : e & 0xff, alpha255: a === -1 ? 0xff : a & 0xff });
}
