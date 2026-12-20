/**
 * Wave 2 Stage 2B integration wiring: Logo -> Title -> RouteMap(43) ->
 * Intro(44) -> InGame (and the guest EP.1 shortcut) through the real
 * session host, plus `paintRoP5RouterStack` dispatch to every native
 * painter with zero wireframes/headers, and the TalkS/MapName/BigGoal/HUD
 * chrome hooks.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseRoP5Tables } from '../../../src/packs/rop5/core/tables.js';
import { rop5RouterForms } from '../../../src/packs/rop5/host/boot.js';
import { planRoP5BigGoalOps, planRoP5Scene } from '../../../src/packs/rop5/render/scene.js';
import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';
import { drawCflUiForm } from '../../../src/packs/rop5/ui/cfl-ui/index.js';
import { createCflUiBannerForm } from '../../../src/packs/rop5/ui/cfl-ui/ingame/banner-form.js';
import {
  buildRop5FormPaintPlan,
  paintRoP5RouterStack,
  planRoP5TalkChrome,
  rop5BuildPlayTalkOverlay,
} from '../../../src/packs/rop5/render/form-paint.js';
import { roP5HudFormOps } from '../../../src/packs/rop5/ui/hud.js';
import { createRoP5FormRouter } from '../../../src/packs/rop5/ui/router.js';
import { diskFetchBytes, bootRoP5Host } from '../../helpers/rop5-host-fixture.js';

const SURFACE = Object.freeze({ width: 960, height: 640 });
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const loadTables = () => parseRoP5Tables(new Uint8Array(
  fs.readFileSync(path.join(ROOT, 'public/assets5/blobs/xlsx.png/container.bin')),
));

function recordingCtx() {
  const texts = [];
  const fills = [];
  const draws = [];
  const state = { font: '', fillStyle: '', strokeStyle: '', globalAlpha: 1, lineWidth: 1, textAlign: 'start' };
  const ctx = {
    get font() { return state.font; },
    set font(v) { state.font = v; },
    get fillStyle() { return state.fillStyle; },
    set fillStyle(v) { state.fillStyle = v; },
    get strokeStyle() { return state.strokeStyle; },
    set strokeStyle(v) { state.strokeStyle = v; },
    get globalAlpha() { return state.globalAlpha; },
    set globalAlpha(v) { state.globalAlpha = v; },
    get lineWidth() { return state.lineWidth; },
    set lineWidth(v) { state.lineWidth = v; },
    get textAlign() { return state.textAlign; },
    set textAlign(v) { state.textAlign = v; },
    save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, closePath() {},
    fillRect(x, y, w, h) { fills.push({ style: state.fillStyle, x, y, w, h }); },
    strokeRect() {}, fill() {}, stroke() {},
    fillText(text, x, y) { texts.push({ text: String(text), x, y, style: state.fillStyle }); },
    strokeText(text, x, y) { texts.push({ text: String(text), x, y, style: state.strokeStyle }); },
    measureText(text) { return { width: String(text).length * 9 }; },
    drawImage(...args) { draws.push(args); },
    createLinearGradient() {
      return { addColorStop() {} };
    },
  };
  return { ctx, texts, fills, draws };
}

function hiddenSprite(setNo, dataIdx, rect = {}) {
  return {
    kind: 3, idWord: 0x8001,
    x: rect.x ?? 0, y: rect.y ?? 0, w: rect.w ?? 100, h: rect.h ?? 100,
    children: [], tail: { spriteSetId: setNo, spriteIndex: dataIdx },
  };
}

function container(children, hidden = true) {
  return {
    kind: 8, idWord: hidden ? 0x8001 : 0x0001, x: 0, y: 0, w: 960, h: 640,
    children, tail: { anchorMode: 0x11, marginX: 0, marginY: 0 },
  };
}

function syntheticForm(formId, children) {
  return { formId, header: { w: 960, h: 640 }, children };
}

function fakeRouter({ stack = [], forms = {}, rows = {}, views = {}, pressedPanel = null, optionState = null } = {}) {
  return {
    stackOf: () => stack.map((frame) => ({ ...frame })),
    formOf: (formId) => forms[formId] ?? null,
    rowsOf: (screen) => rows[screen] ?? [],
    vmViewOf: (screen) => views[screen] ?? null,
    frameInfoOf: () => null,
    popupStateOf: () => null,
    pressedPanelOf: () => pressedPanel,
    optionStateOf: () => optionState,
  };
}

/** Recording sprite assets: every set resolves to one 10x10 cut per data. */
function fakeAssets() {
  const setNos = [];
  const imageReqs = [];
  const assets = {
    spriteSet(setNo) {
      setNos.push(setNo);
      const datas = Array.from({ length: 512 }, () => ({ cuts: [{ frame: 0, dx: 0, dy: 0, link: 0, duration: 0 }] }));
      return {
        frames: [{ parts: [{ image: 0, dx: 0, dy: 0, link: 0, flip: 0 }], linkIdx: 0 }],
        links: [{ flags: 0 }],
        spriteDatas: datas,
        datas,
      };
    },
    spriteImage() { return { fake: 'drawable' }; },
    imageAt() { return { drawable: { fake: 'drawable' }, w: 10, h: 10 }; },
    imageSize() { return { w: 10, h: 10 }; },
    requestSet(setNo) { setNos.push(setNo); },
    requestImage(setNo, imgNo) { imageReqs.push([setNo, imgNo]); },
  };
  return { assets, setNos, imageReqs };
}

