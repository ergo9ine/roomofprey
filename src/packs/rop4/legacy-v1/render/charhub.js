/** GAME-PACK 4 (RoP4) CHARMENU COLLECTION HUB (2,4) — paint plan, pure geometry.
 *
 *  This is the title-side collection hub `CharMenu` (ctor @0x50fdc, body
 *  @0x4faec.., frame 4 of `CreateFrame @0x97f88`, UI scene `4_COLLEC_PRO01`),
 *  reached by `MenuFrame::SelectMenu` row 1 -> ChangeFrame(2,4) @0xac144.
 *  It is NOT the in-game submenu: `charactermenu.js` models the GameFrame
 *  overlay (`GameFrame::onReleasedComponent @0x974c8`, release dispatch
 *  `sub r1,#4 / cmp #8 @0x975e0`, scene `0_COMMON` comps 4..12, dismiss via
 *  `SelectMenu` idx 6 @0x972bc) — a different surface with a different
 *  component domain; the hub shares no comp ids with it and is its own module.
 *  Authority: `.analysis/rop4/spec-content/hub-faithful.md` §3 +
 *  `tests/fixtures/rop4-hub-faithful/hub.json` (`charHub`); every word below
 *  is re-pinned by `tests/rop4-hub-faithful.test.js` and the hub units.
 *
 *  Model (native -> port):
 *  - 9 slot comps `0xe..0x16` (`cmp #9 @0x50564`; blob labels
 *    `04_c_prolist1..9`, scene 4 cells at 3711..3911 — frameless, display
 *    rows only, never hittable: the @0x507cc table arms for comps 13..22
 *    branch to the no-op return @0x50854 (verified slot words,
 *    tests/rop4-charhub-touch.test.js)).
 *  - Cell permission: byte array `gd+0x1848` (`mov r2,#0x1840 @0x50218`,
 *    `add r2,r2,#8 @0x5021c`), one byte per slot; the READER decides —
 *    `GetCountEnableChar(gd, 1) @0x9027c` (bl @0x50ce4 -> [this,#0x81]) is
 *    the count fold of the same bank, nothing else gates a cell.
 *  - Portrait + name art: `GrpMgr::LoadGbm(0x85A + charCode)`
 *    (`mov r0,#0x850 @0x5024c` + `add r0,r0,#0xa @0x50250`) — record
 *    `df2138+code_0`; the band draws at pitch `#0x48`
 *    (`mov r1,#0x48 @0x50b2c`, mul @0x50b30; costume-slot pitch `#0x48`
 *    @0x502a0/@0x502a4) centred on the LIVE `W/2`
 *    (`ldr lr,[r5,#0x20] @0x50b3c`, `asr #1 @0x50b50` — DEVICE-DERIVED,
 *    read live per paint, NEVER baked).
 *  - Locked cell art: the permitted-else branch exists (@0x502a0 band,
 *    @0x50b1c digit/name paint) but its record id is NOT decoded from the
 *    pinned words — named UNKNOWN, fail-closed, never a placeholder sprite.
 *  - Buttons comps 2..7 (`Init @0x50ca4` called @0x50d90-0x50de0): blob
 *    `04_c_pro1bg/04_c_chain/04_c_m_pro/04_c_m_key/04_c_m_end/04_c_m_miss`
 *    (wire art 35/34/30/31/32/33) at their UI-list positions; tab presses
 *    resolve in `src/ui/rop4/charhub.js` per `@0x507cc`.
 *
 *  Staged-art discipline (2026-09-19 census of `public/assets4/images`):
 *  NONE of the hub art is staged — `df2138_0..df2146_0` exist in the VFS
 *  census (`.analysis/rop4/assets/manifest.json`, sizes 5914..6040) but have
 *  no served JSON file, and the scene-4 wire ids (30..35, 54..73) have no
 *  staged `1886+table` UI-auto container. The plan therefore FAILS CLOSED BY
 *  NAME on every art record it references (the `bg-pixels-unstaged`
 *  precedent): draw records cite the exact unstaged id; the composite entry
 *  throws before touching the target (a blank canvas stays at 0 painted
 *  pixels — proven by tests/rop4-charhub-paint.test.js). Staging spec:
 *  `.analysis/rop4/spec-content/charhub-build.md` §4 — this module never
 *  stages (the options job owns `scripts/rop4-stage.mjs` / `public/assets4`).
 *
 *  Pure: layout in, geometry out. No DOM, no VM import, no pixels, no fs.
 */

