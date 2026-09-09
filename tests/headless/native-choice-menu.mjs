/** Maintained headless native choice-menu regression (SCENARIOS owner).
 *
 * CONSTRUCTED PROFILE — NOT fresh-first-cycle, NOT earned. M0F21 (map0
 * func21 opcode51 [64,65,66,1,2]) requires clearCount >= 1 (second cycle:
 * cond13 branch 0 checks code7 >= 1), so a first-cycle fresh empty profile
 * reaches the pin path (func22) instead. This case seeds the ordinary
 * isolated saved profile with ending1 unlocked ([2,0,0]) ONCE, then uses
 * the actual title NEW CYCLE UI, observes the real 105->106->0 opening
 * with clearCount 1, and follows the source-authored map-0 legs from the
 * protected fresh-ending2-route.mjs (door event2, box event13 cutter13,
 * actual bag arm, same box use) to the original M0F21 labels. No direct
 * session/select/quest/map mutation, no internal loadMap, no fake clock,
 * no direct respondSelect, no grant injection. No new ending claim from
 * the constructed prefix.
 *
 * Physically exercises the native owner: up/down wrap, different-row
 * click select-then-confirm, notebook 7/9/CLR + right-softkey entry into
 * the restricted reference mode (tabs 1/2 only; bag0/options3/quit4
 * inert), SAME-choice return (id/labels/selection/body), blocked room
 * moves, and explicit confirm with immediate quest + delayed resume.
 */
import assert from 'node:assert/strict';
import {
  checkpointShot,
  eventBit,
  inventoryTypes,
  needSnapshot,
  poll,
  snapshotIdle,
  statusText,
  switch2bit,
} from './helpers.mjs';
import {
  armItemUse,
  chooseExactOption,
  investigateWorldLegal,
  investigateWorldToSelect,
  driveToIdle,
  waitTitleGate,
} from './routes.mjs';
import { ITEM_NAMES } from './routes-data.mjs';

/** Exact first-authored M0F21 choice texts (map0 strings 65/66). */
export const M0F21_LABELS = Object.freeze(['이건 꿈이다', '아니, 현실이다']);
export const M0F21_BODY_HINT = '...나는 생각했다.';

/** Source-authored map-0 legs (protected fresh-ending2-route.mjs). */
const DOOR = Object.freeze({ mapId: 0, world: Object.freeze({ x: 95.1, y: 127.2 }), eventId: 2 });
const BOX = Object.freeze({ mapId: 0, world: Object.freeze({ x: 179.8, y: 150 }), eventId: 13 });

/** Constructed profile envelope: ending1 unlocked, nothing earned here. */
const CONSTRUCTED_PROFILE = Object.freeze({
  format: 'roomofprey-profile-v1',
  version: 1,
  options: Object.freeze([5, 0, 0, 3, 0]),
  endings: Object.freeze([2, 0, 0]),
});

async function nativeChoiceState(page) {
  return page.evaluate(() => {
    const layer = document.getElementById('native-choice-layer');
    if (!layer || layer.hidden) return null;
    const rows = [...layer.querySelectorAll('button[data-choice-action="row"]')].map((b) => ({
      index: b.getAttribute('data-index'),
      pressed: b.getAttribute('aria-pressed'),
      aria: b.getAttribute('aria-label') ?? '',
    }));
    return { rows, choiceId: layer.getAttribute('data-choice-id') ?? null };
  });
}

async function nativeSelectedIndex(page) {
  const st = await nativeChoiceState(page);
  if (!st) return null;
  const hit = st.rows.find((r) => r.pressed === 'true');
  return hit ? Number(hit.index) : null;
}

async function menuOpen(page) {
  return page.evaluate(() => document.getElementById('native-menu-layer')?.hidden === false);
}

/** Notebook open in either presentation: overview layer or a live
 *  secondary leaf above it (the overview hides beneath the leaf). */
async function notebookOpen(page) {
  return page.evaluate(() => (
    document.getElementById('native-menu-layer')?.hidden === false
    || document.getElementById('secondary-menu-layer')?.hidden === false
  ));
}

