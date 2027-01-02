// Consolidated unit suite (20 source files): tests/unit/rop1/rop1-slices-s18-25-p5.test.js
import { describe as __suiteDescribe } from 'node:test';
import { isRoomIdle } from '../../../src/packs/rop1/application/player-actions.js';
import * as registry from '../../../src/game/registry.js';
import { decodeFunctionChunk } from '../../../src/platform/classic/script.js';
import { getSwitchEvent, setSwitchKeyword } from '../../../src/platform/classic/state.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { createMiniGame, createMiniGameController, MiniGameSession as __imp_0_MiniGameSession } from '../../../src/packs/rop1/presentation/minigames/index.js';
import { isGuardedKeyEvent, lockKeyAction, minigameKeyAction, puzzleKeyAction, slateKeyAction, steamKeyAction, wallKeyAction } from '../../../src/packs/rop1/domain/minigames/input.js';
import { MiniGameSession as __imp_1_MiniGameSession } from '../../../src/packs/rop1/domain/minigames/session.js';
import { mountMiniGame } from '../../../src/packs/rop1/presentation/minigames/view.js';
import { rop1NearestPresenterFor } from '../../../src/platform/adapters/nearest-presenter.js';
import { networkMenuPlan, paintNetworkPlan } from '../../../src/packs/rop1/presentation/render/native-network-menu.js';
import { confirmationPlan, deleteNoticePlan, endingDetailPlan, endingGridPlan, mainMenuPlan, newGamePlan } from '../../../src/packs/rop1/presentation/render/native-title-menu.js';
import { rop1DisplayGeometry } from '../../../src/platform/classic/rop1-display.js';
import { createBitmapFont } from '../../../src/platform/classic/font.js';
import { groupChildren, loadManifest } from '../../../src/resources/assets.js';
import { getLinkedText } from '../../../src/resources/linked-text.js';
import { INITIAL_BG_RESOLUTION } from '../../../src/resources/maps.js';
import { getRtcm } from '../../../src/resources/native-menu-text.js';
import { getNetworkText } from '../../../src/resources/native-network-text.js';
import { loadSprites } from '../../../src/resources/sprites.js';
import { createRankData, loadRank, PACK1_NATIVE_MAX_RANK_SECONDS, recordHappyEndClear, storeRank } from '../../../src/storage/profile.js';
import { fingerprintOf, QUICK_SLOT, saveGame, slotKey } from '../../../src/packs/rop1/application/saves.js';
import { frameErrorText } from '../../../src/ui/frame-shell.js';
import { createNativeNetworkMenu, describeControls, mountNativeNetworkMenu, NETWORK_CANCEL_RECT, NETWORK_OPTION_RECTS, NETWORK_RETURN_SELECTION, networkOptionRectsForPack, optionIdAtPoint, pointInRect } from '../../../src/packs/rop1/presentation/ui/native-network-menu.js';
import { createNativeTitleMenu } from '../../../src/packs/rop1/presentation/ui/native-title-menu.js';
import { runFastAudit } from '../../../tools/rop-audit/rop1-minigame-fast-audit.mjs';
import { createRasterMiniEnvironment } from '../../../tools/rop-audit/rop1-ui-cpu-audit.mjs';
import { skipEntryAllows } from '../../../src/packs/rop1/adapters/world-input.js';
import { createRop1HostContext, disposeRop1HostContext, makeStubCanvas, makeStubRenderer, readRop1HostFile, readRop1HostSources } from '../../helpers/rop1-host-test-harness.js';
import { menuDocument } from '../../helpers/s11-menu-dom.js';
import { downWhenIdle, followupBrowser } from '../../helpers/s08-followup-browser.js';
import { appBrowser } from '../../helpers/s21-app-browser.js';
import { chromePath as resolveChromePath } from '../../helpers/chrome-path.mjs';
import assert from 'node:assert/strict';
import fs, { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path, { dirname, extname, join, resolve, sep } from 'node:path';
import test, { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop1-s21-v02-mini-loadres-bgm-hold.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-v02-mini-loadres-bgm-hold", async () => {
      const MiniGameSession = __imp_0_MiniGameSession;
// S21-V02: Native LoadFrame_Process 0x4d6d4 (loader 8 at 0x4d71c -> 0x4d7ec
// MiniGame_LoadRes 0x561d0 -> 0x4d750 LoadFrame_Finalize 0x4d5fc -> 0x4d69c
// MiniGame_SetElementFunc) runs synchronously inside timerCB 0x56874 before
// 0x56898 MainFrame_Render. In MiniGame_LoadRes 0x561d0 (jump table 0x56218 /
// 0x56220), ID 1 loads clip 3 at 0x5643c and IDs 3..6 load clip 2 at 0x564a0 /
// 0x5626c, then call SM_PlayBg(1) at 0x56278 -> PlayBgmSound 0x5c6c4 ->
// MC_mdaPlay 0x62b5c -> clipPlayMusic 0x65ef4 -> AudioBridge.playMusic (DEX
// 0x3bbe4: MediaPlayer.prepare at 0x3bc84, start at 0x3bc8a) BEFORE returning
// to Finalize and the first MiniGame_Render. By contrast, IDs 0 and 2 load no
// clip in MiniGame_LoadRes, so PlayBgmSound reserves _bReservePlay = 1 at
// 0x5c734 and CheckPlayBGM at timer tail 0x568c8 prepares/starts the retained
// room clip AFTER the first MiniGame_Render/flush.

const manifestJson = JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'),
);
const mapsJson = JSON.parse(
  fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'),
);
const spritesJson = JSON.parse(
  fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'),
);
const manifest = loadManifest(manifestJson, { base: '/' });

function buildImageDimensions() {
  const dims = {};
  for (const record of manifestJson.records) {
    const name = record.name;
    if (!name || !name.startsWith('mt/_IMG_M_')) continue;
    const id = Number(name.slice('mt/_IMG_M_'.length));
    if (!Number.isInteger(id)) continue;
    const first = manifest.imageById.get(record.imageIds[0]);
    if (first) dims[id] = { w: first.width, h: first.height };
  }
  for (const [initialId, rule] of Object.entries(INITIAL_BG_RESOLUTION)) {
    if (dims[initialId] === undefined && dims[rule.raw] !== undefined) {
      dims[initialId] = { ...dims[rule.raw] };
    }
  }
  return dims;
}

function buildShippedMap22Checkpoint() {
  const imageDimensions = buildImageDimensions();
  const session = new GameSession({
    gamePack: registry.ROP1_PACK,
    mapsJson,
    spritesJson,
    imageDimensions,
  });
  session.enterMap(22);
  session.drainEffects();
  for (let i = 0; i < 200 && !isRoomIdle(session.snapshot()); i++) {
    const snap = session.snapshot();
    assert.equal(snap.error, null);
    if (snap.wait === 'dialogue') {
      session.advanceDialogue();
      session.didRender();
      session.tick();
    } else if (snap.wait === 'popup') {
      session.dismissPopup(snap.popup?.type ?? 0);
      session.didRender();
      session.tick();
    } else {
      session.didRender();
      session.tick();
    }
    session.drainEffects();
  }
  assert.equal(isRoomIdle(session.snapshot()), true, 'map 22 reaches idle after C0');
  const storage = new Map();
  const fakeStorage = {
    getItem: key => (storage.has(key) ? storage.get(key) : null),
    setItem: (key, val) => storage.set(key, String(val)),
    removeItem: key => storage.delete(key),
  };
  saveGame(fakeStorage, QUICK_SLOT, session, {
    fingerprint: fingerprintOf(manifestJson),
    timerRemainingMs: 0,
    playtimeMs: 15000,
    mapTitle: '3층 계단',
  });
  const key = slotKey(QUICK_SLOT);
  const raw = fakeStorage.getItem(key);
  assert.ok(raw, 'map 22 checkpoint stored');
  return { key, raw };
}

const miniBgmProbe = `
globalThis.s21MiniBgm = {
  holdMode: null,
  heldPlays: [],
  install() {
    if (this._installed) return;
    this._installed = true;
    const origPlay = globalThis.HTMLMediaElement.prototype.play;
    const owner = this;
    globalThis.HTMLMediaElement.prototype.play = function patchedPlay(...args) {
      const src = this.currentSrc || this.src || '';
      if (owner.holdMode && session?.wait === 'minigame') {
        let resolvePlay;
        let rejectPlay;
        const gate = new Promise((res, rej) => {
          resolvePlay = res;
          rejectPlay = rej;
        });
        owner.heldPlays.push({
          src,
          el: this,
          origArgs: args,
          release: () => Promise.resolve(origPlay.apply(this, args)).then(resolvePlay, rejectPlay),
          rejectAutoplay: () => rejectPlay(new DOMException('Autoplay blocked', 'NotAllowedError')),
        });
        return gate;
      }
      return origPlay.apply(this, args);
    };
  },
  releaseAll() {
    const items = this.heldPlays.splice(0);
    for (const item of items) item.release();
    return items.length;
  },
  rejectAllAutoplay() {
    const items = this.heldPlays.splice(0);
    for (const item of items) item.rejectAutoplay();
    return items.length;
  },
  enterGameForFamilyTest() {
    closeTitleMenuSilent();
    enterGameChrome();
  },
  async reserveFamily(id, roomBgmKey = null) {
    this.holdMode = null;
    this.releaseAll();
    if (mg) destroyMinigame();
    clearNativeFrameLoad();
    audioOwner.stopBgm();
    playingBgmKey = null;
    session = new GameSession({
      mapsJson: {
        maps: [{
          id: 0, imageId: 0, musicId: roomBgmKey ? 2 : 0, sprites: [], doors: [], zones: [],
          conditions: { chunks: [{ id: 0, hex: '01' }] },
          functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '13' + id.toString(16).padStart(2, '0') }] },
          strings: { entries: [] },
        }],
      },
      spritesJson: { sprites: [] },
      imageDimensions: { 0: { w: 240, h: 206 } },
      gamePack: GAME_PACK,
    });
    session.loadMap(0);
    session.drainEffects();
    if (roomBgmKey) {
      ensureTrack(roomBgmKey, request, { nativeMapLoad: true });
      const prep = audioOwner.nativeBgmPrepareProgress?.();
      if (prep) await prep;
      clearNativeFrameLoad();
    }
    session.tick();
    lastSnap = session.snapshot();
    processEffects(session.drainEffects(), request);
    frameLoop.nativeTimer = { period: 55, deadline: 0, epoch: 0, busy: false };
    this.holdMode = 'hold';
  },
  releaseInheritedBeforeLoader() {
    audioOwner.markRoomTransition({ nativePack1: true, inherit: true });
  },
  state() {
    const snap = session?.snapshot?.() ?? null;
    return {
      ...globalThis.s21App.snapshot(),
      titleView: titleMenu?.state?.view ?? null,
      processFrame: gameFrame,
      mapId: snap?.mapId ?? null,
      wait: snap?.wait ?? null,
      roomIdle: Boolean(snap && !snap.error && isRoomIdle(snap)),
      dialogue: Boolean(snap?.dialogue),
      revealShown,
      mgId: mg?.id ?? null,
      presented: Boolean(mg?.presentation),
      ready: mg?.controller?.ready ?? null,
      miniPanelHidden: Boolean(panelMinigame?.hidden),
      roomCanvasHidden: Boolean(canvas?.hidden),
      heldCount: this.heldPlays.length,
      heldSrcs: this.heldPlays.map(x => x.src),
      audioPending: Boolean(audioOwner?.nativeBgmPrepareProgress?.()),
      bgmKey: audioOwner?.snapshot?.().bgmKey ?? null,
      nativeRoomKey: audioOwner?.snapshot?.().nativeRoomKey ?? null,
      nativeRoomPhase: audioOwner?.snapshot?.().nativeRoomPhase ?? null,
    };
  },
};
globalThis.s21MiniBgm.install();
`;

test('S21-V02 / ROP1-B246: cold Continue into shipped map 22 zone 7 keeps the live BG02 clip and does not hold the ID 4 first paint', async t => {
  const checkpoint = buildShippedMap22Checkpoint();

  const h = await appBrowser(t, { holdBoot: true, extraProbe: miniBgmProbe });
  const page = h.page;
  await page.evaluate(([k, v]) => globalThis.localStorage.setItem(k, v), [checkpoint.key, checkpoint.raw]);
  t.after(async () => {
    try { await page.evaluate(() => globalThis.s21MiniBgm?.releaseAll()); } catch { /* page closing */ }
  });

  h.releaseBoot();
  let st;
  do {
    await h.pump(1);
    st = await page.evaluate(() => globalThis.s21MiniBgm.state());
    assert.equal(st.halt, false);
  } while (st.screen === 'splash' || st.processFrame <= 10);
  assert.equal(st.screen, 'title');
  assert.equal(st.titleView, 'title');

  // Genuine Enter keys through title -> main -> new (이어하기) -> confirm -> Continue.
  await page.keyboard.press('Enter');
  await h.pump(2);
  await page.keyboard.press('Enter');
  await h.pump(1);
  await page.keyboard.press('Enter');
  await h.pump(1);
  assert.equal((await page.evaluate(() => globalThis.s21MiniBgm.state())).titleView, 'confirm');

  await page.keyboard.press('Enter');
  // Advance until shipped map 22 reaches idle exploration.
  for (let i = 0; i < 80; i++) {
    await h.pump(1);
    st = await page.evaluate(() => globalThis.s21MiniBgm.state());
    assert.equal(st.halt, false);
    if (st.screen === 'game' && st.mapId === 22 && st.roomIdle) break;
    if (st.wait === 'dialogue' || st.wait === 'popup') {
      await page.keyboard.press('Enter');
    }
  }
  assert.equal(st.mapId, 22);
  assert.equal(st.roomIdle, true, 'shipped map 22 reached idle room exploration after Continue');

  // Enable LoadRes BGM hold for minigame entry, then tap shipped zone 7 at
  // logical (140, 194) -> world (138, 97) inside zone (132, 90, 12, 14).
  await page.evaluate(() => { globalThis.s21MiniBgm.holdMode = 'hold'; });
  const gameCanvas = page.locator('canvas#game');
  const box = await gameCanvas.boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0);
  await page.mouse.click(
    box.x + box.width * (140 / 240),
    box.y + box.height * (194 / 400),
  );

  // Pump through camera pan into F19's textbox, then advance F19 into loader 8.
  for (let i = 0; i < 40; i++) {
    await h.pump(1);
    st = await page.evaluate(() => globalThis.s21MiniBgm.state());
    assert.equal(st.halt, false);
    if (st.wait === 'dialogue') break;
  }
  assert.equal(st.wait, 'dialogue', 'trusted zone 7 tap reached F19 dialogue');

  // Pump enough frames for full text reveal, then press Enter to retire F19 into loader 8.
  await h.pump(12);
  await page.keyboard.press('Enter');
  for (let i = 0; i < 6; i++) {
    await h.pump(1);
    st = await page.evaluate(() => globalThis.s21MiniBgm.state());
    if (st.wait === 'loader') break;
    if (st.wait === 'dialogue') await page.keyboard.press('Enter');
  }
  assert.equal(st.wait, 'loader', 'F19 reserved loader 8 for lock minigame ID 4');

  // Pump one due frame to execute loader 8 -> mountMinigame(4). MiniGame_LoadRes
  // 0x561d8 releases the room clip and 0x56268/0x5626c reloads clip 2 for ID 4
  // before SM_PlayBg(1) 0x56274/0x56278; the port keeps the live BG02 element
  // instead (Approved ROP1-B246): no new clip is prepared, no audio wait in loader 8.
  await page.evaluate(() => globalThis.s21App.pump());
  await page.waitForFunction(() => globalThis.s21MiniBgm.state().mgId === 4, undefined, { polling: 10 });
  await page.waitForFunction(() => !globalThis.s21MiniBgm.state().busy, undefined, { polling: 10 });

  const during = await page.evaluate(() => globalThis.s21MiniBgm.state());
  assert.equal(during.mgId, 4);
  assert.equal(during.heldCount, 0, 'the kept room clip starts no new BGM play');
  assert.equal(during.audioPending, false, 'no LoadRes BGM prepare is in flight');
  assert.equal(during.bgmKey, 'bgm:2', 'the live room clip stays the sound-manager owner');
  assert.equal(during.nativeRoomPhase, 'playing');
  assert.equal(during.busy, false, 'loader 8 callback does not wait for a kept clip');

  await page.waitForFunction(() => globalThis.s21MiniBgm.state().presented, undefined, { polling: 10 });
  const after = await page.evaluate(() => globalThis.s21MiniBgm.state());
  assert.equal(after.halt, false);
  assert.equal(after.mgId, 4);
  assert.equal(after.ready, true);
  assert.equal(after.presented, true);
  assert.equal(after.miniPanelHidden, false, '#panel-minigame becomes visible');
  assert.equal(after.roomCanvasHidden, true, 'room canvas hides once minigame picture is published');
  assert.equal(after.bgmKey, 'bgm:2');
  assert.deepEqual(h.errors, []);
});

test('S21-V02: LoadRes BGM families (1, 3..6) hold firstPaint on BGM prepare (including autoplay rejection), while IDs 0 and 2 keep timer-tail BGM after firstPaint', async t => {
  const h = await appBrowser(t, { extraProbe: miniBgmProbe });
  const page = h.page;
  t.after(async () => {
    try { await page.evaluate(() => globalThis.s21MiniBgm?.releaseAll()); } catch { /* page closing */ }
  });

  let boot;
  do {
    await h.pump(1);
    boot = await page.evaluate(() => globalThis.s21App.snapshot());
    assert.equal(boot.halt, false);
  } while (boot.screen === 'splash');
  await page.evaluate(() => globalThis.s21MiniBgm.enterGameForFamilyTest());
  await page.evaluate(() => { globalThis.s21MiniBgm.holdMode = 'hold'; });

  // Families 1, 3, 4, 5, 6: LoadRes prepares BGM BEFORE firstPaint / commitPresentation.
  for (const id of [1, 3, 4, 5, 6]) {
    await page.evaluate(async miniId => {
      await globalThis.s21MiniBgm.reserveFamily(miniId, null);
      globalThis.s21App.pump();
    }, id);
    await page.waitForFunction(() => globalThis.s21MiniBgm.state().heldCount > 0, undefined, { polling: 10 });
    await page.waitForTimeout(60);
    const during = await page.evaluate(() => globalThis.s21MiniBgm.state());
    assert.equal(during.mgId, id, `ID ${id} mounted`);
    assert.equal(during.ready, false, `ID ${id} holds controller.ready until LoadRes BGM settles`);
    assert.equal(during.presented, false, `ID ${id} holds presentation until LoadRes BGM settles`);
    assert.equal(during.miniPanelHidden, true, `ID ${id} keeps #panel-minigame hidden during LoadRes BGM prepare`);
    assert.equal(during.roomCanvasHidden, false, `ID ${id} keeps retiring room canvas visible during LoadRes BGM prepare`);

    // For ID 6, verify autoplay rejection also settles firstPaint cleanly without stalling.
    if (id === 6) await page.evaluate(() => globalThis.s21MiniBgm.rejectAllAutoplay());
    else await page.evaluate(() => globalThis.s21MiniBgm.releaseAll());

    await page.waitForFunction(() => !globalThis.s21MiniBgm.state().busy, undefined, { polling: 10 });
    const after = await page.evaluate(() => globalThis.s21MiniBgm.state());
    assert.equal(after.ready, true, `ID ${id} ready after BGM settlement`);
    assert.equal(after.presented, true, `ID ${id} presented after BGM settlement`);
    assert.equal(after.miniPanelHidden, false, `ID ${id} exposes #panel-minigame after BGM settlement`);
    assert.equal(after.roomCanvasHidden, true, `ID ${id} hides room canvas after BGM settlement`);
    assert.equal(after.halt, false);
  }

  // Families 0 and 2:
  // 1) Approved ROP1-B110 (S16-04, round 9): when room BGM is already playing live,
  //    mountMinigame(0/2) preserves the live clip uninterrupted across LoadRes, firstPaint
  //    and subsequent timer tails (no restart play()).
  // 2) When the inherited room clip was already released before loader 8, LoadRes still
  //    reserves it without blocking firstPaint, loads at frame 1's timer tail, and holds
  //    frame 2's timer tail while CheckPlayBGM (0x568c8) prepares/starts it.
  for (const id of [0, 2]) {
    await page.evaluate(async miniId => {
      await globalThis.s21MiniBgm.reserveFamily(miniId, 'bgm:2');
      globalThis.s21App.pump();
    }, id);
    await page.waitForFunction(() => !globalThis.s21MiniBgm.state().busy, undefined, { polling: 10 });
    const liveAfterFirst = await page.evaluate(() => globalThis.s21MiniBgm.state());
    assert.equal(liveAfterFirst.mgId, id, `ID ${id} mounted with live room BGM`);
    assert.equal(liveAfterFirst.ready, true, `ID ${id} publishes ready with live room BGM`);
    assert.equal(liveAfterFirst.presented, true, `ID ${id} commits presentation with live room BGM`);
    assert.equal(liveAfterFirst.heldCount, 0, `ID ${id} keeps live room BGM without restarting on firstPaint`);

    await page.evaluate(() => globalThis.s21App.pump());
    await page.waitForFunction(() => !globalThis.s21MiniBgm.state().busy, undefined, { polling: 10 });
    const liveAfterSecond = await page.evaluate(() => globalThis.s21MiniBgm.state());
    assert.equal(liveAfterSecond.heldCount, 0, `Approved ROP1-B110: ID ${id} does not restart live room BGM on second timer tail`);
    assert.equal(liveAfterSecond.halt, false);

    await page.evaluate(async miniId => {
      await globalThis.s21MiniBgm.reserveFamily(miniId, 'bgm:2');
      globalThis.s21MiniBgm.releaseInheritedBeforeLoader?.();
      globalThis.s21App.pump();
    }, id);
    await page.waitForFunction(() => !globalThis.s21MiniBgm.state().busy, undefined, { polling: 10 });
    const afterFirstFrame = await page.evaluate(() => globalThis.s21MiniBgm.state());
    assert.equal(afterFirstFrame.mgId, id, `ID ${id} mounted`);
    assert.equal(afterFirstFrame.ready, true, `ID ${id} publishes ready without waiting on BGM play`);
    assert.equal(afterFirstFrame.presented, true, `ID ${id} commits presentation before retained BGM play`);
    assert.equal(afterFirstFrame.miniPanelHidden, false, `ID ${id} exposes #panel-minigame before retained BGM play`);
    assert.equal(afterFirstFrame.roomCanvasHidden, true, `ID ${id} hides room canvas before retained BGM play`);
    assert.equal(afterFirstFrame.heldCount, 0, `ID ${id} does not play retained BGM during LoadRes/firstPaint`);

    // Next callback's timer tail CheckPlayBGM starts the loaded retained clip.
    await page.evaluate(() => globalThis.s21App.pump());
    await page.waitForFunction(() => globalThis.s21MiniBgm.state().heldCount > 0, undefined, { polling: 10 });
    const atSecondTail = await page.evaluate(() => globalThis.s21MiniBgm.state());
    assert.equal(atSecondTail.busy, true, `ID ${id} subsequent CheckPlayBGM play holds its own timer tail`);

    await page.evaluate(() => globalThis.s21MiniBgm.releaseAll());
    await page.waitForFunction(() => !globalThis.s21MiniBgm.state().busy, undefined, { polling: 10 });
    const after = await page.evaluate(() => globalThis.s21MiniBgm.state());
    assert.equal(after.halt, false);
  }

  assert.deepEqual(h.errors, []);
});