function assertNoWireframeOrHeader(rec, label) {
  assert.ok(!rec.fills.some((f) => f.style === 'rgba(22, 34, 54, 0.9)'), `${label}: no wireframe plate`);
  assert.ok(!rec.fills.some((f) => f.style === 'rgba(8, 14, 24, 0.94)'), `${label}: no fake header bar`);
  assert.ok(!rec.texts.some((t) => t.style === '#a9c4de'), `${label}: no fake header title`);
}

/* ------------------------- router-stack dispatch ------------------------- */

test('wave2 dispatch: route plan buttons carry full native node metadata; native Form 43 painter owns the page', () => {
  const form = syntheticForm(43, [container([hiddenSprite(470, 0, { w: 960, h: 640 })], false)]);
  const node = {
    kind: 'route-node', panel: 'RouteNode#0', chapter: 0, nodeIndex: 0, nodeKind: 1, vectorIndex: 0,
    rect: { x: 160, y: 214, w: 120, h: 152 }, paintRect: { x: 160, y: 214, w: 154, h: 152 },
    title: '프롤로그', numeral: 'EP.1', completion: 37, parent: -1, parentNodeIndex: -1,
    state: 0, label: 'EP.1',
    faceSet: 471, faceIdx: 2, partIdx: 0, totalColl: 5,
    isFocus: true, existDg: true, clickable: true, playable: true,
  };
  const partDividers = ['1부', '2부', '3부', '4부'].map((title, partIdx) => ({
    kind: 'route-node', panel: `RoutePart#${partIdx}`, chapter: 0, nodeIndex: null,
    nodeKind: 0, vectorIndex: null,
    rect: { x: 148 + partIdx * 80, y: 214, w: 60, h: 152 },
    paintRect: { x: 148 + partIdx * 80, y: 214, w: 60, h: 152 },
    title, numeral: '', completion: 0, parent: -1, parentNodeIndex: -1, state: 0, label: '',
    partIdx, clickable: false, playable: false, isFocus: false, existDg: false,
  }));
  const rows = { route: [node, ...partDividers] };
  const router = fakeRouter({ stack: [{ screen: 'route', formId: 43 }], forms: { 43: form }, rows });
  const frame = buildRop5FormPaintPlan(router, { surface: SURFACE }).frames[0];
  const planned = frame.buttons.find((b) => b.panel === 'RouteNode#0');
  assert.deepEqual(
    {
      title: planned.title, numeral: planned.numeral, chapter: planned.chapter,
      nodeIndex: planned.nodeIndex, nodeKind: planned.nodeKind, completion: planned.completion,
      parent: planned.parent, parentNodeIndex: planned.parentNodeIndex,
      kind: planned.kind, state: planned.state,
      faceSet: planned.faceSet, faceIdx: planned.faceIdx, partIdx: planned.partIdx,
      totalColl: planned.totalColl, isFocus: planned.isFocus, existDg: planned.existDg,
      clickable: planned.clickable, playable: planned.playable,
    },
    {
      title: '프롤로그', numeral: 'EP.1', chapter: 0,
      nodeIndex: 0, nodeKind: 1, completion: 37,
      parent: -1, parentNodeIndex: -1,
      kind: 'route-node', state: 0,
      faceSet: 471, faceIdx: 2, partIdx: 0,
      totalColl: 5, isFocus: true, existDg: true,
      clickable: true, playable: true,
    },
    'paintRoP5RouteMap has every native node field it needs',
  );
  const dividerButtons = frame.buttons.filter((b) => b.kind === 'route-node' && b.nodeKind === 0);
  assert.deepEqual(
    dividerButtons.map((b) => [b.title, b.partIdx, b.clickable, b.playable, b.isFocus]),
    [['1부', 0, false, false, false], ['2부', 1, false, false, false],
      ['3부', 2, false, false, false], ['4부', 3, false, false, false]],
    '1부..4부 part dividers keep nodeKind 0 and non-clickable metadata',
  );
  const rec = recordingCtx();
  const fake = fakeAssets();
  paintRoP5RouterStack(rec.ctx, router, fake.assets, { surface: SURFACE });
  assert.ok(fake.setNos.includes(470), 'native route backdrop set requested');
  assert.ok(fake.setNos.filter((n) => n === 463).length >= 2,
    'SET_463 part medallions / focus frame / continue overlay resolved');
  assert.ok(fake.setNos.filter((n) => n === 471).length >= 2, 'SET_471 portrait face resolved');
  assert.ok(fake.imageReqs.some(([s, i]) => s === 505 && i === 19), 'SET_505 completion digit strip warmed');
  assert.ok(fake.imageReqs.some(([s, i]) => s === 505 && i === 20), 'SET_505 percent image warmed');
  assert.ok(fake.imageReqs.some(([s, i]) => s === 1155 && i === 0), 'SET_1155 top-bar counter strip warmed');
  assert.ok(rec.draws.length > 0, 'native Form 43 sprites painted');
  assert.ok(!rec.texts.some((t) => t.text === 'EP.1'), 'numeral is native art, not synthetic text');
  assert.ok(!rec.texts.some((t) => t.text === '37%'), 'completion is native 505 bitmap digits, not synthetic text');
  assertNoWireframeOrHeader(rec, 'route');
});

