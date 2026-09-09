/** Native in-frame input drivers (SCENARIOS owner).
 *
 * Finite migration off the legacy visible web-panel buttons in ?inspect=1:
 * normal gameplay uses real original input — native keys and visible native
 * in-frame semantic targets — while ?inspect=1 snapshots stay READ-ONLY
 * observation. No hidden-button forcing, no inspect-mode gameplay, no
 * injected state/results, no deleted assertions, no blanket Enter drain.
 *
 * - Dialogue/reveal advance: focused native 5/Enter (product confirm).
 * - Bag/notebook entry: genuine KeyI inventory (product inventory ->
 *   overview0 -> overview-confirm -> 15-slot bag), never #btn-bag.
 * - Popup ack: #acquire-layer OK once when genuinely visible, else a single
 *   native Enter for the current popup owner. No legacy #panel-popup
 *   fallback, no #btn-next fallback, no duplicate reclick.
 * - Minimap: literal '*' / NumpadMultiply open, Escape/* or the exact
 *   inclusive x188..238/y368..398 canvas cancel tap close. No #btn-minimap
 *   fallback, no external #panel-minimap heading/close.
 * - Boot: native title stage + host title status, never #btn-start
 *   disabled/hidden as readiness.
 */
import assert from 'node:assert/strict';
import { needSnapshot, poll, snapshotIdle } from './helpers.mjs';

/** Single native confirm (Enter) with action-start audit. */
export async function pressNativeConfirm(ctx, label) {
  const { page } = ctx;
  const before = await needSnapshot(page, `${label}:before-confirm`).catch(() => null);
  const beforeKey = before
    ? [before.mapId, before.funcId, before.pc, before.wait].join('|')
    : null;
  await page.keyboard.press('Enter');
  ctx.record({ nativeInput: label, key: 'Enter' });
  if (beforeKey === null) {
    await page.waitForTimeout(120);
    return;
  }
  await poll(page, async () => {
    const live = await needSnapshot(page, `${label}:confirm-start`);
    const key = [live.mapId, live.funcId, live.pc, live.wait].join('|');
    if (key !== beforeKey) return { ok: true, value: true };
    if (!snapshotIdle(live)) return { ok: true, value: true };
    if (Array.isArray(live.queue) && live.queue.length > 0) return { ok: true, value: true };
    return { ok: false, detail: `no confirm start yet at ${key}` };
  }, { timeoutMs: 15000, intervalMs: 25, describe: `${label} native confirm start` });
}

/** Genuine inventory key (KeyI) opens the native notebook; then the
 *  in-frame overview-confirm enters the 15-slot bag. */
export async function openNativeBag(ctx, label) {
  const { page } = ctx;
  const already = await page.evaluate(() => {
    const layer = document.getElementById('native-menu-layer');
    if (!layer || layer.hidden) return false;
    return layer.querySelectorAll('button[data-menu-action="slot"]').length === 15;
  });
  if (already) return;
  const overviewOpen = await page.evaluate(() => {
    const layer = document.getElementById('native-menu-layer');
    if (!layer || layer.hidden) return false;
    return layer.querySelectorAll('button[data-menu-action="overview-confirm"]').length > 0;
  });
  if (!overviewOpen) {
    await page.keyboard.press('i');
    ctx.record({ nativeInput: `${label}:bag`, key: 'i' });
  }
  await poll(page, async () => {
    const live = await page.evaluate(() => {
      const layer = document.getElementById('native-menu-layer');
      if (!layer || layer.hidden) return { open: false };
      return {
        open: true,
        overview: layer.querySelectorAll('button[data-menu-action="overview-confirm"]').length > 0,
        slots: layer.querySelectorAll('button[data-menu-action="slot"]').length,
      };
    });
    if (live.open && (live.slots === 15 || live.overview)) return { ok: true, value: live };
    return { ok: false, detail: 'native notebook not open' };
  }, { timeoutMs: 10000, intervalMs: 100, describe: `${label} native notebook open` });
  const mode = await page.evaluate(() => {
    const layer = document.getElementById('native-menu-layer');
    if (!layer || layer.hidden) return 'closed';
    if (layer.querySelectorAll('button[data-menu-action="slot"]').length === 15) return 'bag';
    return 'overview';
  });
  if (mode === 'overview') {
    await page.click('#native-menu-layer >> button[data-menu-action="overview-confirm"]');
    ctx.record({ nativeInput: `${label}:bag-confirm`, target: 'overview-confirm' });
  }
  await poll(page, async () => {
    const live = await page.evaluate(() => {
      const layer = document.getElementById('native-menu-layer');
      if (!layer || layer.hidden) return { open: false, slots: 0 };
      return {
        open: true,
        slots: layer.querySelectorAll('button[data-menu-action="slot"]').length,
      };
    });
    if (live.open && live.slots === 15) return { ok: true, value: live };
    return { ok: false, detail: `native bag not painted (slots=${live.slots})` };
  }, { timeoutMs: 10000, intervalMs: 100, describe: `${label} native bag slots` });
}

/** Real canvas tap for a logical 240x400 point (minimap cancel zone etc). */
export async function tapCanvasLogical(page, lx, ly, label) {
  const box = await page.locator('#game').boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0, `${label}: canvas boundingBox unreadable`);
  const x = box.x + (lx * box.width) / 240;
  const y = box.y + (ly * box.height) / 400;
  await page.mouse.click(x, y);
}

/** Native minimap open via the literal '*' key (never #btn-minimap). */
export async function openNativeMinimap(ctx, label) {
  const { page } = ctx;
  await page.keyboard.press('*');
  ctx.record({ nativeInput: `${label}:minimap`, key: '*' });
  await poll(page, async () => {
    const open = await page.evaluate(() => {
      const el = document.getElementById('panel-minimap');
      return !!el && !el.hidden;
    }).catch(() => false);
    const snap = await needSnapshot(page, `${label}:minimap`).catch(() => null);
    if (open) return { ok: true, value: true };
    if (snap) return { ok: false, detail: 'minimap panel not open' };
    return { ok: false, detail: 'no snapshot' };
  }, { timeoutMs: 10000, intervalMs: 100, describe: `${label} native minimap open` });
}

/** Native title readiness: mounted native stage + host title status. */
export async function nativeTitleReady(page) {
  return page.evaluate(() => ({
    status: document.getElementById('status')?.textContent ?? null,
    titleStage: !!document.querySelector('div[data-native-title-menu]'),
    titleControls: [
      ...(document.querySelector('div[data-native-title-menu]')
        ?.querySelectorAll('button[data-control]') ?? []),
    ].map((b) => b.getAttribute('data-control')),
  }));
}
