/** Touch-only browser-live drivers (SCENARIOS owner).
 *
 * Mirrors the desktop mouse/keyboard drivers in helpers.mjs/routes.mjs for
 * phone-viewport play: every gameplay input here is a real touchscreen tap
 * (`page.touchscreen.tap`, which requires a `hasTouch` context) on either a
 * genuine visible control (title/menu/acquire buttons, tapped at their
 * measured center) or the game frame itself (canvas taps that the product
 * routes through its native pointer owner: room-idle taps investigate the
 * tapped world point, dialogue/popup taps advance through `advanceInput`).
 * ?inspect=1 snapshots stay READ-ONLY observation via needSnapshot.
 *
 * This module NEVER uses page.mouse, page.click, or keyboard input: any step
 * that cannot be driven by touch throws loudly naming the missing native
 * touch affordance instead of falling back. No VM mutation, flags, mocks,
 * cheats, or auto-wins.
 */
import assert from 'node:assert/strict';
import {
  inventoryTypes,
  needSnapshot,
  poll,
  snapKey,
  snapshotIdle,
  worldToBrowser,
} from './helpers.mjs';
import { observeAcquireOk, popupControls, titleControls, waitTitleGate } from './routes.mjs';

/** Tap a viewport point through the real touchscreen (touch only). */
export async function tapPoint(ctx, x, y, label) {
  assert.ok(Number.isFinite(x) && Number.isFinite(y), `${label}: tap point must be finite (got ${x},${y})`);
  const viewport = await ctx.page.evaluate(() => ({ w: window.innerWidth, h: window.innerHeight }));
  assert.ok(x >= 0 && x <= viewport.w && y >= 0 && y <= viewport.h,
    `${label}: tap point (${x.toFixed(1)},${y.toFixed(1)}) outside viewport (${viewport.w}x${viewport.h})`);
  await ctx.page.touchscreen.tap(x, y);
  ctx.record({ touch: label, point: { x: +x.toFixed(1), y: +y.toFixed(1) } });
}

/** Tap a genuine visible control at its measured center (touch only).
 *
 * Selects exactly one matching control, scrolls it into view with a
 * layout-only DOM scroll (never VM state), re-measures, and taps the
 * center through the touchscreen. Throws when the control is absent or
 * has no tappable box: the missing native touch affordance is the failure.
 */
export async function tapSelector(ctx, selector, label) {
  const count = await ctx.page.locator(selector).count();
  assert.equal(count, 1, `${label}: exactly one touch control ${selector} (found ${count}) — no touch affordance`);
  await ctx.page.evaluate((sel) => {
    const el = document.querySelector(sel.split(' >> ').pop());
    el?.scrollIntoView({ block: 'center', inline: 'center' });
  }, selector).catch(() => {});
  await ctx.page.waitForTimeout(150);
  const box = await ctx.page.locator(selector).boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0,
    `${label}: touch control ${selector} has no tappable box — no touch affordance`);
  await tapPoint(ctx, box.x + box.width / 2, box.y + box.height / 2, label);
}

/** Tap a logical 240x400 frame point through the real canvas rect.
 *
 * Converts exactly like the desktop world mapping: the point is projected
 * through the CURRENT canvas bounding box (never fixed pixels). Used for
 * frame taps a player would make (dialogue advance, world investigation).
 */
export async function tapCanvasLogical(ctx, lx, ly, label) {
  assert.ok(Number.isFinite(lx) && lx >= 0 && lx <= 240
    && Number.isFinite(ly) && ly >= 0 && ly <= 400,
  `${label}: logical frame point must lie in 240x400 (got ${lx},${ly})`);
  const box = await ctx.page.locator('#game').boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0, `${label}: canvas rect unreadable — no touch surface`);
  await tapPoint(ctx, box.x + (lx * box.width) / 240, box.y + (ly * box.height) / 400, label);
}

/** Real touchscreen tap at a world point with full coordinate audit.
 *
 * Mapping reuses worldToBrowser (current camera/viewport observation,
 * layout-only re-centering scroll, inside-viewport guards). The tap runs
 * through the host paint/input gate, so the queued action START is awaited
 * exactly like the desktop click path. Touch cannot reveal offscreen
 * targets (no cursor keys in touch-only play): an outside-viewport point
 * throws loudly instead of falling back to keyboard.
 */
