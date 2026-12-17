/**
 * Wave-0 session/router structural pins:
 *  - `ROP5_TITLE_ROUTER_ASSETS` (the null stub that blanked every title
 *    overlay) is deleted, not shimmed.
 *  - Title router paint resolves real sprites through ONE session art mount
 *    shared with router prefetch and the play loop's `art` adapter.
 *  - `publishPlayDataset` / Escape keep `dataset.rop5RouterStack` and
 *    `dataset.rop5Popup` synced in Play mode, and Escape repaints at once.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import * as titleRouter from '../../../src/packs/rop5/host/title-router.js';
import {
  createRoP5SessionArtMount,
  createSessionRouterAssets,
  publishPlayDataset,
  runEscapeKey,
  syncRouterDataset,
} from '../../../src/packs/rop5/host/session.js';
import {
  ROP5_FORM_HYDRATION,
  createRoP5SessionTreePainter,
  paintRoP5RouterStack,
} from '../../../src/packs/rop5/render/form-paint.js';
import { createRoP5ArtMount } from '../../../src/packs/rop5/resources/mount.js';
import { createRop5AssetLoader } from '../../../src/packs/rop5/resources/assets.js';
import { bootRoP5Host, diskFetchBytes, diskFetchJson } from '../../helpers/rop5-host-fixture.js';

const SURFACE = Object.freeze({ width: 960, height: 640 });

function recordingCtx() {
  const draws = [];
  const ctx = {
    canvas: { width: 960, height: 640 },
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    font: '',
    textAlign: '',
    textBaseline: '',
    globalAlpha: 1,
    save() {},
    restore() {},
    setTransform() {},
    translate() {},
    scale() {},
    rotate() {},
    beginPath() {},
    rect() {},
    clip() {},
    fillRect() {},
    strokeRect() {},
    fillText() {},
    strokeText() {},
    measureText(text) {
      return { width: Array.from(String(text)).length * 9 };
    },
    drawImage(...args) {
      draws.push(args);
    },
  };
  return { ctx, draws };
}

function hiddenSprite(setNo, dataIdx, rect = {}) {
  return {
    kind: 3,
    idWord: 0x8001,
    x: rect.x ?? 0,
    y: rect.y ?? 0,
    w: rect.w ?? 100,
    h: rect.h ?? 100,
    children: [],
    tail: { spriteSetId: setNo, spriteIndex: dataIdx },
  };
}

function container(children, hidden = true) {
  return {
    kind: 8,
    idWord: hidden ? 0x8001 : 0x0001,
    x: 0,
    y: 0,
    w: 960,
    h: 640,
    children,
    tail: { UNKNOWN_HEAD_S8: 0x11, UNKNOWN_HEAD_U16B: 0, UNKNOWN_HEAD_U16C: 0 },
  };
}

function syntheticForm(formId, children) {
  return { formId, header: { w: 960, h: 640 }, children };
}

function fakeRouter({ stack = [], forms = {}, rows = {} } = {}) {
  return {
    stackOf: () => stack.map((frame) => ({ ...frame })),
    formOf: (formId) => forms[formId] ?? null,
    rowsOf: (screen) => rows[screen] ?? [],
    vmViewOf: () => null,
    frameInfoOf: () => null,
    popupStateOf: () => null,
    pressedPanelOf: () => null,
    optionStateOf: () => null,
  };
}

/** Minimal session state able to host the canonical art mount. */
async function makeArtState(fetchBytes5 = diskFetchBytes) {
  const manifest = await diskFetchJson('manifest.json');
  const assets = createRop5AssetLoader({
    fetchBytes: diskFetchBytes,
    fetchJson: diskFetchJson,
    manifest,
  });
  const state = {
    ports: {
      surface: {
        createDrawable: (spec) => ({ stub: 'drawable', key: spec.key, w: spec.w, h: spec.h }),
      },
    },
    assets,
    router: null,
    canvas: { dataset: {} },
    disposed: false,
    boot: null,
    isCurrent: () => true,
  };
  const mount = createRoP5SessionArtMount(state, fetchBytes5);
  return { state, mount, assets: createSessionRouterAssets(state) };
}

