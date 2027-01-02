/** Pack-1 choice answered BY TOUCH on the full phone profile.
 *
 * The pack-1 select row's BUILT-UNTESTED cell: the port renders the M0F21
 * choice through `src/packs/rop1/presentation/render/native-choice.js` and answers taps through the
 * rect hit-test in `src/packs/rop1/presentation/ui/native-choice.js` (tap a different row selects,
 * tap the already-selected row confirms) — but `native-choice-menu`
 * (id `native-choice-menu`) is desktop-only (mouse/keyboard). This case
 * mirrors the shape of `rop2-select-touch` (the project's first
 * ASSERTED-PASSING cell): every product input is a genuine touchscreen tap
 * (`page.touchscreen.tap` ONLY — never `page.mouse`, `page.click`, or
 * keyboard), the tapped point is derived from the LIVE-measured choice-row
 * rect (never a baked coordinate), and the case asserts the option the VM
 * resolved (immediate quest bit), not merely that a tap landed.
 *
 * Route (all touch): CONSTRUCTED PROFILE staging (ordinary isolated saved
 * profile with ending1 unlocked — storage setup, not product input, exactly
 * like `native-choice-menu`), real title NEW CYCLE rows by touch, real
 * second-cycle opening drain by touch, door event2 + box event13 legs by
 * touch, cutter arm by touch (bag select-then-confirm + popup confirm),
 * box use to the M0F21 select by touch — then the graded part: tap the
 * row-1 choice rect (selects), tap it again (confirms), assert quest2 set /
 * quest1 clear with the VM out of `wait:select`.
 *
 * Expected oracle (same as the desktop sentinel): M0F21 labels
 * ['이건 꿈이다', '아니, 현실이다'], body hint '...나는 생각했다.',
 * answering row 1 commits quest bit 2 (ops 50/51 -> EventMgr_setSelect
 * @0x36c74; quest write is the VM's resolution, read from the snapshot).
 *
 * Rules honored: browser-live via real touchscreen taps; ?inspect=1
 * snapshots stay read-only observation; no VM mutation, flags, mocks,
 * cheats, or auto-wins.
 */
import assert from 'node:assert/strict';
import {
  checkpointShot,
  eventBit,
  inventoryTypes,
  needSnapshot,
  poll,
  snapKey,
  snapshotIdle,
  switch2bit,
} from './helpers.mjs';
import {
  driveToIdleTouch,
  investigateWorldTouch,
  tapDialogueAdvance,
  tapPopupControl,
  tapSelector,
  tapWorld,
  tapCanvasLogical,
} from './mobile-touch.mjs';
import { popupControls, waitTitleGate } from './routes.mjs';
import { ITEM_NAMES } from './routes-data.mjs';
import { M0F21_BODY_HINT, M0F21_LABELS } from './native-choice-menu.mjs';

/** Full phone profile — byte-identical to the registry MOBILE_CONTEXT_OPTIONS. */
export const ROP1_CHOICE_TOUCH_PROFILE = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};

/** Source-authored map-0 legs (same as the desktop sentinel). */
const DOOR = Object.freeze({ mapId: 0, world: Object.freeze({ x: 95.1, y: 127.2 }), eventId: 2 });
const BOX = Object.freeze({ mapId: 0, world: Object.freeze({ x: 179.8, y: 150 }), eventId: 13 });

/** Constructed profile envelope: ending1 unlocked, nothing earned here. */
const CONSTRUCTED_PROFILE = Object.freeze({
  format: 'roomofprey-profile-v1',
  version: 1,
  options: Object.freeze([5, 0, 0, 3, 0]),
  endings: Object.freeze([2, 0, 0]),
});

/** Fail fast on a real host status error (observation only). */
async function throwOnStatusError(page, label) {
  const text = await page.evaluate(() => document.getElementById('status')?.textContent ?? '');
  if (text.startsWith('오류') || text.includes('미구현 구간에서 멈췄습니다')) {
    throw new Error(`${label}: host status error: ${text.slice(0, 300)}`);
  }
}

