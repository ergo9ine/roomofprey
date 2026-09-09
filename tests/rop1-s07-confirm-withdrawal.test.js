import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { trackNativeNotebookColor } from '../src/game/native-notebook-color.js';
import { createNativeTitleMenu } from '../src/ui/native-title-menu.js';
import { planFreshReplacement } from '../src/ui/native-title-transaction.js';
import { getRtcm } from '../src/resources/native-menu-text.js';
import { slotKey } from '../src/storage/saves.js';
import { hostContext, settle } from './helpers/s07-host.js';

// NewGameSub_Render 0x599cc/0x59c58 consumes XY before options/popup drawing.
// KeyPressed 0x59fb4 checks keyPressDelete 0x596fc before its key switch;
// 0x5a1a8..0x5a1d4 deletes the checkpoint only for the selected fresh YES.
test('S07-05: actual ARM touch-then-OK keeps default NO and never deletes the checkpoint', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const native = JSON.parse(execFileSync(process.execPath, ['../../scripts/run-python.mjs', 's07-native-confirm.py'],
    { cwd: new URL('helpers/', import.meta.url), env, encoding: 'utf8', timeout: 120000, windowsHide: true }));
  assert.equal(native.initial, 1);
  assert.deepEqual(native.point, { selection: 1, x: 90, y: 260 });
  assert.equal(native.render, 0x5a3f0);
  assert.equal(native.render, native.newGameRender);
  assert.deepEqual(native.deletes, []);
  assert.equal(native.xAfterKey, 0xffffffff);
});

function confirmation({ kind = 'fresh', hasCheckpoint = true, pack = 1, endings = [] } = {}) {
  const menu = createNativeTitleMenu({ hasCheckpoint, endings,
    checkpointPreview: hasCheckpoint ? { mapTitle: 'checkpoint', playtime: '', route: 0 } : null,
    // Approved ROP1-B218 (S05-T11): the underline union is Pack 1 only.
    packId: pack,
    deferConfirmTouch: pack === 1 });
  menu.skipTitleGate(); menu.pressKey('ok'); menu.pressKey('ok');
  if (kind === 'fresh' && hasCheckpoint) menu.pressKey('up');
  if (kind === 'continue' && !hasCheckpoint) menu.pressKey('down');
  menu.pressKey('ok');
  return menu;
}

function renderPoint(menu) {
  const frame = menu.beginConfirmRender();
  if (!frame) return null;
  menu.commitPaint(frame.state);
  menu.endConfirmRender();
  return frame.intent;
}

for (const pack of [1, 2]) {
  test(`S07-05: pack ${pack} fresh YES follows its input phase`, () => {
    const menu = confirmation({ pack });
    assert.equal(menu.state.confirm.sel, 1);
    assert.equal(menu.touch(90, 252).changed, pack !== 1);
    if (pack === 1) {
      assert.equal(menu.state.confirm.sel, 1, 'a press only stores XY');
      assert.equal(menu.touch(90, 252).intent, null, 'one positive-x point per Render');
      assert.equal(renderPoint(menu), null);
    }
    assert.equal(menu.state.confirm.sel, 0);
    if (pack === 1) assert.equal(menu.touch(90, 252).intent, null, 'one positive-x point per paint');
    menu.commitPaint({ ...menu.paintIdentity(), view: 'confirm' });
    const second = menu.touch(90, 252);
    assert.equal((pack === 1 ? renderPoint(menu) : second.intent)?.type, 'start-fresh');
    assert.equal(menu.consumePaintIntent(), null);
    const empty = confirmation({ pack, hasCheckpoint: false });
    const first = empty.touch(90, 252);
    assert.equal((pack === 1 ? renderPoint(empty) : first.intent)?.type, 'start-fresh');
  });

  test(`S07-05: pack ${pack} continue selection and activation follow its input phase`, () => {
    const single = confirmation({ pack, kind: 'continue' });
    const singlePoint = single.touch(120, 233);
    assert.equal((pack === 1 ? renderPoint(single) : singlePoint.intent)?.type, 'start-continue');
    const dual = confirmation({ pack, kind: 'continue', endings: [1] });
    assert.equal(dual.state.confirm.maxSel, 2);
    // Approved ROP1-B218 (S05-T11): in Pack 1 the selected row 0 union reaches
    // its underline tail y255, so y252 confirms row 0. Use y260 (row 1 and
    // outside row 0's union) for the select-the-other-row phase.
    const otherRowY = pack === 1 ? 260 : 252;
    assert.equal(dual.touch(120, otherRowY).changed, pack !== 1);
    if (pack === 1) {
      assert.equal(dual.state.confirm.sel, 0);
      assert.equal(renderPoint(dual), null);
    }
    assert.equal(dual.state.confirm.sel, 1);
    if (pack === 1) assert.equal(dual.touch(120, otherRowY).intent, null, 'one positive-x point per paint');
    dual.commitPaint({ ...dual.paintIdentity(), view: 'confirm' });
    const second = dual.touch(120, otherRowY);
    assert.equal((pack === 1 ? renderPoint(dual) : second.intent)?.type, 'start-newcycle');
  });

  test(`S07-05: pack ${pack} an armed notice keeps key and point phases distinct`, () => {
    const menu = confirmation({ pack });
    menu.showDeleteNotice(getRtcm(14));
    assert.equal(menu.pressKey('ok').intent, null);
    assert.equal(menu.touch(1, 1).intent, null);
    menu.armDeleteNotice();
    assert.equal(menu.pressKey('left').intent?.type, 'ack-fresh-delete');
    const point = menu.touch(1, 1);
    assert.equal((pack === 1 ? renderPoint(menu) : point.intent)?.type, 'ack-fresh-delete');
    assert.equal(menu.consumePaintIntent(), null);
  });
}