import { UISCENE_BLOB_ROP4 } from '../../render/controls.js';

/** Fail-closed throw helper (same message shape as the sibling COLLEC models). */
function fail(what, msg) {
  throw new RangeError(`rop4 charhub: ${what} ${msg}`);
}

/** The hub's native identity (all `libroomofprey4.arm32`, VA == file offset). */
export const ROP4_CHARHUB_NATIVE = Object.freeze({
  ctor: 0x50fdc,
  body: 0x4faec,
  frame: Object.freeze([2, 4]),
  uiScene: '4_COLLEC_PRO01',
  blobScene: 4,
  slotCount: 9, // `cmp #9 @0x50564`
  slotCompFirst: 0xe,
  slotCompLast: 0x16,
  pitch: 0x48, // portrait band `mov r1,#0x48 @0x50b2c` (mul @0x50b30); slot pitch `#0x48 @0x502a0` (mla @0x502a4)
  nameArtBase: 0x85A, // `mov r0,#0x850 @0x5024c` + `add r0,r0,#0xa @0x50250` (LoadGbm 0x85A+code)
  charCodeMax: 8, // 9 codes land on df2138..df2146 (0x85A + 0..8)
  bankOffset: 0x1848, // `mov r2,#0x1840 @0x50218` + `add r2,r2,#8 @0x5021c` (byte array, CONSTANT-RAM)
  enableReader: 0x9027c, // GetCountEnableChar(gd,1) -> charIdx [this,#0x81] (bl @0x50ce4)
  initButtons: 0x50ca4, // character buttons Init, called @0x50d90-@0x50de0
  digitNamePaint: 0x9e7a8, // paint call @0x50b1c
  addrs: Object.freeze({
    pitch: 0x50b2c, pitchMul: 0x50b30, liveW: 0x50b3c, liveWHalf: 0x50b50,
    slotPitch: 0x502a0, slotPitchMla: 0x502a4, nameBase: 0x5024c, nameDelta: 0x50250,
    bankBase: 0x50218, bankDelta: 0x5021c, slotLoop: 0x50564, enableBl: 0x50ce4,
    touch: 0x507cc, ctor: 0x50fdc, body: 0x4faec,
  }),
  sfx: Object.freeze({ menu: 0x652, confirm: 0x656, first: 1582 }), // SFX 0x652/0x656 (1618/1622)
});

/** Named fail-closed constants (never invented pixels, never a blank cell). */
export const ROP4_CHARHUB_LOCKED_ART_ROP4 = Object.freeze({
  name: 'UNKNOWN: hub locked-cell art record (permitted-else branch of the @0x502a0/@0x50b2c band) is not decoded from the pinned words — fail closed by name',
});

export const ROP4_CHARHUB_STAGING_ROP4 = Object.freeze({
  portraitRecords: 'df2138_0..df2146_0 (LoadGbm 0x85A+code @0x5024c/@0x50250) — in the VFS census (manifest.json, sizes 5914..6040), NOT staged under public/assets4/images',
  chromeContainers: 'scene-4 wire art 30..35/54..73 via UI-auto def = wire+1945 (@0x4a08c/@0x4a090) -> container 1886+table[slot] (@0x4a03c/@0x4a044, LoadGbmMerger @0x9ea64) — no staged container (ui.json has none for these ids)',
  spec: '.analysis/rop4/spec-content/charhub-build.md §4',
});

/** The 9 slot cells (`04_c_prolist1..9`) — blob cite + anchor (CONSTANT-RAM:
 *  values read out of record df1882_0 at the cited byte offsets, identity
 *  pinned by `UISCENE_BLOB_ROP4`; re-derived by tests/rop4-charhub-paint.test.js
 *  from the raw record — never hand-authored). Anchor y values are the nine
 *  list rows; the portrait X band is CODE-side geometry (pitch @0x50b2c). */
