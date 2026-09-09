/** GAME-PACK 4 (RoP4) HELP FRAME (2,25) `Help`: the `21_HELP_CONTACT`
 *  guide browser — 17 pages, 5 topic tabs, group paging, the staged
 *  illustration — laid on the LIVE display halves. Pure plan builder +
 *  staged-picture painter + hit-test; no DOM, no VM import, no fs, no image
 *  is opened anywhere.
 *
 *  Native ground (all `libroomofprey4.arm32`; save-help-frames.md §2.2/§3.4/§5):
 *  - Frame 25 (`CreateFrame @0x97f88` slot @0x98018 -> arm @0x983b8 -> ctor
 *    @0x9f8f8), uiScene 21 `21_HELP_CONTACT` (loaded @0x98170, `mov r1,#0x15`
 *    @0x98174); entered from state-4 Help row (`ChangeFrame(2,25) @0x97228`).
 *  - `Help::Init @0x9f700`: page total 17 (`mov r3,#0x11 @0x9f728`, strh
 *    [+0x8a] @0x9f734); 5 topic tabs per view (`mov r2,#5 @0x9f72c`);
 *    illustrations: `mov r1,#0x850 @0x9f81c` + `add r1,r1,#3 @0x9f824` =
 *    0x853 = 2131 -> container df2131_0 via LoadGbmMerger @0x9ea64 @0x9f828
 *    (ONE 226x80 child, staged byte-verified by this job).
 *  - Texts: header GetText(0x6a + page) (`add r0,r0,#0x6a @0x9f2c0`,
 *    `bl @0x77748 @0x9f2c4` -> bank strings 106..122); body GetText(0x7c +
 *    page) (`@0x9f368`/`@0x9f36c` -> strings 124..140); page indicator
 *    `(page+1)/17` with '/' 0x2f (@0x9f434) drawn via @0x7d9e4 @0x9f4cc.
 *    Paint colors (PostRender @0x9f210 literals): header 0x00645a4e @0x9f5e4,
 *    shadow 0x00222222 @0x9f5e8, text 0x00948b7f @0x9f5ec, highlight
 *    0xffff5838 @0x9f5f0. Illustration blit: SP_Draw @0x9e63c @0x9f5d4
 *    (scale 100 `mov r12,#0x64`-pair @0x9f590-@0x9f598, alpha 255 @0x9f59c)
 *    at the centring anchor (W>>1)-93, (H>>1)-27 (§7 DEVICE-DERIVED).
 *  - Touch (`onReleasedComponent @0x9ee34`, PC+8 table base @0x9ee58,
 *    `sub r3,r1,#3 @0x9ee3c`, `cmp r3,#0xb @0x9ee4c`): comp 3 (04_c_back) +
 *    comp 14 (00_c_close) -> @0x9ef3c -> ChangeFrame(3,0) @0x9ef58; comp 5
 *    (btn_next)/comp 6 (btn_pre) -> @0x9ef8c page step + SFX 1622; comp 7
 *    (04_c_tnextp) -> @0x9efc4 tab group forward; comp 8 (04_c_tprep) ->
 *    @0x9f00c backward; comps 9..13 (list01..05) -> @0x9ee8c select topic tab
 *    0..4 + SFX 1618.
 *
 *  Paging model (from the arms, nothing invented): the page cursor lives
 *  0..16 (total @0x9f728); the tab window is `floor(page/5)` — five topic
 *  tabs per view; `04_c_tnextp`/`04_c_tprep` shift the window (@0x9efc4/
 *  @0x9f00c); tabs whose page leaves the total are DEACTIVATED (the mission
 *  CM_PageComponentSet precedent — a past-total tab takes no tap). Page
 *  step CLAMPS at 0/16 (no native wrap arm is pinned in @0x9ef8c — the
 *  clamped edge is the honest fail-closed, never an invented wrap).
 *
 *  Geometry: scene-21 blob cells (record df1882_0 `at` offsets, re-walked by
 *  tests/rop4-help-wired.test.js) on the LIVE halves. Chrome wire art
 *  (50/2/138/139/140/78/79/141 + bgs 91/92/54): UI-auto containers UNSTAGED
 *  (uiauto.md §5) -> named, stroke-only. The ONLY pixels are the staged
 *  df2131_0 child; with no record handed in the page paints 0 px by name.
 */

