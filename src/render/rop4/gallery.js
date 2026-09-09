/** RoP4 (game pack 4) COLLEC GALLERY paint — the ColEnd frame (8_COLLEC_END) page.
 *
 *  Pure plan builder + the ONE staged pixel painter (the achievement bar);
 *  no DOM, no VM import, no fs, no image is opened anywhere. The native
 *  counterpart is `ColEnd` frame 8 (ctor @0xd511c, uiScene 8_COLLEC_END):
 *
 *  - 12 cells/page, comps 0x11..0x1c (`04_c_end01..12`, wire art 52): page
 *    pitch `mov #0xc @0xd2ee8`, `(page-1)*12 mul @0xd2ef4`, hide loop bound
 *    `cmp #0x1d @0xd315c`. Cells list ONLY the filtered-and-unlocked ids
 *    (`[this,#0x80]`, built by `CE_GetAttainmentCnt @0xd31bc` — membership
 *    iff `GetSwitchEnd @0x90458` value != 0, `tst r0,#0xff @0xd3244`); a
 *    page position past the list is a HIDDEN sprite (`cmn #1 @0xd2e64` in
 *    `CE_MovePage @0xd2dc8`) — no placeholder, no title text (the native
 *    paints no titles on cells; the invented `endings[0..11].title` labels
 *    are deleted from titleflow).
 *  - Per-cell art state follows the READER exactly as `CE_PageComponentSet
 *    @0xd2eb0`: value 1 -> comp state 1 (@0xd2f9c), 2 -> state 0 (@0xd2f28
 *    -> @0xd3038), 0/3 -> state 4 (@0xd2f40, r2=#4 @0xd2f34) — the map lives
 *    in collection.js `roP4EndCellDisplay` (single source).
 *  - Tab buttons comps 9..12 -> `CE_TabInit @0xd4228` (`sub r1,#9 @0xd4228`,
 *    `cmp #3 @0xd4234`, PC+8 table @0xd4240): 9 -> tab 3 all 40 (body
 *    @0xd4314, title string 198 @0xd4320), 10 -> tab 0 cat==0 deaths 32
 *    (@0xd42fc, string 199 @0xd4308), 11 -> tab 1 cat==1 clears 4 (@0xd42e4,
 *    string 200 @0xd42f0), 12 -> tab 2 cat{2,3} special 4 (@0xd4250, string
 *    201 @0xd4258). The 198..201 values are `SDKUtils::getString @0x77748`
 *    STRING ids for the tab titles, NOT SFX ids. Every tab RELEASE plays SFX
 *    1622 (0x656): `ColEnd::onReleasedComponent @0xd432c` (`mov r1,#0x650
 *    @0xd44ec; add #6 @0xd44f0; bl SoundMgr::PlaySound @0xd4504`).
 *    The 0xd3398/0xd3458/0xd32e0/0xd3448 arms are the CE_GetAttainmentCnt
 *    FILTER bodies inside @0xd31bc — never tab handlers.
 *  - Sibling nav comps 4 -> ProfileBase (5,4) @0xd4588, 5 -> Keyword (5,7)
 *    @0xd4598, 7 -> Mission (5,9) @0xd45a8 (comp 6 = self no-op); page
 *    prev/next comps 0xe/0xd (`04_c_box_pre`/`04_c_box_nex`); cell tap ->
 *    CollectDetail (2,6) @0xd4904 (state, painted by that frame's own
 *    module); back comp 0x1d -> verb 4 TopState(4,0) @0xd4544/@0xd4548.
 *  - Count text `CE_DrawAchievement @0xd3600`: "n/m" (`/` #0x2f @0xd3a18)
 *    at the LIVE W/2-0x50, H/2-0x2d (halves @0xd3a6c/@0xd3a74 — DEVICE-
 *    DERIVED, read live per paint, NEVER baked); n/m = [this,#0x88]
 *    unlocked-in-tab / [this,#0x9a] tab total.
 *  - The achievement bar is planned with the gauges job's existing
 *    `planAchievementBarForFrame('colend', ...)` from the SAME live pair.
 *
 *  Component GEOMETRY is the scene-8 blob cell table (record df1882_0,
 *  UISCENE_BLOB_ROP4, `at` = byte offset inside the record) resolved at the
 *  LIVE display size the caller passes: X = baseX + dx + trunc(wp*W/100),
 *  Y = baseY + dy + trunc(hp*H/100), W/H = the frame cell (`UI_GetComponent
 *  Collision* @0xd06c8..` per controls.js LAYOUT_STRUCT_ROP4). Never a baked
 *  pair — the same rects answer differently at every display size.
 *
 *  FAIL CLOSED BY NAME: every gallery surface draws wire art from the
 *  unreversed UI-auto namespace (`tag_GbmData_for_UI`, uiart.md §5 —
 *  UNRESOLVABLE, staged none): cell sprites (art 52, all states), tab
 *  buttons (37/41/42/43), nav (30..33), back (2), chrome (34/35/48/49).
 *  This module names each one and paints NOTHING for it — no restaging
 *  (another job owns staging), no invented pixels, no title fallback. The
 *  only staged pixels on the frame are the achievement bar strips
 *  (df2186_0 / df2187_0 via achievement.js).
 */

