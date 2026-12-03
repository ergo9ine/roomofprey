/** RoP4 (game pack 4) ENDINGS detail paint — CollectDetail (2,6) for a ColEnd
 *  caller (caller frame 8).
 *
 *  Pure plan builder + the staged-pixel painter (the zoom picture only); no
 *  DOM, no VM import, no fs, no image is opened anywhere. The native
 *  counterpart is the `CollectDetail` frame (ctor @0x54e88, alloc 0xe8,
 *  uiScene `6_COLLEC_DTAIL`, spec `.analysis/rop4/spec-content/
 *  collectdetail.md`, fixture `tests/fixtures/rop4-collectdetail-faithful/
 *  collectdetail.json`):
 *
 *  - Init @0x54954 arm 3 (caller frame 8) takes the ending id from
 *    `[ColEnd+0x86]` via `ColEnd::CE_GetAttainment @0xd2bb4` (@0x54b04) into
 *    `[this+0xe2]` (@0x54b10), then tails to `PD_SetInfo @0x53558`.
 *  - PD_SetInfo @0x53558 (ColEnd arm @0x538dc):
 *      state    GetSwitchEnd(id) @0x90458 (@0x53928); flag [this+0xdd] = 1
 *               (@0x53938) iff the switch != 0, else 0 (@0x5393c); if the
 *               switch == 1, SetSwitchEnd(id,2) @0x92f7c fires @0x5397c (the
 *               seen-write — on open AND on prev/next nav, iff 1).
 *      title    sprintf(buf, "%02d.", id+1) (@0x539c0..@0x539d8, format at
 *               0xe4a98) strcat the CSV title (m_pCSVData[0xa8]->table[0x30]
 *               stride 24, offset 4) @0x53a08 — runs for BOTH states.
 *      locked   column 1 (the served `category` byte) indexes table 2
 *               [m_pCSVData+0x1c] (stride 24, string at +0xc) @0x53a30..@0x53a3c
 *               into [this+0xcc] — UNCONDITIONALLY (the str @0x53a3c runs
 *               before the @0x53a40 fork), so the copy shows as the header
 *               line in BOTH states. Table 2 is the CSV group-3 table
 *               (df1585_0, served as `chars`; keyword-frame.md §2.2 pins
 *               [CSVData+#0x1c] = group 3, and the +0xc string is the served
 *               `job` — the same +0xc the keyword strip reads at
 *               @0xa507c-@0xa50d4). Served categories are {0,1,2,4,6}, all
 *               valid chars ids 0..8. Locked jumps to @0x53ddc (@0x53a40),
 *               SKIPPING the unlocked store and the art block.
 *      unlocked description at offset 12 -> [this+0xd0] (@0x53a58).
 *      art      tailU16 at offset 20 (`ldrh [r3,#0x14] @0x53a68` — the served
 *               `scene` s16; -1 = none, else 23/58/88/203/287/288/211 for
 *               endings 6/18/25/36/37/38/39); iff != -1 (`cmn @0x53a70`,
 *               hidden arm @0x53fb0), stored in [this+0xe0] (@0x53a78) and
 *               comp 13 enabled (@0x53a80..@0x53a88). Locked endings NEVER
 *               enable comp 13 (the @0x53a40 jump skips the block).
 *  - PreRender @0x53390 clears OPAQUE BLACK (0xff000000 @0x533a4, live W/H).
 *  - PostRender @0x5438c on the LIVE halves: title W/2+24,H/2-62
 *    (@0x543ec/@0x543f0, 0x00222222/0x00cbc4ba @0x547f0/@0x547f4); header
 *    [0xcc] W/2-76,H/2-27 (@0x5446c/@0x54470, 0x00260b00/0x00645a4e —
 *    null-checked @0x54454, skipped for the mission caller @0x5442c, but
 *    NOT lock-gated); unlocked body [0xd0] W/2-76,H/2-5 wrap 220
 *    (@0x544e0/@0x544e8/@0x544ec, 0x00222222/0x00948b7f @0x547f0/@0x547fc,
 *    DrawWrappedText @0x544f4); zoom (when [this+0x94]==1): dim alpha 0xbe
 *    @0x54508, picture at W/2+25,H/2 (@0x54548/@0x5454c -> @0x9e7a8), comp
 *    14 on top (@0x54564). NOTE the H/2-5 "locked body" block (@0x54580)
 *    reads [this+0xd8], which NOTHING in 0x53390..0x54f00 ever writes (the
 *    ctor zeroes it) — a null draw the port cannot reproduce; the port
 *    shows the locked copy in the header slot and NO body when locked.
 *  - Picture record: PD_LoadPicture @0x540bc loads `LoadGbm(531+idx)`
 *    (`add #0x210 @0x540cc / add #3 @0x540d0`, bl @0x540d4) and raises the
 *    zoom flag [this+0x94] (@0x540dc). For the ColEnd caller, comp 13 hands
 *    the tailU16 ([this+0xe0] @0x54304) to the fullscreen frame (2,2)
 *    (@0x54308..@0x5431c ChangeFrame(2,2)) — that frame is UNDECODED, so the
 *    port models the (2,6)-local zoom state (dim + centered picture + the
 *    @0x54140 comp-14-only gate) with the record `df(531+tailU16)_0`, the
 *    same 531 base the keyword audit pins for PD_LoadPicture.
 *  - Touch `onReleasedComponent @0x54120` (table base @0x5416c, comps 4..15,
 *    NO native SFX): answered by src/ui/rop4/collectdetail.js over
 *    `hitRoP4CollectDetail` (the shared detailframe.js table).
 *
 *  Component GEOMETRY is the shared scene-6 blob cell table
 *  (detailframe.js `DETAILFRAME_SCENE6_BLOBS`, record df1882_0 5040..5611)
 *  resolved at the LIVE display size the caller passes: X = baseX + dx +
 *  trunc(wp*W/100), Y = baseY + dy + trunc(hp*H/100). Never a baked pair.
 *
 *  FAIL CLOSED BY NAME: scene-6 wire art (35/34/30..33/75..80/50/2/77) is
 *  UNRESOLVABLE in the UI-auto namespace (`tag_GbmData_for_UI`, uiart.md
 *  §5 — staged none): named per comp, ZERO pixels painted. The picture
 *  records `df(531+tailU16)_0` resolve through caller-supplied staged bytes
 *  (the stager serves 5 of the 7; the missing ones paint the decoded dim
 *  only — never a guessed pixel). Title/header/body strings are plan data
 *  for the host text pass (staged MXFont faces); the port paints no text
 *  pixels itself.
 */