function host({ pack = 1, kind = 'fresh', hasCheckpoint = true } = {}) {
  const menu = confirmation({ pack, kind, hasCheckpoint });
  const events = [], starts = [], plans = [];
  const raw = 'represented checkpoint';
  const data = new Map(hasCheckpoint ? [[slotKey('manual:0'), raw]] : []);
  class StagedSession {
    startNewGame(options) { starts.push({ ...options }); }
    snapshot() { return { wait: 'loader', mapId: 0 }; }
  }
  let token = 7;
  const c = hostContext(['paintTitleMenuOverlay', 'titleFreshFlow', 'handleTitleIntent',
    'dispatchTitleKey', 'dispatchTitleTouch', 'commitPendingFreshCommit'], {
    GAME_PACK: { id: pack }, titleMenu: menu, screen: 'title', request: token,
    rankingOverlay: null, exitOverlay: null, secondary: null,
    titlePaintBusy: false, titlePaintWanted: false, lastPanelSig: null,
    gate: { isCurrent: value => value === token, issue: () => ++token },
    renderer: { present() { events.push('present'); } },
    buildTitleMenuPlan: state => { plans.push(state); return { ...menu.paintIdentity(), view: state.view, ops: [] }; },
    resolveTitleArt() {},
    prepareAndPaintMenu: async () => 'painted',
    titleCheckpoint: hasCheckpoint ? { slot: 'manual:0', raw, preview: menu.checkpointPreview } : null,
    deletedCheckpointPreview: null, pendingFreshCommit: null, session: null,
    planFreshReplacement, localStorage: {
      getItem: key => data.get(key) ?? null,
      setItem: (key, value) => data.set(key, value),
      removeItem: key => data.delete(key),
    },
    // NewGameSub_keyPressDelete 0x596fc still publishes on acknowledgement;
    // include the real session decorator used by the extracted staging path.
    fingerprint: 'test', currentProfile: () => ({}), GameSession: StagedSession, trackNativeNotebookColor,
    mapsJsonRaw: {}, spritesJsonRaw: {}, imageDimensions: {}, characterData: {},
    nativeUseDataForSession: () => ({}), getRtcm,
    notify() {}, refreshTitleMount() {}, syncChrome() {}, requestTitlePaint() {},
    nativeTitleContinueOwnsInput: () => false, pack1InputLive: () => true,
    nativeTitleDismissOwnsInput: () => false, syncTitleDestinationMusic() {},
    enterGame: route => events.push(`fresh:${route}`),
    titleContinueFlow: () => events.push('continue'), titleNewCycleFlow: () => events.push('newcycle'),
    portraits: { reset() {} }, placedSprites: { reset() {} },
    stopTimer() {}, destroyMinigame() {}, closeNativeMenuSilent() {},
    closeTitleMenuSilent() { c.titleMenu = null; },
    destroyTerminalPresentations() {}, closeRankingOverlay() {}, closeExitOverlay() {},
    minimapController: { forceClose() {} }, terminalOccurrence: 0,
    titleBtn: {}, startBtn: {}, newcycleBtn: {}, pauseBtn: {},
    dialogueKeyOf: () => null, INSPECT: false, gameTouchClock: () => 100000,
    pauseWithBoundary(error) { throw error; },
    buildTitleMenu() { throw new Error('unexpected checkpoint refresh'); },
  });
  return { c, menu, events, starts, plans, data };
}

