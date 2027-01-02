// @ts-check
/* RoP2 (game pack 2) ACQUISITION POPUP draw-plan (EventMgr_setEvtPopup
 *  types 0..3: item / character / keyword / profile). Pure: returns ordered
 *  draw ops; the host owns stacking (after room/screen-effect, before bottom
 *  UI — EventMgr_Render 0x3fcf8/0x3fd04) and dismissal. Spec:
 *  .analysis/rop2/spec-port/popups.md; every value cited to
 *  assets/guest/libroomofprey2.arm32.
 *
 * ANCHOR DECISION (the open Gbm-flag question for 9 and 0x12):
 *  resolved against the PROVEN RoP1 anchor table src/render/anchors.js:19 —
 *  GM_CalcAnchor/DM_CalcAnchor read ONLY bits 0x10 (centre-X), 0x20
 *  (right-X), 0x02 (centre-Y), 0x04 (bottom-Y) of the flag word; the other
 *  bits (0x01/0x08) are DM_DrawImage mode/blend bits, NOT anchor bits.
 *  Therefore: flag 9 (0b1001 — no anchor bit set) = TOP-LEFT; flag 0x12
 *  (0x10|0x02) = CENTRE/CENTRE. This is exactly how RoP1's
 *  src/render/native-acquisition.js paints the SAME popup family (type-0
 *  icon at (79,148) anchor 0x12, types 1/2 at (73,143) anchor 9) under the
 *  shipped-and-proven pipeline, and how RoP2's own menu.js covers use 9 at
 *  (0,0) / 0x24 at (240,400) — both corners of the notebook frame. A wrong
 *  decode here would shift each icon by its own width/height; the centre-X
 *  reading of 0x12 keeps the 19x16 item icon (68..87) inside the 240-wide
 *  frame symmetric about x=77, which the band layout demands.
 *
 * Native sources:
 *  - `EventMgr_setEvtPopup 0x39da8`: x=+0x0a 0, y=+0x0c = CY-0x32 = 150
 *    (0x39e04 sub #0x32); type +0x16, id +0x17, param +0x18; isNtPopup =
 *    type<=3 (0x397bc). closeEvtPopup 0x39780 (-1s).
 *  - `EventMgr_drawEvtPopup 0x39f58`: frame = drawPopupFrame_XYWH(0, 150,
 *    W=240, h=0x32=50, style 1) (0x39f98 mov r3,#0x32) + alpha 0x50 from
 *    EventMgr_Render 0x3fd04. Type jump table base 0x39fb4.
 *  - type 0 (0x3a128): ItemData_DrawItemIcon -> Gbm_DrawGbmImg(_cItemImage
 *    i/IMG_I, frame = (u8)+0x18, x = CX-0x2b = 77, y = 150+0x13 = 169, flag
 *    0x12). Subject = item name (CSV 2 d/DI_2 col 6).
 *  - type 1 (0x3a16c): i/IMG_GUI frame 0x0b at (CX-0x30 = 72, 150+0x0f =
 *    165) flag 9. Subject = char name (CSV 0 col 5).
 *  - type 2 (0x3a0dc): i/IMG_CMENU frame 0x0f at (72, 165) flag 9. Subject =
 *    keyword 'subject' (CSV 6 col 5).
 *  - type 3 (0x39fc4/0x3a1b8): same icon as type 1 + THREE left strings at
 *    y=161: char name (profileId/10 via smull 0x66666667>>2) at CX-0x14=100,
 *    ':' (rodata 0x85ce8) at CX+0x0e=134, profile subject (CSV 1 col 2 's0')
 *    at CX+0x14=140.
 *  - common tail 0x3a024-0x3a0d8: HF_SetColor(0xe8ad4a) subject via
 *    ItemData_DrawText at (CX-0x14=100, 150+0x0b=161) LEFT (HF_DrawText3
 *    mode 0 @0x55eec); HF_SetColor(0x00ffffff) + HF_DrawText3
 *    (Text_getText(bank 1 = t/T_GM, 0x12+type), 100, 150+0x1b=177).
 *  - `EventMgr_drawDnArrow 0x39ec4` at (W-0x35=187, 150+0x24=186):
 *    Gbm_DrawGbmImg(GUI, 0x0e, x+4, y, 9) then (GUI, 0x0d, x, y, 9), drawn
 *    ONLY while MainFrame[0] % 10 <= 4 (0x39efc `cmp r2,#4 / bgt skip`) —
 *    visibility blink, NOT RoP1's %6==1 y-jitter.
 */