/** Select-then-confirm tap on a genuine title control (touch only). */
async function tapRowTwice(ctx, selector, probe, step) {
  await tapSelector(ctx, selector, step);
  await ctx.page.waitForTimeout(400);
  if (await probe()) return;
  await tapSelector(ctx, selector, `${step}-confirm`);
  await ctx.page.waitForTimeout(400);
  assert.ok(await probe(), `${step}: advances after select-then-confirm`);
}

/** Read the native choice rows (read-only oracle, never a driver). */
function readChoiceRows(page) {
  return page.evaluate(() => {
    const layer = document.getElementById('native-choice-layer');
    if (!layer || layer.hidden) return null;
    const canvas = document.getElementById('game');
    const cr = canvas ? canvas.getBoundingClientRect() : null;
    const rows = [...layer.querySelectorAll('button[data-choice-action="row"]')].map((b) => {
      const r = b.getBoundingClientRect();
      return {
        index: b.getAttribute('data-index'),
        pressed: b.getAttribute('aria-pressed'),
        box: { x: r.x, y: r.y, width: r.width, height: r.height },
      };
    });
    return {
      rows,
      choiceId: layer.getAttribute('data-choice-id') ?? null,
      canvas: cr ? { x: cr.x, y: cr.y, width: cr.width, height: cr.height } : null,
    };
  });
}

/**
 * Drain dialogue/popups by touch until the choice waits (touch only).
 * Same barrier/identity discipline as driveToIdleTouch, but the select wait
 * is the destination (returned), never a block. Minigame/gameover/credits
 * and a room-idle settle throw naming the missing leg.
 */
async function driveToSelectTouch(ctx, { timeoutMs = 300000, intervalMs = 50, label = 'drive-select' } = {}) {
  const { page } = ctx;
  const mapsSeen = [];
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
      throw new Error(`${label}: step budget exceeded after ${steps} steps without reaching the choice`);
    }
    const snap = await needSnapshot(page, label);
    noteMap(snap.mapId);
    await throwOnStatusError(page, label);
    if (snap.error || snap.wait === 'blocked') {
      const detail = snap.error ?? { message: 'session blocked' };
      throw new Error(`${label}: halt boundary at map ${snap.mapId}: ${detail.message ?? 'blocked'}`);
    }
    if (snap.wait === 'select') {
      ctx.record({ route: label, stopped: 'select', steps, mapsSeen });
      return { snap, mapsSeen, steps };
    }
    if (snap.wait === 'minigame' || snap.wait === 'gameover' || snap.wait === 'credits') {
      throw new Error(`${label}: BLOCKED at ${snap.wait} handoff instead of the expected choice [map ${snap.mapId}]`);
    }
    if (snapshotIdle(snap)) {
      throw new Error(`${label}: reached room idle on map ${snap.mapId} instead of the expected choice`);
    }
    if (snap.wait === 'dialogue' || snap.wait === 'popup') {
      if (snap.wait === 'dialogue') {
        const identity = `${snap.mapId}:${snap.funcId}:${snap.dialogue?.profileId ?? ''}:${snap.dialogue?.textId ?? ''}`;
        let tapped = false;
        for (;;) {
          const live = await needSnapshot(page, `${label}:dialogue-barrier`);
          noteMap(live.mapId);
          const liveIdentity = `${live.mapId}:${live.funcId}:${live.dialogue?.profileId ?? ''}:${live.dialogue?.textId ?? ''}`;
          if (live.wait === 'select') break;
          if (live.wait !== 'dialogue' || liveIdentity !== identity) break;
          const fresh = await needSnapshot(page, `${label}:dialogue-commit`);
          noteMap(fresh.mapId);
          const freshIdentity = `${fresh.mapId}:${fresh.funcId}:${fresh.dialogue?.profileId ?? ''}:${fresh.dialogue?.textId ?? ''}`;
          if (fresh.wait === 'select') break;
          if (fresh.wait !== 'dialogue' || freshIdentity !== identity) break;
          await tapDialogueAdvance(ctx, label);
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
        if (live.wait === 'select') break;
        if (live.wait !== 'popup' || `${live.mapId}:${live.funcId}:${popupIdentity(live.popup)}` !== identity) break;
        const controls = await popupControls(page);
        if (controls.acquire || controls.nativeEnter) {
          const fresh = await needSnapshot(page, `${label}:popup-commit`);
          noteMap(fresh.mapId);
          if (fresh.wait === 'select') break;
          if (fresh.wait !== 'popup' || `${fresh.mapId}:${fresh.funcId}:${popupIdentity(fresh.popup)}` !== identity) break;
          tapped = (await tapPopupControl(ctx, controls, label)) !== null;
          break;
        }
        assert.fail(
          `${label}: no touch-acknowledgeable popup control after barrier (map ${live.mapId} identity ${identity})`,
        );
      }
      if (tapped) steps += 1;
      await page.waitForTimeout(intervalMs);
      continue;
    }
    const key = snapKey(snap);
    if (key !== lastKey) {
      lastKey = key;
      lastChange = Date.now();
    } else if (Date.now() - lastChange > 30000) {
      throw new Error(`${label}: stalled 30s without snapshot change at ${key} (map ${snap.mapId})`);
    }
    await page.waitForTimeout(intervalMs);
  }
}

