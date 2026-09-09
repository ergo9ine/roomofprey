/** S17-03 (round 2) — Staff-roll and game-over release frames charge play and chapter clocks.
 *
 * Native (libroomofprey2.arm32):
 *  - GameFrame_PlaytimePause @0x42f98 keeps pause flag GameFrame[0x38];
 *    arg 0 stamps start = MC_knlCurrentTime into [0x30] (@0x42fc8-0x42fcc),
 *    arg 1 folds _lPlayTime += now - start (@0x42fd4-0x42ff8).
 *  - EventMgr_Render @0x3fb08 resumes playtime when GameFrame[0x38] != 0
 *    (@0x3fb2c-0x3fb38 -> @0x3fccc-0x3fcd0).
 *  - Neither staff roll (EventMgr_loadStaff @0x3baa4, EventMgr_drawStaff
 *    @0x3b874, EventMgr_freeStaff @0x3b844) nor game-over release
 *    (GameFrame_drawGameOver @0x437c8, GameFrame_freeGameOver @0x43710) pauses
 *    playtime or the chapter timer, so the post-free resume frame
 *    (EventMgr_tickEvent / EventMgr_tickMovie @0x3df10 op26, @0x3dfd0 op15) is
 *    inside the running wall-clock span:
 *      * 681-frame staff roll + 682nd release/resume slice at 50 ms = 34,100 ms
 *        for both play time and chapter clock (not 34,050 ms).
 *      * 57 pre-modal + 2 modal + 1 dismiss + 61st release/resume slice at
 *        50 ms = 3,050 ms chapter clock (not 3,000 ms) and 3,000 ms play time
 *        (60 running slices, skipping only the modal-open PlaytimePause(1)
 *        resume edge at slice 58; SaveEndSwitch at slice 59 still writes 2,850 ms).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parse } from 'acorn';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { loadRoP2Scenario, decodeRoP2FunctionBytes } from '../src/game/rop2/scenario.js';
import { createRoP2CreditsAdapter } from '../src/ui/rop2/host/credits.js';
import { createRoP2GameOverAdapter } from '../src/ui/rop2/host/gameover.js';
import { createRoP2KeyLatch } from '../src/ui/rop2/keylatch.js';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';
import { layoutRoP2Text } from '../src/render/rop2/text.js';
import { rop2NativeKeyForBrowserKey, rop2KeyIntent } from '../src/ui/rop2/keys.js';

const contentJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/maps.json', import.meta.url), 'utf8'));
const manifestJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', import.meta.url), 'utf8'));
const appSrc = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

function spritePayload(name) {
  const entry = spritesJson.sprites.find((s) => s.name === name);
  assert.ok(entry?.payloadHex, `sprites.json payload ${name}`);
  return Uint8Array.from(entry.payloadHex.match(/../g), (h) => Number.parseInt(h, 16));
}

function childSizes(name) {
  const rec = manifestJson.records.find((r) => r.name === name);
  assert.ok(rec, `manifest record ${name}`);
  return rec.imageIds.map((id) => {
    const img = manifestJson.images.find((i) => i.id === id);
    return { width: img.width, height: img.height };
  });
}

const logoRec = parseSpriteRecord(spritePayload('s/SPR_GA_OV'), 's/SPR_GA_OV');
const glyphSizes = childSizes('i/IMG_GA_OV');

function makeCtx2d() {
  return {
    globalAlpha: 1,
    fillStyle: '',
    canvas: { width: 240, height: 400 },
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect() {},
    drawImage() {},
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }),
    putImageData() {},
  };
}

function makeTerminalAssets() {
  return {
    banks: { GOV: [{ width: 122, height: 162 }] },
    sprites: { GA_OV: logoRec },
    spriteImages: { GA_OV: glyphSizes.map((s) => ({ ...s, px: new Uint8ClampedArray(s.width * s.height * 4) })) },
    font: {
      font: { drawGlyph: () => 0 },
      layout: layoutRoP2Text,
      drawPage: () => 0,
    },
  };
}

function extractBody(source, name) {
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) found = node;
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  assert.ok(found, `${name} exists in src/app.js`);
  return source.slice(found.start, found.end);
}

test('S17-03 staff-roll 682nd release slice charges play-time and chapter clocks (34,100 ms at 50 ms)', () => {
  for (const driver of ['stepFrame', 'tick']) {
    let playMs = 0;
    let chapterMs = 0;
    let playAtFinish = null;
    let chapterAtFinish = null;
    const adapter = createRoP2CreditsAdapter({
      ctx: makeCtx2d(),
      gameTickMs: 50,
      content: () => contentJson,
      assets: () => makeTerminalAssets(),
      session: {
        creditsPlayFrame: (ms) => { playMs += ms; },
        creditsChapterFrame: (ms) => { chapterMs += ms; },
        creditsFinished: () => {
          playAtFinish = playMs;
          chapterAtFinish = chapterMs;
        },
      },
    });

    assert.equal(adapter.mount(), true);
    assert.equal(adapter.status().threshold, 681);

    let slices = 0;
    while (!adapter.status().free && slices < 800) {
      if (driver === 'stepFrame') adapter.stepFrame(50);
      else adapter.tick(50, 50);
      if (!adapter.status().free) adapter.paint();
      slices += 1;
    }

    assert.equal(slices, 682, `${driver}: 681 roll slices + 682nd release slice`);
    assert.equal(playMs, 34100, `${driver}: play clock includes 682nd release slice (34,100 ms)`);
    assert.equal(chapterMs, 34100, `${driver}: chapter clock includes 682nd release slice (34,100 ms)`);
    assert.equal(playAtFinish, 34100, `${driver}: creditsFinished sees release slice already accrued`);
    assert.equal(chapterAtFinish, 34100, `${driver}: creditsFinished sees chapter slice already accrued`);
  }
});

test('S17-03 game-over 61st release slice charges chapter (3,050 ms) and play (3,000 ms) clocks', () => {
  for (const [driver, periodMs] of [['stepFrame', 50], ['tick', 50], ['stepFrame', 142]]) {
    let playMs = 0;
    let chapterMs = 0;
    let savedPlayMs = null;
    let playAtResolve = null;
    let chapterAtResolve = null;
    const adapter = createRoP2GameOverAdapter({
      ctx: makeCtx2d(),
      gameTickMs: 50,
      gameplayCadence: () => periodMs,
      content: () => contentJson,
      assets: () => makeTerminalAssets(),
      session: {
        gameoverFlushEndings: () => { savedPlayMs = playMs; return true; },
        gameoverPlayFrame: (ms) => { playMs += ms; },
        gameoverChapterFrame: (ms) => { chapterMs += ms; },
        gameoverResolve: () => {
          playAtResolve = playMs;
          chapterAtResolve = chapterMs;
        },
        gameoverFinish: () => {},
      },
    });

    assert.equal(adapter.mount({ endingId: 11 }), true);

    // 57 pre-modal + 2 modal slices (58 saving, 59 saved).
    for (let i = 1; i <= 59; i += 1) {
      if (driver === 'stepFrame') adapter.stepFrame(periodMs, i & 1);
      else adapter.tick(periodMs, periodMs, i & 1);
      adapter.paint();
    }
    assert.equal(savedPlayMs, 57 * periodMs, 'SaveEndSwitch at slice 59 writes folded pre-modal playtime');
    assert.equal(adapter.dismiss(), true);

    // Slice 60: state 4 black frame staged + painted.
    if (driver === 'stepFrame') adapter.stepFrame(periodMs, 0);
    else adapter.tick(periodMs, periodMs, 0);
    assert.equal(adapter.paint().phase, 'dismiss');
    assert.equal(playAtResolve, null);

    // Slice 61: release/resume slice commits teardown and charges its interval.
    if (driver === 'stepFrame') adapter.stepFrame(periodMs, 1);
    else adapter.tick(periodMs, periodMs, 1);

    assert.equal(chapterMs, 61 * periodMs, `${driver}@${periodMs}ms: chapter accrues all 61 slices`);
    assert.equal(playMs, 60 * periodMs, `${driver}@${periodMs}ms: play accrues 60 running slices incl. release`);
    assert.equal(chapterAtResolve, 61 * periodMs, `${driver}@${periodMs}ms: gameoverResolve sees release chapter charge`);
    assert.equal(playAtResolve, 60 * periodMs, `${driver}@${periodMs}ms: gameoverResolve sees release play charge`);
  }
});

test('S17-03 real rop2GameSlice charges release slice on shipped credits (scene 120) and gameover (scene 5)', () => {
  const scenario = loadRoP2Scenario(mapsJson);
  const vmMaps = [...scenario.byScene.values()].map((s) => ({
    ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings,
  }));
  const imgDims = new Map(Array.from({ length: 150 }, (_, i) => [i, { w: 275, h: 206 }]));

  const ensureGoBody = extractBody(appSrc, 'ensureRoP2GameOverMount');
  const ensureCrBody = extractBody(appSrc, 'ensureRoP2CreditsMount');
  const sliceBody = extractBody(appSrc, 'rop2GameSlice');

  function makeSliceHarness(session) {
    let sliceMs = 50;
    const canvas = { dataset: {} };
    const rop2KeyLatch = createRoP2KeyLatch();
    const rop2Host = {
      title: { tick() {} },
      select: { tick() {} },
      acquisition: { tick() {} },
      gameover: null,
      credits: null,
      audio: { noteGesture() {}, handle() {} },
    };
    const rop2Session = {
      gameoverId: () => (session.wait === 'gameover' ? session.pendingRequest?.id ?? null : null),
      gameoverFlushEndings: () => true,
      gameoverPlayFrame: (ms) => session.accruePlayTime(ms),
      gameoverChapterFrame: (ms) => session.accrueChapterTime(ms),
      gameoverStepMainFrame: () => session.stepMainFrame(),
      gameoverFrameCount: () => session.gameFrameCount | 0,
      gameoverResolve: () => session.resolveGameOver(),
      gameoverFinish: () => { rop2Host.gameover.unmount(); },
      creditsPlayFrame: (ms) => session.accruePlayTime(ms),
      creditsChapterFrame: (ms) => session.accrueChapterTime(ms),
      creditsFinished: () => session.resolveCredits(),
    };
    rop2Host.gameover = createRoP2GameOverAdapter({
      ctx: makeCtx2d(),
      content: () => contentJson,
      assets: () => makeTerminalAssets(),
      gameplayCadence: () => sliceMs,
      session: rop2Session,
    });
    rop2Host.credits = createRoP2CreditsAdapter({
      ctx: makeCtx2d(),
      content: () => contentJson,
      assets: () => makeTerminalAssets(),
      gameplayCadence: () => sliceMs,
      session: rop2Session,
    });
    const runSlice = new Function(
      'rop2', 'rop2Session', 'rop2Host', 'rop2KeyLatch', 'canvas',
      'getRoP2FrameSliceMs', 'rop2NativeKeyForBrowserKey', 'rop2KeyIntent',
      `
      let rop2GameStarted = true;
      let rop2SessionTickedThisSlice = false;
      let rop2WorldSaveStep = 0;
      let rop2CollSaveStep = 0;
      let rop2Mini = null;
      let rop2RouteBusy = false;
      let rop2ScenePaintInFlight = false;
      let rop2FirstDrawPending = false;
      let rop2WorldNav = null;
      let rop2WorldNavPublished = '';
      let rop2WorldOkDue = false;
      let rop2OptOverlay = null;
      let rop2MenuAnimPending = false;
      const ROP2_DRAW_BACK = {};
      const rop2Menu = { isOpen: () => false };
      const rop2Qm = { open: false };
      const rop2CollectionHub = { tick() {} };
      function rop2EventTouchFrameHead() {}
      function rop2VmFn(name) { return rop2.session[name]; }
      function installRoP2DefaultFrameRate() {}
      function rop2WorldNavStale() { return false; }
      function rop2PollRoomTimerAfterInput() { return false; }
      function rop2DrawBackStep() {}
      function drainRoP2Audio() {}
      function syncRoP2SurfaceTransitions() {}
      function rop2FinishWorldDispatchJournal() {}
      function rop2WorldSaveAdvance() {}
      function rop2CollectionSaveAdvance() {}
      function rop2ConsumeMenuHandoff() { return false; }
      function rop2GameFrameKeyProcFrame() {}
      function rop2ReplayLatchedWorldOk() {}
      ${ensureGoBody}
      ${ensureCrBody}
      ${sliceBody}
      return (ms) => rop2GameSlice(ms);
      `,
    )(
      { session, advanceRoomTick: () => false },
      rop2Session,
      rop2Host,
      rop2KeyLatch,
      canvas,
      () => sliceMs,
      rop2NativeKeyForBrowserKey,
      rop2KeyIntent,
    );
    return {
      rop2Host,
      setSliceMs: (ms) => { sliceMs = ms; },
      stepAndPaint: (ms = sliceMs) => {
        runSlice(ms);
        const go = rop2Host.gameover.status();
        if (go.mounted && go.running) rop2Host.gameover.paint();
        const cr = rop2Host.credits.status();
        if (cr.mounted && cr.running) rop2Host.credits.paint();
      },
    };
  }

  // 1) Shipped scene 120 chunk 1: op26 -> op10(40) -> text -> op70(12) -> op24
  {
    const session = new RoP2GameSession({
      maps: vmMaps, sprites: [], imageDimensions: imgDims, gamePack: ROP2_PACK, clearCount: 0,
    });
    session.loadMap(120);
    const chunk1 = scenario.byScene.get(120).functions.chunks.find((c) => c.id === 1);
    const ins = decodeRoP2FunctionBytes(Uint8Array.from(Buffer.from(chunk1.hex, 'hex')));
    const op26Idx = ins.findIndex((op) => op.opcode === 26);
    assert.ok(op26Idx >= 0, 'scene 120 chunk 1 contains op26');
    session.wait = null;
    session.funcQueue = [{ id: 1, pc: op26Idx, instructions: ins }];
    session.game.playTimeMs = 0;
    session.game.timer2.loaded = true;
    session.game.timer2.limitMs = 600000;
    session.game.timer2.elapsedMs = 0;
    session.game.timer2.paused = false;

    const h = makeSliceHarness(session);
    let slices = 0;
    while (!h.rop2Host.credits.status().free && slices < 800) {
      h.stepAndPaint(50);
      slices += 1;
    }
    assert.equal(slices, 682);
    assert.equal(session.wait, 'delay', 'resumed scene 120 script entered op10(40) delay');
    assert.equal(session.game.playTimeMs, 34100, 'scene 120 credits release slice accrued into playTimeMs');
    assert.equal(session.game.timer2.elapsedMs, 34100, 'scene 120 credits release slice accrued into chapter timer');
  }

  // 2) Shipped scene 5 chunk 3: op15(11) -> op24
  {
    const session = new RoP2GameSession({
      maps: vmMaps, sprites: [], imageDimensions: imgDims, gamePack: ROP2_PACK, clearCount: 0,
    });
    session.loadMap(5);
    const chunk3 = scenario.byScene.get(5).functions.chunks.find((c) => c.id === 3);
    const ins = decodeRoP2FunctionBytes(Uint8Array.from(Buffer.from(chunk3.hex, 'hex')));
    session.wait = null;
    session.funcQueue = [{ id: 3, pc: 44, instructions: ins }];
    session.game.playTimeMs = 0;
    session.game.timer2.loaded = true;
    session.game.timer2.limitMs = 600000;
    session.game.timer2.elapsedMs = 0;
    session.game.timer2.paused = false;

    const h = makeSliceHarness(session);
    for (let i = 1; i <= 59; i += 1) h.stepAndPaint(50);
    assert.equal(h.rop2Host.gameover.dismiss(), true);
    h.stepAndPaint(50); // slice 60: black frame
    h.stepAndPaint(50); // slice 61: release/resume slice -> resolves gameover
    assert.equal(session.game.timer2.elapsedMs, 3050, 'scene 5 gameover release slice accrued into chapter timer (3,050 ms)');
    assert.equal(session.game.playTimeMs, 3000, 'scene 5 gameover release slice accrued into playTimeMs (3,000 ms)');
  }
});