import { applyAnchor } from '../../../../platform/primitives/anchors.js';
import { blitRop2Image } from './rop2-draw.js';
import { ROP2_POPUP_BANDS, paintRoP2PopupFrameStyle1 } from './title.js';

/** The four blocking popup types (EventMgr_setEvtPopup 0x39da8 +
 *  drawEvtPopup type table 0x39fb4; t/T_GM ids 18..21 confirm the order). */
export const ROP2_ACQ_TYPES = Object.freeze({ 0: 'item', 1: 'character', 2: 'keyword', 3: 'profile' });

/** ONE frozen acquisition table. */
export const ROP2_ACQ = Object.freeze({
  frame: Object.freeze({
    x: 0, y: 150, w: 240, h: 50, style: 1, alphaPct: 0x50, // setEvtPopup 0x39e08 (CY-0x32) / drawEvtPopup 0x39f98 (#0x32) / EventMgr_Render 0x3fd04 (#0x50)
    bands: ROP2_POPUP_BANDS, // drawPopupFrame_XYWH style 1 0x62618
  }),
  subject: Object.freeze({ x: 100, y: 161, color: '#e8ad4a', mode: 'left' }), // 0x3a028 ldr 0xe8ad4a / 0x3a050 sub r1,#0x14, add r2,r8,#0xb; HF_DrawText3 align 0 (0x55eec)
  message: Object.freeze({ x: 100, y: 177, color: '#ffffff', mode: 'left', bank: 't/T_GM', idBase: 0x12 }), // 0x3a068 mvn #0xff000000 / 0x3a0a8 add r2,r8,#0x1b / id = 0x12+type
  icons: Object.freeze({
    item: Object.freeze({ bank: 'I', frame: 'param(itemId)', x: 77, y: 169, anchor: 0x12 }), // type 0 0x3a134: CX-0x2b / +0x13 / flag 0x12 CENTRE
    character: Object.freeze({ bank: 'GUI', frame: 0x0b, x: 72, y: 165, anchor: 9 }), // type 1 0x3a16c: CX-0x30 / +0x0f / flag 9 TOP-LEFT
    keyword: Object.freeze({ bank: 'CMENU', frame: 0x0f, x: 72, y: 165, anchor: 9 }), // type 2 0x3a0e0 mov r1,#0xf
    profile: Object.freeze({ bank: 'GUI', frame: 0x0b, x: 72, y: 165, anchor: 9 }), // type 3 icon = type 1
  }),
  profileStrings: Object.freeze({
    charNameX: 100, colonX: 134, subjectX: 140, y: 161, divider: ':', // 0x39fe8..0x3a018: CX±0x14 / CX+0x0e; /10 = smull 0x66666667 asr#2
    charDivisor: 10,
  }),
  arrow: Object.freeze({
    bank: 'GUI', x: 187, y: 186, anchor: 9, // 0x3a0d0 sub r2,#0x35 (W-53) / add r2,r8,#0x24
    glowChild: 0x0e, glowDx: 4, baseChild: 0x0d, // drawDnArrow 0x39f0c..0x39f34: frame 0xe at x+4 then frame 0xd at x
    blinkMod: 10, blinkVisibleMax: 4, // 0x39efc: draw while counter%10 <= 4
  }),
  /* Numeric raster bindings (public/assets2/manifest.json, NUMERIC only):
     i/IMG_GUI[11]=11x15 (icon), [13]=13x7 (arrow base), [14]=5x3 (arrow
     glow); i/IMG_CMENU[15]=13x17; i/IMG_I icons 19x16 (137 children). */
  sizes: Object.freeze({
    gui11: Object.freeze({ w: 11, h: 15 }),
    gui13: Object.freeze({ w: 13, h: 7 }),
    gui14: Object.freeze({ w: 5, h: 3 }),
    cmenu15: Object.freeze({ w: 13, h: 17 }),
    itemIcon: Object.freeze({ w: 19, h: 16 }),
  }),
  messageIds: Object.freeze({ item: 18, character: 19, keyword: 20, profile: 21 }), // t/T_GM: 아이템입수 / 캐릭터 갱신 / 키워드 입수 / 프로필 입수
});

