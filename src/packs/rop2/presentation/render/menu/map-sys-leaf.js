// @ts-check
/* RoP2 menu — split module: map-sys-leaf.js. See ../menu.js facade for the full native-source notes. */

/**
 * @typedef {Record<string, any>} MenuDrawOp - one frozen draw-plan op.
 * @typedef {Record<string, any>} MenuPlan - a describeRoP2MenuDraw result.
 * @typedef {Record<string, any>} MenuAssets - banks/sprites/spriteImages/font surfaces for paintRoP2Menu.
 * @typedef {Record<string, any>} MenuContent - loadRoP2Content() catalog index.
 * @typedef {Record<string, any>} MenuSnapshot - session snapshot (inventory, mapId, gameFrameCount).
 * @typedef {Record<string, any>} MenuExtra - optional VM-side leaf state.
 * @typedef {Record<string, any>} MenuState - the live UI-model menu snapshot (open/tab/sel/...).
 */

import {
  ROP2_QUIT_CONFIRM,
  ROP2_SAVE_POPUP,
  ROP2_OPTMENU,
  ROP2_SYSMENU,
  rop2OptRowY,
  rop2LevelSegments,
  rop2OptValueText,
} from '../secondary.js';
import { OPTION_DEFAULTS } from '../../../domain/options.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../../domain/patches/policy.js';

import { rop2MenuText, hfAnchorX } from './element.js';
import { ROP2_LEAF_GEOMETRY, ROP2_MENU_LCD } from './geometry.js';
/* MiniMap_Render 0x495a8 — frame, title, 5 floor buttons precede
 *  GameMenu_drawCancel @0x497ec and MiniMap_checkTouchPoint @0x497f0/0x498e0;
 *  the room highlight @0x49894 + MAP sprite @0x498d8 follow touch (@0x497fc). */
const S12_R7_DECK_SCENES = new Set([95, 116, 122, 123, 124, 125, 145, 155]);

/**
 * @param {number} rawIdx
 * @param {MenuSnapshot} snap
 * @param {MenuExtra} extra
 * @param {any} policy
 * @returns {number}
 */
function resolvePatchedMiniMapIdx(rawIdx, snap, extra, policy) {
  const sid = Number.isInteger(extra.sceneId) ? extra.sceneId : (Number.isInteger(snap?.mapId) ? snap.mapId : null);
  const roomId = Number.isInteger(extra.roomId) ? extra.roomId : (Number.isInteger(extra.titleMapIdx) ? extra.titleMapIdx : null);
  let target = null;
  if (sid === 63) target = 26;
  else if (sid === 150) target = 28;
  else if (S12_R7_DECK_SCENES.has(sid) || (Number.isInteger(roomId) && roomId >= 40 && (rawIdx === 36 || (sid !== 108 && rawIdx < 40)))) target = 40;
  if (target !== null && rawIdx !== target
    && applyRoP2Patch(resolveRoP2PatchPolicy(policy), 'ROP2-B20', 'MiniMap:remap-mistagged-b7', { sceneId: sid, roomId, rawIdx, remappedIdx: target })) {
    return target;
  }
  return rawIdx;
}

/**
 * @param {MenuSnapshot} snap
 * @param {MenuExtra} [extra]
 * @returns {any}
 */