test('wave2 dispatch: gameMenu frame carries live Korean goal + location meta', () => {
  const tables = loadTables();
  const form = syntheticForm(4, [container([hiddenSprite(4, 0, { w: 960, h: 640 })], false)]);
  const router = fakeRouter({ stack: [{ screen: 'gameMenu', formId: 4 }], forms: { 4: form } });
  const meta = { mainGoal: '공사현장에서 나가라', subGoals: ['공사현장에서 나가라'], goalIdx: 0, fieldMap: 0, chapter: 0 };
  const plan = buildRop5FormPaintPlan(router, { surface: SURFACE, tables, gameMenuMeta: meta, unreadCount: 3 });
  const frame = plan.frames[0];
  assert.equal(frame.gameMenuMeta.mainGoal, '공사현장에서 나가라');
  assert.equal(frame.gameMenuMeta.location, '폐쇄된 공사장/서대문구 북아현동');
  assert.deepEqual(frame.gameMenuMeta.subGoals, [{ text: '공사현장에서 나가라', done: false }]);
  assert.equal(frame.unreadCount, 3);

  const rec = recordingCtx();
  const fake = fakeAssets();
  paintRoP5RouterStack(rec.ctx, router, fake.assets, { surface: SURFACE, tables, gameMenuMeta: meta, unreadCount: 3 });
  assert.ok(fake.setNos.includes(4), 'GameMenu sprite set requested');
  assertNoWireframeOrHeader(rec, 'gameMenu');
  assert.ok(rec.texts.some((t) => t.text === '공사현장에서 나가라'), 'main goal painted');
  assert.ok(rec.texts.some((t) => t.text === '폐쇄된 공사장/서대문구 북아현동'), 'location painted');
});

