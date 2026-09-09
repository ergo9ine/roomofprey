// Approved ROP1-B237 (S15-02): a quick save whose frame is pre-empted by the
// cursor's OK-animation event must leave no stale save popup behind.
//
// Native ground truth (libroomofprey1.arm32):
// - QuikSave_Render 0x5b934 calls QuitMenu_ProcessSave 0x5b948, then
//   GameFrame_Render 0x5b94c and tail-calls drawPopupMsg 0x51ab0 at 0x5b954
//   without reinstalling QuikSave callbacks.
// - GameFrame_Render 0x3dad4 -> drawMap 0x4fb38 -> Cursor_drawCursor 0x30a98:
//   when the 4-frame examine confirmation completes, 0x30c08 branches to
//   Cursor_doingOkKey 0x309e4 -> EventMgr_OnEventMsgOkKey, which installs the
//   EventMgr owner through MainFrame_ElementAt 0x4da70.
// - The save notice record (_popMsg 0x8f5bc, width at +0x24 = 0x50) stays
//   armed because closePopupList 0x516b0 is reached only through
//   keyPressPopupMsg 0x5176c. In the APK the stale notice then draws over
//   ItemMenu_Render 0x4b164 / QuitMenu_Render 0x5bbfc / NewGameSub_Render
//   0x59bb8, and NewGameSub_keyPressDelete 0x596fc starts loader6 on the
//   first title key.
// - Approved ROP1-B237 keeps the port's correction: the retiring save owner
//   (quickSaveState) is dropped when the cursor event takes the frame, so the
//   bag, the Quit tab and the title confirmation behave exactly like a clean
//   run without a quick save.
//
// This drives the real shipped app in Chromium (public/index.html + src/app.js)
// with a deterministic RAF clock: real canvas click on the map-0 door hotspot,
// real '0' quick save during the examine confirmation, real renderGame
// pre-emption, then the real notebook, QuitMenu and title menu host paths. It
// compares every leg against the same path run without the quick save.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { QUICKSAVE_PHASE_SAVING_WRITE } from '../src/ui/native-quicksave.js';

const root = resolve(import.meta.dirname, '..');

const BROWSER_PROBE = `
globalThis.s15Probe = (() => {
  const isBusy = () => Boolean(
    (typeof pack1FrameDelivery !== 'undefined' && pack1FrameDelivery?.busy)
    || frameLoop?.nativeTimer?.busy
    || paintOwner?.busy?.()
    || (typeof titlePaintBusy !== 'undefined' && titlePaintBusy)
  );
  const roomState = () => {
    if (!session) return null;
    const snap = session.snapshot();
    return {
      mapId: snap.mapId,
      wait: snap.wait,
      cursor: snap.cursor ? { x: snap.cursor.x, y: snap.cursor.y, type: snap.cursor.type } : null,
      confirmation: session.nativeCursorInput?.confirmation ?? null,
    };
  };
  return {
    state: () => ({
      screen,
      request,
      busy: isBusy(),
      live: typeof pack1InputLive === 'function' ? pack1InputLive() : true,
      titleView: titleMenu?.state?.view ?? null,
      titleGateOpen: Boolean(titleMenu?.isTitleInputOpen?.()),
      titleMain: titleMenu?.state?.mainSelected ?? null,
      titleNew: titleMenu?.state?.newSelected ?? null,
      titleConfirm: titleMenu?.state?.confirm?.sel ?? null,
      titleConfirmMax: titleMenu?.state?.confirm?.maxSel ?? null,
      titleConfirmKind: titleMenu?.state?.confirm?.kind ?? null,
      pendingLoader: session?.pendingLoader ? { ...session.pendingLoader } : null,
      room: roomState(),
      menuOpen: Boolean(nativeMenu?.isOpen?.()),
      menuTab: nativeMenu?.snapshot?.()?.tab ?? null,
      menuLeaf: Boolean(nativeMenu?.snapshot?.()?.leaf),
      notice: nativeMenu?.snapshot?.()?.notice ?? null,
      noticeKind: nativeMenu?.snapshot?.()?.noticeKind ?? null,
      secondaryKind: secondary?.kind ?? null,
      secondaryPhase: secondary?.phase ?? null,
      selectedRow: secondary?.leaf?.selectedIndex ?? null,
      renderPoint: secondary?.renderPoint ?? null,
      quickPhase: quickSaveState?.phase ?? null,
      quickOwns: typeof quickSaveOwnsInput === 'function' ? quickSaveOwnsInput() : null,
      pendingQuick: pendingNativeQuickSave !== null,
      pendingTitleReturn: pendingNativeTitleReturn !== null,
      halt: halt ? String(halt.message ?? halt) : null,
      saved: (() => {
        try { return peekSave(localStorage, QUICK_SLOT, { fingerprint })?.ok === true; } catch { return false; }
      })(),
      savedPlaytime: (() => {
        try { return peekSave(localStorage, QUICK_SLOT, { fingerprint })?.envelope?.playtimeMs ?? null; } catch { return null; }
      })(),
      playtime: typeof playtimeMs === 'number' ? playtimeMs : null,
      playtimePaused: typeof retainedNativePlaytimePaused === 'boolean' ? retainedNativePlaytimePaused : null,
      gasRunning: timerRun && typeof timerRun.running === 'boolean' ? timerRun.running : null,
      quickPlaytime: quickSaveState && typeof quickSaveState.playtimeMs === 'number' ? quickSaveState.playtimeMs : null,
      now: globalThis.s15Time,
    }),
    worldScreen: (worldX, worldY) => {
      const snap = session.snapshot();
      const map = session.mapsById?.get?.(snap.mapId) ?? null;
      const dims = imageDimensions[map?.imageId ?? 0];
      const geometry = viewportGeometry(dims.w, dims.h, snap.camera.x, snap.camera.y);
      return { x: worldX + geometry.originX, y: worldY + geometry.originY };
    },
    canvasRect: () => document.getElementById('game').getBoundingClientRect().toJSON(),
    async advanceIdle(deltaMs) {
      globalThis.s15Time += deltaMs;
      globalThis.s15Wall += deltaMs;
      const callbacks = globalThis.s15Rafs.splice(0);
      for (const fn of callbacks) fn(globalThis.s15Time);
      for (let guard = 0; guard < 5000 && isBusy(); guard += 1) {
        await new Promise(done => { globalThis.setTimeout(done, 0); });
      }
      return this.state();
    },
  };
})();
`;

