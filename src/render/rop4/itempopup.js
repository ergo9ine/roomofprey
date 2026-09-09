/** GAME-PACK 4 (RoP4) item-popup dismiss surface: parked wait -> chrome (UI job).
 *
 *  Guest authority (all `libroomofprey4.arm32`):
 *  - op48 parks via `TickMovie` case 48 `@0x871d0` (holds while the
 *    UI-dismiss cell `[g+0x8c]+0x16` via `@0x7e904` reads un-dismissed;
 *    skip releases via MovieSkip `@0x8697c/@0x86a30`); the host
 *    `dismissItemPopup()` models dismissal (never self-releases).
 *  - op114 parks on the SAME wait iff the popup tail fired (flag == 1 and
 *    value == 1, after `StopSkip @0x7e72c` + `SetCollectPopup @0x95d6c`
 *    appending (2, id) to the get-list): `TickMovie-114 @0x871ec` polls
 *    the same `@0x7e904` cell (skip releases via MovieSkip-114
 *    `@0x86970 -> @0x86a30`).
 *  - op117 parks on the SAME wait iff the popup tail fired (first write
 *    of profile id with flag == 1: `StopSkip @0x7e72c` +
 *    `SetCollectPopup @0x95d6c` appending (1, id) to the get-list):
 *    `TickMovie-117 @0x871ec` polls the same `@0x7e904` cell (skip
 *    releases via MovieSkip-117 `@0x86970 -> @0x86a30`).
 *  - The ONLY product release is `dismissItemPopup()` (one-shot per park:
 *    throws unless `wait === 'itemPopup'`; clears the wait and pumps).
 *
 *  Geometry is UNKNOWN — no audited dismiss rect exists, and none is
 *  invented here:
 *  - the collect popup's own touch entry `SkipCollectPopup @0x953f4`
 *    takes no touch point (state checks on `[.+0xac]/[.+0xbc]` only), so
 *    no collision comp exists (`.analysis/rop4/spec-scene/uiscene.md`
 *    §5.12 collect-popup: visual bank only, scenes 4-9 `COLLEC_*`,
 *    likely banner `00_c_delivery` art114 — inference only);
 *  - the audited `BigPopup::Touch_Proc @0x4abec` close regions (two 32x32
 *    at `(anchorX-0x12, anchorY)` `@0x4ab20-0x4ab48` + second region
 *    `@0x4ab68+`) are NOT evidenced on the collect-popup dismiss path,
 *    so borrowing them would be a convenient address, not a derived one.
 *
 *  Host-chrome rule (the route-select precedent,
 *  `src/render/rop4/routeselect.js`): with no audited rect and no staged
 *  popup pixels, the dismiss control is a stroke-only bar + system-font
 *  label in logical 400x240 (`ROP4_PACK.logical`), EXACTLY like the
 *  committed hotspot debug overlay (`paintSceneFrame`: strokeRect +
 *  caption, "not room pixels"). The bar sits low on the playfield, clear
 *  of the route-bar stack (route chrome occupies y 148..~232 for 3 bars;
 *  this single bar sits at y 196..220 — overlapping no route bar's first
 *  row but never mistaken for one: route and itemPopup waits are
 *  mutually exclusive, so the two chromes never co-paint).
 *
 *  Staged-icon composite (effect-renderer job): `collectPopupCgAsset()`
 *  (`df2124_0`) child 1 is what the native kind-1 arm paints (popup draw
 *  `@0x9544c`, kind-1 arm `@0x95968`, child fetch `bl @0x9ad80 @0x95630`,
 *  blit `bl @0x9e63c @0x95694`, host call `@0x962f4` unconditional).
 *  ONLY the kind-1 (profile/op117) arm draws it unconditionally: it forces
 *  `mov r2,#1 @0x959c0`, so `cmp r2,#0 @0x95a30` -> `bne @0x95620` is always
 *  taken. The kind-0 (item/op48) arm `@0x958f0` reads a LIVE state byte
 *  (`ldrb r2,[r3,#2] @0x958f4`) and draws the icon ONLY when `r2 != 0`
 *  (`cmp r2,#0 @0x95950` -> `bne @0x95620`, else `b @0x957e4` text-only);
 *  the kind-2 (keyword/op114) arm `@0x95a3c` likewise reaches the
 *  conditional `@0x95618` gate (`beq @0x957e4` text-only) on a
 *  live-derived r2 (`ldr r2,[r4,#0xb8] @0x955e8`). Both gates are READER
 *  gates on native bytes the port cannot source at runtime, so both fail
 *  closed below to text-only (`popupDrawsIcon`): compositing child 1 for
 *  an op48/op114 park would show an icon the native withholds.
 *  `resolvePopupIconPixels` + `compositePopupIcon` below composite exactly
 *  that child through `expandStagedChild`'s DEFAULT key-only alpha — pack
 *  4's rule (black `0x0000` OPAQUE; `SDKImage+0x2c`). The screen position
 *  is decoded from native collect-popup @0x9544c (sole caller bl @0x962f4):
 *  Camera struct S = [P+0xc0] (P = [GOT+0x328]) offsets +0x7c (X) and
 *  +0x80 (Y), with +0x14 / +0x37 slot adds yielding icon WORD (20,55) at the
 *  400x240 fixture halves, replacing the host-fallback centering (187,164).
 *  [H9/V2-WIDE] the word is the kind-1 blit's CENTRE anchor (@0x95658 bakes
 *  0x12; @0x6835c/@0x68368 subtract half the child) — the DRAWN box is
 *  `rop4WideBox(word, child)`; kind-3 (@0x95ba4 anchor 9, pre-shift
 *  @0x9b3ec/@0x9b3a8 cancels the leaf) keeps its decoded corner top-left.
 *  Text origin is x=90, y=40 (image) / 58 (text-only). Sibling fields +0x8c
 *  (W-40), +0x90 (H), +0x84, +0x88 are DEVICE-DERIVED via getGraphics @0x97c1c.
 *
 *  Pure: parked-popup description in, layout out. No DOM, no VM import,
 *  no pixels. Never hand-authors served data: every bar's opcode/kind/id
 *  comes from the live parked effect (op48 `itemGet`, op114
 *  `keywordSwitch`, op117 `profileSwitch`), fail-closed on mismatch.
 */