test('S07-05: present precedes confirmation commit; no extra popup preparation', async () => {
  const h = host();
  const commit = h.menu.commitPaint;
  h.menu.commitPaint = plan => { h.events.push('commit'); return commit(plan); };
  let preparations = 0;
  h.c.prepareAndPaintMenu = async () => { preparations++; return 'painted'; };
  assert.equal(await h.c.paintTitleMenuOverlay(7), 'painted');
  assert.deepEqual(h.events, ['present', 'commit']);
  assert.equal(preparations, 1);
});

test('S07-05: painting an unarmed key notice never arms its acknowledgement gate', async () => {
  const h = host(); h.menu.showDeleteNotice(getRtcm(14));
  assert.equal(await h.c.paintTitleMenuOverlay(7), 'painted');
  assert.equal(h.menu.pressKey('ok').intent, null);
  assert.equal(h.menu.touch(1, 1).intent, null);
  h.menu.armDeleteNotice();
  assert.equal(h.menu.touch(1, 1).intent, null);
  assert.equal(renderPoint(h.menu)?.type, 'ack-fresh-delete');
});

for (const pack of [1, 2]) for (const input of ['key', 'touch']) {
  test(`S07-05: pack ${pack} ${input} replacement stages and publishes once at its native boundary`, async () => {
    const h = host({ pack }); h.menu.pressKey('left');
    if (input === 'key') h.c.dispatchTitleKey('ok');
    else h.c.dispatchTitleTouch(90, 252);
    assert.equal(h.c.session, null);
    const renderTouch = pack === 1 && input === 'touch';
    if (renderTouch) {
      assert.equal(h.data.has(slotKey('manual:0')), true, 'the press cannot delete');
      assert.equal(h.c.pendingFreshCommit, null);
      await h.c.paintTitleMenuOverlay(7);
      assert.equal(h.plans.at(-1).view, 'delete-notice', 'the creating Render draws RTCM14 last');
    }
    await settle();
    assert.equal(h.data.has(slotKey('manual:0')), false);
    assert.equal(h.c.titleCheckpoint, null);
    assert.equal(h.menu.state.view, 'delete-notice');
    assert.deepEqual(h.starts, [{ route: 0 }]);
    const staged = h.c.pendingFreshCommit.stagedSession;
    assert.equal(h.c.session, null);
    assert.deepEqual(h.events, renderTouch ? ['present'] : []);
    if (input === 'key') h.c.dispatchTitleKey('left');
    else h.c.dispatchTitleTouch(1, 1);
    if (renderTouch) {
      assert.equal(h.c.session, null, 'notice press also waits for Render');
      await h.c.paintTitleMenuOverlay(7);
      assert.equal(h.plans.at(-1).view, 'confirm', 'acknowledging Render omits the closed popup');
    }
    assert.equal(h.c.session, staged);
    assert.equal(h.c.pendingFreshCommit, null);
    assert.equal(h.c.titleMenu, null);
    assert.equal(h.c.screen, 'game');
    assert.equal(h.c.request, 8);
    assert.equal(h.c.terminalOccurrence, 1);
    assert.deepEqual(h.starts, pack === 1 ? [{ route: 0 }, { route: 0, deferLoader: true }] : [{ route: 0 }]);
    h.c.commitPendingFreshCommit();
    assert.equal(h.c.request, 8);
    assert.equal(h.c.terminalOccurrence, 1);
    assert.deepEqual(h.events, renderTouch ? ['present', 'present'] : []);
  });
}

for (const kind of ['fresh', 'continue']) for (const input of ['key', 'touch']) {
  test(`S07-05: ${kind} ${input} without deletion starts at its native boundary`, async () => {
    const h = host({ kind, hasCheckpoint: kind === 'continue' });
    if (input === 'key') h.c.dispatchTitleKey('ok');
    else h.c.dispatchTitleTouch(...(kind === 'fresh' ? [90, 252] : [120, 233]));
    if (input === 'touch') {
      assert.deepEqual(h.events, []);
      await h.c.paintTitleMenuOverlay(7);
      assert.equal(h.plans.at(-1).view, 'confirm');
    }
    assert.deepEqual(h.events, [...(input === 'touch' ? ['present'] : []), kind === 'fresh' ? 'fresh:0' : 'continue']);
  });
}

