// @ts-check
/**
 * Minigame constants, host-handle/DOM seams, slate limits, and flashlight/frame advance.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { slateChildDims, slateLimitsFromAssets } from '../../presentation/minigames/index.js';
import { groupChildren } from '../../../../resources/assets.js';
import { rop1FirePatch, rop1PatchEnabled } from '../state.js';

/** Native minigame id range (MiniGame_LoadMiniGame 0x538d4 validates 0..6). */
export const ROP1_MINI_ID_MIN = 0;
export const ROP1_MINI_ID_MAX = 6;
/** Native RGB565 minigame surface size (`_lcdG` 240x400). */
export const ROP1_MINI_SURFACE_W = 240;
export const ROP1_MINI_SURFACE_H = 400;
/** Native `i/_IMG_TN` countdown strip (GameFrame_drawTimer 0x3d240). */
export const ROP1_MINI_TIMER_STRIP_W = 107;
export const ROP1_MINI_TIMER_STRIP_H = 11;

/**
 * Resolve the owner document from the host context, then the page global.
 * @param {any} c
 * @returns {any}
 */
export function docOf(c) {
  return c?.doc ?? c?.document ?? c?.runtime?.document
    ?? (typeof document !== 'undefined' ? document : null);
}

/**
 * Resolve a host-owned singleton handle registered by another Pack-1 lane.
 * Checks the runtime/port bags first, then a function registered on `c.api`,
 * then the context object itself. Missing handles stay null so headless
 * harnesses can install the lane without booting the DOM.
 * @param {any} c
 * @param {string} name
 * @returns {any}
 */
export function rop1HostHandle(c, name) {
  if (!c || typeof c !== 'object') return null;
  if (c.runtime && c.runtime[name] !== undefined) return c.runtime[name];
  if (c.ports && c.ports[name] !== undefined) return c.ports[name];
  if (c.api && c.api[name] !== undefined) return c.api[name];
  return c[name] ?? null;
}

/**
 * Active Pack id in host order: the runtime's boot pack, the live session's
 * pack, then the Pack-1 lane default.
 * @param {any} c
 * @returns {number}
 */
export function rop1GamePackId(c) {
  const bootPack = c?.runtime?.gamePack ?? c?.ports?.gamePack;
  if (bootPack && Number.isInteger(bootPack.id)) return bootPack.id;
  const livePack = c?.state?.session?.session?.gamePack;
  if (livePack && Number.isInteger(livePack.id)) return livePack.id;
  return 1;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function rop1AudioOwner(c) {
  const owner = rop1HostHandle(c, 'audioOwner');
  return owner && typeof owner === 'object' ? owner : null;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function rop1PaintOwner(c) {
  const owner = rop1HostHandle(c, 'paintOwner');
  return owner && typeof owner === 'object' ? owner : null;
}

/**
 * Boot-captured DOM handles outside `state.dom` stay resolvable by id.
 * @param {any} c
 * @param {string} key
 * @param {string} id
 * @returns {any}
 */
export function rop1DomElement(c, key, id) {
  const known = c?.dom?.[key] ?? c?.state?.dom?.[key];
  if (known) return known;
  const doc = docOf(c);
  if (!doc || typeof doc.getElementById !== 'function') return null;
  return doc.getElementById(id);
}

/**
 * @param {any} c
 * @param {string} key
 * @param {string} id
 * @param {boolean} hidden
 * @returns {void}
 */
export function rop1SetDomHidden(c, key, id, hidden) {
  const element = rop1DomElement(c, key, id);
  if (element) element.hidden = hidden;
}

/**
 * Original `childItems` view binding over the loaded manifest.
 * @param {any} c
 * @param {string} recordName
 * @returns {Array<{ url: string, format: string }>}
 */
export function rop1ChildItems(c, recordName) {
  return groupChildren(c.state.assets.manifest, recordName)
    .map((/** @type {(image: any) => any} */ ((image) => ({ url: image.src, format: image.format }))));
}

/**
 * Original slate limits from recovered `i/_IMG_M_3` child dimensions.
 * @param {any} c
 * @returns {any}
 */
export function slateLimits(c) {
  try {
    // Dimension-bearing manifest entries (width/height), NOT the
    // dimension-stripped {url,format} view bindings from childItems().
    return slateLimitsFromAssets(slateChildDims(groupChildren(c.state.assets.manifest, 'i/_IMG_M_3')));
  } catch {
    return undefined; // asset-derived fallback inside the pack
  }
}

/**
 * Reset the retained flashlight phase with the native frame counter. Native
 * derives the radius straight from `gameFrame`; the patched host keeps the
 * separate 0..3 phase and resets it here.
 * @param {any} c
 * @param {string} site
 * @returns {void}
 */
export function rop1ResetFlashlightPhase(c, site) {
  const screen = c.state.screen;
  if (rop1PatchEnabled(c, 'ROP1-B234')) {
    if (typeof screen.flashlightPhase === 'number') screen.flashlightPhase = 0; // Approved ROP1-B234 (S18-V03): reset with the counter.
    rop1FirePatch(c, 'ROP1-B234', site, { phase: 0 });
    return;
  }
  // Native reset: the counter restarts at zero, so the derived phase is zero.
  if (typeof screen.gameFrame === 'number') screen.flashlightPhase = Math.abs(screen.gameFrame | 0) % 4;
}

/**
 * MainFrame_Process 0x4e408..424 advances before Render and wraps only when
 * the previous counter is >1000 (1000 -> 1001 -> 0). The room frameLoop
 * returns while this controller owns painting.
 * @param {any} c
 * @returns {void}
 */
export function rop1AdvanceMinigameFrame(c) {
  const screen = c.state.screen;
  screen.gameFrame = screen.gameFrame > 1000 ? 0 : screen.gameFrame + 1;
  if (rop1PatchEnabled(c, 'ROP1-B234')) {
    screen.flashlightPhase = ((typeof screen.flashlightPhase === 'number' ? screen.flashlightPhase : 0) + 1) & 3; // Approved ROP1-B234 (S18-V03): advance with the counter.
    rop1FirePatch(c, 'ROP1-B234', 'minigames.onFrame.advance', { frame: screen.gameFrame, phase: screen.flashlightPhase });
    return;
  }
  // Strict original: the radius is derived from the 0..1001 counter, so a
  // 1001 -> 0 wrap lands back on phase 0 exactly like the APK.
  screen.flashlightPhase = Math.abs(screen.gameFrame | 0) % 4;
}
