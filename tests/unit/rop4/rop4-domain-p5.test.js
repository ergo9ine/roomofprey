// Consolidated unit suite (14 source files): tests/unit/rop4/rop4-domain-p5.test.js
import { describe as __suiteDescribe } from 'node:test';
import { setSwitchEvent } from '../../../src/game/state.js';
import { emptyCommonLanes4, encodeCommon4, set2Bit4 } from '../../../src/packs/rop4/core/common-record.js';
import { colAniOf, doorsOf, zonesOf } from '../../../src/packs/rop4/core/map-file.js';
import { NO_RECORD } from '../../../src/packs/rop4/core/minigames/synchro.js';
import { allVisitedForMission19, getMiniMapSwitch, goalTextFor, mapImageForRoom, mapImageRecord, mapOfRoom, parseRoP4MapTable10, parseRoP4MapTable9, roomMarker, ROP4_MINIMAP_MISSION19_IDS, ROP4_MINIMAP_MISSION19_LOOPS, stampVisited } from '../../../src/packs/rop4/core/minimap.js';
import { FUNCTION_WIDTHS_ROP4, ROP4_GEOMETRY } from '../../../src/packs/rop4/core/opcode.js';
import { loadRoP4Cash, loadRoP4CashHave, ROP4_OPTION_DEFAULTS, saveRoP4Cash, saveRoP4KGame, saveRoP4Profile, saveRoP4Slot } from '../../../src/packs/rop4/core/save.js';
import { loadRoP4Scenario } from '../../../src/packs/rop4/core/scenario.js';
import { decodeRoP4MapFile } from '../../../src/packs/rop4/core/scene.js';
import { extendRoP4State } from '../../../src/packs/rop4/core/state.js';
import { ROP4_FRAME_CLASSES, ROP4_MENUFRAME_ENTRIES, ROP4_OPTION_BYTES, ROP4_OPTION_ROWS, ROP4_VERBS, setRoP4OptionByte, toggleRoP4SoundOption } from '../../../src/packs/rop4/core/titleflow.js';
import { ROP4_FUNCTION_ROUTES, RoP4GameSession } from '../../../src/packs/rop4/core/vm.js';
import { buildRoP4MinimapPage, hitRoP4Minimap, MINIMAP_SCENE11_BLOBS, paintRoP4MinimapPage, ROP4_MINIMAP_FRAME, ROP4_MINIMAP_LAYOUT } from '../../../src/packs/rop4/legacy-v1/render/minimap.js';
import { createRoP4MinimapController, ROP4_MINIMAP_MOTIONS, ROP4_MINIMAP_POP, ROP4_MINIMAP_SFX } from '../../../src/packs/rop4/legacy-v1/ui/minimap.js';
import { UISCENE_BLOB_ROP4 } from '../../../src/packs/rop4/render/controls.js';
import { layoutRoP4Select } from '../../../src/packs/rop4/render/dialogue.js';
import { decodeChild } from '../../../src/packs/rop4/render/image-codec.js';
import { expandStagedChild } from '../../../src/packs/rop4/render/images.js';
import { countRop4PaintedPixels } from '../../../src/packs/rop4/render/layout-helpers.js';
import { decodeMXFontFace, decodeMXFontPair, MXFONT_ASSET_FIRST, MXFONT_ASSET_SECOND, MXFONT_FACE_SIZE, MXFONT_RECORD_FIRST, MXFONT_RECORD_SECOND, MXFONT_SHEET } from '../../../src/packs/rop4/render/mxfont.js';
import { stimerCells4, stimerFields4, stimerRead4 } from '../../../src/packs/rop4/render/select-timer.js';
import { BigPopup } from '../../../src/packs/rop4/ui/bigpopup.js';
import { createCollectServices } from '../../../src/packs/rop4/ui/collection-facade.js';
import { createRoP4Device } from '../../../src/packs/rop4/ui/device-facade.js';
import { FRAME } from '../../../src/packs/rop4/ui/framehost.js';
import { BuyCollection } from '../../../src/packs/rop4/ui/frames/buy-collection.js';
import { Community } from '../../../src/packs/rop4/ui/frames/community.js';
import { MiniGamePage } from '../../../src/packs/rop4/ui/frames/minigame-page.js';
import { Redeem } from '../../../src/packs/rop4/ui/frames/redeem.js';
import { createFrontEnd } from '../../../src/packs/rop4/ui/frontend.js';
import { mirrorEntries } from '../../../src/packs/rop4/ui/frontmount.js';
import { Menu } from '../../../src/packs/rop4/ui/menu.js';
import { createRoP4OfflineService } from '../../../src/packs/rop4/ui/offline-service.js';
import { ROP4_MINI_RECORD_FORMAT, ROP4_MINI_RECORD_KEY } from '../../../src/packs/rop4/ui/page-hooks.js';
import { encodeCp949 } from '../../../src/platform/primitives/cp949.js';
import { cases as rop4MobileCases, MOBILE_CONTEXT_OPTIONS } from '../../headless/rop4-mobile.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop4-minimap-wired.test.js ---
await __suiteDescribe("rop4-minimap-wired", async () => {
/** RoP4 minimap frame WIRED: model (src/game/rop4/minimap4.js) + paint
 *  (src/render/rop4/minimap.js) + touch (src/ui/rop4/minimap.js) against the
 *  native MiniMap frame 15 (11_GITA_MINIMAP, ctor @0xb49b8) contract — the
 *  two staged CSV tables parse exact-to-the-reader (Table 9 df1591_0 pitch
 *  12 with the +0x08/+0x0a marker slots, -1 guard @0xb45c8; Table 10
 *  df1592_0 pitch 8 by saveByte4), the page at 400x240 -> 800x480 shifts
 *  every half-anchored thing exactly (+200,+120) while the fill rect stays
 *  the @0xb4708/@0xb4728 immediate, the marker lands at (141+mx, 57+my) for
 *  a room WITH a marker and is absent BY NAME for a -1 room, the picture
 *  record follows the room's map id (0x88c+mapId-1 @0xb48f0), the three
 *  text lines ride the REAL strings from the staged tables (colour
 *  0x00222222 @0xb4634 / outline 0x00cbc4ba @0xb4638), the visited bank
 *  (gd+0x16AE) stamps LSB-first through the @0x8ff2c fold with the native
 *  SILENT drop above 74 (guard @0x92dfc, pop @0xb42ac-side arm @0x92e10)
 *  and the mission-19 predicate flips only when the full set of ids that
 *  SetMiniMapSwitch ACTUALLY loops (@0x92e28-@0x92ed8, re-derived from the
 *  guest words below — four post-increment-exit loops = start..exit-1 =
 *  {1..6,10..12,15..35,70..72}; the prose {1..7,...} ranges are the
 *  start..exit loop constants, and the READER decides), a room/floor tap is
 *  a no-op (@0xb42ac pop-return drop — rooms do NOT move, floors do NOT
 *  switch) and comp 12 pops (motion 0xe + SFX 0x652 @0xb430c,
 *  ChangeFrame(3,2) verb-3 ReturnFrame @0xb4248), only the staged picture +
 *  marker paint (20648 + 128 opaque) and a blank canvas scores 0. No image
 *  is opened; no browser run; no git.
 */



const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const DATA = path.join(ROOT, 'public', 'assets4', 'data');
const IMG = path.join(ROOT, 'public', 'assets4', 'images');
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
const bin = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const guestW32 = (addr) => bin.readUInt32LE(addr);

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const dataDoc = (name) => JSON.parse(fs.readFileSync(path.join(DATA, `${name}.json`), 'utf8'));
const stagedDoc = (name) => JSON.parse(fs.readFileSync(path.join(IMG, `${name}.json`), 'utf8'));

/** The staged records -> parsed tables (payloadB64 re-verified against the
 *  record provenance, then parsed through the reader-exact parser). */
function stagedTable(kind) {
  const name = kind === 9 ? 'df1591_0' : 'df1592_0';
  const doc = dataDoc(name);
  const bytes = Buffer.from(doc.payloadB64, 'base64');
  assert.equal(bytes.length, doc.record.size, `${name}: payload size == record size`);
  assert.equal(sha256(bytes), doc.record.sha256, `${name}: payload sha256 == record sha256`);
  assert.equal(sha256(fs.readFileSync(path.join(R4REC, `${String(doc.record.index).padStart(4, '0')}-${doc.record.hash}.bin`))), doc.record.sha256,
    `${name}: the analysis record dump still hashes to the manifest sha (staged bytes are the source bytes)`);
  return kind === 9 ? parseRoP4MapTable9(new Uint8Array(bytes)) : parseRoP4MapTable10(new Uint8Array(bytes));
}
const T9 = stagedTable(9);
const T10 = stagedTable(10);
const TABLES = { table9: T9, table10: T10 };

function planOf(over = {}) {
  return buildRoP4MinimapPage({ w: 400, h: 240, roomId: 0, saveByte4: 0, tables: TABLES, ...over });
}

/** Synthetic Table 9 (75 rows to satisfy the reader-exact parser): rooms
 *  0..73 with a normal marker, room 74 with markerX/markerY -1 and mapId 0
 *  (off-map + unmarkable — the two named-skip arms proven on real shape). */
function syntheticTable9() {
  const body = [];
  for (let id = 0; id < 75; id += 1) {
    const last = id === 74;
    body.push(Buffer.from([last ? 0 : 1, 1, 0x78, ...(last ? [-1 & 0xff, -1 >> 8 & 0xff, -1 & 0xff, -1 >> 8 & 0xff] : [10, 0, 10, 0])]));
  }
  const head = Buffer.alloc(2);
  head.writeUInt16LE(75, 0);
  return parseRoP4MapTable9(new Uint8Array(Buffer.concat([head, ...body])));
}

/** A putImageData-backed 2D context over a real RGBA buffer (no DOM). */
function fakeCtx(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  return {
    width: w, height: h, data,
    createImageData(cw, ch) { return { width: cw, height: ch, data: new Uint8ClampedArray(cw * ch * 4) }; },
    putImageData(img, x, y) {
      for (let r = 0; r < img.height; r += 1) {
        for (let c = 0; c < img.width; c += 1) {
          const dx = x + c; const dy = y + r;
          if (dx < 0 || dy < 0 || dx >= w || dy >= h) continue;
          const si = (r * img.width + c) * 4; const di = (dy * w + dx) * 4;
          data[di] = img.data[si]; data[di + 1] = img.data[si + 1];
          data[di + 2] = img.data[si + 2]; data[di + 3] = img.data[si + 3];
        }
      }
    },
  };
}

const MAP_RECORDS = ['df2188_0', 'df2189_0', 'df2190_0', 'df2191_0', 'df2192_0', 'df2193_0', 'df2194_0'];

/* ---------------- 1. the staged CSV records parse to the readers ---------------- */

test('staged data/ records parse to 75 / 94 rows with the reader-pinned fields for two known rooms', () => {
  // Table 9: 75 rooms, pitch 12, fields +0x00 mapId / +0x04 name / +0x08 mx / +0x0a my
  assert.equal(T9.rows.length, 75, 'Table 9 has exactly 75 rooms (Init indexes 0..74 @0xb47ec)');
  assert.equal(T9.ramPitch, 12, 'RAM pitch 12 (`mov ip,#0xc @0xb47d0`)');
  assert.deepEqual({ ...T9.rows[0] }, { id: 0, mapId: 7, roomName: '소각로', markerX: 112, markerY: 26, ramOff: 0 },
    'room 0 matches the faithful decode (map 7, marker (112,26) — tests/rop4-minimap-frame-faithful.test.js §csv)');
  assert.deepEqual({ ...T9.rows[7] }, { id: 7, mapId: 1, roomName: '공사중 폐허', markerX: 77, markerY: 66, ramOff: 84 },
    'room 7: mapId 1 -> picture 0x88c+0 = df2188_0; ramOff 7*12 = 84');
  assert.equal(T9.consumed, T9.byteLength, 'exact EOF');
  // Table 10: 94 goal texts, pitch 8, saveByte4-indexed
  assert.equal(T10.rows.length, 94, 'Table 10 has exactly 94 entries');
  assert.equal(T10.ramPitch, 8, 'RAM pitch 8 (`lsl #3 @0x4e6e0`)');
  assert.deepEqual({ ...T10.rows[0], ramOff: T10.rows[0].ramOff }, { id: 0, mapTitle: '수색', mapDesc: '주변 여러 장소를 조사한다.', ramOff: 0 });
  assert.equal(T10.rows[93].mapTitle, '버튼 누르기', 'last row 93 exists and reads');
  assert.deepEqual(goalTextFor(T10, 5), { mapTitle: T10.rows[5].mapTitle, mapDesc: T10.rows[5].mapDesc });
  assert.throws(() => goalTextFor(T10, 94), /outside 0\.\.93/, 'saveByte4 94 fails closed (only 94 rows exist)');
  // provenance: the data/ manifest records match the analysis census
  const man = JSON.parse(fs.readFileSync(path.join(DATA, 'manifest.json'), 'utf8'));
  assert.deepEqual(man.records.map((r) => r.name), ['df1591_0', 'df1592_0'], 'both CSV records staged');
  assert.equal(man.records[0].index, 657, 'df1591_0 record index (0657-e74a9ece.bin)');
  assert.equal(man.records[1].size, 3545, 'df1592_0 size 3545');
  const t9bytes = Buffer.from(dataDoc('df1591_0').payloadB64, 'base64');
  assert.throws(() => parseRoP4MapTable9(new Uint8Array(t9bytes.subarray(0, t9bytes.length - 4))), /past EOF/, 'truncated final row throws');
  assert.throws(() => parseRoP4MapTable9(new Uint8Array(Buffer.concat([t9bytes, Buffer.from([0, 0, 0, 0])]))), /residue/, 'trailing residue throws');
  assert.throws(() => parseRoP4MapTable10(new Uint8Array(Buffer.from(dataDoc('df1592_0').payloadB64, 'base64').subarray(0, 200))), /past EOF/, 'short record throws');
  const badHead = Buffer.from(t9bytes); badHead.writeUInt16LE(74, 0);
  assert.throws(() => parseRoP4MapTable9(new Uint8Array(badHead)), /header declares 74/, 'count drift fails closed');
});

test('the reader-named tables agree with the committed catalog framing (names/rows), labels stay the reader names', () => {
  // Same source bytes as content.json groups 9/10 — framing agreement:
  for (let id = 0; id < 75; id += 1) {
    assert.equal(T9.rows[id].roomName, CONTENT.rooms[id].name, `room ${id} name == the catalog row`);
  }
  for (let id = 0; id < 94; id += 1) {
    assert.equal(T10.rows[id].mapTitle, CONTENT.goals[id].title, `goal ${id} title == the catalog row`);
    assert.equal(T10.rows[id].mapDesc, CONTENT.goals[id].dsc, `goal ${id} desc == the catalog row`);
  }
  // content.json group 9 MISLABELS the marker slots (bgIdx/sceneIdx); the
  // minimap names are the READER's (+0x08/+0x0a markerX/markerY — @0xb45c4
  // reads them as the marker). The values agree because the framing agrees.
  assert.equal(T9.rows[0].markerX, CONTENT.rooms[0].bgIdx, 'markerX == the mislabeled bgIdx VALUE (framing is the same record)');
  assert.equal(T9.rows[0].markerY, CONTENT.rooms[0].sceneIdx, 'markerY == the mislabeled sceneIdx value');
});

/* ---------------- 2. live halves ---------------- */

test('400x240 -> 800x480 shifts every anchored thing exactly (+200,+120); the fill rect is the immediate', () => {
  const a = planOf();
  const b = planOf({ w: 800, h: 480 });
  assert.equal(a.comps.length, 14, 'scene 11 ships 14 comps (offsets 11866..12190)');
  let anchored = 0;
  let halfAnchored = 0;
  for (let i = 0; i < 14; i += 1) {
    const ca = a.comps[i]; const cb = b.comps[i];
    assert.equal(cb.comp, ca.comp);
    assert.equal(cb.blobAt, ca.blobAt, 'blob byte offset carried');
    assert.equal(cb.art, ca.art);
    if (ca.anchored) {
      anchored += 1;
      const cell = MINIMAP_SCENE11_BLOBS.comps[i];
      const dxs = Math.trunc(cell.wp * 800 / 100) - Math.trunc(cell.wp * 400 / 100);
      const dys = Math.trunc(cell.hp * 480 / 100) - Math.trunc(cell.hp * 240 / 100);
      assert.equal(cb.x - ca.x, dxs, `comp ${ca.comp} x shift (wp ${cell.wp} -> +${dxs})`);
      assert.equal(cb.y - ca.y, dys, `comp ${ca.comp} y shift (hp ${cell.hp} -> +${dys})`);
      if (cell.wp === 50 && cell.hp === 50) {
        halfAnchored += 1;
        assert.deepEqual([dxs, dys], [200, 120], 'the HALF-anchored (50/50) comps shift exactly (+200,+120)');
      }
      if (ca.rect) {
        assert.equal(cb.rect.x - ca.rect.x, dxs);
        assert.equal(cb.rect.y - ca.rect.y, dys);
        assert.equal(cb.rect.w, ca.rect.w, 'rect w/h are blob constants');
        assert.equal(cb.rect.h, ca.rect.h);
      }
    } else {
      assert.deepEqual([ca.x, ca.y, cb.x, cb.y], [0, 0, 0, 0], `comp ${ca.comp} (03_i_btn_back) has no half anchor`);
    }
  }
  assert.equal(anchored, 13, 'comps 0..12 ride the live halves; comp 13 is the frameless bg');
  assert.equal(halfAnchored, 5, 'comps 8..12 (50/50) shift exactly (+200,+120) — the submenu strip scales with W (wp 100 -> +400)');
  // close rect (310,0,28,30) at 400x240 — the costing-job pin
  const ar = a.close.rect;
  assert.deepEqual({ x: ar.x, y: ar.y, w: ar.w, h: ar.h }, { x: 310, y: 0, w: 28, h: 30 }, 'comp-12 runtime rect (310,0,28,30)');
  const br = b.close.rect;
  assert.deepEqual({ x: br.x, y: br.y, w: br.w, h: br.h }, { x: 510, y: 120, w: 28, h: 30 }, 'close shifts (+200,+120)');
  // map origin / marker / text: the live-half arithmetic
  assert.deepEqual([a.mapOrigin.x, a.mapOrigin.y], [141, 57], 'map anchor (W/2-59, H/2-63) @0xb456c/@0xb4574');
  assert.deepEqual([b.mapOrigin.x, b.mapOrigin.y], [341, 177]);
  assert.deepEqual([a.map.rect.x, a.map.rect.y], [141, 57]);
  assert.deepEqual([b.map.rect.x, b.map.rect.y], [341, 177]);
  for (const [sa, sb] of [[a.textLines, b.textLines]]) {
    for (let k = 0; k < 3; k += 1) {
      assert.equal(sb[k].x - sa[k].x, 200, `text ${sa[k].slot} x shift`);
      assert.equal(sb[k].y - sa[k].y, 120, `text ${sa[k].slot} y shift`);
    }
  }
  // PreRender claims: the fill is the IMMEDIATE rect, not a device scale
  assert.deepEqual({ ...a.prerender.fill }, { x: 0, y: 0, w: 320, h: 240, color: 0xff6e685c, cite: a.prerender.fill.cite },
    'fill rect 0,0,320,240 colour 0xff6e685c (@0xb4708/#0xf0, @0xb4728/#0x140, @0xb473c) — CONSTANT-RAM immediates');
  assert.deepEqual({ ...b.prerender.fill, cite: a.prerender.fill.cite }, { ...a.prerender.fill }, 'the fill does NOT scale with the device');
  assert.equal(a.prerender.clear.color, 0xff000000, 'black clear @0xb4658 (whole live surface)');
  assert.throws(() => buildRoP4MinimapPage({ roomId: 0, tables: TABLES }), /DEVICE-DERIVED.*never baked/, 'no display halves -> fail closed');
  assert.throws(() => planOf({ w: 0, h: 240 }), /DEVICE-DERIVED/);
  assert.throws(() => planOf({ roomId: 75 }), /outside 0\.\.74/);
});

/* ---------------- 3. marker + map picture come from the TABLE ---------------- */

test('the marker lands at (141+mx, 57+my) and is absent (named) for a -1 room; off-map rooms name the skip', () => {
  const p0 = planOf({ roomId: 0 });
  assert.deepEqual([p0.marker.x, p0.marker.y], [141 + 112, 57 + 26], 'room 0 marker (112,26) -> (253, 83) @0xb4608/@0xb460c');
  assert.equal(p0.marker.record, 'df2195_0', 'marker record is the fixed 0x88c+7 load @0xb4900');
  assert.equal(p0.marker.frameArg, 4, 'frame argument 4 @0xb45f0 (single-child gbm -> child 0)');
  assert.equal(p0.marker.source.includes('Table 9'), true, 'the offsets are table data, never a guess');
  const syn = syntheticTable9();
  assert.equal(roomMarker(syn, 74), null, 'markerX -1 -> null (roomMarker)');
  const p74 = buildRoP4MinimapPage({ w: 400, h: 240, roomId: 74, tables: { table9: syn, table10: T10 } });
  assert.equal(p74.marker.record, null, '-1 room paints NO marker');
  assert.match(p74.marker.failClosed, /@0xb45c8 cmn r3,#1/, 'the -1 skip is named with its guard address');
  assert.match(p74.marker.failClosed, /NEVER a guessed position/);
  // off-map room (real data: rooms 8/37/60/65/69 carry mapId 0)
  assert.equal(mapOfRoom(T9, 8), 0, 'room 8 (통로) is off-map');
  assert.equal(mapImageRecord(0), null, 'mapId <= 0 -> no picture (Init @0xb48e0/#0/@0xb48e4 ble skip)');
  assert.throws(() => mapImageRecord(8), /no map picture/, 'mapId 8 would index past df2194_0 -> fail closed');
  const p8 = planOf({ roomId: 8 });
  assert.equal(p8.map.record, null, 'off-map plan carries no picture');
  assert.match(p8.map.failClosed, /OFF-MAP/, 'named fail closed');
  assert.match(p8.map.failClosed, /@0xb48e4/, 'cites the Init guard');
});

test('the map image record follows the room map id (0x88c + mapId - 1), all seven staged', () => {
  for (let mapId = 1; mapId <= 7; mapId += 1) {
    assert.equal(mapImageRecord(mapId), `df${2188 + mapId - 1}_0`, `map ${mapId} -> LoadMiniMapImg(@0xb41d8) id 0x${(2188 + mapId - 1).toString(16)}`);
  }
  assert.equal(mapImageForRoom(T9, 0), 'df2194_0', 'room 0 (map 7) pictures on df2194_0');
  assert.equal(mapImageForRoom(T9, 7), 'df2188_0', 'room 7 (map 1) pictures on df2188_0');
  assert.equal(planOf({ roomId: 7 }).map.record, 'df2188_0', 'the plan picks the record BY TABLE');
  // dims from the staged JSON headers (numbers only — no image is opened)
  for (const name of MAP_RECORDS) {
    const d = stagedDoc(name);
    assert.equal(d.childCount, 1, `${name} raw single`);
    assert.deepEqual([d.children[0].w, d.children[0].h], [178, 116], `${name} 178x116`);
  }
  const mk = stagedDoc('df2195_0');
  assert.deepEqual([mk.children[0].w, mk.children[0].h, mk.children[0].transparentIndex], [24, 18, 0], 'marker 24x18 key 0');
});

/* ---------------- 4. the three text lines are the REAL strings ---------------- */

test('the three text lines carry the real staged strings at the native live positions', () => {
  const p = planOf({ roomId: 0, saveByte4: 0 });
  assert.deepEqual(p.textLines.map((t) => t.slot), ['roomName', 'mapTitle', 'mapDesc'], 'room name + map title + description');
  assert.equal(p.textLines[0].text, '소각로', 'room name from Table 9 +0x04 (Init row 0)');
  assert.equal(p.textLines[1].text, '수색', 'map title from Table 10 row saveByte4=0 +0x00');
  assert.equal(p.textLines[2].text, '주변 여러 장소를 조사한다.', 'description from Table 10 row +0x04');
  assert.deepEqual([p.textLines[0].x, p.textLines[0].y], [205, 40], 'room name (W/2+5, H/2-80) @0xb43fc/@0xb441c');
  assert.deepEqual([p.textLines[1].x, p.textLines[1].y], [102, 192], 'title (W/2-98, H/2+72) @0xb4480/@0xb44a0');
  assert.deepEqual([p.textLines[2].x, p.textLines[2].y], [102, 209], 'desc (W/2-98, H/2+89) @0xb4518/@0xb451c');
  for (const t of p.textLines) {
    assert.equal(t.color, 0x00222222, `text colour @0xb4634 (${t.slot})`);
    assert.equal(t.outline, 0x00cbc4ba, `outline colour @0xb4638 (${t.slot})`);
    assert.match(t.paintedBy, /host text pass/, 'the lines ride the plan; the host text pass rasterizes them');
  }
  // saveByte4 re-indexes the goal pair (the op113 lane)
  const q = planOf({ roomId: 13, saveByte4: 41 });
  assert.equal(q.textLines[1].text, T10.rows[41].mapTitle);
  assert.equal(q.roomName, '수조', 'room 13 name straight from the staged table');
});

/* ---------------- 5. the visited bank (effect) ---------------- */

test('the gd+0x16AE bank stamps LSB-first, silent-drops id > 74, and NEVER reads back for draws', () => {
  const bank = new Array(10).fill(0);
  const r0 = stampVisited(bank, 0);
  assert.equal(r0.wrote, true);
  assert.deepEqual([r0.byte, r0.bit], [0, 0], 'room 0 -> byte 0 bit 0 (@0x92e14 add #0x1680 + #0x2e)');
  assert.equal(getMiniMapSwitch(bank, 0), 1, 'GetMiniMapSwitch @0x90f60 fold reads the bit');
  stampVisited(bank, 74);
  assert.deepEqual([bank[9] >> 2 & 1, bank.length], [1, 10], 'room 74 -> byte 9 bit 2, 10-byte bank (0x16AE..0x16B7)');
  const drop = stampVisited(bank, 75);
  assert.equal(drop.wrote, false, 'id 75 SILENT-DROPS (guard cmp #0x4a @0x92dfc, pop @0x92e10) — replicated, never a throw');
  assert.equal(bank[9], 0b00000100, 'the drop wrote nothing');
  assert.throws(() => stampVisited(bank, 'x'), /not a non-negative integer/, 'a garbage id fails closed (ldrh curRoomId is an integer)');
  assert.throws(() => stampVisited([0, 0], 0), /10-byte gd\+0x16AE bank/, 'bank shape fails closed');
  // effect, not state: the paint plan never takes the bank (build has no
  // bank parameter; SetMiniMapSwitch is the sole writer, the loop below the
  // sole reader — the sweep pinned by tests/rop4-minimap.test.js).
  assert.equal('visitedBank' in planOf(), false, 'the plan carries no visited state');
  assert.match(planOf().visited.effect, /no draw reader/, 'named in the plan');
});

test('the mission-19 predicate flips ONLY on the full set the loops actually query (guest words re-derived here)', () => {
  // Re-derive the four SetMiniMapSwitch loops from the guest words:
  // loop i queries r6 = start .. exit-1 (post-increment compare, @0x92e40
  // add BEFORE the @0x92e44/@0x92e48 lsl+cmp pair — capstone-shape check).
  const armImm = (wd) => {
    const rot = ((wd >>> 8) & 0xf) * 2;
    const v = wd & 0xff;
    return rot === 0 ? v : ((v >>> rot) | (v << (32 - rot))) >>> 0;
  };
  const words = {
    seed: guestW32(0x92e28) & 0xff, // mov r5,#1 @0x92e28 (loop 1 start rides r5)
    s2: guestW32(0x92e58) & 0xff, s3: guestW32(0x92e84) & 0xff, s4: guestW32(0x92eb0) & 0xff,
    x1: armImm(guestW32(0x92e48)) >>> 16, x2: armImm(guestW32(0x92e74)) >>> 16,
    x3: armImm(guestW32(0x92ea0)) >>> 16, x4: armImm(guestW32(0x92ecc)) >>> 16,
    award: guestW32(0x92ee8) & 0xff, // mov r1,#0x13 -> mission 19
  };
  assert.deepEqual([words.x1, words.x2, words.x3, words.x4], [7, 13, 36, 73], 'the compare constants (lsl #0x10 form: 0x70000/0xd0000/0x240000/0x490000)');
  assert.deepEqual(
    ROP4_MINIMAP_MISSION19_LOOPS.map((l) => [l.start, l.exitAt]),
    [[1, 7], [10, 13], [15, 36], [70, 73]],
    'model loops == the guest starts/exits',
  );
  assert.equal(words.award, 19, 'SetMissionSwitch(19,1) @0x92a48 (@0x92ee8/#0x13)');
  const derived = ROP4_MINIMAP_MISSION19_LOOPS.flatMap((l, i) => {
    const start = i === 0 ? words.seed : [words.s2, words.s3, words.s4][i - 1];
    const exitAt = [words.x1, words.x2, words.x3, words.x4][i];
    assert.equal(l.start, start, `loop ${i} start from the mov word`);
    assert.equal(l.exitAt, exitAt, `loop ${i} exit from the cmp word`);
    return Array.from({ length: exitAt - start }, (_, k) => start + k); // post-increment exit: queries start..exit-1
  });
  assert.deepEqual([...ROP4_MINIMAP_MISSION19_IDS], derived,
    'the checked ids are start..exit-1 ({1..6, 10..12, 15..35, 70..72}, 33) — the READER decides (the prose {1..7,...} is the start..exit misread)');
  assert.equal(ROP4_MINIMAP_MISSION19_IDS.length, 33, '33 ids');
  // the predicate: false until every loop id is stamped, then true
  const bank = new Array(10).fill(0);
  assert.equal(allVisitedForMission19(bank), false, 'zero bank (native new game) is far from complete');
  for (const id of derived) stampVisited(bank, id, 1);
  assert.equal(allVisitedForMission19(bank), true, 'the full queried set arms mission 19');
  const back = stampVisited(bank, 5, 0); // un-stamp one queried id
  assert.equal(back.wrote, true);
  assert.equal(allVisitedForMission19(bank), false, 'any zero bit breaks the AND accumulator (@0x92e4c and r5,r0,r5 -> beq @0x92e10)');
  // rooms OUTSIDE the loops never move the predicate
  stampVisited(bank, 5, 1);
  assert.equal(allVisitedForMission19(bank), true);
  for (const id of [0, 7, 13, 36, 73, 74]) stampVisited(bank, id, 0);
  assert.equal(allVisitedForMission19(bank), true, 'rooms 7/13/36/73 (and 0/74) are NOT in the checked set — the award does not depend on them');
  const armed = stampVisited(bank, 42, 1);
  assert.equal(armed.mission19Armed, true, 'the stamp record reports the tail it would arm');
});

/* ---------------- 6. touch: comp 12 pops, everything else no-ops ---------------- */

test('touch: a room/floor tap is a no-op; comp 12 closes (SFX 0x652) and pops via ChangeFrame(3,2)', () => {
  const played = [];
  const switched = [];
  const ctl = createRoP4MinimapController({
    roomId: 0, saveByte4: 0, tables: TABLES,
    sfx: (id) => played.push(id), changeFrame: (v, s) => switched.push([v, s]),
    comp8Action: 1, // show motion already done (UI_OnSpriteEndFrame (8,0xd) -> action 1)
  });
  // room / floor / anywhere-but-close taps: silent drops (@0xb42ac)
  for (const [x, y] of [[141 + 40, 57 + 40], [205, 40], [102, 192], [10, 10], [399, 239]]) {
    const r = ctl.tap(x, y, { w: 400, h: 240 });
    assert.equal(r.action, 'none', `tap (${x},${y}) is the native pop-return drop — rooms do NOT move, floors do NOT switch`);
  }
  assert.deepEqual(played, [], 'no SFX for dropped releases');
  assert.deepEqual(switched, [], 'no ChangeFrame for dropped releases');
  // comp 12: armed -> close rect (310,0,28,30) at the live halves
  const hit = hitRoP4Minimap(ctl.plan({ w: 400, h: 240 }), 324, 15);
  assert.deepEqual({ ...hit }, { kind: 'close', comp: 12 }, 'comp 12 hits its live rect');
  const pop = ctl.tap(324, 15, { w: 400, h: 240 });
  assert.equal(pop.action, 'pop', 'comp 12 -> { action: pop } (motion 0xe end fires ChangeFrame(3,2))');
  assert.equal(pop.sfx, 1618, 'SFX 0x652 @0xb42f4/@0xb42f8 via @0xb430c');
  assert.deepEqual([pop.verb, pop.sub], [3, 2], 'ChangeFrame(3, 2) @0xb4248');
  assert.equal(ROP4_VERBS[3].semantics, 'pop', 'verb 3 = BaseFrame::ReturnFrame POP @0x4a138');
  assert.match(pop.armed.via, /@0xb42b0/, 'the two-step record: release arm first');
  assert.deepEqual(played, [1618], 'exactly one SFX on the close');
  assert.deepEqual(switched, [[3, 2]], 'exactly one ChangeFrame, on the motion end');
  // 800x480: the close rect shifts (+200,+120) and taps follow it
  const big = ctl.plan({ w: 800, h: 480 });
  const bigRect = big.close.rect;
  assert.deepEqual({ x: bigRect.x, y: bigRect.y, w: bigRect.w, h: bigRect.h }, { x: 510, y: 120, w: 28, h: 30 });
  assert.equal(ctl.tap(324, 15, { w: 800, h: 480 }).action, 'none', 'the OLD 400x240 rect is not a hot spot at 800x480');
  assert.equal(ctl.tap(524, 135, { w: 800, h: 480 }).action, 'pop');
  // sprite-end gate: only comp 8 motions matter; (8,0xd) opens the content
  assert.equal(ctl.spriteEnd(9, 0xe).action, 'none', '@0xb4214 cmp r1,#8 fails -> ignore');
  const ctl2 = createRoP4MinimapController({ roomId: 13, saveByte4: 0, tables: TABLES, comp8Action: 0xd });
  assert.equal(ctl2.plan({ w: 400, h: 240 }).gate.open, false, 'motion 0xd still running: PostRender gate @0xb438c CLOSED — content paints nothing');
  assert.deepEqual(ctl2.plan({ w: 400, h: 240 }).textLines.map((t) => t.text), [null, null, null], 'no strings carry while the gate is closed');
  const shown = ctl2.spriteEnd(8, ROP4_MINIMAP_MOTIONS.show);
  assert.equal(shown.action, 'shown');
  assert.equal(ctl2.comp8Action(), 1, 'action 0xd -> 1 (@0xb422c-@0xb4238) — content opens');
  assert.equal(ctl2.plan({ w: 400, h: 240 }).gate.open, true);
  assert.equal(ctl2.spriteEnd(8, 3).action, 'none', 'motion 3 is neither 0xd nor 0xe');
  assert.deepEqual([ROP4_MINIMAP_SFX.close, ROP4_MINIMAP_MOTIONS.show, ROP4_MINIMAP_MOTIONS.close], [1618, 0xd, 0xe], 'immediates (0x652, motions @0xb48b0/@0xb42e4)');
  assert.deepEqual([ROP4_MINIMAP_POP.verb, ROP4_MINIMAP_POP.sub], [3, 2]);
});

/* ---------------- 7. paint: staged records only, blank canvas 0 ---------------- */

test('paint blits ONLY the staged picture + marker through the staged-record path; a blank canvas scores 0', () => {
  const mapDoc = stagedDoc('df2194_0'); // room 0, map 7
  const markerDoc = stagedDoc('df2195_0');
  const records = { df2194_0: mapDoc, df2195_0: markerDoc };
  const ctx = fakeCtx(400, 240);
  const plan = planOf({ roomId: 0 });
  const receipt = paintRoP4MinimapPage(ctx, plan, { records });
  assert.equal(receipt.paintedPixels, 20648 + 128, 'all 178x116 picture pixels (key -1, fully opaque) + 128 non-key marker pixels');
  assert.deepEqual(receipt.painted.map((p) => p.record), ['df2194_0', 'df2195_0'], 'two blits, picture then marker (@0xb4594 then @0xb4624)');
  assert.deepEqual({ ...receipt.painted[0].at }, { x: 141, y: 57 });
  assert.deepEqual({ ...receipt.painted[1].at }, { x: 253, y: 83 }, 'marker at (141+112, 57+26) — from the table');
  // a real marker pixel lands where the TABLE said (spot check, no viewing)
  const mRgba = expandStagedChild(markerDoc.children[0]);
  let ox = -1; let oy = 0;
  for (let i = 0; i < 24 * 18; i += 1) if (mRgba[i * 4 + 3] > 127) { ox = i % 24; oy = (i / 24) | 0; break; }
  assert.ok(ox >= 0);
  const di = ((83 + oy) * 400 + (253 + ox)) * 4;
  for (let k = 0; k < 4; k += 1) assert.equal(ctx.data[di + k], mRgba[(oy * 24 + ox) * 4 + k], `marker pixel (${ox},${oy}) copied to canvas (${253 + ox},${83 + oy})`);
  // unstaged art adds nothing: the canvas holds picture + marker ONLY.
  // Picture key is -1 (fully opaque, 20648 scored); the marker's 304 key
  // (transparentIndex 0) pixels leave the picture UNDERNEATH untouched
  // (drawRegion @0x682a4 emits no key pixel) — a whole-child blit would
  // wrongly erase them.
  assert.equal(mapDoc.children[0].transparentIndex, -1, 'pack-4 map picture is fully opaque (key -1)');
  let mOpaque = 0;
  for (let i = 0; i < 24 * 18; i += 1) if (mRgba[i * 4 + 3] > 127) mOpaque += 1;
  assert.equal(mOpaque, 128, 'marker opaque pixels');
  assert.equal(countRop4PaintedPixels(ctx.data, 400 * 240), 20648 - mOpaque + countRop4PaintedPixels(mRgba, 24 * 18),
    'scored canvas == picture + marker over it (chrome/text/comps contributed ZERO invented pixels; keyed marker pixels skip)');
  // a picture pixel visible UNDER a transparent marker pixel survives:
  let kx = -1; let ky = 0;
  for (let i = 0; i < 24 * 18; i += 1) if (mRgba[i * 4 + 3] === 0) { kx = i % 24; ky = (i / 24) | 0; break; }
  assert.ok(kx >= 0, 'the marker ships key pixels');
  const di2 = ((83 + ky) * 400 + (253 + kx)) * 4;
  const srcIdx = ((83 + ky - 57) * 178 + (253 + kx - 141)) * 4;
  const picRgba = expandStagedChild(mapDoc.children[0]);
  for (let k = 0; k < 4; k += 1) assert.equal(ctx.data[di2 + k], picRgba[srcIdx + k], `key pixel (${kx},${ky}) left the picture pixel at (${253 + kx},${83 + ky}) intact`);
  // nothing outside the picture column is painted (fill/clear are host PreRender claims)
  assert.equal(ctx.data[(5 * 400 + 5) * 4 + 3], 0, 'pixel (5,5) untouched');
  // off-map + -1 marker + no records: 0 pixels, blank canvas 0
  const syn = syntheticTable9();
  const empty = fakeCtx(400, 240);
  const r2 = paintRoP4MinimapPage(empty, buildRoP4MinimapPage({ w: 400, h: 240, roomId: 74, tables: { table9: syn, table10: T10 } }), null);
  assert.equal(r2.paintedPixels, 0, 'off-map room without a marker blits nothing');
  assert.deepEqual(r2.skipped, ['map (off-map room, @0xb454c null-handle beq)', 'marker (@0xb45cc -1 guard or gate closed)']);
  assert.equal(countRop4PaintedPixels(empty.data, 400 * 240), 0, 'blank canvas 0 — the anti-invention predicate scores nothing');
  // gate closed: no records needed, no pixels
  const closed = fakeCtx(400, 240);
  const r3 = paintRoP4MinimapPage(closed, planOf({ roomId: 0, comp8Action: 0xd }), null);
  assert.equal(r3.paintedPixels, 0, 'PostRender gate @0xb438c closed -> content paints NOTHING');
  assert.ok(r3.skipped.includes('content (PostRender gate @0xb438c closed)'));
  // a staged picture the caller forgot to hand in fails CLOSED, never a silent skip
  assert.throws(() => paintRoP4MinimapPage(fakeCtx(400, 240), plan, { records: { df2195_0: markerDoc } }),
    /map picture record df2194_0 not handed in/);
});

/* ---------------- 8. fails closed BY NAME ---------------- */

test('every unstaged wire art fails closed BY NAME (labels + wire ids + standing)', () => {
  const names = JSON.stringify(planOf().comps.map((c) => c.artFailClosed)) + JSON.stringify(planOf().close.artFailClosed);
  for (const label of ['01_m_bg', '01_m_hand', '01_m_chang', '01_m_inven', '01_m_collect', '01_m_time', '01_m_map', '01_m_menu',
    '06_map_bg', '06_map_line', '06_map_chain', '06_map_floor', '00_c_close', '03_i_btn_back']) {
    assert.ok(names.includes(label), `${label} named`);
  }
  for (const art of [8, 9, 10, 11, 12, 13, 14, 15, 91, 93, 92, 94, 2, 54]) {
    assert.ok(names.includes(`wire art ${art}`), `wire art ${art} named`);
  }
  assert.match(names, /UNKNOWN-ui-child-select/, 'staged-container-but-unreversed-child comps name their standing');
  assert.match(names, /tag_GbmData_for_UI/, 'unresolvable UI-auto comps name the namespace');
  const p = planOf();
  assert.equal(p.comps.find((c) => c.comp === 12).art, 2, 'close art id carried');
  assert.equal(p.comps.find((c) => c.comp === 11).art, 94, 'floor art id carried (action mapId @0xb48c4 — the frame selects the floor frame, unreversed)');
});

/* ---------------- 9. blob geometry provenance ---------------- */

test('scene-11 blob cells re-walked from record df1882_0 match the table the paint embeds (14 comps, exact EOF)', () => {
  const blob = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '0980-e7806031.bin'));
  assert.equal(createHash('sha256').update(blob).digest('hex'), UISCENE_BLOB_ROP4.recordSha256, 'record identity');
  let p = 0;
  const nlen = blob[p]; p += 1; p += nlen; p += 2;
  const sceneCount = blob[p]; p += 1;
  assert.equal(sceneCount, 27);
  const want = new Map(MINIMAP_SCENE11_BLOBS.comps.map((c) => [c.comp, c]));
  assert.equal(want.size, 14);
  const seen = new Map();
  for (let s = 0; s < sceneCount; s += 1) {
    const sl = blob[p]; p += 1;
    const sceneName = blob.toString('latin1', p, p + sl); p += sl;
    p += 1;
    const compCount = blob[p]; p += 1;
    const hit = sceneName.includes('11_GITA_MINIMAP');
    for (let c = 0; c < compCount; c += 1) {
      const at = p;
      const cl = blob[p]; p += 1;
      const label = blob.toString('latin1', p, p + cl).replace(/\x00+$/, ''); p += cl;
      const x = blob.readInt16LE(p); const y = blob.readInt16LE(p + 2);
      const wp = blob[p + 4]; const hp = blob[p + 5]; const art = blob[p + 6];
      p += 8;
      const nf = blob[p]; p += 1;
      const frames = [];
      for (let f = 0; f < nf; f += 1) {
        frames.push({ dx: blob.readInt16LE(p + f * 8), dy: blob.readInt16LE(p + 2 + f * 8), w: blob.readInt16LE(p + 4 + f * 8), h: blob.readInt16LE(p + 6 + f * 8) });
      }
      p += nf * 8;
      const subs = blob[p]; p += 1; p += subs * 0x56;
      if (hit) seen.set(c, { at, label, x, y, wp, hp, art, frames });
    }
  }
  assert.equal(p, blob.length, 'exact-EOF walk (19718/19718)');
  assert.equal(seen.size, 14, 'all 14 scene-11 comps found');
  for (const [comp, cell] of want) {
    const got = seen.get(comp);
    assert.equal(got.at, cell.at, `comp ${comp} blob offset (11866..12166)`);
    assert.equal(got.label, cell.label);
    assert.deepEqual({ x: got.x, y: got.y, wp: got.wp, hp: got.hp, art: got.art },
      { x: cell.x, y: cell.y, wp: cell.wp, hp: cell.hp, art: cell.art }, `comp ${comp} cell values`);
    if (cell.frame) assert.deepEqual(got.frames[0], cell.frame, `comp ${comp} state cell`);
    else assert.equal(got.frames.length, 0, `comp ${comp} frameless`);
  }
  const end = seen.get(13).at + 1 + 13 + 8 + 1 + 1; // nlen + label + (x,y,wp,hp,art,pad) + nf + nsub
  assert.equal(end, MINIMAP_SCENE11_BLOBS.range[1], 'range end == comp 13 row end');
});

/* ---------------- 10. plan shape ---------------- */

test('plan shape: frame 15 identity, native comp indices 0..13, table-driven fields, frozen', () => {
  const plan = planOf({ roomId: 21, saveByte4: 7 });
  assert.equal(plan.cls, 'MiniMap');
  assert.equal(plan.uiScene, '11_GITA_MINIMAP');
  assert.deepEqual(plan.primary, [2, 15]);
  assert.equal(plan.frame, 15, 'native frame sub 15 (CreateFrame slot @0x97ff0)');
  assert.equal(plan.verb, 2, 'open verb 2 CallFrame');
  assert.match(plan.openVia, /@0x97364.*gd\+0x187a/, 'open cites the SelectMenu case-4 gate');
  assert.deepEqual([...new Set(plan.comps.map((c) => c.comp))], [...Array(14).keys()], 'every native comp index');
  assert.equal(plan.roomId, 21);
  assert.equal(plan.mapId, T9.rows[21].mapId, 'mapId mirror of the staged table');
  assert.equal(plan.roomName, T9.rows[21].roomName);
  assert.equal(plan.saveByte4, 7);
  assert.match(plan.close.via, /@0xb4298/, 'close names the release guard');
  assert.match(ROP4_MINIMAP_LAYOUT.marker.skipAddr, /@0xb45c8/);
  assert.ok(Object.isFrozen(plan) && Object.isFrozen(plan.comps[0]) && Object.isFrozen(plan.map), 'plans are frozen values');
  assert.equal(ROP4_MINIMAP_FRAME.ctor, '0xb49b8');
  assert.ok(plan.failClosedByCount >= 14, 'the fail-closed tally counts the named comps');
});
});

