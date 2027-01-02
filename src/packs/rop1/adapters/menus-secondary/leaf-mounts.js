// @ts-check
/**
 * Secondary leaf mounts and layer sync.
 *
 * Split from `src/packs/rop1/adapters/menus-secondary.js` (behaviour preserved verbatim; only module
 * boundaries changed).
 */

import {
  mountCharacterDetail,
  mountCharacterList,
  mountHelpMenu,
  mountKeywordDetail,
  mountKeywordMenu,
  mountOptionsMenu,
  mountQuitMenu,
} from '../../presentation/ui/native-secondary-menu.js';
import {
  docOf,
  packIdOf,
  eventLogicalPointLane,
  unlockAudioLane,
  patchOn,
  secondaryBucket,
  notifyLane,
  beginSecondaryMountSignal,
} from './shared.js';
import {
  keywordPlanContext,
  quitRowLabels,
} from './snapshot.js';
import {
  ensureSecondaryLayer,
  clearSecondaryLayer,
  secondarySignatureOf,
  unmountSecondary,
} from './leaf-lifecycle.js';
import {
  secondaryTouchAt,
  secondaryHelpTopic,
  secondaryHelpPage,
} from './secondary-routing.js';
import {
  closeSecondaryDetail,
  secondaryCancel,
  secondaryOptionsCommit,
  secondaryQuitAction,
} from './secondary-effects.js';

/**
 * @param {any} c
 * @param {any} layer
 * @param {any} sec
 * @param {any} [signal]
 * @returns {any}
 */
function mountSecondaryChar(c, layer, sec, signal = null) {
  const doc = docOf(c);
  if (!doc) return null;
  const packId = packIdOf(c);
  const pack1 = packId === 1;
  if (sec.detail) {
    return mountCharacterDetail(doc, layer, sec.detail, {
      signal,
      nativePointerPress: pack1,
      pointForEvent: pack1 ? /** @param {any} event @returns {any} */ (event) => eventLogicalPointLane(c, event) : undefined,
      onNativePointerPress: pack1 ? () => unlockAudioLane(c) : null,
      onTouch: pack1 ? /** @param {any} x @param {any} y @returns {any} */ (x, y) => secondaryTouchAt(c, x, y) : undefined,
      // S08-02: pack 1 accessible names use the drawn Korean text; packs 2-6 keep the English labels.
      packId,
      onClose: () => closeSecondaryDetail(c),
    }, sec.owner);
  }
  return mountCharacterList(doc, layer, sec.leaf, {
    signal,
    nativePointerPress: pack1,
    pointForEvent: pack1 ? /** @param {any} event @returns {any} */ (event) => eventLogicalPointLane(c, event) : undefined,
    onNativePointerPress: pack1 ? () => unlockAudioLane(c) : null,
    // Approved ROP1-B215 (S05-T08) / ROP1-B221 (S05-V01): mounted rows
    // share the composite Pack-1 geometry with the canvas router.
    packId: patchOn(c, 'ROP1-B215') ? packId : null,
    onTouch: /** @param {any} x @param {any} y @returns {any} */ (x, y) => secondaryTouchAt(c, x, y),
    onCancel: () => (pack1 ? secondaryTouchAt(c, 230, 390) : secondaryCancel(c)),
  }, sec.owner);
}

/**
 * @param {any} c
 * @param {any} layer
 * @param {any} sec
 * @param {any} [signal]
 * @returns {any}
 */
function mountSecondaryKeyword(c, layer, sec, signal = null) {
  const doc = docOf(c);
  if (!doc) return null;
  const packId = packIdOf(c);
  const pack1 = packId === 1;
  if (sec.detail) {
    return mountKeywordDetail(doc, layer, sec.detail, {
      signal,
      nativePointerPress: pack1,
      pointForEvent: pack1 ? /** @param {any} event @returns {any} */ (event) => eventLogicalPointLane(c, event) : undefined,
      onNativePointerPress: pack1 ? () => unlockAudioLane(c) : null,
      onTouch: pack1 ? /** @param {any} x @param {any} y @returns {any} */ (x, y) => secondaryTouchAt(c, x, y) : undefined,
      // S08-02: pack 1 accessible names use the drawn Korean text; packs 2-6 keep the English labels.
      packId,
      onClose: () => closeSecondaryDetail(c),
    }, sec.owner);
  }
  return mountKeywordMenu(doc, layer, sec.leaf, {
    signal,
    nativePointerPress: pack1,
    pointForEvent: pack1 ? /** @param {any} event @returns {any} */ (event) => eventLogicalPointLane(c, event) : undefined,
    onNativePointerPress: pack1 ? () => unlockAudioLane(c) : null,
    packId,
    keywordStates: pack1 ? keywordPlanContext(c).keywordStates : null,
    onTouch: /** @param {any} x @param {any} y @returns {any} */ (x, y) => secondaryTouchAt(c, x, y),
    onCancel: () => (pack1 ? secondaryTouchAt(c, 230, 390) : secondaryCancel(c)),
  }, sec.owner);
}

/**
 * @param {any} c
 * @param {any} layer
 * @param {any} sec
 * @param {any} [signal]
 * @returns {any}
 */
