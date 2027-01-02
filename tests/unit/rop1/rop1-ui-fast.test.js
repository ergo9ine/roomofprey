// Consolidated unit suite (11 source files): tests/unit/rop1/rop1-ui-fast.test.js
import { describe as __suiteDescribe } from 'node:test';
import { isRoomIdle } from '../../../src/packs/rop1/application/player-actions.js';
import { insertItem } from '../../../src/platform/classic/state.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { miniBackgroundPlan } from '../../../src/packs/rop1/domain/minigames/compose.js';
import { presentId0Mini, restoreId0Mini } from '../../../src/packs/rop1/presentation/minigames/present.js';
import { mountMiniGame } from '../../../src/packs/rop1/presentation/minigames/view.js';
import { ASCII_ADVANCE, ASCII_EXTENT, createBitmapFont, KOREAN_ADVANCE, KOREAN_EXTENT } from '../../../src/platform/classic/font.js';
import { acquisitionFramePhase, paintAcquisition, validateAcquisitionAssets } from '../../../src/packs/rop1/presentation/render/native-acquisition.js';
import { alphaForPhase, buildNativeChoicePlan, emphasizedForPhase, paintNativeChoice, validateNativeChoiceAssets } from '../../../src/packs/rop1/presentation/render/native-choice.js';
import { CREDITS_BAND_BOTTOM_ALPHAS, CREDITS_BAND_BOTTOM_YS, CREDITS_BAND_TOP_ALPHAS, CREDITS_BAND_TOP_YS, CREDITS_GLYPH_HEIGHT, CREDITS_LINE_HEIGHT, CREDITS_TEXT_COLOR, CREDITS_TEXT_POS, creditsPlan, layoutCreditsPlainText, paintCreditsPlan, paintCreditsPlanGuarded, prepareAndPaintCredits } from '../../../src/packs/rop1/presentation/render/native-credits.js';
import { gameOverPlan, movieBarAlpha, movieBarHeight, paintGameOverPlan, paintGameOverPlanGuarded, prepareAndPaintGameOver } from '../../../src/packs/rop1/presentation/render/native-game-over.js';
import { buildCharacterOverviewOps, buildKeywordOverviewOps, buildOptionsOverviewOps, captureCharLeafForOverview, captureKeywordLeafForOverview, initOverviewPresentation, overviewCommitValid, overviewFullInitialize, overviewKeyboardTabChange, paintOverviewPreview, secondaryTabIconDecision, validateOverviewArt } from '../../../src/packs/rop1/presentation/render/native-menu-overview.js';
import { describeNativeMenuDraw, paintNativeMenu } from '../../../src/packs/rop1/presentation/render/native-menu.js';
import { characterListPlan, createRecordingAdapter, keywordMenuPlan, optionsPlan } from '../../../src/packs/rop1/presentation/render/native-secondary-menu.js';
import { TITLE_FRAME_COUNT, titleDrawList, titleLayout } from '../../../src/packs/rop1/presentation/render/title.js';
import { getKeywordCategory, getUiText, loadCatalogs } from '../../../src/resources/catalogs.js';
import { loadLinkedText } from '../../../src/resources/linked-text.js';
import { getRtcm } from '../../../src/resources/native-menu-text.js';
import { loadSprites } from '../../../src/resources/sprites.js';
import { ACQUIRE_ARROW, ACQUIRE_COMMON, ACQUIRE_FILL_ALPHA, ACQUIRE_FRAME, ACQUIRE_ICON, ACQUIRE_NAME, ACQUIRE_OK_RECT, ACQUIRE_SUB_ICON, acquireOkAt, describeAcquisitionDraw, mountNativeAcquisitionLayer } from '../../../src/packs/rop1/presentation/ui/native-acquisition.js';
import { CHOICE_PHASE_ACTIVE, choiceMenuWidth, computeChoiceLayout, createNativeChoice, hfChoiceLineCount, mountNativeChoiceLayer, wrapChoiceLabel } from '../../../src/packs/rop1/presentation/ui/native-choice.js';
import { createNativeCredits, CREDITS_BGM_ID, CREDITS_GLYPH_CLEARANCE, CREDITS_ROW_STRIDE, creditsBandHeight, creditsBgmIntent, creditsFadeForCounter, creditsLastLineY, creditsLineCount, creditsRollEndYForLineCount, FAST_STEP, isCreditsRollCleared, NORMAL_STEP, PHASE0_Y0, phase0ClearThresholdForLineCount, phase0ThresholdForLineCount, PHASE1_THRESHOLD, PHASE2_THRESHOLD } from '../../../src/packs/rop1/presentation/ui/native-credits.js';
import { ALPHA_STATE12, ALPHA_STATE9, alphaDrawKind, alphaForNewState, BACKDROP_RGB, CHILD6, CHILD7, createNativeGameOver, FLOWER, MOVIE_BAR_HEIGHT_400, nextStateForKind, REC0_ORIGIN, resourceSpecForKind, SKY_FOOTER, SKY_REM1, SKY_REM2_A, SKY_REM2_B, SKY_Y0 } from '../../../src/packs/rop1/presentation/ui/native-game-over.js';
import { createNativeMenu, mountNativeMenuLayer, NATIVE_MENU } from '../../../src/packs/rop1/presentation/ui/native-menu.js';
import { buildCharacterRows, buildKeywordEnabledIds, CANCEL_ZONE, createCharacterList, createKeywordMenu, createMenuOwner, createOptionsMenu, createQuitMenu, mountQuitMenu, quitKey, quitRowZone, quitTouch, scrollBarHalfRects } from '../../../src/packs/rop1/presentation/ui/native-secondary-menu.js';
import { clear, describeCharacters, describeChoice, describeGameOver, describeInventory, describeKeywords, describePendingRequest, describePopup, describeProfile, describeSaveSlots, describeTimer, describeTitle, h, mountCharacters, mountChoice, mountGameOver, mountInventory, mountKeywords, mountPendingRequest, mountPopup, mountProfile, mountSaveSlots } from '../../../src/packs/rop1/presentation/ui/panels.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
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

// --- tests/minigames-frame-surface.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("minigames-frame-surface", async () => {
/** Minigame frame surface: one 240x400 canvas + hit layer, no chrome, timer visible. */

/* ---- minimal DOM double ---- */

class El {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.nodeType = 1;
    this.className = '';
    this.textContent = '';
    this.style = {};
    this.children = [];
    this._parent = null;
    this._listeners = [];
    this._attrs = new Map();
    this.disabled = false;
    this.type = '';
  }
  get parentNode() { return this._parent; }
  set innerHTML(v) {
    String(v);
    for (const c of this.children) c._parent = null;
    this.children = [];
  }
  get innerHTML() { return ''; }
  append(...nodes) {
    for (const n of nodes) {
      n._parent = this;
      this.children.push(n);
    }
  }
  setAttribute(k, v) { this._attrs.set(k, String(v)); }
  addEventListener(type, fn) { this._listeners.push({ type, fn }); }
  click() {
    if (this.disabled) return;
    for (const l of [...this._listeners]) {
      if (l.type === 'click') l.fn.call(this, { preventDefault() {} });
    }
  }
}

class CanvasEl extends El {
  constructor(recorder) {
    super('canvas');
    this.width = 0;
    this.height = 0;
    this._recorder = recorder;
  }
  getContext() { return this._recorder; }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: this.width || 240, height: this.height || 400 };
  }
}

function makeRecorder() {
  return {
    fillRects: [],
    texts: [],
    fillStyle: '',
    globalAlpha: 1,
    imageSmoothingEnabled: true,
    fillRect(x, y, w, h) { this.fillRects.push([x, y, w, h]); },
    strokeRect() {},
    drawImage() {},
    set strokeStyle(v) { this._stroke = v; },
    get strokeStyle() { return this._stroke; },
  };
}

function installDom(t, recorder) {
  const prev = { document: globalThis.document, window: globalThis.window, Image: globalThis.Image };
  globalThis.document = {
    createElement: (tag) => (tag === 'canvas' ? new CanvasEl(recorder) : new El(tag)),
  };
  globalThis.window = undefined;
  globalThis.Image = class {
    set src(u) {
      this._src = u;
      setTimeout(() => { if (this.onerror) this.onerror(new Error('no art')); }, 0);
    }
    get src() { return this._src; }
  };
  t.afterEach(() => {
    globalThis.document = prev.document;
    globalThis.window = prev.window;
    globalThis.Image = prev.Image;
  });
}

const walk = (root, pred, out = []) => {
  if (pred(root)) out.push(root);
  for (const c of root.children || []) walk(c, pred, out);
  return out;
};
const byClass = (root, cls) => walk(root, (n) => (n.className || '').split(' ').includes(cls));

function manualScheduler() {
  const pending = [];
  return {
    requestFrame(cb) { pending.push(cb); return pending.length; },
    cancelFrame() {},
    run(t) { const jobs = pending.splice(0); for (const cb of jobs) cb(t); },
  };
}

