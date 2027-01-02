// @ts-check
/**
 * Pack-4 `MiniMap` (frame id 15, UI scene 11): the in-game map overlay (pushed over the GameFrame by CallFrame(2, 15)). Ported from
 * `MiniMap::*` 0xb41d8-0xb4a00 and replayed against the shipped frame under Unicorn (tools/rop-audit/rop4-notebook-b-cpu.py scenarios
 * `mm_*`, tests/rop4-parity-notebook-minimap.test.js).
 *
 * Fields: [0x7c] floor picture (GrpMgr::LoadGbm(0x88c + mapId - 1), none when the room's map id is <= 0), [0x80] room marker picture
 * (LoadGbm(0x88c + 7)), [0x84] the map id byte of the current room's Set_Room row, [0x86] the pressed component (s16).
 *
 * Components of scene 11: 0..7 the floor strip (single, drawn by PreRender), 8 the map sheet (action 0xd opens, 1 shown, 0xe closes),
 * 9 / 11 chrome (11: action = map id = which floor tab is lit), 10, 12 the close button.
 */

import { BaseFrame } from '../frame-controller.js';
import { applyRoP4Patch } from '../../../domain/patches/policy.js';
import { drawOutText3, textSize, csvRowsOf } from './notebook-text.js';

export const MINIMAP_SCENE = 11;
export const MM_SND_CLOSE = 0x652; // 0xb42f4: mov r1,#0x650 / add r1,#2
export const MM_IMG_BASE = 0x88c; // MiniMap::LoadMiniMapImg 0xb41d8: GrpMgr::LoadGbm(i + 0x880 + 0xc)
export const MM_MARKER_IMG = 7;

