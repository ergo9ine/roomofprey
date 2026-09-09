import test from 'node:test';
import assert from 'node:assert/strict';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';

/**
 * Surface S06-03: Room timer still polls after HUD menu opens
 * Native rules:
 * - GameFrame_KeyProc @0x50ed8:
 *   - 0x51108: bl #0x500dc (GameFrame_TimerPause)
 *   - 0x51110: bl #0x4fde4 (RTimerPause)
 *   - 0x5111c: bl #0x89dbc (QuickMenu_OnMsgOpen)
 *   - 0x510f4: bl #0x87998 (MissionMenu_OnMsgOpen)
 *   - 0x51148: bl #0x86e04 (MiniMap_OnMsgOpen)
 *   - 0x511c0: bl #0x59108 (GameMenu_OnMsgOpen)
 * - MainFrame_Render @0x6e654: calls currently installed nBASE_Render (the new menu Render).
 *   GameFrame_drawTimer(0) @0x5129c is NOT called on the opening frame.
 *   Both chapter and R timers remain paused; no alarm or expiry is dispatched.
 */

function makeNavMap(funcs = []) {
  return {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: {
      count: 4,
      chunks: [
        { id: 0, position: 0, length: 1, hex: '00' },
        { id: 1, position: 0, length: 1, hex: '01' },
        { id: 2, position: 0, length: 1, hex: '02' },
        { id: 3, position: 0, length: 1, hex: '03' },
      ],
    },
    functions: {
      count: funcs.length,
      chunks: funcs.map((hex, id) => ({ id, position: 0, length: hex.length / 2, hex })),
    },
    strings: { entries: [] },
  };
}

function freshRoP3Session(funcs = []) {
  const map = makeNavMap(funcs);
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

function runOp(session, op, operands) {
  return session.execute({ id: 0, pc: 0 }, { opcode: op, operands: [...operands], offset: 0 });
}

test('S06-03: HUD menu open (keys 0x33, 0x37, 0x39, -16) pauses room timers and suppresses timer poll on opening tick', () => {
  for (const hudKey of [0x33, 0x37, 0x39, -16]) {
    // Opcode 79 (screenFx ramp) for alarm handler in chunk 3
    const s = freshRoP3Session(['', '', '', '4f0101000000']);
    let menuOpen = false;
    s.world3Hooks = {
      keyArm: (k) => {
        if (k === hudKey) menuOpen = true;
      },
      isMenuOpen: () => menuOpen,
    };

    // 60-second timer with 1-second alarm for chunk 3
    runOp(s, 31, [60, 0, 0]);
    runOp(s, 34, [1, 0, 3]);
    s.pauseRoP3Timers(false);
    s.advanceGameClock(58900); // 1.1s left (not yet alarmed)
    assert.equal(s.game.timer2.paused, false, `timer unpaused before key 0x${hudKey.toString(16)}`);

    // Press HUD key and tick by 150ms (crosses 59000ms threshold to 59050ms)
    s.world3KeyDown(hudKey);
    s.tick(150);

    assert.equal(menuOpen, true, `key 0x${hudKey.toString(16)} should open menu`);
    assert.equal(s.game.timer2.paused, true, `timer must be paused when key 0x${hudKey.toString(16)} opens menu`);
    assert.equal(s.game.tickEvtNum, 3, `alarm event 3 must remain armed for key 0x${hudKey.toString(16)}`);
    assert.notEqual(s.wait, 'screenFx', `alarm event 3 must not dispatch behind menu for key 0x${hudKey.toString(16)}`);
  }
});

test('S06-03: HUD menu open runs straight-line Process tail (first-draw reset and situ check) before early return', () => {
  for (const hudKey of [0x33, 0x37, 0x39, -16]) {
    const s = freshRoP3Session(['']);
    s._parFirstDraw = true;
    let menuOpen = false;
    s.world3Hooks = {
      keyArm: (k) => {
        if (k === hudKey) menuOpen = true;
      },
      isMenuOpen: () => menuOpen,
    };

    s.world3KeyDown(hudKey);
    s.tick(50);

    assert.equal(menuOpen, true, `key 0x${hudKey.toString(16)} should open menu`);
    // Native GameFrame_Process @0x51eb0-@0x51ec8 runs checkSitu and first-draw reset even when menu opens
    assert.equal(s._parFirstDraw, false, `GameFrame_Process @0x51ec0 must reset _parFirstDraw on opening tick for key 0x${hudKey.toString(16)}`);
  }
});

test('S06-03: host menu open points pause room timers', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const appSrc = fs.readFileSync(path.resolve('src/app.js'), 'utf8');

  assert.match(appSrc, /if \(kind === 'mission'\) \{\s*try \{\s*rop3Session\.pauseRoP3Timers\(true\);/);
  assert.match(appSrc, /\} else if \(kind === 'minimap'\) \{\s*try \{\s*rop3Session\.pauseRoP3Timers\(true\);/);
  assert.match(appSrc, /GameFrame_TimerPause.*GameFrame_RTimerPause.*pauseRoP3Timers\(true\)/s);
  assert.match(appSrc, /function rop3PauseOwnerClocks\(\) \{[\s\S]*?rop3Session\.pauseRoP3Timers\(true\);/);
  assert.match(appSrc, /function rop3OpenGameMenu\(\) \{[\s\S]*?const finishOpen = \(\) => \{\s*try \{ (?:if \(typeof rop3PauseOwnerClocks === 'function'\) )?rop3PauseOwnerClocks\(\); \}/);
  assert.match(appSrc, /isMenuOpen:\s*\(\)\s*=>\s*rop3Shell\.leaf\s*!==\s*null\s*\|\|\s*rop3Shell\.menu\s*!==\s*null/);
});