// --- tests/rop4-minimap.test.js ---
await __suiteDescribe("rop4-minimap", async () => {
/** RoP4 MiniMap (2,15) UNKNOWNs: close trigger + visit bank + chrome standing.
 *
 * Costing job, not a build: closes the two MiniMap UNKNOWNs from the
 * four-frame plan (`frame-buildplan.md` §4) so a later build is a clean
 * single job — the Inventory precedent (`inventory-unknowns.md`).
 *
 * Proves against the SOURCES, never against itself: guest words in
 * `libroomofprey4.arm32`, the decoded UI-scene blob (record df1882_0 via
 * the committed `UIData::load` walk shape), the analysis manifest +
 * image census, and the staged `public/assets4/images` census tallies.
 * No image is opened anywhere: ids, dims, byte lengths, hashes, counts,
 * words and addresses only. No `src/` write, no `public/assets4` write,
 * no lane write, no sweep, no browser run.
 *
 * Owned files only: this test + `tests/fixtures/rop4-minimap/scene11.json`
 * (new blob-row fixture, numbers only) +
 * `.analysis/rop4/spec-controls/minimap.md` (new notes).
 */



const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const BIN4 = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const A4 = path.join(ROOT, 'public', 'assets4');
const IMG = path.join(A4, 'images');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-minimap', 'scene11.json');

const bin = fs.readFileSync(BIN4);
const guestW32 = (addr) => bin.readUInt32LE(addr);
function guestBranchTarget(at) {
  const word = guestW32(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
const guestBlTarget = (at) => {
  const word = guestW32(at);
  assert.equal((word >>> 24) & 0xf, 0xb, `word @${at.toString(16)} is not a BL`);
  return guestBranchTarget(at);
};
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

const analysis = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(analysis.records.filter((r) => r.name).map((r) => [r.name, r]));
const stagedManifest = JSON.parse(fs.readFileSync(path.join(IMG, 'manifest.json'), 'utf8'));
const uiDoc = JSON.parse(fs.readFileSync(path.join(IMG, 'ui.json'), 'utf8'));

function readRaw(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} absent from the RoP4 analysis manifest`);
  const bytes = new Uint8Array(fs.readFileSync(path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`)));
  assert.equal(bytes.length, rec.size, `${name}: dump size matches manifest`);
  assert.equal(sha256(bytes), rec.sha256, `${name}: dump sha256 matches manifest`);
  return { rec, bytes };
}

/* ---------------- close trigger: touch-only, comp 12 ---------------- */

test('rop4 minimap: key paths are 4-byte stubs (touch-only close)', () => {
  // MiniMap::KeyPressed @0xb41d0 + KeyReleased @0xb41d4: `bx lr` each.
  // Matches the plan's "keys are provably stubs" (frame-buildplan.md §4).
  assert.equal(guestW32(0xb41d0), 0xe12fff1e, 'KeyPressed @0xb41d0 is bx lr');
  assert.equal(guestW32(0xb41d4), 0xe12fff1e, 'KeyReleased @0xb41d4 is bx lr');
});

test('rop4 minimap: release fires ONLY on comp 12 (00_c_close)', () => {
  // MiniMap::onReleasedComponent @0xb4290 (144 B): `cmp r1,#0xc @0xb4298`,
  // `beq @0xb42b0 @0xb42a8`, else pop-return @0xb42ac (ignore tail).
  assert.equal(guestW32(0xb4298), 0xe351000c, 'release @0xb4298 cmp r1,#0xc');
  assert.equal(guestW32(0xb42a8), 0x0a000000, 'release @0xb42a8 beq (cond EQ)');
  assert.equal(guestBranchTarget(0xb42a8), 0xb42b0, 'beq lands in the comp-12 arm');
  assert.equal(guestW32(0xb42ac), 0xe8bd8070, 'non-12 pops home (ignore)');
});

test('rop4 minimap: comp-12 arm hides chrome, sounds 0x652, tails with no ChangeFrame', () => {
  // Arm: Activated(9,0) / Activated(0xb,0) / Activated(comp,0), then
  // Action(8,0xe) @0xb42e0-0xb42ec, sound, touch-reset tail @0x97d98.
  // No ChangeFrame here: the POP waits for the sprite motion to complete
  // (next test) — the Inventory SetCloseInvenMot shape, not a direct call.
  assert.equal(guestW32(0xb42b0), 0xe3a01009, 'arm @0xb42b0 Activated(9,0)');
  assert.equal(guestW32(0xb42e0), 0xe3a01008, 'arm @0xb42e0 Action comp 8');
  assert.equal(guestW32(0xb42e4), 0xe3a0200e, 'arm @0xb42e4 motion 0xe');
  assert.equal(guestBlTarget(0xb42ec), 0x492e4, 'arm @0xb42ec -> UI_SetComponentAction');
  assert.equal(guestW32(0xb42f4), 0xe3a01e65, 'arm @0xb42f4 mov r1,#0x650');
  assert.equal(guestW32(0xb42f8), 0xe2811002, 'arm @0xb42f8 add -> 0x652');
  assert.equal(guestBlTarget(0xb430c), 0xc9574, 'arm @0xb430c -> SoundMgr::PlaySound');
  assert.equal(guestBranchTarget(0xb4314), 0x97d98, 'arm tails to the touch-reset tail');
});

test('rop4 minimap: sprite-end (8,0xe) closes via ChangeFrame(3,2) = verb-3 POP', () => {
  // MiniMap::UI_OnSpriteEndFrame @0xb4214: r1==8 else ignore; r2==0xd is the
  // show arm; r2==0xe sets (3,2) and tails into GameImpl::ChangeFrame.
  // framemgr_proc (frame-1)=2 -> verb 3 ReturnFrame POP @0x4a138 — the SAME
  // verb as Inventory's CloseInven ChangeFrame(3,2), NOT the hub's verb 4.
  assert.equal(guestW32(0xb4214), 0xe3510008, 'endframe @0xb4214 cmp r1,#8');
  assert.equal(guestW32(0xb422c), 0xe352000d, 'endframe @0xb422c cmp r2,#0xd (show)');
  assert.equal(guestW32(0xb4234), 0xe352000e, 'endframe @0xb4234 cmp r2,#0xe (close)');
  assert.equal(guestW32(0xb423c), 0xe3a00003, 'close @0xb423c mov r0,#3');
  assert.equal(guestW32(0xb4240), 0xe3a01002, 'close @0xb4240 mov r1,#2');
  assert.equal(guestBranchTarget(0xb4248), 0x97bc8, 'close @0xb4248 -> ChangeFrame');
  assert.equal(ROP4_FRAME_CLASSES[15].cls, 'MiniMap', 'frame 15 is MiniMap');
  assert.equal(ROP4_VERBS[3].method, 'BaseFrame::ReturnFrame', 'verb 3 is ReturnFrame');
  assert.equal(ROP4_VERBS[3].addr, '0x4a138', 'verb-3 POP @0x4a138');
  assert.equal(ROP4_VERBS[3].semantics, 'pop', 'verb 3 pops to the pushing parent');
  assert.equal(ROP4_VERBS[4].semantics, 'pop-to-root', 'verb 4 (hub) is NOT used here');
});

test('rop4 minimap: open is SelectMenu idx-4 ChangeFrame(2,15), gated on gd+0x187a', () => {
  // SelectMenu idx-4 arm @0x97364: gd+0x187a (mov 0x1840 @0x97368 +
  // add 0x3a @0x9736c, read @0x97378) nonzero-gated, then
  // ChangeFrame(2,15) @0x973b0-0x973b8. Every open is PUSHed, so the
  // verb-3 return above is load-bearing: no close strands the player.
  assert.equal(guestW32(0x97368), 0xe3a03d61, 'gate @0x97368 mov r3,#0x1840');
  assert.equal(guestW32(0x9736c), 0xe283303a, 'gate @0x9736c add -> 0x187a');
  assert.equal(guestW32(0x97378), 0xe7d23003, 'gate @0x97378 ldrb [gd+off]');
  assert.equal(guestW32(0x973b0), 0xe3a00002, 'open @0x973b0 mov r0,#2');
  assert.equal(guestW32(0x973b4), 0xe3a0100f, 'open @0x973b4 mov r1,#0xf');
  assert.equal(guestBlTarget(0x973b8), 0x97bc8, 'open @0x973b8 -> ChangeFrame(2,15)');
});

/* ---------------- visit bank: gd+0x16AE, writer Init, mission-19 tail ---------------- */

test('rop4 minimap: visit accessors are a 1-bit LSB bank at gd+0x16AE, ids <= 0x4A', () => {
  // GetMiniMapSwitch @0x90f60: gd+0x1680+0x2e = gd+0x16AE -> GetBitSwitch.
  assert.equal(guestW32(0x90f60), 0xe1a02001, 'get @0x90f60 mov r2,r1');
  assert.equal(guestW32(0x90f64), 0xe2801d5a, 'get @0x90f64 add #0x1680');
  assert.equal(guestW32(0x90f68), 0xe281102e, 'get @0x90f68 add -> 0x16AE');
  assert.equal(guestBranchTarget(0x90f6c), 0x8fefc, 'get @0x90f6c -> GetBitSwitch');
  // SetMiniMapSwitch @0x92dfc: `cmp r1,#0x4a` guard (above-74 silent drop),
  // then SetBitSwitch at the same gd+0x16AE base.
  assert.equal(guestW32(0x92dfc), 0xe351004a, 'set @0x92dfc guard cmp r1,#0x4a');
  assert.equal(guestBlTarget(0x92e24), 0x8ff2c, 'set @0x92e24 -> SetBitSwitch');
  // All-complete tail: groups {1..7, 10..13, 15..36, 70..73} all set ->
  // SetMissionSwitch(19,1) @0x92a48 (RoP3's mission-15-on-open parallel).
  assert.equal(guestW32(0x92ee8), 0xe3a01013, 'tail @0x92ee8 mov r1,#0x13 (19)');
  assert.equal(guestW32(0x92eec), 0xe3a02001, 'tail @0x92eec mov r2,#1');
  assert.equal(guestBranchTarget(0x92ef4), 0x92a48, 'tail @0x92ef4 -> SetMissionSwitch');
});

test('rop4 minimap: the ONLY bank writer is Init stamping the current room on open', () => {
  // MiniMap::Init @0xb47b8 passes gd ([r5,#0x90]) to SetMiniMapSwitch.
  // Whole-binary BL sweep (see notes): no script opcode calls @0x92dfc and
  // no draw method calls @0x90f60 — the bank is stamp-on-open plus the
  // all-complete check, never a draw input.
  assert.equal(guestW32(0xb4800), 0xe5950090, 'init @0xb4800 ldr r0,[r5,#0x90] (gd)');
  assert.equal(guestBlTarget(0xb4804), 0x92dfc, 'init @0xb4804 -> SetMiniMapSwitch');
});

test('rop4 minimap: the port models the draw index (gd+0x187E) AND the visit bank (gd+0x16AE)', () => {
  // PostRender reads s8 gd+0x187E twice (@0xb4468/@0xb44f0) to index map art;
  // that cell is op113's saveByte4 — banked STATE (state4.js/vm-rop4.js).
  // [rop4-parity-saves] The gd+0x16AE visit bank IS banked now: `miniMapBytes4`, the Common record's +0x5d
  // lane (`FS_SaveCommonDGameData @0x8e26c`: `memcpy rec+0x5d <- gd+0x16ae len 0xa @0x8e338`), written by
  // `SetMiniMapSwitch @0x92dfc` (src/game/rop4/common4.js `setMiniMapSwitch4`, the mission-19 award).
  const s = extendRoP4State({});
  assert.equal(s.saveByte4, 0, 'saveByte4 (gd+0x187E) banked, default 0');
  assert.deepEqual(s.menuFlags4, [0, 0, 0], 'menu flags (gd+0x1878..7a) banked');
  assert.ok(Array.isArray(s.opaqueCommonBytes), 'opaqueCommonBytes lane exists');
  const minimapKeys = Object.keys(s).filter((k) => /minimap/i.test(k));
  assert.deepEqual(minimapKeys, ['miniMapBytes4'], 'the RoP4 minimap visit bank is modelled');
  assert.equal(s.miniMapBytes4.length, 10, 'gd+0x16AE, 10 bytes');
});

/* ---------------- scene-11 rows: comp identities ---------------- */

test('rop4 minimap: scene-11 blob rows pin comp 12 as 00_c_close', () => {
  const { rec, bytes } = readRaw('df1882_0');
  assert.equal(rec.size, 19718, 'df1882_0 size');
  const fix = JSON.parse(fs.readFileSync(FIX, 'utf8'));
  assert.equal(fix.format, 'roomofprey4-minimap-scene11-v1', 'owned fixture format');
  assert.equal(fix.sceneName, '11_GITA_MINIMAP', 'owned fixture scene');
  assert.equal(fix.comps.length, 14, 'scene 11 ships 14 comps');
  // Re-walk the raw record with the committed UIData shape (controls test)
  // and require the owned fixture to match byte-for-byte of meaning.
  const raw = Buffer.from(bytes);
  let off = 0;
  const u8 = () => raw[off++];
  const s16 = () => { const v = raw[off] | (raw[off + 1] << 8); off += 2; return v & 0x8000 ? v - 0x10000 : v; };
  off += 1 + u8() + 2; // name + groupCount
  assert.equal(off, 0x11, 'sceneCount at file+0x11');
  const scenes = u8();
  assert.equal(scenes, 27, '27 scenes');
  const labels = [];
  let comp12 = null;
  for (let s = 0; s < scenes; s += 1) {
    const sl = u8();
    const sname = Buffer.from(raw.slice(off, off + sl)).toString();
    off += sl;
    u8();
    const cc = u8();
    for (let c = 0; c < cc; c += 1) {
      const at = off;
      const cl = u8();
      const label = Buffer.from(raw.slice(off, off + cl)).toString().replace(/\0$/, '');
      off += cl;
      const x = s16();
      const y = s16();
      const wp = u8();
      const hp = u8();
      const art = u8();
      u8();
      const nf = u8();
      const frames = [];
      for (let i = 0; i < nf; i += 1) frames.push({ dx: s16(), dy: s16(), w: s16(), h: s16() });
      const nsub = u8();
      off += nsub * 0x56;
      if (s === 11) {
        labels.push(label);
        const fx = fix.comps[c];
        assert.equal(fx.label, label, `scene-11 comp ${c} label`);
        assert.equal(fx.art, art, `scene-11 comp ${c} wire art`);
        assert.equal(fx.at, `0x${at.toString(16)}`, `scene-11 comp ${c} wire offset`);
        if (c === 12) comp12 = { x, y, wp, hp, art, frames };
      }
    }
  }
  assert.deepEqual(
    labels,
    ['01_m_bg', '01_m_hand', '01_m_chang', '01_m_inven', '01_m_collect', '01_m_time',
      '01_m_map', '01_m_menu', '06_map_bg', '06_map_line', '06_map_chain', '06_map_floor',
      '00_c_close', '03_i_btn_back'],
    'scene-11 labels in comp order',
  );
  // Close rect by the committed rule (controls.js LAYOUT_STRUCT_ROP4):
  // X = 118 + (-8) + 50*400/100 = 310, Y = -117 + (-3) + 50*240/100 = 0.
  assert.deepEqual(comp12.frames, [{ dx: -8, dy: -3, w: 28, h: 30 }], 'comp-12 state-0 frame');
  assert.deepEqual(
    { x: comp12.x + comp12.frames[0].dx + (comp12.wp * 400) / 100,
      y: comp12.y + comp12.frames[0].dy + (comp12.hp * 240) / 100,
      w: 28, h: 30 },
    { x: 310, y: 0, w: 28, h: 30 },
    'comp-12 runtime rect (310,0,28,30)',
  );
  assert.equal(comp12.art, 2, 'comp-12 wire art 2 (shared close chrome)');
  assert.equal(off, raw.length, 'blob walk exact EOF');
});

/* ---------------- chrome: what is staged, what is not ---------------- */

test('rop4 minimap: submenu/close chrome is staged (shared), map chrome is not', () => {
  // Census tallies re-read, not trusted: a move here fails loudly.
  assert.equal(stagedManifest.coverage.total, '2881/2881', 'census total');
  // MOVED by the CG staging: eight containers / 32 children landed for assets
  // op20/21/25 show in reachable play, then the four draw arms, then the
  // argrole-23 live gaps. A move back toward the old numbers means
  // that staging was reverted and the CG effects paint nothing again.
  // +23 records / +106 children: the argrole-23 event sprites (LoadEvtSpr
  // @0x81100 img 1491+t0, draw fn @0x811ac) — proven live gaps whose native
  // draw arms reach them in play while the port painted none.
  assert.equal(stagedManifest.coverage.servedRecords, 540, 'served records 540 (was 537; +3 cursor trio df1876..df1878; before that 536/528/525/502/498/490)');
  assert.equal(stagedManifest.coverage.servedChildren, 1407, 'served children 1407 (was 1388; +19 cursor children)');
  assert.equal(stagedManifest.coverage.unreferenced.length, 370, 'unreferenced records 370 (was 373; cursor trio left the list)');
  assert.equal(uiDoc.assets.length, 51, 'UI group records (was 48; +3 cursor trio)');
  const ui = new Set(uiDoc.assets);
  // Scene-11 comps 0..7 (wire 8, 9..15) + comp 12 (wire 2): staged through
  // the SHARED submenu/close surfaces (controls-wire/inventory/menu-frame).
  for (const a of ['df1893_0', 'df1895_0', 'df1890_0', 'df1886_0']) {
    assert.ok(ui.has(a), `${a} served by the UI group`);
    assert.ok(fs.existsSync(path.join(IMG, `${a}.json`)), `${a} staged file on disk`);
  }
  // Map pictures (LoadGbm 0x88c+b-1, fixed 0x88c+7=0x893=2195): MOVED FORWARD
  // by the minimap build — the (2,15) frame is now BUILT, so the seven 178x116
  // pictures + the 24x18 marker are STAGED in the UI group (df2188_0..df2195_0
  // with staged files and a `minimap` surface row in ui.json). A move BACK to
  // "unserved" means the minimap staging was reverted and the frame paints no
  // map/marker again.
  const unref = new Set(stagedManifest.coverage.unreferenced);
  for (const name of ['df2188_0', 'df2189_0', 'df2194_0', 'df2195_0']) {
    assert.ok(!unref.has(name), `${name} is no longer unreferenced (staged for the built frame)`);
    assert.ok(ui.has(name), `${name} served by the UI group`);
    assert.ok(fs.existsSync(path.join(IMG, `${name}.json`)), `${name} has a staged file`);
  }
  // Wire arts 91/93/92/94 (06_map_bg/line/chain/floor) + 54 (btn_back):
  // no ui.json surface cites them (UI-auto binds only wires
  // 1..15/19..23/50/51/87/108..169 per rop4-stage.mjs).
  const cited = new Set();
  for (const s of uiDoc.surfaces) for (const id of s.ids || []) cited.add(String(id));
  for (const w of ['91', '92', '93', '94', '54']) {
    assert.ok(!cited.has(w), `wire ${w} cited by no staged surface`);
  }
});

test('rop4 minimap: LoadMiniMapImg pulls GrpMgr ids 0x88c+b-1 and 0x88c+7, both blob-decodable', () => {
  // LoadMiniMapImg @0xb41d8: r0 = idx + 0x880 + 0xc = idx + 0x88c, then
  // GrpMgr::LoadGbm. Init calls it with (frame+0x84 byte - 1) and with 7.
  assert.equal(guestW32(0xb41d8), 0xe2810d22, 'loader @0xb41d8 add r0,r1,#0x880');
  assert.equal(guestW32(0xb41dc), 0xe280000c, 'loader @0xb41dc add #0xc');
  assert.equal(guestBranchTarget(0xb41e0), 0x9ead8, 'loader @0xb41e0 -> GrpMgr::LoadGbm');
  assert.equal(guestBlTarget(0xb48f0), 0xb41d8, 'init @0xb48f0 loads (byte-1)');
  assert.equal(guestW32(0xb48fc), 0xe3a01007, 'init @0xb48fc mov r1,#7');
  assert.equal(guestBlTarget(0xb4900), 0xb41d8, 'init @0xb4900 loads image 7 -> id 2195');
  // Numbers only, never pixels: the strip decodes through the committed
  // decoder with the census dims (seven 178x116 map pictures + 24x18 fixed).
  const pictures = ['df2188_0', 'df2189_0', 'df2194_0'];
  for (const name of pictures) {
    const { rec, bytes } = readRaw(name);
    assert.equal(bytes.length, rec.size, `${name} size`);
    const k = decodeChild(bytes, { name: `${name}:raw` });
    assert.ok(k.kind.startsWith('gbm'), `${name} is a GBM image`);
    assert.equal(k.w, 178, `${name} width`);
    assert.equal(k.h, 116, `${name} height`);
  }
  const fixed = readRaw('df2195_0');
  assert.equal(fixed.bytes.length, fixed.rec.size, 'df2195_0 size');
  const kf = decodeChild(fixed.bytes, { name: 'df2195_0:raw' });
  assert.equal(kf.w, 24, 'df2195_0 width');
  assert.equal(kf.h, 18, 'df2195_0 height');
  // Distinct hashes: sampled pictures differ, not one repeated asset.
  const hashes = new Set(pictures.map((name) => byName.get(name).hash));
  assert.equal(hashes.size, pictures.length, 'sampled picture hashes distinct');
});
});

