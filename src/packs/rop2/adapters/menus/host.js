// @ts-check
/**
 * Pack-2 host menus — Menus host installation on the shared context.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { renderRoP2MenuFrame } from './frame-paint.js';
import { applyRoP2MenuItemEffects, writeRop2MenuBag, executeRoP2MenuIntent } from './item-intents.js';
import {
  ensureRop2MenuArt,
  preloadRop2MenuArt,
  loadRop2MenuArt,
  ensureRop2KeywordImage,
} from './menu-art.js';
import {
  publishRop2BandAudit,
  rop2ProfileSwitchOf,
  rop2MiniMapExtras,
  syncRop2MenuChrome,
} from './menu-chrome.js';
import { openRop2NativeMenu, openRop2ShortMenu, openRop2SelectMenuOverSelect } from './menu-open.js';
import {
  drainRop2MenuTapQueue,
  createRop2NativeMenuInstance,
  handleRop2MenuKeydown,
  installRop2MenuKeyListener,
} from './native-menu.js';
import { rop2MenuOptValues, rop2MenuScheduledStep, rop2SyncMenuOptLeaf } from './opt-leaf.js';
import {
  rop2KeywordAccessBytes,
  rop2KeywordSwitchOf,
  rop2GetSmsCount,
  rop2SetSmsCount,
  rop2QuickMenuArtBlocked,
  rop2MenuInheritsPlaytime,
  rop2AccrueInheritedMenuPlaytime,
} from './sms-profile.js';

/**
 * Install the menus lane on the shared host context.
 * @param {any} c
 * @returns {any}
 */
export function createRop2MenusHost(c) {
  if (!c.state.menu.active) c.state.menu.active = createRop2NativeMenuInstance(c);
  const api = {
    publishRop2BandAudit: /** @param {any} room */ (room) => publishRop2BandAudit(c, room),
    rop2KeywordAccessBytes: () => rop2KeywordAccessBytes(c),
    rop2KeywordSwitchOf: /** @param {any} id */ (id) => rop2KeywordSwitchOf(c, id),
    rop2GetSmsCount: () => rop2GetSmsCount(c),
    rop2SetSmsCount: /** @param {any} count */ (count) => rop2SetSmsCount(c, count),
    rop2QuickMenuArtBlocked: () => rop2QuickMenuArtBlocked(c),
    rop2MenuInheritsPlaytime: () => rop2MenuInheritsPlaytime(c),
    rop2AccrueInheritedMenuPlaytime: /** @param {any} deltaMs */ (deltaMs) => rop2AccrueInheritedMenuPlaytime(c, deltaMs),
    drainRoP2MenuTapQueue: () => drainRop2MenuTapQueue(c),
    ensureRoP2MenuArt: () => ensureRop2MenuArt(c),
    preloadRoP2MenuArt: () => preloadRop2MenuArt(c),
    loadRoP2MenuArt: () => loadRop2MenuArt(c),
    ensureRoP2KeywordImage: /** @param {any} idx */ (idx) => ensureRop2KeywordImage(c, idx),
    rop2ProfileSwitchOf: /** @param {any} id */ (id) => rop2ProfileSwitchOf(c, id),
    rop2MiniMapExtras: /** @param {any} art */ (art) => rop2MiniMapExtras(c, art),
    syncRoP2MenuChrome: () => syncRop2MenuChrome(c),
    rop2MenuOptValues: () => rop2MenuOptValues(c),
    rop2MenuScheduledStep: () => rop2MenuScheduledStep(c),
    rop2SyncMenuOptLeaf: () => rop2SyncMenuOptLeaf(c),
    renderRoP2MenuFrame: /** @param {any} opts */ (opts) => renderRoP2MenuFrame(c, opts),
    applyRoP2MenuItemEffects: /** @param {any} intent */ (intent) => applyRoP2MenuItemEffects(c, intent),
    writeRop2MenuBag: /** @param {any} intent */ (intent) => writeRop2MenuBag(c, intent),
    executeRoP2MenuIntent: /** @param {any} intent */ (intent) => executeRoP2MenuIntent(c, intent),
    openRoP2NativeMenu: /** @param {any} tab @param {any} options */ (tab, options) => openRop2NativeMenu(c, tab, options),
    openRoP2ShortMenu: /** @param {any} key */ (key) => openRop2ShortMenu(c, key),
    openRoP2SelectMenuOverSelect: /** @param {any} tab @param {any} options */ (tab, options) => openRop2SelectMenuOverSelect(c, tab, options),
    installRop2MenuKeyListener: () => installRop2MenuKeyListener(c),
    handleRop2MenuKeydown: /** @param {any} event */ (event) => handleRop2MenuKeydown(c, event),
  };
  Object.assign(c, api);
  return api;
}