test('wave2 dispatch: menu and confirm paint through native painters with no header', () => {
  const menuForm = syntheticForm(13, [container([hiddenSprite(21, 23, { w: 960, h: 640 })], false)]);
  const menuRouter = fakeRouter({ stack: [{ screen: 'menu', formId: 13 }], forms: { 13: menuForm } });
  const menuRec = recordingCtx();
  const menuFake = fakeAssets();
  paintRoP5RouterStack(menuRec.ctx, menuRouter, menuFake.assets, { surface: SURFACE });
  assert.ok(menuFake.setNos.includes(21) || menuFake.setNos.includes(18), 'SystemMenu sets requested');
  assertNoWireframeOrHeader(menuRec, 'menu');

  const confirmForm = syntheticForm(59, [container([hiddenSprite(906, 3, { w: 960, h: 640 })], false)]);
  const confirmRouter = fakeRouter({
    stack: [{ screen: 'confirm', formId: 59 }],
    forms: { 59: confirmForm },
    views: { confirm: { title: '종료 확인', text: '게임을 종료하시겠습니까?' } },
  });
  const confirmRec = recordingCtx();
  const confirmFake = fakeAssets();
  paintRoP5RouterStack(confirmRec.ctx, confirmRouter, confirmFake.assets, { surface: SURFACE });
  assert.ok(confirmFake.setNos.includes(906), 'confirm dialog set requested');
  assertNoWireframeOrHeader(confirmRec, 'confirm');
});

test('wave2 dispatch: popupItem resolves SET_03 image 982/0 and prefetches it', () => {
  const tables = loadTables();
  const form = syntheticForm(28, [container([hiddenSprite(85, 3, { w: 960, h: 640 })], false)]);
  const router = fakeRouter({
    stack: [{ screen: 'popupItem', formId: 28 }],
    forms: { 28: form },
    views: { popupItem: { itemIdx: 1, name: '낡은 열쇠', desc: '오래된 열쇠다.' } },
  });
  const fake = fakeAssets();
  const frame = buildRop5FormPaintPlan(router, { surface: SURFACE, tables, artMount: fake.assets }).frames[0];
  assert.equal(frame.info.itemIdx, 1);
  assert.equal(frame.info.imgSet, 982, 'SET_03 +0x10 resolves to set 982');
  assert.equal(frame.info.imgNo, 0, 'SET_03 +0x12 resolves to image 0');
  assert.deepEqual(fake.imageReqs, [[982, 0]], 'item image prefetched on frame build');

  const rec = recordingCtx();
  paintRoP5RouterStack(rec.ctx, router, fake.assets, { surface: SURFACE, tables });
  assert.ok(fake.setNos.includes(85), 'info popup set requested');
  assertNoWireframeOrHeader(rec, 'popupItem');
  assert.ok(rec.texts.some((t) => t.text === '낡은 열쇠'), 'item name painted');
});