import { collectPopupCgAsset, expandStagedChild } from './images.js';
import { readRoP4DisplayLive, displayHalves } from './effect-sprites.js';
import { rop4WideBox } from './wide-anchor.js';

/** Logical playfield (`ROP4_PACK.logical`: 400x240 landscape). */
export const ROP4_ITEMPOPUP_LOGICAL = Object.freeze({ w: 400, h: 240 });

/**
 * Host-chrome dismiss bar (labelled UNKNOWN geometry — `SkipCollectPopup
 * @0x953f4` takes no touch point, so no native rect is claimed): a single
 * full-width bar low on the playfield. Deterministic in logical space;
 * the walk projects through the measured canvas rect (never hardcoded
 * pixels).
 */
export const ROP4_ITEMPOPUP_CHROME = Object.freeze({
  x: 60, w: 280, y: 196, h: 24,
});

/** Opcode -> popup kind (the three `@0x95d6c` tail writers). */
export const ROP4_ITEMPOPUP_KIND_BY_OPCODE = Object.freeze({
  48: 'item',
  114: 'keyword',
  117: 'profile',
});

/** Served-id domain per kind (op48 corpus items 1..180; op114 keyword
 *  guard `<= 199 @0x90494`; op117 profile guard `<= 0x59 @0x90984`). */
export const ROP4_ITEMPOPUP_ID_MAX = Object.freeze({
  item: 180,
  keyword: 199,
  profile: 0x59,
});

function fail(what, msg) {
  throw new RangeError(`rop4 itempopup: ${what} ${msg}`);
}

/**
 * Lay out the parked item popup from the live parked effect.
 * @param {object} popup `{opcode: 48|114|117, kind, id}` — derived from
 *   the live session's parking effect (`itemGet.item`,
 *   `keywordSwitch.id`, `profileSwitch.id`), never hand-authored.
 * @returns frozen `{opcode, kind, id, label, dismiss: {rect, label},
 *   chrome}`.
 *   Fail-closed on any opcode/kind/id mismatch or out-of-domain id.
 */