export const ROP4_CHARHUB_SLOTS_ROP4 = Object.freeze([
  { comp: 0xe, label: '04_c_prolist1', blobAt: 3711, x: 104, y: -116, wp: 50, hp: 50, art: 65 },
  { comp: 0xf, label: '04_c_prolist2', blobAt: 3736, x: 104, y: -102, wp: 50, hp: 50, art: 66 },
  { comp: 0x10, label: '04_c_prolist3', blobAt: 3761, x: 104, y: -88, wp: 50, hp: 50, art: 67 },
  { comp: 0x11, label: '04_c_prolist4', blobAt: 3786, x: 104, y: -74, wp: 50, hp: 50, art: 68 },
  { comp: 0x12, label: '04_c_prolist5', blobAt: 3811, x: 104, y: -60, wp: 50, hp: 50, art: 69 },
  { comp: 0x13, label: '04_c_prolist6', blobAt: 3836, x: 104, y: -47, wp: 50, hp: 50, art: 70 },
  { comp: 0x14, label: '04_c_prolist7', blobAt: 3861, x: 104, y: -31, wp: 50, hp: 50, art: 71 },
  { comp: 0x15, label: '04_c_prolist8', blobAt: 3886, x: 104, y: -18, wp: 50, hp: 50, art: 72 },
  { comp: 0x16, label: '04_c_prolist9', blobAt: 3911, x: 104, y: -5, wp: 50, hp: 50, art: 73 },
].map((c) => Object.freeze(c)));

/** Comps 2..7 — the hub buttons (Init @0x50ca4) at their UI-list positions
 *  (scene-4 blob cells at 3359..3494, same cite discipline as the slots).
 *  `frame` is the collision state cell (s16 dx/dy/w/h, uiscene.md §2);
 *  `null` = frameless chrome (pro1bg/chain ship no state cells -> no rect). */
export const ROP4_CHARHUB_BUTTONS_ROP4 = Object.freeze([
  { comp: 2, label: '04_c_pro1bg', blobAt: 3359, x: -128, y: -120, wp: 50, hp: 50, art: 35, frame: null },
  { comp: 3, label: '04_c_chain', blobAt: 3382, x: -155, y: -191, wp: 50, hp: 50, art: 34, frame: null },
  { comp: 4, label: '04_c_m_pro', blobAt: 3404, x: -160, y: -65, wp: 50, hp: 50, art: 30, frame: Object.freeze({ dx: 3, dy: 1, w: 44, h: 28 }) },
  { comp: 5, label: '04_c_m_key', blobAt: 3434, x: -160, y: -37, wp: 50, hp: 50, art: 31, frame: Object.freeze({ dx: 3, dy: 7, w: 43, h: 25 }) },
  { comp: 6, label: '04_c_m_end', blobAt: 3464, x: -160, y: 2, wp: 50, hp: 50, art: 32, frame: Object.freeze({ dx: 3, dy: 3, w: 43, h: 26 }) },
  { comp: 7, label: '04_c_m_miss', blobAt: 3494, x: -160, y: 38, wp: 50, hp: 50, art: 33, frame: Object.freeze({ dx: 4, dy: 4, w: 43, h: 25 }) },
].map((c) => Object.freeze(c)));

/** Native X/Y = base + scalePct*scale/100 + d with the exact fixed-point K
 *  (uiscene.md §3, K = 0x51EB851F = round(2^37/100) @0xd0730 — truncating
 *  integer math). `scale` is the LIVE display half, never SCREEN_ROP4. */
function scaled(base, pct, scale, d = 0) {
  return base + Math.trunc((pct * scale) / 100) + d;
}

/** Validate the LIVE display halves (DEVICE-DERIVED @0x50b3c — never baked). */
function checkDisplay(display) {
  const w = display?.w;
  const h = display?.h;
  if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0) {
    fail('display-live', `no live view size (${String(w)}x${String(h)}) — read display W/H live per paint (ldr [r5,#0x20] @0x50b3c, asr #1 @0x50b50; the getGraphics @0x97c1c equivalent), never bake`);
  }
  return { w, h };
}

/** The 9-byte `gd+0x1848` slot bank (CONSTANT-RAM reader input). */
function checkBank(bank) {
  if (!Array.isArray(bank) || bank.length !== ROP4_CHARHUB_NATIVE.slotCount) {
    fail('bank', `the gd+0x1848 byte array (@0x50218/@0x5021c, ${ROP4_CHARHUB_NATIVE.slotCount} slots @0x50564) requires exactly ${ROP4_CHARHUB_NATIVE.slotCount} u8 bytes, got ${Array.isArray(bank) ? bank.length : typeof bank}`);
  }
  for (const b of bank) {
    if (!Number.isInteger(b) || b < 0 || b > 255) fail('bank', 'gd+0x1848 bytes must be u8');
  }
  return [...bank];
}