test('wave2 dispatch: options native painter paints tabs/setp labels with no row plates', () => {
  const form = syntheticForm(14, [container([hiddenSprite(470, 0, { w: 960, h: 640 })], false)]);
  const router = fakeRouter({
    stack: [{ screen: 'options', formId: 14 }],
    forms: { 14: form },
    optionState: { tab: 'sound', values: {} },
    rows: {
      options: [
        { panel: 'OptionTab_GamePlay', kind: 'option-tab', tab: 'gameplay', rect: { x: 0, y: 56, w: 213, h: 44 }, label: '게임 플레이' },
        { panel: 'OptionTab_Sound', kind: 'option-tab', tab: 'sound', rect: { x: 213, y: 56, w: 213, h: 44 }, label: '사운드' },
      ],
    },
  });
  const plan = buildRop5FormPaintPlan(router, { surface: SURFACE });
  assert.equal(plan.frames[0].tab, 'sound', 'frame tab metadata rides the plan');
  const rec = recordingCtx();
  const fake = fakeAssets();
  paintRoP5RouterStack(rec.ctx, router, fake.assets, { surface: SURFACE });
  assert.ok(fake.setNos.includes(470) || fake.setNos.includes(21), 'options backdrop set requested');
  assertNoWireframeOrHeader(rec, 'options');
  assert.ok(fake.setNos.includes(28), 'native tab sprites (SET_28) requested');
  assert.ok(!rec.texts.some((t) => t.text === '사운드'), 'baked tab label not repainted as text');
});

test('wave2 options tabs: native bottom-left SoundBtnA / GamePlayBtnA switch modes', async () => {
  const forms = await rop5RouterForms(diskFetchBytes);
  const router = createRoP5FormRouter({ forms, surface: { width: 960, height: 640 } });
  router.open('options');
  const rowOf = (panel) => {
    const row = router.rowsOf('options').find((r) => r.panel === panel);
    assert.ok(row, `${panel} row exists`);
    return row;
  };
  const tapPanel = (panel) => {
    const row = rowOf(panel);
    const cx = row.rect.x + Math.round(row.rect.w / 2);
    const cy = row.rect.y + Math.round(row.rect.h / 2);
    router.press(cx, cy);
    router.release(cx, cy);
  };
  assert.equal(router.optionStateOf().tab, 'gameplay');
  assert.ok(!router.rowsOf('options').some((r) => r.panel.startsWith('OptionTab_')), 'no top-bar port tab rows');
  assert.deepEqual({ ...rowOf('SoundBtnA').rect }, { x: 0, y: 539, w: 150, h: 80 }, 'SoundBtnA anchored rect');
  tapPanel('SoundBtnA');
  assert.equal(router.optionStateOf().tab, 'sound', 'native SoundBtnA switches to sound');
  assert.deepEqual({ ...rowOf('GamePlayBtnA').rect }, { x: 0, y: 444, w: 150, h: 80 }, 'GamePlayBtnA anchored rect');
  tapPanel('GamePlayBtnA');
  assert.equal(router.optionStateOf().tab, 'gameplay', 'native GamePlayBtnA switches back to gameplay');
  assert.ok(router.rowsOf('options').some((r) => r.panel === 'SoundBtnA'), 'SoundBtnA returns on the gameplay bank');
});

/* ------------------------- TalkS / MapName / BigGoal / HUD ------------------------- */

test('wave2 TalkS: no hard scrim, SET_5:47 divider, live gleam cut, clipped box, native choice chrome', () => {
  const ops = planRoP5TalkChrome({
    printForm: 'S', surface: SURFACE, cutIdx: 7, tick: 42,
    choiceRows: [{ text: { x: 100, y: 200, w: 300, h: 40 }, touch: { x: 100, y: 200, w: 300, h: 40 } }],
    pressedChoiceIdx: 0,
  });
  assert.ok(!ops.some((op) => op.role === 'talk-box-scrim'), 'no non-native scrim rect');
  const box = ops.find((op) => op.role === 'talk-box');
  assert.equal(box.sprite.setNo, 5);
  assert.equal(box.sprite.dataIdx, 0);
  assert.equal(box.sprite.cutIdx, 7, 'live gleam cut forwarded');
  assert.equal(box.sprite.tick, 42, 'live gleam tick forwarded');
  assert.deepEqual(box.clip, { x: 0, y: 395, w: 960, h: 245 }, 'talk-box clipped cleanly at H');
  const divider = ops.find((op) => op.sprite?.dataIdx === 47);
  assert.ok(divider, 'SET_5:47 divider op exists');
  assert.equal(divider.sprite.setNo, 5);
  assert.equal(divider.x, 417, 'native 1_17.bin TalkS divider anchor x=417');
  assert.equal(divider.y, 640 - 48);
  assert.ok(!ops.some((op) => op.role === 'choice-band'), 'no wireframe choice band');
  assert.ok(ops.some((op) => op.sprite?.setNo === 32), 'native SET_32 choice chrome painted');
});

