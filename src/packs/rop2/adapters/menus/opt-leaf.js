// @ts-check
/**
 * Pack-2 host menus — In-menu OptMenu leaf values, scheduled step and enter/exit leaf sync.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { ifChangeThenSave, createRoP2Options, synchOptions } from '../../domain/options.js';
import { ROP2_SAVE_POPUP } from '../../presentation/render/secondary.js';

/**
 * Live _iOptionSel bytes for the in-game opt-leaf paint.
 * @param {any} c
 * @returns {number[] | undefined}
 */
export function rop2MenuOptValues(c) {
  if (c.state.menu.optLeaf) return [...c.state.menu.optLeaf.state.values];
  try {
    const v = c.rop2.session.getRoP2Options();
    if (Array.isArray(v)) return v;
  } catch { /* expected: fall through to undefined (painter defaults) */ }
  return undefined;
}

/**
 * SysMenu_Render @ 0x49c04 calls SysMenu_ProcessSave @ 0x46514 once per
 * scheduled frame (3 -> 2 저장중, then 2 -> 1 write + 저장완료).
 * @param {any} c
 * @returns {void}
 */
export function rop2MenuScheduledStep(c) {
  const menu = c.state.menu.active;
  if (!menu.isOpen()) return;
  try {
    const msnap = menu.snapshot();
    if (msnap.saveStep === 3) {
      menu.advanceSave(); // pending(3) -> saving(2): popup stands, nothing written
      return;
    }
    if (msnap.saveStep !== 2) return;
    if (c.state.menu.saveRunner) {
      const runner = c.state.menu.saveRunner;
      c.state.menu.saveRunner = null;
      runner();
      return;
    }
    c.rop2MenuSaveCommitFrame();
  } catch { /* expected: save step advance best effort */ }
}

/**
 * @param {any} c
 * @returns {void}
 */
export function rop2SyncMenuOptLeaf(c) {
  try {
    const msnap = c.state.menu.active.snapshot();
    // The opt LEAF owns options only when INSTALLED (SelectTouchMenuList
    // @ 0x61bfc two-step, sweep-menu-leaves S9.2).
    const onOptLeaf = msnap.open && !msnap.overview && (msnap.installed ?? msnap.tab) === 4;
    if (onOptLeaf && !c.state.menu.optLeaf) enterRop2MenuOptLeaf(c);
    else if (!onOptLeaf && c.state.menu.optLeaf) exitRop2MenuOptLeaf(c, msnap);
  } catch { /* expected: menu state unreadable: no opt sync this frame */ }
}

/**
 * OptMenu_OnMsgOpen @ 0x46dc0: latch _iRealBg + free — the leaf is SILENT
 * while it owns the frame (sweep-audio D-D1).
 * @param {any} c
 * @returns {void}
 */
export function enterRop2MenuOptLeaf(c) {
  let values = null;
  try { values = c.rop2.session.getRoP2Options(); } catch { values = null; }
  c.state.menu.optLeaf = { state: synchOptions(createRoP2Options(/** @type {any} */ (Array.isArray(values) ? values : null))) };
  try { c.state.session.host.audio.handle({ type: 'menu', menu: 'options', phase: 'open' }); } catch { /* expected: reducer */ }
}

/**
 * ROP2-B03 strict-original: OptMenu_synch @ 0x45a38 on reopen copies the
 * live `_iOptionSel` bytes over `_iOptBefSel`, so the dirty edits become
 * the new baseline and the later ifChangeThenSave writes nothing (the
 * live RAM/session values themselves are kept, as in the APK).
 * @param {any} c
 * @returns {void}
 */
export function resyncRop2MenuOptSnapshot(c) {
  const ov = c.state?.menu?.optLeaf;
  if (!ov?.state) return;
  ov.state = synchOptions(ov.state);
}

/**
 * @param {any} c
 * @param {any} msnap
 * @returns {void}
 */
export function exitRop2MenuOptLeaf(c, msnap) {
  const ov = c.state.menu.optLeaf;
  c.state.menu.optLeaf = null;
  if (!ov.skipSaveOnExit) {
    try {
      const { changed } = /** @type {any} */ (ifChangeThenSave)(ov.state);
      // S08-R7-01 / ROP2-B19: a previously refused write retries here even
      // when this visit edited nothing (the pending snapshot is kept until
      // a write lands).
      const saved = (changed || c.rop2?.pendingProfileSave) ? c.persistRoP2Profile?.() : undefined;
      // The INSPECT-only status cannot reach the player, so a fresh
      // refusal puts the stock failure word on the menu's own notice lane
      // (existing dismiss); the leaf still leaves — no lock-in.
      if (saved === false) {
        try { c.state.menu.active.showNotice?.(ROP2_SAVE_POPUP.failTexts.normal); } catch { /* expected: menu without a notice lane */ }
      }
    } catch { /* expected: nothing comparable: leave the profile standing */ }
  }
  // CLR explicitly reloads and plays; tab-away arms SM_PlayBg(1) on the freed clip.
  const destination = msnap.installed ?? msnap.tab;
  const phase = !msnap.open ? 'close' : msnap.overview ? 'clear' : 'tab-away';
  try {
    c.state.session.host.audio.handle({
      type: 'menu', menu: 'options', phase,
      ...(phase === 'tab-away' ? { destination } : {}),
    });
  } catch { /* expected: reducer */ }
}