describe('minigames frame surface: native 240x400 surface', () => {
  it('one 240x400 canvas + hit layer; no title/state chrome; timer visible in ID0', (t) => {
    const recorder = makeRecorder();
    installDom(t, recorder);
    const scheduler = manualScheduler();
    let now = 0;
    const container = new El('div');
    const handle = mountMiniGame(container, {
      id: 0, now: () => now, scheduler, timerRemainingMs: () => 60000,
    });
    const root = container.children[0];
    // Single persistent canvas at native geometry.
    const canvases = walk(root, (n) => n.tagName === 'CANVAS');
    assert.equal(canvases.length, 1);
    assert.equal(canvases[0].width, 240);
    assert.equal(canvases[0].height, 400);
    // Same CSS box as canvas#game: width 100%, 240/400, pixelated.
    const style = walk(root, (n) => n.tagName === 'STYLE')[0].textContent;
    assert.ok(style.includes('width:100%'));
    assert.ok(style.includes('aspect-ratio:240/400'));
    assert.ok(style.includes('image-rendering:pixelated'));
    assert.ok(style.includes('position:absolute;inset:0'));
    // No visible chrome classes anywhere in the frame.
    assert.equal(byClass(root, 'mg-title').length, 0);
    assert.equal(byClass(root, 'mg-state').length, 0);
    // Hit layer exists over the picture (ID0 keeps its verified
    // .mg-wall-stage/.mg-wall-grid overlay at identical geometry);
    // aria-only status mirrors state.
    assert.ok(byClass(root, 'mg-hit').length === 1 || byClass(root, 'mg-wall-stage').length === 1,
      'transparent hit layer over the picture');
    assert.equal(byClass(root, 'mg-status').length, 1);
    // Timer digits are painted during ID0 (fallback rect at native x178 y6).
    assert.ok(recorder.fillRects.some(([x, y]) => x === 178 && y === 6),
      `timer readout painted, got ${JSON.stringify(recorder.fillRects.slice(0, 4))}`);
    // Exit is a rule boundary for ID0 (disabled); confirm stays available.
    const exit = byClass(root, 'mg-btn').find((b) => b.textContent === '나가기');
    assert.equal(exit.disabled, true);
    handle.destroy();
  });

  it('exit lives only for ID3; cached-background plan per family', (t) => {
    const recorder = makeRecorder();
    installDom(t, recorder);
    const scheduler = manualScheduler();
    const container = new El('div');
    const slate = mountMiniGame(container, { id: 3, now: () => 0, scheduler });
    const sroot = container.children[0];
    byClass(sroot, 'mg-btn').find((b) => b.textContent === '확인').click();
    const exit = byClass(sroot, 'mg-btn').find((b) => b.textContent === '나가기');
    assert.equal(exit.disabled, false);
    slate.destroy();
    const lock = mountMiniGame(container, { id: 4, now: () => 0, scheduler });
    const lroot = container.children[0];
    assert.equal(byClass(lroot, 'mg-btn').find((b) => b.textContent === '나가기').disabled, true);
    lock.destroy();
    assert.deepEqual(miniBackgroundPlan(0), { kind: 'bands', originRecord: 'mt/_IMG_M_19' });
    assert.deepEqual(miniBackgroundPlan(1), { kind: 'dimmedMap', originRecord: 'mt/_IMG_M_19', originMap: 19 });
    assert.deepEqual(miniBackgroundPlan(5), { kind: 'dimmedMap', originRecord: 'mt/_IMG_M_25', originMap: 25 });
  });

  it('presentation fills the frame and restores the panel style', () => {
    const frameWrap = new El('div');
    const gameCanvas = new El('canvas');
    const panels = new El('div');
    const miniPanel = new El('section');
    miniPanel.style = { position: '', inset: '', width: '', height: '' };
    const env = { frameWrap, gameCanvas, panels, miniPanel };
    const token = presentId0Mini(env);
    assert.ok(token);
    assert.equal(miniPanel.style.position, 'absolute');
    assert.equal(miniPanel.style.inset, '0');
    assert.equal(restoreId0Mini(env, token), true);
    assert.equal(miniPanel.style.position, '');
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-acquisition.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-acquisition", async () => {
/** Unit tests for the original type0/1/2 acquisition popup seam. */

describe('acquisition frame geometry', () => {
  it('frame is 117x51 at 61,131 with inclusive border 61..177/131..181', () => {
    assert.deepEqual({ ...ACQUIRE_FRAME }, { x: 61, y: 131, w: 117, h: 51 });
    assert.equal(ACQUIRE_FRAME.x + ACQUIRE_FRAME.w - 1, 177);
    assert.equal(ACQUIRE_FRAME.y + ACQUIRE_FRAME.h - 1, 181);
  });
  it('icon/name/common/arrow anchors match the seam', () => {
    assert.deepEqual({ ...ACQUIRE_ICON }, { x: 79, y: 148, anchor: 0x12 });
    assert.deepEqual({ ...ACQUIRE_SUB_ICON }, { x: 73, y: 143, anchor: 9 });
    assert.deepEqual({ ...ACQUIRE_NAME }, { x: 92, y: 143, color: [232, 173, 74] });
    assert.deepEqual({ ...ACQUIRE_COMMON }, { x: 91, y: 161, color: [255, 255, 255] });
    assert.deepEqual({ ...ACQUIRE_ARROW }, { x: 166, y: 174, anchor: 9, child: 4 });
    assert.equal(ACQUIRE_FILL_ALPHA, 140 / 255);
  });
  it('OK touch is exactly the frame; outside points never ack', () => {
    assert.deepEqual([...ACQUIRE_OK_RECT], [61, 131, 117, 51]);
    assert.equal(acquireOkAt(61, 131), true);
    assert.equal(acquireOkAt(177, 181), true);
    assert.equal(acquireOkAt(60, 131), false);
    assert.equal(acquireOkAt(178, 131), false);
    assert.equal(acquireOkAt(61, 182), false);
    assert.equal(acquireOkAt(NaN, 131), false);
  });
});

describe('acquisition draw plan', () => {
  it('type0 plans carry icon/name/common with no description field', () => {
    const ops = describeAcquisitionDraw({ type: 0, itemId: 7, name: '핀', common: '아이템 입수' });
    assert.equal(ops.kind, 'native-acquisition');
    assert.equal(ops.itemId, 7);
    assert.equal(ops.name, '핀');
    assert.equal(ops.common, '아이템 입수');
    assert.deepEqual({ ...ops.icon }, { x: 79, y: 148, anchor: 0x12 });
    assert.equal(ops.iconSource, 'rmi');
    assert.equal(ops.iconChild, 7);
    assert.ok(!('dsc' in ops) && !('text' in ops) && !('description' in ops));
  });
  it('type1/2 plans share the frame with the (73,143) anchor-9 icon and exact subject/common', () => {
    const char = describeAcquisitionDraw({ type: 1, characterRow: 3, name: '홍길동', common: '캐릭터 갱신' });
    assert.equal(char.kind, 'native-acquisition');
    assert.equal(char.type, 1);
    assert.equal(char.characterRow, 3);
    assert.equal(char.name, '홍길동');
    assert.equal(char.common, '캐릭터 갱신');
    assert.deepEqual({ ...char.icon }, { x: 73, y: 143, anchor: 9 });
    assert.equal(char.iconSource, 'gameUi');
    assert.equal(char.iconChild, 0);
    assert.deepEqual({ ...char.frame }, { x: 61, y: 131, w: 117, h: 51 });
    assert.deepEqual({ ...char.arrow }, { x: 166, y: 174, anchor: 9, child: 4 });
    assert.ok(!('dsc' in char) && !('text' in char) && !('description' in char));
    const keyword = describeAcquisitionDraw({ type: 2, keywordId: 5, name: '열쇠', common: '키워드 입수' });
    assert.equal(keyword.type, 2);
    assert.equal(keyword.keywordId, 5);
    assert.deepEqual({ ...keyword.icon }, { x: 73, y: 143, anchor: 9 });
    assert.equal(keyword.iconSource, 'rmkw');
    assert.equal(keyword.iconChild, 0);
    assert.ok(!('dsc' in keyword) && !('text' in keyword) && !('description' in keyword));
  });
  it('unknown types and bad ids yield no plan', () => {
    assert.equal(describeAcquisitionDraw({ type: 3, itemId: 3 }), null);
    assert.equal(describeAcquisitionDraw({ type: 0, itemId: -1 }), null);
    assert.equal(describeAcquisitionDraw({ type: 0 }), null);
    assert.equal(describeAcquisitionDraw({ type: 1, characterRow: -1 }), null);
    assert.equal(describeAcquisitionDraw({ type: 1 }), null);
    assert.equal(describeAcquisitionDraw({ type: 1, itemId: 3 }), null);
    assert.equal(describeAcquisitionDraw({ type: 2, keywordId: -1 }), null);
    assert.equal(describeAcquisitionDraw({ type: 2 }), null);
    assert.equal(describeAcquisitionDraw({ type: 2, itemId: 3 }), null);
  });
  it('frame phase is y-1 exactly when MainFrame%6==1', () => {
    assert.equal(acquisitionFramePhase(1), true);
    assert.equal(acquisitionFramePhase(7), true);
    assert.equal(acquisitionFramePhase(0), false);
    assert.equal(acquisitionFramePhase(6), false);
  });
});

describe('acquisition paint', () => {
  function fakeRenderer() {
    const calls = [];
    return {
      calls,
      font: {},
      ctx: {
        canvas: { width: 240, height: 400 },
        save() { calls.push(['save']); },
        restore() { calls.push(['restore']); },
        getImageData(x, y, width, height) {
          calls.push(['getImageData', x, y, width, height]);
          return { width, height, data: new Uint8ClampedArray(width * height * 4) };
        },
        putImageData(image, x, y) { calls.push(['putImageData', x, y, image.width, image.height]); },
        strokeRect(...a) { calls.push(['strokeRect', ...a]); },
        set globalAlpha(v) { calls.push(['alpha', v]); },
        set fillStyle(v) { calls.push(['fill', v]); },
        set strokeStyle(v) { calls.push(['stroke', v]); },
        set lineWidth(v) { calls.push(['lineWidth', v]); },
      },
      drawAnchored(img, x, y, anchor) { calls.push(['image', img, x, y, anchor]); },
      drawRunText(text, x, y, color, align) { calls.push(['text', text, x, y, color, align]); },
    };
  }
  const plan = () => describeAcquisitionDraw({ type: 0, itemId: 2, name: '핀', common: '아이템 입수' });
  it('paints fill/border/icon/name/common/arrow from original art only', () => {
    const renderer = fakeRenderer();
    paintAcquisition(renderer, plan(), { rmi: { 2: 'icon2' }, rmgc: [0, 1, 2, 3, 'arrow4'] }, false);
    const kinds = renderer.calls.map((c) => c[0]);
    assert.deepEqual(kinds.slice(0, 3), ['save', 'getImageData', 'putImageData']);
    assert.deepEqual(renderer.calls[1], ['getImageData', 61, 131, 117, 51]);
    assert.deepEqual(renderer.calls[2], ['putImageData', 61, 131, 117, 51]);
    assert.ok(kinds.includes('image') && kinds.includes('text'));
    assert.deepEqual(
      renderer.calls.find((c) => c[0] === 'image' && c[1] === 'icon2').slice(2),
      [79, 148, 0x12],
    );
    assert.deepEqual(
      renderer.calls.filter((c) => c[0] === 'text').map((c) => [c[1], c[2], c[3], c[4], c[5]]),
      [
        ['핀', 92, 143, 'rgb(232,173,74)', 'left'],
        ['아이템 입수', 91, 161, 'rgb(255,255,255)', 'left'],
      ],
    );
    assert.deepEqual(
      renderer.calls.find((c) => c[0] === 'image' && c[1] === 'arrow4').slice(2),
      [166, 174, 9],
    );
  });
  it('frame phase drops the arrow one pixel', () => {
    const renderer = fakeRenderer();
    paintAcquisition(renderer, plan(), { rmi: { 2: 'icon2' }, rmgc: [0, 1, 2, 3, 'arrow4'] }, true);
    assert.deepEqual(
      renderer.calls.find((c) => c[0] === 'image' && c[1] === 'arrow4').slice(2),
      [166, 173, 9],
    );
  });
  it('missing art throws instead of guessing', () => {
    const renderer = fakeRenderer();
    assert.throws(() => validateAcquisitionAssets(plan(), { rmi: {}, rmgc: [0, 1, 2, 3, 4] }), /p\/RMI/);
    assert.throws(() => validateAcquisitionAssets(plan(), { rmi: { 2: 'i' }, rmgc: [] }), /p\/RMGC/);
    assert.throws(() => paintAcquisition(renderer, plan(), { rmi: {}, rmgc: [0, 1, 2, 3, 4] }), /p\/RMI/);
  });
  it('type1 paints the p/_IMG_G_UI child-0 icon at (73,143) anchor 9', () => {
    const renderer = fakeRenderer();
    const ops = describeAcquisitionDraw({ type: 1, characterRow: 3, name: '홍길동', common: '캐릭터 갱신' });
    paintAcquisition(renderer, ops, { gameUi: ['person0'], rmgc: [0, 1, 2, 3, 'arrow4'] }, false);
    assert.deepEqual(
      renderer.calls.find((c) => c[0] === 'image' && c[1] === 'person0').slice(2),
      [73, 143, 9],
    );
    assert.deepEqual(
      renderer.calls.filter((c) => c[0] === 'text').map((c) => [c[1], c[2], c[3], c[4], c[5]]),
      [
        ['홍길동', 92, 143, 'rgb(232,173,74)', 'left'],
        ['캐릭터 갱신', 91, 161, 'rgb(255,255,255)', 'left'],
      ],
    );
    assert.throws(() => validateAcquisitionAssets(ops, { gameUi: [], rmgc: [0, 1, 2, 3, 4] }), /p\/_IMG_G_UI/);
    assert.throws(() => validateAcquisitionAssets(ops, { gameUi: ['p'], rmgc: [] }), /p\/RMGC/);
  });
  it('type2 paints the p/RMKW child-0 icon at (73,143) anchor 9', () => {
    const renderer = fakeRenderer();
    const ops = describeAcquisitionDraw({ type: 2, keywordId: 5, name: '열쇠', common: '키워드 입수' });
    paintAcquisition(renderer, ops, { rmkw: ['kw0'], rmgc: [0, 1, 2, 3, 'arrow4'] }, true);
    assert.deepEqual(
      renderer.calls.find((c) => c[0] === 'image' && c[1] === 'kw0').slice(2),
      [73, 143, 9],
    );
    assert.deepEqual(
      renderer.calls.find((c) => c[0] === 'image' && c[1] === 'arrow4').slice(2),
      [166, 173, 9],
    );
    assert.throws(() => validateAcquisitionAssets(ops, { rmkw: [], rmgc: [0, 1, 2, 3, 4] }), /p\/RMKW/);
  });
  it('unknown popup types are rejected, never painted', () => {
    const renderer = fakeRenderer();
    assert.throws(() => validateAcquisitionAssets({ kind: 'native-acquisition', type: 9 }, { rmgc: [0, 1, 2, 3, 4] }), /unknown popup type/);
    assert.throws(() => paintAcquisition(renderer, { kind: 'native-acquisition', type: 9 }, { rmgc: [0, 1, 2, 3, 4] }), /unknown popup type/);
  });
});

describe('acquisition layer control', () => {
  function fakeDoc() {
    const buttons = [];
    return {
      buttons,
      createElement(tag) {
        const listeners = {};
        const el = {
          tag,
          attrs: {},
          style: {},
          children: [],
          setAttribute(k, v) { el.attrs[k] = v; },
          getAttribute(k) { return el.attrs[k] ?? null; },
          addEventListener(name, fn) { listeners[name] = fn; },
          append(child) { el.children.push(child); },
          click() { listeners.click?.(); },
        };
        if (tag === 'button') buttons.push(el);
        return el;
      },
    };
  }
  it('mounts exactly one transparent OK control with the subject name', () => {
    const doc = fakeDoc();
    const container = { children: [], append(c) { container.children.push(c); }, replaceChildren() { container.children = []; } };
    const model = describeAcquisitionDraw({ type: 0, itemId: 2, name: '핀', common: '아이템 입수' });
    let acked = 0;
    const handle = mountNativeAcquisitionLayer(doc, container, model, { onAck: () => { acked += 1; } });
    assert.equal(doc.buttons.length, 1);
    const btn = doc.buttons[0];
    assert.equal(btn.attrs['data-menu-action'], 'acquire-ok');
    assert.match(btn.attrs['aria-label'], /핀/);
    assert.equal(btn.attrs['aria-label'], '핀 아이템 입수 확인');
    assert.equal(btn.style.left, `${(61 / 240) * 100}%`);
    assert.equal(btn.style.top, `${(131 / 400) * 100}%`);
    assert.equal(btn.style.width, `${(117 / 240) * 100}%`);
    assert.equal(btn.style.height, `${(51 / 400) * 100}%`);
    btn.click();
    assert.equal(acked, 1);
    handle.unmount();
    assert.equal(acked, 1);
    btn.click();
    assert.equal(acked, 1);
  });
  it('mounts exactly one OK control for type1/2 with no duplicated ack surface', () => {
    const doc = fakeDoc();
    const container = { children: [], append(c) { container.children.push(c); }, replaceChildren() { container.children = []; } };
    const model = describeAcquisitionDraw({ type: 2, keywordId: 5, name: '열쇠', common: '키워드 입수' });
    let acked = 0;
    const handle = mountNativeAcquisitionLayer(doc, container, model, { onAck: () => { acked += 1; } });
    assert.equal(doc.buttons.length, 1);
    assert.equal(doc.buttons[0].attrs['data-menu-action'], 'acquire-ok');
    assert.equal(doc.buttons[0].attrs['aria-label'], '열쇠 키워드 입수 확인');
    assert.equal(container.children.length, 1);
    doc.buttons[0].click();
    assert.equal(acked, 1);
    handle.unmount();
    doc.buttons[0].click();
    assert.equal(acked, 1);
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-choice.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-choice", async () => {
/** Isolated native blocking choice menu: geometry, input, phases, paint. */

// Independently stated source constants (task §1): W240/H400, two
// single-line rows => x32, y149 and y176, row width 176, height 20.
const W = 240;
const H = 400;

function stubDoc() {
  const makeEl = (tag) => {
    const el = {
      tag,
      children: [],
      attrs: {},
      listeners: {},
      style: {},
      textContent: '',
      hidden: false,
      disabled: false,
      append(child) { this.children.push(child); return child; },
      appendChild(child) { this.children.push(child); return child; },
      removeChild(child) { this.children = this.children.filter((c) => c !== child); return child; },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      removeAttribute(k) { delete this.attrs[k]; },
      addEventListener(kind, fn) { this.listeners[kind] = fn; },
      querySelector(sel) {
        const m = /^button\[data-choice-action="([^"]+)"\]\[data-index="([^"]+)"\]$/.exec(sel);
        if (!m) return null;
        return el.children.find((c) => c.tag === 'button'
          && c.attrs['data-choice-action'] === m[1]
          && c.attrs['data-index'] === m[2]) ?? null;
      },
      querySelectorAll(sel) {
        const action = /^button\[data-choice-action="([^"]+)"\]$/.exec(sel)?.[1];
        if (!action) return [];
        return el.children.filter((c) => c.tag === 'button' && c.attrs['data-choice-action'] === action);
      },
    };
    Object.defineProperty(el, 'firstChild', { get() { return this.children[0] ?? null; } });
    return el;
  };
  const doc = {
    activeElement: null,
    createElement: (tag) => {
      const el = makeEl(tag);
      el.focus = () => { doc.activeElement = el; };
      return el;
    },
  };
  return doc;
}

function spyCtx() {
  const calls = [];
  return {
    calls,
    ctx: {
      canvas: { width: W, height: H },
      save() { calls.push(['save']); },
      restore() { calls.push(['restore']); },
      fillRect(x, y, w, h) { calls.push(['fillRect', x, y, w, h]); },
      getImageData(x, y, width, height) {
        calls.push(['getImageData', x, y, width, height]);
        return { width, height, data: new Uint8ClampedArray(width * height * 4) };
      },
      putImageData(image, x, y) { calls.push(['putImageData', x, y, image.width, image.height]); },
      drawImage() { calls.push(['drawImage']); },
      set globalAlpha(v) { calls.push(['globalAlpha', v]); },
      get globalAlpha() { return 1; },
      set fillStyle(v) { calls.push(['fillStyle', v]); },
      get fillStyle() { return ''; },
      // Meaningful non-visible drawable probe: only explicitly genuine
      // test-double sources (standing in for real CanvasImageSource)
      // yield a pattern. Property-only or forged shapes throw TypeError
      // exactly like the native brand check; the painter must convert
      // that into a clear unavailable-art error with no visible writes.
      createPattern(image, repetition) {
        calls.push(['createPattern', repetition]);
        if (image && image.__genuineCanvasSource === true) return { __pattern: true };
        throw new TypeError("Failed to execute 'createPattern' on 'CanvasRenderingContext2D': The provided value is not of type '(CanvasImageSource)'");
      },
    },
  };
}

/** Pixel-affecting calls only; the createPattern probe is non-visible. */
function visibleWrites(calls) {
  return calls.filter((c) => c[0] === 'fillRect' || c[0] === 'drawImage' || c[0] === 'strokeRect' || c[0] === 'putImageData');
}

function stubFont() {
  return {
    drawLine(ctx, text, x, y) {
      ctx.fillRect(x, y, String(text).length, 1);
      return { width: 0, drawn: 0 };
    },
  };
}

function stubRenderer(spy, font = stubFont()) {
  return {
    ctx: spy.ctx,
    font,
    drawAnchored() { spy.calls.push(['cursor']); },
  };
}

// Explicitly valid ready-cursor test double: a drawable original source
// with positive dimensions (canvas/ImageBitmap shape). The genuine marker
// stands in for the browser CanvasImageSource brand for the drawable
// probe. Bare `{}` or plain `{width,height}` objects are NOT valid
// doubles and must fail the probe. Plain `{w,h}` shapes fail even earlier.
function readyCursorArt(w = 9, h = 9) {
  return { width: w, height: h, __genuineCanvasSource: true };
}

function readyAssets(font = stubFont()) {
  return { rmgm: [{ width: 17, height: 16 }, readyCursorArt()], font };
}

// ---- bitmap layout behavior ties to the real helpers ----

test('wrap metrics match the recovered bitmap font constants', () => {
  assert.equal(ASCII_ADVANCE, 7);
  assert.equal(ASCII_EXTENT, 6);
  assert.equal(KOREAN_ADVANCE, 11);
  assert.equal(KOREAN_EXTENT, 10);
  // 23 ASCII glyphs fit width 162 (pen 161, last extent 167 would exceed):
  // pen after k advances = 7k; char k+1 fits iff 7k+6 <= 162.
  assert.equal(hfChoiceLineCount('A'.repeat(23), 162), 1);
  assert.equal(hfChoiceLineCount('A'.repeat(24), 162), 2);
  assert.deepEqual(wrapChoiceLabel('A'.repeat(24), 162), ['A'.repeat(23), 'A']);
  // Explicit ';' forces a newline; a zero-length label is 0 lines natively.
  assert.equal(hfChoiceLineCount('가;나', 162), 2);
  // Pin moved 2026-09-20: move-back-means native HF_GetByteLenPrintable
  // (0x47434) returns 0 bytes and rowH = 15*0+5 = 5 for an empty label.
  assert.equal(hfChoiceLineCount('', 162), 0);
});

// ---- geometry: 2/3 rows, multiline, endpoints/gaps ----

test('two single-line rows hit the literal vectors x32/y149/y176', () => {
  assert.equal(choiceMenuWidth(240), 176);
  const layout = computeChoiceLayout(W, H, ['가', '나']);
  assert.equal(layout.B, 176);
  assert.equal(layout.L, 2);
  assert.equal(layout.x, 32);
  assert.equal(layout.y, 149);
  assert.deepEqual([layout.rows[0].x, layout.rows[0].y, layout.rows[0].w, layout.rows[0].h], [32, 149, 176, 20]);
  assert.deepEqual([layout.rows[1].x, layout.rows[1].y, layout.rows[1].w, layout.rows[1].h], [32, 176, 176, 20]);
});

test('three rows follow the same literal y formula', () => {
  const layout = computeChoiceLayout(W, H, ['가', '나', '다']);
  const expectedY = Math.floor((400 - 57 - 10 * 3 - 7 * 2 - 11 * 3 - 4 * (3 - 3)) / 2);
  assert.equal(expectedY, 133);
  assert.equal(layout.y, 133);
  assert.deepEqual(layout.rows.map((r) => r.y), [133, 160, 187]);
  assert.ok(layout.rows.every((r) => r.h === 20 && r.w === 176));
});

test('multiline labels grow rows by 15px and keep the 7px gap', () => {
  const long = 'A'.repeat(24);
  const layout = computeChoiceLayout(W, H, [long, '나']);
  assert.equal(layout.rows[0].lineCount, 2);
  assert.equal(layout.rows[0].h, 15 * 2 + 5);
  assert.equal(layout.rows[1].y, layout.rows[0].y + layout.rows[0].h + 7);
  assert.equal(layout.L, 3);
});

test('narrow framebuffer follows the (W-2)&255 branch', () => {
  assert.equal(choiceMenuWidth(200), 198);
  const layout = computeChoiceLayout(200, 400, ['가', '나']);
  assert.equal(layout.B, 198);
  assert.equal(layout.x, Math.floor((200 - 198) / 2));
});

test('plan preserves exact fill/line endpoints and text origin', () => {
  const choice = createNativeChoice({ id: 'geom', labels: ['가', '나'], W, H });
  const plan = buildNativeChoicePlan(choice.snapshot());
  const row = plan.rows[0];
  assert.deepEqual([row.fill.x, row.fill.y, row.fill.w, row.fill.h], [34, 149, 172, 20]);
  // Approved ROP1-B152 (S10-01): the APK's outer lines stop at y+h-4 (165)
  // leaving asymmetric bottom corners; the port mirrors the top at y+h-3.
  assert.deepEqual([row.outerLeft.x0, row.outerLeft.y0, row.outerLeft.x1, row.outerLeft.y1], [32, 151, 32, 166]);
  assert.deepEqual([row.outerRight.x0, row.outerRight.y0, row.outerRight.x1, row.outerRight.y1], [207, 151, 207, 166]);
  assert.deepEqual([row.innerLeft.x0, row.innerLeft.y0, row.innerLeft.x1, row.innerLeft.y1], [33, 150, 33, 167]);
  assert.deepEqual([row.innerRight.x0, row.innerRight.y0, row.innerRight.x1, row.innerRight.y1], [206, 150, 206, 167]);
  assert.deepEqual([row.text.x, row.text.y, row.text.width], [39, 154, 162]);
});

// ---- native key selection-then-confirm, wrap, one-shot ----

test('arrow/native/ASCII keys wrap; OK confirms once with identity', () => {
  const choice = createNativeChoice({ id: 'keys', labels: ['a', 'b'], quests: [11, 22], W, H });
  assert.equal(choice.snapshot().phase, CHOICE_PHASE_ACTIVE);
  assert.equal(choice.snapshot().selection, 0);
  assert.equal(choice.handleKey('ArrowUp').effect, 'select');
  assert.equal(choice.snapshot().selection, 1);
  assert.equal(choice.handleKey(-1).effect, 'select');
  assert.equal(choice.snapshot().selection, 0);
  // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
  assert.equal(choice.handleKey(50).effect, 'select'); // keyCode 50 ('2') == down
  assert.equal(choice.snapshot().selection, 1);
  assert.equal(choice.handleKey(56).effect, 'select'); // keyCode 56 ('8') == up
  assert.equal(choice.snapshot().selection, 0);
  assert.equal(choice.handleKey('ArrowDown').index, 1);
  assert.equal(choice.handleKey(-2).index, 0); // native -2 == down
  const confirmed = choice.handleKey(-5);
  assert.equal(confirmed.effect, 'confirm');
  assert.equal(confirmed.id, 'keys');
  assert.equal(confirmed.index, 0);
  assert.equal(confirmed.questId, 11);
  assert.equal(choice.snapshot().phase, 8);
  // Repeated keys/taps cannot emit again (phase <= 8 ignores all input).
  assert.equal(choice.handleKey(-5).effect, 'ignored');
  assert.equal(choice.handleKey('ArrowDown').effect, 'ignored');
  assert.equal(choice.handleTap(32, 149).effect, 'ignored');
});

test('host Enter/Space map to native OK; unknown keys are none', () => {
  const a = createNativeChoice({ id: 'enter', labels: ['a', 'b'], W, H });
  assert.equal(a.handleKey('Enter').effect, 'confirm');
  const b = createNativeChoice({ id: 'space', labels: ['a', 'b'], W, H });
  assert.equal(b.handleKey(' ').effect, 'confirm');
  const c = createNativeChoice({ id: 'other', labels: ['a', 'b'], W, H });
  assert.equal(c.handleKey('x').effect, 'none');
});

// ---- pointer: inclusive rectangles, select-then-confirm, gap inert ----

test('touch selects a different row first, confirms the selected row', () => {
  const choice = createNativeChoice({ id: 'touch', labels: ['a', 'b'], W, H });
  // Row 1 painted span is x32..207, y176..195 (Approved ROP1-B28).
  const first = choice.handleTap(100, 180);
  assert.equal(first.effect, 'select');
  assert.equal(first.index, 1);
  const second = choice.handleTap(100, 180);
  assert.equal(second.effect, 'confirm');
  assert.equal(second.index, 1);
  assert.equal(second.id, 'touch');
});

test('touch edges are inclusive; margin and gap do nothing', () => {
  const choice = createNativeChoice({ id: 'edge', labels: ['a', 'b'], W, H });
  // Approved ROP1-B28 (S10-08): MainFrame_isPointInZone 0x4db3c accepts px <= x+w
  // and py <= y+h. EventMgr_drawSelectBar 0x359b0..0x35a0c paints only through
  // x+w-1 and y+h-1, so the port's last hit is (32+176-1, 149+20-1) = (207, 168).
  assert.equal(choice.handleTap(207, 168).effect, 'confirm');
  const past = createNativeChoice({ id: 'past', labels: ['a', 'b'], W, H });
  assert.equal(past.handleTap(208, 169).effect, 'none');
  const gap = createNativeChoice({ id: 'gap', labels: ['a', 'b'], W, H });
  assert.equal(gap.handleTap(100, 172).effect, 'none'); // 7px gap 169..176
  assert.equal(gap.handleTap(10, 10).effect, 'none');
  assert.equal(gap.snapshot().selection, 0);
});

// ---- notebook intents preserve the pending selection ----

test('cancel/7/9 emit typed notebook intents and keep the choice', () => {
  const choice = createNativeChoice({ id: 'nb', labels: ['a', 'b'], W, H });
  choice.handleKey('ArrowDown');
  assert.equal(choice.snapshot().selection, 1);
  const cancel = choice.handleKey(-16);
  assert.equal(cancel.effect, 'notebook');
  assert.equal(cancel.target, 'menu');
  assert.equal(choice.snapshot().selection, 1);
  assert.equal(choice.snapshot().phase, 9);
  assert.equal(choice.handleKey(55).target, 'character');
  assert.equal(choice.handleKey(57).target, 'keyword');
  assert.equal(choice.handleKey('7').target, 'character');
  assert.equal(choice.handleKey('9').target, 'keyword');
  assert.equal(choice.snapshot().selection, 1);
});

// ---- all phases 9..0, emphasis, alpha, one close ----

test('emphasis is 9/7/5 only; alpha fades 4..1', () => {
  assert.equal(emphasizedForPhase(9), true);
  assert.equal(emphasizedForPhase(8), false);
  assert.equal(emphasizedForPhase(7), true);
  assert.equal(emphasizedForPhase(6), false);
  assert.equal(emphasizedForPhase(5), true);
  for (const phase of [4, 3, 2, 1]) assert.equal(emphasizedForPhase(phase), false);
  assert.equal(emphasizedForPhase(0), false);
  for (const phase of [9, 8, 7, 6, 5]) assert.equal(alphaForPhase(phase), 210);
  assert.deepEqual([4, 3, 2, 1].map(alphaForPhase), [160, 110, 60, 10]);
});

test('phase 9 paints without ticking; 8..1 tick once each; 0 closes once', () => {
  const choice = createNativeChoice({ id: 'clock', labels: ['a', 'b'], W, H });
  assert.equal(choice.onPaintSuccess().effect, 'painted');
  assert.equal(choice.snapshot().phase, 9);
  choice.handleKey('Enter');
  const drawn = [];
  for (let i = 0; i < 8; i++) {
    const res = choice.onPaintSuccess();
    assert.equal(res.effect, 'painted');
    drawn.push(res.drawn);
  }
  assert.deepEqual(drawn, [8, 7, 6, 5, 4, 3, 2, 1]);
  assert.equal(choice.snapshot().phase, 0);
  // Phase 0 plans no rows and closes exactly once.
  const closing = buildNativeChoicePlan(choice.snapshot());
  assert.equal(closing.close, true);
  assert.equal(closing.rows.length, 0);
  const close = choice.onPaintSuccess();
  assert.equal(close.effect, 'close');
  assert.equal(close.id, 'clock');
  assert.equal(choice.onPaintSuccess().effect, 'none');
  assert.equal(choice.onPaintSuccess().effect, 'none');
});

test('failed/stale paints never tick: the clock needs a success call', () => {
  const choice = createNativeChoice({ id: 'stale', labels: ['a', 'b'], W, H });
  choice.handleKey('Enter');
  assert.equal(choice.snapshot().phase, 8);
  // No onPaintSuccess call => no advance, even across many frames.
  assert.equal(choice.snapshot().phase, 8);
  choice.onPaintSuccess();
  assert.equal(choice.snapshot().phase, 7);
});

test('unemphasized phases draw every row unselected with no cursor', () => {
  const choice = createNativeChoice({ id: 'fade', labels: ['a', 'b'], W, H });
  choice.handleKey('Enter'); // phase 8: no emphasis
  const plan = buildNativeChoicePlan(choice.snapshot());
  assert.equal(plan.emphasized, false);
  assert.equal(plan.alpha, 210);
  assert.ok(plan.rows.every((r) => r.selected === false && r.cursor === null));
  assert.ok(plan.rows.every((r) => r.fill.color === 0 && r.text.color === 57));
});

test('emphasized phase marks only the selected row with cursor + white text', () => {
  const choice = createNativeChoice({ id: 'sel', labels: ['a', 'b'], W, H });
  const plan = buildNativeChoicePlan(choice.snapshot());
  assert.equal(plan.emphasized, true);
  assert.equal(plan.rows[0].selected, true);
  assert.equal(plan.rows[1].selected, false);
  assert.deepEqual(plan.rows[0].cursor, { child: 1, x: 32, y: 149, anchor: 9 });
  assert.equal(plan.rows[0].fill.color, 150);
  assert.equal(plan.rows[0].text.color, 255);
  assert.equal(plan.rows[1].fill.color, 0);
  assert.equal(plan.rows[1].text.color, 57);
});

// ---- identity/owner, stale replacement, teardown ----

test('confirm/close carry immutable identity, not label equality', () => {
  const a = createNativeChoice({ id: 'A', owner: 'o1', labels: ['same', 'labels'], W, H });
  const b = createNativeChoice({ id: 'B', owner: 'o1', labels: ['same', 'labels'], W, H });
  const ca = a.handleKey('Enter');
  const cb = b.handleKey('Enter');
  assert.equal(ca.id, 'A');
  assert.equal(cb.id, 'B');
  assert.notEqual(ca.id, cb.id);
});

test('invalid requests throw before any state exists', () => {
  assert.throws(() => createNativeChoice({ labels: ['a', 'b'], W, H }), /id/);
  assert.throws(() => createNativeChoice({ id: 'x', labels: ['only'], W, H }), /2 or 3/);
  assert.throws(() => createNativeChoice({ id: 'x', labels: ['a', 'b'], opcode: 50, W, H }), /opcode 50/);
  assert.throws(() => createNativeChoice({ id: 'x', labels: ['a', 'b', 'c'], opcode: 51, W, H }), /opcode 51/);
});

test('teardown detaches the controller; later input is inert', () => {
  const choice = createNativeChoice({ id: 'down', labels: ['a', 'b'], W, H });
  choice.teardown();
  assert.equal(choice.isDetached(), true);
  assert.equal(choice.handleKey('Enter').effect, 'detached');
  assert.equal(choice.handleTap(32, 149).effect, 'detached');
  assert.equal(choice.onPaintSuccess().effect, 'detached');
});

test('mount covers exact rows, focuses selection, teardown silences stale taps', () => {
  const choice = createNativeChoice({ id: 'm1', labels: ['aa', 'bb'], W, H });
  const doc = stubDoc();
  const layer = doc.createElement('div');
  const seen = [];
  const mounted = mountNativeChoiceLayer(doc, layer, choice.snapshot(), {
    onSelect: (id, index) => seen.push(['select', id, index]),
    onConfirm: (id, index) => seen.push(['confirm', id, index]),
  });
  const buttons = layer.querySelectorAll('button[data-choice-action="row"]');
  assert.equal(buttons.length, 2);
  assert.equal(buttons[0].textContent, '');
  assert.ok(String(buttons[0].attrs['aria-label']).includes('aa'));
  assert.equal(buttons[0].style.left, `${(32 / 240) * 100}%`);
  assert.equal(buttons[0].style.top, `${(149 / 400) * 100}%`);
  assert.equal(buttons[0].style.width, `${(176 / 240) * 100}%`);
  assert.equal(buttons[0].style.height, `${(20 / 400) * 100}%`);
  assert.equal(mounted.id, 'm1');
  assert.equal(mounted.focused, 'button[data-choice-action="row"][data-index="0"]');
  // Different row selects; the row selected at mount confirms.
  buttons[1].listeners.click({ stopPropagation() {} });
  assert.deepEqual(seen[0], ['select', 'm1', 1]);
  buttons[0].listeners.click({ stopPropagation() {} });
  assert.deepEqual(seen[1], ['confirm', 'm1', 0]);
  // Replacement choice with identical labels gets its own mount; the old
  // mount is torn down and its callbacks stay silent.
  mounted.teardown();
  buttons[0].listeners.click({ stopPropagation() {} });
  assert.equal(seen.length, 2);
  assert.equal(layer.hidden, true);
});

test('remount never duplicates listeners and keeps focus on selection', () => {
  const choice = createNativeChoice({ id: 'rm', labels: ['aa', 'bb'], W, H });
  choice.handleKey('ArrowDown');
  const doc = stubDoc();
  const layer = doc.createElement('div');
  mountNativeChoiceLayer(doc, layer, choice.snapshot(), {});
  assert.equal(layer.children.length, 2);
  const again = mountNativeChoiceLayer(doc, layer, choice.snapshot(), {});
  assert.equal(layer.children.length, 2);
  assert.equal(again.focused, 'button[data-choice-action="row"][data-index="1"]');
  assert.equal(doc.activeElement, layer.querySelector('button[data-choice-action="row"][data-index="1"]'));
});

// ---- missing art fails before visible writes ----

test('missing cursor art or font fails clearly', () => {
  const choice = createNativeChoice({ id: 'art', labels: ['a', 'b'], W, H });
  const plan = buildNativeChoicePlan(choice.snapshot());
  assert.throws(() => validateNativeChoiceAssets(plan, {}), /p\/RMGM/);
  assert.throws(() => validateNativeChoiceAssets(plan, { rmgm: [{ width: 1, height: 1 }, readyCursorArt()] }), /native-bitmap-font/);
  assert.throws(() => validateNativeChoiceAssets(plan, { rmgm: [{}, {}], font: stubFont() }), /p\/RMGM/);
  assert.doesNotThrow(() => validateNativeChoiceAssets(plan, readyAssets()));
});

test('paint performs zero context writes when preflight fails', () => {
  const choice = createNativeChoice({ id: 'pre', labels: ['a', 'b'], W, H });
  const plan = buildNativeChoicePlan(choice.snapshot());
  const spy = spyCtx();
  assert.throws(() => paintNativeChoice({ ctx: spy.ctx, font: stubFont() }, plan, {}), /p\/RMGM/);
  assert.equal(spy.calls.length, 0);
});

test('successful paint draws fills, inclusive line pixels, text and cursor', () => {
  const choice = createNativeChoice({ id: 'paint', labels: ['a', 'b'], W, H });
  const plan = buildNativeChoicePlan(choice.snapshot());
  const spy = spyCtx();
  const out = paintNativeChoice(stubRenderer(spy), plan, readyAssets());
  assert.equal(out.status, 'painted');
  assert.equal(out.drawn, 9);
  // Both rows retain the literal RGB565 fill + 4 endpoint-inclusive lines.
  // Approved ROP1-B152 (S10-01): the outer lines run to y+h-3 (16 rows),
  // mirroring the y+2 start instead of the APK's asymmetric y+h-4.
  // Text still uses fillRect, so inspect the actual pixel read/write bounds
  // rather than accepting a text call as proof that the bars were painted.
  const bounds = [
    [34, 149, 172, 20], [32, 151, 1, 16], [207, 151, 1, 16],
    [33, 150, 1, 18], [206, 150, 1, 18],
    [34, 176, 172, 20], [32, 178, 1, 16], [207, 178, 1, 16],
    [33, 177, 1, 18], [206, 177, 1, 18],
  ];
  assert.deepEqual(spy.calls.filter((c) => c[0] === 'getImageData').map((c) => c.slice(1)), bounds);
  assert.deepEqual(spy.calls.filter((c) => c[0] === 'putImageData').map((c) => c.slice(1)), bounds);
  assert.ok(spy.calls.some((c) => c[0] === 'cursor'));
});

test('paint uses the recovered bitmap font path when available', () => {
  const fontJson = JSON.parse(fs.readFileSync(new URL('../public/assets/font.json', __TESTS_URL), 'utf8'));
  const font = createBitmapFont(fontJson);
  const choice = createNativeChoice({ id: 'bmp', labels: ['가', '나'], W, H });
  const plan = buildNativeChoicePlan(choice.snapshot());
  const spy = spyCtx();
  const out = paintNativeChoice({ ctx: spy.ctx, font }, plan, { rmgm: [{ width: 17, height: 16 }, readyCursorArt()], font });
  assert.equal(out.status, 'painted');
  assert.ok(spy.calls.some((c) => c[0] === 'fillRect'));
});

// ---- followup regressions: replacement ownership + ready-image preflight ----

test('replacement mount retires the old callback before old teardown', () => {
  const doc = stubDoc();
  const layer = doc.createElement('div');
  const seenA = [];
  const seenB = [];
  const snapA = createNativeChoice({ id: 'same-request-id', owner: 'owner-a', labels: ['aa', 'bb'], W, H }).snapshot();
  const mountA = mountNativeChoiceLayer(doc, layer, snapA, {
    onSelect: (id, index) => seenA.push(['select', id, index]),
    onConfirm: (id, index) => seenA.push(['confirm', id, index]),
  });
  const savedOldButton = layer.querySelector('button[data-choice-action="row"][data-index="0"]');
  assert.ok(savedOldButton);
  // Same id AND same owner/labels: the new mount still owns the container.
  const snapB = createNativeChoice({ id: 'same-request-id', owner: 'owner-a', labels: ['aa', 'bb'], W, H }).snapshot();
  mountNativeChoiceLayer(doc, layer, snapB, {
    onSelect: (id, index) => seenB.push(['select', id, index]),
    onConfirm: (id, index) => seenB.push(['confirm', id, index]),
  });
  assert.equal(layer.children.length, 2);
  // The saved detached A button is inert even though A.teardown never ran.
  savedOldButton.listeners.click({ stopPropagation() {} });
  assert.equal(seenA.length, 0);
  assert.equal(seenB.length, 0);
  mountA.teardown();
});

test('same id with a different owner still retires the old callback', () => {
  const doc = stubDoc();
  const layer = doc.createElement('div');
  const seenA = [];
  const seenB = [];
  const snapA = createNativeChoice({ id: 'same-request-id', owner: 'owner-a', labels: ['aa', 'bb'], W, H }).snapshot();
  const mountA = mountNativeChoiceLayer(doc, layer, snapA, {
    onConfirm: (id, index) => seenA.push(['confirm', id, index]),
  });
  const savedOldButton = layer.querySelector('button[data-choice-action="row"][data-index="0"]');
  const snapB = createNativeChoice({ id: 'same-request-id', owner: 'owner-b', labels: ['aa', 'bb'], W, H }).snapshot();
  mountNativeChoiceLayer(doc, layer, snapB, {
    onConfirm: (id, index) => seenB.push(['confirm', id, index]),
  });
  savedOldButton.listeners.click({ stopPropagation() {} });
  assert.equal(seenA.length, 0);
  // The live replacement handler still works exactly once.
  const liveButton = layer.querySelector('button[data-choice-action="row"][data-index="0"]');
  liveButton.listeners.click({ stopPropagation() {} });
  assert.deepEqual(seenB, [['confirm', 'same-request-id', 0]]);
  mountA.teardown();
});

test('old teardown removes only its own nodes and keeps the replacement live', () => {
  const doc = stubDoc();
  const layer = doc.createElement('div');
  const snapA = createNativeChoice({ id: 'same-request-id', owner: 'owner-a', labels: ['aa', 'bb'], W, H }).snapshot();
  const mountA = mountNativeChoiceLayer(doc, layer, snapA, {});
  assert.equal(layer.children.length, 2);
  const snapB = createNativeChoice({ id: 'same-request-id', owner: 'owner-b', labels: ['aa', 'bb'], W, H }).snapshot();
  const mountB = mountNativeChoiceLayer(doc, layer, snapB, {
    onConfirm: (id, index) => { layer.attrs.confirmed = `${id}:${index}`; },
  });
  assert.equal(layer.children.length, 2);
  assert.equal(layer.hidden, false);
  // Retired teardown: B's buttons, visibility, and metadata must survive.
  mountA.teardown();
  assert.equal(layer.children.length, 2);
  assert.equal(layer.hidden, false);
  assert.equal(layer.attrs['data-choice-id'], 'same-request-id');
  assert.equal(layer.attrs['aria-hidden'], undefined);
  const liveButton = layer.querySelector('button[data-choice-action="row"][data-index="0"]');
  liveButton.listeners.click({ stopPropagation() {} });
  assert.equal(layer.attrs.confirmed, 'same-request-id:0');
  // Teardown is idempotent; the live owner's own teardown still hides.
  mountA.teardown();
  assert.equal(layer.children.length, 2);
  assert.equal(layer.hidden, false);
  mountB.teardown();
  assert.equal(layer.children.length, 0);
  assert.equal(layer.hidden, true);
});

test('pending/broken/zero-size/invalid cursor art fails with zero writes', () => {
  const choice = createNativeChoice({ id: 'ready', labels: ['a', 'b'], W, H });
  const plan = buildNativeChoicePlan(choice.snapshot());
  const bad = {
    pending: { complete: false, naturalWidth: 9, naturalHeight: 9, tagName: 'IMG' },
    broken: { complete: true, naturalWidth: 0, naturalHeight: 0, tagName: 'IMG' },
    zeroSize: { width: 0, height: 9 },
    invalid: 'p/RMGM#1',
    bare: {},
  };
  for (const [kind, art] of Object.entries(bad)) {
    const assets = { rmgm: [{ width: 17, height: 16 }, art], font: stubFont() };
    assert.throws(() => validateNativeChoiceAssets(plan, assets), /p\/RMGM\[1\] not ready/, kind);
    const spy = spyCtx();
    assert.throws(() => paintNativeChoice({ ctx: spy.ctx, font: stubFont() }, plan, assets), /not ready/, kind);
    assert.equal(spy.calls.length, 0, kind);
  }
  // Ready image shapes still pass: canvas-like, complete image, bitmap-like.
  for (const art of [
    { width: 9, height: 9 },
    { complete: true, naturalWidth: 9, naturalHeight: 9, tagName: 'IMG' },
    { width: 9, height: 9, close() {} },
  ]) {
    assert.doesNotThrow(() => validateNativeChoiceAssets(plan, { rmgm: [{ width: 1, height: 1 }, art], font: stubFont() }));
  }
});

test('failed preflight never consumes the controller phase clock', () => {
  const choice = createNativeChoice({ id: 'clock-guard', labels: ['a', 'b'], W, H });
  const plan = buildNativeChoicePlan(choice.snapshot());
  const spy = spyCtx();
  const assets = { rmgm: [{ width: 17, height: 16 }, { complete: true, naturalWidth: 0, naturalHeight: 0, tagName: 'IMG' }], font: stubFont() };
  assert.throws(() => paintNativeChoice({ ctx: spy.ctx, font: stubFont() }, plan, assets), /not ready/);
  assert.equal(spy.calls.length, 0);
  // No onPaintSuccess call happened, so phase 9 is untouched.
  assert.equal(choice.snapshot().phase, 9);
  assert.equal(choice.snapshot().confirmed, false);
});

test('canary variants: property-only and forged shapes fail the drawable probe', () => {
  const choice = createNativeChoice({ id: 'canary', labels: ['a', 'b'], W, H });
  const plan = buildNativeChoicePlan(choice.snapshot());
  const variants = {
    'plain positive dimensions': { width: 9, height: 9 },
    'forged ready image': { complete: true, naturalWidth: 9, naturalHeight: 9, tagName: 'IMG' },
  };
  for (const [name, art] of Object.entries(variants)) {
    const assets = { rmgm: [{ width: 17, height: 16 }, art], font: stubFont() };
    // Both pass the structural shape pre-check (the admitted hole)...
    assert.doesNotThrow(() => validateNativeChoiceAssets(plan, assets), name);
    // ...but the target-context probe rejects them with a clear error —
    // never a raw production TypeError — and zero visible writes.
    const spy = spyCtx();
    assert.throws(
      () => paintNativeChoice({ ctx: spy.ctx, font: stubFont() }, plan, assets),
      (err) => err instanceof Error
        && err.name !== 'TypeError'
        && /not drawable on target context/.test(err.message),
      name,
    );
    assert.ok(spy.calls.some((c) => c[0] === 'createPattern' && c[1] === 'no-repeat'), name);
    assert.equal(visibleWrites(spy.calls).length, 0, name);
  }
  // Failed paints must never consume the phase clock.
  assert.equal(choice.snapshot().phase, 9);
  assert.equal(choice.snapshot().confirmed, false);
});

test('genuine source passes the probe; missing probe is a clear error', () => {
  const choice = createNativeChoice({ id: 'genuine', labels: ['a', 'b'], W, H });
  const plan = buildNativeChoicePlan(choice.snapshot());
  const spy = spyCtx();
  const out = paintNativeChoice(stubRenderer(spy), plan, readyAssets());
  assert.equal(out.status, 'painted');
  assert.ok(spy.calls.some((c) => c[0] === 'createPattern' && c[1] === 'no-repeat'));
  assert.ok(visibleWrites(spy.calls).length > 0);
  // A target context without the probe cannot prove drawability: clear
  // unavailable-art error, never a raw exception, no visible writes.
  const bare = spyCtx();
  delete bare.ctx.createPattern;
  assert.throws(
    () => paintNativeChoice({ ctx: bare.ctx, font: stubFont() }, plan, readyAssets()),
    (err) => err instanceof Error && /cannot be validated/.test(err.message),
  );
  assert.equal(visibleWrites(bare.calls).length, 0);
});

// Native rule (S22-01):
// - MainActivity$GameSurface.onTouchEvent (DEX code_item 0x3c878) pc 0x4c emits action 19 (DOWN)
//   and pc 0x85/0x91 calls touchX/touchY (0x3c4f8 / 0x3c548) before queueTouch at pc 0xa4.
// - onHandleEvent (0x56964) -> MainFrame_PointPress (0x4d980) -> MainFrame_setTouchPoint (0x4df0c)
//   latches the actual projected point immediately without substituting row centers.
// - EventMgr_checkTouchSelect (0x35670) evaluates the stored point at EventMgr_Render (0x39744)
//   using MainFrame_isPointInZone (0x4db3c).
// - Port mountNativeChoiceLayer must deliver pointerdown coordinates via pointForEvent/onPoint,
//   swallow the subsequent physical click, and preserve detail-0 keyboard/accessibility clicks.
test('S22-01: physical choice-row pointerdown delivers projected point and swallows click; detail-0 click activates row', () => {
  const choice = createNativeChoice({ id: 's22-choice', labels: ['first', 'second'], W, H });
  const doc = stubDoc();
  const layer = doc.createElement('div');
  const points = [];
  const selects = [];
  const confirms = [];
  let audioUnlocked = false;

  const mounted = mountNativeChoiceLayer(doc, layer, choice.snapshot(), {
    nativePointerPress: true,
    pointForEvent: (event) => ({ x: event.clientX, y: event.clientY }),
    onNativePointerPress: () => { audioUnlocked = true; },
    onPoint: (id, x, y) => points.push([id, x, y]),
    onSelect: (id, index) => selects.push([id, index]),
    onConfirm: (id, index) => confirms.push([id, index]),
  });

  const buttons = layer.querySelectorAll('button[data-choice-action="row"]');
  assert.equal(buttons.length, 2);

  // 1. Pointerdown on row 1 button at (120, 175) delivers (120, 175) immediately
  buttons[1].listeners.pointerdown({ pointerId: 1, button: 0, clientX: 120, clientY: 175, stopPropagation() {} });
  assert.deepEqual(points, [['s22-choice', 120, 175]]);
  assert.equal(audioUnlocked, true);
  assert.equal(selects.length, 0);
  assert.equal(confirms.length, 0);

  // 2. Subsequent physical click (detail: 1) is swallowed and does not trigger onSelect/onConfirm
  let prevented = false;
  buttons[1].listeners.click({ detail: 1, pointerId: 1, preventDefault() { prevented = true; }, stopPropagation() {} });
  assert.equal(prevented, true);
  assert.equal(selects.length, 0);
  assert.equal(confirms.length, 0);

  // 3. Accessibility / keyboard click (detail: 0) activates row selection/confirmation
  buttons[1].listeners.click({ detail: 0, stopPropagation() {} });
  assert.deepEqual(selects, [['s22-choice', 1]]);
  assert.equal(confirms.length, 0);

  // 4. Stale mount or non-interactive phase ignores pointerdown
  mounted.teardown();
  buttons[1].listeners.pointerdown({ pointerId: 2, button: 0, clientX: 120, clientY: 180, stopPropagation() {} });
  assert.equal(points.length, 1);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-credits.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-credits", async () => {
const here = path.dirname(fileURLToPath(__TESTS_URL));
const linkedJson = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'linked-text.json'), 'utf8'));
const linked = loadLinkedText(linkedJson);
const font = createBitmapFont(JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'font.json'), 'utf8')));

function controller(options = {}) {
  return createNativeCredits({ linked, ...options });
}

test('credits bank is exactly t/_T_S group6 with two entries', () => {
  assert.equal(linked.banks.credits.entries.length, 2);
  assert.equal(linked.banks.credits.entries[1].text, 'THE END');
  assert.deepEqual([linked.banks.credits.entries[0].byteOffset, linked.banks.credits.entries[1].byteOffset], [8, 345]);
  assert.ok(linked.banks.credits.entries[0].text.startsWith('Cast;'));
  assert.ok(linked.banks.credits.entries[0].text.endsWith('...and You'));
  assert.equal(linked.sources.credits.name, 't/_T_S');
  assert.equal(linked.sources.credits.recordIndex, 476);
  assert.throws(() => createNativeCredits({}), TypeError);
});

test('BGM7 is an explicit host intent, never owned playback', () => {
  assert.equal(CREDITS_BGM_ID, 7);
  assert.deepEqual({ ...creditsBgmIntent() }, { type: 'play-bgm', bgm: 7 });
  const intents = [];
  controller({ onBgmIntent: (intent) => intents.push(intent) });
  assert.deepEqual(intents.map((intent) => ({ ...intent })), [{ type: 'play-bgm', bgm: 7 }]);
});

test('line count uses the native printable extent rule', () => {
  assert.equal(creditsLineCount('a;b;c'), 3);
  assert.equal(creditsLineCount('a'), 1);
  assert.equal(phase0ThresholdForLineCount(3), Math.floor((400 + 33) / 3));
  assert.equal(phase0ThresholdForLineCount(3), 144);
  assert.equal(PHASE1_THRESHOLD, 136);
  assert.equal(PHASE1_THRESHOLD, Math.floor((400 + 9) / 3));
  assert.equal(PHASE2_THRESHOLD, 10);
  assert.equal(NORMAL_STEP, 3);
  assert.equal(FAST_STEP, 15);
  assert.equal(PHASE0_Y0, 400);
  assert.throws(() => creditsLineCount(42), TypeError);
  assert.throws(() => phase0ThresholdForLineCount(0), RangeError);
  const realCount = creditsLineCount(linked.banks.credits.entries[0].text, 240);
  assert.ok(realCount > 10);
  const c = controller();
  assert.equal(c.state.lineCount, realCount);
  // Approved ROP1-B229 (S17-V01): the live exit is the 15px row-pitch
  // boundary, not the APK's 11px formula (kept below as provenance).
  assert.equal(c.state.threshold, phase0ClearThresholdForLineCount(realCount));
  assert.equal(c.state.threshold, 407);
  assert.equal(phase0ThresholdForLineCount(realCount), 335);
});

test('normal roll advances y-3/counter+1; impulse advances y-15/counter+5 once', () => {
  const c = controller();
  const y0 = c.state.y;
  c.step();
  assert.equal(c.state.y, y0 - 3);
  assert.equal(c.state.counter, 1);
  assert.equal(c.state.step, 3);
  c.pressKey();
  assert.equal(c.state.step, 15);
  const y1 = c.state.y;
  const n1 = c.state.counter;
  c.step();
  assert.equal(c.state.y, y1 - 15);
  assert.equal(c.state.counter, n1 + 5);
  assert.equal(c.state.step, 3);
  c.step();
  assert.equal(c.state.counter, n1 + 6);
});

test('phase0 reaches phase1 with y400/counter0/threshold136, never skips', () => {
  const c = controller();
  let steps = 0;
  while (c.state.phase === 0 && steps < 20000) {
    c.step();
    steps += 1;
  }
  assert.equal(c.state.phase, 1);
  assert.equal(c.state.y, 400);
  assert.equal(c.state.counter, 0);
  assert.equal(c.state.threshold, 136);
  assert.ok(steps > 10);
});

test('phase1 clamps at center200 and only center acks into phase2', () => {
  const c = controller();
  while (c.state.phase === 0) c.step();
  while (c.state.y > 200) c.step();
  assert.equal(c.state.y, 200);
  const stalled = c.state.counter;
  c.step();
  assert.equal(c.state.y, 200);
  assert.equal(c.state.counter, stalled + 1);

  const early = controller();
  while (early.state.phase === 0) early.step();
  assert.ok(early.state.y > 200);
  const before = early.state;
  const rushed = early.pressKey();
  assert.equal(rushed.acked, false);
  assert.equal(early.state.phase, 1);
  assert.equal(early.state.y, before.y);
  assert.equal(early.state.step, 15);

  while (c.state.y !== 200) c.step();
  const ack = c.pressKey();
  assert.equal(ack.acked, true);
  // Approved ROP1-B291 (S17-01): the APK arms step15 BEFORE the phase test
  // (GameOver_StepKeyPress 0x3de88) and leaves it armed through the
  // phase1->2 switch (0x3dea8..0x3debc), so the first fade jumps +5; the
  // port clears the impulse to NORMAL_STEP on the ack (see
  // tests/rop1-approved-b291-credits-fade.test.js).
  assert.equal(c.state.phase, 2);
  assert.equal(c.state.counter, 0);
  assert.equal(c.state.threshold, 10);
  assert.equal(c.state.step, 3);
  const afterAck = c.pressKey();
  assert.equal(afterAck.changed, false);
});

test('phase2 fades by counter*250/10 and completes once only after the final paint', () => {
  assert.equal(creditsFadeForCounter(0), 0);
  assert.equal(creditsFadeForCounter(5), 125);
  assert.equal(creditsFadeForCounter(10), 250);
  assert.throws(() => creditsFadeForCounter(11), RangeError);
  const calls = [];
  const c = controller({ onComplete: (e) => calls.push(e) });
  while (c.state.phase === 0) c.step();
  while (c.state.y > 200) c.step();
  c.pressKey();
  assert.equal(c.state.phase, 2);
  let terminal = null;
  for (let i = 0; i < 30 && !terminal; i++) {
    const r = c.step();
    assert.equal(r.completed, false);
    assert.equal(calls.length, 0);
    if (r.pendingComplete) terminal = r.next;
  }
  assert.ok(terminal);
  assert.equal(terminal.counter, 10);
  assert.equal(terminal.done, false);
  assert.equal(calls.length, 0);
  const plan = creditsPlan(terminal, { roll: c.rollText, end: c.endText });
  const fade = plan.ops.find((op) => op.op === 'fade-black');
  assert.deepEqual({ ...fade }, { op: 'fade-black', alpha: 250 / 255 });
  assert.equal(paintCreditsPlanGuarded(stubRenderer([], font), {}, plan, c.state), 'painted');
  const done = c.confirmCreditsPainted(terminal);
  assert.equal(done.completed, true);
  assert.deepEqual({ ...calls[0] }, { creditsComplete: true });
  assert.equal(c.state.done, true);
  assert.equal(c.confirmCreditsPainted(terminal).completed, false);
  for (let i = 0; i < 3; i++) {
    const r = c.step();
    assert.equal(r.completed, false);
    assert.equal(r.drew, false);
  }
  assert.equal(calls.length, 1);
});

test('destroyed credits never advance, paint, or complete', () => {
  const calls = [];
  const c = controller({ onComplete: () => calls.push(1) });
  c.step();
  const livePlan = creditsPlan(c.state, { roll: c.rollText, end: c.endText });
  c.destroy();
  assert.equal(c.destroyed, true);
  const before = c.state;
  const r = c.step();
  assert.equal(r.changed, false);
  assert.equal(r.drew, false);
  assert.equal(r.completed, false);
  assert.equal(c.pressKey().changed, false);
  assert.equal(c.state.revision, before.revision);
  assert.equal(calls.length, 0);
  assert.equal(paintCreditsPlanGuarded(stubRenderer([], font), {}, livePlan, c.state), 'stale');
  assert.equal(c.confirmCreditsPainted(livePlan).completed, false);
  assert.throws(() => c.touch(Number.NaN, 0), TypeError);
});

test('done credits never repaint a dead presentation', () => {
  const c = controller();
  while (c.state.phase === 0) c.step();
  while (c.state.y > 200) c.step();
  c.pressKey();
  let terminal = null;
  for (let i = 0; i < 30 && !terminal; i++) {
    const r = c.step();
    if (r.pendingComplete) terminal = r.next;
  }
  assert.ok(terminal);
  const plan = creditsPlan(terminal, { roll: c.rollText, end: c.endText });
  assert.equal(paintCreditsPlanGuarded(stubRenderer([], font), {}, plan, c.state), 'painted');
  assert.equal(c.confirmCreditsPainted(terminal).completed, true);
  const r = c.step();
  assert.equal(r.drew, false);
  assert.equal(r.completed, false);
});

test('credits plan uses exact text geometry, bands, and fade', () => {
  assert.deepEqual({ ...CREDITS_TEXT_POS }, { x: 120, width: 240, maxLines: 1000 });
  assert.equal(CREDITS_TEXT_COLOR, '#c8c8c8');
  assert.equal(creditsBandHeight(400), 26);
  assert.equal(creditsBandHeight(15), 1);
  const c = controller();
  const plan = creditsPlan(c.state, { roll: c.rollText, end: c.endText });
  assert.equal(plan.view, 'credits');
  assert.equal(plan.ops[0].op, 'fill');
  assert.deepEqual(
    { ...plan.ops[1] },
    {
      op: 'text', textId: 'credits:roll', text: c.rollText, x: 120, y: 400,
      width: 240, maxLines: 1000, color: '#c8c8c8', align: 'center',
    },
  );
  const bands = plan.ops.filter((op) => op.op === 'band');
  assert.equal(bands.length, 8);
  assert.ok(bands.every((band) => band.h === 26 && band.w === 240));
  assert.deepEqual(bands.map((b) => b.y), [0, 296, 26, 322, 52, 348, 78, 374]);
  assert.deepEqual(
    bands.map((b) => Math.round(b.alpha * 255)),
    [250, 100, 200, 150, 150, 200, 100, 250],
  );
  assert.deepEqual([...CREDITS_BAND_TOP_YS], [0, 26, 52, 78]);
  assert.deepEqual([...CREDITS_BAND_BOTTOM_YS], [296, 322, 348, 374]);
  assert.deepEqual([...CREDITS_BAND_TOP_ALPHAS], [250, 200, 150, 100]);
  assert.deepEqual([...CREDITS_BAND_BOTTOM_ALPHAS], [100, 150, 200, 250]);
  assert.ok(!plan.ops.some((op) => op.op === 'fade-black'));
  while (c.state.phase === 0) c.step();
  while (c.state.y > 200) c.step();
  c.pressKey();
  const fadePlan = creditsPlan(c.state, { roll: c.rollText, end: c.endText });
  assert.equal(fadePlan.ops[1].textId, 'credits:end');
  assert.equal(fadePlan.ops[1].text, 'THE END');
  assert.deepEqual({ ...fadePlan.ops.at(-1) }, { op: 'fade-black', alpha: 0 / 255 });
  assert.throws(() => creditsPlan(c.state, { roll: null, end: 'x' }), TypeError);
});

test('credits paint needs the recovered font and never partial-writes', () => {
  const c = controller();
  const plan = creditsPlan(c.state, { roll: c.rollText, end: c.endText });
  const calls = [];
  assert.throws(() => paintCreditsPlan(stubRenderer(calls, null), {}, plan), Error);
  assert.equal(calls.length, 0);
  const okCalls = [];
  assert.equal(paintCreditsPlan(stubRenderer(okCalls, font), {}, plan), 'painted');
  assert.ok(okCalls.some((call) => call[0] === 'fillRect'));
  assert.ok(okCalls.filter((call) => call[0] === 'fillRect').length > 10);
  assert.equal(paintCreditsPlanGuarded(stubRenderer([], font), {}, plan, c.state), 'painted');
  c.step();
  const staleCalls = [];
  assert.equal(paintCreditsPlanGuarded(stubRenderer(staleCalls, font), {}, plan, c.state), 'stale');
  assert.equal(staleCalls.length, 0);
});

test('async credits preparation rechecks the live owner', async () => {
  const c = controller();
  const plan = creditsPlan(c.state, { roll: c.rollText, end: c.endText });
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const pending = prepareAndPaintCredits(
    stubRenderer([], font),
    () => gate.then(() => ({})),
    plan,
    () => c.state,
  );
  c.step();
  release();
  assert.equal(await pending, 'stale');
});

test('credits plain H2 preserves every ASCII and Korean glyph', () => {
  const laid = layoutCreditsPlainText('Cast', { font, width: 240 });
  assert.equal(laid.lines.length, 1);
  assert.deepEqual(laid.lines[0].items.map((it) => it.char), ['C', 'a', 's', 't']);
  const roll = layoutCreditsPlainText(linked.banks.credits.entries[0].text, { font, width: 240 });
  const drawn = roll.lines.flatMap((line) => line.items.map((it) => it.char)).join('');
  for (const word of ['Cast', 'Credit', 'Project Manager']) {
    assert.ok(drawn.includes(word), `missing ${word}`);
  }
  assert.ok(drawn.includes('우은지'));
  const calls = [];
  const ctx = { globalAlpha: 1, fillStyle: '', fillRect(...args) { calls.push(args); } };
  const before = calls.length;
  font.drawGlyph(ctx, 'a', 0, 0, '#fff');
  assert.ok(calls.length > before);
});

test('deferred terminal load rejected/stale/destroyed yields zero writes/callbacks', async () => {
  const calls = [];
  const c = controller({ onComplete: () => calls.push(1) });
  const plan = creditsPlan(c.state, { roll: c.rollText, end: c.endText });
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const pending = prepareAndPaintCredits(
    stubRenderer([], font),
    () => gate.then(() => ({})),
    plan,
    () => c.state,
  );
  c.step();
  release();
  assert.equal(await pending, 'stale');
  assert.equal(calls.length, 0);
  const failing = prepareAndPaintCredits(
    stubRenderer([], font),
    () => Promise.reject(new Error('load failed')),
    plan,
    () => c.state,
  );
  await assert.rejects(() => failing, Error);
  assert.equal(calls.length, 0);
  const c2 = controller({ onComplete: () => calls.push(1) });
  const p2 = creditsPlan(c2.state, { roll: c2.rollText, end: c2.endText });
  c2.destroy();
  assert.equal(await prepareAndPaintCredits(stubRenderer([], font), async () => ({}), p2, () => c2.state), 'stale');
  assert.equal(calls.length, 0);
});

test('original H2 rows render 15px apart with first two at 397/412', () => {
  assert.equal(CREDITS_LINE_HEIGHT, 15);
  assert.equal(CREDITS_GLYPH_HEIGHT, 11);
  assert.equal(CREDITS_ROW_STRIDE, 15);
  assert.equal(CREDITS_GLYPH_CLEARANCE, 11);
  const c = controller();
  c.step();
  assert.equal(c.state.y, 397);
  const ys = [];
  const recFont = {
    advanceForChar: (ch) => font.advanceForChar(ch),
    extentForChar: (ch) => font.extentForChar(ch),
    drawGlyph: (ctx, ch, x, y, color) => {
      ys.push(y);
      return font.drawGlyph(ctx, ch, x, y, color);
    },
  };
  const calls = [];
  const renderer = {
    ctx: { globalAlpha: 1, fillStyle: '', fillRect(...args) { calls.push(['fillRect', ...args]); } },
    font: recFont,
  };
  const plan = creditsPlan(c.state, { roll: c.rollText, end: c.endText });
  assert.equal(paintCreditsPlan(renderer, {}, plan), 'painted');
  assert.ok(ys.length > 7);
  assert.equal(ys[0], 397);
  assert.equal(ys[4], 412);
  assert.equal(ys[4] - ys[0], 15);
});

test('every original source line survives including final and duplicate blanks', () => {
  const text0 = linked.banks.credits.entries[0].text;
  assert.ok(text0.startsWith('Cast;'));
  assert.ok(text0.endsWith('...and You'));
  const parts = text0.split(';');
  assert.equal(parts.length, 55);
  assert.deepEqual(parts.slice(10, 14), ['최두환', '', '', 'Credit']);
  assert.deepEqual(parts.slice(-7), ['EA모바일코리아 스튜디오', 'EA모바일코리아 마케팅팀', '', '', '', '', '...and You']);
  const laid = layoutCreditsPlainText(text0, { font, width: 240 });
  assert.equal(laid.lines.length, 55);
  assert.equal(laid.lines[0].items.map((it) => it.char).join(''), 'Cast');
  assert.equal(laid.lines[11].items.length, 0);
  assert.equal(laid.lines[12].items.length, 0);
  assert.equal(laid.lines[50].items.length, 0);
  assert.equal(laid.lines[53].items.length, 0);
  assert.equal(laid.lines[54].items.map((it) => it.char).join(''), '...and You');
  assert.equal(creditsLineCount(text0, 240), 55);
  const drawnLines = laid.lines.map((line) => line.items.map((it) => it.char).join(''));
  assert.equal(drawnLines[54], '...and You');
  assert.ok(drawnLines.includes('Project Manager'));
  assert.ok(drawnLines.join(';').includes('...and You'));
});

test('normal and accelerated rolls exit on the row-pitch boundary (Approved ROP1-B229), never before it', () => {
  // Approved ROP1-B229 (S17-V01): the APK's own count is 335
  // (GameOver_StepLoad 0x3e238..0x3e24c: floor((400+11*N)/3), strh
  // @0x3e24c; GameOver_StepDraw decrements y BEFORE drawing, rsb
  // @0x3dfb8, and switches at counter >= threshold, cmp+bge
  // @0x3e0f4..0x3e100, non-strict). That cuts the roll with nine staff
  // rows still on screen because HF_DrawTextAnchorH2 paints 15px rows
  // (add r0,r0,#0xf @0x4874c etc.). The port keeps the ROP1-B07 55-line
  // count and exits only when the last row has cleared: 407 ticks,
  // y = -821. If this pin ever reads 335 again, the product regressed to
  // the APK's short roll formula — fix src/ui/native-credits.js, not this
  // assertion. This test is updated, never deleted.
  const c = controller();
  const lineCount = c.state.lineCount;
  assert.equal(lineCount, 55);
  assert.equal(phase0ThresholdForLineCount(lineCount), 335, 'APK formula, provenance only');
  assert.equal(phase0ClearThresholdForLineCount(lineCount), 407);
  assert.equal(creditsRollEndYForLineCount(lineCount), -821);
  assert.equal(isCreditsRollCleared(-821, lineCount), true);
  assert.equal(isCreditsRollCleared(-820, lineCount), false);
  assert.equal(creditsLastLineY(-821, lineCount), -11);
  let steps = 0;
  let draws = 0;
  let lastY = null;
  while (c.state.phase === 0 && steps < 20000) {
    const r = c.step();
    steps += 1;
    if (r.drew === true) {
      draws += 1;
      lastY = r.next.y;
    }
  }
  assert.equal(draws, 407);
  // Native GameOver_StepDraw (0x3df28..0x3e1a4) transitions phase 0 to 1 at
  // the end of the last roll draw with drew:true, so exactly 407 steps (not
  // 408 with an idle step) reach phase 1.
  assert.equal(steps, 407);
  assert.equal(lastY, 400 - 407 * 3);
  assert.equal(isCreditsRollCleared(lastY, lineCount), true);
  assert.equal(c.state.phase, 1);
  assert.equal(c.state.y, 400);

  const fast = controller();
  for (let i = 0; i < 66; i += 1) {
    fast.pressKey();
    fast.step();
  }
  assert.equal(fast.state.phase, 0);
  assert.equal(fast.state.y, 400 - 66 * 15);
  assert.equal(isCreditsRollCleared(fast.state.y, fast.state.lineCount), false);
  let fastSteps = 66;
  while (fast.state.phase === 0 && fastSteps < 20000) {
    fast.pressKey();
    fast.step();
    fastSteps += 1;
  }
  // 82 impulses reach counter 410 (the first count >= 407), with the roll
  // already fully cleared; the position relation y = 400-3*counter holds.
  assert.equal(fastSteps, 82);
  assert.equal(fast.state.phase, 1);
  assert.equal(fast.state.y, 400);
  const fastCleared = controller();
  // Phase 0 completes on impulse 82; 14 more impulses reach phase 1 clamped
  // at center y=200 (counter 70) before the next key acks into phase 2.
  for (let i = 0; i < 96; i += 1) {
    fastCleared.pressKey();
    fastCleared.step();
  }
  assert.equal(fastCleared.state.phase, 1);
  assert.equal(fastCleared.state.y, 200);
});

test('wrapped fixture extent uses actual layout rows at 15px', () => {
  const fixture = `${'A'.repeat(100)};B`;
  const count = creditsLineCount(fixture, 240);
  const laid = layoutCreditsPlainText(fixture, { font, width: 240 });
  assert.equal(count, laid.lines.length);
  assert.ok(count > 2);
  assert.equal(laid.lines.at(-1).items.map((it) => it.char).join(''), 'B');
  const endY = creditsRollEndYForLineCount(count);
  assert.equal(endY, -((count - 1) * 15 + 11));
  assert.equal(isCreditsRollCleared(endY, count), true);
  assert.equal(isCreditsRollCleared(endY + 1, count), false);
  assert.equal(creditsLastLineY(endY, count) + 11, 0);
});

test('last eligible roll frame is displayed before THE END', () => {
  const c = controller();
  const seen = [{ phase: c.state.phase, y: c.state.y, revision: c.state.revision, drew: true }];
  let guard = 0;
  // GameOver_StepDraw 0x3dfb8 decrements y BEFORE drawing; completion
  // 0x3e0f4..0x3e100 / 0x3e180..0x3e1a4 applies the phase-0 -> 1 switch
  // after that same drawing step, so every step has drew:true and no idle
  // drew:false frame exists.
  while (c.state.phase === 0 && guard < 20000) {
    const r = c.step();
    assert.equal(r.drew, true);
    seen.push({ phase: r.next.phase, y: r.next.y, revision: r.next.revision, drew: true });
    guard += 1;
  }
  assert.equal(c.state.phase, 1);
  assert.equal(c.state.y, 400);
  // Approved ROP1-B229 (S17-V01): the last drawn roll frame is the
  // counter-407 frame at y=-821 (400-407*3); its last row top is -11, so
  // the whole 11px row is above the viewport. The APK's own threshold 335
  // would cut this frame with the last row top at 205 and nine staff rows
  // on screen; the port no longer does that.
  const lastRoll = seen.at(-1);
  assert.equal(lastRoll.phase, 0);
  assert.equal(lastRoll.drew, true);
  assert.equal(lastRoll.y, 400 - 407 * 3);
  assert.equal(isCreditsRollCleared(lastRoll.y, c.state.lineCount), true);
  assert.equal(creditsLastLineY(lastRoll.y, c.state.lineCount) + 11, 0);
  // The next step already draws THE END at y=397 (no black y=400 frame).
  const firstEnd = c.step();
  assert.equal(firstEnd.drew, true);
  assert.equal(firstEnd.next.phase, 1);
  assert.equal(firstEnd.next.y, 397);
  const rollPlan = creditsPlan(
    { ...c.state, phase: 0, y: lastRoll.y, revision: lastRoll.revision, generation: lastRoll.revision, owner: c.owner, counter: 0, threshold: c.state.threshold },
    { roll: c.rollText, end: c.endText },
  );
  assert.equal(rollPlan.ops[1].textId, 'credits:roll');
  const endPlan = creditsPlan(firstEnd.next, { roll: c.rollText, end: c.endText });
  assert.equal(endPlan.ops[1].textId, 'credits:end');
  assert.equal(endPlan.ops[1].text, 'THE END');
  assert.equal(paintCreditsPlanGuarded(stubRenderer([], font), {}, endPlan, firstEnd.next), 'painted');
});

function stubRenderer(calls, useFont) {
  const ctx = {
    globalAlpha: 1,
    fillStyle: '',
    fillRect(...args) { calls.push(['fillRect', ...args]); },
  };
  if (useFont) {
    return {
      ctx,
      font,
      clear() { calls.push(['clear']); },
    };
  }
  return {
    ctx,
    font: null,
    clear() { calls.push(['clear']); },
  };
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-gameover.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-gameover", async () => {
const here = path.dirname(fileURLToPath(__TESTS_URL));
const sprites = loadSprites(JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'sprites.json'), 'utf8')));
const manifest = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'manifest.json'), 'utf8'));