test('wave2 TalkS marker: height has no +1 (pose adds its own +5)', () => {
  const bytes = new TextEncoder().encode('A');
  const measure = (_b, _p, len) => len * 10;
  const overlay = rop5BuildPlayTalkOverlay({
    print: {
      bytes, layout: { lines: [{}] },
      tw: { current: 2, widths: [10, 10], first: 0, max: 5, revealed: 20, cursorX: 20 },
      maxLines: 2, anchor: { x: 0, y: 0, align: 0 }, align: 0,
    },
    printWindow: true, printForm: 'S', rawNames: [], choiceState: null, choiceOpen: false,
    choiceRows: null, choiceColorsOf: () => ({ fill: 0xffffffff, outline: 0xff000000 }),
    smallUi: false, surface: SURFACE, tables: null,
    playFont: { family: 'sans-serif', size: 16, height: 16, lineHeight: 4, measure },
    printStyle: { fill: 0xffffffff, outline: 0xff000000 }, measureBytes: measure,
  });
  assert.equal(overlay.marker.height, overlay.print.box.origin.y + 2 * 16, 'no off-by-one line');
});

test('wave2 MapName: two ribbons carry name + subName; BigGoal uses SET_70 sprites', () => {
  const plan = planRoP5Scene({
    viewW: 960, viewH: 640,
    mapName: { active: true, name: '폐쇄된 공사장', subName: '서대문구 북아현동', state: 1, alpha: 100, tick: 3 },
  });
  const texts = plan.ops.filter((op) => op.kind === 'mapname').map((op) => op.text);
  assert.ok(texts.includes('폐쇄된 공사장'), 'upper ribbon name');
  assert.ok(texts.includes('서대문구 북아현동'), 'lower ribbon subName');
  const ribbons = plan.ops.filter((op) => op.role === 'mapname-upper' || op.role === 'mapname-lower');
  assert.equal(ribbons.length, 2, 'two SET_70 ribbons');
  assert.ok(ribbons.every((op) => op.sprite.setNo === 70), 'ribbons are SET_70');

  const big = planRoP5BigGoalOps(
    { text: '공사현장에서 나가라', state: 'hold', tick: 5 },
    SURFACE,
  );
  const sprites = big.filter((op) => op.kind === 'sprite');
  assert.ok(sprites.length > 0, 'BigGoal sprites planned');
  assert.ok(sprites.every((op) => op.sprite.setNo === 70 && op.sprite.dataIdx >= 6 && op.sprite.dataIdx <= 17),
    'BigGoal sprites are SET_70:6..17');
  const rec = recordingCtx();
  const fake = fakeAssets();
  const form27 = parseRoP5Form(
    new Uint8Array(fs.readFileSync(path.join(ROOT, 'public/assets5/blobs/gameui.png/1_26.bin'))),
    { formIndex: 26 },
  );
  const banner = createCflUiBannerForm(form27, { text: '공사현장에서 나가라', phase: 'idle', surface: SURFACE });
  const ops = [];
  drawCflUiForm(rec.ctx, banner.form, fake.assets, { traceSink: (op) => ops.push(op) });
  assert.ok(ops.length > 0, 'BigGoal Form 27 cfl-ui painted');
  assert.ok(fake.setNos.includes(70), 'BigGoal reads SET_70');
  assert.ok(rec.texts.some((t) => t.text === '공사현장에서 나가라'), 'BigGoal text painted');
});

test('wave2 HUD: unread + observe badge counts ride the hud ops', () => {
  const ops = roP5HudFormOps({ surface: SURFACE, unreadCount: 12, observeVisible: true, observeCount: 7 });
  assert.equal(ops.find((op) => op.role === 'hud-unread-count')?.text, '12');
  assert.equal(ops.find((op) => op.role === 'hud-observe-count')?.text, '7');
});

