/** Pack-1 choice answered BY CANVAS TOUCH in PRODUCTION (no `?inspect=1`).
 *
 * The player report this pins: on a phone, in the second cycle, the opening
 * "이건 꿈이다 / 아니, 현실이다" choice (M0F21: map 0, function 21, opcode 51
 * [64,65,66,1,2]) does not advance. Every existing browser proof of this
 * choice runs under `?inspect=1` and taps the DOM row BUTTONS of
 * `#native-choice-layer` — but in production that layer is torn down and
 * hidden (the `[audit-B] dom-row-layer-extra-input` block), so a phone tap
 * lands on the CANVAS and routes through `routeCanvasPointer` into
 * `choiceOwner.controller.handleTap` (inclusive select-then-confirm,
 * EventMgr_checkTouchSelect @0x35670) — a path with no browser proof at all.
 *
 * This case IS the reviewer scenario, end to end on the production page:
 * constructed profile staging (ending 1 unlocked — storage setup, not
 * product input), real title NEW CYCLE rows by touch, real second-cycle
 * opening drain by touch, door event2 + box event13 legs by touch, cutter
 * arm by touch (bag select-then-confirm + popup confirm), box use to the
 * M0F21 select by touch — then the graded part: tap the CANVAS at row 1's
 * live rect (derived from `computeChoiceLayout` projected through the
 * canvas bounding rect, never a baked coordinate) once (select) and again
 * (confirm).
 *
 * Production observation is read-only and product-rendered only (no
 * snapshot exists here by construction): the `#dialogue-live` aria region
 * (dialogue/idle mirror), `#status` (the latest notify line; pack 1 writes no
 * resume sentence on choice close, so `#status` is unchanged across
 * confirm), and numeric canvas pixel sampling of the
 * choice rows. Quest-2 resolution is proven behaviorally and exactly: the
 * VM sets the quest bit in `beginSelectConfirm` before any resume, and the
 * ONLY script path to the observed post-choice line (`...분명한 현실이다`,
 * map-0 string 94, function 29 via condition-14 branch 2 on quest 2) runs
 * with quest 2 set — a wrong branch would show function 28's dream lines
 * instead. No VM mutation, flags, mocks, cheats, or auto-wins; every
 * product input is a genuine touchscreen tap (`page.touchscreen.tap` ONLY).
 */
import assert from 'node:assert/strict';
import { poll, waitForBoot } from './helpers.mjs';
import {
  choiceSelectionOf,
  driveToIdleProduction,
  driveToSelectProduction,
  readProductionLive,
  sampleCanvasRows,
  tapCanvasLogical,
  tapSelector,
  tapWorldProduction,
} from './mobile-touch.mjs';
import { waitTitleGate } from './routes.mjs';
import { ITEM_NAMES } from './routes-data.mjs';
import { M0F21_LABELS } from './native-choice-menu.mjs';
import { computeChoiceLayout } from '../../src/packs/rop1/presentation/ui/native-choice.js';

/** Full phone profile — byte-identical to the registry MOBILE_CONTEXT_OPTIONS. */
export const ROP1_CHOICE_TOUCH_LIVE_PROFILE = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};

/** Source-authored map-0 legs (same world points as the inspect sibling). */
const DOOR = Object.freeze({ mapId: 0, world: Object.freeze({ x: 95.1, y: 127.2 }), eventId: 2 });
const BOX = Object.freeze({ mapId: 0, world: Object.freeze({ x: 179.8, y: 150 }), eventId: 13 });

/** Constructed profile envelope: ending1 unlocked, nothing earned here. */
const CONSTRUCTED_PROFILE = Object.freeze({
  format: 'roomofprey-profile-v1',
  version: 1,
  options: Object.freeze([5, 0, 0, 3, 0]),
  endings: Object.freeze([2, 0, 0]),
});

