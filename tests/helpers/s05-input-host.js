import { readFileSync } from 'node:fs';
import { GameSession } from '../../src/packs/rop1/application/vm.js';
import { createNativeMenu } from '../../src/packs/rop1/presentation/ui/native-menu.js';
import { createRop1HostContext } from './rop1-host-test-harness.js';

const spriteData = JSON.parse(readFileSync(new URL('../../public/assets/sprites.json', import.meta.url), 'utf8'));

const NOOP = () => {};

/** Minimal mouse-action facades the production lanes resolve through `c.api`. */
const AUDIO_OWNER_STUB = {
  markNativeRoomReturn: NOOP, snapshot: () => ({ nativeRoomKey: null }),
  deferBgmToRender: NOOP, resetSession: NOOP, stopBgm: NOOP, setVolume: NOOP,
  setMuted: NOOP, resumeAudio: NOOP, markRoomTransition: NOOP, playSfx: NOOP,
  finishBgmRender: NOOP,
};

/**
 * Live fixture overrides shared by the input/touch/minimap hosts. Every name
 * here is a host seam (not one of the extracted input owners): rendering,
 * audio, paint requests and clock/policy facades stay inert so the real lane
 * logic runs without a browser.
 * @param {{ current: any }} host live host holder (for closure-backed seams)
 * @param {any[]} paints recorded renderGame argument tuples
 * @returns {Record<string, any>}
 */
function fixtureOverrides(host, paints) {
  return {
    renderGame: (...args) => { paints.push(args); },
    pauseWithBoundary: error => { throw error; },
    reportError: error => { throw error; },
    audioOwner: AUDIO_OWNER_STUB,
    syncChrome: NOOP,
    unlockAudio: NOOP,
    requestMenuPaint: NOOP,
    notify: NOOP,
    serviceNativeMapBgm: NOOP,
    processEffects: NOOP,
    syncPlacedBank: NOOP,
    ensureTrack: NOOP,
    trackKeyFor: () => null,
    dialogueKeyOf: () => null,
    syncChoiceOwner: () => host.current?.choiceOwner ?? null,
    resetOverviewPresentation: NOOP,
    hideFrameError: NOOP,
    stampQuickSavePaint: NOOP,
    closeNativeMenuSilent: NOOP,
    hitTest: () => null,
    eligibleRoomEdge: () => 0,
    useTransferredItemOn: NOOP,
    tryRoomEdge: NOOP,
    runAction: (_name, action) => action(),
  };
}

/** Single live cell shared by `c.nativeMenu`, `c.api.nativeMenu` and `ports.nativeMenu`. */
function bindFixtureMenu(c, menu) {
  const cell = { current: menu };
  for (const target of [c.ports]) {
    if (!target || typeof target !== 'object') continue;
    Object.defineProperty(target, 'nativeMenu', {
      configurable: true,
      enumerable: true,
      get: () => cell.current,
      set: value => { cell.current = value; },
    });
  }
  Object.defineProperty(c, 'nativeMenu', {
    configurable: true,
    enumerable: true,
    get: () => cell.current,
    set: value => { cell.current = value; },
  });
  if (c.api && typeof c.api === 'object') c.api.nativeMenu = () => cell.current;
  return cell;
}

/** Keep a live `document` alias over the lane-visible `c.doc` seam. */
function bindDocument(c) {
  Object.defineProperty(c, 'document', {
    configurable: true,
    enumerable: true,
    get: () => c.doc,
    set: value => { c.doc = value; },
  });
}

/**
 * Real Pack-1 input/host fixture: the real VM session plus the real modular
 * input/process owners (`currentNativeCursorOwner`, `gameStep`, `confirmAt`,
 * `advanceInput`, the HUD/minimap actions, ...) installed by
 * `createRop1HostContext`. Rendering, audio and browser scheduling are inert;
 * state-only seams stay live so a test can override them per case.
 * @param {any} [options]
 * @returns {any}
 */
export function makeS05Host({
  w = 350, h = 206, pack = 1, script = '', strings = [], events = {},
  map = null, imageDimensions = null, realTimer = false,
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

  const paints = [];
  const menu = createNativeMenu();
  const minimapOpen = { value: false, plans: [] };
  const minimapController = {
    isOpen: () => minimapOpen.value,
    open: plan => { minimapOpen.value = true; minimapOpen.plans.push(plan); return true; },
    toggle: () => { minimapOpen.value = !minimapOpen.value; return minimapOpen.value; },
    close: () => { minimapOpen.value = false; return true; },
    repaint: () => true,
    getPlan: () => minimapOpen.plans.at(-1) ?? null,
  };
  const host = { current: null };
  const gate = {
    generation: 7,
    issue() { this.generation += 1; return this.generation; },
    current() { return this.generation; },
    isCurrent(token) { return token === host.current?.request; },
  };
  const pauseTimer = () => { if (host.current) host.current.timerRun = { ...host.current.timerRun, running: false }; };
  const resumeTimer = () => { if (host.current) host.current.timerRun = { ...host.current.timerRun, running: true }; };
  const c = createRop1HostContext({
    GAME_PACK: { id: pack },
    gate,
    token: 7,
    performance: { now: () => 1000 },
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    session,
    screen: 'game',
    request: 7,
    maps: session.mapsById,
    sprites: new Map(spriteData.sprites.map(entry => [entry.name, entry])),
    imageDimensions: dims,
    api: { minimapController },
    timerRun: { running: true, remainingMs: 10000 },
    lastMenuTick: 0,
    lastPlaytimeTick: 0,
    playtimeMs: 0,
    gameFrame: 0,
    lastSnap: session.snapshot(),
    lastMapId: room.id,
    lastDialogueKey: null,
    paused: false,
    halt: null,
    mg: null,
    secondary: null,
    nativeCursorOwner: null,
    choiceOwner: null,
    pendingActions: [],
    retainedNativePlaytimePaused: false,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingRoomTimerResume: null,
    pendingCheckpointPlaytimeResume: null,
    pendingOverviewMenuPoint: null,
    pendingItemMenuPoint: null,
    pendingCharSelPoint: null,
    menuRepaintWanted: null,
    lastPanelSig: null,
    armedCombineSlot: null,
    transferDraft: null,
    armedUseSlot: null,
    useCursorArmed: false,
    catalogs: {},
    canSaveAt: () => ({ ok: true }),
    quickSaveState: null,
    quickSaveGen: 0,
    quickSavePaint: { gen: 0, seq: 0, phase: 0 },
    QUICK_SLOT: 'quick',
    QUICKSAVE_PHASE_SAVING_OPEN: 'saving-open',
    ...fixtureOverrides(host, paints),
    // The historical fixture kept mock timer owners unless `realTimer` asked
    // for the production options-saves pause/resume pair.
    ...(realTimer ? {} : { pauseTimer, resumeTimer }),
  });
  host.current = c;
  // The live menu cell is shared by every owner lookup (`c.nativeMenu`,
  // `c.api.nativeMenu`, `c.ports.nativeMenu`) so re-assignment stays visible.
  bindFixtureMenu(c, menu);
  bindDocument(c);
  c.ports.minimapController = minimapController;

  return {
    c,
    session,
    menu,
    paints,
    minimapOpen,
    step() { return c.gameStep(c.request); },
    reserve() {
      session.moveCursorImmediate(250, 103, 'test');
      session.movePlayer(1, 0, { nativeKeyStep: 6 });
      return session.cursorCameraTarget;
    },
  };
}