/* ------------------------- session state machine ------------------------- */

function tapAt(mock, handle, x, y) {
  mock.emitPointer('pointerdown', { clientX: x, clientY: y });
  mock.emitPointer('pointerup', { clientX: x, clientY: y });
  handle.frame();
}

async function skipLogoToTitle(mock, handle) {
  tapAt(mock, handle, 480, 320);
  assert.equal(handle.logo()?.snapshot().substate, 1, 'first logo tap advances Kakao (0) to headphone (1)');
  await Promise.resolve(); // flush the input bridge same-signature dedupe window
  tapAt(mock, handle, 480, 320);
  assert.equal(handle.logo(), null, 'logo handed over to title');
}

test('wave2 session: Logo -> Title -> RouteMap(43) -> Intro(44) -> InGame', async () => {
  const { runtime, mock, handle } = await bootRoP5Host();
  try {
    const canvas = mock.canvas;
    assert.equal(canvas.dataset.rop5State, 'logo', 'boot lands in State 1 Logo');
    assert.equal(canvas.dataset.rop5Form, 'logo');
    assert.ok(handle.logo(), 'logo state mounted');

    await skipLogoToTitle(mock, handle);
    assert.equal(canvas.dataset.rop5State, 'title');
    assert.equal(canvas.dataset.rop5Form, '53');

    handle.key(13); // Enter: route destination (never guest)
    handle.frame();
    assert.equal(canvas.dataset.rop5State, 'route');
    assert.equal(canvas.dataset.rop5Form, '43');
    assert.equal(canvas.dataset.rop5RouterStack, 'route');

    const router = handle.router();
    const node = router.rowsOf('route').find((r) => r.kind === 'route-node' && r.chapter === 0);
    assert.ok(node, 'EP.1 route node present');
    tapAt(mock, handle, node.rect.x + Math.round(node.rect.w / 2), node.rect.y + Math.round(node.rect.h / 2));
    assert.equal(canvas.dataset.rop5State, 'title');
    assert.equal(canvas.dataset.rop5Form, '44', 'route node opens Form 44 Intro');

    tapAt(mock, handle, 790, 585); // Intro Start (RBB1)
    for (let i = 0; i < 40 && handle.play().status().phase === 'menu'; i += 1) handle.frame();
    const status = handle.play().status();
    assert.equal(status.chapter, 0, 'EP.1 chapter entered');
    assert.notEqual(status.phase, 'menu', 'play left the title menu into the episode');
  } finally {
    runtime.dispose();
    mock.dispose();
  }
});

test('wave2 session: guest tap skips RouteMap/Intro straight into EP.1 play', async () => {
  const { runtime, mock, handle } = await bootRoP5Host();
  try {
    const canvas = mock.canvas;
    await skipLogoToTitle(mock, handle);
    assert.equal(canvas.dataset.rop5Form, '53');
    tapAt(mock, handle, 471, 576); // guest button (reg 29) centre on Form 53
    for (let i = 0; i < 40 && handle.play().status().phase === 'menu'; i += 1) handle.frame();
    assert.equal(canvas.dataset.rop5Guest, '1', 'guest mode marked');
    assert.equal(canvas.dataset.rop5State, 'play');
    assert.equal(canvas.dataset.rop5Form, '1');
    assert.equal(handle.router().stackOf().length, 0, 'no RouteMap stack on the guest path');
    assert.equal(handle.play().status().chapter, 0, 'EP.1 entered directly');
  } finally {
    runtime.dispose();
    mock.dispose();
  }
});

