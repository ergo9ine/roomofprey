/** RoP4 (game pack 4) MINIMAP frame paint — the 11_GITA_MINIMAP page ((2,15)).
 *
 *  Pure plan builder + the staged-picture painter; no DOM, no VM import, no
 *  fs, no image is opened anywhere. The native counterpart is the `MiniMap`
 *  frame 15 (ctor @0xb49b8, uiScene `11_GITA_MINIMAP`, spec
 *  `.analysis/rop4/spec-content/minimap-frame.md` + the 16 faithful tests):
 *
 *  - PreRender @0xb4640: clear 0xff000000 (`mov r1,#0xff000000 @0xb4658`),
 *    `UI_DrawSingleComponent` for comps 0..7 (BL @0x49964 @0xb4694..@0xb4704),
 *    then `DrawFillRect(graphics, 0, 0, 320, 240, 3, 0xff6e685c)` @0x9c970
 *    (@0xb4730) — the rect args are IMMEDIATES (`mov ip,#0xf0 @0xb4708`
 *    h=240, `mov r3,#0x140 @0xb4728` w=320, colour literal @0xb473c): the
 *    fill is CONSTANT-RAM and does NOT scale with the device, while the
 *    black clear covers the whole live surface.
 *  - PostRender @0xb4368 gates on `UI_GetComponentAction(8) == 1`
 *    (`mov r1,#8 @0xb4374`, bl @0x492b0 @0xb437c, `cmp r8,#1 @0xb438c`) —
 *    while the show motion (0xd) runs nothing of the content paints. The
 *    halves are LIVE: `ldr r2,[r6,#0x20] / asr r2,r2,#1` (@0xb4550-@0xb4560)
 *    and `ldr r3,[r6,#0x24] / asr r3,r3,#1` — DEVICE-DERIVED, never baked.
 *    Text colour 0x00222222 @0xb4634, outline 0x00cbc4ba @0xb4638, all three
 *    lines through `EFont::DrawOutText3 @0x7d8ec` — staged MXFont faces have
 *    NO committed canvas rasterizer, so the lines ride the plan (real
 *    strings + live positions + colours) and the host text pass paints them
 *    (the gallery.js:298 standing).
 *  - Room name (Table 9 row, +0x04): (W/2 + 5, H/2 - 80) — `add r3,r3,#5
 *    @0xb43fc`, `sub fp,fp,#0x50 @0xb441c` -> (205, 40) at 400x240.
 *  - Map title (Table 10 row by saveByte4, +0): (W/2 - 98, H/2 + 72) —
 *    `sub r3,r3,#0x62 @0xb4480`, `add fp,fp,#0x48 @0xb44a0` -> (102, 192).
 *  - Map description (Table 10 row, +4): (W/2 - 98, H/2 + 89) —
 *    `sub fp,fp,#0x62 @0xb4518`, `add sb,sb,#0x59 @0xb451c` -> (102, 209).
 *  - Map picture (handle [this+0x7c], record 0x88c+mapId-1): blit at
 *    (W/2 - 59, H/2 - 63) — `sub r2,r2,#0x3b @0xb456c`, `sub r3,r3,#0x3f
 *    @0xb4574` -> (141, 57) at 400x240; null handle (mapId <= 0, Init
 *    @0xb48e4 skipped the load) `cmp r1,r7 / beq @0xb4594-@0xb454c` skips
 *    the blit. Draw args scale 100 (`mov ip,#0x64 @0xb4564`), alpha 255,
 *    mode 9 (`mov lr,#9 @0xb4570`), frame 0 (`str r7,[sp,#0x10]`) via
 *    DrawEffect @0x9e6d4 @0xb4594.
 *  - Room marker (handle [this+0x80] = df2195_0 always loaded @0xb4900):
 *    Table 9 re-read `ldr r3,[r2,#8] / cmn r3,#1 / beq @0xb4398`
 *    (@0xb45c4-@0xb45cc) OMITS the marker when markerX == -1 — the position
 *    is NEVER guessed, it comes from the table (`ldrsh r3,[r2,#0xa]` +
 *    `ldrsh r2,[r2,#8]` @0xb45d8/@0xb45dc), then (W/2 - 59 + markerX,
 *    H/2 - 63 + markerY) — `sub r2,r2,#0x3b @0xb4608`, `sub r3,r3,#0x3f
 *    @0xb460c` -> (141+mx, 57+my) at 400x240; frame argument 4 (`mov r4,#4
 *    @0xb45f0`, store @0xb45fc — df2195_0 is a single-child gbm, so the
 *    blit reads child 0), scale 100 (`mov lr,#0x64 @0xb45f4`), alpha 255,
 *    mode 9, DrawEffect @0x9e6d4 @0xb4624.
 *  - ZERO door/route line draws, ZERO per-room highlights (the geometry is
 *    baked into the 178x116 pictures); the visited bank (gd+0x16AE) has no
 *    draw reader AT ALL — effect, not state (model: src/game/rop4/minimap4.js).
 *
 *  Component GEOMETRY is the scene-11 blob cell table (record df1882_0,
 *  UISCENE_BLOB_ROP4, `at` = byte offsets 11866..12166, re-walked and
 *  re-pinned by tests/rop4-minimap-wired.test.js) resolved at the LIVE
 *  display size: X = baseX + dx + trunc(wp*W/100), Y = baseY + dy +
 *  trunc(hp*H/100) — comp 12 (`00_c_close`) lands its runtime rect
 *  (310, 0, 28, 30) at 400x240 exactly as the costing job pinned.
 *
 *  FAIL CLOSED BY NAME: submenu 0..7 (wire art 8..15) and close 12 (art 2)
 *  ride STAGED containers (ui.json controls-wire/menu-frame rows) but the
 *  scene-11 child selection inside those containers is unreversed
 *  (UNKNOWN-ui-child-select) — named, no invented pixels. Map chrome 8..11
 *  (art 91/93/92/94) and back 13 (art 54) are UI-auto ids with NO staged
 *  container at all. The only staged pixels this painter blits are the
 *  picture for the room's map (df2188_0..df2194_0, chosen BY TABLE, never
 *  by guess) and the marker df2195_0 — both through the staged-record path
 *  (`expandStagedChild`, the 0xF81F key rule; black 0x0000 opaque).
 */