export function layoutRoP4ItemPopup(popup) {
  if (!popup || typeof popup !== 'object') fail('layout', 'popup must be an object');
  const { opcode, kind, id } = popup;
  if (!Object.prototype.hasOwnProperty.call(ROP4_ITEMPOPUP_KIND_BY_OPCODE, opcode)) {
    fail('layout', `opcode ${String(opcode)} is not an itemPopup parker (48/114/117)`);
  }
  const wantKind = ROP4_ITEMPOPUP_KIND_BY_OPCODE[opcode];
  if (kind !== wantKind) {
    fail('layout', `opcode ${opcode} parks kind '${wantKind}', got '${String(kind)}'`);
  }
  const max = ROP4_ITEMPOPUP_ID_MAX[kind];
  const min = kind === 'item' ? 1 : 0;
  if (!Number.isInteger(id) || id < min || id > max) {
    fail('layout', `${kind} id ${String(id)} outside the served domain ${min}..${max}`);
  }
  const rect = Object.freeze({ ...ROP4_ITEMPOPUP_CHROME });
  if (rect.y + rect.h > ROP4_ITEMPOPUP_LOGICAL.h) {
    fail('layout', 'host-chrome dismiss bar overflows 400x240');
  }
  // Host-chrome label: the popup COPY is undecoded (the native draws banner
  // text — scenes 4-9 COLLEC_*, likely 00_c_delivery art114, inference only
  // per uiscene.md §5.12 — with no staged source the port can cite), so the
  // label names the served opcode/id instead of inventing copy. Shell
  // language is Korean.
  const subject = kind === 'item'
    ? `아이템 #${id} 입수 (op48)`
    : kind === 'keyword'
      ? `키워드 #${id} 입수 (op114)`
      : `프로필 #${id} 등록 (op117)`;
  return Object.freeze({
    opcode,
    kind,
    id,
    label: subject,
    dismiss: Object.freeze({
      rect,
      label: '터치하여 닫기',
    }),
    chrome: 'UNKNOWN: host-chrome dismiss bar (SkipCollectPopup @0x953f4 takes no touch point; no native rect claimed)',
  });
}

/**
 * Hit-test a logical 400x240 point against the dismiss bar.
 * @returns 'dismiss' on a hit, null on a miss. Bounds are
 *   [x, x+w) x [y, y+h).
 */
export function itemPopupHitAt(layout, x, y) {
  if (!layout || !layout.dismiss || !layout.dismiss.rect) fail('hit', 'layout with dismiss bar required');
  if (!Number.isInteger(x) || !Number.isInteger(y)) return null;
  const r = layout.dismiss.rect;
  if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return 'dismiss';
  return null;
}

const u16 = (v) => v & 0xffff;
const s16 = (v) => {
  const u = v & 0xffff;
  return u >= 0x8000 ? u - 0x10000 : u;
};

/**
 * Resolve the native collect-popup Camera struct S = [P+0xc0] (P = [GOT+0x328]):
 * - S+0x7c: X base = 0 (IMMEDIATE-zero -> CONSTANT-RAM, ctor @0x97888 / init @0x968d4)
 * - S+0x80: Y base = 0 (IMMEDIATE-zero -> CONSTANT-RAM, ctor @0x97870 / init @0x968d0)
 * - S+0x84: (W-40)>>1 (DEVICE-DERIVED via getGraphics @0x97c1c @0x96908/@0x96910)
 * - S+0x88: H>>1 (DEVICE-DERIVED @0x96904/@0x96914)
 * - S+0x8c: W-40 (DEVICE-DERIVED @0x968e4/@0x968e8)
 * - S+0x90: H (DEVICE-DERIVED @0x968f4/@0x96918)
 *
 * Live display halves: passed in as d6 (W) and d8 (H), or resolved live from the host.
 * Zero numeric dimension literals baked here.
 */