/** Notebook overview open (read-only DOM oracle, no VM access). */
function overviewOpen(page) {
  return page.evaluate(() => document.getElementById('native-menu-layer')?.hidden === false);
}

/**
 * Arm the cutter by touch (touch only): MENU softkey opens the notebook,
 * overview-confirm enters the 15-slot bag, the cutter slot is selected then
 * confirmed into its popup, popup row 0 is selected then confirmed into the
 * [13,0,0] use tuple. Every step is a real touchscreen tap on the genuine
 * control (select-then-confirm retaps where the native owner requires it).
 */
async function armCutterTouch(ctx, label) {
  const { page } = ctx;
  await tapCanvasLogical(ctx, 216, 390, `${label}:menu-softkey`);
  await poll(page, async () => (
    await overviewOpen(page)
      ? { ok: true, value: true }
      : { ok: false, detail: 'notebook overview never opened' }
  ), { timeoutMs: 3000, intervalMs: 10, describe: `${label} notebook opens by touch` });
  await tapSelector(ctx, '#native-menu-layer >> button[data-menu-action="overview-confirm"]', `${label}:open-bag`);
  await poll(page, async () => {
    const n = await page.evaluate(() => document.querySelectorAll('#native-menu-layer button[data-menu-action="slot"]').length);
    return n === 15 ? { ok: true, value: n } : { ok: false, detail: `bag slots ${n}` };
  }, { timeoutMs: 10000, intervalMs: 50, describe: `${label} item-bag leaf opens by touch` });
  const slot = await page.evaluate((wanted) => {
    const layer = document.getElementById('native-menu-layer');
    const btn = [...(layer?.querySelectorAll('button[data-menu-action="slot"]') ?? [])]
      // S08-01: the pack-1 slot name is the drawn item name only (no index prefix).
      .find((b) => (b.getAttribute('aria-label') ?? '') === wanted);
    return btn ? btn.getAttribute('data-slot') : null;
  }, ITEM_NAMES[13]);
  assert.ok(slot !== null && slot !== '', `${label}: cutter slot found for ${ITEM_NAMES[13]}`);
  const slotSel = `#native-menu-layer >> button[data-menu-action="slot"][data-slot="${slot}"]`;
  const popupOpen = () => page.evaluate(() => (
    document.querySelectorAll('#native-menu-layer button[data-menu-action="popup"]').length === 4
  ));
  await tapSelector(ctx, slotSel, `${label}:slot-select`);
  await page.waitForTimeout(400);
  if (!(await popupOpen())) {
    await tapSelector(ctx, slotSel, `${label}:slot-confirm`);
    await page.waitForTimeout(400);
  }
  assert.equal(await popupOpen(), true, `${label}: cutter popup opens by touch`);
  const popupSel = '#native-menu-layer >> button[data-menu-action="popup"][data-index="0"]';
  await tapSelector(ctx, popupSel, `${label}:popup-select`);
  await page.waitForTimeout(400);
  const armed = await poll(page, async () => {
    const live = await needSnapshot(page, `${label}:armed`);
    const use = [...(live.useData ?? [])];
    return (use[0] === 13 && use[1] === 0 && use[2] === 0)
      ? { ok: true, value: live }
      : { ok: false, detail: `useData [${use}] (want [13,0,0])` };
  }, { timeoutMs: 15000, intervalMs: 25, describe: `${label} arm tuple` }).catch(() => null);
  if (!armed) {
    await tapSelector(ctx, popupSel, `${label}:popup-confirm`);
    await page.waitForTimeout(400);
  }
  const snap = await poll(page, async () => {
    const live = await needSnapshot(page, `${label}:armed-confirm`);
    const use = [...(live.useData ?? [])];
    return (use[0] === 13 && use[1] === 0 && use[2] === 0)
      ? { ok: true, value: live }
      : { ok: false, detail: `useData [${use}] (want [13,0,0])` };
  }, { timeoutMs: 15000, intervalMs: 25, describe: `${label} arm tuple after confirm` });
  assert.deepEqual([...(snap.useData ?? [])], [13, 0, 0], `${label}: cutter armed [cutter, slot0, actor0] by touch`);
  assert.equal(await overviewOpen(page), false, `${label}: use returns to the room`);
  ctx.record({ armItem: label, picked: ITEM_NAMES[13], slot, useData: [...(snap.useData ?? [])], via: 'touchscreen' });
  return { snap };
}