function resolveMiniMapState(snap, extra = {}) {
  const mp = ROP2_LEAF_GEOMETRY.map;
  const maxIdx = mp.rectX.length - 1;
  // _iMiniMapIdx = scene header byte 7 (Map_eventSceneInfo @0x5def0, s8).
  const baseIdx = Number.isInteger(extra.miniMapIdx) ? ((extra.miniMapIdx & 0xff) << 24) >> 24 : (Number.isInteger(snap?.mapId) ? snap.mapId : 0);
  const rawIdx = resolvePatchedMiniMapIdx(baseIdx, snap, extra, extra?.policy ?? snap?.policy);
  const miniMapIdx = Math.max(0, Math.min(maxIdx, rawIdx));
  let floor;
  if (Number.isInteger(extra.floor)) floor = Math.max(0, Math.min(5, extra.floor));
  else {
    floor = 5; // MiniMap_Render 0x49630..0x49674: first bound >= idx (the RAW byte), else 5
    for (let i = 0; i < mp.floors.length; i += 1) { if (mp.floors[i] >= rawIdx) { floor = i; break; } }
  }
  // _iMiniMapMot (MiniMap_OnMsgOpen @0x47064..0x47074): idx on floor 0, else
  // idx - bound[floor-1] - 1 — the SPR_MAP_%d action SP_drawSprite gets.
  const mot = floor === 0 ? rawIdx : (((rawIdx - mp.floors[Math.min(floor, 5) - 1] - 1) & 0xff) << 24) >> 24;
  return { mp, miniMapIdx, floor, mot, rawIdx };
}

/**
 * @param {MenuState} menu
 * @param {MenuSnapshot} snap
 * @param {MenuContent} content
 * @param {any} g
 * @param {MenuExtra} [extra]
 * @returns {MenuDrawOp[]}
 */
function mapLeafDraws(menu, snap, content, g, extra = {}) {
  /** @type {MenuDrawOp[]} */ const draws = [];
  const { mp, floor } = resolveMiniMapState(snap, extra);
  draws.push({ kind: 'popup-frame', ...mp.frame }); // drawPopupFrame_XYWH mode 1
  const titleIdx = Number.isInteger(extra.titleMapIdx) ? extra.titleMapIdx : (Number.isInteger(snap?.mapId) ? snap.mapId : 0);
  const title = content?.roomTitleByMap?.get(titleIdx)?.name ?? null;
  if (title) draws.push({ kind: 'text', text: title, x: g.map.titleX, y: g.map.titleY, anchor: 1, color: '#ffffff' }); // 0x496a8 white, 0x49700 ItemData_DrawTextAnchor anchor 1
  for (let k = 0; k < 5; k += 1) {
    const y = mp.buttons.y0 + mp.buttons.step * k; // 174, 191, 208, 225, 242
    const current = floor === k;
    draws.push({ kind: 'round-rect', x: mp.buttons.x, y, w: mp.buttons.w, h: mp.buttons.h, radius: mp.buttons.radius, alphaPct: mp.buttons.alphaPct, rgb: current ? mp.buttons.currentRect : mp.buttons.normalRect }); // 0x49780
    draws.push({ kind: 'text', text: rop2MenuText(content, mp.floorIds[k]), x: mp.buttons.labelX, y: y + mp.buttons.labelDy, anchor: mp.buttons.anchor, color: current ? mp.buttons.currentText : mp.buttons.normalText }); // 0x49794 T_GM[0x23+k], 0x497c8
  }
  return draws;
}

/**
 * @param {MenuState} menu
 * @param {MenuSnapshot} snap
 * @param {MenuContent} content
 * @param {any} g
 * @param {MenuExtra} [extra]
 * @returns {MenuDrawOp[]}
 */
function mapOverlayDraws(menu, snap, content, g, extra = {}) {
  /** @type {MenuDrawOp[]} */ const draws = [];
  const { mp, miniMapIdx, floor, mot } = resolveMiniMapState(snap, extra);
  if (extra.mapSprite === true && floor !== 5) {
    const i = miniMapIdx;
    draws.push({ kind: 'rect', x: mp.origin.x + (mp.rectX[i] ?? 0), y: mp.origin.y + (mp.rectY[i] ?? 0), w: mp.rectW[i] ?? 0, h: mp.rectH[i] ?? 0, rgb: mp.highlightRgb }); // 0x49894 DM_FillRectRGB (opaque, no alpha arg)
    draws.push({ kind: 'sprite-anchor', sprite: `MAP_${floor}`, action: Number.isInteger(extra.miniMapAction) ? extra.miniMapAction : mot, dir: 0, x: mp.origin.x, y: mp.origin.y, anchor: 0x12 }); // 0x498d8
  }
  return draws;
}