import {
  ROP4_GALLERY_CELLS_PER_PAGE,
  ROP4_ENDING_BANK_BYTES,
  getRoP4EndSwitch,
  roP4EndCellDisplay,
} from './collection.js';
import { planAchievementBarForFrame, renderAchievementBar } from './achievement.js';
import { touchInRegion4 } from './controls.js';

/** ColEnd is frame id 8 (CreateFrame table), reached sibling-replace (5,8). */
export const ROP4_GALLERY_FRAME = Object.freeze({
  verb: 5, frame: 8, cls: 'ColEnd', uiScene: '8_COLLEC_END',
  ctor: '0xd511c', openVia: 'collection sibling (5,8): CharMenu comp6 @0x508d8',
});

/**
 * CE_TabInit @0xd4228 contract (IMMEDIATE): press-button 9..12 -> tab mode
 * 3/0/1/2 with title strings 198..201 (getString ids, @0xd4320/@0xd4308/
 * @0xd42f0/@0xd4258) and tab-release SFX 1622 (0x656) on every change
 * (`ColEnd::onReleasedComponent @0xd44ec`); `filter` cites the
 * CE_GetAttainmentCnt @0xd31bc arm bodies (PC+8 table @0xd31fc), NOT tab
 * handlers.
 */
export const ROP4_CE_TAB_BUTTONS = Object.freeze([
  Object.freeze({ button: 9, tab: 3, id: 'tep_all', stringId: 198, sfx: 0x656, body: 0xd4314, sfxAddr: 0xd4320, filter: 'all 40 (@0xd320c)', comp: 9, label: '04_c_tep_all' }),
  Object.freeze({ button: 10, tab: 0, id: 'e01', stringId: 199, sfx: 0x656, body: 0xd42fc, sfxAddr: 0xd4308, filter: 'cat==0 deaths, 32 (@0xd3398)', comp: 10, label: '04_c_tep_e01' }),
  Object.freeze({ button: 11, tab: 1, id: 'e02', stringId: 200, sfx: 0x656, body: 0xd42e4, sfxAddr: 0xd42f0, filter: 'cat==1 clears, 4 (@0xd3458)', comp: 11, label: '04_c_tep_e02' }),
  Object.freeze({ button: 12, tab: 2, id: 'e03', stringId: 201, sfx: 0x656, body: 0xd4250, sfxAddr: 0xd4258, filter: 'cat{2,3} special, 4 (@0xd3308/@0xd32e0)', comp: 12, label: '04_c_tep_e03' }),
]);

/** Sibling frames named by the nav comps; comp 6 is a self no-op. */
export const ROP4_GALLERY_NAV = Object.freeze({
  4: Object.freeze({ to: [5, 4], screen: 'ProfileBase', addr: 0xd4588 }),
  5: Object.freeze({ to: [5, 7], screen: 'Keyword', addr: 0xd4598 }),
  6: Object.freeze({ noop: true, addr: null }),
  7: Object.freeze({ to: [5, 9], screen: 'Mission', addr: 0xd45a8 }),
});

/** Cell tap destination (STATE — its paint is a different frame). */
export const ROP4_GALLERY_DETAIL = Object.freeze({
  changeFrame: [2, 6], screen: 'CollectDetail', addr: 0xd4904,
  markSeen: 'SetSwitchEnd(id,2) @0xd4c8c iff GetSwitchEnd==1 (tap gate @0xd48f4)',
});