/* ------------------------- stub deletion --------------------------------- */

test('ROP5_TITLE_ROUTER_ASSETS is deleted from title-router (no shim left)', async () => {
  const mod = await import('../../../src/packs/rop5/host/title-router.js');
  assert.equal('ROP5_TITLE_ROUTER_ASSETS' in mod, false);
  assert.equal('ROP5_TITLE_ROUTER_ASSETS' in titleRouter, false);
});

/* --------------------- shared art mount adapter --------------------------- */

test('session art mount resolves real spriteSet/imageAt and fetches each set once', async () => {
  let spriteFetches = 0;
  const countingFetch = async (rel) => {
    if (rel === 'blobs/sprite.png/1_21.bin') spriteFetches += 1;
    return diskFetchBytes(rel);
  };
  const { state, mount, assets } = await makeArtState(countingFetch);
  try {
    assert.ok(mount, 'one canonical mount created');
    assert.equal(state.artMount, mount);
    assert.equal(createRoP5SessionArtMount(state, countingFetch), mount, 'second call reuses the same mount');

    assets.requestSet(21);
    assert.equal(assets.spriteSet(21)?.spriteDatas?.length, 0, 'pending set reads as the empty ART_NONE stand-in');
    await mount.drain();
    const parsed = assets.spriteSet(21);
    assert.ok(parsed && Array.isArray(parsed.spriteDatas) && parsed.spriteDatas.length > 0,
      'spriteSet resolves the real parsed set');
    assert.equal(assets.spriteSet(21), parsed, 'same cached object on every lookup');

    const imgSet = parsed.header.imageSetNo;
    assert.ok(Number.isInteger(imgSet) && imgSet >= 0, 'header names its image set');
    assert.equal(assets.imageAt(imgSet, 0), null, 'image pending returns null, never a stub');
    await mount.drain();
    const entry = assets.imageAt(imgSet, 0);
    assert.ok(entry && entry.w > 0 && entry.h > 0 && entry.drawable, 'imageAt resolves a decoded image');
    assert.deepEqual(assets.imageSize(21, 0), { w: entry.w, h: entry.h });

    // Boot wraps `art` in a second mount (`createRoP5ArtMount(rt.art)` in
    // boot.js): sharing the session mount as `art` must not refetch bytes.
    const playMount = createRoP5ArtMount(mount);
    try {
      playMount.spriteSet(21);
      await playMount.drain();
      assert.equal(spriteFetches, 1, 'title + play share exactly one fetch of set 21');
      assert.ok(playMount.parsed(21)?.spriteDatas?.length > 0, 'play mount parses the shared bytes');
    } finally {
      playMount.dispose();
    }
  } finally {
    mount.dispose();
  }
});

test('title router painting draws real sprites through the shared adapter', async () => {
  const { mount, assets } = await makeArtState();
  try {
    const form = syntheticForm(13, [
      container([
        hiddenSprite(21, 23, { w: 1280, h: 800 }),
        hiddenSprite(18, 16, { w: 140, h: 140 }),
      ]),
    ]);
    const router = fakeRouter({ stack: [{ screen: 'menu', formId: 13 }], forms: { 13: form } });
    assets.requestSet(21);
    assets.requestSet(18);
    await mount.drain();

    const real = recordingCtx();
    titleRouter.paintRoP5TitleRouterStack(real.ctx, router, assets, { surface: SURFACE });
    // Wave 2: the native SystemMenu painter owns the page, so the pending-image
    // first paint truthfully reports 0; the session repaint-on-load hook
    // repaints after drain — mirror it here.
    await mount.drain();
    const repainted = recordingCtx();
    const painted = titleRouter.paintRoP5TitleRouterStack(repainted.ctx, router, assets, { surface: SURFACE });
    assert.ok(painted > 0, 'router stack painted once sprite images landed');
    assert.ok(repainted.draws.length > 0, 'real sprite blits landed after image decode (not wireframe-only)');

    const viaMount = recordingCtx();
    paintRoP5RouterStack(viaMount.ctx, router, null, { surface: SURFACE, artMount: mount });
    assert.ok(viaMount.draws.length > 0, 'opts.artMount resolves the same real sprites');

    const blank = recordingCtx();
    titleRouter.paintRoP5TitleRouterStack(blank.ctx, router, null, { surface: SURFACE });
    // Wave 2: with no rows and no assets the native SystemMenu painter has
    // nothing to draw (its backdrop sprite would cover in the real session);
    // the headless button-plate fallback needs rows (pinned by P5-UI-11).
    assert.equal(blank.draws.length, 0, 'null assets draws no sprites (legacy test path)');
  } finally {
    mount.dispose();
  }
});

