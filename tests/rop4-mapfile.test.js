/** GAME-PACK 4 (RoP4) map-file semantics: tables identified, hit test, one door->op80 link.
 *
 * Native oracle: `Objects::LoadObject @0xbcf78` (wire + stores),
 * `Objects::GetEvtObjectCol @0xbc164` (kind dispatch), `Cursor::CheckObject
 * @0x5ea0c` (hit test), `Cursor::CheckCollision @0x5e468` + cursor getters
 * `@0x5e648/5e65c/5e670/5e678`, `DoingOkKey @0x5f38c` -> `OnEventMsgOkKey
 * @0x8a428` (trigger 2) -> `CheckAndDoEvent @0x88eb8` -> `DoEvent @0xa0010`.
 * Decoder under test: `src/game/rop4/mapfile4.js` over `scene4.js` output.
 *
 * Proves (no skips; a missing record is a FAILURE):
 * - 172/172 A-band files close exact-EOF, naming every failure;
 * - corpus census: 494 doors / 1092 zones / 1032 colAni / 434 ncolAni /
 *   28 par placements, sections X in {0:142, 1:154};
 * - per-table wire domains (door X 0..357/Y 8..217, zone X 0..401, ani X
 *   10..368, extras never in 0..5);
 * - the scene-51 link fixture reproduces byte-exact from the decoder, and
 *   its op80 (offset 268 -> scene 41) scans out of func#7;
 * - cursor rect constants + inclusive-AABB overlap units (incl. zero-size
 *   miss and edge-inclusive hits);
 * - fail-closed op80 scanner;
 * - the UNKNOWN fence: scene-51's own door (evtIdx 10 >= 8 banks) does not
 *   resolve in-scene, so no test claims universal resolvability.
 *
 * Reads only: RAW dumps under `.analysis/rop4/analysis/records/` + the owned
 * fixture `tests/fixtures/rop4-mapfile/map51-link.json` + the committed
 * scenario fixture (bank sizes / chunk hex).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { decodeRoP4MapFile } from '../src/game/rop4/scene4.js';
import {
  doorsOf,
  zonesOf,
  colAniOf,
  ncolAniOf,
  parOf,
  cursorRect4,
  rectsOverlap4,
  findOp80Targets,
  CURSOR_COL_ROP4,
  CHECK_PHASES_ROP4,
  TRIGGER_OK_ROP4,
  COL_ANI_DEF_BASE_ROP4,
  COL_ANI_IMG_BASE_ROP4,
  NCOL_ANI_DEF_BASE_ROP4,
  NCOL_ANI_IMG_BASE_ROP4,
  IMG_TABLE_RAW_BASE_ROP4,
  colAniAssets,
} from '../src/game/rop4/mapfile4.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const SCENARIO = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const LINK = path.join(ROOT, 'tests', 'fixtures', 'rop4-mapfile', 'map51-link.json');

const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(manifest.records.map((r) => [r.name, r]));

function readRecord(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} is not in the RoP4 manifest although the corpus declares it`);
  const p = path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  assert.ok(fs.existsSync(p), `${name} has no dump although the corpus declares it`);
  return new Uint8Array(fs.readFileSync(p));
}

function decodeAll() {
  const out = new Map();
  const failures = [];
  for (let aid = 0; aid <= 171; aid += 1) {
    const name = `df${aid}_0`;
    try {
      out.set(aid, decodeRoP4MapFile(readRecord(name), { name }));
    } catch (error) {
      failures.push(`${name}: ${error.message}`);
    }
  }
  return { out, failures };
}

/* ------------------------- exact-EOF tally ------------------------- */

test('rop4 mapfile: 172/172 A-band files close exact-EOF', () => {
  const { out, failures } = decodeAll();
  assert.equal(failures.length, 0, `non-closing files: ${failures.join('; ')}`);
  assert.equal(out.size, 172);
  for (const [, d] of out) assert.equal(d.exactEof, true);
});

/* ------------------------- census ------------------------- */

