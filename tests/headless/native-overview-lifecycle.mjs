/** Bounded native overview/lifecycle regression (WORKSTREAM 3).
 *
 * Genuine tab controls only, over the existing `runNativeMenuSmoke` prefix
 * (fresh boot, opening to map-0 idle, legal door registration with actual
 * acquired character/keyword rows). No VM/profile writes, no time control,
 * no screenshot-only pixel claims: every overview capture pairs a bounded
 * `checkpointShot` with DOM oracles (overview-confirm presence,
 * aria-pressed tab identity, secondary visibility, list data-* hooks).
 *
 * Lifecycle covered (D overview contract, B icon seam, focus modality):
 * - five canvas overviews via genuine tab taps (pointer retains overview);
 * - character list entry on actually acquired rows, page 2 / last index
 *   proven via genuine ArrowDown keys with valid non-announced data-*
 *   selection each step (selected == total, page-2 controls visible);
 * - SAME physical icon tap retains selection/page/controls/leaf revision;
 * - different options-icon tap tears down to the tab-3 overview (secondary
 *   hidden, aria-pressed tab 3, overview-confirm live);
 * - profile storage exact-equal across the read-only overview walk;
 * - native arrows, genuine Tab and pointer navigation all keep the
 *   transparent native layers ring-free in Pack 1 (S06-V02). Selected
 *   tab is always read from the aria-pressed tab button, never from
 *   container.dataset.tab.
 */
import assert from 'node:assert/strict';
import {
  checkpointShot,
  needSnapshot,
  poll,
  snapshotIdle,
  switch2bit,
  unlockedCharRows,
} from './helpers.mjs';
import {
  enterNotebookTab,
  openNotebookOverview,
  secondaryMenuName,
} from './routes.mjs';
import { runNativeMenuSmoke } from './native-menu-smoke.mjs';

const PROFILE_KEY = 'roomofprey.profile';

/** Read-only profile storage (observation only, never a write). */
async function readProfileRaw(page) {
  return page.evaluate((key) => {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return 'unreadable';
    }
  }, PROFILE_KEY);
}

/** Observed native selected tab: the aria-pressed tab button, never container dataset. */
async function readSelectedTab(page) {
  return page.evaluate(() => {
    const btn = document.querySelector('#native-menu-layer button[data-menu-action="tab"][aria-pressed="true"]');
    return btn ? btn.getAttribute('data-tab') : null;
  });
}

/** True while the notebook overview owns input (confirm control live). */
async function overviewLive(page) {
  return page.evaluate(() => {
    const layer = document.getElementById('native-menu-layer');
    if (!layer || layer.hidden) return false;
    return layer.querySelectorAll('button[data-menu-action="overview-confirm"]').length > 0;
  });
}

/** Secondary leaf visibility (false once torn down to the overview). */
async function secondaryVisible(page) {
  return page.evaluate(() => {
    const layer = document.getElementById('secondary-menu-layer');
    return !!layer && !layer.hidden && !!layer.querySelector('div[data-menu]');
  });
}

/** Character list selection from non-announced data-* hooks (pack 1 writes no role=status) + control count. */
async function charListState(page) {
  return page.evaluate(() => {
    const layer = document.getElementById('secondary-menu-layer');
    if (!layer) return null;
    const wrap = layer.querySelector('div[data-menu="native-character-list"]');
    const num = (v) => (typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : null);
    const rows = [...layer.querySelectorAll('div[data-menu="native-character-list"] button[data-row]')]
      .map((b) => b.getAttribute('data-row'));
    const controls = layer.querySelectorAll('button').length;
    const leaf = layer.querySelector('div[data-menu]')?.getAttribute('data-menu') ?? null;
    if (!wrap) {
      return { selectedIndex: null, selectedRow: null, total: null, page: null, pageCount: null, rows, controls, leaf };
    }
    return {
      selectedIndex: num(wrap.getAttribute('data-selected-index')),
      selectedRow: num(wrap.getAttribute('data-selected-row')),
      total: num(wrap.getAttribute('data-total')),
      page: num(wrap.getAttribute('data-page')),
      pageCount: num(wrap.getAttribute('data-page-count')),
      rows,
      controls,
      leaf,
    };
  });
}