test('S07-05: YES point followed by OK before Render preserves the checkpoint selected NO', async () => {
  const h = host();
  h.c.dispatchTitleTouch(90, 260);
  assert.equal(h.menu.state.confirm.sel, 1);
  h.c.dispatchTitleKey('ok');
  await settle();
  assert.equal(h.menu.state.view, 'new');
  assert.equal(h.menu.state.newSelected, 0);
  assert.equal(h.data.get(slotKey('manual:0')), 'represented checkpoint');
  assert.equal(h.c.pendingFreshCommit, null);
  assert.deepEqual(h.starts, []);
  assert.deepEqual(h.events, []);
});

test('S07-05: a confirmation point is evaluated against the selection at Render', async () => {
  const h = host();
  h.c.dispatchTitleTouch(90, 260);
  h.c.dispatchTitleKey('left');
  assert.equal(h.menu.state.confirm.sel, 0);
  await h.c.paintTitleMenuOverlay(7);
  assert.equal(h.plans.at(-1).view, 'delete-notice', 'the now-selected YES activates inside Render');
  assert.equal(h.data.has(slotKey('manual:0')), false);
  assert.equal(h.c.session, null);
  assert.equal(h.menu.pressKey('left').intent?.type, 'ack-fresh-delete', 'the creating frame armed the popup after present');
});

test('S07-05: point latched before a key-created delete popup acknowledges it in the next Render', async () => {
  const h = host(); h.menu.pressKey('left');
  h.c.dispatchTitleTouch(1, 1);
  h.c.dispatchTitleKey('ok');
  await settle();
  assert.equal(h.menu.state.view, 'delete-notice');
  assert.equal(h.c.session, null);
  const staged = h.c.pendingFreshCommit.stagedSession;
  await h.c.paintTitleMenuOverlay(7);
  assert.equal(h.plans.at(-1).view, 'confirm');
  assert.equal(h.c.screen, 'game');
  assert.equal(h.c.session, staged);
  assert.deepEqual(h.events, ['present']);
});

test('S07-05: the Render that creates a delete popup consumes its point and cannot acknowledge it again', async () => {
  const h = host(); h.menu.pressKey('left'); h.c.dispatchTitleTouch(90, 260);
  await h.c.paintTitleMenuOverlay(7);
  await h.c.paintTitleMenuOverlay(7);
  assert.deepEqual(h.plans.map(state => state.view), ['delete-notice', 'delete-notice']);
  assert.equal(h.c.session, null);
  assert.ok(h.c.pendingFreshCommit);
});

test('S07-05: continue uses Render-time selection, including both two-row directions', () => {
  for (const key of ['up', 'down']) {
    const menu = confirmation({ kind: 'continue', endings: [1] });
    menu.touch(120, 252);
    assert.equal(menu.state.confirm.sel, 0);
    menu.pressKey(key);
    assert.equal(renderPoint(menu)?.type, 'start-newcycle');
  }
});

// Approved ROP1-B20 (S06-07): the deferred confirm slot keeps pending X>=0,
// so neither an outside positive point nor X=0 yields to a later YES.
test('Approved ROP1-B20 (S06-07): X=0 and an outside point both block a later YES', async () => {
  const outside = host();
  outside.c.dispatchTitleTouch(1, 1); outside.c.dispatchTitleTouch(90, 260);
  await outside.c.paintTitleMenuOverlay(7);
  assert.equal(outside.menu.state.confirm.sel, 1);
  const zero = host();
  zero.c.dispatchTitleTouch(0, 1); zero.c.dispatchTitleTouch(90, 260);
  await zero.c.paintTitleMenuOverlay(7);
  assert.equal(zero.menu.state.confirm.sel, 1, 'X=0 blocks the later YES');
  assert.equal(zero.data.has(slotKey('manual:0')), true, 'the blocked YES does not delete the checkpoint');
});

test('S07-05: keys and mount points arriving during replacement preparation wait until popup flush', async () => {
  const h = host(); h.menu.pressKey('left'); h.c.dispatchTitleTouch(90, 260);
  let release;
  h.c.planFreshReplacement = options => new Promise(resolve => {
    release = async () => resolve(await planFreshReplacement(options));
  });
  h.c.closeTitleMenuSilent = () => { h.events.push('publish'); h.c.titleMenu = null; };
  const paint = h.c.paintTitleMenuOverlay(7);
  assert.equal(typeof release, 'function');
  h.c.dispatchTitleKey('left');
  h.menu.touch(1, 1); // the real mount invokes the controller directly
  assert.equal(h.menu.state.confirm.sel, 0);
  assert.equal(h.c.session, null);
  assert.equal(h.data.has(slotKey('manual:0')), true);
  await release();
  assert.equal(await paint, 'painted');
  assert.equal(h.plans.at(-1).view, 'delete-notice');
  assert.deepEqual(h.events, ['present', 'publish'], 'the queued key acknowledges only after the popup frame');
  assert.equal(h.c.screen, 'game');
  assert.equal(h.c.terminalOccurrence, 1);
});

