// Consolidated unit suite (1 source file): tests/unit/rop1/load-host-seam.test.js
import { trackNativeNotebookColor } from '../../../src/game/native-notebook-color.js';
import { isRoomIdle } from '../../../src/game/player-actions.js';
import { GameSession } from '../../../src/game/vm.js';
import { fingerprintOf, loadGame, saveGame } from '../../../src/storage/saves.js';
import { parse } from 'espree';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

/** Actual loadFromSlot/swapSession seam regressions: exact extracted host functions.
 *
 * Adapts `.analysis/opencode/native-load-host-independent-root-reference.mjs`
 * to worktree paths. Executes the real `loadFromSlot`/`swapSession` source
 * (espree-extracted from `src/app.js`) in a vm sandbox with real
 * load/core/corpus dependencies and isolated memory storage. Isolated
 * memory fixtures only; not a browser/ending proof.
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

function extractedHostFunctions() {
  const source = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  const names = new Set(['loadFromSlot', 'swapSession', 'enterGameChrome', 'nativeUseDataForSession', 'gameTouchClock']);
  return ast.body
    .filter((node) => node.type === 'FunctionDeclaration' && names.has(node.id.name))
    .map((node) => source.slice(...node.range))
    .join('\n');
}

const functions = extractedHostFunctions();

async function runCase(screen, mode) {
  const original = new GameSession(deps);
  original.startNewGame();
  driveIdle(original);
  const data = new Map();
  let readFailure = false;
  const storage = {
    getItem: (key) => {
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
  const events = [];
  const messages = [];
  const ctx = {
    Date: { now: () => 100000 },
    GameSession,
    trackNativeNotebookColor,
    screen,
    session: original,
    GAME_PACK: { id: 1 },
    retainedNativeUseData: [-1, -1, -1],
    request: 7,
    generation: 7,
    halt: null,
    paused: false,
    mg: null,
    INSPECT: true,
    localStorage: storage,
    mapsJsonRaw: mapsJson,
    spritesJsonRaw: spritesJson,
    imageDimensions,
    characterData,
    fingerprint,
    playtimeMs: 4500,
    lastPlaytimeTick: 42,
    lastTick: 31,
    timerRun: { running: true, endsAt: 1230000, remainingMs: 654321, minutes: 10 },
    timerExpired: false,
    titleBtn: { hidden: true },
    startBtn: { hidden: false },
    newcycleBtn: { hidden: false },
    pauseBtn: { hidden: true },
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
    paintOwner: { reset: () => events.push('paint-reset') },
    audioOwner: { resetSession: () => events.push('audio-reset') },
    minimapController: { forceClose: () => events.push('minimap-close') },
    // Quicksave/terminal owners stay shut for every extracted case here
    // (genuinely affected by the three-lane merge; behavior unchanged).
    quickSaveOwnsInput: () => false,
    quickSaveGen: 0,
    quickSaveState: null,
    destroyTerminalPresentations: () => {},
    closeRankingOverlay: () => {},
    closeExitOverlay: () => {},
    terminalOccurrence: 0,
    // Notebook/title teardown owned by the same swap (closed menu, no
    // selection leak); the menu is shut for every extracted case.
    nativeMenu: { isOpen: () => false },
    menuRepaintWanted: null,
    dialogueKeyOf: () => 'restored',
    trackKeyFor: () => 'fixture-bgm',
    ensureTrack: (_, token) => events.push({ audioToken: token }),
    syncChrome: () => events.push('sync'),
    buildInspector: () => events.push('inspect'),
    notify: (message) => messages.push(message),
    currentProfile: () => {
      if (mode === 'profile-error') throw new Error('fixture profile rejected');
      return profile;
    },
  };
  ctx.gate = {
    issue: () => { events.push('generation'); ctx.generation += 1; return ctx.generation; },
    isCurrent: (token) => token === ctx.generation,
  };
  ctx.destroyMinigame = () => { events.push('destroy-mini'); ctx.mg = null; };
  ctx.closeNativeMenuSilent = () => { events.push('close-menu'); };
  ctx.closeTitleMenuSilent = () => { events.push('close-title'); };
  ctx.stopTimer = () => {
    events.push('stop-timer');
    ctx.timerRun = { running: false, endsAt: 0, remainingMs: 0, minutes: 0 };
  };
  ctx.renderGame = (token) => events.push({
    renderToken: token, remainingMs: ctx.timerRun.remainingMs, playtimeMs: ctx.playtimeMs,
  });
  ctx.loadGame = (...args) => { events.push('validate-load'); return loadGame(...args); };
  const snapBefore = JSON.stringify({
    screen: ctx.screen,
    request: ctx.request,
    timer: ctx.timerRun,
    playtime: ctx.playtimeMs,
    lastPlaytimeTick: ctx.lastPlaytimeTick,
    buttons: [ctx.titleBtn, ctx.startBtn, ctx.newcycleBtn, ctx.pauseBtn],
  });
  vm.createContext(ctx);
  vm.runInContext(functions, ctx);
  vm.runInContext("loadFromSlot('manual:0')", ctx);
  return {
    ctx, events, messages, rawBefore, snapBefore, original,
    rawAfter: [...data.entries()],
  };
}

for (const screen of ['title', 'game']) {
  for (const mode of ['success', 'corrupt', 'unreadable', 'profile-error']) {
    test(`load seam ${screen}/${mode}`, () => {
      return runCase(screen, mode).then(({ ctx, events, messages, rawBefore, snapBefore, original, rawAfter }) => {
        assert.deepEqual(rawAfter, rawBefore, 'load must never rewrite stored bytes');
        if (mode === 'success') {
          assert.notEqual(ctx.session, original, 'session must commit');
          assert.equal(ctx.screen, 'game', 'screen must commit to game');
          assert.equal(events.filter((item) => item === 'generation').length, 1, 'exactly one new generation');
          assert.equal(ctx.timerRun.remainingMs, 123456, 'restored paused timer');
          assert.equal(ctx.timerRun.running, false, 'restored timer installs paused');
          assert.equal(ctx.playtimeMs, 7890, 'restored playtime');
          const live = ctx.session.exportProfile();
          assert.deepEqual(live.options, profile.options, 'current options preserved');
          assert.deepEqual(live.endings, profile.endings, 'current endings preserved');
          assert.equal(ctx.session.characterData?.profileOfRow, characterData.profileOfRow, 'characterData callback identity');
          assert.equal(ctx.session.characterData?.profileName, characterData.profileName, 'characterData callback identity');
          const renders = events.filter((item) => item?.renderToken !== undefined);
          assert.equal(renders.length, 1, 'one initial paint');
          assert.equal(renders[0].renderToken, ctx.request, 'paint uses committed owner');
          assert.equal(renders[0].remainingMs, 123456, 'initial paint sees restored clock');
          // S15-V01 (round 28): a successful pack-1 Continue (LoadFrame_Process
          // 0x4d774 loader 6 -> GameData_LoadGame -> onMsgLoadMap) shows and
          // emits no message, so no status notice is committed here.
          assert.ok(!messages.some((item) => item.startsWith('불러오기 완료.')), 'no success notice on Continue');
        } else {
          // Approved ROP1-B56 replaces the GameData_LoadGame 0x3be20
          // opening fallback with a retryable failure before host commit.
          const after = JSON.stringify({
            screen: ctx.screen,
            request: ctx.request,
            timer: ctx.timerRun,
            playtime: ctx.playtimeMs,
            lastPlaytimeTick: ctx.lastPlaytimeTick,
            buttons: [ctx.titleBtn, ctx.startBtn, ctx.newcycleBtn, ctx.pauseBtn],
          });
          assert.equal(after, snapBefore, 'failed loads must not mutate live state');
          assert.equal(ctx.session, original, 'failed loads must keep the live session');
          assert.deepEqual(events, mode === 'profile-error' ? [] : ['validate-load'], 'only validation may run before failure');
          assert.ok(messages.some((item) => item.startsWith('불러오기 실패:')), 'failure must be reported');
          assert.ok(!messages.some((item) => item.startsWith('불러오기 완료.')), 'no success notice for a failed load');
        }
      });
    });
  }
}