export function resolveRoP4PopupStruct(displayHalvesInput = null) {
  let w = null;
  let h = null;
  if (displayHalvesInput && typeof displayHalvesInput === 'object') {
    if (Number.isInteger(displayHalvesInput.d6) && Number.isInteger(displayHalvesInput.d8)) {
      w = displayHalvesInput.d6;
      h = displayHalvesInput.d8;
    } else if (Number.isInteger(displayHalvesInput.w) && Number.isInteger(displayHalvesInput.h)) {
      w = displayHalvesInput.w;
      h = displayHalvesInput.h;
    }
  }
  if (w === null || h === null) {
    const live = readRoP4DisplayLive({
      fallbackW: ROP4_ITEMPOPUP_LOGICAL.w,
      fallbackH: ROP4_ITEMPOPUP_LOGICAL.h,
    });
    w = live.w;
    h = live.h;
  }
  const s8c = w - 0x28; // sub r3,r3,#0x28 @0x968e4 (W-40)
  const s90 = h;        // ldr r3,[r0,#0x24] @0x968f4 (H)
  const s84 = s8c >> 1; // add r1,r1,r0,asr#1 @0x96908 ((W-40)>>1)
  const s88 = s90 >> 1; // add r2,r2,r3,asr#1 @0x96904 (H>>1)
  return Object.freeze({
    s7c: 0,
    s80: 0,
    s84,
    s88,
    s8c,
    s90,
  });
}

/**
 * Native text origin decoded from @0x9544c:
 * - X: [S+0x7c] + 0x5a (@0x956c4 / @0x95774 / @0x958cc) = 90 ALWAYS
 * - Y: [S+0x80] + 0x28 (@0x956c0) = 40 on image path
 * - Y: [S+0x80] + 0x3a (@0x95760 / @0x958b8) = 58 on text-only path
 */
export function popupTextOrigin(layout, halves = null) {
  if (!layout || typeof layout.opcode !== 'number') fail('text-origin', 'layout required');
  const S = resolveRoP4PopupStruct(halves);
  const hasIcon = popupDrawsIcon(layout);
  const x = S.s7c + 0x5a;
  const y = S.s80 + (hasIcon ? 0x28 : 0x3a);
  return Object.freeze({ x, y });
}

/**
 * Kind-3 second-phase device-derived box and text (@0x95b14):
 * - Box: X = (S7c+S8c)-0x88 = W-176, Y = (S80+S90)-0x7c = H-124 (u16 wrap @0x95b40-0x95b54)
 * - Text: X = (S7c+S8c)-0x37 = W-95, Y = (S80+S90)-0x7a = H-122 (@0x95bf8-0x95c20)
 */
export function popupKind3Geometry(halves = null) {
  const S = resolveRoP4PopupStruct(halves);
  const boxX = u16(S.s7c + S.s8c - 0x88);
  const boxY = u16(S.s80 + S.s90 - 0x7c);
  const textX = u16(S.s7c + S.s8c - 0x37);
  const textY = u16(S.s80 + S.s90 - 0x7a);
  return Object.freeze({
    box: Object.freeze({ x: boxX, y: boxY }),
    text: Object.freeze({ x: textX, y: textY }),
  });
}

/**
 * Describe the host-chrome draw calls for one layout (assertable records,
 * never pixels): one stroked dismiss bar + one system-font subject line +
 * one system-font dismiss hint, carrying the served opcode/id each native
 * draw reads.
 */
export function describeRoP4ItemPopupDraw(layout, halves = null) {
  if (!layout || !layout.dismiss || !layout.dismiss.rect) fail('draw', 'layout with dismiss bar required');
  const r = layout.dismiss.rect;
  const textAt = popupTextOrigin(layout, halves);
  return Object.freeze({
    opcode: layout.opcode,
    kind: layout.kind,
    id: layout.id,
    textOrigin: textAt,
    calls: Object.freeze([
      Object.freeze({
        kind: 'item-popup-bar',
        rect: r,
        stroke: '#fff',
        chrome: 'stroke-only host chrome (hotspot-overlay precedent; not room pixels)',
      }),
      Object.freeze({
        kind: 'item-popup-label',
        text: layout.label,
        labelText: 'UNKNOWN: native banner copy undecoded (scenes 4-9 COLLEC_* unstaged; served-id fallback, not native text)',
        font: 'fallback-system-font (staged MXFont has no committed canvas rasterizer)',
        at: Object.freeze({ x: textAt.x, y: textAt.y }),
      }),
      Object.freeze({
        kind: 'item-popup-dismiss-label',
        text: layout.dismiss.label,
        font: 'fallback-system-font (staged MXFont has no committed canvas rasterizer)',
        at: Object.freeze({ x: r.x + 8, y: r.y + 16 }),
      }),
    ]),
    geometry: 'UNKNOWN: host-chrome dismiss bar (SkipCollectPopup @0x953f4 takes no touch point)',
    transparency: 'no staged pixels composited; alpha rule untouched (black 0x0000 stays opaque per decodeChildToRgba)',
  });
}