/* SysMenu 4-row leaf (SysMenu_Render @0x49be0; the port's historic name
 *  optLeafDraws is kept at the call site as sysLeafDraws — the old name is
 *  what hid the elem4/elem5 swap: this is the SYSTEM page (T_GM 14..17),
 *  not the OptMenu). */
/**
 * @param {MenuState} menu
 * @param {MenuContent} content
 * @param {any} g
 * @returns {MenuDrawOp[]}
 */
function sysLeafDraws(menu, content, g) {
  /** @type {MenuDrawOp[]} */ const draws = [];
  const labels = [g.tgm.returnToGame, g.tgm.save, g.tgm.help, g.tgm.quit]; // 0x49c3c mov r8,#0xe + Text_getText(1, 14+i)
  const rect = ROP2_SYSMENU.rect; // same sel-rect rule as OptMenu (154/140 h16 anchor 0x11, CENTRED on CX)
  const lab = ROP2_SYSMENU.label; // (CX, rowY+4), white / 0x4c4c4c, T_GM 14..17
  labels.forEach((id, r) => {
    const y = g.optRows.y0 + g.optRows.step * r;
    const selected = r === (menu.sel | 0);
    // Native draws a drawMenuSelRect pill behind EVERY row (SysMenu_Render
    // @0x49be0) — selected 154 wide, unselected 140 (0x49d18/0x49c74 mov r2
    // 0x9a/0x8c), x = LCD CX (0x49c54) with anchor 0x11 centring it.
    draws.push({ kind: 'opt-row', x: rect.x, y, w: selected ? rect.wSelected : rect.wUnselected, h: rect.h, anchor: rect.anchor, selected, alphaPct: 0x64 });
    draws.push({ kind: 'opt-label', x: lab.x, y: y + lab.dy, text: rop2MenuText(content, id), color: selected ? lab.colorSelected : lab.colorUnselected }); // 0x49ca8 add r2,#4 (NOT the char leaf's +2); 0x49d30 mvn white / unselected literal 0x4c4c4c @0x49dc0
  });
  return draws;
}

/* In-game 8-row OptMenu leaf (GameMenu_select elem 4 -> OptMenu_OnMsgOpen
 *  (1,0) @0x474bc/0x46d60). OptMenu_Render @0x49110 geometry through the
 *  pinned secondary plan (ROP2_OPTMENU: y0 134 = CY-0x42 @0x491d4, step 20
 *  @0x49354, T_SYS labels 2..9, selected/unselected widths 154/140 h 16
 *  anchor 0x11, level bar for row 3, CMENU 23/24 arrows on the selected row
 *  except row 7) but emitted as menu-native ops so the single menu painter
 *  owns the frame: 'opt-row' (a drawMenuSelRect pill behind EVERY row —
 *  selected 154 / unselected 140, like the sys leaf), 'opt-label' (centred
 *  HF text),
 *  'rect' (level segments), 'opt-arrow' (CMENU blits). `extra.optValues`
 *  carries the live _iOptionSel bytes (host: session.getRoP2Options());
 *  absent/invalid entries fall back to OPTION_DEFAULTS (setFirst @0x4681c).
 *  Row 7 (게임데이터관리) draws centred and widget-less; activating it
 *  opens the NetManage leaf (NetMenu state 4 @0x476ac). */
/**
 * @param {MenuState} menu
 * @param {MenuContent} content
 * @param {MenuExtra} [extra]
 * @returns {MenuDrawOp[]}
 */