// --- tests/rop4-mobileaudio.test.js ---
await __suiteDescribe("rop4-mobileaudio", async () => {
/** GAME-PACK 4 (RoP4) mobile audio/save registry pins (no browser).
 *
 *  Owns ONLY this file. Pins the two phone-profile audio/save cases the
 *  mobile job added to tests/headless/rop4-mobile.mjs — ids, titles, tags,
 *  layer, the full phone context profile, and the ordinary fallback budget
 *  (no declared timeoutMs, exactly like the seven earlier mobile cases) —
 *  plus the module-wide mobile invariants, so a case that forgets the mobile
 *  tag or weakens its context fails fast here without launching Chromium.
 *  Never runs a game route, never touches product source.
 *
 *  What these cases claim: scene-163 entry BGM 6 produces sound through a
 *  live element (staged asset, full gain, loop wrap) with the SFX tail
 *  staged and voiced, backgrounding leaves pack-4 elements untouched
 *  (described, never decided); save by touch + reload + Continue resumes
 *  scene 163 with drift none and a lane-identical checkpoint. These pins
 *  must keep failing if anyone re-titles a case into the quick filter or
 *  drops the touch profile.
 */


const NEW_IDS = [
  'rop4-mobile-audio-bgm',
  'rop4-mobile-save-continue',
];

const byId = (id) => rop4MobileCases.find((c) => c.id === id);

test('rop4 mobile audio/save twins: two cases land with exact ids and titles', () => {
  // Twenty now: the M1 phone lane (0dbb9945b) added eleven touch cases
  // between canvas-tap and dialogue-read; this pin kept saying nine.
  assert.equal(rop4MobileCases.length, 20, 'eighteen earlier cases plus two audio/save cases');
  assert.deepEqual(rop4MobileCases.map((c) => c.id), [
    'rop4-mobile-boot-fit',
    'rop4-mobile-menu-touch',
    'rop4-mobile-skip-touch',
    'rop4-mobile-canvas-tap',
    'rop4-mobile-tap-lane',
    'rop4-mobile-select-touch',
    'rop4-mobile-route-touch',
    'rop4-mobile-item-popup-touch',
    'rop4-mobile-system-menu',
    'rop4-mobile-options',
    'rop4-mobile-ending-prompt',
    'rop4-mobile-countdown',
    'rop4-mobile-gallery',
    'rop4-mobile-battle',
    'rop4-mobile-qte',
    'rop4-mobile-dialogue-read',
    'rop4-mobile-dialogue-multipage',
    'rop4-mobile-select-timer-hold',
    ...NEW_IDS,
  ]);
  assert.equal(byId('rop4-mobile-audio-bgm').title,
    'Game pack 4 mobile: scene-163 entry BGM 6 plays audibly on the phone with the staged asset, full gain and loop wrap, SFX tail staged and voiced');
  assert.equal(byId('rop4-mobile-save-continue').title,
    'Game pack 4 mobile: save by touch, reload and Continue resumes scene 163 with drift none');
});

test('rop4 mobile audio/save twins: browser-live touch cases on the fallback budget', () => {
  for (const id of NEW_IDS) {
    const c = byId(id);
    assert.ok(c, `${id} present`);
    assert.equal(c.layer, 'browser-live', `${id}: browser-live`);
    assert.equal(typeof c.run, 'function', `${id}: runnable`);
    assert.equal(c.timeoutMs, undefined, `${id}: ordinary fallback budget, no declared timeoutMs`);
  }
  assert.deepEqual(byId('rop4-mobile-audio-bgm').tags, ['mobile', 'touch', 'audio', 'bgm', 'rop4', 'game4']);
  assert.deepEqual(byId('rop4-mobile-save-continue').tags, ['mobile', 'touch', 'save', 'continue', 'rop4', 'game4']);
  for (const id of NEW_IDS) {
    const haystack = `${byId(id).id} ${byId(id).title} ${byId(id).tags.join(' ')}`;
    assert.ok(!new RegExp('boot|remount|fixture').test(haystack), `${id}: stays out of the quick filter`);
  }
});

test('rop4 mobile audio/save twins: full phone profile, never a weakened context', () => {
  for (const id of NEW_IDS) {
    const c = byId(id);
    assert.deepEqual(c.contextOptions.viewport, { width: 390, height: 844 }, `${id}: mobile viewport`);
    assert.equal(c.contextOptions.deviceScaleFactor, 3, `${id}: mobile deviceScaleFactor`);
    assert.equal(c.contextOptions.isMobile, true, `${id}: isMobile flag`);
    assert.equal(c.contextOptions.hasTouch, true, `${id}: hasTouch (touchscreen taps need it)`);
    assert.ok(String(c.contextOptions.userAgent ?? '').includes('Android'), `${id}: UA names Android`);
    assert.ok(String(c.contextOptions.userAgent ?? '').includes('Mobile'), `${id}: UA names Mobile`);
  }
  assert.deepEqual(MOBILE_CONTEXT_OPTIONS.viewport, { width: 390, height: 844 }, 'shared profile stays 390x844');
});

test('rop4 mobile module: every case keeps the mobile tag and the full phone profile', () => {
  for (const c of rop4MobileCases) {
    assert.ok((c.tags ?? []).includes('mobile'), `${c.id}: tagged mobile`);
    assert.deepEqual(c.contextOptions.viewport, { width: 390, height: 844 }, `${c.id}: mobile viewport`);
    assert.equal(c.contextOptions.deviceScaleFactor, 3, `${c.id}: mobile deviceScaleFactor`);
    assert.equal(c.contextOptions.hasTouch, true, `${c.id}: mobile hasTouch`);
    assert.ok(String(c.contextOptions.userAgent ?? '').includes('Android'), `${c.id}: mobile UA names Android`);
    assert.ok(String(c.contextOptions.userAgent ?? '').includes('Mobile'), `${c.id}: mobile UA names Mobile`);
  }
});
});

// --- tests/rop4-mobiledialogue.test.js ---
await __suiteDescribe("rop4-mobiledialogue", async () => {
/** GAME-PACK 4 (RoP4) mobile dialogue/select registry pins (no browser).
 *
 *  Owns ONLY this file. Pins the three phone-profile dialogue/select cases
 *  the mobile job added to tests/headless/rop4-mobile.mjs — ids, titles,
 *  tags, layer, the full phone context profile, and the ordinary fallback
 *  budget (no declared timeoutMs, exactly like the four earlier mobile
 *  cases) — plus the module-wide mobile invariants, so a case that forgets
 *  the mobile tag or weakens its context fails fast here without launching
 *  Chromium. Never runs a game route, never touches product source.
 *
 *  What these cases now claim (dialogue-tap advance landed — see
 *  .analysis/rop4/spec-mobile/dialogue-tap-advance.md): a canvas tap while
 *  `wait === 'dialogue'` advances through the `onRoP4CanvasTap` dialogue
 *  branch (OK-advance `@0x85874`, host-owned page turns, whole-string
 *  `advanceDialogue` on the last page). Still unproven by touch: answering
 *  a select wait — `onRoP4CanvasTap` owns no select branch and the committed
 *  select layout carries no bar rects, so select-answer-by-touch stays out.
 *  These pins must keep failing if anyone re-titles a case into the quick
 *  filter or drops the touch profile.
 */


const NEW_IDS = [
  'rop4-mobile-dialogue-read',
  'rop4-mobile-dialogue-multipage',
  'rop4-mobile-select-timer-hold',
];

const byId = (id) => rop4MobileCases.find((c) => c.id === id);

test('rop4 mobile dialogue/select twins: the phone lane holds its exact ids and titles', () => {
  // Twenty now: the M1 phone lane (0dbb9945b) added eleven touch cases
  // between canvas-tap and the dialogue/select twins. The old note said
  // "nine" and kept saying it after the lane grew -- a count and a sentence
  // that disagree is how a pin starts lying.
  assert.equal(rop4MobileCases.length, 20, 'fifteen controls/M1 cases, three dialogue/select, audio-bgm, save-continue');
  assert.deepEqual(rop4MobileCases.map((c) => c.id), [
    'rop4-mobile-boot-fit',
    'rop4-mobile-menu-touch',
    'rop4-mobile-skip-touch',
    'rop4-mobile-canvas-tap',
    'rop4-mobile-tap-lane',
    'rop4-mobile-select-touch',
    'rop4-mobile-route-touch',
    'rop4-mobile-item-popup-touch',
    'rop4-mobile-system-menu',
    'rop4-mobile-options',
    'rop4-mobile-ending-prompt',
    'rop4-mobile-countdown',
    'rop4-mobile-gallery',
    'rop4-mobile-battle',
    'rop4-mobile-qte',
    ...NEW_IDS,
    // Landed by a job that died without a transcript; its files were good.
    'rop4-mobile-audio-bgm',
    'rop4-mobile-save-continue',
  ]);
  // The title says "canvas caption pixels" and THIS test only pins the id and
  // title — the pixel claim is the browser case's, not this file's. A paint
  // coverage audit scored this row as pixel-covered off the name alone, which is
  // exactly the id-is-not-coverage trap. Pinning the title verbatim keeps the
  // claim visible; it does not make this a paint assertion.
  assert.equal(byId('rop4-mobile-dialogue-read').title,
    'Game pack 4 mobile: scene-53 entry line held on the phone with byte-exact CP949 caption, layout pages and canvas caption pixels');
  assert.equal(byId('rop4-mobile-dialogue-multipage').title,
    'Game pack 4 mobile: scene-53 two-page line reached on the phone with the pause page boundary pinned');
  assert.equal(byId('rop4-mobile-select-timer-hold').title,
    'Game pack 4 mobile: scene-60 10s select left untouched on the phone never starts its clock and never answers, then answers on demand');
});

test('rop4 mobile dialogue/select twins: browser-live touch cases on the fallback budget', () => {
  for (const id of NEW_IDS) {
    const c = byId(id);
    assert.ok(c, `${id} present`);
    assert.equal(c.layer, 'browser-live', `${id}: browser-live`);
    assert.equal(typeof c.run, 'function', `${id}: runnable`);
    assert.equal(c.timeoutMs, undefined, `${id}: ordinary fallback budget, no declared timeoutMs`);
  }
  assert.deepEqual(byId('rop4-mobile-dialogue-read').tags, ['mobile', 'touch', 'dialogue', 'text', 'rop4', 'game4']);
  assert.deepEqual(byId('rop4-mobile-dialogue-multipage').tags, ['mobile', 'touch', 'dialogue', 'paging', 'rop4', 'game4']);
  assert.deepEqual(byId('rop4-mobile-select-timer-hold').tags, ['mobile', 'touch', 'select', 'timer', 'choice', 'rop4', 'game4']);
  for (const id of NEW_IDS) {
    const haystack = `${byId(id).id} ${byId(id).title} ${byId(id).tags.join(' ')}`;
    assert.ok(!new RegExp('boot|remount|fixture').test(haystack), `${id}: stays out of the quick filter`);
  }
});

test('rop4 mobile dialogue/select twins: full phone profile, never a weakened context', () => {
  for (const id of NEW_IDS) {
    const c = byId(id);
    assert.deepEqual(c.contextOptions.viewport, { width: 390, height: 844 }, `${id}: mobile viewport`);
    assert.equal(c.contextOptions.deviceScaleFactor, 3, `${id}: mobile deviceScaleFactor`);
    assert.equal(c.contextOptions.isMobile, true, `${id}: isMobile flag`);
    assert.equal(c.contextOptions.hasTouch, true, `${id}: hasTouch (touchscreen taps need it)`);
    assert.ok(String(c.contextOptions.userAgent ?? '').includes('Android'), `${id}: UA names Android`);
    assert.ok(String(c.contextOptions.userAgent ?? '').includes('Mobile'), `${id}: UA names Mobile`);
  }
  assert.deepEqual(MOBILE_CONTEXT_OPTIONS.viewport, { width: 390, height: 844 }, 'shared profile stays 390x844');
});

test('rop4 mobile module: every case keeps the mobile tag and the full phone profile', () => {
  for (const c of rop4MobileCases) {
    assert.ok((c.tags ?? []).includes('mobile'), `${c.id}: tagged mobile`);
    assert.deepEqual(c.contextOptions.viewport, { width: 390, height: 844 }, `${c.id}: mobile viewport`);
    assert.equal(c.contextOptions.deviceScaleFactor, 3, `${c.id}: mobile deviceScaleFactor`);
    assert.equal(c.contextOptions.hasTouch, true, `${c.id}: mobile hasTouch`);
    assert.ok(String(c.contextOptions.userAgent ?? '').includes('Android'), `${c.id}: mobile UA names Android`);
    assert.ok(String(c.contextOptions.userAgent ?? '').includes('Mobile'), `${c.id}: mobile UA names Mobile`);
  }
});
});

// --- tests/rop4-mxfont.test.js ---
await __suiteDescribe("rop4-mxfont", async () => {
/** RoP4 P2c: MXFont faces (assets 1683/1684 = records df533_0/df534_0).
 *
 *  Reads the RAW record dumps under `.analysis/rop4/analysis/records/`
 *  (never a served fallback). A declared record without its dump is a
 *  FAILURE, never a silent skip — no `{skip}` anywhere here.
 *
 *  Covers: (a) pair decode — both faces are raw GBM type-B sheets, 8bpp,
 *  100x100, 255-entry palette, 8+510+10000 = 10518 B exact-EOF, zero
 *  failures; (b) loader wiring — asset ids 0x693/0x694, record indices,
 *  fntOpen primary/secondary slots (`MX::fntOpen @0x428ec` blocks 1/2);
 *  (c) four byte-exact spot checks against `expectations.json`
 *  (secondary header+palette+row0, primary header+palette+row0, plus
 *  tail bytes); (d) whole-asset coverage — every byte resolves
 *  (header+palette+pixels == file size), 100 rows x stride 100;
 *  (e) faces differ (different palettes/pixels, identical geometry);
 *  (f) fail-closed decoders (short read / bad size / bad face tag throw).
 *
 *  NOT covered (UNKNOWN on purpose): codepoint -> sheet-cell mapping —
 *  no lookup table for the MXFont faces exists in the traced chain
 *  (`getCodePos @0x703a4` serves only the separate `loadFontChunk`
 *  domain, which `EFont::LoadFont` never calls), so no Hangul/ASCII cell
 *  identity is asserted; likewise `charmap`/`index` do not feed MXFont
 *  (no references in the EFont/MXFont call graph). See mxfont.js.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-mxfont', 'expectations.json');

const hex = (u8) => Buffer.from(u8).toString('hex');
const hex16 = (v) => v.toString(16).padStart(4, '0');

assert.ok(fs.existsSync(R4MAN), 'RoP4 manifest absent');
assert.ok(fs.existsSync(R4REC), 'RoP4 records dir absent');
assert.ok(fs.existsSync(FIX), 'mxfont expectations fixture absent');
const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const expect = JSON.parse(fs.readFileSync(FIX, 'utf8'));

const byIndex = new Map(manifest.records.map((r) => [r.index, r]));

function readRecord(index, wantName) {
  const rec = byIndex.get(index);
  assert.ok(rec, `record ${index} absent from manifest`);
  assert.equal(rec.name, wantName, `record ${index} name`);
  const p = path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  assert.ok(fs.existsSync(p), `record ${index} (${wantName}) dump absent`);
  const bytes = new Uint8Array(fs.readFileSync(p));
  assert.equal(bytes.length, rec.size, `record ${index} dump size matches manifest`);
  return bytes;
}

const firstBytes = readRecord(MXFONT_RECORD_FIRST, 'df533_0');
const secondBytes = readRecord(MXFONT_RECORD_SECOND, 'df534_0');

/* ------------------------- (a) pair decode ---------------------- */

test('RoP4 mxfont: wiring constants match the LoadFont immediates', () => {
  assert.equal(MXFONT_ASSET_FIRST, 0x693);
  assert.equal(MXFONT_ASSET_SECOND, 0x694);
  assert.equal(MXFONT_RECORD_FIRST, 1683);
  assert.equal(MXFONT_RECORD_SECOND, 1684);
  assert.equal(MXFONT_FACE_SIZE, 10518);
  assert.equal(firstBytes.length, MXFONT_FACE_SIZE);
  assert.equal(secondBytes.length, MXFONT_FACE_SIZE);
});

test('RoP4 mxfont: pair decodes exact-EOF, both faces 8bpp 100x100 pal255', () => {
  const pair = decodeMXFontPair(firstBytes, secondBytes);
  assert.equal(pair.exactEof, true);
  assert.equal(pair.byteLength, 2 * MXFONT_FACE_SIZE);
  for (const [face, which, asset, record, slotBase, slotCount] of [
    [pair.secondary, 'secondary', 0x693, 1683, 0x38, 0x3c],
    [pair.primary, 'primary', 0x694, 1684, 0x2c, 0x30],
  ]) {
    assert.equal(face.which, which);
    assert.equal(face.assetId, asset);
    assert.equal(face.recordIndex, record);
    assert.equal(face.slotBase, slotBase);
    assert.equal(face.slotCount, slotCount);
    assert.equal(face.exactEof, true);
    assert.equal(face.byteLength, MXFONT_FACE_SIZE);
    const s = face.sheet;
    assert.equal(s.kind, MXFONT_SHEET.kind);
    assert.equal(s.bpp, 8);
    assert.equal(s.flag, 0);
    assert.equal(s.w, 100);
    assert.equal(s.h, 100);
    assert.equal(s.paletteCount, 255);
    assert.equal(s.stride, 100);
    assert.equal(s.pixelBytes.length, 10000);
    // Whole-asset coverage: header + palette + pixels == file size.
    assert.equal(s.headerBytes + s.paletteCount * 2 + s.pixelBytes.length, firstBytes.length);
    // No 0xF81F key in either palette: transparency rewrite has no target.
    assert.equal(s.transparentIndex, -1);
    // fntOpen metric outcome on these bytes: n=0, loops skipped.
    assert.deepEqual({ ...face.metrics }, { mode: 0x64, dimA: 0, dimB: 0xff, dimC: 0, dimD: 0, count: 0 });
  }
});

/* ------------------- (c) byte-exact spot checks ----------------- */

test('RoP4 mxfont: spot 1 — secondary (1683) header8', () => {
  assert.equal(hex(firstBytes.slice(0, 8)), expect.secondary.header8);
});

test('RoP4 mxfont: spot 2 — primary (1684) header8', () => {
  assert.equal(hex(secondBytes.slice(0, 8)), expect.primary.header8);
});

test('RoP4 mxfont: spot 3 — secondary (1683) palette + first/last pixels', () => {
  const face = decodeMXFontFace(firstBytes, { which: 'secondary' });
  const pal = face.sheet.palette;
  assert.equal(hex16(pal[0]), expect.secondary.palette.idx0);
  assert.equal(hex16(pal[1]), expect.secondary.palette.idx1);
  assert.equal(hex16(pal[2]), expect.secondary.palette.idx2);
  assert.equal(hex16(pal[3]), expect.secondary.palette.idx3);
  assert.equal(hex16(pal[254]), expect.secondary.palette.idx254);
  assert.equal(hex(face.sheet.pixelBytes.slice(0, 32)), expect.secondary.pixelRow0First32);
  assert.equal(hex(firstBytes.slice(518, 522)), expect.secondary.pixelOffset518First4);
  assert.equal(hex(firstBytes.slice(-8)), expect.secondary.pixelLast8);
});

test('RoP4 mxfont: spot 4 — primary (1684) palette + first/last pixels', () => {
  const face = decodeMXFontFace(secondBytes, { which: 'primary' });
  const pal = face.sheet.palette;
  assert.equal(hex16(pal[0]), expect.primary.palette.idx0);
  assert.equal(hex16(pal[1]), expect.primary.palette.idx1);
  assert.equal(hex16(pal[2]), expect.primary.palette.idx2);
  assert.equal(hex16(pal[3]), expect.primary.palette.idx3);
  assert.equal(hex16(pal[254]), expect.primary.palette.idx254);
  assert.equal(hex(face.sheet.pixelBytes.slice(0, 32)), expect.primary.pixelRow0First32);
  assert.equal(hex(secondBytes.slice(518, 522)), expect.primary.pixelOffset518First4);
  assert.equal(hex(secondBytes.slice(-8)), expect.primary.pixelLast8);
});

/* ---------------- (d+e) coverage + faces differ ----------------- */

test('RoP4 mxfont: 100 rows x stride 100 resolve on both faces', () => {
  const pair = decodeMXFontPair(firstBytes, secondBytes);
  for (const face of pair.faces) {
    assert.equal(face.sheet.h, 100);
    assert.equal(face.sheet.pixelBytes.length, face.sheet.h * face.sheet.stride);
    // Every pixel byte is a valid palette index (< 255).
    for (let i = 0; i < face.sheet.pixelBytes.length; i += 1) {
      assert.ok(face.sheet.pixelBytes[i] < 255, `pixel ${i} out of palette range`);
    }
  }
});

test('RoP4 mxfont: faces share geometry, differ in palette and pixels', () => {
  const pair = decodeMXFontPair(firstBytes, secondBytes);
  const a = pair.secondary.sheet;
  const b = pair.primary.sheet;
  assert.equal(a.w, b.w);
  assert.equal(a.h, b.h);
  assert.equal(a.bpp, b.bpp);
  assert.notDeepEqual(a.palette, b.palette);
  assert.notDeepEqual(a.pixelBytes, b.pixelBytes);
});

/* ------------------------- (f) fail-closed ---------------------- */

test('RoP4 mxfont: short reads, bad sizes and bad face tags throw', () => {
  assert.throws(() => decodeMXFontFace(firstBytes.slice(0, 10517), { which: 'secondary' }), RangeError);
  assert.throws(() => decodeMXFontFace(new Uint8Array(10518), { which: 'secondary' }), RangeError);
  assert.throws(() => decodeMXFontFace(firstBytes, { which: 'tertiary' }), TypeError);
  assert.throws(() => decodeMXFontFace('not-bytes', { which: 'secondary' }), TypeError);
  assert.throws(() => decodeMXFontPair(firstBytes, secondBytes.slice(0, 100)), RangeError);
});
});

// --- tests/rop4-objscript.test.js ---
await __suiteDescribe("rop4-objscript", async () => {
/** GAME-PACK 4 (RoP4) SetObjScript family: ops 50/51/52/54 (+53 native-shape).
 *
 * Native oracle: `EventMgr::SetObjScript @0x884d8` reached from the onFunction
 * case `@0x8b06c` (all five ops; `mov r5,#1` CONTINUE, TickMovie cases 50-54
 * all -> DEFAULT `@0x86d30`). Sub-dispatch `sub r1,#0x32 / cmp #4 @0x884f0 /
 * addls @0x884f4`, slots 0..4 = ops 50..54 at
 * `@0x88510/@0x88584/@0x885b4/@0x885e4/@0x88544` (widths 4/2/2/6/3, exactly
 * `FUNCTION_WIDTHS_ROP4` — read, not re-derived).
 *
 * What an object script IS: live per-room Objects records (kinds 1=colAni
 * +8 / 2=ncolAni +0xc / 3=zones +4 / 4=doors +0 / 5=par +0x10) addressed by
 * evtIdx scan for kinds 1/3/4 and by direct record index for kinds 2/5
 * (`GetEventObjectIndex @0xbb68c`; -1 = absent -> silent return), PLUS
 * persistent per-map GameData switch bits re-applied at load by the *Idx
 * appliers (`@0x93028..@0x934d0` <- `ObjectAutoSet @0xa7ba0` <-
 * `LoadScene @0xab570`; whole-binary BL scan, no other callers).
 *
 * Effect-vs-state verdicts (reader address each way; NO cond and NO tick
 * reads any object bit — TickMovie 50-54 all hit DEFAULT):
 * - op50 motion: EFFECT (live +0x16/+0x18/+0x19 via SetMotion @0xbb3bc;
 *   read back only on the draw path, GetEvtObjectCol @0xbc240) + banked mot
 *   nibble shadow (gd+0x550 / gd+0xd3b, even bit HIGH nibble).
 * - op51 door state: EFFECT (live +0x0a draw byte via SetDoorState @0xbb224;
 *   the door hit-test gates only on +0x1a @0x5ebac) + banked bit gd+0x14b6.
 * - op52 door exist: STATE the VM banks (live +0x1a via SetDoorExist
 *   @0xbb228 gates CheckObject @0x5ebac) + banked bit gd+0x1598.
 * - op54 show: STATE the VM banks (live +0x0a via SetShow @0xbb3f4; zone
 *   reads @0x5ed54, colAni reads @0x5ec14; par draw-only) + per-kind bit.
 * Flow ALWAYS continues (return 1); id-miss and guard-drops are recorded,
 * never silent (native silent returns are replicated as observable effects,
 * cf. the ROP4_SELECT_SWITCH_GUARD precedent — never a no-op).
 *
 * Landing impact (measured vs fixtures): 337 reachable chunks hold a family
 * op (335 op50; the brief's 473 double-counts), 55 have the family as their
 * ONLY blocker, one shadowed op80 (sys bank 379 chunk 24 -> 201,
 * out-of-scene) becomes fireable, no new scene/ending (no
 * transition/cond/ending cells written).
 *
 * Test split: corpus/domain/room-pairing locks are GREEN now; every
 * `objScript ... (red-by-design)` test asserts the post-diff VM behaviour
 * (effect + bank cell + continue) and FAILS today (the VM halts with
 * `unsupported function opcode N (native case @0x8b06c)`).
 *
 * Reads only: committed src decoders, tests/fixtures/rop4-{scenario,
 * coverage,entry-edges,mapfile,objscript}, RAW A-band dumps.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const SCENARIO = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const CENSUS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-objscript', 'census.json'), 'utf8'));

const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(manifest.records.map((r) => [r.name, r]));
const readRecord = (name) => new Uint8Array(fs.readFileSync(
  path.join(R4REC, `${String(byName.get(name).index).padStart(4, '0')}-${byName.get(name).hash}.bin`)));
const mapCache = new Map();
function roomMap(aid) {
  if (!mapCache.has(aid)) {
    mapCache.set(aid, decodeRoP4MapFile(readRecord(`df${aid}_0`), { name: `df${aid}_0` }));
  }
  return mapCache.get(aid);
}

/** Synthetic map: funcs/conds supplied as hex (established select-test pattern). */
function synthMap(id, funcHexes, condHexes) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: funcHexes.length, chunks: funcHexes.map((hex, i) => ({ id: i, hex })) },
    conditions: { count: condHexes.length, chunks: condHexes.map((hex, i) => ({ id: i, hex })) },
    strings: { count: 0, entries: [] },
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

/** Post-diff bank read-backs (local: the landing job adds these homes to state4.js). */
function objBit(game, base, bit) {
  const bank = game.objSwitch4;
  assert.ok(bank instanceof Map, 'objSwitch4 bank missing (lands with the diff)');
  return bank.get(`${base}:${bit}`) ?? 0;
}
function objMot(game, base, bit) {
  const bank = game.objMotion4;
  assert.ok(bank instanceof Map, 'objMotion4 bank missing (lands with the diff)');
  return bank.get(`${base}:${bit}`) ?? 0;
}
function objEffect(session, op) {
  return session.effects.find((e) => e.type === 'objScript' && e.opcode === op) ?? null;
}

// ---- green: geometry + routing (read, never re-derived) ----

test('rop4 objscript: ops 50-54 route to case @0x8b06c with widths 4/2/2/6/3', () => {
  assert.deepEqual(
    [50, 51, 52, 53, 54].map((op) => ROP4_FUNCTION_ROUTES[op].addr),
    [0x8b06c, 0x8b06c, 0x8b06c, 0x8b06c, 0x8b06c],
  );
  assert.deepEqual(
    [50, 51, 52, 53, 54].map((op) => FUNCTION_WIDTHS_ROP4[op]),
    [4, 2, 2, 6, 3],
  );
  assert.equal(ROP4_GEOMETRY.functionOpcodeMax, 120);
});

// ---- green: live corpus census reproduces the fixture (all 2,116 sites) ----

test('rop4 objscript: live byte-scan reproduces site counts + kind domains', () => {
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(SCENARIO, 'utf8')));
  const banks = [...scenario.byScene.values(), ...scenario.bySystem.values()];
  const sites = { 50: 0, 51: 0, 52: 0, 53: 0, 54: 0 };
  const kinds = { 50: new Set(), 54: new Set() };
  for (const rec of banks) {
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < b.length) {
        const op = b[i++];
        const w = FUNCTION_WIDTHS_ROP4[op];
        if (op in sites) {
          sites[op] += 1;
          if (op === 50 || op === 54) kinds[op].add(b[i]);
        }
        i += w;
      }
    }
  }
  for (const op of [50, 51, 52, 53, 54]) {
    assert.equal(sites[op], CENSUS.ops[String(op)].counts.sites, `op ${op} sites`);
  }
  assert.deepEqual([...kinds[50]].sort((a, b) => a - b), CENSUS.ops['50'].domains.kinds);
  assert.deepEqual([...kinds[54]].sort((a, b) => a - b), CENSUS.ops['54'].domains.kinds);
  // op54 kind 4 (door arm @0x88640) is dead in data; doors are driven by op51.
  assert.ok(!kinds[54].has(4), 'op54 kind 4 has zero corpus sites');
});

// ---- green: every checked operand id resolves in its own room table ----

test('rop4 objscript: op ids resolve to live records in their own rooms', () => {
  // scene 96 (map df76): op52 id 16 is a door evtIdx here.
  assert.ok(doorsOf(roomMap(76)).map((d) => d.evtIdx).includes(16));
  // op50 kind-1 evtIdx ids pair with colAni tables.
  assert.ok(colAniOf(roomMap(58)).map((d) => d.evtIdx).includes(30));
  assert.ok(colAniOf(roomMap(82)).map((d) => d.evtIdx).includes(29));
  assert.ok(colAniOf(roomMap(94)).map((d) => d.evtIdx).includes(30));
  // op54 kind-3 evtIdx ids pair with zone tables.
  assert.ok(zonesOf(roomMap(38)).map((d) => d.evtIdx).includes(23));
  assert.ok(zonesOf(roomMap(50)).map((d) => d.evtIdx).includes(10));
  assert.ok(zonesOf(roomMap(53)).map((d) => d.evtIdx).includes(11));
  assert.ok(zonesOf(roomMap(59)).map((d) => d.evtIdx).includes(6));
});

// ---- red-by-design: the VM diff (effect + bank cell + continue) ----

test('rop4 objScript op50 (red-by-design): motion records effect + mot bank, continues', () => {
  // op50 [kind=1, id=6, motA=2, motB=1] (df76-shaped operands).
  const session = freshSession([synthMap(920, ['3201060201'], ['00'])]);
  const snap = session.loadMap(920);
  assert.equal(snap.wait, null);
  const effect = objEffect(session, 50);
  assert.deepEqual(
    [effect.kind, effect.id, effect.motA, effect.motB],
    [1, 6, 2, 1],
  );
  // Mot bank stores motA (the +0x16 value) at the colAni base gd+0x550.
  assert.equal(objMot(session.game, '0x550', 6), 2);
});

test('rop4 objScript op51 (red-by-design): inverted state latches + door-state bit, continues', () => {
  // op51 [doorEvtIdx=16, inv=0] -> state 1 (RSBS @0x8859c); inv=1 -> state 0.
  const session = freshSession([synthMap(921, ['331000'], ['00'])]);
  const snap = session.loadMap(921);
  assert.equal(snap.wait, null);
  assert.equal(objEffect(session, 51).state, 1);
  assert.equal(objBit(session.game, '0x14b6', 16), 1);
  const off = freshSession([synthMap(922, ['331001'], ['00'])]);
  assert.equal(off.loadMap(922).wait, null);
  assert.equal(objEffect(off, 51).state, 0);
  assert.equal(objBit(off.game, '0x14b6', 16), 0);
});

test('rop4 objScript op52 (red-by-design): exist latches + door-exist bit, continues', () => {
  // op52 [doorEvtIdx=11, exist=1] (corpus operands).
  const session = freshSession([synthMap(923, ['340b01'], ['00'])]);
  const snap = session.loadMap(923);
  assert.equal(snap.wait, null);
  assert.equal(objEffect(session, 52).exist, 1);
  assert.equal(objBit(session.game, '0x1598', 11), 1);
});

test('rop4 objScript op54 (red-by-design): zone show latches + zone bit, continues', () => {
  // op54 [kind=3, id=11, show=0] (df53-shaped operands).
  const session = freshSession([synthMap(924, ['36030b00'], ['00'])]);
  const snap = session.loadMap(924);
  assert.equal(snap.wait, null);
  assert.equal(objEffect(session, 54).show, 0);
  assert.equal(objBit(session.game, '0x1131', 11), 0);
});

test('rop4 objScript guards (red-by-design): invalid kind skips, over-guard drops, both continue', () => {
  // op50 kind=3 is rejected by the kind-1<=1 guard (@0xbca98): recorded skip.
  const bad = freshSession([synthMap(925, ['3203060201'], ['00'])]);
  assert.equal(bad.loadMap(925).wait, null);
  assert.equal(objEffect(bad, 50).skipped, true);
  // Bit past the colAni-show guard (< 0xe10) drops observably, like the
  // select-switch guard precedent — never a silent no-op.
  const drop = freshSession([synthMap(926, ['3201060201'], ['00'])]);
  assert.equal(drop.loadMap(926).wait, null);
  const over = objEffect(drop, 50);
  assert.ok(over !== null);
});

test('rop4 objScript op53/op54-kind4 (red-by-design): native-shape arms continue', () => {
  // op53 [kind=1, id=6, x=16, y=-32]: live-only reposition, zero corpus sites.
  const move = freshSession([synthMap(927, ['3501061000e0ff'], ['00'])]);
  assert.equal(move.loadMap(927).wait, null);
  const effect = objEffect(move, 53);
  assert.deepEqual([effect.x, effect.y], [16, -32]);
  // op54 kind=4 door arm (@0x88640): zero sites, synthetic proof only.
  const door = freshSession([synthMap(928, ['36041001'], ['00'])]);
  assert.equal(door.loadMap(928).wait, null);
  assert.equal(objEffect(door, 54).state, 1);
  assert.equal(objBit(door.game, '0x14b6', 16), 1);
});
});

