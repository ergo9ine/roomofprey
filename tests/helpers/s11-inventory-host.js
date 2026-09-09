import fs from 'node:fs';
import vm from 'node:vm';
import { GameSession } from '../../src/game/vm.js';
import { insertItem, setSwitchChar } from '../../src/game/state.js';
import { loadCatalogs, getProfileName } from '../../src/resources/catalogs.js';
import { pickUseSlot, inspectItem, openTransferSlot, transferItemTo, clearMenuTuple } from '../../src/game/player-actions.js';
import * as menus from '../../src/ui/native-menu.js';
import { isNativeActivatableTarget } from '../../src/ui/native-title-menu.js';
import { fnSource, listenerSource } from './host-input-source.js';

const json = name => JSON.parse(fs.readFileSync(new URL(`../../public/assets/${name}.json`, import.meta.url), 'utf8'));
const mapsJson = json('maps'), spritesJson = json('sprites'), catalogs = loadCatalogs(json('catalogs'));
const noop = () => {};

export function inventoryHost({ pack = 1, item = 0, focused = false,
  recipients = [{ row: 0, profile: 0 }, { row: 2, profile: 1 }] } = {}) {
  const session = new GameSession({ mapsJson, spritesJson });
  insertItem(session.game, item);
  setSwitchChar(session.game, 0, 1);
  setSwitchChar(session.game, 2, 1);
  // Only the host's owning-pack guard varies; the VM remains pack 1.
  const c = vm.createContext({ ...menus, GAME_PACK: { id: pack }, session, catalogs });
  const effects = [], notices = [], roomKeys = [];
  const target = focused ? { tagName: 'BUTTON', isConnected: true } : null;
  const menu = menus.createNativeMenu({
    isPack1: () => pack === 1, getSnapshot: () => session.snapshot(),
    getTransferRecipients: () => recipients,
    transferDraft: () => c.transferDraft,
    allowIngredientReselect: () => pack === 1,
  });
  Object.assign(c, {
    nativeMenu: menu, screen: 'game', request: 7, halt: null, paused: false,
    mg: null, secondary: null, transferDraft: null, lastSnap: session.snapshot(),
    menuAcquireQueue: [], menuAcquireGen: 0, pendingActions: [], menuRepaintWanted: null,
    pendingNativeMenuOpen: null, pendingNativeQuickSave: null,
    pendingOverviewMenuPoint: null, pendingItemMenuPoint: null, pendingCharSelPoint: null,
    admittedItemMenuRender: null, admittedCharSelRender: null,
    armedUseSlot: null, armedCombineSlot: null, useCursorArmed: false,
    document: { activeElement: target },
    canvas: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }) },
    nativeMenuLayer: { querySelector: () => null, setAttribute: noop },
    gate: { isCurrent: value => value === c.request },
    MENU_ACTION_ALLOW: new Set(['use-select', 'transfer', 'char-select', 'combine', 'disassemble']),
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 },
    pack1InputLive: () => true, nativeTitleReturnOwnsInput: () => false,
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    terminalOwnsCanvas: () => false, hasTypedTerminalPending: () => false,
    minimapController: { isOpen: () => false },
    isOrdinaryPopupAckEvent: () => false, isRoomIdle: () => true,
    keyContextAllows: () => true, isNativeActivatableTarget,
    pickUseSlot, inspectItem, openTransferSlot, transferItemTo, clearMenuTuple, getProfileName,
    notify: value => notices.push(value), syncChrome: noop, unlockAudio: noop,
    closeSecondary: () => { c.secondary = null; }, focusCanvas: noop,
    audioOwner: { markNativeRoomReturn: noop },
    renderer: { invalidate: noop },
    timerRun: { running: false, remainingMs: 0 }, lastMenuTick: 1000,
    MENU_CADENCE_MS: 50, gameTickMs: 55, Date: { now: () => 1000 },
    // Approved ROP1-B70 (S18-08): closeNativeMenu samples the pack-1 playtime clock.
    gameTouchClock: () => 1000,
    lastPanelSig: null, retireAcquireMount: noop,
    menuUiText: (_id, fallback) => fallback, menuTransferDisabled: () => false,
    OpeningHaltError: class extends Error {}, GameHaltError: class extends Error {},
    pauseWithBoundary: error => { throw error; },
    playerKeyInput: (...args) => roomKeys.push(args),
    cursorHoldState: { dir: null, startTime: 0, lastTime: 0 },
    moveSessionCursor: (...args) => roomKeys.push(args),
  });
  const names = ['createPaintOwner', 'runAction', 'takeOwnedAction', 'runItemMenuEffectAction',
    'handleMenuEffect', 'applyMenuUseSlot', 'closeNativeMenu', 'clearMenuDrafts',
    'requestMenuPaint', 'keyActionFor', 'isEditableKeyTarget', 'isAcquisitionConfirmEvent',
    'itemMenuOwnsPoint', 'charSelOwnsPoint', 'queueItemMenuPoint', 'queueCharSelPoint', 'eventLogicalPoint',
    'ackFocusedItemNoticeEnter', 'ackFocusedCombineInstructionEnter',
    'combineInstructionHashKeyRoute', 'itemNoticeKeyDecision'];
  vm.runInContext(names.map(name => fnSource(name)).join('\n'), c);
  c.isEditingTarget = c.isEditableKeyTarget;
  c.paintOwner = c.createPaintOwner();
  const handle = c.handleMenuEffect;
  c.handleMenuEffect = (...args) => { effects.push(args[0]); return handle(...args); };
  const keydown = vm.runInContext(`(${listenerSource('keydown', 'hasTypedTerminalPending()')})`, c);
  menu.open(0); menu.confirm();
  return { c, menu, session, effects, notices, roomKeys, send(key, repeat = false, extra = {}) {
    const event = { key, code: /^\d$/.test(key) ? `Digit${key}` : key === ' ' ? 'Space' : key,
      repeat, target: c.document.activeElement, cancelable: true,
      preventDefault() { this.defaultPrevented = true; }, ...extra };
    keydown(event);
    return event;
  } };
}