/* ---------------- staged-icon composite (effect-renderer job) ----------------
 *
 *  Native draw arms, pinned (read from `libroomofprey4.arm32`, not transfers):
 *  - kind-0 (item/op48) `@0x958f0`: `ldr r0,[sp,#0x44] @0x958f0` (kind),
 *    `ldrb r2,[r3,#2] @0x958f4` (LIVE state byte — a reader gate, not the
 *    parked effect), tail `cmp r2,#0 @0x95950` -> `bne @0x95620` (image)
 *    vs `b @0x957e4` (text-only `@0x95964`). Icon IFF r2 != 0.
 *  - kind-1 (profile/op117) `@0x95968`: `mov r2,#1 @0x959c0` forces
 *    `cmp r2,#0 @0x95a30` -> `bne @0x95620` ALWAYS taken; child-1 draw
 *    unconditional (`@0x95630` fetch + `@0x95694` blit from `obj+0x130`,
 *    loaded by `SetCollectPopup @0x95d6c` first-popup arm: `mov r1,#0x840
 *    @0x95e48` + `add r1,#0xc @0x95e4c` -> img `0x84c` = 2124,
 *    `bl LoadGbmMerger @0x9ea64 @0x95e54`), host call `@0x962f4`.
 *  - kind-2 (keyword/op114) `@0x95a3c`: `b @0x955dc @0x95a68`, falls into
 *    the `@0x95618` gate (`cmp r2,#0`; `beq @0x957e4` text-only) on a
 *    live-derived r2 — likewise conditional, likewise a reader gate.
 *  Staged `df2124_0` child 1 is 26x28 (8bpp, transparentIndex 2):
 *  373 disciplined painted pixels (alpha > 127 AND r+g+b > 30).
 *
 *  Port rule (`popupDrawsIcon`): composite child 1 ONLY for kind-1 parks.
 *  Kind-0/kind-2 conditions read live native bytes the port has no source
 *  for, so they fail closed to text-only rather than painting an icon the
 *  native may withhold. A move back to compositing on every park re-opens
 *  the kind-0 over-draw (player sees an icon on item popups the native
 *  draws text-only).
 */

/** Staged popup icon: asset + native child + measured dims (ids, never pixels). */
export const ROP4_ITEMPOPUP_ICON = Object.freeze({
  asset: 'df2124_0',
  child: 1,
  w: 26,
  h: 28,
  draw: '@0x9544c',
  arm: '@0x95968',
  fetch: '@0x95630',
  blit: '@0x95694',
  host: '@0x962f4',
});

/**
 * Reader-gate for the staged icon: true ONLY for kind-1 (profile/op117)
 * parks, the single arm that draws child 1 unconditionally (`mov r2,#1
 * @0x959c0`). Kind-0 (item/op48: `cmp r2,#0 @0x95950` on the live
 * `ldrb r2,[r3,#2] @0x958f4` byte) and kind-2 (keyword/op114: `@0x95618`
 * gate) draw the icon only when their live condition holds — unsourcable
 * at runtime, so fail closed to text-only (false). The park itself still
 * holds (dismiss chrome paints); only the icon is withheld.
 */
export function popupDrawsIcon(layout) {
  if (!layout || typeof layout.opcode !== 'number') fail('icon-gate', 'layout required');
  return layout.kind === 'profile' && layout.opcode === 117;
}

