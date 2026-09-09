import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { GameSession } from '../../src/game/vm.js';
import { NativeCursorInput, isRoomIdle, resolveSceneLayout, resetUseActor, cycleUseItem } from '../../src/game/player-actions.js';
import { describeCursor } from '../../src/render/native-cursor.js';
import { createNativeMenu } from '../../src/ui/native-menu.js';
import { isUnconfirmedChoiceSnapshot, shortMenuLeafFor } from '../../src/game/native-choice-host.js';
import { installHostInputState, loadFunctions } from './host-input-source.js';

const spriteData = JSON.parse(readFileSync(new URL('../../public/assets/sprites.json', import.meta.url), 'utf8'));

// Real app input owners and real VM, with rendering/audio/browser scheduling
// replaced by explicit calls. No earlier audit harness or evidence is loaded.
export function makeS05Host({
  w = 350, h = 206, pack = 1, script = '', strings = [], events = {},
  map = null, imageDimensions = null, realTimer = false, hud = false,
} = {}) {
  // Extra event chunks: events = { [conditionId]: functionHex }. Each event
  // gets its own function chunk (2 + index) and a condition chunk that
  // references it, so a test can dispatch a real scripted wait later.
  const eventEntries = Object.entries(events).map(([id, hex]) => ({ id: Number(id), hex }));
  const eventFunctions = eventEntries.map((event, index) => ({ id: 2 + index, hex: event.hex }));
  const eventConditions = eventEntries.map((event, index) => ({
    id: event.id, hex: (2 + index).toString(16).padStart(2, '0'),
  }));
  const room = map ?? { id: 900, imageId: 0,
    sprites: [], doors: [], conditions: { chunks: [{ id: 0, hex: script ? '01' : '' }, ...eventConditions] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: script }, ...eventFunctions] }, strings: { entries: strings } };
  const dims = imageDimensions ?? { 0: { w, h } };
  const session = new GameSession({ mapsJson: { maps: [room] },
    spritesJson: spriteData, imageDimensions: dims });
  if (map) session.loadMap(room.id);
  else session.enterMap(900);
  session.drainEffects();
  session.gamePack = { ...session.gamePack, id: pack };
  const noop = () => {};
  const paints = [];
  const menu = createNativeMenu();
  const minimapOpen = { value: false, plans: [] };
  const c = vm.createContext({ session, screen: 'game', request: 7,
    nativeMenu: menu, nativeCursorOwner: null, choiceOwner: null,
    NativeCursorInput, isRoomIdle, isUnconfirmedChoiceSnapshot, shortMenuLeafFor, resolveSceneLayout, describeCursor,
    maps: session.mapsById, sprites: new Map(spriteData.sprites.map(s => [s.name, s])), imageDimensions: dims,
    gate: { isCurrent: token => token === c.request }, paintOwner: { busy: () => false },
    paused: false, halt: null, mg: null, secondary: null,
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    terminalOwnsCanvas: () => false, hasTypedTerminalPending: () => false,
    minimapController: {
      isOpen: () => minimapOpen.value,
      open: plan => { minimapOpen.value = true; minimapOpen.plans.push(plan); return true; },
      repaint: () => true,
    },
    pendingNativeMenuOpen: null, pendingNativeQuickSave: null, pendingRoomTimerResume: null,
    pendingCheckpointPlaytimeResume: null, pendingQuickSaveIsCurrent: () => false,
    pendingOverviewMenuPoint: null, pendingItemMenuPoint: null, pendingCharSelPoint: null,
    pendingActions: [], retainedNativePlaytimePaused: false, timerRun: { running: true, remainingMs: 10000 },
    lastMenuTick: 0, lastPlaytimeTick: 0, gameTouchClock: () => 1000,
    menuRepaintWanted: null, lastPanelSig: null, armedCombineSlot: null, transferDraft: null,
    armedUseSlot: null, useCursorArmed: false, catalogs: {},
    canSaveAt: () => ({ ok: true }), quickSaveState: null, quickSaveGen: 0,
    quickSavePaint: { gen: 0, seq: 0, phase: 0 }, QUICK_SLOT: 'quick',
    QUICKSAVE_PHASE_SAVING_OPEN: 'saving-open',
    stampQuickSavePaint: noop, hideFrameError: noop, playtimeMs: 0,
    runAction: (_name, action) => action(),
    resetUseActor, cycleUseItem, inspectItem: () => ({ name: 'item' }),
    reportError: error => { throw error; },
    resetOverviewPresentation: noop, syncChrome: noop, unlockAudio: noop,
    // gameStep's Pack-1 room-return arm (retired event) calls
    // audioOwner.markNativeRoomReturn; the production module owner is not
    // part of the extracted input surface, so a silent stub stands in.
    audioOwner: {
      markNativeRoomReturn: noop, snapshot: () => ({ nativeRoomKey: null }),
      deferBgmToRender: noop, resetSession: noop, stopBgm: noop, setVolume: noop,
      setMuted: noop, resumeAudio: noop, markRoomTransition: noop, playSfx: noop,
      finishBgmRender: noop,
    },
    requestMenuPaint: noop, notify: noop, serviceNativeMapBgm: noop,
    consumeNativeChoicePoint: noop, processEffects: noop,
    gameFrame: 0, lastSnap: session.snapshot(), lastMapId: room.id,
    lastDialogueKey: null, dialogueKeyOf: () => null, portraits: { reset: noop },
    syncPlacedBank: noop, ensureTrack: noop, trackKeyFor: () => null,
    closeNativeMenuSilent: noop, hitTest: () => null, eligibleRoomEdge: () => 0,
    useTransferredItemOn: noop, tryRoomEdge: noop,
    renderGame: (...args) => { paints.push(args); },
    pauseWithBoundary: error => { throw error; },
    syncChoiceOwner: () => c.choiceOwner,
    pauseTimer: () => { c.timerRun = { ...c.timerRun, running: false }; },
    resumeTimer: () => { c.timerRun = { ...c.timerRun, running: true }; },
  });
  installHostInputState(c);
  const names = ['currentNativeCursorOwner', 'openNativeMenu', 'commitNativeMenuOpen',
    'confirmAt', 'advanceInput', 'processNativeCursorInput', 'releaseNativeRoomKey', 'gameStep',
    'nativeCursorPaintReceipt', 'finishNativeCursorPaint', 'shouldPauseTimerOnConfirm',
    'consumeEntryEffects', 'tapUsesItem', 'syncNativeCursorMovementMode'];
  if (realTimer) names.push('pauseTimer', 'resumeTimer', 'shouldResumeTimer');
  if (hud) names.push('dispatchHudAction', 'toggleMinimap', 'requestQuickSave', 'saveToSlot',
    'resetActorAction', 'cycleItemAction', 'minimapToggleDecision', 'keyContextAllows',
    'openReferenceShortcut', 'queueNativeWorldPoint',
    'pendingQuickSaveIsCurrent', 'processQuickSaveOpen');
  loadFunctions(c, names);
  return { c, session, menu, paints, minimapOpen,
    step() { return c.gameStep(c.request); },
    reserve() {
      session.moveCursorImmediate(250, 103, 'test');
      session.movePlayer(1, 0, { nativeKeyStep: 6 });
      return session.cursorCameraTarget;
    },
  };
}
