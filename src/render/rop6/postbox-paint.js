// PostboxMenu paint plan (gameui form 27, art set 244).
//
// Kind-4 tails from blob 1_26.bin (skin/close/receive-all/row/cash BGs on
// set 244). Set 244 ships no pixels in the staged tree, so every sprite is
// a flagged stand-in with the exact device set/frame. Texts: title SET_07
// row 79, bottom row 80, empty row 81 (all content-matched, flagged; the
// device reads store cells @0x16bbcc etc.); rows (when the bridge ever
// lists any) name/count/days + receive title row 86; both cash areas show
// the bridge cash (area-1 split unmapped). Title color 0xffe4eef2
// @0x16bb92-aa.

import { ROP6_POSTBOX_SET_ID } from '../../ui/rop6/postbox.js';

const TWIN_FILL = 'rgba(120,200,255,0.10)';
const TWIN_EDGE = 'rgba(120,200,255,0.55)';
// Footer-strip elements are authored absolute; everything else rides the
// popup-frame origin (EB form-37 precedent).
const ABSOLUTE = new Set([
  'm_sgCashPointBG_0', 'm_sgCashPointBG_1', 'm_pnlCashPointArea_0', 'm_pnlCashPointArea_1',
]);

function rectOf(elements, name, origin) {
  const el = elements.find((e) => e.name === name);
  if (!el) return null;
  if (ABSOLUTE.has(name)) return { ...el.rect };
  return { x: el.rect.x + origin.x, y: el.rect.y + origin.y, w: el.rect.w, h: el.rect.h };
}

const SKIN = {
  m_sgFormSkin: [ROP6_POSTBOX_SET_ID, 1],
  m_sgCloseBtn: [ROP6_POSTBOX_SET_ID, 4],
  m_sgReceiveAllBtn: [ROP6_POSTBOX_SET_ID, 8],
  m_sgCashPointBG_0: [ROP6_POSTBOX_SET_ID, 19],
  m_sgCashPointBG_1: [ROP6_POSTBOX_SET_ID, 19],
};

export function planRoP6PostboxMenu(screen, opts = {}) {
  const { texts = {} } = opts;
  const elements = screen.elements;
  const origin = screen.origin ?? { x: 640, y: 384 };
  const ops = [];
  ops.push({ op: 'bg', screen: 'postbox', rect: { x: 0, y: 0, w: 1280, h: 768 }, fill: '#101418' });
  for (const [name, pair] of Object.entries(SKIN)) {
    const rect = rectOf(elements, name, origin);
    if (!rect) continue;
    ops.push({ op: 'sprite', screen: 'postbox', name, rect, set: pair[0], frame: pair[1], art: 'stand-in' });
  }
  if (screen.rows.length === 0) {
    const rect = rectOf(elements, 'm_pnlEmptyTextArea', origin);
    if (rect) {
      ops.push({ op: 'text', screen: 'postbox', name: 'm_pnlEmptyTextArea', rect, text: texts.empty ?? '', fill: '#8a94a0' });
    }
  } else {
    screen.rows.forEach((row, i) => {
      const bg = rectOf(elements, 'm_sgListItem_BG', origin);
      if (bg) {
        ops.push({
          op: 'sprite', screen: 'postbox', name: 'm_sgListItem_BG', rect: bg,
          set: ROP6_POSTBOX_SET_ID, frame: 16, art: 'stand-in', row: i,
        });
      }
      // Row areas: Text (name) + Date (days-left); the receive button
      // label is art (no text area in blob 1_26.bin).
      const areas = [
        ['m_pnlListItem_Text', row.name ?? '', '#ffffff'],
        ['m_pnlListItem_Date', row.days ?? '', '#8a94a0'],
      ];
      for (const [name, text, fill] of areas) {
        const rect = rectOf(elements, name, origin);
        if (!rect) continue;
        ops.push({ op: 'text', screen: 'postbox', name, rect, text, fill, row: i });
      }
    });
  }
  const head = [
    ['m_pnlTitleTextArea', texts.title ?? '', '#e4eef2'],
    ['m_pnlBottomTextArea', texts.bottom ?? '', '#8a94a0'],
    ['m_pnlCashPointArea_0', screen.cash ?? '0', '#ffffff'],
    ['m_pnlCashPointArea_1', screen.cash ?? '0', '#ffffff'],
  ];
  for (const [name, text, fill] of head) {
    const rect = rectOf(elements, name, origin);
    if (!rect) continue;
    ops.push({ op: 'text', screen: 'postbox', name, rect, text, fill });
  }
  for (const name of screen.visible) {
    const rect = rectOf(elements, name, origin);
    if (!rect) continue;
    ops.push({ op: 'twin', screen: 'postbox', name, rect, fill: TWIN_FILL, edge: TWIN_EDGE });
  }
  return ops;
}