/**
 * Native icon placement for a KIND-1 layout: decoded from collect-popup draw @0x9544c
 * (sole BL caller @0x962f4).
 * Coords:
 * - X slot: (u16)([S+0x7c] + 0x14) @0x955fc -> stored [sp,#0x54] @0x95610 -> (s16)X @0x9564c/@0x95668
 * - Y slot: (u16)([S+0x80] + 0x37) @0x955f8 -> stored [sp,#0x50] @0x95614 -> (s16)Y @0x95650/@0x9566c
 * - Result on fixture halves: X = 0 + 0x14 = 20, Y = 0 + 0x37 = 55.
 * Replaces the host-fallback centering (187,164). Fits live display bounds.
 * Fail-closed: kind-0/kind-2 parks take the native text-only arm (@0x957e4 via @0x95950/@0x95618
 * reader gates): callers treat the throw as text-only.
 */
export function popupIconPlacement(layout, halves = null) {
  if (!layout || !layout.dismiss || !layout.dismiss.rect) fail('icon-place', 'layout with dismiss bar required');
  if (!popupDrawsIcon(layout)) {
    fail('icon-place', `kind '${layout.kind}' (op${layout.opcode}) parks the native text-only arm (@0x957e4 via @0x95950/@0x95618 reader gates): no icon to place`);
  }
  const S = resolveRoP4PopupStruct(halves);
  const x = s16(u16(S.s7c + 0x14));
  const y = s16(u16(S.s80 + 0x37));
  const dispW = S.s8c + 0x28;
  const dispH = S.s90;
  if (x < 0 || y < 0 || x + ROP4_ITEMPOPUP_ICON.w > dispW || y + ROP4_ITEMPOPUP_ICON.h > dispH) {
    fail('icon-place', 'icon placement overflows display');
  }
  return Object.freeze({ x, y, w: ROP4_ITEMPOPUP_ICON.w, h: ROP4_ITEMPOPUP_ICON.h });
}

/**
 * Resolve the staged popup icon against a loaded CG pixel map (from
 * `loadScenePixels(fetchJson, cgGroup)`): frozen `{asset, child, w, h,
 * rgba}` — ids, dims, and the pack-4-rule RGBA expansion (never a view).
 * Fail-closed when the asset/child is absent. Pack 4's rule: the DEFAULT
 * `expandStagedChild` key-only alpha — black `0x0000` stays OPAQUE
 * (`SDKImage+0x2c`); packs 1-3 key it transparent and must never apply.
 */
export function resolvePopupIconPixels(cgPixelMap) {
  if (!cgPixelMap || typeof cgPixelMap.get !== 'function') {
    fail('icon-pixels', 'cgPixelMap must be a Map from loadScenePixels');
  }
  const want = collectPopupCgAsset();
  if (want !== ROP4_ITEMPOPUP_ICON.asset) {
    fail('icon-pixels', `collect popup asset moved to ${want} (pin says ${ROP4_ITEMPOPUP_ICON.asset})`);
  }
  const doc = cgPixelMap.get(want);
  if (!doc) fail('icon-pixels', `pixel asset ${want} not loaded (cg group under-fetched?)`);
  const child = (doc.children ?? [])[ROP4_ITEMPOPUP_ICON.child];
  if (!child) fail('icon-pixels', `${want} has no staged child ${ROP4_ITEMPOPUP_ICON.child}`);
  if (child.w !== ROP4_ITEMPOPUP_ICON.w || child.h !== ROP4_ITEMPOPUP_ICON.h) {
    fail('icon-pixels', `${want} child ${ROP4_ITEMPOPUP_ICON.child} is ${child.w}x${child.h}, pin says 26x28`);
  }
  return Object.freeze({
    asset: want,
    child: ROP4_ITEMPOPUP_ICON.child,
    w: child.w,
    h: child.h,
    key: '0xF81F via expandStagedChild (transparentIndex; pack-4 black 0x0000 opaque)',
    rgba: expandStagedChild(child),
  });
}

/**
 * Disciplined painted-pixel count (the project's paint predicate, never
 * a view): pixels with alpha > 127 AND r+g+b > 30. A blank (zeroed)
 * buffer scores 0 by construction — a staged file is not a drawn pixel
 * until this counts it on a composited buffer.
 */
