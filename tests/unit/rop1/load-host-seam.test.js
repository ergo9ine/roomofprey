// Consolidated unit suite (1 source file): tests/unit/rop1/load-host-seam.test.js
import { isRoomIdle } from '../../../src/packs/rop1/application/player-actions.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { fingerprintOf, saveGame } from '../../../src/packs/rop1/application/saves.js';
import { createRop1HostContext, disposeRop1HostContext } from '../../helpers/rop1-host-test-harness.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

/** Actual loadFromSlot/swapSession seam regressions over the real host stack.
 *
 * Builds a genuine headless Pack-1 host context (`createRop1HostContext`) with
 * real load/core/corpus dependencies and isolated memory storage, then drives
 * the production `c.loadFromSlot('manual:0')` seam. Isolated memory fixtures
 * only; not a browser/ending proof.
 *
 * Covers title/game x success/corrupt/unreadable/profile-error: exactly one
 * new generation and restored clocks on success, and no live mutation on
 * failed checkpoint reads or profile errors (approved ROP1-B56).
 * characterData is asserted by exact callback identity; descriptor object
 * identity is intentionally not required.
 */

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const fingerprint = fingerprintOf(manifest);

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name?.startsWith('mt/_IMG_M_')) continue;
  const image = manifest.images.find((item) => item.id === record.imageIds[0]);
  if (image) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: image.width, h: image.height };
}
imageDimensions[23] = { ...imageDimensions[18] };

const profile = { version: 1, options: [0, 1, 1, 4, 1], endings: [2, 128, 192] };
const characterData = { profileOfRow: () => 1, profileName: () => 'fixture profile' };
const deps = { mapsJson, spritesJson, imageDimensions, profile, characterData };