/** Observed native menu identity (epoch/rev/selection/hidden), never container dataset tab. */
async function readNativeIdentity(page) {
  return page.evaluate(() => {
    const el = document.getElementById('native-menu-layer');
    if (!el) return null;
    const pressed = el.querySelector('button[data-menu-action="tab"][aria-pressed="true"]');
    return {
      hidden: el.hidden,
      menuEpoch: el.dataset.menuEpoch ?? null,
      menuRev: el.dataset.menuRev ?? null,
      selectedTab: pressed ? pressed.getAttribute('data-tab') : null,
    };
  });
}

/**
 * Real canvas-positioned physical click for a logical 240x400 point.
 * Used only while the secondary leaf owns input (the #native-menu-layer
 * is hidden then, so its buttons cannot be physically clicked). Derived
 * from the actual canvas boundingBox on every call. Never force:true,
 * never synthetic DOM dispatch, never a hidden-button click.
 */
async function tapNativeIcon(page, lx, ly, label) {
  const box = await page.locator('#game').boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0, `${label}: canvas boundingBox unreadable`);
  const x = box.x + (lx * box.width) / 240;
  const y = box.y + (ly * box.height) / 400;
  await page.mouse.click(x, y);
}

/** Page-2 control presence on the live character leaf (scroll up/down). */
async function charPageControls(page) {
  return page.evaluate(() => {
    const layer = document.getElementById('secondary-menu-layer');
    if (!layer) return null;
    const visible = (el) => !!el && !el.hidden && el.getAttribute('aria-hidden') !== 'true';
    return {
      hasUp: visible(layer.querySelector('button[data-action="char-scroll-up"]')),
      hasDown: visible(layer.querySelector('button[data-action="char-scroll-down"]')),
    };
  });
}

/**
 * Visible-ring proof on the live layer: real active native control +
 * :focus-visible match + computed outline style/width. The pondered
 * predicate is (matches && outlineStyle !== 'none' && parseFloat(width) > 0):
 * computed width alone is wrong (3px reports while outlineStyle is none).
 */
async function readVisibleRing(page) {
  return page.evaluate(() => {
    const el = document.activeElement;
    if (!el) return null;
    const style = getComputedStyle(el);
    const focusVisible = typeof el.matches === 'function' ? el.matches(':focus-visible') : false;
    const nativeLayer = el.closest?.(
      '#native-menu-layer,#secondary-menu-layer,#title-layer,#acquire-layer',
    )?.id ?? null;
    return {
      modality: document.documentElement?.dataset?.focusModality ?? null,
      tag: el.tagName ?? null,
      outlineStyle: style.outlineStyle,
      outlineWidth: style.outlineWidth,
      focusVisible,
      nativeLayer,
      visibleRing: focusVisible
        && style.outlineStyle !== 'none'
        && Number.parseFloat(style.outlineWidth) > 0,
    };
  });
}

/** Parse `character list X of N` from data-* hooks (1-based X); throws on invalid/missing (never a covered branch). */
function parseCharStatus(state, label) {
  assert.ok(state && Number.isInteger(state.selectedIndex) && Number.isInteger(state.total),
    `${label}: character list selection readable (got ${JSON.stringify(state)})`);
  assert.ok(state.total > 0, `${label}: character list total positive (got ${state.total})`);
  assert.ok(state.selectedIndex >= 0 && state.selectedIndex < state.total,
    `${label}: selection within total (got ${state.selectedIndex} of ${state.total})`);
  return { selected: state.selectedIndex + 1, total: state.total };
}