async function launchBrowser(t) {
  const executablePath = [
    process.env.ROP_CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    chromium.executablePath(),
  ].find((path) => path && existsSync(path));
  assert.ok(executablePath, 'a headless Chromium browser is required');
  const browser = await chromium.launch({ executablePath, headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 393, height: 873 }, serviceWorkers: 'block' });
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));

  await page.addInitScript(() => {
    globalThis.s15Time = 100_000;
    globalThis.s15Wall = 1_791_000_100_000;
    globalThis.performance.now = () => globalThis.s15Time;
    globalThis.Date.now = () => globalThis.s15Wall;
    globalThis.s15Rafs = [];
    globalThis.requestAnimationFrame = (fn) => {
      globalThis.s15Rafs.push(fn);
      return globalThis.s15Rafs.length;
    };
    globalThis.cancelAnimationFrame = () => {};
  });

  await page.route('http://s15-02-host.test/**', async (route) => {
    const urlPath = new URL(route.request().url()).pathname;
    const file = urlPath === '/'
      ? resolve(root, 'public/index.html')
      : resolve(root, urlPath.startsWith('/src/') ? `.${urlPath}` : `public${urlPath}`);
    if (!file.startsWith(root + '/') && !file.startsWith(root + '\\')) return route.abort();
    if (!existsSync(file)) return route.fulfill({ status: 404, body: 'missing' });
    let body = readFileSync(file);
    if (urlPath === '/src/app.js') body = Buffer.from(`${body.toString('utf8')}\n${BROWSER_PROBE}`);
    const contentType = {
      '.js': 'text/javascript',
      '.html': 'text/html',
      '.css': 'text/css',
      '.json': 'application/json',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.svg': 'image/svg+xml',
      '.ogg': 'audio/ogg',
      '.mp3': 'audio/mpeg',
    }[extname(file)] ?? 'application/octet-stream';
    return route.fulfill({ contentType, body });
  });

  await page.goto('http://s15-02-host.test/?game=1', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(
    () => Boolean(globalThis.s15Probe) && globalThis.s15Probe.state().screen !== 'loading',
    undefined,
    { polling: 10 },
  );

  const read = () => page.evaluate(() => globalThis.s15Probe.state());
  const advance = async (deltaMs = 60) => {
    const state = await page.evaluate((ms) => globalThis.s15Probe.advanceIdle(ms), deltaMs);
    assert.equal(state.busy, false, `frame settled at ${state.now}`);
    return state;
  };
  const pumpUntil = async (predicate, label, { deltaMs = 60, maxSteps = 400 } = {}) => {
    let state = await read();
    for (let step = 0; step < maxSteps && !predicate(state); step += 1) state = await advance(deltaMs);
    assert.ok(predicate(state), `timed out waiting for ${label}: ${JSON.stringify(state)}`);
    return state;
  };
  const press = (key) => page.keyboard.press(key);
  const clickWorld = async (worldX, worldY) => {
    const point = await page.evaluate(([x, y]) => globalThis.s15Probe.worldScreen(x, y), [worldX, worldY]);
    const rect = await page.evaluate(() => globalThis.s15Probe.canvasRect());
    await page.mouse.click(
      rect.x + point.x * rect.width / 240,
      rect.y + point.y * rect.height / 400,
    );
  };
  return { page, errors, read, advance, pumpUntil, press, clickWorld };
}

