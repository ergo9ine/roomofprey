/** RoP6 (?뚯깋?꾩떆 2) Summary screen (gap G3) ??story recaps per episode.
 *
 * Form 19, `SummaryMenu` (`cBaseFormSummaryMenu::OnConstruct @0x11f79d`, 59
 * binds, all decoded this round). The device shows one episode tab's unlocked
 * recap nodes as a filmstrip (512px images on a 542px stride) plus four text
 * lines. Every address cites the pack-6 main binary
 * (libmyst2.original.4a6c17d3.arm32); nothing is inherited from pack 5.
 *
 * SETTLED THIS ROUND:
 *  - SET_18 (enum 18, 222 rows x 16 B): u16@+0 = episode (0..5 gate
 *    `cmp #5; bhi skip` @0x157a54-5a), s16@+2 = image-set id
 *    (`GameUtilDraw::LoadImgSet(id,1)` @0x157374), pool strings +4/+8/+12 =
 *    TopAreaText1 / DialogueText / BottomAreaText (the three `GetXlsString`
 *    legs @0x156b44/@0x156b64/@0x156b84, drawn by the matching OnDraws).
 *  - Unlock = 1-bit switch pool GS+0x32966, 63 bytes (`InitSwitchSummarySToCESs
 *    @0x152621` clears 0x3f), MSB-first (`rsb #7 / lsl` @0x1501aa/@0x1501da).
 *    `GetSwitchSummary @0x152698` refuses idx<0 / idx>=count with -1
 *    (`cmp #0` @0x152698 + `blt` @0x1526a0; count compare + `blt`
 *    @0x1526b0-0xb2). `SetSwitchSummary(idx,a,b) @0x1526d4`: op200 calls
 *    (idx,1,0) @0x14b2c6-ee; the a==1 leg is FIRST-ONLY (already set -> return
 *    @0x152738-3a, no re-toast); raises the max-episode word s16[GS+8] via
 *    `SetMaxEpisodeIdxForSummary @0x1507b4` (`ldrsh [row]` @0x152758).
 *  - Tabs: 6 slots at menu+0x1b0 stride 0x24, {+0: panel, +4: Act text,
 *    +8: NoAct text, +0xc: Act sprite, +0x10: NoAct sprite, +0x14: touch twin}
 *    (fills @0x155f7a-@0x156000; all three touchables stash the tab idx at
 *    [el+0x30] and bind `OnTouchEvt_BookmartBtn @0x1577e1`). tabCount =
 *    clamp(s16[GS+8]+1, 0, 6) (@0x157982-8e); `__Appear @0x157858` opens the
 *    LAST tab (@0x1578a2-8b0) on its LAST node (@0x1578ca-8dc).
 *  - Nodes: per-episode ascending rowptr vectors (@0x157a36-5a), copied into
 *    8-byte stNodeData {rowptr, imgHandle} (@0x15769a-6b2). `ChangeSelectedNode
 *    @0x156a15`: same idx -> no-op (@0x156a1e-30); bool!=0 runs the scroll
 *    container's SetSelectedIndex (@0x156a3c-48); empty/out-of-band clears the
 *    four strings (@0x156a8a-9e).
 *  - Page string: sprintf(SET_07 row 20, tab+1, node+1) ??the fmt chain
 *    `[[Singleton<GameUtilXls>]+0x18]+0x50` (@0x156af2-@0x156b12, GOT slot
 *    0x93cfb8 = `_pInstance` proven by `got`), row 20 = pool+205545
 *    "%d遺 %.2d." (`sprintf` PLT @0x10e1e8 proven by relocation slot 0x93fbc0).
 *  - Scroll: prev/next touch twins arm [menu+0x298] = 1/2 on press-inside
 *    (`CheckAreaTouchTypeState==1` @0x156920/@0x15694c, gated on appear
 *    [0x2a8]==100 @0x156912/@0x15693e; each event stores 0 first (@0x15690e/
 *    @0x15693a), so release
 *    disarms); `ProcessTick @0x155ead` side-scrolls one item over 9 frames
 *    (`ScrollSideItem_byFrame(dir,9)` @0x155f14/@0x155f22) when [0x2a8]>=100
 *    (@0x155eec-2, `cmp #0x63; ble`) and not already scrolling. Visible window
 *    = [max(0,sel-1), min(sel+1,count-1)] (`GetDrawItemIndex @0x19cdb5`).
 *  - Filmstrip: item step 512+30 = 542 (@0x157414-12, scaled by appear alpha
 *    below 100); selected drawn at scale 100, neighbours at 20
 *    (`cmp; ite ne; movw #0x14/#0x64` @0x15747c-84);
 *    item i centre = panel.x + x0 + panel.w/2 + (i-first)*542, y =
 *    panel.y + panel.h/2 (OnDraw passes panel-RELATIVE coords ??DrawNodeImage
 *    centres at (x,y) @0x1572fc-310, and the clone-parent + voice-placement
 *    code prove the relative frame, see the record).
 *  - Close: `m_sgCancelBtn__OnAction @0x1568d1` -> `__Disappear`; standalone
 *    ([0x194]==0, MainMenu path `Create(0) @0x191096`) marks the form dead
 *    (`cflUiForm::SetDead(1) @0x1be43c` via `bl @0x1565b8`, sprite state==2
 *    leg @0x1565aa-b0); the MainMenu re-creation path is UNPROVEN (residual).
 *    Embedded ([0x194]==1, InGameMenu path `Create(1) @0x178dbe`) returns 1
 *    (`ldrb [0x194]` @0x15659e + `cbnz` @0x1565a2 -> return @0x1565b2) and
 *    the parent owns the close.
 *  - Start/Continue twins + sprites: authored hidden, actions are 4-byte stubs
 *    (@0x155e71-7d), no touch-event handler symbol exists, no shower found in
 *    any SummaryMenu method -> DEAD this build (refused by name, never hit).
 *  - Runtime rects = authored + `fnUiAdjustAreaByAnchor @0x1b387c` (align byte
 *    = panel head @+0x15 -> [el+0x4c] @0x1ba084): see `rop6AnchorAdjustPanel`
 *    for every leg (round 10, capstone-verified). Inputs are zoom-scaled
 *    with the 0.5f addend (pool @0x1b82b0), i.e. IDENTITY at zoom 100 (the
 *    round-9 +1 came from a mis-cited bias; handoff P6-AX). Bookmark strip
 *    lands RIGHT (panels x=1182 on BG x=1174). The adjust runs per-draw
 *    (`DrawUiScript` x3 @0x1b49ac/@0x1b49d2/@0x1b49f6) and on
 *    `OnParentResize` (writeback via `Anchor2 @0x1b3afc`); no Show-time pass
 *    exists (exhaustive xref), and hit-test sees anchored rects (device
 *    playability: the twins are tappable where drawn).
 *
 * Pure: no canvas, no DOM. Paint lives in `src/render/rop6/summary-paint.js`.
 * Record: `.analysis/rop6/audit/CB-summary-backlog.md`.
 * @module ui/rop6/summary
 */