function driveToDone(kind, maxSteps = 2000) {
  const seen = [];
  const controller = createNativeGameOver({ kind, rec0MaxFrames: 36 });
  let steps = 0;
  let completedCalls = 0;
  void seen;
  while (steps < maxSteps) {
    const result = controller.step(`frame-${steps}`);
    steps += 1;
    if (result.completed) {
      completedCalls += 1;
      break;
    }
  }
  return { controller, steps, completedCalls };
}

test('kind validation and resource specs use exact native banks', () => {
  assert.throws(() => createNativeGameOver({ kind: 4 }), RangeError);
  assert.throws(() => createNativeGameOver({ kind: -1 }), RangeError);
  assert.throws(() => createNativeGameOver({}), RangeError);
  assert.deepEqual({ ...resourceSpecForKind(0) }, {
    kind: 0, rec: 's/REC0', rem: 's/REM0', startState: 0, skyY: null,
  });
  assert.deepEqual({ ...resourceSpecForKind(1) }, {
    kind: 1, rec: 's/REC0', rem: 's/REM0', startState: 0, skyY: null,
  });
  assert.deepEqual({ ...resourceSpecForKind(3) }, {
    kind: 3, rec: 's/REC0', rem: 's/REM0', startState: 0, skyY: null,
  });
  assert.deepEqual({ ...resourceSpecForKind(2) }, {
    kind: 2, rec: 's/REC1', remMini: 's/REM1', remTitle: 's/REM2', startState: 10, skyY: 178,
  });
  assert.equal(SKY_Y0, 178);
  assert.throws(() => resourceSpecForKind(9), RangeError);
});