const LEG_FIELDS = (state) => ({
  screen: state.screen,
  titleView: state.titleView,
  menuOpen: state.menuOpen,
  menuTab: state.menuTab,
  menuLeaf: state.menuLeaf,
  notice: state.notice,
  noticeKind: state.noticeKind,
  secondaryKind: state.secondaryKind,
  selectedRow: state.selectedRow,
  renderPoint: state.renderPoint,
  pendingLoader: state.pendingLoader,
  roomMap: state.room?.mapId ?? null,
  roomWait: state.room?.wait ?? null,
  quick: state.quickPhase,
});

async function startNewGameFromTitle(h) {
  let state = await h.read();
  assert.equal(state.screen, 'title', 'title screen before starting a new game');
  if (state.titleView === 'title') {
    await h.press('5');
    state = await h.pumpUntil((s) => s.titleView === 'main' && !s.busy, 'TitleFrame -> MenuFrame');
  }
  if (state.titleView === 'main') {
    await h.press('5');
    state = await h.pumpUntil((s) => s.titleView === 'new' && !s.busy, 'MenuFrame -> NewGame');
  }
  await h.press('5'); // NewGame rows -> NewGameSub confirmation
  state = await h.pumpUntil((s) => s.titleView === 'confirm' || s.screen === 'game', 'NewGameSub confirmation');
  if (state.titleView === 'confirm') {
    await h.press('5'); // YES
    state = await h.pumpUntil((s) => s.screen === 'game' && !s.busy, 'NewGameSub YES -> loader6');
  }
  await h.advance(60); // loader6 initializes map 105
  await h.pumpUntil((s) => s.room?.mapId === 105, 'opening map 105');
  await h.pumpUntil((s) => s.room?.mapId === 105 && s.room?.wait === 'dialogue', 'map 105 first dialogue');
  await h.advance(4000); // human reading time on the opening dialogue
  state = await h.read();
  for (let step = 0; step < 200 && !(state.room?.mapId === 0 && state.room?.wait === null); step += 1) {
    await h.press('Shift+Digit3'); // EventMgr_movieSkip 0x37a5c
    state = await h.advance(60);
  }
  assert.equal(state.room?.mapId, 0, 'shipped 105 -> 106 -> 0 opening reached map 0');
  assert.equal(state.room?.wait, null, 'map 0 idle GameFrame owner installed');
  return state;
}

async function dismissEventToIdle(h) {
  let state = await h.read();
  for (let step = 0; step < 300 && state.room?.wait !== null; step += 1) {
    await h.press('Enter');
    state = await h.advance(60);
  }
  assert.equal(state.room?.wait, null, 'door event retired back to the idle room');
  return state;
}

/** The reviewer's host path: notebook tab 0 (bag) -> tab 4 (Quit) -> row 3 ->
 *  title main -> NewGame/Load confirmation -> LEFT and CLR. */