/** Back comp 0x1d: verb 4 TopState(4,0) @0xd4544/@0xd4548. */
export const ROP4_GALLERY_BACK = Object.freeze({
  comp: 0x1d, verb: 4, sub: 0, via: 'ChangeFrame(4,0) TopState @0xd4548 (mov r0,#4 @0xd4544)',
});

/** Page comps: 0xd next, 0xe prev (blob labels box_nex / box_pre). */
export const ROP4_GALLERY_PAGE_COMPS = Object.freeze({ next: 0xd, prev: 0xe });

/** Count-text string offsets from the LIVE halves (IMMEDIATE: 0x50/0x2d). */
export const ROP4_GALLERY_COUNT_OFFSET = Object.freeze({ x: 0x50, y: 0x2d });

/**
 * Scene-8 (8_COLLEC_END) blob cell table — record df1882_0 (manifest index
 * 980, sha256 pinned in controls.js UISCENE_BLOB_ROP4); `at` is the byte
 * offset of the component record inside the blob payload, x/y the s16 base
 * halves, wp/hp the u8 percent scales, art the wire art id (u8 +0x1a),
 * frame the single 8-byte state cell (dx, dy, w, h). CONSTANT-RAM values;
 * the runtime rect is DERIVED from them at the LIVE display size (never a
 * baked pair). Re-walked and re-pinned by tests/rop4-gallery-wired.test.js.
 */
export const GALLERY_SCENE8_BLOBS = Object.freeze({
  record: 'df1882_0',
  recordIndex: 980,
  cells: Object.freeze({
    2: Object.freeze({ at: 6605, label: '04_c_endbg', x: -128, y: -120, wp: 50, hp: 50, art: 35, frame: null }),
    3: Object.freeze({ at: 6627, label: '04_c_chain', x: -155, y: -191, wp: 50, hp: 50, art: 34, frame: null }),
    4: Object.freeze({ at: 6649, label: '04_c_m_pro', x: -160, y: -65, wp: 50, hp: 50, art: 30, frame: Object.freeze({ dx: 4, dy: 2, w: 43, h: 25 }) }),
    5: Object.freeze({ at: 6679, label: '04_c_m_key', x: -160, y: -37, wp: 50, hp: 50, art: 31, frame: Object.freeze({ dx: 4, dy: 7, w: 43, h: 24 }) }),
    6: Object.freeze({ at: 6709, label: '04_c_m_end', x: -160, y: 2, wp: 50, hp: 50, art: 32, frame: Object.freeze({ dx: 4, dy: 4, w: 42, h: 24 }) }),
    7: Object.freeze({ at: 6739, label: '04_c_m_miss', x: -160, y: 38, wp: 50, hp: 50, art: 33, frame: Object.freeze({ dx: 5, dy: 3, w: 42, h: 24 }) }),
    9: Object.freeze({ at: 6790, label: '04_c_tep_all', x: -82, y: -72, wp: 50, hp: 50, art: 37, frame: Object.freeze({ dx: -9, dy: -4, w: 55, h: 27 }) }),
    10: Object.freeze({ at: 6822, label: '04_c_tep_e01', x: -22, y: -72, wp: 50, hp: 50, art: 41, frame: Object.freeze({ dx: -12, dy: -4, w: 57, h: 27 }) }),
    11: Object.freeze({ at: 6854, label: '04_c_tep_e02', x: 37, y: -72, wp: 50, hp: 50, art: 42, frame: Object.freeze({ dx: -12, dy: -4, w: 56, h: 27 }) }),
    12: Object.freeze({ at: 6886, label: '04_c_tep_e03', x: 84, y: -72, wp: 50, hp: 50, art: 43, frame: Object.freeze({ dx: 0, dy: -3, w: 58, h: 26 }) }),
    13: Object.freeze({ at: 6918, label: '04_c_box_nex', x: 139, y: 14, wp: 50, hp: 50, art: 46, frame: Object.freeze({ dx: -4, dy: -21, w: 25, h: 73 }) }),
    14: Object.freeze({ at: 6950, label: '04_c_box_pre', x: -107, y: 16, wp: 50, hp: 50, art: 47, frame: Object.freeze({ dx: -3, dy: -20, w: 24, h: 65 }) }),
    15: Object.freeze({ at: 6982, label: '04_c_scrollbar', x: -84, y: 78, wp: 50, hp: 50, art: 48, frame: null }),
    16: Object.freeze({ at: 7008, label: '04_c_boxmore', x: 121, y: 84, wp: 50, hp: 50, art: 49, frame: Object.freeze({ dx: -58, dy: 0, w: 83, h: 28 }) }),
    29: Object.freeze({ at: 7400, label: '00_c_close', x: 138, y: -117, wp: 50, hp: 50, art: 2, frame: Object.freeze({ dx: -7, dy: -2, w: 31, h: 31 }) }),
  }),
  /** 04_c_end01..12 == comps 0x11..0x1c (cell k -> comp 0x11+k). */
  cellComps: Object.freeze(Array.from({ length: 12 }, (_, k) => Object.freeze({
    comp: 0x11 + k,
    at: 7040 + k * 30,
    label: `04_c_end${String(k + 1).padStart(2, '0')}`,
    x: [-85, -48, -11, 26, 64, 102, -85, -48, -11, 26, 64, 102][k],
    y: [-22, -22, -22, -22, -22, -22, 34, 34, 34, 34, 34, 34][k],
    wp: 50,
    hp: 50,
    art: 52,
    frame: Object.freeze({
      dx: [0, -1, -1, -1, -1, 0, 0, -1, 0, -1, 0, 0][k],
      dy: [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0][k],
      w: [32, 34, 34, 35, 34, 32, 32, 34, 32, 35, 33, 32][k],
      h: [45, 44, 45, 45, 45, 45, 44, 44, 44, 44, 44, 44][k],
    }),
  }))),
});