import { getRoP4EndSwitch, ROP4_ENDING_MAX_ID } from './collection.js';
import {
  DETAILFRAME_SCENE6_BLOBS,
  DETAILFRAME_PRERENDER,
  buildDetailFrameComps,
  detailChromeFailClosed,
  detailTextAnchors,
  detailZoomGeometry,
  detailFailClosedCount,
  paintDetailZoom,
  requireDetailDisplay,
  hitRoP4DetailFrame,
} from './detailframe.js';
import { expandStagedChild } from '../../render/images.js';

/** CollectDetail is frame id 6 (CreateFrame sub-index 6 slot @0x97fcc ->
 *  @0x98648, alloc 0xe8 @0x98650, ctor @0x54e88 @0x9865c); scene 6
 *  `6_COLLEC_DTAIL` via UI_CreateUIScene(frame, 6, 0) @0x9828c/@0x98294;
 *  the endings caller is ColEnd frame 8 (Init arm 3 @0x54a30 -> @0x54af0). */
export const ROP4_COLLECTDETAIL_FRAME = Object.freeze({
  verb: 2, frame: 6, primary: [2, 6], cls: 'CollectDetail', uiScene: '6_COLLEC_DTAIL',
  ctor: '0x54e88', alloc: 0xe8, caller: 8, callerScreen: 'ColEnd',
  openVia: 'ColEnd (5,8) cell tap: gate @0xd48f4 (==1), seen write @0xd4c8c, ChangeFrame(2,6) @0xd4904',
});