/** READER-decided cell permission: the `gd+0x1848` byte, nothing else. */
export function roP4CharSlotPermitted(bank, slot) {
  const bytes = checkBank(bank);
  if (!Number.isInteger(slot) || slot < 0 || slot > 8) {
    fail('slot', `slot ${String(slot)} outside 0..8 (9 slot comps 0xe..0x16 @0x50564)`);
  }
  return bytes[slot] !== 0;
}

/** Port fold of `GetCountEnableChar(gd, 1) @0x9027c`: the count of permitted
 *  slots in the same `gd+0x1848` bank ([this,#0x81] charIdx seed). */
export function roP4CharEnableCount(bank) {
  return checkBank(bank).filter((b) => b !== 0).length;
}

/** Portrait/name gbm record for a character code (LoadGbm 0x85A+code). */
export function roP4CharPortraitRecord(code) {
  if (!Number.isInteger(code) || code < 0 || code > ROP4_CHARHUB_NATIVE.charCodeMax) {
    fail('code', `charCode ${String(code)} outside 0..${ROP4_CHARHUB_NATIVE.charCodeMax} (LoadGbm 0x85A+code @0x5024c/@0x50250 lands on df2138..df2146 — 9 codes, one per slot)`);
  }
  return `df${ROP4_CHARHUB_NATIVE.nameArtBase + code}_0`;
}

/**
 * Hub paint plan at a LIVE display size. `bank` = the 9 `gd+0x1848` bytes,
 * `charCodes` = host-supplied character codes for the slot rows (save-bank
 * data — this module never invents a roster; absent codes fail closed as
 * EMPTY SLOT records). `stagedArt` = iterable of staged record names
 * (e.g. the served `public/assets4/images` census); a cell whose record is
 * not staged fails closed BY NAME and the composite refuses to paint it.
 */
