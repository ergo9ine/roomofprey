/** Bounded native-menu smoke driver (SCENARIOS owner).
 *
 * Genuine nine-step notebook flow for the `native-menu-smoke` case in
 * cases.mjs: fresh title boot on the runner's isolated context (native
 * first-setting storage asserted, never written by the driver), original title rows
 * into a new game, opening drain to map-0 idle, legal door registration
 * (character rows + keywords), then the actual secondary leaves on
 * #secondary-menu-layer — character list/detail/back, keyword leaf with
 * a required genuine detail open/return on an actually acquired item
 * (the detail open must transition it 2->3), options
 * commit/restore with full five-value readback, QuitMenu help/back —
 * and the native quit-leaf return (Escape to the overview with the
 * game still paused, then overview Escape to room idle). Every step uses genuine visible
 * controls via the shared native entry/drain/read helpers; no injected
 * game/profile/flags, no hidden legacy controls, no ending proof
 * (coverage.endings stays []).
 *
 * Input is real pointer clicks plus Escape-key nested-cancel navigation;
 * acquisition keyboard confirmation is out of scope (no acquire-frame
 * keyboard leg is exercised or claimed here).
 */
import assert from 'node:assert/strict';
import {
  checkpointShot,
  eventBit,
  gotoInspect,
  needSnapshot,
  poll,
  snapshotIdle,
  switch2bit,
  waitForBoot,
} from './helpers.mjs';
import {
  driveToIdle,
  enterNotebookTab,
  investigateWorld,
  secondaryMenuName,
  startNewGame,
} from './routes.mjs';
import { MAP0_TRANSFER_CHAIN } from './routes-data.mjs';

const PROFILE_KEY = 'roomofprey.profile';

/** Read-only profile options (observation only, never a write). */
async function readOptions(page, label) {
  const options = await page.evaluate((key) => {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return [5, 0, 0, 3, 0];
      return JSON.parse(raw).options;
    } catch {
      return null;
    }
  }, PROFILE_KEY);
  assert.ok(Array.isArray(options) && options.length === 5, `${label}: profile options readable`);
  return options;
}

/** Walk the nested cancel chain until the notebook overview owns input. */
async function escapeToOverview(ctx, label) {
  const { page } = ctx;
  for (let i = 0; i < 5; i++) {
    const live = await page.evaluate(() => {
      const layer = document.getElementById('native-menu-layer');
      if (!layer || layer.hidden) return false;
      return layer.querySelectorAll('button[data-menu-action="overview-confirm"]').length > 0;
    });
    if (live) return;
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
  }
  throw new Error(`${label}: nested cancel never reached the overview`);
}