/**
 * Map-0 tap frame (275x206 room image, viewport origin (0,97)): the live
 * camera cannot be read in production, so each leg carries the camera the
 * route deterministically holds there — map-entry (17,0) for the door tap,
 * post-door (0,0) for the box tap (door functions 5/6/7/8 all smooth-move
 * to world-center (78,102), clamped to x0/y0), post-box (35,0) for the use
 * tap (box functions smooth-move to (174,144), clamped to x35/y0). Observed
 * in a snapshot-backed probe run AND cross-checked against the decoded
 * opcode-2 targets; every tap landing-verifies (a wrong camera fails loud
 * at the tap, never silently).
 */
const MAP0_ORIGIN = Object.freeze({ x: 0, y: 97 });
const CAM_ENTRY = Object.freeze({ x: 17, y: 0 });
const CAM_AFTER_DOOR = Object.freeze({ x: 0, y: 0 });
const CAM_AFTER_BOX = Object.freeze({ x: 35, y: 0 });

/** Map-0 identity via the non-announced hook: pack 1 draws no idle sentence (GameFrame_Render 0x3dad4 has no text call), so map 0 is proven by `data-wait` = `idle` plus `data-map-id` = `0`. */
const MAP0_ID = '0';
/** Quest-2 branch first line (map-0 string 94, function 29): the commit proof. */
/** Whitespace-stripped: the aria mirror joins wrapped lines with spaces and the layout may break mid-word, so the branch match runs on the flattened line. */
const QUEST2_BRANCH_TEXT = '분명한현실이다';
/** Pack-1 choice close writes no resume sentence. EventMgr_KeyPressed 0x37980-0x37990
 * sets phase 8 and the quest switch (setQuestSwitch 0x3b830), then branches to
 * EventMgr_keyPressedInTextBox 0x35450, which only stores a flag and returns with
 * no text call. The port mirrors this: the choice afterResume in src/app.js passes
 * null for pack 1, so `if (message) notify(message)` no-ops. `#status` therefore
 * keeps its pre-confirm value across confirm, proven below against atSelect.status. */

/** Select-then-confirm tap on a genuine title control (touch only). */
async function tapRowTwice(ctx, selector, probe, step) {
  await tapSelector(ctx, selector, step);
  await ctx.page.waitForTimeout(400);
  if (await probe()) return;
  await tapSelector(ctx, selector, `${step}-confirm`);
  await ctx.page.waitForTimeout(400);
  assert.ok(await probe(), `${step}: advances after select-then-confirm`);
}

/** Notebook overview open (read-only DOM oracle, no VM access). */
function overviewOpen(page) {
  return page.evaluate(() => document.getElementById('native-menu-layer')?.hidden === false);
}

/** Choice DOM layer state (production must have NO row buttons to tap). */
function choiceLayerState(page) {
  return page.evaluate(() => {
    const layer = document.getElementById('native-choice-layer');
    if (!layer) return null;
    return { hidden: layer.hidden === true, buttons: layer.querySelectorAll('button').length };
  });
}

/**
 * Arm the cutter by touch with DOM-only oracles (touch only): MENU softkey
 * opens the notebook, overview-confirm enters the 15-slot bag, the cutter
 * slot (found by its genuine item name — the box-grant proof) is selected
 * then confirmed into its popup, popup row 0 is selected then confirmed.
 * The commit oracle is the notebook closing back to the room (the inspect
 * sibling asserts the [13,0,0] tuple AND the close together); the tuple
 * value itself is proven retroactively by reaching the M0F21 select, whose
 * condition branch needs the cutter use armed.
 */