import { rop6UiError } from './errors.js';
import { rop6RuntimeSpriteIdWord } from './forms.js';
import { getRoP6Text } from '../core/tables.js';

export const ROP6_SUMMARY_FORM = 19; // cBaseFormSummaryMenu (forms.js registry row 19)
export const ROP6_SUMMARY_SET = 18; // SET_18 recap rows (GetXlsCount(0x12) @0x157a32)
export const ROP6_SUMMARY_SET_STRIDE = 16; // `lsls r3,r4,#4` @0x152752 / @0x157a46
export const ROP6_SUMMARY_EPI_MAX = 5; // `cmp #5; bhi skip` @0x157a54-5a
export const ROP6_SUMMARY_TABS = 6; // slot count (clamp @0x15798a-8e, stride 0x24)
export const ROP6_SUMMARY_POOL_BYTES = 63; // 0x3f @0x152621 (InitSwitchSummarySToCESs)
export const ROP6_SUMMARY_PAGE_SET = 7; // fmt row lives in SET_07 (field +0x18)
export const ROP6_SUMMARY_PAGE_ROW = 20; // `ldr r1,[r3,#0x50]` @0x156b10 = row 20 (stride 4)
export const ROP6_SUMMARY_STRIP_STEP = 542; // 512 + 30 (@0x157414-12 sb+sl)
export const ROP6_SUMMARY_STRIP_IMG = 512; // sb = 0x200 @0x157414
export const ROP6_SUMMARY_STRIP_GAP = 30; // sl = 0x1e @0x15740e
export const ROP6_SUMMARY_SCROLL_FRAMES = 9; // ScrollSideItem_byFrame(dir,9) @0x155f0e/@0x155f1c
export const ROP6_SUMMARY_TEXT_COLORS = Object.freeze({
  page: 0xff779798, // TopAreaText0 SetNOLFontColor(1,..) @0x15655c-64
  title: 0xffc9e5e5, // TopAreaText1 @0x156504-0c
  quote: 0xffaac4cb, // DialogueText @0x156454-5c
  body: 0xff779797, // BottomAreaText @0x1564ac-b4
});

/** Full anchor-adjust (`fnUiAdjustAreaByAnchor @0x1b387c`, 638 B, every leg
 *  decoded round 10 and capstone-verified): `align` = head @+0x15
 *  (`[el+0x4c] @0x1ba084`), `ex.r8`/`ex.r7` = zoom-scaled s16 head @+0x18/@+0x1a
 *  (`[el+0x50]/[el+0x52]`, `DrawPanel::Construct @0x1ba0a2/@0x1ba0ae`; 0 on
 *  every shipped CF panel row except form-15 @404/@436 (r8=400) and form-29
 *  @196 (r8=12)/@332 (r7=9)). `local` = authored rect, `parent` = the
 *  ADJUSTED anchoring parent rect (`OnParentResize` cascades top-down and
 *  writes back via `Anchor2 @0x1b3afc`, so hit-test sees anchored rects;
 *  roots anchor against the form 1280x768). Returns a NEW rect.
 *  The six keep-2 quarter legs throw `rop6-anchor-leg-unreached`: their
 *  round-idiom bodies (`@0x1b39ee` etc.) are decoded but no shipped CF panel
 *  align fires them (proven by enumerating every CF form's panel aligns). */