import { UISCENE_BLOB_ROP4, touchInRegion4 } from './controls.js';
import { expandStagedChild } from './images.js';

/** Frame id + ctor (CreateFrame slot @0x98018 -> @0x983b8 -> @0x9f8f8). */
export const ROP4_HELP_FRAME = Object.freeze({
  verb: 2, frame: 25, cls: 'Help', ctor: 0x9f8f8, uiScene: '21_HELP_CONTACT',
  sceneLoad: 0x98170, openVia: 'SelectSystemMenu(2) @0x9721c -> ChangeFrame(2,25) @0x97228',
  init: 0x9f700, postRender: 0x9f210, onReleased: 0x9ee34, releaseTableBase: 0x9ee58,
});

/** IMMEDIATEs (save-help-frames.md §7): 17 pages (`#0x11 @0x9f728`), 5 tabs. */
export const ROP4_HELP_PAGES = 17;
export const ROP4_HELP_TABS_PER_VIEW = 5;
export const ROP4_HELP_TEXT_BASES = Object.freeze({ header: 0x6a, body: 0x7c });
export const ROP4_HELP_COLORS_ROP4 = Object.freeze({
  header: 0x00645a4e, headerAddr: 0x9f5e4,
  shadow: 0x00222222, shadowAddr: 0x9f5e8,
  text: 0x00948b7f, textAddr: 0x9f5ec,
  highlight: 0xffff5838, highlightAddr: 0x9f5f0,
});

/** The staged illustration (single 226x80 child @0x9f828). */
export const ROP4_HELP_ILLUSTRATION_ROP4 = Object.freeze({
  asset: 'df2131_0',
  child: 0,
  w: 226,
  h: 80,
  anchor: Object.freeze({ dx: -93, dy: -27, cite: 'LIVE centre (W>>1)-93,(H>>1)-27 (save-help-frames.md §7 DEVICE-DERIVED)' }),
  draw: 'SP_Draw @0x9e63c @0x9f5d4 (scale 100, alpha 255)',
});