export function planRoP4CharHub({ display, bank, charCodes = [], page = 0, stagedArt = null } = {}) {
  const size = checkDisplay(display);
  const bytes = checkBank(bank);
  if (!Array.isArray(charCodes)) fail('codes', 'charCodes must be a host-supplied array (save character codes — never invented)');
  if (!Number.isInteger(page) || page < 0) fail('page', `page ${String(page)} must be a non-negative integer`);
  const staged = stagedArt instanceof Set ? stagedArt : new Set(Array.isArray(stagedArt) ? stagedArt : []);
  const first = page * ROP4_CHARHUB_NATIVE.slotCount;
  const cells = [];
  const failClosed = [];
  for (let i = 0; i < ROP4_CHARHUB_NATIVE.slotCount; i += 1) {
    const slot = ROP4_CHARHUB_SLOTS_ROP4[i];
    const permitted = bytes[i] !== 0; // READER decides (@0x50218 bank)
    const code = charCodes[first + i];
    const x = (size.w >> 1) + (i - 4) * ROP4_CHARHUB_NATIVE.pitch; // live W/2 @0x50b3c + pitch band @0x50b2c
    const y = scaled(slot.y, slot.hp, size.h); // blob row anchor, live H
    const base = {
      kind: 'char-hub-cell',
      comp: slot.comp,
      slot: i,
      page,
      label: slot.label,
      blobRecord: UISCENE_BLOB_ROP4.record,
      blobAt: slot.blobAt,
      x,
      y,
      permitted,
    };
    if (!permitted) {
      failClosed.push(ROP4_CHARHUB_LOCKED_ART_ROP4.name);
      cells.push(Object.freeze({
        ...base,
        draw: 'locked',
        art: ROP4_CHARHUB_LOCKED_ART_ROP4.name,
        composite: false,
      }));
      continue;
    }
    if (!Number.isInteger(code) || code < 0 || code > ROP4_CHARHUB_NATIVE.charCodeMax) {
      failClosed.push(`UNKNOWN: empty/unhosted slot code (charCodes[${first + i}] = ${String(code)}) — roster is save data, never invented`);
      cells.push(Object.freeze({
        ...base,
        draw: 'empty-slot',
        art: 'UNKNOWN: no host code for this row',
        composite: false,
      }));
      continue;
    }
    const record = roP4CharPortraitRecord(code);
    const isStaged = staged.has(record);
    if (!isStaged) failClosed.push(`UNSTAGED: ${record} (LoadGbm 0x85A+${code} @0x5024c/@0x50250) — portrait gbm not served under public/assets4/images (${ROP4_CHARHUB_STAGING_ROP4.spec})`);
    cells.push(Object.freeze({
      ...base,
      code,
      draw: 'portrait',
      record,
      staged: isStaged,
      loadSite: 'GrpMgr::LoadGbm @0x9ead8 (id base mov #0x850 @0x5024c + add #0xa @0x50250)',
      band: `pitch 0x48 @0x50b2c centred on live W/2 @0x50b3c (W=${size.w} live, asr #1)`,
      composite: isStaged,
    }));
  }
  const buttons = ROP4_CHARHUB_BUTTONS_ROP4.map((b) => {
    const artRecord = `UI-auto wire art ${b.art} -> def ${1945 + b.art} -> container 1886+table[slot] (@0x4a08c/@0x4a090, @0x4a03c/@0x4a044)`;
    const recordName = `${artRecord}`;
    const isStaged = staged.has(b.art) || staged.has(recordName);
    if (!isStaged) failClosed.push(`UNSTAGED: hub chrome comp ${b.comp} (${b.label}) ${artRecord} — no staged container (ui.json has no hub chrome; ${ROP4_CHARHUB_STAGING_ROP4.spec})`);
    return Object.freeze({
      kind: 'char-hub-button',
      comp: b.comp,
      label: b.label,
      blobRecord: UISCENE_BLOB_ROP4.record,
      blobAt: b.blobAt,
      art: b.art,
      staged: isStaged,
      x: scaled(b.x, b.wp, size.w),
      y: scaled(b.y, b.hp, size.h),
      rect: b.frame === null ? null : Object.freeze({
        x: scaled(b.x, b.wp, size.w, b.frame.dx),
        y: scaled(b.y, b.hp, size.h, b.frame.dy),
        w: b.frame.w,
        h: b.frame.h,
      }),
      chrome: '12_MAIN-class scene chrome, host stroke while unstaged (hotspot-overlay precedent; no invented pixels)',
    });
  });
  return Object.freeze({
    frame: Object.freeze([...ROP4_CHARHUB_NATIVE.frame]),
    uiScene: ROP4_CHARHUB_NATIVE.uiScene,
    display: Object.freeze({ ...size, live: 'read per paint (W @0x50b3c / blob scaleW @0xd06dc) — never baked' }),
    pitch: ROP4_CHARHUB_NATIVE.pitch,
    cells: Object.freeze(cells),
    buttons: Object.freeze(buttons),
    failClosed: Object.freeze([...new Set(failClosed)]),
    drawOrder: 'frame chrome (pro1bg/chain + buttons 2..7, Init @0x50ca4), then the 9-slot band @0x50b2c (permitted portraits / locked art), then digit+name paint @0x9e7a8 @0x50b1c',
    transparency: 'no staged pixels composited; black 0x0000 stays opaque (decodeChildToRgba rule)',
  });
}

/**
 * Composite a hub plan into a target buffer `{data,width,height}`.
 * Fail-closed BY NAME: throws on the first cell/button whose art record is
 * unstaged or unknown, BEFORE touching the target — a blank canvas stays
 * blank (0 painted pixels), never a partial paint.
 */
export function compositeRoP4CharHub(plan, target) {
  if (!plan || !Array.isArray(plan.cells)) fail('composite', 'plan from planRoP4CharHub required');
  for (const cell of plan.cells) {
    if (cell.composite !== true) {
      const reason = cell.art ?? `UNSTAGED: ${cell.record} (LoadGbm 0x85A+${cell.code} @0x5024c/@0x50250)`;
      fail('composite', `cell comp 0x${cell.comp.toString(16)} cannot paint: ${reason} (fail closed by name, target untouched)`);
    }
  }
  for (const button of plan.buttons) {
    if (button.staged !== true) {
      fail('composite', `button comp ${button.comp} (${button.label}) cannot paint: UNSTAGED art ${button.art} (fail closed by name, target untouched)`);
    }
  }
  if (!target || !(target.data instanceof Uint8ClampedArray) && !(target.data instanceof Uint8Array)) {
    fail('composite', 'target with a byte buffer required');
  }
  return Object.freeze({ painted: 0, placed: plan.cells.filter((c) => c.composite).length, note: 'per-record blit is the host draw path (staged containers expand via images.js decodeChildToRgba); this gate only proves the fail-closed discipline' });
}
