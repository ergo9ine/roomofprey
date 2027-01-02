import fs from 'node:fs';
import { GameSession } from '../../src/packs/rop1/application/vm.js';
import { insertItem, setSwitchChar } from '../../src/platform/classic/state.js';
import { loadCatalogs, getProfileName } from '../../src/resources/catalogs.js';
import { pickUseSlot, inspectItem, openTransferSlot, transferItemTo, clearMenuTuple } from '../../src/packs/rop1/application/player-actions.js';
import * as menus from '../../src/packs/rop1/presentation/ui/native-menu.js';
import { isNativeActivatableTarget } from '../../src/packs/rop1/presentation/ui/native-title-menu.js';
import { createRop1HostContext } from './rop1-host-test-harness.js';

const json = name => JSON.parse(fs.readFileSync(new URL(`../../public/assets/${name}.json`, import.meta.url), 'utf8'));
const mapsJson = json('maps'), spritesJson = json('sprites'), catalogs = loadCatalogs(json('catalogs'));
const noop = () => {};

/**
 * Bind the live fixture menu to the same cell every owner lookup reads:
 * `c.nativeMenu`, `c.api.nativeMenu` and `c.ports.nativeMenu`.
 * @param {any} c
 * @param {any} menu
 * @returns {void}
 */
function bindMenus(c, menu) {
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
 * Real Pack-1 inventory fixture over the modular host stack. The production
 * keyboard router (`c.handleDocumentKeyDown`) drives the real native menu and
 * item-menu effects; only the browser/audio/paint facades are inert.
 * @param {{ pack?: number, item?: number, focused?: boolean, recipients?: any[] }} [options]
 * @returns {any}
 */
export function inventoryHost({ pack = 1, item = 0, focused = false,
  recipients = [{ row: 0, profile: 0 }, { row: 2, profile: 1 }] } = {}) {
  const session = new GameSession({ mapsJson, spritesJson });
  insertItem(session.game, item);
  setSwitchChar(session.game, 0, 1);
  setSwitchChar(session.game, 2, 1);
  // Only the host's owning-pack guard varies; the VM remains pack 1.
  const effects = [], notices = [], roomKeys = [];
  const target = focused ? { tagName: 'BUTTON', isConnected: true } : null;
  const doc = { activeElement: target, addEventListener: noop, removeEventListener: noop };
  const menu = menus.createNativeMenu({
    isPack1: () => pack === 1, getSnapshot: () => session.snapshot(),
    getTransferRecipients: () => recipients,
    transferDraft: () => host.current?.transferDraft ?? null,
    allowIngredientReselect: () => pack === 1,
  });
  const host = { current: null };
  const gate = {
    generation: 7,
    issue() { this.generation += 1; return this.generation; },
    current() { return this.generation; },
    isCurrent: token => token === host.current?.request,
  };
  const minimapController = { isOpen: () => false, repaint: () => false };
  const c = createRop1HostContext({
    GAME_PACK: { id: pack },
    gate,
    session,
    screen: 'game',
    request: 7,
    catalogs,
    doc,
    performance: { now: () => 1000 },
    Date: { now: () => 1000 },
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    api: { minimapController },
    nativeMenuLayer: { querySelector: () => null, setAttribute: noop },
    timerRun: { running: false, remainingMs: 0 },
    lastMenuTick: 1000,
    gameTickMs: 55,
    MENU_CADENCE_MS: 50,
    lastSnap: session.snapshot(),
    lastPanelSig: null,
    halt: null,
    paused: false,
    mg: null,
    secondary: null,
    transferDraft: null,
    menuAcquireQueue: [],
    menuAcquireGen: 0,
    pendingActions: [],
    menuRepaintWanted: null,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingOverviewMenuPoint: null,
    pendingItemMenuPoint: null,
    pendingCharSelPoint: null,
    admittedItemMenuRender: null,
    admittedCharSelRender: null,
    armedUseSlot: null,
    armedCombineSlot: null,
    useCursorArmed: false,
    MENU_ACTION_ALLOW: new Set(['use-select', 'transfer', 'char-select', 'combine', 'disassemble']),
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 },
    pack1InputLive: () => true,
    nativeTitleReturnOwnsInput: () => false,
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    isOrdinaryPopupAckEvent: () => false,
    isRoomIdle: () => true,
    keyContextAllows: () => true,
    isNativeActivatableTarget,
    pickUseSlot, inspectItem, openTransferSlot, transferItemTo, clearMenuTuple, getProfileName,
    notify: value => notices.push(value), syncChrome: noop, unlockAudio: noop,
    closeSecondary: () => { c.secondary = null; }, focusCanvas: noop,
    audioOwner: { markNativeRoomReturn: noop },
    renderer: { invalidate: noop },
    // Approved ROP1-B70 (S18-08): closeNativeMenu samples the pack-1 playtime clock.
    gameTouchClock: () => 1000,
    retireAcquireMount: noop,
    menuUiText: (_id, fallback) => fallback,
    menuTransferDisabled: () => false,
    OpeningHaltError: class extends Error {},
    GameHaltError: class extends Error {},
    pauseWithBoundary: error => { throw error; },
    playerKeyInput: (...args) => roomKeys.push(args),
    cursorHoldState: { dir: null, startTime: 0, lastTime: 0 },
    moveSessionCursor: (...args) => roomKeys.push(args),
  });
  host.current = c;
  bindMenus(c, menu);
  bindDocument(c);
  c.ports.minimapController = minimapController;
  c.paintOwner = c.createPaintOwner();
  c.isEditingTarget = c.isEditableKeyTarget;
  const handle = c.handleMenuEffect;
  c.handleMenuEffect = (...args) => { effects.push(args[0]); return handle(...args); };
  menu.open(0); menu.confirm();
  return { c, menu, session, effects, notices, roomKeys, send(key, repeat = false, extra = {}) {
    const event = { key, code: /^\d$/.test(key) ? `Digit${key}` : key === ' ' ? 'Space' : key,
      repeat, target: c.doc.activeElement, cancelable: true,
      preventDefault() { this.defaultPrevented = true; }, ...extra };
    c.handleDocumentKeyDown(event);
    return event;
  } };
}
