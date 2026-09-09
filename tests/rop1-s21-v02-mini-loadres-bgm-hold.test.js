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
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import * as registry from '../src/game/registry.js';
import { isRoomIdle } from '../src/game/player-actions.js';
import { loadManifest } from '../src/resources/assets.js';
import { INITIAL_BG_RESOLUTION } from '../src/resources/maps.js';
import { QUICK_SLOT, fingerprintOf, saveGame, slotKey } from '../src/storage/saves.js';
import { MiniGameSession } from '../src/minigames/index.js';
import { mountMiniGame } from '../src/minigames/view.js';
import { appBrowser } from './helpers/s21-app-browser.js';

const manifestJson = JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'),
);
const mapsJson = JSON.parse(
  fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'),
);
const spritesJson = JSON.parse(
  fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'),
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