/** Art fail-closed registry (uiart.md §5: UI-auto namespace UNRESOLVABLE). */
const GALLERY_ART_REASON
  = 'wire art UNRESOLVABLE in the UI-auto namespace tag_GbmData_for_UI (uiart.md §5) — records unstaged; no invented pixels, no restaging (staging is another job\'s)';

/** `liveSize` guard: the halves are DEVICE-DERIVED, read fresh per paint. */
function requireDisplay(display) {
  if (!display || !Number.isInteger(display.w) || !Number.isInteger(display.h) || display.w <= 0 || display.h <= 0) {
    throw new Error('rop4 gallery: live display {w,h} required — DEVICE-DERIVED halves (@0xd3a6c/@0xd3a74 pattern), never baked');
  }
  return display;
}

/** Runtime rect from a blob cell at the LIVE display size (LAYOUT_STRUCT_ROP4). */
function blobRect(cell, display, stateIndex = 0) {
  const f = cell.frame ?? { dx: 0, dy: 0, w: 0, h: 0 };
  return Object.freeze({
    x: cell.x + f.dx + Math.trunc(cell.wp * display.w / 100),
    y: cell.y + f.dy + Math.trunc(cell.hp * display.h / 100),
    w: f.w,
    h: f.h,
    blobAt: cell.at,
    art: cell.art,
    state: stateIndex,
  });
}

function fail(msg) {
  throw new Error(`rop4 gallery: ${msg}`);
}

/**
 * The 12-cell page of the current tab, at the live display size.
 * `model` = `buildRoP4CollectionModel` result (tab membership + counts),
 * `endingBank` = the LIVE 11-byte gd+0x100 record (the READER decides cell
 * membership and art per paint), `tab` = native tab index 0..3 (CE_TabInit
 * modes), `page` = 0-based host page into the filtered-unlocked list.
 */