test('rop4 mapfile: placement census (doors/zones/ani/par)', () => {
  const { out, failures } = decodeAll();
  assert.equal(failures.length, 0);
  let doors = 0; let zones = 0; let colAni = 0; let ncolAni = 0; let par = 0;
  const xHist = new Map();
  for (const [, d] of out) {
    doors += doorsOf(d).length;
    zones += zonesOf(d).length;
    colAni += colAniOf(d).length;
    ncolAni += ncolAniOf(d).length;
    par += parOf(d).length;
    for (const s of d.sections) xHist.set(s.x, (xHist.get(s.x) ?? 0) + 1);
  }
  assert.equal(doors, 494);
  assert.equal(zones, 1092);
  assert.equal(colAni, 1032);
  assert.equal(ncolAni, 434);
  assert.equal(par, 28);
  assert.deepEqual(Object.fromEntries(xHist), { 0: 142, 1: 154 });
});

/* ------------------------- wire domains ------------------------- */

test('rop4 mapfile: per-table domains (landscape, flag-bit X, evt floor)', () => {
  const { out } = decodeAll();
  const doorX = []; const doorY = []; const doorW = []; const doorH = []; const doorE = [];
  const zoneX = []; const zoneY = []; const zoneE = [];
  const aniX = []; const aniY = []; const ncolX = []; const ncolY = [];
  const parX = []; const parY = [];
  for (const [, d] of out) {
    for (const o of doorsOf(d)) {
      doorX.push(o.x); doorY.push(o.y); doorW.push(o.w); doorH.push(o.h);
      assert.ok(o.evtIdx !== null, 'door v0 is always flag-set in the corpus');
      doorE.push(o.evtIdx);
    }
    for (const o of zonesOf(d)) {
      zoneX.push(o.x); zoneY.push(o.y); zoneE.push(o.evtIdx ?? -1);
    }
    for (const o of colAniOf(d)) {
      aniX.push(o.x); aniY.push(o.y);
    }
    for (const o of ncolAniOf(d)) { ncolX.push(o.x); ncolY.push(o.y); }
    for (const o of parOf(d)) { parX.push(o.x); parY.push(o.y); }
  }
  const mm = (v) => [Math.min(...v), Math.max(...v)];
  // Doors: static rects inside the 400x240 landscape (NOT portrait 240x400).
  assert.deepEqual(mm(doorX), [0, 357]);
  assert.deepEqual(mm(doorY), [8, 217]);
  assert.deepEqual(mm(doorW), [7, 57]);
  assert.deepEqual(mm(doorH), [7, 134]);
  assert.deepEqual(mm(doorE), [6, 23]);
  // Zones: same shape, wider Weis (W to 278).
  assert.deepEqual(mm(zoneX), [0, 401]);
  assert.deepEqual(mm(zoneY), [0, 223]);
  assert.deepEqual(mm(zoneE.filter((v) => v >= 0)), [6, 33]);
  // Col-Ani placement terms (hit rect adds the live sprite cell box).
  assert.deepEqual(mm(aniX), [10, 368]);
  assert.deepEqual(mm(aniY), [27, 431]);
  assert.deepEqual(mm(ncolX), [23, 302]);
  assert.deepEqual(mm(ncolY), [18, 224]);
  assert.deepEqual(mm(parX), [89, 185]);
  assert.deepEqual(mm(parY), [0, 207]);
  // Event-id floor over REFERENCED maps: no live room object uses 0..5
  // (reserved for system/auto events); the ceiling is 33.
  const scenario = JSON.parse(fs.readFileSync(SCENARIO, 'utf8'));
  const liveMaps = new Set(scenario.scenes.map((s) => s.header.mapFile));
  const { out: out2 } = decodeAll();
  const liveE = [];
  for (const [aid, d] of out2) {
    if (!liveMaps.has(aid)) continue;
    for (const o of doorsOf(d)) liveE.push(o.evtIdx);
    for (const o of zonesOf(d)) if (o.evtIdx !== null) liveE.push(o.evtIdx);
    for (const o of colAniOf(d)) if (o.evtIdx !== null) liveE.push(o.evtIdx);
  }
  assert.equal(Math.min(...liveE), 6);
  assert.equal(Math.max(...liveE), 33);
});

