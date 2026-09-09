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
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  buildRoP4MinimapPage,
  paintRoP4MinimapPage,
  hitRoP4Minimap,
  MINIMAP_SCENE11_BLOBS,
  ROP4_MINIMAP_FRAME,
  ROP4_MINIMAP_LAYOUT,
} from '../src/render/rop4/minimap.js';
import {
  createRoP4MinimapController,
  ROP4_MINIMAP_SFX,
  ROP4_MINIMAP_MOTIONS,
  ROP4_MINIMAP_POP,
} from '../src/ui/rop4/minimap.js';
import {
  parseRoP4MapTable9,
  parseRoP4MapTable10,
  mapOfRoom,
  mapImageRecord,
  mapImageForRoom,
  roomMarker,
  goalTextFor,
  getMiniMapSwitch,
  stampVisited,
  allVisitedForMission19,
  ROP4_MINIMAP_MISSION19_IDS,
  ROP4_MINIMAP_MISSION19_LOOPS,
} from '../src/game/rop4/minimap4.js';
import { expandStagedChild } from '../src/render/rop4/images.js';
import { countRop4PaintedPixels } from '../src/render/rop4/itempopup.js';
import { UISCENE_BLOB_ROP4 } from '../src/render/rop4/controls.js';
import { ROP4_VERBS } from '../src/game/rop4/titleflow.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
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