export async function tapWorld(ctx, world, label) {
  let mapped;
  try {
    mapped = await worldToBrowser(ctx.page, world, label);
  } catch (error) {
    throw new Error(
      `${label}: touch cannot reach world (${world.x},${world.y}): ${error.message} `
      + '(touch-only play has no cursor-key reveal; the product needs a touch path to this target)',
    );
  }
  const before = await needSnapshot(ctx.page, `${label}:before-tap`).catch(() => null);
  const beforeKey = before ? snapKey(before) : null;
  await tapPoint(ctx, mapped.browser.x, mapped.browser.y, label);
  ctx.record({
    tap: label,
    world: { ...world },
    native: { x: +mapped.native.x.toFixed(1), y: +mapped.native.y.toFixed(1) },
    browser: { x: +mapped.browser.x.toFixed(1), y: +mapped.browser.y.toFixed(1) },
    camera: mapped.camera,
  });
  await poll(ctx.page, async () => {
    const live = await needSnapshot(ctx.page, `${label}:action-start`);
    if (beforeKey !== null && snapKey(live) !== beforeKey) return { ok: true, value: true };
    if (!snapshotIdle(live)) return { ok: true, value: true };
    if (Array.isArray(live.queue) && live.queue.length > 0) return { ok: true, value: true };
    return { ok: false, detail: `no queued action start yet at ${snapKey(live)}` };
  }, { timeoutMs: 15000, intervalMs: 25, describe: `${label} queued action start` });
  return mapped;
}

/** Player-like frame tap that advances one dialogue step (touch only).
 *
 * Taps the frame center: during dialogue/popup waits the product routes any
 * canvas touch through `advanceInput` (reveal -> page turn -> advance), so
 * no keyboard confirm and no hidden control is ever needed. Tapping the
 * center keeps clear of the y380..400 native softkey band, which must never
 * fire if the wait settles to room idle between observation and tap.
 */
export async function tapDialogueAdvance(ctx, label) {
  await tapCanvasLogical(ctx, 120, 200, `${label}:dialogue-tap`);
}

/** Acknowledge one popup through genuine touch (touch only).
 *
 * Priority is native first, like the desktop path: the visible acquire-OK
 * control when genuinely offered (proves the original popup UI wiring),
 * else a player-like frame tap (the product dismisses acquisition popups on
 * any canvas touch and routes every other popup wait through `advanceInput`).
 * Never a keyboard confirm, never a legacy panel, never #btn-next.
 */
export async function tapPopupControl(ctx, controls, label) {
  if (controls.acquire) {
    const state = await observeAcquireOk(ctx.page);
    // An already-retired popup must be re-observed by the caller. Waiting
    // for a new OK here could tap a later popup owned by another event.
    if (state.pending === 0) return null;
    assert.ok(state.point && state.ownsHit,
      `${label}: acquisition OK center hits ${state.hitLayer ?? 'no layer'}/${state.hitAction ?? 'no action'}`);
    await tapPoint(ctx, state.point.x, state.point.y, `${label}:acquire-ok`);
    return 'acquire';
  }
  await tapDialogueAdvance(ctx, `${label}:frame`);
  return 'frame-tap';
}

/** Fail fast on a real host status error (observation only). */
async function throwOnStatusError(page, label) {
  const text = await page.evaluate(() => document.getElementById('status')?.textContent ?? '');
  if (text.startsWith('오류') || text.includes('미구현 구간에서 멈췄습니다')) {
    throw new Error(`${label}: host status error: ${text.slice(0, 300)}`);
  }
}

/**
 * Drain dialogue/popups until the room is idle through touch alone.
 * Same barrier/identity discipline as the desktop driver; every advance is
 * a real touchscreen tap. Non-advancing waits (select/minigame/gameover/
 * credits) throw naming the missing touch path instead of auto-answering.
 */