async function armCutterProduction(ctx, label) {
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
  const popupRows = await page.evaluate(() => (
    [...document.querySelectorAll('#native-menu-layer button[data-menu-action="popup"]')]
      .map((b) => b.getAttribute('aria-label') ?? '')
  ));
  ctx.record({ armPopupRows: popupRows });
  const popupSel = '#native-menu-layer >> button[data-menu-action="popup"][data-index="0"]';
  await tapSelector(ctx, popupSel, `${label}:popup-select`);
  await page.waitForTimeout(400);
  const closed = await poll(page, async () => (
    await overviewOpen(page)
      ? { ok: false, detail: 'notebook still open after first popup tap' }
      : { ok: true, value: true }
  ), { timeoutMs: 15000, intervalMs: 25, describe: `${label} use commits` }).catch(() => null);
  if (!closed) {
    await tapSelector(ctx, popupSel, `${label}:popup-confirm`);
    await page.waitForTimeout(400);
  }
  await poll(page, async () => (
    await overviewOpen(page)
      ? { ok: false, detail: 'notebook still open after popup confirm' }
      : { ok: true, value: true }
  ), { timeoutMs: 15000, intervalMs: 25, describe: `${label} use returns to the room` });
  ctx.record({ armItem: label, picked: ITEM_NAMES[13], slot, via: 'touchscreen' });
}export const rop1ChoiceTouchLive = {
  id: 'rop1-choice-touch-live',
  title: 'Pack-1 M0F21 choice answers row 1 by genuine canvas touchscreen taps on the production page (no inspect layer): select moves the cursor in the paint, confirm resolves quest 2 and resumes into the branch dialogue',
  layer: 'browser-live',
  tags: ['rop1', 'mobile', 'touch', 'choice'],
  timeoutMs: 600_000,
  contextOptions: {
    ...ROP1_CHOICE_TOUCH_LIVE_PROFILE,
    viewport: { ...ROP1_CHOICE_TOUCH_LIVE_PROFILE.viewport },
  },
  run: async (ctx) => {
    const { page } = ctx;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');

    // (0) CONSTRUCTED PROFILE setup once in this isolated context (storage
    // setup, not product input — exactly like the inspect sibling).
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
    assert.deepEqual(stored.value?.endings, [2, 0, 0], 'choice-touch-live: constructed profile endings [2,0,0] staged');

    // (1) PRODUCTION page (never `?inspect=1`): the constraint itself is
    // asserted — no inspect flag, no inspector snapshot in the DOM — then
    // the real title NEW CYCLE rows by touch (splash -> main game-start ->
    // new row 1 (continue) -> confirm row 1 (2회차 재도전)).
    await page.goto(`${base}/?game=1`, { waitUntil: 'domcontentloaded' });
    assert.ok(!page.url().includes('inspect'), 'choice-touch-live: production URL carries no inspect flag');
    const noInspect = await page.evaluate(() => ({
      flag: document.documentElement.getAttribute('data-inspect'),
      inspectorPre: !!document.querySelector('#inspector pre'),
    }));
    assert.notEqual(noInspect.flag, '1', 'choice-touch-live: production page without the inspect flag');
    assert.equal(noInspect.inspectorPre, false, 'choice-touch-live: no inspector snapshot exists in production');
    await waitForBoot(page);
    await waitTitleGate(page, 'choice-touch-live title gate');
    await tapSelector(ctx, 'div[data-native-title-menu] >> button[data-control="title-any"]', 'choice-touch-live-title-any');
    await poll(page, async () => {
      const live = await page.evaluate(() => (
        [...(document.querySelector('div[data-native-title-menu]')
          ?.querySelectorAll('button[data-control]') ?? [])].map((b) => b.getAttribute('data-control'))
      ));
      if (live && live.includes('main-0')) return { ok: true, value: live };
      return { ok: false, detail: `title did not advance to main (${(live ?? []).join(',')})` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'choice-touch-live title advances to main' });
    await tapSelector(ctx, 'div[data-native-title-menu] >> button[data-control="main-0"]', 'choice-touch-live-title-main-0');
    await poll(page, async () => {
      const live = await page.evaluate(() => (
        [...(document.querySelector('div[data-native-title-menu]')
          ?.querySelectorAll('button[data-control]') ?? [])].map((b) => b.getAttribute('data-control'))
      ));
      if (live && live.includes('new-1')) return { ok: true, value: live };
      return { ok: false, detail: `title did not advance to new (${(live ?? []).join(',')})` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'choice-touch-live title advances to new' });
    await tapRowTwice(ctx,
      'div[data-native-title-menu] >> button[data-control="new-1"]',
      () => page.evaluate(() => !!document.querySelector('#title-layer button[data-control="continue-0"]')),
      'choice-touch-live-new-1');
    const continueOffered = await page.evaluate(() => {
      const btn = document.querySelector('#title-layer button[data-control="continue-1"]');
      if (!btn || btn.disabled || btn.hidden) return false;
      const rect = btn.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    });
    assert.equal(continueOffered, true, 'choice-touch-live: continue-1 (2회차 재도전) offered for the constructed ending1 profile');
    await tapRowTwice(ctx,
      '#title-layer >> button[data-control="continue-1"]',
      async () => (await readProductionLive(page)).live !== '',
      'choice-touch-live-continue-1');
    // The new cycle is live once the aria mirror carries session text (the
    // inspector probe the sibling uses does not exist in production).
    const sessionLive = await poll(page, async () => {
      const { live } = await readProductionLive(page);
      if (live !== '') return { ok: true, value: live.slice(0, 80) };
      return { ok: false, detail: 'no session text yet' };
    }, { timeoutMs: 60000, intervalMs: 100, describe: 'choice-touch-live new-cycle session live' });
    ctx.record({ sessionLive });

    // (2) Real second-cycle opening drain by touch to map-0 idle. The first
    // idle is map 0 (the opening maps never idle — the snapshot sibling
    // would throw there instead of completing), proven by the non-announced
    // wait/map hook (`data-wait` = `idle`, `data-map-id` = `0`).
    const opening = await driveToIdleProduction(ctx, { label: 'choice-touch-live-opening' });
    assert.ok(opening.sawDialogue, 'choice-touch-live: opening shows dialogue by touch');
    assert.equal(opening.wait, 'idle',
      `choice-touch-live: opening ends at room idle (got wait=${JSON.stringify(opening.wait)})`);
    assert.equal(opening.mapId, MAP0_ID,
      `choice-touch-live: opening ends on map 0 (got mapId=${JSON.stringify(opening.mapId)})`);

    // (3) Source-authored legs by touch with landing-verified taps.
    await tapWorldProduction(ctx, { ...DOOR.world }, { ...CAM_ENTRY }, { ...MAP0_ORIGIN }, 'choice-touch-live-door');
    const door = await driveToIdleProduction(ctx, { label: 'choice-touch-live-door-drain' });
    assert.equal(door.wait, 'idle', 'choice-touch-live: door leg ends at room idle');
    assert.equal(door.mapId, MAP0_ID, 'choice-touch-live: door leg stays on map 0');
    await tapWorldProduction(ctx, { ...BOX.world }, { ...CAM_AFTER_DOOR }, { ...MAP0_ORIGIN }, 'choice-touch-live-box');
    const box = await driveToIdleProduction(ctx, { label: 'choice-touch-live-box-drain' });
    assert.equal(box.wait, 'idle', 'choice-touch-live: box leg ends at room idle');
    assert.equal(box.mapId, MAP0_ID, 'choice-touch-live: box leg stays on map 0');

    // (4) Arm the cutter by touch (the cutter slot by genuine name proves
    // the box grant), then use the box by touch to the select.
    await armCutterProduction(ctx, 'choice-touch-live-arm');
    await tapWorldProduction(ctx, { ...BOX.world }, { ...CAM_AFTER_BOX }, { ...MAP0_ORIGIN }, 'choice-touch-live-use-box');
    const layout = computeChoiceLayout(240, 400, [...M0F21_LABELS]);
    const choice = await driveToSelectProduction(ctx, { rows: layout.rows, label: 'choice-touch-live-to-select' });
    assert.deepEqual([choice.canvas.w, choice.canvas.h], [240, 400], 'choice-touch-live: pack-1 backing store');
    assert.equal(choice.selected, 0, 'choice-touch-live: selection starts at row 0 in the paint');
    const atSelect = await readProductionLive(page);
    assert.equal(atSelect.wait, 'select', `choice-touch-live: select wait pinned before move (got ${JSON.stringify(atSelect.wait)})`);
    assert.equal(atSelect.live, '', 'choice-touch-live: live region empty at the select wait');
    const layer = await choiceLayerState(page);
    assert.ok(layer === null || (layer.hidden === true && layer.buttons === 0),
      `choice-touch-live: production has no DOM row layer to tap (got ${JSON.stringify(layer)})`);
    const row1 = layout.rows[1];
    const tapPoint = { x: row1.x + row1.w / 2, y: row1.y + row1.h / 2 };
    assert.ok(tapPoint.x >= 0 && tapPoint.x <= 240 && tapPoint.y >= 0 && tapPoint.y <= 400,
      `choice-touch-live: row-1 tap point lies in the 240x400 frame (got ${tapPoint.x.toFixed(1)},${tapPoint.y.toFixed(1)})`);
    ctx.record({
      renderedRow: { index: 1, logical: { x: +tapPoint.x.toFixed(1), y: +tapPoint.y.toFixed(1) } },
    });

    // (5) MOVE by canvas touch: tap the row-1 rect through the real
    // touchscreen. The native select-then-confirm owner selects the tapped
    // row WITHOUT committing — proven in the paint (the bright bar moves)
    // with the live region still empty (still waiting).
    await tapCanvasLogical(ctx, tapPoint.x, tapPoint.y, 'choice-touch-live-row-1');
    await page.waitForTimeout(700);
    const movedSample = await sampleCanvasRows(page, layout.rows);
    assert.equal(choiceSelectionOf(movedSample.rows), 1,
      `choice-touch-live: row 1 bright after the move tap (got ${JSON.stringify(movedSample.rows)})`);
    const movedLive = await readProductionLive(page);
    assert.equal(movedLive.wait, 'select', `choice-touch-live: select wait pinned after move (got ${JSON.stringify(movedLive.wait)})`);
    assert.equal(movedLive.live, '', 'choice-touch-live: still waiting after select (no commit on move)');

    // (6) CONFIRM by canvas touch: tap the same row rect again. The VM
    // resolves row 1 — quest bit 2 — and leaves the select wait into the
    // quest-2 branch dialogue (map-0 string 94), with `#status` unchanged
    // across confirm (pack 1 writes no resume sentence) and the choice rows
    // gone from the canvas.
    await tapCanvasLogical(ctx, tapPoint.x, tapPoint.y, 'choice-touch-live-row-1-confirm');
    const branch = await poll(page, async () => {
      const { live } = await readProductionLive(page);
      if (live.replace(/\s+/g, '').includes(QUEST2_BRANCH_TEXT)) return { ok: true, value: live.slice(0, 160) };
      return { ok: false, detail: `live=${JSON.stringify(live.slice(0, 80))}` };
    }, { timeoutMs: 25000, intervalMs: 200, describe: 'choice-touch-live quest-2 branch dialogue appears' });
    const resumed = await readProductionLive(page);
    assert.equal(resumed.wait, 'dialogue', `choice-touch-live: dialogue wait after confirm (got ${JSON.stringify(resumed.wait)})`);
    assert.equal(resumed.status, atSelect.status,
      `choice-touch-live: status unchanged by confirm (got ${JSON.stringify(resumed.status)}, pre-confirm ${JSON.stringify(atSelect.status)})`);
    const goneSample = await sampleCanvasRows(page, layout.rows);
    assert.equal(choiceSelectionOf(goneSample.rows), null,
      `choice-touch-live: choice rows gone after confirm (got ${JSON.stringify(goneSample.rows)})`);
    ctx.record({
      case: 'rop1-choice-touch-live',
      labels: [...M0F21_LABELS],
      answerRow: 1,
      branch,
      statusAfter: resumed.status,
    });
    return {
      coverage: { maps: [0], endings: [], features: ['rop1', 'choice-box', 'choice-touch-live'] },
      answerRow: 1,
      resolvedQuest2: 1,
    };
  },
};