async function walkMenuLegs(h) {
  const legs = {};
  let state;
  await h.press('Escape'); // CLR -> GMenuFrame_OnMsgGameMenu
  state = await h.pumpUntil((s) => s.menuOpen && !s.busy, 'notebook overview');
  legs.bag = LEG_FIELDS(state);
  await h.press('ArrowUp'); // wrap tab 0 -> tab 4
  state = await h.pumpUntil((s) => s.menuTab === 4 && !s.busy, 'Quit tab');
  legs.quitTab = LEG_FIELDS(state);
  await h.press('Enter');
  state = await h.pumpUntil((s) => s.secondaryKind === 'quit' && !s.busy, 'QuitMenu open');
  legs.quit = LEG_FIELDS(state);
  await h.press('ArrowUp'); // wrap row 0 -> row 3
  state = await h.pumpUntil((s) => s.selectedRow === 3 && !s.busy, 'QuitMenu row 3');
  legs.quitRow3 = LEG_FIELDS(state);
  await h.press('Enter'); // QuitMenu_Select(3) -> loader5 -> MenuFrame
  state = await h.pumpUntil((s) => s.screen === 'title' && s.titleView === 'main' && !s.busy, 'title main');
  legs.titleMain = LEG_FIELDS(state);
  await h.press('5');
  state = await h.pumpUntil((s) => s.titleView === 'new' && !s.busy, 'title NewGame/Load rows');
  legs.titleNew = LEG_FIELDS(state);
  await h.press('5');
  state = await h.pumpUntil((s) => s.titleView === 'confirm' && !s.busy, 'NewGameSub confirmation');
  legs.titleConfirm = LEG_FIELDS(state);
  await h.press('ArrowLeft');
  await h.advance(60);
  state = await h.advance(60);
  legs.afterLeft = LEG_FIELDS(state);
  await h.press('Escape');
  await h.advance(60);
  state = await h.advance(60);
  legs.afterClr = LEG_FIELDS(state);
  return legs;
}

