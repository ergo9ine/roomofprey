/** S13-07: a hide/show during a minigame popup resumes the chapter/R room
 *  clocks like the APK.
 *
 * Native rule (re-derived from scratch/apk/assets/guest/libroomofprey3.arm32):
 *  - MiniGame_SetElementFunc @0x7d3d4 loads 0x50154 into the element's show
 *    callback slot (@0x7d3e8), i.e. a mounted minigame installs
 *    GameFrame_ShowNotify.
 *  - GameFrame_ShowNotify @0x50154: @0x50168/@0x5016c TimerPause(0) and
 *    @0x50170/@0x50174 RTimerPause(0) run unconditionally, BEFORE any element
 *    or popup check.
 *  - MiniGame_Render @0x7dfc8 (`ldrsb popup; cmn #1; bne @0x7dff8`) sends a
 *    popup frame straight to DrawPopUp and never reaches drawTimer(1)
 *    @0x7dfe8; it does not re-pause the room clocks either.
 *  So after a hide/show the chapter/R clocks run behind the visible intro or
 *  result card; the dwell is charged on the next bank/poll but no alarm or
 *  expiry fires during the popup.
 *
 * The port's rop3OnAppShow is the real host callback (visibilitychange /
 * pageshow / focus), extracted from src/app.js verbatim and run with a real
 * RoP3GameSession whose timers were armed by the production opcode handlers
 * (op31 chapter 300 s, op33 R 120 s) and paused by the real op23 minigame
 * launch. The matching popup-frame dwell branch of the real rop3GameSlice is
 * driven end-to-end by tests/rop3-sb03-boundaries.test.js (S13-07).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';

const appSource = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ast = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module', range: true });

function fnSource(name) {
  const matches = [];
  (function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) matches.push(node);
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  })(ast);
  assert.equal(matches.length, 1, `exactly one actual source function ${name}`);
  return appSource.slice(matches[0].start, matches[0].end);
}

function makeSession() {
  const mk = (id) => ({
    id, imageId: 0, doors: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 0, hex: '' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: 0, hex: '' }] },
    strings: { count: 0, entries: [] },
  });
  const s = new RoP3GameSession({
    maps: [mk(0), mk(1)], sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(1);
  // Production opcode handlers: chapter 300 s (44,1 = u16 LE 0x012c) style 1,
  // R timer 120 s. TimerOn arms paused; the room-idle tick resumes, exactly
  // like the native first GameFrame_Process.
  s.execute({ id: 0, pc: 0 }, { opcode: 31, operands: [44, 1, 1], offset: 0 });
  s.execute({ id: 0, pc: 0 }, { opcode: 33, operands: [120, 0], offset: 0 });
  s.tick(50);
  return s;
}

function launchMinigame(s) {
  // op23 preload + the deferred stage's MiniGame_LoadMiniGame pause trio
  // (TimerPause(1)/RTimerPause(1) @0x7d0xx -> eventmgr pause).
  s.execute({ id: 0, pc: 0 }, { opcode: 23, operands: [7, 0, 0], offset: 0 });
  s.tick(50);
  assert.equal(s.wait, 'minigame', 'op23 parks the VM on the minigame wait');
  assert.equal(s.game.timer2.limitMs, 300000, 'chapter clock armed');
  assert.equal(s.game.rTimer.limitMs, 120000, 'R clock armed');
  assert.equal(s.game.timer2.paused, true, 'stacked on the existing paused flag');
  assert.equal(s.game.rTimer.paused, true);
}

test('S13-07 host show resumes both room clocks while the minigame popup is up (GameFrame_ShowNotify @0x50168-@0x50174)', () => {
  const s = makeSession();
  launchMinigame(s);
  const sandbox = {
    calls: [],
    gate: { isCurrent: () => true },
    token: 7,
    rop3AppHidden: true,
    rop3PumpLastTs: 999,
    rop3FramePeriodMs: 40,
    rop3RoomWallPendingMs: undefined,
    rop3RoomWallFracMs: 0,
    rop3ShowRoomAnchorMs: null,
    performance: { now: () => 20000 },
    canvas: { dataset: {} },
    rop3GameStarted: true,
    rop3Mini: { loading: false, state: { popup: 'intro' } },
    rop3PlayClock: {},
    rop3Host: { audio: { resume() { sandbox.calls.push('audio-resume'); } } },
    playtimePauseRoP3(clock, game, flag) { sandbox.calls.push(`playtime:${flag}`); },
    rop3: { session: s },
  };
  vm.createContext(sandbox);
  vm.runInContext(fnSource('rop3OnAppShow'), sandbox);
  vm.runInContext('rop3OnAppShow()', sandbox);
  assert.equal(sandbox.rop3AppHidden, false, 'the show callback ran');
  assert.equal(sandbox.rop3FramePeriodMs, 50, 'MyTimer_setTimer @0x6e5c4 menu rate');
  assert.equal(sandbox.calls[0], 'playtime:0', 'GameFrame_PlaytimePause(0) @0x50164');
  assert.equal(s.game.timer2.paused, false,
    'GameFrame_TimerPause(0) @0x50168/@0x5016c: the chapter clock runs behind the popup');
  assert.equal(s.game.rTimer.paused, false,
    'GameFrame_RTimerPause(0) @0x50170/@0x50174: the R clock runs too');
});

test('S13-07 the production pump slice charges a non-PLAY popup frame on the bank seam', () => {
  const call = appSource.indexOf('rop3Session.minigameAdvanceClock(sliceWallMs)');
  assert.ok(call > 0, 'the PLAY-frame clock call uses the slice room wall (show-anchored)');
  const branch = appSource.slice(call, call + 1400);
  assert.match(branch, /else if \(!miniStateAfter\.done\) \{[\s\S]{0,1400}?rop3\.session\.bankRoP3Timers\(sliceWallMs\);/,
    'the popup frame charges its room dwell on the bank seam (no drawTimer poll) instead of freezing the clock');
  assert.equal(/drawTimer|advanceGameClock|_pollRoP3Timer/.test(branch.split('rop3.session.bankRoP3Timers')[1] ?? ''),
    false, 'the popup branch never polls alarm/expiry');
});