test('recovered art proves exact sprite/image goldens', () => {
  const rec0 = sprites.get('s/REC0');
  const rec1 = sprites.get('s/REC1');
  assert.equal(rec0.parsed.sequenceCount, 1);
  assert.deepEqual(rec0.parsed.sequences.map((s) => s.frameCount), [36]);
  assert.equal(rec1.parsed.sequenceCount, 2);
  assert.deepEqual(rec1.parsed.sequences.map((s) => s.frameCount), [1, 8]);
  const counts = {};
  for (const record of manifest.records) {
    if (record.name === 's/REM0' || record.name === 's/REM1' || record.name === 's/REM2') {
      counts[record.name] = (record.imageIds || []).length;
    }
  }
  assert.deepEqual(counts, { 's/REM0': 8, 's/REM1': 10, 's/REM2': 11 });
});

test('setState alpha follows the exact 0/130/50/preserve rule', () => {
  assert.equal(alphaForNewState(0, 99), 0);
  assert.equal(alphaForNewState(2, 99), 0);
  assert.equal(alphaForNewState(4, 99), 0);
  assert.equal(alphaForNewState(10, 99), 0);
  assert.equal(alphaForNewState(9, 0), ALPHA_STATE9);
  assert.equal(ALPHA_STATE9, 130);
  assert.equal(alphaForNewState(12, 0), ALPHA_STATE12);
  assert.equal(ALPHA_STATE12, 50);
  assert.equal(alphaForNewState(1, 77), 77);
  assert.equal(alphaForNewState(3, 200), 200);
  assert.equal(alphaForNewState(7, 123), 123);
  assert.equal(alphaForNewState(13, 44), 44);
  assert.throws(() => alphaForNewState(-1, 0), RangeError);
});