/**
 * @typedef {object} AcquisitionPopup
 * @property {number} type
 * @property {number} [itemId]
 * @property {number} [characterRow]
 * @property {number} [keywordId]
 * @property {number} [profileId]
 */

/** Re-derive ROP2_ACQ geometry from live LCD dimensions (returns the pinned
 *  240x400 constant identically at default size).
 * @param {number} [lcdW]
 * @param {number} [lcdH]
 */
export function rop2AcqGeom(lcdW = 240, lcdH = 400) {
  const w = lcdW | 0;
  const h = lcdH | 0;
  if (w === 240 && h === 400) return ROP2_ACQ;
  const cx = w >> 1;
  const top = (h >> 1) - 0x32;
  return Object.freeze({
    ...ROP2_ACQ,
    frame: Object.freeze({ ...ROP2_ACQ.frame, x: 0, y: top, w, h: 50 }),
    subject: Object.freeze({ ...ROP2_ACQ.subject, x: cx - 0x14, y: top + 0x0b }),
    message: Object.freeze({ ...ROP2_ACQ.message, x: cx - 0x14, y: top + 0x1b }),
    icons: Object.freeze({
      item: Object.freeze({ ...ROP2_ACQ.icons.item, x: cx - 0x2b, y: top + 0x13 }),
      character: Object.freeze({ ...ROP2_ACQ.icons.character, x: cx - 0x30, y: top + 0x0f }),
      keyword: Object.freeze({ ...ROP2_ACQ.icons.keyword, x: cx - 0x30, y: top + 0x0f }),
      profile: Object.freeze({ ...ROP2_ACQ.icons.profile, x: cx - 0x30, y: top + 0x0f }),
    }),
    profileStrings: Object.freeze({
      ...ROP2_ACQ.profileStrings,
      charNameX: cx - 0x14,
      colonX: cx + 0x0e,
      subjectX: cx + 0x14,
      y: top + 0x0b,
    }),
    arrow: Object.freeze({ ...ROP2_ACQ.arrow, x: w - 0x35, y: top + 0x24 }),
  });
}

/* --------------------------------------------------------------- helpers */

/** @param {any} list @param {any} id @returns {any} */
function findById(list, id) {
  if (!Array.isArray(list)) return null;
  return list.find((e) => e && e.id === id) ?? null;
}

/** Resolve the popup's display text pieces from the content index (accepts
 *  the loadRoP2Content shape with *ById maps or raw arrays). profileId/10 is
 *  the native smull magic — integer division (0x39ff8..0x3a018).
 * @param {AcquisitionPopup} popup
 * @param {Record<string, any>} [content]
 * @returns {{subject: string, message: string, subject2?: string, subject3?: string, charRow?: number}}
 */
