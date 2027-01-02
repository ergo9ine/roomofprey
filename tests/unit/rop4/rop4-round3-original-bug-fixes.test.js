/**
 * Round-3 Pack 4 regression suite: verifies all Round-3 RoP4PatchPolicy behavioral
 * fixes (`ROP4-B03`/`B04`/`B06` extensions and `ROP4-B07..ROP4-B33`) in both
 * `'strict-original'` (`onPatchFired` 0 events) and `'patched'` modes, plus all
 * unconditional Round-3 porting fixes.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { ROP4_PACK } from '../../../src/game/registry.js';
import { Battle4, C as BT_C } from '../../../src/packs/rop4/application/battle.js';
import { checkCollectBonus4 } from '../../../src/packs/rop4/domain/bonus.js';
import {
  createClock4, insTimerInit, insTimerOn, insTimerPause, procInsTimer, timerInit, timerOn, timerPause,
} from '../../../src/packs/rop4/domain/clock.js';
import { createCollectGame, ROP4_CSV_ENDINGS, ROP4_CSV_KEYWORDS } from '../../../src/packs/rop4/application/collection.js';
import { emptyCommonLanes4, getBit4, set2Bit4, setBit4 } from '../../../src/packs/rop4/domain/common-record.js';
import { drawEffect4 } from '../../../src/packs/rop4/domain/cursor-frame.js';
import { CUR4, createCursorBlock4, cw8 } from '../../../src/packs/rop4/domain/cursor-move.js';
import { createEvtFx4, evtPToneOps4, evtSetPTone4, evtSetSTone4 } from '../../../src/packs/rop4/domain/event-effects.js';
import { render as renderBlockPuzzle } from '../../../src/packs/rop4/domain/minigames/block-puzzle.js';
import { inputChar as inputKeyPadChar } from '../../../src/packs/rop4/domain/minigames/keypad.js';
import { touch as touchLock } from '../../../src/packs/rop4/domain/minigames/lock.js';
import { Mem } from '../../../src/packs/rop4/domain/minigames/memory.js';
import { touch as touchMicroscope } from '../../../src/packs/rop4/domain/minigames/microscope.js';
import { process as processSynchro, touch as touchSynchro } from '../../../src/packs/rop4/domain/minigames/synchro.js';
import { createRoP4PatchPolicy, ROP4_BEHAVIORAL_PATCH_IDS, ROP4_PATCH_CATALOG } from '../../../src/packs/rop4/domain/patches/policy.js';
import { decodeRoP4Function } from '../../../src/packs/rop4/domain/scenario.js';
import { Qte4 } from '../../../src/packs/rop4/application/qte.js';
import { createRoP4CameraFx, setSwitchProfile4 } from '../../../src/packs/rop4/domain/state.js';
import { createTextBox, keyPressedInTextBox } from '../../../src/packs/rop4/domain/textbox.js';
import { RoP4GameSession } from '../../../src/packs/rop4/application/vm.js';
import { eyeScreenPos } from '../../../src/packs/rop4/presentation/render/effect-sprites.js';
import { getNextLenEvent } from '../../../src/packs/rop4/domain/efont-metrics.js';
import { paintRoP4GameOverFrame, resolveRoP4GameOverFrame } from '../../../src/packs/rop4/presentation/render/game-over.js';
import { change255Alpha4, drawMap4 } from '../../../src/packs/rop4/presentation/render/map-draw.js';
import { createMxFont } from '../../../src/packs/rop4/presentation/render/mx-text.js';
import { expandStagedChild } from '../../../src/packs/rop4/presentation/render/images.js';
import { parseRoP4SpriteDef } from '../../../src/packs/rop4/presentation/render/sprite-def.js';
import { buildRoP4TimerHud, paintRoP4TimerHud } from '../../../src/packs/rop4/presentation/render/timer-hud.js';
import { createRoP4AudioPlayer } from '../../../src/packs/rop4/presentation/ui/audio-host.js';
import { EpisodeBuy4 } from '../../../src/packs/rop4/presentation/ui/episode-buy.js';
import { EventMgrUi } from '../../../src/packs/rop4/presentation/ui/event-manager.js';
import { createEventPresenter } from '../../../src/packs/rop4/presentation/ui/event-presenter.js';
import { createFaceMachine } from '../../../src/packs/rop4/presentation/ui/face-machine.js';
import { createFrameHost } from '../../../src/packs/rop4/presentation/ui/frame-controller.js';
import { BuyCollection } from '../../../src/packs/rop4/presentation/ui/frames/buy-collection.js';
import { CharMenu } from '../../../src/packs/rop4/presentation/ui/frames/character-menu.js';
import { CollectDetail } from '../../../src/packs/rop4/presentation/ui/frames/collection-detail.js';
import { ColEnd } from '../../../src/packs/rop4/presentation/ui/frames/ending-collection.js';
import { GameStart } from '../../../src/packs/rop4/presentation/ui/frames/game-start.js';
import { Inventory } from '../../../src/packs/rop4/presentation/ui/frames/inventory.js';
import { Keyword } from '../../../src/packs/rop4/presentation/ui/frames/keyword.js';
import { MiniMap } from '../../../src/packs/rop4/presentation/ui/frames/minimap.js';
import { Mission } from '../../../src/packs/rop4/presentation/ui/frames/mission.js';
import { NewLoad } from '../../../src/packs/rop4/presentation/ui/frames/new-load.js';
import { ProfileBase } from '../../../src/packs/rop4/presentation/ui/frames/profile-base.js';
import { SelSaveSlotFrame, SS_SCENE } from '../../../src/packs/rop4/presentation/ui/frames/save-slot-select.js';
import { Timeline } from '../../../src/packs/rop4/presentation/ui/frames/timeline.js';
import { frontLabel, touchPoint } from '../../../src/packs/rop4/presentation/ui/front-mount.js';
import { createMinigamePresenter } from '../../../src/packs/rop4/presentation/ui/minigame.js';
import { createQteHost } from '../../../src/packs/rop4/presentation/ui/qte-controller.js';
import { rop4QuickSaveShouldBumpCounter } from '../../../src/packs/rop4/presentation/ui/quick-save.js';
import { createRouteHost } from '../../../src/packs/rop4/presentation/ui/route-controller.js';
import { container, nodeAssets, ROOT } from '../../helpers/rop4-ui-assets.js';
import { makeHost } from '../../helpers/rop4-ui-host.js';

function mkPolicies() {
  const fired = [];
  const strict = createRoP4PatchPolicy('strict-original', null, { onPatchFired: (e) => fired.push(e) });
  const patched = createRoP4PatchPolicy('patched', null, { onPatchFired: (e) => fired.push(e) });
  return { fired, strict, patched, reset: () => { fired.length = 0; } };
}

function makeFakeGfx() {
  const calls = [];
  const noop = () => {};
  return {
    width: 400,
    height: 240,
    calls,
    setColor: noop,
    setOutColor: noop,
    fillRect: (...a) => calls.push(['fillRect', ...a]),
    fillRectBlend: (...a) => calls.push(['fillRectBlend', ...a]),
    drawImage: noop,
    drawEffectClip: (...a) => calls.push(['drawEffectClip', ...a]),
    drawEffect: noop,
  };
}

function makeFetchJsonFromPublic() {
  return async (relPath) => {
    const clean = relPath.replace(/^\/+/, '');
    return JSON.parse(fs.readFileSync(path.join(ROOT, 'public', clean), 'utf8'));
  };
}

test('ROP4-B03/B04/B06 Round-3 extensions: Keyword category tabs, ColEnd/CollectDetail(8), eyeScreenPos alt arm', () => {
  const { fired, strict, patched, reset } = mkPolicies();
  // ROP4-B03 category tabs (tab 0..2, f0a === 0)
  for (const [policy, expectStrict] of [[strict, true], [patched, false]]) {
    reset();
    const host = makeHost({ patchPolicy: policy });
    host.cGVar.f0a = 0;
    const kw = new Keyword({
      ...host,
      patchPolicy: policy,
      cGVar: host.cGVar,
      strings: { get: () => [0x3f] },
      game: { keywordIdAt: () => 5, getSwitchKeyword: () => 0, keywordRow: () => ({ subject: [0x41] }) },
    }, 7);
    kw.tab = 1;
    let leaked = 0;
    kw.kwSetCategoryTabKeyInfo(0, (n) => [0x30 + n], () => { leaked += 1; });
    if (expectStrict) {
      assert.deepEqual([kw.known, leaked, fired.length], [1, 1, 0]);
    } else {
      assert.deepEqual([kw.known, leaked], [0, 0]);
      assert.deepEqual(kw.buf8c, [0x36]);
      assert.ok(fired.some((e) => e.id === 'ROP4-B03' && e.site === 'keyword.categoryTabMask'));
    }
  }
  // ROP4-B04 ColEnd & CollectDetail(8) locked ending mask
  for (const [policy, expectStrict] of [[strict, true], [patched, false]]) {
    reset();
    const base = makeHost({ patchPolicy: policy });
    const ceHost = {
      ...base,
      patchPolicy: policy,
      game: { ...base.game, getSwitchEnd: () => 0 },
      services: { csvRows: { ending: () => ({ title: [0x45, 0x4e], b1: 0, desc: [0x44], scene: -1 }), charName: () => [0x43] } },
    };
    const ce = new ColEnd(ceHost, 8);
    ce.count = 1;
    ce.list = [2];
    ce.ceSetMissionInfo(0);
    const cdHost = { ...ceHost, strings: { get: () => [0x3f] }, ui: { sceneIndex: () => 6 } };
    const cd = new CollectDetail(cdHost, 6);
    cd.count = 1;
    cd.ref = () => ({ list: [2], menu: { getCurSel: () => 0 } });
    cd.pdSetInfo(8, 0);
    if (expectStrict) {
      assert.deepEqual([ce.known, fired.length], [1, 0]);
      assert.deepEqual(ce.titleText, [0x45, 0x4e]);
      assert.deepEqual(cd.line, [0x43]);
    } else {
      assert.equal(ce.known, 0);
      assert.equal(ce.titleText.length, 0);
      assert.deepEqual(cd.title, []);
      assert.equal(cd.line, null);
      assert.ok(fired.some((e) => e.id === 'ROP4-B04' && e.site === 'colEnd.lockedEndingMask'));
      assert.ok(fired.some((e) => e.id === 'ROP4-B04' && e.site === 'collectDetail.lockedEndingMask'));
    }
  }
  // ROP4-B06 effect-sprites eyeScreenPos alt arm
  reset();
  const rect = { d2: 10, d4: 20, d6: 300, d8: 200, match140: 1 };
  assert.deepEqual(eyeScreenPos(rect, { patchPolicy: strict }), { x: 10 + 0x69, y: 10 + 0x36 + (300 >> 1), arm: 'alt' });
  assert.equal(fired.length, 0);
  assert.deepEqual(eyeScreenPos(rect, { patchPolicy: patched }), { x: 10 + 0x69, y: 20 + 0x11 + (200 >> 1), arm: 'alt' });
  assert.ok(fired.some((e) => e.id === 'ROP4-B06' && e.site === 'effect-sprites.eyeScreenPos'));
});

test('ROP4-B07..ROP4-B11: pTone P_MODE, switchEventOob, cursor drawEffect dir, efont lookEscapeLen, route f21c', () => {
  const { fired, strict, patched, reset } = mkPolicies();
  // ROP4-B07
  const fx = createEvtFx4();
  evtSetPTone4(fx, 0, 1, 0xff112233, 50, 50, 2);
  evtSetSTone4(fx, 0, 1, 0xff000000, 50, 50, 5);
  assert.equal(evtPToneOps4(fx, { x: 0, y: 0, w: 400, h: 240 }, { patchPolicy: strict })[0].mode, 5);
  assert.equal(fired.length, 0);
  assert.equal(evtPToneOps4(fx, { x: 0, y: 0, w: 400, h: 240 }, { patchPolicy: patched })[0].mode, 2);
  assert.ok(fired.some((e) => e.id === 'ROP4-B07'));

  // ROP4-B08 (id 1310 clamped when patched, aliased in strict-original; -1 wildcard preserved)
  reset();
  const scen = (hex) => ({
    maps: [{
      id: 1, name: 'm', conditions: { chunks: [{ id: 0, hex }] }, functions: { chunks: [{ id: 0, hex: '11' }] },
      events: [{ id: 0, trigger: 0, eventId: 0, condId: 0 }], placements: [],
    }],
  });
  const condHex = 'fb1e05ffffffff00'; // cond 3 (0xfb), ids=[1310,-1,-1] -> func 0
  const sCond = scen(condHex);
  const vmStrict = new RoP4GameSession({ mapsJson: sCond, spritesJson: { sprites: [] }, gamePack: ROP4_PACK, patchPolicy: strict });
  vmStrict.profile.endings[0] = 0x40;
  assert.equal(vmStrict.evaluateAndQueue(sCond.maps[0], sCond.maps[0].conditions.chunks[0], 0).length, 1);
  assert.equal(fired.length, 0);
  const vmPatched = new RoP4GameSession({ mapsJson: sCond, spritesJson: { sprites: [] }, gamePack: ROP4_PACK, patchPolicy: patched });
  vmPatched.profile.endings[0] = 0x40;
  assert.equal(vmPatched.evaluateAndQueue(sCond.maps[0], sCond.maps[0].conditions.chunks[0], 0).length, 0);
  assert.ok(fired.some((e) => e.id === 'ROP4-B08'));
  const sWild2 = scen('fbffffffffffff00');
  const vmWild2 = new RoP4GameSession({ mapsJson: sWild2, spritesJson: { sprites: [] }, gamePack: ROP4_PACK, patchPolicy: patched });
  assert.equal(vmWild2.evaluateAndQueue(sWild2.maps[0], sWild2.maps[0].conditions.chunks[0], 0).length, 1);

  // ROP4-B09
  reset();
  const dirs = [];
  const curBlock = () => {
    const c = createCursorBlock4();
    cw8(c, 0xfc, 1);
    cw8(c, 0x104, 2);
    cw8(c, CUR4.motB, 3);
    return c;
  };
  const fxView = { viewX: 0, viewY: 0, shakeX: 0, shakeY: 0 };
  const cEnv = (policy) => ({
    patchPolicy: policy,
    drawSprite: () => 1,
    maxFrame: (_slot, _a, dir) => { dirs.push(dir); return 5; },
  });
  drawEffect4(curBlock(), fxView, { x: 0, y: 0 }, cEnv(strict), true);
  assert.deepEqual([dirs.at(-1), fired.length], [3, 0]);
  drawEffect4(curBlock(), fxView, { x: 0, y: 0 }, cEnv(patched), true);
  assert.equal(dirs.at(-1), 0);
  assert.ok(fired.some((e) => e.id === 'ROP4-B09'));

  // ROP4-B10 (start + 1 = '2', while #1 at index 2 should consume 3 bytes + 1 visible char -> total 6)
  reset();
  const str = Uint8Array.from([0x41, 0x32, 0x23, 0x31, 0x30, 0x42, 0x43]);
  const sLen = getNextLenEvent(str, str.length, 0, 2, 0, { patchPolicy: strict });
  assert.deepEqual([sLen, fired.length], [7, 0]);
  const pLen = getNextLenEvent(str, str.length, 0, 2, 0, { patchPolicy: patched });
  assert.equal(pLen, 6);
  assert.ok(fired.some((e) => e.id === 'ROP4-B10'));

  // ROP4-B11
  reset();
  const runRoute = (policy) => {
    const assets = nodeAssets();
    const def = assets.def(0x600);
    const maxF = Math.max(0, (def.actions?.[0]?.subs?.[0]?.seqs?.length ?? 1) - 1);
    const emMock = {
      patchPolicy: policy,
      view: { s2: 0, s4: 0, s6: 360, s8: 240 },
      env: { def: (id) => assets.def(id), container: (n, s) => assets.handle(n, s), single: () => ({ w: 360, h: 240 }), costume: () => 0, charSet: () => 1, route: { raw: () => [1, 0, 0, 1, 0, 0], roomEpisode: () => 1, roomName: () => Uint8Array.from([0x41]) } },
      frame: { UI_GetSceneIndex: () => 1, UI_SetComponentSingle: () => {}, UI_SetComponentActivated: () => {}, UI_SetComponentAction: () => {}, UI_GetComponentSingle: () => false, host: { text: { setColor: () => {}, drawText: () => {} } } },
    };
    const rh = createRouteHost(emMock);
    rh.start([0]);
    const state = rh.c;
    state.st = 1; state.f1 = 7; state.f21c = maxF;
    rh.drawPre(makeFakeGfx());
    return state;
  };
  const rStrict = runRoute(strict);
  assert.deepEqual([rStrict.f1, rStrict.f21c, fired.length], [0, rStrict.f21c, 0]);
  assert.ok(rStrict.f21c > 0);
  const rPatched = runRoute(patched);
  assert.deepEqual([rPatched.f1, rPatched.f21c], [7, 0]);
  assert.ok(fired.some((e) => e.id === 'ROP4-B11'));
});

test('ROP4-B12..ROP4-B14: Timeline/MiniMap dim, ProcInsTimer, DrawTimer durSs===0 off', () => {
  const { fired, strict, patched, reset } = mkPolicies();
  // ROP4-B12 Timeline + MiniMap
  for (const [policy, wWant] of [[strict, 320], [patched, 400]]) {
    reset();
    const h = makeHost({ patchPolicy: policy });
    const tl = new Timeline({ ...h, patchPolicy: policy }, 14);
    const mm = new MiniMap({ ...h, patchPolicy: policy }, 15);
    const g1 = makeFakeGfx();
    const g2 = makeFakeGfx();
    tl.preRender(g1);
    mm.preRender(g2);
    assert.equal(g1.calls.find((c) => c[0] === 'fillRectBlend')[3], wWant);
    assert.equal(g2.calls.find((c) => c[0] === 'fillRectBlend')[3], wWant);
    if (policy === strict) assert.equal(fired.length, 0);
    else assert.equal(fired.filter((e) => e.id === 'ROP4-B12').length, 2);
  }

  // ROP4-B13 ProcInsTimer
  reset();
  const runIns = (policy) => {
    const s = createClock4();
    timerInit(s);
    insTimerInit(s);
    timerOn(s, 10000, 1, 0);
    timerPause(s, 1, 100);
    insTimerOn(s, 1000, 7, 100);
    insTimerPause(s, 0, 100);
    return procInsTimer(s, 2500, { patchPolicy: policy });
  };
  assert.deepEqual([runIns(strict), fired.length], [null, 0]);
  assert.equal(runIns(patched)?.event, 7);
  assert.ok(fired.some((e) => e.id === 'ROP4-B13'));

  // ROP4-B14 DrawTimer durSs === 0 calls timerOff
  reset();
  const makeTimerVm = (policy) => {
    const scen = {
      maps: [{
        id: 1, name: 't', imageId: 0, conditions: { chunks: [{ id: 0, hex: '00' }] },
        functions: { chunks: [{ id: 0, hex: '' }, { id: 3, hex: '11' }] },
        events: [{ id: 0, trigger: 0, eventId: 3, condId: 0 }], placements: [],
      }],
    };
    const vm = new RoP4GameSession({
      mapsJson: scen, spritesJson: { sprites: [] }, imageDimensions: new Map([[0, { w: 400, h: 240 }]]),
      gamePack: ROP4_PACK, patchPolicy: policy,
    });
    vm.loadMap(1);
    timerOn(vm.clock4(), 1000, 1, 0);
    timerPause(vm.clock4(), 0, 0);
    vm.nowMs4 = 1000;
    vm.syncTimerArmed4();
    vm.game.insTimer4.durSs = 0;
    vm.game.insTimer4.expiryEvt = 3;
    return vm;
  };
  const vmS = makeTimerVm(strict);
  assert.equal(vmS.tickTimer4(), true);
  assert.equal(vmS.clock4().limit, 1000);
  assert.equal(fired.length, 0);
  const vmP = makeTimerVm(patched);
  assert.equal(vmP.tickTimer4(), true);
  assert.equal(vmP.clock4().limit, 0);
  assert.ok(fired.some((e) => e.id === 'ROP4-B14'));

});

test('ROP4-B15..ROP4-B16: CheckCollectBonus M23 deadlock, NewLoad hidden popup components', () => {
  const { fired, strict, patched, reset } = mkPolicies();
  // ROP4-B15 Mission 23 & bit 0x10 deadlock in bonus.js & collection.js
  reset();
  const mkBonusState = (policy) => {
    const mission = new Array(8).fill(0);
    for (let i = 0; i < 23; i += 1) setBit4(mission, i, 1); // M0..22 already set, M23 unset -> r5 & 0xe0 === 0
    return {
      inGame: false, patchPolicy: policy, popups: [],
      profile: new Array(64).fill(0xff), keyword: new Array(64).fill(0xff), ending: new Array(16).fill(0xff),
      kwCount: ROP4_CSV_KEYWORDS, endCount: ROP4_CSV_ENDINGS,
      mission, cash: new Array(32).fill(0),
    };
  };
  const bs = mkBonusState(strict);
  assert.deepEqual([checkCollectBonus4(bs), getBit4(bs.mission, 23), fired.length], [0, 0, 0]);
  const bp = mkBonusState(patched);
  assert.deepEqual([checkCollectBonus4(bp), getBit4(bp.mission, 23)], [0x10, 1]);
  assert.ok(fired.some((e) => e.id === 'ROP4-B15' && e.site === 'bonus.checkCollectBonusM23'));
  reset();
  const mkCG = () => {
    const lanes = emptyCommonLanes4();
    for (let i = 0; i < 0x50; i += 1) set2Bit4(lanes.profile, i, 2);
    for (let i = 0; i < ROP4_CSV_KEYWORDS; i += 1) set2Bit4(lanes.keyword, i, 2);
    for (let i = 0; i < ROP4_CSV_ENDINGS; i += 1) set2Bit4(lanes.endings, i, 2);
    for (let i = 0; i < 23; i += 1) setBit4(lanes.mission, i, 1);
    return { lanes, cg: createCollectGame({ lanes }) };
  };
  const cgStrict = mkCG();
  assert.deepEqual([cgStrict.cg.checkCollectBonus({ patchPolicy: strict }), fired.length], [0, 0]);
  const cgPatched = mkCG();
  assert.deepEqual([cgPatched.cg.checkCollectBonus({ patchPolicy: patched }), getBit4(cgPatched.lanes.mission, 23)], [0x10, 1]);
  assert.ok(fired.some((e) => e.id === 'ROP4-B15' && e.site === 'collection.checkCollectBonusM23'));

  // ROP4-B16 NewLoad hidden popup components 8..10
  reset();
  for (const [policy, expectIgnored] of [[strict, false], [patched, true]]) {
    reset();
    const h = makeHost({ patchPolicy: policy });
    const nl = new NewLoad({ ...h, patchPolicy: policy }, 11);
    nl.mode = 0xb;
    nl.popup = 0;
    nl.pressed = -1;
    nl.menu = { getCurSel: () => 0 };
    nl.onPressedComponent(9);
    const afterPress = nl.pressed;
    let startCalled = 0;
    const prevChange = nl.host.changeFrame;
    nl.host.fs.loadDataType = () => {};
    nl.host.game.insertBonusItemInInventory = () => {};
    nl.host.changeFrame = () => { startCalled += 1; };
    nl.onReleasedComponent(9);
    nl.host.changeFrame = prevChange;
    if (expectIgnored) {
      assert.deepEqual([afterPress, startCalled], [-1, 0]);
      assert.equal(fired.filter((e) => e.id === 'ROP4-B16').length, 2);
    } else {
      assert.deepEqual([afterPress, startCalled, fired.length], [9, 1, 0]);
    }
  }
});

test('ROP4-B17..ROP4-B19: fadeAlpha255, SetPrintPDir(100), alphaLineFadeAll', () => {
  const { fired, strict, patched, reset } = mkPolicies();
  // ROP4-B17 op91 fadePct = 0 -> alphaPct = 100
  const runFade = (policy) => {
    const fx = createRoP4CameraFx();
    fx.state = 13;
    fx.fadePct = 0;
    fx.fadeColor = 0x00112233;
    const ops = drawMap4(fx, {
      imageReady: true, lcdW: 400, lcdH: 240, cursor: { x: 0, y: 0 }, drawCursor: false,
      patchPolicy: policy, coverWidth: 0, frame: { cx: 200, cy: 120 },
    });
    return (ops.at(-1)[5] >>> 24) & 0xff;
  };
  assert.deepEqual([runFade(strict), fired.length], [100, 0]);
  assert.equal(runFade(patched), change255Alpha4(100));
  assert.ok(fired.some((e) => e.id === 'ROP4-B17'));

  // ROP4-B18 SetPrintPDir(100)
  reset();
  const mkFm = (policy) => createFaceMachine({
    patchPolicy: policy,
    skipping: false,
    env: { costume: () => 0, charSet: () => 1, loadChar: () => {} },
    log: () => {},
  });
  const fmS = mkFm(strict);
  fmS.setPrintPDir(100);
  assert.deepEqual([fmS.A[0], fired.length], [100, 0]);
  const fmP = mkFm(patched);
  fmP.setPrintPDir(100);
  assert.equal(fmP.A[0], 0);
  assert.ok(fired.some((e) => e.id === 'ROP4-B18'));

  // ROP4-B19 SetNextAlphaLine multi-line fade-out
  reset();
  const runAlpha = (policy) => {
    const host = makeHost({ patchPolicy: policy });
    const em = new EventMgrUi({
      frame: { ui: host.frame?.ui ?? { comps: [] }, UI_SetComponentAction: () => {}, UI_SetComponentActivated: () => {}, UI_SetComponentSingle: () => {}, UI_GetSceneIndex: () => 1 },
      view: { s2: 0, s4: 0, s6: 400, s8: 240, viewX: 0, viewY: 0, viewW: 400, viewH: 240 },
      now: () => 0,
      getString: () => Uint8Array.from([0x41]),
      env: { patchPolicy: policy, costume: () => 0, charSet: () => 1, loadChar: () => {} },
    });
    em.al.n = 3; em.al.cur = 2; em.al.st = [2, 2, 2];
    em.setNextAlphaLine();
    return em.al.st.slice();
  };
  assert.deepEqual([runAlpha(strict), fired.length], [[2, 2, 3], 0]);
  assert.deepEqual(runAlpha(patched), [3, 3, 3]);
  assert.ok(fired.some((e) => e.id === 'ROP4-B19'));

});

test('ROP4-B20..ROP4-B22: KeyPressedInTextBox order, CharMenu guards/banner, Mission tab gauge', () => {
  const { fired, strict, patched, reset } = mkPolicies();
  // ROP4-B20 KeyPressedInTextBox op78 page-turn st.cur reset order
  reset();
  const mkTb = () => {
    const st = createTextBox();
    st.id = 1;
    st.op = 0x4e; // op78 instant box
    st.wrap = 200;
    st.maxLines = 2;
    st.bytes = Uint8Array.from([0x41, 0x42, 0x43, 0x44, 0x45, 0x46]);
    st.size = 6;
    st.start = 0;
    st.cur = 3;
    st.plen = 3;
    st.full = 1;
    return st;
  };
  const tbS = mkTb();
  assert.equal(keyPressedInTextBox(tbS, { patchPolicy: strict }), 'page');
  assert.deepEqual([tbS.cur, fired.length], [0, 0]);
  const tbP = mkTb();
  assert.equal(keyPressedInTextBox(tbP, { patchPolicy: patched }), 'page');
  assert.equal(tbP.cur, 3);
  assert.ok(fired.some((e) => e.id === 'ROP4-B20'));

  // ROP4-B21 CharMenu popupOn guard, drag guard, comp 9 banner preserve
  reset();
  for (const [policy, expectStrict] of [[strict, true], [patched, false]]) {
    reset();
    const h = makeHost({ patchPolicy: policy });
    let touched = 0;
    const cm = new CharMenu({ ...h, patchPolicy: policy }, 4);
    cm.UI_ChangeUIScene(4);
    cm.charIdx = 2;
    cm.popup = { touchProc: () => { touched += 1; return 0; }, freePop: () => {} };
    cm.popupOn = 0;
    cm.touchProc();
    cm.pressed = -1;
    cm.onDraggedComponent();
    cm.restoreCharCompAction(9);
    const comp9 = cm.UI_GetComponentAction(9);
    if (expectStrict) {
      assert.deepEqual([touched, comp9, fired.length], [1, 0, 0]);
    } else {
      assert.deepEqual([touched, comp9], [0, 2]);
      assert.ok(fired.some((e) => e.id === 'ROP4-B21' && e.site === 'charMenu.touchProcPopupGuard'));
      assert.ok(fired.some((e) => e.id === 'ROP4-B21' && e.site === 'charMenu.dragPressedGuard'));
      assert.ok(fired.some((e) => e.id === 'ROP4-B21' && e.site === 'charMenu.preserveNameBanner'));
    }
  }

  // ROP4-B22 Mission CM_DrawAchievement gauge denominator (tab count 6 -> 100% of 216 px)
  reset();
  const runGauge = (policy) => {
    const h = makeHost({ patchPolicy: policy });
    let gaugeDraws = 0;
    const ms = new Mission({
      ...h,
      patchPolicy: policy,
      strings: { get: () => ({ b: Uint8Array.from([0x50]), n: 1 }) },
      text: { setColor: () => {}, setOutColor: () => {}, drawOutTextAnchorH: () => {}, drawSDKString: () => {} },
    }, 9);
    ms.menu = { getCurPage: () => 1, getMaxPage: () => 1 };
    ms.count = 6;
    ms.attained = 6;
    const g = { width: 400, height: 240, drawImage: () => { gaugeDraws += 1; } };
    ms.cmDrawAchievement(g);
    return gaugeDraws;
  };
  assert.deepEqual([runGauge(strict), fired.length], [54, 0]);
  assert.equal(runGauge(patched), 216);
  assert.ok(fired.some((e) => e.id === 'ROP4-B22'));
});

test('ROP4-B23..ROP4-B27: ProfileBase, Inventory Merge, GameStart deleteAll, Audio/FrameHost resume, Battle clamp', () => {
  const { fired, strict, patched, reset } = mkPolicies();
  // ROP4-B23 ProfileBase returnFrameLoad + drag guard + unread NEW badge
  for (const [policy, expectStrict] of [[strict, true], [patched, false]]) {
    reset();
    const base = makeHost({ patchPolicy: policy });
    let setLineCount = 0;
    const pf = new ProfileBase({
      ...base,
      patchPolicy: policy,
      cGVar: { f0a: 1, frameRef: { 4: { charIdx: 1 } } },
      game: { ...base.game, getSwitchProfile: () => 1 },
    }, 5);
    pf.UI_ChangeUIScene(5);
    pf.count = 2;
    pf.charIdx = 1;
    pf.idAt = () => 10;
    pf.setLine = () => { setLineCount += 1; };
    pf.returnFrameLoad();
    pf.pressed = -1;
    pf.onDraggedComponent();
    pf.pressed = 0xb;
    pf.UI_SetComponentAction(0xb, 3, false);
    pf.onDraggedComponent();
    const rest = pf.UI_GetComponentAction(0xb);
    if (expectStrict) {
      assert.deepEqual([setLineCount, rest, fired.length], [0, 0, 0]);
    } else {
      assert.deepEqual([setLineCount, rest], [1, 2]);
      assert.ok(fired.some((e) => e.id === 'ROP4-B23' && e.site === 'profileBase.inGameReturnRefresh'));
      assert.ok(fired.some((e) => e.id === 'ROP4-B23' && e.site === 'profileBase.dragPressedGuard'));
      assert.ok(fired.some((e) => e.id === 'ROP4-B23' && e.site === 'profileBase.preserveNewDragBadge'));
    }
  }

  // ROP4-B24 Inventory Merge requires second selection msel !== 0
  reset();
  for (const [policy, expectRuns] of [[strict, 1], [patched, 0]]) {
    reset();
    const h = makeHost({ patchPolicy: policy });
    const inv = new Inventory({ ...h, inv: {}, patchPolicy: policy, touchInitAll: () => {} }, 3);
    inv.menu0 = { getCurSel: () => 0 };
    inv.menu1 = { getCurSel: () => -1, getCurPage: () => 1 };
    inv.msel = 0;
    let merged = 0;
    inv.runMerge = () => { merged += 1; };
    inv.releaseMerge(1, 1, false);
    assert.equal(merged, expectRuns);
    assert.equal(fired.some((e) => e.id === 'ROP4-B24'), policy === patched);
  }

  // ROP4-B25 GameStart deleteAll refreshes Extra row
  reset();
  for (const [policy, expectRefresh] of [[strict, 0], [patched, 1]]) {
    reset();
    const h = makeHost({ patchPolicy: policy });
    const gs = new GameStart({
      ...h,
      patchPolicy: policy,
      game: { countEnableKeywordType: () => 0, keywordId: () => 0, getSwitchKeyword: () => 0, setSwitchKeyword: () => {}, getSwitchEnd: () => 0, setSwitchEnd: () => {} },
      fs: { removeAllDFile: () => {}, removeAllKFile: () => {}, removeCommonDGameData: () => {} },
    }, 10);
    let updated = 0;
    gs.updateExtraRow = () => { updated += 1; };
    gs.deleteAll();
    assert.equal(updated, expectRefresh);
    assert.equal(fired.some((e) => e.id === 'ROP4-B25'), policy === patched);
  }

  // ROP4-B26 Audio player resume & FrameHost soundResume when BGM muted
  reset();
  for (const [policy, expectPlays, expectPaused] of [[strict, 0, 1], [patched, 1, 0]]) {
    reset();
    const els = [];
    const player = createRoP4AudioPlayer({
      patchPolicy: policy,
      createAudio: (src) => {
        const el = { src, volume: 1, loop: false, paused: false, plays: 0, play() { this.plays += 1; return Promise.resolve(); }, pause() {} };
        els.push(el);
        return el;
      },
    });
    player.playSfx({ action: 'play', byte: 1, assetId: 1618, record: 'df1618_0', src: 'sfx.ogg' });
    els[0].plays = 0;
    player.suspend();
    player.resume({ bgm: false, sfx: true });
    assert.equal(els[0].plays, expectPlays);
    const assets = nodeAssets();
    const fh = createFrameHost({ data: assets.uiData, sprites: assets.sprites, images: assets, patchPolicy: policy });
    fh.options[1] = 0; fh.options[2] = 1; fh.sound.paused = 1;
    fh.soundResume();
    assert.equal(fh.sound.paused, expectPaused);
    assert.equal(fired.some((e) => e.id === 'ROP4-B26' && e.site === 'audio-host.resumeSfxWhenBgmMuted'), policy === patched);
    assert.equal(fired.some((e) => e.id === 'ROP4-B26' && e.site === 'framehost.soundResumeClearPaused'), policy === patched);
  }

  // ROP4-B27 Battle4 opp push clamp at 0x3a8
  reset();
  for (const [policy, expectClamped] of [[strict, false], [patched, true]]) {
    reset();
    const view = new Mem(0x20);
    view.w16(4, 0);
    view.w16(8, 240);
    const b = new Battle4({
      view, patchPolicy: policy, efontByteD: () => 0, cvar0c: () => 0,
      sprite: { drawEff: () => {}, maxFrame: () => 5, charSprIdx: () => 0, charGbmIdx: () => 0, costume: () => 0 },
    });
    b.m.w8(BT_C.f31f, 1);
    b.m.w8(BT_C.timer, 3);
    b.m.w8(BT_C.f31d, 0);
    b.m.w16(0x3a8, 5);
    b.m.w16(0x3b0, 0xffff);
    b.m.w16(0x39a, 0xffff);
    b.drawBattleFace();
    assert.equal(b.m.s16(0x3a8), expectClamped ? 5 : 6);
    assert.equal(fired.some((e) => e.id === 'ROP4-B27'), expectClamped);
  }
});

test('ROP4-B28..ROP4-B33: BlockPuzzle zero, QTE release, Synchro save/cap, KeyPad mode1, QuickSave counter, Lock/MicroScope drag', () => {
  const { fired, strict, patched, reset } = mkPolicies();
  // ROP4-B28 BlockPuzzle moves === 0 digit offset
  const runBp = (policy) => {
    const g = makeFakeGfx();
    const mg = { env: { patchPolicy: policy }, m: new Mem(0x200), gbm: () => ({ w: 210, h: 20 }), centre: () => ({ x: 100, y: 100 }) };
    mg.m.w8(0xf8, 0);
    renderBlockPuzzle(mg, g);
    return g.calls.at(-1)[6];
  };
  assert.deepEqual([runBp(strict), fired.length], [-21, 0]);
  assert.equal(runBp(patched), 0xbd);
  assert.ok(fired.some((e) => e.id === 'ROP4-B28'));

  // ROP4-B29 Qte4.touchProc delivers keyReleased(0x10) on outside/same-frame lift
  reset();
  for (const [policy, expectReleases] of [[strict, 0], [patched, 1]]) {
    reset();
    const q = new Qte4({
      patchPolicy: policy,
      frameRect: () => ({ x: 0, y: 0, w: 100, h: 100 }),
      touch: { press: { x: 10, y: 10 }, release: { x: 250, y: 250 } },
      touchIsPressState: () => true,
      touchIsReleaseState: () => true,
      touchInitAll: () => {},
      spLoad: () => ({ def: {}, containers: [] }),
      spFree: () => {},
      spMaxFrame: () => 5,
      rand: (lo) => lo,
      gameData: new Mem(0x2000),
      timerPause: () => {},
    }, 0, 0, 100, 100);
    let releases = 0;
    q.keyReleased = () => { releases += 1; };
    q.touchProc();
    assert.equal(releases, expectReleases);
    assert.equal(fired.some((e) => e.id === 'ROP4-B29'), policy === patched);
  }

  // ROP4-B30 Synchro recordLose throttle + input cap
  reset();
  for (const [policy, expectSaves, expectLen] of [[strict, 1, 4], [patched, 0, 3]]) {
    reset();
    let saves = 0;
    const mg = {
      m: new Mem(0x400),
      padCentre: () => ({ x: 100, y: 100 }),
      popup: { initPop: () => {} },
      env: {
        patchPolicy: policy, screen: { w: 400, h: 240 }, gameData: new Mem(0x2000), touch: { press: { x: 100, y: 100 }, release: { x: 100, y: 100 } },
        touchIsReleaseState: () => true, touchInitAll: () => {}, saveMiniGame: () => { saves += 1; }, playSound: () => {},
      },
    };
    mg.m.w8(0x48, 4); // fail-flash state
    mg.m.w8(0x4b, 0x15);
    mg.m.w8(0x350, 1); // already flashed
    processSynchro(mg);
    mg.m.w8(0x48, 2); // input phase
    mg.m.w8(0x6b, 3); // targetLen = 3
    mg.m.w8(0x6c, 3); // entered = 3
    touchSynchro(mg);
    assert.deepEqual([saves, mg.m.u8(0x6c)], [expectSaves, expectLen]);
    if (policy === strict) assert.equal(fired.length, 0);
    else {
      assert.ok(fired.some((e) => e.id === 'ROP4-B30' && e.site === 'synchro.recordLoseOnce'));
      assert.ok(fired.some((e) => e.id === 'ROP4-B30' && e.site === 'synchro.inputCap'));
    }
  }

  // ROP4-B31 KeyPad mode 1 ch > 9 guard
  reset();
  for (const [policy, expectWrite] of [[strict, 10 * 3 + 0x3c], [patched, 0]]) {
    reset();
    const mg = { env: { patchPolicy: policy }, m: new Mem(0x200) };
    mg.m.w8(0xff, 1);
    mg.m.w8(0xfe, 0xff);
    mg.m.w8(0xfd, 5);
    inputKeyPadChar(mg, 10);
    assert.deepEqual([mg.m.u8(0x115), mg.m.u8(0xfd)], [expectWrite, 0xff]);
    assert.equal(fired.some((e) => e.id === 'ROP4-B31'), policy === patched);
  }

  // ROP4-B32 QuickSave mode 0 counter bump gated under op36 lock
  reset();
  assert.deepEqual([rop4QuickSaveShouldBumpCounter(0, 1, strict), fired.length], [true, 0]);
  assert.equal(rop4QuickSaveShouldBumpCounter(0, 1, patched), false);
  assert.ok(fired.some((e) => e.id === 'ROP4-B32'));

  // ROP4-B33 Lock sets m[0x2ec] = 1 on drag; MicroScope drops dead write
  reset();
  for (const [policy, lockVal, microVal] of [[strict, 0, 1], [patched, 1, 0]]) {
    reset();
    const mkDragMg = () => ({
      m: new Mem(0x400),
      centre32: () => ({ x: 200, y: 120 }),
      env: { patchPolicy: policy, touch: { dragFlag: 1, press: { x: 0, y: 0 }, release: { x: -1, y: -1 } }, touchIsMoveState: () => true, touchIsReleaseState: () => false },
    });
    const lk = mkDragMg();
    const ms = mkDragMg();
    touchLock(lk);
    touchMicroscope(ms);
    assert.deepEqual([lk.m.u8(0x2ec), ms.m.u8(0x2ec)], [lockVal, microVal]);
    if (policy === strict) assert.equal(fired.length, 0);
    else {
      assert.ok(fired.some((e) => e.id === 'ROP4-B33' && e.site === 'lock.swipeDragArm'));
      assert.ok(fired.some((e) => e.id === 'ROP4-B33' && e.site === 'microscope.dropDeadDragFlag'));
    }
  }
});

test('ROP4-B34: SelSaveSlotFrame bottom Back (comp 3) returns like comp 0xb only in patched mode', () => {
  const { fired, strict, patched, reset } = mkPolicies();
  for (const [policy, expectLeave] of [[strict, false], [patched, true]]) {
    reset();
    const h = makeHost({ patchPolicy: policy });
    const frame = new SelSaveSlotFrame({ ...h, patchPolicy: policy }, 28);
    frame.pressed = -1;
    frame.warn = 0;
    const leaves = [];
    frame.host.changeFrame = (kind, id) => leaves.push([kind, id]);
    frame.host.touchInitAll = () => {};
    frame.onReleasedComponent(3);
    assert.deepEqual(leaves, expectLeave ? [[3, 2]] : [], `comp 3 release leaves=${JSON.stringify(leaves)} (patched=${expectLeave})`);
    assert.equal(fired.some((e) => e.id === 'ROP4-B34' && e.site === 'saveSlotSelect.bottomBack'), expectLeave);
    // The top-right comp 0xb arm is native in both modes.
    reset();
    leaves.length = 0;
    frame.onReleasedComponent(0xb);
    assert.deepEqual(leaves, [[3, 2]], 'comp 0xb leaves in both modes');
  }
});

test('Unconditional Round-3 porting fixes: timerhud, gameover, presenter/eventmgr, minigame/buy-col/help/ep-buy/qtehost/vm/ss', async () => {
  // 1. timerhud.js width/height destructuring writes real RGBA pixels
  const frameImg = container('df2119_0').children[0];
  const stripImg = container('df2120_0').children[0];
  const timerTarget = { width: 400, height: 240, data: new Uint8ClampedArray(400 * 240 * 4) };
  const timerReceipt = paintRoP4TimerHud(
    timerTarget,
    buildRoP4TimerHud({ w: 400, h: 240, remainingMs: 5432, show: 1, run: 1, stripW: stripImg.w, stripH: stripImg.h }),
    { frame: { w: frameImg.w, h: frameImg.h, rgba: expandStagedChild(frameImg) }, strip: { w: stripImg.w, h: stripImg.h, rgba: expandStagedChild(stripImg) } },
  );
  assert.ok(timerReceipt.painted > 0 && timerTarget.data.some((v, idx) => (idx & 3) === 3 && v > 0));

  // 2. gameover.js blendMode + mirror + rotation in resolveRoP4GameOverFrame & paintRoP4GameOverFrame
  const defRaw = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'defs', 'df1535_0.json'), 'utf8'));
  const goDef = parseRoP4SpriteDef(Uint8Array.from(Buffer.from(defRaw.payloadB64, 'base64')));
  const goChildren = container('df1499_0').children;
  const goPlan = resolveRoP4GameOverFrame({ def: goDef, children: goChildren, column: 0, frame: 5 });
  assert.ok(goPlan.blits.every((b) => Number.isInteger(b.blendMode) && Number.isInteger(b.mirror)));
  const goTarget = { width: 400, height: 240, data: new Uint8ClampedArray(400 * 240 * 4) };
  assert.ok(paintRoP4GameOverFrame(goTarget, goPlan, goChildren).painted > 0);

  // 3. eventmgr.js / eventpresenter.js: clean draw op schema + pauseCount forwarded + lcd?.h fallback
  const fontDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'font-mx.json'), 'utf8'));
  const presenter = await createEventPresenter({ fetchJson: makeFetchJsonFromPublic(), clock: () => 0, font: createMxFont(fontDoc) });
  presenter.begin({ view: presenter.viewFor(400, 240), getString: () => Uint8Array.from([0x41, 0x60, 0x42, 0x43]) });
  presenter.em.env.lcd = undefined;
  assert.equal(presenter.em.view.s8, 240);
  presenter.text(78, [0]);
  presenter.step();
  presenter.em.tb.cur = 4;
  presenter.em.tb.plen = 4;
  presenter.em.tb.pauseCount = 1;
  const textOp = presenter.render().find((o) => o.op === 'text');
  assert.equal('pauseCount' in textOp, false, 'draw op keeps canonical native schema without pauseCount');
  const rgba = new Uint8ClampedArray(400 * 240 * 4);
  presenter.paint(rgba, 400, 240);
  assert.ok(rgba.some((v) => v > 0));
  presenter.close();

  // 4. minigame.js single drawPopup per frame + 5. buy-collection.js selectPop case 6 retry -> setPopupState(1)
  const mgPres = await createMinigamePresenter({ fetchJson: makeFetchJsonFromPublic(), clock: () => 0 });
  const mgObj = await mgPres.begin({ gameIdx: 5, inGame: 1 });
  let popupDraws = 0;
  const origDrawPopup = mgObj.drawPopup.bind(mgObj);
  mgObj.drawPopup = (g) => { popupDraws += 1; return origDrawPopup(g); };
  mgObj.m.w8(0x350, 1);
  mgObj.popup.initPop(200, 120, 0, -30, 0x57, 1, -1, 0);
  mgPres.step();
  assert.equal(popupDraws, 1);
  mgPres.close();
  const baseHost = makeHost();
  const bc = new BuyCollection({ ...baseHost, network: { patchInit: () => {}, connect: () => Promise.resolve() } }, 20);
  bc.popupState = 6; bc.retryEpisode = 1;
  const states = [];
  bc.setPopupState = (s) => states.push(s);
  bc.selectPop(0);
  assert.deepEqual(states, [1]);

  // 6. frontmount / help labels + letterbox touchPoint, 7. EpisodeBuy4.patchResult, 8. qtehost timerPaused, 9. vm, 10. SS_SCENE
  assert.deepEqual([frontLabel('Help', 7, 0), frontLabel('Help', 8, 0), SS_SCENE], ['다음', '이전', 14]);
  assert.deepEqual(touchPoint(20, 100, { left: 0, top: 0, width: 1000, height: 480 }, 400, 240), { x: 0, y: 50 });

  const epStates = [];
  const epSess = { epBuy4: { part: 1 }, wait: 'episodebuy' };
  const ep = new EpisodeBuy4({ network: { requestEPDownload: () => {}, connect: () => {} } }, epSess);
  ep.pending = epSess.epBuy4; ep.stage = 'download';
  ep.changeState = (st) => { epStates.push(st); return true; };
  assert.equal(ep.patchResult(50, null, 1), true);
  assert.deepEqual(epStates, [3]);

  const qh = createQteHost({
    lcd: { w: 400, h: 240 }, view: { viewX: 0, viewY: 0, viewW: 400, viewH: 240 },
    env: { def: (id) => nodeAssets().def(id), container: () => ({}) },
    frame: { host: { cVar: { press: { x: -1, y: -1 }, release: { x: -1, y: -1 } }, touchInitAll: () => {} } },
    sinks: { timerPaused: () => true, timerPause: () => {} },
  });
  qh.start([50, 50, 0, 1, 0, 0]);
  qh.process();
  assert.equal(qh.obj?.env.gameData.u8(0x18b8) ?? 1, 1);

  const s = new RoP4GameSession({
    mapsJson: {
      maps: [{
        id: 1, name: 'v', imageId: 0, conditions: { chunks: [{ id: 0, hex: '00' }] },
        functions: { chunks: [{ id: 0, hex: '750001' }, { id: 1, hex: '750102' }] },
        events: [], placements: [],
      }],
    },
    spritesJson: { sprites: [] }, imageDimensions: new Map([[0, { w: 400, h: 240 }]]), gamePack: ROP4_PACK,
  });
  s.loadMap(1);
  assert.throws(() => { s.game.costumeEquip4 = [999]; s.validateRunBanks(); }, /u8 bytes/);
  assert.throws(() => { s.game.costumeEquip4 = [0]; s.game.costumeHave4 = [999]; s.validateRunBanks(); }, /u8 bytes/);
  assert.throws(() => { s.game.costumeHave4 = [0]; s.game.eventCostumeMode4 = [999]; s.validateRunBanks(); }, /u8 bytes/);
  s.game.eventCostumeMode4 = [0];
  s.skipping = true;
  const e0 = { id: 0, pc: 0, instructions: decodeRoP4Function('750001', { mapId: 1, chunkId: 0 }) };
  s.execute(e0, e0.instructions[0]);
  assert.equal(s.wait, 'yield', 'op117 flag=0 yields instead of skipping even when skipping=true');
  const e1 = { id: 1, pc: 0, instructions: decodeRoP4Function('750102', { mapId: 1, chunkId: 1 }) };
  s.wait = null;
  s.skipping = true;
  setSwitchProfile4(s.game, 2, 1);
  assert.equal(s.execute(e1, e1.instructions[0]), 1);
  assert.equal(s.wait, null, 'op117 flag=1 skips immediately when already set and skipping=true');

  // [P4-G01] op75: the VM decodes the 5-byte s16 operands into the live
  // 3-slot bank, and the bank dies on dialogue advance / scene load.
  const s75 = new RoP4GameSession({
    mapsJson: {
      maps: [{
        id: 1, name: 'v', imageId: 0, conditions: { chunks: [{ id: 0, hex: '00' }] },
        functions: { chunks: [{ id: 0, hex: '4b0214001e00' }] },
        events: [], placements: [],
      }],
    },
    spritesJson: { sprites: [] }, imageDimensions: new Map([[0, { w: 400, h: 240 }]]), gamePack: ROP4_PACK,
  });
  s75.loadMap(1);
  s75.icons75.length = 0; // the entry pump already ran chunk 0's op75 once
  const run75 = (hex) => {
    s75.wait = null;
    const e = { id: 0, pc: 0, instructions: decodeRoP4Function(hex, { mapId: 1, chunkId: 0 }) };
    return s75.execute(e, e.instructions[0]);
  };
  assert.equal(run75('4b0214001e00'), 0, 'op75 yields one frame');
  assert.deepEqual(s75.icons75, [{ child: 2, x: 20, y: 30, mapId: 1 }], '5-byte s16 decode into the live bank');
  run75('4b03fcff2c01');
  assert.deepEqual(s75.icons75[1], { child: 3, x: -4, y: 300, mapId: 1 }, 'negative x / wide y sign-extend');
  run75('4b0414001e00');
  run75('4b0514001e00');
  assert.equal(s75.icons75.length, 3, 'the bank caps at three (@0x80290 bgt drop)');
  s75.wait = 'dialogue';
  s75.advanceDialogue();
  assert.deepEqual(s75.icons75, [], 'dialogue advance (RemoveUI 0x4e) clears the bank');
  run75('4b0714001e00');
  assert.deepEqual(s75.icons75, [{ child: 7, x: 20, y: 30, mapId: 1 }], 'bank refills for the next box');
  s75.wait = null;
  s75.loadMap(1); // clears, then the entry pump re-queues chunk 0's own icon
  assert.deepEqual(s75.icons75, [{ child: 2, x: 20, y: 30, mapId: 1 }], 'a scene load clears the previous bank (only the fresh entry icon remains)');

  assert.equal(Object.keys(ROP4_PATCH_CATALOG).length, 46);
  assert.equal(ROP4_BEHAVIORAL_PATCH_IDS.length, 44);
  assert.ok(ROP4_PATCH_CATALOG['ROP4-B34'], 'ROP4-B34 documented in the catalog');
  assert.ok(ROP4_BEHAVIORAL_PATCH_IDS.includes('ROP4-B34'), 'ROP4-B34 is a behavioral patch id');
  assert.ok(ROP4_PATCH_CATALOG['ROP4-B43'], 'ROP4-B43 documented in the catalog');
  assert.ok(ROP4_BEHAVIORAL_PATCH_IDS.includes('ROP4-B43'), 'ROP4-B43 is a behavioral patch id');
  assert.ok(ROP4_PATCH_CATALOG['ROP4-B44'], 'ROP4-B44 documented in the catalog');
  assert.ok(ROP4_BEHAVIORAL_PATCH_IDS.includes('ROP4-B44'), 'ROP4-B44 is a behavioral patch id');
});