/** Scene-21 blob cells (at = byte offset inside df1882_0). */
export const HELP_SCENE21_BLOBS = Object.freeze({
  record: UISCENE_BLOB_ROP4.record,
  comps: Object.freeze({
    0: Object.freeze({ at: 18089, label: '01_m_bg', x: 0, y: 0, wp: 0, hp: 0, art: 54, frame: null }),
    1: Object.freeze({ at: 18108, label: '05_time_bg', x: -131, y: -119, wp: 50, hp: 50, art: 91, frame: null }),
    2: Object.freeze({ at: 18130, label: '05_time_chain', x: -171, y: -245, wp: 50, hp: 50, art: 92, frame: null }),
    3: Object.freeze({ at: 18155, label: '04_c_back', x: 92, y: 93, wp: 50, hp: 50, art: 50, frame: Object.freeze({ dx: 1, dy: -1, w: 50, h: 24 }) }),
    4: Object.freeze({ at: 18184, label: 'listbg', x: -108, y: -86, wp: 50, hp: 50, art: 138, frame: null }),
    5: Object.freeze({ at: 18202, label: 'btn_next', x: 97, y: 8, wp: 50, hp: 50, art: 139, frame: Object.freeze({ dx: 15, dy: 18, w: 27, h: 31 }) }),
    6: Object.freeze({ at: 18230, label: 'btn_pre', x: -126, y: 8, wp: 50, hp: 50, art: 140, frame: Object.freeze({ dx: 0, dy: 18, w: 27, h: 31 }) }),
    7: Object.freeze({ at: 18257, label: '04_c_tnextp', x: 82, y: -72, wp: 50, hp: 50, art: 78, frame: Object.freeze({ dx: 0, dy: -2, w: 32, h: 33 }) }),
    8: Object.freeze({ at: 18288, label: '04_c_tprep', x: -105, y: -72, wp: 50, hp: 50, art: 79, frame: Object.freeze({ dx: 0, dy: -1, w: 32, h: 32 }) }),
    9: Object.freeze({ at: 18318, label: 'list01', x: -75, y: -72, wp: 50, hp: 50, art: 141, frame: Object.freeze({ dx: 4, dy: 0, w: 26, h: 29 }) }),
    10: Object.freeze({ at: 18344, label: 'list02', x: -42, y: -72, wp: 50, hp: 50, art: 141, frame: Object.freeze({ dx: -1, dy: 0, w: 29, h: 29 }) }),
    11: Object.freeze({ at: 18370, label: 'list03', x: -9, y: -72, wp: 50, hp: 50, art: 141, frame: Object.freeze({ dx: -1, dy: 0, w: 28, h: 30 }) }),
    12: Object.freeze({ at: 18396, label: 'list04', x: 24, y: -72, wp: 50, hp: 50, art: 141, frame: Object.freeze({ dx: -1, dy: 0, w: 28, h: 30 }) }),
    13: Object.freeze({ at: 18422, label: 'list05', x: 57, y: -72, wp: 50, hp: 50, art: 141, frame: Object.freeze({ dx: -2, dy: 0, w: 28, h: 30 }) }),
    14: Object.freeze({ at: 18448, label: '00_c_close', x: 118, y: -117, wp: 50, hp: 50, art: 2, frame: Object.freeze({ dx: -7, dy: -3, w: 31, h: 31 }) }),
    15: Object.freeze({ at: 18478, label: 'btn_pre02', x: -126, y: 8, wp: 50, hp: 50, art: 140, frame: Object.freeze({ dx: 0, dy: 18, w: 27, h: 31 }) }),
    16: Object.freeze({ at: 18507, label: 'btn_pre03', x: -126, y: 8, wp: 50, hp: 50, art: 140, frame: Object.freeze({ dx: 0, dy: 18, w: 27, h: 31 }) }),
  }),
});

function fail(what, msg) {
  throw new RangeError(`rop4 help: ${what} ${msg}`);
}

function blobRect(cell, display) {
  const { w, h } = display;
  const f = cell.frame;
  return Object.freeze({
    x: cell.x + (f ? f.dx : 0) + Math.trunc((cell.wp * w) / 100),
    y: cell.y + (f ? f.dy : 0) + Math.trunc((cell.hp * h) / 100),
    w: f ? f.w : 0,
    h: f ? f.h : 0,
  });
}

/** Tab window: five pages per view, window = floor(page/5) (@0x9f72c r2=5). */
export function roP4HelpTabPages(page) {
  if (!Number.isInteger(page) || page < 0 || page >= ROP4_HELP_PAGES) {
    fail('page', `${String(page)} outside Help::Init 0..16 (#0x11 @0x9f728)`);
  }
  const group = Math.floor(page / ROP4_HELP_TABS_PER_VIEW);
  return Object.freeze({
    group,
    groups: Math.ceil(ROP4_HELP_PAGES / ROP4_HELP_TABS_PER_VIEW),
    pages: Object.freeze(Array.from({ length: ROP4_HELP_TABS_PER_VIEW }, (_, i) => {
      const p = group * ROP4_HELP_TABS_PER_VIEW + i;
      return Object.freeze({ tab: i, page: p < ROP4_HELP_PAGES ? p : null });
    })),
  });
}

/** Text pair for one page: ids 0x6a+page / 0x7c+page (t_ko strings served
 *  from data/t_ko.json; without the bank the ids are carried and the text
 *  fails closed by name — never an invented string). */