// --- tests/rop4-online-story-cancel.test.js ---
await __suiteDescribe("rop4-online-story-cancel", async () => {
const scenario = JSON.parse(fs.readFileSync(new URL('../public/assets4/scenario.json', __TESTS_URL)));

function originalSite(sceneId, functionId) {
  const scene = scenario.scenes.find(x => x.id === sceneId);
  const session = new RoP4GameSession({
    maps: [{ ...scene, imageId: 0, doors: [] }], sprites: [],
    imageDimensions: new Map([[0, { w: 400, h: 240 }]]), gamePack: { id: 4 }, clearCount: 0,
  });
  session.hostEpisodeBuy4 = true;
  session.installCash4([0, 0, 1]);
  session.loadMap(sceneId);
  session.stopScript4('original purchase site fixture');
  session.funcQueue.push({ id: functionId, pc: 0, instructions: session.decodeFunction(scene, functionId) });
  // F0 in scene89 has the native black-screen fade and script popup ahead
  // of op22. Skipping clears those script-owned waits without answering op22.
  for (let n = 0; n < 300 && session.wait !== 'episodebuy'; n += 1) {
    session.skipping = true;
    session.tick();
    if (session.wait === 'popup') session.resolvePopup();
  }
  assert.equal(session.wait, 'episodebuy');
  return session;
}

test('original episode cancel functions arm native op39 title return for scenes48/89', () => {
  const native = fs.readFileSync(new URL('../.analysis/rop4/native/libroomofprey4.arm32', __TESTS_URL));
  assert.equal(native.readUInt32LE(0x8b6d8), 0xe3a03001, 'op39 mov1');
  assert.equal(native.readUInt32LE(0x8b6dc), 0xe5c430b8, 'op39 EventMgr+0xb8 title flag');
  assert.equal(native.readUInt32LE(0x89470), 0xe2508000, 'TickEvent r8 receives IsCameraMoving result');
  assert.equal(native.readUInt32LE(0x89474), 0x1affffda, 'nonzero moving result returns before title flag, leaving r8=0 on title branch');
  assert.equal(native.readUInt32LE(0x895e8), 0xe3a00001, 'TickEvent ChangeFrame operation1');
  assert.equal(native.readUInt32LE(0x895ec), 0xe1a01008, 'TickEvent native title frame index');
  for (const [scene, chunk, eventId, cancelHex] of [[48, 10, 6, '5b01000527'], [89, 0, 2, '27']]) {
    const session = originalSite(scene, chunk);
    const cond = session.mapsById.get(scene).conditions.chunks.find(x => x.id === eventId);
    const target = session.mapsById.get(scene).functions.chunks.find(x => x.id === parseInt(cond.hex, 16));
    assert.equal(target.hex, cancelHex, 'original cancel condition selects original title-exit bytes');
    session.resolveEpisodeBuy4(false);
    assert.equal(session.titleFlag4, 0, 'RunEpBuyEvent @0x88f1c only dispatches t2; the decline function raises the flag');
    for (let n = 0; n < 300 && session.pendingRequest?.type !== 'titleReturn'; n += 1) {
      session.skipping = true; session.tick();
    }
    assert.equal(session.titleFlag4, 1, 'strb 1,[EventMgr,#0xb8] @0x8b6dc');
    assert.deepEqual(session.pendingRequest, { type: 'titleReturn', mapId: scene, due: true },
      'TickEvent @0x89480 -> ChangeFrame(1, 0) @0x895e8 once the decline function ran out');
    assert.equal(session.effects.some(x => x.opcode === 39 && x.type === 'soundStop'), true);
    assert.equal(session.effects.filter(x => x.type === 'titleReturn').length, 1);
    assert.equal(session.dispatchEvent(255, eventId), false, 'the freed GameFrame takes no further event');
    session.resetTransient();
    assert.equal(session.titleFlag4, 0, 'a fresh EventMgr clears +0xb8 (@0x8c024)');
    assert.equal(session.pendingRequest, null, 'a fresh game clears a stale title return');
  }
});

test('episode success keeps its VM contract; an ordinary op39 arms the same title return (strb @0x8b6dc is unconditional)', () => {
  const session = originalSite(48, 10);
  session.resolveEpisodeBuy4(true);
  assert.equal(session.titleFlag4, 0);
  assert.equal(session.pendingRequest, null);
  assert.equal(session.rop4PendingGoto, 5);
  session.stopScript4('ordinary op39 fixture');
  session.rop4PendingGoto = null;
  const map = session.mapsById.get(48);
  session.funcQueue.push({ id: 2, pc: 0, instructions: session.decodeFunction(map, 2) });
  for (let n = 0; n < 300 && session.pendingRequest === null; n += 1) {
    session.skipping = true; session.tick();
  }
  assert.equal(session.titleFlag4, 1);
  assert.deepEqual(session.pendingRequest, { type: 'titleReturn', mapId: 48, due: true },
    'scene 48 F2 run without a decline still ends at ChangeFrame(1, 0): no episode state gates the native flag');
});
});

// --- tests/rop4-op29expiry.test.js ---
await __suiteDescribe("rop4-op29expiry", async () => {
/** RoP4 op29 wall-clock expiry dispatch — CLOSED 2026-09-17.
 *
 * Owns: this file + tests/fixtures/rop4-op29expiry/. Reads (never writes):
 * src/game/rop4/*, every other fixture. No browser. No src/ writes. No sweep,
 * lane or browser walk — this file runs individually, by name.
 *
 * Standing UNKNOWN this closes: "op29's wall-clock expiry dispatch — banked,
 * never fired (no Draw tick)". Every native address below was re-verified
 * today from `.analysis/rop4/native/libroomofprey4.arm32` (Capstone 5.0.7,
 * file offset == vaddr; whole-binary `bl`-target sweep for the caller table),
 * not copied from notes. Corpus facts are re-measured live from
 * tests/fixtures/rop4-scenario/scenario.json against
 * tests/fixtures/rop4-op29expiry/expiry.json.
 *
 * Chain (address per step): op29 = SetParam1 0x1d arm @0x887c8 via case
 * @0x8b594 (slot 0x8ae88, width 3, epilogue mov r5,#1 @0x8b5a4 CONTINUE):
 * value = s16 LE (UM_ByteToInt16 @0x887d0), `ble @0x887e0` -> InsTimerOff
 * @0x91564 tail (@0x88874-888), else `smulbb x0x3e8 @0x887ec`, s8 event
 * (`ldrsb @0x887f4`), `bl InsTimerOn @0x91bd8 @0x88804` (limit strd @0x91be8,
 * runFlag := 1 @0x91bf4, wall clock @0x97f68, base @0x91c08/@0x91c28, event
 * strb @0x91c2c, tail InsTimerPause @0x91b28). Expiry: ProcInsTimer @0x91e4c
 * (runFlag gate @0x91e54-70, pause gate @0x91e78-88, 64-bit limit compare
 * @0x91e94-eb4) calls CheckAndDoEvent(-1, s16(event)) @0x88eb8 @0x91edc ->
 * DoEvent @0xa0010 (scene-local COND bank +0x18 @0xa003c) -> TickEvent
 * @0x8935c, then InsTimerOff @0x91564 @0x91ee4 (the one-shot: runFlag := 0
 * @0x91580, event := 0xff @0x91584-88). Sole caller @0x9672c (whole-binary
 * sweep: exactly one `bl` to @0x91e4c) sits in `GameFrame::PreRender`
 * @0x965d0 behind the `[gd+0x1929] != 0` gate @0x96720-28, EVERY frame.
 * H1 `op29-expiry-never-fires` CLOSED: the port pumps it per tick through
 * `RoP4GameSession.tickInsTimerB4` (clock-injected like `tickTimer4`; a
 * no-clock session stays frozen), dispatches the expiry through the shared
 * deferred tail, and the checkpoint carries the DGame remaining-u64 +
 * event-byte lanes. TickMovie-29 -> DEFAULT @0x86d30 (slot
 * 0x86afc+29*4 = 0x86b70, verified): no park on any contract.
 *
 * Reachability: the corpus expiry event is 3; cond-3 of scene 102 is the bare
 * ref F5 (dialogue/motions/bit-829 write, no ending-gate 39/42/118). F5's bit
 * write is the ONLY writer of event bit 829, which diverts scene-102 conds
 * 1/6/7/8/17/29 to earlier funcs — every one of which already drains
 * statically (zero fail-closed ops). NO count moves (36/40 purchased, 22/40
 * free, closure 153/107/32 stand).
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const read = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const FIX = read('tests/fixtures/rop4-op29expiry/expiry.json');
const FP = read('tests/fixtures/rop4-greedyhead/fingerprints.json');
const reach2 = read('tests/fixtures/rop4-reach2/reach2.json');
const closure = read('tests/fixtures/rop4-entry-edges/closure.json');
const scenario = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8'));

const W = [...FUNCTION_WIDTHS_ROP4];
const s16 = (lo, hi) => {
  const w = (lo & 0xff) | ((hi & 0xff) << 8);
  return w > 32767 ? w - 65536 : w;
};

/** Synthetic single-chunk map for isolated op units. */
function synthMap(id, funcHex) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

function decodeFuncChunk(hex) {
  const b = Buffer.from(hex, 'hex');
  const out = [];
  let i = 0;
  while (i < b.length) {
    const op = b[i++];
    const ob = [...b.subarray(i, i + W[op])];
    i += W[op];
    out.push([op, ob]);
  }
  return out;
}

function decodeCorpusSites(op) {
  const out = [];
  const recs = scenario.scenes.map((r) => ['scene', r.id, r.functions.chunks])
    .concat(scenario.systemBanks.map((r) => ['bank', r.assetId, r.functions.chunks]));
  for (const [kind, id, chunks] of recs) {
    for (const c of chunks) {
      const ops = decodeFuncChunk(c.hex);
      ops.forEach(([o, ob], k) => {
        if (o === op) out.push({ kind, id, chunk: c.id, ops: ob, last: k === ops.length - 1 });
      });
    }
  }
  return out;
}

/** Harness: real scene-102 cond bank, stub funcs; marks run op65(n) (delay park). */
function scene102Harness(marks) {
  const s102 = scenario.scenes.find((r) => r.id === 102);
  const chunks = [];
  for (let id = 0; id < s102.functions.chunks.length; id += 1) {
    chunks.push({ id, hex: marks?.[id] ?? '4100' }); // op65(0): store + continue
  }
  return freshSession([{
    id: 900,
    imageId: 0,
    doors: [],
    functions: { count: chunks.length, chunks },
    conditions: s102.conditions,
    strings: { count: 0, entries: [] },
  }]);
}

// ---------- geometry ----------

test('rop4 op29expiry: native case address + width + run route', () => {
  assert.equal(ROP4_FUNCTION_ROUTES[29].addr, 0x8b594); // SetParam1 twin word
  assert.equal(0x8ae14 + 29 * 4, 0x8ae88); // jump-table slot -> @0x8b594
  assert.equal(W[29], 3);
  assert.equal(ROP4_FUNCTION_ROUTES[29].route, 'run');
});

// ---------- corpus measurement (measure before theorising) ----------

test('rop4 op29expiry: single corpus site reproduces live (scene 102 F14)', () => {
  const live = decodeCorpusSites(29);
  assert.equal(live.length, 1);
  assert.deepEqual(
    live.map((s) => [s.kind, s.id, s.chunk, s.ops]),
    [['scene', 102, 14, [20, 0, 3]]],
  );
  const reachS = new Set(reach2.restated.scenes);
  const reachB = new Set(closure.banks);
  const inScope = live.filter((s) => (s.kind === 'scene' ? reachS.has(s.id) : reachB.has(s.id)));
  assert.equal(inScope.length, 1, 'the arming site is reachable');
  assert.equal(FP.op29?.sites ?? 1, 1);
});

// ---------- arm semantics ----------

test('rop4 op29expiry: arm programs the 0x1900 block and continues', () => {
  const session = freshSession([synthMap(920, '1d140003')]);
  assert.equal(session.loadMap(920).wait, null); // mov r5,#1 @0x8b5a4
  // `InsTimerOn @0x91bd8` also stamps the wall base [gd+0x1918] (`bl
  // currentTime @0x91bfc`, `str @0x91c08`) and zeroes the rebase acc
  // [gd+0x1920] (`strd @0x91c28`) — the port stamps lazily on the first
  // tick with a live clock (stampMs null until then).
  // [rop4-parity-saves] InsTimerOn @0x91bd8 ends with InsTimerPause(0) @0x91c30 + tail
  // InsTimerPause(1) @0x91c40: the timer is ARMED PAUSED (`paused: 1`); state 3 runs it.
  assert.deepEqual(session.game.insTimerB4, { limitMs: 20000, eventId: 3, runFlag: 1, accMs: 0, stampMs: null, paused: 1 });
  assert.deepEqual(
    session.effects.find((e) => e.type === 'timerProgram' && e.opcode === 29),
    {
      type: 'timerProgram', mapId: 920, opcode: 29, operands: [20, 0, 3],
      value: 20, event: 3, limitMs: 20000, via: 'op29program',
    },
  );
  assert.equal(session.game.timerLatch4, -1, 'op29 never stores the +0xea latch');
  assert.deepEqual(
    [session.game.insTimer4.accMs, session.game.insTimer4.runFlag,
      session.game.insTimer4.durSs, session.game.insTimer4.expiryEvt],
    [0, 0, 0, 0],
    'op29 never touches the op44/45/46 cell block (bank separation)',
  );
});

test('rop4 op29expiry: stop arms clear runFlag and event (InsTimerOff @0x91564)', () => {
  for (const [id, hex] of [[921, '1d000003'], [922, '1dffff00']]) {
    const session = freshSession([synthMap(id, hex)]);
    assert.equal(session.loadMap(id).wait, null);
    // The full `InsTimerInit @0x91528` zero of the block (incl. acc + stamp).
    assert.deepEqual(session.game.insTimerB4, { limitMs: 0, eventId: -1, runFlag: 0, accMs: 0, stampMs: null, paused: 0 });
  }
  // (InsTimerInit @0x91528 zeroes the pause byte too: `paused: 0` after every stop)
});

// ---------- the pump: H1 `op29-expiry-never-fires` closed ----------

test('rop4 op29expiry: no clock stays frozen; a clock fires the expiry once through the tail', () => {
  // No clock injected: the wall pump NEVER guesses time (tick() without
  // nowMs leaves the block armed and silent).
  const frozen = freshSession([synthMap(923, '1d140003')]);
  frozen.loadMap(923);
  const before = frozen.effects.length;
  for (let i = 0; i < 50; i += 1) frozen.tick();
  assert.deepEqual(frozen.game.insTimerB4, { limitMs: 20000, eventId: 3, runFlag: 1, accMs: 0, stampMs: null, paused: 1 });
  assert.equal(frozen.effects.length, before, 'no expiry effect over 50 clockless ticks');
  assert.ok(!frozen.effects.some((e) => e.expired === true), 'no timerExpiry');
  assert.equal(frozen.snapshot().wait, null);
  // With a clock: PreRender pumps ProcInsTimer @0x91e4c EVERY frame (gate
  // @0x96720-28); the first tick stamps [gd+0x1918] (`currentTime @0x97f68`
  // lazy analog), elapsed walks wall-clock, and expiry fires at
  // `limit <= elapsed` (@0x91e94-0x91f44): CheckAndDoEvent(-1, s8[gd+0x190c])
  // @0x88eb8 @0x91edc deferred one frame (the tickTimer4/op45 idiom) +
  // InsTimerOff @0x91564 @0x91ee4 consumed at fire. The cond bank is EMPTY
  // here, so the dispatch is the native silent miss (scene 102's real target
  // is the bare ref F5 — proved live in the next test).
  // The entry C0 (bare ref F0) arms the timer; the bank holds no chunk id 3,
  // so the expiry dispatch is the native silent miss (scene 102's real
  // target is the bare ref F5 — proved live further down).
  const live = freshSession([synthMap(930, '1d140003')]);
  live.loadMap(930);
  live.tick(0); // stamp: elapsed 0
  assert.deepEqual([live.game.insTimerB4.stampMs, live.game.insTimerB4.runFlag], [0, 1]);
  live.tick(19999); // @0x91f44 bgt: limit > elapsed -> return arm
  assert.equal(live.effects.some((e) => e.type === 'insTimerExpiry'), false);
  assert.equal(live.game.insTimerB4.runFlag, 1);
  live.tick(20000); // limit <= elapsed: fire
  const fx = live.effects.find((e) => e.type === 'insTimerExpiry');
  assert.equal(fx.event, 3, 'the third operand is the expiry event id (@0x91c2c)');
  assert.equal(fx.via, 'procInsTimer');
  assert.deepEqual(live.game.insTimerB4, { limitMs: 0, eventId: -1, runFlag: 0, accMs: 0, stampMs: null, paused: 0 },
    'InsTimerOff @0x91564 consumed ONCE at fire (hit or miss — @0x91ee4 runs regardless)');
  assert.equal(live.rop4PendingGoto, 3);
  live.tick(20001); // the deferred tail dispatches (empty bank = silent miss)
  assert.equal(live.rop4PendingGoto, null);
  for (let i = 0; i < 10; i += 1) live.tick(30000 + i);
  assert.equal(live.effects.filter((e) => e.type === 'insTimerExpiry').length, 1,
    'one-shot: the consumed block never re-fires');
});

// ---------- timerLatch4 still has zero in-port readers ----------

test('rop4 op29expiry: timerLatch4 still has zero in-port readers', () => {
  // Behavioural, not textual: corrupt the banked latch to every return-class
  // value and show ticks + the cond-3 dispatch are bit-identical. (The native
  // clears +0xea := -1 @0x89578 on the op45 TickEvent path; the port's banked
  // value rides stale — unobservable, so no diff is proposed.)
  const run = (latch) => {
    const session = scene102Harness({ 5: '4101' });
    session.loadMap(900);
    session.game.timerLatch4 = latch;
    for (let i = 0; i < 5; i += 1) session.tick();
    const afterTicks = JSON.stringify([session.effects, session.snapshot().wait]);
    session.dispatchEvent(255, 3); // the op29 expiry edge, driven live
    return `${afterTicks}|${session.snapshot().wait}|${session.delayTicks}`;
  };
  const base = run(-1);
  for (const latch of [0, 1, 42]) assert.equal(run(latch), base, `latch ${latch} unobservable`);
});

// ---------- what the expiry dispatches and reaches ----------

test('rop4 op29expiry: expiry dispatches scene-local cond 3, which is the bare ref F5', () => {
  const s102 = scenario.scenes.find((r) => r.id === 102);
  const cond3 = s102.conditions.chunks.find((c) => c.id === 3);
  assert.equal(cond3.hex, '05'); // single byte < 0x80: func-ref, 5 < 69 valid
  // Driven live through the shared dynamic helper's exact callee
  // (dispatchEvent: DoEvent over the scene-local bank, miss = silent no-op).
  // F5 is marked op65(1): a delay park proves F5 — and only F5 — enqueued.
  const session = scene102Harness({ 5: '4101' });
  assert.equal(session.loadMap(900).wait, null);
  session.dispatchEvent(255, 3);
  assert.equal(session.snapshot().wait, 'delay');
  assert.equal(session.delayTicks, 1, 'cond 3 enqueued F5');
  session.tick();
  assert.equal(session.snapshot().wait, null);
  // Control: cond 4 is the bare ref F67 (stub op65(0)) — continues.
  const control = scene102Harness({ 5: '4101' });
  control.loadMap(900);
  control.dispatchEvent(255, 4);
  assert.equal(control.snapshot().wait, null, 'harness discriminates: F67 continues');
});

test('rop4 op29expiry: bit 829 diverts cond 1 from F4 to F3 (live diversion)', () => {
  // F14 (the arming chunk) writes bit 833 live; F5 (the expiry target) is the
  // ONLY writer of bit 829. Cond 1 = [829? F3] / [833? F4] / else F3: setting
  // 829 suppresses the F4 arm. Marks: F3 parks 1 tick, F4 parks 2.
  const run = (bits) => {
    const session = scene102Harness({ 3: '4101', 4: '4102' });
    session.loadMap(900);
    for (const b of bits) setSwitchEvent(session.game, b, 1);
    session.dispatchEvent(255, 1);
    return [session.snapshot().wait, session.delayTicks];
  };
  assert.deepEqual(run([]), ['delay', 1], 'neither bit: fall-through F3');
  assert.deepEqual(run([833]), ['delay', 2], 'live state (F14 wrote 833): F4');
  assert.deepEqual(run([829, 833]), ['delay', 1], 'expiry state: 829 diverts F4 -> F3');
});

test('rop4 op29expiry: every expiry-reachable func already drains — no count moves', () => {
  // Reachable set: F5 direct + the six 829-diverted funcs (conds 1/6/7/8/17/29;
  // cond 29 duplicates cond 8's windows). Each must hold zero fail-closed ops
  // (else firing would add a static edge the drain lacks) and no ending-gate
  // 39/42/118 (F50's op93s are implemented — route run — so they drain too).
  const s102 = scenario.scenes.find((r) => r.id === 102);
  const funcHex = (id) => s102.functions.chunks.find((c) => c.id === id).hex;
  const run = new Set(ROP4_FUNCTION_ROUTES.filter((r) => r.route === 'run').map((r) => r.op));
  const fixtureOps = { 3: null, 5: FIX.expiryTarget.funcOps };
  for (const id of [3, 5, 8, 16, 20, 21, 22, 50]) {
    const ops = decodeFuncChunk(funcHex(id)).map(([o]) => o);
    if (fixtureOps[id]) {
      assert.deepEqual(
        decodeFuncChunk(funcHex(id)), fixtureOps[id].map(([o, ob]) => [o, ob]),
        `F${id} matches the fixture decode`,
      );
    }
    assert.ok(ops.every((o) => run.has(o)), `F${id} holds zero fail-closed ops`);
    assert.ok(ops.every((o) => o !== 39 && o !== 42 && o !== 118), `F${id} holds no ending-gate 39/42/118`);
  }
  // 36/40 purchased, 22/40 free, closure 153/107/32: nothing moves — since
  // H1 the port CAN fire (with a host clock), and every target drains.
});

// ---------- siblings, not clones ----------

test('rop4 op29expiry: op44 and op45 differ in cell block, return contract and park', () => {
  // op44 programs accMs/show on the 0x189a block and continues, latch untouched.
  const s44 = freshSession([synthMap(924, '2c140001')]);
  assert.equal(s44.loadMap(924).wait, null);
  assert.equal(s44.game.insTimer4.accMs, 20000);
  assert.equal(s44.game.timerLatch4, -1);
  assert.deepEqual(s44.game.insTimerB4, { limitMs: 0, eventId: 0, runFlag: 0, accMs: 0, stampMs: null });
  // op45 on an idle timer continues with the latch cleared (no-op consume).
  const s45 = freshSession([synthMap(925, '2d030000')]);
  assert.equal(s45.loadMap(925).wait, null);
  assert.equal(s45.game.timerLatch4, -1);
  assert.deepEqual(s45.game.insTimerB4, { limitMs: 0, eventId: 0, runFlag: 0, accMs: 0, stampMs: null });
  // op45 expiry is the ONLY timer that parks: acc 3000ms drained by 3s.
  const exp = freshSession([synthMap(926, '2d030000')]);
  exp.game.insTimer4.accMs = 3000;
  assert.equal(exp.loadMap(926).wait, 'yield');
  assert.equal(exp.game.timerLatch4, 0);
  // op30 (the 0x1900-block adjuster, zero corpus sites) fails closed at its
  // porch — it is not a second reader of op29's block in-port.
  const s30 = freshSession([synthMap(927, '1e000000')]);
  assert.throws(() => s30.loadMap(927), /unsupported function opcode 30.*8b900/);
});

// ---------- one-shot: native consumes on dispatch; H1 ports the consume ----------

test('rop4 op29expiry: one-shot — nothing re-arms, and the clockless port still holds', () => {
  // Native consumes on dispatch (CheckAndDoEvent @0x91edc then InsTimerOff
  // @0x91564 @0x91ee4: runFlag := 0, event := 0xff). H1 ports that consume
  // (`tickInsTimerB4` zeroes the block at fire); WITHOUT a clock the shape
  // to pin stays persistence — the arming effect is recorded exactly once
  // and the bank never moves across clockless ticks.
  const session = freshSession([synthMap(928, '1d140003')]);
  session.loadMap(928);
  const arming = session.effects.filter((e) => e.opcode === 29).length;
  assert.equal(arming, 1);
  for (let i = 0; i < 10; i += 1) {
    session.tick();
    assert.equal(
      session.effects.filter((e) => e.opcode === 29).length, arming,
      'no second transition: nothing re-arms, nothing expires while clockless',
    );
  }
  assert.deepEqual(session.game.insTimerB4, { limitMs: 20000, eventId: 3, runFlag: 1, accMs: 0, stampMs: null, paused: 1 });
});
});

// --- tests/rop4-op45.test.js ---
await __suiteDescribe("rop4-op45", async () => {
/** RoP4 op45 return semantics — the last unmapped mechanism. Owns: this file +
  * tests/fixtures/rop4-op45/. Reads (never writes): src/game/rop4/*, every
  * other fixture. No browser. No src/ writes.
  *
  * Native ground: every address below was re-verified today from
  * `.analysis/rop4/native/libroomofprey4.arm32` (Capstone 5.0.7, file offset
  * == vaddr), not copied from notes. The porch (@0x8b5f0..@0x8b658) additionally
  * matches `native/disasm-onevent.txt:521-547` verbatim.
  *
  * op45 = ins-timer add/consume. Porch @0x8b5f0 (width 3, `[s16lo, s16hi, scale]`):
  * amount = s16 LE (@0x8b604-614 via UM_ByteToInt16 @0xd2818); k = (u8(scale)==0
  * ? 0xff : 1) (@0x8b618-62c); delta = s8(amount*k) (@0x8b630-63c lsl24/asr24
  * wrap); ret = TimerTimePlus(gd, delta) @0x920a0 (@0x8b640); [+0xea] := ret&0xff
  * (@0x8b648); r5 = (ret==0xff ? 1 : 0) (@0x8b64c-654) — CONTINUE iff 0xff.
  *
  * TimerTimePlus @0x920a0 returns: 0xff = still running or idle (add path
  * @0x920cc result > 0 -> @0x9216c; idle hi<0 or lo==0 -> @0x92168/6c/7c);
  * 1 = consumed to zero with s16[gd+0x189a]==-1 (@0x921c0: @0x92044 stop, mov #1);
  * 0 = consumed to zero with a programmed duration (@0x92134: @0x91cd8(gd,1) +
  * presentation call r1=-5, mov #0). Entry gates on the CURRENT acc (@0x920a8-6c:
  * hi>0, or hi==0 and lo!=0 -> add; else 0xff — so an add on an idle timer adds
  * NOTHING and still continues).
  *
  * READERS (both live in-guest, both verified by disassembly today):
  * - TickMovie case 45 @0x870a0: `ldrsb r3,[r4,#0xea]; cmn r3,#1; bne HOLD @0x86e10;
  *   b RELEASE @0x86d30` — holds while s8(+0xea) != -1, releases at -1.
  * - TickEvent latch-0x2d @0x89554: `ldrb r6,[r4,#0xea]`; 0 -> programmed path
  *   @0x8959c (`@0x91500` normaliser + writeback, then u8(gd+0x189c)); 1 -> fixed
  *   event 3 (@0x89560-68); else 0xff; clears +0xea := -1 (@0x89578: mvn r3,#0 +
  *   strb — the ONE-SHOT consume); CheckAndDoEvent(-1, event).
  * Writers of +0xea: op45 @0x8b648, TickEvent clear @0x89578, scene-init
  * `mvn r3,#0; strb [r4,#0xea]` @0x8bfd4/@0x8c4b0 (both verified).
  * Acc-bank readers (op45/op46 cell block): cond-12 @0x8bde0 (hi-word gate
  * @0x8be04 + @0x91c44 — verified), ProcInsTimer @0x91EDC / DrawTimer @0x92314 /
  * InsTimerTimePlus @0x91FD4 (trigger table, routeselect.md).
  *
  * VERDICT under the reader rule: STATE. The return latch is consumed by named
  * in-guest readers (a dispatch-consumed one-shot, neither op97's countdown nor
  * op81's open-ended hold); the acc/dur/expiry cells have cond-12 + Draw-side
  * readers. The @0x92148 (-5) presentation call and the @0x92044 stop UI
  * teardown are effect-class tails. The port banks the cells (insTimer4,
  * timerLatch4) and defers the expiry dispatch through the shared dynamic
  * helper — already running, so this closes the item and moves NO number.
  *
  * ANTI-CLONE (op45 is NOT op29/op44): op29 (SetParam1 0x1d arm @0x887c8) calls
  * InsTimerOn @0x91bd8 on the gd+0x1900 block and ALWAYS continues (TickMovie-29
  * -> DEFAULT, reader ProcInsTimer @0x91e4c is Draw-side wall-clock, never fires
  * in-port); op44 (0x2c arm) programs accMs/show and ALWAYS continues (latch never
  * armed). op45 is the ONLY one of the three whose return value parks the script
  * (yield + latch dispatch). Different callee, different cell block, different
  * park — pinned behaviourally below.
  */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const SITES = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-op45', 'sites.json'), 'utf8'));
const FP = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-greedyhead', 'fingerprints.json'), 'utf8'));
const reach2 = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-reach2', 'reach2.json'), 'utf8'));
const closure = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-entry-edges', 'closure.json'), 'utf8'));

const W = [...FUNCTION_WIDTHS_ROP4];
const s16 = (lo, hi) => {
  const w = (lo & 0xff) | ((hi & 0xff) << 8);
  return w > 32767 ? w - 65536 : w;
};

/** Synthetic single-chunk map for isolated op units. */
function synthMap(id, funcHex) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

/** enterMap pumps the entry chunk (C0 -> F0); the op runs exactly once inside. */
function runChunk(session, id) {
  session.enterMap(id);
  return session.snapshot();
}

function decodeCorpusSites(op) {
  const scenario = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8'));
  const out = [];
  const recs = scenario.scenes.map((r) => ['scene', r.id, r.functions.chunks])
    .concat(scenario.systemBanks.map((r) => ['bank', r.assetId, r.functions.chunks]));
  for (const [kind, id, chunks] of recs) {
    for (const c of chunks) {
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      const ops = [];
      while (i < b.length) {
        const o = b[i++];
        const w = W[o];
        const ob = [...b.subarray(i, i + w)];
        i += w;
        ops.push([o, ob]);
      }
      ops.forEach(([o, ob], k) => {
        if (o === op) out.push({ kind, id, chunk: c.id, ops: ob, last: k === ops.length - 1, opsInChunk: ops.map(([x]) => x) });
      });
    }
  }
  return out;
}

// ---------- geometry ----------

test('rop4 op45: native case address + width + run route', () => {
  assert.equal(ROP4_FUNCTION_ROUTES[45].addr, 0x8b5f0); // TimerTimePlus porch
  assert.equal(W[45], 3);
  assert.equal(ROP4_FUNCTION_ROUTES[45].route, 'run');
});

// ---------- corpus measurement (measure before theorising) ----------

test('rop4 op45: site census reproduces live (161 sites, 122 reachable)', () => {
  const live = decodeCorpusSites(45);
  assert.equal(live.length, SITES.sites);
  assert.equal(live.length, FP.op45.sites);
  const reachS = new Set(reach2.restated.scenes);
  const reachB = new Set(closure.banks);
  const reach = live.filter((s) => (s.kind === 'scene' ? reachS.has(s.id) : reachB.has(s.id)));
  assert.equal(reach.length, SITES.reachable);
  const amt = {};
  const scale = {};
  for (const s of live) {
    const a = String(s16(s.ops[0], s.ops[1]));
    amt[a] = (amt[a] ?? 0) + 1;
    scale[String(s.ops[2])] = (scale[String(s.ops[2])] ?? 0) + 1;
  }
  assert.deepEqual(amt, SITES.amount);
  assert.deepEqual(scale, SITES.scale);
  assert.ok(live.every((s) => s.ops[1] === 0), 'byte1 always 0: the s16 amounts are small seconds');
  const scale1 = live.filter((s) => s.ops[2] === 1)
    .map((s) => ({ kind: s.kind, id: s.id, chunk: s.chunk, ops: s.ops }));
  assert.deepEqual(scale1, SITES.scale1Sites);
  assert.deepEqual(
    scale1.map((s) => [s.id, s.chunk, s.ops]),
    FP.op45.scale1_sites.map((s) => [s.id, s.chunk, s.ops]),
  );
});

test('rop4 op45: chunk-finality + zero in-chunk op44/op46 co-occurrence (reachable)', () => {
  const live = decodeCorpusSites(45);
  const reachS = new Set(reach2.restated.scenes);
  const reachB = new Set(closure.banks);
  const reach = live.filter((s) => (s.kind === 'scene' ? reachS.has(s.id) : reachB.has(s.id)));
  assert.equal(reach.filter((s) => s.last).length + reach.filter((s) => !s.last).length, reach.length);
  const finals = live.filter((s) => s.last).length;
  const mids = live.filter((s) => !s.last).length;
  assert.equal(finals, SITES.chunkFinal);
  assert.equal(mids, SITES.midChunk);
  // No reachable chunk programs the timer (op44) or the duration (op46) in the
  // same chunk as an op45 site: programmed-dur expiry never co-occurs in-chunk,
  // so live expiry chains are cross-chunk (op44 arms accMs, a later op45 drains).
  assert.ok(reach.every((s) => !s.opsInChunk.includes(44)), 'no reachable op45 chunk carries op44');
  assert.ok(reach.every((s) => !s.opsInChunk.includes(46)), 'no reachable op45 chunk carries op46');
});

// ---------- return contract: CONTINUE iff ret == 0xff ----------

test('rop4 op45: idle-timer consume continues, banks nothing, latch stays cleared', () => {
  // `2d 03 00 00`: amount 3, scale 0 -> delta s8(3*0xff) = -3. Fresh acc is 0,
  // so TimerTimePlus takes the idle arm (@0x92168/@0x9217c/@0x9216c -> 0xff) and
  // the porch CONTINUES (mov r5,#1 path @0x8b654).
  const session = freshSession([synthMap(910, '2d030000')]);
  runChunk(session, 910);
  assert.equal(session.snapshot().wait, null);
  assert.equal(session.game.insTimer4.accMs, 0);
  assert.equal(session.game.timerLatch4, -1); // strb 0xff; s8 view = cleared
  const fx = session.effects.find((e) => e.opcode === 45);
  assert.ok(fx && fx.delta === -3, 'consume delta recorded');
  assert.ok(!session.effects.some((e) => e.expired === true), 'no expiry on idle');
});

test('rop4 op45: running-timer consume continues with the acc debited', () => {
  const session = freshSession([synthMap(911, '2d030000')]);
  session.game.insTimer4.accMs = 30000;
  session.enterMap(911);
  assert.equal(session.snapshot().wait, null);
  assert.equal(session.game.insTimer4.accMs, 27000); // add path @0x920cc, result > 0 -> 0xff
  assert.equal(session.game.timerLatch4, -1);
});

test('rop4 op45: add on an idle timer is a no-op continue (native entry gate)', () => {
  // The @0x920a8-6c entry gates on the CURRENT acc: idle (hi==0, lo==0) takes
  // the 0xff arm WITHOUT adding — scale-1 does not arm a dead timer.
  const session = freshSession([synthMap(912, '2d0a0001')]);
  runChunk(session, 912);
  assert.equal(session.snapshot().wait, null);
  assert.equal(session.game.insTimer4.accMs, 0);
});

test('rop4 op45: add on a running timer tops up and continues', () => {
  const session = freshSession([synthMap(913, '2d0a0001')]);
  session.game.insTimer4.accMs = 30000;
  session.enterMap(913);
  assert.equal(session.snapshot().wait, null);
  assert.equal(session.game.insTimer4.accMs, 40000);
});

// ---------- return contract: expiry arms (ret 0 / ret 1) ----------

test('rop4 op45: unprogrammed expiry yields one frame, then dispatches the evt byte read BEFORE the normaliser (0)', () => {
  // acc 3000ms, consume 3s -> acc hits 0 -> @0x92120 region; dur default 0 is
  // not -1, so the @0x92134 arm returns 0; the @0x91500 normaliser then clears
  // the programmed event to 0xff. Porch YIELDs (movne r5,#0).
  // [rop4-parity-saves] The dispatched id is NOT 0xff: `TickEvent` latch-0x2d reads the event byte
  // `ldrb r6,[gd+0x189c] @0x895b4` BEFORE `bl GameData::InitTimerTick @0x895b8` normalises it, and `r6`
  // feeds `CheckAndDoEvent` afterwards (`b @0x8956c`) — so a never-programmed timer (expiryEvt 0)
  // dispatches event 0; the old pin (0xff) read the cell AFTER the normaliser.
  const session = freshSession([synthMap(914, '2d030000')]);
  session.game.insTimer4.accMs = 3000;
  session.enterMap(914);
  assert.equal(session.snapshot().wait, 'yield'); // TickMovie-45 @0x870a0 HOLD shape
  assert.equal(session.game.timerLatch4, 0); // strb ret&0xff @0x8b648
  const fx = session.effects.find((e) => e.opcode === 45 && e.expired === true);
  assert.ok(fx, 'expiry recorded');
  assert.equal(fx.event, 0);
  session.tick(); // TickEvent latch-0x2d @0x89554: dispatch (miss = no-op) + clear
  assert.equal(session.snapshot().wait, null);
  const n = session.effects.filter((e) => e.opcode === 45 && e.expired === true).length;
  session.tick();
  assert.equal(
    session.effects.filter((e) => e.opcode === 45 && e.expired === true).length, n,
    'ONE-SHOT: the consumed latch never re-dispatches (native clear @0x89578)',
  );
});

test('rop4 op45: programmed expiry dispatches the gd+0x189c event (ret-0 arm)', () => {
  // dur 30 (> 0, so @0x91500 passes it through) + expiryEvt 7: acc 3000 - 3000
  // -> 0 -> ret 0 (@0x92134-60) -> TickEvent @0x8959c dispatches event 7.
  const session = freshSession([synthMap(915, '2d030000')]);
  session.game.insTimer4.accMs = 3000;
  session.game.insTimer4.durSs = 30;
  session.game.insTimer4.expiryEvt = 7;
  session.enterMap(915);
  assert.equal(session.snapshot().wait, 'yield');
  const fx = session.effects.find((e) => e.opcode === 45 && e.expired === true);
  assert.equal(fx.event, 7);
  session.tick();
  assert.equal(session.snapshot().wait, null);
});

test('rop4 op45: dur -1 expiry dispatches fixed event 3 (ret-1 arm @0x921c0)', () => {
  // s16[gd+0x189a]==-1 takes @0x921c0 (@0x92044 stop + return 1); TickEvent
  // @0x89560-68 maps latch 1 -> fixed event 3.
  const session = freshSession([synthMap(916, '2d030000')]);
  session.game.insTimer4.accMs = 3000;
  session.game.insTimer4.durSs = -1;
  session.enterMap(916);
  assert.equal(session.snapshot().wait, 'yield');
  assert.equal(session.game.timerLatch4, 1);
  const fx = session.effects.find((e) => e.opcode === 45 && e.expired === true);
  assert.equal(fx.event, 3);
  session.tick();
  assert.equal(session.snapshot().wait, null);
});

// ---------- anti-clone: op45 is not op29/op44 ----------

test('rop4 op45: op29 and op44 always continue — only op45 parks on a return value', () => {
  // op29's corpus site shape `29(20,0,3)`: value 20s, expiry event 3. InsTimerOn
  // @0x91bd8 on the gd+0x1900 block; case epilogue mov r5,#1 CONTINUE.
  const s29 = freshSession([synthMap(917, '1d140003')]);
  runChunk(s29, 917);
  assert.equal(s29.snapshot().wait, null, 'op29 programs and continues (no latch, no yield)');
  assert.equal(s29.game.insTimerB4.limitMs, 20000);
  assert.equal(s29.game.insTimerB4.eventId, 3);
  assert.equal(s29.game.insTimer4.accMs, 0, 'op29 never touches the op44/45/46 cell block');
  // op44 program `44(20,0,show=1)`: accMs := 20000, CONTINUE, latch never armed.
  const s44 = freshSession([synthMap(918, '2c140001')]);
  runChunk(s44, 918);
  assert.equal(s44.snapshot().wait, null, 'op44 programs and continues (no latch, no yield)');
  assert.equal(s44.game.insTimer4.accMs, 20000);
  assert.equal(s44.game.timerLatch4, -1, 'op44 never stores the +0xea latch');
  // op45 on that programmed timer drains it and parks: the return-value park
  // neither sibling has.
  const s45 = freshSession([synthMap(919, '2d140000')]);
  s45.game.insTimer4.accMs = 20000;
  s45.enterMap(919);
  assert.equal(s45.snapshot().wait, 'yield', 'op45 expiry yields where op29/op44 continue');
  assert.equal(s45.game.insTimerB4.limitMs, 0, 'op45 never touches the op29 cell block');
});
});