export function rop2AcquisitionText(popup, content = {}) {
  const type = popup?.type;
  const resolvers = {
    item: acqResolver(content, 'itemById', 'items'),
    character: acqResolver(content, 'charById', 'chars'),
    keyword: acqResolver(content, 'keywordById', 'keywords'),
    profile: acqResolver(content, 'profileById', 'profiles'),
  };
  const bank = content.textBanks?.['t/T_GM']?.entries ?? content.textBanks?.['t/T_GM'] ?? [];
  const message = bank[ROP2_ACQ.message.idBase + type]; // HF_DrawText3(Text_getText(1, 0x12+type)) @0x3a0a8
  if (typeof message !== 'string' || message.length === 0) throw new Error(`rop2 acquisition: missing t/T_GM[${ROP2_ACQ.message.idBase + type}]`);
  return acqSubjectForType(type, popup, resolvers, message);
}

/** Content resolver for one popup kind: the *ById map/function when present,
 *  else a by-id scan over the raw list.
 * @param {Record<string, any>} content
 * @param {string} key
 * @param {string} listKey
 * @returns {any}
 */
function acqResolver(content, key, listKey) {
  /** @param {any} id @returns {any} */
  const byId = (id) => findById(content[listKey], id);
  return content[key] ?? byId;
}

/** Resolve one entry through a *ById function or plain id map.
 * @param {any} resolver
 * @param {any} id
 * @returns {any}
 */
function acqLookup(resolver, id) {
  return typeof resolver === 'function' ? resolver(id) : resolver?.[id];
}

/** Per-type subject resolution (types 0..3 arm of rop2AcquisitionText).
 * @param {number} type
 * @param {AcquisitionPopup} popup
 * @param {{item: any, character: any, keyword: any, profile: any}} resolvers
 * @param {string} message
 * @returns {{subject: string, message: string, subject2?: string, subject3?: string, charRow?: number}}
 */
function acqSubjectForType(type, popup, resolvers, message) {
  switch (type) {
    case 0: {
      const it = acqLookup(resolvers.item, popup.itemId);
      if (!it?.name) throw new Error(`rop2 acquisition: item ${popup.itemId} has no name`);
      return { subject: it.name, message };
    }
    case 1: {
      const ch = acqLookup(resolvers.character, popup.characterRow);
      if (!ch?.name) throw new Error(`rop2 acquisition: char row ${popup.characterRow} has no name`);
      return { subject: ch.name, message };
    }
    case 2: {
      const kw = acqLookup(resolvers.keyword, popup.keywordId);
      if (!kw?.subject) throw new Error(`rop2 acquisition: keyword ${popup.keywordId} has no subject`);
      return { subject: kw.subject, message };
    }
    case 3: {
      const pr = acqLookup(resolvers.profile, popup.profileId);
      if (!pr?.subject) throw new Error(`rop2 acquisition: profile ${popup.profileId} has no subject`);
      const charRow = Math.floor(/** @type {number} */ (popup.profileId) / ROP2_ACQ.profileStrings.charDivisor); // smull 0x66666667 asr #2
      const ch = acqLookup(resolvers.character, charRow);
      if (!ch?.name) throw new Error(`rop2 acquisition: profile ${popup.profileId} char row ${charRow} has no name`);
      return { subject: ch.name, subject2: ROP2_ACQ.profileStrings.divider, subject3: pr.subject, message, charRow };
    }
    default:
      throw new RangeError(`rop2 acquisition: bad popup type ${type}`);
  }
}

/* ------------------------------------------------------------- draw plan */

/** @param {boolean} cond @param {string} msg @returns {void} */
function requirePlan(cond, msg) {
  if (!cond) throw new Error(`rop2 acquisition plan: ${msg}`);
}

/** Ordered ops for one acquisition popup frame (EventMgr_drawEvtPopup
 *  0x39f58 order: frame bands -> icon -> gold subject -> white message ->
 *  arrow (blink-gated)). `popup`: {type:0..3, itemId|characterRow|keywordId
 *  |profileId}; `frameCounter` = MainFrame[0].
 * @param {AcquisitionPopup} popup
 * @param {Record<string, any>} [content]
 * @param {number} [frameCounter]
 * @param {{lcdW?: number, lcdH?: number}} lcdW
 * @returns {Record<string, any>}
 */