import { expandStagedChild } from './images.js';
import { touchInRegion4, UISCENE_BLOB_ROP4 } from './controls.js';
import {
  mapOfRoom,
  mapImageRecord,
  roomMarker,
  goalTextFor,
  ROP4_MINIMAP_MARKER_RECORD,
  ROP4_MINIMAP_MARKER_FRAME_ARG,
} from '../../game/rop4/minimap4.js';

/** MiniMap is frame id 15 (CreateFrame table @0x97fb4 sub 15 @0x97ff0 -> arm
 *  @0x98518, alloc 0x88 @0x98520, ctor @0xb49b8); primary (2,15), opened by
 *  SelectMenu case 4 @0x97364 (gated `[gd+0x187a]==0` && map!=0), closed by
 *  the verb-3 ReturnFrame POP @0x4a138 (ChangeFrame(3,2) @0xb4248). */
export const ROP4_MINIMAP_FRAME = Object.freeze({
  verb: 2, frame: 15, primary: [2, 15], cls: 'MiniMap', uiScene: '11_GITA_MINIMAP',
  ctor: '0xb49b8',
  openVia: 'SelectMenu case 4 @0x97364 -> ChangeFrame(2,15) @0x973b0-@0x973b8 (gate [gd+0x187a]==0 && map!=0 — tests/rop4-ingame-menu-faithful.test.js)',
});

/** PreRender @0xb4640 claims (CONSTANT-RAM immediates + live clear). */
export const ROP4_MINIMAP_PRERENDER = Object.freeze({
  clear: Object.freeze({ color: 0xff000000, addr: '@0xb4658 mov r1,#0xff000000 (whole live surface, vtable +0xc/+4)' }),
  fill: Object.freeze({
    x: 0, y: 0, w: 320, h: 240, color: 0xff6e685c,
    cite: 'DrawFillRect @0x9c970 @0xb4730: h 240 `mov ip,#0xf0 @0xb4708`, w 320 `mov r3,#0x140 @0xb4728`, colour literal 0xff6e685c @0xb473c — IMMEDIATES, device-independent',
  }),
  singleComps: Object.freeze([0, 1, 2, 3, 4, 5, 6, 7]),
});