function optMenuLeafDraws(menu, content, extra = {}) {
  /** @type {MenuDrawOp[]} */ const draws = [];
  const o = ROP2_OPTMENU;
  const sel = Math.max(0, Math.min(o.rows - 1, menu.sel | 0));
  const raw = Array.isArray(extra.optValues) ? extra.optValues : [];
  const values = Array.from({ length: o.rows }, (_, r) => {
    const v = raw[r];
    const max = o.max[r];
    const top = max > 0 ? max - 1 : 0;
    return Number.isInteger(v) && v >= 0 && v <= top ? v : OPTION_DEFAULTS[r];
  });
  const bank = content?.textBanks?.['t/T_SYS']?.entries ?? [];
  const labels = o.label.ids.map((id) => bank[id] ?? `?0:${id}?`);
  const strings = {
    on: bank[o.widgetIds.on] ?? 'ON',
    off: bank[o.widgetIds.off] ?? 'OFF',
    basic: bank[o.widgetIds.basic] ?? '',
    word: bank[o.widgetIds.word] ?? '',
  };
  for (let r = 0; r < o.rows; r += 1) {
    const s = r === sel;
    const rowY = rop2OptRowY(r);
    draws.push({ kind: 'opt-row', x: o.rect.x, y: rowY, w: s ? o.rect.wSelected : o.rect.wUnselected, h: o.rect.h, anchor: o.rect.anchor, selected: s, alphaPct: 0x64 });
    const color = s ? o.label.colorSelected : o.label.colorUnselected;
    draws.push({ kind: 'opt-label', x: r === o.zones.inertRow ? o.label.xRow7 : o.label.x, y: rowY + o.label.dy, text: String(labels[r] ?? ''), color });
    if (r === o.zones.inertRow) continue;
    if (r === 3) {
      for (const seg of rop2LevelSegments({ x: o.value.x, y: rowY + o.value.dyBar, value: values[r], hilite: s })) {
        draws.push({ kind: 'rect', ...seg }); // OptMenu_drawLevel 0x46c38..0x46d40: DM_SetFgColor + opaque DM_FillRect (no alpha slot)
      }
    } else {
      draws.push({ kind: 'opt-label', x: o.value.x, y: rowY + o.value.dyText, text: rop2OptValueText(r, values[r], strings), color });
    }
    if (s) {
      draws.push({ kind: 'opt-arrow', bank: o.arrows.bank, child: o.arrows.left.child, x: o.arrows.left.x, y: rowY + o.arrows.left.dy, anchor: o.arrows.left.anchor });
      draws.push({ kind: 'opt-arrow', bank: o.arrows.bank, child: o.arrows.right.child, x: o.arrows.right.x, y: rowY + o.arrows.right.dy, anchor: o.arrows.right.anchor });
    }
  }
  return draws;
}

/* SysMenu two-phase save overlay (SysMenu_Render @0x49be0 tail + ProcessSave
 *  @0x46514): the (0,177,240,40) popup with 저장중 (T_SYS[14]) while pending /
 *  saving and 저장완료 (T_SYS[15]) once done. All ops reuse the committed
 *  painter cases (popup-frame/opt-label), so no new paint path is needed. */
/**
 * @param {MenuState} menu
 * @param {MenuContent} content
 * @returns {MenuDrawOp[]}
 */
function savePopupDraws(menu, content) {
  const step = menu?.saveStep | 0;
  if (step === 0) return [];
  const sp = ROP2_SAVE_POPUP;
  const busy = step !== sp.steps.done;
  const id = busy ? sp.busyIds.normal : sp.doneIds.normal;
  // Approved ROP2-B02: a rejected write replaces only the done word; the
  // native frame/step/ack flow is unchanged.
  const text = !busy && menu?.saveFailed === true
    ? sp.failTexts.normal
    : (content?.textBanks?.['t/T_SYS']?.entries?.[id] ?? null);
  /** @type {MenuDrawOp[]} */ const draws = [
    { kind: 'popup-frame', x: sp.frame.x, y: sp.frame.y, w: sp.frame.w, h: sp.frame.h, mode: 1, alphaPct: sp.frame.alphaPct, lines: ['#575757', '#292929', '#292929'], body: '#000000', bottom: ['#292929', '#292929', '#898989'] },
  ];
  if (typeof text === 'string' && text.length > 0) {
    draws.push({ kind: 'opt-label', x: sp.text.x, y: sp.text.y, text, color: sp.text.color });
  }
  return draws;
}

