// @ts-check
/**
 * Pack-2 host menus (facade).
 *
 * Split from the original module; behaviour preserved verbatim.
 * Implementation lives under `./menus/`; this facade re-exports
 * the original public names unchanged.
 */

export { readRop2Hud } from './menus/shared.js';
export {
  rop2KeywordAccessBytes,
  rop2KeywordSwitchOf,
  rop2GetSmsCount,
  rop2SetSmsCount,
  rop2QuickMenuArtBlocked,
  rop2MenuInheritsPlaytime,
  rop2AccrueInheritedMenuPlaytime,
} from './menus/sms-profile.js';
export {
  publishRop2BandAudit,
  rop2ProfileSwitchOf,
  rop2MiniMapExtras,
  syncRop2MenuChrome,
} from './menus/menu-chrome.js';
export {
  ensureRop2MenuArt,
  preloadRop2MenuArt,
  loadRop2MenuArt,
  ensureRop2KeywordImage,
} from './menus/menu-art.js';
export {
  rop2MenuOptValues,
  rop2MenuScheduledStep,
  rop2SyncMenuOptLeaf,
  resyncRop2MenuOptSnapshot,
} from './menus/opt-leaf.js';
export { renderRoP2MenuFrame } from './menus/frame-paint.js';
export { applyRoP2MenuItemEffects, writeRop2MenuBag, executeRoP2MenuIntent } from './menus/item-intents.js';
export { openRop2NativeMenu, openRop2ShortMenu, openRop2SelectMenuOverSelect } from './menus/menu-open.js';
export { drainRop2MenuTapQueue, installRop2MenuKeyListener } from './menus/native-menu.js';
export { createRop2MenusHost } from './menus/host.js';