test('session tree painter prefetch warms the shared art mount and reports landing', async () => {
  const { mount } = await makeArtState();
  try {
    let landings = 0;
    const painter = createRoP5SessionTreePainter({
      artMount: mount,
      onLoad: () => { landings += 1; },
    });
    assert.equal(painter.artMount, mount);
    const form = syntheticForm(13, [container([hiddenSprite(21, 23, { w: 1280, h: 800 })])]);
    const result = await painter.prefetchForm(form, {
      surface: SURFACE,
      hydration: ROP5_FORM_HYDRATION[13],
    });
    assert.ok(mount.parsed(21)?.spriteDatas?.length > 0, 'prefetch decoded set 21 into the session mount');
    assert.ok(landings >= 1, 'onLoad fired so the session can repaint');
    assert.ok(painter.assets.spriteSet(21)?.spriteDatas?.length > 0, 'painter assets share the mount cache');
    assert.equal(result.ready, true);
  } finally {
    mount.dispose();
  }
});

/* ------------------- play dataset + Escape sync --------------------------- */

function datasetState(stackRef) {
  return {
    canvas: { dataset: { rop5RouterStack: 'route', rop5Popup: 'none' } },
    router: { stackOf: () => stackRef.stack.map((screen) => ({ screen })) },
    play: null,
    notify: () => {},
    audioCtrl: null,
  };
}

test('publishPlayDataset syncs rop5RouterStack and rop5Popup in Play mode', () => {
  const stackRef = { stack: ['route'] };
  const state = datasetState(stackRef);
  const frame = { phase: 'scene', block: 7, waits: [], text: '', frames: 1, painted: 1, screens: [] };

  publishPlayDataset(state, frame);
  assert.equal(state.canvas.dataset.rop5RouterStack, 'route');

  stackRef.stack = ['gameMenu', 'options'];
  publishPlayDataset(state, frame);
  assert.equal(state.canvas.dataset.rop5RouterStack, 'gameMenu>options');
  assert.equal(state.canvas.dataset.rop5Popup, 'none');

  stackRef.stack = ['gameMenu', 'confirm'];
  publishPlayDataset(state, frame);
  assert.equal(state.canvas.dataset.rop5RouterStack, 'gameMenu>confirm');
  assert.equal(state.canvas.dataset.rop5Popup, 'confirm', 'confirm popup mirrored in Play mode');

  stackRef.stack = ['collection', 'popupInfo'];
  publishPlayDataset(state, frame);
  assert.equal(state.canvas.dataset.rop5Popup, 'popupInfo', 'CommonPopup-adjacent info popup mirrored');

  stackRef.stack = [];
  publishPlayDataset(state, frame);
  assert.equal(state.canvas.dataset.rop5RouterStack, 'none', 'closed stack clears the frozen route value');
  assert.equal(state.canvas.dataset.rop5Popup, 'none');

  stackRef.stack = ['worldmap'];
  syncRouterDataset(state);
  assert.equal(state.canvas.dataset.rop5RouterStack, 'worldmap');
});

