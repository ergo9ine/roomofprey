/** Pack-4 native parity — the DGame lanes the gameplay writers feed (audit 2026-10-01, `[rop4-parity-saves]`).
 *
 *  Vectors: `tools/rop-audit/rop4-lanes-cpu.py` -> `tests/fixtures/rop4-parity-saves/lanes-vectors.json`
 *  (GameData::SetHeroChar @0x901d8, FS_SaveDGameData @0x8eb30 / FS_LoadDGameData @0x8d90c, the real instruction words).
 *
 *  1. op28 SetHeroChar ends in `b SetSwitchTimeCharOn @0x901f8 -> @0x9019c`: the Timeline tab byte `gd+0x58 + tab`
 *     (chars 1 / 2 / 0 / 4 / 6 -> tabs 0..4) goes to 1 — the port's op28 stopped at the hero byte, so the Timeline
 *     tabs never unlocked.
 *  2. A Continue restores those five bytes as booleans (`== 1`, `@0x8dc68-0x8dcfc`) and the timeline select latch
 *     (gd+0x187c / 0x187d) raw — the checkpoint now carries both lanes.
 *  3. The Unicorn survival map: every gd byte a Continue brings back, mapped to the port lane that carries it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import { ROP4_SAVED_LANES, diffRoP4Checkpoint } from '../src/game/rop4/save4.js';

const ROOT = new URL('../', import.meta.url);
const V = JSON.parse(fs.readFileSync(new URL('tests/fixtures/rop4-parity-saves/lanes-vectors.json', ROOT), 'utf8'));

const synthMap = (id, hex) => ({
  id, imageId: 0, doors: [],
  functions: { count: 2, chunks: [{ id: 0, hex }, { id: 1, hex: '11' }] },
  conditions: { count: 2, chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
  strings: { count: 0, entries: [] },
});
const fresh = (maps) => new RoP4GameSession({
  maps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: { id: 4 }, clearCount: 0,
});

test('Unicorn: SetHeroChar writes gd[0], gd+0x1855 and the Timeline tab byte; op28 replays all 16 vectors', () => {
  for (const v of V.hero) {
    const byte = v.char & 0xff;
    const session = fresh([synthMap(316, `1c${byte.toString(16).padStart(2, '0')}`)]);
    session.loadMap(316);
    const g = session.game;
    assert.equal(g.heroChar & 0xff, v.gd0, `char ${v.char} gd[0]`);
    assert.equal(g.contextByte & 0xff, v.use1855, `char ${v.char} gd+0x1855`);
    assert.deepEqual(g.timeSwitches4, v.tabs, `char ${v.char} gd+0x58..0x5c`);
    // nothing else of the gd image moved (the image starts zero: only non-zero writes show)
    const expected = [...(v.gd0 ? [0] : []), ...v.tabs.flatMap((b, i) => (b ? [0x58 + i] : [])), ...(v.use1855 ? [0x1855] : [])];
    assert.deepEqual(v.touched, expected, `char ${v.char} touched cells`);
  }
  // chars outside {1,2,0,4,6} never open a tab (`cmn r0,#1 @0x901b0` / `cmp r0,#4 @0x901bc` guards)
  assert.deepEqual(V.hero.filter((v) => v.tabs.some((b) => b === 1)).map((v) => v.char).sort((a, b) => a - b), [0, 1, 2, 4, 6]);
});

test('Unicorn: a Continue restores the tab bytes as `== 1` booleans and the select latch raw (round trip of 24 random lanes)', () => {
  for (const [i, r] of V.roundtrip.entries()) {
    const want = r.tabs.map((b) => (b === 1 ? 1 : 0));
    assert.deepEqual(r.tabsAfter, want, `vector ${i}: native normalisation`);
    const session = fresh([synthMap(316, '11')]);
    session.loadMap(316);
    session.game.timeSwitches4 = [...r.tabs];
    session.game.timelineSel4 = [7, 9];
    const cp = session.exportRoP4Checkpoint();
    assert.deepEqual(cp.timeSwitches4, want, `vector ${i}: the exported lane is the boolean view`);
    assert.deepEqual(cp.timelineSel4, [7, 9]);
    const other = fresh([synthMap(316, '11')]);
    other.loadMap(316);
    other.importRoP4Checkpoint(JSON.parse(JSON.stringify(cp)));
    assert.deepEqual(other.game.timeSwitches4, want);
    assert.deepEqual(other.game.timelineSel4, [7, 9]);
    assert.deepEqual(diffRoP4Checkpoint(cp, other.exportRoP4Checkpoint()), [], 'no drift after the round trip');
  }
  assert.ok(ROP4_SAVED_LANES.includes('timeSwitches4') && ROP4_SAVED_LANES.includes('timelineSel4'));
  // a legacy record (no lanes) is the zero install
  const s = fresh([synthMap(316, '11')]);
  s.loadMap(316);
  s.game.timeSwitches4 = [1, 1, 1, 1, 1];
  const legacy = s.exportRoP4Checkpoint();
  delete legacy.timeSwitches4;
  delete legacy.timelineSel4;
  s.importRoP4Checkpoint(legacy);
  assert.deepEqual(s.game.timeSwitches4, [0, 0, 0, 0, 0]);
  assert.deepEqual(s.game.timelineSel4, [0, 0]);
});

/** gd byte ranges a native Continue restores (union of the all-ones and the random image) -> the carrying port lane. */
const LANE_OF = [
  [0x0000, 1, 'heroChar'],
  [0x0002, 3, 'charBytes4'], // gd+2..4 (2-bit char switches, op110)
  [0x0005, 3, 'passCharBytes4'], // gd+5..7 (op37)
  [0x0008, 36, 'eventCostume4'], // gd+8..0x2b: the op24 event costume bank (banked since notebook agent C: tests/rop4-parity-notebook-costume-save.test.js)
  [0x0058, 5, 'timeSwitches4'],
  [0x005d, 163, 'eventBytes'],
  [0x02fa, 15, 'paramBytes4'],
  [0x036e, 8, 'situBytes4'],
  [0x0376, 0x17, 'situBBytes'],
  [0x038d, 0x167a - 0x38d, 'objSwitch4/objMotion4 (+ opaque)'],
  [0x16b8, 330, 'passChar4'],
  [0x1825, 32, 'DEAD:no gameplay writer (only FS_Save/Load/Init DGameData and InitGameData touch it)'],
  [0x1878, 4, 'menuBytes'],
  [0x187c, 2, 'timelineSel4'],
  [0x187e, 1, 'saveByte4'],
  [0x189a, 3, 'insTimer4'], // dur / evt
  [0x18a0, 8, 'insTimer4'],
  [0x18b8, 2, 'insTimer4'], // pause + show
  [0x190c, 1, 'insTimerB4'],
  [0x1910, 8, 'insTimerB4'],
  [0x1928, 2, 'insTimerB4'], // pause + armed
];