test('S07-05: selection keys during asynchronous option paint cannot stale or interleave that Render', async () => {
  const h = host(); h.c.dispatchTitleTouch(90, 260);
  let finish;
  h.c.prepareAndPaintMenu = () => new Promise(resolve => { finish = () => resolve('painted'); });
  const paint = h.c.paintTitleMenuOverlay(7);
  assert.equal(h.plans.at(-1).confirm.sel, 0);
  h.c.dispatchTitleKey('right');
  assert.equal(h.menu.state.confirm.sel, 0, 'queued until present');
  finish(); assert.equal(await paint, 'painted');
  assert.deepEqual(h.events, ['present']);
  assert.equal(h.menu.state.confirm.sel, 1);
});

test('S07-05: queued keys keep arrival order across a key-created replacement popup', async () => {
  const h = host(); h.c.dispatchTitleTouch(90, 260);
  let finish;
  h.c.prepareAndPaintMenu = () => new Promise(resolve => { finish = () => resolve('painted'); });
  const paint = h.c.paintTitleMenuOverlay(7);
  h.c.dispatchTitleKey('ok');
  h.c.dispatchTitleKey('left');
  assert.equal(h.c.pendingFreshCommit, null);
  assert.equal(h.data.has(slotKey('manual:0')), true);
  finish(); assert.equal(await paint, 'painted');
  assert.equal(h.c.screen, 'game', 'the second key acknowledges the popup installed by the first key');
  assert.equal(h.c.terminalOccurrence, 1);
  assert.equal(h.c.pendingFreshCommit, null);
});

// NewGameSub_keyPressDelete 0x59710..0x59728 retains the popup until an
// explicit acknowledgement selects loader6; a failed web preflight must
// retain the pending arm until a current notice frame is presented.
for (const failure of ['rejected', 'stale']) for (const input of ['key', 'touch']) {
  test('S07-05: ' + failure + ' notice paint retries still allow ' + input + ' acknowledgement', async () => {
    const h = host();
    h.menu.pressKey('left'); h.c.dispatchTitleTouch(90, 260);
    const originalPaint = h.c.prepareAndPaintMenu;
    h.c.prepareAndPaintMenu = async () => {
      if (failure === 'rejected') throw new Error('injected art preflight rejection');
      h.menu.invalidate();
      return 'painted';
    };
    if (failure === 'rejected') await assert.rejects(h.c.paintTitleMenuOverlay(7), /injected art preflight rejection/);
    else assert.equal(await h.c.paintTitleMenuOverlay(7), 'stale');
    assert.equal(h.data.has(slotKey('manual:0')), false);
    assert.equal(h.menu.state.view, 'delete-notice');
    const staged = h.c.pendingFreshCommit.stagedSession;
    assert.equal(h.c.session, null);
    assert.equal(h.menu.pressKey('left').intent, null, 'no acknowledgement before a successful notice present');
    assert.deepEqual(h.events, []);
    h.c.prepareAndPaintMenu = originalPaint;
    assert.equal(await h.c.paintTitleMenuOverlay(7), 'painted');
    assert.equal(h.plans.at(-1).view, 'delete-notice');
    assert.equal(h.c.session, null, 'retry only arms the notice');
    assert.equal(h.menu.pressKey('left').intent?.type, 'ack-fresh-delete');
    if (input === 'key') h.c.dispatchTitleKey('left');
    else {
      h.c.dispatchTitleTouch(1, 1);
      assert.equal(h.c.session, null, 'touch acknowledgement waits for its Render');
      assert.equal(await h.c.paintTitleMenuOverlay(7), 'painted');
      assert.equal(h.plans.at(-1).view, 'confirm');
    }
    assert.equal(h.c.session, staged);
    assert.equal(h.c.screen, 'game');
    assert.equal(h.c.pendingFreshCommit, null);
    assert.equal(h.c.terminalOccurrence, 1);
    assert.deepEqual(h.starts, [{ route: 0 }, { route: 0, deferLoader: true }]);
    assert.deepEqual(h.events, input === 'key' ? ['present'] : ['present', 'present']);
    h.c.commitPendingFreshCommit();
    assert.equal(h.c.terminalOccurrence, 1, 'publish remains one-shot');
  });
}