test('Escape in Play syncs the dataset and repaints immediately (close and open)', () => {
  const stackRef = { stack: ['gameMenu'] };
  let repaints = 0;
  const state = {
    canvas: { dataset: { rop5RouterStack: 'route', rop5Popup: 'none', rop5FormState: 'open' } },
    hidden: false,
    disposed: false,
    isCurrent: () => true,
    shell: null,
    audioCtrl: null,
    notify: () => {},
    boot: { suspendedOf: () => false, formIdOf: () => 1 },
    play: {
      phaseOf: () => 'scene',
      backlogOpenOf: () => false,
      paintFrame: () => {
        repaints += 1;
        return { phase: 'scene', block: 1, waits: [], text: '', frames: 1, painted: 1, screens: [] };
      },
      openGameMenu: () => { stackRef.stack = ['gameMenu']; },
    },
    router: {
      stackOf: () => stackRef.stack.map((screen) => ({ screen })),
      escape: () => {
        if (stackRef.stack.length === 0) return { handled: false };
        stackRef.stack.pop();
        return { handled: true };
      },
    },
    ports: { input: { isPlainEscape: (event) => event?.key === 'Escape' } },
  };
  const event = { key: 'Escape', preventDefault() {} };

  assert.equal(runEscapeKey(state, event), true);
  assert.equal(repaints, 1, 'Escape repaints the play frame immediately');
  assert.equal(state.canvas.dataset.rop5RouterStack, 'none', 'dataset synced after router escape');
  assert.equal(state.canvas.dataset.rop5Popup, 'none');

  assert.equal(runEscapeKey(state, event), true, 'second Escape opens the GameMenu in Play');
  assert.equal(repaints, 2, 'GameMenu open repaints immediately');
  assert.equal(state.canvas.dataset.rop5RouterStack, 'gameMenu');
});

test('booted session paints the title confirm through the shared mount and syncs datasets', async () => {
  const { runtime, mock, handle } = await bootRoP5Host();
  try {
    const canvas = mock.canvas;
    // Wave 2: bootSession lands in State 1 (Logo); skip it into Title first.
    assert.equal(canvas.dataset.rop5State, 'logo', 'boot lands on the Logo state');
    assert.equal(canvas.dataset.rop5Form, 'logo');
    handle.logo().skip(true);
    handle.frame();
    assert.equal(canvas.dataset.rop5State, 'title');
    assert.equal(canvas.dataset.rop5RouterStack, 'none', 'boot step publishes the empty router stack');
    const router = handle.router();
    assert.ok(router, 'router mounted');
    const opened = router.open('confirm', {
      model: { callback: 'ExitToSelector', textRow: 279, sub: 2, tables: handle.boot().tables },
    });
    assert.equal(opened.opened, true);
    handle.frame();
    await new Promise((resolve) => { setTimeout(resolve, 30); });
    handle.frame();
    assert.equal(canvas.dataset.rop5RouterStack, 'confirm');
    assert.equal(canvas.dataset.rop5Popup, 'confirm');
    assert.equal(canvas.dataset.rop5Paint, 'painted', 'title frame + router layer painted');
  } finally {
    runtime.dispose();
    mock.dispose();
  }
});

test('Escape on the title lane syncs the dataset and repaints the title frame', () => {
  const stackRef = { stack: ['confirm'] };
  let titlePaints = 0;
  const state = {
    canvas: { dataset: { rop5RouterStack: 'confirm', rop5Popup: 'confirm', rop5FormState: 'open' } },
    hidden: false,
    disposed: false,
    isCurrent: () => true,
    shell: null,
    audioCtrl: null,
    notify: () => {},
    hoverReg: null,
    boot: {
      suspendedOf: () => false,
      formIdOf: () => 44,
      paintFrame: () => { titlePaints += 1; return { painted: true }; },
      ctx2dOf: () => null,
      tables: null,
    },
    play: { phaseOf: () => 'menu', backlogOpenOf: () => false },
    router: {
      stackOf: () => stackRef.stack.map((screen) => ({ screen })),
      escape: () => { stackRef.stack.pop(); return { handled: true }; },
    },
    ports: { input: { isPlainEscape: (event) => event?.key === 'Escape' } },
  };
  assert.equal(runEscapeKey(state, { key: 'Escape', preventDefault() {} }), true);
  assert.equal(titlePaints, 1, 'title frame repainted on Escape');
  assert.equal(state.canvas.dataset.rop5RouterStack, 'none');
  assert.equal(state.canvas.dataset.rop5Popup, 'none', 'closed confirm clears the popup dataset');
});