// --- tests/rop4-options-gauges-hud-faithful.test.js ---
await __suiteDescribe("rop4-options-gauges-hud-faithful", async () => {
/** RoP4 options/sound screen + gauge strips df2186/df2187 + timer HUD — faithful pins.
 *
 * READ-ONLY job. Owns: this file + tests/fixtures/rop4-options-gauges-hud-faithful/.
 * Reads (never writes): .analysis/rop4/native/libroomofprey4.arm32, src/**,
 * tests/headless/**, public/assets4/**. No image is opened.
 * Full analysis: .analysis/rop4/spec-content/options-gauges-hud.md.
 *
 * PC+8 CONFIRMED: TitleFrame::SetState addls @0xccebc -> table base 0xccec4;
 * the addls+4 slot @0xccec0 is the OUT-OF-RANGE DEFAULT (-> shared epilogue
 * 0xccf84 `strb r6,[r4,#0x79]`), NOT case 0 (case 0 is slot 0xccec4 -> 0xcd028).
 * Same PC+8 law for Option::SetOptionFrame (base 0xbe94c) and
 * FileSystem::FS_Option_Setting (base 0x8ccdc).
 *
 * Loud pins (all GREEN today):
 *  - the level cell Option+0x90 (record +0x00, FS+0x12) wraps {0..4} and its
 *    selector-0 call falls into the FS_Option_Setting table DEFAULT (return):
 *    SM_SetBgmVolume/SM_SetEffectVolume have EXACTLY ONE caller each
 *    (binary-wide BL scan) and those read FS+0x13 / FS+0x14 — byte 0 is a
 *    painted, persisted, NEVER-HEARD cell. The port keeps it silent too.
 *  - BGM/SFX bytes double as the only gain: per-play SM_Set*Volume = byte*20
 *    -> b mdaClipSetVolume @0xd90f0. Preview SFX 1682 on 0->1 (UI bool=0 only).
 *  - gauge strips = achievement-bar tiling (Mission/Keyword/ColEnd), fill tile
 *    df2186 at component-8 anchor (+0xa/+0x1f), tail cap df2187 — STAGED and WIRED:
 *    notebook.js (keyword, port site of wrapper BL @0xa6b68) and collection.js (colend,
 *    per-tab + tep_all, port site of BL @0xd3be8) plan the bar from their own counts;
 *    Mission stays FAIL-CLOSED by name (cell +0x92 unmodelled). Moving back means:
 *    renderer orphaned again, bars empty (pins in the gauge test below).
 *  - timed chapters: NO visible clock in the native (finding, scan-proven).
 *    Timed SELECTS: DrawSTimer @0x85a3c paints digits from record 0x848 anchored
 *    on the LIVE display struct [mgr,#0x98] (device-derived — never bake). The
 *    port countdown is the choice box's own (src/game/rop4/select4.js over the
 *    clock model of src/render/rop4/select-timer.js: MM:SS.CC, paused until the
 *    first highlighted bar, which is answered when the clock runs out). df2120_0 is STAGED
 *    (CG group). Moving back means: the countdown model/digits reverted.
 */

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-options-gauges-hud-faithful', 'words.json'), 'utf8'));

const w = (hexAddr) => {
  const addr = typeof hexAddr === 'number' ? hexAddr : parseInt(hexAddr, 16);
  return BIN.readUInt32LE(addr);
};
const hex = (n) => `0x${n.toString(16)}`;
function branchTarget(at) {
  const word = w(at);
  assert.ok([0x0a, 0x0b].includes((word >> 24) & 0xf), `@${hex(at)} not a B/BL (${word.toString(16)})`);
  let imm = (word & 0x00ffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
const isBL = (at) => ((w(at) >> 24) & 0xf) === 0x0b;
/** rotated-immediate operand of an immediate-form data-processing instruction. */
function dpImm(at) {
  const word = w(at);
  assert.equal((word >> 26) & 3, 0, `@${hex(at)} not bit27-26=00 (${word.toString(16)})`);
  assert.equal((word >> 25) & 1, 1, `@${hex(at)} not immediate-form I=1`);
  const rot4 = (word >> 8) & 0xf;
  const v = word & 0xff;
  return rot4 === 0 ? v : ((v >>> (2 * rot4)) | (v << (32 - 2 * rot4))) >>> 0;
}
function movImm(at) {
  assert.equal((w(at) >> 21) & 0xf, 0xd, `@${hex(at)} is not MOV (${w(at).toString(16)})`);
  return dpImm(at);
}
const addImm = (at) => {
  assert.equal((w(at) >> 21) & 0xf, 0x4, `@${hex(at)} is not ADD (${w(at).toString(16)})`);
  return w(at) & 0xfff;
};
const subWord = (at) => ((w(at) >> 21) & 0xf) === 0x2;
/** single-data-transfer offset: full imm12 (LDR/LDRB/STR/STRB, bits27-26=01)
 *  or split byte-offset (LDRSB/STRH family, bits27-26=00). */
function sdtImm(at) {
  const word = w(at);
  assert.equal(word >>> 28, 0xe, `@${hex(at)} not ALU-SDT top (${word.toString(16)})`);
  const fam = (word >> 26) & 3;
  assert.ok(fam === 1 || fam === 0, `@${hex(at)} not a single-data-transfer (${word.toString(16)})`);
  assert.equal((word >> 23) & 1, 1, `@${hex(at)} not U=+`);
  if (fam === 1) {
    assert.equal((word >> 24) & 1, 1, `@${hex(at)} not P=1`);
    assert.equal((word >> 25) & 1, 0, `@${hex(at)} not immediate-offset (I=1)`);
    return word & 0xfff;
  }
  assert.equal((word >> 24) & 1, 1, `@${hex(at)} not P=1 (h-family)`);
  return ((word >>> 4) & 0xf0) | (word & 0xf);
}
/** every BL site in the blob whose target is `target`. */
function blSitesTo(target) {
  const sites = [];
  for (let off = 0; off + 4 <= BIN.length; off += 4) {
    const word = BIN.readUInt32LE(off);
    if ((word & 0x0f000000) !== 0x0b000000) continue;
    let imm = (word & 0x00ffffff) << 2;
    if (imm & 0x02000000) imm -= 0x04000000;
    if (((off + 8 + imm) >>> 0) === target) sites.push(off);
  }
  return sites;
}

for (const [group, words] of Object.entries(FIX)) {
  test(`fixture intact: ${group}`, () => {
    for (const [addr, expected] of Object.entries(words)) {
      assert.equal(w(addr), parseInt(expected, 16), `word @${addr} drifted vs fixture`);
    }
  });
}

test('TitleFrame::SetState @0xcce84: PC+8 table, addls+4 is the DEFAULT not case 0', () => {
  assert.equal(w('0xcceb4'), 0xe2463001, 'sub r3,r6,#1 @0xcceb4 (states 1..23)');
  assert.equal(w('0xcceb8'), 0xe3530016, 'cmp r3,#0x16 @0xcceb8 -> 23 cases');
  assert.equal(w('0xccebc') & 0x0fbff000, 0x008ff000, 'addls pc,pc,r3,lsl #2 @0xccebc');
  assert.equal(branchTarget(0xccebc + 4), 0xccf84, 'slot addls+4 @0xccec0 = OUT-OF-RANGE DEFAULT -> 0xccf84');
  assert.equal(branchTarget(0xccebc + 8), 0xcd028, 'PC+8 base 0xccec4 = case 0 -> 0xcd028 (NOT the default)');
  assert.equal(w('0xccf84'), 0xe5c46079, 'epilogue strb r6,[r4,#0x79] @0xccf84 stores the RAW state (the default stores it too)');
});

test('options screen is MenuFrame entry 2 -> frame (2,27) 15_OPTION (not a TitleFrame state)', () => {
  const entry = ROP4_MENUFRAME_ENTRIES.find((e) => e.role === 'options');
  assert.equal(entry.frame, 2, 'port maps options to frame 2 (native MenuFrame arm @0xac150)');
  assert.equal(entry.sub, 27, 'sub 27 = Option class (ctor @0xbff30)');
  assert.equal(ROP4_OPTION_ROWS[0].comp, 'opt_01_sound');
});

test('SetOptionFrame sub-page table is PC+8: base 0xbe94c, default slot @0xbe948 != case 0', () => {
  assert.equal(w('0xbe940'), 0xe3560007, 'cmp r6,#7 @0xbe940 (8 sub-pages)');
  assert.equal(w('0xbe944') & 0x0fbff000, 0x008ff000, 'addls pc,pc,r6,lsl #2 @0xbe944');
  assert.equal(branchTarget(0xbe944 + 4), 0xbea18, 'DEFAULT slot (addls+4) @0xbe948 -> 0xbea18');
  assert.equal(branchTarget(0xbe944 + 8), 0xbea78, 'PC+8 base 0xbe94c = case 0 -> 0xbea78');
  assert.equal(movImm(0xbea00), 0x9f, 'footer text-id 0x9f @0xbea00 (sound page strings)');
  assert.equal(sdtImm(0xbea04), 0x8c, 'strh -> Option+0x8c @0xbea04');
  assert.equal(movImm(0xbea08), 0xaa, 'footer text-id 0xaa @0xbea08');
  assert.equal(sdtImm(0xbea0c), 0x8e, 'strh -> Option+0x8e @0xbea0c');
});

test('FS_Option_Setting @0x8cc94: 8-case PC+8 table; selector 0 (level byte) hits the DEFAULT (silent)', () => {
  assert.equal(w('0x8ccc0'), 0xe2422001, 'sub r2,r2,#1 @0x8ccc0 (selector = option idx)');
  assert.equal(w('0x8ccd0'), 0xe3520007, 'cmp r2,#7 @0x8ccd0 (8 cases)');
  assert.equal(w('0x8ccd4') & 0x0fbff000, 0x008ff000, 'addls @0x8ccd4 -> PC+8 base 0x8ccdc');
  assert.equal(branchTarget(0x8ccd4 + 4), 0x8cd0c, 'default slot @0x8ccd8 -> 0x8cd0c (return) — selector 0 (volume) lands HERE');
  assert.equal(branchTarget(0x8ccd4 + 8), 0x8ccfc, 'case 0 (selector 1 = BGM) -> 0x8ccfc');
  assert.equal(branchTarget(0x8ccf4), 0x8cd18, 'selector 7 (LCD) arm @0x8cd18');
  assert.equal(branchTarget(0x8ccf8), 0x8cd5c, 'selector 8 (speed_point) arm @0x8cd5c');
  assert.equal(branchTarget(0x8cd2c), 0x8cc7c, 'LCD arm tail b FS_Option_Lcd_Setting @0x8cd2c');
  assert.equal(branchTarget(0x8cd58), 0xc969c, 'vibrate arm tail b SoundMgr::Vibrate @0x8cd58');
  assert.equal(movImm(0x8cd44), 500, 'mov r1,#0x1f4 @0x8cd44 = 500 ms vibration preview');
  assert.equal(w('0x8cd60'), 0xe3520004, 'cmp r2,#4 @0x8cd60 (speed_point gate 0..4)');
  assert.equal(branchTarget(0x8cd74), 0x6215c, 'speed_point >4 fallback b SDKConfig::setMaxFPS @0x8cd74');
  assert.equal(branchTarget(0x8cd8c), 0x6215c, 'speed_point <=4 halfword-table b setMaxFPS @0x8cd8c');
  assert.equal(movImm(0x8cd94), 0x690, 'mov r1,#0x690 @0x8cd94');
  assert.equal(addImm(0x8cd98), 2, 'add r1,r1,#2 @0x8cd98');
  assert.equal(0x690 + 2, 1682, '=> preview SFX id 0x692 = 1682');
  assert.equal(branchTarget(0x8cdb4), 0xc9574, 'b SoundMgr::PlaySound @0x8cdb4');
});

test('level cell Option+0x90 / FS+0x12: wraps {0..4}; selector-0 call -> table DEFAULT; NO audio reader exists', () => {
  assert.equal(sdtImm(0xbf0ac), 0x90, 'ldrsb [r5,#0x90] @0xbf0ac (increment site)');
  assert.equal(dpImm(0xbf0b4), 0x3000000, 'cmp r2,#0x3000000 (=3<<24, signed-byte view of the level) @0xbf0b4 — wrap at 4');
  assert.equal(dpImm(0xbf400), 0, 'cmp r2,#0 @0xbf400 (decrement wrap at 0)');
  assert.equal(movImm(0xbf408), 4, 'movle r2,#4 @0xbf408');
  assert.equal(w('0xbf0e8'), 0xe3a01000, 'mov r1,#0 @0xbf0e8 (bool = 0 on the level path)');
  assert.equal(w('0xbf0ec'), 0xe1a02001, 'mov r2,r1 (=0) @0xbf0ec — SELECTOR 0 -> table DEFAULT');
  assert.equal(branchTarget(0xbf0f8), 0x8cc94, 'bl FS_Option_Setting @0xbf0f8 (level call)');
  assert.equal(sdtImm(0xbf0f4), 0x90, 'ldrsb r3,[r5,#0x90] @0xbf0f4 carries the new level');
  assert.equal(w('0xbf3e8'), 0xe1a02008, 'BGM selector = r8 @0xbf3e8 — sound sub-page cell gated ==1 (@0xbf080-84 cmp r8,#1)');
  assert.equal(sdtImm(0xbf3e0), 0x91, 'BGM mirror write Option+0x91 @0xbf3e0');
  assert.equal(branchTarget(0xbf3ec), 0x8cc94, 'BGM toggle -> bl FS_Option_Setting @0xbf3ec');
  assert.equal(w('0xbf458'), 0xe3a01000, 'SFX bool literal r1=0 @0xbf458 (UI live path)');
  assert.equal(sdtImm(0xbf468), 0x92, 'SFX mirror write Option+0x92 @0xbf468');
  assert.equal(w('0xbf470'), 0xe3a02002, 'SFX selector literal #2 @0xbf470');
  assert.equal(branchTarget(0xbf474), 0x8cc94, 'SFX toggle -> bl FS_Option_Setting @0xbf474');
  assert.equal(w('0xbefc8'), 0xe3a02003, 'vibration selector literal #3 @0xbefc8');
  assert.equal(sdtImm(0xbefac), 0x93, 'vibration mirror Option+0x93 @0xbefac');
  // Binary-wide BL scan: SM_SetBgmVolume / SM_SetEffectVolume have EXACTLY ONE
  // caller each, and both read FS+0x13 / FS+0x14 — never the level byte FS+0x12.
  assert.deepEqual(blSitesTo(0xc9368), [0xc94f0], 'SM_SetBgmVolume sole caller = bl @0xc94f0 (SM_PlayBgmSound)');
  assert.deepEqual(blSitesTo(0xc9350), [0xc9478], 'SM_SetEffectVolume sole caller = bl @0xc9478 (SM_PlayEffSound)');
  assert.equal(sdtImm(0xc94c8), 0x13, 'SM_PlayBgmSound gate reads FS+0x13 (BGM byte) @0xc94c8 — not +0x12');
  assert.equal(sdtImm(0xc9464), 0x14, 'SM_PlayEffSound reads FS+0x14 (SFX byte) @0xc9464 — not +0x12');
  assert.equal(movImm(0xc9374), 20, 'SM_SetBgmVolume mov r3,#0x14 @0xc9374');
  assert.equal(w('0xc9378'), 0xe0010193, 'mul r1,r3,r1 @0xc9378 — byte*20');
  assert.equal(branchTarget(0xc937c), 0xd90f0, 'b mdaClipSetVolume @0xc937c (JNI-terminating scale)');
  assert.equal(movImm(0xc935c), 20, 'SM_SetEffectVolume #20 @0xc935c');
  assert.equal(branchTarget(0xc9364), 0xd90f0, 'b mdaClipSetVolume @0xc9364');
});

test('persistence: mirror +0x90+i -> FS+0x12+i (11 B) -> record via OptionDataSave/SaveOptionData; defaults pinned', () => {
  assert.equal(sdtImm(0xbe734), 0x90, 'OptionDataSave ldrsb mirror +0x90 @0xbe734');
  assert.equal(sdtImm(0xbe738), 0xcc, 'FileSystem = [r6,#0xcc] @0xbe738');
  assert.equal(branchTarget(0xbe744), 0x8ce1c, 'bl FS_OptSetValue @0xbe744');
  assert.equal(branchTarget(0xbe760), 0x8e398, 'b FS_SaveOptionData @0xbe760');
  assert.equal(w('0x8e3f0'), 0xe2851012, 'add r1,r5,#0x12 @0x8e3f0 (11-byte run from FS+0x12)');
  assert.equal(movImm(0x8e3f4), 11, 'mov r2,#0xb @0x8e3f4 (record width 11)');
  assert.equal(movImm(0x8e468), 2, 'FS_OptSetFirstValue default #2 @0x8e468');
  assert.equal(sdtImm(0x8e48c), 0x12, 'default level -> FS+0x12 @0x8e48c');
  assert.equal(movImm(0x8e460), 1, 'default #1 @0x8e460');
  assert.equal(sdtImm(0x8e470), 0x13, 'default -> FS+0x13 @0x8e470');
  assert.equal(sdtImm(0x8e490), 0x19, 'LCD byte -> FS+0x19 @0x8e490 (default 0)');
  assert.equal(sdtImm(0x8e494), 0x1a, 'speed_point -> FS+0x1a @0x8e494 (default 2)');
  assert.equal(branchTarget(0x8e4e8), 0x8e398, 'defaults save tail @0x8e4e8');
  assert.equal(sdtImm(0x8cdec), 0x12, 'All_Setting ldrsb [r5,#0x12] @0x8cdec');
  assert.equal(branchTarget(0x8cdfc), 0x8cc94, 'bl FS_Option_Setting @0x8cdfc');
  assert.equal(w('0x8ce04'), 0xe352040b, 'cmp bound #0xb000000 (=11) @0x8ce04 — 11 bytes, and bool=1 makes ONLY selector 8 (setMaxFPS) live at boot');
  assert.deepEqual(ROP4_OPTION_DEFAULTS, [2, 1, 1, 1, 1, 1, 1, 0, 2, 1, 1], 'port defaults == native default immediates');
  assert.deepEqual(ROP4_OPTION_BYTES[0].range, [0, 4], 'port level gate {0..4} == native wrap constants');
  assert.equal(ROP4_OPTION_BYTES[0].live, null, 'port: no live path == native selector-0 default-return arm');
});

test('Option::PostRender popup anchor is DEVICE-DERIVED from the live halves (never bake)', () => {
  assert.equal(sdtImm(0xbf8a0), 0x20, 'ldr r1,[graphics,#0x20] @0xbf8a0 (live W)');
  assert.equal(w('0xbf8ac'), 0xe1a010c1, 'asr #1 @0xbf8ac -> W/2');
  assert.equal(w('0xbf8b0') & 0xfff, 0x65, 'sub #0x65 @0xbf8b0 -> x = W/2 - 101 (FORMULA, not 199)');
  assert.equal(sdtImm(0xbf8bc), 0x24, 'ldr sb,[graphics,#0x24] @0xbf8bc (live H)');
  assert.equal(w('0xbf8dc') & 0xfff, 0x34, 'add #0x34 @0xbf8dc -> y = H/2 + 52 (FORMULA, not 172)');
  assert.equal(branchTarget(0xbf914), 0x7c6d8, 'bl EFont::DrawSDKString @0xbf914');
});

test('gauge strips df2186/df2187: achievement-bar TILING at the component-8 anchor (CONSTANT-RAM); STAGED + WIRED (Mission fail-closed by name)', () => {
  assert.equal(movImm(0x52d28), 0x880, 'CM_LoadGageImg mov r5,#0x880 @0x52d28');
  assert.equal(w('0x52d30') & 0xfff, 9, 'add #9 -> 0x889 df2185 TRACK @0x52d30');
  assert.equal(w('0x52d3c') & 0xfff, 10, 'add #0xa -> 0x88a df2186 FILL @0x52d3c');
  assert.equal(w('0x52d48') & 0xfff, 11, 'add #0xb -> 0x88b df2187 TAIL @0x52d48');
  for (const at of [0x52d34, 0x52d40, 0x52d4c]) assert.equal(branchTarget(at), 0x9ead8, `bl LoadGbm @${hex(at)}`);
  assert.equal(sdtImm(0x52d38), 0x84, 'track image -> cell +0x84 @0x52d38');
  assert.equal(sdtImm(0x52d44), 0x88, 'fill image -> cell +0x88 @0x52d44');
  assert.equal(sdtImm(0x52d50), 0x8c, 'tail image -> cell +0x8c @0x52d50');
  assert.equal(sdtImm(0x52660), 0x92, 'ldrsb [r0,#0x92] @0x52660 — achievement scalar (source cell)');
  assert.equal(movImm(0x52664), 100, 'scale #0x64 @0x52664');
  assert.equal(movImm(0x52688), 216, 'scale #0xd8 @0x52688 (0..216 px budget)');
  assert.equal(w('0x5267c'), 0xe0c30392, 'smull magic-divide #1 @0x5267c');
  assert.equal(w('0x52694'), 0xe0cbcb93, 'smull magic-divide #2 @0x52694');
  assert.equal(w(0x52b0c), 0x0009f478, 'magic pool slot @0x52b0c');
  assert.equal(w(0x52b10), 0xffff5838, 'magic pool slot @0x52b10');
  assert.equal(movImm(0x52700), 10, 'strip base r6=#0xa @0x52700');
  assert.equal(w('0x5276c'), 0xe2866001, 'add r6,r6,#1 @0x5276c — ONE PIXEL PER SEGMENT (tiling, not proportional width)');
  assert.equal(sdtImm(0x5271c), 0x88, 'blit r1 = fill tile [r4,#0x88] @0x5271c');
  assert.equal(sdtImm(0x527d4), 0x8c, 'tail cap [r4,#0x8c] @0x527d4');
  assert.equal(sdtImm(0x5278c), 0x84, 'track [r4,#0x84] @0x5278c');
  assert.equal(w('0x52750') & 0xfff, 0x1f, 'segment y = compY + 0x1f @0x52750');
  assert.equal(movImm(0x52754), 9, 'blit flag word 9 @0x52754');
  assert.equal(branchTarget(0x52764), 0x9e7a8, 'bl image blit @0x52764');
  assert.equal(w('0x52714'), 0xe1550009, 'cmp r5,sb (budget reached -> tail) @0x52714');
  assert.equal(w('0x49274'), 0xe92d4070, 'anchor = BaseFrame::UI_GetComponentPositionX @0x49274 (CONSTANT-RAM component pos — NOT the device halves)');
  assert.equal(w('0x49238'), 0xe92d4070, 'anchor = BaseFrame::UI_GetComponentPositionY @0x49238');
  for (const at of [0xa6418, 0xa64d0]) assert.ok([0xb8, 0xbc].includes(w(at) & 0xfff), `Keyword image cell @${hex(at)}`);
  for (const at of [0xd36c8, 0xd3780]) assert.ok([0x90, 0x94].includes(w(at) & 0xfff), `ColEnd image cell @${hex(at)}`);
  assert.equal(fs.existsSync(path.join(ROOT, 'public', 'assets4', 'images', 'df2185_0.json')), true, 'neighbour track df2185 IS staged');
  // STAGED: df2186_0 and df2187_0 staged byte-exact via scripts/rop4-stage.mjs.
  // Moving back means: unstaged defect (df2186_0 / df2187_0 absent) restored, leaving achievement bars empty.
  assert.equal(fs.existsSync(path.join(ROOT, 'public', 'assets4', 'images', 'df2186_0.json')), true, 'df2186_0 (fill tile, 32 B raw, 1x12/4) STAGED');
  assert.equal(fs.existsSync(path.join(ROOT, 'public', 'assets4', 'images', 'df2187_0.json')), true, 'df2187_0 (tail cap, 44 B raw, 1x12/4) STAGED');
  // WIRED (was: "renderer built, no frame calls it"): the frame renderers now plan the bar
  // at the native wrapper BL sites — notebook.js keyword frame @0xa6b68 (its own summary
  // sweep / 200), collection.js colend frame @0xd3be8 (per-tab CE_GetAttainmentCnt pairs +
  // tep_all view). Mission stays fail-closed by name (no 9_COLLEC_MISS renderer, cell +0x92
  // open-count unmodelled). Moving back means: the renderer is orphaned again and the bars
  // are empty again; these three asserts fail first.
  assert.match(fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'legacy-v1', 'render', 'notebook.js'), 'utf8'),
    /planAchievementBarForFrame\('keyword'/, 'keyword frame wired to the achievement renderer (move back = orphaned renderer)');
  assert.match(fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'legacy-v1', 'render', 'collection.js'), 'utf8'),
    /planAchievementBarForFrame\('colend'/, 'colend frame wired to the achievement renderer (move back = orphaned renderer)');
  assert.match(fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'legacy-v1', 'render', 'achievement.js'), 'utf8'),
    /Mission frame state source \(cell \+0x92 @0x52660\) is unmodelled in the port \(fail closed\)/, 'mission still fails closed by name (move back = guessed scalar)');
  // Paint proof lives in tests/rop4-gauges-wired.test.js (tiled columns ==
  // calculateAchievementBudget at (compX+0xa, compY+0x1f), tail cap last, blank frames score 0).
});

test('timer HUD: CHAPTERS have no visible clock (native, scan-proven); SELECTS paint via DrawSTimer; port countdown BUILT (green)', () => {
  assert(isBL(0x875c8), 'SetSelect site is a bl');
  assert.equal(branchTarget(0x875c8), 0x80488, 'SetSelect bl STimerOn @0x875c8');
  assert.equal(w('0x8048c'), 0xe5801734, 'limit -> [evm,#0x734] @0x8048c');
  assert.equal(branchTarget(0x80498), 0x97f68, 'clock thunk bl @0x80498 (the op29 row\'s @0x97f68 — currentTime)');
  assert.equal(w('0x804a0'), 0xe5840738, 'now -> [evm,#0x738] @0x804a0');
  assert.equal(w('0x804a4'), 0xe5c45741, 'pause flag -> [evm,#0x741] @0x804a4');
  assert.equal(w('0x804a8'), 0xe584173c, 'base 0 -> [evm,#0x73c] @0x804a8');
  assert.equal(movImm(0x804c8), 0x840, 'digit strip id #0x840 @0x804c8');
  assert.equal(addImm(0x804d0), 8, 'add #8 -> 0x848 = df2120 @0x804d0 (the digits image)');
  assert.equal(branchTarget(0x804d8), 0x9ea64, 'b merger LoadGbm @0x804d8 -> [evm,#0x744]');
  assert.equal(sdtImm(0x85a54), 0x740, 'enable byte [evm,#0x740] @0x85a54');
  assert.equal(sdtImm(0x85a6c), 0x734, 'remaining uses [734] @0x85a6c (+[738]-[73c]-now, @0x85b44-0x85b68)');
  assert.equal(branchTarget(0x85b44), 0x97f68, 'clock read #1 bl @0x85b44');
  assert.equal(branchTarget(0x85b58), 0x97f68, 'clock read #2 bl @0x85b58');
  assert.equal(sdtImm(0x85b7c), 0x98, 'DISPLAY struct [mgr,#0x98] @0x85b7c — DEVICE-DERIVED halves, never bake');
  assert.equal(w('0x85b80'), 0xe5941744, 'digit image [evm,#0x744] @0x85b80');
  assert.equal(w('0x85b90') & 0xfff, 0x1c, 'anchor x = disp.h0 - 0x1c + disp.h1/2 @0x85b90 (FORMULA)');
  assert.equal(w('0x85b98') & 0xfff, 0x13, 'anchor y = disp.h2 + 0x13 @0x85b98 (FORMULA)');
  assert.equal(branchTarget(0x85bc4), 0x9ad80, 'bl getGbm @0x85bc4 (digits from the df2120 strip)');
  assert.deepEqual(blSitesTo(0x85a3c), [0x85fc0], 'DrawSTimer sole caller = bl @0x85fc0 inside EventMgr::DrawSelect — once per frame while a select is open');
  assert.deepEqual(blSitesTo(0x80488), [0x875c8, 0x876f0], 'STimerOn armed ONLY from SetSelect (select popups) — timed CHAPTERS (op29/InsTimer) keep NO visible clock: that is the finding');
  // PORT side: the countdown is the choice box's own (src/game/rop4/select4.js drawSTimer over the clock model of
  // src/render/rop4/select-timer.js; DrawSTimer's only caller is DrawSelect, bl @0x85fc0). The page-side select layout carries no
  // countdown (P4-C31), only the seconds.
  const staticLayout = layoutRoP4Select({ opcode: 105, options: ['a', 'b'], timerSec: 7 }, 'select');
  assert.deepEqual({ ...staticLayout.timer }, { sec: 7, timed: true, expiry: 'answers-highlighted' }, 'the page-side layout carries the seconds and the expiry rule only');
  assert.equal(Object.keys(staticLayout.timer).join(','), 'sec,timed,expiry', 'no countdown on the page-side layout');
  // a 10 s clock 3 s after the first highlight reads 00:07.00 at d2-0x1c+(d6>>1) / d4+0x13 of the live view struct (never baked)
  const cells = stimerCells4(stimerFields4(stimerRead4({ limit: 10000, base: 1000, acc: 0, paused: 0 }, 4000), 10000), { s2: 0, s4: 0, s6: 400 });
  assert.deepEqual(cells.map((c) => c.col), [0, 0, 10, 0, 7, 11, 0, 0], 'MM:SS.CC = 00:07.00');
  assert.equal(cells[0].x, (400 >> 1) - 0x1c, 'anchor x = d2-0x1c+(d6>>1) on the live half');
  assert.equal(cells[0].y, 0x13, 'anchor y = d4+0x13');
  // A timed CHAPTER (op29/InsTimer) is NOT this path: STimerOn has no clock
  // thunk there, so no countdown exists for it — the finding, scan-proven.
  const bootSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'core', 'boot.js'), 'utf8');
  assert.match(bootSrc, /timerSec: session\.select\.timerSec/, 'the boot host passes timerSec through to the select layout (arm input for the countdown)');
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'index.js'), 'utf8');
  // [tick-fix] WIRED (was: "startRoP4 has no countdown paint yet"): audit H2
  // (timer-hud) hooked the per-frame seam - paintRoP4TimerHud (the stopwatch
  // HUD) rides every rop4 frame from startRoP4; the select countdown is drawn
  // by the choice box (select4.js). Moving back means: the stopwatch is
  // orphaned again (built, never painted) - this assert fails first.
  assert.match(appSrc, /paintRoP4TimerHud\(/, 'startRoP4 paints the timer HUD per frame (audit H2 timer-hud hook; move back = orphaned countdown model)');
});

