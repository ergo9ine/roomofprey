/** S17 round 3 — terminal hide/show clock retention.
 *
 * Native (libroomofprey2.arm32, re-derived from the APK):
 *  - EventMgr_OnMsgEvent @0x39b9c installs MainFrame_GameHideNotifySM
 *    @0x5c01c for the event/gameover/credits owners. That callback only
 *    tail-calls SM_StopSound @0x714f4 (@0x5c038) and never calls
 *    GameFrame_PlaytimePause @0x42f98 or GameFrame_TimerPause @0x430c0.
 *  - MainFrame_GameShowNotifySM @0x5bfe8 only tail-calls SM_PlayBg(1)
 *    @0x71618 (@0x5c008), so the clock anchors survive any number of
 *    hide/show notifications.
 *  - GameFrame_PlaytimePause @0x42fd4..0x42ff8 folds (now - anchor) into
 *    _lPlayTime; GameFrame_getCurRemainTime @0x4308c..0x430b8 subtracts the
 *    current time from the chapter timer anchor. Both clocks therefore keep
 *    ALL wall time across a terminal hide/show, even when a second hide
 *    arrives before any resumed frame ran.
 *
 * Port: src/app.js rop2OnAppHide/rop2OnAppShow (the real production
 * closures, extracted from src/app.js and executed in a VM sandbox over a
 * real RoP2GameSession parked on the terminal wait). The S02 landing already
 * re-anchors the terminal clocks at showAt, so this pins the rule and the
 * repeated-notification edge the round-3 review named.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

function extractDeclarations(src, names) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const wanted = new Set(names);
  const found = new Map();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && wanted.has(node.id?.name)) {
      found.set(node.id.name, src.slice(node.start, node.end));
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  for (const name of names) if (!found.has(name)) throw new Error(`missing ${name} in src/app.js`);
  return found;
}

function makeLifecycleHarness({ wait, gameoverPaused = false } = {}) {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
  });
  session.wait = wait;
  session.pendingRequest = wait === 'credits'
    ? { type: 'credits' }
    : { type: 'gameover', id: 11 };
  session.game.playTimeMs = 0;
  session.game.timer2.loaded = true;
  session.game.timer2.limitMs = 600000;
  session.game.timer2.elapsedMs = 0;
  session.game.timer2.paused = false;
  assert.equal(session.snapshot().wait, wait);

  let now = 1000;
  const canvas = { width: 240, height: 400, dataset: {} };
  const rop2 = {
    session,
    content: null,
    menuLoading: null,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 1000,
    collSaveBusy: false,
    collSavePopup: null,
    frameSampleAt: 0,
    selectClockSampleAt: 0,
    chapterClockSampleAt: 0,
  };
  const sandbox = {
    Date: { now: () => now },
    Math,
    Number,
    String,
    JSON,
    Promise,
    gate: { isCurrent: () => true },
    token: 1,
    canvas,
    hostCtx: { gameTickMs: 50 },
    rop2,
    rop2VmFn: (name) => session[name],
    rop2GameStarted: true,
    rop2AppHidden: false,
    rop2ResumeShowPending: false,
    rop2ResumeAudioPending: false,
    rop2ResumeInputHeld: false,
    rop2ResumeFrameActive: false,
    rop2VisibilityGen: 0,
    rop2ResumeInputFrameDone: () => {},
    rop2FrameBusy: false,
    rop2Mini: null,
    rop2MiniHiddenAt: null,
    rop2EventHiddenAt: null,
    rop2FrameDue: 0,
    rop2FrameLastSample: 1000,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2CollSaveJustSaved: false,
    rop2Menu: { isOpen: () => false, networkHide: () => {} },
    rop2Qm: { open: false },
    rop2OptOverlay: null,
    rop2Host: {
      audio: { suspend: () => {}, resume: () => {} },
      title: { hideNotify: () => {}, networkHide: () => {}, showNotify: () => {} },
      gameover: { status: () => ({ playtimePaused: gameoverPaused }) },
    },
    rop2HostBoundary: { flush: () => {} },
    setRoP2FrameSliceMs: () => {},
    rop2AccrueInheritedMenuPlaytime: () => {},
    rop2MenuInheritsPlaytime: () => false,
  };
  const decls = extractDeclarations(appSrc, ['rop2OnAppHide', 'rop2OnAppShow', 'rop2FrameOwnerOnce', 'rop2ResumeInputFrameDone']);
  vm.createContext(sandbox);
  vm.runInContext([...decls.values()].join('\n\n'), sandbox);
  return {
    session,
    rop2,
    sandbox,
    setNow: (ms) => { now = ms; },
    show: async (ms) => {
      now = ms;
      sandbox.rop2OnAppShow();
      await sandbox.rop2FrameOwnerOnce(ms);
    },
  };
}

test('S17-R3-01 terminal hide banks the visible tail and show charges only the hidden gap', async () => {
  for (const wait of ['credits', 'gameover']) {
    const h = makeLifecycleHarness({ wait });
    h.setNow(1040);
    h.sandbox.rop2OnAppHide();
    assert.equal(h.session.game.playTimeMs, 40,
      `${wait}: hide banks the 40 ms visible tail (EventMgr_OnMsgEvent installs the sound-only hide callback)`);
    assert.equal(h.session.game.timer2.elapsedMs, 40,
      `${wait}: hide banks the 40 ms chapter tail`);
    await h.show(2040);
    assert.equal(h.session.game.playTimeMs, 1040, `${wait}: show charges only the 1000 ms hidden gap`);
    assert.equal(h.session.game.timer2.elapsedMs, 1040, `${wait}: chapter charges only the hidden gap`);
  }
});

test('S17-R3-01 repeated terminal hide/show without an intervening callback retains the whole interval', async () => {
  for (const wait of ['credits', 'gameover']) {
    const h = makeLifecycleHarness({ wait });
    h.setNow(1040);
    h.sandbox.rop2OnAppHide();
    await h.show(2040);
    // The next hide arrives BEFORE any resumed terminal callback: the show
    // re-anchor must still carry the 2040..2045 visible span.
    h.setNow(2045);
    h.sandbox.rop2OnAppHide();
    assert.equal(h.session.game.playTimeMs, 1045, `${wait}: second hide banks the 2040..2045 tail`);
    assert.equal(h.session.game.timer2.elapsedMs, 1045, `${wait}: chapter banks the 2040..2045 tail`);
    await h.show(3045);
    assert.equal(h.session.game.playTimeMs, 2045, `${wait}: second show adds only the 1000 ms hidden gap`);
    assert.equal(h.session.game.timer2.elapsedMs, 2045);

    // A third notification pair keeps the same rule.
    h.setNow(3050);
    h.sandbox.rop2OnAppHide();
    assert.equal(h.session.game.playTimeMs, 2050);
    assert.equal(h.session.game.timer2.elapsedMs, 2050);
    await h.show(4050);
    assert.equal(h.session.game.playTimeMs, 3050);
    assert.equal(h.session.game.timer2.elapsedMs, 3050);
  }
});

test('S17-R3-01 gameover modal playtime pause leaves playtime frozen while the chapter runs', async () => {
  const h = makeLifecycleHarness({ wait: 'gameover', gameoverPaused: true });
  h.setNow(1040);
  h.sandbox.rop2OnAppHide();
  assert.equal(h.session.game.playTimeMs, 0, 'GameFrame_PlaytimePause(1) keeps the modal playtime frozen on hide');
  assert.equal(h.session.game.timer2.elapsedMs, 40, 'the chapter never pauses on the game-over path');
  await h.show(2040);
  assert.equal(h.session.game.playTimeMs, 0, 'the modal resume gap is not charged to playtime');
  assert.equal(h.session.game.timer2.elapsedMs, 1040, 'the chapter charges the hidden gap');
});