/** PostRender @0xb4368 text + blit layout (live-half offsets, all IMMEDIATE). */
export const ROP4_MINIMAP_LAYOUT = Object.freeze({
  text: Object.freeze({ color: 0x00222222, colorAddr: '@0xb4634', outline: 0x00cbc4ba, outlineAddr: '@0xb4638', drawnBy: 'EFont::DrawOutText3 @0x7d8ec (@0xb4440/@0xb44c4/@0xb4540)' }),
  roomName: Object.freeze({ dx: 5, dy: -80, xAddr: '@0xb43fc add r3,r3,#5', yAddr: '@0xb441c sub fp,fp,#0x50' }),
  mapTitle: Object.freeze({ dx: -98, dy: 72, xAddr: '@0xb4480 sub r3,r3,#0x62', yAddr: '@0xb44a0 add fp,fp,#0x48' }),
  mapDesc: Object.freeze({ dx: -98, dy: 89, xAddr: '@0xb4518 sub fp,fp,#0x62', yAddr: '@0xb451c add sb,sb,#0x59' }),
  mapOrigin: Object.freeze({ dx: -59, dy: -63, xAddr: '@0xb456c sub r2,r2,#0x3b', yAddr: '@0xb4574 sub r3,r3,#0x3f' }),
  marker: Object.freeze({ frameArg: ROP4_MINIMAP_MARKER_FRAME_ARG, frameAddr: '@0xb45f0 mov r4,#4 / @0xb45fc str [sp,#0x10]', skipAddr: '@0xb45c8 cmn r3,#1 -> @0xb45cc beq return', origin: 'same W/2-59,H/2-63 anchor + Table 9 markerX/Y (@0xb4608/@0xb460c + @0xb45d8/@0xb45dc)' }),
  drawEffect: Object.freeze({ addr: '@0x9e6d4 (@0xb4594 map, @0xb4624 marker)', args: 'scale 100, alpha 255, mode 9 (@0xb4558-@0xb4584 / @0xb45e0-@0xb461c)' }),
});

/** Scene-11 blob cell table — record df1882_0 (index 980), byte offsets
 *  11866..12166, 14 components. CONSTANT-RAM values re-walked byte-exact
 *  and re-pinned by tests/rop4-minimap-wired.test.js. */
export const MINIMAP_SCENE11_BLOBS = Object.freeze({
  record: UISCENE_BLOB_ROP4.record,
  recordIndex: UISCENE_BLOB_ROP4.recordIndex,
  range: Object.freeze([11866, 12190]), // comp 13 ends at 12166+1+13+8+1 = 12190 (frameless, 0 subs)
  comps: Object.freeze([
    Object.freeze({ comp: 0, at: 11866, label: '01_m_bg', x: -49, y: -119, wp: 100, hp: 50, art: 8, frame: { dx: 0, dy: 0, w: 0, h: 0 }, role: 'submenu' }),
    Object.freeze({ comp: 1, at: 11893, label: '01_m_hand', x: -39, y: -116, wp: 100, hp: 50, art: 9, frame: null, role: 'submenu' }),
    Object.freeze({ comp: 2, at: 11914, label: '01_m_chang', x: -26, y: -88, wp: 100, hp: 50, art: 10, frame: null, role: 'submenu' }),
    Object.freeze({ comp: 3, at: 11936, label: '01_m_inven', x: -32, y: -60, wp: 100, hp: 50, art: 11, frame: null, role: 'submenu' }),
    Object.freeze({ comp: 4, at: 11958, label: '01_m_collect', x: -34, y: -17, wp: 100, hp: 50, art: 12, frame: null, role: 'submenu' }),
    Object.freeze({ comp: 5, at: 11982, label: '01_m_time', x: -31, y: 59, wp: 100, hp: 50, art: 13, frame: null, role: 'submenu' }),
    Object.freeze({ comp: 6, at: 12003, label: '01_m_map', x: -33, y: 23, wp: 100, hp: 50, art: 14, frame: null, role: 'submenu' }),
    Object.freeze({ comp: 7, at: 12023, label: '01_m_menu', x: -34, y: 102, wp: 100, hp: 50, art: 15, frame: null, role: 'submenu' }),
    Object.freeze({ comp: 8, at: 12044, label: '06_map_bg', x: -131, y: -119, wp: 50, hp: 50, art: 91, frame: null, role: 'map-chrome' }),
    Object.freeze({ comp: 9, at: 12065, label: '06_map_line', x: -111, y: -84, wp: 50, hp: 50, art: 93, frame: null, role: 'map-chrome' }),
    Object.freeze({ comp: 10, at: 12088, label: '06_map_chain', x: -170, y: -245, wp: 50, hp: 50, art: 92, frame: null, role: 'map-chrome' }),
    Object.freeze({ comp: 11, at: 12112, label: '06_map_floor', x: -111, y: -61, wp: 50, hp: 50, art: 94, frame: null, role: 'map-chrome' }),
    Object.freeze({ comp: 12, at: 12136, label: '00_c_close', x: 118, y: -117, wp: 50, hp: 50, art: 2, frame: { dx: -8, dy: -3, w: 28, h: 30 }, role: 'close' }),
    Object.freeze({ comp: 13, at: 12166, label: '03_i_btn_back', x: 0, y: 0, wp: 0, hp: 0, art: 54, frame: null, role: 'bg' }),
  ]),
});