export async function runNativeMenuSmoke(ctx) {
  const { page } = ctx;

  // Step 1: fresh isolated boot writes the original FirstSetting defaults.
  await gotoInspect(ctx);
  await waitForBoot(page);
  const stored = await page.evaluate((key) => {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return 'unreadable';
    }
  }, PROFILE_KEY);
  assert.equal(typeof stored, 'string', 'first boot persists the native default profile');
  const initialProfile = JSON.parse(stored);
  assert.deepEqual(initialProfile.options, [5, 0, 0, 3, 0], 'first boot stores native default options');
  assert.deepEqual(initialProfile.endings, [0, 0, 0], 'first boot stores the cleared native ending bank');
  assert.equal(initialProfile.didAgreeSmsCnt, 0, 'first boot stores the native zero agreement count');
  ctx.record({ traceStep: 'native-menu-smoke-boot', t: Date.now() });

  // Steps 2-3: original title rows into a new game, opening to map-0 idle.
  await startNewGame(ctx);
  const opened = await driveToIdle(ctx, { label: 'native-menu-smoke-opening' });
  assert.equal(opened.snap.mapId, 0, 'opening reaches map 0');
  assert.ok(snapshotIdle(opened.snap), 'opening reaches map 0 idle');
  // Observed-map ledger: only maps actually seen in driver snapshots or
  // the shared drain helpers' returned mapsSeen may be advertised.
  const mapsSeen = [];
  const noteMaps = (arr) => {
    for (const m of arr ?? []) {
      if (m !== null && m !== undefined && !mapsSeen.includes(m)) mapsSeen.push(m);
    }
  };
  noteMaps(opened.mapsSeen);
  noteMaps([opened.snap?.mapId]);

  // Step 4: legal door registration first (character rows for the
  // character leaf, keywords for the keyword leaf).
  const doorRec = MAP0_TRANSFER_CHAIN.find((s) => s.step === 'door-register');
  assert.ok(doorRec, 'door-register route record present');
  const door = await investigateWorld(ctx, doorRec, 'native-menu-smoke-door-register');
  assert.equal(eventBit(door.snap, 2), 1, 'door event switch 2 set');
  for (const row of doorRec.expect.chars) {
    assert.equal(switch2bit(door.snap, 'char', row), 1, `character row ${row} unlocked`);
  }
  for (const id of doorRec.expect.keywords) {
    assert.equal(switch2bit(door.snap, 'keywords', id), 2, `keyword ${id} acquired`);
  }
  noteMaps(door.mapsSeen);
  noteMaps([door.snap?.mapId]);
  ctx.record({ caseStep: 'door-register', mapsSeen: [...mapsSeen] });

  // Step 5: character leaf — availability is derived from the actual
  // unlocked rows/state, never assumed. The chosen row must be an
  // actually unlocked row (state 1 per the door oracle); its detail
  // must open for that exact row and return to the list. This proves
  // detail open/return for one genuinely unlocked listed row (bounded
  // selection), not every unlocked row's membership. A listed phantom
  // row (or a missing unlocked row) fails instead of passing on
  // arbitrary content.
  await enterNotebookTab(ctx, 1, 'native-menu-smoke-char');
  assert.equal(await secondaryMenuName(page), 'native-character-list', 'character list leaf open');
  const listedRows = await page.evaluate(() => [...document.querySelectorAll('div[data-menu="native-character-list"] button[data-row]')]
    .map((b) => b.getAttribute('data-row')));
  const charSnap = await needSnapshot(page, 'native-menu-smoke-char-bank');
  const unlockedRows = [...doorRec.expect.chars].filter((row) => switch2bit(charSnap, 'char', row) === 1);
  assert.ok(unlockedRows.length > 0, 'door-unlocked rows still state 1 at the leaf');
  ctx.record({ caseStep: 'char-rows', listedRows, unlockedRows });
  const chosenRow = unlockedRows.find((row) => listedRows.includes(String(row)));
  assert.ok(
    chosenRow !== undefined,
    `no unlocked character row listed (unlocked ${unlockedRows}, listed [${listedRows}]): genuine detail cannot be proven in this flow`,
  );
  await page.click(`div[data-menu="native-character-list"] >> button[data-row="${chosenRow}"]`);
  await page.waitForTimeout(400);
  const detailEarly = await page.evaluate(() => !!document.querySelector('div[data-menu="native-character-detail"]'));
  if (!detailEarly) {
    await page.click('div[data-menu="native-character-list"] >> button[data-action="char-confirm"]');
  }
  await page.waitForFunction(() => !!document.querySelector('div[data-menu="native-character-detail"]'), null, { timeout: 10000 });
  assert.equal(await secondaryMenuName(page), 'native-character-detail', 'character detail open');
  const charDetailRow = await page.evaluate(() => document.querySelector('div[data-menu="native-character-detail"] button')?.getAttribute('data-row') ?? null);
  assert.equal(charDetailRow, String(chosenRow), `detail is the genuine selected row ${chosenRow} (got ${charDetailRow})`);
  ctx.record({ caseStep: 'char-detail-open', row: chosenRow });
  await checkpointShot(ctx, 'native-menu-char-detail');
  const charDetailCursor = (await needSnapshot(page, 'native-menu-char-detail-before-arrows')).cursor;
  for (const key of ['ArrowRight', 'ArrowDown']) {
    await page.keyboard.press(key, { delay: 150 });
    await page.waitForTimeout(400);
    assert.equal(await secondaryMenuName(page), 'native-character-detail', `${key} leaves character detail open`);
    assert.equal(await page.evaluate(() => document.querySelector('div[data-menu="native-character-detail"] button')?.getAttribute('data-row')), String(chosenRow), `${key} preserves the character detail row`);
    assert.deepEqual((await needSnapshot(page, 'native-menu-char-detail-after-arrow')).cursor, charDetailCursor, `${key} moves no room cursor through character detail`);
  }
  ctx.record({ caseStep: 'char-detail-arrows-inert', row: chosenRow, keys: ['ArrowRight', 'ArrowDown'] });
  await page.click('div[data-menu="native-character-detail"] >> button');
  await page.waitForFunction(() => !!document.querySelector('div[data-menu="native-character-list"]'), null, { timeout: 10000 });
  ctx.record({ caseStep: 'char-detail-return' });
  // Approved ROP1-B135 (S12-01): Digit4 and Numpad4 return from the character
  // list to the notebook overview identically to ArrowLeft.
  for (const key of ['Digit4', 'Numpad4', 'ArrowLeft']) {
    await page.keyboard.press(key, { delay: 150 });
    await page.waitForFunction(() => {
      const layer = globalThis.document.getElementById('native-menu-layer');
      return !!layer && !layer.hidden && layer.querySelectorAll('button[data-menu-action="overview-confirm"]').length > 0;
    }, null, { timeout: 10000 });
    assert.equal(await secondaryMenuName(page), null, `${key} closes the character list to the notebook overview`);
    assert.deepEqual((await needSnapshot(page, 'native-menu-character-list-back')).cursor, charDetailCursor, `${key} moves no room cursor through the character list`);
    if (key !== 'ArrowLeft') {
      await enterNotebookTab(ctx, 1, `native-menu-smoke-char-${key}`);
      assert.equal(await secondaryMenuName(page), 'native-character-list', `${key} re-enters character list leaf`);
    }
  }
  ctx.record({ caseStep: 'char-overview-return', keys: ['Digit4', 'Numpad4', 'ArrowLeft'] });

  // Step 6: keyword leaf — availability is derived from the actual
  // acquired rows/state, never assumed. The three genuine category
  // zones are tapped in turn; after each tap the actually selected
  // category (non-announced data-* hook; pack 1 writes no role=status)
  // must match the tapped zone and the actually
  // listed cells are recorded neutrally. An actually acquired keyword
  // (state 2 per the door oracle) must be listed in one of the
  // genuinely visited categories, or the case fails explicitly instead
  // of claiming a detail pass. No keyboard fallback masks the touch
  // path. The chosen keyword is then selected with required
  // select/confirm touches, its genuine detail must open for that
  // exact id and return, and the detail open must transition it 2->3.
  // No state is hard-coded and no hidden fallback is clicked.
  await enterNotebookTab(ctx, 2, 'native-menu-smoke-keyword');
  assert.equal(await secondaryMenuName(page), 'native-keyword-menu', 'keyword leaf open');
  const readKwCells = () => page.evaluate(() => [...document.querySelectorAll('div[data-menu="native-keyword-menu"] button[data-id]')]
    .map((b) => b.getAttribute('data-id')));
  // S08-02 round 3: pack-1 mounts write no role=status; read the live selection
  // from non-announced data-* hooks on the mounted controls.
  const readKwCategory = () => page.evaluate(() => {
    const wrap = document.querySelector('div[data-menu="native-keyword-menu"]');
    if (!wrap) return null;
    const num = (v) => (typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : null);
    return {
      category: num(wrap.getAttribute('data-category')),
      selectedIndex: num(wrap.getAttribute('data-selected-index')),
      count: num(wrap.getAttribute('data-count')),
      page: num(wrap.getAttribute('data-page')),
    };
  });
  const kwSnap = await needSnapshot(page, 'native-menu-smoke-keyword-bank');
  const acquiredIds = [...doorRec.expect.keywords].filter((id) => switch2bit(kwSnap, 'keywords', id) === 2);
  assert.ok(acquiredIds.length > 0, 'door-acquired keywords still state 2 at the leaf');
  const seenByCategory = new Map();
  for (let cat = 0; cat < 3; cat++) {
    await page.click(`div[data-menu="native-keyword-menu"] >> button[data-category="${cat}"]`);
    await page.waitForTimeout(400);
    const cellIds = await readKwCells();
    const hook = await readKwCategory();
    assert.ok(hook && Number.isInteger(hook.category), `category hook readable after tapping zone ${cat} (hook: ${JSON.stringify(hook)})`);
    assert.equal(hook.category, cat, `tapping category zone ${cat} actually selects category ${cat} (hook: ${JSON.stringify(hook)})`);
    seenByCategory.set(cat, cellIds);
    ctx.record({ caseStep: 'keyword-category', tapped: cat, category: hook.category, selectedIndex: hook.selectedIndex, count: hook.count, cellIds });
  }
  const observedCells = [...new Set([...seenByCategory.values()].flat())];
  const chosen = acquiredIds.find((id) => observedCells.includes(String(id)));
  assert.ok(
    chosen !== undefined,
    `no acquired keyword cell in any genuinely visited category (acquired ${acquiredIds}, observed ${JSON.stringify([...seenByCategory])}): detail cannot be proven in this flow`,
  );
  const chosenCat = [...seenByCategory].find(([, ids]) => ids.includes(String(chosen)))[0];
  await page.click(`div[data-menu="native-keyword-menu"] >> button[data-category="${chosenCat}"]`);
  await page.waitForTimeout(400);
  const back = await readKwCategory();
  assert.ok(back && Number.isInteger(back.category), `category hook readable on return to ${chosenCat} (hook: ${JSON.stringify(back)})`);
  assert.equal(back.category, chosenCat, `returning to category ${chosenCat} actually selects it (hook: ${JSON.stringify(back)})`);
  await page.click(`div[data-menu="native-keyword-menu"] >> button[data-id="${chosen}"]`);
  await page.waitForTimeout(400);
  const kwDetailEarly = await page.evaluate(() => !!document.querySelector('div[data-menu="native-keyword-detail"]'));
  if (!kwDetailEarly) {
    const confirmVisible = await page.evaluate(() => !!document.querySelector('div[data-menu="native-keyword-menu"] button[data-action="keyword-confirm"]'));
    assert.equal(confirmVisible, true, `keyword-confirm control present for acquired id ${chosen} (missing control must fail, never skip)`);
    await page.click('div[data-menu="native-keyword-menu"] >> button[data-action="keyword-confirm"]');
    await page.waitForTimeout(400);
  }
  const kwDetailMid = await page.evaluate(() => !!document.querySelector('div[data-menu="native-keyword-detail"]'));
  if (!kwDetailMid) {
    // Genuine native touch model (keywordTouch): at category focus the
    // first same-cell tap only enters grid focus; the detail opens on the
    // grid-focus confirmation of the still-selected cell. Real control
    // only, strict detail + 2->3 oracles below unchanged.
    const confirmAgain = await page.evaluate(() => !!document.querySelector('div[data-menu="native-keyword-menu"] button[data-action="keyword-confirm"]'));
    assert.equal(confirmAgain, true, `keyword-confirm control still present for acquired id ${chosen} (missing control must fail, never skip)`);
    await page.click('div[data-menu="native-keyword-menu"] >> button[data-action="keyword-confirm"]');
  }
  await page.waitForFunction(() => !!document.querySelector('div[data-menu="native-keyword-detail"]'), null, { timeout: 10000 });
  assert.equal(await secondaryMenuName(page), 'native-keyword-detail', 'keyword detail open');
  const detailId = await page.evaluate(() => document.querySelector('div[data-menu="native-keyword-detail"] button')?.getAttribute('data-id') ?? null);
  assert.equal(detailId, String(chosen), `detail is the genuine selected item ${chosen} (got ${detailId})`);
  ctx.record({ caseStep: 'keyword-detail-open', id: chosen });
  await checkpointShot(ctx, 'native-menu-keyword-detail');
  const keywordDetailCursor = (await needSnapshot(page, 'native-menu-keyword-detail-before-arrows')).cursor;
  for (const key of ['ArrowRight', 'ArrowDown']) {
    await page.keyboard.press(key, { delay: 150 });
    await page.waitForTimeout(400);
    assert.equal(await secondaryMenuName(page), 'native-keyword-detail', `${key} leaves keyword detail open`);
    assert.equal(await page.evaluate(() => document.querySelector('div[data-menu="native-keyword-detail"] button')?.getAttribute('data-id')), String(chosen), `${key} preserves the keyword detail id`);
    assert.deepEqual((await needSnapshot(page, 'native-menu-keyword-detail-after-arrow')).cursor, keywordDetailCursor, `${key} moves no room cursor through keyword detail`);
  }
  ctx.record({ caseStep: 'keyword-detail-arrows-inert', id: chosen, keys: ['ArrowRight', 'ArrowDown'] });
  await page.click('div[data-menu="native-keyword-detail"] >> button');
  await page.waitForFunction(() => !!document.querySelector('div[data-menu="native-keyword-menu"]'), null, { timeout: 10000 });
  ctx.record({ caseStep: 'keyword-detail-return', id: chosen });
  const postKwSnap = await needSnapshot(page, 'native-menu-smoke-keyword-after');
  const readState = switch2bit(postKwSnap, 'keywords', chosen);
  assert.equal(switch2bit(kwSnap, 'keywords', chosen), 2, `keyword ${chosen} acquired (state 2) before genuine detail open`);
  assert.equal(readState, 3, `keyword ${chosen} transitions 2->3 on genuine detail open (after ${readState})`);
  ctx.record({ caseStep: 'keyword-read-mark', id: chosen, before: 2, after: readState });
  await escapeToOverview(ctx, 'native-menu-smoke-keyword');

  // Step 7: options leaf — the cancel ICON (options-back) commits the
  // edited values exactly like OK (S24-V01: the Pack 1 APK has no OK
  // touch exit; OptionMenu_checkTouchPoint 0x5a814 ->
  // MainFrame_checkPointCancel 0x4dc94 sends key -16 -> 0x5b31c
  // OptionMenu_SaveFile), while the cancel KEYS (Escape/CLR) keep
  // Approved ROP1-B104 and revert to the entry values; the OK key
  // commits and restores too (volume cycles 5<->0 and persists).
  await enterNotebookTab(ctx, 3, 'native-menu-smoke-options');
  assert.equal(await secondaryMenuName(page), 'native-options-menu', 'options leaf open');
  const before = await readOptions(page, 'native-menu-smoke-options');
  await page.click('div[data-menu="native-options-menu"] >> button[data-row="1"]');
  await page.waitForTimeout(400);
  await page.click('div[data-menu="native-options-menu"] >> button[data-row="0"]');
  await page.waitForTimeout(400);
  await page.click('div[data-menu="native-options-menu"] >> button[data-row="0"]');
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  assert.deepEqual(await readOptions(page, 'native-menu-smoke-options-cancel'), before, 'cancel key reverts volume to entry values');
  await enterNotebookTab(ctx, 3, 'native-menu-smoke-options-commit-open');
  await page.click('div[data-menu="native-options-menu"] >> button[data-row="0"]');
  await page.waitForTimeout(400);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  const after = await readOptions(page, 'native-menu-smoke-options-commit');
  const expectVolume = before[0] === 0 ? 5 : 0;
  assert.deepEqual(
    after,
    [expectVolume, before[1], before[2], before[3], before[4]],
    `commit changes only volume 5<->0 (was ${before[0]}; before [${before}] after [${after}])`,
  );
  ctx.record({ caseStep: 'options-commit', before, after });
  await checkpointShot(ctx, 'native-menu-options-commit');
  await enterNotebookTab(ctx, 3, 'native-menu-smoke-options-restore');
  await page.click('div[data-menu="native-options-menu"] >> button[data-row="0"]');
  await page.waitForTimeout(400);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  assert.deepEqual(await readOptions(page, 'native-menu-smoke-options-restore'), before, 'volume restored');
  ctx.record({ caseStep: 'options-restore' });
  // The touch exit is a native commit (cancel icon -> key -16 -> SaveFile),
  // not a revert: options-back must persist the edited volume like OK.
  await enterNotebookTab(ctx, 3, 'native-menu-smoke-options-touch-commit');
  await page.click('div[data-menu="native-options-menu"] >> button[data-row="0"]');
  await page.waitForTimeout(400);
  const touchEdited = [before[0] === 0 ? 5 : 0, before[1], before[2], before[3], before[4]];
  await page.click('div[data-menu="native-options-menu"] >> button[data-action="options-back"]');
  await page.waitForTimeout(500);
  const touchStored = await readOptions(page, 'native-menu-smoke-options-touch-commit');
  assert.deepEqual(touchStored, touchEdited, `options-back touch commits the edited values (before [${before}] after [${touchStored}])`);
  ctx.record({ caseStep: 'options-touch-commit', before, after: touchStored });
  await enterNotebookTab(ctx, 3, 'native-menu-smoke-options-touch-restore');
  await page.click('div[data-menu="native-options-menu"] >> button[data-row="0"]');
  await page.waitForTimeout(400);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  assert.deepEqual(await readOptions(page, 'native-menu-smoke-options-touch-restore'), before, 'volume restored after touch commit');
  ctx.record({ caseStep: 'options-touch-restore' });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);

  // Step 8: QuitMenu help/back — select-then-confirm row 2 into help,
  // help-close back to QuitMenu.
  await enterNotebookTab(ctx, 4, 'native-menu-smoke-quit');
  assert.equal(await secondaryMenuName(page), 'native-quit-menu', 'quit leaf open');
  await page.click('div[data-menu="native-quit-menu"] >> button[data-row="2"]');
  await page.waitForTimeout(400);
  await page.click('div[data-menu="native-quit-menu"] >> button[data-row="2"]');
  await page.waitForFunction(() => !!document.querySelector('div[data-menu="native-help-menu"]'), null, { timeout: 10000 });
  assert.equal(await secondaryMenuName(page), 'native-help-menu', 'help leaf open');
  ctx.record({ caseStep: 'quit-help-open' });
  await checkpointShot(ctx, 'native-menu-quit-help');
  await page.click('div[data-menu="native-help-menu"] >> button[data-action="help-close"]');
  await page.waitForFunction(() => !!document.querySelector('div[data-menu="native-quit-menu"]'), null, { timeout: 10000 });
  const helpReturnSelection = await page.evaluate(() => document.querySelector('div[data-menu="native-quit-menu"] button[data-action="quit-confirm"]')?.getAttribute('data-row'));
  assert.equal(helpReturnSelection, '2', 'help return preserves QuitMenu selected row 2');
  ctx.record({ caseStep: 'help-quit-return', selectedRow: helpReturnSelection });

  // Step 9: native quit-leaf return — Escape inside the 게임 메뉴
  // leaf returns to the notebook overview with the game still paused
  // (QuitMenu_KeyPressed 0x5bc00 -> GMenuFrame_isBackGameMenuTab
  // 0x3afbc re-installs the overview owner; only row 0 게임복귀
  // confirmed calls GMenuFrame_Finalize 0x3b140). The overview cancel
  // (Escape) then closes the notebook back to room idle.
  await page.keyboard.press('Escape');
  await poll(page, async () => {
    const state = await page.evaluate(() => ({
      overview: (() => {
        const layer = document.getElementById('native-menu-layer');
        if (!layer || layer.hidden) return false;
        return layer.querySelectorAll('button[data-menu-action="overview-confirm"]').length > 0;
      })(),
      secondary: (() => {
        const layer = document.getElementById('secondary-menu-layer');
        if (!layer || layer.hidden) return null;
        return layer.querySelector('div[data-menu]')?.getAttribute('data-menu') ?? 'unknown';
      })(),
    }));
    if (state.overview && state.secondary === null) return { ok: true, value: state };
    return { ok: false, detail: `quit Escape did not return to the overview (overview=${state.overview}, secondary=${state.secondary})` };
  }, { timeoutMs: 10000, intervalMs: 100, describe: 'quit Escape returns to the overview' });
  assert.equal(await secondaryMenuName(page), null, 'quit leaf closed on Escape');
  const held = await needSnapshot(page, 'native-menu-smoke-quit-overview');
  assert.equal(held.mapId, 0, 'overview return stays on map 0 with the game still paused');
  ctx.record({ caseStep: 'quit-overview-return', mapId: held.mapId });
  await checkpointShot(ctx, 'native-menu-quit-overview');
  await page.keyboard.press('Escape');
  await poll(page, async () => {
    const hidden = await page.evaluate(() => (
      (document.getElementById('native-menu-layer')?.hidden !== false)
      && (document.getElementById('secondary-menu-layer')?.hidden !== false)
    ));
    if (hidden) return { ok: true, value: true };
    return { ok: false, detail: 'menu layers still open after Escape' };
  }, { timeoutMs: 10000, intervalMs: 100, describe: 'quit returns to the room' });
  const snap = await needSnapshot(page, 'native-menu-smoke-returned');
  assert.ok(snapshotIdle(snap), 'quit returns to room idle');
  assert.equal(snap.mapId, 0, 'quit returns to map 0');
  noteMaps([snap.mapId]);
  for (const m of [105, 106, 0]) {
    assert.ok(mapsSeen.includes(m), `observed route covers map ${m} (seen [${mapsSeen}])`);
  }
  ctx.record({ caseStep: 'quit-game-return', mapId: snap.mapId });
  await checkpointShot(ctx, 'native-menu-game-return');

  ctx.record({ case: 'native-menu-smoke', mapsSeen: [...mapsSeen] });
  return { coverage: { maps: [...mapsSeen], endings: [], features: ['native-menu', 'notebook-leaves', 'options-persist'] } };
}