test('wave2 session: Escape on Title opens the F59 exit confirm', async () => {
  const { runtime, mock, handle } = await bootRoP5Host();
  try {
    const canvas = mock.canvas;
    await skipLogoToTitle(mock, handle);
    assert.equal(canvas.dataset.rop5State, 'title');
    mock.emitKey('keydown', { key: 'Escape', code: 'Escape' });
    assert.equal(canvas.dataset.rop5RouterStack, 'confirm');
    assert.equal(canvas.dataset.rop5Popup, 'confirm');
  } finally {
    runtime.dispose();
    mock.dispose();
  }
});

test('wave2 session: Logo splash publishes painted substate 0, scales by designSurface, advances 0->1->title', async () => {
  const { runtime, mock, handle } = await bootRoP5Host({ rect: { width: 1200, height: 800 } });
  try {
    const canvas = mock.canvas;
    assert.equal(canvas.dataset.rop5State, 'logo', 'boot lands in State 1 Logo');
    assert.equal(canvas.dataset.rop5Form, 'logo');
    assert.equal(canvas.dataset.rop5Paint, 'painted');
    assert.equal(canvas.dataset.rop5LogoSubstate, '0');
    assert.equal(handle.logo()?.snapshot().substate, 0);
    assert.equal(canvas.dataset.rop5Surface, '1200x800');

    const ctx = mock.canvas.getContext('2d');
    const before = ctx.calls.length;
    handle.frame();
    const logoCalls = ctx.calls.slice(before);
    assert.ok(
      logoCalls.some((c) => c.name === 'setTransform' && c.args[0] === 1.25 && c.args[3] === 1.25),
      'logo frame scales designSurface 960x640 onto the 1200x800 backing canvas',
    );
    assert.equal(canvas.dataset.rop5LogoSubstate, '0', 'a plain step stays on Kakao substate 0');

    tapAt(mock, handle, 480, 320);
    assert.equal(canvas.dataset.rop5State, 'logo');
    assert.equal(canvas.dataset.rop5Form, 'logo');
    assert.equal(canvas.dataset.rop5LogoSubstate, '1', 'first tap advances 0 -> 1');
    assert.equal(handle.logo()?.snapshot().substate, 1);
    assert.equal(canvas.dataset.rop5Paint, 'painted');

    handle.key(32); // Space
    handle.frame();
    assert.equal(handle.logo(), null, 'second advance hands over to title');
    assert.equal(canvas.dataset.rop5State, 'title');
    assert.equal(canvas.dataset.rop5Form, '53');
  } finally {
    runtime.dispose();
    mock.dispose();
  }
});

test('wave2 session: RouteMap owns the surface without Title paintFrame underneath', async () => {
  const { runtime, mock, handle } = await bootRoP5Host();
  try {
    const canvas = mock.canvas;
    await skipLogoToTitle(mock, handle);
    handle.key(13); // Enter: route destination (never guest)
    handle.frame();
    assert.equal(canvas.dataset.rop5State, 'route');
    assert.equal(canvas.dataset.rop5Form, '43');
    assert.equal(canvas.dataset.rop5RouterStack, 'route');
    assert.ok((handle.router()?.stackOf?.() ?? []).some((f) => f.screen === 'route'), 'route frame on the router stack');

    const boot = handle.boot();
    const originalPaintFrame = boot.paintFrame;
    let paintFrameCalls = 0;
    boot.paintFrame = (...args) => { paintFrameCalls += 1; return originalPaintFrame(...args); };
    handle.frame();
    assert.equal(paintFrameCalls, 0, 'stepTitleFrame does not paint Form 53 under Form 43 RouteMap');
    assert.equal(canvas.dataset.rop5Paint, 'painted', 'RouteMap layer itself painted');
    assert.equal(canvas.dataset.rop5State, 'route');

    paintFrameCalls = 0;
    mock.emitPointer('pointermove', { clientX: 10, clientY: 10 });
    assert.equal(paintFrameCalls, 0, 'repaintTitleFrame does not paint Form 53 under Form 43 RouteMap');
    assert.equal(canvas.dataset.rop5Paint, 'painted', 'repainted RouteMap layer painted');
    boot.paintFrame = originalPaintFrame;
  } finally {
    runtime.dispose();
    mock.dispose();
  }
});