/** Wire-art standing per role (staged ui.json surfaces table, minimap row +
 *  controls-wire/menu-frame rows): containers staged but the scene-11 child
 *  selection unreversed vs. containers never staged at all. Both fail
 *  closed BY NAME; the reason strings keep the addresses. */
const CHILD_SELECT_REASON = 'container STAGED via the controls-wire/menu-frame surface but the scene-11 child selection inside it is unreversed (UNKNOWN-ui-child-select) — named fail closed, no invented pixels';
const UNSTAGED_REASON = 'wire art UNRESOLVABLE in the UI-auto namespace tag_GbmData_for_UI and the container is UNSTAGED (uiart.md §5; staging is not this job) — no invented pixels';

function fail(msg) {
  throw new Error(`rop4 minimap: ${msg}`);
}

/** `liveSize` guard: the halves are DEVICE-DERIVED, read fresh per paint
 *  (PostRender `ldr [r6,#0x20]/[#0x24]` + `asr #1` @0xb4550-@0xb4560). */
function requireDisplay(w, h) {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0) {
    throw new Error('rop4 minimap: live display {w,h} required — DEVICE-DERIVED halves (@0xb4560 asr r2,r2,#1 / @0xb4574 side), never baked');
  }
  return { w, h };
}

function blobRect(cell, display) {
  const f = cell.frame ?? { dx: 0, dy: 0, w: 0, h: 0 };
  return Object.freeze({
    x: cell.x + f.dx + Math.trunc(cell.wp * display.w / 100),
    y: cell.y + f.dy + Math.trunc(cell.hp * display.h / 100),
    w: f.w,
    h: f.h,
    blobAt: cell.at,
    art: cell.art,
  });
}

function blobPos(cell, display) {
  return Object.freeze({
    x: cell.x + Math.trunc(cell.wp * display.w / 100),
    y: cell.y + Math.trunc(cell.hp * display.h / 100),
  });
}

function artReason(cell) {
  return cell.role === 'map-chrome' || cell.role === 'bg' ? UNSTAGED_REASON : CHILD_SELECT_REASON;
}

const ROP4_MAP9_SOURCE = 'the STAGED df1591_0 record (public/assets4/data), reader-named by parseRoP4MapTable9';

/**
 * The MINIMAP page at the LIVE display size. `tables` = { table9, table10 }
 * — parseRoP4MapTable9/parseRoP4MapTable10 results over the STAGED
 * df1591_0/df1592_0 bytes (public/assets4/data/): every string, map id and
 * marker offset comes FROM THE TABLES, never from a guess. `comp8Action`
 * mirrors the PostRender gate input (default 1 = open: motion finished —
 * `cmp r8,#1 @0xb438c`; anything else paints content nothing).
 */