/** The PostRender @0x5438c color pool (CONSTANT-RAM @0x547f0..@0x547fc +
 *  the 0x260b00 IMMEDIATE @0x54430/@0x54434). */
export const ROP4_COLLECTDETAIL_COLORS = Object.freeze({
  title: Object.freeze({ font: 0x00222222, outline: 0x00cbc4ba, fontAddr: 0x547f0, outlineAddr: 0x547f4 }),
  header: Object.freeze({ font: 0x00260b00, outline: 0x00645a4e, fontAddr: 0x54430, outlineAddr: 0x547f8 }),
  body: Object.freeze({ font: 0x00222222, outline: 0x00948b7f, fontAddr: 0x547f0, outlineAddr: 0x547fc }),
  zoomDimAlpha: 0xbe,
  zoomDimAddr: 0x54508,
  opaqueBlack: 0xff000000,
  blackAddr: 0x533a4,
});

/** Picture record base: PD_LoadPicture `add #0x210 / add #3 @0x540cc-@0x540d0`
 *  -> LoadGbm(531+idx) @0x540d4. For endings idx = the row tailU16. */
export const ROP4_COLLECTDETAIL_IMAGE_BASE = 531;
/** No-art sentinel: tailU16 == -1 (`cmn @0x53a70` -> comp 13 hidden @0x53fb0). */
export const ROP4_COLLECTDETAIL_IMAGE_ABSENT = -1;

/** The seven art endings (ending id -> tailU16, PD_SetInfo @0x53a68). */
export const ROP4_COLLECTDETAIL_ART_ENDINGS = Object.freeze({
  6: 23, 18: 58, 25: 88, 36: 203, 37: 287, 38: 288, 39: 211,
});

/** The @0x54120 touch table (base @0x5416c): nav comps 4..7. */
export const ROP4_COLLECTDETAIL_NAV = Object.freeze({
  4: Object.freeze({ to: [5, 4], screen: 'ProfileBase', addr: 0x541d8 }),
  5: Object.freeze({ to: [5, 7], screen: 'Keyword', addr: 0x541ec }),
  6: Object.freeze({ to: [5, 8], screen: 'ColEnd', addr: 0x54290 }),
  7: Object.freeze({ to: [5, 9], screen: 'Mission', addr: 0x542d0 }),
});

/** Fail-closed registry (uiart.md §5: UI-auto namespace UNRESOLVABLE — same
 *  records the gallery/keyword jobs name, same rule). */
const COLLECTDETAIL_ART_REASON
  = 'wire art UNRESOLVABLE in the UI-auto namespace tag_GbmData_for_UI (uiart.md §5) — records unstaged; no invented pixels, no restaging (staging is another job\'s)';

/** Picture records: named, resolved through caller-supplied staged bytes. */
const COLLECTDETAIL_IMAGE_REASON
  = 'picture record resolves through caller-supplied staged bytes (children[0] via expandStagedChild); without staged bytes the zoom paints the decoded 0xbe dim only — no guessed pixels, no restaging (staging is another job\'s)';

function fail(msg) {
  throw new Error(`rop4 collectdetail: ${msg}`);
}

function requireTables(tables) {
  if (!tables || !Array.isArray(tables.endings) || !Array.isArray(tables.chars)) {
    fail('need the served tables {endings, chars} (CSV 6 df1588_0 rows {id,type,category,title,dsc,scene} + CSV 3 df1585_0 rows {id,job} for the table2 locked copy)');
  }
  return tables;
}

function requireEndingRow(endings, endingId) {
  if (!Number.isInteger(endingId) || endingId < 0 || endingId > ROP4_ENDING_MAX_ID) {
    fail(`ending id ${String(endingId)} outside 0..${ROP4_ENDING_MAX_ID} (guard @0x92f84)`);
  }
  const row = endings.find((r) => r && r.id === endingId) ?? null;
  if (!row) fail(`ending id ${endingId} has no served catalog row (CSV 6 df1588_0 join hole — report, do not drop)`);
  return row;
}