export async function driveToIdleTouch(ctx, { timeoutMs = 300000, intervalMs = 50, label = 'drive' } = {}) {
  const { page } = ctx;
  const mapsSeen = [];
  const dialogueIdSet = new Set();
  const popupIdSet = new Set();
  let dialogueTaps = 0;
  let popupTaps = 0;
  let steps = 0;
  let lastKey = null;
  let lastChange = Date.now();
  const start = Date.now();
  const noteMap = (mapId) => {
    if (mapId !== null && mapId !== undefined && mapsSeen[mapsSeen.length - 1] !== mapId) {
      mapsSeen.push(mapId);
      ctx.record({ route: label, mapEnter: mapId, steps });
    }
  };

  for (;;) {
    if (Date.now() - start > timeoutMs) {
      throw new Error(`${label}: step budget exceeded after ${steps} steps (mapsSeen: ${mapsSeen.join(',')})`);
    }
    const snap = await needSnapshot(page, label);
    noteMap(snap.mapId);
    await throwOnStatusError(page, label);

    if (snap.error || snap.wait === 'blocked') {
      const detail = snap.error ?? { message: 'session blocked' };
      throw new Error(
        `${label}: halt boundary at map ${snap.mapId} func ${snap.funcId} `
        + `opcode ${detail.opcode ?? '?'}: ${detail.message ?? 'blocked'}`,
      );
    }
    if (snap.wait === 'select') {
      const options = (snap.select?.options ?? []).map((o) => o.labelText ?? o.questId).join('/');
      throw new Error(`${label}: BLOCKED at choice (no touch answer in this case): ${options} [map ${snap.mapId}]`);
    }
    if (snap.wait === 'minigame' || snap.wait === 'gameover' || snap.wait === 'credits') {
      throw new Error(`${label}: BLOCKED at ${snap.wait} handoff (no touch path in this case) [map ${snap.mapId}]`);
    }

    if (snapshotIdle(snap)) {
      const dialogueIds = [...dialogueIdSet];
      const popupIds = [...popupIdSet];
      ctx.record({
        route: label, idle: true, steps,
        dialogueTaps, popupTaps,
        distinctDialogues: dialogueIds.length, distinctPopups: popupIds.length,
        mapsSeen,
      });
      return { dialogues: dialogueTaps, popups: popupTaps, dialogueIds, popupIds, steps, mapsSeen, snap };
    }

    if (snap.wait === 'dialogue' || snap.wait === 'popup') {
      if (snap.wait === 'dialogue') {
        const identity = `${snap.mapId}:${snap.funcId}:${snap.dialogue?.profileId ?? ''}:${snap.dialogue?.textId ?? ''}`;
        let tapped = false;
        for (;;) {
          const live = await needSnapshot(page, `${label}:dialogue-barrier`);
          noteMap(live.mapId);
          const liveIdentity = `${live.mapId}:${live.funcId}:${live.dialogue?.profileId ?? ''}:${live.dialogue?.textId ?? ''}`;
          if (live.wait !== 'dialogue' || liveIdentity !== identity) break;
          const fresh = await needSnapshot(page, `${label}:dialogue-commit`);
          noteMap(fresh.mapId);
          const freshIdentity = `${fresh.mapId}:${fresh.funcId}:${fresh.dialogue?.profileId ?? ''}:${fresh.dialogue?.textId ?? ''}`;
          if (fresh.wait !== 'dialogue' || freshIdentity !== identity) break;
          await tapDialogueAdvance(ctx, label);
          dialogueTaps += 1;
          if (fresh.dialogue) dialogueIdSet.add(`${fresh.mapId}:${fresh.funcId}:${fresh.dialogue.textId}`);
          tapped = true;
          break;
        }
        if (tapped) steps += 1;
        await page.waitForTimeout(intervalMs);
        continue;
      }
      const popupIdentity = (popup) => {
        if (!popup) return '';
        const id = popup.keywordId ?? popup.itemId ?? popup.characterRow ?? '';
        return `${popup.type ?? ''}:${id}`;
      };
      const identity = `${snap.mapId}:${snap.funcId}:${popupIdentity(snap.popup)}`;
      let tapped = false;
      for (;;) {
        const live = await needSnapshot(page, `${label}:popup-barrier`);
        noteMap(live.mapId);
        if (live.wait !== 'popup' || `${live.mapId}:${live.funcId}:${popupIdentity(live.popup)}` !== identity) break;
        const controls = await popupControls(page);
        if (controls.acquire || controls.nativeEnter) {
          const fresh = await needSnapshot(page, `${label}:popup-commit`);
          noteMap(fresh.mapId);
          if (fresh.wait !== 'popup' || `${fresh.mapId}:${fresh.funcId}:${popupIdentity(fresh.popup)}` !== identity) break;
          if (fresh.popup) popupIdSet.add(popupIdentity(fresh.popup));
          // Touch-only ack: the acquire control is a real tappable button;
          // any other popup owner advances through a player-like frame tap
          // (the product routes it through advanceInput). A keyboard confirm
          // is never used: if the frame tap stops advancing here, the
          // stall guard below reports the missing touch affordance.
          const via = await tapPopupControl(ctx, controls, label);
          if (!via) break;
          ctx.record({ popupAck: label, via, popup: popupIdentity(fresh.popup) });
          popupTaps += 1;
          tapped = true;
          break;
        }
        assert.fail(
          `${label}: no touch-acknowledgeable popup control after barrier (map ${live.mapId} identity ${identity}); `
          + 'the popup owner needs a keyboard confirm or a hidden control — no touch affordance',
        );
      }
      if (tapped) steps += 1;
      await page.waitForTimeout(intervalMs);
      continue;
    }

    // Non-blocking waits (delay/image/fade/camera/switch/scene/animation/
    // cursor/title): the host frame loop advances on its own; only observe.
    const key = snapKey(snap);
    if (key !== lastKey) {
      lastKey = key;
      lastChange = Date.now();
    } else if (Date.now() - lastChange > 30000) {
      throw new Error(
        `${label}: stalled 30s without snapshot change at ${key} (map ${snap.mapId}); `
        + 'frame taps advance nothing here — the product lacks a touch affordance for this wait',
      );
    }
    await page.waitForTimeout(intervalMs);
  }
}