export function buildRoP4MinimapPage({ w, h, roomId, saveByte4 = 0, tables = null, comp8Action = 1 } = {}) {
  const display = requireDisplay(w, h);
  if (!Number.isInteger(roomId) || roomId < 0 || roomId > 74) {
    fail(`roomId ${String(roomId)} outside 0..74 (Init reads curRoomId ldrh [g_pGame+4] @0xb47d4; Table 9 indexes 0..74)`);
  }
  const table9 = tables?.table9;
  const table10 = tables?.table10;
  if (!table9 || table9.kind !== 'rop4-map-table9') fail('tables.table9 (parseRoP4MapTable9 over the staged df1591_0 bytes) required — marker offsets and room names come from the TABLE or fail closed by name');
  if (!table10 || table10.kind !== 'rop4-map-table10') fail('tables.table10 (parseRoP4MapTable10 over the staged df1592_0 bytes) required — goal strings come from the TABLE, never invented');

  const liveHalfW = Math.trunc(display.w / 2); // [graphics+0x20] >> 1 (@0xb4550/@0xb4560)
  const liveHalfH = Math.trunc(display.h / 2); // [graphics+0x24] >> 1 (@0xb4554/@0xb4560 side)

  const mapId = mapOfRoom(table9, roomId);
  const marker = roomMarker(table9, roomId);
  const mapRecord = mapImageRecord(mapId); // 0x88c + mapId - 1; null when mapId <= 0 (@0xb48e4 skips the load)

  const open = comp8Action === 1;
  const gate = Object.freeze({
    needAction: 1,
    addr: 'UI_GetComponentAction(8) @0x492b0 (@0xb437c), cmp r8,#1 @0xb438c',
    open,
    via: open ? 'action == 1 (show motion 0xd completed, UI_OnSpriteEndFrame @0xb422c-@0xb4238 transitions 0xd -> 1)' : `action ${String(comp8Action)} != 1 — PostRender @0xb438c returns early, NO content paints (motion ${comp8Action === 0xd ? 'still running' : 'unexpected'})`,
  });

  const mapOrigin = Object.freeze({
    x: liveHalfW + ROP4_MINIMAP_LAYOUT.mapOrigin.dx, // (W/2 - 59) @0xb456c
    y: liveHalfH + ROP4_MINIMAP_LAYOUT.mapOrigin.dy, // (H/2 - 63) @0xb4574
    expr: `W/2 ${ROP4_MINIMAP_LAYOUT.mapOrigin.dx >= 0 ? '+' : '-'} 59, H/2 - 63`,
  });

  const map = mapRecord === null
    ? Object.freeze({
      record: null,
      mapId,
      rect: null,
      failClosed: `room ${roomId} mapId ${mapId} <= 0 — OFF-MAP: Init @0xb48e0 cmp #0 / ble @0xb48e4 skipped LoadMiniMapImg, [this+0x7c] null, PostRender @0xb454c beq skips the blit — named, no picture`,
    })
    : Object.freeze({
      record: mapRecord,
      mapId,
      rect: Object.freeze({ x: mapOrigin.x, y: mapOrigin.y, w: 178, h: 116 }), // 178x116 singles (census dims; the blit never scales — DrawEffect arg 100 @0xb4564)
      w: 178,
      h: 116,
      child: 0,
      frameArg: 0, // `str r7,[sp,#0x10]` @0xb4590 (r7 = 0)
      drawVia: 'DrawEffect @0x9e6d4 @0xb4594 (scale 100, alpha 255, mode 9)',
      loadVia: `MiniMap::LoadMiniMapImg @0xb41d8 (add #0x880 + add #0xc = id + 0x88c) <- Init sub r1,r1,#1 @0xb48e8 + bl @0xb48f0 -> [this+0x7c] @0xb48f4`,
    });

  const markerBlit = marker === null
    ? Object.freeze({
      record: null,
      failClosed: `room ${roomId} markerX == -1 — @0xb45c8 cmn r3,#1 / beq @0xb45cc returns without the marker blit — named, NEVER a guessed position`,
    })
    : open === false
      ? Object.freeze({ record: null, failClosed: `gate closed (@0xb438c) — marker not painted this frame` })
      : Object.freeze({
        record: ROP4_MINIMAP_MARKER_RECORD,
        frameArg: ROP4_MINIMAP_MARKER_FRAME_ARG,
        child: 0, // single-child gbm (24x18)
        x: mapOrigin.x + marker.markerX, // (W/2 - 59 + markerX) @0xb4608/@0xb45dc
        y: mapOrigin.y + marker.markerY, // (H/2 - 63 + markerY) @0xb460c/@0xb45d8
        markerX: marker.markerX,
        markerY: marker.markerY,
        w: 24,
        h: 18,
        source: 'Table 9 (+0x08/+0x0a) via roomMarker — offsets are table data, never placed by guess',
        loadVia: 'Init mov r1,#7 @0xb48fc + bl LoadMiniMapImg @0xb4900 -> 0x88c+7 = 2195 -> [this+0x80] @0xb4904',
        drawVia: 'DrawEffect @0x9e6d4 @0xb4624 (frame arg 4 @0xb45f0, scale 100, alpha 255, mode 9)',
      });

  const roomRow = table9.rows[roomId];
  const goal = goalTextFor(table10, saveByte4);
  const textLines = Object.freeze([
    Object.freeze({
      slot: 'roomName', text: open ? roomRow.roomName : null,
      x: liveHalfW + ROP4_MINIMAP_LAYOUT.roomName.dx, y: liveHalfH + ROP4_MINIMAP_LAYOUT.roomName.dy,
      source: `Table 9 row ${roomId} +0x04 (${ROP4_MAP9_SOURCE})`,
      color: ROP4_MINIMAP_LAYOUT.text.color, outline: ROP4_MINIMAP_LAYOUT.text.outline,
      drawnAt: `${ROP4_MINIMAP_LAYOUT.roomName.xAddr} / ${ROP4_MINIMAP_LAYOUT.roomName.yAddr}`,
      paintedBy: open ? 'host text pass (staged MXFont faces have no committed canvas rasterizer); plan carries the REAL string + live position' : 'gate closed (@0xb438c) — not drawn',
      failClosed: open ? null : `gate closed — room name skipped`,
    }),
    Object.freeze({
      slot: 'mapTitle', text: open ? goal.mapTitle : null,
      x: liveHalfW + ROP4_MINIMAP_LAYOUT.mapTitle.dx, y: liveHalfH + ROP4_MINIMAP_LAYOUT.mapTitle.dy,
      source: `Table 10 row saveByte4=${saveByte4} +0x00 (gd+0x187E, op113)`,
      color: ROP4_MINIMAP_LAYOUT.text.color, outline: ROP4_MINIMAP_LAYOUT.text.outline,
      drawnAt: `${ROP4_MINIMAP_LAYOUT.mapTitle.xAddr} / ${ROP4_MINIMAP_LAYOUT.mapTitle.yAddr}`,
      paintedBy: open ? 'host text pass (staged MXFont faces have no committed canvas rasterizer); plan carries the REAL string + live position' : 'gate closed (@0xb438c) — not drawn',
      failClosed: open ? null : `gate closed — map title skipped`,
    }),
    Object.freeze({
      slot: 'mapDesc', text: open ? goal.mapDesc : null,
      x: liveHalfW + ROP4_MINIMAP_LAYOUT.mapDesc.dx, y: liveHalfH + ROP4_MINIMAP_LAYOUT.mapDesc.dy,
      source: `Table 10 row saveByte4=${saveByte4} +0x04`,
      color: ROP4_MINIMAP_LAYOUT.text.color, outline: ROP4_MINIMAP_LAYOUT.text.outline,
      drawnAt: `${ROP4_MINIMAP_LAYOUT.mapDesc.xAddr} / ${ROP4_MINIMAP_LAYOUT.mapDesc.yAddr}`,
      paintedBy: open ? 'host text pass (staged MXFont faces have no committed canvas rasterizer); plan carries the REAL string + live position' : 'gate closed (@0xb438c) — not drawn',
      failClosed: open ? null : `gate closed — map description skipped`,
    }),
  ]);

  const comps = MINIMAP_SCENE11_BLOBS.comps.map((c) => {
    const pos = blobPos(c, display);
    return Object.freeze({
      comp: c.comp,
      label: c.label,
      role: c.role,
      blobRecord: MINIMAP_SCENE11_BLOBS.record,
      blobAt: c.at,
      art: c.art,
      anchored: c.wp !== 0 || c.hp !== 0,
      x: pos.x,
      y: pos.y,
      rect: c.frame === null ? null : blobRect(c, display),
      drawn: ROP4_MINIMAP_PRERENDER.singleComps.includes(c.comp) ? 'UI_DrawSingleComponent @0x49964 (@0xb4694..@0xb4704, PreRender comps 0..7 only)' : 'not drawn by the frame (Init only activates 8/10 and actions 8/11; no draw call cites this comp)',
      artFailClosed: `${c.label} (wire art ${c.art}): ${artReason(c)}`,
    });
  });

  const close = comps[12];

  return Object.freeze({
    kind: 'rop4-minimap',
    frame: 'minimap',
    ...ROP4_MINIMAP_FRAME,
    display: Object.freeze({ w: display.w, h: display.h, live: 'read per build (@0xb4550-@0xb4574 ldr [#0x20]/[#0x24] + asr #1) — never baked' }),
    roomId,
    roomName: roomRow.roomName,
    mapId,
    saveByte4,
    comp8Action,
    gate,
    prerender: Object.freeze({
      ...ROP4_MINIMAP_PRERENDER,
      paintedBy: 'host composite (the native PreRender; the pixel paint here blits staged records only)',
    }),
    mapOrigin,
    map,
    marker: markerBlit,
    textLines,
    comps: Object.freeze(comps),
    close: Object.freeze({
      comp: 12,
      label: '00_c_close',
      rect: close.rect, // (310,0,28,30) at 400x240 — the costing-job runtime rect
      artFailClosed: close.artFailClosed,
      via: 'onReleasedComponent @0xb4290 cmp r1,#0xc @0xb4298 — the ONLY armed comp (all others pop @0xb42ac); motion 0xe @0xb42e4 + SFX 0x652 @0xb42f4-@0xb430c; UI_OnSpriteEndFrame (8,0xe) -> ChangeFrame(3,2) @0xb423c-@0xb4248 (verb 3 ReturnFrame POP @0x4a138)',
    }),
    visited: Object.freeze({
      effect: 'gd+0x16AE stamp is an EFFECT with one consumer (the mission-19 award inside SetMiniMapSwitch @0x92dfc) — no draw reader, the plan never reads it (tests/rop4-minimap.test.js sweep; model src/game/rop4/minimap4.js)',
    }),
    failClosedByCount: comps.length + (map.record === null ? 1 : 0) + (markerBlit.record === null ? 1 : 0),
  });
}


