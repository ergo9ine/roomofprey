// PostboxMenu (gameui form 27): gift list, empty on the bridge.
//
// Guest: PostboxMenu::Create @0x16d07c (form id movs r1,#0x1b @0x16d09c);
// ClearPostItemList @0x16c120 @0x16d0ca then StartNetwork(38, giftbox/list)
// @0x16d130/@0x16d13a. Rows come from PostItemManager @0x16bed5 via
// AddPostItem @0x194d35; the port mirrors the T38 list elements. Per-row
// receive: m_sgListItem_ReceiveBtn__OnAction @0x16cacd: list-mode [0x23e]==0
// @0x16cadd, row idx [0x1ac] within the item vector @0x16cb34-56 ->
// StartNetwork(39, giftbox/receive) @0x16cb72/@0x16cb7c, busy [0x23d]=1
// @0x16cb82. Receive-all: m_sgReceiveAllBtn__OnAction @0x16bd69: busy==0
// @0x16bd76 -> StartNetwork(40, giftbox/receiveAll) @0x16bdec/@0x16bdf6.
// Close: m_sgCloseBtn__OnAction @0x16c621: busy==0 -> __Disapper @0x16c53c
// @0x16c628; CheckClose @0x16c88d invokes the Create-passed owner callback
// ([0x250] @0x16c8ae, blx @0x16c8ba), so close returns to the opener (hub). NetCBs
// @0x16c231/@0x16ce6d clear busy and refresh the list.
// The bridge serves gift_count 0 with an empty list, so the empty text
// (m_pnlEmptyTextArea__OnDraw @0x16bac1) shows. Title color 0xffe4eef2
// (@0x16bb92-aa); rows 79/80/81/86/87 are content-matched (the device reads
// store cells [store+0x13c] @0x16bbcc etc., whose join is unmapped, so every
// plan flags rowInferred). The two cash areas both show the bridge cash
// (area 1's split is unmapped: postbox-cash1-unmapped).

import { parseRoP6Form } from './forms.js';
import { rop6UiFormElements } from './binder.js';
import { getRoP6Text } from '../../game/rop6/tables.js';

export const ROP6_POSTBOX_FORM_ID = 27;
// Popup-frame origin (design = author + origin): the dialog is authored
// center-local (twins negative), the cash strip absolute -- EB's form-37
// precedent. The device-side anchor/SetFormPos join is unmapped:
// originInferred on every plan.
export const ROP6_POSTBOX_ORIGIN = Object.freeze({ x: 640, y: 384 });
export const ROP6_POSTBOX_SET_ID = 244;
export const ROP6_POSTBOX_TITLE_ROW = 79;
export const ROP6_POSTBOX_BOTTOM_ROW = 80;
export const ROP6_POSTBOX_EMPTY_ROW = 81;
export const ROP6_POSTBOX_RECEIVE_TITLE_ROW = 86;
export const ROP6_POSTBOX_RECEIVED_BODY_ROW = 87;

function dirOf(formBytes, infoBytes) {
  const form = parseRoP6Form(formBytes, { formIndex: ROP6_POSTBOX_FORM_ID - 1 });
  const elements = rop6UiFormElements(formBytes, infoBytes, form);
  const byName = new Map(elements.map((el) => [el.name, el]));
  return { form, elements, byName };
}

export function mountRoP6PostboxMenu(formBytes, infoBytes, opts = {}) {
  const { tables = null, list = [], cash = '0' } = opts;
  const { form, elements, byName } = dirOf(formBytes, infoBytes);
  void form;
  void tables;
  let busy = false;
  // Twins are authored hidden (0xc001) and Shown by __Init @0x16cf15; the
  // row-receive twin belongs to the scrolling list area (one twin in the
  // blob, reused per row -- the port hit-tests it against row 0's band and
  // refuses multi-row geometry by name: postbox-row-geometry).
  const shownTwins = new Set([
    'm_pnlTouch_CloseBtn',
    'm_pnlTouch_ReceiveAllBtn',
    ...(list.length > 0 ? ['m_pnlTouch_ListItem_ReceiveBtn'] : []),
  ]);
  // Popup-frame twins (EB form-37 precedent): design rect = author +
  // origin, reverse blob order, visible only (bit15 rule @0x10f2f4).
  const twins = [...shownTwins]
    .map((name) => byName.get(name))
    .filter(Boolean)
    .map((el) => ({
      name: el.name,
      offset: el.offset,
      rect: {
        x: el.rect.x + ROP6_POSTBOX_ORIGIN.x,
        y: el.rect.y + ROP6_POSTBOX_ORIGIN.y,
        w: el.rect.w,
        h: el.rect.h,
      },
    }))
    .sort((a, b) => b.offset - a.offset);

  function tap(x, y) {
    const out = { hit: null, row: null, button: null, intents: [] };
    const px = Math.trunc(x);
    const py = Math.trunc(y);
    const el = twins.find((t) => px >= t.rect.x && px < t.rect.x + t.rect.w && py >= t.rect.y && py < t.rect.y + t.rect.h);
    if (!el) return out;
    out.hit = el.name;
    out.rect = { ...el.rect };
    if (el.name === 'm_pnlTouch_ListItem_ReceiveBtn') {
      out.button = 'receive';
      out.row = 0;
      if (busy || list.length === 0) return out;
      out.intents.push({ type: 'postbox-receive', row: 0, id: list[0]?.id ?? 0, task: 39 });
      return out;
    }
    if (el.name === 'm_pnlTouch_ReceiveAllBtn') {
      out.button = 'receive-all';
      if (!busy) out.intents.push({ type: 'postbox-receive-all', task: 40 });
      return out;
    }
    if (el.name === 'm_pnlTouch_CloseBtn') {
      out.button = 'close';
      if (!busy) out.intents.push({ type: 'postbox-close' });
      return out;
    }
    return out;
  }

  return {
    formId: ROP6_POSTBOX_FORM_ID,
    elements,
    origin: { ...ROP6_POSTBOX_ORIGIN },
    originInferred: 'center-convention',
    rows: list,
    cash,
    get busy() {
      return busy;
    },
    get visible() {
      return [...shownTwins];
    },
    get empty() {
      return list.length === 0;
    },
    tap,
    setBusy(v) {
      busy = !!v;
    },
  };
}

export function rop6PostboxTexts(tables) {
  const cell = (row) => {
    const s7 = tables.sheets.SET_07;
    return new DataView(s7.rows.buffer, s7.rows.byteOffset, s7.rows.byteLength).getUint32(
      row * s7.stride,
      true,
    );
  };
  return {
    title: getRoP6Text(tables, cell(ROP6_POSTBOX_TITLE_ROW)),
    bottom: getRoP6Text(tables, cell(ROP6_POSTBOX_BOTTOM_ROW)),
    empty: getRoP6Text(tables, cell(ROP6_POSTBOX_EMPTY_ROW)),
    receiveTitle: getRoP6Text(tables, cell(ROP6_POSTBOX_RECEIVE_TITLE_ROW)),
    receivedBody: getRoP6Text(tables, cell(ROP6_POSTBOX_RECEIVED_BODY_ROW)),
    rowInferred: 'content-match',
  };
}

export const ROP6_POSTBOX_REFUSALS = [
  { name: 'postbox-row-geometry', at: '0x16c8c5', via: '0x16c9c5' },
  { name: 'postbox-cash1-unmapped', at: '0x16cf15', via: 'form-27-areas' },
];