/** `%02d.`-equivalent title number: sprintf(buf, "%02d.", id+1) @0x539c0. */
export function roP4CollectDetailNumberText(endingId) {
  return `${String(endingId + 1).padStart(2, '0')}.`;
}

/**
 * Port fold of the table2 locked copy (`PD_SetInfo @0x53a30..@0x53a3c`):
 * `[m_pCSVData+0x1c] + category*24 + 0xc` = the served `chars[category].job`
 * (CSV group 3, stride 24, +0xc string — keyword-frame.md §2.2). Fails closed
 * when the category has no chars row (never a labelled guess).
 */
export function roP4CollectDetailLockedCopy(chars, category) {
  if (!Array.isArray(chars)) fail('need the served chars rows (CSV 3 df1585_0) for the table2 locked copy');
  const row = chars.find((r) => r && r.id === category) ?? null;
  if (!row || typeof row.job !== 'string') {
    fail(`table2 locked copy: category ${String(category)} has no chars row (CSVData+0x1c + cat*24 + 0xc @0x53a38 — fail closed, never invented)`);
  }
  return row.job;
}

/**
 * The ENDINGS detail page (`CollectDetail (2,6)`, caller 8) at the LIVE
 * display size. `bank` = the live 11-byte gd+0x100 record (READER input);
 * `tables` = served {endings, chars} rows; `list` = the gallery's ACTIVE tab
 * list (tab members in row order — locked-inclusive, like the keyword
 * gd+0x13e list: prev/next can land on a locked ending and show its locked
 * page); `endingId` must be IN the list (fail closed otherwise); `zoomed` =
 * the [this+0x94] picture state.
 */