function mountSecondaryOptions(c, layer, sec, signal = null) {
  const doc = docOf(c);
  if (!doc) return null;
  const packId = packIdOf(c);
  const pack1 = packId === 1;
  return mountOptionsMenu(doc, layer, sec.leaf, {
    signal,
    nativePointerPress: pack1,
    // Approved ROP1-B220 (S05-T13): Pack 1 mounts the 18-row underline union.
    packId: patchOn(c, 'ROP1-B220') ? packId : null,
    pointForEvent: pack1 ? /** @param {any} event @returns {any} */ (event) => eventLogicalPointLane(c, event) : undefined,
    onNativePointerPress: pack1 ? () => unlockAudioLane(c) : null,
    onTouch: /** @param {any} x @param {any} y @returns {any} */ (x, y) => secondaryTouchAt(c, x, y),
    // S24-V01: the mounted 'options back and commit' control (label and
    // action options-back) is a pointer on the native cancel-icon zone, so
    // Pack 1 routes it through the canvas touch: the APK sends key -16
    // (0x4dc94 -> 0x5b31c) and commits the edited values.
    onBack: () => (pack1
      ? secondaryTouchAt(c, (sec.leaf.lcdW ?? 240) - 10, (sec.leaf.lcdH ?? 400) - 10)
      : secondaryOptionsCommit(c, 'touch-commit')),
  }, sec.owner);
}

/**
 * @param {any} c
 * @param {any} layer
 * @param {any} sec
 * @param {any} [signal]
 * @returns {any}
 */
function mountSecondaryQuit(c, layer, sec, signal = null) {
  const doc = docOf(c);
  if (!doc) return null;
  const pack1 = packIdOf(c) === 1;
  return mountQuitMenu(doc, layer, sec.leaf, {
    signal,
    nativePointerPress: pack1,
    pointForEvent: pack1 ? /** @param {any} event @returns {any} */ (event) => eventLogicalPointLane(c, event) : undefined,
    onNativePointerPress: pack1 ? () => unlockAudioLane(c) : null,
    // S08-02: pack 1 accessible names use the drawn Korean text; packs 2-6 keep the English labels.
    packId: packIdOf(c),
    onTouch: /** @param {any} x @param {any} y @returns {any} */ (x, y) => secondaryTouchAt(c, x, y),
    onCancel: () => secondaryQuitAction(c, 0),
  }, sec.owner, /** @type {any} */ (quitRowLabels(c)));
}

/**
 * @param {any} c
 * @param {any} layer
 * @param {any} sec
 * @param {any} [signal]
 * @returns {any}
 */
function mountSecondaryHelp(c, layer, sec, signal = null) {
  const doc = docOf(c);
  if (!doc) return null;
  const packId = packIdOf(c);
  const pack1 = packId === 1;
  return mountHelpMenu(doc, layer, sec.leaf, {
    signal,
    nativePointerPress: pack1,
    // Approved ROP1-B210 (S05-T03): Pack 1 mounts the grown lower half.
    packId: patchOn(c, 'ROP1-B210') ? packId : null,
    pointForEvent: pack1 ? /** @param {any} event @returns {any} */ (event) => eventLogicalPointLane(c, event) : undefined,
    onNativePointerPress: pack1 ? () => unlockAudioLane(c) : null,
    onTouch: pack1 ? /** @param {any} x @param {any} y @returns {any} */ (x, y) => secondaryTouchAt(c, x, y) : undefined,
    onTopicLeft: () => secondaryHelpTopic(c, -1),
    onTopicRight: () => secondaryHelpTopic(c, 1),
    onPrevPage: () => secondaryHelpPage(c, -1),
    onNextPage: () => secondaryHelpPage(c, 1),
    onClose: () => secondaryCancel(c),
  }, sec.owner);
}

/**
 * @param {any} c
 * @param {any} layer
 * @param {any} sec
 * @param {any} [signal]
 * @returns {any}
 */
function mountSecondaryFor(c, layer, sec, signal = null) {
  if (sec.kind === 'char') return mountSecondaryChar(c, layer, sec, signal);
  if (sec.kind === 'keyword') return mountSecondaryKeyword(c, layer, sec, signal);
  if (sec.kind === 'options') return mountSecondaryOptions(c, layer, sec, signal);
  if (sec.kind === 'quit') return mountSecondaryQuit(c, layer, sec, signal);
  if (sec.kind === 'help') return mountSecondaryHelp(c, layer, sec, signal);
  return null;
}

/** Mount (or refresh) the live secondary layer; hides while empty.
 * @param {any} c
 * @returns {void}
 */
export function syncSecondaryLayer(c) {
  const bucket = secondaryBucket(c);
  const layer = ensureSecondaryLayer(c);
  if (!layer) return;
  if (!bucket.secondary) {
    if (!layer.hidden) clearSecondaryLayer(c, layer);
    return;
  }
  layer.hidden = false;
  const sig = secondarySignatureOf(bucket.secondary);
  if (sig === bucket.secondaryMountSig && bucket.secondaryMount) return; // mounts are stable per state
  unmountSecondary(c);
  try {
    bucket.secondaryMount = mountSecondaryFor(c, layer, bucket.secondary, beginSecondaryMountSignal(bucket));
    bucket.secondaryMountSig = sig;
  } catch (error) {
    notifyLane(c, `보조 메뉴를 표시할 수 없습니다: ${(/** @type {any} */ (error)).message}`);
  }
}