test('Unicorn survival map: every restored gd byte belongs to a named port lane (or a named gap / dead cell)', () => {
  const survived = new Set();
  for (const runs of Object.values(V.survival)) for (const [start, len] of runs) for (let i = 0; i < len; i += 1) survived.add(start + i);
  const named = new Set();
  for (const [start, len] of LANE_OF) for (let i = 0; i < len; i += 1) named.add(start + i);
  const missing = [...survived].filter((i) => !named.has(i));
  assert.deepEqual(missing.map((i) => `0x${i.toString(16)}`), [], 'a native-persisted byte with no named lane');
  // the named lanes of the checkpoint export exist (gaps / dead cells excluded)
  const session = fresh([synthMap(316, '11')]);
  session.loadMap(316);
  const cp = session.exportRoP4Checkpoint();
  for (const [, , lane] of LANE_OF) {
    if (/^(GAP|DEAD)/.test(lane)) continue;
    for (const key of lane.split(/[/ ]/).map((k) => k.replace(/\(.*$/, '')).filter((k) => /4$|Bytes$|Slots$|^heroChar$/.test(k))) {
      if (key === 'objSwitch4' || key === 'objMotion4') continue;
      assert.ok(Object.prototype.hasOwnProperty.call(cp, key) || ['menuBytes', 'saveByte4'].includes(key), `lane ${key} is in the checkpoint`);
    }
  }
});