test('setNextState traces match the native dispatch', () => {
  assert.deepEqual({ ...nextStateForKind(0, 0) }, { done: false, next: 1, direct: false });
  assert.deepEqual({ ...nextStateForKind(0, 1) }, { done: false, next: 7, direct: true });
  assert.deepEqual({ ...nextStateForKind(3, 1) }, { done: false, next: 7, direct: true });
  assert.deepEqual({ ...nextStateForKind(0, 7) }, { done: false, next: 8, direct: false });
  assert.deepEqual({ ...nextStateForKind(0, 8) }, { done: false, next: 9, direct: false });
  assert.deepEqual({ ...nextStateForKind(0, 9) }, { done: true });
  assert.deepEqual({ ...nextStateForKind(1, 4) }, { done: false, next: 5, direct: false });
  assert.deepEqual({ ...nextStateForKind(1, 5) }, { done: true });
  assert.deepEqual({ ...nextStateForKind(2, 10) }, { done: false, next: 11, direct: false });
  assert.deepEqual({ ...nextStateForKind(2, 11) }, { done: false, next: 12, direct: false });
  assert.deepEqual({ ...nextStateForKind(2, 12) }, { done: true });
  assert.throws(() => nextStateForKind(0, 13), RangeError);
  assert.throws(() => nextStateForKind(9, 0), RangeError);
});

test('state0 fade uses exact +8 steps with a transition-only final tick', () => {
  const controller = createNativeGameOver({ kind: 0, rec0MaxFrames: 36 });
  assert.equal(controller.state.nativeState, 0);
  assert.equal(controller.state.alpha, 0);
  for (let i = 0; i < 31; i++) {
    const result = controller.step();
    assert.equal(result.drew, true);
    assert.equal(controller.state.nativeState, 0);
    assert.equal(controller.state.alpha, 8 * (i + 1));
  }
  assert.equal(controller.state.alpha, 248);
  const last = controller.step();
  assert.equal(last.drew, false);
  assert.equal(last.completed, false);
  assert.equal(controller.state.nativeState, 1);
  assert.equal(controller.state.alpha, 255);
  assert.equal(controller.state.counter, 0);
});

test('state1 waits exactly past counter20 then 1->7 keeps counter', () => {
  const controller = createNativeGameOver({ kind: 0, rec0MaxFrames: 36 });
  for (let i = 0; i < 32; i++) controller.step();
  assert.equal(controller.state.nativeState, 1);
  for (let i = 0; i < 21; i++) {
    const result = controller.step();
    assert.equal(result.drew, true);
    assert.equal(controller.state.nativeState, 1);
  }
  assert.equal(controller.state.counter, 21);
  const jump = controller.step();
  assert.equal(jump.drew, false);
  assert.equal(controller.state.nativeState, 7);
  assert.equal(controller.state.counter, 21);
  assert.equal(controller.state.alpha, 255);
});

test('state7 holds to alpha79 with the retained counter', () => {
  const controller = createNativeGameOver({ kind: 0, rec0MaxFrames: 36 });
  for (let i = 0; i < 32 + 22; i++) controller.step();
  assert.equal(controller.state.nativeState, 7);
  assert.equal(controller.state.counter, 21);
  let draws = 0;
  while (controller.state.nativeState === 7) {
    const result = controller.step();
    if (result.drew) draws += 1;
    if (draws > 40) throw new Error('state7 never left');
  }
  assert.equal(draws, 22);
  assert.equal(controller.state.nativeState, 8);
  assert.equal(controller.state.alpha, 79);
});

test('kind0/3 full trace ends automatically; kind1 uses 2/4 waits', () => {
  const k0 = driveToDone(0);
  assert.equal(k0.controller.state.done, true);
  assert.equal(k0.controller.state.nativeState, 9);
  assert.ok(k0.steps > 100 && k0.steps < 500);
  const k3 = driveToDone(3);
  assert.equal(k3.controller.state.done, true);
  assert.equal(k0.steps, k3.steps);
  const k1 = createNativeGameOver({ kind: 1, rec0MaxFrames: 36 });
  for (let i = 0; i < 32 + 22; i++) k1.step();
  assert.equal(k1.state.nativeState, 2);
  assert.equal(k1.state.alpha, 0);
  assert.equal(k1.state.counter, 0);
  for (let i = 0; i < 90; i++) {
    const result = k1.step();
    assert.equal(result.drew, true);
  }
  assert.equal(k1.state.counter, 90);
  const end2 = k1.step();
  assert.equal(end2.drew, false);
  assert.equal(k1.state.nativeState, 3);
});

test('kind2 sky trace: fade, +1 skyY to 203, then 50->255 wait', () => {
  const controller = createNativeGameOver({ kind: 2, rec0MaxFrames: 36 });
  assert.equal(controller.state.nativeState, 10);
  assert.equal(controller.state.skyY, 178);
  for (let i = 0; i < 32; i++) controller.step();
  assert.equal(controller.state.nativeState, 11);
  assert.equal(controller.state.counter, 0);
  for (let i = 0; i < 25; i++) {
    const result = controller.step();
    assert.equal(result.drew, true);
  }
  assert.equal(controller.state.skyY, 203);
  assert.equal(controller.state.counter, 25);
  const jump = controller.step();
  assert.equal(jump.drew, false);
  assert.equal(controller.state.nativeState, 12);
  assert.equal(controller.state.alpha, 50);
  assert.equal(controller.state.counter, 0);
});

test('null input is inert and completion fires once with {kind}', () => {
  const calls = [];
  const controller = createNativeGameOver({ kind: 1, rec0MaxFrames: 36, onComplete: (e) => calls.push(e) });
  const before = controller.state;
  assert.deepEqual({ ...controller.pressKey('ok') }, {
    next: before, intent: null, changed: false, drew: false,
  });
  assert.deepEqual({ ...controller.touch(120, 200) }, {
    next: before, intent: null, changed: false, drew: false,
  });
  assert.equal(calls.length, 0);
  let completed = 0;
  for (let i = 0; i < 2000 && completed === 0; i++) {
    const result = controller.step();
    if (result.completed) completed += 1;
  }
  assert.equal(completed, 1);
  assert.deepEqual({ ...calls[0] }, { kind: 1 });
  for (let i = 0; i < 5; i++) {
    assert.equal(controller.step().completed, false);
  }
  assert.equal(calls.length, 1);
  assert.throws(() => controller.touch(Number.NaN, 0), TypeError);
});