export const rop1ChoiceTouch = {
  id: 'rop1-choice-touch',
  title: 'Pack-1 choice at the M0F21 site answers a non-default row by genuine touchscreen tap on the choice rect (select follows, confirm resolves quest2)',
  layer: 'browser-live',
  tags: ['rop1', 'mobile', 'touch', 'choice'],
  timeoutMs: 600_000,
  contextOptions: {
    ...ROP1_CHOICE_TOUCH_PROFILE,
    viewport: { ...ROP1_CHOICE_TOUCH_PROFILE.viewport },
  },
  run: async (ctx) => {
    const { page } = ctx;
    const mapsSeen = [];
    const base = String(ctx.baseUrl).replace(/\/+$/, '');

    // (0) CONSTRUCTED PROFILE setup once in this isolated context (storage
    // setup, not product input — exactly like the desktop sentinel).
    await page.goto(`${base}/?game=1`, { waitUntil: 'domcontentloaded' });
    await page.evaluate((profile) => {
      window.localStorage.setItem('roomofprey.profile', JSON.stringify(profile));
    }, { ...CONSTRUCTED_PROFILE, options: [...CONSTRUCTED_PROFILE.options], endings: [...CONSTRUCTED_PROFILE.endings] });
    const stored = await page.evaluate(() => {
      try {
        return { present: true, value: JSON.parse(window.localStorage.getItem('roomofprey.profile')) };
      } catch (error) {
        return { present: true, parseError: String(error) };
      }
    });
    assert.deepEqual(stored.value?.endings, [2, 0, 0], 'choice-touch: constructed profile endings [2,0,0] staged');

    // (1) Real title NEW CYCLE rows by touch (splash -> main game-start ->
    // new row 1 (continue) -> confirm row 1 (2회차 재도전)), every step a
    // real touchscreen tap with select-then-confirm retaps.
    await page.goto(`${base}/?inspect=1`, { waitUntil: 'domcontentloaded' });
    await poll(page, async () => {
      const controls = await page.evaluate(() => (
        [...(document.querySelector('div[data-native-title-menu]')
          ?.querySelectorAll('button[data-control]') ?? [])].map((b) => b.getAttribute('data-control'))
      ));
      if (controls && controls.includes('title-any')) return { ok: true, value: controls };
      return { ok: false, detail: 'native title splash not mounted' };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'choice-touch native title splash' });
    await waitTitleGate(page, 'choice-touch title gate');
    await tapSelector(ctx, 'div[data-native-title-menu] >> button[data-control="title-any"]', 'choice-touch-title-any');
    await poll(page, async () => {
      const live = await page.evaluate(() => (
        [...(document.querySelector('div[data-native-title-menu]')
          ?.querySelectorAll('button[data-control]') ?? [])].map((b) => b.getAttribute('data-control'))
      ));
      if (live && live.includes('main-0')) return { ok: true, value: live };
      return { ok: false, detail: `title did not advance to main (${(live ?? []).join(',')})` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'choice-touch title advances to main' });
    await tapSelector(ctx, 'div[data-native-title-menu] >> button[data-control="main-0"]', 'choice-touch-title-main-0');
    await poll(page, async () => {
      const live = await page.evaluate(() => (
        [...(document.querySelector('div[data-native-title-menu]')
          ?.querySelectorAll('button[data-control]') ?? [])].map((b) => b.getAttribute('data-control'))
      ));
      if (live && live.includes('new-1')) return { ok: true, value: live };
      return { ok: false, detail: `title did not advance to new (${(live ?? []).join(',')})` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'choice-touch title advances to new' });
    await tapRowTwice(ctx,
      'div[data-native-title-menu] >> button[data-control="new-1"]',
      () => page.evaluate(() => !!document.querySelector('#title-layer button[data-control="continue-0"]')),
      'choice-touch-new-1');
    const continueOffered = await page.evaluate(() => {
      const btn = document.querySelector('#title-layer button[data-control="continue-1"]');
      if (!btn || btn.disabled || btn.hidden) return false;
      const rect = btn.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    });
    assert.equal(continueOffered, true, 'choice-touch: continue-1 (2회차 재도전) offered for the constructed ending1 profile');
    await tapRowTwice(ctx,
      '#title-layer >> button[data-control="continue-1"]',
      () => page.evaluate(() => !!document.querySelector('#inspector pre')),
      'choice-touch-continue-1');
    const entered = await poll(page, async () => {
      const live = await needSnapshot(page, 'choice-touch:newcycle-entered');
      if (live.mapId === 105) return { ok: true, value: live };
      return { ok: false, detail: `map=${live.mapId} wait=${live.wait}` };
    }, { timeoutMs: 60000, intervalMs: 50, describe: 'choice-touch new-cycle enters map 105' });
    assert.equal(entered.clearCount, 1, 'choice-touch: constructed new-cycle runs clearCount 1');

    // (2) Real second-cycle opening drain by touch to map-0 idle.
    const opening = await driveToIdleTouch(ctx, { label: 'choice-touch-opening' });
    mapsSeen.push(...opening.mapsSeen);
    assert.ok(opening.mapsSeen.includes(105), 'choice-touch: opening visits 105');
    assert.ok(opening.mapsSeen.includes(106), 'choice-touch: opening visits 106');
    assert.equal(opening.snap.mapId, 0, 'choice-touch: opening ends on map 0');
    assert.ok(snapshotIdle(opening.snap), 'choice-touch: map 0 idle before choice legs');

    // (3) Source-authored legs by touch: door event2, box event13 cutter13.
    const door = await investigateWorldTouch(ctx, { ...DOOR }, 'choice-touch-door');
    mapsSeen.push(...door.mapsSeen.filter((m) => !mapsSeen.includes(m)));
    assert.equal(eventBit(door.snap, 2), 1, 'choice-touch: door event switch 2 set by touch');
    const box = await investigateWorldTouch(ctx, { ...BOX }, 'choice-touch-box');
    assert.deepEqual(inventoryTypes(box.snap), [13], 'choice-touch: box grants cutter13 by touch');

    // (4) Arm the cutter by touch, then use the box by touch to the select.
    await armCutterTouch(ctx, 'choice-touch-arm');
    const before = await needSnapshot(page, 'choice-touch:use-before');
    assert.ok(snapshotIdle(before), `choice-touch: room must be idle before touch use (wait=${before.wait})`);
    await tapWorld(ctx, { ...BOX.world }, 'choice-touch-use-box');
    const choice = await driveToSelectTouch(ctx, { label: 'choice-touch-to-select' });
    mapsSeen.push(...choice.mapsSeen.filter((m) => !mapsSeen.includes(m)));
    assert.equal(choice.snap.mapId, 0, 'choice-touch: choice waits on map 0');
    const snapLabels = (choice.snap.select?.options ?? []).map((o) => o.labelText);
    assert.deepEqual(snapLabels, [...M0F21_LABELS], 'choice-touch: M0F21 original labels');
    const body = choice.snap.dialogue?.rawText ?? '';
    assert.ok(body.includes(M0F21_BODY_HINT), 'choice-touch: raw dialogue body preserved');
    const choiceId = choice.snap.select?.id;
    assert.ok(typeof choiceId === 'string' && choiceId.length > 0, 'choice-touch: pending select id');
    await checkpointShot(ctx, 'choice-touch-select');

    // (5) Derive the LIVE choice-row rects (never baked geometry): the row-1
    // button's measured box projected through the current canvas rect into
    // logical 240x400 coordinates. The tap below lands inside that rect.
    const measured = await readChoiceRows(page);
    assert.ok(measured && measured.canvas, 'choice-touch: game canvas rect readable');
    const row1 = (measured.rows ?? []).find((r) => r.index === '1');
    assert.ok(row1, 'choice-touch: choice row 1 mounted');
    const tapPoint = {
      x: ((row1.box.x + row1.box.width / 2 - measured.canvas.x) / measured.canvas.width) * 240,
      y: ((row1.box.y + row1.box.height / 2 - measured.canvas.y) / measured.canvas.height) * 400,
    };
    assert.ok(tapPoint.x >= 0 && tapPoint.x <= 240 && tapPoint.y >= 0 && tapPoint.y <= 400,
      `choice-touch: row-1 tap point lies in the 240x400 frame (got ${tapPoint.x.toFixed(1)},${tapPoint.y.toFixed(1)})`);
    const startSel = (measured.rows ?? []).find((r) => r.pressed === 'true');
    assert.equal(startSel ? startSel.index : '0', '0', 'choice-touch: selection starts at row 0');
    ctx.record({
      renderedRow: { index: '1', box: { ...row1.box }, logical: { x: +tapPoint.x.toFixed(1), y: +tapPoint.y.toFixed(1) } },
    });

    // (6) MOVE by touch: tap the row-1 choice rect through the real
    // touchscreen. The native select-then-confirm owner selects the tapped
    // row WITHOUT committing (same pending id, still waiting).
    await tapSelector(ctx, '#native-choice-layer >> button[data-choice-action="row"][data-index="1"]', 'choice-touch-row-1');
    const moved = await poll(page, async () => {
      const live = await needSnapshot(page, 'choice-touch:moved');
      if (live.wait === 'select' && live.select?.id === choiceId && live.select?.selected === 1) {
        return { ok: true, value: live };
      }
      return { ok: false, detail: `wait=${live.wait} selected=${live.select?.selected} id=${live.select?.id}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'touch tap on row 1 selects it without committing' });
    assert.equal(moved.select?.confirmed ?? false, false, 'choice-touch: no quest commit on select');
    const movedRows = await readChoiceRows(page);
    assert.deepEqual(
      (movedRows.rows ?? []).filter((r) => r.pressed === 'true').map((r) => r.index),
      ['1'],
      'choice-touch: row 1 pressed after the move tap (cursor proof in the paint, not only the snapshot)',
    );

    // (7) CONFIRM by touch: tap the same row rect again. The VM resolves
    // row 1 — quest bit 2 set, quest bit 1 clear — and leaves the select
    // wait (ops 50/51 -> EventMgr_setSelect @0x36c74 resolution).
    await tapSelector(ctx, '#native-choice-layer >> button[data-choice-action="row"][data-index="1"]', 'choice-touch-row-1-confirm');
    const after = await poll(page, async () => {
      const live = await needSnapshot(page, 'choice-touch:confirmed');
      if (live.wait !== 'select') return { ok: true, value: live };
      return { ok: false, detail: `wait=${live.wait}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'touch tap on the selected row confirms' });
    assert.equal(switch2bit(after, 'quest', 2), 1, 'choice-touch: quest2 set by the touch-confirmed row');
    assert.equal(switch2bit(after, 'quest', 1), 0, 'choice-touch: quest1 clear on the other branch');
    await checkpointShot(ctx, 'choice-touch-confirmed');
    ctx.record({
      case: 'rop1-choice-touch',
      mapsSeen: [...new Set(mapsSeen)],
      labels: [...M0F21_LABELS],
      answerRow: 1,
      resolvedQuest2: switch2bit(after, 'quest', 2),
      waitAfter: after.wait,
    });
    return {
      coverage: { maps: [...new Set(mapsSeen)], endings: [], features: ['rop1', 'choice-box', 'choice-touch'] },
      answerRow: 1,
      resolvedQuest2: 1,
    };
  },
};