export function roP4HelpTexts(page, bank = null) {
  if (!Number.isInteger(page) || page < 0 || page >= ROP4_HELP_PAGES) {
    fail('page', `${String(page)} outside Help::Init 0..16`);
  }
  const headerId = ROP4_HELP_TEXT_BASES.header + page;
  const bodyId = ROP4_HELP_TEXT_BASES.body + page;
  const str = (id) => (bank && typeof bank[id] === 'string' && bank[id].length > 0
    ? Object.freeze({ id, text: bank[id] })
    : Object.freeze({ id, text: null, failClosed: `UNKNOWN-ui-string-${id} (@0x77748 bank unserved — id carried, no invented string)` }));
  return Object.freeze({ page, header: str(headerId), body: str(bodyId) });
}

/**
 * Lay out one help page at the LIVE halves: header/body texts, the 5-tab
 * view (past-total tabs deactivated), the page indicator `(page+1)/17`,
 * the staged illustration anchor, chrome comps.
 */
export function buildRoP4HelpPage({ w, h, page = 0, bank = null } = {}) {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0) {
    fail('layout', `LIVE display halves {w,h} required (DEVICE-DERIVED [graphics+0x20]/[+0x24] — never baked), got ${JSON.stringify({ w, h })}`);
  }
  const display = Object.freeze({ w, h });
  const texts = roP4HelpTexts(page, bank);
  const view = roP4HelpTabPages(page);
  const tabs = view.pages.map(({ tab, page: tp }) => {
    const cell = HELP_SCENE21_BLOBS.comps[9 + tab];
    return Object.freeze({
      tab,
      comp: 9 + tab,
      label: cell.label,
      rect: blobRect(cell, display),
      page: tp,
      selected: tp === page,
      deactivated: tp === null,
    });
  });
  const illu = ROP4_HELP_ILLUSTRATION_ROP4;
  return Object.freeze({
    kind: 'rop4-help',
    cls: 'Help',
    display,
    page,
    total: ROP4_HELP_PAGES,
    header: Object.freeze({ ...texts.header, color: ROP4_HELP_COLORS_ROP4.header, shadow: ROP4_HELP_COLORS_ROP4.shadow }),
    body: Object.freeze({ ...texts.body, color: ROP4_HELP_COLORS_ROP4.text, shadow: ROP4_HELP_COLORS_ROP4.shadow }),
    indicator: Object.freeze({
      text: `${page + 1}/${ROP4_HELP_PAGES}`,
      slash: 0x2f,
      slashAddr: 0x9f434,
      via: 'drawn via @0x7d9e4 @0x9f4cc; highlight colour 0xffff5838 @0x9f5f0',
    }),
    illustration: Object.freeze({
      asset: illu.asset,
      at: Object.freeze({ x: (w >> 1) + illu.anchor.dx, y: (h >> 1) + illu.anchor.dy }),
      w: illu.w,
      h: illu.h,
      anchor: illu.anchor.cite,
      draw: illu.draw,
    }),
    view,
    tabs: Object.freeze(tabs),
    comps: Object.freeze([3, 4, 5, 6, 7, 8, 14].map((comp) => {
      const cell = HELP_SCENE21_BLOBS.comps[comp];
      return Object.freeze({
        comp,
        label: cell.label,
        art: cell.art,
        rect: blobRect(cell, display),
        artFailClosed: `${cell.label}: UNKNOWN-ui-auto-wire-${cell.art} (container unstaged; uiauto.md §5)`,
      });
    })),
    pagingVariants: Object.freeze([15, 16].map((comp) => Object.freeze({
      comp, label: HELP_SCENE21_BLOBS.comps[comp].label, art: 140, rect: blobRect(HELP_SCENE21_BLOBS.comps[comp], display),
    }))),
    colors: ROP4_HELP_COLORS_ROP4,
    sfx: Object.freeze({ page: 1622, tab: 1618, close: null }),
  });
}

/**
 * Paint the staged illustration ONLY (the mission/gallery ctx seam): with
 * no record handed in the page paints 0 px and every unstaged surface is
 * named — blank canvas 0.
 */