export function buildRoP4GalleryPage({ model, endingBank, tab = 3, page = 0, display } = {}) {
  requireDisplay(display);
  if (!model || model.kind !== 'rop4-collection') {
    fail('model must be a buildRoP4CollectionModel result (tab membership source)');
  }
  if (!Number.isInteger(tab) || tab < 0 || tab > 3) fail(`tab ${String(tab)} outside CE_TabInit modes 0..3`);
  if (!Array.isArray(endingBank) || endingBank.length !== ROP4_ENDING_BANK_BYTES) {
    fail(`need the live ${ROP4_ENDING_BANK_BYTES}-byte gd+0x100 bank (@0x8e2c4), got ${Array.isArray(endingBank) ? endingBank.length : typeof endingBank}`);
  }
  const tabModel = model.tabs[tab];
  const members = tabModel.members;
  const list = [];
  for (const id of members) {
    if (getRoP4EndSwitch(endingBank, id) !== 0) list.push(id); // @0xd3244 membership iff != 0
  }
  const unlocked = list.length;
  const total = members.length; // [this,#0x88] / [this,#0x9a] of CE_GetAttainmentCnt
  const pageCount = Math.max(1, Math.ceil(list.length / ROP4_GALLERY_CELLS_PER_PAGE));
  if (!Number.isInteger(page) || page < 0 || page >= pageCount) {
    fail(`page ${String(page)} outside 0..${pageCount - 1} for ${list.length} filtered ids (no wrap, no clamp)`);
  }

  const cells = [];
  for (let k = 0; k < ROP4_GALLERY_CELLS_PER_PAGE; k += 1) {
    const spec = GALLERY_SCENE8_BLOBS.cellComps[k];
    const rect = blobRect({ frame: spec.frame, x: spec.x, y: spec.y, wp: spec.wp, hp: spec.hp, art: spec.art, at: spec.at }, display);
    const listIndex = page * ROP4_GALLERY_CELLS_PER_PAGE + k;
    const id = listIndex < list.length ? list[listIndex] : null;
    cells.push(Object.freeze({
      cell: k,
      comp: spec.comp,
      label: spec.label,
      blobAt: spec.at,
      rect,
      id,
      display: id === null ? null : roP4EndCellDisplay(endingBank, id),
      hidden: id === null, // locked/absent cell = HIDDEN sprite (@0xd2e64, @0xd315c) — no placeholder
      title: null, // the native paints NO title text on a cell
      artFailClosed: id === null ? `comp 0x${spec.comp.toString(16)} ${spec.label} hidden — nothing to draw` : `${spec.label}: ${GALLERY_ART_REASON}`,
    }));
  }

  const tabs = ROP4_CE_TAB_BUTTONS.map((t) => Object.freeze({
    ...t,
    rect: blobRect(GALLERY_SCENE8_BLOBS.cells[t.button], display),
    active: t.tab === tab,
    artFailClosed: `${t.label}: ${GALLERY_ART_REASON}`,
  }));

  const nav = Object.keys(ROP4_GALLERY_NAV).map((comp) => Object.freeze({
    comp: Number(comp),
    ...ROP4_GALLERY_NAV[Number(comp)],
    label: GALLERY_SCENE8_BLOBS.cells[Number(comp)].label,
    rect: blobRect(GALLERY_SCENE8_BLOBS.cells[Number(comp)], display),
    artFailClosed: `${GALLERY_SCENE8_BLOBS.cells[Number(comp)].label}: ${GALLERY_ART_REASON}`,
  }));

  const pageComps = Object.freeze({
    next: Object.freeze({
      comp: ROP4_GALLERY_PAGE_COMPS.next, label: '04_c_box_nex',
      rect: blobRect(GALLERY_SCENE8_BLOBS.cells[13], display),
      artFailClosed: `04_c_box_nex: ${GALLERY_ART_REASON}`,
    }),
    prev: Object.freeze({
      comp: ROP4_GALLERY_PAGE_COMPS.prev, label: '04_c_box_pre',
      rect: blobRect(GALLERY_SCENE8_BLOBS.cells[14], display),
      artFailClosed: `04_c_box_pre: ${GALLERY_ART_REASON}`,
    }),
  });

  const back = Object.freeze({
    ...ROP4_GALLERY_BACK,
    label: '00_c_close',
    rect: blobRect(GALLERY_SCENE8_BLOBS.cells[29], display),
    artFailClosed: `00_c_close: ${GALLERY_ART_REASON}`,
  });

  const countX = Math.trunc(display.w / 2) - ROP4_GALLERY_COUNT_OFFSET.x;
  const countY = Math.trunc(display.h / 2) - ROP4_GALLERY_COUNT_OFFSET.y;

  // Same live pair drives the bar and the "n/m" string (CE_DrawAchievement
  // @0xd3600 reads [this,#0x88]/[this,#0x9a] = unlocked-in-tab / tab total).
  const achievement = planAchievementBarForFrame('colend', { unlocked, total });

  return Object.freeze({
    frame: 'colend',
    ...ROP4_GALLERY_FRAME,
    display: Object.freeze({ w: display.w, h: display.h }),
    tab,
    tabId: tabModel.id,
    page,
    pageCount,
    cellsPerPage: ROP4_GALLERY_CELLS_PER_PAGE,
    list: Object.freeze([...list]),
    cells: Object.freeze(cells),
    tabs: Object.freeze(tabs),
    nav: Object.freeze(nav),
    pageComps,
    back,
    detail: ROP4_GALLERY_DETAIL,
    countText: Object.freeze({
      text: `${unlocked}/${total}`,
      x: countX,
      y: countY,
      anchor: 'live W/2-0x50, H/2-0x2d (CE_DrawAchievement @0xd3a6c/@0xd3a74, "/" #0x2f @0xd3a18) — DEVICE-DERIVED halves, read live',
      paintedBy: 'host text pass (staged MXFont faces); plan carries string + live position only',
    }),
    achievement,
    chromeFailClosed: Object.freeze([2, 3, 15].map((comp) => Object.freeze({
      comp,
      label: GALLERY_SCENE8_BLOBS.cells[comp].label,
      rect: blobRect(GALLERY_SCENE8_BLOBS.cells[comp], display),
      reason: GALLERY_ART_REASON,
    }))),
  });
}