export function describeRoP2AcquisitionDraw(popup, content = {}, frameCounter = 0, { lcdW = 240, lcdH = 400 } = {}) {
  requirePlan(popup && Number.isInteger(popup.type) && popup.type >= 0 && popup.type <= 3, `bad popup ${JSON.stringify(popup)}`);
  const type = popup.type;
  const t = rop2AcqGeom(lcdW, lcdH);
  const texts = rop2AcquisitionText(popup, content);
  const draws = /** @type {Array<Record<string, any>>} */ ([{ kind: 'popup-frame', ...t.frame }]);
  const icon = acqIconFor(type, t, popup);
  requirePlan(Number.isInteger(icon.child) && /** @type {number} */ (icon.child) >= 0, `bad ${(/** @type {Record<number, string>} */ (ROP2_ACQ_TYPES))[type]} icon frame ${icon.child}`);
  draws.push({ kind: 'icon', bank: icon.bank, child: icon.child, x: icon.x, y: icon.y, anchor: icon.anchor });
  if (type === 3) {
    const ps = t.profileStrings;
    draws.push({ kind: 'text', x: ps.charNameX, y: ps.y, text: texts.subject, color: t.subject.color, mode: 'left' }); // 0x3a1d0 ItemData_DrawText x=100
    draws.push({ kind: 'text', x: ps.colonX, y: ps.y, text: ps.divider, color: t.subject.color, mode: 'left' }); // ':' rodata 0x85ce8
    draws.push({ kind: 'text', x: ps.subjectX, y: ps.y, text: texts.subject3, color: t.subject.color, mode: 'left' });
  } else {
    draws.push({ kind: 'text', x: t.subject.x, y: t.subject.y, text: texts.subject, color: t.subject.color, mode: 'left' }); // 0x3a050-0x3a05c
  }
  draws.push({ kind: 'text', x: t.message.x, y: t.message.y, text: texts.message, color: t.message.color, mode: 'left' }); // 0x3a068-0x3a0c0
  const blink = ((frameCounter % t.arrow.blinkMod) + t.arrow.blinkMod) % t.arrow.blinkMod;
  if (blink <= t.arrow.blinkVisibleMax) { // 0x39efc: remainder > 4 draws NOTHING
    draws.push({ kind: 'arrow', bank: t.arrow.bank, child: t.arrow.glowChild, x: t.arrow.x + t.arrow.glowDx, y: t.arrow.y, anchor: t.arrow.anchor }); // 0x39f0c..0x39f14 (0xe at x+4 FIRST)
    draws.push({ kind: 'arrow', bank: t.arrow.bank, child: t.arrow.baseChild, x: t.arrow.x, y: t.arrow.y, anchor: t.arrow.anchor }); // 0x39f34 (0xd at x)
  }
  return { kind: 'rop2-acquisition', type, typeKey: (/** @type {Record<number, string>} */ (ROP2_ACQ_TYPES))[type], arrowVisible: blink <= t.arrow.blinkVisibleMax, draws };
}

/* --------------------------------------------------------------- validate */

/** Icon geometry per popup type (lifted out of describeRoP2AcquisitionDraw).
 * @param {number} type
 * @param {ReturnType<typeof rop2AcqGeom>} t
 * @param {AcquisitionPopup} popup
 * @returns {{bank: string, frame?: number | string, x: number, y: number, anchor: number, child: number | undefined}}
 */
function acqIconFor(type, t, popup) {
  if (type === 0) return { ...t.icons.item, child: popup.itemId };
  if (type === 2) return { ...t.icons.keyword, child: t.icons.keyword.frame };
  return { ...t.icons[type === 1 ? 'character' : 'profile'], child: t.icons.character.frame };
}

/** Fail-closed art binding: every raster this popup type draws must exist at
 *  the manifest-pinned size. A wrong/missing binding THROWS.
 * @param {Record<string, any>} ops
 * @param {Record<string, any>} [assets]
 * @returns {boolean}
 */