/** Begin a new game through the original title rows by touch alone.
 *
 * Same native title path as the desktop driver (splash any-tap ->
 * main 게임시작 -> new 처음부터 -> fresh 예), but every step is a real
 * touchscreen tap on the genuine title control. Fresh case contexts hold
 * no checkpoint, so the fresh default is 예 with no replacement; the
 * fresh-delete notice probe is kept (read-only) and acknowledged by touch
 * only when genuinely holding with no session yet running.
 */
export async function startNewGameTouch(ctx) {
  const { page } = ctx;
  await poll(page, async () => {
    const controls = await titleControls(page);
    if (controls && controls.includes('title-any')) return { ok: true, value: controls };
    return { ok: false, detail: 'native title splash not mounted' };
  }, { timeoutMs: 15000, intervalMs: 100, describe: 'native title splash' });
  // R48 gate: a splash tap before the wall-clock gate opens is dropped
  // by the original (stays on splash, so main-0 never mounts), so wait
  // for the real gate with a bounded poll, then prove every advance by
  // waiting for the next genuine touch control before tapping it.
  await waitTitleGate(page, 'touch-title-gate');
  const waitTouchControl = async (controlId, label) => {
    await poll(page, async () => {
      const controls = await titleControls(page);
      if (controls && controls.includes(controlId)) return { ok: true, value: controls };
      return { ok: false, detail: `native title control ${controlId} not mounted (${(controls ?? []).join(',')})` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: `${label} native title ${controlId}` });
  };
  await tapSelector(ctx, 'div[data-native-title-menu] >> button[data-control="title-any"]', 'touch-title-any');
  await waitTouchControl('main-0', 'touch-title-main-0');
  await tapSelector(ctx, 'div[data-native-title-menu] >> button[data-control="main-0"]', 'touch-title-main-0');
  await waitTouchControl('new-0', 'touch-title-new-0');
  await tapSelector(ctx, 'div[data-native-title-menu] >> button[data-control="new-0"]', 'touch-title-new-0');
  await waitTouchControl('fresh-0', 'touch-title-fresh-0');
  await tapSelector(ctx, 'div[data-native-title-menu] >> button[data-control="fresh-0"]', 'touch-title-fresh-0');
  await page.waitForTimeout(800);
  const started = await page.evaluate(() => !!document.querySelector('#inspector pre'));
  if (!started) {
    const noticeHolding = await page.evaluate(() => {
      const btn = document.querySelector('#title-layer button[data-control="fresh-delete-ok"]');
      if (!btn || btn.disabled || btn.hidden) return false;
      const rect = btn.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    });
    if (!noticeHolding) {
      await tapSelector(ctx, 'div[data-native-title-menu] >> button[data-control="fresh-0"]', 'touch-title-fresh-0-retry');
    }
  }
  const sessionLive = await page.evaluate(() => !!document.querySelector('#inspector pre'));
  let notice = null;
  if (!sessionLive) {
    notice = await poll(page, async () => {
      const state = await page.evaluate(() => {
        const btn = document.querySelector('#title-layer button[data-control="fresh-delete-ok"]');
        const live = !!document.querySelector('#inspector pre');
        if (!btn || btn.disabled || btn.hidden) return { visible: false, sessionLive: live };
        const rect = btn.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return { visible: false, sessionLive: live };
        return { visible: true, sessionLive: live };
      });
      if (state.visible) return { ok: true, value: state };
      return { ok: false, detail: 'no fresh-delete notice' };
    }, { timeoutMs: 5000, intervalMs: 100, describe: 'fresh-delete notice probe' }).catch(() => null);
  }
  if (notice) {
    assert.equal(notice.sessionLive, false, 'title holds the staged run until the notice is acknowledged');
    ctx.record({ route: 'startNewGameTouch-fresh-delete-notice' });
    await tapSelector(ctx, '#title-layer >> button[data-control="fresh-delete-ok"]', 'touch-fresh-delete-ok');
    ctx.record({ route: 'startNewGameTouch-fresh-delete-ack' });
  }
  await poll(page, async () => {
    const present = await page.evaluate(() => !!document.querySelector('#inspector pre'));
    if (present) return { ok: true, value: true };
    const status = await page.evaluate(() => document.getElementById('status')?.textContent ?? null);
    return { ok: false, detail: `no session snapshot after touch start (status: ${status})` };
  }, { timeoutMs: 15000, intervalMs: 25, describe: 'session start after native title fresh' });
  ctx.record({ route: 'startNewGameTouch' });
}

/**
 * Investigate a world point through a real touchscreen tap, then drain the
 * resulting dialogue/popups to idle by touch. Records before/after map,
 * inventory types, and useData tuple (item-transfer audit trail).
 */
export async function investigateWorldTouch(ctx, record, label) {
  const { page } = ctx;
  const before = await needSnapshot(page, `${label}:before`);
  assert.ok(snapshotIdle(before), `${label}: room must be idle before touch investigation (wait=${before.wait})`);
  assert.equal(before.mapId, record.mapId, `${label}: expected map ${record.mapId}, on ${before.mapId}`);
  await tapWorld(ctx, record.world, label);
  const result = await driveToIdleTouch(ctx, { label });
  const after = result.snap;
  ctx.record({
    investigate: label,
    via: 'touch-tap',
    eventId: record.eventId,
    beforeMap: before.mapId,
    afterMap: after.mapId,
    beforeInventory: inventoryTypes(before),
    afterInventory: inventoryTypes(after),
    beforeUse: [...(before.useData ?? [])],
    afterUse: [...(after.useData ?? [])],
  });
  return result;
}

/**
 * Normal-mode frame oracle (no ?inspect=1): the page shows nothing but the
 * frame. Asserts the #game canvas is genuinely visible, its rendered box
 * keeps the 240:400 aspect, fits inside the viewport with no page scrolling,
 * and none of the browser chrome stack is effectively visible: no .controls
 * button, no .shortcuts paragraph, no #status, no #inspector, no .panels
 * section. Effective visibility uses getBoundingClientRect + computed
 * display/visibility/opacity/hidden-ancestry: display:none subtrees and
 * zero-area boxes count as hidden, and so does a 1x1 absolutely-positioned
 * zero-clipped box (the screen-reader-only #status paints no tappable or
 * visible box for a player). Returns { frameBox, viewport }.
 */
export async function assertNormalFrameOnly(page, label) {
  const state = await page.evaluate(() => {
    const effVisible = (el) => {
      if (!el || !el.isConnected) return false;
      if (el.closest('[hidden]')) return false;
      const style = getComputedStyle(el);
      if (style.display === 'none') return false;
      if (style.visibility === 'hidden' || style.visibility === 'collapse') return false;
      if (Number(style.opacity) === 0) return false;
      if (style.clip && style.clip.startsWith('rect(')) {
        const nums = (style.clip.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
        if (nums.length === 4 && nums[3] <= nums[1] && nums[2] <= nums[0]) return false;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return false;
      if (rect.width <= 1 && rect.height <= 1 && style.position === 'absolute') return false;
      return true;
    };
    const canvas = document.getElementById('game');
    const canvasRect = canvas ? canvas.getBoundingClientRect() : null;
    const scroller = document.scrollingElement;
    return {
      inspectFlag: document.documentElement.getAttribute('data-inspect'),
      viewport: { w: window.innerWidth, h: window.innerHeight },
      scroll: {
        scrollWidth: scroller ? scroller.scrollWidth : -1,
        scrollHeight: scroller ? scroller.scrollHeight : -1,
      },
      canvas: canvasRect
        ? {
          visible: effVisible(canvas),
          left: canvasRect.left,
          top: canvasRect.top,
          width: canvasRect.width,
          height: canvasRect.height,
        }
        : null,
      chrome: {
        controlsButtons: [...document.querySelectorAll('.controls button')]
          .map((b) => ({ text: b.textContent, visible: effVisible(b) })),
        shortcuts: (() => {
          const el = document.querySelector('.shortcuts');
          return el ? effVisible(el) : null;
        })(),
        status: (() => {
          const el = document.getElementById('status');
          return el ? effVisible(el) : null;
        })(),
        inspector: (() => {
          const el = document.getElementById('inspector');
          return el ? effVisible(el) : null;
        })(),
        panels: (() => {
          const el = document.querySelector('.panels');
          return el ? effVisible(el) : null;
        })(),
      },
    };
  });
  assert.notEqual(state.inspectFlag, '1', `${label}: normal-mode page must not carry the inspect flag`);
  assert.ok(state.canvas, `${label}: #game canvas missing`);
  assert.equal(state.canvas.visible, true, `${label}: #game canvas must be visible in normal mode`);
  assert.ok(state.canvas.width > 0 && state.canvas.height > 0, `${label}: canvas box unreadable`);
  const aspect = state.canvas.width / state.canvas.height;
  assert.ok(Math.abs(aspect - 240 / 400) < 0.02,
    `${label}: canvas keeps the 240:400 aspect (got ${state.canvas.width.toFixed(1)}x${state.canvas.height.toFixed(1)})`);
  const tol = 1;
  assert.ok(state.canvas.left >= -tol && state.canvas.top >= -tol
    && state.canvas.left + state.canvas.width <= state.viewport.w + tol
    && state.canvas.top + state.canvas.height <= state.viewport.h + tol,
  `${label}: frame fits inside the viewport without scrolling `
    + `(box ${state.canvas.left.toFixed(1)},${state.canvas.top.toFixed(1)} `
    + `${state.canvas.width.toFixed(1)}x${state.canvas.height.toFixed(1)} viewport ${state.viewport.w}x${state.viewport.h})`);
  assert.ok(state.scroll.scrollWidth <= state.viewport.w + tol
    && state.scroll.scrollHeight <= state.viewport.h + tol,
  `${label}: no page scrolling in normal mode `
    + `(scroll ${state.scroll.scrollWidth}x${state.scroll.scrollHeight} viewport ${state.viewport.w}x${state.viewport.h})`);
  const visibleControls = state.chrome.controlsButtons.filter((b) => b.visible);
  assert.deepEqual(visibleControls, [], `${label}: no .controls button visible in normal mode`);
  assert.equal(state.chrome.shortcuts, false, `${label}: .shortcuts paragraph must stay hidden in normal mode`);
  assert.equal(state.chrome.status, false, `${label}: #status must stay hidden in normal mode`);
  assert.equal(state.chrome.inspector, false, `${label}: #inspector must stay hidden in normal mode`);
  assert.equal(state.chrome.panels, false, `${label}: .panels section must stay hidden in normal mode`);
  return {
    frameBox: {
      x: +state.canvas.left.toFixed(1),
      y: +state.canvas.top.toFixed(1),
      width: +state.canvas.width.toFixed(1),
      height: +state.canvas.height.toFixed(1),
    },
    viewport: { ...state.viewport },
  };
}


/**
 * Production (no `?inspect=1`) read-only observation: the aria-live regions
 * the app itself renders for every player. `#dialogue-live` mirrors the
 * in-frame text only (`대사 n/m: ...` during dialogue in packs 2-6, the bare
 * page text in pack 1, `<heading>: ...` during popups, empty at room idle
 * in pack 1 and at every other wait); the current wait/map comes from the
 * element's non-announced `data-wait` / `data-map-id` attributes that
 * `syncChrome` keeps next to the text. `#status` carries the latest notify
 * line (e.g. `선택이 반영되었습니다.` after a native choice resumes). Never
 * an input path, never a snapshot.
 */
export async function readProductionLive(page) {
  return page.evaluate(() => ({
    live: document.getElementById('dialogue-live')?.textContent ?? '',
    status: document.getElementById('status')?.textContent ?? '',
    wait: document.getElementById('dialogue-live')?.dataset?.wait ?? '',
    mapId: document.getElementById('dialogue-live')?.dataset?.mapId ?? '',
  }));
}

/**
 * Numeric canvas sampling of logical row rectangles (read-only pixels, never
 * viewed). The pack-1 backing store is 240x400, so logical rects address
 * device pixels 1:1. Returns `{ w, h, rows: [{ index, mean, center }] }`
 * where `mean` is the sampled RGB-sum mean and `center` the center pixel.
 */
export async function sampleCanvasRows(page, rows) {
  assert.ok(Array.isArray(rows) && rows.length >= 1, 'sampleCanvasRows: row rects required');
  return page.evaluate((rects) => {
    const canvas = document.getElementById('game');
    const ctx = canvas.getContext('2d');
    const out = [];
    for (const r of rects) {
      const x0 = Math.max(0, Math.floor(r.x));
      const y0 = Math.max(0, Math.floor(r.y));
      const w = Math.min(canvas.width - x0, Math.ceil(r.w));
      const h = Math.min(canvas.height - y0, Math.ceil(r.h));
      const data = ctx.getImageData(x0, y0, w, h).data;
      let sum = 0;
      let n = 0;
      for (let yy = 0; yy < h; yy += 3) {
        for (let xx = 0; xx < w; xx += 3) {
          const i = (yy * w + xx) * 4;
          sum += data[i] + data[i + 1] + data[i + 2];
          n += 1;
        }
      }
      const ci = (Math.floor(h / 2) * w + Math.floor(w / 2)) * 4;
      out.push({ index: r.index, mean: +(sum / Math.max(1, n)).toFixed(1), center: [data[ci], data[ci + 1], data[ci + 2]] });
    }
    return { w: canvas.width, h: canvas.height, rows: out };
  }, rows.map((r) => ({ index: r.index, x: r.x, y: r.y, w: r.w, h: r.h })));
}

/**
 * Choice-row brightness bar (observed on the M0F21 rows: the selected bar
 * samples ~455, an unselected bar ~15, the bare room behind the rects
 * ~186..224). A live phase-9 choice is exactly one bright row with the rest
 * dark; anything mid is room/transient, never a choice frame.
 */
export const CHOICE_ROW_BRIGHT = 300;
export const CHOICE_ROW_DARK = 100;

/**
 * Pure selection read of row samples: the bright row's index when exactly
 * one row is bright and every other row is dark, else null (room, transient
 * animation frame, or a closed choice — never a guess).
 */
export function choiceSelectionOf(samples) {
  if (!Array.isArray(samples) || samples.length < 2) return null;
  let selected = null;
  for (const sample of samples) {
    if (typeof sample?.mean !== 'number') return null;
    if (sample.mean > CHOICE_ROW_BRIGHT) {
      if (selected !== null) return null;
      selected = sample.index ?? null;
    } else if (sample.mean >= CHOICE_ROW_DARK) {
      return null;
    }
  }
  return selected;
}

/**
 * Real touchscreen tap at a world point with caller-supplied camera/origin
 * (production has no snapshot to read the live camera from; the caller owns
 * the values and this tap landing-verifies them). The mapping mirrors
 * `worldToBrowser` (screen = world - camera + origin through the current
 * canvas rect). Landing is proven by the room leaving idle (the `data-wait`
 * hook leaves `idle`) within budget — a wrong camera fails loud here,
 * never silently.
 */
export async function tapWorldProduction(ctx, world, camera, origin, label) {
  assert.ok(world && Number.isFinite(world.x) && Number.isFinite(world.y), `${label}: world point required`);
  assert.ok(camera && Number.isFinite(camera.x) && Number.isFinite(camera.y), `${label}: camera required`);
  assert.ok(origin && Number.isFinite(origin.x) && Number.isFinite(origin.y), `${label}: origin required`);
  const sx = world.x - camera.x + origin.x;
  const sy = world.y - camera.y + origin.y;
  assert.ok(sx >= 0 && sx <= 240 && sy >= 0 && sy <= 400,
    `${label}: screen (${sx.toFixed(1)},${sy.toFixed(1)}) outside the 240x400 frame`);
  const { page } = ctx;
  await page.evaluate(() => {
    document.getElementById('game')?.scrollIntoView({ block: 'center', inline: 'center' });
  });
  await page.waitForTimeout(150);
  const rect = await page.evaluate(() => {
    const canvas = document.getElementById('game');
    if (!canvas) return null;
    const box = canvas.getBoundingClientRect();
    return { left: box.left, top: box.top, width: box.width, height: box.height };
  });
  assert.ok(rect && rect.width > 0 && rect.height > 0, `${label}: canvas rect unreadable — no touch surface`);
  await tapPoint(ctx, rect.left + (sx * rect.width) / 240, rect.top + (sy * rect.height) / 400, label);
  ctx.record({
    tap: label,
    world: { ...world },
    screen: { x: +sx.toFixed(1), y: +sy.toFixed(1) },
    camera: { ...camera },
    origin: { ...origin },
  });
  await poll(page, async () => {
    const { live, wait } = await readProductionLive(page);
    if (wait !== 'idle') return { ok: true, value: live.slice(0, 80) };
    return { ok: false, detail: 'room still idle — tap missed its hotspot' };
  }, { timeoutMs: 15000, intervalMs: 100, describe: `${label} tap lands (room leaves idle)` });
  return { x: sx, y: sy };
}

/**
 * Drain dialogue/popups to room idle through touch alone in production:
 * the `data-wait` hook is the oracle (`dialogue` taps advance, `popup`
 * taps the genuine control or the frame, `idle` is room idle, any other
 * wait is a transient). Any unknown wait state, any stall without a live
 * change, or the step budget throws loudly.
 */
export async function driveToIdleProduction(ctx, { timeoutMs = 300000, tapWaitMs = 300, label = 'drive-prod' } = {}) {
  const { page } = ctx;
  let taps = 0;
  let sawDialogue = false;
  let lastLive = null;
  let lastChange = Date.now();
  const start = Date.now();
  for (;;) {
    if (Date.now() - start > timeoutMs) {
      throw new Error(`${label}: step budget exceeded without reaching idle`);
    }
    const { live, status, wait, mapId } = await readProductionLive(page);
    await throwOnStatusError(page, label);
    if (wait === 'idle') {
      ctx.record({ route: label, idle: true, taps, sawDialogue, live: live.slice(0, 120), wait, mapId });
      return { taps, sawDialogue, live, status, wait, mapId };
    }
    if (live !== lastLive) {
      lastLive = live;
      lastChange = Date.now();
    } else if (Date.now() - lastChange > 30000) {
      throw new Error(`${label}: stalled 30s without a live change at ${JSON.stringify(live.slice(0, 80))}`);
    }
    if (wait === 'dialogue') {
      sawDialogue = true;
      await tapDialogueAdvance(ctx, label);
      taps += 1;
      await page.waitForTimeout(tapWaitMs);
      continue;
    }
    if (wait === 'popup') {
      const controls = await popupControls(page);
      assert.ok(controls.acquire || controls.nativeEnter, `${label}: no touch-acknowledgeable popup control`);
      if (await tapPopupControl(ctx, controls, label)) taps += 1;
      await page.waitForTimeout(tapWaitMs);
      continue;
    }
    if (live === '') {
      await page.waitForTimeout(100);
      continue;
    }
    throw new Error(`${label}: unknown live state ${JSON.stringify(live.slice(0, 120))} wait=${JSON.stringify(wait)}`);
  }
}

/**
 * Drain dialogue/popups by touch until the blocking choice paints (the
 * destination), in production: the `data-wait` hook carries `select` at the
 * choice and the row rects show exactly one bright bar. The pattern must
 * hold stable across two samples 200ms apart (single-frame flukes never
 * count). Room idle (`data-wait` = `idle`) instead of the choice throws
 * naming the missing leg.
 */
export async function driveToSelectProduction(ctx, { rows, timeoutMs = 300000, tapWaitMs = 300, label = 'drive-select-prod' } = {}) {
  assert.ok(Array.isArray(rows) && rows.length >= 2, `${label}: choice row rects required`);
  const { page } = ctx;
  let taps = 0;
  let stable = 0;
  let lastSelected = null;
  let lastLive = null;
  let lastChange = Date.now();
  const start = Date.now();
  for (;;) {
    if (Date.now() - start > timeoutMs) {
      throw new Error(`${label}: step budget exceeded without reaching the choice`);
    }
    const { live, wait } = await readProductionLive(page);
    await throwOnStatusError(page, label);
    if (wait === 'idle') {
      throw new Error(`${label}: reached room idle instead of the expected choice`);
    }
    if (live !== lastLive) {
      lastLive = live;
      lastChange = Date.now();
    } else if (Date.now() - lastChange > 30000) {
      throw new Error(`${label}: stalled 30s without a live change at ${JSON.stringify(live.slice(0, 80))}`);
    }
    if (live === '') {
      const sample = await sampleCanvasRows(page, rows);
      const selected = choiceSelectionOf(sample.rows);
      if (selected !== null) {
        if (selected === lastSelected) {
          stable += 1;
        } else {
          stable = 1;
          lastSelected = selected;
        }
        if (stable >= 2) {
          ctx.record({ route: label, stopped: 'select', taps, selected, pixels: sample.rows });
          return { taps, selected, pixels: sample.rows, canvas: { w: sample.w, h: sample.h } };
        }
        await page.waitForTimeout(200);
        continue;
      }
      stable = 0;
      lastSelected = null;
      await page.waitForTimeout(100);
      continue;
    }
    stable = 0;
    lastSelected = null;
    if (wait === 'dialogue') {
      await tapDialogueAdvance(ctx, label);
      taps += 1;
      await page.waitForTimeout(tapWaitMs);
      continue;
    }
    if (wait === 'popup') {
      const controls = await popupControls(page);
      assert.ok(controls.acquire || controls.nativeEnter, `${label}: no touch-acknowledgeable popup control`);
      if (await tapPopupControl(ctx, controls, label)) taps += 1;
      await page.waitForTimeout(tapWaitMs);
      continue;
    }
    throw new Error(`${label}: unknown live state ${JSON.stringify(live.slice(0, 120))} wait=${JSON.stringify(wait)}`);
  }
}