/**
 * Paint the page's STAGED pixels into an RGBA target {width,height,data}:
 * the achievement bar columns only. Everything else fails closed by name
 * (see `artFailClosed` / `chromeFailClosed`) — zero invented pixels; an
 * empty bank (budget 0) or asset-less call at budget 0 paints nothing and
 * the canvas stays exactly 0-scored.
 */
export function paintRoP4GalleryPage(plan, { target, fillRgba = null, tailRgba = null, headRgba = null } = {}) {
  if (!plan || plan.cls !== 'ColEnd' || !Array.isArray(plan.cells)) fail('paint requires a buildRoP4GalleryPage plan');
  if (!target || !target.data || !target.width || !target.height) fail('target {data,width,height} required');
  const receipt = renderAchievementBar({
    scalar: plan.achievement.scalar,
    total: plan.achievement.total,
    anchorX: plan.achievement.x,
    anchorY: plan.achievement.y,
    target,
    fillRgba,
    tailRgba,
    headRgba,
    head: true, // segment 0 is the df2185_0 head cap (CE_DrawAchievement @0xd3738)
  });
  return Object.freeze({
    bar: receipt,
    paintedPixels: receipt.paintedPixels,
    failClosedByCount: plan.cells.filter((c) => !c.hidden).length
      + plan.tabs.length + plan.nav.length + 2 + 1 + plan.chromeFailClosed.length,
  });
}

/** Inclusive-AABB comp hit over the live page plan (`Touch_IsInRegion @0x97e24`). */
export function hitRoP4Gallery(plan, x, y) {
  for (const t of plan.tabs) {
    if (touchInRegion4(x, y, t.rect.x, t.rect.y, t.rect.w, t.rect.h)) return Object.freeze({ kind: 'tab', button: t.button, comp: t.comp });
  }
  for (const n of plan.nav) {
    if (touchInRegion4(x, y, n.rect.x, n.rect.y, n.rect.w, n.rect.h)) return Object.freeze({ kind: 'nav', comp: n.comp });
  }
  if (touchInRegion4(x, y, plan.back.rect.x, plan.back.rect.y, plan.back.rect.w, plan.back.rect.h)) {
    return Object.freeze({ kind: 'back', comp: plan.back.comp });
  }
  for (const side of [plan.pageComps.next, plan.pageComps.prev]) {
    if (touchInRegion4(x, y, side.rect.x, side.rect.y, side.rect.w, side.rect.h)) {
      return Object.freeze({ kind: 'page', comp: side.comp });
    }
  }
  for (const c of plan.cells) {
    if (c.hidden) continue;
    if (touchInRegion4(x, y, c.rect.x, c.rect.y, c.rect.w, c.rect.h)) {
      return Object.freeze({ kind: 'cell', cell: c.cell, comp: c.comp, id: c.id });
    }
  }
  return null;
}