const s8 = (/** @type {any} */ v) => ((v & 0xff) >= 0x80 ? (v & 0xff) - 0x100 : v & 0xff);
const s16 = (/** @type {any} */ v) => ((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : v & 0xffff);

/** The image containers a MiniMap run can load (the page's preloader): the seven floor sheets and the marker (df2188_0 .. df2195_0). */
export function miniMapAssets() {
  const containers = /** @type {any} */ ([]);
  for (let i = 0; i <= MM_MARKER_IMG; i += 1) containers.push(`df${MM_IMG_BASE + i}_0`);
  return { containers, defs: [] };
}

export class MiniMap extends BaseFrame {
  constructor(/** @type {any} */ host, /** @type {any} */ id) {
    super(host, id);
    this.mapImg = /** @type {any} */ (null); // [0x7c]
    this.markerImg = /** @type {any} */ (null); // [0x80]
    this.mapId = 0; // [0x84]
    this.pressed = 0; // [0x86]
  }

  /** MiniMap::LoadMiniMapImg(i) 0xb41d8: GrpMgr::LoadGbm(i + 0x88c), a single image (df<id>_0, child 0). */
  loadMiniMapImg(/** @type {any} */ i) {
    const rec = `df${MM_IMG_BASE + i}_0`;
    const c = this.host.images.childData(rec, 0);
    return { rec, child: null, w: c.w, h: c.h };
  }

  /** MiniMap::Init 0xb47b8. */
  init() {
    const h = this.host;
    const room = s16(h.cGVar.f4 ?? 0); // ldrh [cGVar+4] 0xb47d4: the current room (GameFrame's map index)
    const row = csvRowsOf(h).room(room); // [CSVData+0x3c] + 12 * room 0xb47ec
    this.mapId = row.mapId; // ldrb 0xb47f4 -> strb [this+0x84]
    h.game.setMiniMapSwitch(s8(room), 1); // GameData::SetMiniMapSwitch(s8 room, 1) 0xb4804
    for (let c = 0; c < 8; c += 1) this.UI_SetComponentSingle(c, true);
    this.UI_SetComponentActivated(8, true);
    this.UI_SetComponentActivated(0xa, true);
    this.UI_SetComponentAction(8, 0xd, false);
    this.UI_SetComponentAction(0xb, s8(this.mapId), false);
    h.csvLoad?.([10]); // CSVData::LoadCsvData(10) 0xb48d8
    if (s8(this.mapId) > 0) this.mapImg = this.loadMiniMapImg(s8(this.mapId) - 1); // 0xb48e8-0xb48f4
    this.markerImg = this.loadMiniMapImg(MM_MARKER_IMG); // 0xb48fc-0xb4904
  }

  /** MiniMap::Free 0xb476c. */
  free() {
    this.host.csvFree?.([10]); // CSVData::FreeCsvData(10) 0xb4790
    this.mapImg = /** @type {any} */ (null); // GrpMgr::DestroyGbm 0xb4798
    this.markerImg = /** @type {any} */ (null); // 0xb47a4
  }

  keyPressed() {} // 0xb41d0
  keyReleased() {} // 0xb41d4
  resume() { this.host.game.playTimePause?.(false); } // 0xb4320: GameFrame::PlayTimePause(false)
  pause() { this.host.game.playTimePause?.(true); } // 0xb4344
  process() { const h = this.host; if (h.cGVar.f0a !== 0) h.game.checkAndPlaySound?.(); } // 0xb4740

  onPressedComponent(/** @type {any} */ i) { // 0xb41f4
    this.UI_SetComponentAction(i, 1, false);
    this.pressed = s16(i);
  }

  onDraggedComponent() { this.UI_SetComponentAction(s16(this.pressed), 0, false); } // 0xb41e4

  onReleasedComponent(/** @type {any} */ i) { // 0xb4290: only the close button (component 12)
    if (i !== 0xc) return;
    const h = this.host;
    this.UI_SetComponentActivated(9, false);
    this.UI_SetComponentActivated(0xb, false);
    this.UI_SetComponentActivated(i, false);
    this.UI_SetComponentAction(8, 0xe, false);
    h.playSound(MM_SND_CLOSE, 1, 0);
    h.touchInitAll(); // tail branch GameImpl::Touch_InitTouchAll 0xb4314
  }

  uiOnSpriteEndFrame(/** @type {any} */ i, /** @type {any} */ a) { // 0xb4214
    if (i !== 8) return;
    if (a === 0xd) {
      this.UI_SetComponentActivated(9, true);
      this.UI_SetComponentActivated(0xb, true);
      this.UI_SetComponentActivated(0xc, true);
      this.UI_SetComponentAction(i, 1, false);
    } else if (a === 0xe) this.host.changeFrame(3, 2); // ReturnFrame 0xb423c-0xb4248
  }

  preRender(/** @type {any} */ g) { // 0xb4640
    g.setColor(0xff000000);
    g.fillRect(0, 0, g.width, g.height);
    for (let c = 0; c < 8; c += 1) this.UI_DrawSingleComponent(g, c);
    const full = (g.width !== 0x140 || g.height !== 0xf0)
      && applyRoP4Patch(this.host?.patchPolicy, 'ROP4-B12', 'minimap.preRenderDim', { width: g.width, height: g.height });
    g.fillRectBlend(0, 0, full ? g.width : 0x140, full ? g.height : 0xf0, 3, 0xff6e685c); // GrpMgr::DrawFillRectBlendingAlphaRGB(g, 0, 0, 0x140, 0xf0, 3, 0xff6e685c) 0xb4730
  }

  postRender(/** @type {any} */ g) { // 0xb4368
    const h = this.host;
    const t = h.text;
    const act = s8(this.UI_GetComponentAction(8));
    if (act !== 1) return;
    const rows = csvRowsOf(h);
    const room = s16(h.cGVar.f4 ?? 0);
    const row = rows.room(room);
    const w2 = g.width >> 1;
    const h2 = g.height >> 1;
    t.setColor(0x222222); t.setOutColor(0xcbc4ba);
    drawOutText3(h, w2 + 5, h2 - 0x50, row.name, 0, 0, textSize(row.name), act); // the room name: mode = the sheet's action (1)
    const goal = rows.goal(h.game.getSaveByte4()); // [CSVData+0x38] + 8 * (s8 gd[0x187e]) 0xb4478
    t.setColor(0x222222); t.setOutColor(0xcbc4ba);
    drawOutText3(h, w2 - 0x62, h2 + 0x48, goal.title, 0, 0, textSize(goal.title), 0);
    t.setColor(0x222222); t.setOutColor(0x948b7f);
    drawOutText3(h, w2 - 0x62, h2 + 0x59, goal.dsc, 0, 0, textSize(goal.dsc), 0);
    if (this.mapImg) g.drawEffect(this.mapImg, w2 - 0x3b, h2 - 0x3f, 100, 100, 0, 0xff, 0, 0, 9); // 0xb4594
    if (this.markerImg && !(row.markerX === -1 && row.markerY === -1)) { // ldr [row+8] == -1 0xb45c8
      g.drawEffect(this.markerImg, row.markerX + w2 - 0x3b, row.markerY + h2 - 0x3f, 100, 100, 0, 0xff, 4, 0, 9); // 0xb4624
    }
  }
}

export function createMiniMap(/** @type {any} */ host, /** @type {any} */ id) { return new MiniMap(host, id); }
