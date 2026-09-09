/** S19-06 — returning to an expired choice does not confirm it inside the show callback.
 *
 *  EventMgr_OnMsgEvent @0x41f54 installs MainFrame_GameShowNotifySM @0x6e534, which
 *  (@0x6e540-@0x6e554) only checks _bInGame and calls SM_PlayBg(1); MainFrame_ShowNotify
 *  @0x6e594 invokes it and schedules MyTimer (@0x6e5bc-@0x6e5c4). Nothing polls the STimer
 *  or confirms an answer: the hidden wall time (the STimer reads MC_knlCurrentTime) is
 *  consumed by the NEXT drawSelect @0x491e0 -> drawSTimer @0x48d64, AFTER that frame drew
 *  its row bars at the live phase 0 (@0x49358); drawSTimer then confirms (@0x48e88-@0x48ea4)
 *  and the tail step @0x493f8-@0x4941c uses the live MainFrame parity.
 *  The port's rop3OnAppShow -> advanceSelectTimer confirmed the choice (phase 2) inside the
 *  show callback, before any resumed render.
 *
 *  Drive: the production rop3OnAppHide / rop3OnAppShow from src/app.js (executed from the
 *  source) over a real RoP3GameSession parked on the shipped timed op90 shape
 *  [10 s, style 1, prompt 1, rows 2/3, group 0].
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { createRoP3PlayClock, playtimeAdvanceRoP3, playtimePauseRoP3 } from '../src/game/rop3/saves3.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function wideSession() {
  const hex = '5a0a0101020300';
  const map = {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: hex.length / 2, hex }] },
    strings: { count: 1, entries: [{ id: 1, text: '열 초 안에 골라라' }] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

/** A timed choice whose STimer runs on a row with 50 ms already spent. */
function armed(s) {
  assert.equal(s.wait, 'select');
  s.moveSelectCursor(0 - s.select.selected); // a row is under the cursor
  s.tick(50); // drawSelect @0x493c0 resumes the paused STimer
  s.select.timerElapsedMs = 50;
}

const source = readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');
const wanted = new Set(['rop3OnAppHide', 'rop3OnAppShow']);
const found = new Map();
(function walk(node) {
  if (!node?.type) return;
  if (node.type === 'FunctionDeclaration' && wanted.has(node.id?.name)) {
    assert.equal(found.has(node.id.name), false, `duplicate ${node.id.name}`);
    found.set(node.id.name, source.slice(...node.range));
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value?.type) walk(value);
  }
}(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true })));
for (const name of wanted) assert.ok(found.has(name), `missing production function ${name}`);

function makeHost(session) {
  const c = {
    gate: { isCurrent: () => true }, token: 1,
    rop3AppHidden: false, rop3PumpLastTs: 1000, rop3FramePeriodMs: 50,
    rop3GameStarted: true, rop3Mini: null,
    rop3Shell: { menu: null, leaf: null },
    rop3Host: {
      audio: { suspend: () => {}, resume: () => {} },
      saves: { quickSavePopup: null },
    },
    rop3HostBoundary: { flush: () => {} },
    canvas: { dataset: {} },
    rop3: { session },
    rop3PlayClock: createRoP3PlayClock(),
    rop3RoomWallPendingMs: 0, rop3RoomWallFracMs: 0, rop3PlayWallPendingMs: 0,
    rop3HiddenWallMs: 0, rop3PumpWallLastMs: 1000, rop3PumpPerfLastMs: 1000,
    playtimePauseRoP3, playtimeAdvanceRoP3,
    rop3WallNow: () => Math.trunc(c.nowMs),
    rop3MonotonicNow: () => Math.trunc(c.nowMs),
    rop3Session: { pauseRoP3Timers: (flag, opts) => session.pauseRoP3Timers(flag === true, opts) },
    performance: { now: () => c.nowMs },
    nowMs: 1000,
  };
  vm.runInContext(`${[...found.values()].join('\n')}\nglobalThis.__hide = rop3OnAppHide; globalThis.__show = rop3OnAppShow;`,
    vm.createContext(c), { timeout: 10000 });
  return c;
}

test('S19-06: ShowNotify banks the hidden time but neither confirms the choice nor steps its fade', () => {
  const s = wideSession();
  armed(s);
  const c = makeHost(s);
  c.nowMs = 1010;
  c.__hide();
  assert.equal(c.rop3AppHidden, true);
  c.nowMs = 1010 + 20_000; // the app is away for 20 s on the shipped 10 s choice
  c.__show();
  assert.equal(c.rop3AppHidden, false);
  assert.ok(s.select.timerElapsedMs >= 10_000, 'the hidden interval is part of the running STimer (APK original behaviour)');
  assert.equal(s.select.confirmed, false, 'MainFrame_GameShowNotifySM @0x6e534 never confirms an answer');
  assert.equal(s.select.closePhase, 0, 'the first resumed drawSelect still draws every bar at phase 0');
  assert.equal(s.effects.some((e) => e.type === 'selectTimeout'), false, 'no timeout effect inside the show callback');
  assert.equal(s.gameFrameCount, 1, 'the show callback is no select frame: no count advance');
});

test('S19-06: the first resumed select frame commits the timeout, with the live MainFrame parity', () => {
  for (const [word, phase] of [[10, 2], [11, 1]]) { // even word steps 1 -> 2 at once, odd word leaves 1
    const s = wideSession();
    armed(s);
    const c = makeHost(s);
    c.nowMs = 1010; c.__hide();
    c.nowMs = 1010 + 20_000; c.__show();
    s._mainFrameCount = word - 1; // the resumed frame's MainFrame_Process makes it `word`
    s.tick(50); // the rows were painted at phase 0 before this tail; drawSTimer now confirms
    assert.equal(s._mainFrameCount, word);
    assert.equal(s.select.confirmed, true, 'drawSTimer @0x48e88-@0x48ea4 confirms on the first resumed frame');
    assert.equal(s.select.closePhase, phase, `MainFrame ${word}: ${word % 2 === 0 ? 'even' : 'odd'} word`);
    assert.equal(s.effects.filter((e) => e.type === 'selectTimeout').length, 1);
  }
});