test('options screen BUILT (was: NO options/sound screen — defect pinned green) — 15_OPTION paint + tap state over the byte adapter', () => {
  // MOVE FORWARD (options job): the screen exists. Moving BACK means: the two
  // files orphan again / the title row 2 placeholder returns, and this pin plus
  // the paint/tap proofs in tests/rop4-options-screen-built.test.js all fail.
  assert.equal(fs.existsSync(path.join(ROOT, 'src', 'packs', 'rop4', 'legacy-v1', 'render', 'options.js')), true, 'the Option frame (2,27) paint plan exists (ctor @0xbff30, uiScene 15_OPTION, rows at the blob scene-15 cells, popup anchor live)');
  assert.equal(fs.existsSync(path.join(ROOT, 'src', 'packs', 'rop4', 'legacy-v1', 'ui', 'options.js')), true, 'tap -> byte -> FS_Option_Setting arm state exists (toggle comps 8/11/12/14/19/20/0x16/0x1b)');
  const renderFiles = [
    ...fs.readdirSync(path.join(ROOT, 'src', 'packs', 'rop4', 'render')).map((f) => fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'render', f), 'utf8')),
    ...fs.readdirSync(path.join(ROOT, 'src', 'packs', 'rop4', 'legacy-v1', 'render')).map((f) => fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'legacy-v1', 'render', f), 'utf8')),
    fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'index.js'), 'utf8'),
  ].join('\n');
  assert.equal(/15_OPTION|opt_0\d/.test(renderFiles), true, 'the 15_OPTION scene lives in the render/app layer (was the ABSENT defect; the mount paints row 2 as the options screen, no longer a placeholder)');
  const boot = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'core', 'boot.js'), 'utf8');
  assert.match(boot, /toggleSoundOption/, 'the byte adapter survives UNDERNEATH the screen (persistence lane unchanged — the screen taps through it)');
  assert.equal(/setVolume|setSoundLevel/.test(boot), false, 'still NO volume API on the rop4 host — selector 0 is dead natively (sole-caller scan @0xc94f0/@0xc9478): the screen paints + persists the level byte and applies nothing');
  const audioHost = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'ui', 'audio-host.js'), 'utf8');
  // [rop4-parity-audio] The earlier claim ("native byte*20 terminates in JNI; no guest curve to port") is refuted: the APK's
  // AudioBridge.volume clamps 0..100 and outputGain returns AUDIO_ON_GAIN_PERCENT (manifest = 100) / 100f for any non-zero
  // level, 0 for zero (tests/rop4-parity-audio.test.js pins the dex words + the manifest value). The player therefore sets
  // `.volume` from the descriptor's `gain` (rop4OptionGain: 1.0 for an on-byte, 0 for a zero / negative signed byte) — exactly
  // two assignments (BGM + SFX), never the packs 1-3 level grammar.
  assert.equal((audioHost.match(/\.volume\s*=/g) ?? []).length, 2, 'the player assigns .volume only from descriptor.gain (BGM + SFX)');
  assert.match(audioHost, /Number\.isFinite\(descriptor\.gain\) \? descriptor\.gain : 1/, '.volume is the descriptor gain');
  assert.match(audioHost, /gain kept full/, 'documented call: every on-byte plays at full gain (AUDIO_ON_GAIN_PERCENT = 100)');
});

test('port gates match the native wraps; preview 1682 has NO port counterpart (defect, green)', () => {
  const row = [...ROP4_OPTION_DEFAULTS];
  assert.equal(setRoP4OptionByte(row, 0, 4)[0], 4, 'level max 4 accepted');
  assert.throws(() => setRoP4OptionByte(row, 0, 5), /outside native range 0\.\.4/, 'level 5 rejected — matches native cmp #3<<24 / movle #4 wraps');
  assert.equal(toggleRoP4SoundOption(row, 'bgm')[1], 0, 'BGM invert-over-{0,1} matches rsbs/movlo @0xbf3d8');
  assert.equal(toggleRoP4SoundOption(toggleRoP4SoundOption(row, 'sfx'), 'sfx')[2], row[2], 'SFX double-flip identity');
  assert.equal(/1682|preview/.test(fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'core', 'boot.js'), 'utf8')), false, 'defect: native flips to 1 play preview SFX 1682 (arm @0x8cd90); toggleRoP4SoundOption is silent — fix means: fire 1682 through the audio host on 0->1');
});

test('phone-case blindness: named, not fixed (READ-ONLY)', () => {
  const opts = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop4-audio-options.mjs'), 'utf8');
  assert.equal(/0x8cc94|FS_Option_Setting|1682|0x692/.test(opts), false, 'rop4-audio-options names no native routine and never exercises the level cell — blind to the selector-0 silence + the missing preview');
  assert.match(opts, /setOptions\(\[2, 0, 0, /, 'it writes bytes through the host — no screen, no taps');
  const cases = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop4-cases.mjs'), 'utf8');
  assert.match(cases, /rop4-select-timer-no-auto-answer/, 'the select-timer case exists');
  // The chapter-countdown case now reads the canvas where the HUD frame paints the stopwatch digits (GameData::DrawTimer @0x92214, the df2120
  // clips): lit pixels + a pixel hash that must change as the live clock runs. That closes the old blindness to the PAINT of the chapter
  // timer; the select-timer countdown (DrawSTimer, df2120 strip on a parked select) still has no painted-pixel assertion in the cases.
  assert.ok(/df2120/.test(cases) && /REGION = \{ x: 150, y: 0, w: 70, h: 22 \}/.test(cases) && /lit > 20/.test(cases), 'the chapter-countdown case asserts the PAINTED digits (lit pixels in the digit strip region)');
  assert.match(cases, /r\.hash !== firstHud\.hash && r\.remain < firstHud\.remain/, 'the painted digits must change as the clock runs');
  assert.equal(/getGbm|DrawSTimer[^\n]*lit >/i.test(cases), false, 'still no painted-pixel assertion on the select countdown (DrawSTimer)');
  assert.equal(/2186|2187|achievement gauge|CE_DrawAchievement/i.test(cases), false, 'cases are blind to the achievement gauges entirely');
});
});

// --- tests/rop4-page-buycollection.test.js ---
await __suiteDescribe("rop4-page-buycollection", async () => {
/** BuyCollection page expectations reread from the shipped ARM guest:
 * Init 0x4dd24, SlotListInit 0x4d230, SlotState 0x4caf4, DrawSlotText 0x4c634,
 * SelectSlot 0x4c3f4, PurchaseRequest 0x4c2f4, SetPopupState 0x4b7c4,
 * SelectPop 0x4cfa4, EpisodePatchResult 0x4bec4, ClosePage 0x4d6c4.
 * Fixtures use the real frontend, device, Network facade and local reply service.
 */


const content = JSON.parse(fs.readFileSync(new URL('../public/assets4/content.json', __TESTS_URL), 'utf8'));
const fetchJson = async path => JSON.parse(fs.readFileSync(new URL(`../public/${path}`, __TESTS_URL), 'utf8'));
const pause = () => new Promise(resolve => setTimeout(resolve, 2));
const memoryStorage = () => {
  const entries = new Map();
  return { entries, getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, String(value)), removeItem: key => entries.delete(key) };
};

async function runtime({ storage = memoryStorage(), offline = true, bought = [0, 0, 0], caller = 0, id = 20, slide = 0, entryEpisode = null } = {}) {
  if (storage.getItem('roomofprey4.save.cash') === null) saveRoP4Cash(storage, bought);
  const device = createRoP4Device({ storage, content, encode: s => Uint8Array.from(Buffer.from(s, 'utf8')) });
  const services = createCollectServices({ device, content, storage: () => storage });
  services.storage = storage;
  services.offlineService = offline ? createRoP4OfflineService({ storage }) : false;
  let clock = 1000;
  const fe = await createFrontEnd({ fetchJson, services, now: () => clock });
  fe.host.options[10] = slide;
  fe.start(caller === 11 || caller === 12 ? caller : 0);
  if (entryEpisode !== null) fe.frame.episode = entryEpisode;
  fe.host.cVar.c8 = caller;
  fe.host.changeFrame(2, id);
  settle(fe, id);
  return { fe, page: fe.frame, storage, services, device, advance: ms => { clock += ms; } };
}

function settle(fe, id, max = 120) {
  for (let n = 0; n < max && (fe.frame?.id !== id || fe.host.cVar.op !== 0); n += 1) fe.tick();
  assert.equal(fe.frame?.id, id);
  assert.equal(fe.host.cVar.op, 0);
}

function tap(fe, component) {
  const { x, y } = fe.rectCenter(component);
  fe.pointer('press', x, y);
  fe.tick();
  fe.pointer('release', x, y);
  fe.tick();
}

function tapPopup(fe, choice) {
  const p = fe.frame.popup;
  const x = p.mode === 1 ? p.x + 6 : choice === 0 ? p.x - 27 : p.x + 36;
  const y = p.y + (p.mode === 1 ? 46 : 49);
  fe.pointer('press', x, y);
  fe.tick();
  fe.pointer('release', x, y);
  fe.tick();
}

async function replies(fe, predicate) {
  for (let n = 0; n < 30 && !predicate(); n += 1) { await pause(); fe.tick(); }
  assert.ok(predicate(), 'the deferred local result reaches its native page arm');
}

const networkCalls = fe => fe.takeRequests().filter(r => [
  'Network_setCashItem', 'Network_Connect', 'MTX_Result_CB', 'Patch_InitPatchNetwork',
  'Network_RequestEPDownload', 'Patch_Result', 'EpisodePatchResult', 'Network_Error',
].includes(r[0]));

const ROWS = [
  { id: 20, state: 0, tab: 4, action: 6, flags: [0, 1, 0], names: [0x30, 0x31, 0x32], prices: [0x28, 0x36, 0x2a], footer: 0x2f },
  { id: 21, state: 1, tab: 5, action: 7, flags: [0, 0, 0], names: [0x3d, 0x3e, 0x3f], prices: [0x29, 0x29, 0x2b], footer: 0x3c },
  { id: 22, state: 2, tab: 25, action: 15, flags: [0, 1, 0], names: [0x44, 0x45, 0x46], prices: [0x2d, 0x36, 0x2d], footer: 0x43 },
];

test('the shared browser mirror follows the native popup flag and exposes only modal controls', async () => {
  const { page } = await runtime({ offline: false });
  assert.ok(mirrorEntries(page).some(entry => entry.comp === 9));
  page.setPopupState(0);
  assert.equal(page.popupFlag, false, 'initializing popup content does not activate the native modal');
  page.setPopupFlag(true);
  assert.deepEqual(mirrorEntries(page).map(entry => [entry.comp, entry.j, entry.rect]), [
    [-1, 0, { x: 149, y: 153, w: 48, h: 32 }],
    [-1, 1, { x: 212, y: 153, w: 48, h: 32 }],
  ]);
  page.setPopupState(1);
  assert.deepEqual(mirrorEntries(page), [], 'connecting has no actionable modal buttons');
  page.setPopupState(2);
  assert.deepEqual(mirrorEntries(page).map(entry => entry.rect), [{ x: 182, y: 150, w: 48, h: 32 }]);
  page.selectPop(0);
  assert.equal(page.popupFlag, false);
  assert.ok(mirrorEntries(page).some(entry => entry.comp === 9));
});

for (const row of ROWS) {
  test(`native frame ${row.id}: catalogue state, components and SDKString draw order`, async () => {
    const { fe, page, storage } = await runtime({ id: row.id });
    assert.ok(page instanceof BuyCollection);
    assert.equal(fe.host.cGVar.buyCollection, page);
    assert.ok(page.menu instanceof Menu);
    assert.ok(page.popup instanceof BigPopup);
    assert.equal(page.UI_GetSceneIndex(), 16);
    assert.equal(page.getBCFState(), row.state);
    assert.equal(page.selectedTab, row.tab);
    assert.equal(page.UI_GetComponentAction(1), row.action);
    assert.equal(page.UI_GetComponentAction(row.tab), 1);
    assert.equal(page.menu.getMaxSel(), 3);
    assert.equal(page.menu.getCurSel(), 0);
    assert.deepEqual(page.slotFlags, row.flags);
    for (const comp of [1, 2, 9, 10, 11, 14, 15, 16, 22]) assert.equal(page.UI_GetComponentActivated(comp), 1, `active component ${comp}`);
    assert.equal(page.UI_GetComponentActivated(3), 0, 'SlotListInit @0x4d230 leaves component 3 inactive; 22 is the close');
    for (const comp of [8, 12, 13, 17]) assert.equal(page.UI_GetComponentActivated(comp), 0, `unused component ${comp}`);
    const ops = fe.tick();
    const text = ops.filter(op => op.op === 'text');
    const expected = row.names.flatMap((name, n) => [
      [row.prices[n], 245, 120 + [-53, -27, -1][n], 1], [name, 105, 120 + [-53, -27, -1][n], 0],
    ]);
    const rowOps = text.filter(op => row.names.includes(op.id) || row.prices.includes(op.id));
    assert.deepEqual(rowOps.map(op => [op.id, op.x, op.y, op.args[3]]), expected, '0x4c634 draws each price before its row name');
    for (const [n, op] of rowOps.entries()) {
      assert.equal(op.w, 200);
      const original = fe.host.strings.get(op.id);
      assert.equal(op.enc, original.enc);
      assert.equal(op.hex, original.hex, 'CP949/UTF-16 SDKString bytes survive the draw call');
      const ownedOrDisabled = row.flags[Math.floor(n / 2)] !== 0;
      assert.deepEqual(op.args.slice(4), [ownedOrDisabled ? 0x260b00 : 0xcbc4ba, ownedOrDisabled ? 0x645a4e : 0x222222, 1, 0, 0], 'DrawSlotText @0x4c634 fg at [sp,#0x14]');
    }
    const footer = text.find(op => op.id === row.footer && op.x === 102 && op.y === 182 && op.w === 200);
    assert.ok(footer, 'idle description drawn');
    assert.deepEqual(footer.args.slice(4), [0xcbc4ba, 0x222222, 1, 0, 0], 'DrawSlotText description @0x4ca20 fg 0xcbc4ba');
    assert.deepEqual(loadRoP4Cash(storage), [0, 0, 0], 'mounting the catalogue grants nothing');
  });
}

test('native rows select first, confirm second; unavailable and owned rows stay disabled', async () => {
  const { fe, page, storage } = await runtime();
  tap(fe, 9);
  assert.equal(page.menu.getCurSel(), 0);
  assert.equal(page.slotSelected, true);
  assert.equal(page.getPopupFlag(), false);
  assert.equal(page.UI_GetComponentAction(9), 1);
  const selected = fe.ops.find(op => op.op === 'text' && op.id === 0x33 && op.w === 220);
  assert.ok(selected, 'selected description drawn');
  assert.deepEqual(selected.args.slice(4), [0xcbc4ba, 0x222222, 1, 0, 0], 'selected description keeps native fg');
  tap(fe, 9);
  assert.equal(page.popupState, 0);
  assert.equal(page.getPopupFlag(), true);
  assert.equal(page.popup.msg.id, 0x106);
  assert.deepEqual([page.popup.x, page.popup.y, page.popup.d, page.popup.mode, page.popup.type], [200, 120, -50, 0, 1]);
  page.selectPop(1);
  assert.equal(page.getPopupFlag(), false);
  assert.deepEqual(loadRoP4Cash(storage), [0, 0, 0], 'price cancellation grants nothing');
  fe.host.game.setBuyItem(0, 0, 1);
  page.slotState();
  assert.deepEqual(page.slotFlags, [2, 0, 1]);
  tap(fe, 9);
  assert.equal(page.getPopupFlag(), false);
  assert.equal(page.UI_GetComponentAction(9), 2);
  const blocked = await runtime();
  tap(blocked.fe, 10);
  assert.equal(blocked.page.getPopupFlag(), false);
  assert.equal(blocked.page.UI_GetComponentAction(10), 2);
  assert.equal(blocked.page.slotSelected, true, 'released tail 0x4da4c sets the first-selection latch even for an unavailable row');
  tap(blocked.fe, 9);
  assert.equal(blocked.page.popupState, 0, 'the next release on the default selected row consequently confirms immediately');
  assert.equal(blocked.page.getPopupFlag(), true);
});

test('dragging off a selected row cancels pressed art without opening its confirmation', async () => {
  const { fe, page } = await runtime({ id: 21 });
  const p = fe.rectCenter(10);
  fe.pointer('press', p.x, p.y);
  fe.tick();
  fe.pointer('drag', 0, 0);
  fe.pointer('drag', 0, 0);
  fe.tick();
  fe.pointer('release', 0, 0);
  fe.tick();
  assert.equal(page.getPopupFlag(), false);
  assert.equal(page.UI_GetComponentAction(10), 0);
  assert.equal(page.menu.getCurSel(), 0);
});

test('real BigPopup touch confirms, acknowledges and cancels through the native touchProc', async () => {
  const { fe, page, storage } = await runtime({ id: 21 });
  tap(fe, 9);
  tap(fe, 9);
  assert.equal(page.popupState, 0);
  tapPopup(fe, 0);
  assert.equal(page.popupState, 1);
  assert.equal(fe.host.network.pending.kind, 2);
  assert.deepEqual(loadRoP4Cash(storage), [0, 0, 0]);
  await replies(fe, () => page.popupState === 2 && fe.host.network.pending === null);
  tapPopup(fe, 0);
  assert.equal(page.getPopupFlag(), false);
  assert.deepEqual(loadRoP4Cash(storage), [0, 1, 0]);
  page.menu.setCurSel(1);
  page.setPopupFlag(true);
  page.setPopupState(0);
  const p = page.popup;
  fe.pointer('press', p.x - 27, p.y + 49);
  fe.tick();
  fe.pointer('drag', 0, 0);
  fe.pointer('drag', 0, 0);
  fe.tick();
  fe.pointer('release', p.x - 27, p.y + 49);
  fe.tick();
  assert.equal(page.popupState, 0, 'dragging off the confirmation cancels the native pressed-button gate');
  assert.equal(fe.host.network.pending, null);
  tapPopup(fe, 1);
  assert.equal(page.getPopupFlag(), false);
  assert.deepEqual(loadRoP4Cash(storage), [0, 1, 0], 'touch cancellation does not grant the next bonus');
});

// GameData::SetSwitchBuyComp 0x917cc grants the two-bit masks, never the page notification.
const PRODUCTS = [
  [20, 0, 0, [1, 0, 0]], [20, 1, 1, [2, 0, 0]], [20, 2, 2, [3, 0, 0]],
  [21, 0, 3, [0, 1, 0]], [21, 1, 4, [0, 2, 0]], [21, 2, 5, [0, 3, 0]],
  [22, 0, 42, [0, 0, 1]], [22, 1, 43, [0, 0, 2]], [22, 2, 44, [0, 0, 3]],
];
// Price table 0xf2f18 and confirmation SDKString lookup in SetPopupState 0x4b7c4.
const CONFIRM_PRICES = { 0: 0x106, 1: 0x108, 2: 0x109, 3: 0x108, 4: 0x108, 5: 0x10a, 42: 0x10c, 43: 0x10c, 44: 0x10c };

for (const [id, choice, item, expected] of PRODUCTS) {
  test(`product ${item}: native setter/result sequence, exact bits and reload persistence`, async () => {
    const { fe, page, storage } = await runtime({ id });
    page.menu.setCurSel(choice); // Native selection memory fixture; availability is tested through actual component taps above.
    page.setPopupFlag(true);
    page.setPopupState(0);
    assert.equal(page.popup.msg.id, CONFIRM_PRICES[item], '500/800/1000, 800/800/1200 and 2000/2000/2000 use original purchase text');
    assert.equal(page.popup.msg.hex, fe.host.strings.get(CONFIRM_PRICES[item]).hex);
    fe.takeRequests();
    page.selectPop(0);
    assert.equal(page.popupState, 1);
    assert.equal(page.getPopupFlag(), true);
    assert.equal(fe.host.network.pending.kind, 2);
    assert.deepEqual(loadRoP4Cash(storage), [0, 0, 0], 'Network_Connect does not grant synchronously');
    await replies(fe, () => page.popupState === 2 && fe.host.network.pending === null);
    assert.deepEqual(loadRoP4Cash(storage), expected);
    assert.deepEqual(loadRoP4CashHave(storage), new Array(35).fill(0), 'catalogue products do not invent costume rewards');
    const sequence = networkCalls(fe);
    assert.deepEqual(sequence.slice(0, 3), [['Network_setCashItem', item], ['Network_Connect', 2], ['MTX_Result_CB', 0, 0]]);
    const patches = sequence.filter(r => r[0] === 'Patch_InitPatchNetwork').map(r => r[1]);
    assert.deepEqual(patches, item === 42 ? [1] : item === 44 ? [1, 2] : []);
    if (item === 42 || item === 44) {
      assert.equal(page.latestResult.status, 50);
      assert.equal(page.latestResult.alreadyLatest, true);
      assert.equal(page.episodeResult.status, 0, 'bundled content uses the explicit native catalogue success adapter');
    }
    page.selectPop(0);
    assert.equal(page.getPopupFlag(), false);
    assert.equal(page.connectAt, null);
    const flags = choice === 2 ? [2, 2, 2] : id === 20 || choice === 0 ? [2, 0, 1] : [0, 2, 1];
    assert.deepEqual(page.slotFlags, flags, 'purchase acknowledgement refreshes native owned/unavailable row state');
    fe.tick();
    assert.equal(fe.ops.filter(op => op.op === 'text' && op.id === 0x37).length, flags.filter(flag => flag === 2).length);
    const reloaded = createRoP4Device({ storage, content, encode: () => new Uint8Array() });
    for (let type = 0; type < 3; type += 1) for (let bit = 0; bit < 2; bit += 1) {
      assert.equal(reloaded.game.getBuyItem(type, bit), (expected[type] >> bit) & 1, `reload type ${type} bit ${bit}`);
    }
  });
}

test('native MTX gate rejects error results; retry, error cancellation and unsolicited results grant nothing', async () => {
  const { fe, page, storage } = await runtime({ offline: false });
  page.setPopupFlag(true);
  page.purchaseRequest();
  assert.equal(fe.host.network.nativeResultMTX(1, 0), false);
  assert.equal(page.popupState, 3);
  assert.equal(page.popup.msg.id, 0x39);
  assert.deepEqual(loadRoP4Cash(storage), [0, 0, 0]);
  assert.equal(fe.host.network.nativeResultMTX(0, 0), false, 'a callback without a pending request cannot grant');
  page.selectPop(0);
  assert.equal(page.popupState, 1);
  assert.equal(fe.host.network.pending.kind, 2);
  fe.host.network.error();
  page.selectPop(1);
  assert.equal(page.getPopupFlag(), false);
  assert.deepEqual(loadRoP4Cash(storage), [0, 0, 0]);
  page.setBuyComp(2, true, -1);
  assert.equal(page.popupState, 2);
  assert.deepEqual(loadRoP4Cash(storage), [0, 0, 0], 'SetBuyComp is a notification, not a second grant writer');
});

test('the original no-reply purchase times out strictly after 30000 ms through Process', async () => {
  const { fe, page, storage, advance } = await runtime({ offline: false });
  page.setPopupFlag(true);
  page.purchaseRequest();
  advance(30000);
  fe.tick();
  assert.equal(page.popupState, 1);
  assert.equal(fe.host.network.pending.kind, 2);
  advance(1);
  fe.tick();
  assert.equal(page.popupState, 3);
  assert.equal(fe.host.network.pending, null);
  assert.deepEqual(loadRoP4Cash(storage), [0, 0, 0]);
});

test('MTX error -9 independently satisfies the shipped pending-result gate', async () => {
  const { fe, page, storage } = await runtime({ id: 21, offline: false });
  page.setPopupFlag(true);
  page.purchaseRequest();
  assert.equal(fe.host.network.nativeResultMTX(1, -9), true);
  assert.equal(page.popupState, 2);
  assert.deepEqual(loadRoP4Cash(storage), [0, 1, 0]);
  assert.equal(fe.host.network.nativeResultMTX(1, -9), false, 'the same completed callback cannot grant twice');
});

test('all native popup texts, modes and offsets remain reachable; acknowledgements follow SelectPop', async () => {
  const { fe, page, storage } = await runtime({ offline: false });
  const cases = [
    [0, 0x106, 0, -50, 1], [1, null, 2, -40, 0], [2, 0x10e, 1, -30, 0],
    [3, 0x39, 0, -40, 0], [5, null, 1, -40, 0], [6, 0x3a, 0, -50, 0],
    [7, 0x3b, 1, -40, 0], [8, 0xcf, 1, -40, 0], [9, 0x117, 1, -30, 0],
    [10, 0x118, 1, -40, 0], [11, 0x119, 1, -30, 0], [12, 0x11a, 0, -65, 0],
  ];
  for (const [state, text, mode, d, type] of cases) {
    page.setPopupFlag(true);
    page.setPopupState(state, state === 5 ? fe.host.strings.get(0x3a) : null);
    assert.equal(page.popupState, state);
    assert.equal(page.popup.msg?.id ?? null, text);
    assert.deepEqual([page.popup.x, page.popup.y, page.popup.c, page.popup.d, page.popup.mode, page.popup.type], [200, 120, 0, d, mode, type]);
    assert.doesNotThrow(() => fe.tick(), `popup ${state} draws through BigPopup`);
    if (state === 1) {
      page.selectPop(0);
      assert.equal(page.getPopupFlag(), true, 'connecting has no confirmation button');
    } else if (state === 5) {
      page.selectPop(0);
      assert.equal(page.popupState, 6, 'returned detail goes to the native download failure retry');
      page.selectPop(1);
    } else if (state === 12) {
      page.selectPop(0);
      assert.equal(page.popupState, 0, 'charge confirmation opens price confirmation');
      page.selectPop(1);
    } else {
      page.selectPop(mode === 0 ? 1 : 0);
      assert.equal(page.getPopupFlag(), false, `popup ${state} acknowledgement/cancel closes`);
    }
  }
  assert.deepEqual(loadRoP4Cash(storage), [0, 0, 0]);
});

test('returned native detail preserves CP949 bytes and draws after the modal, stopping at its native NUL', async () => {
  const { fe, page } = await runtime({ offline: false });
  page.setPopupFlag(true);
  page.setPopupState(5, Uint8Array.from([0xb0, 0xa1, 0, 0x41])); // Native char* fixture: CP949 first character, terminator, unreachable tail.
  const ops = fe.tick();
  const message = ops.find(op => op.op === 'text' && op.id === null && op.x === 200 && op.y === 90);
  assert.ok(message);
  assert.equal(message.w, 400);
  assert.equal(message.enc, 0x41);
  assert.equal(message.hex, 'b0a1');
  assert.deepEqual(message.args, [0, 0, 2, 1, 0xcbc4ba, 0x222222, 1, 0, 0]);
  const button = ops.findIndex(op => op.op === 'text' && op.id === 0x21);
  assert.ok(button !== -1 && button < ops.indexOf(message), '0x4d14c draws BigPopup before the returned detail');
  const dim = ops.findIndex(op => op.op === 'fillA' && op.argb === 0x96000000);
  assert.ok(dim !== -1 && dim < button, 'the native page dims its rows before its modal');
  page.setPopupState(5, new Uint8Array(1002).fill(0x41));
  const capped = fe.tick().find(op => op.op === 'text' && op.id === null && op.x === 200 && op.y === 90);
  assert.equal(capped.hex.length, 2000, '0x4d14c limits the server char* detail to 1000 bytes');
  assert.equal(capped.args[2], 1000);
  page.selectPop(0);
  assert.equal(page.popupState, 6);
  assert.equal(page.popupMessage, null);
});

test('episode result gates preserve versions, raw status 50 and retry episode selection', async () => {
  const { fe, page, storage, services } = await runtime({ id: 22, offline: false });
  const version = Array.from({ length: 36 }, (_, n) => n);
  const offline = createRoP4OfflineService({ storage });
  offline.versions.save(1, version);
  offline.versions.save(2, version.map(n => 255 - n));
  const before = Object.fromEntries(storage.entries);
  page.setPopupFlag(true);
  page.setPopupState(1);
  page.episodePatchResult(1, 50);
  assert.equal(page.popupState, 1, 'native EpisodePatchResult(50) has no catalogue completion arm');
  page.episodePatchResult(2, 51);
  assert.equal(page.popupState, 7);
  for (const status of [1, 101, 103, 104, 105, 106, 107]) {
    page.episodePatchResult(2, status);
    assert.equal(page.popupState, 6);
    page.episodePatchResult(2, status, fe.host.strings.get(0x3a));
    assert.equal(page.popupState, 5);
  }
  page.selectPop(0);
  assert.equal(page.popupState, 6);
  fe.takeRequests();
  page.selectPop(0);
  fe.tick();
  assert.ok(networkCalls(fe).some(r => r[0] === 'Patch_InitPatchNetwork' && r[1] === 2));
  assert.equal(fe.host.network.pending.kind, 5);
  page.patchResult(50, null, 2);
  assert.equal(page.popupState, 2);
  assert.equal(page.latestResult.alreadyLatest, true);
  assert.deepEqual(Object.fromEntries(storage.entries), before, 'neither raw nor adapted already-latest writes the 36-byte satellites');
  assert.equal(services.offlineService, false);
});

test('episode bundle local replies check EP2 then EP3 without altering either version satellite', async () => {
  const { fe, page, storage, services } = await runtime({ id: 22 });
  const version = Array.from({ length: 36 }, (_, n) => n + 1);
  services.offlineService.versions.save(1, version);
  services.offlineService.versions.save(2, version.map(n => n + 36));
  const before = [1, 2].map(ep => storage.getItem(`roomofprey4.save.episode-version.${ep}`));
  page.menu.setCurSel(2);
  page.setPopupFlag(true);
  fe.takeRequests();
  page.purchaseRequest();
  await replies(fe, () => page.popupState === 2 && fe.host.network.pending === null);
  assert.deepEqual(networkCalls(fe).filter(r => r[0] === 'Patch_InitPatchNetwork'), [['Patch_InitPatchNetwork', 1], ['Patch_InitPatchNetwork', 2]]);
  assert.deepEqual([1, 2].map(ep => storage.getItem(`roomofprey4.save.episode-version.${ep}`)), before);
  assert.deepEqual(loadRoP4Cash(storage), [0, 0, 3]);
});

test('MenuFrame episode entry consumes its native selector and preselects the appropriate catalogue row', async () => {
  for (const [entryEpisode, bought, choice, info] of [
    [3, [0, 0, 0], 0, 0x47], [4, [0, 0, 0], 2, 0x49], [4, [0, 0, 1], 1, 0x48],
  ]) {
    const { fe, page } = await runtime({ id: 22, entryEpisode, bought });
    assert.equal(page.prev.id, 0);
    assert.equal(page.prev.episode, -1, 'SlotListInit consumes MenuFrame +0x86 once');
    assert.equal(page.menu.getCurSel(), choice);
    assert.equal(page.slotSelected, true);
    assert.equal(page.UI_GetComponentAction(9 + choice), 1);
    assert.equal(page.UI_GetComponentAction(14 + choice), 1);
    assert.ok(fe.tick().some(op => op.op === 'text' && op.id === info && op.w === 220));
  }
});

test('server-5 Network_Error retains its original status-0 patch completion workaround', async () => {
  const { fe, page, storage } = await runtime({ id: 22, offline: false });
  page.menu.setCurSel(2);
  page.setPopupFlag(true);
  page.setPopupState(1);
  page.setPopupState(4);
  assert.equal(fe.host.network.pending.kind, 5);
  assert.equal(fe.host.network.payload.patch, 1);
  fe.host.network.error();
  assert.deepEqual(page.episodeResult, { episode: 1, status: 0, message: null });
  assert.equal(fe.host.network.pending.kind, 5, 'bundle error workaround advances to the second patch gate');
  assert.equal(fe.host.network.payload.patch, 2);
  fe.host.network.error();
  assert.deepEqual(page.episodeResult, { episode: 2, status: 0, message: null });
  assert.equal(page.popupState, 2);
  assert.equal(fe.host.network.pending, null);
  assert.deepEqual(loadRoP4Cash(storage), [0, 0, 0], 'a patch error/result never supplies an unbilled purchase grant');
});

test('catalogue tabs and coupon/costume transitions replace second state and preserve the caller', async () => {
  const { fe, services } = await runtime();
  for (const [tab, id] of [[5, 21], [25, 22], [4, 20], [27, 29]]) {
    fe.takeRequests();
    tap(fe, tab);
    assert.ok(fe.takeRequests().some(r => r[0] === 'ChangeFrame' && r[1] === 5 && r[2] === id));
    settle(fe, id);
    assert.equal(fe.frame.prev.id, 0);
    assert.equal(fe.host.cVar.c8, 0);
  }
  fe.host.changeFrame(5, 20);
  settle(fe, 20);
  tap(fe, 6);
  assert.equal(fe.frame.popupState, 8, 'the native costume tab requires saved Common data');
  fe.frame.selectPop(0);
  services.fs.saveCommonDGameData();
  assert.equal(services.fs.isExistCGData(), true);
  fe.takeRequests();
  tap(fe, 6);
  assert.ok(fe.takeRequests().some(r => r[0] === 'ChangeFrame' && r[1] === 5 && r[2] === 16));
  settle(fe, 16);
  assert.equal(fe.frame.prev.id, 0);
  for (const caller of [11, 12]) {
    const restricted = await runtime({ caller });
    assert.equal(restricted.page.UI_GetComponentActivated(4), 1);
    for (const comp of [5, 6, 25, 27]) {
      assert.equal(restricted.page.UI_GetComponentActivated(comp), 0, `native Init suppresses catalogue tab ${comp} from slot caller ${caller}`);
    }
  }
});

test('direct catalogue close returns to callers 11/12 or menu, while detail close only restores its tab', async () => {
  for (const caller of [0, 11, 12, 26]) {
    const { fe, page } = await runtime({ caller });
    fe.takeRequests();
    tap(fe, 22); // native close is 22; component 3 stays inactive per SlotListInit @0x4d230
    const parent = caller === 11 || caller === 12 ? caller : 0;
    assert.ok(fe.takeRequests().some(r => r[0] === 'ChangeFrame' && r[1] === 3 && r[2] === parent));
    settle(fe, parent);
    assert.equal(fe.frame.prev, null);
    assert.notEqual(fe.host.cGVar.buyCollection, page);
  }
  for (const { id, state, tab } of ROWS) {
    const { fe, page } = await runtime({ id });
    page.setBCFState(4);
    fe.takeRequests();
    page.closePage();
    assert.equal(page.getBCFState(), state);
    assert.equal(page.selectedTab, tab);
    assert.equal(fe.frame, page);
    assert.ok(!fe.takeRequests().some(r => r[0] === 'ChangeFrame'));
  }
});

test('inactive component 3 keeps its native close handler without a reachable control', async () => {
  const { fe, page } = await runtime();
  assert.equal(page.UI_GetComponentActivated(3), 0);
  fe.takeRequests(); fe.host.takeRequests();
  page.onReleasedComponent(3);
  assert.ok(fe.host.takeRequests().some(r => r[0] === 'ChangeFrame' && r[1] === 3 && r[2] === 0));
});

test('action 13 opens and action 14 closes only after their real sprite callbacks', async () => {
  const { fe, page } = await runtime({ caller: 12, id: 21, slide: 1 });
  assert.equal(page.UI_GetComponentAction(1), 13);
  assert.equal(page.UI_GetComponentActivated(9), 0);
  for (let n = 0; n < 80 && page.UI_GetComponentAction(1) === 13; n += 1) fe.tick();
  assert.equal(page.UI_GetComponentAction(1), 7);
  assert.equal(page.UI_GetComponentActivated(9), 1);
  assert.equal(fe.host.cGVar.f7d, 1);
  fe.takeRequests();
  const { x, y } = fe.rectCenter(22);
  fe.pointer('press', x, y);
  fe.tick();
  fe.pointer('release', x, y);
  assert.equal(page.UI_GetComponentAction(1), 14);
  assert.equal(page.UI_GetComponentActivated(3), 0);
  assert.equal(page.UI_GetComponentActivated(22), 0);
  assert.ok(!fe.takeRequests().some(r => r[0] === 'ChangeFrame'));
  settle(fe, 12);
  assert.ok(fe.takeRequests().some(r => r[0] === 'ChangeFrame' && r[1] === 3 && r[2] === 12));
});
});

