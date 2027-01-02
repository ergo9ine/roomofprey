// @ts-check
/** ID4/5/6 lock minigame stage: art loading, picture painting and hit cells. */
import { miniBackgroundPlan } from '../../../domain/minigames/compose.js';
import {
  buildLockDrawList,
  lockArrowRects,
  lockDigitRect,
  LOCK_CONFIRM,
} from '../../../domain/minigames/lock.js';
import { planMiniLockDrawList } from '../../render/minigame-fb565.js';
import { loadPngImage } from './image-loaders.js';
import {
  inputLive,
  resolveViewPolicy,
  notePatchFired,
} from './shared.js';
import {
  readFrameContext,
  paintViewBackground,
  paintMiniListViaFb565,
} from './fb-paint.js';
import { addCell } from './cells.js';

/**
 * @param {any} rt
 * @returns {any}
 */
export function ensureLockArt(rt) {
  if (rt.lockArt || rt.lockLoading) return;
  if (!rt.assets || typeof rt.assets.groupChildren !== 'function') {
    rt.note.textContent = '원본 자물쇠 그림이 없어 조작만 가능합니다 (호스트가 assets를 전달해야 함).';
    return;
  }
  let kids = null;
  let bgKids = null;
  try {
    kids = rt.assets.groupChildren('i/_IMG_M_4');
    bgKids = rt.assets.groupChildren(miniBackgroundPlan(rt.session.id).originRecord);
  } catch (err) {
    rt.note.textContent = `원본 자물쇠 그림을 찾을 수 없습니다: ${(/** @type {any} */ (err)).message}`;
    return;
  }
  const pick = (/** @type {any} */ k) => k?.url ?? k?.src ?? null;
  const urls = (kids || []).map(pick);
  const bgUrl = bgKids && bgKids.length > 0 ? pick(bgKids[0]) : null;
  if (urls.length !== 13 || urls.some((/** @type {any} */ u) => !u) || !bgUrl) {
    rt.note.textContent = '원본 자물쇠 그림 일부가 없어 조작만 가능합니다 (i/_IMG_M_4 x13 필요).';
    return;
  }
  rt.lockLoading = true;
  rt.familyArtReady = Promise.all([...urls.map((/** @type {any} */ url) => loadPngImage(rt, url)), loadPngImage(rt, bgUrl), rt.assets.timerStripReady, rt.outerArtReady]).then((/** @type {any} */ imgs) => {
    if (rt.signal.aborted || rt.exited) return;
    rt.lockArt = { kids: imgs.slice(0, 13), bg: imgs[13] };
    rt.lockLoading = false;
    rt.note.textContent = '';
    rt.ctl.sync();
  }).catch((/** @type {any} */ err) => {
    if (rt.signal.aborted || rt.exited) return;
    rt.lockLoading = false;
    rt.note.textContent = `원본 자물쇠 그림을 불러오지 못했습니다: ${(/** @type {any} */ (err)).message}`;
  });
}

/**
 * Arrow press: begin the hold window AND take the first step
 * immediately for legacy semantic controls (repeats continue while
 * held via paintLock). The trailing click is suppressed by the cell's
 * pointerdown guard, so a tap steps exactly once.
 */
/**
 * @param {any} rt
 * @param {any} kind
 * @param {any} index
 * @returns {any}
 */
export function lockPressStep(rt, kind, index) {
  if (!inputLive(rt)) return;
  const cur = rt.session.snapshot();
  if (cur.id < 4 || cur.popup !== -1) return;
  rt.lockHold = { kind, index, startMs: rt.ctl.now(), counter: -1, repeated: false };
  rt.session.dispatch({ type: 'digit', index, dir: kind });
  rt.ctl.sync();
}

/** Single tap step (suppressed right after a real hold's repeats). */
/**
 * @param {any} rt
 * @param {any} kind
 * @param {any} index
 * @returns {any}
 */
export function lockTap(rt, kind, index) {
  if (!inputLive(rt)) return;
  if (lockHoldJustRepeated(rt)) return;
  const cur = rt.session.snapshot();
  if (cur.id < 4 || cur.popup !== -1) return;
  rt.session.dispatch({ type: 'digit', index, dir: kind });
  rt.ctl.sync();
}

/**
 * @param {any} rt
 * @returns {any}
 */
export function lockHoldJustRepeated(rt) {
  if (!rt.lockHoldEndedAt) return false;
  try {
    const now = typeof globalThis.performance?.now === 'function'
      ? globalThis.performance.now()
      : Date.now();
    return rt.lockHoldEndedRepeated === true && now - rt.lockHoldEndedAt < 750;
  } catch {
    return false;
  }
}

/** End a lock arrow hold (release scores nothing extra; repeats did it). */
/**
 * @param {any} rt
 * @returns {any}
 */
export function lockHoldEnd(rt) {
  try {
    const now = typeof globalThis.performance?.now === 'function'
      ? globalThis.performance.now()
      : Date.now();
    rt.lockHoldEndedAt = now;
    rt.lockHoldEndedRepeated = rt.lockHold?.repeated === true;
  } catch { /* expected: timing is best-effort */ }
  rt.lockHold = null;
}

/**
 * Lock paint keeps the auditable native/non-native repeat gate; `ctl` and
 * `session` stay factory bindings so the Pack1 repeat-order control can
 * relocate the native repeat call ahead of the draw.
 */
/**
 * @param {any} rt
 * @returns {any}
 */
