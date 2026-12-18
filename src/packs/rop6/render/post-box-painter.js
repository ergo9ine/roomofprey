// PostboxMenu paint plan (gameui form 27, art set 244).
//
// Kind-4 tails from blob 1_26.bin (skin/close/receive-all/row/cash BGs on
// set 244, imageSetNo 313). Set 244 ships staged sprite/image assets, so
// sprite ops emit real art descriptors (and attach pixels when `opts.art` is
// provided). Texts: title SET_07 row 79, bottom row 80, empty row 81; rows
// name/count/days + receive title row 86; both cash areas show bridge cash.

import { ROP6_POSTBOX_SET_ID } from '../ui/post-box.js';

function rectOf(elements, name, origin) {
  const el = elements.find((e) => e.name === name);
  if (!el) return null;
  const ox = origin && Number.isInteger(origin.x) ? origin.x : 0;
  const oy = origin && Number.isInteger(origin.y) ? origin.y : 0;
  return { x: el.rect.x + ox, y: el.rect.y + oy, w: el.rect.w, h: el.rect.h };
}

function makePostboxSpriteOp(renderCtx, name, set, frame, extra = {}) {
  const rect = rectOf(renderCtx.elements, name, renderCtx.origin);
  if (!rect) return null;
  const op = { op: 'sprite', screen: 'postbox', name, rect, set, frame, art: 'real', ...extra };
  if (renderCtx.art) {
    const got = renderCtx.art.get(set, frame);
    if (got) op.pixels = got.pixels;
    else op.art = 'stand-in';
  }
  return op;
}

// Steady slot 1 on every kind-4 record (appear slot0/data+1 settles to
// slot1/data at Show+45 ticks — native postbox_default: skin data0,
// close data3, cash BG data18, all cut0 alpha255).
const SKIN = {
  m_sgFormSkin: [ROP6_POSTBOX_SET_ID, 1],
  m_sgCloseBtn: [ROP6_POSTBOX_SET_ID, 1],
  m_sgReceiveAllBtn: [ROP6_POSTBOX_SET_ID, 1],
  m_sgCashPointBG_0: [ROP6_POSTBOX_SET_ID, 1],
};

/** [P6-UI-26] Footer ink over the dark charcoal plate: the native
 *  bottom-panel glyph fill is white (0xffffffff, SetFontInColor rest
 *  default; the muted-blue stand-in read as a colour mismatch). */
export const ROP6_POSTBOX_MUTED_INK = '#ffffff';

/** [P6-UI-26 wave-4b] `m_pnlEmptyTextArea` sits on the light cream parchment
 *  (`#eceae4`-ish), not the dark plate: the shared light ink above measures
 *  under 2:1 there. A dark charcoal ink restores >8:1 contrast for
 *  `"우편함이 비어 있습니다."`. */
export const ROP6_POSTBOX_EMPTY_INK = '#262b30';
export const ROP6_POSTBOX_EMPTY_BG = '#eceae4';

function pushPostboxHeadTextOps(ops, elements, origin, texts) {
  // Blob/draw order: title (@252) and bottom (@284) precede the empty/list
  // block (@516/@812); the cash area (@928) follows it (pushed separately).
  // Device EFont styles (postbox_default): title slot0 align0x11 white
  // glyph fill, outline #f2eee4; bottom slot1 align0x12 white, outline
  // #c3bcb2. `shadow` carries the outline ink for the host stroke pass.
  const head = [
    ['m_pnlTitleTextArea', texts.title ?? '', '#ffffff', 0, 0x11, 0xfff2eee4],
    ['m_pnlBottomTextArea', texts.bottom ?? '', ROP6_POSTBOX_MUTED_INK, 1, 0x12, 0xffc3bcb2],
  ];
  for (const [name, text, fill, fontSlot, alignMode, shadow] of head) {
    const rect = rectOf(elements, name, origin);
    if (!rect) continue;
    ops.push({ op: 'text', screen: 'postbox', name, rect, text, fill, fontSlot, alignMode, shadow });
  }
}

function pushPostboxCashTextOp(ops, elements, origin, screen) {
  const rect = rectOf(elements, 'm_pnlCashPointArea_0', origin);
  if (!rect) return;
  ops.push({ op: 'text', screen: 'postbox', name: 'm_pnlCashPointArea_0', rect, text: screen.cash ?? '0', fill: '#ffffff' });
}