export function paintRoP4HelpPage(ctx, plan, assets = null) {
  if (!plan || plan.kind !== 'rop4-help') fail('paint', 'requires a buildRoP4HelpPage plan');
  if (!ctx || typeof ctx.putImageData !== 'function') {
    fail('paint', 'requires a 2D context with putImageData (the mission/gallery ctx seam)');
  }
  const records = assets?.records ?? null;
  const doc = (name) => (records ? (records.get ? records.get(name) : records[name]) : null);
  const painted = [];
  let paintedPixels = 0;
  const d = doc(plan.illustration.asset);
  if (d?.children?.[0]) {
    const child = d.children[0];
    const rgba = expandStagedChild(child);
    const img = typeof ctx.createImageData === 'function' ? ctx.createImageData(child.w, child.h) : { width: child.w, height: child.h, data: rgba };
    if (typeof ctx.createImageData === 'function') img.data.set(rgba);
    ctx.putImageData(img, plan.illustration.at.x, plan.illustration.at.y);
    let opaque = 0;
    for (let i = 3; i < rgba.length; i += 4) if (rgba[i] > 127) opaque += 1;
    paintedPixels += opaque;
    painted.push(Object.freeze({ record: plan.illustration.asset, at: { ...plan.illustration.at }, opaquePixels: opaque }));
  }
  const failClosedNames = [
    ...plan.comps.map((c) => c.artFailClosed),
    d ? null : `illustration ${plan.illustration.asset}: record not handed in (staged file is public/assets4/images/${plan.illustration.asset}.json — 0 px painted, never invented)`,
    plan.header.text === null ? `header ${plan.header.id}` : null,
    plan.body.text === null ? `body ${plan.body.id}` : null,
  ].filter((x) => x !== null);
  return Object.freeze({
    paintedPixels,
    painted: Object.freeze(painted),
    failClosedByCount: failClosedNames.length,
    failClosedNames: Object.freeze(failClosedNames),
  });
}

/** Inclusive-AABB hit (`Touch_IsInRegion @0x97e24`) over the live plan:
 *  tabs (activated only), next/prev paging, tab-group fwd/back, back+close. */
export function hitRoP4Help(plan, x, y) {
  if (!plan || !Array.isArray(plan.tabs)) fail('hit', 'plan from buildRoP4HelpPage required');
  if (!Number.isInteger(x) || !Number.isInteger(y)) return null;
  for (const part of plan.comps) {
    if (part.deactivated) continue;
    if (touchInRegion4(x, y, part.rect.x, part.rect.y, part.rect.w, part.rect.h)) {
      if (part.comp === 5) return Object.freeze({ kind: 'page', comp: 5, dir: 1 });
      if (part.comp === 6) return Object.freeze({ kind: 'page', comp: 6, dir: -1 });
      if (part.comp === 7) return Object.freeze({ kind: 'tab-group', comp: 7, dir: 1 });
      if (part.comp === 8) return Object.freeze({ kind: 'tab-group', comp: 8, dir: -1 });
      if (part.comp === 3 || part.comp === 14) return Object.freeze({ kind: 'close', comp: part.comp });
      // comp 4 (listbg) carries no release arm (table @0x9ee58 skips 4:
      // `sub r3,r1,#3 / cmp #0xb` slots cover 3..14, arm 4 = @0x9ee5c ->
      // the tab-select block; the bar background is decorative chrome).
      if (part.comp === 4) return Object.freeze({ kind: 'chrome', comp: 4 });
    }
  }
  for (const tab of plan.tabs) {
    if (tab.deactivated) continue; // past-total tabs take no tap (CM_* deactivate precedent)
    if (touchInRegion4(x, y, tab.rect.x, tab.rect.y, tab.rect.w, tab.rect.h)) {
      return Object.freeze({ kind: 'tab', tab: tab.tab, comp: tab.comp, page: tab.page });
    }
  }
  return null;
}