function driveIdle(session, maxSteps = 30000) {
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`fixture halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return snap;
    if (steps++ > maxSteps) throw new Error('fixture: step budget exceeded');
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') { session.didRender(); session.tick(); }
    else if (snap.wait === 'select' || snap.wait === 'minigame' || snap.wait === 'gameover' || snap.wait === 'credits') {
      throw new Error(`fixture: unexpected ${snap.wait}`);
    } else session.tick();
  }
}

async function runCase(screen, mode) {
  const original = new GameSession(deps);
  original.startNewGame();
  driveIdle(original);
  const data = new Map();
  let readFailure = false;
  let reading = false;
  const events = [];
  const messages = [];
  const storage = {
    getItem: (key) => {
      if (reading) events.push('validate-load');
      if (readFailure) throw new Error('fixture checkpoint read failed');
      return data.get(key) ?? null;
    },
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
  saveGame(storage, 'manual:0', original, {
    fingerprint, timerRemainingMs: 123456, playtimeMs: 7890, mapTitle: 'fixture title',
  });
  if (mode === 'corrupt') data.set([...data.keys()][0], '{broken');
  if (mode === 'unreadable') readFailure = true;
  const rawBefore = [...data.entries()];
  const gate = {
    token: 7,
    issue() { events.push('generation'); this.token += 1; return this.token; },
    isCurrent(token) { return token === this.token; },
  };
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 },
    screen,
    session: original,
    request: 7,
    gate,
    storage,
    mapsJsonRaw: mapsJson,
    spritesJsonRaw: spritesJson,
    imageDimensions,
    characterData,
    fingerprint,
    dom: {
      titleBtn: { hidden: true },
      startBtn: { hidden: false },
      newcycleBtn: { hidden: false },
      pauseBtn: { hidden: true },
    },
    playtimeMs: 4500,
    lastPlaytimeTick: 42,
    lastTick: 31,
    timerRun: { running: true, endsAt: 1230000, remainingMs: 654321, minutes: 10 },
    timerExpired: false,
    lastSnap: original.snapshot(),
    lastMapId: 0,
    lastDialogueKey: 'old',
    pageIndex: 5,
    pagesCache: { key: 'old', pages: [] },
    revealShown: 8,
    gameFrame: 2,
    lastPlacedMapId: 0,
    armedUseSlot: 3,
    armedCombineSlot: 4,
    transferDraft: { slot: 3 },
    useCursorArmed: true,
    lastGeometry: { old: true },
    lastPanelSig: 'old',
    pendingActions: ['old'],
    playingBgmKey: 'old',
    bgmPlayOk: true,
    portraits: { reset: () => events.push('portraits-reset') },
    placedSprites: { reset: () => events.push('placed-reset') },
    paintOwner: { reset: () => events.push('paint-reset'), busy: () => false },
    audioOwner: { resetSession: () => events.push('audio-reset') },
    minimapController: { forceClose: () => events.push('minimap-close'), isOpen: () => false },
    // Quicksave/terminal owners stay shut for every case here
    // (genuinely affected by the three-lane merge; behavior unchanged).
    quickSaveOwnsInput: () => false,
    quickSaveGen: 0,
    quickSaveState: null,
    destroyTerminalPresentations: () => {},
    closeRankingOverlay: () => {},
    closeExitOverlay: () => {},
    terminalOccurrence: 0,
    terminalBlocksSessionReplacement: () => false,
    // Notebook/title teardown owned by the same swap (closed menu, no
    // selection leak); the menu is shut for every extracted case.
    nativeMenu: {
      isOpen: () => false,
      snapshot: () => ({ open: false, tab: 0, leaf: false, choiceRef: false }),
    },
    menuRepaintWanted: null,
    dialogueKeyOf: () => 'restored',
    trackKeyFor: () => 'fixture-bgm',
    ensureTrack: (_, token) => events.push({ audioToken: token }),
    syncChrome: () => events.push('sync'),
    buildInspector: () => events.push('inspect'),
    notify: (message) => messages.push(message),
    Date: { now: () => 100000 },
    performance: { now: () => 100000 },
    gameTouchClock: () => 100000,
    minigameTimerStrip: () => null,
    renderGame: (token) => events.push({
      renderToken: token, remainingMs: c.timerRun.remainingMs, playtimeMs: c.playtimeMs,
    }),
    ...(mode === 'profile-error' ? {} : { profile }),
  });
  if (mode === 'profile-error') {
    Object.defineProperty(c.state.session, 'profile', {
      configurable: true,
      get() { throw new Error('fixture profile rejected'); },
    });
  }
  const snapBefore = JSON.stringify({
    screen: c.screen,
    request: c.request,
    timer: c.timerRun,
    playtime: c.playtimeMs,
    lastPlaytimeTick: c.lastPlaytimeTick,
    buttons: [c.titleBtn, c.startBtn, c.newcycleBtn, c.pauseBtn],
  });
  reading = true;
  try {
    c.loadFromSlot('manual:0');
  } finally {
    reading = false;
  }
  return {
    c, events, messages, rawBefore, snapBefore, original,
    rawAfter: [...data.entries()],
    dispose: () => disposeRop1HostContext(c),
  };
}

for (const screen of ['title', 'game']) {
  for (const mode of ['success', 'corrupt', 'unreadable', 'profile-error']) {
    test(`load seam ${screen}/${mode}`, async () => {
      const result = await runCase(screen, mode);
      const { c, events, messages, rawBefore, snapBefore, original, rawAfter } = result;
      try {
        assert.deepEqual(rawAfter, rawBefore, 'load must never rewrite stored bytes');
        if (mode === 'success') {
          assert.notEqual(c.session, original, 'session must commit');
          assert.equal(c.screen, 'game', 'screen must commit to game');
          assert.equal(events.filter((item) => item === 'generation').length, 1, 'exactly one new generation');
          assert.equal(c.timerRun.remainingMs, 123456, 'restored paused timer');
          assert.equal(c.timerRun.running, false, 'restored timer installs paused');
          assert.equal(c.playtimeMs, 7890, 'restored playtime');
          const live = c.session.exportProfile();
          assert.deepEqual(live.options, profile.options, 'current options preserved');
          assert.deepEqual(live.endings, profile.endings, 'current endings preserved');
          assert.equal(c.session.characterData?.profileOfRow, characterData.profileOfRow, 'characterData callback identity');
          assert.equal(c.session.characterData?.profileName, characterData.profileName, 'characterData callback identity');
          const renders = events.filter((item) => item?.renderToken !== undefined);
          assert.equal(renders.length, 1, 'one initial paint');
          assert.equal(renders[0].renderToken, c.request, 'paint uses committed owner');
          assert.equal(renders[0].remainingMs, 123456, 'initial paint sees restored clock');
          // S15-V01 (round 28): a successful pack-1 Continue (LoadFrame_Process
          // 0x4d774 loader 6 -> GameData_LoadGame -> onMsgLoadMap) shows and
          // emits no message, so no status notice is committed here.
          assert.ok(!messages.some((item) => item.startsWith('불러오기 완료.')), 'no success notice on Continue');
        } else {
          // Approved ROP1-B56 replaces the GameData_LoadGame 0x3be20
          // opening fallback with a retryable failure before host commit.
          const after = JSON.stringify({
            screen: c.screen,
            request: c.request,
            timer: c.timerRun,
            playtime: c.playtimeMs,
            lastPlaytimeTick: c.lastPlaytimeTick,
            buttons: [c.titleBtn, c.startBtn, c.newcycleBtn, c.pauseBtn],
          });
          assert.equal(after, snapBefore, 'failed loads must not mutate live state');
          assert.equal(c.session, original, 'failed loads must keep the live session');
          assert.deepEqual(events, mode === 'profile-error' ? [] : ['validate-load'], 'only validation may run before failure');
          assert.ok(messages.some((item) => item.startsWith('불러오기 실패:')), 'failure must be reported');
          assert.ok(!messages.some((item) => item.startsWith('불러오기 완료.')), 'no success notice for a failed load');
        }
      } finally {
        result.dispose();
      }
    });
  }
}