/**
 * Paint the page's STAGED pixels through a 2D context: the map picture for
 * the room's map (record from Table 9, never chosen by guess) and the room
 * marker df2195_0 (frame argument 4 -> child 0 of the single). Pixels come
 * through the staged-record path (`assets.records` maps record name ->
 * staged image JSON, expanded by `expandStagedChild` — the 0xF81F key rule;
 * black 0x0000 opaque). Everything unstaged fails closed BY NAME and adds
 * ZERO pixels: a blank canvas stays 0-scored, and a plan whose picture or
 * marker is expected but whose record was not handed in THROWS naming the
 * record (a silent skip there would hide a staging regression).
 */
export function paintRoP4MinimapPage(ctx, plan, assets = null) {
  if (!plan || plan.kind !== 'rop4-minimap' || plan.cls !== 'MiniMap') fail('paint requires a buildRoP4MinimapPage plan');
  if (!ctx || typeof ctx.putImageData !== 'function') {
    fail('paint requires a 2D context with putImageData (the mission/gallery ctx seam)');
  }
  const records = assets?.records ?? null;
  const doc = (name) => (records ? (records.get ? records.get(name) : records[name]) : null);
  const rgbaOf = (name, what) => {
    const d = doc(name);
    if (!d?.children?.[0]) fail(`${what} record ${name} not handed in (staged file is public/assets4/images/${name}.json — a missing picture is a wiring bug, never an invented skip)`);
    const child = d.children[0];
    return { rgba: expandStagedChild(child), w: child.w, h: child.h, keyed: child.transparentIndex >= 0 };
  };
  const blit = (rgba, cw, ch, x, y) => {
    let img = null;
    if (typeof ctx.createImageData === 'function') {
      img = ctx.createImageData(cw, ch);
      img.data.set(rgba);
    } else {
      img = { width: cw, height: ch, data: rgba };
    }
    ctx.putImageData(img, x, y);
  };
  // The native blit SKIPS the key-index pixel (`SDKGraphics::drawRegion
  // @0x682a4` never emits the transparentIndex entry, `gbm2native @0x71ab8`
  // rule the imageaudit suite pins on every pixel), so a transparent child
  // pixel must leave what is already on the surface UNDERNEATH it — the
  // marker over the picture proves it. Full-child (key -1) pictures take the
  // single putImageData seam like every sibling frame; keyed children
  // composite through per-pixel opaque runs so nothing is painted "through"
  // the key (the ctx seam never draws alpha-0 over live pixels).
  const blitSkippingKey = (rgba, cw, ch, x, y) => {
    let rowStart = -1;
    const flushRow = (py, from, to) => {
      const w = to - from;
      let img = null;
      if (typeof ctx.createImageData === 'function') {
        img = ctx.createImageData(w, 1);
        img.data.set(rgba.subarray((py * cw + from) * 4, (py * cw + to) * 4));
      } else {
        img = { width: w, height: 1, data: rgba.subarray((py * cw + from) * 4, (py * cw + to) * 4) };
      }
      ctx.putImageData(img, x + from, y + py);
    };
    for (let py = 0; py < ch; py += 1) {
      rowStart = -1;
      for (let px = 0; px <= cw; px += 1) {
        const opaque = px < cw && rgba[(py * cw + px) * 4 + 3] > 127;
        if (opaque && rowStart === -1) rowStart = px;
        if (!opaque && rowStart !== -1) {
          flushRow(py, rowStart, px);
          rowStart = -1;
        }
      }
    }
  };
  const painted = [];
  let paintedPixels = 0;
  const blitOne = (spec, what) => {
    const { rgba, w, h, keyed } = rgbaOf(spec.record, what);
    const x = spec.rect ? spec.rect.x : spec.x;
    const y = spec.rect ? spec.rect.y : spec.y;
    if (keyed) blitSkippingKey(rgba, w, h, x, y);
    else blit(rgba, w, h, x, y);
    let opaque = 0;
    for (let i = 3; i < rgba.length; i += 4) if (rgba[i] > 127) opaque += 1;
    paintedPixels += opaque;
    painted.push(Object.freeze({ record: spec.record, at: Object.freeze({ x, y }), opaquePixels: opaque, keyed }));
  };
  if (plan.gate.open) {
    if (plan.map.record !== null) blitOne(plan.map, 'map picture');
    if (plan.marker.record !== null) blitOne(plan.marker, 'room marker');
  }
  const failClosedNames = [
    ...plan.comps.map((c) => c.artFailClosed),
    plan.map.failClosed ?? null,
    plan.marker.failClosed ?? null,
    ...plan.textLines.filter((t) => t.failClosed).map((t) => `${t.slot}: ${t.failClosed}`),
  ].filter((x) => x !== null);
  return Object.freeze({
    paintedPixels,
    painted: Object.freeze(painted),
    skipped: Object.freeze([
      plan.map.record === null ? 'map (off-map room, @0xb454c null-handle beq)' : null,
      plan.marker.record === null ? 'marker (@0xb45cc -1 guard or gate closed)' : null,
      plan.gate.open ? null : 'content (PostRender gate @0xb438c closed)',
    ].filter((x) => x !== null)),
    failClosedByCount: failClosedNames.length,
    failClosedNames: Object.freeze(failClosedNames),
  });
}

/** Inclusive-AABB close-button hit over the live page plan
 *  (`Touch_IsInRegion @0x97e24`); rooms and floors are NOT tappable — the
 *  native onReleasedComponent pops home for every comp but 12 (@0xb42ac). */
export function hitRoP4Minimap(plan, x, y) {
  const r = plan.close.rect;
  if (touchInRegion4(x, y, r.x, r.y, r.w, r.h)) {
    return Object.freeze({ kind: 'close', comp: 12 });
  }
  return null;
}