export function countRop4PaintedPixels(rgba, count) {
  if (!(rgba instanceof Uint8ClampedArray) && !(rgba instanceof Uint8Array)) {
    fail('paint-count', 'rgba bytes required');
  }
  if (!Number.isInteger(count) || count < 0 || count * 4 > rgba.length) {
    fail('paint-count', `count ${String(count)} outside the buffer`);
  }
  let n = 0;
  for (let i = 0; i < count; i += 1) {
    if (rgba[i * 4 + 3] > 127 && (rgba[i * 4] + rgba[i * 4 + 1] + rgba[i * 4 + 2]) > 30) n += 1;
  }
  return n;
}

/**
 * Composite the staged popup icon into an ImageData-like target
 * (`{data, width, height}`, e.g. the room-frame composite buffer):
 * key-only alpha (alpha-0 source pixels skipped, pack-4 black-opaque),
 * clipped to the target bounds (canvas reality, reported). Returns
 * frozen `{painted, placedAt, clipped}`. Fail-closed on bad targets or
 * non-integer positions — never a partial blit past the edge.
 */
export function compositePopupIcon(target, icon, { x, y } = {}) {
  if (!target || !(target.data instanceof Uint8ClampedArray) && !(target.data instanceof Uint8Array)) {
    fail('icon-composite', 'target with a byte buffer required');
  }
  if (!Number.isInteger(target.width) || !Number.isInteger(target.height)) {
    fail('icon-composite', 'target with integer width/height required');
  }
  if (!icon || !(icon.rgba instanceof Uint8ClampedArray) && !(icon.rgba instanceof Uint8Array)) {
    fail('icon-composite', 'resolved icon with rgba bytes required');
  }
  if (!Number.isInteger(x) || !Number.isInteger(y)) fail('icon-composite', 'integer x/y required (derived from native struct S, @0x9544c; replaced host-fallback)');
  const clipped = { left: 0, top: 0, right: 0, bottom: 0 };
  let painted = 0;
  for (let sy = 0; sy < icon.h; sy += 1) {
    const dy = y + sy;
    if (dy < 0 || dy >= target.height) {
      if (dy < 0) clipped.top += 1; else clipped.bottom += 1;
      continue;
    }
    for (let sx = 0; sx < icon.w; sx += 1) {
      const dx = x + sx;
      if (dx < 0 || dx >= target.width) {
        if (dx < 0) clipped.left += 1; else clipped.right += 1;
        continue;
      }
      const s = (sy * icon.w + sx) * 4;
      if (icon.rgba[s + 3] === 0) continue;
      const d = (dy * target.width + dx) * 4;
      target.data[d] = icon.rgba[s];
      target.data[d + 1] = icon.rgba[s + 1];
      target.data[d + 2] = icon.rgba[s + 2];
      target.data[d + 3] = 255;
      painted += 1;
    }
  }
  return Object.freeze({
    painted,
    placedAt: Object.freeze({ x, y }),
    clipped: Object.freeze({ ...clipped }),
  });
}

/**
 * Describe the staged-icon draw for one KIND-1 layout (assertable record,
 * never pixels): asset/child/dims/placement plus the pinned native arm.
 * The browser host paints it through `paintRoP4ItemPopupIcon`; the boot
 * frame hook composites it via `compositePopupIcon`. Fail-closed for
 * kind-0/kind-2 layouts (native text-only arm — no icon record exists).
 */
export function describeRoP4ItemPopupIcon(layout, halves = null) {
  if (!layout || typeof layout.opcode !== 'number') fail('icon-draw', 'layout required');
  if (!popupDrawsIcon(layout)) {
    fail('icon-draw', `kind '${layout.kind}' (op${layout.opcode}) draws text-only (@0x957e4): no icon record`);
  }
  const at = popupIconPlacement(layout, halves);
  return Object.freeze({
    opcode: layout.opcode,
    kind: layout.kind,
    id: layout.id,
    asset: ROP4_ITEMPOPUP_ICON.asset,
    child: ROP4_ITEMPOPUP_ICON.child,
    w: ROP4_ITEMPOPUP_ICON.w,
    h: ROP4_ITEMPOPUP_ICON.h,
    at,
    draw: ROP4_ITEMPOPUP_ICON.draw,
    arm: ROP4_ITEMPOPUP_ICON.arm,
    position: 'native collect-popup @0x9544c (child 1 at S7c+0x14, S80+0x37; replaced host-fallback)',
    key: '0xF81F via expandStagedChild (transparentIndex; pack-4 black 0x0000 opaque)',
  });
}