/* QuitGame confirm overlay (QuitGame_Render @0x483fc): the (0,173,240,56)
 *  popup, the T_GM[40] question pre-split on ';' (strWidth 1000, no soft
 *  wrap @0x4847c), and the 예/아니오 pills at centres 91/149 (drawMenuSelRect
 *  + T_SYS[0]/T_SYS[1] labels). `v` mirrors _isQuitGame (0 = 아니오 = native
 *  default @0x45bd8, 1 = 예). */
/**
 * @param {MenuState} menu
 * @param {MenuContent} content
 * @returns {MenuDrawOp[]}
 */
function quitConfirmDraws(menu, content) {
  const v = menu?.quitConfirm?.v ?? null;
  if (v !== 0 && v !== 1) return [];
  const q = ROP2_QUIT_CONFIRM;
  /** @type {MenuDrawOp[]} */ const draws = [
    { kind: 'popup-frame', x: q.frame.x, y: q.frame.y, w: q.frame.w, h: q.frame.h, mode: 1, alphaPct: q.frame.alphaPct, lines: ['#575757', '#292929', '#292929'], body: '#000000', bottom: ['#292929', '#292929', '#898989'] },
  ];
  const question = content?.textBanks?.[q.questions['quit-game'].bank]?.entries?.[q.questions['quit-game'].id]
    ?? q.questions['quit-game'].text;
  // QuitGame_Render @0x483fc (0x48458-0x48488) calls HF_DrawTextAnchorH @0x55f00 once
  // for the entire question at CX=120, Y=189 with anchor 1. Line 0 measures paragraph
  // originX (120 - (w>>1) = 39). Semicolon advances y by 16 and retains paragraph originX.
  const lines = String(question).split(';').filter((line) => line.length > 0);
  const originX = hfAnchorX(q.question.x, lines[0] ?? '', 1);
  lines.forEach((/** @type {any} */ line, /** @type {number} */ i) => {
    draws.push({ kind: 'text', x: originX, y: q.question.y + i * 16, anchor: 0, text: line, color: q.question.color });
  });
  const b = q.buttons;
  const yesSel = v === 1;
  const noSel = v === 0;
  // The two pill CENTRES are CX-0x2f = 73 and CX+0x2f = 167 (0x4849c
  // `sub r0,r0,#0x2f` / 0x484d8 `add r0,r0,#0x2f` — 0x2f = 47; drawMenuSelRect
  // anchor 0x11 centres the 66-wide body, 0x484bc mov r2,#0x42). The port's
  // ROP2_QUIT_CONFIRM table (src/render/rop2/secondary.js) still carries 91/149
  // from a decimal slip (0x2f read as 29) — until its owner moves it, the
  // faithful centres are derived HERE from the LCD CX, which also makes the
  // drawn rects land exactly on the touch zones (40..106)/(134..200), there is
  // no "deliberate offset". Native draws BOTH buttons every frame.
  const yesX = ROP2_MENU_LCD.CX - 0x2f;
  const noX = ROP2_MENU_LCD.CX + 0x2f;
  draws.push({ kind: 'opt-row', x: yesX - (b.w >> 1), y: b.y, w: b.w, h: b.h, selected: yesSel, alphaPct: 0x64 });
  draws.push({ kind: 'opt-row', x: noX - (b.w >> 1), y: b.y, w: b.w, h: b.h, selected: noSel, alphaPct: 0x64 });
  const yesText = content?.textBanks?.[b.labels.bank]?.entries?.[b.labels.yes] ?? '예';
  const noText = content?.textBanks?.[b.labels.bank]?.entries?.[b.labels.no] ?? '아니오';
  draws.push({ kind: 'opt-label', x: yesX, y: b.y + b.labelDy, text: yesText, color: yesSel ? b.colorSelected : b.colorUnselected });
  draws.push({ kind: 'opt-label', x: noX, y: b.y + b.labelDy, text: noText, color: noSel ? b.colorSelected : b.colorUnselected });
  return draws;
}

export { mapLeafDraws, mapOverlayDraws, savePopupDraws, sysLeafDraws, resolveMiniMapState, optMenuLeafDraws, quitConfirmDraws };