async function menuTabState(page) {
  return page.evaluate(() => {
    const layer = document.getElementById('native-menu-layer');
    if (!layer) return null;
    return [...layer.querySelectorAll('button[data-menu-action="tab"]')].map((b) => ({
      tab: b.getAttribute('data-tab'),
      pressed: b.getAttribute('aria-pressed'),
      disabled: !!b.disabled || b.getAttribute('aria-disabled') === 'true',
    }));
  });
}

async function closeMenuFully(page) {
  for (let i = 0; i < 5; i++) {
    if (!(await notebookOpen(page))) return;
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
  }
  assert.equal(await notebookOpen(page), false, 'reference notebook closes through cancel');
}

export async function runNativeChoiceMenu(ctx, { label = 'native-choice-menu' } = {}) {
  const { page } = ctx;
  const mapsSeen = [];
  const base = String(ctx.baseUrl).replace(/\/+$/, '');

  // CONSTRUCTED PROFILE setup once in this isolated context: ordinary
  // storage envelope with ending1 unlocked, written before boot so the
  // title reads it through the normal currentProfile() path.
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
  assert.deepEqual(stored.value?.endings, [2, 0, 0], `${label}: constructed profile endings [2,0,0] staged`);
  ctx.record({ caseStep: `${label}-constructed-profile`, endings: stored.value?.endings });

  // Actual title NEW CYCLE UI: splash -> main game-start -> new row 1
  // (continue) -> confirm row 1 (2회차 재도전, offered because ending1 is
  // unlocked) -> real second-cycle session. No route flags, no VM calls.
  await page.goto(`${base}/?inspect=1`, { waitUntil: 'domcontentloaded' });
  await poll(page, async () => {
    const controls = await page.evaluate(() => (
      [...(document.querySelector('div[data-native-title-menu]')
        ?.querySelectorAll('button[data-control]') ?? [])].map((b) => b.getAttribute('data-control'))
    ));
    if (controls && controls.includes('title-any')) return { ok: true, value: controls };
    return { ok: false, detail: 'native title splash not mounted' };
  }, { timeoutMs: 15000, intervalMs: 100, describe: `${label} native title splash` });
  // Title rows are select-then-confirm: the first tap on a non-selected
  // row only selects it, the second tap confirms. Defaults pre-select row
  // 0, so new-1/continue-1 each need up to two taps.
  const tapUntilGone = async (selector, probe, step) => {
    await page.click(selector);
    await page.waitForTimeout(400);
    if (await probe()) return;
    await page.click(selector);
    await page.waitForTimeout(400);
    assert.ok(await probe(), `${label}: ${step} advances the title after select-then-confirm`);
  };
  // R48 gate: a splash tap before the wall-clock gate opens is dropped
  // by the original (stays on splash), so wait for the real gate with a
  // bounded poll, then prove each advance by the next genuine control.
  await waitTitleGate(page, `${label} title gate`);
  await page.click('div[data-native-title-menu] >> button[data-control="title-any"]');
  await poll(page, async () => {
    const live = await page.evaluate(() => (
      [...(document.querySelector('div[data-native-title-menu]')
        ?.querySelectorAll('button[data-control]') ?? [])].map((b) => b.getAttribute('data-control'))
    ));
    if (live && live.includes('main-0')) return { ok: true, value: live };
    return { ok: false, detail: `title did not advance to main (${(live ?? []).join(',')})` };
  }, { timeoutMs: 15000, intervalMs: 100, describe: `${label} title advances to main` });
  await page.click('div[data-native-title-menu] >> button[data-control="main-0"]');
  await poll(page, async () => {
    const live = await page.evaluate(() => (
      [...(document.querySelector('div[data-native-title-menu]')
        ?.querySelectorAll('button[data-control]') ?? [])].map((b) => b.getAttribute('data-control'))
    ));
    if (live && live.includes('new-1')) return { ok: true, value: live };
    return { ok: false, detail: `title did not advance to new (${(live ?? []).join(',')})` };
  }, { timeoutMs: 15000, intervalMs: 100, describe: `${label} title advances to new` });
  await tapUntilGone(
    'div[data-native-title-menu] >> button[data-control="new-1"]',
    () => page.evaluate(() => !!document.querySelector('#title-layer button[data-control="continue-0"]')),
    'new-1',
  );
  // continue-1 (2회차 재도전) exists only because ending1 is unlocked in
  // the constructed profile; its absence is an honest product signal.
  const continueOffered = await page.evaluate(() => {
    const btn = document.querySelector('#title-layer button[data-control="continue-1"]');
    if (!btn || btn.disabled || btn.hidden) return false;
    const rect = btn.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  });
  assert.equal(continueOffered, true, `${label}: continue-1 (2회차 재도전) offered for the constructed ending1 profile`);
  await tapUntilGone(
    '#title-layer >> button[data-control="continue-1"]',
    () => page.evaluate(() => !!document.querySelector('#inspector pre')),
    'continue-1',
  );
  ctx.record({ traceStep: `${label}-title-newcycle-confirm` });
  const entered = await poll(page, async () => {
    const live = await needSnapshot(page, `${label}:newcycle-entered`);
    if (live.mapId === 105) return { ok: true, value: live };
    return { ok: false, detail: `map=${live.mapId} wait=${live.wait}` };
  }, { timeoutMs: 60000, intervalMs: 50, describe: `${label} new-cycle enters map 105` });
  assert.equal(entered.clearCount, 1, `${label}: constructed new-cycle runs clearCount 1`);
  ctx.record({ caseStep: `${label}-newcycle-entered`, clearCount: entered.clearCount });

  // Real second-cycle opening drain: 105->106->0 to room idle.
  const opening = await driveToIdle(ctx, { label: `${label}-opening` });
  mapsSeen.push(...opening.mapsSeen);
  assert.ok(opening.mapsSeen.includes(105), `${label}: opening visits 105`);
  assert.ok(opening.mapsSeen.includes(106), `${label}: opening visits 106`);
  assert.equal(opening.snap.mapId, 0, `${label}: opening ends on map 0`);
  assert.ok(snapshotIdle(opening.snap), `${label}: map 0 idle before choice legs`);
  await checkpointShot(ctx, `${label}-map0-idle`);

  // Source-authored legs: door event2, box event13 grants cutter13.
  const door = await investigateWorldLegal(ctx, { ...DOOR, allowMinigame: false }, `${label}-door`);
  mapsSeen.push(...door.mapsSeen.filter((m) => !mapsSeen.includes(m)));
  assert.equal(eventBit(door.snap, 2), 1, `${label}: door event switch 2 set`);
  const box = await investigateWorldLegal(ctx, { ...BOX, allowMinigame: false }, `${label}-box`);
  assert.deepEqual(inventoryTypes(box.snap), [13], `${label}: box grants cutter13`);
  const armed = await armItemUse(ctx, ITEM_NAMES[13], `${label}-arm-cutter`, [13, 0, 0]);
  assert.deepEqual([...(armed.snap.useData ?? [])], [13, 0, 0], `${label}: cutter armed`);

  // Same box use stops at the original M0F21 choice (clearCount 1 branch).
  const choice = await investigateWorldToSelect(ctx, { ...BOX }, `${label}-to-select`);
  mapsSeen.push(...choice.mapsSeen.filter((m) => !mapsSeen.includes(m)));
  assert.equal(choice.stopped, 'select', `${label}: cutter-on-box stops at the choice`);
  assert.equal(choice.snap.mapId, 0, `${label}: choice waits on map 0`);
  const snapLabels = (choice.snap.select?.options ?? []).map((o) => o.labelText);
  assert.deepEqual(snapLabels, [...M0F21_LABELS], `${label}: M0F21 original labels`);
  const body = choice.snap.dialogue?.rawText ?? '';
  assert.ok(body.includes(M0F21_BODY_HINT), `${label}: raw dialogue body preserved`);
  const choiceId = choice.snap.select?.id;
  assert.ok(typeof choiceId === 'string' && choiceId.length > 0, `${label}: pending select id`);
  await checkpointShot(ctx, `${label}-select`);

  // Physical up/down wrap on the native owner.
  assert.equal(await nativeSelectedIndex(page), 0, `${label}: selection starts at 0`);
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(400);
  assert.equal(await nativeSelectedIndex(page), 1, `${label}: ArrowDown selects row 1`);
  await page.keyboard.press('ArrowUp');
  await page.waitForTimeout(400);
  assert.equal(await nativeSelectedIndex(page), 0, `${label}: ArrowUp returns to row 0`);

  // Different-row click selects only (no quest commit, same pending id).
  await page.click('#native-choice-layer >> button[data-choice-action="row"][data-index="1"]');
  await page.waitForTimeout(400);
  assert.equal(await nativeSelectedIndex(page), 1, `${label}: different-row click selects`);
  const selectedOnly = await needSnapshot(page, `${label}:selected-not-confirmed`);
  assert.equal(selectedOnly.wait, 'select', `${label}: select-only click keeps the wait`);
  assert.equal(selectedOnly.select?.id, choiceId, `${label}: same pending id after select`);
  assert.equal(selectedOnly.select?.confirmed ?? false, false, `${label}: no quest commit on select`);

  // Shortcut 7: character secondary leaf DIRECTLY (GMenuFrame_OpenShortMenu
  // 0x37: Initialize(1) + CharMenu_OnMsgOpen(1)), never stopping at the
  // overview. The reference overview tab 1 sits beneath with bag0/3/4 inert.
  const secondaryName = () => page.evaluate(() => {
    const layer = document.getElementById('secondary-menu-layer');
    if (!layer || layer.hidden) return null;
    return layer.querySelector('div[data-menu]')?.getAttribute('data-menu') ?? null;
  });
  await page.keyboard.press('7');
  await page.waitForTimeout(500);
  assert.equal(await notebookOpen(page), true, `${label}: key 7 opens the reference notebook`);
  assert.equal(await secondaryName(), 'native-character-list', `${label}: key 7 enters the character leaf directly`);
  const tabs7 = await menuTabState(page);
  assert.ok(tabs7, `${label}: reference tabs readable`);
  assert.deepEqual(tabs7.filter((t) => t.pressed === 'true').map((t) => t.tab), ['1'], `${label}: key 7 reference tab is 1`);
  for (const t of ['0', '3', '4']) {
    assert.equal(tabs7.find((x) => x.tab === t)?.disabled, true, `${label}: reference tab ${t} inert`);
  }
  // Own-key behavior: 7/9 ignored while the character leaf owns input —
  // never cross-tab navigation. Arrows still drive the leaf itself.
  await page.keyboard.press('9');
  await page.waitForTimeout(400);
  assert.equal(await secondaryName(), 'native-character-list', `${label}: key 9 ignored inside the character leaf`);
  await page.keyboard.press('7');
  await page.waitForTimeout(400);
  assert.equal(await secondaryName(), 'native-character-list', `${label}: key 7 ignored inside the character leaf`);
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(400);
  assert.equal(await secondaryName(), 'native-character-list', `${label}: leaf owns ArrowDown`);
  // Nested cancel: leaf -> overview -> room, SAME choice throughout.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  assert.equal(await secondaryName(), null, `${label}: leaf cancel returns to overview`);
  assert.equal(await notebookOpen(page), true, `${label}: overview still open after leaf cancel`);
  await closeMenuFully(page);
  const back7 = await needSnapshot(page, `${label}:back-7`);
  assert.equal(back7.wait, 'select', `${label}: SAME choice waits after notebook 7`);
  assert.equal(back7.select?.id, choiceId, `${label}: SAME pending id after notebook 7`);
  assert.deepEqual((back7.select?.options ?? []).map((o) => o.labelText), [...M0F21_LABELS], `${label}: SAME labels after notebook 7`);

  // Shortcut 9: keyword secondary leaf DIRECTLY (0x39: Initialize(2) +
  // KeywordMenu_OnMsgOpen(1)); same return + own-key proof.
  await page.keyboard.press('9');
  await page.waitForTimeout(500);
  assert.equal(await notebookOpen(page), true, `${label}: key 9 opens the reference notebook`);
  assert.equal(await secondaryName(), 'native-keyword-menu', `${label}: key 9 enters the keyword leaf directly`);
  const tabs9 = await menuTabState(page);
  assert.deepEqual(tabs9.filter((t) => t.pressed === 'true').map((t) => t.tab), ['2'], `${label}: key 9 reference tab is 2`);
  await page.keyboard.press('7');
  await page.waitForTimeout(400);
  assert.equal(await secondaryName(), 'native-keyword-menu', `${label}: key 7 ignored inside the keyword leaf`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  assert.equal(await secondaryName(), null, `${label}: keyword leaf cancel returns to overview`);
  await closeMenuFully(page);
  const back9 = await needSnapshot(page, `${label}:back-9`);
  assert.equal(back9.wait, 'select', `${label}: SAME choice waits after notebook 9`);
  assert.equal(back9.select?.id, choiceId, `${label}: SAME pending id after notebook 9`);

  // CLR (Escape): overview tab 1; same return proof.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  assert.equal(await menuOpen(page), true, `${label}: CLR opens the reference notebook`);
  const tabsClr = await menuTabState(page);
  assert.deepEqual(tabsClr.filter((t) => t.pressed === 'true').map((t) => t.tab), ['1'], `${label}: CLR lands on overview tab 1`);
  await closeMenuFully(page);
  const backClr = await needSnapshot(page, `${label}:back-clr`);
  assert.equal(backClr.wait, 'select', `${label}: SAME choice waits after CLR return`);
  assert.equal(backClr.select?.id, choiceId, `${label}: SAME pending id after CLR return`);

  // Right softkey: logical (218,390) inside x198..238/y383..398 enters the
  // restricted reference menu before row hit testing.
  const softBox = await page.evaluate(() => {
    const canvas = document.getElementById('game');
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return { x: rect.left, y: rect.top, w: rect.width, h: rect.height };
  });
  assert.ok(softBox && softBox.w > 0 && softBox.h > 0, `${label}: game canvas rect readable`);
  await page.mouse.click(softBox.x + (218 / 240) * softBox.w, softBox.y + (390 / 400) * softBox.h);
  await page.waitForTimeout(500);
  assert.equal(await menuOpen(page), true, `${label}: right softkey enters the reference notebook`);
  await closeMenuFully(page);
  const backSoft = await needSnapshot(page, `${label}:back-softkey`);
  assert.equal(backSoft.wait, 'select', `${label}: SAME choice waits after softkey return`);
  assert.equal(backSoft.select?.id, choiceId, `${label}: SAME pending id after softkey return`);

  // Forbidden entries stay inert: inventory key, second inventory key
  // (replaces the retired external bag control), room move.
  const cursorBefore = (await needSnapshot(page, `${label}:pre-forbidden`)).cursor;
  await page.keyboard.press('t');
  await page.waitForTimeout(400);
  assert.equal(await menuOpen(page), false, `${label}: inventory key inert during choice`);
  await page.keyboard.press('i');
  await page.waitForTimeout(400);
  assert.equal(await menuOpen(page), false, `${label}: native bag entry inert during choice`);
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(400);
  const cursorAfter = (await needSnapshot(page, `${label}:post-forbidden`)).cursor;
  assert.deepEqual([cursorAfter.x, cursorAfter.y], [cursorBefore.x, cursorBefore.y], `${label}: room move inert during choice`);

  // Explicit confirm of the selected row through the real native driver:
  // immediate quest bit, then the eight real paints resume the VM.
  const { tChoice } = await chooseExactOption(ctx, `${label}-confirm`, {
    expectLabels: [...M0F21_LABELS],
    pickText: M0F21_LABELS[1],
  });
  const after = await needSnapshot(page, `${label}:confirmed`);
  assert.equal(switch2bit(after, 'quest', 2), 1, `${label}: quest2 set by the confirmed row`);
  assert.equal(switch2bit(after, 'quest', 1), 0, `${label}: quest1 clear on the other branch`);
  ctx.record({ traceStep: `${label}-confirmed`, t: tChoice });
  await checkpointShot(ctx, `${label}-confirmed`);
  ctx.record({ caseStep: label, mapsSeen: [...new Set(mapsSeen)] });
  return { mapsSeen: [...new Set(mapsSeen)], tChoice };
}

export const nativeChoiceMenuCase = {
  id: 'native-choice-menu',
  title: 'Native blocking choice (CONSTRUCTED PROFILE ending1): M0F21 labels, select/confirm, reference return',
  layer: 'browser-live',
  tags: ['choice', 'native', 'menu'],
  timeoutMs: 600000,
  run: async (ctx) => {
    const { mapsSeen } = await runNativeChoiceMenu(ctx);
    ctx.record({ case: 'native-choice-menu', mapsSeen });
    return { coverage: { maps: [105, 106, 0], endings: [], features: ['native-choice', 'choice-menu'] } };
  },
};