test('S21-V02: non-Pack-1 mountMiniGame views keep synchronous ready/presentation with no firstPaint barrier', () => {
  const fakeContainer = {
    nodeType: 1,
    innerHTML: '',
    children: [],
    append(...nodes) { this.children.push(...nodes); },
    appendChild(child) { this.children.push(child); return child; },
    addEventListener() {},
  };
  const prevDoc = globalThis.document;
  const makeEl = tag => ({
    nodeType: 1,
    tagName: tag.toUpperCase(),
    className: '',
    style: {},
    dataset: {},
    children: [],
    width: 240,
    height: 400,
    hidden: false,
    textContent: '',
    innerHTML: '',
    append(...nodes) { this.children.push(...nodes); },
    appendChild(child) { this.children.push(child); return child; },
    setAttribute() {},
    removeAttribute() {},
    addEventListener() {},
    removeEventListener() {},
    getContext() {
      return {
        save() {}, restore() {}, clearRect() {}, fillRect() {}, strokeRect() {},
        beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {}, stroke() {},
        arc() {}, drawImage() {}, fillText() {}, measureText: () => ({ width: 10 }),
      };
    },
  });
  globalThis.document = {
    createElement: makeEl,
    addEventListener() {},
    removeEventListener() {},
  };
  try {
    const session = new MiniGameSession({ id: 4 });
    const handle = mountMiniGame(fakeContainer, {
      session,
      scheduler: { requestFrame: () => 1, cancelFrame() {} },
    });
    assert.equal(handle.firstPaint, undefined, 'non-Pack-1 view exposes no firstPaint barrier');
    assert.equal(handle.controller.ready, true, 'non-Pack-1 controller starts ready synchronously');
    handle.destroy();
  } finally {
    globalThis.document = prevDoc;
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s22-01-minigame-alt-hash-star.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s22-01-minigame-alt-hash-star", async () => {
/** S22-01: Option/AltGr '#' and '*' reach the pack-1 minigame key latch. */

// Native rule: MainActivity.toWipiKey (DEX 0x3d634) maps KEYCODE_POUND -> 35
// and KEYCODE_STAR -> 42; MiniGame_KeyPressed 0x53ff0 latches any delivered
// key code into _iKeyCode when free (0x54010..0x5402c), and MiniGame_KeyProc
// 0x54464 ID3 table routes 35 -> layer 2 (0x54540 -> 0x54c38) and
// 42 -> layer 0 (0x5455c -> 0x54b88). The room path admits the same chord
// via altChordHashStar (src/app.js keyActionFor): altKey set, metaKey clear,
// no composition.

function harness(id, { nativeKeyRender = true, nativeDryerInput = false } = {}) {
  const session = createMiniGame(id);
  let t = 0;
  let nextId = 1;
  const pending = new Map();
  const scheduler = {
    requestFrame(cb) {
      const fid = nextId++;
      pending.set(fid, cb);
      return fid;
    },
    cancelFrame(fid) {
      pending.delete(fid);
    },
  };
  const ctl = createMiniGameController(session, {
    now: () => t,
    scheduler,
    autoStart: true,
    nativeKeyRender,
    nativeDryerInput,
    onPaint: () => {},
    onTimerPause: () => {},
    onEffects: () => {},
    onExit: () => {},
  });
  const frame = (dt = 16) => {
    t += dt;
    const jobs = [...pending.values()];
    pending.clear();
    for (const cb of jobs) cb(t);
  };
  return { session, ctl, frame };
}

function toActive(h) {
  h.ctl.routeKeyEvent({ key: 'Escape', code: 'Escape' });
  h.frame(16);
  h.frame(16);
  assert.equal(h.session.snapshot().popup, -1);
}

describe('S22-01: Option/AltGr hash-star chord reaches the minigame latch', () => {
  it('slate Option # selects layer 2 through the native render path', () => {
    const h = harness(3);
    try {
      toActive(h);
      const r = h.ctl.routeKeyEvent({ key: '#', code: 'Digit3', altKey: true });
      assert.equal(r.handled, true);
      h.frame(16);
      assert.equal(h.session.snapshot().selectedLayer, 2);
    } finally {
      h.ctl.destroy();
    }
  });

  it('slate AltGr * (Ctrl+Alt) selects layer 0 through the native render path', () => {
    const h = harness(3);
    try {
      toActive(h);
      // Move to layer 2 first so layer 0 is observable.
      h.ctl.routeKeyEvent({ key: '#', code: 'Digit3' });
      h.frame(16);
      assert.equal(h.session.snapshot().selectedLayer, 2);
      const r = h.ctl.routeKeyEvent({ key: '*', code: 'Digit8', altKey: true, ctrlKey: true });
      assert.equal(r.handled, true);
      h.frame(16);
      assert.equal(h.session.snapshot().selectedLayer, 0);
    } finally {
      h.ctl.destroy();
    }
  });

  it('key-up carrying altKey releases the latched Option # and the frame still applies layer 2', () => {
    const h = harness(3);
    try {
      toActive(h);
      assert.equal(h.ctl.routeKeyEvent({ key: '#', code: 'Digit3', altKey: true }).handled, true);
      assert.equal(h.ctl.routeKeyUp({ key: '#', code: 'Digit3', altKey: true }), true);
      h.frame(16);
      assert.equal(h.session.snapshot().selectedLayer, 2);
      assert.equal(h.ctl._pendingNativeKey, null);
    } finally {
      h.ctl.destroy();
    }
  });

  it('another minigame (ID0) latches the Option # chord as the native first key', () => {
    const h = harness(0);
    try {
      const r = h.ctl.routeKeyEvent({ key: '#', code: 'Digit3', altKey: true });
      assert.equal(r.handled, true);
      assert.deepEqual(h.ctl._pendingNativeKey, { key: '#', code: 'NumpadSubtract' });
    } finally {
      h.ctl.destroy();
    }
  });

  it('the dryer branch (ID1 nativeDryerInput) latches the Option # chord too', () => {
    const h = harness(1, { nativeKeyRender: false, nativeDryerInput: true });
    try {
      const r = h.ctl.routeKeyEvent({ key: '#', code: 'Digit3', altKey: true });
      assert.equal(r.handled, true);
      assert.deepEqual(h.ctl._pendingNativeKey, { key: '#', code: 'NumpadSubtract' });
    } finally {
      h.ctl.destroy();
    }
  });

  it('slateKeyAction maps the raw AltGr chord to a layer action', () => {
    assert.deepEqual(
      slateKeyAction({ key: '#', code: 'Digit3', altKey: true }),
      { kind: 'layer', layer: 2, allowRepeat: false },
    );
    assert.deepEqual(
      slateKeyAction({ key: '*', code: 'Digit8', altKey: true, ctrlKey: true }),
      { kind: 'layer', layer: 0, allowRepeat: false },
    );
  });

  it('literal # beats a NumpadMultiply alias; literal * beats a NumpadSubtract alias', () => {
    const h = harness(3);
    try {
      toActive(h);
      h.ctl.routeKeyEvent({ key: '0', code: 'Digit0' });
      h.frame(16);
      h.ctl.routeKeyUp({ key: '0', code: 'Digit0' });
      h.frame(16);
      const downHash = h.ctl.routeKeyEvent({ key: '#', code: 'NumpadMultiply', altKey: true, ctrlKey: true });
      assert.equal(downHash.handled, true);
      assert.deepEqual(h.ctl._pendingNativeKey, { key: '#', code: 'NumpadSubtract' });
      assert.equal(h.ctl.routeKeyUp({ key: 'Unidentified', code: 'NumpadMultiply' }), true);
      h.frame(16);
      assert.equal(h.session.snapshot().selectedLayer, 2);
      assert.equal(h.ctl._pendingNativeKey, null);
      const downStar = h.ctl.routeKeyEvent({ key: '*', code: 'NumpadSubtract', altKey: true, ctrlKey: true });
      assert.equal(downStar.handled, true);
      assert.deepEqual(h.ctl._pendingNativeKey, { key: '*', code: 'NumpadMultiply' });
      assert.equal(h.ctl.routeKeyUp({ key: 'Unidentified', code: 'NumpadSubtract' }), true);
      h.frame(16);
      assert.equal(h.session.snapshot().selectedLayer, 0);
      assert.equal(h.ctl._pendingNativeKey, null);
    } finally {
      h.ctl.destroy();
    }
  });

  it('slateKeyAction resolves literals before code aliases and still maps physical-only aliases', () => {
    assert.deepEqual(
      slateKeyAction({ key: '#', code: 'NumpadMultiply', altKey: true, ctrlKey: true }),
      { kind: 'layer', layer: 2, allowRepeat: false },
    );
    assert.deepEqual(
      slateKeyAction({ key: '*', code: 'NumpadSubtract', altKey: true, ctrlKey: true }),
      { kind: 'layer', layer: 0, allowRepeat: false },
    );
    assert.deepEqual(
      slateKeyAction({ key: 'Unidentified', code: 'NumpadMultiply' }),
      { kind: 'layer', layer: 0, allowRepeat: false },
    );
    assert.deepEqual(
      slateKeyAction({ key: 'Unidentified', code: 'NumpadSubtract' }),
      { kind: 'layer', layer: 2, allowRepeat: false },
    );
  });

  it('literal # beats Space and literal * beats Escape through the controller and raw mapper', () => {
    const hashSpace = { key: '#', code: 'Space', altKey: true, ctrlKey: true };
    const starEscape = { key: '*', code: 'Escape', altKey: true, ctrlKey: true };
    assert.deepEqual(slateKeyAction(hashSpace), { kind: 'layer', layer: 2, allowRepeat: false });
    assert.deepEqual(slateKeyAction(starEscape), { kind: 'layer', layer: 0, allowRepeat: false });

    const intro = harness(0);
    try {
      const down = intro.ctl.routeKeyEvent(hashSpace);
      assert.equal(down.handled, true);
      assert.deepEqual(intro.ctl._pendingNativeKey, { key: '#', code: 'NumpadSubtract' });
      intro.frame(16);
      assert.equal(intro.session.snapshot().popup, 0);
      assert.equal(intro.ctl.routeKeyUp({ key: 'Unidentified', code: 'Space' }), true);
      intro.frame(16);
      assert.equal(intro.ctl._pendingNativeKey, null);
      assert.equal(intro.session.snapshot().popup, 0);
    } finally {
      intro.ctl.destroy();
    }

    const slate = harness(3);
    try {
      toActive(slate);
      slate.ctl.routeKeyEvent({ key: '0', code: 'Digit0' });
      slate.frame(16);
      assert.equal(slate.session.snapshot().selectedLayer, 1);
      slate.ctl.routeKeyUp({ key: '0', code: 'Digit0' });
      slate.frame(16);
      const down = slate.ctl.routeKeyEvent(starEscape);
      assert.equal(down.handled, true);
      assert.deepEqual(slate.ctl._pendingNativeKey, { key: '*', code: 'NumpadMultiply' });
      assert.equal(slate.ctl.routeKeyUp({ key: 'Unidentified', code: 'Escape' }), true);
      slate.frame(16);
      assert.equal(slate.session.snapshot().selectedLayer, 0);
      assert.equal(slate.ctl.finished, false);
      assert.equal(slate.ctl._pendingNativeKey, null);
    } finally {
      slate.ctl.destroy();
    }
  });

  it('raw literal # on an arrow code selects layer 2, not movement', () => {
    assert.deepEqual(
      slateKeyAction({ key: '#', code: 'ArrowLeft', altKey: true, ctrlKey: true }),
      { kind: 'layer', layer: 2, allowRepeat: false },
    );
    assert.deepEqual(
      slateKeyAction({ key: '*', code: 'ArrowRight', altKey: true, ctrlKey: true }),
      { kind: 'layer', layer: 0, allowRepeat: false },
    );
    const h = harness(3);
    try {
      toActive(h);
      h.ctl.routeKeyEvent({ key: '0', code: 'Digit0' });
      h.frame(16);
      h.ctl.routeKeyUp({ key: '0', code: 'Digit0' });
      h.frame(16);
      assert.equal(h.session.snapshot().selectedLayer, 1);
      const down = h.ctl.routeKeyEvent({ key: '#', code: 'ArrowLeft', altKey: true, ctrlKey: true });
      assert.equal(down.handled, true);
      h.frame(16);
      assert.equal(h.session.snapshot().selectedLayer, 2);
    } finally {
      h.ctl.destroy();
    }
  });

  it('the shared guard keeps rejecting symbol chords; legacy mappers do not digit-ify them', () => {
    const hash5 = { key: '#', code: 'Digit5', altKey: true, ctrlKey: true };
    const star8 = { key: '*', code: 'Digit8', altKey: true, ctrlKey: true };
    assert.equal(isGuardedKeyEvent(hash5), true);
    assert.equal(isGuardedKeyEvent(star8), true);
    assert.equal(wallKeyAction(hash5), null);
    assert.equal(steamKeyAction(hash5), null);
    assert.equal(puzzleKeyAction(hash5), null);
    assert.equal(lockKeyAction(hash5), null);
    assert.equal(wallKeyAction(star8), null);
    assert.equal(steamKeyAction(star8), null);
    assert.equal(puzzleKeyAction(star8), null);
    assert.equal(lockKeyAction(star8), null);
    assert.equal(minigameKeyAction(0, hash5, { popup: 0 }), null);
    assert.equal(wallKeyAction({ key: '#', code: 'Digit5', altKey: true, target: { tagName: 'INPUT' } }), null);
    assert.equal(slateKeyAction({ key: '#', code: 'Digit3', altKey: true, target: { tagName: 'INPUT' } }), null);
  });

  it('legacy ID0 controller keeps the instructions popup on AltGr # over Digit5', () => {
    const h = harness(0, { nativeKeyRender: false, nativeDryerInput: false });
    try {
      assert.equal(h.session.snapshot().popup, 0);
      const before = h.session.snapshot();
      const r = h.ctl.routeKeyEvent({ key: '#', code: 'Digit5', altKey: true, ctrlKey: true });
      assert.equal(r.handled, false);
      assert.deepEqual(h.session.snapshot(), before);
      assert.equal(h.session.snapshot().popup, 0);
    } finally {
      h.ctl.destroy();
    }
  });

  it('every other Ctrl/Alt/Meta/composing chord stays rejected', () => {
    const h = harness(3);
    try {
      toActive(h);
      const rejected = [
        ['Ctrl+C', { key: 'c', code: 'KeyC', ctrlKey: true }],
        ['Alt+letter', { key: 'a', code: 'KeyA', altKey: true }],
        ['Alt+Tab-like', { key: 'Tab', code: 'Tab', altKey: true }],
        ['Ctrl-only #', { key: '#', code: 'Digit3', ctrlKey: true }],
        ['Meta #', { key: '#', code: 'Digit3', altKey: true, metaKey: true }],
        ['composing #', { key: '#', code: 'Digit3', altKey: true, isComposing: true }],
        ['editable #', { key: '#', code: 'Digit3', altKey: true, target: { tagName: 'INPUT' } }],
      ];
      for (const [name, ev] of rejected) {
        const r = h.ctl.routeKeyEvent(ev);
        assert.equal(r.handled, false, `${name} must stay rejected`);
        assert.equal(h.ctl._pendingNativeKey, null, `${name} must not latch`);
        assert.equal(h.session.snapshot().selectedLayer, 0, `${name} must not change layer`);
      }
    } finally {
      h.ctl.destroy();
    }
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s22-k01-puzzle-numlock-numpad.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s22-k01-puzzle-numlock-numpad", async () => {
/**
 * S22-K01: a numpad key is the phone digit of its physical code whatever
 * NumLock says.
 *
 * Native:
 * - MainActivity.toWipiKey (classes.dex code_off 0x3d634) maps Android
 *   KEYCODE_2/4/6/8 (9/11/13/15) to WIPI 50/52/54/56 ('2'..'8') and the
 *   DPAD keys 19..22 to -1..-4. NumLock is a browser-only concept.
 * - MiniGame_KeyProc 0x542ac dispatches ID2 through the table at 0x5433c to
 *   0x548b0: 0x548bc `sub r2, r2, #0x31`, 0x548c0 `cmp r2, #8`, then
 *   0x548d0 `bl MiniGame_Puz_MovCheck(cell)`. Keys '1'..'9' are cells 0..8;
 *   -1..-4 are below 0x31 and fall to 0x54438 with no tile action.
 * The production controller path (createMiniGameController, nativeKeyRender,
 * routeKeyEvent -> scheduled Render) is exercised, not a mapper copy.
 */

const CENTER = [0, 1, 2, 3, 99, 5, 6, 7, 8];
const SLIDE = { type: 'sound', id: 4, reason: 'slide' };

function clock() {
  let time = 0, next = 0;
  const callbacks = new Map();
  return {
    now: () => time,
    scheduler: {
      requestFrame(callback) { callbacks.set(++next, callback); return next; },
      cancelFrame(id) { callbacks.delete(id); },
    },
    frame(dt = 55) {
      time += dt;
      const due = [...callbacks.values()];
      callbacks.clear();
      for (const callback of due) callback(time);
    },
  };
}

function harness({ id = 2, active = true, board = null } = {}) {
  const time = clock(), session = createMiniGame(id), effects = [];
  if (active) session.dispatch({ type: 'confirm' });
  if (board !== null) session.board = [...board];
  session.drainEffects();
  const controller = createMiniGameController(session, {
    nativeKeyRender: true, now: time.now, scheduler: time.scheduler,
    onEffects(values) { effects.push(...values); },
  });
  return { time, session, controller, effects };
}

const swapped = (board, cell) => {
  const next = [...board];
  const blank = next.indexOf(99);
  next[blank] = next[cell];
  next[cell] = 99;
  return next;
};

describe('S22-K01 ID2 puzzle: physical numpad digits move cells whatever NumLock says', () => {
  // S24-06: PC-numpad positions (2 = bottom-middle, 8 = top-middle).
  const cases = [
    ['Numpad2', 'ArrowDown', '2', 7],
    ['Numpad4', 'ArrowLeft', '4', 3],
    ['Numpad6', 'ArrowRight', '6', 5],
    ['Numpad8', 'ArrowUp', '8', 1],
  ];
  for (const [code, offKey, onKey, cell] of cases) {
    it(`${code}: NumLock-off ${offKey} and NumLock-on ${onKey} both move cell ${cell}`, () => {
      for (const event of [{ key: offKey, code }, { key: onKey, code }]) {
        const h = harness({ board: CENTER });
        try {
          assert.deepEqual(h.controller.routeKeyEvent(event), { handled: true, action: null, pending: true });
          h.time.frame();
          assert.deepEqual(h.session.snapshot().board, swapped(CENTER, cell), `${event.key}/${code}`);
          assert.deepEqual(h.effects, [SLIDE]);
          h.controller.routeKeyUp(event);
        } finally { h.controller.destroy(); }
      }
    });
  }

  it('real arrow keys have no tile action in ID2', () => {
    for (const event of [{ key: 'ArrowDown', code: 'ArrowDown' }, { key: 'ArrowLeft', code: 'ArrowLeft' },
      { key: 'ArrowRight', code: 'ArrowRight' }, { key: 'ArrowUp', code: 'ArrowUp' }]) {
      const h = harness({ board: CENTER });
      try {
        h.controller.routeKeyEvent(event);
        h.time.frame();
        assert.deepEqual(h.session.snapshot().board, CENTER, `${event.code} must not move a tile`);
        assert.deepEqual(h.effects, []);
        h.controller.routeKeyUp(event);
      } finally { h.controller.destroy(); }
    }
  });

  it('the digit row keeps its cell action with Shift reported on the key', () => {
    const h = harness({ board: CENTER });
    try {
      // Shift+2 on a US layout still reports code Digit2; the physical digit
      // wins over the altered .key. (S24-06: digit 2 = bottom-middle, cell 7.)
      h.controller.routeKeyEvent({ key: '@', code: 'Digit2' });
      h.time.frame();
      assert.deepEqual(h.session.snapshot().board, swapped(CENTER, 7));
    } finally { h.controller.destroy(); }
  });
});

describe('S22-K01 other minigames keep their D-pad actions', () => {
  it('ID0 wall: real ArrowDown and NumLock-off Numpad2 both step the selection down', () => {
    for (const event of [{ key: 'ArrowDown', code: 'ArrowDown' }, { key: 'ArrowDown', code: 'Numpad2' }]) {
      const h = harness({ id: 0 });
      try {
        assert.equal(h.session.snapshot().selected, 0);
        h.controller.routeKeyEvent(event);
        h.time.frame();
        assert.equal(h.session.snapshot().selected, 2, `${event.code}/${event.key}`);
        h.controller.routeKeyUp(event);
      } finally { h.controller.destroy(); }
    }
  });

  it('ID3 slate: real arrows still move the selected layer', () => {
    const h = harness({ id: 3 });
    try {
      h.controller.routeKeyEvent({ key: '5', code: 'Digit5' });
      h.time.frame();
      h.controller.routeKeyUp({ key: '5', code: 'Digit5' });
      assert.equal(h.session.snapshot().popup, -1);
      const before = h.session.snapshot().positions;
      h.controller.routeKeyEvent({ key: 'ArrowUp', code: 'ArrowUp' });
      h.time.frame();
      assert.notDeepEqual(h.session.snapshot().positions, before);
    } finally { h.controller.destroy(); }
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s22-r18-01-presenter-pixelated.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s22-r18-01-presenter-pixelated", async () => {
// MIDASKernelManager::createTextures 0x68d28 selects the screen Texture2D
// filter at 0x68d58..0x68d6c: with targetMagFilterType ([kernel+0x640]) zero
// it builds 0x46180000 = 9728.0f = GL_NEAREST; Texture2D::createTexture
// 0x69f64 applies [this+0x74] to both GL_TEXTURE_MIN_FILTER (0x69fd0/0x69fd4
// -> 0x2801) and GL_TEXTURE_MAG_FILTER (0x69ff0 -> 0x2800, argument loaded at
// 0x69fe8). The dex GameSurface.onMeasure 0x3cfec calls setFixedSize(w,h) on
// the first positive measure, so the GL buffer equals the view and the APK
// compositor shows that integer buffer 1:1; nothing filters the finished
// frame again. The port's pack-1 presenter canvas is displayed in a CSS box
// whose device-pixel size is fractional (round(rect*dpr) backing store versus
// rect*dpr CSS device pixels), so the WebGL canvas itself must request
// nearest compositor sampling: image-rendering: pixelated.

const ROOT = resolve(dirname(fileURLToPath(__TESTS_URL)), '..');
const PUB = join(ROOT, 'public');
const MIME = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
};

function fileFor(urlPath) {
  if (urlPath === '/styles.css') return join(PUB, 'styles.css');
  if (urlPath === '/') return join(PUB, 'index.html');
  if (urlPath.startsWith('/src/')) {
    const file = resolve(ROOT, urlPath.slice(1));
    return file.startsWith(join(ROOT, 'src') + sep) ? file : null;
  }
  return null;
}

async function startServer() {
  const server = createServer(async (req, res) => {
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      const file = fileFor(path);
      if (!file) { res.writeHead(404); res.end('not found'); return; }
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end('not found');
    }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return server;
}

function chromePath() {
  return [
    process.env.ROP_CHROME,
    process.env.QA_HEADLESS_CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    resolveChromePath(),
  ].find(path => path && existsSync(path));
}

// CSS viewport x DPR. The first three give a device-pixel box that is a
// fraction (412*2.625 = 1081.5, 775*1.25 = 968.75, 1745*1.1 = 1919.5) while
// the presenter buffer is the rounded integer size; the last two are
// device-aligned and must stay binary either way.
const CASES = [
  { width: 412, height: 915, dpr: 2.625, fractional: true },
  { width: 1536, height: 775, dpr: 1.25, fractional: true },
  { width: 1745, height: 900, dpr: 1.1, fractional: true },
  { width: 360, height: 800, dpr: 3, fractional: false },
  { width: 1280, height: 720, dpr: 1, fractional: false },
];

test('S22-01 pack-1 presenter canvas samples the integer GL backbuffer with nearest', { timeout: 240_000 }, async () => {
  const executablePath = chromePath();
  assert.ok(executablePath, 'real Chromium required (set ROP_CHROME or install Chrome/Edge)');
  const { chromium } = await import('playwright-core');
  const server = await startServer();
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
  try {
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    const cssText = readFileSync(join(PUB, 'styles.css'), 'utf8');
    for (const c of CASES) {
      const label = `${c.width}x${c.height} DPR ${c.dpr}`;
      const page = await browser.newPage({
        viewport: { width: c.width, height: c.height },
        deviceScaleFactor: c.dpr,
      });
      await page.goto(`${baseUrl}/styles.css`, { waitUntil: 'domcontentloaded' });
      await page.setContent('<html lang="ko" data-pack="1"><body><main class="stage"><div class="frame-wrap">'
        + '<canvas id="game" width="240" height="400"></canvas></div></main></body></html>');
      await page.addStyleTag({ content: cssText });
      const before = await page.evaluate(async () => {
        const { attachRop1Display } = await import('/src/platform/classic/rop1-display.js');
        const { rop1NearestPresenterFor } = await import('/src/platform/adapters/nearest-presenter.js');
        const canvas = globalThis.document.getElementById('game');
        const layout = attachRop1Display(canvas);
        if (!layout) throw new Error('pack-1 display layout unavailable');
        const presenter = rop1NearestPresenterFor(layout);
        if (!presenter) throw new Error('pack-1 nearest presenter unavailable');
        // A 1-texel black/white checkerboard: every visible texel after the
        // native GL_NEAREST magnify is exactly black or exactly white.
        const ctx = canvas.getContext('2d');
        const image = ctx.createImageData(240, 400);
        for (let y = 0; y < 400; y += 1) {
          for (let x = 0; x < 240; x += 1) {
            const i = (y * 240 + x) * 4;
            const value = (x + y) & 1 ? 255 : 0;
            image.data[i] = value;
            image.data[i + 1] = value;
            image.data[i + 2] = value;
            image.data[i + 3] = 255;
          }
        }
        ctx.putImageData(image, 0, 0);
        presenter.present(canvas);
        await new Promise(r => globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(r)));
        const visible = globalThis.document.querySelector('[data-rop1-presentation="nearest"]');
        const rect = visible.getBoundingClientRect();
        const dpr = globalThis.devicePixelRatio;
        return {
          imageRendering: globalThis.getComputedStyle(visible).imageRendering,
          buffer: [visible.width, visible.height],
          box: [rect.left, rect.top, rect.width, rect.height],
          deviceBox: [rect.width * dpr, rect.height * dpr],
        };
      });
      const shotB64 = (await page.screenshot()).toString('base64');
      const counted = await page.evaluate(async ({ shot, box, dpr }) => {
        const img = new globalThis.Image();
        img.src = 'data:image/png;base64,' + shot;
        await img.decode();
        const canvas = globalThis.document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        // Interior of the presenter box: skip the fractional element edge
        // halo so the count only measures the composited frame itself.
        const inset = Math.ceil(3 * dpr);
        const x0 = Math.max(0, Math.floor(box[0] * dpr) + inset);
        const y0 = Math.max(0, Math.floor(box[1] * dpr) + inset);
        const x1 = Math.min(canvas.width, Math.ceil((box[0] + box[2]) * dpr) - inset);
        const y1 = Math.min(canvas.height, Math.ceil((box[1] + box[3]) * dpr) - inset);
        const data = ctx.getImageData(x0, y0, x1 - x0, y1 - y0).data;
        let nonBinary = 0, checked = 0;
        for (let i = 0; i < data.length; i += 4) {
          checked += 1;
          const binary = (data[i] === 0 && data[i + 1] === 0 && data[i + 2] === 0)
            || (data[i] === 255 && data[i + 1] === 255 && data[i + 2] === 255);
          if (!binary) nonBinary += 1;
        }
        return { nonBinary, checked, size: [canvas.width, canvas.height] };
      }, { shot: shotB64, box: before.box, dpr: c.dpr });
      assert.ok(counted.checked > 1000, `${label}: measured too few pixels`);
      assert.equal(counted.nonBinary, 0,
        `${label}: presenter frame is filtered by the compositor (${counted.nonBinary}/${counted.checked} non-binary,`
        + ` box ${before.deviceBox[0]}x${before.deviceBox[1]} device px vs buffer ${before.buffer[0]}x${before.buffer[1]})`);
      assert.equal(before.imageRendering, 'pixelated', `${label}: presenter computed image-rendering`);
      await page.close();
    }
  } finally {
    await browser.close();
    await new Promise(r => server.close(r));
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s23-b236-ranking-local-read-frame.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s23-b236-ranking-local-read-frame", async () => {
/** Approved ROP1-B236 (S23-01): the once-per-process local rank read frame.
 *
 * NetMenu_OnMsgOpen 0x586f8/0x5872c..0x58748 selects page 5 while the shipped
 * _isMustRankRead byte (0x77ef0) is 1; the first NetMenu_Render 0x587e8
 * dispatches page 5 to 0x58bb8, calls Network_RankMenuEnter 0x573a8 ->
 * Network_ReadMyRank 0x572c8 (local "rf" file only) which selects page 0,
 * then falls through 0x58bf4..0x58e18 and paints t/_T_N[5] "접속중" at
 * (120,180) plus the eight connection-bar pieces at y=203. The APK never
 * reads t/_T_N[8] (raw VFS bank id 8 is "데이터 읽는 중").
 *
 * Approved correction: that one local-read frame keeps its page-5 timing and
 * draws the shipped t/_T_N[8] label at the same (120,180) with no connection
 * bar. Page 0 (next Render), the second open and the real connecting page 3
 * are unchanged.
 */

const direction = { parts: [{ flags: 0, image: 0, x: 0, y: 0 }] };
const sequence = { frameCount: 1, frames: [{ directions: [direction, direction, direction, direction] }] };
const sprites = { rcno: { name: 's/RCNO', parsed: { sequences: [sequence, sequence, sequence] } } };
const texts = { networkText: getNetworkText, rtcm: getRtcm, gamePackId: 1 };
const assets = { rcnoImages: [{}], rmmt: Array(10).fill({}), rmgm: Array(10).fill({}) };

function plan(controller) {
  return networkMenuPlan(controller.paintState ?? controller.state, sprites, texts);
}

function paint(planToPaint) {
  const draws = [];
  const fills = [];
  const ctx = {
    save() {}, restore() {}, fillStyle: '',
    fillRect(...args) { fills.push([...args, this.fillStyle]); },
  };
  const status = paintNetworkPlan({
    ctx,
    font: {},
    clear: () => assert.fail('NetMenu_Render 0x587e8 keeps the frozen menu frame'),
    drawSpriteParts() { draws.push(['sprite']); },
    drawAnchored() { draws.push(['icon']); },
    drawRunText(text, x, y, color, align) { draws.push(['text', text, x, y, color, align]); },
  }, assets, planToPaint);
  return { status, draws, fills };
}

const singleReadFrameTexts = (planToPaint) => planToPaint.ops
  .filter((op) => op.op === 'text')
  .map(({ textId, text, x, y, width, color }) => ({ textId, text, x, y, width, color }));

// NetMenu_Render 0x58bf4..0x58c58: HF_SetColor(74,76,71), getLinkedText(5,5),
// HF_DrawTextAnchorH2(120,180,124,anchor 1), then eight DM_FillRectRGB pieces.
test('Approved ROP1-B236 (S23-01): the first open paints the local-read label without the connection bar', () => {
  let reads = 0;
  const controller = createNativeNetworkMenu({
    packId: 1,
    deferTouch: true,
    clearTime: null,
    readLocalRank: () => { reads += 1; return null; },
  });
  assert.equal(controller.state.netState, 5, 'NetMenu_OnMsgOpen 0x5872c..0x58748 keeps the page-5 local read');
  assert.deepEqual(describeControls(controller.state), []);

  const first = plan(controller);
  assert.equal(first.netState, 5);
  assert.deepEqual(singleReadFrameTexts(first), [{
    textId: 'net:8',
    text: getNetworkText(8),
    x: 120,
    y: 180,
    width: 124,
    color: '#4a4c47',
  }]);
  assert.equal(getNetworkText(8), '데이터 읽는 중', 'raw shipped t/_T_N id 8');
  assert.deepEqual(first.ops.filter((op) => op.op === 'fill-rect'), [],
    'the local read never paints the connection progress bar');

  const painted = paint(first);
  assert.equal(painted.status, 'painted');
  assert.deepEqual(painted.fills, []);
  const textDraws = painted.draws.filter((draw) => draw[0] === 'text');
  assert.equal(textDraws.length, 1);
  assert.deepEqual(textDraws[0].slice(1), ['데이터 읽는 중', 80, 180, '#4a4c47', 'left']);

  // NetMenu_Render 0x5935c/0x59364: the same Render reads the local rf file,
  // selects page 0 and keeps the loading plan visible until the next paint.
  const after = controller.commitPaint(first);
  assert.equal(after.netState, 0);
  assert.equal(reads, 1, 'the local rank file is read once per process');
});

// NetMenu_Render 0x58860 jump-table index 0 -> 0x58898: page 0 draws the
// eligibility text, the %s:%s best-record line and 확인; no bar.
const PAGE0 = [
  { textId: 'net:best-record', text: '최고기록:NOT CLEAR', x: 120, y: 159, width: 124 },
  { textId: 'net:recent-record', text: '최근기록:NOT CLEAR', x: 120, y: 241, width: 224 },
  // Approved ROP1-B360 (S23-V02): pack-1 page 0 serves spaced '해피 엔딩을' with ';' breaks.
  { textId: 'net:0', text: '해피 엔딩을 달성한;데이터만 랭킹에;등록할 수 있습니다', x: 120, y: 189, width: 124 },
  { textId: 'rtcm:13', text: '확인', x: 120, y: 261, width: 124 },
];

test('Approved ROP1-B236 (S23-01): the following page 0 and the second open are unchanged', () => {
  const first = createNativeNetworkMenu({
    packId: 1, deferTouch: true, readLocalRank: () => null, readRecentClearTime: () => null,
  });
  first.commitPaint(plan(first));
  const page0 = plan(first);
  assert.equal(page0.netState, 0);
  assert.deepEqual(singleReadFrameTexts(page0).map(({ color, ...op }) => op), PAGE0);
  assert.deepEqual(page0.ops.filter((op) => op.op === 'fill-rect'), []);
  assert.ok(page0.ops.some((op) => op.action === 'ok-any-point'));

  // Later opens: NetMenu_OnMsgOpen 0x5872c..0x58748 leaves page 0 because the
  // once-per-process _isMustRankRead byte is cleared.
  const second = createNativeNetworkMenu({
    packId: 1, deferTouch: true, readLocalRank: null, readRecentClearTime: () => null,
  });
  assert.equal(second.state.netState, 0);
  const reopen = plan(second);
  assert.equal(reopen.netState, 0);
  assert.deepEqual(reopen.ops, page0.ops);
});

// NetMenu_Render 0x58860 jump-table index 3 -> 0x58bb8. Real connecting keeps
// t/_T_N[5] at (120,180) and the eight bar pieces at y=203 (red width
// 2 on the first connecting Render, 0x58c18..0x58c38). Approved ROP1-B344
// (S23-V01) serves spaced '접속 중' instead of shipped '접속중'.
test('Approved ROP1-B236 (S23-01): the real connecting page 3 keeps the bar (Approved ROP1-B344 serves 접속 중)', () => {
  const controller = createNativeNetworkMenu({ packId: 1 });
  controller.pressKey('ok');
  const yes = controller.pressKey('ok');
  assert.equal(yes.next.netState, 3);
  const connecting = plan(controller);
  assert.equal(connecting.netState, 3);
  assert.deepEqual(singleReadFrameTexts(connecting).map(({ textId, text, x, y }) => [textId, text, x, y]),
    [['net:5', '접속 중', 120, 180]]);
  assert.deepEqual(connecting.ops.filter((op) => op.op === 'fill-rect').map(({ x, y, w, h, color }) => [x, y, w, h, color]), [
    [64, 203, 1, 3, 'rgb(211,182,72)'], [65, 203, 1, 3, 'rgb(207,105,91)'],
    [66, 203, 1, 3, 'rgb(204,83,68)'], [67, 203, 100, 3, 'rgb(134,134,134)'],
    [67, 203, 2, 3, 'rgb(191,49,36)'], [167, 203, 1, 3, 'rgb(150,148,143)'],
    [168, 203, 1, 3, 'rgb(176,184,186)'], [169, 203, 1, 3, 'rgb(204,204,207)'],
  ]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s23-b343-ranking-consent-spacing.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s23-b343-ranking-consent-spacing", async () => {
/** Approved ROP1-B343 (S23-R30-01): ranking consent prompt spacing.
 *
 * NetMenu_Render 0x587e8 pages 1/2 (0x58a74..0x58aa4 -> getLinkedText(5,1)
 * -> HF_DrawTextAnchorH2 at (120,159) width 124) draws t/_T_N[1] entry 1
 * '네트워크 접속시 통화료가 부과됩니다.;접속하시겠습니까?' with no space
 * before 시 (VFS record 474 payload 3802006 entry offset 89). The same
 * bank spaces entry 8 '데이터 읽는 중'. Approved correction for pack 1:
 * serve '네트워크 접속 시;통화료가 부과됩니다.;접속하시겠습니까?' (';' is
 * the bank's line break) so the H2 wrap draws '네트워크 접속 시' /
 * '통화료가 부과됩니다.' / '접속하시겠습니까?' (three lines, no split of
 * '통화료', no line starts with punctuation). Packs 2-6 keep the shipped
 * joined text.
 */

const direction = { parts: [{ flags: 0, image: 0, x: 0, y: 0 }] };
const sequence = { frameCount: 1, frames: [{ directions: [direction, direction, direction, direction] }] };
const sprites = { rcno: { parsed: { sequences: [sequence, sequence, sequence] } } };
const texts = { networkText: getNetworkText, rtcm: getRtcm, gamePackId: 1 };
const assets = { rcnoImages: [{}], rmmt: Array(10).fill({}), rmgm: Array(10).fill({}) };

function consentPlan(packId = 1) {
  const controller = createNativeNetworkMenu({ packId });
  const next = controller.pressKey('ok').next;
  assert.equal(next.netState, 1);
  return { controller, plan: networkMenuPlan(next, sprites, { ...texts, gamePackId: packId }) };
}

function paintedMessageLines(plan) {
  const draws = [];
  const ctx = { save() {}, restore() {}, fillStyle: '', fillRect() {} };
  const renderer = {
    ctx,
    font: {},
    clear() {},
    drawSpriteParts() {},
    drawAnchored() {},
    drawRunText(text, x, y) { draws.push([text, x, y]); },
  };
  paintNetworkPlan(renderer, assets, plan);
  // First plan op is the consent message; its draws are the first rows until rtcm labels.
  return draws;
}

// Approved ROP1-B343 (S23-R30-01): the consent page draws exactly the three corrected lines.
test('Approved ROP1-B343 (S23-R30-01): pack-1 consent draws the spaced three lines', () => {
  const { plan } = consentPlan(1);
  const message = plan.ops.find((op) => op.textId === 'net:1');
  assert.deepEqual([message.x, message.y, message.width, message.color], [120, 159, 124, '#4a4c47']);
  assert.equal(message.text, '네트워크 접속 시;통화료가 부과됩니다.;접속하시겠습니까?');
  const draws = paintedMessageLines(plan);
  const messageDraws = draws.filter(([, , y]) => y === 159 || y === 174 || y === 189);
  assert.deepEqual(messageDraws, [
    ['네트워크 접속 시', 74, 159],
    ['통화료가 부과됩니다.', 63, 174],
    ['접속하시겠습니까?', 72, 189],
  ]);
  // The raw bank entry is still the shipped joined text (correction is pack-1 render only).
  assert.equal(getNetworkText(1), '네트워크 접속시 통화료가 부과됩니다.;접속하시겠습니까?');
});

// Approved ROP1-B343 (S23-R30-01): packs 2-6 keep the shipped joined text.
test('Approved ROP1-B343 (S23-R30-01): packs 2-6 keep the shipped joined consent text', () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const { plan } = consentPlan(packId);
    const message = plan.ops.find((op) => op.textId === 'net:1');
    assert.equal(message.text, getNetworkText(1), `pack ${packId} keeps shipped text`);
    assert.equal(message.text, '네트워크 접속시 통화료가 부과됩니다.;접속하시겠습니까?');
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s23-b344-ranking-connecting-spacing.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s23-b344-ranking-connecting-spacing", async () => {
/** Approved ROP1-B344 (S23-V01): ranking connecting spacing.
 *
 * NetMenu_Render 0x587e8 page 3 (jump 0x58bb8 -> getLinkedText(5,5) at
 * 0x58c48..0x58c58 -> HF_DrawTextAnchorH2 0x58c98 at y = base+0x1f = 180,
 * width 124) draws t/_T_N[5] entry 5 '접속중' (CP949 c1a2bcd3c1df, no
 * 0x20 before 중, while entry 8 '데이터 읽는 중' is spaced) above the
 * connection bar. Approved correction for pack 1: serve '접속 중' at the
 * same (120,180) width 124. Packs 2-6 keep the shipped text; the page-5
 * path already uses entry 8 per Approved ROP1-B236 and is unchanged.
 */

const direction = { parts: [{ flags: 0, image: 0, x: 0, y: 0 }] };
const sequence = { frameCount: 1, frames: [{ directions: [direction, direction, direction, direction] }] };
const sprites = { rcno: { parsed: { sequences: [sequence, sequence, sequence] } } };
const assets = { rcnoImages: [{}], rmmt: Array(10).fill({}), rmgm: Array(10).fill({}) };

function connectingPlan(packId = 1) {
  const controller = createNativeNetworkMenu({ packId });
  controller.pressKey('ok');
  const yes = controller.pressKey('ok');
  assert.equal(yes.next.netState, 3);
  return { controller, plan: networkMenuPlan(yes.next, sprites, { networkText: getNetworkText, rtcm: getRtcm, gamePackId: packId }) };
}

function paintedTexts(plan) {
  const draws = [];
  const ctx = { save() {}, restore() {}, fillStyle: '', fillRect() {} };
  const renderer = {
    ctx,
    font: {},
    clear() {},
    drawSpriteParts() {},
    drawAnchored() {},
    drawRunText(text, x, y) { draws.push([text, x, y]); },
  };
  paintNetworkPlan(renderer, assets, plan);
  return draws;
}

// Approved ROP1-B344 (S23-V01): the connecting page draws '접속 중'.
test('Approved ROP1-B344 (S23-V01): pack-1 connecting draws spaced 접속 중', () => {
  const { plan } = connectingPlan(1);
  const message = plan.ops.find((op) => op.textId === 'net:5');
  assert.deepEqual([message.x, message.y, message.width, message.color], [120, 180, 124, '#4a4c47']);
  assert.equal(message.text, '접속 중');
  assert.deepEqual(paintedTexts(plan), [['접속 중', 100, 180]]);
  // Raw bank entry is still the shipped joined text (correction is pack-1 render only).
  assert.equal(getNetworkText(5), '접속중');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s23-r16-01-ranking-hit-boxes.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s23-r16-01-ranking-hit-boxes", async () => {
/**
 * S23-01 (round 16) / Approved ROP1-B136 (S08-01): enforce strict upper bounds
 * (x < rx + w, y < ry + h) for Pack-1 ranking-menu Yes/No and cancel hit zones
 * in src/ui/native-network-menu.js and the live Pack-1 browser host (src/app.js ->
 * openRankingOverlay -> mountNativeNetworkMenu -> eventLogicalPoint ->
 * paintRankingOverlay -> returnMainPending / commitPaint / consumePaintIntent).
 *
 * Native ground truth (libroomofprey1.arm32):
 * - MainFrame_isPointInZone 0x4db3c..0x4db68: APK checks zx <= x <= zx + w and
 *   zy <= y <= zy + h (both upper edges inclusive).
 * - MainFrame_checkPointCancel 0x4dc94..0x4dce8: zone (lcdG[0x44] - 0x34,
 *   lcdG[0x48] - 0x20, 0x32, 0x1e) = (188, 368, 50, 30) -> nBASE_KeyPressed(-16).
 * - MainFrame_checkPointSelectTwo 0x4dda0..0x4de20: zone 1 (lcdG[0x4c] - 0x37,
 *   y, 0x37, 0x19) = (65, y, 55, 25) -> 0 (Yes), else zone 2 (lcdG[0x4c], y,
 *   0x37, 0x19) = (120, y, 55, 25) -> 1 (No), else -1.
 * - NetMenu_Render 0x587e8, 0x58808..0x5881c, 0x589d4..0x589dc: sets baseY =
 *   (_bInGame == 0) ? (lcdG[0x50] - 0x33) : (lcdG[0x50] - 0x55) = 149 (title)
 *   or 115 (in-game), and invokes NetMenu_checkTouchPoint(baseY) 0x582a0.
 * - NetMenu_checkTouchPoint 0x582a0..0x583b4:
 *   - mask 0x206 (pages 1, 2, 9): MainFrame_checkPointCancel (0x58320) first,
 *     then MainFrame_checkPointSelectTwo(baseY + 0x4d) (0x58338; y = 226 on
 *     title, 192 in-game); different option updates _iNetworkSel (0x58358),
 *     same option emits nBASE_KeyPressed(-5) (0x58364..0x58370).
 *   - mask 0x1c01 (pages 0, 10, 11, 12): MainFrame_PressAnyPointOK 0x4daf0 ->
 *     nBASE_KeyPressed(-5) across the whole canvas.
 *   - other pages (including connecting page 3): branches to 0x582c4 ->
 *     MainFrame_checkPointCancel (0x582dc).
 *
 * Approved ROP1-B136 (S08-01): Pack-1 menu hit zones use strict upper bounds
 * (x < rx + w, y < ry + h), so Yes is 65..119 x y..y+24, No is 120..174 x y..y+24
 * (shared column x=120 goes to No), and cancel is 188..237 x 368..397. Packs 2-6
 * retain their existing inclusive upper bounds and immediate offline-result flow.
 */

const browserProbe = `
  globalThis.s23R1601 = (() => {
    const transitions = [];
    let lastSig = null;
    const record = () => {
      const open = rankingOverlay !== null;
      const netState = rankingOverlay?.controller?.state?.netState ?? null;
      const sig = JSON.stringify({ open, netState });
      if (sig !== lastSig) {
        lastSig = sig;
        transitions.push({ open, netState });
      }
    };
    const obs = new globalThis.MutationObserver(() => record());
    obs.observe(globalThis.document.documentElement, { childList: true, subtree: true, attributes: true });
    const tick = () => {
      record();
      globalThis.requestAnimationFrame(tick);
    };
    globalThis.requestAnimationFrame(tick);
    return {
      clearTransitions: () => {
        transitions.length = 0;
        lastSig = null;
        record();
      },
      state: () => {
        record();
        const networkReceipts = lastTerminalReceipts.filter(r => r?.family === 'network');
        const lastReceipt = networkReceipts.at(-1) ?? null;
        return {
          screen,
          frame: gameFrame,
          busy: globalThis.s08Menus.state().busy,
          titleView: titleMenu?.state?.view ?? null,
          mainSelected: titleMenu?.state?.mainSelected ?? null,
          playingBgmKey,
          rankingOpen: rankingOverlay !== null,
          painted: rankingOverlay?.painted ?? false,
          netState: rankingOverlay?.controller?.state?.netState ?? null,
          sel: rankingOverlay?.controller?.state?.sel ?? null,
          lastReceiptNetState: lastReceipt?.pending?.netState ?? null,
          networkReceiptPages: networkReceipts.map(r => r.pending?.netState),
          transitions: transitions.slice(),
        };
      },
    };
  })();
`;

async function tapLogical(page, lx, ly, pointerId) {
  const client = await page.evaluate(({ lx, ly }) => {
    const canvas = globalThis.document.querySelector('canvas');
    const rect = canvas.getBoundingClientRect();
    return {
      x: rect.left + ((lx + 0.5) * rect.width) / 240,
      y: rect.top + ((ly + 0.5) * rect.height) / 400,
    };
  }, { lx, ly });
  const pressed = await downWhenIdle(page, client.x, client.y, pointerId);
  assert.deepEqual(pressed.point, { x: lx, y: ly });
  await page.waitForFunction((startFrame) => {
    const st = globalThis.s23R1601.state();
    return st.frame !== startFrame && !st.busy;
  }, pressed.state.frame);
  const releaseFrame = await page.evaluate(({ x, y, id }) => {
    const frame = globalThis.s23R1601.state().frame;
    globalThis.s08Menus.release(x, y, id);
    return frame;
  }, { x: client.x, y: client.y, id: pointerId });
  await page.waitForFunction((startFrame) => {
    const st = globalThis.s23R1601.state();
    return st.frame !== startFrame && !st.busy;
  }, releaseFrame);
  return page.evaluate(() => globalThis.s23R1601.state());
}

async function waitForRankingPage(page, expectedNetState) {
  await page.waitForFunction((target) => {
    const st = globalThis.s23R1601.state();
    return st.rankingOpen && st.netState === target && st.painted
      && st.lastReceiptNetState === target && !st.busy;
  }, expectedNetState);
  return page.evaluate(() => globalThis.s23R1601.state());
}

async function waitForTitleMain(page) {
  await page.waitForFunction(() => {
    const st = globalThis.s23R1601.state();
    return !st.rankingOpen && st.titleView === 'main' && st.mainSelected === 3
      && st.playingBgmKey === 'bgm:8' && !st.busy;
  });
  return page.evaluate(() => globalThis.s23R1601.state());
}

test('S23-01 / Approved ROP1-B136: live Pack-1 ranking host enforces strict upper bounds on Yes/No and cancel while preserving selection, confirm, and offline retry flow', async () => {
  const externalRequests = [];
  await followupBrowser(async (page, errors) => {
    page.on('request', (req) => {
      const url = new URL(req.url());
      if (url.hostname !== 's08.test') externalRequests.push(req.url());
    });

    let pid = 201;

    // 1. Dismiss splash to 5-row MenuFrame main menu.
    await tapLogical(page, 200, 350, pid++);
    await page.waitForFunction(() => {
      const st = globalThis.s23R1601.state();
      return st.titleView === 'main' && !st.busy;
    });

    // 2. Select and open main row 3 (순위보기, [0, 210, 240, 30]): first entry paints page 5 -> summary page 0.
    let st = await tapLogical(page, 120, 225, pid++);
    assert.equal(st.mainSelected, 3);
    assert.equal(st.rankingOpen, false);

    await tapLogical(page, 120, 225, pid++);
    st = await waitForRankingPage(page, 0);
    assert.equal(st.playingBgmKey, 'stop');
    assert.ok(st.networkReceiptPages.includes(5), 'initial ranking open runs local-read page 5 before page 0');

    // 3. Page 0 uses MainFrame_PressAnyPointOK (0x4daf0, mask 0x1c01), not a zone:
    // (238, 398) still advances summary page 0 -> consent page 1 (sel=0).
    await tapLogical(page, 238, 398, pid++);
    st = await waitForRankingPage(page, 1);
    assert.equal(st.sel, 0);

    // 4. Consent page 1 strict upper bounds:
    // Old APK inclusive outer corners (175, 251) and (238, 398) and bottom edge y=251 now miss.
    st = await tapLogical(page, 175, 251, pid++);
    assert.equal(st.rankingOpen, true);
    assert.equal(st.netState, 1);
    assert.equal(st.sel, 0, '(175, 251) must miss No under strict upper bounds');

    st = await tapLogical(page, 238, 398, pid++);
    assert.equal(st.rankingOpen, true, '(238, 398) must miss cancel under strict upper bounds');
    assert.equal(st.netState, 1);
    assert.equal(st.sel, 0);
    assert.equal(st.playingBgmKey, 'stop');

    st = await tapLogical(page, 90, 251, pid++);
    assert.equal(st.netState, 1, '(90, 251) must miss Yes bottom edge');
    assert.equal(st.sel, 0);

    // Shared x=120 edge belongs to option 1 (No), selecting No without confirming Yes.
    st = await tapLogical(page, 120, 226, pid++);
    assert.equal(st.rankingOpen, true);
    assert.equal(st.netState, 1, 'shared x=120 must not confirm Yes into connecting page 3');
    assert.equal(st.sel, 1, 'shared x=120 selects option 1 (No)');

    // Last interior corner (119, 250) of Yes ([65, 226, 55, 25]) selects Yes (sel=0).
    st = await tapLogical(page, 119, 250, pid++);
    assert.equal(st.netState, 1);
    assert.equal(st.sel, 0, '(119, 250) selects option 0 (Yes)');

    // Last interior corner (174, 250) of No ([120, 226, 55, 25]) selects No, then second tap confirms No -> main.
    st = await tapLogical(page, 174, 250, pid++);
    assert.equal(st.netState, 1);
    assert.equal(st.sel, 1, '(174, 250) still hits option 1 (No)');

    await tapLogical(page, 174, 250, pid++);
    st = await waitForTitleMain(page);
    assert.equal(st.mainSelected, 3);
    assert.equal(st.playingBgmKey, 'bgm:8');

    // 5. Re-open ranking from focused main row 3 -> summary page 0 -> consent page 1 ->
    // last interior cancel pixel (237, 397) returns to main row 3 with BGM 8.
    await tapLogical(page, 120, 225, pid++);
    await waitForRankingPage(page, 0);
    await tapLogical(page, 120, 200, pid++);
    await waitForRankingPage(page, 1);

    await tapLogical(page, 237, 397, pid++);
    st = await waitForTitleMain(page);
    assert.equal(st.mainSelected, 3);
    assert.equal(st.playingBgmKey, 'bgm:8');

    // 6. Offline ranking flow unchanged: confirm Yes at (119, 250) -> connecting page 3 ->
    // 100 ms offline failure reaches retry page 2, where strict bounds also govern Yes/No/cancel.
    await tapLogical(page, 120, 225, pid++);
    await waitForRankingPage(page, 0);
    await tapLogical(page, 120, 200, pid++);
    await waitForRankingPage(page, 1);

    await page.evaluate(() => globalThis.s23R1601.clearTransitions());
    await tapLogical(page, 119, 250, pid++);
    st = await waitForRankingPage(page, 2);
    assert.equal(st.sel, 0);
    assert.deepEqual(
      st.transitions.map(entry => entry.netState),
      [1, 3, 2],
      'Yes confirm still transitions 1 -> connecting 3 -> offline retry 2',
    );

    st = await tapLogical(page, 175, 251, pid++);
    assert.equal(st.netState, 2);
    assert.equal(st.sel, 0, 'retry page 2 also rejects (175, 251)');

    st = await tapLogical(page, 238, 398, pid++);
    assert.equal(st.rankingOpen, true, 'retry page 2 also rejects (238, 398)');
    assert.equal(st.netState, 2);

    st = await tapLogical(page, 120, 250, pid++);
    assert.equal(st.netState, 2);
    assert.equal(st.sel, 1, 'retry page 2 shared x=120 / y=250 selects No');

    await tapLogical(page, 237, 397, pid++);
    await waitForTitleMain(page);

    assert.deepEqual(externalRequests, []);
    assert.deepEqual(errors, []);
  }, { width: 360, height: 600, dpr: 1, extraProbe: browserProbe });
});

test('S23-01 / Approved ROP1-B136: ranking hit-box helpers, deferred preview/return inspection, in-game row, and Packs 2-6 isolation', () => {
  // Pack-1 strict upper bounds on NETWORK_OPTION_RECTS and NETWORK_CANCEL_RECT.
  assert.equal(pointInRect(119, 250, NETWORK_OPTION_RECTS[0]), true);
  assert.equal(pointInRect(120, 226, NETWORK_OPTION_RECTS[0]), false);
  assert.equal(pointInRect(90, 251, NETWORK_OPTION_RECTS[0]), false);
  assert.equal(pointInRect(120, 226, NETWORK_OPTION_RECTS[1]), true);
  assert.equal(pointInRect(174, 250, NETWORK_OPTION_RECTS[1]), true);
  assert.equal(pointInRect(175, 251, NETWORK_OPTION_RECTS[1]), false);
  assert.equal(pointInRect(237, 397, NETWORK_CANCEL_RECT), true);
  assert.equal(pointInRect(238, 368, NETWORK_CANCEL_RECT), false);
  assert.equal(pointInRect(188, 398, NETWORK_CANCEL_RECT), false);
  assert.equal(pointInRect(238, 398, NETWORK_CANCEL_RECT), false);

  assert.equal(optionIdAtPoint(119, 226), 0);
  assert.equal(optionIdAtPoint(120, 226), 1);
  assert.equal(optionIdAtPoint(174, 250), 1);
  assert.equal(optionIdAtPoint(175, 250), null);
  assert.equal(optionIdAtPoint(174, 251), null);
  assert.equal(optionIdAtPoint(175, 251), null);

  // Deferred Pack-1 controller: paintState and returnMainPending honor strict upper bounds
  // on pages 1, 2, and connecting page 3.
  const deferred = createNativeNetworkMenu({ packId: 1, deferTouch: true, now: () => 1000 });
  deferred.pressKey('ok'); // page 1, sel 0
  deferred.touch(238, 398);
  assert.equal(deferred.returnMainPending, false);
  assert.equal(deferred.paintState.netState, 1);
  deferred.commitPaint(deferred.paintIdentity());
  assert.equal(deferred.consumePaintIntent(), null);
  assert.equal(deferred.state.netState, 1);

  deferred.touch(120, 226);
  assert.equal(deferred.paintState.netState, 1);
  assert.equal(deferred.paintState.sel, 1);
  assert.equal(deferred.returnMainPending, false);
  deferred.commitPaint(deferred.paintIdentity());
  assert.equal(deferred.state.sel, 1);

  deferred.touch(175, 251);
  assert.equal(deferred.returnMainPending, false);
  deferred.commitPaint(deferred.paintIdentity());
  assert.equal(deferred.consumePaintIntent(), null);

  deferred.touch(174, 250);
  assert.equal(deferred.returnMainPending, true);
  deferred.commitPaint(deferred.paintIdentity());
  assert.equal(deferred.consumePaintIntent()?.type, 'return-main');

  // Connecting page 3 cancel check (NetMenu_checkTouchPoint 0x582c4..0x582dc):
  // (238, 398) misses while (237, 397) sets returnMainPending and emits return-main.
  const connecting = createNativeNetworkMenu({ packId: 1, deferTouch: true, now: () => 2000 });
  connecting.pressKey('ok');
  connecting.pressKey('ok');
  assert.equal(connecting.state.netState, 3);
  connecting.touch(238, 398);
  assert.equal(connecting.returnMainPending, false);
  connecting.commitPaint(connecting.paintIdentity());
  assert.equal(connecting.consumePaintIntent(), null);
  assert.equal(connecting.state.netState, 3);

  connecting.touch(237, 397);
  assert.equal(connecting.returnMainPending, true);
  connecting.commitPaint(connecting.paintIdentity());
  assert.equal(connecting.consumePaintIntent()?.type, 'return-main');

  // In-game Pack-1 row ([65|120, 192, 55, 25] from baseY=115 + 0x4d): y=216 hits, y=217 misses.
  const inGameRects = networkOptionRectsForPack(1, 1, true);
  assert.equal(optionIdAtPoint(119, 216, inGameRects, 1), 0);
  assert.equal(optionIdAtPoint(120, 216, inGameRects, 1), 1);
  assert.equal(optionIdAtPoint(174, 216, inGameRects, 1), 1);
  assert.equal(optionIdAtPoint(174, 217, inGameRects, 1), null);
  assert.equal(optionIdAtPoint(175, 216, inGameRects, 1), null);

  const inGameCtrl = createNativeNetworkMenu({ packId: 1, inGame: true });
  inGameCtrl.pressKey('ok');
  assert.equal(inGameCtrl.touch(175, 217).changed, false);
  assert.equal(inGameCtrl.touch(120, 216).changed, true);
  assert.equal(inGameCtrl.state.sel, 1);

  // Packs 2-6 remain completely identical: inclusive upper bounds and immediate offline-result.
  for (const packId of [2, 3, 4, 5, 6]) {
    const rects = networkOptionRectsForPack(1, packId, false);
    assert.equal(optionIdAtPoint(120, 226, rects, packId), 0);
    assert.equal(optionIdAtPoint(175, 251, rects, packId), 1);
    assert.equal(pointInRect(238, 398, NETWORK_CANCEL_RECT, packId), true);

    const other = createNativeNetworkMenu({ packId });
    assert.equal(other.touch(238, 398).intent?.type, 'return-main');
    other.pressKey('ok');
    assert.equal(other.touch(175, 251).changed, true);
    assert.equal(other.state.sel, 1);
    const yesConfirm = other.touch(120, 226);
    assert.equal(yesConfirm.changed, true);
    assert.equal(other.state.sel, 0);
    const retry = other.touch(120, 251);
    assert.equal(retry.next.netState, 2);
    assert.equal(retry.intent?.type, 'offline-result');
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s23-rank-cache.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s23-rank-cache", async () => {
const pack1 = { nativeRankSlots: true, maxRankSeconds: PACK1_NATIVE_MAX_RANK_SECONDS };
const retained = { retainNativeRank: true };
function storage() {
  const data = new Map();
  return { data, reads: 0, writes: 0, denyRead: false, denyWrite: false,
    getItem(key) { this.reads++; if (this.denyRead) throw Error('read denied'); return data.get(key) ?? null; },
    setItem(key, value) { this.writes++; if (this.denyWrite) throw Error('quota exhausted'); data.set(key, value); },
    removeItem: key => data.delete(key),
  };
}
const rankingSprites = loadSprites(JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8')));
const rankingFont = createBitmapFont(JSON.parse(fs.readFileSync(new URL('../public/assets/font.json', __TESTS_URL), 'utf8')));
const rankingManifest = loadManifest(JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8')));
function rankingHost(localStorage, packId = 1) {
  const { doc, layer } = menuDocument();
  doc.getElementById = id => (id === 'native-ranking-layer' ? layer : null);
  // The ranking reader resolves the free `localStorage` global and the
  // shared native rank owner is the realm globalThis (choice-terminal).
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, enumerable: true, writable: true, value: localStorage,
  });
  // The reader keys pack behavior off the process-global active pack;
  // publish this host's pack and reset the shared RAM rank cache from
  // this storage (the fresh per-context globalThis owner of the legacy
  // hostContext fixture never leaked RAM between hosts).
  try { registry.setActiveGamePack(registry.getGamePack(packId) ?? registry.ROP1_PACK); } catch { /* registry seam */ }
  loadRank(localStorage, { retainNativeRank: true, reload: true, persistRepair: false, nativeRankOwner: globalThis });
  const rankingRenderer = makeStubRenderer({ font: rankingFont });
  rankingRenderer.drawSpriteParts = () => {};
  rankingRenderer.drawAnchored = () => {};
  rankingRenderer.drawRunText = () => {};
  rankingRenderer.clear = () => {};
  const host = createRop1HostContext( {
    GAME_PACK: { id: packId }, screen: 'title', titleMenu: {}, rankingOverlay: null, request: 7,
    gate: { issue: () => 7, current: () => 7, isCurrent: token => token === 7 },
    nativeRankReadPending: true, localStorage, loadRank, createNativeNetworkMenu, sprites: rankingSprites,
    manifest: rankingManifest, renderer: rankingRenderer,
    doc, dom: { frameWrap: { append() {} } },
    closeExitOverlay() {}, ensureRankingLayer: () => layer, mountNativeNetworkMenu: () => ({ refresh() {} }), document: doc,
    audioOwner: { stopBgm() {} }, playingBgmKey: null, bgmPlayOk: false,
    lastPanelSig: null, syncChrome() {}, paintRankingOverlay() {}, notify: assert.fail,
  });
  host.rankOwner = globalThis;
  return host;
}
const retainedFor = host => ({ ...retained, nativeRankOwner: host.rankOwner });
const record = (host, storage, ms) => recordHappyEndClear(storage, ms, { ...pack1, nativeRankOwner: host.rankOwner });
function open(host) {
  host.rankingOverlay = null;
  assert.equal(host.openRankingOverlay(), true);
  const c = host.rankingOverlay.controller;
  if (c.state.netState === 5) c.commitPaint(c.paintIdentity());
  return c.state.clearTime;
}

// Network_AfterHappyEnd 0x573dc rereads rf, 0x57414 writes latest in RAM,
// then Network_WriteMyRank 0x57294..0x572b0 keeps RAM and the old existence
// flag on write=-1. NetMenu_OnMsgOpen 0x5872c..0x58748 rereads only once;
// NetMenu_Render 0x59360 clears that latch, and 0x59328 displays RAM latest.
test('S23-05: reopening after failed persistence keeps the clear in RAM and performs no read', () => {
  const s = storage(); storeRank(s, createRankData([100, 100, -1, -1], true));
  const host = rankingHost(s);
  assert.equal(open(host), 100);
  s.denyWrite = true;
  assert.throws(() => record(host, s, 200000), /quota/);
  assert.deepEqual(loadRank(s, retainedFor(host)).records, [200, 100, 200, -1]);
  assert.equal(loadRank(s).records[0], 100, 'persistence still has the earlier clear');
  const reads = s.reads;
  assert.equal(open(host), 100);
  s.denyRead = true;
  assert.equal(open(host), 100);
  assert.equal(s.reads, reads, 'later ranking opens never touch storage');
});

test('ROP1-B57: a failed first rank write never marks the rf file present', () => {
  // Network_WriteMyRank 0x57298..0x572ac keeps the existence byte only for
  // exactly -1; the failed-open MX_sdSaveData arm 0x2c37c..0x2c398 reports
  // -1106 and the APK still sets existence. The approved correction treats
  // every failed write as a failure.
  const s = storage(), host = rankingHost(s);
  assert.equal(open(host), null);
  s.denyWrite = true;
  assert.throws(() => record(host, s, 200000), /quota/);
  const ram = loadRank(s, retainedFor(host));
  assert.equal(ram.records[0], 200, 'Network_AfterHappyEnd 0x57414 still publishes RAM latest');
  assert.equal(ram.isRankFileExist, false, 'a failed write cannot create rf');
  const reads = s.reads;
  assert.equal(open(host), null, 'the native header cannot display an unsaved RAM record');
  assert.equal(s.reads, reads, 'the first-visit read latch stays cleared');
  assert.equal(s.data.size, 0, 'the failed write created no persistent record');
  s.denyWrite = false;
  record(host, s, 300000);
  assert.equal(loadRank(s).isRankFileExist, true, 'a successful write sets existence');
  assert.equal(open(host), 300);
});

test('ROP1-B57: a failed write keeps an existing rf flag and its saved best', () => {
  const s = storage(); storeRank(s, createRankData([100, 100, -1, -1], true));
  const host = rankingHost(s);
  assert.equal(open(host), 100);
  s.denyWrite = true;
  assert.throws(() => record(host, s, 200000), /quota/);
  const ram = loadRank(s, retainedFor(host));
  assert.deepEqual(ram.records, [200, 100, 200, -1], 'the RAM clear is still published');
  assert.equal(ram.isRankFileExist, true, 'an existing saved file stays present');
  assert.equal(open(host), 100, 'the durable best record remains the header value');
  assert.deepEqual(loadRank(s).records, [100, 100, -1, -1], 'persistence keeps the earlier clear');
});

test('S23-05: the first ranking read still reloads disk after an earlier failed happy clear', () => {
  const s = storage(); storeRank(s, createRankData([100, 100, -1, -1], true));
  s.denyWrite = true;
  assert.throws(() => recordHappyEndClear(s, 200000, pack1), /quota/);
  assert.equal(loadRank(s, retained).records[0], 200);
  assert.equal(open(rankingHost(s)), 100, '_isMustRankRead is still set until its first Render');
});

test('ROP1-B57: an unvisited ranking still performs its first read and has no unsaved existence', () => {
  // NetMenu_OnMsgOpen 0x5872c..0x58748 selects page5 until the first
  // NetMenu_Render 0x5935c calls Network_RankMenuEnter/ReadMyRank.
  const s = storage(), host = rankingHost(s);
  s.denyWrite = true;
  assert.throws(() => record(host, s, 100000), /quota/);
  assert.equal(loadRank(s, retainedFor(host)).isRankFileExist, false);
  assert.equal(open(host), null, 'the first ranking Render rereads the missing rf');
  assert.deepEqual(loadRank(s, retainedFor(host)).records, [-1, -1, -1, -1]);
  assert.equal(loadRank(s, retainedFor(host)).isRankFileExist, false);
  assert.equal(s.data.size, 0);
});

test('S23-05: happy clears reread rf even after a ranking read and publish RAM before persistence', () => {
  const s = storage(), host = rankingHost(s);
  storeRank(s, createRankData([100, 100, -1, -1], true)); assert.equal(open(host), 100);
  storeRank(s, createRankData([50, 50, -1, -1], true));
  const write = s.setItem.bind(s), observed = [];
  s.setItem = (key, value) => { observed.push([...loadRank(s, retainedFor(host)).records]); write(key, value); };
  record(host, s, 200000);
  assert.deepEqual(observed, [[200, 50, 200, -1]]);
  assert.equal(open(host), 50);
});

test('S23-05: other packs and default storage reads retain their existing uncached behavior', () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const s = storage(), host = rankingHost(s, packId);
    storeRank(s, createRankData([100, 100, -1, -1], true)); assert.equal(open(host), 100);
    recordHappyEndClear(s, 200000);
    assert.deepEqual(loadRank(s).records, [200, 100, 200, -1]);
    s.denyRead = true;
    assert.equal(open(host), null);
  }
  try { registry.setActiveGamePack(registry.ROP1_PACK); } catch { /* registry seam */ }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s23-v01-ranking-a11y.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s23-v01-ranking-a11y", async () => {
/** S23-V01: ranking overlay accessible names equal the drawn bank text (pack 1).
 *
 * NetMenu_Render 0x587e8 fetches only bank strings on the reachable pages:
 * page 0 t/_T_N[9]/[10]/[0] + t/RTCM[13] '확인' (getLinkedText calls
 * 0x588bc/0x588cc/0x58954/0x58994), pages 1/2 t/_T_N[1]/[2] + t/RTCM[11]
 * '예'/[12] '아니오' (0x58aa4/0x58af4/0x58b44). No drawn string on these
 * pages says the server is unsupported or that no request was sent. The
 * port's accessible names must therefore be the drawn text only: the stage
 * is '순위 메뉴', controls are '확인'/'예'/'아니오'/'취소'. Rects, roles
 * and focus handling are unchanged; packs 2-6 keep the longer descriptions.
 */

function stubDoc() {
  const makeEl = (tag) => {
    const listeners = {};
    return {
      tag,
      children: [],
      attrs: {},
      textContent: '',
      style: {},
      append(child) { this.children.push(child); child.parentNode = this; return child; },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k] ?? null; },
      addEventListener(type, fn) {
        listeners[type] = type === 'click'
          ? (ev) => fn({ preventDefault() {}, stopPropagation() {}, ...(ev ?? {}) })
          : fn;
      },
      removeEventListener(type) { delete listeners[type]; },
      click() { listeners.click?.(); },
      replaceChildren() { this.children.length = 0; },
      get firstChild() { return this.children[0] ?? null; },
      removeChild(child) {
        const i = this.children.indexOf(child);
        if (i < 0) throw new Error('no child');
        this.children.splice(i, 1);
      },
    };
  };
  const root = makeEl('div');
  return {
    doc: { createElement: makeEl, activeElement: null },
    root,
    buttons() {
      const out = [];
      const walk = (el) => {
        if (el && el.tag === 'button') out.push(el);
        for (const c of el.children ?? []) walk(c);
      };
      walk(root);
      return out;
    },
  };
}

function stateAt(netState, packId = 1) {
  const controller = createNativeNetworkMenu({ packId });
  if (netState === 1) controller.pressKey('ok');
  if (netState === 2) {
    controller.pressKey('ok'); // 0 -> 1
    controller.pressKey('ok'); // 1 -> 3 (connecting) for pack 1
    controller.hideNotify(); // -> 2 (retry)
  }
  assert.equal(controller.state.netState, netState);
  return controller;
}

// S23-V01: pack-1 control descriptors name the drawn texts on pages 0, 1, 2.
test('S23-V01: pack-1 ranking controls are named with the drawn text only', () => {
  assert.deepEqual(describeControls(stateAt(0).state).map((c) => [c.id, c.label, c.role]), [
    ['network-ok', '확인', 'button'],
  ]);
  assert.deepEqual(describeControls(stateAt(1).state).map((c) => [c.id, c.label, c.role]), [
    ['network-opt-0', '예', 'button'],
    ['network-opt-1', '아니오', 'button'],
    ['cancel', '취소', 'button'],
  ]);
  assert.deepEqual(describeControls(stateAt(2).state).map((c) => [c.id, c.label, c.role]), [
    ['network-opt-0', '예', 'button'],
    ['network-opt-1', '아니오', 'button'],
    ['cancel', '취소', 'button'],
  ]);
});

// S23-V01: rects, roles and the return selection are unchanged.
test('S23-V01: pack-1 ranking geometry and return selection are unchanged', () => {
  assert.deepEqual(describeControls(stateAt(0).state)[0].rect, [0, 0, 240, 400]);
  const controls = describeControls(stateAt(1).state);
  assert.deepEqual(controls[0].rect, [...NETWORK_OPTION_RECTS[0]]);
  assert.deepEqual(controls[1].rect, [...NETWORK_OPTION_RECTS[1]]);
  assert.deepEqual(controls[2].rect, [...NETWORK_CANCEL_RECT]);
  assert.equal(NETWORK_RETURN_SELECTION, 3);
});

// S23-V01: the mounted pack-1 stage is '순위 메뉴' and buttons carry the drawn
// text; the port-only adapter sentence never appears. Driving the real mount
// path (mountNativeNetworkMenu + refresh) is the production path here.
test('S23-V01: pack-1 mounted stage and buttons expose drawn-text names only', () => {
  const { doc, root, buttons } = stubDoc();
  const controller = stateAt(0);
  const mounted = mountNativeNetworkMenu(doc, root, controller, {});
  assert.equal(mounted.element.attrs['aria-label'], '순위 메뉴');
  assert.equal(String(mounted.element.attrs['aria-label']).includes('지원하지'), false);
  let els = buttons();
  assert.deepEqual(els.map((b) => b.attrs['aria-label']), ['확인']);
  assert.ok(els.every((b) => String(b.textContent) === b.attrs['aria-label']));
  controller.pressKey('ok');
  mounted.refresh();
  assert.equal(mounted.element.attrs['aria-label'], '순위 메뉴');
  els = buttons();
  assert.deepEqual(els.map((b) => b.attrs['aria-label']), ['예', '아니오', '취소']);
  assert.ok(!els.some((b) => String(b.attrs['aria-label']).includes('순위 접속')));
  assert.ok(!els.some((b) => String(b.attrs['aria-label']).includes('메인 선택')));
  mounted.unmount();
});

// S23-V01: packs 2-6 keep the longer adapter descriptions (out of scope).
test('S23-V01: packs 2-6 keep their longer ranking descriptions', () => {
  const controls = describeControls(stateAt(1, 2).state);
  assert.equal(controls[0].id, 'network-opt-0');
  assert.notEqual(controls[0].label, '예');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s23-v02-happy-ending-spacing.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s23-v02-happy-ending-spacing", async () => {
/** Approved ROP1-B360 (S23-V02): ranking page-0 '해피 엔딩' spacing.
 *
 * NetMenu_Render 0x587e8 page 0 draws getLinkedText(5, 0) at 0x58944..0x58954
 * centred at (120, r5+0x28 = 189) with width 0x7c. The shipped t/_T_N[0]
 * (VFS record 474 entry offset 36) is '해피엔딩을 달성한 데이터만 랭킹에 등록할
 * 수 있습니다' with 해피엔딩 joined, while the game's own dialogue (map 50
 * second cycle) writes '해피 엔딩은'. Approved correction for pack 1: serve
 * '해피 엔딩을 달성한;데이터만 랭킹에;등록할 수 있습니다' (';' is the bank's
 * line break) so the page still draws three whole-word lines and no line
 * starts with punctuation. The bank snapshot stays as shipped; packs 2-6
 * keep the shipped joined text.
 */

const direction = { parts: [{ flags: 0, image: 0, x: 0, y: 0 }] };
const sequence = { frameCount: 1, frames: [{ directions: [direction, direction, direction, direction] }] };
const sprites = { rcno: { parsed: { sequences: [sequence, sequence, sequence] } } };
const assets = { rcnoImages: [{}], rmmt: Array(10).fill({}), rmgm: Array(10).fill({}) };

function page0Plan(packId = 1) {
  const controller = createNativeNetworkMenu({ packId });
  assert.equal(controller.state.netState, 0);
  return networkMenuPlan(controller.state, sprites, { networkText: getNetworkText, rtcm: getRtcm, gamePackId: packId });
}

function paintedLines(plan) {
  const draws = [];
  const renderer = {
    ctx: { save() {}, restore() {}, fillStyle: '', fillRect() {} },
    font: {},
    clear() {},
    drawSpriteParts() {},
    drawAnchored() {},
    drawRunText(text, x, y) { draws.push([text, x, y]); },
  };
  paintNetworkPlan(renderer, assets, plan);
  return draws;
}

// Approved ROP1-B360 (S23-V02): pack-1 page 0 serves '해피 엔딩' and still
// draws three lines, none starting with punctuation.
test('Approved ROP1-B360 (S23-V02): pack-1 page 0 draws the spaced three lines', () => {
  const plan = page0Plan(1);
  const message = plan.ops.find((op) => op.textId === 'net:0');
  assert.deepEqual([message.x, message.y, message.width, message.color], [120, 189, 124, '#4a4c47']);
  assert.equal(message.text, '해피 엔딩을 달성한;데이터만 랭킹에;등록할 수 있습니다');
  const draws = paintedLines(plan);
  const eligibility = draws.filter(([, , y]) => y >= 189 && y <= 219);
  assert.deepEqual(eligibility, [
    ['해피 엔딩을 달성한', 69, 189],
    ['데이터만 랭킹에', 78, 204],
    ['등록할 수 있습니다', 69, 219],
  ]);
  assert.equal(eligibility.length, 3, 'drawn line count unchanged');
  assert.ok(eligibility.every(([text]) => !'.;,:!?%)'.includes(text[0])), 'no line starts with punctuation');
  // The raw bank snapshot stays as shipped (correction is pack-1 render only).
  assert.equal(getNetworkText(0), '해피엔딩을 달성한 데이터만 랭킹에 등록할 수 있습니다');
});

// Approved ROP1-B360 (S23-V02): packs 2-6 keep the shipped joined text.
test('Approved ROP1-B360 (S23-V02): packs 2-6 keep the shipped joined text', () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const plan = page0Plan(packId);
    const message = plan.ops.find((op) => op.textId === 'net:0');
    assert.equal(message.text, getNetworkText(0), `pack ${packId} keeps shipped text`);
    assert.equal(message.text, '해피엔딩을 달성한 데이터만 랭킹에 등록할 수 있습니다');
  }
});

// Approved ROP1-B360 (S23-V02): pack-1 page 0 reads texts.networkText(0) and
// passes a non-shipped value through verbatim. The approved spaced text is a
// correction of the shipped joined string only, not a silent bypass of the
// texts.networkText(0) callback (which is also read, as [9,10,0], for packs
// 2-6).
test('Approved ROP1-B360 (S23-V02): pack-1 page 0 passes a custom networkText(0) through', () => {
  const calls = [];
  const custom = (id) => {
    calls.push(id);
    return id === 0 ? '별도 문구' : getNetworkText(id);
  };
  const controller = createNativeNetworkMenu({ packId: 1 });
  const plan = networkMenuPlan(controller.state, sprites, { networkText: custom, rtcm: getRtcm, gamePackId: 1 });
  const message = plan.ops.find((op) => op.textId === 'net:0');
  assert.equal(message.text, '별도 문구');
  assert.deepEqual(calls, [9, 10, 0]);
});

// Approved ROP1-B360 (S23-V02): the shipped value on pack 1 still serves the
// approved spaced text, with networkText(0) read as part of [9,10,0].
test('Approved ROP1-B360 (S23-V02): pack-1 page 0 with the shipped text serves the approved text', () => {
  const calls = [];
  const shipped = (id) => {
    calls.push(id);
    return getNetworkText(id);
  };
  const controller = createNativeNetworkMenu({ packId: 1 });
  const plan = networkMenuPlan(controller.state, sprites, { networkText: shipped, rtcm: getRtcm, gamePackId: 1 });
  const message = plan.ops.find((op) => op.textId === 'net:0');
  assert.equal(message.text, '해피 엔딩을 달성한;데이터만 랭킹에;등록할 수 있습니다');
  assert.deepEqual(calls, [9, 10, 0]);
});

// Approved ROP1-B360 (S23-V02): an empty pack-1 networkText(0) must fail the
// textOp non-empty validation instead of silently succeeding with the
// correction.
test('Approved ROP1-B360 (S23-V02): pack-1 page 0 empty networkText(0) raises TypeError', () => {
  const controller = createNativeNetworkMenu({ packId: 1 });
  assert.throws(
    () => networkMenuPlan(controller.state, sprites, {
      networkText: (id) => (id === 0 ? '' : getNetworkText(id)),
      rtcm: getRtcm,
      gamePackId: 1,
    }),
    TypeError,
  );
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s24-01-multi-touch-hold.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s24-01-multi-touch-hold", async () => {
      const MiniGameSession = __imp_1_MiniGameSession;
/** S24-01 (Approved ROP1-B326): steam/lock holds end only on the lifting
 * finger. APK: MainFrame_setTouchReleaseTime 0x4e0c8 carries no pointer
 * (onHandleEvent 0x569a0 forwards (x,y) only), so any UP sent
 * MiniGame_KeyReleased(-5) / _tPointReleaseTime and ended the hold.
 * Approved correction: a hold ends only when the pointer that started it
 * lifts; another pointer's lift leaves it alone. While a hold is owned by
 * a pointer still down, another pointer's press acts on the repeat as in
 * the APK (IDs 4/5: fresh 1000 ms delay + lock[6] switch/stop); only B's
 * lift is ignored. The owner is decided at press admission (queueNativeLockPoint)
 * and the owner's UP always closes the gate even before its point is
 * consumed; a keyboard-started hold has no pointer and ignores finger
 * lifts. Whole-gesture cancel/flush still ends it. Only an actual arrow
 * hold (direction installed) or an unconsumed point owns the repeat gate;
 * a resting non-arrow finger (popup ACK / bezel / digit select) owns
 * nothing. One pointer-id normalisation: missing/nullish is 1 across
 * press, lift and the gesture gate, so an event without pointerId still
 * ends its own hold.
 *
 * Native: onHandleEvent 0x56964 (0x569a0..0x569a8) forwards only (x,y) to
 * MainFrame_PointRelease 0x4d9a8 -> MainFrame_setTouchReleaseTime 0x4e0c8;
 * _iCurMiniIdx==1 -> 0x4e120 bl MiniGame_checkTouchPoint (0x53040),
 * 0x4e124 mvn r0,#4, 0x4e12c b MiniGame_KeyReleased (0x53f20); idx 4/5
 * (0x4e0fc..0x4e104) -> 0x4e10c MC_knlCurrentTime, 0x4e118 strd
 * _tPointReleaseTime, stopping MiniGame_Render 0x54f8c..0x54ffc ->
 * MiniGame_Lock_ReleaseTouch 0x52b38; lock MiniGame_checkTouchPoint
 * 0x537f4..0x53814 writes lock[6]=-1 for non-arrow touches.
 */

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const manifest = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8')));
const sprites = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8')).sprites;

function clock() {
  let time = 100050, next = 0;
  const pending = new Map();
  return {
    now: () => time,
    wait(ms) { time += ms; },
    scheduler: { requestFrame(fn) { pending.set(++next, fn); return next; }, cancelFrame(id) { pending.delete(id); } },
    frame(dt = 55) { time += dt; const due = [...pending.values()]; pending.clear(); for (const fn of due) fn(time); },
  };
}

async function mounted(id = 4) {
  const env = createRasterMiniEnvironment(ROOT), time = clock(), session = new MiniGameSession({ id });
  const parent = env.dom.document.createElement('div');
  const handle = mountMiniGame(parent, {
    session,
    nativeKeyRender: id !== 1,
    nativeDryerInput: id === 1,
    assets: {
      groupChildren(name) { return groupChildren(manifest, name).map(item => ({ url: item.src, format: item.format })); },
      sprite(name) { return sprites.find(s => s.name === name); },
    },
    now: time.now,
    scheduler: time.scheduler,
  });
  const canvas = env.support.walk(parent, e => e.tagName === 'CANVAS')[0];
  assert.ok(canvas, 'mounted canvas exists');
  await env.raster.settle();
  time.frame(0);
  return {
    env, parent, time, session, controller: handle.controller, canvas,
    ev(type, x, y, extra = {}, target = canvas) {
      target.dispatchEvent({
        type, bubbles: true, clientX: x, clientY: y,
        preventDefault() {}, stopPropagation() {},
        ...extra,
      });
    },
    button(pred) {
      return env.support.walk(parent, e => e.tagName === 'BUTTON' && pred(e));
    },
    close() { handle.destroy(); env.restore(); },
  };
}

describe('S24-01 multi-touch holds (Approved ROP1-B326)', () => {
  it('lock (a): two quick taps on an arrow with distinct pointer ids — nothing repeats with no finger down', async () => {
    for (const id of [4, 5, 6]) {
      const h = await mounted(id);
      try {
        assert.equal(h.session.snapshot().popup, 0);
        h.ev('pointerdown', 10, 10, { pointerId: 1, isPrimary: true });
        h.ev('pointerup', 10, 10, { pointerId: 1, isPrimary: true });
        h.time.frame(55);
        assert.equal(h.session.snapshot().popup, -1, `ID${id} popup dismissed`);
        const arrowBtn = h.button(b => (b.getAttribute?.('aria-label') || '').includes('올림') || (b.getAttribute?.('aria-label') || '').includes('증가'))[0] ?? h.canvas;
        h.ev('pointerdown', 107, 171, { pointerId: 7, isPrimary: true }, arrowBtn);
        h.ev('pointerup', 107, 171, { pointerId: 7, isPrimary: true }, arrowBtn);
        h.time.frame(55);
        h.ev('pointerdown', 107, 171, { pointerId: 8, isPrimary: true }, arrowBtn);
        h.ev('pointerup', 107, 171, { pointerId: 8, isPrimary: true }, arrowBtn);
        h.time.frame(55);
        const afterTaps = [...h.session.snapshot().digits];
        assert.deepEqual(afterTaps, [2, 0, 0], `ID${id}: two taps each dispatched once`);
        assert.equal(h.controller._nativeLockReleased, true);
        assert.equal(h.controller._lockHoldPointerId, null);
        for (let i = 0; i < 40; i++) h.time.frame(55);
        assert.deepEqual(h.session.snapshot().digits, afterTaps, `ID${id}: no repeat with no finger down`);
      } finally { h.close(); }
    }
  });

  it('lock (b): A holds, B taps outside the arrows — repeat stops (lock[6]=-1), A lift ends it', async () => {
    const h = await mounted(4);
    try {
      h.ev('pointerdown', 10, 10, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 10, 10, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      h.ev('pointerdown', 107, 171, { pointerId: 7, isPrimary: true });
      for (let i = 0; i < 25; i++) h.time.frame(55);
      const beforeB = [...h.session.snapshot().digits];
      // (10,10) is outside every lock zone: lock[6]=-1 (0x53434). The DOWN
      // restarts the 1000 ms delay (set_LockFrm(-1)) and the Render stops
      // the repeat; B's lift is ignored.
      h.ev('pointerdown', 10, 10, { pointerId: 9, isPrimary: false });
      h.time.frame(55);
      assert.equal(h.controller._nativeLockDirection, null, 'outside tap must clear the repeat direction');
      h.ev('pointerup', 10, 10, { pointerId: 9, isPrimary: false });
      assert.equal(h.controller._nativeLockReleased, false, 'B lift must not end the arrow hold');
      assert.equal(h.controller._lockHoldPointerId, 7);
      for (let i = 0; i < 20; i++) h.time.frame(55);
      const afterB = [...h.session.snapshot().digits];
      assert.deepEqual(afterB, beforeB, 'repeat must be stopped after B outside tap');
      h.ev('pointerup', 107, 171, { pointerId: 7, isPrimary: true });
      const atALift = [...h.session.snapshot().digits];
      for (let i = 0; i < 30; i++) h.time.frame(55);
      assert.deepEqual(h.session.snapshot().digits, atALift, 'nothing repeats once A has lifted');
    } finally { h.close(); }
  });

  it('lock (c): A holds up, B taps down arrow and lifts before/after Render — repeat switches to DOWN after a fresh delay', async () => {
    for (const beforeRender of [true, false]) {
      const h = await mounted(4);
      try {
        h.ev('pointerdown', 10, 10, { pointerId: 1, isPrimary: true });
        h.ev('pointerup', 10, 10, { pointerId: 1, isPrimary: true });
        h.time.frame(55);
        h.ev('pointerdown', 107, 171, { pointerId: 7, isPrimary: true });
        for (let i = 0; i < 25; i++) h.time.frame(55);
        const beforeB = [...h.session.snapshot().digits];
        // B taps the down arrow (107,208): lock[6]=1 (0x537a8) + one step
        // down. The DOWN restarts the 1000 ms delay (set_LockFrm(-1)), so
        // the repeat continues only after 1000 ms, repeating DOWN. B's lift
        // is ignored either way.
        h.ev('pointerdown', 107, 208, { pointerId: 9, isPrimary: false });
        if (beforeRender) h.ev('pointerup', 107, 208, { pointerId: 9, isPrimary: false });
        h.time.frame(55);
        if (!beforeRender) h.ev('pointerup', 107, 208, { pointerId: 9, isPrimary: false });
        assert.equal(h.controller._nativeLockDirection, 'down', `repeat switches to down (liftBeforeRender=${beforeRender})`);
        assert.equal(h.controller._nativeLockReleased, false, `B lift must not end the arrow hold (liftBeforeRender=${beforeRender})`);
        assert.equal(h.controller._lockHoldPointerId, 7);
        const stepped = [...h.session.snapshot().digits];
        assert.equal(stepped[0], (beforeB[0] + 9) % 10, `one step down at B Render (liftBeforeRender=${beforeRender})`);
        for (let i = 0; i < 10; i++) h.time.frame(55);
        assert.deepEqual(h.session.snapshot().digits, stepped, `no repeat for 1000 ms after B press (liftBeforeRender=${beforeRender})`);
        for (let i = 0; i < 20; i++) h.time.frame(55);
        const afterB = [...h.session.snapshot().digits];
        assert.equal(afterB[0], (stepped[0] + 6) % 10, `repeat resumes DOWN after fresh delay (liftBeforeRender=${beforeRender})`);
        h.ev('pointerup', 107, 171, { pointerId: 7, isPrimary: true });
        const atALift = [...h.session.snapshot().digits];
        for (let i = 0; i < 30; i++) h.time.frame(55);
        assert.deepEqual(h.session.snapshot().digits, atALift, `nothing repeats once all fingers are up (liftBeforeRender=${beforeRender})`);
      } finally { h.close(); }
    }
  });

  it('steam: second finger lift keeps the hold, first finger lift ends it', async () => {
    const h = await mounted(1);
    try {
      h.ev('pointerdown', 120, 200, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 120, 200, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      assert.equal(h.session.snapshot().popup, -1);
      h.ev('pointerdown', 90, 150, { pointerId: 7, isPrimary: true });
      const holdingA = h.session.snapshot().holding;
      assert.ok(holdingA !== null && holdingA.index === 0, 'Finger A holds cell 0');
      h.ev('pointerdown', 5, 5, { pointerId: 9, isPrimary: false });
      h.ev('pointerup', 5, 5, { pointerId: 9, isPrimary: false });
      assert.ok(h.session.snapshot().holding !== null, 'the second finger lift must not end the steam hold');
      h.ev('pointerup', 90, 150, { pointerId: 7, isPrimary: true });
      assert.equal(h.session.snapshot().holding, null, 'the holding finger lift ends the steam hold');
    } finally { h.close(); }
  });

  it('steam: an event without pointerId still ends its own hold', async () => {
    const h = await mounted(1);
    try {
      h.ev('pointerdown', 120, 200, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 120, 200, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      assert.equal(h.session.snapshot().popup, -1);
      h.ev('pointerdown', 90, 150, { isPrimary: true });
      const holding = h.session.snapshot().holding;
      assert.ok(holding !== null && holding.index === 0, 'missing-pointerId press starts the hold');
      assert.equal(h.controller._dryerHoldPointerId, 1, 'missing pointerId normalises to 1');
      h.ev('pointerup', 90, 150, { isPrimary: true });
      assert.equal(h.session.snapshot().holding, null, 'missing-pointerId lift ends its own hold');
    } finally { h.close(); }
  });

  it('lock: a secondary event without pointerId does not end the arrow hold', async () => {
    const h = await mounted(4);
    try {
      h.ev('pointerdown', 10, 10, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 10, 10, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      h.ev('pointerdown', 107, 171, { pointerId: 7, isPrimary: true });
      h.time.frame(55);
      assert.equal(h.controller._nativeLockReleased, false);
      assert.equal(h.controller._lockHoldPointerId, 7);
      h.ev('pointerdown', 10, 10, { isPrimary: false });
      h.ev('pointerup', 10, 10, { isPrimary: false });
      assert.equal(h.controller._nativeLockReleased, false, 'a lift without pointerId (id 1) must not kill Finger 7');
      assert.equal(h.controller._lockHoldPointerId, 7);
    } finally { h.close(); }
  });

  it('lock: a resting popup-ACK finger owns nothing; the next finger arrow tap lands', async () => {
    const h = await mounted(4);
    try {
      h.ev('pointerdown', 10, 10, { pointerId: 7, isPrimary: true });
      h.time.frame(55);
      assert.equal(h.session.snapshot().popup, -1, 'popup acknowledged by Finger 7');
      assert.equal(h.controller._nativeLockReleased, true, 'a popup ACK is not an arrow hold');
      assert.equal(h.controller._lockHoldPointerId, null);
      assert.equal(h.controller._nativeLockDirection, null);
      h.ev('pointerdown', 107, 171, { pointerId: 8, isPrimary: false });
      h.time.frame(55);
      h.ev('pointerup', 107, 171, { pointerId: 8, isPrimary: false });
      assert.deepEqual([...h.session.snapshot().digits], [1, 0, 0], 'Finger 8 arrow tap is accepted while Finger 7 rests');
    } finally { h.close(); }
  });

  it('lock: a resting digit-select finger owns nothing; the next finger arrow tap lands', async () => {
    const h = await mounted(4);
    try {
      h.ev('pointerdown', 10, 10, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 10, 10, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      h.ev('pointerdown', 122, 189, { pointerId: 7, isPrimary: true });
      h.time.frame(55);
      assert.equal(h.session.snapshot().selectedDigit, 1);
      assert.equal(h.controller._nativeLockReleased, true, 'a digit select is not an arrow hold');
      assert.equal(h.controller._lockHoldPointerId, null);
      assert.equal(h.controller._nativeLockDirection, null);
      h.ev('pointerdown', 122, 171, { pointerId: 8, isPrimary: false });
      h.time.frame(55);
      h.ev('pointerup', 122, 171, { pointerId: 8, isPrimary: false });
      assert.deepEqual([...h.session.snapshot().digits], [0, 1, 0], 'Finger 8 wheel-1 arrow tap is accepted while Finger 7 rests');
    } finally { h.close(); }
  });

  it('steam: a whole-gesture cancel still ends the hold', async () => {
    const h = await mounted(1);
    try {
      h.ev('pointerdown', 120, 200, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 120, 200, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      h.ev('pointerdown', 90, 150, { pointerId: 7, isPrimary: true });
      assert.ok(h.session.snapshot().holding !== null);
      h.controller.pointerCancel();
      assert.equal(h.session.snapshot().holding, null, 'cancelActiveTouches must still release the steam hold');
    } finally { h.close(); }
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s24-01-second-finger-press.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s24-01-second-finger-press", async () => {
      const MiniGameSession = __imp_1_MiniGameSession;
/** S24-01 (Approved ROP1-B326): a second finger's press while a hold is latched fires as in the APK; B's press acts on the repeat, only the owning finger's lift ends the hold.
 * Steam APK: MiniGame_KeyPressed 0x54010..0x5401c returns while _iKeyCode is latched, so B's press inside the picture starts no hold and never takes ownership; MainFrame_setTouchReleaseTime 0x4e0c8 carries no finger, but the port ties the hold to the pointer that really started it. Session selection still updates (MiniGame_checkTouchPoint 0x533e8), KeyProc heats the selected cell.
 * Lock APK: MainFrame_setTouchPointTime 0x4e1ac..0x4e1d8 stores XY, sets _tPointPressTime=now, _tPointReleaseTime=-1 and calls MiniGame_Lock_set_LockFrm(-1) (0x52bf8, lock[4..5]=-1) for IDs 4/5 only, restarting the 1000 ms delay (Render 0x54fa4..0x54fbc / 0x557f8 cmp #0x3e8) and the 4-frame counter. MiniGame_checkTouchPoint 0x530f8..0x53828 runs on Render for the stored point and writes lock[6]: digit column -> -1 (0x5316c/0x5348c/0x5353c), up -> 0 + step (0x53628), down -> 1 + step (0x537a8), confirm -> -1 + nBASE_KeyPressed(-5) (0x53814..0x53824), other in-region -> -1 (0x53800), outside -> -1 (0x53434). MiniGame_Lock_ReleaseTouch 0x52b58 returns while lock[6]==-1, so a non-arrow B tap STOPS the repeat and an arrow B tap switches it after a fresh delay. LOCK_CONFIRM (baseX+46, baseY+116, 33x14, 0x537c4..0x53824) and digit columns (baseX+41+15i, baseY+51, 12x21) dispatch on that press.
 * Approved correction: B's press acts on the repeat as in the APK above; only B's lift is ignored, and the hold ends on the owner's lift or a whole-gesture cancel. One pointer-id normalisation: missing is 1. checkTouchPoint writes lock[6] for IDs 4/5/6 (jump table 0x530d4 entries 4,5,6 -> 0x530f8; outside path 0x53418..0x53434 IDs 4..6), and Approved ROP1-B48 arms ID6 on the same touch clock, so B's press for ID 6 restarts the press time/counter and switches or stops the repeat like IDs 4/5.
 */

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const manifest = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8')));
const sprites = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8')).sprites;

function clock() {
  let time = 100050, next = 0;
  const pending = new Map();
  return {
    now: () => time,
    scheduler: { requestFrame(fn) { pending.set(++next, fn); return next; }, cancelFrame(id) { pending.delete(id); } },
    frame(dt = 55) { time += dt; const due = [...pending.values()]; pending.clear(); for (const fn of due) fn(time); },
  };
}

async function mounted(id = 4) {
  const env = createRasterMiniEnvironment(ROOT), time = clock(), session = new MiniGameSession({ id });
  const parent = env.dom.document.createElement('div');
  const handle = mountMiniGame(parent, {
    session,
    nativeKeyRender: id !== 1,
    nativeDryerInput: id === 1,
    assets: {
      groupChildren(name) { return groupChildren(manifest, name).map(item => ({ url: item.src, format: item.format })); },
      sprite(name) { return sprites.find(s => s.name === name); },
    },
    now: time.now,
    scheduler: time.scheduler,
  });
  const canvas = env.support.walk(parent, e => e.tagName === 'CANVAS')[0];
  assert.ok(canvas, 'mounted canvas exists');
  await env.raster.settle();
  time.frame(0);
  return {
    env, parent, time, session, controller: handle.controller, canvas,
    ev(type, x, y, extra = {}, target = canvas) {
      target.dispatchEvent({
        type, bubbles: true, clientX: x, clientY: y,
        preventDefault() {}, stopPropagation() {},
        ...extra,
      });
    },
    close() { handle.destroy(); env.restore(); },
  };
}

describe('S24-01 second-finger press while a hold is latched (Approved ROP1-B326)', () => {
  it('steam same-cell: A holds cell 0, B same-cell press keeps owner 7, B lift keeps hold, A lift ends it', async () => {
    const h = await mounted(1);
    try {
      h.ev('pointerdown', 120, 200, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 120, 200, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      assert.equal(h.session.snapshot().popup, -1);
      h.ev('pointerdown', 90, 150, { pointerId: 7, isPrimary: true });
      assert.ok(h.session.snapshot().holding !== null && h.session.snapshot().holding.index === 0);
      assert.equal(h.controller._dryerHoldPointerId, 7);
      const startBefore = h.session.snapshot().holding.startMs;
      // B presses the same cell while latched (MiniGame_KeyPressed 0x54010..0x5401c returns).
      h.ev('pointerdown', 92, 152, { pointerId: 9, isPrimary: false });
      h.time.frame(55);
      assert.equal(h.session.snapshot().holding.index, 0, 'same-cell re-press keeps A cell');
      assert.equal(h.session.snapshot().holding.startMs, startBefore, 'same-cell re-press keeps start time');
      assert.equal(h.controller._dryerHoldPointerId, 7, 'B same-cell press must not take ownership');
      h.ev('pointerup', 92, 152, { pointerId: 9, isPrimary: false });
      h.time.frame(55);
      assert.ok(h.session.snapshot().holding !== null, 'B lift must not end A steam hold');
      assert.equal(h.controller._dryerHoldPointerId, 7);
      h.ev('pointerup', 90, 150, { pointerId: 7, isPrimary: true });
      assert.equal(h.session.snapshot().holding, null, 'owning finger lift ends the steam hold');
    } finally { h.close(); }
  });

  it('steam other-cell: A holds cell 0, B other-cell press while latched never takes ownership, B lift keeps hold, A lift ends it', async () => {
    const h = await mounted(1);
    try {
      h.ev('pointerdown', 120, 200, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 120, 200, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      h.ev('pointerdown', 90, 150, { pointerId: 7, isPrimary: true });
      assert.equal(h.controller._dryerHoldPointerId, 7);
      // B presses another cell: selection moves, but ownership stays with A (no new hold starts while latched).
      h.ev('pointerdown', 150, 150, { pointerId: 9, isPrimary: false });
      h.time.frame(55);
      assert.ok(h.session.snapshot().holding !== null, 'hold continues after B press');
      assert.equal(h.controller._dryerHoldPointerId, 7, 'B other-cell press must not take ownership while latched');
      h.ev('pointerup', 150, 150, { pointerId: 9, isPrimary: false });
      h.time.frame(55);
      assert.ok(h.session.snapshot().holding !== null, 'B other-cell lift must not end hold');
      assert.equal(h.controller._dryerHoldPointerId, 7);
      h.ev('pointerup', 90, 150, { pointerId: 7, isPrimary: true });
      assert.equal(h.session.snapshot().holding, null, 'owning finger lift ends the hold');
    } finally { h.close(); }
  });

  it('lock digit: A holds up arrow, B digit-select tap fires (selectedDigit becomes 1) and stops the repeat (lock[6]=-1)', async () => {
    const h = await mounted(4);
    try {
      h.ev('pointerdown', 10, 10, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 10, 10, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      assert.equal(h.session.snapshot().popup, -1);
      h.ev('pointerdown', 107, 171, { pointerId: 7, isPrimary: true });
      for (let i = 0; i < 25; i++) h.time.frame(55);
      assert.equal(h.controller._nativeLockReleased, false);
      assert.equal(h.controller._lockHoldPointerId, 7);
      assert.equal(h.controller._nativeLockDirection, 'up');
      assert.equal(h.session.snapshot().selectedDigit, 0);
      const beforeB = [...h.session.snapshot().digits];
      const pressedAtBeforeB = h.controller._nativeLockPressedAt;
      // B taps digit column 1 (lockDigitRect(1) 116,178 12x21) while A holds.
      // MainFrame_setTouchPointTime 0x4e1ac..0x4e1d8 restarts the 1000 ms
      // delay; checkTouchPoint writes lock[6]=-1 (0x5348c), so the repeat stops.
      h.ev('pointerdown', 122, 189, { pointerId: 9, isPrimary: false });
      assert.ok(h.controller._nativeLockPressedAt > pressedAtBeforeB,
        'B DOWN must restart the press time (set_LockFrm(-1), lock[4..5]=-1)');
      h.time.frame(55);
      assert.equal(h.session.snapshot().selectedDigit, 1, 'B digit-select must fire while A holds arrow');
      assert.equal(h.controller._nativeLockReleased, false, 'B digit press must not release the arrow hold');
      assert.equal(h.controller._lockHoldPointerId, 7);
      assert.equal(h.controller._nativeLockDirection, null, 'B digit tap must clear the repeat direction (lock[6]=-1)');
      assert.equal(h.controller._nativeLockIndex, null, 'B digit tap must clear the held wheel (lock[6]=-1)');
      h.ev('pointerup', 122, 189, { pointerId: 9, isPrimary: false });
      assert.equal(h.controller._nativeLockReleased, false, 'B lift must not end the arrow hold');
      assert.equal(h.controller._lockHoldPointerId, 7);
      for (let i = 0; i < 20; i++) h.time.frame(55);
      const afterB = [...h.session.snapshot().digits];
      assert.deepEqual(afterB, beforeB, 'repeat must be stopped after B digit tap (digits stay where they were at B press)');
      h.ev('pointerup', 107, 171, { pointerId: 7, isPrimary: true });
      const atALift = [...h.session.snapshot().digits];
      for (let i = 0; i < 20; i++) h.time.frame(55);
      assert.deepEqual(h.session.snapshot().digits, atALift, 'nothing repeats once the owner lifts');
    } finally { h.close(); }
  });

  it('lock down arrow: A holds up, B taps down arrow (one step down), no repeat for 1000 ms after B, then repeats DOWN', async () => {
    const h = await mounted(4);
    try {
      h.ev('pointerdown', 10, 10, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 10, 10, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      h.ev('pointerdown', 107, 171, { pointerId: 7, isPrimary: true });
      for (let i = 0; i < 25; i++) h.time.frame(55);
      assert.equal(h.controller._nativeLockDirection, 'up');
      assert.equal(h.session.snapshot().selectedDigit, 0);
      const upDigits = [...h.session.snapshot().digits];
      const pressedAtBeforeB = h.controller._nativeLockPressedAt;
      // B taps the down arrow of wheel 0 (100,203 12x15) while A holds up.
      // lock[6]=1 (0x537a8): one step down now, fresh 1000 ms delay, then repeat DOWN.
      h.ev('pointerdown', 107, 208, { pointerId: 9, isPrimary: false });
      assert.ok(h.controller._nativeLockPressedAt > pressedAtBeforeB,
        'B DOWN must restart the press time (set_LockFrm(-1))');
      h.time.frame(55);
      const stepped = [...h.session.snapshot().digits];
      assert.equal(stepped[0], (upDigits[0] + 9) % 10, 'B down-arrow tap must step down once at its Render (lock[6]=1)');
      assert.equal(h.controller._nativeLockDirection, 'down', 'B down tap must switch the repeat to down');
      assert.equal(h.controller._nativeLockIndex, 0);
      assert.equal(h.controller._lockHoldPointerId, 7, 'B press must not take ownership');
      for (let i = 0; i < 10; i++) h.time.frame(55);
      assert.deepEqual(h.session.snapshot().digits, stepped, 'digits must not change for 1000 ms after B press (fresh delay)');
      h.ev('pointerup', 107, 208, { pointerId: 9, isPrimary: false });
      assert.equal(h.controller._nativeLockReleased, false, 'B lift must not end the arrow hold');
      assert.equal(h.controller._lockHoldPointerId, 7);
      // 20 frames to 1705 ms since B: elapsed crosses 1000 ms at frame 19
      // after B, so frames 19/23/27/31 each repeat DOWN (four repeats).
      for (let i = 0; i < 20; i++) h.time.frame(55);
      const repeated = [...h.session.snapshot().digits];
      assert.notDeepEqual(repeated, stepped, 'repeat must resume after the fresh 1000 ms delay');
      assert.equal(repeated[0], (stepped[0] + 6) % 10, 'repeat must step DOWN (four down repeats since B)');
      assert.equal(h.controller._nativeLockDirection, 'down', 'still repeating down');
      h.ev('pointerup', 107, 171, { pointerId: 7, isPrimary: true });
      const atALift = [...h.session.snapshot().digits];
      for (let i = 0; i < 20; i++) h.time.frame(55);
      assert.deepEqual(h.session.snapshot().digits, atALift, 'nothing repeats once the owner lifts');
    } finally { h.close(); }
  });

  it('lock empty spot: A holds up arrow, B taps outside the zones (repeat stops, lock[6]=-1)', async () => {
    const h = await mounted(4);
    try {
      h.ev('pointerdown', 10, 10, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 10, 10, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      h.ev('pointerdown', 107, 171, { pointerId: 7, isPrimary: true });
      for (let i = 0; i < 25; i++) h.time.frame(55);
      assert.equal(h.controller._nativeLockDirection, 'up');
      const beforeB = [...h.session.snapshot().digits];
      // B taps (10,10), outside every lock zone: lock[6]=-1 (0x53434), repeat stops.
      h.ev('pointerdown', 10, 10, { pointerId: 9, isPrimary: false });
      h.time.frame(55);
      assert.equal(h.controller._nativeLockDirection, null, 'empty-spot tap must clear the repeat direction (lock[6]=-1)');
      assert.equal(h.controller._nativeLockIndex, null);
      assert.equal(h.controller._nativeLockReleased, false, 'B press must not release the arrow hold');
      assert.equal(h.controller._lockHoldPointerId, 7);
      h.ev('pointerup', 10, 10, { pointerId: 9, isPrimary: false });
      assert.equal(h.controller._nativeLockReleased, false, 'B lift must not end the arrow hold');
      assert.equal(h.controller._lockHoldPointerId, 7);
      for (let i = 0; i < 20; i++) h.time.frame(55);
      assert.deepEqual(h.session.snapshot().digits, beforeB, 'repeat must stop after B empty-spot tap');
      h.ev('pointerup', 107, 171, { pointerId: 7, isPrimary: true });
      const atALift = [...h.session.snapshot().digits];
      for (let i = 0; i < 20; i++) h.time.frame(55);
      assert.deepEqual(h.session.snapshot().digits, atALift, 'nothing repeats once the owner lifts');
    } finally { h.close(); }
  });

  it('lock confirm: A holds up arrow, B LOCK_CONFIRM tap fires (popup 3), B lift leaves the hold owned', async () => {
    const h = await mounted(4);
    try {
      h.ev('pointerdown', 10, 10, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 10, 10, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      h.ev('pointerdown', 107, 171, { pointerId: 7, isPrimary: true });
      for (let i = 0; i < 25; i++) h.time.frame(55);
      assert.equal(h.controller._lockHoldPointerId, 7);
      // B taps LOCK_CONFIRM (106,243 33x14) while A holds.
      h.ev('pointerdown', 120, 250, { pointerId: 9, isPrimary: false });
      h.time.frame(55);
      h.time.frame(55);
      assert.equal(h.session.snapshot().popup, 3, 'B CONFIRM tap must fire the APK confirm result (failure popup) while A holds');
      // lock[6]=-1 (0x53814..0x53824): the confirm tap clears the repeat direction.
      assert.equal(h.controller._nativeLockDirection, null, 'B confirm tap must clear the repeat direction (lock[6]=-1)');
      assert.equal(h.controller._nativeLockIndex, null);
      assert.equal(h.controller._lockHoldPointerId, 7, 'B confirm press must not take ownership');
      // Repeat gate is frozen behind the popup (ROP1-B04), but B lift must not end the owning hold gate.
      h.ev('pointerup', 120, 250, { pointerId: 9, isPrimary: false });
      assert.equal(h.controller._lockHoldPointerId, 7, 'B lift must not end the arrow hold');
      assert.equal(h.session.snapshot().popup, 3);
    } finally { h.close(); }
  });

  it('lock ID6 digit: A holds up arrow, B digit-select tap stops the repeat (lock[6]=-1) and restarts the press time', async () => {
    const h = await mounted(6);
    try {
      h.ev('pointerdown', 10, 10, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 10, 10, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      h.ev('pointerdown', 107, 171, { pointerId: 7, isPrimary: true });
      for (let i = 0; i < 25; i++) h.time.frame(55);
      assert.equal(h.controller._nativeLockReleased, false);
      assert.equal(h.controller._lockHoldPointerId, 7);
      assert.equal(h.controller._nativeLockDirection, 'up');
      assert.equal(h.session.snapshot().selectedDigit, 0);
      const beforeB = [...h.session.snapshot().digits];
      const pressedAtBeforeB = h.controller._nativeLockPressedAt;
      // B taps digit column 1 (lockDigitRect(1) 116,178 12x21) while A holds.
      // MiniGame_checkTouchPoint 0x530d4 entries 4,5,6 -> 0x530f8 writes
      // lock[6]=-1 (0x5348c) for ID 6 too; Approved ROP1-B48 arms ID6 on the
      // same touch clock, so B DOWN restarts the 1000 ms delay.
      h.ev('pointerdown', 122, 189, { pointerId: 9, isPrimary: false });
      assert.ok(h.controller._nativeLockPressedAt > pressedAtBeforeB,
        'ID6 B DOWN must restart the press time (B48 arms ID6 on the touch clock)');
      h.time.frame(55);
      assert.equal(h.session.snapshot().selectedDigit, 1, 'ID6 B digit-select must fire while A holds arrow');
      assert.equal(h.controller._nativeLockReleased, false, 'ID6 B digit press must not release the arrow hold');
      assert.equal(h.controller._lockHoldPointerId, 7);
      assert.equal(h.controller._nativeLockDirection, null, 'ID6 B digit tap must clear the repeat direction (lock[6]=-1)');
      assert.equal(h.controller._nativeLockIndex, null, 'ID6 B digit tap must clear the held wheel (lock[6]=-1)');
      h.ev('pointerup', 122, 189, { pointerId: 9, isPrimary: false });
      assert.equal(h.controller._nativeLockReleased, false, 'ID6 B lift must not end the arrow hold');
      assert.equal(h.controller._lockHoldPointerId, 7);
      for (let i = 0; i < 20; i++) h.time.frame(55);
      assert.deepEqual([...h.session.snapshot().digits], beforeB, 'ID6 repeat must be stopped after B digit tap');
      h.ev('pointerup', 107, 171, { pointerId: 7, isPrimary: true });
      const atALift = [...h.session.snapshot().digits];
      for (let i = 0; i < 20; i++) h.time.frame(55);
      assert.deepEqual(h.session.snapshot().digits, atALift, 'ID6 nothing repeats once the owner lifts');
    } finally { h.close(); }
  });

  it('lock ID6 down arrow: A holds up, B taps down arrow (one step down), no repeat for 1000 ms after B, then repeats DOWN', async () => {
    const h = await mounted(6);
    try {
      h.ev('pointerdown', 10, 10, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 10, 10, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      h.ev('pointerdown', 107, 171, { pointerId: 7, isPrimary: true });
      for (let i = 0; i < 25; i++) h.time.frame(55);
      assert.equal(h.controller._nativeLockDirection, 'up');
      assert.equal(h.session.snapshot().selectedDigit, 0);
      const upDigits = [...h.session.snapshot().digits];
      const pressedAtBeforeB = h.controller._nativeLockPressedAt;
      // B taps the down arrow of wheel 0 (100,203 12x15) while A holds up.
      // lock[6]=1 (0x537a8) covers ID 6 too: one step down now, fresh 1000 ms
      // delay via the B48 clock, then repeat DOWN.
      h.ev('pointerdown', 107, 208, { pointerId: 9, isPrimary: false });
      assert.ok(h.controller._nativeLockPressedAt > pressedAtBeforeB,
        'ID6 B DOWN must restart the press time (B48 arms ID6 on the touch clock)');
      h.time.frame(55);
      const stepped = [...h.session.snapshot().digits];
      assert.equal(stepped[0], (upDigits[0] + 9) % 10, 'ID6 B down-arrow tap must step down once at its Render (lock[6]=1)');
      assert.equal(h.controller._nativeLockDirection, 'down', 'ID6 B down tap must switch the repeat to down');
      assert.equal(h.controller._nativeLockIndex, 0);
      assert.equal(h.controller._lockHoldPointerId, 7, 'ID6 B press must not take ownership');
      for (let i = 0; i < 10; i++) h.time.frame(55);
      assert.deepEqual(h.session.snapshot().digits, stepped, 'ID6 digits must not change for 1000 ms after B press (fresh delay)');
      h.ev('pointerup', 107, 208, { pointerId: 9, isPrimary: false });
      assert.equal(h.controller._nativeLockReleased, false, 'ID6 B lift must not end the arrow hold');
      assert.equal(h.controller._lockHoldPointerId, 7);
      for (let i = 0; i < 20; i++) h.time.frame(55);
      const repeated = [...h.session.snapshot().digits];
      assert.notDeepEqual(repeated, stepped, 'ID6 repeat must resume after the fresh 1000 ms delay');
      assert.equal(repeated[0], (stepped[0] + 6) % 10, 'ID6 repeat must step DOWN (four down repeats since B)');
      assert.equal(h.controller._nativeLockDirection, 'down', 'ID6 still repeating down');
      h.ev('pointerup', 107, 171, { pointerId: 7, isPrimary: true });
      const atALift = [...h.session.snapshot().digits];
      for (let i = 0; i < 20; i++) h.time.frame(55);
      assert.deepEqual(h.session.snapshot().digits, atALift, 'ID6 nothing repeats once the owner lifts');
    } finally { h.close(); }
  });

  it('lock ID6 empty spot: A holds up arrow, B taps outside the zones (repeat stops, lock[6]=-1)', async () => {
    const h = await mounted(6);
    try {
      h.ev('pointerdown', 10, 10, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 10, 10, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      h.ev('pointerdown', 107, 171, { pointerId: 7, isPrimary: true });
      for (let i = 0; i < 25; i++) h.time.frame(55);
      assert.equal(h.controller._nativeLockDirection, 'up');
      const beforeB = [...h.session.snapshot().digits];
      // B taps (10,10), outside every lock zone: lock[6]=-1 (0x53434) for IDs 4..6.
      h.ev('pointerdown', 10, 10, { pointerId: 9, isPrimary: false });
      h.time.frame(55);
      assert.equal(h.controller._nativeLockDirection, null, 'ID6 empty-spot tap must clear the repeat direction (lock[6]=-1)');
      assert.equal(h.controller._nativeLockIndex, null);
      assert.equal(h.controller._nativeLockReleased, false, 'ID6 B press must not release the arrow hold');
      assert.equal(h.controller._lockHoldPointerId, 7);
      h.ev('pointerup', 10, 10, { pointerId: 9, isPrimary: false });
      assert.equal(h.controller._nativeLockReleased, false, 'ID6 B lift must not end the arrow hold');
      assert.equal(h.controller._lockHoldPointerId, 7);
      for (let i = 0; i < 20; i++) h.time.frame(55);
      assert.deepEqual(h.session.snapshot().digits, beforeB, 'ID6 repeat must stop after B empty-spot tap');
      h.ev('pointerup', 107, 171, { pointerId: 7, isPrimary: true });
      const atALift = [...h.session.snapshot().digits];
      for (let i = 0; i < 20; i++) h.time.frame(55);
      assert.deepEqual(h.session.snapshot().digits, atALift, 'ID6 nothing repeats once the owner lifts');
    } finally { h.close(); }
  });

  it('lock ID6 confirm: A holds up arrow, B LOCK_CONFIRM tap fires (popup 3), B lift leaves the hold owned', async () => {
    const h = await mounted(6);
    try {
      h.ev('pointerdown', 10, 10, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 10, 10, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      h.ev('pointerdown', 107, 171, { pointerId: 7, isPrimary: true });
      for (let i = 0; i < 25; i++) h.time.frame(55);
      assert.equal(h.controller._lockHoldPointerId, 7);
      // B taps LOCK_CONFIRM (106,243 33x14) while A holds.
      h.ev('pointerdown', 120, 250, { pointerId: 9, isPrimary: false });
      h.time.frame(55);
      h.time.frame(55);
      assert.equal(h.session.snapshot().popup, 3, 'ID6 B CONFIRM tap must fire the APK confirm result (failure popup) while A holds');
      // lock[6]=-1 (0x53814..0x53824) covers ID 6 too: the confirm tap clears the repeat direction.
      assert.equal(h.controller._nativeLockDirection, null, 'ID6 B confirm tap must clear the repeat direction (lock[6]=-1)');
      assert.equal(h.controller._nativeLockIndex, null);
      assert.equal(h.controller._lockHoldPointerId, 7, 'ID6 B confirm press must not take ownership');
      h.ev('pointerup', 120, 250, { pointerId: 9, isPrimary: false });
      assert.equal(h.controller._lockHoldPointerId, 7, 'ID6 B lift must not end the arrow hold');
      assert.equal(h.session.snapshot().popup, 3);
    } finally { h.close(); }
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s24-04-frame-error-keys.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s24-04-frame-error-keys", async () => {
/** S24-04: the in-frame quick-save failure panel is keyboard-operable and
 * Korean. Port defect (no native counterpart: the APK quick-save popup is
 * closed with OK, QuikSave_KeyPressed 0x5b724..0x5b754; GameData_SaveGame
 * 0x3bfb4..0x3bfc4 sets _isMustRead=1 without checking the write). The
 * panel takes focus on '다시 저장하기' even from the room (focus on the
 * body), OK retries, CLR continues, and the panel text is a fixed Korean
 * sentence (the raw exception goes to the console only).
 *
 * This test drives the exact production showFrameError /
 * syncFrameErrorOwnership / hideFrameError / frameErrorOwnsGameplay lane
 * methods and the real document keydown modal path, with a fake DOM.
 */

const cssSource = fs.readFileSync(new URL('../public/styles.css', __TESTS_URL), 'utf8');

function fakeButton(name, documentStub) {
  const classes = new Set();
  return {
    hidden: false,
    textContent: '',
    dataset: {},
    listeners: {},
    clickCount: 0,
    focusCount: 0,
    classList: {
      toggle(cls, force) { if (force) classes.add(cls); else classes.delete(cls); },
      add(cls) { classes.add(cls); },
      remove(cls) { classes.delete(cls); },
      contains(cls) { return classes.has(cls); },
    },
    focus() {
      this.focusCount += 1;
      documentStub.activeElement = this;
    },
    click() {
      this.clickCount += 1;
      for (const fn of this.listeners.click ?? []) fn();
    },
    addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); },
  };
}

function buildHarness(packId = 1) {
  const body = { tagName: 'BODY' };
  const documentStub = { activeElement: body, getElementById: () => null };
  const retry = fakeButton('retry', documentStub);
  const cont = fakeButton('continue', documentStub);
  cont.hidden = true;
  const text = { textContent: '' };
  const errEl = {
    hidden: true,
    parentElement: null,
    dataset: {},
    addEventListener() {},
    querySelector(sel) {
      if (sel === '[data-frame-error-text]') return text;
      if (sel === '[data-frame-error-retry]') return retry;
      if (sel === '[data-frame-error-continue]') return cont;
      return null;
    },
  };
  const layer = { contains: () => false };
  const frameWrap = { lastElementChild: null, append() {} };
  documentStub.getElementById = (id) => {
    if (id === 'frame-error') return errEl;
    if (id === 'native-menu-layer' || id === 'secondary-menu-layer' || id === 'title-layer') return layer;
    return null;
  };
  const canvasStub = makeStubCanvas();
  canvasStub.ownerDocument = documentStub;

  const calls = { quickSave: 0 };
  const session = {
    gamePack: { id: packId },
    snapshot: () => ({ mapId: 0, wait: null, error: null, queue: [] }),
  };
  const c = createRop1HostContext({
    GAME_PACK: { id: packId }, screen: 'game', session, request: 1,
    gate: { issue: () => 1, current: () => 1, isCurrent: t => t === 1 },
    doc: documentStub, canvas: canvasStub, runtime: { document: documentStub },
    dom: { frameWrap },
    nativeMenu: { isOpen: () => false, snapshot: () => null },
    secondary: null, mg: null, halt: null, paused: false,
    lastSnap: { wait: null, error: null, queue: [] },
    syncChrome() {},
    frameErrorResaveDecision: () => 'resave',
    quitMenuSave() {}, reportError() {},
    requestQuickSave: () => { calls.quickSave += 1; },
    paintOwner: { busy: () => false },
    renderGame() {},
    requestTitlePaint() {},
    isEditableKeyTarget: () => false,
    isNativeActivatableTarget: () => false,
    toggleSoundMuted() {}, toggleFullscreen() {},
    notify() {},
  });
  documentStub.__body = body;
  const api = {
    showFrameError: (...args) => c.showFrameError(...args),
    hideFrameError: () => c.hideFrameError(),
    frameErrorOwnsGameplay: () => c.frameErrorOwnsGameplay(),
    runModalKey: (event, _mapped) => c.handleDocumentKeyDown(event),
    getMode: () => c.state.chrome.frameErrorRetryMode,
    setBodyFocus: () => { documentStub.activeElement = documentStub.__body; },
  };
  return { api, body, retry, cont, text, errEl, documentStub, calls };
}

const keyEvent = (over = {}) => ({
  key: '', code: '', target: { tagName: 'BODY' },
  ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
  cancelable: true, defaultPrevented: false,
  preventDefault() { this.defaultPrevented = true; },
  ...over,
});

describe('S24-04 quick-save failure panel', () => {
  it('resave from the room focuses Retry and shows Korean text without the raw exception', () => {
    const h = buildHarness();
    const ok = h.api.showFrameError('저장을 실패했습니다.', { retryAction: 'resave', showContinue: true });
    assert.equal(ok, true);
    assert.equal(h.errEl.hidden, false);
    assert.equal(h.documentStub.activeElement, h.retry, 'focus lands on Retry even from the body');
    assert.ok(h.retry.focusCount >= 1);
    assert.match(h.text.textContent, /저장을 실패했습니다\./);
    assert.doesNotMatch(h.text.textContent, /Failed to execute|Storage|quota|setItem/);
    assert.equal(h.api.getMode(), 'resave');
    assert.equal(h.api.frameErrorOwnsGameplay(), true);
  });

  it('Enter (confirm) retries and Escape (cancel) continues from the panel keys', () => {
    const h = buildHarness();
    h.api.showFrameError('저장을 실패했습니다.', { retryAction: 'resave', showContinue: true });
    h.api.runModalKey(keyEvent({ key: 'Escape', code: 'Escape' }), { action: 'cancel' });
    assert.equal(h.cont.clickCount, 1, 'Escape clicks Continue');
    assert.equal(h.errEl.hidden, true, 'Continue retires the panel');

    const h2 = buildHarness();
    h2.api.showFrameError('저장을 실패했습니다.', { retryAction: 'resave', showContinue: true });
    h2.api.runModalKey(keyEvent({ key: 'Enter', code: 'Enter' }), { action: 'confirm' });
    assert.equal(h2.retry.clickCount, 1, 'Enter clicks Retry');
    assert.equal(h2.calls.quickSave, 1, 'Retry starts a new quick-save attempt');
  });

  it('STATIC: pack-1 save sites show the fixed sentence; packs 2-6 keep the exception text', () => {
    const hostSource = readRop1HostSources();
    const optionsSource = readRop1HostFile('src/packs/rop1/adapters/options-saves.js');
    // Pack-1 sites show a fixed Korean sentence; error.message only reaches
    // the console there (quick-save render failure, Quit-tab notify and panel).
    assert.ok(hostSource.includes("failQuickSave(c, owner, '저장을 실패했습니다.')"), 'pack-1 quick save uses the fixed sentence');
    assert.ok(hostSource.includes("if (ctx.nativePack1) showFrameErrorVia(c, '저장을 실패했습니다.'"), 'pack-1 quit save shows the fixed sentence');
    assert.ok(hostSource.includes("ctx.nativePack1 ? '저장을 실패했습니다.' : `저장 실패: ${error.message}`"), 'quit save notify is pack-gated');
    // Packs 2-6 keep the previous behaviour: the exception text reaches both
    // the status line and the panel from the detached quick-save write tail,
    // after the pack-1 early return in requestQuickSave. That is the only
    // interpolated panel call site.
    const reqAt = optionsSource.indexOf('async function requestQuickSave(c,');
    const detachedAt = optionsSource.indexOf('async function requestDetachedQuickSave(c)', reqAt);
    assert.ok(reqAt > 0 && detachedAt > reqAt, 'requestQuickSave present');
    const reqBody = optionsSource.slice(reqAt, detachedAt);
    const pack1At = reqBody.indexOf("if (live.gamePack?.id === 1) {");
    assert.ok(pack1At > 0, 'pack-1 early return present');
    const writeAt = optionsSource.indexOf('function writeDetachedQuickSave(c,', detachedAt);
    const writeEnd = optionsSource.indexOf('// ===== Title text, profile and playtime', writeAt);
    assert.ok(writeAt > detachedAt && writeEnd > writeAt, 'detached write tail present');
    const tail = optionsSource.slice(writeAt, writeEnd);
    assert.ok(tail.includes('notifyVia(c, `저장 실패: ${error.message}`)'), 'packs 2-6 status keeps the exception text');
    assert.ok(tail.includes("showFrameErrorVia(c, `저장 실패: ${error.message}`, { retryAction: 'resave'"), 'packs 2-6 panel keeps the exception text');
    assert.doesNotMatch(reqBody.slice(0, pack1At), /저장 실패:/, 'pack-1 segment never interpolates the exception');
    assert.equal(hostSource.split('showFrameErrorVia(c, `저장 실패:').length - 1, 1, 'only the packs 2-6 site interpolates the exception');
  });

  it('panel sentence stays Korean through frameErrorText', () => {
    const text = frameErrorText('저장을 실패했습니다.', { recovery: 'resave' });
    assert.match(text, /저장을 실패했습니다\./);
    assert.doesNotMatch(text, /Failed|SAVES|QuotaExceeded/i);
  });

  it('styles keep the panel visible and the controls reachable', () => {
    assert.ok(cssSource.includes('#frame-error'), 'panel styles exist');
  });
});

describe('S24-04 packs 2-6: previous behaviour kept', () => {
  it('packs 2-6 keep focus on the body and Enter/Escape inert from the room', () => {
    for (const packId of [2, 5]) {
      const h = buildHarness(packId);
      h.api.showFrameError('저장 실패: fixture fault', { retryAction: 'resave', showContinue: true });
      assert.equal(h.errEl.hidden, false);
      assert.equal(h.documentStub.activeElement, h.body, `pack ${packId}: focus stays on the body`);
      assert.match(h.text.textContent, /저장 실패: fixture fault/, `pack ${packId}: panel keeps the exception text`);
      h.api.runModalKey(keyEvent({ key: 'Enter', code: 'Enter' }), { action: 'confirm' });
      assert.equal(h.retry.clickCount, 0, `pack ${packId}: Enter does not retry`);
      h.api.runModalKey(keyEvent({ key: 'Escape', code: 'Escape' }), { action: 'cancel' });
      assert.equal(h.cont.clickCount, 0, `pack ${packId}: Escape does not continue`);
      assert.equal(h.errEl.hidden, false, `pack ${packId}: panel still shown`);
      assert.equal(h.calls.quickSave, 0, `pack ${packId}: no quick-save attempt started`);
    }
  });

  it('pack 1 still focuses Retry from the room (control)', () => {
    const h = buildHarness(1);
    h.api.showFrameError('저장을 실패했습니다.', { retryAction: 'resave', showContinue: true });
    assert.equal(h.documentStub.activeElement, h.retry, 'pack 1: focus lands on Retry');
    h.api.runModalKey(keyEvent({ key: 'Enter', code: 'Enter' }), { action: 'confirm' });
    assert.equal(h.retry.clickCount, 1, 'pack 1: Enter clicks Retry');
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s24-05-fallback-grid.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s24-05-fallback-grid", async () => {
/** S24-05: the Canvas2D fallback draws on the same device-pixel grid as
 * the GL_NEAREST quad (libmidas_bridge 0x1a9e34..0x1a9ed0: scale =
 * min(W/240, H/400), integer FCVTZU origin 0x1a9eb8/0x1a9ec0). With
 * WebGL unavailable the frame is blitted into a buffer-sized 2D surface
 * at that integer origin with smoothing off, so each logical column/row
 * gets the same integer device-pixel widths the quad gives it instead
 * of a CSS-stretched fractional box.
 */

const ROOT = resolve(dirname(fileURLToPath(__TESTS_URL)), '..');
const MIME = {
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
};

function fileFor(urlPath) {
  if (urlPath === '/__grid_test.html') return null;
  if (urlPath.startsWith('/src/')) {
    const file = resolve(ROOT, urlPath.slice(1));
    return file.startsWith(join(ROOT, 'src') + sep) ? file : null;
  }
  return null;
}

const GRID_PAGE = '<!doctype html><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:#000;overflow:hidden;width:100vw;height:100vh}.stage{position:relative;width:100vw;height:100vh}</style><div class="stage"><div class="frame-wrap"><canvas id="game" width="240" height="400"></canvas></div></div><script type="module">'
  + 'import { attachRop1Display } from \'/src/platform/classic/rop1-display.js\';'
  + 'import { rop1NearestPresenterFor } from \'/src/platform/adapters/nearest-presenter.js\';'
  + 'const game = document.getElementById(\'game\');'
  + 'const ctx = game.getContext(\'2d\');'
  + 'const img = ctx.createImageData(240, 400);'
  + 'for (let y = 0; y < 400; y++) { for (let x = 0; x < 240; x++) { const i = (y * 240 + x) * 4; img.data[i] = x; img.data[i + 1] = y & 255; img.data[i + 2] = ((y >> 8) * 128) | ((x ^ y) & 63); img.data[i + 3] = 255; } }'
  + 'ctx.putImageData(img, 0, 0);'
  + 'const layout = attachRop1Display(game);'
  + 'const presenter = rop1NearestPresenterFor(layout);'
  + 'presenter.present(game);'
  + 'window.__layout = layout;'
  + 'window.__ready = true;'
  + '</script>';

async function startServer() {
  const server = createServer(async (req, res) => {
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (path === '/__grid_test.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(GRID_PAGE);
        return;
      }
      const file = fileFor(path);
      if (!file) { res.writeHead(404); res.end('not found'); return; }
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end('not found');
    }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return server;
}

function chromePath() {
  return [
    process.env.ROP_CHROME,
    process.env.QA_HEADLESS_CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    resolveChromePath(),
  ].find(path => path && existsSync(path));
}

function fakeContext(calls) {
  return {
    imageSmoothingEnabled: true,
    clearRect(...args) { calls.push(['clearRect', ...args]); },
    drawImage(...args) { calls.push(['drawImage', ...args]); },
  };
}

function fakeStage(calls, { webgl = null } = {}) {
  const appended = [];
  const doc = {
    createElement() {
      const canvas = {
        width: 0,
        height: 0,
        dataset: {},
        style: {},
        attrs: {},
        setAttribute(k, v) { this.attrs[k] = v; },
        getContext(kind) {
          if (kind === 'webgl') return webgl;
          if (kind === '2d') return fakeContext(calls);
          return null;
        },
      };
      return canvas;
    },
  };
  return {
    ownerDocument: doc,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1463, height: 823 }),
    append(el) { appended.push(el); },
    appended,
  };
}

// GL_NEAREST texel for device pixel p (fragment-center rule).
const texelAt = (p, origin, scale) => Math.min(239, Math.max(0, Math.floor((p + 0.5 - origin) / scale)));

describe('S24-05 Canvas2D fallback pixel grid', () => {
  it('without WebGL the fallback blits at the integer quad rect (1463x823 @1.75)', () => {
    const geometry = rop1DisplayGeometry(2560, 1440);
    assert.equal(geometry.drawX, 848);
    const calls = [];
    const stage = fakeStage(calls);
    const layout = {
      stage,
      geometry,
      rect: { left: 0, top: 0, width: 1463, height: 823 },
      cssScaleX: 2560 / 1463,
      cssScaleY: 1440 / 823,
      dpr: 1.75,
      onchange: null,
    };
    const presenter = rop1NearestPresenterFor(layout);
    assert.ok(presenter, 'a 2D presenter exists without WebGL (base had none)');
    const frame = { width: 240, height: 400 };
    assert.equal(presenter.present(frame), true);
    const draws = calls.filter((c) => c[0] === 'drawImage');
    assert.equal(draws.length, 1, 'one blit per frame');
    const [, , , , , , dx, dy, dw, dh] = draws[0];
    // Same integer origin and float32 extents as the quad vertices.
    assert.equal(dx, geometry.drawX);
    assert.equal(dy, geometry.drawY);
    assert.equal(dw, geometry.vertices[2] - geometry.drawX);
    assert.equal(dh, geometry.vertices[5] - geometry.vertices[1]);
    assert.ok(Number.isInteger(dx) && Number.isInteger(dy), 'origin on whole device pixels');
    // Surface is the full device buffer.
    assert.equal(stage.appended.length, 1);
    assert.equal(stage.appended[0].width, 2560);
    assert.equal(stage.appended[0].height, 1440);
    assert.equal(stage.appended[0].dataset.rop1Presentation, 'nearest2d');
    // S24-05: the 2D surface needs pixelated sampling like the GL canvas,
    // otherwise the compositor filters the 2560x1440 buffer over the
    // 2560.25x1440.25 content box (56,963 blended pixels at 1463x823 @1.75).
    assert.equal(stage.appended[0].style.imageRendering, 'pixelated');
    // The no-WebGL path re-presents the last frame from layout.onchange,
    // so a resize re-frames at once instead of waiting for the next frame.
    assert.equal(typeof layout.onchange, 'function');
    assert.notEqual(layout.onchange.toString(), '() => {}', 'fallback onchange is not an empty no-op');
    // Column widths under the GL_NEAREST model at this rect are integers 3/4.
    const scale = geometry.scale;
    const widths = [];
    let current = texelAt(dx, dx, scale);
    let n = 0;
    for (let p = dx; p < dx + dw; p += 1) {
      const t = texelAt(p, dx, scale);
      if (t === current) n += 1;
      else { widths.push(n); current = t; n = 1; }
    }
    widths.push(n);
    assert.equal(widths.reduce((a, b) => a + b, 0), Math.round(dw));
    assert.ok(widths.every((w) => w === 3 || w === 4), `widths are 3/4 at scale 3.6: ${widths.slice(0, 12)}`);
  });

  it('integer scales keep the exact integer rect (1281x800 @1)', () => {
    const geometry = rop1DisplayGeometry(1281, 800);
    const calls = [];
    const stage = fakeStage(calls);
    const layout = {
      stage,
      geometry,
      rect: { left: 0, top: 0, width: 1281, height: 800 },
      cssScaleX: 1,
      cssScaleY: 1,
      dpr: 1,
      onchange: null,
    };
    const presenter = rop1NearestPresenterFor(layout);
    assert.ok(presenter);
    assert.equal(presenter.present({ width: 240, height: 400 }), true);
    const draws = calls.filter((c) => c[0] === 'drawImage');
    const [, , , , , , dx, dy, dw, dh] = draws[0];
    assert.equal(dx, geometry.drawX);
    assert.equal(dw, geometry.vertices[2] - geometry.drawX);
    assert.equal(dw, 480);
    assert.equal(dh, 800);
    assert.equal(stage.appended[0].style.imageRendering, 'pixelated');
  });

  it('real Chromium without WebGL matches the GL_NEAREST quad at 1463x823 @1.75 (0 differing device pixels)', async () => {
    // libmidas_bridge 0x1a9e34..0x1a9ed0: the fallback must sample exactly
    // texel = floor((p + 0.5 - origin) / scale) across the presented quad.
    const executablePath = chromePath();
    assert.ok(executablePath, 'real Chromium required (set ROP_CHROME or install Chrome/Edge)');
    const { chromium } = await import('playwright-core');
    const server = await startServer();
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    let browser = null;
    let browserNoGl = null;
    try {
      browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
      const ctxGl = await browser.newContext({ viewport: { width: 1463, height: 823 }, deviceScaleFactor: 1.75 });
      const pGl = await ctxGl.newPage();
      await pGl.goto(`${baseUrl}/__grid_test.html`, { waitUntil: 'load' });
      await pGl.waitForFunction(() => globalThis.window.__ready === true);
      await pGl.waitForTimeout(100);
      const glBuf = await pGl.screenshot();
      const glGeom = await pGl.evaluate(() => {
        const s = globalThis.document.querySelector('[data-rop1-presentation]');
        const g = globalThis.window.__layout?.geometry;
        return {
          kind: s?.dataset?.rop1Presentation, styleImg: s?.style?.imageRendering, w: s?.width, h: s?.height,
          drawX: g?.drawX, drawY: g?.drawY, scale: g?.scale, right: g?.vertices?.[2], bottom: g?.vertices?.[5],
        };
      });
      browserNoGl = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-3d-apis'] });
      const ctx2d = await browserNoGl.newContext({ viewport: { width: 1463, height: 823 }, deviceScaleFactor: 1.75 });
      const p2d = await ctx2d.newPage();
      await p2d.goto(`${baseUrl}/__grid_test.html`, { waitUntil: 'load' });
      await p2d.waitForFunction(() => globalThis.window.__ready === true);
      await p2d.waitForTimeout(100);
      const fbBuf = await p2d.screenshot();
      const fbGeom = await p2d.evaluate(() => {
        const s = globalThis.document.querySelector('[data-rop1-presentation]');
        const g = globalThis.window.__layout?.geometry;
        return {
          kind: s?.dataset?.rop1Presentation, styleImg: s?.style?.imageRendering, w: s?.width, h: s?.height,
          drawX: g?.drawX, drawY: g?.drawY, scale: g?.scale, right: g?.vertices?.[2], bottom: g?.vertices?.[5],
        };
      });
      await ctx2d.close();
      const pixelCompare = await pGl.evaluate(async ([glB64, fbB64, geom]) => {
        async function decode(b64) {
          const res = await globalThis.fetch(`data:image/png;base64,${b64}`);
          const bmp = await globalThis.createImageBitmap(await res.blob());
          const oc = new globalThis.OffscreenCanvas(bmp.width, bmp.height);
          const c = oc.getContext('2d');
          c.drawImage(bmp, 0, 0);
          return { w: bmp.width, h: bmp.height, data: c.getImageData(0, 0, bmp.width, bmp.height).data };
        }
        const a = await decode(glB64);
        const b = await decode(fbB64);
        let diffVsGl = 0;
        const n = Math.min(a.data.length, b.data.length);
        for (let i = 0; i < n; i += 4) {
          if (a.data[i] !== b.data[i] || a.data[i + 1] !== b.data[i + 1] || a.data[i + 2] !== b.data[i + 2]) diffVsGl += 1;
        }
        let diffVsFormula = 0;
        const { drawX, drawY, scale, right, bottom } = geom;
        for (let py = drawY; py < bottom; py += 1) {
          const ty = Math.min(399, Math.max(0, Math.floor((py + 0.5 - drawY) / scale)));
          for (let px = drawX; px < right; px += 1) {
            const tx = Math.min(239, Math.max(0, Math.floor((px + 0.5 - drawX) / scale)));
            const o = (py * b.w + px) * 4;
            const er = tx, eg = ty & 255, eb = ((ty >> 8) * 128) | ((tx ^ ty) & 63);
            if (b.data[o] !== er || b.data[o + 1] !== eg || b.data[o + 2] !== eb) diffVsFormula += 1;
          }
        }
        return { glSize: [a.w, a.h], fbSize: [b.w, b.h], diffVsGl, diffVsFormula };
      }, [glBuf.toString('base64'), fbBuf.toString('base64'), fbGeom]);
      assert.equal(fbGeom.kind, 'nearest2d', 'without WebGL the Canvas2D presenter is used');
      assert.equal(fbGeom.styleImg, 'pixelated', 'the 2D surface requests nearest compositor sampling');
      assert.equal(glGeom.kind, 'nearest', 'with WebGL the quad presenter is used');
      await ctxGl.close();
      assert.equal(pixelCompare.diffVsGl, 0, 'fallback matches the GL_NEAREST quad exactly');
      assert.equal(pixelCompare.diffVsFormula, 0, 'fallback matches texel = floor((p + 0.5 - origin) / scale)');
    } finally {
      await browserNoGl?.close().catch(() => {});
      await browser?.close().catch(() => {});
      await new Promise(r => server.close(r));
    }
  });

  it('layout.onchange re-presents the last frame at the new geometry', () => {
    const g1 = rop1DisplayGeometry(2560, 1440);
    const calls = [];
    const stage = fakeStage(calls);
    const layout = {
      stage,
      geometry: g1,
      rect: { left: 0, top: 0, width: 1463, height: 823 },
      cssScaleX: 2560 / 1463,
      cssScaleY: 1440 / 823,
      dpr: 1.75,
      onchange: null,
    };
    const presenter = rop1NearestPresenterFor(layout);
    assert.ok(presenter);
    const frame = { width: 240, height: 400 };
    assert.equal(presenter.present(frame), true);
    const before = calls.filter((c) => c[0] === 'drawImage').length;
    // Simulate a resize: layout.geometry changes, then onchange fires.
    const g2 = rop1DisplayGeometry(1281, 800);
    layout.geometry = g2;
    layout.rect = { left: 0, top: 0, width: 1281, height: 800 };
    layout.cssScaleX = 1;
    layout.cssScaleY = 1;
    layout.dpr = 1;
    layout.onchange();
    const after = calls.filter((c) => c[0] === 'drawImage');
    assert.ok(after.length > before, 'onchange re-presented the last frame without a new present() call');
    const [, , , , , , dx, , dw] = after.at(-1);
    assert.equal(dx, g2.drawX, 're-paint uses the new geometry');
    assert.equal(dw, g2.vertices[2] - g2.drawX);
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s24-06-puzzle-numpad.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s24-06-puzzle-numpad", async () => {
/** S24-06: puzzle digit keys address the board by PC-numpad position.
 * Native: MiniGame_KeyProc 0x548b0..0x548d0 maps '1'..'9' to cells 0..8
 * (MiniGame_Puz_MovCheck 0x52f38); MiniGame_Render 0x55284..0x55358 draws
 * cell i at row i/3, col i%3 (PUZ_X 0x6e660), so on the phone keypad
 * 1 2 3 / 4 5 6 / 7 8 9 every key sits at the tile it moves. The port
 * follows the owner rule 2026-09-20 (browser digits by PC-numpad
 * position, like every other pack-1 digit key): 7/8/9 top row,
 * 4/5/6 middle, 1/2/3 bottom.
 */

const ev = (digit, prefix) => ({ key: digit, code: `${prefix}${digit}` });

describe('S24-06 puzzle numpad layout', () => {
  it('Numpad8 is the top-middle cell and Numpad2 the bottom-middle', () => {
    assert.equal(puzzleKeyAction(ev('8', 'Numpad')).cell, 1);
    assert.equal(puzzleKeyAction(ev('2', 'Numpad')).cell, 7);
  });

  it('7/8/9 top row, 4/5/6 middle, 1/2/3 bottom (both digit rows)', () => {
    const expected = { 7: 0, 8: 1, 9: 2, 4: 3, 5: 4, 6: 5, 1: 6, 2: 7, 3: 8 };
    for (const [digit, cell] of Object.entries(expected)) {
      assert.equal(puzzleKeyAction(ev(digit, 'Numpad')).cell, cell, `Numpad${digit}`);
      assert.equal(puzzleKeyAction(ev(digit, 'Digit')).cell, cell, `Digit${digit}`);
    }
  });

  it('Escape and Enter keep their kinds', () => {
    assert.equal(puzzleKeyAction({ key: 'Escape', code: 'Escape' }).kind, 'cancel');
    assert.equal(puzzleKeyAction({ key: 'Enter', code: 'Enter' }).kind, 'confirm');
  });

  it('the fast-audit puzzle-number-keys row declares the S24-06 host mapping (0 mismatches)', async () => {
    // S24-06: the audit check must translate the certified native digit
    // to the host digit of the same cell, as in rop1-native-cycle-review.
    const report = await runFastAudit(process.cwd(), { measureSource: false });
    const row = report.checks.find((r) => r.id === 'puzzle-number-keys');
    assert.ok(row, 'puzzle-number-keys check present');
    assert.equal(row.cases, 9, 'nine digits checked');
    assert.equal(row.mismatches, 0, 'no mismatches after declaring the host mapping');
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s24-b260-cancel-retiring-layout.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s24-b260-cancel-retiring-layout", async () => {
/**
 * Approved ROP1-B260 (S07-01): a touch that cancels the two-option
 * 불러오기 confirmation keeps the two-option layout on its retiring frame.
 *
 * Native rule (derived from the shipped ARM guest):
 * - NewGameSub_Render 0x598d0 consumes the stored point at 0x599cc/0x59c58
 *   and re-reads _iMaxSel at 0x59c60..0x59c68 (==1 -> single branch at
 *   0x59c70 -> 0x59c94..0x59cf8).
 * - A cancel point runs MainFrame_checkPointCancel 0x4dc94, which dispatches
 *   key -16 (0x4dcdc..0x4dce8) -> NewGameSub_KeyPressed table entry 0x59fd8
 *   -> 0x5a160 NewGame_SetElementFunc, whose 0x59f28..0x59f30 stores the
 *   submenu selection and _iMaxSel=1 while the Render is still running.
 * So the APK collapses the retiring cancel frame to one option: getLinkedText
 * (7,6) at (120,236) with the RMGM[3] underline at (120,249) for _iMaxSel 2.
 * Approved correction: pack 1 keeps the entered layout of that frame
 * (id6 at y237, id7 at y256, underline y250) and shows the submenu next tick.
 *
 * The test drives the real host paint (paintTitleMenuOverlay +
 * buildTitleMenuPlan -> confirmationPlan) and asserts the drawn ops.
 */

const here = path.dirname(fileURLToPath(__TESTS_URL));
const spritesJson = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'sprites.json'), 'utf8'));
const linkedText = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'linked-text.json'), 'utf8'));
const sprites = loadSprites(spritesJson);
const titleManifest = loadManifest(JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'manifest.json'), 'utf8')));
const titleFont = createBitmapFont(JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'font.json'), 'utf8')));
const PREVIEW = Object.freeze({ mapTitle: '5층 창고', playtime: '01:23:45', route: 1 });

function openContinueConfirm({ hasCheckpoint = true, endings = [1] } = {}) {
  const menu = createNativeTitleMenu({
    hasCheckpoint,
    checkpointPreview: hasCheckpoint ? PREVIEW : null,
    endings,
    packId: 1,
    deferConfirmTouch: true,
  });
  menu.skipTitleGate();
  menu.pressKey('ok'); // title -> main
  menu.pressKey('ok'); // main row 0 게임시작 -> new
  if (!hasCheckpoint) menu.pressKey('down'); // new row 0 -> row 1 불러오기
  menu.pressKey('ok'); // NewGameSub open -> confirmation
  assert.equal(menu.state.view, 'confirm');
  return menu;
}

function hostFor(menu) {
  const plans = [];
  const events = [];
  const intents = [];
  // The lane paints through its internal prepareAndPaintMenu and commits
  // via menu.commitPaint; capture each committed plan there.
  const origCommitPaint = menu.commitPaint.bind(menu);
  menu.commitPaint = plan => { plans.push(plan); return origCommitPaint(plan); };
  const stubRenderer = makeStubRenderer({
    font: titleFont,
    loadImage: async src => ({ width: 8, height: 8, src, px: new Uint8ClampedArray(8 * 8 * 4) }),
    present() { events.push('present'); },
  });
  stubRenderer.drawSpriteParts = () => {};
  stubRenderer.drawAnchored = () => {};
  stubRenderer.clear = () => {};
  stubRenderer.drawRunText = () => {};
  const context = createRop1HostContext( {
    GAME_PACK: { id: 1 },
    titleMenu: menu,
    screen: 'title',
    request: 1,
    gate: { issue: () => 1, current: () => 1, isCurrent: token => token === 1 },
    rankingOverlay: null,
    exitOverlay: null,
    titlePaintBusy: false,
    titlePaintWanted: false,
    secondary: null,
    lastPanelSig: null,
    renderer: stubRenderer,
    manifest: titleManifest,
    sprites,
    linkedText,
    getLinkedText,
    confirmationPlan,
    mainMenuPlan,
    newGamePlan,
    deleteNoticePlan,
    endingGridPlan,
    endingDetailPlan,
    titleCheckpoint: menu.state.view === 'confirm' ? { preview: PREVIEW } : null,
    deletedCheckpointPreview: null,
    prepareAndPaintMenu: async (_renderer, _art, plan) => { plans.push(plan); return 'painted'; },
    resolveTitleArt: async () => ({}),
    notify() {},
    refreshTitleMount() { events.push('refreshTitleMount'); },
    syncChrome() {},
    requestTitlePaint() {},
    handleTitleIntent(intent) { intents.push(intent); },
    syncTitleDestinationMusic() {},
    titleFreshFlow: async () => { events.push('fresh-flow'); },
    dispatchTitleKey: async () => {},
    dispatchTitleTouch: async () => {},
    // Ending-view plan helpers are never reached by these confirmation frames.
    titleEndingsSource: () => ({ isUnlocked: () => false }),
    titleCatalogReader: () => ({}),
    describeEndingGrid: () => ({}),
    describeEndingDetail: () => ({}),
  });
  return { context, plans, events, intents };
}

function textOps(plan) {
  return Object.fromEntries(plan.ops.filter(op => op.op === 'text').map(op => [op.textId, op]));
}

function underlineOp(plan) {
  return plan.ops.find(op => op.op === 'icon' && op.group === 'rmgm');
}

test('Approved ROP1-B260 (S07-01): touch cancel keeps both 불러오기 rows on the retiring frame', async () => {
  const menu = openContinueConfirm();
  assert.equal(menu.state.confirm.maxSel, 2);
  const host = hostFor(menu);

  // Frame A: the entered two-option confirmation.
  assert.equal(await host.context.paintTitleMenuOverlay(1), 'painted');
  const frameA = host.plans.at(-1);
  assert.equal(frameA.view, 'confirm');
  const aTexts = textOps(frameA);
  assert.deepEqual([aTexts['load:6'].y, aTexts['load:7'].y], [237, 256]);
  assert.deepEqual([underlineOp(frameA).x, underlineOp(frameA).y], [120, 250]);

  // The cancel glyph only stores MainFrame's point; NewGameSub_Render consumes it.
  assert.equal(menu.touch(200, 380).changed, false);
  assert.equal(menu.state.view, 'confirm');
  assert.equal(await host.context.paintTitleMenuOverlay(1), 'painted');
  const frameB = host.plans.at(-1);
  assert.equal(frameB.view, 'confirm', 'the retiring frame is still the confirmation');
  const bTexts = textOps(frameB);
  assert.ok(bTexts['load:6'], 'row 1 이어하기 is still drawn');
  assert.ok(bTexts['load:7'], 'row 2 2회차 재도전 stays on the retiring frame');
  assert.deepEqual([bTexts['load:6'].x, bTexts['load:6'].y], [120, 237]);
  assert.deepEqual([bTexts['load:7'].x, bTexts['load:7'].y], [120, 256]);
  assert.deepEqual(
    { child: underlineOp(frameB).child, x: underlineOp(frameB).x, y: underlineOp(frameB).y, anchor: underlineOp(frameB).anchor },
    { child: 3, x: 120, y: 250, anchor: 0x11 },
    'the entered two-option underline is retained',
  );
  assert.equal(frameB.ops.some(op => op.op === 'text' && op.y === 236), false,
    'the one-option collapse (load:6 at y236) must not appear');
  assert.equal(frameB.ops.some(op => op.op === 'icon' && op.group === 'rmgm' && op.y === 249), false,
    'the one-option underline at y249 must not appear');
  assert.equal(menu.state.view, 'new', 'the cancel committed before the frame was presented');

  // Frame C: the next timer tick draws the NewGame submenu.
  assert.equal(await host.context.paintTitleMenuOverlay(1), 'painted');
  const frameC = host.plans.at(-1);
  assert.equal(frameC.view, 'new');
  assert.deepEqual(
    frameC.ops.filter(op => op.op === 'sprite' && op.group === 'rmm' && op.y >= 164).map(op => op.seq),
    [0, 1, 2],
  );
});

test('Approved ROP1-B260 (S07-01): the one-option confirmation keeps its single row and underline', async () => {
  const menu = openContinueConfirm({ endings: [] });
  assert.equal(menu.state.confirm.maxSel, 1);
  const host = hostFor(menu);

  assert.equal(await host.context.paintTitleMenuOverlay(1), 'painted');
  const frameA = host.plans.at(-1);
  assert.deepEqual([textOps(frameA)['load:6'].y, underlineOp(frameA).y], [236, 249]);

  assert.equal(menu.touch(200, 380).changed, false);
  assert.equal(await host.context.paintTitleMenuOverlay(1), 'painted');
  const frameB = host.plans.at(-1);
  assert.equal(frameB.view, 'confirm');
  const bTexts = textOps(frameB);
  assert.deepEqual([bTexts['load:6'].x, bTexts['load:6'].y], [120, 236]);
  assert.equal(bTexts['load:7'], undefined);
  assert.deepEqual([underlineOp(frameB).x, underlineOp(frameB).y], [120, 249]);
  assert.equal(menu.state.view, 'new');
});

test('Approved ROP1-B260 (S07-01): a keyboard CLR never paints the retiring confirmation', async () => {
  const menu = openContinueConfirm();
  const host = hostFor(menu);

  assert.equal(await host.context.paintTitleMenuOverlay(1), 'painted');
  assert.equal(host.plans.at(-1).view, 'confirm');

  // CLR is handled between ticks: NewGameSub_KeyPressed -16 installs the
  // submenu before any NewGameSub_Render, so no confirmation frame follows.
  assert.equal(menu.pressKey('back').next.view, 'new');
  assert.equal(await host.context.paintTitleMenuOverlay(1), 'painted');
  assert.equal(host.plans.at(-1).view, 'new');
  assert.equal(host.plans.length, 2);
});

test('Approved ROP1-B260 (S07-01): an option-row touch keeps both rows and moves the underline', async () => {
  const menu = openContinueConfirm();
  const host = hostFor(menu);

  assert.equal(await host.context.paintTitleMenuOverlay(1), 'painted');
  assert.equal(menu.touch(120, 256).changed, false, 'the point is stored for the Render');
  assert.equal(menu.state.confirm.sel, 0);
  assert.equal(await host.context.paintTitleMenuOverlay(1), 'painted');
  const frame = host.plans.at(-1);
  assert.equal(frame.view, 'confirm');
  const texts = textOps(frame);
  assert.deepEqual([texts['load:6'].y, texts['load:7'].y], [237, 256]);
  assert.deepEqual([underlineOp(frame).x, underlineOp(frame).y], [120, 269]);
  assert.equal(menu.state.view, 'confirm', 'an option-row touch never leaves the confirmation');
  assert.equal(menu.state.confirm.sel, 1);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s24-skip-yield.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s24-skip-yield", async () => {
// Approved ROP1-B227 (S01-V01): the APK's EventMgr_movieSkip 0x37a5c slots
// 23/24/53/56 branch to 0x37bc4, call EvetMgr_stopSkip 0x35570 and return 0;
// EventMgr_tickMovie's 0x37d88 then uses its ordinary NtPopup arm (0x37da4),
// so a '#' in that one-frame yield was silently discarded. The port now keeps
// the skip, ends the one-frame wait, consumes a pending popup acknowledgement
// and continues the ordinary skip drain (pack 1 only).
const skipEntry = pack => (snap, choiceState = null) => skipEntryAllows(snap, choiceState, pack);

// INT-06: EventMgr_isSelectPopup 0x35554..0x35560 excludes phase0;
// KeyPressed 0x379b4..0x379c4 independently tests the live NtPopup bit.
// Both entry rules must survive the S24-10 / S05-V05 integration.
test('INT-06: one skip predicate admits final choice phase0 and closed acquisition popups', () => {
  const allows = skipEntry(1);
  const choice = { id: 7, phase: 0, closed: false, detached: false };
  const snap = { wait: 'select', select: { id: 7 }, queue: [{}] };
  assert.equal(allows(snap, choice), true);
  for (const phase of [1, 8, 9]) assert.equal(allows(snap, { ...choice, phase }), false);
  assert.equal(allows(snap, { ...choice, id: 8 }), false);
  assert.equal(allows(snap, { ...choice, detached: true }), false);
  assert.equal(allows(snap, { ...choice, closed: true }), false);
  assert.equal(allows({ wait: 'popup', popup: null, select: null, queue: [{}] }), true);
  assert.equal(allows({ wait: 'popup', popup: { type: 0 }, select: null, queue: [{}] }), false);
});

function fixture(command, { keyword = 0, pack = 1 } = {}) {
  const map = { id: 900, imageId: 0, musicId: 0, doors: [], sprites: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: command + '0e0a' }] },
    strings: { entries: [] } };
  const context = { mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } } };
  const s = new GameSession(context);
  setSwitchKeyword(s.game, 0, keyword);
  s.loadMap(900);
  if (pack !== 1) s.gamePack = { ...s.gamePack, id: pack };
  s.drainEffects();
  return { s, context };
}

for (const [name, command, keyword] of [
  ['23 item rejected', '17c8', 0], ['24 item rejected', '18c8c9ca', 0],
  ['53 unchanged', '350000', 0], ['53 updated without popup', '350002', 0],
  ['56 unchanged', '380000', 0], ['56 updated without popup', '380001', 0],
  ['56 already acquired', '380000', 3],
]) {
  test(`S24-10 / Approved ROP1-B227: SKIP in ${name} yield keeps skipping and drops the following delay`, () => {
    const { s } = fixture(command, { keyword });
    assert.equal(s.wait, 'yield');
    assert.equal(skipEntry(1)(s.snapshot()), true);
    s.setSkipEvent(true);
    s.tick();
    assert.equal(s.skipping, false, 'the skip ends with the event, not by stopSkip');
    assert.equal(s.wait, null);
    assert.equal(s.delayTicks, 0, 'the skip zeroes the ten-tick delay instead of granting it');
    assert.equal(s.snapshot().status, 'done');
  });
}

for (const [opcode, command] of [[23, '1700'], [24, '18000102'], [53, '350001'], [56, '380002']]) {
  test(`S24-10 / Approved ROP1-B227: opcode ${opcode} closed popup consumes its acknowledgement and keeps skipping`, () => {
    const { s } = fixture(command);
    assert.equal(s.wait, 'popup');
    assert.equal(skipEntry(1)(s.snapshot()), false, 'visible acquisition owns input');
    s.requestPopupDismiss(() => true);
    assert.equal(s.popup, null);
    // KeyPressed 0x379b4 checks isNtPopup, not the interpreter's curFunc.
    assert.equal(skipEntry(1)(s.snapshot()), true, 'closed descriptor admits #');
    s.setSkipEvent(true);
    s.tick();
    assert.equal(s.skipping, false, 'the skip ends with the event, not by stopSkip');
    assert.equal(s.popup, null, 'skip must not restore the closed popup');
    assert.equal(s.hasPendingNativeWaitAck(), false);
    assert.equal(s.wait, null);
    assert.equal(s.delayTicks, 0, 'the skip zeroes the ten-tick delay instead of granting it');
    assert.equal(s.snapshot().status, 'done');
  });
}

test('S24-10: stale popup acknowledgement still restores its own descriptor', () => {
  const { s } = fixture('1700');
  let current = true;
  s.requestPopupDismiss(() => current);
  current = false;
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.skipping, false);
  assert.equal(s.wait, 'popup');
  assert.equal(s.popup.type, 0);
  assert.equal(s.delayTicks, 0);
});

test('S24-10 / Approved ROP1-B227: yield identity survives checkpoint restoration', () => {
  const { s, context } = fixture('350000');
  const restored = GameSession.deserialize(JSON.parse(JSON.stringify(s.serialize())), context);
  restored.setSkipEvent(true);
  restored.tick();
  assert.equal(restored.skipping, false);
  assert.equal(restored.wait, null);
  assert.equal(restored.delayTicks, 0);
});

// Approved ROP1-B227 (S01-V01): the APK's EventMgr_movieSkip 0x37bc4 called
// EvetMgr_stopSkip 0x35570 for a pending opcode-56 yield, so a '#' after the
// shipped opening 56(3..7,1) was dropped before tutorials34/35 (39(34),
// 39(35)). The port keeps that skip: one '#' at 56(3,1) consumes the
// remaining silent keyword yields and the tutorials, and stops only at the
// next acquisition 56(47,2), which still calls EvetMgr_stopSkip 0x35570 in
// the 56(x,2) arm 0x381e0 and is shown interactively.
test('S19-03 / Approved ROP1-B227: shipped opening keyword yield keeps SKIP through tutorials34/35', () => {
  const context = {
    mapsJson: JSON.parse(readFileSync(new URL('../public/assets/maps.json', __TESTS_URL))),
    spritesJson: JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL))),
  };
  const s = new GameSession(context);
  s.startNewGame({ route: 1 });
  const pending = () => {
    const entry = s.funcQueue[0];
    return entry?.instructions[entry.pc - 1];
  };
  for (let frame = 0; frame < 2000; frame++) {
    if (s.mapId === 106 && s.wait === 'yield' && pending()?.opcode === 56
      && pending().operands[0] === 3) break;
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else s.tick();
    s.didRender();
  }
  assert.equal(s.mapId, 106);
  assert.equal(s.wait, 'yield');
  assert.equal(pending().opcode, 56);
  assert.deepEqual([...pending().operands], [3, 1]);
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.wait, 'popup', 'the skip carries through 56(4..7,1) and tutorials 34/35');
  assert.equal(pending().opcode, 56);
  assert.deepEqual([...pending().operands], [47, 2]);
  assert.equal(s.popup.type, 2);
  assert.equal(s.skipping, false, 'the acquisition calls EvetMgr_stopSkip, so the popup is interactive');
  s.requestPopupDismiss(() => true);
  s.tick();
  assert.equal(s.wait, 'dialogue');
  assert.equal(s.dialogue.textId, 36, 'tutorials 34/35 were skipped; 36 is the next text');
});

test('S24-10: unrelated image yield still drains under SKIP', () => {
  const { s } = fixture('110000');
  assert.equal(s.wait, 'image');
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.wait, null);
  assert.equal(s.delayTicks, 0);
});

for (const pack of [2, 3, 4, 5, 6]) {
  test(`S24-10: shared-base pack ${pack} retains its prior yield drain`, () => {
    const { s } = fixture('350000', { pack });
    s.setSkipEvent(true);
    s.tick();
    assert.equal(s.wait, null);
    assert.equal(s.delayTicks, 0);
    assert.equal(skipEntry(pack)({ wait: 'popup', popup: null, select: null, queue: [{}] }), false);
  });
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s24-timer-rearm.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s24-timer-rearm", async () => {
// APK GameFrame_TimerOn 0x3d144 writes limit/anchor, calls TimerPause(0),
// and NEVER clears [GameFrame+0x18]. TimerPause(1) 0x3d10c-0x3d128 banks
// now-anchor once; TimerInit 0x3d1c0 (via TimerOff 0x3d200) clears that bank.
// drawTimer 0x3d650-0x3d684 subtracts bank AND current running elapsed.
// These expectations were also re-derived by executing those real ARM
// functions with clock/resource I/O doubles in scratch/fix/native-contracts.py.
// Real clock functions come from the modular options-saves lane on
// createRop1HostContext (startTimer/stopTimer/pauseTimer/resumeTimer/
// shouldResumeTimer/timerRemainingMs/tickTimer/finishNativeRoomTimerPaint).

function fixture(pack = 1) {
  let now = 1000000;
  const conds = Array.from({ length: 12 }, () => '');
  conds[0] = '01'; conds[11] = '02';
  const session = new GameSession({ mapsJson: { maps: [{ id: 900, imageId: 0,
    sprites: [], doors: [], zones: [], conditions: { chunks: conds.map((hex, id) => ({ id, hex })) },
    functions: { chunks: ['', '', '372701'].map((hex, id) => ({ id, hex })) } }] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } } });
  session.loadMap(900); session.drainEffects();
  session.gamePack = { id: pack };
  const c = createRop1HostContext({
    GAME_PACK: { id: pack }, Date: { now: () => now }, performance: { now: () => now },
    gameTouchClock: () => now,
    timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 }, timerExpired: false,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false }, secondary: null,
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    halt: null, paused: false, mg: null, session, request: 1,
    gate: { issue: () => 1, current: () => 1, isCurrent: t => t === 1 },
    isRoomIdle, lastSnap: null, syncPlacedBank() {}, ensureTrack() {}, trackKeyFor: () => null,
    syncChrome() {}, paintOwner: { busy: () => false }, renderGame() {},
  });
  return { c, now: () => now, advance: ms => { now += ms; },
    arm(minutes) {
      session.execute({ id: 1, pc: 0 }, { opcode: 22, offset: 0, operands: Uint8Array.of(minutes) });
      const timers = session.drainEffects().filter(e => e.type === 'timer');
      assert.equal(timers.length, 1);
      const e = timers[0];
      if (e.running) c.startTimer(e.minutes, 1); else c.stopTimer();
    },
    receipt: () => ({ session, request: 1, timer: c.timerRun, mapId: 900,
      remainingMs: c.timerRemainingMs(true), consumed: false }),
  };
}

test('S24-13: TimerOn retains 60 seconds banked by TimerPause(1)', () => {
  const h = fixture();
  h.arm(10); h.advance(60000); h.c.pauseTimer();
  assert.equal(h.c.timerRemainingMs(), 540000);
  h.advance(20000); h.arm(5);
  assert.equal(h.c.timerRemainingMs(), 240000);
  assert.equal(h.c.timerRun.endsAt, h.now() + 240000);
  assert.equal(h.c.timerRun.running, true);
  h.advance(1000);
  assert.equal(h.c.timerRemainingMs(), 239000);
});

test('S24-13: repeated pause and paused dwell never double-charge the bank', () => {
  const h = fixture();
  h.arm(10); h.advance(60000); h.c.pauseTimer();
  h.advance(20000); h.c.pauseTimer();
  h.c.resumeTimer(); h.advance(5000); h.c.pauseTimer();
  h.advance(40000); h.arm(5);
  assert.equal(h.c.timerRemainingMs(), 235000);
});

test('S24-13: running TimerOn discards the unbanked span while retaining prior bank', () => {
  const h = fixture();
  h.arm(10); h.advance(60000); h.c.pauseTimer(); h.arm(5);
  h.advance(10000); h.arm(5);
  assert.equal(h.c.timerRemainingMs(), 240000, 'TimerOn replaces anchor without TimerPause(1)');
  h.advance(5000); h.c.pauseTimer(); h.arm(5);
  assert.equal(h.c.timerRemainingMs(), 235000);
});

test('S24-13: initial running time is not banked by a direct running rearm', () => {
  const h = fixture();
  h.arm(10); h.advance(60000); h.arm(5);
  assert.equal(h.c.timerRemainingMs(), 300000);
});

test('S24-13: opcode22(0) resets the bank through TimerOff', () => {
  const h = fixture();
  h.arm(10); h.advance(60000); h.c.pauseTimer(); h.arm(0);
  h.arm(5);
  assert.equal(h.c.timerRemainingMs(), 300000);
});

test('S24-13: a restored millisecond remainder banks only its new running span', () => {
  const h = fixture();
  // The existing restore path rounds minutes for the armed HUD marker;
  // the real clock limit is the saved remainder, not that rounded marker.
  h.c.timerRun = { running: false, endsAt: 0, minutes: 6, remainingMs: 315123 };
  h.c.resumeTimer(); h.advance(1000); h.c.pauseTimer(); h.arm(5);
  assert.equal(h.c.timerRemainingMs(), 299000, 'no phantom 44877ms from the rounded minute marker');
});

for (const bank of [60000, 65000]) {
  test(`S24-13: bank ${bank} reaches expiry only after the existing zero-paint receipt`, () => {
    const h = fixture();
    h.arm(10); h.advance(bank); h.c.pauseTimer(); h.arm(1);
    assert.equal(h.c.timerRun.running, true);
    assert.equal(h.c.timerRemainingMs(), 0);
    assert.equal(h.c.timerRemainingMs(true), 60000 - bank);
    assert.equal(getSwitchEvent(h.c.session.game, 110), 0, 'rearm does not dispatch expiry early');
    h.c.tickTimer(1);
    assert.equal(h.c.timerExpired, true);
    assert.equal(getSwitchEvent(h.c.session.game, 110), 0, 'tick still waits for the strip paint');
    const receipt = h.receipt();
    assert.equal(h.c.finishNativeRoomTimerPaint({ ...receipt, timer: {} }), false);
    assert.equal(h.c.finishNativeRoomTimerPaint(receipt), true);
    assert.equal(getSwitchEvent(h.c.session.game, 110), 1);
    assert.equal(getSwitchEvent(h.c.session.game, 39), 1, 'real chunk11 dispatched');
    assert.equal(h.c.timerRun.running, false);
    assert.equal(h.c.finishNativeRoomTimerPaint(receipt), false, 'receipt consumed once');
    // drawTimer 0x3d62c calls TimerOff before dispatching event11.
    h.arm(5);
    assert.equal(h.c.timerRemainingMs(), 300000, 'expiry cleared bank before retry');
  });
}

test('S24-13: pausing an already-overdue rearm preserves the signed paint and bank', () => {
  const h = fixture();
  h.arm(10); h.advance(65000); h.c.pauseTimer(); h.arm(1); h.c.pauseTimer();
  assert.equal(h.c.timerRun.expiredWhilePaused, true);
  assert.equal(h.c.timerRemainingMs(true), -5000);
  h.arm(5);
  assert.equal(h.c.timerRemainingMs(), 235000, 'overdue remainder must not be charged twice');
});

for (const [bank, span, expected] of [[65000, 10000, 225000], [60000, 1000, 239000]]) {
  // GameFrame_TimerPause 0x3d0e0-0x3d140 checks the armed limit, not the
  // signed remainder. Resume reanchors at 0x3d100/0x3d104; the next pause
  // banks now-anchor at 0x3d10c-0x3d128. TimerOn 0x3d144 keeps that bank.
  test(`S24-13: armed remainder ${60000 - bank} resumes and banks ${span}ms exactly once`, () => {
    const h = fixture();
    h.arm(10); h.advance(bank); h.c.pauseTimer(); h.arm(1); h.c.pauseTimer();
    assert.equal(h.c.timerRemainingMs(), 0, 'HUD/save duration stays clamped');
    assert.equal(h.c.timerRemainingMs(true), 60000 - bank);
    h.advance(20000); h.c.resumeTimer();
    assert.equal(h.c.timerRun.running, true, 'an armed zero/negative timer can resume');
    assert.equal(h.c.timerRemainingMs(true), 60000 - bank, 'paused dwell is not charged');
    const deadline = h.c.timerRun.endsAt;
    h.advance(span / 2); h.c.resumeTimer();
    assert.equal(h.c.timerRun.endsAt, deadline, 'same-state resume does not reanchor');
    h.advance(span / 2); h.c.pauseTimer();
    assert.equal(h.c.timerRun.bankedElapsedMs, bank + span);
    assert.equal(h.c.timerRemainingMs(), 0);
    assert.equal(h.c.timerRemainingMs(true), 60000 - bank - span);
    h.advance(30000); h.c.pauseTimer();
    assert.equal(h.c.timerRun.bankedElapsedMs, bank + span, 'same-state pause does not bank twice');
    assert.equal(getSwitchEvent(h.c.session.game, 110), 0, 'pause/resume does not dispatch expiry');
    h.arm(5);
    assert.equal(h.c.timerRemainingMs(), expected);
    assert.equal(h.c.timerRemainingMs(true), expected);
  });

  // GameFrame_drawTimer 0x3d268-0x3d278 retains signed paused time;
  // only the paint tail at 0x3d620-0x3d64c performs TimerOff/event11.
  test(`S24-13: resumed remainder ${60000 - bank} still expires only through its paint receipt`, () => {
    const h = fixture();
    h.arm(10); h.advance(bank); h.c.pauseTimer(); h.arm(1); h.c.pauseTimer();
    h.c.resumeTimer(); h.advance(span); h.c.pauseTimer();
    h.c.tickTimer(1);
    assert.equal(getSwitchEvent(h.c.session.game, 110), 0);
    const receipt = h.receipt();
    assert.equal(receipt.remainingMs, 60000 - bank - span);
    assert.equal(h.c.finishNativeRoomTimerPaint(receipt), true);
    assert.equal(getSwitchEvent(h.c.session.game, 110), 1);
    assert.equal(getSwitchEvent(h.c.session.game, 39), 1);
    assert.equal(h.c.finishNativeRoomTimerPaint(receipt), false);
    h.arm(5);
    assert.equal(h.c.timerRemainingMs(), 300000, 'paint-owned TimerOff reset the bank');
  });
}

test('S24-13: TimerOff stays disarmed when resume is requested', () => {
  // GameFrame_TimerInit 0x3d1d0-0x3d1e0 clears bank/limit/anchor/pause;
  // TimerPause 0x3d130-0x3d13c returns immediately for the zero limit.
  const h = fixture();
  h.arm(1); h.arm(0); h.c.resumeTimer();
  assert.deepEqual({ ...h.c.timerRun }, { running: false, endsAt: 0, remainingMs: 0, minutes: 0 });
});

test('S24-13: shipped gas timer arms and off match the freshly read raw VFS', () => {
  // EventMgr_setParam1 0x38860-0x38894: nonzero opcode22 minutes*60000
  // -> TimerOn; zero -> TimerOff. Raw mf/_FILE_M_17 and mf/_FILE_M_21
  // at VFS payload offsets 282440 and 297643 were re-read for this job.
  const maps = JSON.parse(readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8')).maps;
  for (const [mapId, chunkId, offset, minutes] of [
    [17, 14, 161, 10], [17, 26, 118, 5], [17, 27, 131, 5], [21, 7, 41, 0],
  ]) {
    const chunk = maps.find(m => m.id === mapId).functions.chunks.find(c => c.id === chunkId);
    const i = decodeFunctionChunk(Buffer.from(chunk.hex, 'hex')).find(i => i.offset === offset);
    assert.equal(i.opcode, 22);
    assert.deepEqual([...i.operands], [minutes]);
  }
});

for (const pack of [2, 3, 4, 5, 6]) {
  test(`S24-13: shared host pack ${pack} retains the complete legacy timer state`, () => {
    const h = fixture(pack);
    h.arm(10); h.advance(60000); h.c.pauseTimer(); h.advance(20000); h.arm(5);
    assert.equal(h.c.timerRemainingMs(), 300000);
    assert.deepEqual({ ...h.c.timerRun }, { running: true, minutes: 5,
      endsAt: h.now() + 300000, remainingMs: 300000 });
    h.advance(1000); h.c.pauseTimer();
    assert.deepEqual({ ...h.c.timerRun }, { running: false, minutes: 5,
      endsAt: h.now() + 299000, remainingMs: 299000 });
    h.c.resumeTimer(); h.advance(300000); h.c.pauseTimer();
    const overdue = { ...h.c.timerRun };
    h.c.resumeTimer();
    assert.deepEqual({ ...h.c.timerRun }, overdue, 'legacy zero remainder still refuses resume');
  });
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s24-v01-options-touch-commit.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s24-v01-options-touch-commit", async () => {
/**
 * S24-V01: the APK options screen has no OK touch control. Its only touch exit
 * is the cancel icon: OptionMenu_checkTouchPoint 0x5a814 ->
 * MainFrame_checkPointCancel 0x4dc94 sends key -16 -> OptionMenu_KeyPressed
 * 0x5b160 jump-table entry 0 (0x5b180) -> OptionMenu_SaveFile 0x5b0bc with the
 * live _iOptionSel, then MenuFrame_SetElementFunc 0x51ee4. The mounted
 * 'options back and commit' control (label/action options-back) is a real
 * pointer over that same zone, so a click there must keep the edits exactly
 * like the canvas touch. The cancel KEYS still restore _iOptBefSel
 * (Approved ROP1-B104).
 */

const PROFILE_KEY = 'roomofprey.profile';
const OPTIONS = '[data-menu="native-options-menu"]';

function idle(page) {
  return page.waitForFunction(() => {
    const st = globalThis.s08Menus?.state();
    return st && !st.busy && st.point === null;
  });
}

function settled(page) {
  return page.waitForFunction(() => !globalThis.s08Menus.state().busy);
}

function optionValues(page) {
  return page.evaluate(sel => [...globalThis.document.querySelectorAll(`${sel} button[data-row]`)]
    .map(button => Number(button.getAttribute('data-value'))), OPTIONS);
}

function storedOptions(page) {
  return page.evaluate(([key]) => {
    const raw = globalThis.localStorage.getItem(key);
    return raw ? JSON.parse(raw).options : null;
  }, [PROFILE_KEY]);
}

function centerOf(page, selector) {
  return page.evaluate(sel => {
    const button = globalThis.document.querySelector(sel);
    if (!button) return null;
    const rect = button.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  }, selector);
}

async function openOptionsFromMain(page) {
  await page.keyboard.press('5'); // main menu row 1 = 환경설정
  await page.waitForFunction(() => globalThis.s08Menus.state().secondary === 'options' && !globalThis.s08Menus.state().busy);
  await page.waitForFunction(sel => globalThis.document.querySelector(`${sel} button[data-row="0"]`), OPTIONS);
}

test('S24-V01: the mounted options-back pointer commits the edited values', async () => {
  await followupBrowser(async (page, errors) => {
    await page.waitForFunction(() => globalThis.s08Menus.state().screen === 'title' && !globalThis.s08Menus.state().busy);
    await page.keyboard.press('5');
    await page.waitForFunction(() => globalThis.s08Menus.state().title?.view === 'main' && !globalThis.s08Menus.state().busy);
    await page.keyboard.press('ArrowDown');
    await openOptionsFromMain(page);

    const entry = [5, 0, 0, 3, 0];
    assert.deepEqual(await optionValues(page), entry);
    assert.deepEqual(await storedOptions(page), entry);

    // Row taps are ordinary OptionMenu touch changes (each one already saves).
    // Row 0 is selected: tap cycles 5 -> 0. Rows 1 and 4: first tap selects,
    // second tap cycles 0 -> 1.
    for (const row of [0, 1, 1, 4, 4]) {
      const point = await centerOf(page, `${OPTIONS} button[data-row="${row}"]`);
      assert.ok(point, `option row ${row} control exists`);
      await page.mouse.click(point.x, point.y);
      await idle(page);
    }
    const edited = [0, 1, 0, 3, 1];
    assert.deepEqual(await optionValues(page), edited);
    assert.deepEqual(await storedOptions(page), edited);

    // MainFrame_checkPointCancel 0x4dc94 is the only touch exit; the mounted
    // options-back control is that same zone (option menu mounts no OK control).
    const back = await centerOf(page, `${OPTIONS} button[data-action="options-back"]`);
    assert.ok(back, 'options-back control exists');
    await page.mouse.click(back.x, back.y);
    await page.waitForFunction(() => globalThis.s08Menus.state().secondary === null && !globalThis.s08Menus.state().busy);
    assert.deepEqual(await storedOptions(page), edited, 'the cancel-icon touch stores the edited values');

    // Reopening shows the committed values, not the entry snapshot.
    await openOptionsFromMain(page);
    assert.deepEqual(await optionValues(page), edited);
    assert.deepEqual(await storedOptions(page), edited);

    // The cancel KEY (Escape -> -16) still restores the snapshot taken on open
    // (Approved ROP1-B104; unchanged).
    await page.keyboard.press('ArrowRight'); // 0 -> 5 on row 0
    await settled(page);
    assert.deepEqual(await optionValues(page), [5, 1, 0, 3, 1]);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => globalThis.s08Menus.state().secondary === null && !globalThis.s08Menus.state().busy);
    assert.deepEqual(await storedOptions(page), edited, 'the Escape key restores the opened snapshot');
    await openOptionsFromMain(page);
    assert.deepEqual(await optionValues(page), edited);

    assert.deepEqual(errors, []);
  }, { width: 393, height: 873 });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
