/** GAME-PACK 4 (RoP4) input layer: pointer/key -> resolved action.
 *
 * Native oracle: `Cursor::MoveAndCheck @0x5feac` (stepped mover),
 * `MoveTouchXY @0x6030c` / `MoveTouchX @0x6040c` / `MoveTouchY @0x5f7dc`
 * (touch deltas, never a warp), `PressOkKey @0x5f178` -> `DoingOkKey
 * @0x5f38c` -> `OnEventMsgOkKey @0x8a428` (trigger 2), `IsDirectionKey
 * @0x93d8c` / `IsOkKey @0x93dcc`, skip arm `cmp r6,#0x40000 @0x86310`
 * setting `[evmgr+#0x7c5]`, `StopSkip @0x7e72c`, `MovieSkip @0x86758`.
 * Module under test: `src/game/rop4/input4.js` (pure; no VM import).
 *
 * Proves (no skips; a mismatch is a FAILURE):
 * - four taps that hit against the real df38 room: a door tap, a zone tap,
 *   a colAni armed-rect unit (live cell is switch-driven, see below), and
 *   a priority case where a synthetic zone overlaps the door and doors win;
 * - two taps that miss (far corner + bottom edge);
 * - key classification for every committed mask (dir bits, OK bits, skip);
 * - touch-phase mapping (press/move track, release confirms, outside ignored);
 * - resolution passthrough: a hit evtIdx resolves/dangles per the committed
 *   cond bank (scene 51: E7 -> chunk 7, E10 -> out-of-range dangle).
 *
 * Reads only: RAW dump for df38_0 under `.analysis/rop4/analysis/records/`
 * + the owned fixture `tests/fixtures/rop4-input/taps.json` + the committed
 * scenario fixture (cond banks) + the committed map51-link fixture (colAni
 * armed rect only).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { decodeRoP4MapFile } from '../src/game/rop4/scene4.js';
import { doorsOf, zonesOf } from '../src/game/rop4/mapfile4.js';
import { resolveEvtIdx } from '../src/game/rop4/events4.js';
import {
  pointerTap4,
  tapAction4,
  classifyKey4,
  touchPhase4,
  colAniHit4,
  KEY_ROP4,
  CURSOR_STEP_ROP4,
  SKIP_ROP4,
  SELECT_MENU_ROP4,
  CONTROLS_ROP4,
  INPUT_TRIGGER_TAP_ROP4,
} from '../src/game/rop4/input4.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const SCENARIO = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const TAPS = path.join(ROOT, 'tests', 'fixtures', 'rop4-input', 'taps.json');

const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(manifest.records.map((r) => [r.name, r]));

function readRecord(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} missing from manifest`);
  return new Uint8Array(fs.readFileSync(path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`)));
}

function loadDf38() {
  const fx = JSON.parse(fs.readFileSync(TAPS, 'utf8'));
  assert.equal(fx.format, 'roomofprey4-input-taps-v1');
  const decoded = decodeRoP4MapFile(readRecord(fx.mapName), { name: fx.mapName });
  assert.ok(decoded.exactEof, 'df38 must close exact-EOF');
  return { fx, decoded };
}

test('rop4 input: door tap hits (df38 door#0 E10)', () => {
  const { fx, decoded } = loadDf38();
  const tap = fx.taps.find((t) => t.id === 'door-hit');
  const out = pointerTap4(decoded, tap.x, tap.y);
  assert.equal(out.kind, 'hit');
  assert.equal(out.hit.kind, 'doors');
  assert.equal(out.hit.index, 0);
  assert.equal(out.hit.evtIdx, 10);
  assert.deepEqual([out.hit.rect.x, out.hit.rect.y, out.hit.rect.w, out.hit.rect.h], [14, 103, 24, 37]);
});

test('rop4 input: zone tap hits (df38 E21 zone)', () => {
  const { fx, decoded } = loadDf38();
  const tap = fx.taps.find((t) => t.id === 'zone-hit');
  const out = pointerTap4(decoded, tap.x, tap.y);
  assert.equal(out.kind, 'hit');
  assert.equal(out.hit.kind, 'zones');
  assert.equal(out.hit.evtIdx, 21);
  assert.deepEqual([out.hit.rect.x, out.hit.rect.y, out.hit.rect.w, out.hit.rect.h], [101, 90, 80, 41]);
});

test('rop4 input: colAni armed-rect unit hits (live cell not modelled)', () => {
  const { fx } = loadDf38();
  const u = fx.colAniUnit;
  const out = colAniHit4(u.placementX, u.placementY, u.cell, u.cursorX, u.cursorY);
  assert.deepEqual({ ...out.armed }, { x: 206, y: 185, w: 6, h: 3 });
  assert.equal(out.hit, true);
  // ...and a cursor far away misses the same armed rect.
  assert.equal(colAniHit4(u.placementX, u.placementY, u.cell, 5, 5).hit, false);
});

test('rop4 input: priority — overlapping zone loses to doors', () => {
  const { fx, decoded } = loadDf38();
  const tap = fx.taps.find((t) => t.id === 'priority-door-wins');
  const zones = zonesOf(decoded).map((z) => ({ ...z }));
  const withOverlap = {
    ...decoded,
    sections: [
      ...decoded.sections,
      { x: 0, entries: [{ f: [tap.syntheticZone.x | 0x8000, tap.syntheticZone.y, tap.syntheticZone.w, tap.syntheticZone.h], extra: 99 }] },
    ],
  };
  void zones;
  const out = pointerTap4(withOverlap, tap.x, tap.y);
  assert.equal(out.kind, 'hit');
  assert.equal(out.hit.kind, 'doors', 'doors (phase 1 @0x5ea88) beat zones (phase 3 @0x5edf8)');
  assert.equal(out.hit.index, 0);
  assert.equal(out.hit.evtIdx, 10);
});

test('rop4 input: two taps miss clean', () => {
  const { fx, decoded } = loadDf38();
  for (const id of ['miss-far-corner', 'miss-bottom']) {
    const tap = fx.taps.find((t) => t.id === id);
    const out = pointerTap4(decoded, tap.x, tap.y);
    assert.deepEqual(out, { kind: 'miss' }, `${id} must be a clean miss, not a swallowed hit`);
  }
});

test('rop4 input: key classification (code-pinned masks)', () => {
  assert.deepEqual([...KEY_ROP4.dirBits], [1, 2, 4, 8, 0x200, 0x800, 0x2000, 0x8000]);
  assert.deepEqual([...KEY_ROP4.okBits], [0x10, 0x1000]);
  assert.equal(KEY_ROP4.skipBit, 0x40000);
  for (const b of KEY_ROP4.dirBits) assert.equal(classifyKey4(b), 'direction');
  for (const b of KEY_ROP4.okBits) assert.equal(classifyKey4(b), 'ok');
  assert.equal(classifyKey4(0x40000), 'skip');
  assert.equal(classifyKey4(0), 'unknown');
  assert.equal(classifyKey4(0x2), 'direction');
  assert.equal(classifyKey4(null), 'unknown');
  assert.equal(KEY_ROP4.addrs.isDirectionKey, 0x93d8c);
  assert.equal(KEY_ROP4.addrs.isOkKey, 0x93dcc);
  assert.equal(KEY_ROP4.addrs.skipArm, 0x86310);
});

test('rop4 input: touch phases (track / confirm / ignore)', () => {
  assert.deepEqual({ ...touchPhase4('press', true) }, { kind: 'cursor-track' });
  assert.deepEqual({ ...touchPhase4('move', true) }, { kind: 'cursor-track' });
  assert.deepEqual({ ...touchPhase4('release', true) }, { kind: 'confirm-tap' });
  assert.deepEqual({ ...touchPhase4('release', false) }, { kind: 'ignored', why: 'outside-game-frame' });
  assert.deepEqual({ ...touchPhase4('press', false) }, { kind: 'ignored', why: 'outside-game-frame' });
});

test('rop4 input: resolution passthrough (chunk + dangle, never chunk 0)', () => {
  const { decoded } = loadDf38();
  const scenario = JSON.parse(fs.readFileSync(SCENARIO, 'utf8'));
  const s51 = scenario.scenes.find((s) => s.id === 51);
  assert.ok(s51, 'scene 51 fixture present');
  // Zone E21 tap in df38 is scene-38's room; resolve it against scene 51's
  // bank only to prove the plumbing: E7 -> chunk 7 (committed condHex '07').
  assert.deepEqual({ ...resolveEvtIdx(s51, 7) }, { status: 'chunk', condId: 7 });
  const door = tapAction4(decoded, s51, 30, 120);
  assert.equal(door.tap.kind, 'hit');
  assert.equal(door.resolution.status, 'dangle');
  assert.equal(door.resolution.reason, 'out-of-range');
  const direct = tapAction4(decoded, { conditions: { count: 8, chunks: [{ id: 7, hex: '07' }] } }, 140, 110);
  assert.equal(direct.tap.kind, 'hit');
  assert.equal(direct.tap.hit.evtIdx, 21);
  assert.equal(direct.resolution.status, 'dangle');
  assert.equal(direct.resolution.reason, 'out-of-range');
  const miss = tapAction4(decoded, s51, 5, 5);
  assert.equal(miss.tap.kind, 'miss');
  assert.equal(miss.resolution, null);
});

test('rop4 input: pinned tables (step / skip / menu / controls)', () => {
  assert.equal(CURSOR_STEP_ROP4.stepPx, 5);
  assert.equal(CURSOR_STEP_ROP4.addrs.moveTouchXY, 0x6030c);
  assert.equal(CURSOR_STEP_ROP4.addrs.pressOkKey, 0x5f178);
  assert.equal(CURSOR_STEP_ROP4.addrs.doingOkKey, 0x5f38c);
  assert.equal(SKIP_ROP4.flagOffset, 0x7c5);
  assert.equal(SKIP_ROP4.addrs.stopSkip, 0x7e72c);
  assert.equal(SKIP_ROP4.addrs.movieSkip, 0x86758);
  assert.equal(INPUT_TRIGGER_TAP_ROP4, 2);
  assert.equal(SELECT_MENU_ROP4.length, 7);
  assert.equal(SELECT_MENU_ROP4[4].addr, 0x97364);
  const names = CONTROLS_ROP4.map((c) => c.control);
  for (const need of ['cursor-sprite', 'room-hotspot', 'touch-router', 'soft-menu', 'skip-button', 'inventory', 'keyword', 'qte', 'minigame', 'menu-frame', 'textbox-advance']) {
    assert.ok(names.includes(need), `control inventory omits ${need}`);
  }
});

test('rop4 input: SelectMenu 3/4/5 order matches slot words (fails on the rotation)', () => {
  const bin = fs.readFileSync(fileURLToPath(new URL('../.analysis/rop4/native/libroomofprey4.arm32', import.meta.url)));
  const u32 = (addr) => bin.readUInt32LE(addr);
  const target = (slot) => {
    const w = u32(slot);
    let imm = (w & 0xffffff) << 2;
    if (imm & 0x2000000) imm -= 0x4000000;
    return slot + 8 + imm;
  };
  assert.equal(u32(0x97294), 0xe3510006, 'cmp r1,#6 dispatch');
  assert.equal(u32(0x972ac), 0xea00004e, 'slot case3');
  assert.equal(u32(0x972b0), 0xea00002b, 'slot case4');
  assert.equal(u32(0x972b4), 0xea000042, 'slot case5');
  assert.equal(target(0x972ac), 0x973ec, 'case3 -> gated (2,14) arm');
  assert.equal(target(0x972b0), 0x97364, 'case4 -> (2,15) arm');
  assert.equal(target(0x972b4), 0x973c4, 'case5 -> confirm arm');
  assert.equal(SELECT_MENU_ROP4[3].addr, 0x973ec);
  assert.equal(SELECT_MENU_ROP4[4].addr, 0x97364);
  assert.equal(SELECT_MENU_ROP4[5].addr, 0x973c4);
});