test('rop4 mapfile: df164 (unreferenced) holds the corpus E0 anomaly', () => {
  // The single extra==0 in all 172 files sits in unreferenced df164
  // (image-heavy system room, n2=9) -- never loaded by any scene, so the
  // live-game floor above is unaffected. Pinned so a future content change
  // that moves E0 into a live map fails loudly.
  const d = decodeRoP4MapFile(readRecord('df164_0'), { name: 'df164_0' });
  const anis = colAniOf(d);
  const zeros = anis.filter((o) => o.evtIdx === 0);
  assert.equal(zeros.length, 1);
  assert.deepEqual({ ...zeros[0] }, { imgIdx: 0, x: 262, y: 431, evtIdx: 0, hasEvent: true });
});

/* ------------------------- constants ------------------------- */

test('rop4 mapfile: hit-test constants (code-pinned)', () => {
  // Cursor rect @0x5e648/5e65c/5e670/5e678.
  assert.deepEqual({ ...CURSOR_COL_ROP4 }, { dx: -8, dy: -12, w: 18, h: 22 });
  assert.deepEqual({ ...cursorRect4(100, 50) }, { x: 92, y: 38, w: 18, h: 22 });
  // Scan priority doors -> colAni -> zones (@0x5ea0c phases).
  assert.deepEqual(CHECK_PHASES_ROP4.map((p) => [p.name, p.kind, p.countByte]),
    [['doors', 4, 3], ['colAni', 1, 0], ['zones', 3, 2]]);
  // Hotspot trigger (`mov r1,#2` @0x8a42c).
  assert.equal(TRIGGER_OK_ROP4, 2);
  // Sprite family bases (@0xbd038-06c / @0xbd130-164 / @0xbd260-2bc).
  assert.equal(COL_ANI_DEF_BASE_ROP4, 938);
  assert.equal(COL_ANI_IMG_BASE_ROP4, 614);
  assert.equal(NCOL_ANI_DEF_BASE_ROP4, 1361);
  assert.equal(NCOL_ANI_IMG_BASE_ROP4, 1262);
  assert.equal(IMG_TABLE_RAW_BASE_ROP4, 1481);
  assert.deepEqual({ ...colAniAssets(22) }, { def: 'df960_0', img: 'df636_0' });
});

/* ------------------------- overlap units ------------------------- */

test('rop4 mapfile: CheckCollision units (inclusive, zero-size miss)', () => {
  const cur = cursorRect4(100, 50); // {92,38,18,22} -> spans 92..110 x 38..60
  assert.equal(rectsOverlap4({ x: 95, y: 40, w: 4, h: 4 }, cur), true);
  // Edge-inclusive on all four sides (@0x5e468 bge/ble arms).
  assert.equal(rectsOverlap4({ x: 110, y: 60, w: 5, h: 5 }, cur), true);
  assert.equal(rectsOverlap4({ x: 70, y: 20, w: 22, h: 18 }, cur), true); // touches x=92 edge
  assert.equal(rectsOverlap4({ x: 111, y: 40, w: 4, h: 4 }, cur), false);
  assert.equal(rectsOverlap4({ x: 95, y: 61, w: 4, h: 4 }, cur), false);
  // Zero-size object rects miss (the @0x5e47c-494 guard).
  assert.equal(rectsOverlap4({ x: 95, y: 40, w: 0, h: 4 }, cur), false);
  assert.equal(rectsOverlap4({ x: 95, y: 40, w: 4, h: 0 }, cur), false);
  // Scene-51 door#0 (14,103,24,37): a tap at cursor (30,120) hits...
  const doorTap = cursorRect4(30, 120); // {22,108,18,22}
  assert.equal(rectsOverlap4({ x: 14, y: 103, w: 24, h: 37 }, doorTap), true);
  // ...and a tap far away misses.
  assert.equal(rectsOverlap4({ x: 14, y: 103, w: 24, h: 37 }, cursorRect4(300, 200)), false);
});

/* ------------------------- the scene-51 link ------------------------- */

