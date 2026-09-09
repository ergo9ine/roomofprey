import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { getSwitchEvent, setSwitchEvent } from '../src/game/state.js';
import { createNativeMenu } from '../src/ui/native-menu.js';
import { canSaveAt, saveGame, QUICK_SLOT } from '../src/storage/saves.js';
import { hostContext } from './helpers/s07-host.js';

const readJson = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const mapsJson = readJson('../public/assets/maps.json');
const spritesJson = readJson('../public/assets/sprites.json');
const manifest = readJson('../public/assets/manifest.json');
const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name?.startsWith('mt/_IMG_M_')) continue;
  const image = manifest.images.find(img => img.id === record.imageIds[0]);
  if (image) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: image.width, h: image.height };
}

function idle(session) {
  for (let i = 0; i < 2000; i++) {
    session.drainEffects();
    assert.equal(session.error, null);
    if (session.wait === null) return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else { session.tick(); session.didRender(); }
  }
  assert.fail('shipped map17 entry did not reach idle');
}

// GameFrame_KeyProcess 0x3d784, GameFrame_TimerPause 0x3d0cc, GameData_SaveGame 0x3be64.
// APK allowed saving in QuitMenu after gas expiry, saving negative remaining time
// which permanently disabled the gas timer on continue.
// Approved ROP1-B73 (S18-V02): Port refuses notebook save when gas timer is expired.
test('ROP1-B73: quitMenuSave rejects save when gas timer has expired', async () => {
  let wall = 1000;
  const notices = [];
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  setSwitchEvent(session.game, 71, 1); setSwitchEvent(session.game, 72, 1);
  session.loadMap(17);
  idle(session);

  const data = new Map();
  const storage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  };
  const menu = createNativeMenu();
  const c = hostContext([
    'startTimer', 'stopTimer', 'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
    'timerRemainingMs', 'commitNativeMenuOpen', 'quitMenuSave', 'processNativeQuitSaveRender',
  ], {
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
    fingerprint: 's18-b73-test', QUICK_SLOT, canSaveAt, saveGame,
    menuUiText: (_id, fallback) => fallback, mapTitleText: () => null,
    resetOverviewPresentation() {}, syncChrome() {}, requestMenuPaint() {},
    notify: text => notices.push(text),
    terminalBlocksSessionReplacement: () => false, quickSaveOwnsInput: () => false,
  });

  c.startTimer(10, 1);
  wall = 601001; // Past 10-minute (600,000ms) timer
  c.commitNativeMenuOpen(4, false, false);
  c.secondary = { kind: 'quit', owner: {} };

  assert.ok(c.timerRemainingMs(true) <= 0, 'timer must be expired');
  await c.quitMenuSave();

  assert.equal(data.size, 0, 'expired timer must not write a save to storage');
  assert.equal(c.pendingNativeQuitSave, null, 'quitMenuSave must not stage a save');
  assert.ok(
    notices.some(n => n.includes('만료')),
    `must notify that save is rejected due to expiration, got: ${JSON.stringify(notices)}`,
  );
});

test('ROP1-B73: quitMenuSave still permits save when gas timer has remaining time', async () => {
  let wall = 1000;
  const notices = [];
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  setSwitchEvent(session.game, 71, 1); setSwitchEvent(session.game, 72, 1);
  session.loadMap(17);
  idle(session);

  const data = new Map();
  const storage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  };
  const menu = createNativeMenu();
  const c = hostContext([
    'startTimer', 'stopTimer', 'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
    'timerRemainingMs', 'commitNativeMenuOpen', 'quitMenuSave', 'processNativeQuitSaveRender',
  ], {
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
    fingerprint: 's18-b73-test', QUICK_SLOT, canSaveAt, saveGame,
    menuUiText: (_id, fallback) => fallback, mapTitleText: () => null,
    resetOverviewPresentation() {}, syncChrome() {}, requestMenuPaint() {},
    notify: text => notices.push(text),
    terminalBlocksSessionReplacement: () => false, quickSaveOwnsInput: () => false,
  });

  c.startTimer(10, 1);
  wall = 300000; // 5 minutes remaining
  c.commitNativeMenuOpen(4, false, false);
  c.secondary = { kind: 'quit', owner: {} };

  assert.ok(c.timerRemainingMs(true) > 0, 'timer must have remaining time');
  await c.quitMenuSave();

  assert.ok(c.pendingNativeQuitSave != null, 'quitMenuSave must stage a save when unexpired');
});