export function planRoP6PostboxMenu(screen, opts = {}) {
  const { art = null, texts = {} } = opts;
  const elements = screen.elements;
  const origin = screen.origin ?? { x: 0, y: 0 };
  const renderCtx = { elements, origin, art };
  const ops = [];
  // Genuine form-27 veil (`FillAlphaRect @0x1a057c`): black at fade
  // percent 72 on the settled-open frame (native postbox_default rect
  // alpha 184/255).
  ops.push({ op: 'bg', screen: 'postbox', rect: { x: 0, y: 0, w: 1280, h: 768 }, fill: '#000000', alpha: 72 });
  // [P6-UI-26] PostboxMenu::OnConstruct @0x16bd42 Show(0)s the receive-all
  // sprite when the pending post count is 0 — never blit `"선물"` under the
  // duplicate `🔑 0` pill.
  const receiveAllHidden = screen.empty === true || screen.rows.length === 0;
  for (const [name, pair] of Object.entries(SKIN)) {
    if (name === 'm_sgReceiveAllBtn' && receiveAllHidden) continue;
    const op = makePostboxSpriteOp(renderCtx, name, pair[0], pair[1]);
    if (op) ops.push(op);
  }
  pushPostboxHeadTextOps(ops, elements, origin, texts);
  if (screen.rows.length === 0) {
    const rect = rectOf(elements, 'm_pnlEmptyTextArea', origin);
    if (rect) {
      // Native: slot1 align0x12, outline #363226 (the dark legible ink
      // stays for the cream parchment; the outline ink matches device).
      ops.push({
        op: 'text', screen: 'postbox', name: 'm_pnlEmptyTextArea', rect,
        text: texts.empty ?? '', fill: ROP6_POSTBOX_EMPTY_INK,
        fontSlot: 1, alignMode: 0x12, shadow: 0xff363226,
      });
    }
  } else {
    const baseRect = rectOf(elements, 'm_pnlListItemBase', origin) || rectOf(elements, 'm_sgListItem_BG', origin);
    const rowPitch = baseRect && baseRect.h > 0 ? baseRect.h : 78;
    const baseOx = origin && Number.isInteger(origin.x) ? origin.x : 0;
    const baseOy = origin && Number.isInteger(origin.y) ? origin.y : 0;
    screen.rows.forEach((row, i) => {
      const rowOrigin = { x: baseOx, y: baseOy + i * rowPitch };
      const rowCtx = { elements, origin: rowOrigin, art };
      const bgOp = makePostboxSpriteOp(rowCtx, 'm_sgListItem_BG', ROP6_POSTBOX_SET_ID, 1, { row: i });
      if (bgOp) ops.push(bgOp);
      const recvOp = makePostboxSpriteOp(rowCtx, 'm_sgListItem_ReceiveBtn', ROP6_POSTBOX_SET_ID, 1, { row: i });
      if (recvOp) ops.push(recvOp);
      // Row areas: Text (name) + Date (days-left); the receive button
      // label is art (no text area in blob 1_26.bin).
      const areas = [
        ['m_pnlListItem_Text', row.name ?? '', '#ffffff'],
        ['m_pnlListItem_Date', row.days ?? '', ROP6_POSTBOX_MUTED_INK],
      ];
      for (const [name, text, fill] of areas) {
        const rect = rectOf(elements, name, rowOrigin);
        if (!rect) continue;
        ops.push({ op: 'text', screen: 'postbox', name, rect, text, fill, row: i });
      }
    });
  }
  pushPostboxCashTextOp(ops, elements, origin, screen);
  for (const name of screen.visible) {
    if (name === 'm_pnlTouch_ReceiveAllBtn' && receiveAllHidden) continue;
    const rect = rectOf(elements, name, origin);
    if (!rect) continue;
    // Debug-only hit rects: native chrome never paints the cyan `#7fb2d9`
    // outline (P6-UI-18/26); the live painter filters these by `debug`.
    ops.push({ op: 'twin', screen: 'postbox', name, rect, fill: 'transparent', edge: null, debug: true });
  }
  return ops;
}