export function buildRoP4CollectDetail({ w, h, endingId, bank, tables, list, zoomed = false } = {}) {
  const display = requireDetailDisplay(w, h);
  requireTables(tables);
  if (!Array.isArray(list) || list.length === 0) fail('need the gallery active tab list (non-empty id array — prev/next clamp to it, no wrap, no cross-tab)');
  const listIndex = list.indexOf(endingId);
  if (listIndex < 0) fail(`ending ${String(endingId)} is not in the caller tab list (clamp to the tab, no wrap, no cross-tab)`);
  const row = requireEndingRow(tables.endings, endingId);
  const field = getRoP4EndSwitch(bank, endingId); // the READER decides (@0x53928); value cached nowhere
  const unlocked = field !== 0; // `tst r0,#0xff @0xd3244` sense: membership iff != 0 (@0x53938/@0x5393c flag)
  const lockedCopy = roP4CollectDetailLockedCopy(tables.chars, row.category); // [this+0xcc] @0x53a3c (both states)
  const tailU16 = row.scene; // the s16 tail (`ldrh [r3,#0x14] @0x53a68`); -1 = none
  // Art runs only for UNLOCKED (locked jumps to @0x53ddc @0x53a40, skipping
  // the block) and only when tailU16 != -1 (`cmn @0x53a70`, hidden @0x53fb0).
  const hasImage = unlocked && tailU16 !== ROP4_COLLECTDETAIL_IMAGE_ABSENT && tailU16 !== null && tailU16 !== undefined;
  const record = hasImage ? `df${ROP4_COLLECTDETAIL_IMAGE_BASE + tailU16}_0` : null;

  const comps = buildDetailFrameComps(display, DETAILFRAME_SCENE6_BLOBS, COLLECTDETAIL_ART_REASON);
  const anchors = detailTextAnchors(display);
  const zoomGeo = detailZoomGeometry(display);
  const byComp = Object.fromEntries(DETAILFRAME_SCENE6_BLOBS.comps.map((c) => [c.comp, c]));

  return Object.freeze({
    kind: 'rop4-collectdetail',
    frame: 'CollectDetail',
    changeFrame: Object.freeze([2, 6]),
    caller: 8,
    callerScreen: 'ColEnd',
    uiScene: '6_COLLEC_DTAIL',
    ctor: '0x54e88',
    alloc: 0xe8,
    display: Object.freeze({ w: display.w, h: display.h, live: 'read per paint (PostRender @0x543b0/@0x543b4 ldr [#0x24]/[#0x20]) — never baked' }),
    id: endingId,
    field, // the bank field at build (seen-write gate evidence @0x5397c; the write itself is the controller's)
    unlocked,
    listIndex,
    total: list.length,
    list: Object.freeze([...list]),
    prevActive: listIndex > 0, // comp 11 Menu::MoveCur(-1) @0x542bc — clamp at the tab head
    nextActive: listIndex < list.length - 1, // comp 12 MoveCur(+1) @0x54268 — clamp at the tab tail
    texts: Object.freeze({
      title: Object.freeze({
        text: roP4CollectDetailNumberText(endingId) + row.title, // sprintf "%02d." @0x539c0 strcat CSV title +4 @0x53a08
        number: roP4CollectDetailNumberText(endingId),
        x: anchors.title.x, y: anchors.title.y, // W/2+24,H/2-62 (@0x543ec/@0x543f0)
        source: 'CSVData table [0xa8]->[0x30] stride 24 offset 4 (df1588_0)',
        colors: ROP4_COLLECTDETAIL_COLORS.title,
        via: 'sprintf(buf, "%02d.", id+1) @0x539c0 (fmt @0xe4a98) + strcat @0x53a08; DrawTextOutline @0x5441c',
      }),
      header: Object.freeze({
        text: lockedCopy, // table2 copy [this+0xcc] — stored UNCONDITIONALLY @0x53a3c, so it shows in BOTH states
        x: anchors.header.x, y: anchors.header.y, // W/2-76,H/2-27 (@0x5446c/@0x54470)
        source: 'CSVData table2 [m_pCSVData+0x1c] + category*24 + 0xc (df1585_0 chars.job)',
        colors: ROP4_COLLECTDETAIL_COLORS.header,
        via: 'ldrb col1 @0x53a30, mul stride @0x53a34, ldr +0xc @0x53a38, str [0xcc] @0x53a3c; drawn @0x54474 (null-checked @0x54454, not lock-gated)',
      }),
      body: Object.freeze({
        text: unlocked ? row.dsc : null, // [this+0xd0] @0x53a58 — unlocked only (locked jumps to @0x53ddc; the [0xd8] null-read @0x54580 draws nothing)
        x: anchors.body.x, y: anchors.body.y, // W/2-76,H/2-5 (@0x544e0/@0x544e8)
        wrapWidth: anchors.body.wrapWidth, // 220 px @0x544ec, DrawWrappedText @0x7d520 @0x544f4
        source: 'CSVData table [0xa8]->[0x30] stride 24 offset 12 (df1588_0)',
        colors: ROP4_COLLECTDETAIL_COLORS.body,
      }),
    }),
    image: Object.freeze(
      hasImage
        ? {
          tailU16,
          childIndex: 0, // LoadGbm sprite = the record's first child (the expandStagedChild(children[0]) port reading)
          record, // LoadGbm(531+tailU16) (`add #0x210 / add #3 @0x540cc-@0x540d0`, bl @0x540d4)
          compActive: true, // comp 13 enabled (UI_SetComponentVisible(13,1) @0x53a80..@0x53a88)
          zoomed: zoomed === true, // [this+0x94] (raised by PD_LoadPicture @0x540dc)
          zoom: Object.freeze({
            dimAlpha: zoomGeo.dimAlpha, // 0xbe @0x54508
            x: zoomGeo.x, y: zoomGeo.y, // W/2+25,H/2 (@0x54548/@0x5454c -> DrawImage @0x54558)
            topComp: zoomGeo.topComp, // 04_c_back drawn on top @0x54564-@0x54570
          }),
          pixelsFailClosed: `${record}: ${COLLECTDETAIL_IMAGE_REASON}`,
        }
        : {
          tailU16: tailU16 ?? ROP4_COLLECTDETAIL_IMAGE_ABSENT,
          childIndex: null,
          record: null,
          compActive: false, // locked (@0x53a40 jump) or tailU16 == -1 -> comp 13 hidden @0x53fb0-@0x53fb8
          zoomed: false,
          zoom: null,
          pixelsFailClosed: null,
        },
    ),
    back: Object.freeze({
      comp: 14,
      verb: 3, sub: 8,
      via: zoomed === true && hasImage
        ? 'zoom open: comp 14 dismisses the picture (PD_FreePicture @0x54098) — the @0x54140 gate keeps it the only handler'
        : 'ChangeFrame(3, caller=8) pop to the ColEnd gallery @0x542e4 (mov r0,#3 @0x542e4) — same tab/page, repaint follows the reader',
      artFailClosed: `${byComp[14].label}: ${COLLECTDETAIL_ART_REASON}`,
    }),
    close: Object.freeze({
      comp: 15, verb: 4, sub: 2,
      via: 'ChangeFrame(4,2) TopState @0x542a4/@0x542a8 (mov r1,#2 @0x542a8)',
      artFailClosed: `${byComp[15].label}: ${COLLECTDETAIL_ART_REASON}`,
    }),
    comps: Object.freeze(comps),
    chromeFailClosed: detailChromeFailClosed(display, DETAILFRAME_SCENE6_BLOBS, [0, 1, 2, 3, 8, 9, 10, 16, 17, 18, 19], COLLECTDETAIL_ART_REASON),
    prerender: DETAILFRAME_PRERENDER,
  });
}