test('rop4 mapfile: scene-51 link fixture reproduces from the decoder', () => {
  const fx = JSON.parse(fs.readFileSync(LINK, 'utf8'));
  assert.equal(fx.format, 'roomofprey4-mapfile-link-v1');
  assert.equal(fx.scene, 51);
  assert.equal(fx.mapFile, 38);
  assert.deepEqual(fx.header, { widths: [1, 2, 1], mapFile: 38, bgm: 255, entry: 3, bg: 3 });
  const d = decodeRoP4MapFile(readRecord('df38_0'), { name: 'df38_0' });
  assert.deepEqual(fx.doors, doorsOf(d).map((o) => ({ ...o })));
  assert.deepEqual(fx.zones, zonesOf(d).map((o) => ({ ...o })));
  assert.deepEqual(fx.colAni, colAniOf(d).map((o) => ({ ...o })));
  assert.deepEqual(fx.ncolAni, []);
  assert.deepEqual(fx.par, []);
  // The link object: ani #1, imgIdx 22 -> sprite df960_0, placement
  // X=208 (-32560 & 0x7FFF), Y=187, evtIdx 7.
  assert.deepEqual(fx.link.placement, { imgIdx: 22, x: 208, y: 187, evtIdx: 7, hasEvent: true });
  assert.equal(fx.link.spriteDef, 'df960_0');
  // Armed rect given action 1 (cell box -2,-2,6,3 from the committed sprite
  // grammar's integer-ID family; action selection itself is switch-driven
  // via ObjectAutoSet @0xa7ba0 and is NOT asserted here).
  assert.deepEqual(fx.link.spriteAction1Dir0Cell0Box, { x: -2, y: -2, w: 6, h: 3 });
  assert.deepEqual(fx.link.armedRectGivenAction1, { x: 206, y: 185, w: 6, h: 3 });
  assert.equal(fx.link.armedRectGivenAction1.x, fx.link.placement.x + fx.link.spriteAction1Dir0Cell0Box.x);
  assert.equal(fx.link.armedRectGivenAction1.y, fx.link.placement.y + fx.link.spriteAction1Dir0Cell0Box.y);
  // cond#7 is the single byte `07`: under BOTH the cond-index and func-index
  // readings of EvtIdx, event 7 reaches func#7 (identity bank: 8/8).
  const scenario = JSON.parse(fs.readFileSync(SCENARIO, 'utf8'));
  const s51 = scenario.scenes.find((s) => s.id === 51);
  assert.equal(s51.functions.chunks.length, 8);
  assert.equal(s51.conditions.chunks.length, 8);
  assert.equal(s51.conditions.chunks[7].hex, fx.link.condHex);
  assert.equal(fx.link.condHex, '07');
  // func#7 ends `...50 29 00`: op80 @ offset 268 -> scene 41.
  const func7 = s51.functions.chunks.find((c) => c.id === 7);
  assert.equal(func7.hex.slice(-6), '502900');
  assert.deepEqual(fx.link.op80, [{ offset: 268, target: 41 }]);
  assert.deepEqual(findOp80Targets(func7.hex).map((o) => ({ ...o })), fx.link.op80);
  assert.ok(fx.link.op80[0].target >= 0 && fx.link.op80[0].target <= 310, 'op80 operand in the VM-checked 0..310 space');
});

test('rop4 mapfile: UNKNOWN fence -- in-scene dangling objects exist', () => {
  // Scene 51's own door carries evtIdx 10 with only 8 cond/func banks: the
  // EvtIdx->chunk resolution (doEvent @0x9fc94 token walk) is NOT a plain
  // bank index, so resolvability is per-object, never assumed.
  const fx = JSON.parse(fs.readFileSync(LINK, 'utf8'));
  assert.equal(fx.doors.length, 1);
  assert.equal(fx.doors[0].evtIdx, 10);
  assert.ok(fx.doors[0].evtIdx >= fx.bankSizes.conds);
  assert.ok(fx.doors[0].evtIdx >= fx.bankSizes.funcs);
});

/* ------------------------- fail-closed ------------------------- */

test('rop4 mapfile: op80 scanner fails closed', () => {
  assert.deepEqual(findOp80Targets(''), []);
  assert.throws(() => findOp80Targets('0'), /even-length/);
  assert.throws(() => findOp80Targets('zz'), /non-hex/);
  assert.throws(() => findOp80Targets('79ff'), /outside 0..120/); // op 121
  assert.throws(() => findOp80Targets('50'), /truncates/); // bare op80, no operands
  assert.throws(() => findOp80Targets('5029'), /truncates/); // half operand
});