// --- tests/rop4-page-community.test.js ---
await __suiteDescribe("rop4-page-community", async () => {
/** Community23 expectations from the v6 guest @0x55030..0x57750.
 * Real frontend, original assets, network facade, local service and save readers.
 */

const fetchJson = async p => JSON.parse(fs.readFileSync(new URL(`../public/${p}`, __TESTS_URL), 'utf8'));
const content = await fetchJson('assets4/content.json');
function memoryStorage() {
  const entries = new Map();
  return { entries, getItem: k => entries.get(k) ?? null,
    setItem: (k, v) => entries.set(k, String(v)), removeItem: k => entries.delete(k) };
}
async function runtime({ storage = memoryStorage(), offline = true, slide = 0, parent = 0, from = 0 } = {}) {
  const device = createRoP4Device({ storage, content, encode: () => new Uint8Array() });
  const services = createCollectServices({ device, content, storage: () => storage });
  services.storage = storage;
  if (!offline) services.offlineService = false;
  const fe = await createFrontEnd({ fetchJson, services });
  fe.host.options[10] = slide;
  fe.start(parent);
  fe.host.cVar.c8 = from;
  fe.host.changeFrame(2, 23);
  fe.tick();
  assert.ok(fe.frame instanceof Community);
  return { fe, page: fe.frame, storage, device, service: fe.host.network.offline };
}
function tap(fe, comp, j = 0) {
  const { x, y } = fe.rectCenter(comp, j);
  fe.pointer('press', x, y); fe.tick();
  fe.pointer('release', x, y); fe.tick();
}
function choose(fe, j) { tap(fe, 5, j); tap(fe, 5, j); }
function popTap(fe, button = 0) {
  const p = fe.frame.pop;
  const x = p.mode === 1 ? p.x + 6 : p.x + (button === 0 ? -27 : 36);
  const y = p.y + 43;
  fe.pointer('press', x, y); fe.tick();
  fe.pointer('release', x, y); fe.tick();
}
const textOps = fe => fe.ops.filter(o => o.op === 'text');
const decode = op => Buffer.from(op.hex, 'hex').toString(op.enc === 0 ? 'utf16le' : 'ascii');
function seedSlot(storage, slot, ms, clear) {
  const map = { id: 0, imageId: 0, doors: [], functions: { count: 1, chunks: [{ id: 0, hex: '11' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] }, strings: { count: 0, entries: [] } };
  const session = new RoP4GameSession({ maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 }, clearCount: 0 });
  session.enterMap(0);
  saveRoP4Slot(storage, session, { slot });
  saveRoP4KGame(storage, { playTimeMs: ms, allClear192E: clear }, { slot });
}

test('Init scene22 components, two-item selection and native description positions', async () => {
  const { fe, page } = await runtime();
  assert.equal(page.UI_GetSceneIndex(), 22);
  assert.equal(page.menu.count, 2); assert.equal(page.menu.getMaxPage(), 1);
  assert.equal(page.UI_GetComponentAction(1), 11);
  assert.equal(page.UI_GetComponentAction(5), 9);
  for (const i of [1, 2, 4, 5, 10]) assert.equal(page.UI_GetComponentActivated(i), 1);
  for (const i of [3, 6, 7, 8, 9]) assert.equal(page.UI_GetComponentActivated(i), 0);
  for (const i of [11, 12, 13, 14, 15]) assert.equal(page.UI_GetComponentSingle(i), 1);
  assert.deepEqual([page.UI_GetComponentPositionX(5), page.UI_GetComponentPositionY(5)], [116, 77]);
  assert.deepEqual(textOps(fe).map(o => [o.id, o.x, o.y, o.w, o.enc]), [[88, 95, 174, 225, 0]]);
  tap(fe, 5, 1);
  assert.equal(page.menu.cur, 1); assert.equal(page.selected, true); assert.equal(page.popupFlag, false);
  assert.equal(page.UI_GetComponentAction(5), 11);
  assert.deepEqual(textOps(fe).map(o => [o.id, o.x, o.y]), [[90, 95, 178]]);
  page.onPressedComponent(5, 1);
  assert.equal(page.UI_GetComponentAction(5), 13);
  page.onReleasedComponent(5, 1);
  assert.equal(page.popupFlag, true); assert.equal(page.popupState, 1); assert.equal(page.pop.mode, 0);
  assert.equal(page.pop.msg.id, 241, 'Community keeps native text241 @0x55894 verbatim');
  assert.match(decode(page.pop.msg), /네트워크 접속시 통화료가/);
  page.selectPop(1);
  assert.equal(page.popupFlag, false);
  assert.equal(fe.host.network.pending, null, 'cancel issues no request');
});

test('both boards request deferred real local feeds; fresh boards and own marker remain empty', async () => {
  for (const board of [0, 1]) {
    const { fe, page, storage, service } = await runtime();
    choose(fe, board);
    if (board === 0) {
      assert.equal(page.popupState, 0); assert.equal(page.pop.msg.id, 98);
      assert.deepEqual([page.pop.x, page.pop.y, page.pop.d, page.pop.mode], [200, 120, -30, 1]);
      popTap(fe);
      assert.equal(page.popupState, 1);
    }
    popTap(fe);
    assert.equal(page.state, board + 1); assert.equal(page.popupFlag, true); assert.equal(page.connecting, true);
    assert.equal(page.pop.mode, 2); assert.equal(page.pop.msg, null);
    const pending = page.pendingReply;
    assert.ok(pending instanceof Promise);
    assert.equal(fe.host.network.pending.kind, board);
    assert.equal(page.UI_GetComponentActivated(9), 0);
    assert.ok(fe.ops.some(o => o.op === 'fillA' && o.argb === 0x96000000));
    const loading = [];
    const draw = page.UI_DrawSingleComponent.bind(page);
    page.UI_DrawSingleComponent = (g, i) => { loading.push(i); return draw(g, i); };
    fe.tick(); assert.equal(loading.at(-1), 14);
    await Promise.resolve(); assert.equal(page.popupFlag, true, 'a microtask is before the answer task');
    await pending;
    fe.tick();
    assert.equal(page.popupFlag, false); assert.equal(page.connectState, 0); assert.equal(page.connectAt, null);
    assert.deepEqual(page.ranks, { mini: [], total: [] });
    assert.deepEqual(service.records.read(board === 0 ? 'total' : 'mini'), []);
    assert.equal(storage.entries.has('rop4:offline:rankings:v1'), false);
    assert.deepEqual(textOps(fe), [], 'no fixed-row placeholders, zero scores or invented own labels');
    const req = fe.takeRequests();
    assert.ok(req.some(r => r[0] === 'Network_Connect' && r[1] === board));
    assert.ok(req.some(r => r[0] === (board ? 'Network_MiniRank_onReceiveData' : 'Network_Rank_onReceiveData') && r[1] === 0x53));
    assert.equal(req.some(r => r[0] === 'Network_setMiniData' || r[0] === 'Network_setMyData'), false);
  }
});

test('mini board keeps actual insertion order, SDK names, native 19px time pitch and clear sprites', async () => {
  const { fe, page, service } = await runtime();
  const rows = [{ round: 4, timeMs: 3661999, name: '나' }, { round: 15, timeMs: 123456 },
    { round: 14 }, { round: 7, timeMs: 9999, name: 'fourth actual record' }];
  for (const row of rows) service.records.record('mini', row);
  const gd = fe.host.pages.miniGameData();
  gd.w8(0x1858, 1); gd.w8(0x1865, 15); gd.w8(0x1866, 15);
  gd.w64(0x1868, 123456n); gd.w64(0x1870, 123456n);
  fe.host.pages.saveMiniGameRecord();
  choose(fe, 1); page.selectPop(0); await page.pendingReply;
  const singles = []; const draw = page.UI_DrawSingleComponent.bind(page);
  page.UI_DrawSingleComponent = (g, i) => { singles.push(i); return draw(g, i); };
  fe.tick();
  assert.deepEqual(page.ranks.mini, rows);
  assert.equal(page.UI_GetComponentActivated(9), 1);
  assert.deepEqual(singles, [12, 15]);
  assert.deepEqual(textOps(fe).map(o => [o.id, decode(o), o.x, o.y]), [
    [93, '1st', 129, 93], [null, '나', 172, 93], [null, '4 Stage', 218, 93], [null, '01:01:01', 268, 93],
    [94, '2nd', 129, 113], [null, '00:02:03', 268, 112],
    [95, '3rd', 129, 133], [null, '14 Stage', 218, 133], [99, '게임오버', 268, 131],
    [null, '2', 135, 185], [96, '위', 145, 184], [null, '00:02:03', 268, 184],
  ]);
  assert.deepEqual(textOps(fe)[0].args, [0, 0, 3, 1, 0x222222, 0xcbc4ba, 1, 0, 0]);
  assert.equal(textOps(fe)[0].w, 160);
  assert.equal(textOps(fe)[1].enc, 0, 'Korean name remains UTF-16 SDKString');
  assert.equal(textOps(fe)[2].enc, 0x41, 'native Stage and numeric fields remain ASCII C strings');
  assert.deepEqual(textOps(fe).find(o => o.x === 135).args.slice(3), [2, 0x222222, 0xcbc4ba, 1, 0, 0]);
  assert.deepEqual(fe.takeRequests().filter(r => r[0] === 'Network_setMiniData' || r[0] === 'Network_Connect'),
    [['Network_setMiniData', 15, 123456], ['Network_Connect', 1]]);
  const reloaded = createRoP4OfflineService({ storage: fe.host.services.storage });
  assert.deepEqual(reloaded.records.read('mini'), rows);
  const copy = page.ranks.mini; copy[0].round = 900;
  assert.equal(service.records.read('mini')[0].round, 4);
});

test('total board has independent percentage and allClear===1 time gate, including own row', async () => {
  const { fe, page, service } = await runtime();
  const rows = [{ playTimeMs: 3661999, allClear: 0, endings: 7, completion: 37, name: '실제 이름' },
    { playTimeMs: 3661999, allClear: 1, endings: 2 }, { playTimeMs: 9000, allClear: 2, completion: 80 }];
  for (const row of rows) service.records.record('total', row);
  page.setCommunityState(1); page.requestBoard(); await page.pendingReply;
  page.submitted.total = rows[0]; page.rankFeed('total', rows);
  fe.tick();
  assert.deepEqual(textOps(fe).map(o => [o.id, decode(o), o.x, o.y]), [
    [93, '1st', 129, 93], [null, '실제 이름', 172, 93], [null, '37%', 216, 93], [97, '미해결', 268, 93],
    [94, '2nd', 129, 113], [null, '01:01:01', 268, 113],
    [95, '3rd', 129, 133], [null, '80%', 216, 133], [97, '미해결', 268, 133],
    [null, '1', 145, 184], [96, '위', 150, 183], [null, '37%', 210, 184], [97, '미해결', 266, 184],
  ]);
  assert.equal(textOps(fe).find(o => o.id === 96).args[3], 0);
  assert.equal(textOps(fe).some(o => decode(o) === '7%' || decode(o) === '2%'), false);
  page.submitted.total = { playTimeMs: 777, endings: 7, allClear: 1 };
  page.rankFeed('total', rows); fe.tick();
  assert.equal(page.UI_GetComponentActivated(9), 0);
  assert.equal(textOps(fe).some(o => o.id === 96), false);
});

test('total submission selects native best K record, passes actual completion and persists via facade', async () => {
  const storage = memoryStorage();
  seedSlot(storage, 0, 500, 0); seedSlot(storage, 1, 5000, 1); seedSlot(storage, 2, 4000, 1);
  const lanes = emptyCommonLanes4();
  set2Bit4(lanes.endings, 0, 1); set2Bit4(lanes.endings, 6, 2); lanes.compPercent = 37;
  const common = encodeCommon4(lanes);
  saveRoP4Profile(storage, { options: [2, 1, 1, 1, 1, 1, 1, 0, 2, 1, 0], endings: common.slice(1, 12), common });
  const { fe, page, service } = await runtime({ storage });
  choose(fe, 0); page.selectPop(0); page.selectPop(0);
  assert.equal(page.popupFlag, true);
  const expected = { playTimeMs: 4000, completion: 37, allClear: 1 };
  assert.deepEqual(service.records.read('total'), [expected]);
  assert.deepEqual(page.ranks.total, [], 'feed is still deferred despite request persistence');
  await page.pendingReply; fe.tick();
  assert.deepEqual(page.ranks.total, [expected]);
  assert.deepEqual(fe.takeRequests().filter(r => ['Network_setMyData', 'Network_Connect'].includes(r[0])),
    [['Network_setMyData', 4000, 37, 1], ['Network_Connect', 0]]);
  assert.equal(textOps(fe).some(o => decode(o) === '00:00:04'), true);
  assert.equal(textOps(fe).some(o => decode(o) === '37%'), true, 'native gd+0x192a completion is distinct from two unlocked endings');
  const reloaded = await runtime({ storage });
  assert.deepEqual(reloaded.service.records.read('total'), [expected]);
  reloaded.page.setCommunityState(1); reloaded.page.requestBoard(); await reloaded.page.pendingReply;
  assert.deepEqual(reloaded.page.ranks.total, [expected], 'reload and repeat create no invented competitor');
});

test('read-only Community request after save and board removal does not resubmit stale total data', async () => {
  const storage = memoryStorage();
  seedSlot(storage, 0, 12345, 0);
  const { fe, page, service } = await runtime({ storage });
  page.setCommunityState(1); page.requestBoard(); await page.pendingReply;
  assert.deepEqual(service.records.read('total'), [{ playTimeMs: 12345, completion: 0, allClear: 0 }]);
  fe.tick();
  assert.equal(textOps(fe).some(o => o.id === 97), true, 'native clear-count zero omits elapsed time');
  fe.host.fs.removeAllDFile(); fe.host.fs.removeAllKFile();
  storage.removeItem('rop4:offline:rankings:v1');
  page.requestBoard(); await page.pendingReply; fe.tick();
  assert.deepEqual(service.records.read('total'), []);
  assert.deepEqual(page.ranks.total, []);
  assert.equal(page.UI_GetComponentActivated(9), 0);
  assert.equal(storage.getItem('rop4:offline:rankings:v1'), null);
});

test('bad feed header uses native failure gate; timeout is strictly greater than30000ms', async () => {
  const { fe, page } = await runtime({ offline: false });
  fe.host.network.rankFeed('mini', [], page, 0x46);
  assert.equal(page.popupState, 2); assert.equal(page.popupFlag, false, 'failure routine alone cannot open the native gate');
  fe.tick(); assert.equal(textOps(fe).some(o => o.id === 240), false);
  choose(fe, 1); page.selectPop(0);
  assert.equal(page.popupFlag, true); assert.equal(page.pendingReply, null);
  fe.host.network.rankFeed('mini', [{ round: 99 }], page, 0x46);
  assert.equal(page.popupState, 2); assert.equal(page.connecting, false); assert.equal(page.pop.msg.id, 240);
  assert.deepEqual(page.ranks.mini, []);
  fe.tick(); assert.ok(textOps(fe).some(o => o.id === 240));
  popTap(fe); assert.equal(page.popupFlag, false); assert.equal(page.state, 0);
  choose(fe, 0); page.selectPop(0); page.selectPop(0);
  const elapsed = fe.host.now() - fe.host.network.pending.started;
  const now = fe.host.now();
  fe.host.now = () => now - elapsed + 30000; page.process();
  assert.equal(page.connecting, true);
  fe.host.now = () => now - elapsed + 30001; page.process();
  assert.equal(page.connecting, false); assert.equal(page.popupState, 2);
  popTap(fe); assert.equal(page.state, 0);
});

test('board back keeps stack; close uses direct and native animated returns', async () => {
  for (const slide of [0, 1]) {
    const { fe, page } = await runtime({ slide });
    if (slide) {
      assert.equal(page.UI_GetComponentAction(1), 13);
      assert.deepEqual(textOps(fe), []);
      for (let i = 0; i < 80; i += 1) fe.tick();
    }
    for (const state of [1, 2]) {
      page.setCommunityState(state);
      assert.equal(page.UI_GetComponentAction(6), state - 1);
      assert.equal(page.UI_GetComponentAction(7), state - 1);
      tap(fe, 3);
      assert.equal(fe.frame, page); assert.equal(page.state, 0); assert.equal(page.prev.id, 0);
    }
    page.setBackScreenFlag(true); assert.equal(page.backScreenFlag, true);
    tap(fe, 10);
    if (slide) {
      assert.equal(page.UI_GetComponentAction(1), 14);
      assert.equal(page.UI_GetComponentActivated(10), 0);
    }
    for (let i = 0; i < 100 && fe.frame.id !== 0; i += 1) fe.tick();
    assert.equal(fe.frame.id, 0); assert.equal(fe.host.cGVar.community, null);
    assert.equal(fe.takeRequests().some(r => r[0] === 'ExternalFrame'), false);
  }
});

test('kind1 callback from MiniGamePage pushes actual board immediately and back returns26', async () => {
  const { fe } = await runtime({ parent: 26 });
  fe.host.changeFrame(3, 26); fe.tick();
  const mini = fe.frame;
  fe.host.options[10] = 1;
  fe.host.network.setMiniData(9, 45000);
  await fe.host.network.connect(1, mini);
  fe.tick();
  const page = fe.frame;
  assert.ok(page instanceof Community); assert.equal(page.state, 2); assert.equal(page.prev, mini);
  assert.equal(page.UI_GetComponentAction(1), 11, 'caller26 bypasses slide-in');
  assert.equal(page.UI_GetComponentActivated(10), 0, 'Community Init @0x57470 leaves 10 inactive for mini entry');
  assert.equal(page.UI_GetComponentActivated(3), 1, 'mini entry returns via component 3');
  assert.deepEqual(page.ranks.mini, [{ round: 9, timeMs: 45000 }]);
  assert.equal(page.ownRecord('mini'), 0);
  tap(fe, 3);
  assert.equal(fe.frame, mini); assert.equal(fe.host.cVar.c8, -1);
  assert.ok(fe.takeRequests().some(r => r[0] === 'ChangeFrame' && r[1] === 3 && r[2] === 26));
});

test('states3/4 keep panel motion independent, block description, and Resume returns menu', async () => {
  const { fe, page } = await runtime();
  for (const state of [3, 4]) {
    page.selected = true; page.setCommunityState(state); page.setPopupState(true);
    assert.equal(page.selected, false); assert.equal(page.UI_GetComponentAction(1), 11);
    page.setPopupState(false); fe.tick(); assert.deepEqual(textOps(fe), []);
    page.resume(); assert.equal(page.state, 0); assert.equal(page.popupFlag, false);
  }
  page.openPopup(3, 241, 0, -40); page.setPopupState(true); page.selectPop(1);
  assert.equal(page.state, 0); assert.equal(page.popupFlag, false);
  page.onPressedComponent(10); assert.equal(page.UI_GetComponentAction(10), 1);
  page.onDraggedComponent(); assert.equal(page.UI_GetComponentAction(10), 0);
});
});

// --- tests/rop4-page-minigamepage.test.js ---
await __suiteDescribe("rop4-page-minigamepage", async () => {
/** MiniGamePage frame26/scene23, derived from guest routines 0xb2c2c..0xb3ffc.
 * Real frame, assets, Synchro engine, network facade and local offline service.
 * Terminal Mem fixtures exercise native result/save arms; they are not full player runs.
 */

const content = JSON.parse(fs.readFileSync(new URL('../public/assets4/content.json', __TESTS_URL), 'utf8'));
const fetchJson = async path => JSON.parse(fs.readFileSync(new URL(`../public/${path}`, __TESTS_URL), 'utf8'));
const storageOf = () => {
  const entries = new Map();
  return {
    entries,
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, String(value)),
    removeItem: key => entries.delete(key),
  };
};

async function runtime(t, { storage = storageOf(), deferred = false } = {}) {
  const replies = [];
  const offline = createRoP4OfflineService({ storage, ...(deferred ? { defer: fn => replies.push(fn) } : {}) });
  const device = createRoP4Device({ storage, content, encode: text => Uint8Array.from(Buffer.from(text, 'utf8')) });
  const services = createCollectServices({ device, content, storage: () => storage });
  Object.assign(services, { storage, offlineService: offline });
  const time = { value: 1000 };
  const fe = await createFrontEnd({ fetchJson, services, now: () => time.value });
  t.after(() => fe.start(FRAME.MENU));
  return { fe, storage, offline, device, services, time, replies };
}

function tick(env, count = 1) {
  let ops;
  // one native frame per applied FPS period (fresh trunc(1000/30) = 33 ms): frame counts stay native, the fake wall clock follows the period
  for (let i = 0; i < count; i += 1) { env.time.value += env.fe.periodMs; ops = env.fe.tick(); }
  return ops;
}

function settleFrame(env, id, max = 120) {
  for (let i = 0; i < max && (env.fe.frame?.id !== id || env.fe.host.cVar.op !== 0); i += 1) tick(env);
  assert.equal(env.fe.frame?.id, id, `native frame ${id} owns the surface`);
}

function tapAt(env, x, y) {
  env.fe.pointer('press', x, y); tick(env);
  env.fe.pointer('release', x, y); tick(env);
}

function tap(env, comp) {
  const p = env.fe.rectCenter(comp);
  tapAt(env, p.x, p.y);
}

async function openPage(env, { slide = 0, waitSession = true } = {}) {
  env.fe.host.options[10] = slide;
  env.fe.start(FRAME.GAME_START);
  env.fe.host.changeFrame(2, FRAME.MINIGAME_PAGE);
  settleFrame(env, FRAME.MINIGAME_PAGE);
  const page = env.fe.frame;
  assert.ok(page instanceof MiniGamePage);
  if (waitSession) {
    await page.sessionReady;
    assert.equal(page.launchError, undefined);
    assert.ok(page.session, 'the real shared hook prepared family5');
  }
  return page;
}

function bodyOps(env) {
  env.fe.host.gfx.reset();
  env.fe.frame.postRender(env.fe.host.gfx);
  return env.fe.host.gfx.ops;
}

const ascii = op => Buffer.from(op.hex, 'hex').toString('ascii').replace(/\0+$/, '');
const texts = ops => ops.filter(op => op.op === 'text');
const nativeRequests = env => [...env.fe.takeRequests(), ...env.fe.host.takeRequests()]
  .filter(r => r[0].startsWith('Network_') || r[0] === 'ChangeFrame');

function finishLoss(env, page, round = 0) {
  // SynchroProcess loss arm @0xb0270..0xb038c: frame20 -> 21, round+1, sentinel time.
  const m = page.session.mg.m;
  m.w8(0x48, 4); m.w8(0x49, round); m.w8(0x4b, 20);
  tick(env);
  assert.equal(m.u8(0x350), 1);
  assert.equal(page.session.mg.popup.msg.id, 0x57);
}

function acknowledgeEngine(env, page) {
  // BigPopup mode1 inclusive hit region (cx-18,cy+30,48,32), @0x4aae4.
  tapAt(env, 206, 166);
  assert.equal(page.state, 0, 'MiniGame_SelectPop @0xb096c calls page SetMiniGameState(0)');
  assert.equal(page.session.mg.m.u8(0x350), 0);
}

function confirmRanking(env, page) {
  tap(env, 8);
  assert.equal(page.popupStateValue, 0);
  assert.equal(page.popup.msg.id, 0xf1);
  // Native yes region (cx-51,cy+33,48,32); the page keeps BigPopup's touch path.
  tapAt(env, 173, 163);
  assert.equal(page.connectFlag, true);
  return page.rankRequest;
}

test('native Init scene23, control IDs, action12 and fresh SDKString positions/encoding', async t => {
  const env = await runtime(t);
  const page = await openPage(env);
  assert.equal(page.UI_GetSceneIndex(), 23);
  assert.equal(env.fe.host.cGVar.minigamePage, page);
  assert.equal(page.state, 0);
  assert.equal(page.UI_GetComponentAction(1), 12);
  assert.deepEqual([1, 2, 3, 4, 5, 7, 8, 9].map(i => [i, page.UI_GetComponentActivated(i)]),
    [1, 2, 3, 4, 5, 7, 8, 9].map(i => [i, 1]));
  assert.equal(page.UI_GetComponentSingle(6), 1, 'stamp is a manually drawn single component');
  assert.equal(page.UI_GetComponentActivated(6), 0);
  assert.equal(page.UI_GetComponentSingle(10), 0);
  const ops = bodyOps(env);
  assert.deepEqual(texts(ops).map(op => [op.id, op.x, op.y, op.w]),
    [[0x51, 130, 70, 160], [0x52, 130, 85, 160], [0x53, 201, 70, 160], [0x53, 201, 85, 160]]);
  for (const op of texts(ops)) {
    const str = env.fe.host.strings.get(op.id);
    assert.equal(op.enc, str.enc);
    assert.equal(op.hex, str.hex, 'retain original SDKString bytes');
    assert.deepEqual(op.args, [0, 0, str.n, 1, 0x260b00, 0x645a4e, 1, 0, 0]);
  }
  assert.deepEqual(env.fe.host.pages.readMiniGameRecord(),
    { played: false, lastRound: 1, bestRound: 1, lastTimeMs: null, bestTimeMs: null });
  assert.equal(env.storage.getItem(ROP4_MINI_RECORD_KEY), null, 'opening a fresh page does not save or create a record');
  assert.deepEqual(env.offline.records.read('mini'), []);
  const drawn = tick(env);
  assert.equal(drawn[0].op, 'fill');
  assert.deepEqual([drawn[0].x, drawn[0].y, drawn[0].w, drawn[0].h, drawn[0].rgb], [0, 0, 400, 240, 0]);
  assert.ok(drawn.findIndex(op => op.id === 0x51) > drawn.findIndex(op => op.op === 'region'), 'page text follows native UICore artwork');
});

test('panel13 gates body and activates native controls on its real sprite-end callback', async t => {
  const env = await runtime(t);
  const page = await openPage(env, { slide: 1 });
  assert.equal(page.UI_GetComponentAction(1), 13);
  assert.deepEqual(bodyOps(env), []);
  for (const i of [3, 4, 5, 7, 8, 9]) assert.equal(page.UI_GetComponentActivated(i), 0);
  const backActions = [];
  const setAction = page.UI_SetComponentAction.bind(page);
  page.UI_SetComponentAction = (...args) => {
    if (args[0] === 3) backActions.push(args[1]);
    return setAction(...args);
  };
  let openingTicks = 0;
  while (page.UI_GetComponentAction(1) === 13 && openingTicks < 80) { tick(env); openingTicks += 1; }
  assert.ok(openingTicks > 0 && openingTicks < 80);
  assert.equal(page.UI_GetComponentAction(1), 12);
  for (const i of [3, 4, 5, 7, 8, 9]) assert.equal(page.UI_GetComponentActivated(i), 1);
  assert.deepEqual(backActions, [1, 0], 'panel13 gives back action1, then the same draw completes that one-frame action');
  assert.equal(page.UI_GetComponentAction(3), 0, 'back action1 returns to idle through sprite-end');
});

test('round14 fails, round15 formats time, and stamp precedes numbers by native last-record comparison', async t => {
  const env = await runtime(t);
  const page = await openPage(env);
  tap(env, 7);
  finishLoss(env, page, 13);
  acknowledgeEngine(env, page);
  let ops = bodyOps(env);
  assert.deepEqual(texts(ops).map(op => op.id === null ? ascii(op) : op.id), [0x51, 0x52, '14 STAGE', '14 STAGE', 0x54, 0x54]);
  assert.deepEqual(texts(ops).slice(2).map(op => [op.x, op.y]), [[201, 70], [201, 85], [266, 70], [266, 85]]);
  const stamp = ops.findIndex(op => op.op === 'region' && ['df1898_0', 'df1941_0'].includes(op.rec));
  assert.ok(stamp > 1 && stamp < ops.findIndex(op => op.id === null), '0xb3bd0 stamp follows labels and precedes numerical rows');
  tap(env, 7);
  const m = page.session.mg.m;
  m.w8(0x48, 3); m.w8(0x49, 15); m.w8(0x4b, 20); m.w64(0xd8, 3723456);
  tick(env);
  assert.equal(page.session.mg.popup.msg.id, 0x55);
  acknowledgeEngine(env, page);
  ops = bodyOps(env);
  assert.deepEqual(texts(ops).map(op => op.id === null ? ascii(op) : op.id),
    [0x51, 0x52, '15 STAGE', '15 STAGE', '01:02:03', '01:02:03']);
  assert.equal(page.getTimeBuf(360000000), '100:00:00', 'UM_ITOA width2 is a minimum, not truncation');
  assert.equal(page.getTimeBuf(999), '00:00:00', 'native milliseconds are truncated');
});

test('family5 page-mode input/process/render and native terminal save persist without mission/story effects', async t => {
  const env = await runtime(t);
  const page = await openPage(env);
  const missionBefore = env.fe.host.game.getMissionSwitch(11);
  const session = page.session;
  assert.equal(session.mg.idx, 5);
  assert.equal(session.mg.env.inGame, 0);
  assert.equal(session.mg.env.touch, env.fe.host.cVar);
  assert.equal(session.mg.env.gameData, env.fe.host.pages.miniGameData());
  const m = session.mg.m;
  const menuCounter = m.u8(0x4b);
  tick(env, 4);
  assert.equal(m.u8(0x4b), menuCounter, 'menu does not advance gameplay');
  tap(env, 7);
  assert.equal(page.state, 2);
  assert.equal(m.u8(0x6b), 3);
  assert.equal(m.u8(0x49), 0);
  assert.equal(m.u8(0xb8), 5);
  assert.equal(m.s64(0xd8), 0n);
  const counter = m.u8(0x4b);
  tick(env);
  assert.equal(m.u8(0x4b), counter + 1, 'one native process per outer update');
  const gameplayOps = tick(env);
  const secondClear = gameplayOps.findIndex((op, i) => i > 0 && op.op === 'fill' && op.w === 400 && op.h === 240);
  assert.ok(secondClear > gameplayOps.findIndex(op => op.op === 'region'), 'native postRender clears UICore art before the engine');
  assert.ok(gameplayOps.slice(secondClear + 1).some(op => op.rec === 'df2165_0'), 'actual family5 images render through outer assets');
  assert.doesNotThrow(() => env.fe.paint(new Uint8ClampedArray(400 * 240 * 4)));
  // Native input state: digit1 press is inside (cx-50,cx-3] x (cy-32,cy+13].
  m.w8(0x48, 2); m.w8(0xd, 0); m.w8(0x6a, 1);
  const wanted = m.u8(0x4c);
  m.w8(0x4c, 1);
  tapAt(env, 174, 115);
  assert.equal(m.u8(0x6c), 1);
  assert.equal(m.u8(0x6d), 1);
  assert.equal(m.s32(0x8c), 1);
  m.w8(0x4c, wanted);
  finishLoss(env, page, 6);
  assert.deepEqual(env.fe.host.pages.readMiniGameRecord(),
    { played: true, lastRound: 7, bestRound: 7, lastTimeMs: null, bestTimeMs: null });
  assert.deepEqual(env.offline.records.read('mini'), [{ round: 7 }]);
  const saved = JSON.parse(env.storage.getItem(ROP4_MINI_RECORD_KEY));
  assert.equal(saved.format, ROP4_MINI_RECORD_FORMAT);
  assert.equal(saved.record.length, 31);
  assert.deepEqual(saved.record.slice(13, 15), [7, 7]);
  assert.equal(env.storage.getItem('roomofprey4.save.cash'), null);
  acknowledgeEngine(env, page);
  tap(env, 7);
  assert.equal(m.u8(0x49), 0, 'repeat Start invokes full SynchroInitialize, not only NewGame');
  assert.equal(m.u8(0x6b), 3);
  assert.equal(m.s64(0xd8), 0n);
  assert.equal(session.takeVerdict(), null, 'page mode never dispatches a story verdict');
  assert.equal(env.fe.host.game.getMissionSwitch(11), missionBefore, 'mission11 remains owned by GameStart');
  assert.ok(!env.fe.takeRequests().some(r => /FinishMiniGame|SetMissionSwitch/.test(r[0])));
  const reloaded = await runtime(t, { storage: env.storage });
  const reloadPage = await openPage(reloaded);
  assert.deepEqual(reloaded.fe.host.pages.readMiniGameRecord(), page.readRecord());
  assert.equal(reloadPage.previousRound, 7, 'Init reloads last record as its stamp baseline');
  assert.deepEqual(reloaded.offline.records.read('mini'), [{ round: 7 }]);
});

test('full15 result and slower retry retain native best time and real local scores', async t => {
  const env = await runtime(t);
  const page = await openPage(env);
  tap(env, 7); finishLoss(env, page); acknowledgeEngine(env, page);
  for (const [elapsed, popup] of [[123456, 0x55], [234567, 0x56], [120000, 0x55]]) {
    tap(env, 7);
    const m = page.session.mg.m;
    m.w8(0x48, 3); m.w8(0x49, 15); m.w8(0x4b, 20); m.w64(0xd8, elapsed);
    tick(env);
    assert.equal(page.session.mg.popup.msg.id, popup);
    assert.equal(page.readRecord().lastTimeMs, elapsed);
    assert.equal(page.readRecord().bestTimeMs, Math.min(123456, elapsed));
    acknowledgeEngine(env, page);
  }
  assert.deepEqual(env.offline.records.read('mini'),
    [{ round: 1 }, { round: 15, timeMs: 123456 }, { round: 15, timeMs: 234567 }, { round: 15, timeMs: 120000 }]);
  const reloaded = await runtime(t, { storage: env.storage });
  await openPage(reloaded);
  assert.deepEqual(reloaded.fe.host.pages.readMiniGameRecord(), page.readRecord());
});

test('native ranking popup real yes/no/drag paths, dim/text/loading order and no grants on cancellation', async t => {
  const env = await runtime(t, { deferred: true });
  const page = await openPage(env);
  tap(env, 8);
  assert.equal(page.popupFlag, true);
  assert.equal(page.popup.mode, 0);
  let ops = bodyOps(env);
  const dim = ops.findIndex(op => op.op === 'fillA');
  assert.deepEqual([ops[dim].x, ops[dim].y, ops[dim].w, ops[dim].h, ops[dim].argb], [0, 0, 400, 240, 0x96000000]);
  assert.ok(dim > ops.findIndex(op => op.id === 0x53));
  assert.deepEqual(texts(ops).filter(op => [0xf1, 0x1f, 0x20].includes(op.id)).map(op => [op.id, op.x, op.y, op.w]),
    [[0xf1, 200, 90, 200], [0x1f, 173, 163, 48], [0x20, 236, 163, 48]]);
  env.fe.pointer('press', 173, 163); tick(env);
  assert.equal(page.popup.motion, 2);
  env.fe.pointer('drag', 0, 0); env.fe.pointer('drag', 0, 0); tick(env);
  assert.equal(page.popup.motion, 1);
  env.fe.pointer('release', 173, 163); tick(env);
  assert.equal(page.connectFlag, false, 'drag off cancels an armed yes');
  tapAt(env, 236, 163);
  assert.equal(page.popupFlag, false);
  assert.equal(page.popup.res, null);
  assert.equal(env.replies.length, 0);
  assert.deepEqual(env.offline.records.read('mini'), []);
  assert.equal(env.storage.getItem(ROP4_MINI_RECORD_KEY), null);
  const pending = confirmRanking(env, page);
  assert.ok(pending instanceof Promise);
  assert.equal(page.popup.mode, 2);
  assert.equal(page.popup.msg, null);
  assert.equal(page.UI_GetComponentSingle(10), 1);
  assert.equal(page.UI_GetComponentAction(10), 0);
  ops = bodyOps(env);
  assert.ok(ops.at(-1).rec === 'df1942_0' || ops.at(-1).rec === 'df1898_0', 'native loading is drawn after the connecting popup');
  env.replies.shift()(); await pending;
});

test('fresh ranking keeps empty local board and deferred native feed pushes Community23 then returns26', async t => {
  const env = await runtime(t, { deferred: true });
  const page = await openPage(env);
  const hostNetwork = env.fe.host.network;
  env.fe.takeRequests();
  const pending = confirmRanking(env, page);
  assert.equal(page.network, hostNetwork, 'all ranking consumers use the shared facade and native record normalization');
  assert.deepEqual(nativeRequests(env), [['Network_setMiniData', 1, NO_RECORD], ['Network_Connect', 1]]);
  assert.equal(env.fe.frame, page);
  assert.equal(env.fe.host.cVar.c8, 26);
  assert.deepEqual(env.offline.records.read('mini'), [], 'native defaults never become fabricated scores');
  await Promise.resolve();
  assert.equal(page.connectFlag, true, 'request does not answer synchronously or in a microtask');
  env.replies.shift()(); await pending;
  assert.equal(page.connectFlag, false);
  assert.equal(page.popupFlag, false);
  assert.deepEqual(env.fe.host.localRanks.mini, []);
  assert.deepEqual(nativeRequests(env), [['Network_MiniRank_onReceiveData', 0x53, []], ['ChangeFrame', 2, 23]]);
  settleFrame(env, FRAME.COMMUNITY);
  assert.equal(env.fe.frame.state, 2);
  assert.equal(env.fe.frame.prev, page);
  tap(env, 3);
  assert.deepEqual(nativeRequests(env).filter(r => r[0] === 'ChangeFrame'), [['ChangeFrame', 3, 26]]);
  settleFrame(env, FRAME.MINIGAME_PAGE);
  assert.equal(env.fe.frame, page);
  assert.equal(env.fe.host.cVar.c8, -1);
  assert.equal(page.prev.id, FRAME.GAME_START);
});

test('played loss upload logs native sentinel but local board retains only the actual round', async t => {
  const env = await runtime(t, { deferred: true });
  const page = await openPage(env);
  tap(env, 7); finishLoss(env, page, 8); acknowledgeEngine(env, page);
  env.fe.takeRequests();
  const pending = confirmRanking(env, page);
  assert.deepEqual(nativeRequests(env), [['Network_setMiniData', 9, NO_RECORD], ['Network_Connect', 1]]);
  assert.deepEqual(env.offline.records.read('mini'), [{ round: 9 }]);
  env.replies.shift()(); await pending;
  assert.deepEqual(env.fe.host.localRanks.mini, [{ round: 9 }]);
  assert.deepEqual(env.offline.records.read('mini'), [{ round: 9 }], 'submitting the same result invents no second competitor');
});

test('completed time upload retains native signed low32 setter and the actual64-bit local record', async t => {
  const env = await runtime(t, { deferred: true });
  const page = await openPage(env);
  tap(env, 7); finishLoss(env, page); acknowledgeEngine(env, page);
  tap(env, 7);
  const elapsed = 2147484658;
  const m = page.session.mg.m;
  m.w8(0x48, 3); m.w8(0x49, 15); m.w8(0x4b, 20); m.w64(0xd8, elapsed);
  tick(env); acknowledgeEngine(env, page);
  env.fe.takeRequests();
  const pending = confirmRanking(env, page);
  // Native @0xb32d0 loads LOW32, Network_setMiniData @0xb4ab4 stores that word.
  assert.deepEqual(nativeRequests(env), [['Network_setMiniData', 15, -2147482638], ['Network_Connect', 1]]);
  assert.deepEqual(env.offline.records.read('mini'), [{ round: 1 }, { round: 15, timeMs: elapsed }]);
  env.replies.shift()(); await pending;
  assert.deepEqual(env.fe.host.localRanks.mini, [{ round: 1 }, { round: 15, timeMs: elapsed }]);
});

test('deferred reply after destruction cannot resurrect Community or change the returned parent', async t => {
  const env = await runtime(t, { deferred: true });
  const page = await openPage(env);
  const pending = confirmRanking(env, page);
  env.fe.start(FRAME.MENU);
  env.fe.takeRequests();
  assert.equal(page.destroyed, true);
  env.replies.shift()(); await pending;
  assert.equal(env.fe.host.cVar.op, 0);
  assert.equal(env.fe.frame.id, FRAME.MENU);
  assert.equal(env.fe.host.localRanks, undefined);
  assert.deepEqual(nativeRequests(env), []);
});

test('timeout is strictly greater than30000ms; failure ack/retry and superseded reply stay on native paths', async t => {
  const env = await runtime(t, { deferred: true });
  const page = await openPage(env);
  const pending = confirmRanking(env, page);
  const started = page.network.pending.started;
  env.time.value = started + 30000; env.fe.tick();
  assert.equal(page.connectFlag, true);
  env.time.value = started + 30001; env.fe.tick();
  assert.equal(page.connectFlag, false);
  assert.equal(page.popupFlag, true);
  assert.equal(page.popupStateValue, 1);
  assert.equal(page.popup.msg.id, 0xf0);
  assert.equal(page.popup.mode, 1);
  assert.equal(page.network.pending, null);
  assert.ok(nativeRequests(env).some(r => r[0] === 'Network_Error' && r[1] === 1));
  // The real service resolves the old promise, but generation/pending guard suppresses its feed.
  env.replies.shift()(); await pending;
  assert.equal(env.fe.host.cVar.op, 0);
  assert.equal(env.fe.host.localRanks, undefined);
  tapAt(env, 206, 166);
  assert.equal(page.popupFlag, false);
  assert.equal(env.fe.host.cVar.c8, -1);
  const retry = confirmRanking(env, page);
  assert.equal(env.replies.length, 1);
  env.replies.shift()(); await retry;
  assert.equal(page.popupFlag, false);
  settleFrame(env, FRAME.COMMUNITY);
});

test('pause enters native rank failure; wrong feed header never enters Community', async t => {
  const env = await runtime(t, { deferred: true });
  const page = await openPage(env);
  const pending = confirmRanking(env, page);
  page.pause();
  assert.equal(page.connectFlag, false);
  assert.equal(page.popup.msg.id, 0xf0);
  env.replies.shift()(); await pending;
  assert.equal(env.fe.host.cVar.op, 0);
  tapAt(env, 206, 166);
  page.network.rankFeed('mini', [{ round: 3 }], page, 0x52);
  assert.equal(page.popupStateValue, 1);
  assert.equal(page.popupFlag, true);
  assert.equal(env.fe.host.cVar.op, 0);
  assert.equal(env.fe.host.localRanks, undefined);
});

for (const slide of [0, 1]) for (const [control, target, op] of [[3, FRAME.GAME_START, 3], [9, FRAME.MENU, 1]]) {
  test(`native ${slide ? 'animated' : 'direct'} ${control === 3 ? 'back3' : 'home9'} route and session destruction`, async t => {
    const env = await runtime(t);
    const page = await openPage(env, { slide });
    if (slide) tick(env, 80);
    const session = page.session;
    let frees = 0; let closes = 0;
    const free = session.free; const close = session.close;
    session.free = (...args) => { frees += 1; return free(...args); };
    session.close = (...args) => { closes += 1; return close(...args); };
    env.fe.takeRequests();
    tap(env, control);
    if (slide) {
      assert.equal(env.fe.frame, page);
      assert.equal(page.UI_GetComponentAction(1), 14);
      for (const i of [3, 4, 5, 7, 8, 9]) assert.equal(page.UI_GetComponentActivated(i), 0);
    }
    settleFrame(env, target);
    assert.ok(nativeRequests(env).some(r => r[0] === 'ChangeFrame' && r[1] === op && r[2] === target));
    assert.equal(env.fe.frame.prev, null);
    assert.equal(frees, 1);
    assert.equal(closes, 1);
    assert.equal(session.mg, null);
    assert.equal(page.destroyed, true);
    assert.equal(page.session, null);
    assert.equal(env.fe.host.cGVar.minigamePage, null);
    assert.equal(env.fe.host.cVar.c8, -1);
    assert.equal(env.storage.getItem(ROP4_MINI_RECORD_KEY), null);
  });
}

test('back remains immediate during pending shared loader and late real session frees without attachment', async t => {
  const env = await runtime(t);
  const pages = env.fe.host.pages;
  const launch = pages.launchMiniGame;
  let release;
  const held = new Promise(resolve => { release = resolve; });
  let frees = 0; let closes = 0; let attachments = 0;
  pages.launchMiniGame = async options => {
    await held;
    const session = await launch(options);
    const free = session.free; const close = session.close; const attach = session.attach;
    session.free = (...args) => { frees += 1; return free(...args); };
    session.close = (...args) => { closes += 1; return close(...args); };
    session.attach = (...args) => { attachments += 1; return attach(...args); };
    return session;
  };
  const page = await openPage(env, { waitSession: false });
  assert.equal(page.session, null);
  tap(env, 7);
  assert.equal(page.state, 2);
  assert.equal(page.startRequested, true);
  assert.equal(page.session, null, 'Start can be requested while the native game assets are pending');
  tap(env, 3); settleFrame(env, FRAME.GAME_START);
  assert.equal(page.destroyed, true);
  assert.equal(page.startRequested, false, 'closing cancels the pending Start');
  release();
  assert.equal(await page.sessionReady, null);
  assert.deepEqual([frees, closes, attachments], [1, 1, 0]);
  assert.equal(env.fe.frame.id, FRAME.GAME_START);
  assert.equal(env.fe.host.cGVar.minigamePage, null);
  assert.equal(env.storage.getItem(ROP4_MINI_RECORD_KEY), null);
});
});

