// @ts-check
/** HUD owner/mode snapshot plan and asset validation. */
import { PackError } from '../../primitives/errors.js';
import { HUD_CHILD_DIMS, HUD_TOUCH_DIMS, HUD_TOUCH_RECORD, HUD_UI_RECORD } from './constants.js';
import { ROP2_HUD_UI_RECORD } from './rop2-constants.js';
import { ROP1_HUD_DESCRIPTOR, ROP2_HUD_DESCRIPTOR } from './descriptors.js';

/**
 * Owner/mode plan for one scene build. Returns
 * `{ outer, bottom, textRight }` where bottom is 'full'|null and
 * textRight is 'menu'|'skip'|null (the EventMgr framed-text right
 * label: MENU/CLR when a select popup waits, SKIP otherwise, only for
 * framed modes 0/1 — never for centered mode 2/3).
 *
 * Inputs are plain snapshot fields (never the live session):
 * - `snap`: session snapshot or null (null/error => no HUD).
 *   `snap.alpha` is the host inverse overlay scalar (native
 *   `_screenAlpha`, dynsym 0x8ba30): 0 suppresses the EventMgr
 *   map/outer branch, nonzero/negative shows it.
 * - `skipMap`: centered textmode2 layout skips the map (no outer, no
 *   framed-text label there).
 * - `menuOpen`: notebook map backdrop — outer only, never the full
 *   bottom or gameplay pointer.
 * - `minimapOpen`: minimap underlay rebuild (GMenuFrame_drawMap 0x3afe0:
 *   black + drawMap + GameFrame_drawGameOutUI only before the alpha-0xc8
 *   dim) — outer only, never the full bottom, the framed-text label, or
 *   the timer.
 * - `minigameOpen`: live minigames own their renderer/input; no HUD.
 *
 * Room-idle (wait null, no error, empty queue) is the ONLY owner that
 * enables the full bottom + seven-key pointer; a live function queue
 * under wait null is EventMgr-active, not idle. Active EventMgr phases
 * (dialogue/select/popup plus nontext animation/camera/fade/delay/
 * title/cursor/switch/scene/image/effect/yield waits) get map-visible
 * outer only — never the full bottom. The framed-text right label is
 * an independent branch: alpha0 suppresses map/outer but framed text
 * with its right label can still draw over the background. Terminal
 * waits (minigame/gameover/credits/blocked) get none. Pure.
 */
/**
 * @returns {{outer:boolean,bottom:null,textRight:null}}
 */
function hudPlanNone() {
  return { outer: false, bottom: null, textRight: null };
}

/**
 * @param {any} wait
 * @returns {boolean}
 */
function isTerminalHudWait(wait) {
  return wait === 'minigame' || wait === 'gameover' || wait === 'credits' || wait === 'blocked';
}

/**
 * @param {any} wait
 * @returns {boolean}
 */
function isDialogueHudWait(wait) {
  return wait === 'dialogue' || wait === 'select' || wait === 'popup';
}

/**
 * Native EventMgr_drawMap 0x37880..378a4 gates map+outer on
 * `_screenAlpha != 0` (GOT 0x76bc0 -> _screenAlpha 0x8ba30): the host
 * inverse scalar alpha0 means solid background (no map, no outer),
 * nonzero/negative draws outer when the map branch is taken.
 * @param {any} snap
 * @param {any} skipMap
 * @returns {boolean}
 */
function hudMapVisible(snap, skipMap) {
  return skipMap !== true && snap.alpha !== 0;
}

/**
 * Framed-text right label for dialogue/select/popup waits (null when the
 * dialogue is centered or the map is skipped).
 * @param {any} ctx
 * @returns {any}
 */
function hudTextRight(ctx) {
  const dialogue = ctx.snap.dialogue ?? null;
  if (!dialogue || ctx.skipMap === true) return null;
  const mode = dialogue.mode ?? null;
  if (isCenteredDialogue(dialogue, mode)) return null;
  return ctx.wait === 'select' ? 'menu' : 'skip';
}

/**
 * @param {any} dialogue
 * @param {any} mode
 * @returns {boolean}
 */
function isCenteredDialogue(dialogue, mode) {
  return mode === 2 || mode === 3 || (mode === null && !dialogue.face);
}

/**
 * @param {any} snap
 * @param {any} [opts]
 * @returns {any}
 */
export function planHudForSnapshot(snap, opts = {}) {
  const { skipMap = false, menuOpen = false, minigameOpen = false, minimapOpen = false } = opts;
  if (minigameOpen) return hudPlanNone();
  if (!snap || typeof snap !== 'object' || snap.error) return hudPlanNone();
  if (menuOpen || minimapOpen) return { outer: true, bottom: null, textRight: null };
  const wait = snap.wait ?? null;
  const queueEmpty = !Array.isArray(snap.queue) || snap.queue.length === 0;
  if (wait === null && queueEmpty) {
    return { outer: true, bottom: 'full', textRight: null };
  }
  if (isTerminalHudWait(wait)) return hudPlanNone();
  const mapVisible = hudMapVisible(snap, skipMap);
  if (isDialogueHudWait(wait)) {
    return { outer: mapVisible, bottom: null, textRight: hudTextRight({ snap, wait, skipMap }) };
  }
  // Remaining active-event owners (nontext animation/camera/fade/delay/
  // title/cursor/switch/scene/image/effect/yield phases, or a live
  // function queue under wait null): outer-only when the map is
  // visible; never the full bottom or seven-key pointer.
  return { outer: mapVisible, bottom: null, textRight: null };
}

/**
 * Validate decoded HUD art shapes before painting: every manifest child
 * of the ACTIVE pack's HUD record with exact dims (six p/_IMG_G_UI
 * children for RoP1, seventeen i/IMG_GUI children for RoP2) plus the
 * 76x12 touch strip when the full bottom needs it. Throws a diagnosed
 * error (caller pauses with the previous complete frame preserved);
 * never a silent fallback. Pure over { width, height } entries.
 */
/**
 * @param {any} uiImages
 * @param {any} touchImage
 * @param {any} [opts]
 * @returns {boolean}
 */
export function validateHudAssets(uiImages, touchImage, opts = {}) {
  const { needTouch = false, hud = ROP1_HUD_DESCRIPTOR } = opts;
  const dims = hud.id === 2 ? ROP2_HUD_DESCRIPTOR.childDims : HUD_CHILD_DIMS;
  const record = hud.id === 2 ? ROP2_HUD_UI_RECORD : HUD_UI_RECORD;
  if (!Array.isArray(uiImages) || uiImages.length !== dims.length) {
    throw new PackError('HUD_ERROR', 
      `hud: ${record} holds ${Array.isArray(uiImages) ? uiImages.length : 'no'} images, need ${dims.length}`,
    );
  }
  uiImages.forEach((image, index) => {
    const want = dims[index];
    if (!image || image.width !== want.w || image.height !== want.h) {
      throw new PackError('HUD_ERROR', 
        `hud: ${record}[${index}] is ${image?.width}x${image?.height}, need ${want.w}x${want.h}`,
      );
    }
  });
  if (needTouch && hud.touchRecord) {
    if (!touchImage || touchImage.width !== HUD_TOUCH_DIMS.w || touchImage.height !== HUD_TOUCH_DIMS.h) {
      throw new PackError('HUD_ERROR', 
        `hud: ${HUD_TOUCH_RECORD} is ${touchImage?.width}x${touchImage?.height}, need ${HUD_TOUCH_DIMS.w}x${HUD_TOUCH_DIMS.h}`,
      );
    }
  }
  return true;
}