export async function runNativeOverviewLifecycle(ctx) {
  const { page } = ctx;

  // Prefix: the unchanged genuine smoke flow (fresh boot, opening, legal
  // door registration, all four leaves, game return). Its strict oracles
  // stay intact; only maps actually seen may be advertised.
  const smoke = await runNativeMenuSmoke(ctx);
  assert.ok(Array.isArray(smoke?.coverage?.maps), 'smoke prefix must expose coverage.maps array');
  const mapsSeen = [...smoke.coverage.maps];
  const noteMaps = (arr) => {
    for (const m of arr ?? []) {
      if (m !== null && m !== undefined && !mapsSeen.includes(m)) mapsSeen.push(m);
    }
  };

  const returned = await needSnapshot(page, 'overview-lifecycle-returned');
  assert.ok(snapshotIdle(returned), 'smoke prefix returns to room idle');
  assert.equal(returned.mapId, 0, 'overview lifecycle starts from map 0 idle');

  // Read-only storage baseline: exact-equal after the overview walk.
  const storeBefore = await readProfileRaw(page, 'overview-lifecycle-store-before');
  assert.ok(typeof storeBefore === 'string', 'profile storage readable before overview walk');

  // Open the notebook overview (genuine native inventory key).
  await openNotebookOverview(ctx, 'overview-lifecycle-open');
  assert.equal(await overviewLive(page), true, 'notebook overview owns input');
  assert.equal(await secondaryVisible(page), false, 'no secondary leaf on fresh overview');
  await checkpointShot(ctx, 'overview-lifecycle-tab-initial');
  ctx.record({ caseStep: 'overview-open', selectedTab: await readSelectedTab(page) });

  // Five canvas overviews via genuine DIFFERENT-tab taps (pointer retains
  // the overview; same-tab confirm would enter the leaf, so the sequence
  // never repeats consecutively). Each pairs the screenshot with DOM
  // oracles — screenshots alone never prove pixels.
  const overviewTabs = [1, 2, 3, 4, 0];
  let captured = 0;
  for (const tab of overviewTabs) {
    await page.click(`#native-menu-layer >> button[data-menu-action="tab"][data-tab="${tab}"]`);
    await page.waitForTimeout(350);
    assert.equal(await overviewLive(page), true, `overview retained after tab ${tab} tap`);
    assert.equal(await secondaryVisible(page), false, `no secondary leaf after tab ${tab} tap`);
    assert.equal(await readSelectedTab(page), String(tab), `aria-pressed tab is ${tab} (not container dataset)`);
    await checkpointShot(ctx, `overview-lifecycle-tab${tab}`);
    ctx.record({ caseStep: 'overview-capture', tab, selectedTab: String(tab) });
    // Literal native 7/9 no-op while the overview owns input: genuine
    // '7'/'9' keep the exact tab, overview ownership, and underlying
    // quest/profile. The pre-fix opposite-tab touchTab path fails the
    // selected-tab assertion below.
    {
      const tabStr = String(tab);
      const questBefore = JSON.stringify(
        (await needSnapshot(page, `overview-lifecycle-tab${tab}-quest-before`)).switches?.quest ?? null,
      );
      const profileBefore = await readProfileRaw(page);
      for (const literal of ['7', '9']) {
        await page.keyboard.press(literal);
        await page.waitForTimeout(350);
        assert.equal(await readSelectedTab(page), tabStr, `literal native ${literal} keeps overview tab ${tab} (not opposite-tab touchTab)`);
        assert.equal(await overviewLive(page), true, `literal native ${literal} keeps overview ownership on tab ${tab}`);
        assert.equal(await secondaryVisible(page), false, `literal native ${literal} keeps no secondary leaf on tab ${tab}`);
        const questAfter = JSON.stringify(
          (await needSnapshot(page, `overview-lifecycle-tab${tab}-key${literal}`)).switches?.quest ?? null,
        );
        assert.equal(questAfter, questBefore, `literal native ${literal} leaves underlying quest bank unchanged on tab ${tab}`);
        assert.equal(await readProfileRaw(page), profileBefore, `literal native ${literal} leaves raw profile unchanged on tab ${tab}`);
      }
      ctx.record({ caseStep: 'overview-literal-79-noop', tab });
    }
    captured += 1;
  }
  assert.equal(captured, 5, 'five canvas overviews captured with DOM oracles');

  // Focus modality on the live overview: native arrows suppress the visible
  // ring, genuine Tab switches modality to 'tab' while suppressing the ring
  // over the Pack-1 native layer (S06-V02), pointer suppresses again.
  // Proof reads the real active native control with :focus-visible +
  // computed outline style/width (never flags alone).
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(250);
  const nativeArrowRing = await readVisibleRing(page);
  assert.equal(nativeArrowRing.modality, 'game', 'native arrow suppresses the ring');
  assert.ok(nativeArrowRing.nativeLayer, 'native arrow focus stays on a live native layer control');
  assert.equal(nativeArrowRing.visibleRing, false, 'native arrow shows no visible ring');
  await page.keyboard.press('Tab');
  await page.waitForTimeout(250);
  const tabRing = await readVisibleRing(page);
  assert.equal(tabRing.modality, 'tab', 'genuine Tab updates modality to tab');
  assert.ok(tabRing.nativeLayer, 'Tab focus stays on a live native layer control');
  assert.equal(tabRing.visibleRing, false, 'in pack 1 genuine Tab shows no visible ring over native layer');
  await page.click('#native-menu-layer >> button[data-menu-action="tab"][data-tab="0"]');
  await page.waitForTimeout(350);
  const pointerRing = await readVisibleRing(page);
  assert.equal(pointerRing.modality, 'pointer', 'pointer tap suppresses the ring');
  assert.equal(pointerRing.visibleRing, false, 'pointer tap shows no visible ring');
  ctx.record({ caseStep: 'overview-focus-modality', ring: 'pack1-suppressed' });

  // Character list on ACTUAL acquired rows (never assumed): enter tab 1,
  // derive unlocked rows from the live snapshot bank, require the chosen
  // row to be both unlocked (state 1) and listed.
  await enterNotebookTab(ctx, 1, 'overview-lifecycle-char');
  assert.equal(await secondaryMenuName(page), 'native-character-list', 'character list leaf open');
  const listed = await page.evaluate(() => [...document.querySelectorAll('div[data-menu="native-character-list"] button[data-row]')]
    .map((b) => b.getAttribute('data-row')));
  const bank = await needSnapshot(page, 'overview-lifecycle-char-bank');
  const unlocked = unlockedCharRows(bank).filter((row) => switch2bit(bank, 'char', row) === 1);
  assert.ok(unlocked.length > 0, 'acquired character rows still state 1 at the leaf');
  const chosen = unlocked.find((row) => listed.includes(String(row)));
  assert.ok(
    chosen !== undefined,
    `no unlocked character row listed (unlocked ${unlocked}, listed [${listed}])`,
  );
  ctx.record({ caseStep: 'overview-char-rows', listed, unlocked, chosen });

  // Move to page 2 / last index via genuine ArrowDown keys (the fresh
  // smoke really unlocks 7 rows; root actual uses 6x ArrowDown to 7/7).
  // Every step parses a valid `character list X of N` from data-* hooks;
  // an invalid or missing selection fails instead of passing as a covered branch.
  assert.ok(unlocked.length > 5, `fresh smoke unlocks page-2 rows (got ${unlocked.length})`);
  const walkedFrom = parseCharStatus(await charListState(page), 'overview-char-page-start');
  ctx.record({ caseStep: 'overview-char-page-start', selected: walkedFrom.selected, total: walkedFrom.total });
  for (let step = 0; step < 6; step += 1) {
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(350);
    const cur = await charListState(page);
    assert.equal(cur.leaf, 'native-character-list', `leaf retained across page move ${step + 1}`);
    const parsed = parseCharStatus(cur, `overview-char-page-step-${step + 1}`);
    ctx.record({ caseStep: 'overview-char-page', step: step + 1, selected: parsed.selected, total: parsed.total, parsed });
  }
  const paged = await charListState(page);
  assert.equal(paged.leaf, 'native-character-list', 'character list retained at page2/last index');
  const pagedStatus = parseCharStatus(paged, 'overview-char-last');
  assert.ok(pagedStatus.total > 5, `character list proves page 2 (total ${pagedStatus.total})`);
  assert.equal(
    pagedStatus.selected,
    pagedStatus.total,
    `character list reaches the last index (got ${pagedStatus.selected} of ${pagedStatus.total})`,
  );
  const pageControls = await charPageControls(page);
  assert.equal(pageControls?.hasUp, true, 'page-2 scroll-up control visible at last index');
  assert.equal(pageControls?.hasDown, true, 'page-2 scroll-down control visible at last index');
  ctx.record({ caseStep: 'overview-char-last', selected: pagedStatus.selected, total: pagedStatus.total, pageControls });
  // Literal native 7/9 no-op at page-2/last index: genuine '7'/'9' keep
  // the leaf, selection, rows, page controls, and selection. The pre-fix
  // opposite-tab teardown path fails the leaf assertion below.
  {
    const leafBefore = await charListState(page);
    const controlsBefore = await charPageControls(page);
    const parsedBefore = parseCharStatus(leafBefore, 'overview-char-literal-before');
    for (const literal of ['7', '9']) {
      await page.keyboard.press(literal);
      await page.waitForTimeout(350);
      assert.equal(await secondaryMenuName(page), 'native-character-list', `literal native ${literal} retains the character list leaf`);
      const cur = await charListState(page);
      assert.deepEqual(cur, leafBefore, `literal native ${literal} preserves leaf/selection/rows/controls`);
      assert.equal(cur.selectedIndex, leafBefore.selectedIndex, `literal native ${literal} preserves selection`);
      assert.equal(cur.total, leafBefore.total, `literal native ${literal} preserves total`);
      assert.deepEqual(cur.rows, leafBefore.rows, `literal native ${literal} preserves rows`);
      assert.deepEqual(await charPageControls(page), controlsBefore, `literal native ${literal} preserves page controls`);
      const parsed = parseCharStatus(cur, `overview-char-literal-key-${literal}`);
      assert.equal(parsed.selected, parsedBefore.selected, `literal native ${literal} preserves selection`);
      assert.equal(parsed.total, parsedBefore.total, `literal native ${literal} preserves total`);
      assert.equal(await secondaryVisible(page), true, `literal native ${literal} keeps the secondary leaf visible`);
    }
    ctx.record({ caseStep: 'overview-char-literal-79-noop', selected: parsedBefore.selected, total: parsedBefore.total });
  }

  // SAME physical icon tap while the secondary leaf owns input (the
  // #native-menu-layer is hidden then, so its button cannot be clicked):
  // real canvas-positioned physical click on the same char icon (20,123)
  // derived from the actual canvas boundingBox and logical 240x400.
  // Selection/page/controls/leaf revision retained (inert same-icon seam).
  const sameBefore = await charListState(page);
  const nativeBefore = await readNativeIdentity(page);
  assert.equal(nativeBefore.hidden, true, 'native layer hidden while the secondary leaf owns input');
  await tapNativeIcon(page, 20, 123, 'overview-same-icon');
  await page.waitForTimeout(400);
  const sameAfter = await charListState(page);
  const nativeAfter = await readNativeIdentity(page);
  assert.equal(await secondaryMenuName(page), 'native-character-list', 'same-icon tap retains the leaf');
  assert.deepEqual(sameAfter, sameBefore, 'same-icon tap retains selection/page/controls/leaf');
  assert.equal(sameAfter.selectedIndex, sameBefore.selectedIndex, 'same-icon tap retains selection');
  assert.equal(sameAfter.total, sameBefore.total, 'same-icon tap retains total');
  assert.equal(sameAfter.controls, sameBefore.controls, 'same-icon tap retains control count');
  assert.equal(nativeAfter.menuEpoch, nativeBefore.menuEpoch, 'same-icon tap retains menuEpoch');
  assert.equal(nativeAfter.menuRev, nativeBefore.menuRev, 'same-icon tap retains menuRev');
  assert.equal(nativeAfter.selectedTab, nativeBefore.selectedTab, 'same-icon tap retains selected tab');
  ctx.record({ caseStep: 'overview-same-icon-inert', tab: nativeBefore.selectedTab, selectedIndex: sameAfter.selectedIndex, total: sameAfter.total });

  // Different options-icon tap while the leaf owns input: real
  // canvas-positioned physical click on the options icon (20,167).
  // Secondary torn down to the actual tab-3 overview (secondary hidden,
  // aria-pressed tab 3, overview-confirm live).
  await tapNativeIcon(page, 20, 167, 'overview-different-icon');
  await poll(page, async () => {
    const hidden = !(await secondaryVisible(page));
    const live = await overviewLive(page);
    const selected = await readSelectedTab(page);
    if (hidden && live && selected === '3') return { ok: true, value: selected };
    return { ok: false, detail: `secondary-visible=${!hidden} overview=${live} tab=${selected}` };
  }, { timeoutMs: 10000, intervalMs: 100, describe: 'different icon reaches tab-3 overview' });
  assert.equal(await secondaryVisible(page), false, 'different icon hides the secondary leaf');
  assert.equal(await readSelectedTab(page), '3', 'actual selected tab 3 on the aria-pressed button');
  await checkpointShot(ctx, 'overview-lifecycle-tab3-overview');
  ctx.record({ caseStep: 'overview-different-icon', selectedTab: '3' });

  // Read-only proof: profile storage exact-equal across the overview walk
  // (overview previews/leaf navigation never persist, never write).
  const storeAfter = await readProfileRaw(page, 'overview-lifecycle-store-after');
  assert.equal(storeAfter, storeBefore, 'profile storage exact-equal after read-only overview walk');

  // Return to the room: nested cancel closes every layer, room idle on map 0.
  await page.keyboard.press('Escape');
  await poll(page, async () => {
    const hidden = await page.evaluate(() => (
      (document.getElementById('native-menu-layer')?.hidden !== false)
      && (document.getElementById('secondary-menu-layer')?.hidden !== false)
    ));
    if (hidden) return { ok: true, value: true };
    return { ok: false, detail: 'menu layers still open after Escape' };
  }, { timeoutMs: 10000, intervalMs: 100, describe: 'overview lifecycle returns to the room' });
  const snap = await needSnapshot(page, 'overview-lifecycle-returned');
  assert.ok(snapshotIdle(snap), 'overview lifecycle returns to room idle');
  assert.equal(snap.mapId, 0, 'overview lifecycle returns to map 0');
  noteMaps([snap.mapId]);
  assert.ok(mapsSeen.length > 0, `observed route covers at least one map (seen [${mapsSeen}])`);
  assert.ok(mapsSeen.includes(snap.mapId), `observed route covers the return map ${snap.mapId} (seen [${mapsSeen}])`);
  for (const m of mapsSeen) {
    assert.ok(Number.isInteger(m), `observed map id is an integer (got ${JSON.stringify(m)} in [${mapsSeen}])`);
  }
  await checkpointShot(ctx, 'overview-lifecycle-game-return');
  ctx.record({ case: 'native-overview-lifecycle', mapsSeen: [...mapsSeen] });
  return { coverage: { maps: [...mapsSeen], endings: [], features: ['native-menu', 'overview-lifecycle', 'icon-seam', 'focus-modality'] } };
}