export function rop6AnchorAdjustPanel(local, parent, align, ex = {}) {
  const r8 = Number.isInteger(ex.r8) ? ex.r8 : 0;
  const r7 = Number.isInteger(ex.r7) ? ex.r7 : 0;
  const { x, y, w, h } = local;
  const pw = parent.w;
  const ph = parent.h;
  // Signed halve-toward-zero: add the logical sign bit, then ASR 1
  // (@0x1b3914; THEATER centre leg @0x23e316 uses LSR 31, not ASR 31).
  const half = (n) => (n + (n >>> 31)) >> 1;
  const xMode = (align >> 6) & 3;
  const xKeep = (align >> 4) & 3;
  const yMode = (align >> 2) & 3;
  const yKeep = align & 3;
  let nx = x;
  let ny = y;
  let nw = w;
  let nh = h;
  // --- X axis (TBB @0x1b38a6; table @0x1b38aa). ---
  if (xMode === 0) {
    if (xKeep === 1) nw = pw - r8 - x; // @0x1b39d2
    else if (xKeep === 2) {
      throw rop6UiError('rop6-anchor-leg-unreached: xMode0/xKeep2 @0x1b3944', { align });
    }
  } else if (xMode === 1) {
    nx = x + half(pw); // @0x1b390e-0x1b391c
    if (xKeep === 1) nw = half(pw) - r8 - x; // @0x1b392a-0x1b3938
    else if (xKeep === 2) {
      throw rop6UiError('rop6-anchor-leg-unreached: xMode1/xKeep2 @0x1b39ee', { align });
    } else if (xKeep === 3) {
      nx = half(pw + 1 - w); // true centre @0x1b3ad6-0x1b3ae4
    }
  } else if (xMode === 2) {
    if (xKeep === 0) nx = pw - (r8 + w + x); // @0x1b38fc-0x1b390a
    else if (xKeep === 1) { nx = r8; nw = pw - x - r8; } // @0x1b3a06-0x1b3a14
    else if (xKeep === 2) {
      throw rop6UiError('rop6-anchor-leg-unreached: xMode2/xKeep2 @0x1b3a62', { align });
    }
  } else {
    if (xKeep === 0) nx = half(pw) - (r8 + w + x); // @0x1b39bc-0x1b39ce
    else if (xKeep === 1) { nx = r8; nw = half(pw) - x - r8; } // @0x1b38ae-0x1b38c8
    else if (xKeep === 2) {
      throw rop6UiError('rop6-anchor-leg-unreached: xMode3/xKeep2 @0x1b3a76', { align });
    }
  }
  // --- Y axis (@0x1b38ca dispatch). ---
  if (yMode === 0) {
    if (yKeep === 1) nh = ph - r7 - y; // @0x1b39e2-0x1b39ea
    else if (yKeep === 2) nh = half(ph) - r7 - y; // @0x1b38e0-0x1b38ee
  } else if (yMode === 1) {
    ny = y + half(ph); // @0x1b3956
    if (yKeep === 1) nh = half(ph) - r7 - y; // @0x1b3972
    else if (yKeep === 2) {
      throw rop6UiError('rop6-anchor-leg-unreached: yMode1/yKeep2 @0x1b3a18', { align });
    } else if (yKeep === 3) {
      ny = half(ph + 1 - h); // true centre @0x1b3ae8-0x1b3af6
    }
  } else if (yMode === 2) {
    if (yKeep === 0) ny = ph - (r7 + h + y); // @0x1b39a6-0x1b39b2
    else if (yKeep === 1) { ny = r7; nh = ph - y - r7; } // @0x1b3a42-0x1b3a4c
    else if (yKeep === 2) {
      throw rop6UiError('rop6-anchor-leg-unreached: yMode2/yKeep2 @0x1b3a50', { align });
    }
  } else {
    if (yKeep === 0) ny = half(ph) - (r7 + h + y); // @0x1b398a-0x1b399c
    else if (yKeep === 1) { ny = r7; nh = half(ph) - y - r7; } // @0x1b3a2e-0x1b3a3e
    else if (yKeep === 2) {
      throw rop6UiError('rop6-anchor-leg-unreached: yMode3/yKeep2 @0x1b3aa8', { align });
    }
  }
  return { x: nx, y: ny, w: nw, h: nh };
}

/** Form zoom at the device rate (100 = zoom 1.0f). `cflUiElement::Construct`
 *  (ORIGINAL @0x1b81c8 / THEATER @0x242a00, identical shape and literal pool)
 *  compares the form zoom `[form+0x98]` against 1.00001001f (pool word
 *  0x3f800054) and 0.99998999f (0x3f7fff58): outside that band it takes the
 *  scaled path (`trunc(v * zoom + 0.5f)`, addend 0x3f000000), INSIDE it —
 *  zoom 1.0 included — it stores the RAW authored integers (`ldrsh`/`str`
 *  @0x1b8286-0x1b8298 / T @0x242abe-0x242ad0). The port's adjust runs at
 *  zoom 100 only, so the raw store applies: identity for every input,
 *  negatives included (`-313 -> -313`, not -312). The old `trunc(v+0.5)`
 *  reading missed the bypass branch and shifted every negative authored
 *  coordinate by +1 (P6-B003 audit, codex A-01; THEATER Construct executed
 *  in Unicorn pins USE0 at x=327, not 328). */