// --- tests/rop4-page-redeem.test.js ---
await __suiteDescribe("rop4-page-redeem", async () => {
/** Redeem frame 29: expectations reread from the shipped ARM guest, not a page double.
 * Init 0xc7d74, PadKeyInputChar 0xc63f4, PadKeyProc 0xc67e4, DrawKeyMode
 * 0xc69d0, Touch_Proc 0xc7708, Process 0xc7c6c, SelectPop 0xc7654.
 * The real front end constructs the real frame host, network facade and local service.
 */


const content = JSON.parse(fs.readFileSync(new URL('../public/assets4/content.json', __TESTS_URL), 'utf8'));
const fetchJson = async path => JSON.parse(fs.readFileSync(new URL(`../public/${path}`, __TESTS_URL), 'utf8'));
const storageFixture = () => {
  const entries = new Map();
  return {
    entries,
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, String(value)),
    removeItem: key => entries.delete(key),
  };
};

async function runtime({ storage = storageFixture(), caller = FRAME.MENU, slide = 0, common = false } = {}) {
  if (common) assert.equal(saveRoP4Profile(storage, {
    options: [2, 1, 1, 1, 1, 1, 1, 0, 2, 1, 1],
    endings: new Array(11).fill(0),
    common: encodeCommon4(emptyCommonLanes4()),
  }), true);
  const device = createRoP4Device({ storage, content, encode: encodeCp949 });
  const services = createCollectServices({ device, content, storage: () => storage });
  services.storage = storage;
  const fe = await createFrontEnd({ fetchJson, services });
  fe.host.options[10] = slide;
  fe.start(caller);
  fe.host.cVar.c8 = caller;
  fe.host.changeFrame(2, FRAME.REDEEM);
  settle(fe, FRAME.REDEEM);
  fe.takeRequests();
  return { fe, page: fe.frame, storage, device, services };
}

function settle(fe, id, max = 160) {
  for (let i = 0; i < max && (fe.frame?.id !== id || fe.host.cVar.op !== 0); i += 1) fe.tick();
  assert.equal(fe.frame?.id, id);
  assert.equal(fe.host.cVar.op, 0);
}

function tap(fe, component) {
  const p = fe.rectCenter(component);
  fe.pointer('press', p.x, p.y);
  fe.tick();
  fe.pointer('release', p.x, p.y);
  fe.tick();
}

function dragOff(fe, component) {
  const p = fe.rectCenter(component);
  fe.pointer('press', p.x, p.y);
  fe.tick();
  // GameImpl::appPointerDragged ignores the first move, then UICore disarms it.
  for (let i = 0; i < 2; i += 1) {
    fe.pointer('drag', 0, 239);
    fe.tick();
  }
  fe.pointer('release', p.x, p.y);
  fe.tick();
}

function enterInput(fe) {
  tap(fe, 8);
  assert.equal(fe.frame.inputMode, 1);
}

const keyBit = key => key === 0 ? 0x80 : key === 11 ? 0x20000 : key === 12 ? 0x40000 : 1 << (key + 7);
function finishKeyDraws(fe) {
  for (let i = 0; i < 6 && fe.frame.keyFlash !== -1; i += 1) fe.tick();
  assert.equal(fe.frame.keyFlash, -1);
}
function inputKey(fe, key) {
  finishKeyDraws(fe);
  fe.frame.padKeyProc(keyBit(key));
  fe.tick();
  if (fe.frame.inputMode === 1) finishKeyDraws(fe);
}
function fillCode(fe, digit = 0) {
  for (let i = 0; i < 12; i += 1) {
    inputKey(fe, digit);
    if (i < 11) inputKey(fe, 12);
  }
  assert.equal(fe.frame.index, 11);
  inputKey(fe, 12);
  assert.equal(fe.frame.inputMode, 2);
  assert.equal(fe.frame.popupState, 0);
}

const keyboardDraws = ops => ops.filter(op => op.rec === 'df2167_0');
const networkRequests = requests => requests.filter(r => r[0].startsWith('Network_'));

test('Init uses scene26, native component ids/actions and single back/loading sprites', async () => {
  const { fe, page } = await runtime();
  assert.ok(page instanceof Redeem);
  assert.equal(fe.host.cGVar.redeem, page);
  assert.equal(page.UI_GetSceneIndex(), 26);
  assert.deepEqual(page.ui.comps.flatMap((c, i) => c.activated ? [i] : []), [1, 2, 4, 5, 6, 7, 8, 9, 10, 12]);
  assert.equal(page.UI_GetComponentAction(1), 16);
  assert.equal(page.UI_GetComponentAction(7), 6);
  assert.equal(page.UI_GetComponentAction(12), 1);
  assert.equal(page.UI_GetComponentSingle(3), 1);
  assert.equal(page.UI_GetComponentSingle(11), 1);
  assert.deepEqual([page.UI_GetComponentPositionX(11), page.UI_GetComponentPositionY(11)], [190, 106]);
  assert.equal(page.inputMode, 0);
  assert.equal(page.popupState, -1);
  assert.equal(page.code, '');
  assert.equal(page.connecting, false);
});

test('PostRender draws original instruction ids at the component-relative native positions', async () => {
  const { fe, page } = await runtime();
  const ops = fe.tick();
  const instructions = ops.filter(op => op.op === 'text' && [394, 395].includes(op.id));
  assert.deepEqual(instructions.map(op => [op.id, op.x, op.y, op.w, op.args[3], op.args[4], op.args[5]]), [
    [394, 200, page.UI_GetComponentPositionY(8) + 5, 225, 1, 0xcbc4ba, 0x222222],
    [395, page.UI_GetComponentPositionX(7) + 10, page.UI_GetComponentPositionY(7) + 16, 210, 0, 0xcbc4ba, 0x222222],
  ]);
  assert.equal(keyboardDraws(ops).length, 0);
});

test('input-slot press and actual drag cancellation retain mode0; matching release enters a fresh keypad', async () => {
  const { fe, page } = await runtime();
  const p = fe.rectCenter(8);
  fe.pointer('press', p.x, p.y);
  assert.equal(page.UI_GetComponentAction(8), 2);
  assert.equal(page.inputMode, 0);
  fe.tick();
  for (let i = 0; i < 2; i += 1) {
    fe.pointer('drag', 0, 239);
    fe.tick();
  }
  assert.equal(page.UI_GetComponentAction(8), 0);
  fe.pointer('release', p.x, p.y);
  fe.tick();
  assert.equal(page.inputMode, 0);
  enterInput(fe);
  assert.deepEqual([page.index, page.lastKey, page.tapCount, page.cursorOffset], [0, -1, 0, 0]);
  assert.deepEqual(Array.from(page.chars), new Array(12).fill(0));
  assert.deepEqual(Array.from(page.widths), new Array(12).fill(0));
});

test('DrawKeyMode preserves keyboard, delete, confirm, field and cursor draw order/coordinates', async () => {
  const { fe, page } = await runtime();
  enterInput(fe);
  const ops = keyboardDraws(fe.tick());
  assert.deepEqual(ops.map(op => [op.child, op.x, op.y, op.anchor]), [
    [0, 200, 120, 18], [14, 152, 199, 18], [16, 249, 199, 18],
    // DrawEffectClip/CalcAnchorR turn native anchor9 into centre-anchor18 leaves.
    [13, 203, 43, 18], [18, 125, 43, 18],
  ]);
  page.padKeyInputChar(1);
  page.padKeyInputChar(12);
  assert.equal(page.index, 1);
  const shifted = keyboardDraws(fe.tick());
  assert.ok(shifted.some(op => op.child === 18 && op.x === 133 && op.y === 43));
});

test('PadKeyInputChar follows every native character group and does not advance on a different key', async () => {
  const { fe, page } = await runtime();
  const groups = ['0', '1', 'ABC2', 'DEF3', 'GHI4', 'JKL5', 'MNO6', 'PQRS7', 'TUV8', 'WXYZ9'];
  for (let key = 0; key <= 9; key += 1) {
    enterInput(fe);
    for (const char of groups[key] + groups[key][0]) {
      page.padKeyInputChar(key);
      assert.equal(page.code, char, `native group ${key}`);
      assert.equal(page.index, 0);
    }
    tap(fe, 3);
    assert.equal(page.inputMode, 0);
  }
  enterInput(fe);
  page.padKeyInputChar(2);
  page.padKeyInputChar(3);
  assert.equal(page.code, 'D');
  assert.equal(page.index, 0, 'changing keypad group replaces the current cell');
});

test('native numeric widths survive alphabet replacement; the code draws at eight-pixel cell spacing', async () => {
  const { fe, page } = await runtime();
  enterInput(fe);
  page.padKeyInputChar(1);
  assert.equal(page.widths[0], 3);
  page.padKeyInputChar(2);
  assert.equal(page.code, 'A');
  assert.equal(page.widths[0], 3, 'alphabet arms leave the old width byte untouched');
  assert.equal(page.tapCount, 2, 'first alphabet input preserves the preceding digit tap count when lastKey is -1');
  page.padKeyInputChar(2);
  assert.equal(page.code, 'C');
  page.padKeyInputChar(2);
  assert.equal(page.code, '2');
  assert.equal(page.widths[0], 4);
  page.padKeyInputChar(2);
  assert.equal(page.code, 'A');
  assert.equal(page.widths[0], 4);
  page.padKeyInputChar(12);
  assert.equal(page.cursorOffset, 4);
  page.padKeyInputChar(0);
  const ops = fe.tick().filter(op => op.op === 'text' && op.id === null);
  assert.deepEqual(ops.map(op => [op.x, op.y, op.w, op.enc, op.hex, op.args[2], op.args[3]]), [
    [121, 30, 100, 0x41, '4130', 1, 0], [129, 30, 100, 0x41, '30', 1, 0],
  ]);
  page.padKeyInputChar(12);
  assert.equal(page.cursorOffset, 8);
  page.padKeyInputChar(11);
  assert.equal(page.cursorOffset, 4);
  assert.equal(page.widths[1], 4, 'delete clears the old cell2, retaining the prior cell1');
});

test('multi-tap comparison sign-extends the native byte after repeated zero input', async () => {
  // Native @0xc65e8/0xc6664 compare a signed byte; fresh ARM execution gave C1/129.
  const { fe, page } = await runtime();
  enterInput(fe);
  page.padKeyInputChar(2);
  for (let i = 0; i < 127; i += 1) page.padKeyInputChar(0);
  assert.deepEqual([page.chars[0], page.tapCount, page.lastKey], [0x30, 128, 2]);
  page.padKeyInputChar(2);
  assert.deepEqual([page.chars[0], page.tapCount, page.lastKey], [0xc1, 129, 2]);
  assert.equal(page.widths[0], 4);
});

test('PadKeyProc accepts exact native bits, queues one character and locks for five highlighted draws', async () => {
  const { fe, page } = await runtime();
  enterInput(fe);
  page.padKeyProc(0x200);
  assert.deepEqual([page.keyArt, page.pendingKey, page.keyFlash, page.code], [1, 2, 0, '']);
  let ops = fe.tick();
  assert.equal(page.code, 'A');
  assert.equal(page.pendingKey, -1);
  assert.equal(page.keyFlash, 1);
  assert.ok(keyboardDraws(ops).some(op => op.child === 2));
  page.padKeyProc(0x400);
  assert.equal(page.pendingKey, -1, 'another key is ignored during the render lock');
  for (let draw = 2; draw <= 5; draw += 1) {
    ops = fe.tick();
    assert.equal(page.keyFlash, draw);
    assert.ok(keyboardDraws(ops).some(op => op.child === 2));
    assert.equal(page.code, 'A', 'the queued key is processed only once');
  }
  ops = fe.tick();
  assert.equal(page.keyFlash, -1);
  assert.equal(keyboardDraws(ops).some(op => op.child === 2), false);
  inputKey(fe, 3);
  assert.equal(page.code, 'D');
});

test('keypad press does not type or repeat; release uses original press coordinates even after drag', async () => {
  const { fe, page } = await runtime();
  enterInput(fe);
  fe.pointer('press', 200, 114); // native row0/col1 -> key2
  for (let i = 0; i < 80; i += 1) fe.tick();
  assert.equal(page.code, '');
  for (let i = 0; i < 2; i += 1) {
    fe.pointer('drag', 300, 190);
    fe.tick();
  }
  fe.pointer('release', 300, 190);
  fe.tick();
  assert.equal(page.code, 'A', 'Touch_Proc checks release but reads cVar press.x/press.y');
  finishKeyDraws(fe);
  for (let i = 0; i < 80; i += 1) fe.tick();
  assert.equal(page.code, 'A', 'native has no timeout or held-key auto-repeat');
});

test('keypad strict outer boundaries and asymmetric row/column splits match Touch_Proc', async () => {
  const { fe, page } = await runtime();
  const cases = [
    [131, 114, ''], [271, 114, ''], [200, 99, ''], [200, 213, ''],
    [132, 100, '1'], [181, 114, '1'], [182, 114, 'A'], [230, 114, 'A'], [231, 114, 'D'],
    [200, 128, 'A'], [200, 129, 'J'], [200, 158, 'J'], [200, 159, 'T'],
    [200, 187, 'T'], [200, 188, '0'],
  ];
  for (const [x, y, code] of cases) {
    enterInput(fe);
    fe.pointer('press', x, y);
    fe.tick();
    fe.pointer('release', x, y);
    fe.tick();
    assert.equal(page.code, code, `native keypad (${x},${y})`);
    finishKeyDraws(fe);
    tap(fe, 3);
  }
});

test('delete at index0 is a native no-op; later delete clears the old cell and leaves previous character', async () => {
  const { fe, page } = await runtime();
  enterInput(fe);
  page.padKeyInputChar(2);
  page.padKeyInputChar(11);
  assert.deepEqual([page.index, page.code], [0, 'A']);
  page.padKeyInputChar(12);
  page.padKeyInputChar(3);
  assert.deepEqual([page.index, page.code], [1, 'AD']);
  page.padKeyInputChar(11);
  assert.deepEqual([page.index, page.code], [0, 'A']);
  assert.equal(page.chars[1], 0);
  assert.equal(page.widths[1], 0);
});

test('empty confirm is a no-op; only the populated twelfth cell opens confirmation with full-key art', async () => {
  const { fe, page } = await runtime();
  enterInput(fe);
  inputKey(fe, 12);
  assert.deepEqual([page.index, page.inputMode, page.popupState], [0, 1, -1]);
  for (let i = 0; i < 11; i += 1) {
    inputKey(fe, 0);
    inputKey(fe, 12);
  }
  assert.deepEqual([page.index, page.inputMode], [11, 1]);
  assert.ok(keyboardDraws(fe.tick()).some(op => op.child === 16 && op.x === 249 && op.y === 199));
  inputKey(fe, 12);
  assert.equal(page.inputMode, 1, 'the twelfth cell still must contain a character');
  inputKey(fe, 1);
  assert.equal(page.code, '000000000001');
  assert.ok(keyboardDraws(fe.tick()).some(op => op.child === 19 && op.x === 249 && op.y === 199));
  inputKey(fe, 12);
  assert.deepEqual([page.inputMode, page.popupState, page.pop.mode, page.pop.msg.id, page.pop.d], [2, 0, 0, 385, -50]);
  assert.deepEqual(mirrorEntries(page).map(e => [e.label, e.rect]), [
    ['예', { x: 149, y: 153, w: 48, h: 32 }],
    ['아니오', { x: 212, y: 153, w: 48, h: 32 }],
  ]);
  assert.equal(page.keyFlash, 0, 'the submit draw lock stays0 while mode2 omits DrawKeyMode');
  assert.deepEqual(networkRequests(fe.takeRequests()), []);
});

test('confirmation no returns to normal mode with native popup0 retained and issues no request/grant', async () => {
  const { fe, page, storage } = await runtime();
  enterInput(fe);
  fillCode(fe);
  const before = [...storage.entries];
  page.selectPop(1);
  assert.equal(page.inputMode, 0);
  assert.equal(page.popupState, 0);
  assert.deepEqual(networkRequests(fe.takeRequests()), []);
  assert.deepEqual([...storage.entries], before);
  assert.equal(fe.frame, page);
  enterInput(fe);
  assert.equal(page.code, '', 'starting the next attempt resets the native input cells');
});

test('confirmation buttons cancel after drag off, through the actual BigPopup touch path', async () => {
  const { fe, page } = await runtime();
  enterInput(fe);
  fillCode(fe);
  const x = page.pop.x - 27;
  const y = page.pop.y + 43;
  fe.pointer('press', x, y);
  fe.tick();
  assert.equal(page.pop.motion, 2);
  for (let i = 0; i < 2; i += 1) {
    fe.pointer('drag', 0, 239);
    fe.tick();
  }
  assert.equal(page.pop.motion, 1);
  fe.pointer('release', x, y);
  fe.tick();
  assert.deepEqual([page.inputMode, page.popupState], [2, 0]);
  assert.deepEqual(networkRequests(fe.takeRequests()), []);
});

test('real async coupon reply follows setRedeemCode -> connect6 -> commonReceive(-37) -> popup3; never persists rewards', async () => {
  const storage = storageFixture();
  const have = Array.from({ length: 35 }, (_, i) => i === 9 ? 4 : 0);
  saveRoP4Cash(storage, [2, 1, 1], { have });
  const { fe, page } = await runtime({ storage });
  const before = [...storage.entries];
  for (const digit of [0, 1]) {
    enterInput(fe);
    fillCode(fe, digit);
    fe.takeRequests();
    page.selectPop(0);
    const pending = fe.host.network.pending;
    assert.equal(pending.kind, 6);
    assert.equal(pending.target, page);
    assert.equal(pending.payload.redeemCode, String(digit).repeat(12));
    assert.deepEqual(networkRequests(fe.host.takeRequests()), [
      ['Network_setRedeemCode', String(digit).repeat(12)], ['Network_Connect', 6],
    ]);
    assert.deepEqual([page.inputMode, page.popupState, page.pop.mode, page.connecting], [2, 1, 2, true]);
    assert.equal(page.pop.msg, null);
    assert.deepEqual(mirrorEntries(page), [], 'the waiting modal has no native buttons');
    await Promise.resolve();
    assert.equal(page.popupState, 1, 'the service reply is deferred past microtasks');
    await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal(fe.host.network.pending, null);
    assert.deepEqual([page.inputMode, page.popupState, page.popupItem, page.pop.mode], [2, 3, -1, 1]);
    assert.equal(page.connectAt, null);
    assert.equal(page.pop.msg.id, 386);
    assert.deepEqual(mirrorEntries(page).map(e => [e.label, e.rect]), [
      ['확인', { x: 182, y: 150, w: 48, h: 32 }],
    ]);
    const ops = fe.tick();
    const message = ops.find(op => op.op === 'text' && op.id === 386);
    assert.deepEqual([message.x, message.y, message.w, message.args[3]], [200, 95, 200, 1]);
    assert.equal(message.enc, 0, 'native SDKString386 carries UTF-16LE, not a truncated C string');
    assert.equal(message.hex, 'f1b45db818b4c0c920004ac540c7200020c13cbb200054cfdcb485c7c8b2e4b22e002000');
    assert.equal(message.args[2], 18);
    assert.equal(new TextDecoder('utf-16le').decode(Buffer.from(message.hex, 'hex')), '등록되지 않은 선물 코드입니다. ');
    assert.deepEqual(networkRequests(fe.takeRequests()), [['Network_Common_onReceiveData', 6, -37]]);
    assert.deepEqual([...storage.entries], before);
    assert.deepEqual(loadRoP4Cash(storage), [2, 1, 1]);
    assert.deepEqual(loadRoP4CashHave(storage), have);
    const ok = { x: page.pop.x + 6, y: page.pop.y + 40 };
    fe.pointer('press', ok.x, ok.y);
    fe.tick();
    fe.pointer('release', ok.x, ok.y);
    fe.tick();
    assert.deepEqual([page.inputMode, page.popupState], [0, -1]);
  }
  const reloaded = await runtime({ storage });
  assert.deepEqual([...reloaded.storage.entries], before);
  assert.deepEqual(loadRoP4CashHave(reloaded.storage), have);
  assert.equal(fe.takeRequests().some(r => r[0] === 'Network_SuccessRedeem'), false);
});

test('input-mode back cancels after drag, then exits to the same page and preserves the parent', async () => {
  const { fe, page } = await runtime({ caller: FRAME.NEW_LOAD });
  const parent = page.prev;
  enterInput(fe);
  inputKey(fe, 2);
  dragOff(fe, 3);
  assert.equal(page.inputMode, 1);
  assert.equal(fe.frame, page);
  tap(fe, 3);
  assert.equal(page.inputMode, 0);
  assert.equal(fe.frame, page);
  assert.equal(page.prev, parent);
  assert.equal(fe.takeRequests().some(r => r[0] === 'ChangeFrame'), false);
});

for (const slide of [0, 1]) {
  test(`normal close slide=${slide} returns to callers0/11/12 through the native frame stack`, async () => {
    for (const caller of [FRAME.MENU, FRAME.NEW_LOAD, FRAME.NEW_LOAD2]) {
      const { fe, page } = await runtime({ caller, slide });
      const parent = page.prev;
      dragOff(fe, 9);
      assert.equal(fe.frame, page);
      tap(fe, 9);
      if (slide) {
        assert.equal(page.UI_GetComponentAction(1), 14);
        assert.equal(page.UI_GetComponentActivated(9), 0);
      }
      settle(fe, caller);
      assert.equal(fe.frame, parent);
      assert.equal(fe.host.cGVar.redeem, null);
      const requests = fe.takeRequests();
      assert.ok(requests.some(r => r[0] === 'ChangeFrame' && r[1] === 3 && r[2] === caller));
      assert.equal(requests.some(r => r[0] === 'ExternalFrame'), false);
    }
  });
}

test('slot/bonus/episode tabs replace only the second state with native operation5', async () => {
  for (const [component, id] of [[4, 20], [5, 21], [10, 22]]) {
    const { fe, page } = await runtime({ caller: FRAME.NEW_LOAD });
    const parent = page.prev;
    tap(fe, component);
    settle(fe, id);
    assert.equal(fe.frame.prev, parent);
    const requests = fe.takeRequests();
    assert.ok(requests.some(r => r[0] === 'ChangeFrame' && r[1] === 5 && r[2] === id));
    assert.equal(requests.some(r => r[0] === 'ExternalFrame'), false);
  }
});

test('costume tab requires an actual common save; popup11 acknowledges without a frame or grant', async () => {
  const { fe, page, storage } = await runtime();
  const before = [...storage.entries];
  tap(fe, 6);
  assert.equal(fe.frame, page);
  assert.deepEqual([page.inputMode, page.popupState, page.pop.msg.id, page.pop.mode], [0, 11, 396, 1]);
  tap(fe, 9);
  assert.equal(fe.frame, page, 'normal close is gated while native popup11 is shown');
  page.selectPop(0);
  assert.deepEqual([page.inputMode, page.popupState], [0, -1]);
  assert.deepEqual([...storage.entries], before);
  const ready = await runtime({ common: true, caller: FRAME.NEW_LOAD });
  const parent = ready.page.prev;
  tap(ready.fe, 6);
  settle(ready.fe, FRAME.COSTUME_BASE);
  assert.equal(ready.fe.frame.prev, parent);
  assert.ok(ready.fe.takeRequests().some(r => r[0] === 'ChangeFrame' && r[1] === 5 && r[2] === FRAME.COSTUME_BASE));
});
});