/**
 * Paint the detail page's STAGED pixels into an RGBA target {width,height,
 * data}: the base page paints NOTHING (title/header/body are host-text-pass
 * data; chrome + the comp-13 button are unstaged UI-auto art); the ZOOMED
 * page paints the decoded 0xbe dim plus the staged picture bytes (top-left
 * at the live W/2+25,H/2) when the caller supplies them. `records` maps
 * record name -> staged image JSON ({children:[..]}), resolved by
 * `expandStagedChild` (0xF81F key rule; black 0x0000 opaque). A zoomed page
 * whose record has no staged bytes paints the dim only (fail closed by name
 * — never a throw: partially-staged pictures are a normal state, unlike the
 * always-staged bar strips).
 */
export function paintRoP4CollectDetail(plan, { target, records = null } = {}) {
  if (!plan || plan.kind !== 'rop4-collectdetail' || plan.frame !== 'CollectDetail') {
    fail('paint requires a buildRoP4CollectDetail plan');
  }
  if (!target || !(target.data instanceof Uint8ClampedArray) && !(target.data instanceof Uint8Array)) {
    fail('target {data,width,height} required');
  }
  if (!Number.isInteger(target.width) || !Number.isInteger(target.height)) fail('target {data,width,height} required');
  const named = detailFailClosedCount(plan);
  if (!plan.image.zoomed || !plan.image.compActive) {
    return Object.freeze({
      dimmed: false,
      picturePainted: false,
      placedAt: null,
      paintedPixels: 0,
      failClosedByCount: named,
    });
  }
  let picture = null;
  if (records) {
    const doc = records.get ? records.get(plan.image.record) : records[plan.image.record];
    const child = doc?.children?.[plan.image.childIndex ?? 0] ?? null;
    if (child) {
      picture = { rgba: expandStagedChild(child), w: child.w, h: child.h };
    }
  }
  const receipt = paintDetailZoom(target, {
    x: plan.image.zoom.x,
    y: plan.image.zoom.y,
    dimAlpha: plan.image.zoom.dimAlpha,
    picture,
  });
  return Object.freeze({ ...receipt, failClosedByCount: named });
}

/** Inclusive-AABB comp hit over the live endings detail plan (the shared
 *  `onReleasedComponent @0x54120` table, comps 4..15 — detailframe.js). */
export function hitRoP4CollectDetail(plan, x, y) {
  return hitRoP4DetailFrame(plan, x, y);
}