export function validateRoP2AcquisitionAssets(ops, assets = {}) {
  const missing = /** @type {string[]} */ ([]);
  /** @param {string} bank @param {number} child @param {{w: number, h: number}} size @param {string} label */
  const check = (bank, child, size, label) => {
    const img = assets.banks?.[bank]?.[child];
    if (!img) missing.push(`${bank}[${child}] (${label})`);
    else if (size && (img.width !== size.w || img.height !== size.h)) missing.push(`${bank}[${child}] ${img.width}x${img.height} != ${size.w}x${size.h} (${label})`);
  };
  const type = ops.type;
  if (type === 0) check('I', ops.draws.find((/** @type {(d: any) => boolean} */ ((d) => d.kind === 'icon'))).child, ROP2_ACQ.sizes.itemIcon, 'item icon');
  if (type === 1 || type === 3) check('GUI', 11, ROP2_ACQ.sizes.gui11, 'char icon');
  if (type === 2) check('CMENU', 15, ROP2_ACQ.sizes.cmenu15, 'keyword icon');
  check('GUI', 13, ROP2_ACQ.sizes.gui13, 'arrow base');
  check('GUI', 14, ROP2_ACQ.sizes.gui14, 'arrow glow');
  if (missing.length) throw new Error(`rop2 acquisition art unavailable: ${missing.join(', ')}`);
  return true;
}

/* ------------------------------------------------------------------ paint */

/** Replay the plan on a 2D context. Icon/arrow anchors go through the SAME
 *  applyAnchor the menu painter uses — 9 top-left, 0x12 centre (see the
 *  anchor decision block at the top of this file).
 * @param {Record<string, any>} ctx
 * @param {Record<string, any>} ops
 * @param {Record<string, any>} [assets]
 * @returns {Record<string, any>}
 */
export function paintRoP2Acquisition(ctx, ops, assets = {}) {
  validateRoP2AcquisitionAssets(ops, assets);
  ctx.save();
  const audit = [];
  let penColor = null;
  for (const d of ops.draws) {
    switch (d.kind) {
      case 'popup-frame':
        paintRoP2PopupFrameStyle1(ctx, d);
        audit.push({ kind: 'popup-frame' });
        break;
      case 'icon': {
        const img = assets.banks[d.bank][d.child];
        const [x, y] = applyAnchor(d.x, d.y, img.width, img.height, d.anchor);
        blitRop2Image(ctx, img, Math.round(x), Math.round(y));
        audit.push({ kind: 'icon', bank: d.bank, child: d.child, box: [Math.round(x), Math.round(y), img.width, img.height] });
        break;
      }
      case 'arrow': {
        const img = assets.banks[d.bank][d.child];
        const [x, y] = applyAnchor(d.x, d.y, img.width, img.height, d.anchor);
        blitRop2Image(ctx, img, Math.round(x), Math.round(y));
        audit.push({ kind: 'arrow', child: d.child, box: [Math.round(x), Math.round(y), img.width, img.height] });
        break;
      }
      case 'text': {
        const font = assets.font;
        penColor = d.color;
        if (font?.layout && font?.drawPage) {
          const laid = font.layout(d.text, { font: font.font, width: 1000, maxLines: 99, lineHeight: 16, defaultColor: d.color });
          const page = laid?.pages?.[0];
          if (page) font.drawPage(ctx, font.font, page, d.x, d.y, { lineHeight: 16 });
        } else {
          ctx.fillStyle = d.color;
          ctx.textBaseline = 'top';
          ctx.fillText(d.text, d.x, d.y);
        }
        audit.push({ kind: 'text', x: d.x, y: d.y, text: d.text });
        break;
      }
      default:
        throw new Error(`rop2 acquisition paint: unknown op ${d.kind}`);
    }
  }
  ctx.restore();
  if (assets.pen && typeof assets.pen === 'object' && penColor) {
    assets.pen.color = penColor;
  }
  return {
    kind: ops.kind, type: ops.type, audit, penColor,
  };
}
