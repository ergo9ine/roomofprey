import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { getSwitchEvent, setSwitchEvent } from '../src/game/state.js';
import { createNativeMenu } from '../src/ui/native-menu.js';
import { canSaveAt, loadGame, saveGame, peekSave, QUICK_SLOT } from '../src/storage/saves.js';
import { hostContext } from './helpers/s07-host.js';
import { nativeS18R3 } from './helpers/s18-r3-native.js';

// GameFrame_KeyProcess 0x3d8f8 pauses before notebook entry at0x3d924.
// QuitMenu_Render 0x5bbe4 runs ProcessSave, then its notebook backdrop
// (0x3b07c ->0x3afe0) without a gas-expiry draw. SaveGame0x3bf64/70
// writes limit-bank as signed64; loadTimer0x3d190..1b0 ignores negatives.
test('S18-V02: ARM notebook saves an overdue signed remainder and reloads with a disabled clock', () => {
  assert.deepEqual(nativeS18R3('zero_notebook'), {
    order: ['notebook', 'save'], bank: 600001, saved: -1,
    savedHex: 'ffffffffffffffff', loadedLimit: 0, loadedBank: 0,
  });
});

const readJson = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const mapsJson = readJson('../public/assets/maps.json');
const spritesJson = readJson('../public/assets/sprites.json');
const manifest = readJson('../public/assets/manifest.json');
const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name?.startsWith('mt/_IMG_M_')) continue;
  const image = manifest.images.find(image => image.id === record.imageIds[0]);
  if (image) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: image.width, h: image.height };
}

function idle(session) {
  const effects = [];
  for (let i = 0; i < 2000; i++) {
    effects.push(...session.drainEffects());
    assert.equal(session.error, null);
    if (session.wait === null) return effects;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else { session.tick(); session.didRender(); }
  }
  assert.fail('shipped map17 entry did not reach idle');
}

test('S18-V02: real notebook save, title boundary and Continue retain map17 without rearming gas', async () => {
  let wall = 1000;
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  // Shipped map17 C0 takes its already-started gas branch with bit72 set;
  // re-entry runs F3, whose shipped bytes contain no timer-on instruction.
  setSwitchEvent(session.game, 71, 1); setSwitchEvent(session.game, 72, 1);
  session.loadMap(17); idle(session);
  session.execute({ id: 0, pc: 0 }, { opcode: 22, offset: 0, operands: Uint8Array.of(10) });
  session.drainEffects();
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  const menu = createNativeMenu();
  const c = hostContext(['startTimer', 'stopTimer', 'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
    'timerRemainingMs', 'commitNativeMenuOpen', 'quitMenuSave', 'processNativeQuitSaveRender', 'loadFromSlot'], {
    GAME_PACK: { id: 1 }, screen: 'game', session, request: 1, Date: { now: () => wall },
    gameTouchClock: () => wall, gate: { isCurrent: token => token === c.request },
    nativeMenu: menu, minimapController: { isOpen: () => false },
    timerRun: { running: false, minutes: 0, remainingMs: 0 }, timerExpired: false,
    secondary: null, paused: false, mg: null, halt: null, choiceOwner: null,
    pendingNativeQuitSave: null, pendingNativeMenuOpen: null, pendingNativeQuickSave: null,
    pendingRoomTimerResume: null, armedCombineSlot: null, transferDraft: null,
    pendingOverviewMenuPoint: null, pendingItemMenuPoint: null, pendingCharSelPoint: null,
    retainedNativePlaytimePaused: false, lastPlaytimeTick: 1000, playtimeMs: 0,
    lastMenuTick: 0, menuRepaintWanted: null, lastPanelSig: null, quitSaveGen: 0,
    menuPaintIdentity: { epoch: 0, rev: 0, seq: 0 }, localStorage: storage,
    fingerprint: 's18-zero-save', QUICK_SLOT, canSaveAt, saveGame, loadGame,
    menuUiText: (_id, fallback) => fallback, mapTitleText: () => null,
    resetOverviewPresentation() {}, syncChrome() {}, requestMenuPaint() {}, notify() {},
    terminalBlocksSessionReplacement: () => false, quickSaveOwnsInput: () => false,
    currentProfile: () => session.profile, nativeUseDataForSession: () => undefined,
    mapsJsonRaw: mapsJson, spritesJsonRaw: spritesJson, imageDimensions, characterData: undefined,
    titleBtn: {}, startBtn: {}, newcycleBtn: {}, pauseBtn: {},
    swapSession(next) { c.session = next; c.request++; }, gameStep() {},
  });
  c.startTimer(10, 1); wall = 601001;
  c.commitNativeMenuOpen(4, false, false);
  assert.equal(menu.confirm().effect, 'open-saves-fallback');
  c.secondary = { kind: 'quit', owner: {} };
  assert.equal(c.timerRun.paintRemainingMs, -1);
  assert.equal(c.timerRun.bankedElapsedMs, 600001);
  assert.equal(c.timerRun.expiredWhilePaused, true);
  await c.quitMenuSave();
  assert.equal(c.pendingNativeQuitSave, null, 'Approved ROP1-B73: quitMenuSave rejects save after expiry');
  assert.equal(data.size, 0);

  // When a saved slot has 0 remaining timer ms (e.g. from existing save or migration), loadFromSlot restores unarmed:
  saveGame(storage, QUICK_SLOT, c.session, { fingerprint: c.fingerprint, timerRemainingMs: 0 });
  assert.equal(peekSave(storage, QUICK_SLOT, { fingerprint: c.fingerprint }).envelope.checkpoint.timerRemainingMs, 0);
  menu.close(); c.secondary = null; c.screen = 'title'; c.stopTimer();
  await c.loadFromSlot(QUICK_SLOT);
  assert.equal(c.session.mapId, 17);
  assert.equal(getSwitchEvent(c.session.game, 72), 1);
  assert.equal(idle(c.session).some(effect => /timer/i.test(effect.type)), false);
  assert.equal(c.timerRun.minutes, 0); assert.equal(c.timerRun.remainingMs, 0);
  wall += 600000; c.resumeTimer();
  assert.equal(c.timerRun.running, false);
  assert.equal(c.timerExpired, false);
});