export function createLockView(rt) {
  const ctl = rt.ctl;
  const session = rt.session;

  /**
   * @param {any} snap
   * @param {any} advance
   * @returns {any}
   */
  function paintLock(snap, { advance = false } = {}) {
    paintLockPicture(rt, snap);
    if (ctl.nativeKeyRender) {
      if (advance) ctl.repeatNativeLockAfterPaint();
      return;
    }
    // Original Render draws first (0x54e70..0x54f70), then repeats.
    // MainFrame_setTouchPointTime 0x4e198..0x4e1a8 arms the touch clock
    // for IDs 4 and 5 only. Approved ROP1-B48 (S14-08): the port also
    // arms ID6, so a held digit repeats.
    // Its signed counter starts -1, advances only after elapsed >1000ms,
    // and 99 resets to -1 before the next zero/repeat (0x54fcc..0x5580c).
    // Sync/asset/input repaints are not native owner Render callbacks.
    const policy = resolveViewPolicy(rt.deps);
    const repeatId6 = policy.isEnabled('ROP1-B48');
    const patchedWrap = policy.isEnabled('ROP1-B46');
    if (advance && rt.lockHold && snap.popup === -1
      && (snap.id !== 6 || repeatId6)
      && ctl.now() - rt.lockHold.startMs > 1000) {
      const previous = rt.lockHold.counter;
      // Approved ROP1-B46 (S14-06): the APK cycles -1..99 causing a five-render repeat gap; the port cycles 0..99 for an even four-render repeat.
      rt.lockHold.counter = previous < 99 ? previous + 1 : (patchedWrap ? 0 : -1);
      if (patchedWrap && previous === 99) {
        notePatchFired(policy, 'ROP1-B46', 'minigame.lockRepeatCounter', Object.freeze({ id: snap.id }));
      }
      if ((rt.lockHold.counter & 3) === 0) {
        if (repeatId6 && snap.id === 6 && !rt.lockHold.b48Fired) {
          rt.lockHold.b48Fired = true;
          notePatchFired(policy, 'ROP1-B48', 'minigame.lockRepeatId6', Object.freeze({ id: snap.id }));
        }
        try {
          session.dispatch({ type: 'digit', index: rt.lockHold.index, dir: rt.lockHold.kind });
          rt.lockHold.repeated = true;
        } catch { /* expected: guards/complete stop the hold */ rt.lockHold = null; }
      }
    }
  }

  return { paintLock };
}

/**
 * @param {any} rt
 * @param {any} snap
 * @returns {any}
 */
export function paintLockPicture(rt, snap) {
  ensureLockArt(rt);
  const ctx = readFrameContext(rt);
  if (!ctx) return;
  paintViewBackground(rt, ctx, rt.lockArt?.bg ?? null);
  if (!rt.lockArt || typeof ctx.drawImage !== 'function') return;
  let drawList;
  try {
    drawList = buildLockDrawList({ digits: snap.digits, selectedDigit: snap.selectedDigit });
  } catch {
    return;
  }
  try {
    // Base + glyphs + indicators are a pure draw list (dimmed
    // background above stays on the ctx); route directly to the IR
    // when RGB565 is active.
    const fbList = planMiniLockDrawList(drawList, rt.lockArt);
    if (!paintMiniListViaFb565(rt, rt.frame, fbList)) {
      ctx.drawImage(rt.lockArt.kids[0], drawList.base.x, drawList.base.y);
      for (const g of drawList.glyphs) {
        ctx.drawImage(rt.lockArt.kids[g.child], g.x, g.y);
      }
      ctx.drawImage(rt.lockArt.kids[1], drawList.up.x, drawList.up.y);
      ctx.drawImage(rt.lockArt.kids[2], drawList.down.x, drawList.down.y);
    }
  } catch { /* expected: lock paint is best-effort */ }
}

/**
 * @param {any} rt
 * @param {any} snap
 * @returns {any}
 */
export function buildLockCells(rt, snap) {
  const sel = snap.selectedDigit ?? 0;
  const cols = [];
  for (let i = 0; i < 3; i += 1) {
    const r = lockDigitRect(i);
    cols.push(addCell(rt, {
      ...r, label: `자릿수 ${i + 1}`, legacyText: String(snap.digits?.[i] ?? 0),
      onTap: () => {
        rt.session.dispatch({ type: 'selectDigit', index: i });
        rt.ctl.sync();
      },
    }));
  }
  // Legacy arrows start the hold window and step immediately.
  // Native lock cells queue raw coordinates until Render; the trailing
  // click is suppressed by the cell's pointerdown guard. Clicks
  // without a preceding pointerdown (keyboard, unit shims) step via
  // lockTap; the click after a real hold (repeats already fired) is
  // suppressed so release adds no extra digit.
  const arrows = lockArrowRects(sel);
  const up = addCell(rt, {
    ...arrows.up, label: `자릿수 ${sel + 1} 올리기`, legacyText: '▲',
    onDown: () => lockPressStep(rt, 'up', sel),
    onTap: () => lockTap(rt, 'up', sel),
    hold: { onUp: () => { lockHoldEnd(rt); }, onCancel: () => { rt.lockHold = null; } },
  });
  const down = addCell(rt, {
    ...arrows.down, label: `자릿수 ${sel + 1} 내리기`, legacyText: '▼',
    onDown: () => lockPressStep(rt, 'down', sel),
    onTap: () => lockTap(rt, 'down', sel),
    hold: { onUp: () => { lockHoldEnd(rt); }, onCancel: () => { rt.lockHold = null; } },
  });
  const confirmCell = addCell(rt, {
    ...LOCK_CONFIRM, label: '확인', legacyText: '',
    onTap: () => rt.ctl.confirm(),
  });
  ensureLockArt(rt);
  return { kind: 'lock', cols, up, down, confirmCell };
}