/**
 * Paint the staged popup icon onto a live 2d context at the decoded native
 * placement (browser host path, KIND-1 parks only; best-effort callers
 * catch). Builds the 26x28 icon ImageData from resolved CG pixels and
 * `putImageData`s it — no `drawImage` portrait/frame path. Returns the
 * placement + disciplined painted count. Fail-closed for kind-0/kind-2
 * layouts: the native shows text-only there, so painting would over-draw.
 */
export function paintRoP4ItemPopupIcon(ctx, cgPixelMap, layout, halves = null) {
  if (!popupDrawsIcon(layout)) {
    fail('icon-paint', `kind '${layout?.kind}' (op${layout?.opcode}) draws text-only (@0x957e4): refusing to paint the withheld icon`);
  }
  if (!ctx || typeof ctx.putImageData !== 'function' || typeof ctx.createImageData !== 'function') {
    fail('icon-paint', '2d context with putImageData/createImageData required');
  }
  const icon = resolvePopupIconPixels(cgPixelMap);
  const at = popupIconPlacement(layout, halves);
  // [H9/V2-WIDE] the kind-1 blit `bl GrpMgr::DrawEffectClip @0x9e63c @0x95694`
  // carries the CENTRE anchor (`mov ip,#0x12 @0x95658; str ip,[sp,#0x28] @0x9565c`);
  // the leaf subtracts half the icon (`subne sl,r3,sl,asr #1 @0x6835c` /
  // `subne r1,r1,sb,asr #1 @0x68368`), so the drawn box top-left is the
  // WORD MINUS half the 26x28 child. (Kind-3 passes #9 @0x95ba4 — its
  // `CalcAnchorR @0x9b2ac` x/y += pre-shift @0x9b3ec/@0x9b3a8 cancels the
  // leaf; its box stays exactly at the decoded corner, see popupKind3Geometry.)
  const box = rop4WideBox(at.x, at.y, { w: icon.w, h: icon.h });
  const img = ctx.createImageData(icon.w, icon.h);
  img.data.set(icon.rgba.subarray(0, icon.w * icon.h * 4));
  ctx.putImageData(img, box.x, box.y);
  return Object.freeze({
    placedAt: Object.freeze({ x: box.x, y: box.y, w: box.w, h: box.h }),
    anchor: at,
    asset: icon.asset,
    child: icon.child,
    painted: countRop4PaintedPixels(icon.rgba, icon.w * icon.h),
  });
}

/**
 * Paint the full item popup (text, chrome, and icon if kind draws it) onto
 * a 2d context at the live display size (or passed halves).
 */
export function paintRoP4ItemPopup(ctx, cgPixelMap, layout, halves = null) {
  if (!ctx || typeof ctx.fillText !== 'function') {
    fail('popup-paint', '2d context required');
  }
  const desc = describeRoP4ItemPopupDraw(layout, halves);
  for (const call of desc.calls) {
    if (call.kind === 'item-popup-bar') {
      if (typeof ctx.strokeRect === 'function') {
        ctx.strokeStyle = call.stroke;
        ctx.strokeRect(call.rect.x, call.rect.y, call.rect.w, call.rect.h);
      }
    } else {
      ctx.fillText(call.text, call.at.x, call.at.y);
    }
  }
  let iconReport = null;
  if (popupDrawsIcon(layout) && cgPixelMap) {
    iconReport = paintRoP4ItemPopupIcon(ctx, cgPixelMap, layout, halves);
  }
  return Object.freeze({
    layout,
    textOrigin: desc.textOrigin,
    icon: iconReport,
    calls: desc.calls,
  });
}