test('Approved ROP1-B237 (S15-02) + ROP1-B255 (S08-Y04): a real map-0 hotspot save pre-empted by the cursor event leaves the bag, Quit tab and title confirmation as clean as a no-save run', async (t) => {
  // Approved ROP1-B255 (S08-Y04) re-approves this same owner retirement for
  // the post-write (저장완료) interruption: the stale _popMsg that the APK
  // leaves armed must not reappear in the bag, the Quit leaf or the title
  // NewGameSub screen, and RIGHT/title keys must act normally. This test
  // passes at the base commit as well (no behaviour change for B255).
  const h = await launchBrowser(t);
  assert.deepEqual(h.errors, []);

  await h.pumpUntil((s) => s.screen === 'title' && s.titleGateOpen && !s.busy, 'boot to TitleFrame');

  // --- Clean run: the same host path without any quick save. ---
  await startNewGameFromTitle(h);
  await h.clickWorld(80, 105); // shipped Map 0 door hotspot (event 2)
  await h.pumpUntil((s) => (s.room?.confirmation?.frame ?? 0) >= 2, 'examine confirmation frames');
  await h.pumpUntil((s) => s.room?.wait !== null, 'clean door event');
  const cleanEventStart = await h.read();
  assert.equal(cleanEventStart.playtimePaused, false, 'control: play time runs during the door event');
  assert.equal(cleanEventStart.gasRunning, false, 'control: Cursor_doingOkKey 0x30a44 leaves the gas timer paused');
  await h.advance(60);
  await h.advance(60);
  const cleanEventEnd = await h.read();
  const cleanEventDelta = cleanEventEnd.playtime - cleanEventStart.playtime;
  assert.ok(cleanEventDelta > 0, `control: the door event charges play time (${cleanEventDelta} ms)`);
  assert.equal(cleanEventEnd.gasRunning, false, 'control: the gas timer stays paused through the door event');
  await dismissEventToIdle(h);
  const clean = await walkMenuLegs(h);
  assert.deepEqual(h.errors, []);

  // --- Quick-save run: press '0' while the examine confirmation animates. ---
  await startNewGameFromTitle(h);
  await h.clickWorld(80, 105);
  let state = await h.pumpUntil((s) => s.room?.confirmation?.frame === 2, 'confirmation frame 2');
  assert.equal(state.room?.confirmation?.mode, 'examine');

  await h.press('0'); // GameFrame_KeyPressed queues native key 0
  state = await h.advance(60);
  assert.equal(state.quickPhase, QUICKSAVE_PHASE_SAVING_WRITE, 'QuikSave_Render step 3 -> 2 presents 저장중 and holds the completing confirmation');
  assert.equal(state.room?.confirmation?.frame, 3, 'the 4th examine frame lands in the first QuikSave_Render');
  const quickOpen = state; // owner.playtimeMs captured by processQuickSaveOpen

  state = await h.advance(60);
  // QuikSave_Render 0x5b94c -> GameFrame_Render -> Cursor_doingOkKey 0x309e4:
  // the door event takes the frame and Approved ROP1-B237 retires the save
  // owner instead of leaving the popup record armed.
  assert.equal(state.quickPhase, null, 'Approved ROP1-B237: the pre-empted save owner is retired');
  assert.equal(state.quickOwns, false, 'quicksave input ownership is released to the event owner');
  assert.notEqual(state.room?.wait, null, 'the door event replaced the idle room');
  assert.equal(state.notice, null, 'no stale save notice is armed on the notebook owner');
  assert.equal(state.saved, true, 'the checkpoint was really written before the event took the frame');

  // Approved ROP1-B261: GameFrame_KeyProcess 0x3da18 paused play time for the
  // quick save (PlaytimePause(1) 0x3d6d8); QuikSave_Render 0x5b934 completes
  // the cursor OK and EventMgr_OnMsgEvent 0x377f0 replaces the owner without
  // PlaytimePause(0); only the later room GameFrame_Process 0x3ddd8 resumes it.
  // The port corrects the pre-emption handoff: the event now charges play time
  // exactly like the same OK started from the room, while the quick-save dwell
  // is excluded and the already-written checkpoint keeps its play time.
  const preempt = state;
  assert.equal(preempt.playtimePaused, false,
    'the event handoff ends the quick-save play-time pause');
  assert.equal(preempt.playtime, quickOpen.quickPlaytime,
    'the time spent in the quick save stays excluded from play time');
  assert.equal(preempt.savedPlaytime, quickOpen.quickPlaytime,
    'the checkpoint keeps the play time it was written with');
  assert.equal(preempt.gasRunning, false,
    'the gas timer keeps the no-quick-save control state through the event');
  await h.advance(60);
  await h.advance(60);
  const afterEvent = await h.read();
  assert.notEqual(afterEvent.room?.wait, null, 'the door event is still running while play time is measured');
  const eventDelta = afterEvent.playtime - preempt.playtime;
  assert.ok(eventDelta > 0,
    `Approved ROP1-B261: the pre-empting event charges play time (${eventDelta} ms)`);
  assert.ok(Math.abs(eventDelta - cleanEventDelta) <= 30,
    `the event charges the same play time as the no-quick-save control (${eventDelta} vs ${cleanEventDelta} ms)`);
  assert.equal(afterEvent.gasRunning, false, 'the gas timer stays paused through the event after the quick save');

  await dismissEventToIdle(h);
  const quick = await walkMenuLegs(h);
  assert.deepEqual(h.errors, []);

  // Every leg of the bag / Quit-tab / title path is identical to the clean
  // run: the pre-empted save leaves no popup row, no Quit notice and no
  // title loader impulse behind.
  for (const leg of ['bag', 'quitTab', 'quit', 'quitRow3']) {
    assert.deepEqual(quick[leg], clean[leg], `${leg} matches the clean no-save run`);
  }
  assert.equal(quick.bag.menuOpen, true, 'the item bag opens after the pre-empted save');
  assert.equal(quick.bag.menuTab, 0, 'the bag is the notebook item tab');
  assert.equal(quick.bag.notice, null);
  assert.equal(quick.quit.secondaryKind, 'quit', 'the Quit tab opens normally');
  assert.equal(quick.quit.notice, null, 'the Quit tab carries no stale save notice');
  assert.equal(quick.quitRow3.selectedRow, 3);

  for (const leg of ['titleMain', 'titleNew', 'titleConfirm', 'afterLeft', 'afterClr']) {
    assert.equal(quick[leg].notice, null, `${leg}: no stale notice at the title`);
    assert.equal(quick[leg].pendingLoader, null, `${leg}: no loader was started`);
    assert.equal(quick[leg].screen, clean[leg].screen, `${leg}: screen matches the clean run`);
    assert.equal(quick[leg].titleView, clean[leg].titleView, `${leg}: title view matches the clean run`);
  }
  assert.equal(quick.titleConfirm.titleView, 'confirm', 'the NewGame/Load confirmation is reached');
  assert.equal(quick.afterLeft.titleView, 'confirm', 'LEFT never starts a load from the confirmation');
  assert.equal(quick.afterClr.titleView, 'new', 'CLR returns to the NewGame/Load rows');
});