test('destroyed owners never advance, paint, or complete', () => {
  const calls = [];
  const controller = createNativeGameOver({ kind: 0, rec0MaxFrames: 36, onComplete: () => calls.push(1) });
  controller.step();
  const before = controller.state;
  controller.destroy();
  assert.equal(controller.destroyed, true);
  const after = controller.step();
  assert.equal(after.changed, false);
  assert.equal(after.completed, false);
  assert.equal(controller.state.revision, before.revision + 1);
  assert.equal(calls.length, 0);
  const plan = gameOverPlan(before, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  assert.equal(paintGameOverPlanGuarded(stubRenderer([]), stubAssets(), plan, controller.state), 'stale');
});

test('REC0 frame pins without max and stops at max-1 with max', () => {
  const pinned = createNativeGameOver({ kind: 0 });
  for (let i = 0; i < 32 + 22 + 23; i++) pinned.step();
  assert.equal(pinned.state.nativeState, 8);
  for (let i = 0; i < 10; i++) pinned.step();
  assert.equal(pinned.state.rec0Frame, 0);
  const bounded = createNativeGameOver({ kind: 0, rec0MaxFrames: 4 });
  for (let i = 0; i < 32 + 22 + 23; i++) bounded.step();
  for (let i = 0; i < 20; i++) bounded.step();
  assert.equal(bounded.state.rec0Frame, 3);
  assert.throws(() => createNativeGameOver({ kind: 0, rec0MaxFrames: 0 }), RangeError);
  bounded.setRec0MaxFrames(36);
  assert.equal(bounded.state.rec0Frame, 3);
});

test('separate REM1/REM2 sky counters advance only on their own drew frames', () => {
  const controller = createNativeGameOver({ kind: 2, rec0MaxFrames: 36 });
  for (let i = 0; i < 32; i++) controller.step();
  assert.equal(controller.state.nativeState, 11);
  const r2a = controller.state.skyFrameREM2;
  controller.step();
  assert.equal(controller.state.skyFrameREM2, r2a + 1);
  assert.equal(controller.state.skyFrameREM1, 0);
  for (let i = 0; i < 25; i++) controller.step();
  assert.equal(controller.state.nativeState, 12);
  const r1a = controller.state.skyFrameREM1;
  controller.step();
  assert.equal(controller.state.skyFrameREM1, r1a + 1);
});

test('representative draw vectors use exact indices/anchors/order/alpha', () => {
  assert.deepEqual({ ...FLOWER }, { child: 5, x: 120, y: 210, anchor: 0x12 });
  assert.deepEqual({ ...CHILD7 }, { child: 7, x: 235, y: 395, anchor: 0x24 });
  assert.deepEqual({ ...CHILD6 }, { child: 6, x: 235, y: 395, anchor: 0x24 });
  assert.deepEqual({ ...SKY_FOOTER }, { child: 9, x: 203, y: 298, anchor: 0x24 });
  assert.equal(SKY_REM2_A.child, 8);
  assert.equal(SKY_REM2_A.anchor, 0x14);
  assert.equal(SKY_REM2_B.child, 10);
  assert.equal(SKY_REM2_B.anchor, 0x11);
  assert.equal(SKY_REM1.child, 8);
  assert.equal(SKY_REM1.anchor, 0x12);
  assert.deepEqual({ ...REC0_ORIGIN }, { x: 120, y: 200, seq: 0, direction: 1 });
  assert.deepEqual([...BACKDROP_RGB], [62, 52, 39]);
  assert.equal(MOVIE_BAR_HEIGHT_400, 124);
  assert.equal(movieBarHeight(400), 124);
  assert.equal(movieBarHeight(206), 27);
  assert.equal(movieBarAlpha(0), 255);
  assert.equal(movieBarAlpha(255), 0);
  assert.equal(alphaDrawKind(0), 'skip');
  assert.equal(alphaDrawKind(-6), 'skip');
  assert.equal(alphaDrawKind(1), 'blend');
  assert.equal(alphaDrawKind(254), 'blend');
  assert.equal(alphaDrawKind(255), 'full');

  const c0 = createNativeGameOver({ kind: 0, rec0MaxFrames: 36 });
  for (let i = 0; i < 5; i++) c0.step();
  const flowerPlan = gameOverPlan(c0.state, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  assert.equal(flowerPlan.ops[0].op, 'reset-alpha');
  assert.equal(flowerPlan.ops[1].op, 'fill');
  assert.deepEqual(
    { ...flowerPlan.ops[2] },
    { op: 'image', group: 'rem0', child: 5, x: 120, y: 210, anchor: 0x12, alpha: 40 / 255, nativeAlpha: true },
  );

  const c2 = createNativeGameOver({ kind: 1, rec0MaxFrames: 36 });
  for (let i = 0; i < 32 + 22; i++) c2.step();
  c2.step();
  const child7Plan = gameOverPlan(c2.state, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  const images = child7Plan.ops.filter((op) => op.op === 'image');
  assert.deepEqual(images.map((op) => op.child), [5, 7]);
  assert.deepEqual([images[1].x, images[1].y, images[1].anchor], [235, 395, 0x24]);

  const sky = createNativeGameOver({ kind: 2, rec0MaxFrames: 36 });
  for (let i = 0; i < 32 + 1; i++) sky.step();
  const skyPlan = gameOverPlan(sky.state, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  assert.equal(skyPlan.view, 'gameover-sky');
  assert.equal(skyPlan.skyMode, 1);
  const skyImages = skyPlan.ops.filter((op) => op.op === 'image');
  assert.deepEqual(skyImages.map((op) => [op.group, op.child, op.anchor]), [
    ['rem2', 8, 0x14], ['rem2', 10, 0x11],
  ]);
  const skySprites = skyPlan.ops.filter((op) => op.op === 'sprite');
  assert.deepEqual(skySprites.map((op) => [op.seq, op.direction, op.frame]), [[0, 1, 0], [1, 1, sky.state.skyFrameREM2]]);
  assert.ok(skyPlan.ops.some((op) => op.op === 'bars' && op.mode === 1 && op.height === 124));
});

test('first kind1 alpha8 flower dispatches native RGB565 blend without extending other image paths', () => {
  const controller = createNativeGameOver({ kind: 1, rec0MaxFrames: 36 });
  const first = controller.step();
  assert.equal(first.display.nativeState, 0);
  assert.equal(first.display.alpha, 8);
  assert.equal(first.next.counter, 1);
  const plan = gameOverPlan(first.display);
  assert.equal(plan.ops.length, 3);
  assert.equal(plan.ops[2].nativeAlpha, true);
  const calls = [], renderer = stubRenderer([]), assets = stubAssets();
  renderer.drawAnchored = (...args) => calls.push(args);
  assert.equal(paintGameOverPlan(renderer, assets, plan), 'painted');
  assert.deepEqual(calls, [[assets.rem0[5], 120, 210, 0x12, 8 / 255, true]]);

  // State2's full flower and child7 are deliberately outside this fix.
  for (let i = 1; i < 32 + 22; i++) controller.step();
  const other = gameOverPlan(controller.step().display);
  assert.deepEqual(other.ops.filter(op => op.op === 'image').map(op => op.nativeAlpha), [undefined, undefined]);
});

test('missing art keeps the previous frame with zero partial writes', () => {
  const controller = createNativeGameOver({ kind: 0, rec0MaxFrames: 36 });
  for (let i = 0; i < 5; i++) controller.step();
  const plan = gameOverPlan(controller.state, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  const calls = [];
  assert.throws(() => paintGameOverPlan(stubRenderer(calls), { ...stubAssets(), rem0: [] }, plan), Error);
  assert.equal(calls.length, 0);
  const okCalls = [];
  assert.equal(paintGameOverPlan(stubRenderer(okCalls), stubAssets(), plan), 'painted');
  assert.ok(okCalls.length > 0);
  assert.equal(okCalls[0][0], 'clear');
});

test('guarded paint goes stale without touching the canvas', () => {
  const controller = createNativeGameOver({ kind: 0, rec0MaxFrames: 36 });
  controller.step();
  const plan = gameOverPlan(controller.state, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  const calls = [];
  assert.equal(
    paintGameOverPlanGuarded(stubRenderer(calls), stubAssets(), plan, controller.state),
    'painted',
  );
  assert.ok(calls.length > 0);
  controller.step();
  const staleCalls = [];
  assert.equal(
    paintGameOverPlanGuarded(stubRenderer(staleCalls), stubAssets(), plan, controller.state),
    'stale',
  );
  assert.equal(staleCalls.length, 0);
});

test('async preparation rechecks the live owner before any write', async () => {
  const controller = createNativeGameOver({ kind: 0, rec0MaxFrames: 36 });
  controller.step();
  const plan = gameOverPlan(controller.state, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const pending = prepareAndPaintGameOver(
    stubRenderer([]),
    () => gate.then(() => stubAssets()),
    plan,
    () => controller.state,
  );
  controller.step();
  release();
  assert.equal(await pending, 'stale');
  const livePlan = gameOverPlan(controller.state, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  const liveCalls = [];
  assert.equal(
    await prepareAndPaintGameOver(stubRenderer(liveCalls), async () => stubAssets(), livePlan, () => controller.state),
    'painted',
  );
  assert.ok(liveCalls.length > 0);
});

test('r1 state2 flower stays full while child7 uses tick alpha', () => {
  const c = createNativeGameOver({ kind: 1, rec0MaxFrames: 36 });
  for (let i = 0; i < 32 + 22; i++) c.step();
  assert.equal(c.state.nativeState, 2);
  const r = c.step();
  assert.equal(r.drew, true);
  assert.equal(r.display.alpha, 8);
  assert.equal(r.display.counter, 0);
  assert.equal(r.next.counter, 1);
  const plan = gameOverPlan(r.display, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  const images = plan.ops.filter((op) => op.op === 'image');
  assert.deepEqual(images.map((op) => op.child), [5, 7]);
  assert.equal(images[0].alpha, 1);
  assert.equal(images[1].alpha, 8 / 255);
});

test('r1 state9 sprite inherits alpha with no reset; nonpositive frame stays black', () => {
  const c = createNativeGameOver({ kind: 0, rec0MaxFrames: 36 });
  while (c.state.nativeState !== 9) {
    c.step();
    if (c.state.done) throw new Error('never reached state9');
  }
  assert.equal(c.state.alpha, 130);
  const r = c.step();
  assert.equal(r.drew, true);
  assert.equal(r.display.alpha, 122);
  const plan = gameOverPlan(r.display, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  const resets = plan.ops.filter((op) => op.op === 'reset-alpha');
  assert.equal(resets.length, 1);
  assert.equal(plan.ops[0].op, 'reset-alpha');
  const sprite = plan.ops.find((op) => op.op === 'sprite');
  assert.equal(sprite.alpha, 122 / 255);
  const flower = plan.ops.find((op) => op.op === 'image' && op.child === 5);
  assert.equal(flower.alpha, 122 / 255);
  const staleBase = {
    owner: c.state.owner, revision: 9999, generation: 9999, kind: 0,
    nativeState: 9, counter: 0, alpha: 0, skyY: null,
    rec0Frame: 35, skyFrameREM1: 0, skyFrameREM2: 0,
  };
  const zeroPlan = gameOverPlan(staleBase, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  assert.ok(!zeroPlan.ops.some((op) => op.op === 'image' && op.child === 5));
  // Approved ROP1-B61 (S17-02): alpha<=0 used to keep REC0 at full alpha
  // under a clamped white fill. GameOver_Render 0x3ebd0 would show that
  // caption once white 250 is gone, so the plan is black instead.
  assert.equal(zeroPlan.ops.some((op) => op.op === 'sprite'), false);
  assert.equal(zeroPlan.ops.some((op) => op.op === 'fill-white'), false);
  assert.deepEqual(zeroPlan.ops.map((op) => op.op), ['reset-alpha', 'fill']);
});

test('r3 first frame0 uses displayed sky frame and counter (not post-draw)', () => {
  const c = createNativeGameOver({ kind: 2, rec0MaxFrames: 36 });
  const r0 = c.step();
  assert.equal(r0.drew, true);
  assert.equal(r0.display.skyFrameREM2, 0);
  assert.equal(r0.next.skyFrameREM2, 1);
  assert.equal(r0.display.counter, 0);
  assert.equal(r0.next.counter, 1);
  const plan = gameOverPlan(r0.display, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  const skySprites = plan.ops.filter((op) => op.op === 'sprite');
  assert.deepEqual(skySprites.map((op) => [op.seq, op.frame]), [[0, 0], [1, 0]]);
  assert.deepEqual(skySprites.map((op) => op.group), ['rec1-rem2', 'rec1-rem2']);
});

test('r3 footer native counter boundary uses displayed counter', () => {
  const c = createNativeGameOver({ kind: 2, rec0MaxFrames: 36 });
  while (c.state.nativeState !== 12) c.step();
  let displayAt20 = null;
  let displayAt21 = null;
  for (let i = 0; i < 40; i++) {
    const r = c.step();
    if (!r.drew) continue;
    if (r.display.counter === 20) displayAt20 = r.display;
    if (r.display.counter === 21) { displayAt21 = r.display; break; }
  }
  assert.ok(displayAt20);
  assert.ok(displayAt21);
  const p20 = gameOverPlan(displayAt20, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  const p21 = gameOverPlan(displayAt21, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  assert.ok(!p20.ops.some((op) => op.op === 'image' && op.child === 9));
  const footer = p21.ops.find((op) => op.op === 'image' && op.child === 9);
  assert.ok(footer);
  assert.deepEqual([footer.x, footer.y, footer.anchor], [203, 298, 0x24]);
});

test('r4 REM1 vs REM2 sprite namespaces stay independent', () => {
  const c = createNativeGameOver({ kind: 2, rec0MaxFrames: 36 });
  for (let i = 0; i < 33; i++) c.step();
  const skyPlan = planForStep(c, c.step());
  const groups = skyPlan.ops.filter((op) => op.op === 'sprite').map((op) => op.group);
  assert.deepEqual(groups, ['rec1-rem2', 'rec1-rem2']);
  while (c.state.nativeState !== 12) c.step();
  c.step();
  const sky0 = gameOverPlan(c.state, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  assert.deepEqual(sky0.ops.filter((op) => op.op === 'sprite').map((op) => op.group), ['rec1-rem1', 'rec1-rem1']);
  const onlyRem2 = { ...stubAssets() };
  delete onlyRem2['rec1-rem1'];
  assert.throws(() => paintGameOverPlan(stubRenderer([]), onlyRem2, sky0), Error);
  const noSingleRec1 = { ...stubAssets() };
  delete noSingleRec1['rec1-rem1'];
  delete noSingleRec1['rec1-rem2'];
  assert.throws(() => paintGameOverPlan(stubRenderer([]), noSingleRec1, skyPlan), Error);
  const okCalls = [];
  assert.equal(paintGameOverPlan(stubRenderer(okCalls), stubAssets(), skyPlan), 'painted');
  assert.ok(okCalls.length > 0);
});

function stubRenderer(calls) {
  return {
    ctx: {
      globalAlpha: 1,
      fillStyle: '',
      fillRect(...args) { calls.push(['fillRect', ...args]); },
    },
    clear() { calls.push(['clear']); },
    drawAnchored(source, x, y, anchor, alpha) { calls.push(['anchored', source?.id ?? null, x, y, anchor, alpha]); },
    drawSpriteParts(images, parts, x, y, alpha) {
      for (const part of parts) {
        if (!images[part.image]) throw new Error('stub: missing sprite part image');
      }
      calls.push(['sprite', parts.map((p) => p.image), x, y, alpha]);
    },
  };
}

const stubImage = (id) => ({ id });

function stubAssets() {
  const rem1 = Array.from({ length: 10 }, (_, i) => stubImage(`rem1:${i}`));
  const rem2 = Array.from({ length: 11 }, (_, i) => stubImage(`rem2:${i}`));
  return {
    rem0: Array.from({ length: 8 }, (_, i) => stubImage(`rem0:${i}`)),
    rem1,
    rem2,
    rec0: Array.from({ length: 40 }, (_, i) => stubImage(`rec0:${i}`)),
    rec1: Array.from({ length: 40 }, (_, i) => stubImage(`rec1:${i}`)),
    'rec1-rem1': Array.from({ length: 10 }, (_, i) => stubImage(`rec1-rem1:${i}`)),
    'rec1-rem2': Array.from({ length: 11 }, (_, i) => stubImage(`rec1-rem2:${i}`)),
  };
}

function planForStep(controller, result) {
  const view = result && result.drew ? result.display ?? controller.state : controller.state;
  return gameOverPlan(view, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-menu-bag-reinit.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-menu-bag-reinit", async () => {
/** R52/R53/R54/R55: notebook bag lifecycle, transfer chooser, popup tab lock.
 *
 * - R52: overview preview (ItemMenu_drawBg(0)) paints the RMGM[6]
 *   nameplate empty; drawItemNameBox 0x4ae60 returns after the plate when
 *   the flag is 0 (0x4aea0..0x4aeac). The name paints in the leaf only.
 * - R53: overview confirm into tab 0 re-initializes the bag
 *   (GMenuFrame_select 0x3b0dc -> ItemMenu_OnMsgOpen(1) -> ItemMenu_init
 *   0x4b2e4: selection 0, substate 0, popup reset); transfer rows paint
 *   only inside the leaf (GMenuFrame_OnMsgGameMenu 0x3b2b8 discards the
 *   CharSelMenu owner on a tab-icon switch).
 * - R54: transfer chooser pages through the scrollbar halves
 *   (CharMenu_checkTouchPoint 0x2f66c..0x2f67c ->
 *   MainFrame_checkScrollBar(175, y, 88) 0x4de3c, unconditional), one
 *   selection step per half.
 * - R55: with the action popup open (substate 1) tab icons are inert
 *   (ItemMenu_checkTouchPoint 0x4ab74 -> ItemPopupList_checkTouchPoint
 *   0x4b93c only).
 */

function menuHost({ inventory = [], recipients = [], transferOpen = false } = {}) {
  let draft = transferOpen;
  return {
    getSnapshot: () => ({ inventory }),
    getCatalogs: () => null,
    getTransferRecipients: () => recipients,
    transferDraft: () => (draft ? { slot: 0 } : null),
    setDraft: (v) => { draft = v; },
  };
}

function stubDoc() {
  const makeEl = (tag) => {
    const el = {
      tag,
      children: [],
      attrs: {},
      listeners: {},
      style: {},
      textContent: '',
      hidden: false,
      disabled: false,
      append(child) { this.children.push(child); return child; },
      removeChild(child) { this.children = this.children.filter((c) => c !== child); return child; },
      setAttribute(key, value) { this.attrs[key] = String(value); },
      removeAttribute(key) { delete this.attrs[key]; },
      addEventListener(kind, fn) { this.listeners[kind] = fn; },
      click() { this.listeners.click?.({ stopPropagation() {} }); },
      querySelector(sel) {
        const m = /^button\[data-menu-action="([^"]+)"\](\[data-(slot|index|tab|row)="([^"]+)"\])?$/.exec(sel);
        if (!m) return null;
        const action = m[1];
        const key = m[3] ? `data-${m[3]}` : null;
        const val = m[4] ?? null;
        return el.children.find((c) => c.tag === 'button'
          && c.attrs['data-menu-action'] === action
          && (key === null || c.attrs[key] === val)) ?? null;
      },
      querySelectorAll(sel) {
        const action = /^button\[data-menu-action="([^"]+)"\]$/.exec(sel)?.[1];
        if (!action) return [];
        return el.children.filter((c) => c.tag === 'button' && c.attrs['data-menu-action'] === action);
      },
    };
    Object.defineProperty(el, 'firstChild', { get() { return this.children[0] ?? null; } });
    return el;
  };
  const doc = {
    activeElement: null,
    createElement: (tag) => {
      const el = makeEl(tag);
      el.focus = () => { doc.activeElement = el; };
      return el;
    },
    createTextNode: (text) => ({ text }),
  };
  return doc;
}

function paintAssets(extra = {}) {
  const art = { w: 10, h: 10 };
  return {
    noteImages: new Array(19).fill(art), noteParts: new Array(81).fill({}),
    rmni: new Array(10).fill(art), rmnt: [art, art, art, art, art, art],
    rmgm: new Array(7).fill(art), rmi: new Array(20).fill(art),
    rmgc: new Array(8).fill(art), rpt1: new Array(10).fill(art),
    ...extra,
  };
}

function paintHarness() {
  const texts = [];
  const ctx = {
    save() {}, restore() {},
    set globalAlpha(v) {}, get globalAlpha() { return 1; },
    set fillStyle(v) {}, get fillStyle() { return ''; },
    set strokeStyle(v) {}, get strokeStyle() { return ''; },
    set lineWidth(v) {}, get lineWidth() { return 1; },
    fillRect() {}, strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
  };
  const renderer = {
    ctx, font: null,
    drawSpriteParts() {}, drawAnchored() {},
    drawRunText(text, x, y, color, align) { texts.push({ text, x, y, color, align }); },
  };
  return { renderer, texts };
}

// ---- R52 ----

test('overview preview carries the name op flagged preview; leaf does not', () => {
  const menu = createNativeMenu(menuHost({ inventory: [13] }));
  menu.open(0);
  const preview = describeNativeMenuDraw(menu.snapshot(), { inventory: [13] }, null, {});
  const nameOp = preview.draws.find((d) => d.op === 'name');
  assert.equal(nameOp.preview, true);
  menu.confirm();
  const leaf = describeNativeMenuDraw(menu.snapshot(), { inventory: [13] }, null, {});
  assert.equal(leaf.draws.find((d) => d.op === 'name').preview, false);
});

test('overview paint leaves the nameplate empty; leaf paints the name', () => {
  const menu = createNativeMenu(menuHost({ inventory: [13] }));
  menu.open(0);
  const texts = { itemName: () => 'ITEM-NAME' };
  const before = paintHarness();
  paintNativeMenu(before.renderer, describeNativeMenuDraw(menu.snapshot(), { inventory: [13] }, null, {}), paintAssets(), texts);
  assert.ok(!before.texts.some((t) => t.text === 'ITEM-NAME'), 'overview must not paint the item name');
  menu.confirm();
  const after = paintHarness();
  paintNativeMenu(after.renderer, describeNativeMenuDraw(menu.snapshot(), { inventory: [13] }, null, {}), paintAssets(), texts);
  assert.deepEqual(after.texts.filter((t) => t.text === 'ITEM-NAME').map((t) => [t.x, t.y]), [[117, 214]]);
});

// ---- R53 ----

test('overview confirm into tab 0 resets cursor and popup (ItemMenu_init)', () => {
  const menu = createNativeMenu(menuHost({ inventory: [13, 14] }));
  menu.open(0);
  menu.confirm();
  assert.equal(menu.touchSlot(4).effect, 'select-slot');
  assert.equal(menu.snapshot().bagSel, 4);
  assert.equal(menu.cancel().effect, 'to-overview');
  const re = menu.confirm();
  assert.equal(re.effect, 'enter-bag');
  assert.equal(menu.snapshot().bagSel, 0);
  assert.equal(menu.snapshot().popupOpen, false);
  assert.equal(menu.snapshot().popupSel, 0);
});

test('re-entering the bag drops an open action popup', () => {
  const menu = createNativeMenu(menuHost({ inventory: [13] }));
  menu.open(0);
  menu.confirm();
  menu.touchSlot(0); // already selected -> opens the popup
  assert.equal(menu.snapshot().popupOpen, true);
  menu.cancel(); // close-popup
  menu.cancel(); // to-overview
  menu.confirm();
  assert.equal(menu.snapshot().popupOpen, false);
  assert.equal(menu.snapshot().popupSel, 0);
});

test('transfer rows paint only inside the leaf', () => {
  const recipients = [{ row: 0, profile: 1, name: 'a' }];
  const menu = createNativeMenu(menuHost({ inventory: [13], recipients }));
  menu.open(0);
  const overview = describeNativeMenuDraw(menu.snapshot(), { inventory: [13] }, null, {
    transferOpen: true, transferList: recipients, transferDisabled: false, mergeFirst: null,
  });
  assert.equal(overview.draws.filter((d) => d.op === 'transfer-row').length, 0);
  menu.confirm();
  const leaf = describeNativeMenuDraw(menu.snapshot(), { inventory: [13] }, null, {
    transferOpen: true, transferList: recipients, transferDisabled: false, mergeFirst: null,
  });
  assert.equal(leaf.draws.filter((d) => d.op === 'transfer-row').length, 1);
});

test('leaf tab-icon switch clears the popup and reports switch-tab', () => {
  const menu = createNativeMenu(menuHost({ inventory: [13] }));
  menu.open(0);
  menu.confirm();
  menu.touchSlot(0);
  assert.equal(menu.snapshot().popupOpen, true);
  menu.cancel();
  const out = menu.touchTab(1);
  assert.equal(out.effect, 'switch-tab');
  assert.equal(menu.snapshot().popupOpen, false);
  assert.equal(menu.snapshot().leaf, false);
});

// ---- R54 ----

test('scrollbar halves are the native 175,117,88 column split in two', () => {
  const halves = scrollBarHalfRects(175, 117, 88, 117);
  assert.deepEqual({ ...halves.up }, { x: 165, y: 107, w: 35, h: 54 });
  // Approved ROP1-B210 (S05-T03): the Pack-1 lower half also covers the drawn
  // down arrow (drawScrollBar 0x3aab8 -> drawArrow 0x3aa30, rows 216..222).
  assert.deepEqual({ ...halves.down }, { x: 165, y: 161, w: 35, h: 62 });
  // Packs 2-6 keep the native half.
  assert.deepEqual({ ...scrollBarHalfRects(175, 117, 88).down }, { x: 165, y: 161, w: 35, h: 54 });
  assert.deepEqual([NATIVE_MENU.transfer.scrollX, NATIVE_MENU.transfer.scrollY, NATIVE_MENU.transfer.scrollLen], [175, 117, 88]);
});

test('owner move pages the transfer selection one step with wrap', () => {
  const recipients = Array.from({ length: 7 }, (_, i) => ({ row: i, profile: i, name: `n${i}` }));
  const host = menuHost({ inventory: [13], recipients });
  host.setDraft(true);
  const menu = createNativeMenu(host);
  menu.open(0);
  menu.confirm();
  menu.move('down');
  assert.deepEqual([menu.snapshot().transferPage, menu.snapshot().transferSel], [0, 1]);
  menu.move('up');
  menu.move('up');
  assert.deepEqual([menu.snapshot().transferPage, menu.snapshot().transferSel], [1, 1]);
});

test('transfer mount adds scrollbar halves paging one wrapped step', () => {
  const doc = stubDoc();
  const layer = doc.createElement('div');
  const recipients = Array.from({ length: 7 }, (_, i) => ({ row: i, profile: i, name: `n${i}` }));
  const host = menuHost({ inventory: [13], recipients });
  host.setDraft(true);
  const menu = createNativeMenu(host);
  menu.open(0);
  menu.confirm();
  const fired = [];
  mountNativeMenuLayer(doc, layer, menu.snapshot(), { inventory: [13] }, null, {
    isTransfer: () => true,
    listSlots: () => [],
    listRecipients: () => recipients,
    transferDisabled: () => false,
    onTransferRow: (abs) => fired.push(abs),
    onCancel: () => {}, onTab: () => {}, onConfirm: () => {},
  });
  const up = layer.querySelectorAll('button[data-menu-action="transfer-scroll-up"]');
  const down = layer.querySelectorAll('button[data-menu-action="transfer-scroll-down"]');
  assert.equal(up.length, 1);
  assert.equal(down.length, 1);
  down[0].click();
  up[0].click();
  assert.deepEqual(fired, [1, 6]);
});

// ---- R55 ----

test('leaf tab-icon touch is inert while the action popup is open', () => {
  const menu = createNativeMenu(menuHost({ inventory: [13] }));
  menu.open(0);
  menu.confirm();
  menu.touchSlot(0);
  assert.equal(menu.snapshot().popupOpen, true);
  const out = menu.touchTab(2);
  assert.equal(out.effect, 'none');
  assert.equal(menu.snapshot().tab, 0);
  assert.equal(menu.snapshot().popupOpen, true);
});

test('leaf layer omits tab buttons while the popup is open', () => {
  const doc = stubDoc();
  const layer = doc.createElement('div');
  const menu = createNativeMenu(menuHost({ inventory: [13] }));
  menu.open(0);
  menu.confirm();
  menu.touchSlot(0);
  assert.equal(menu.snapshot().popupOpen, true);
  const handlers = {
    isTransfer: () => false,
    listSlots: () => [{ slot: 0, type: 13, name: '핀' }],
    listRecipients: () => [],
    transferDisabled: () => false,
    onSlot: () => {}, onPopup: () => {}, onCancel: () => {}, onTab: () => {}, onConfirm: () => {},
  };
  mountNativeMenuLayer(doc, layer, menu.snapshot(), { inventory: [13] }, null, handlers);
  assert.equal(layer.querySelectorAll('button[data-menu-action="tab"]').length, 0);
  assert.equal(layer.querySelectorAll('button[data-menu-action="popup"]').length, 4);
  assert.ok(layer.querySelectorAll('button[data-menu-action="slot"]').every((b) => b.disabled === true));
  // Popup closed: the five leaf tab buttons return.
  menu.cancel();
  const doc2 = stubDoc();
  const layer2 = doc2.createElement('div');
  mountNativeMenuLayer(doc2, layer2, menu.snapshot(), { inventory: [13] }, null, handlers);
  assert.equal(layer2.querySelectorAll('button[data-menu-action="tab"]').length, 5);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-menu-overview.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-menu-overview", async () => {
/** Notebook overview previews (tabs 1/2/3): original drawBg without leaf ownership.
 *
 * These tests fail on the accepted blank-overview behavior (base
 * describeNativeMenuDraw emits no tab1/2/3 content and the preview module
 * does not exist there) and distinguish leaf from preview on every tab:
 * character non-first page/state2, keyword states1/2/3 + category/page/
 * NEW/footer, options live changed values. Side-effect absence and the
 * async stale/missing-art compositor boundaries run through the actual
 * preview functions.
 */

const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));
const rtcmTexts = Array.from({ length: 15 }, (_, i) => getRtcm(i));

function charStates() {
  const s = new Array(25).fill(0);
  s[0] = 1; s[2] = 1; s[3] = 2; s[5] = 2; s[8] = 1; s[9] = 1; s[10] = 1;
  return s;
}

function keywordStatesCat1() {
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  const s1 = cat1.slice(-3);
  const s2 = cat1.slice(-6, -3);
  const s3 = cat1.slice(-9, -6);
  const st = new Array(80).fill(0);
  for (const id of s1) st[id] = 1;
  for (const id of s2) st[id] = 2;
  for (const id of s3) st[id] = 3;
  return { st, s1, s2, s3 };
}

function fakeGroups(over = {}) {
  const art = (n) => Array.from({ length: n }, (_, i) => ({ img: i }));
  return {
    'p/RMGC': art(8),
    'p/RMKW': art(9),
    'p/RMGM': art(7),
    'c/RPT1': art(10),
    rpt1: art(10),
    ...over,
  };
}

function recordingAdapter(groups) {
  const calls = [];
  return {
    calls,
    image(art, child, x, y, anchor) {
      calls.push({ pen: 'image', art, child, x, y, anchor });
      const g = groups[art];
      return Array.isArray(g) && g[child] !== null && g[child] !== undefined;
    },
    fill(x, y, w, h, color, alpha) { calls.push({ pen: 'fill', x, y, w, h, color, alpha }); },
    border(x, y, w, h, color) { calls.push({ pen: 'border', x, y, color }); },
    text(text, x, y, color, align, width) { calls.push({ pen: 'text', text, x, y, color, align, width }); },
    lines(segments, color) { calls.push({ pen: 'lines', segments, color }); },
    line(x1, y1, x2, y2, color) { calls.push({ pen: 'line', x1, y1, x2, y2, color }); },
  };
}

test('accepted blank oracle: base notebook draw emits no tab1/2/3 preview content', () => {
  for (const tab of [1, 2, 3]) {
    const ops = describeNativeMenuDraw(
      { open: true, tab, leaf: false, bagSel: 0, popupOpen: false, popupSel: 0, transferPage: 0, transferSel: 0 },
      { inventory: [] }, catalogs, {},
    );
    const kinds = ops.draws.map((d) => d.op);
    assert.ok(!kinds.some((k) => String(k).includes('char') || String(k).includes('keyword') || String(k).includes('option')),
      `tab ${tab} base draw must carry no leaf preview ops (got ${kinds.join(',')})`);
  }
});

test('character preview: non-first page rows, state2 red/sex+6, scrollbar, no underline/detail', () => {
  const rows = buildCharacterRows(charStates(), catalogs);
  assert.equal(rows.length, 7);
  const before = JSON.stringify(rows);
  const preview = buildCharacterOverviewOps({ rows, selectedIndex: 5 });
  assert.equal(preview.page, 1);
  assert.equal(preview.pageCount, 2);
  assert.equal(preview.rowCount, 7);
  // Second-page rows only (list indices 5,6 -> catalog rows 9,10).
  const texts = preview.ops.filter((op) => op.op === 'text');
  assert.ok(texts.length >= 4);
  assert.ok(texts.some((op) => op.text === rows[5].name && op.x === 68 && op.y === 120));
  assert.ok(texts.some((op) => op.text === rows[5].skill && op.x === 128));
  // State2 red styling preserved where visible; sex marker uses sex+6.
  const red = texts.filter((op) => op.color.r === 206 && op.color.g === 52);
  const pageRows = rows.slice(5, 7);
  assert.equal(red.length, pageRows.filter((r) => r.state === 2).length * 2);
  const sex = preview.ops.filter((op) => op.op === 'image' && op.art === 'p/RMGC');
  assert.equal(sex.length, pageRows.length);
  for (const [i, entry] of pageRows.entries()) {
    assert.equal(sex[i].child, entry.state === 2 ? entry.sex + 6 : entry.sex);
    assert.deepEqual([sex[i].x, sex[i].y], [108, 120 + 21 * i + 5]);
  }
  // Scrollbar present (multi-page); underline suppressed; no touch zones.
  assert.ok(preview.ops.some((op) => op.op === 'fill' && op.w === 3));
  assert.ok(preview.ops.some((op) => op.op === 'lines'));
  assert.ok(!preview.ops.some((op) => op.op === 'image' && op.art === 'p/RMGM'));
  assert.ok(!preview.ops.some((op) => op.op === 'touch-zone'));
  assert.equal(JSON.stringify(rows), before); // inputs untouched
});

test('character leaf vs preview: same rows, leaf underlines + zones, preview does not', () => {
  const rows = buildCharacterRows(charStates(), catalogs);
  const leaf = characterListPlan(createCharacterList({ rows, selectedIndex: 5, revision: 1 }));
  const preview = buildCharacterOverviewOps({ rows, selectedIndex: 5 });
  const leafUnderline = leaf.ops.filter((op) => op.op === 'image' && op.art === 'p/RMGM' && op.child === 3);
  assert.equal(leafUnderline.length, 1);
  assert.ok(leaf.ops.some((op) => op.op === 'touch-zone'));
  assert.ok(!preview.ops.some((op) => op.op === 'image' && op.art === 'p/RMGM' && op.child === 3));
  // Same red/normal text content on the shared page.
  const leafRed = leaf.ops.filter((op) => op.op === 'text' && op.color.r === 206).map((op) => op.text).sort();
  const prevRed = preview.ops.filter((op) => op.op === 'text' && op.color.r === 206).map((op) => op.text).sort();
  assert.deepEqual(prevRed, leafRed);
});

test('keyword preview: cells RMKW2, state2 NEW RMGC3, no marker, grey arrows, RTGM25 white footer', () => {
  const { st, s2 } = keywordStatesCat1();
  assert.ok(s2.length > 0);
  const before = JSON.stringify(st);
  const preview = buildKeywordOverviewOps({ keywordStates: st, catalogs, category: 1, selectedIndex: 0 });
  assert.ok(preview.count >= 9);
  // Category icons: current uses 6+i, others 3+i.
  const tabs = preview.ops.filter((op) => op.op === 'image' && op.art === 'p/RMKW' && op.y === 116);
  assert.equal(tabs.length, 3);
  assert.equal(tabs[1].child, 7);
  assert.equal(tabs[0].child, 3);
  // Grey100 arrows (never active red).
  const arrowOps = preview.ops.filter((op) => op.op === 'lines');
  assert.equal(arrowOps.length, 2);
  for (const op of arrowOps) assert.deepEqual(op.color, { r: 100, g: 100, b: 100 });
  // Every list cell uses RMKW child2 regardless of state 1/2/3.
  const cells = preview.ops.filter((op) => op.op === 'image' && op.art === 'p/RMKW' && op.y !== 116);
  assert.ok(cells.length >= preview.count || cells.length > 0);
  for (const op of cells) assert.equal(op.child, 2);
  // NEW badges: one RMGC child3 per state2 id on the drawn page.
  const news = preview.ops.filter((op) => op.op === 'image' && op.art === 'p/RMGC');
  const pageIds = preview.enabledIds.slice(preview.page * 25, preview.page * 25 + 25);
  const expectedNew = pageIds.filter((id) => st[id] === 2).length;
  assert.equal(news.length, expectedNew);
  for (const op of news) {
    assert.equal(op.child, 3); // overview uses child3, never active child2
    assert.equal(op.anchor, 9);
  }
  // No selected marker; footer is white RTGM25 in the description frame.
  assert.ok(!preview.ops.some((op) => op.op === 'image' && op.art === 'p/RMGM'));
  assert.ok(preview.ops.some((op) => op.op === 'fill' && op.x === 1 && op.y === 323));
  const footer = preview.ops.filter((op) => op.op === 'text' && op.width === 218);
  assert.equal(footer.length, 1);
  assert.equal(footer[0].text, getUiText(catalogs, 25));
  assert.deepEqual(footer[0].color, { r: 255, g: 255, b: 255 });
  assert.ok(!preview.ops.some((op) => op.op === 'touch-zone'));
  assert.equal(JSON.stringify(st), before);
});

test('keyword leaf vs preview: different cells/marker/footer', () => {
  const { st } = keywordStatesCat1();
  const leafState = createKeywordMenu({ keywordStates: st, catalogs, category: 1, focus: 'grid', selectedIndex: 0, revision: 4 });
  const leaf = keywordMenuPlan(leafState, { keywordStates: st, catalogs });
  const preview = buildKeywordOverviewOps({ keywordStates: st, catalogs, category: 1, selectedIndex: 0 });
  // Active leaf varies cell children and adds the RMGM marker; preview never does.
  const leafCells = leaf.ops.filter((op) => op.op === 'image' && op.art === 'p/RMKW' && op.y !== 116).map((op) => op.child);
  assert.ok(leafCells.some((c) => c !== 2));
  assert.ok(leaf.ops.some((op) => op.op === 'image' && op.art === 'p/RMGM'));
  assert.ok(!preview.ops.some((op) => op.op === 'image' && op.art === 'p/RMGM'));
  // Leaf grid footer shows the selected subject; preview shows RTGM25.
  const leafTexts = leaf.ops.filter((op) => op.op === 'text').map((op) => op.text);
  assert.ok(!leafTexts.includes(getUiText(catalogs, 25)));
});

test('keyword snapshot retention: read transition does not reorder the retained overview', () => {
  const { st } = keywordStatesCat1();
  const leaf = createKeywordMenu({ keywordStates: st, catalogs, category: 1, focus: 'grid', selectedIndex: 2, revision: 1 });
  let presentation = initOverviewPresentation();
  presentation = captureKeywordLeafForOverview(presentation, leaf);
  const retained = [...presentation.keyword.enabledIds];
  // Host applies 2->3 on detail ENTRY; the retained overview snapshot stays frozen.
  const target = retained[0];
  const mutated = [...st];
  mutated[target] = 3;
  const rebuilt = buildKeywordEnabledIds(mutated, 1, catalogs);
  assert.notDeepEqual([...rebuilt], retained);
  const preview = buildKeywordOverviewOps({
    keywordStates: st, catalogs, category: 1, selectedIndex: 2, enabledIds: presentation.keyword.enabledIds,
  });
  assert.deepEqual([...preview.enabledIds], retained);
});

test('lifecycle: keyboard resets old tab, pointer retains, full init resets, leaf reentry starts at 0', () => {
  const rows = buildCharacterRows(charStates(), catalogs);
  const { st } = keywordStatesCat1();
  const leaf = createKeywordMenu({ keywordStates: st, catalogs, category: 2, focus: 'grid', selectedIndex: 3, revision: 1 });
  let presentation = captureKeywordLeafForOverview(initOverviewPresentation(), leaf);
  const charLeaf = createCharacterList({ rows, selectedIndex: 4, revision: 1 });
  presentation = captureCharLeafForOverview(presentation, charLeaf);
  assert.equal(presentation.char.selectedIndex, 4);
  assert.equal(presentation.keyword.category, 2);
  // Pointer tab change: retain (no call) — identity holds.
  const retained = presentation;
  assert.equal(retained.char.selectedIndex, 4);
  // Keyboard 2/8 on old tab 1: character selection0.
  presentation = overviewKeyboardTabChange(presentation, 1);
  assert.deepEqual(presentation.char, { selectedIndex: 0, page: 0 });
  assert.equal(presentation.keyword.category, 2); // other tab untouched
  // Keyboard 2/8 on old tab 2: category0 + rebuild marker.
  presentation = overviewKeyboardTabChange(presentation, 2);
  assert.deepEqual(presentation.keyword, { category: 0, selectedIndex: 0, page: 0, enabledIds: null });
  // Active-leaf icon switch: full Initialize resets everything.
  presentation = captureCharLeafForOverview(overviewFullInitialize(), charLeaf);
  assert.deepEqual(presentation.char, { selectedIndex: 4, page: charLeaf.page });
  presentation = overviewFullInitialize();
  assert.deepEqual(presentation, initOverviewPresentation());
  // Actual leaf reentry always starts at 0; the overview retention above is separate.
  const fresh = createCharacterList({ rows, selectedIndex: 0, revision: 9 });
  assert.equal(fresh.selectedIndex, 0);
  assert.equal(fresh.page, 0);
});

test('options preview: all five live values, no underline, no side effects', () => {
  const values = Object.freeze([0, 1, 1, 4, 1]);
  const before = JSON.stringify(values);
  const preview = buildOptionsOverviewOps({ values, rtcmTexts, phase: 'ingame' });
  assert.equal(preview.phase, 'ingame');
  // All five labels present.
  for (const id of [0, 1, 2, 3, 5]) {
    assert.ok(preview.ops.some((op) => op.op === 'text' && op.text === rtcmTexts[id]), `label ${id} missing`);
  }
  // Live values reflected: volume OFF side (value 0 -> right selected),
  // BGM/SFX OFF (value 1 -> right selected), speed 5 bars, text word side.
  const lr = preview.ops.filter((op) => op.op === 'lr-select');
  assert.equal(lr.length, 4);
  assert.equal(lr[0].left.selected, false); // volume 0 -> ON side dim
  assert.equal(lr[0].right.selected, true);
  assert.equal(lr[1].right.selected, true); // BGM 1 -> OFF side
  assert.equal(lr[3].right.selected, true); // text 1 -> 단어 side
  const bars = preview.ops.find((op) => op.op === 'step-bars');
  assert.equal(bars.bars.filter((b) => b.filled).length, 5); // index 4 -> 5 filled
  // No underline, no touch zones, no effect/intent fields anywhere.
  assert.ok(!preview.ops.some((op) => op.op === 'image'));
  assert.ok(!preview.ops.some((op) => op.op === 'touch-zone'));
  assert.equal(JSON.stringify(preview).includes('"effect"'), false);
  assert.equal(JSON.stringify(values), before);
  // Leaf options plan underlines the active row; preview never does.
  const leafState = createOptionsMenu({ options: [0, 1, 1, 4, 1], endings: [0, 0, 0], phase: 'ingame', selectedRow: 2, revision: 3 });
  const leaf = optionsPlan(leafState, rtcmTexts);
  assert.ok(leaf.ops.some((op) => op.op === 'image' && op.art === 'p/RMGM'));
});

test('side-effect absence: builders never write VM/profile/audio state', () => {
  const rows = buildCharacterRows(charStates(), catalogs);
  const { st } = keywordStatesCat1();
  const values = [5, 0, 0, 3, 0];
  const rowsJson = JSON.stringify(rows);
  const stJson = JSON.stringify(st);
  const valuesJson = JSON.stringify(values);
  buildCharacterOverviewOps({ rows, selectedIndex: 1 });
  buildKeywordOverviewOps({ keywordStates: st, catalogs, category: 0, selectedIndex: 0 });
  buildOptionsOverviewOps({ values, rtcmTexts, phase: 'ingame' });
  assert.equal(JSON.stringify(rows), rowsJson);
  assert.equal(JSON.stringify(st), stJson);
  assert.equal(JSON.stringify(values), valuesJson);
});

test('compositor stale guard: tab/epoch/rev must all match', () => {
  const prepared = { tab: 2, epoch: 5, rev: 11 };
  assert.equal(overviewCommitValid(prepared, { tab: 2, epoch: 5, rev: 11 }), true);
  assert.equal(overviewCommitValid(prepared, { tab: 1, epoch: 5, rev: 11 }), false);
  assert.equal(overviewCommitValid(prepared, { tab: 2, epoch: 6, rev: 11 }), false);
  assert.equal(overviewCommitValid(prepared, { tab: 2, epoch: 5, rev: 12 }), false);
  assert.equal(overviewCommitValid(null, { tab: 2, epoch: 5, rev: 11 }), false);
});

test('compositor missing-art: validate + paint reject, last frame stands (no receipt)', () => {
  const rows = buildCharacterRows(charStates(), catalogs);
  const charPreview = buildCharacterOverviewOps({ rows, selectedIndex: 0 });
  // Missing sex child.
  const missingSex = fakeGroups({ 'p/RMGC': Array.from({ length: 8 }, () => null) });
  assert.throws(() => validateOverviewArt(charPreview, missingSex, { hasFont: true }),
    /p\/RMGC/);
  // Missing font.
  assert.throws(() => validateOverviewArt(charPreview, fakeGroups(), { hasFont: false }),
    /font/);
  // Keyword missing RMKW cell child.
  const { st } = keywordStatesCat1();
  const kwPreview = buildKeywordOverviewOps({ keywordStates: st, catalogs, category: 1, selectedIndex: 0 });
  const missingKw = fakeGroups({ 'p/RMKW': Array.from({ length: 9 }, () => null) });
  assert.throws(() => validateOverviewArt(kwPreview, missingKw, { hasFont: true }), /p\/RMKW/);
  // Paint path throws the same way through the real adapter shape.
  const badAdapter = recordingAdapter(missingSex);
  assert.throws(() => paintOverviewPreview(badAdapter, charPreview), /p\/RMGC/);
  // Happy path paints every op through the adapter.
  const goodAdapter = recordingAdapter(fakeGroups());
  assert.equal(paintOverviewPreview(goodAdapter, charPreview), 'painted');
  assert.ok(goodAdapter.calls.some((c) => c.pen === 'text'));
  assert.ok(goodAdapter.calls.some((c) => c.pen === 'image'));
  // Recording adapter parity with the shared secondary adapter error shape.
  const rec = createRecordingAdapter({ hasArt: () => false });
  assert.throws(() => paintOverviewPreview(rec, charPreview), /unavailable/);
});

test('tab-icon same icon is inert: leaf owner/selection and all state survive untouched', () => {
  // Reproduced defect 1: character leaf at selected 7/7 (page 2); the
  // SAME active icon tap at logical(20,123) must preserve the current
  // leaf owner, selected/page, all other retained overview state, and
  // options/audio/profile with no callbacks or paint claims.
  const leafCtx = (kind) => ({
    outerTab: 1, tappedTab: 1, hasSecondary: true, secondaryPhase: 'ingame',
    hasDetail: false, secondaryKind: kind,
  });
  for (const kind of ['char', 'keyword', 'options', 'quit', 'help']) {
    assert.equal(secondaryTabIconDecision(leafCtx(kind)), 'inert', `same icon must be inert for ${kind}`);
  }
  // Same-icon on the options leaf in particular must never run the
  // option commit executor nor reset BGM: the verdict carries no commit.
  assert.equal(secondaryTabIconDecision(leafCtx('options')), 'inert');
});

test('tab-icon different icon tears down to the requested overview, never the leaf', () => {
  // Reproduced defect 2: from the character leaf, tapping the options
  // icon at logical(20,167) must close the character owner/mount (no
  // old leaf controls or content may survive) and land on the options
  // OVERVIEW after full Initialize — not the options leaf.
  assert.equal(secondaryTabIconDecision({
    outerTab: 1, tappedTab: 3, hasSecondary: true, secondaryPhase: 'ingame',
    hasDetail: false, secondaryKind: 'char',
  }), 'close-then-switch');
  // Every leaf switches through teardown with NO save/commit,
  // whatever the target: OptionMenu_checkTouchPoint 0x5a814 checks
  // cancel, rows, then the bInGame icon check 0x5a8cc, and row
  // up/down/left/right actions have already saved values.
  for (const kind of ['char', 'keyword', 'options', 'quit', 'help']) {
    for (const tapped of [0, 1, 2, 3, 4]) {
      if (tapped === 1) continue; // same icon covered above
      assert.equal(secondaryTabIconDecision({
        outerTab: 1, tappedTab: tapped, hasSecondary: true, secondaryPhase: 'ingame',
        hasDetail: false, secondaryKind: kind,
      }), 'close-then-switch', `${kind} -> tab ${tapped}`);
    }
  }
  // The options leaf is no exception: different icon tears down without
  // invoking the commit executor (cancel/back and value-change
  // executors keep their own persistence untouched).
  assert.equal(secondaryTabIconDecision({
    outerTab: 3, tappedTab: 1, hasSecondary: true, secondaryPhase: 'ingame',
    hasDetail: false, secondaryKind: 'options',
  }), 'close-then-switch');
});

test('tab-icon routing leaves detail, title-phase, and stray taps on existing paths', () => {
  // Detail overlays keep any-touch dismiss; title-phase leaves are not
  // notebook icons; out-of-range taps are ignored.
  assert.equal(secondaryTabIconDecision({
    outerTab: 1, tappedTab: 1, hasSecondary: true, secondaryPhase: 'ingame',
    hasDetail: true, secondaryKind: 'char',
  }), 'not-icon-path');
  assert.equal(secondaryTabIconDecision({
    outerTab: 1, tappedTab: 3, hasSecondary: true, secondaryPhase: 'nogame',
    hasDetail: false, secondaryKind: 'options',
  }), 'not-icon-path');
  assert.equal(secondaryTabIconDecision({
    outerTab: 1, tappedTab: 3, hasSecondary: false, secondaryPhase: null,
    hasDetail: false, secondaryKind: null,
  }), 'not-icon-path');
  assert.equal(secondaryTabIconDecision({
    outerTab: 1, tappedTab: 9, hasSecondary: true, secondaryPhase: 'ingame',
    hasDetail: false, secondaryKind: 'char',
  }), 'ignore');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-menu-quit-cancel.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-menu-quit-cancel", async () => {
/** R24: QuitMenu cancel returns to the notebook overview, never to the game.
 *
 * Native: QuitMenu_KeyPressed 0x5bc00 -> GMenuFrame_isBackGameMenuTab
 * 0x3afbc re-installs the notebook overview owner (GMenuFrame_SetElementFunc
 * 0x3af28) on cancel; only QuitMenu_Select(0) 0x5b9c8 (row 0 '게임복귀'
 * confirmed) calls GMenuFrame_Finalize 0x3b140. Cancel covers key -16,
 * Escape (host secondaryCancel), the (188,368,50,30) cancel zone and the
 * mounted cancel button; all emit { type: 'close',
 * reason: 'notebook-overview' } exactly like the character/keyword leaves.
 */

function stubDoc() {
  const listeners = new Map();
  const makeEl = (tag) => {
    const el = {
      tag,
      children: [],
      attrs: {},
      textContent: '',
      style: {},
      append(child) { this.children.push(child); return child; },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k] ?? null; },
      addEventListener(type, fn) {
        if (!listeners.has(el)) listeners.set(el, {});
        listeners.get(el)[type] = fn;
      },
      removeEventListener(type) {
        if (listeners.has(el)) delete listeners.get(el)[type];
      },
      click() { listeners.get(el)?.click?.(); },
      replaceChildren() { this.children.length = 0; },
      get firstChild() { return this.children[0] ?? null; },
      removeChild(child) {
        const i = this.children.indexOf(child);
        if (i >= 0) this.children.splice(i, 1);
      },
    };
    return el;
  };
  const root = makeEl('div');
  return {
    doc: { createElement: makeEl },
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

test('quit cancel key (-16) returns to the notebook overview, selection kept', () => {
  const s = createQuitMenu({ selectedIndex: 2 });
  const r = quitKey(s, -16);
  assert.deepEqual(r.effect, { type: 'close', reason: 'notebook-overview' });
  assert.equal(r.state.selectedIndex, 2);
});

test('quit cancel touch zone returns to the notebook overview', () => {
  const s = createQuitMenu({ selectedIndex: 1 });
  const r = quitTouch(s, CANCEL_ZONE.x + 1, CANCEL_ZONE.y + 1);
  assert.deepEqual(r.effect, { type: 'close', reason: 'notebook-overview' });
  assert.equal(r.state.selectedIndex, 1);
});

test('only row 0 confirm takes the game-return path', () => {
  const s = createQuitMenu({ selectedIndex: 0 });
  assert.deepEqual(quitKey(s, 5).effect, { type: 'quit-action', index: 0 });
  const other = createQuitMenu({ selectedIndex: 3 });
  assert.deepEqual(quitKey(other, -5).effect, { type: 'quit-action', index: 3 });
  // Selected-row touch confirms the row action, never a close.
  const zone = quitRowZone(0);
  assert.deepEqual(quitTouch(s, zone.x + 1, zone.y + 1).effect, { type: 'quit-action', index: 0 });
});

test('mounted cancel button travels the cancel-zone touch path, not row 0', () => {
  const { doc, root, buttons } = stubDoc();
  const owner = createMenuOwner('quit-cancel-mount');
  const s = createQuitMenu({ selectedIndex: 0 });
  const touched = [];
  let cancelled = 0;
  mountQuitMenu(doc, root, s, {
    onTouch: (x, y) => touched.push([x, y]),
    onCancel: () => { cancelled += 1; },
  }, owner, null);
  const btns = buttons();
  assert.equal(btns.length, 5);
  btns[4].click();
  assert.deepEqual(touched, [[CANCEL_ZONE.x + 1, CANCEL_ZONE.y + 1]]);
  assert.equal(cancelled, 0);
  // That touch resolves to the overview close, like every other leaf.
  const r = quitTouch(s, touched[0][0], touched[0][1]);
  assert.deepEqual(r.effect, { type: 'close', reason: 'notebook-overview' });
});

test('mounted cancel button falls back to onCancel without a touch dispatcher', () => {
  const { doc, root, buttons } = stubDoc();
  const owner = createMenuOwner('quit-cancel-fallback');
  const s = createQuitMenu({ selectedIndex: 0 });
  let cancelled = 0;
  mountQuitMenu(doc, root, s, { onCancel: () => { cancelled += 1; } }, owner, null);
  buttons()[4].click();
  assert.equal(cancelled, 1);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/title.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("title", async () => {
test('title layout anchors and key positions are exact', () => {
  assert.deepEqual(
    { record: titleLayout.background.record, x: titleLayout.background.x, y: titleLayout.background.y, anchor: titleLayout.background.anchor },
    { record: 'i/RTBP', x: 120, y: 255, anchor: 0x12 },
  );
  assert.deepEqual(titleLayout.spriteOrigin, { x: 123, y: 190 });
  assert.deepEqual(
    { index: titleLayout.bar.index, x: titleLayout.bar.x, y: titleLayout.bar.y, anchor: titleLayout.bar.anchor },
    { index: 5, x: 120, y: 350, anchor: 0x11 },
  );
  assert.deepEqual(titleLayout.corner, { record: 's/RPA', x: 239, y: 1, anchor: 0x21 });
});

test('frame 4 draws images 3 and 4 under alpha 30 before seq 2', () => {
  const ops = titleDrawList(4);
  const images = ops.filter((op) => op.op === 'image' && op.alpha === 30 / 255);
  assert.deepEqual(images.map((op) => [op.index, op.x, op.y, op.anchor]), [
    [3, 123, 191, 0x10],
    [4, 123, 138, 0x10],
  ]);
  const seqs = ops.filter((op) => op.op === 'sprite').map((op) => [op.seq, op.alpha]);
  assert.deepEqual(seqs, [[2, 30 / 255], [1, 130 / 255], [0, 1]]);
  assert.ok(ops.findIndex((op) => op.op === 'image') < ops.findIndex((op) => op.op === 'sprite'));
});

test('frames 10 and 13 draw their single alpha-30 images', () => {
  const ten = titleDrawList(10).filter((op) => op.op === 'image');
  assert.deepEqual(ten.map((op) => [op.index, op.x, op.y]), [[3, 123, 156], [5, 120, 350]]);
  const thirteen = titleDrawList(13).filter((op) => op.op === 'image');
  assert.deepEqual(thirteen.map((op) => [op.index, op.x, op.y]), [[4, 123, 300], [5, 120, 350]]);
});

test('bar and corner close every frame after the texts', () => {
  const ops = titleDrawList(0);
  assert.deepEqual(ops.slice(-2).map((op) => op.op), ['image', 'corner']);
  assert.deepEqual([ops.at(-2).index, ops.at(-1).x, ops.at(-1).y], [5, 239, 1]);
});

test('frame 7 draws images 3 and 4 under alpha 130', () => {
  const images = titleDrawList(7).filter((op) => op.op === 'image' && op.alpha === 130 / 255);
  assert.deepEqual(images.map((op) => [op.index, op.x, op.y]), [[3, 123, 255], [4, 123, 202]]);
});

test('prompt at y300 blinks off exactly on rendered frames 11, 24, 37', () => {
  for (let frame = 0; frame < TITLE_FRAME_COUNT; frame++) {
    const texts = titleDrawList(frame).filter((op) => op.op === 'text');
    const hidden = (frame + 1) % 13 === 12;
    assert.deepEqual(texts.map((op) => op.id), hidden ? ['version'] : ['version', 'prompt'], `frame ${frame}`);
  }
  assert.deepEqual([11, 24, 37].map((f) => titleDrawList(f).filter((op) => op.op === 'text').length), [1, 1, 1]);
  const prompt = titleDrawList(0).find((op) => op.id === 'prompt');
  assert.equal(prompt.text, '계속 하시려면 화면을 터치해주세요!');
  assert.equal(prompt.y, 300);
  const version = titleDrawList(0).find((op) => op.id === 'version');
  assert.equal(version.text, '1.0.0');
  assert.equal(version.y, 250);
});

test('invalid frames fail explicitly', () => {
  assert.throws(() => titleDrawList(-1), RangeError);
  assert.throws(() => titleDrawList(41), RangeError);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/ui-dom.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("ui-dom", async () => {
/** Faithful-DOM harness for panel remounting (real Element semantics).
 *
 * The previous stub hid the `clear()` defect: real DOM
 * `Element.remove()` takes no argument and removes the element itself,
 * so `while (el.firstChild) el.remove(el.firstChild)` loops forever on
 * any non-empty panel. This harness reproduces real semantics and proves
 * remounting terminates with only fresh content.
 */

/** Faithful fake Element: parent-linked children, real remove() semantics. */
function fakeElement(tag, withReplaceChildren) {
  const el = {
    tag,
    children: [],
    parent: null,
    attrs: {},
    listeners: {},
    textContent: '',
    hidden: false,
    disabled: false,
    append(...nodes) {
      for (const node of nodes) {
        if (node === null || node === undefined) continue;
        node.parent = el;
        el.children.push(node);
      }
      return el.children[el.children.length - 1];
    },
    appendChild(node) { return el.append(node); },
    // Real semantics: removes THIS element from its parent, ignores args.
    remove(..._ignored) {
      if (el.parent) el.parent.removeChild(el);
    },
    removeChild(child) {
      const at = el.children.indexOf(child);
      if (at === -1) throw new Error('NotFoundError');
      el.children.splice(at, 1);
      child.parent = null;
      return child;
    },
    setAttribute(key, value) { el.attrs[key] = value; },
    addEventListener(kind, fn) { el.listeners[kind] = fn; },
    get firstChild() { return el.children.length > 0 ? el.children[0] : null; },
    get childElementCount() { return el.children.length; },
  };
  if (withReplaceChildren) {
    el.replaceChildren = (...nodes) => {
      for (const child of [...el.children]) el.removeChild(child);
      el.append(...nodes);
    };
  }
  return el;
}

const fakeDoc = (withReplaceChildren) => ({
  createElement: (tag) => fakeElement(tag, withReplaceChildren),
  createTextNode: (text) => {
    const node = fakeElement('#text', withReplaceChildren);
    node.text = text;
    return node;
  },
});

/** Text dump without following parent links (parent cycles). */
function dumpText(node) {
  const parts = [];
  const walk = (current) => {
    if (typeof current.textContent === 'string' && current.textContent) parts.push(current.textContent);
    if (typeof current.text === 'string' && current.text) parts.push(current.text);
    for (const child of current.children ?? []) walk(child);
  };
  walk(node);
  return parts.join(' ');
}

const inventoryModel = (names) => ({
  entries: names.map((name, slot) => ({ slot, type: slot, name, dsc: `${name} 설명` })),
  selectedType: -1,
  selectedSlot: -1,
  capacity: 15,
  occupied: names.length,
});

for (const withReplaceChildren of [false, true]) {
  const mode = withReplaceChildren ? 'replaceChildren' : 'removeChild fallback';
  test(`clear() empties a non-empty panel and terminates (${mode})`, () => {
    const doc = fakeDoc(withReplaceChildren);
    const panel = doc.createElement('section');
    mountInventory(doc, panel, inventoryModel(['가', '나']), {});
    assert.ok(panel.childElementCount > 0);
    clear(panel);
    assert.equal(panel.childElementCount, 0);
    assert.equal(panel.firstChild, null);
  });

  test(`remount replaces stale content instead of looping (${mode})`, () => {
    const doc = fakeDoc(withReplaceChildren);
    const panel = doc.createElement('section');
    mountInventory(doc, panel, inventoryModel(['낡음']), {});
    mountInventory(doc, panel, inventoryModel(['새것']), {});
    const dump = dumpText(panel);
    assert.ok(dump.includes('새것'));
    assert.ok(!dump.includes('낡음'));
  });

  test(`choice and popup remount cleanly (${mode})`, () => {
    const doc = fakeDoc(withReplaceChildren);
    const panel = doc.createElement('section');
    mountChoice(doc, panel, {
      body: '첫번째?',
      options: [{ index: 0, labelText: '예', questId: 1 }],
    }, {});
    mountChoice(doc, panel, {
      body: '두번째?',
      options: [{ index: 0, labelText: '아니오', questId: 2 }],
    }, {});
    const dump = dumpText(panel);
    assert.ok(dump.includes('두번째?') && !dump.includes('첫번째?'));
    mountPopup(doc, panel, { type: 0, heading: 'H', subject: 'S', text: 'T' }, {});
    assert.ok(dumpText(panel).includes('H'));
  });

  test(`h() appends text nodes and elements (${mode})`, () => {
    const doc = fakeDoc(withReplaceChildren);
    const el = h(doc, 'p', {}, ['hello', h(doc, 'strong', { text: 'world' })]);
    assert.equal(el.childElementCount, 2);
  });
}

test('clear() rejects missing elements', () => {
  assert.throws(() => clear(null), TypeError);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/ui-panels.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("ui-panels", async () => {
/** Accessible panels: exact content models and state-changing callbacks. */

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}

/** Minimal stub document: records listeners/text for callback tests. */
function stubDoc() {
  const listeners = new Map();
  const makeEl = (tag) => {
    const el = {
      tag,
      children: [],
      attrs: {},
      listeners: {},
      textContent: '',
      hidden: false,
      disabled: false,
      append(child) { this.children.push(child); return child; },
      remove() {},
      setAttribute(key, value) { this.attrs[key] = value; },
      addEventListener(kind, fn) { this.listeners[kind] = fn; },
      get firstChild() { return this.children[0] ?? null; },
      removeChild(child) { this.children = this.children.filter((c) => c !== child); },
    };
    Object.defineProperty(el, 'firstChild', { get() { return this.children[0] ?? null; } });
    el.removeChild.bind(el);
    listeners.set(el, listeners);
    return el;
  };
  const root = makeEl('section');
  return {
    createElement: (tag) => makeEl(tag),
    createTextNode: (text) => ({ text }),
    root,
  };
}

function driveIdle(session, maxSteps = 30000) {
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return snap;
    if (steps++ > maxSteps) throw new Error('drive: step budget exceeded');
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') { session.didRender(); session.tick(); }
    else session.tick();
  }
}

function collectButtons(el, out = []) {
  if (el.tag === 'button') out.push(el);
  for (const child of el.children ?? []) {
    if (child && child.children) collectButtons(child, out);
  }
  return out;
}

function collectText(el) {
  const parts = [];
  if (typeof el.textContent === 'string' && el.textContent) parts.push(el.textContent);
  for (const child of el.children ?? []) {
    if (child && child.children) parts.push(collectText(child));
    else if (typeof child.text === 'string') parts.push(child.text);
  }
  return parts.join(' ');
}

test('inventory panel lists acquired items in slot order with callbacks', () => {
  const doc = stubDoc();
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  const empty = describeInventory(session.snapshot(), catalogs);
  assert.deepEqual(empty.entries, []);
  insertItem(session.game, 2);
  insertItem(session.game, 1);
  const model = describeInventory(session.snapshot(), catalogs);
  assert.deepEqual(model.entries.map((e) => e.slot), [0, 1]);
  assert.deepEqual(model.entries.map((e) => e.name), ['초', '라이터']);
  const calls = [];
  const panel = doc.createElement('section');
  mountInventory(doc, panel, model, {
    catalogs,
    onInspect: (slot) => calls.push(['inspect', slot]),
    onPickUse: (slot) => calls.push(['use', slot]),
    onCombine: (slot) => calls.push(['combine', slot]),
    onDisassemble: (slot) => calls.push(['disassemble', slot]),
  });
  const text = collectText(panel);
  assert.ok(text.includes('초') && text.includes('라이터'));
  const buttons = collectButtons(panel);
  assert.ok(buttons.length >= 8); // 4 actions x 2 items
  buttons[0].listeners.click();
  buttons[1].listeners.click();
  assert.deepEqual(calls.slice(0, 2), [['inspect', 0], ['use', 0]]);
});

test('characters/keywords panels show only unlocked states with exact text', () => {
  const doc = stubDoc();
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  let snap = session.snapshot();
  assert.deepEqual(describeCharacters(snap, catalogs).entries, []);
  // The opening path grants keywords 0,1,2,79 (native value 2).
  assert.deepEqual(
    describeKeywords(snap, catalogs).entries.map((k) => k.subject),
    ['의문의 초대', '각자의 사연', '키워드 파일', '퀵세이브'],
  );
  // Door event grants 7 character rows + 인물 파일/폐소공포증 keywords.
  session.inspect(2);
  driveIdle(session);
  snap = session.snapshot();
  const chars = describeCharacters(snap, catalogs);
  assert.equal(chars.entries.length, 7);
  const panel = doc.createElement('section');
  mountCharacters(doc, panel, chars);
  assert.ok(collectText(panel).includes('김주환'));
  const keywords = describeKeywords(snap, catalogs);
  assert.ok(keywords.entries.length >= 2);
  const kwPanel = doc.createElement('section');
  mountKeywords(doc, kwPanel, keywords);
  const kwText = collectText(kwPanel);
  assert.ok(kwText.includes('인물 파일') && kwText.includes('폐소공포증'));
});

test('character panel marks the selected profile, keeps row callbacks', async () => {
  const { selectUseCharacter, isRoomIdle: idle } = await import("../../../src/packs/rop1/application/player-actions.js");
  const { getCharacterProfile } = await import("../../../src/resources/catalogs.js");
  const doc = stubDoc();
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  session.inspect(2);
  driveIdle(session);
  let snap = session.snapshot();
  assert.ok(idle(snap));
  // No selection yet: profile -1, single-row fallback -1, nothing marked.
  let model = describeCharacters(snap, catalogs);
  assert.equal(model.selectedProfile, -1);
  assert.deepEqual(model.selectedRows, []);
  assert.equal(model.selectedRow, -1);

  // Select acquired row 0 (Kim): stores profile 1, visual marker follows profile.
  assert.equal(getCharacterProfile(catalogs, 0), 1);
  selectUseCharacter(session, snap, catalogs, 0);
  snap = session.snapshot();
  assert.deepEqual([...snap.useData], [-1, -1, 1]);
  model = describeCharacters(snap, catalogs);
  assert.equal(model.selectedProfile, 1);
  assert.deepEqual(model.selectedRows, [0]);
  assert.equal(model.selectedRow, 0);
  // Locked alternate row 1 shares profile 1 but stays hidden.
  assert.ok(!model.entries.some((entry) => entry.row === 1));

  const panel = doc.createElement('section');
  const used = [];
  const { mountCharacters: mountChars } = await import("../../../src/packs/rop1/presentation/ui/panels.js");
  mountChars(doc, panel, model, { onSelectUse: (row) => used.push(row) });
  const text = collectText(panel);
  assert.ok(text.includes('김주환 [선택됨]'));
  assert.ok(!text.includes('임선호 [선택됨]'));
  const buttons = collectButtons(panel);
  assert.ok(buttons.length >= model.entries.length);
  buttons[0].listeners.click();
  assert.deepEqual(used.slice(0, 1), [model.entries[0].row]);

  // Wrong-profile selection is still profile-consistent (row 2 -> profile 2).
  selectUseCharacter(session, session.snapshot(), catalogs, 2);
  model = describeCharacters(session.snapshot(), catalogs);
  assert.equal(model.selectedProfile, 2);
  assert.deepEqual(model.selectedRows, [2]);
});

test('choice panel keeps original labels and never autoselects', () => {
  const doc = stubDoc();
  assert.equal(describeChoice({ wait: null, select: null, dialogue: null }), null);
  const snap = {
    wait: 'select',
    dialogue: { rawText: '어찌할까?' },
    select: {
      bodyTextId: 9,
      options: [
        { labelTextId: 10, labelText: '문', questId: 3 },
        { labelTextId: 11, labelText: '상자', questId: 4 },
      ],
      selected: 0,
    },
  };
  const model = describeChoice(snap);
  assert.equal(model.body, '어찌할까?');
  assert.deepEqual(model.options.map((o) => o.labelText), ['문', '상자']);
  const chosen = [];
  const panel = doc.createElement('section');
  mountChoice(doc, panel, model, { onChoose: (index) => chosen.push(index) });
  const buttons = collectButtons(panel);
  assert.equal(buttons.length, 2);
  assert.equal(chosen.length, 0); // mounting never answers
  buttons[1].listeners.click();
  assert.deepEqual(chosen, [1]);
});

test('popup panel surfaces the matching acquisition with a single confirm', () => {
  const doc = stubDoc();
  assert.equal(describePopup({ wait: null, popup: null }, catalogs), null);
  const itemSnap = { wait: 'popup', popup: { type: 0, itemId: 1, arg: 0 } };
  const item = describePopup(itemSnap, catalogs);
  assert.equal(item.heading, '아이템 입수');
  assert.equal(item.subject, '라이터');
  const dismissed = [];
  const panel = doc.createElement('section');
  mountPopup(doc, panel, item, { onDismiss: (type) => dismissed.push(type) });
  assert.ok(collectText(panel).includes('라이터'));
  const buttons = collectButtons(panel);
  assert.equal(buttons.length, 1);
  assert.equal(buttons[0].textContent, '확인');
  buttons[0].listeners.click();
  assert.deepEqual(dismissed, [0]);
  const char = describePopup({ wait: 'popup', popup: { type: 1, characterRow: 0, arg: -1 } }, catalogs);
  assert.equal(char.heading, '캐릭터 갱신');
  assert.equal(char.subject, '김주환');
  const keyword = describePopup({ wait: 'popup', popup: { type: 2, keywordId: 3, arg: -1 } }, catalogs);
  assert.equal(keyword.heading, '키워드 입수');
  assert.equal(keyword.subject, '인물 파일');
});

test('pending requests never offer fake success/skip/solve buttons', () => {
  const doc = stubDoc();
  assert.equal(describePendingRequest({ pendingRequest: null }), null);
  const panel = doc.createElement('section');
  mountPendingRequest(doc, panel, describePendingRequest({ pendingRequest: { type: 'minigame', id: 4 } }));
  const text = collectText(panel);
  assert.ok(text.includes('미니게임'));
  const buttons = collectButtons(panel);
  assert.equal(buttons.length, 0);
  for (const label of ['성공', '스킵', '해결', '통과']) assert.ok(!text.includes(label));
  const over = doc.createElement('section');
  mountPendingRequest(doc, over, { type: 'gameover', id: 1 });
  assert.ok(collectText(over).includes('게임 오버'));
});

test('save slots label empty/invalid/ready honestly with guarded actions', () => {
  const doc = stubDoc();
  const model = describeSaveSlots([
    { slot: 'manual:0', state: 'empty' },
    { slot: 'manual:1', state: 'invalid', reason: 'save data corrupt (not JSON)' },
    { slot: 'manual:2', state: 'ready', kind: 'manual', savedAt: '2026-09-10', mapId: 0 },
  ]);
  const calls = [];
  const panel = doc.createElement('section');
  mountSaveSlots(doc, panel, model, {
    onSave: (slot) => calls.push(['save', slot]),
    onLoad: (slot) => calls.push(['load', slot]),
  });
  const text = collectText(panel);
  assert.ok(text.includes('빈슬롯') && text.includes('손상됨') && text.includes('맵 0'));
  const buttons = collectButtons(panel);
  // save: manual:0, manual:2 enabled; load: manual:2 enabled only.
  const enabled = (button) => !button.disabled;
  const saves = buttons.filter((b) => b.textContent === '저장');
  const loads = buttons.filter((b) => b.textContent === '불러오기');
  assert.deepEqual(saves.map(enabled), [true, false, true]);
  assert.deepEqual(loads.map(enabled), [false, false, true]);
});

test('timer and title models stay data-pure', () => {
  assert.deepEqual(describeTimer({ timer: { minutes: 5, running: true } }), { minutes: 5, running: true });
  assert.deepEqual(describeTimer({}), { minutes: 0, running: false });
  const title = describeTitle({ id: 0, floor: '5층', name: '시작의 관' });
  assert.equal(title.name, '시작의 관');
  assert.equal(describeTitle(null), null);
  const doc = stubDoc();
  const el = h(doc, 'p', { text: 'hello' }, [' world']);
  assert.equal(collectText(el), 'hello  world');
});

test('profile panel reveals acquired endings only, gates new-cycle', async () => {
  const { createProfile, unlockEnding } = await import("../../../src/storage/profile.js");
  const doc = stubDoc();
  const fresh = describeProfile(createProfile(), catalogs);
  assert.deepEqual(fresh.unlocked, []);
  assert.equal(fresh.lockedCount, 18);
  assert.equal(fresh.canNewCycle, false);
  const panel = doc.createElement('section');
  mountProfile(doc, panel, fresh, {});
  assert.ok(collectText(panel).includes('미해금'));
  assert.equal(collectButtons(panel).length, 0); // no new-cycle without ending 1
  const profile = createProfile();
  unlockEnding(profile, 1);
  unlockEnding(profile, 16);
  const model = describeProfile(profile, catalogs);
  assert.equal(model.unlocked.length, 2);
  assert.equal(model.unlocked[0].title, '종극');
  assert.equal(model.canNewCycle, true);
  const panel2 = doc.createElement('section');
  const calls = [];
  mountProfile(doc, panel2, model, { onNewCycle: () => calls.push('newcycle') });
  const text = collectText(panel2);
  assert.ok(text.includes('종극'));
  assert.ok(!text.includes('타임 오버')); // locked endings never revealed
  const buttons = collectButtons(panel2);
  assert.equal(buttons.length, 1);
  buttons[0].listeners.click();
  assert.deepEqual(calls, ['newcycle']);
  assert.equal(describeProfile(null, catalogs), null);
  // All 18 content endings unlocked: 0 locked, reserved bits not shown.
  const full = createProfile();
  for (let id = 0; id < 18; id++) unlockEnding(full, id);
  unlockEnding(full, 20); // reserved bit: preserved, never rendered
  const fullModel = describeProfile(full, catalogs);
  assert.equal(fullModel.unlocked.length, 18);
  assert.equal(fullModel.lockedCount, 0);
  assert.ok(fullModel.unlocked.every((entry) => entry.id < 18));
  // Byte 2 holds bits 16, 17 (content) plus reserved bit 20.
  assert.deepEqual(full.endings, [255, 255, 1 | 2 | 16]);
});

test('game-over panel is kind-specific readonly with no fake success', () => {
  const doc = stubDoc();
  assert.equal(describeGameOver({ wait: null, pendingRequest: null }), null);
  assert.deepEqual(describeGameOver({ wait: 'gameover', pendingRequest: { type: 'gameover', id: 2 } }), { kind: 2 });
  for (const kind of [0, 1, 2, 3]) {
    const panel = doc.createElement('section');
    mountGameOver(doc, panel, { kind }, {
      onConfirm: () => { throw new Error('native terminal owns resolution'); },
      onMenu: () => { throw new Error('native terminal owns resolution'); },
    });
    const buttons = collectButtons(panel);
    assert.equal(buttons.length, 0);
    const text = collectText(panel);
    assert.ok(!text.includes('성공'));
    assert.ok(text.includes('게임 오버'));
  }
  const empty = doc.createElement('section');
  mountGameOver(doc, empty, null, {});
  assert.equal(collectButtons(empty).length, 0);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