export function rop6ZoomScale100(value) {
  return value;
}

/** Tree-aware runtime rects for one form: walks `form.children` (raw
 *  authored rects from forms.js, zoom-scaled per `rop6ZoomScale100`)
 *  top-down, folds adjusted parent origins,
 *  and applies `rop6AnchorAdjustPanel` per node with the node's own align
 *  byte (head @+0x15) and extras (s16 head @+0x18/@+0x1a) read from
 *  `formBytes` at `node.offset`. Roots anchor against 1280x768. Sprites
 *  (kind !== 'Panel') ride their parent unchanged: no `SpriteGroup`
 *  `OnParentResize` exists (the Anchor2 xref lists only DockLabelStr,
 *  DockLabelNum, DERect, DEImage and DrawPanel), so sprite head bytes are
 *  art refs, never anchors. Returns `Map(offset -> {x,y,w,h,align,r8,r7})`
 *  of ABSOLUTE (form-frame) runtime rects. Pure; browser-safe. */
export function rop6AdjustFormTree(form, formBytes, formW = 1280, formH = 768) {
  if (!form || !Array.isArray(form.children)) {
    throw rop6UiError('rop6-adjust-form: a parsed form is required', {});
  }
  const bytes = formBytes;
  if (!bytes || typeof bytes.length !== 'number') {
    throw rop6UiError('rop6-adjust-form: form bytes are required', {});
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = new Map();
  const walk = (nodes, parentAbs) => {
    for (const node of nodes) {
      const raw = {
        x: rop6ZoomScale100(node.x), y: rop6ZoomScale100(node.y),
        w: rop6ZoomScale100(node.w), h: rop6ZoomScale100(node.h),
      };
      const align = bytes[node.offset + 0x15];
      let rel = { ...raw };
      let r8 = 0;
      let r7 = 0;
      if (node.kindName === 'Panel' || node.kindName === 'DrawPanel' || node.kind === 9 || node.kind === 15) {
        r8 = view.getInt16(node.offset + 0x18, true);
        r7 = view.getInt16(node.offset + 0x1a, true);
        rel = rop6AnchorAdjustPanel(raw, parentAbs, align, { r8, r7 });
      }
      const abs = {
        x: parentAbs.x + rel.x, y: parentAbs.y + rel.y, w: rel.w, h: rel.h,
      };
      out.set(node.offset, { ...abs, align, r8, r7 });
      if (node.children && node.children.length) walk(node.children, abs);
    }
  };
  walk(form.children, { x: 0, y: 0, w: formW, h: formH });
  return out;
}

/** Clone a parsed form so the shared `formHitAt` (which folds ancestor
 *  `runtimeX/Y` and tests `runtimeX/Y/W/H`) hit-tests ANCHORED rects: each
 *  clone's runtime fields hold its adjusted rect RELATIVE to its adjusted
 *  parent (from `rop6AdjustFormTree`), so the fold reproduces the adjusted
 *  absolute. The input form is never mutated. */
export function rop6CloneFormAdjusted(form, adj) {
  const clone = (nodes, parentAbs) => nodes.map((node) => {
    const a = adj ? adj.get(node.offset) : null;
    const kids = node.children && node.children.length ? clone(node.children, a ?? parentAbs) : node.children;
    if (!a) {
      return {
        ...node,
        idWord: rop6RuntimeSpriteIdWord(node.kind, node.idWord),
        children: kids,
      };
    }
    return {
      ...node,
      idWord: rop6RuntimeSpriteIdWord(node.kind, node.idWord),
      runtimeX: a.x - parentAbs.x, runtimeY: a.y - parentAbs.y,
      runtimeW: a.w, runtimeH: a.h,
      children: kids,
    };
  });
  return { ...form, children: clone(form.children, { x: 0, y: 0, w: 0, h: 0 }) };
}

/** `GameUtil_UIHelper_DeltaFrame` (`Init @0x19df7c`, `Update @0x19dfc8`):
 *  value/target/rate floats; `Init(from, to, frames)` sets rate =
 *  (to-from)/frames (frames>1) else (to-from); `Update` adds rate and
 *  clamps toward the target by the rate's sign. Displayed/compared as
 *  `floor(f + 0.5)` (`vcvt.s32.f32` truncates toward zero after the +0.5
 *  add: `s15 = s14 + 0.5 @0x155ec4/@0x15cf58`). Summary appear =
 *  Init(0,100,10) in `__Appear @0x15793e`, disappear = Init(100,0,10) in
 *  `__Disappear @0x156894`; backlog appear = Init(0,100,10) in
 *  `__Init @0x15d7b2`, disappear = Init(100,0,10) in `__Disappear @0x15d810`
 *  (+ `[0x1b0]=1 @0x15d81e`, the close-pending byte). */
export function rop6DeltaFrameInit(from, to, frames) {
  const rate = frames > 1 ? (to - from) / frames : to - from;
  return { value: from, target: to, rate };
}

export function rop6DeltaFrameUpdate(df) {
  df.value += df.rate;
  if (df.rate > 0) df.value = Math.min(df.value, df.target);
  else if (df.rate < 0) df.value = Math.max(df.value, df.target);
  return df;
}

export function rop6DeltaFrameDisplay(df) {
  return Math.floor(df.value + 0.5);
}

/** The 9-frame scroll easing window (`SummaryMenu::OnConstruct
 *  @0x1563ae-@0x1563f2`): distributes `total` over `weights9` (nine s32
 *  frame weights) with float accumulation, int truncation per frame, a
 *  remainder carry, and a last-frame correction forcing the sum to `total`
 *  (`cmp r6,r8 @0x1563de`, fixup `@0x1563ec-@0x1563f2`). `scale` = the
 *  float multiplier (device: `s17 = [[[sum+4]]+0x98]`, runtime). The
 *  device's weight table pointer computes to @0x7b0e64, whose bytes are
 *  control-name strings, so static weights are refused by name
 *  (`rop6-scroll-window-values`): callers pass measured weights. The
 *  recurrence the port replays (`SContainer::Update @0x19d0c4`):
 *  `offset += dir * window[frame]` per tick, 9 frames, then the cursor
 *  commits and the scroll-end sound plays (`PlayUISoundFx @0x19d10c`,
 *  name = runtime `[c+0x28]`). */
export function rop6ScrollEasingWindow(weights9, total, scale) {
  if (!Array.isArray(weights9) || weights9.length !== 9) {
    throw rop6UiError('rop6-scroll-window: nine weights are required', {});
  }
  let acc = 0;
  let sum = 0;
  const win = weights9.map((wt) => {
    acc += wt * scale;
    const iv = Math.trunc(acc);
    acc -= iv;
    sum += iv;
    return iv;
  });
  if (sum !== total) win[8] += total - sum;
  return win;
}

/** Runtime rects at design 1280x768 = `rop6AdjustFormTree` over raw
 *  authored rects (zoom-100 is identity; the binder +1 is refused, round
 *  10). Raw cites are blob offsets in gameui `1_18.bin` (form 19). */
export const ROP6_SUMMARY_RECTS = Object.freeze({
  cutin: Object.freeze({ x: 0, y: 188, w: 1280, h: 384 }), // @276 (0x10: w -> parentW-r8-x @0x1b39d2)
  cutinTouch: Object.freeze({ x: 0, y: 188, w: 1280, h: 384 }), // @2360 twin
  scrollPrev: Object.freeze({ x: 1, y: 188, w: 368, h: 384 }), // @2392 0x44 centre (raw -639,-196 + half(parent); unity-zoom raw store)
  scrollNext: Object.freeze({ x: 925, y: 188, w: 355, h: 384 }), // @2424 0x44 centre (raw y -196 + half(parent); unity-zoom raw store)
  tabs: Object.freeze([166, 237, 309, 380, 451, 522].map((ty) => Object.freeze({
    x: 1182, y: ty, w: 98, h: 63, // panels @560+ (0x80 right) + twins @2456+; raw steps 71,72,71,71,71
  }))),
  // Bookmark caption panels @696+ (64x35 inside each tab panel): the
  // device draws "N부" centred here. The Act panel (@728+, x=1197) and
  // NoAct panel (@696+, x=1204) are distinct blob cells — the active tab
  // captions anchor at (1229, panelY+17), inactive at (1236, panelY+17)
  // (native fixture summary_default: clip [1197,179,64,35], box centre
  // [1229,196]).
  tabTexts: Object.freeze([179, 250, 322, 393, 464, 535].map((ty) => Object.freeze({
    x: 1204, y: ty, w: 64, h: 35,
  }))),
  tabTextsAct: Object.freeze([179, 250, 322, 393, 464, 535].map((ty) => Object.freeze({
    x: 1197, y: ty, w: 64, h: 35,
  }))),
  page: Object.freeze({ x: 449, y: 21, w: 356, h: 35 }), // @1760 TopAreaText0 0x40 (unity-zoom raw store)
  title: Object.freeze({ x: 449, y: 58, w: 356, h: 45 }), // @1792 TopAreaText1 0x40 (unity-zoom raw store)
  body: Object.freeze({ x: 259, y: 633, w: 760, h: 100 }), // @1824 BottomAreaText 0x08
  quote: Object.freeze({ x: 317, y: 516, w: 640, h: 35 }), // @1856 DialogueText 0x08
  scrollPage: Object.freeze({ x: 140, y: 735, w: 1000, h: 21 }), // @1888 0x48 (unity-zoom raw store)
  cancel: Object.freeze({ x: -4, y: 0, w: 135, h: 106 }), // @2712 twin 0x00 (raw -4; unity-zoom raw store)
  startContinue: Object.freeze({ hidden: true, x: 500, y: 408, w: 267, h: 115 }), // @2648/@2680 dead
});

/** MSB-first 1-bit read of the GS+0x32966 pool (`rsb #7; lsl` @0x1501aa). */
export function rop6SummaryBitGet(pool, idx) {
  if (!(pool instanceof Uint8Array) || pool.length < ROP6_SUMMARY_POOL_BYTES) {
    throw rop6UiError('summary-pool', `summary pool must be ${ROP6_SUMMARY_POOL_BYTES} bytes`);
  }
  if (!Number.isInteger(idx) || idx < 0) return -1; // `cmp #0` @0x152698 + `blt` @0x1526a0
  const byte = pool[idx >> 3];
  return (byte >> (7 - (idx & 7))) & 1;
}

/** Any unlocked node? (`IsExistVaildItem @0x1565e9`, sole caller MainMenu::__Init
 *  @0x1912d0 gating the SummaryBtn.) */
export function rop6SummaryHasValid(pool, count) {
  for (let i = 0; i < count; i += 1) {
    if (rop6SummaryBitGet(pool, i) !== 0) return true;
  }
  return false;
}

/** Visible filmstrip window (GetDrawItemIndex @0x19cdb5: first=max(0,sel-1),
 *  last=min(sel+1,count-1)). Empty list -> null. */
export function rop6SummaryWindow(sel, count) {
  if (count <= 0) return null;
  const first = sel - 1 < 0 ? 0 : sel - 1; // subs/bic @0x19cdb6-9c
  let last = sel + 1; // min(sel+1,count-1) @0x19cdc6-d2
  if (last > count - 1) last = count - 1;
  return { first, last };
}

/** Rest x0 for the window: -(sel-first)*542 (the container's live offset sits
 *  at sel*542 at rest; derived in the record from GetDrawItemIndex @0x19cdd4-f0
 *  + the draw loop @0x15743c-4a). */
export function rop6SummaryRestX0(sel, count) {
  const w = rop6SummaryWindow(sel, count);
  if (!w) return 0;
  return (-(sel - w.first) * ROP6_SUMMARY_STRIP_STEP) || 0; // +0, never -0
}

function inRect(r, x, y) {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

/**
 * The engine's summary model over REAL shipped data.
 * @param {object} args { tables (parseRoP6Tables), pool (63B summary bits),
 *   maxEpi (s16[GS+8]), mode: 'standalone' (MainMenu Create(0)) | 'embedded'
 *   (InGameMenu Create(1)) }
 */
export function mountRoP6SummaryScreen({ tables, pool, maxEpi = 0, mode = 'standalone' } = {}) {
  if (!tables || !tables.sheets || !tables.sheets.SET_18) throw rop6UiError('summary-tables', 'SET_18 required');
  if (!(pool instanceof Uint8Array) || pool.length < ROP6_SUMMARY_POOL_BYTES) {
    throw rop6UiError('summary-pool', '63-byte summary pool required');
  }
  const sheet = tables.sheets.SET_18;
  const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const epiOf = (row) => dv.getUint16(row * ROP6_SUMMARY_SET_STRIDE, true);
  const imgOf = (row) => dv.getInt16(row * ROP6_SUMMARY_SET_STRIDE + 2, true);
  const strOf = (row, slot) => getRoP6Text(tables, dv.getUint32(row * ROP6_SUMMARY_SET_STRIDE + slot * 4, true));
  // Per-episode ascending unlocked rowptrs (`__Init @0x157a36-5a` push loop).
  const perEpi = [[], [], [], [], [], []];
  for (let r = 0; r < sheet.count; r += 1) {
    if (r >= ROP6_SUMMARY_POOL_BYTES * 8) break; // pool covers 504 bits
    if (rop6SummaryBitGet(pool, r) === 0) continue; // `cbz -> next` @0x157a48
    const epi = epiOf(r); // `ldrh [row]` @0x157a54
    if (epi > ROP6_SUMMARY_EPI_MAX) continue; // `bhi skip` @0x157a5a
    perEpi[epi].push(r);
  }
  // tabCount = clamp(maxEpi+1, 0, 6) (@0x157982-8e: sxtb, >=6 -> 6, bic-asr#31).
  let tabCount = (maxEpi | 0) + 1;
  if (tabCount >= 6) tabCount = 6;
  if (tabCount < 0) tabCount = 0;
  // __Appear opens the LAST tab on its LAST node (@0x1578a2-8dc).
  let tab = tabCount > 0 ? tabCount - 1 : -1;
  const nodes0 = tab >= 0 ? perEpi[tab] : [];
  let sel = nodes0.length > 0 ? nodes0.length - 1 : -1;
  let scrollArm = 0; // [menu+0x298]: 0 none, 1 prev, 2 next
  let scrollT = 0; // frames left in the 9-frame side scroll
  let scrollFrom = 0; // x0 at scroll start (for paint interp)
  let scrollTo = -1; // selection the glide commits at frame end (Update @0x19d0c4)
  // Appear ramp: DeltaFrame Init(0,100,10) in __Appear @0x15793e; the gates
  // below read its display int [0x2a8] (ProcessTick @0x155ead).
  const appearDf = rop6DeltaFrameInit(0, 100, 10);
  const appearShown = () => rop6DeltaFrameDisplay(appearDf) > 99;
  const fmtRow = tables.sheets.SET_07
    ? getRoP6Text(tables, new DataView(
      tables.sheets.SET_07.rows.buffer,
      tables.sheets.SET_07.rows.byteOffset,
      tables.sheets.SET_07.rows.byteLength,
    ).getUint32(ROP6_SUMMARY_PAGE_ROW * tables.sheets.SET_07.stride, true))
    : '%d?? %.2d.';
  const pageText = () => {
    if (tab < 0 || sel < 0) return '';
    // sprintf("%d遺 %.2d.", tab+1, sel+1): fmt load @0x156b10, call @0x156b12-2c.
    return fmtRow.replace('%d', String(tab + 1)).replace('%.2d', String(sel + 1).padStart(2, '0'));
  };
  const nodeText = (slot) => {
    if (tab < 0 || sel < 0) return '';
    const rows = perEpi[tab];
    if (sel >= rows.length) return '';
    return strOf(rows[sel], slot);
  };
  const imageSet = () => {
    if (tab < 0 || sel < 0) return -1;
    const rows = perEpi[tab];
    if (sel >= rows.length) return -1;
    return imgOf(rows[sel]);
  };
  const api = {
    mode: mode === 'embedded' ? 'embedded' : 'standalone',
    tabCount: () => tabCount,
    tab: () => tab,
    sel: () => sel,
    nodes: () => (tab >= 0 ? [...perEpi[tab]] : []),
    nodeCount: (t) => ((t >= 0 && t < 6) ? perEpi[t].length : 0),
    page: pageText, // +0x1a0 TopAreaText0
    title: () => nodeText(1), // +0x1a4 TopAreaText1 (row+4)
    quote: () => nodeText(2), // +0x1ac DialogueText (row+8)
    body: () => nodeText(3), // +0x1a8 BottomAreaText (row+12)
    imageSet, // s16 row+2 for LoadImgSet
    scrollArm: () => scrollArm,
    /** Release-inside on bookmark tab i (OnTouchEvt_BookmartBtn @0x1577e1:
     *  idx>5 refused @0x1577ec; same tab -> no-op @0x15771c-2e). No
     *  appear gate is proven on this path (the @0x156912/@0x15693e gates
     *  sit on the scroll twins), so tabs answer while appearing. */
    tapTab(i) {
      if (!Number.isInteger(i) || i < 0 || i > 5) {
        return { kind: 'none', refusal: 'rop6-summary-tab-oob', cite: 'cmp #5; bhi @0x1577ec' };
      }
      if (i >= tabCount) return { kind: 'none', why: 'tab-hidden', cite: 'Show(0) @0x1579f8-@0x157a10' };
      if (i === tab) return { kind: 'none', why: 'same-tab', cite: 'cmp/bne @0x15771c-20' };
      tab = i; // ChangeBookmarkTabIndex @0x157711 (+0x19f store @0x1577d2)
      const rows = perEpi[tab]; // __InitNodeData @0x157674 rebuild
      sel = rows.length > 0 ? 0 : -1; // ChangeSelectedNode(0,1) / (-1,1)
      scrollArm = 0;
      scrollT = 0;
      return { kind: 'tab', tab: i, sel };
    },
    /** Prev/next press-inside arms the hold scroll ([0x298] = 1/2
     *  @0x156920/@0x15694c, appear gates @0x156912/@0x15693e); release()
     *  disarms (the 0-store heads @0x15690e/@0x15693a). Taps outside both -> none. */
    pressScroll(dir) {
      if (dir !== -1 && dir !== 1) return { kind: 'none', refusal: 'rop6-summary-scroll-dir' };
      if (!appearShown()) return { kind: 'none', why: 'appear', cite: '[0x2a8]>99 gates @0x156912/@0x15693e' };
      scrollArm = dir < 0 ? 1 : 2;
      return { kind: 'scroll-arm', dir, arm: scrollArm };
    },
    /** The appear display int [0x2a8] = floor(DeltaFrame value + 0.5). */
    appear: () => rop6DeltaFrameDisplay(appearDf),
    releaseScroll() {
      scrollArm = 0;
      return { kind: 'scroll-release' };
    },
    /** One engine tick: the appear ramp always advances (DeltaFrame::Update
     *  @0x19dfc8 via ProcessTick @0x155ead); when armed, appeared and
     *  settled, a 9-frame side glide starts (ScrollSideItem_byFrame
     *  @0x19e5cd) and the cursor commits when it finishes (Update
     *  @0x19d0c4 + vtbl+0x50), with the scroll-end sound intent (name =
     *  runtime [c+0x28], site @0x19d10c). Returns the tick outcome. */
    tick() {
      rop6DeltaFrameUpdate(appearDf);
      if (scrollT > 0) {
        scrollT -= 1;
        if (scrollT === 0 && scrollTo >= 0) {
          sel = scrollTo; // cursor commits at glide end, not at arm time
          scrollTo = -1;
          return { kind: 'ticked', sel, sound: 'rop6-summary-scrollend-unresolved' };
        }
        return { kind: 'tick', sel, scrollT };
      }
      if (scrollArm === 0 || !appearShown()) return { kind: 'tick', sel, scrollT };
      const rows = tab >= 0 ? perEpi[tab] : [];
      const next = sel + (scrollArm === 1 ? -1 : 1);
      if (next < 0 || next >= rows.length) {
        scrollArm = 0; // end legs store [0x298]=0 @0x156adc/@0x156bc2
        return { kind: 'tick-clamped', sel, cite: 'ChangeState(2) end legs @0x156ace/@0x156bb2' };
      }
      scrollFrom = rop6SummaryRestX0(sel, rows.length);
      scrollTo = next;
      scrollT = ROP6_SUMMARY_SCROLL_FRAMES;
      return { kind: 'glide-start', sel, to: next };
    },
    /** Point tap in design px -> the device intent (release-inside). Hidden
     *  start/continue twins refuse by name; anything else is none. Scroll
     *  taps step once without leaving `scrollArm` permanently latched
     *  (`pressScroll` + `releaseScroll` remain for hold callers). */
    tap(x, y) {
      for (let i = 0; i < tabCount; i += 1) {
        if (inRect(ROP6_SUMMARY_RECTS.tabs[i], x, y)) return { cell: `tab${i}`, ...api.tapTab(i) };
      }
      const stepScrollOnce = (cell, dir) => {
        if (!appearShown()) return { cell, kind: 'none', why: 'appear', cite: '[0x2a8]>99 gates @0x156912/@0x15693e' };
        if (scrollT > 0) return { cell, kind: 'tick', sel, scrollT };
        const rows = tab >= 0 ? perEpi[tab] : [];
        const next = sel + dir;
        if (next < 0 || next >= rows.length) {
          scrollArm = 0;
          return { cell, kind: 'tick-clamped', sel, cite: 'ChangeState(2) end legs @0x156ace/@0x156bb2' };
        }
        scrollArm = 0;
        scrollFrom = rop6SummaryRestX0(sel, rows.length);
        scrollTo = next;
        scrollT = ROP6_SUMMARY_SCROLL_FRAMES;
        return { cell, kind: 'glide-start', dir, sel, to: next };
      };
      if (inRect(ROP6_SUMMARY_RECTS.scrollPrev, x, y)) return stepScrollOnce('prev', -1);
      if (inRect(ROP6_SUMMARY_RECTS.scrollNext, x, y)) return stepScrollOnce('next', 1);
      if (inRect(ROP6_SUMMARY_RECTS.cancel, x, y)) {
        return {
          kind: 'close',
          to: api.mode === 'embedded' ? 'parent' : 'mainmenu',
          cite: 'Cancel @0x1568d1 -> Disappear; standalone sprite-end state 2 -> SetDead(1) @0x1565b8 + MainMenu::Create @0x191e6c via bl @0x1565bc / embedded [0x194] @0x15659e-a2 return @0x1565b2',
        };
      }
      const sc = ROP6_SUMMARY_RECTS.startContinue;
      if (!sc.hidden && inRect(sc, x, y)) {
        return { kind: 'none', refusal: 'rop6-summary-start-continue-unbound', cite: 'stub OnActions @0x155e71-7d, no touch handler, no shower' };
      }
      return { kind: 'none' };
    },
    /** Prev/next button look (ChangeSelectedNode @0x156a4c-@0x156bdc):
     *  hidden until first shown; at an end -> state 2, else shown state 1
     *  (VPF3: the steady rest is slot 1 — the 4-cut shimmer loop). */
    scrollButtons() {
      const rows = tab >= 0 ? perEpi[tab] : [];
      const n = rows.length;
      return {
        prev: { shown: sel > 0, state: sel <= 0 ? 2 : 1 },
        next: { shown: n > 0 && sel < n - 1, state: sel >= n - 1 ? 2 : 1 },
      };
    },
    /** Filmstrip paint state (CutInArea OnDraw @0x1573ed + GetDrawItemIndex). */
    filmstrip() {
      const rows = tab >= 0 ? perEpi[tab] : [];
      const w = rop6SummaryWindow(sel, rows.length);
      if (!w) return { items: [], x0: 0 };
      // During a glide the paint eases toward the PENDING selection (the
      // cursor commits at frame end); the linear interp is host-owned (the
      // device's 9 window weights are runtime inputs, `rop6-scroll-window-values`).
      const target = scrollT > 0 && scrollTo >= 0 ? scrollTo : sel;
      const rest = rop6SummaryRestX0(target, rows.length);
      const x0 = scrollT > 0
        ? scrollFrom + ((rest - scrollFrom) * (ROP6_SUMMARY_SCROLL_FRAMES - scrollT)) / ROP6_SUMMARY_SCROLL_FRAMES
        : rest;
      const items = [];
      for (let i = w.first; i <= w.last; i += 1) {
        items.push({
          index: i, row: rows[i], imageSet: imgOf(rows[i]),
          x: x0 + ROP6_SUMMARY_RECTS.cutin.w / 2 + (i - w.first) * ROP6_SUMMARY_STRIP_STEP,
          scale: i === sel ? 100 : 20, // `cmp; ite ne; movw #0x14/#0x64` @0x15747c-84
        });
      }
      return { items, x0, first: w.first, last: w.last };
    },
  };
  return api;
}

