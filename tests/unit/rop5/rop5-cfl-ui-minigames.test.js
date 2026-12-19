// @ts-check
/**
 * Room of Prey 5 — `cfl-ui` Minigame/QTE form adapters test suite (Wave 5 Job 8).
 *
 * Covers all 8 Wave 5 adapters exported from
 * `src/packs/rop5/ui/cfl-ui/minigames/index.js` over real shipped
 * `public/assets5/blobs/gameui.png/1_*.bin`, real `sprite.png` sprite sets,
 * real `containers/image.png` dims, and `ROP5_FONT_METRICS`:
 * - Barrel export & per-instance isolation across all 8 factories.
 * - Pure-draw invariants (10 draws never mutate anim/idWord/visibility/state).
 * - Release-inside (`RELEASE_IN`) keypress routing (PRESS never fires).
 * - Strict `rop5-draw-trace-v1` schema compliance & zero duplicate text ops.
 * - Rule #5 source scan over `src/packs/rop5/ui/cfl-ui/minigames/` (exact 9 files).
 * - Strict `compareTraces` (`coordTol: 0, alphaTol: 0`) assertions & ratchets
 *   against all 9 native Minigame/QTE goldens, emitting 1 compact JSON
 *   diagnostic line each.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { afterEach } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  decodeFttEntry,
  findFttEntry,
  parseFttContainer,
  parseImageInfos,
  parseImageMappings,
} from '../../../src/platform/primitives/ftt-container.js';
import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';
import { parseRoP5SpriteSet } from '../../../src/packs/rop5/render/sprite.js';
import { ROP5_FONT_METRICS } from '../../../src/packs/rop5/render/font-metrics.js';
import { setRop5FontMetrics } from '../../../src/packs/rop5/render/typography.js';
import {
  CFL_UI_EVENT,
  CFL_UI_TOUCH_TYPE,
  drawCflUiForm,
} from '../../../src/packs/rop5/ui/cfl-ui/index.js';
import {
  createCflUiDialForm,
  createCflUiJigsawForm,
  createCflUiKeypadForm,
  createCflUiLockPickForm,
  createCflUiMontageForm,
  createCflUiQteForm,
  createCflUiRollForm,
  createCflUiScratchForm,
} from '../../../src/packs/rop5/ui/cfl-ui/minigames/index.js';
import { compareTraces, TRACE_FORMAT } from '../../../tools/diff-harness/rop5_ui_diff.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const ASSETS5 = path.join(ROOT, 'public', 'assets5');
const FIXTURES_DIR = path.join(ROOT, 'tests', 'fixtures', 'rop5-parity-ui');
const SESSIONS_FIXTURES_DIR = path.join(ROOT, 'tests', 'fixtures', 'rop5-parity-ui-sessions');
const MINIGAMES_DIR = path.join(ROOT, 'src', 'packs', 'rop5', 'ui', 'cfl-ui', 'minigames');
const SURFACE = Object.freeze({ width: 960, height: 640 });
const CANONICAL_OP_KINDS = new Set(['sprite', 'image', 'text', 'rect', 'number']);
const PRESS = CFL_UI_TOUCH_TYPE.PRESS;
const RELEASE_IN = CFL_UI_TOUCH_TYPE.RELEASE_IN;

afterEach(() => {
  setRop5FontMetrics(null);
});

/** Run `fn` with real FreeType metrics installed, always cleared in finally. */
function withFontMetrics(fn) {
  try {
    setRop5FontMetrics(ROP5_FONT_METRICS);
    return fn();
  } finally {
    setRop5FontMetrics(null);
  }
}

/** Load and parse one real shipped `gameui.png` form blob (`1_<id-1>.bin`). */
function realParsedForm(formId) {
  const bytes = new Uint8Array(fs.readFileSync(path.join(
    ASSETS5, 'blobs', 'gameui.png', `1_${formId - 1}.bin`,
  )));
  return parseRoP5Form(bytes, { formIndex: formId - 1 });
}

/** Load one checked-in native golden fixture trace. */
function loadGolden(scenario, dir = FIXTURES_DIR) {
  return JSON.parse(fs.readFileSync(path.join(dir, `${scenario}.json`), 'utf8'));
}

/** Load all shipped image dimensions (`setIndex -> [{ w, h }, ...]`) from `containers/image.png`. */
function loadRealImageSets() {
  const containerBytes = new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'containers', 'image.png')));
  const parsed = parseFttContainer(containerBytes, { name: 'image.png' });
  const mapEntry = findFttEntry(parsed, '/0');
  const infoEntry = findFttEntry(parsed, '/1');
  if (!mapEntry || !infoEntry) {
    throw new Error('image.png container missing /0 mapping or /1 info blob');
  }
  const mapBlob = decodeFttEntry(containerBytes, mapEntry, { name: 'image.png' }).data;
  const infoBlob = decodeFttEntry(containerBytes, infoEntry, { name: 'image.png' }).data;
  const mappings = parseImageMappings(mapBlob);
  const { sets } = parseImageInfos(infoBlob, mappings.count);
  const bySet = new Map();
  for (const setInfo of sets) bySet.set(setInfo.index, setInfo.images);
  return bySet;
}

/** Create a read-only asset adapter backed by real `sprite.png` blobs and `image.png` dims. */
function createRealAssets() {
  const imageSets = loadRealImageSets();
  const spriteCache = new Map();
  const spriteDir = path.join(ASSETS5, 'blobs', 'sprite.png');

  const spriteSet = (setNo) => {
    if (!Number.isInteger(setNo) || setNo < 0) return null;
    if (!spriteCache.has(setNo)) {
      const filePath = path.join(spriteDir, `1_${setNo}.bin`);
      if (!fs.existsSync(filePath)) {
        spriteCache.set(setNo, null);
      } else {
        const bytes = new Uint8Array(fs.readFileSync(filePath));
        spriteCache.set(setNo, parseRoP5SpriteSet(bytes, setNo, { allowTrailing: true }));
      }
    }
    return spriteCache.get(setNo);
  };

  const imageDims = (imgSetNo, imgNo) => {
    const images = imageSets.get(imgSetNo);
    const info = images?.[imgNo];
    if (!info || !Number.isFinite(info.w) || !Number.isFinite(info.h)) return null;
    return { width: info.w, height: info.h };
  };

  return {
    spriteSet,
    spriteImage(setNo, imgNo) {
      const imgSetNo = spriteSet(setNo)?.header?.imageSetNo;
      if (!Number.isInteger(imgSetNo)) return null;
      return imageDims(imgSetNo, imgNo);
    },
    imageAt(setNo, imgNo) {
      const dims = imageDims(setNo, imgNo);
      return dims ? { drawable: dims, w: dims.width, h: dims.height } : null;
    },
  };
}

/** Minimal non-DOM recording 2D context for pure draw probing. */
function recordingCtx() {
  return {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    lineJoin: '',
    lineCap: '',
    font: '',
    textBaseline: '',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    rotate() {},
    drawImage() {},
    fillRect() {},
    fillText() {},
    strokeText() {},
    measureText(text) { return { width: Array.from(String(text)).length * 10 }; },
    beginPath() {},
    rect() {},
    clip() {},
  };
}

/** Assert a value is a 4-element integer array `[x, y, w, h]`. */
function assertIntRect(value, label) {
  assert.ok(Array.isArray(value) && value.length === 4, `${label} must be a 4-element array`);
  for (let i = 0; i < 4; i += 1) {
    assert.ok(Number.isInteger(value[i]), `${label}[${i}] must be integer, got ${String(value[i])}`);
  }
}

/** Assert strict `rop5-draw-trace-v1` schema compliance on every emitted op. */
function assertStrictSchema(ops, label) {
  for (let i = 0; i < ops.length; i += 1) {
    const op = ops[i];
    const where = `${label} ops[${i}]`;
    assert.ok(CANONICAL_OP_KINDS.has(op.kind), `${where} non-canonical kind '${String(op.kind)}'`);
    assert.ok(
      Number.isInteger(op.alpha) && op.alpha >= 0 && op.alpha <= 255,
      `${where} alpha must be integer 0..255, got ${String(op.alpha)}`,
    );
    assert.ok(
      typeof op.blend === 'string' && op.blend.length > 0,
      `${where} blend must be non-empty string, got ${String(op.blend)}`,
    );
    assertIntRect(op.clip, `${where}.clip`);
    if (op.kind === 'text' || op.kind === 'rect' || op.kind === 'number') {
      assertIntRect(op.box, `${where}.box`);
    }
    if (op.kind === 'sprite' || op.kind === 'image') {
      assert.equal(typeof op.flip, 'boolean', `${where} flip must be boolean`);
      assertIntRect(op.srcRect, `${where}.srcRect`);
    }
  }
}

/** Assert zero duplicate text ops within one draw. */
function assertNoDuplicateTexts(ops, label) {
  const seen = new Set();
  for (const op of ops) {
    if (op.kind !== 'text') continue;
    const key = `${op.panel ?? ''}|${op.role ?? ''}|${op.text ?? ''}|${Array.isArray(op.box) ? op.box.join(',') : ''}`;
    assert.equal(seen.has(key), false, `${label} duplicate text op: ${key}`);
    seen.add(key);
  }
}

/** Draw one adapter form over real assets and collect every emitted trace op. */
function drawOps(form) {
  const ops = [];
  drawCflUiForm(recordingCtx(), form, REAL_ASSETS, { traceSink: (op) => ops.push(op) });
  return ops;
}

/** Fire a KEYPRESS touch phase on a control; returns handler result. */
function fireKey(ctrl, touchType, extra = {}) {
  return ctrl.fireEvent(CFL_UI_EVENT.KEYPRESS, {
    sender: ctrl, touchType, regIndex: ctrl.regIndex ?? null, ...extra,
  });
}

/** Snapshot every control's anim/idWord/visibility across a form tree. */
function snapshotControls(form) {
  const out = [];
  const visit = (nodes) => {
    for (const ctrl of nodes ?? []) {
      out.push({
        reg: ctrl.regIndex ?? null,
        kind: ctrl.kind,
        idWord: ctrl.idWord,
        hidden: typeof ctrl.isHidden === 'function' ? ctrl.isHidden() : null,
        tick: ctrl.anim?.tick ?? null,
        cutIdx: ctrl.anim?.cutIdx ?? null,
        endFlag: ctrl.anim?.endFlag ?? null,
      });
      if (Array.isArray(ctrl.children) && ctrl.children.length > 0) visit(ctrl.children);
    }
  };
  visit(form.roots);
  return out;
}

/** Compare emitted text `(text, fontSlot)` sequence against a golden fixture. */
function textSignaturesOf(ops) {
  return ops
    .filter((op) => op.kind === 'text')
    .map((op) => ({ text: op.text, fontSlot: op.fontSlot }));
}

const REAL_ASSETS = createRealAssets();

test('minigames barrel: exports all eight Wave 5 adapter factories', () => {
  assert.equal(typeof createCflUiLockPickForm, 'function');
  assert.equal(typeof createCflUiJigsawForm, 'function');
  assert.equal(typeof createCflUiScratchForm, 'function');
  assert.equal(typeof createCflUiMontageForm, 'function');
  assert.equal(typeof createCflUiKeypadForm, 'function');
  assert.equal(typeof createCflUiRollForm, 'function');
  assert.equal(typeof createCflUiDialForm, 'function');
  assert.equal(typeof createCflUiQteForm, 'function');
});

function assertLockPickIsolation() {
  const a = createCflUiLockPickForm(realParsedForm(36), { surface: SURFACE, activePin: 0, tension: 0.1 });
  const b = createCflUiLockPickForm(realParsedForm(36), { surface: SURFACE, activePin: 1, tension: 0.4 });
  a.setState({ phase: 'success', activePin: 2, pickX: 300, tension: 0.9 });
  a.setPressedPanel('cancel');
  assert.equal(a.getState().phase, 'success');
  assert.equal(a.getState().activePin, 2);
  assert.equal(a.getState().pickX, 300);
  assert.equal(a.getState().tension, 0.9);
  assert.equal(a.getPressedPanel(), 'pnlCancel');
  assert.equal(b.getState().phase, 'play');
  assert.equal(b.getState().activePin, 1);
  assert.equal(b.getState().tension, 0.4);
  assert.equal(b.getPressedPanel(), null);
}

function assertJigsawIsolation() {
  const a = createCflUiJigsawForm(realParsedForm(37), { surface: SURFACE, selectedPiece: 0, glow: 10 });
  const b = createCflUiJigsawForm(realParsedForm(37), { surface: SURFACE, selectedPiece: 2, glow: 20 });
  a.setState({ phase: 'complete', selectedPiece: 5, glow: 80, fade: 40 });
  a.setPressedPanel('cancel');
  assert.equal(a.getState().phase, 'complete');
  assert.equal(a.getState().selectedPiece, 5);
  assert.equal(a.getState().glow, 80);
  assert.equal(a.getState().fade, 40);
  assert.equal(a.getPressedPanel(), 'pnlCancelBtn');
  assert.equal(b.getState().phase, 'playing');
  assert.equal(b.getState().selectedPiece, 2);
  assert.equal(b.getState().glow, 20);
  assert.equal(b.getState().fade, 0);
  assert.equal(b.getPressedPanel(), null);
}

function assertScratchIsolation() {
  const a = createCflUiScratchForm(realParsedForm(38), { surface: SURFACE, imgSet: 1355, clearedRatio: 0.1 });
  const b = createCflUiScratchForm(realParsedForm(38), { surface: SURFACE, imgSet: 1355, clearedRatio: 0.2 });
  a.setState({ phase: 'exit', imgSet: 1356, clearedRatio: 0.75, fade: 50 });
  a.setPressedPanel('cancel');
  assert.equal(a.getState().phase, 'exit');
  assert.equal(a.getState().imgSet, 1356);
  assert.equal(a.getState().clearedRatio, 0.75);
  assert.equal(a.getState().fade, 50);
  assert.equal(a.getPressedPanel(), 'cancel');
  assert.equal(b.getState().phase, 'play');
  assert.equal(b.getState().imgSet, 1355);
  assert.equal(b.getState().clearedRatio, 0.2);
  assert.equal(b.getState().fade, 0);
  assert.equal(b.getPressedPanel(), null);
}

function assertMontageIsolation() {
  const a = createCflUiMontageForm(realParsedForm(39), { surface: SURFACE, activeTab: 0, selections: [0, 0, 0, 0, 0] });
  const b = createCflUiMontageForm(realParsedForm(39), { surface: SURFACE, activeTab: 1, selections: [1, 1, 1, 1, 1] });
  a.setState({ phase: 'accept-ok', activeTab: 3, selections: [2, 0, 1, 2, 0], okLabel: '제출' });
  a.setPressedPanel('ok');
  assert.equal(a.getState().phase, 'accept-ok');
  assert.equal(a.getState().activeTab, 3);
  assert.deepEqual(a.getState().selections, [2, 0, 1, 2, 0]);
  assert.equal(a.getState().okLabel, '제출');
  assert.equal(a.getPressedPanel(), 'ok');
  assert.equal(b.getState().phase, 'intro');
  assert.equal(b.getState().activeTab, 1);
  assert.deepEqual(b.getState().selections, [1, 1, 1, 1, 1]);
  assert.equal(b.getState().okLabel, '완성');
  assert.equal(b.getPressedPanel(), null);
}

function assertKeypadIsolation() {
  const a = createCflUiKeypadForm(realParsedForm(40), { surface: SURFACE, digits: '12' });
  const b = createCflUiKeypadForm(realParsedForm(40), { surface: SURFACE, digits: '34' });
  a.setState({ phase: 'success', digits: '9876', fade: 45 });
  a.setPressedPanel('5');
  assert.equal(a.getState().phase, 'success');
  assert.equal(a.getState().digits, '9876');
  assert.equal(a.getState().fade, 45);
  assert.equal(a.getPressedPanel(), 'pnlTouch_Key5');
  assert.equal(b.getState().phase, 'play');
  assert.equal(b.getState().digits, '34');
  assert.equal(b.getState().fade, 0);
  assert.equal(b.getPressedPanel(), null);
}

function assertRollIsolation() {
  const a = createCflUiRollForm(realParsedForm(41), { surface: SURFACE, wheels: [0, 1, 2, 3], wheelCount: 4 });
  const b = createCflUiRollForm(realParsedForm(41), { surface: SURFACE, wheels: [4, 5, 6, 7], wheelCount: 4 });
  a.setState({ phase: 'play', wheels: [9, 8, 7, 6], wheelCount: 3 });
  a.setPressedPanel('cancel');
  assert.equal(a.getState().phase, 'play');
  assert.equal(a.getState().open, false);
  assert.deepEqual(a.getState().wheels, [9, 8, 7, 6]);
  assert.equal(a.getState().wheelCount, 3);
  assert.equal(a.getPressedPanel(), 'pnlCancelBtn');
  assert.equal(b.getState().phase, 'closing');
  assert.equal(b.getState().open, true);
  assert.deepEqual(b.getState().wheels, [4, 5, 6, 7]);
  assert.equal(b.getState().wheelCount, 4);
  assert.equal(b.getPressedPanel(), null);
}

function assertDialIsolation() {
  const a = createCflUiDialForm(realParsedForm(42), { surface: SURFACE, angle: 15, digits: [1], slotCount: 4 });
  const b = createCflUiDialForm(realParsedForm(42), { surface: SURFACE, angle: 30, digits: [2], slotCount: 3 });
  a.setState({ phase: 'input', angle: 180, digits: [4, 5], slotCount: 2 });
  a.setPressedPanel('cancel');
  assert.equal(a.getState().phase, 'input');
  assert.equal(a.getState().angle, 180);
  assert.deepEqual(a.getState().digits, [4, 5]);
  assert.equal(a.getState().slotCount, 2);
  assert.equal(a.getPressedPanel(), 'cancel');
  assert.equal(b.getState().phase, 'idle');
  assert.equal(b.getState().angle, 30);
  assert.deepEqual(b.getState().digits, [2]);
  assert.equal(b.getState().slotCount, 3);
  assert.equal(b.getPressedPanel(), null);
}

function assertQteIsolation() {
  const a = createCflUiQteForm(realParsedForm(1), { surface: SURFACE, mode: 'idle' });
  const b = createCflUiQteForm(realParsedForm(1), { surface: SURFACE, mode: 'mash', progress: 0.2 });
  a.setMode('drag', { direction: 2, ringScale: 0.75, progress: 0.8 });
  assert.equal(a.getState().mode, 'drag');
  assert.equal(a.getState().direction, 2);
  assert.equal(a.getState().ringScale, 0.75);
  assert.equal(a.getState().progress, 0.8);
  assert.equal(a.getState().active, true);
  assert.equal(b.getState().mode, 'mash');
  assert.equal(b.getState().direction, 0);
  assert.equal(b.getState().ringScale, 1);
  assert.equal(b.getState().progress, 0.2);
}

test('minigames per-instance isolation: all 8 factories keep state independent', () => {
  assertLockPickIsolation();
  assertJigsawIsolation();
  assertScratchIsolation();
  assertMontageIsolation();
  assertKeypadIsolation();
  assertRollIsolation();
  assertDialIsolation();
  assertQteIsolation();
});

test('minigames pure-draw: 10 draws never mutate anim, idWord, visibility, or adapter state', () => {
  withFontMetrics(() => {
    const cases = [
      {
        label: 'lockpick-36',
        adapter: createCflUiLockPickForm(realParsedForm(36), { surface: SURFACE }),
        snap: (a) => a.getState(),
      },
      {
        label: 'jigsaw-37',
        adapter: createCflUiJigsawForm(realParsedForm(37), { surface: SURFACE }),
        snap: (a) => a.getState(),
      },
      {
        label: 'scratch-38',
        adapter: createCflUiScratchForm(realParsedForm(38), { surface: SURFACE }),
        snap: (a) => a.getState(),
      },
      {
        label: 'montage-39',
        adapter: createCflUiMontageForm(realParsedForm(39), { surface: SURFACE }),
        snap: (a) => a.getState(),
      },
      {
        label: 'keypad-40',
        adapter: createCflUiKeypadForm(realParsedForm(40), { surface: SURFACE }),
        snap: (a) => a.getState(),
      },
      {
        label: 'roll-41',
        adapter: createCflUiRollForm(realParsedForm(41), { surface: SURFACE }),
        snap: (a) => a.getState(),
      },
      {
        label: 'dial-42',
        adapter: createCflUiDialForm(realParsedForm(42), { surface: SURFACE }),
        snap: (a) => a.getState(),
      },
      {
        label: 'qte-1-mash',
        adapter: createCflUiQteForm(realParsedForm(1), { surface: SURFACE, mode: 'mash', ringScale: 0.5 }),
        snap: (a) => a.getState(),
      },
      {
        label: 'qte-1-slide',
        adapter: createCflUiQteForm(realParsedForm(1), { surface: SURFACE, mode: 'drag', direction: 0 }),
        snap: (a) => a.getState(),
      },
    ];

    for (const c of cases) {
      const beforeCtrls = snapshotControls(c.adapter.form);
      const beforeState = c.snap(c.adapter);
      for (let i = 0; i < 10; i += 1) {
        const ops = drawOps(c.adapter.form);
        assertStrictSchema(ops, c.label);
        assertNoDuplicateTexts(ops, c.label);
      }
      assert.deepEqual(snapshotControls(c.adapter.form), beforeCtrls, `${c.label} draw must not mutate anim/idWord/hidden`);
      assert.deepEqual(c.snap(c.adapter), beforeState, `${c.label} draw must not mutate adapter state`);
    }
  });
});

function assertLockPickKeypress() {
  const hits = [];
  const lp = createCflUiLockPickForm(realParsedForm(36), {
    surface: SURFACE,
    onPinTap: (e) => hits.push(['pin', e.pinType, e.pinIndex]),
    onCancel: (e) => hits.push(['cancel', e.panel]),
    onHelp: (e) => hits.push(['help', e.panel]),
    onAllTouch: (e) => hits.push(['all', e.panel]),
  });
  for (const reg of [1, 2, 12, 20, 28, 30]) assert.equal(fireKey(lp.form.controlByReg(reg), PRESS), false);
  assert.deepEqual(hits, []);
  for (const reg of [2, 12, 20, 28, 1, 30]) assert.equal(fireKey(lp.form.controlByReg(reg), RELEASE_IN), true);
  assert.deepEqual(hits, [
    ['pin', 0, 0],
    ['pin', 1, 0],
    ['pin', 2, 0],
    ['cancel', 'pnlCancel'],
    ['help', 'pnlHelp'],
    ['all', 'pnlAllTouch'],
  ]);
}

function assertJigsawKeypress() {
  const hits = [];
  const jig = createCflUiJigsawForm(realParsedForm(37), {
    surface: SURFACE,
    onSelectPiece: (e) => hits.push(e.panel),
    onPlacePiece: (e) => hits.push(e.panel),
    onRotate: (e) => hits.push(e.panel),
    onCancel: (e) => hits.push(e.panel),
    onHelp: (e) => hits.push(e.panel),
    onAllTouch: (e) => hits.push(e.panel),
  });
  for (const reg of [0, 1, 2, 3, 8, 9]) assert.equal(fireKey(jig.form.controlByReg(reg), PRESS), false);
  assert.deepEqual(hits, []);
  for (const reg of [1, 2, 3, 8, 0, 9]) assert.equal(fireKey(jig.form.controlByReg(reg), RELEASE_IN), true);
  assert.deepEqual(hits, ['pnlTray', 'pnlBoard', 'pnlRotate', 'pnlCancelBtn', 'pnlHelp', 'pnlAllTouch']);
}

function assertScratchKeypress() {
  const hits = [];
  const sc = createCflUiScratchForm(realParsedForm(38), {
    surface: SURFACE,
    onScratch: (e) => hits.push(e.panel),
    onCancel: (e) => hits.push(e.panel),
    onAllTouch: (e) => hits.push(e.panel),
  });
  for (const reg of [1, 6, 7]) assert.equal(fireKey(sc.form.controlByReg(reg), PRESS), false);
  assert.deepEqual(hits, []);
  for (const reg of [1, 6, 7]) assert.equal(fireKey(sc.form.controlByReg(reg), RELEASE_IN), true);
  assert.deepEqual(hits, ['pnlProc', 'pnlCancelBtn', 'pnlAllTouch']);
}

function assertMontageKeypress() {
  const hits = [];
  const mg = createCflUiMontageForm(realParsedForm(39), {
    surface: SURFACE,
    onSelectTab: (e) => hits.push(['tab', e.tabIndex]),
    onPrevPart: (e) => hits.push(['prev', e.partIndex]),
    onNextPart: (e) => hits.push(['next', e.partIndex]),
    onCancel: (e) => hits.push(['cancel', e.panel]),
    onConfirm: (e) => hits.push(['confirm', e.panel]),
    onHelp: (e) => hits.push(['help', e.panel]),
  });
  for (const reg of [31, 76, 77, 86, 87, 88, 62, 63, 74]) {
    assert.equal(fireKey(mg.form.controlByReg(reg), PRESS), false);
  }
  assert.deepEqual(hits, []);
  for (const reg of [31, 76, 77, 86, 87, 88, 62, 63, 74]) {
    assert.equal(fireKey(mg.form.controlByReg(reg), RELEASE_IN), true);
  }
  assert.deepEqual(hits, [
    ['tab', 0],
    ['prev', 0],
    ['next', 0],
    ['cancel', 'cancel'],
    ['confirm', 'ok'],
    ['help', 'testimony'],
    ['confirm', 'yes'],
    ['cancel', 'no'],
    ['confirm', 'check'],
  ]);
}

function assertKeypadKeypress() {
  const hits = [];
  const kp = createCflUiKeypadForm(realParsedForm(40), {
    surface: SURFACE,
    onKey: (e) => hits.push(['key', e.key]),
    onClear: (e) => hits.push(['clear', e.key]),
    onConfirm: (e) => hits.push(['confirm', e.key]),
    onCancel: (e) => hits.push(['cancel', e.key]),
  });
  for (const reg of [27, 36, 37, 38, 39, 40, 41]) assert.equal(fireKey(kp.form.controlByReg(reg), PRESS), false);
  assert.deepEqual(hits, []);
  for (const reg of [27, 36, 37, 38, 39, 40, 41]) assert.equal(fireKey(kp.form.controlByReg(reg), RELEASE_IN), true);
  assert.deepEqual(hits, [
    ['key', '1'],
    ['key', '*'],
    ['key', '0'],
    ['key', '#'],
    ['clear', 'back'],
    ['confirm', 'enter'],
    ['cancel', 'cancel'],
  ]);
}

function assertRollKeypress() {
  const hits = [];
  const rl = createCflUiRollForm(realParsedForm(41), {
    surface: SURFACE,
    phase: 'play',
    onSpinWheel: (e) => hits.push(['wheel', e.wheel]),
    onCancel: (e) => hits.push(['cancel', e.panel]),
  });
  for (const reg of [12, 13, 14, 15, 16]) assert.equal(fireKey(rl.form.controlByReg(reg), PRESS), false);
  assert.deepEqual(hits, []);
  for (const reg of [12, 13, 14, 15, 16]) assert.equal(fireKey(rl.form.controlByReg(reg), RELEASE_IN), true);
  assert.deepEqual(hits, [
    ['wheel', 0],
    ['wheel', 1],
    ['wheel', 2],
    ['wheel', 3],
    ['cancel', 'pnlCancelBtn'],
  ]);
}

function assertDialKeypress() {
  const hits = [];
  const dl = createCflUiDialForm(realParsedForm(42), {
    surface: SURFACE,
    onTurn: (e) => hits.push(e.panel),
    onConfirm: (e) => hits.push(e.panel),
    onCancel: (e) => hits.push(e.panel),
  });
  for (const reg of [1, 40, 41]) assert.equal(fireKey(dl.form.controlByReg(reg), PRESS), false);
  assert.deepEqual(hits, []);
  for (const reg of [1, 40, 41]) assert.equal(fireKey(dl.form.controlByReg(reg), RELEASE_IN), true);
  assert.deepEqual(hits, ['cusDialProc', 'pnlAllTouch', 'pnlCancelBtn']);
}

function assertQteKeypress() {
  const hits = [];
  const qte = createCflUiQteForm(realParsedForm(1), {
    surface: SURFACE,
    mode: 'hold',
    onTap: (e) => hits.push(['tap', e.hit]),
    onHit: (e) => hits.push(['hit', e.mode]),
    onMiss: (e) => hits.push(['miss', e.mode]),
  });
  const overlay = qte.form.roots[qte.form.roots.length - 1];
  assert.equal(fireKey(overlay, PRESS, { x: 480, y: 320 }), false);
  assert.equal(qte.getState().holding, true);
  assert.deepEqual(hits, []);
  assert.equal(fireKey(overlay, RELEASE_IN, { x: 480, y: 320 }), true);
  assert.equal(qte.getState().holding, false);
  assert.equal(fireKey(overlay, RELEASE_IN, { x: 0, y: 0 }), true);
  assert.deepEqual(hits, [
    ['tap', true],
    ['hit', 'hold'],
    ['tap', false],
    ['miss', 'hold'],
  ]);
}

test('minigames keypress routing: PRESS never fires; RELEASE_IN fires across all 8 adapters', () => {
  assertLockPickKeypress();
  assertJigsawKeypress();
  assertScratchKeypress();
  assertMontageKeypress();
  assertKeypadKeypress();
  assertRollKeypress();
  assertDialKeypress();
  assertQteKeypress();
});

test('minigames source scan (Rule #5): exact 9 files, ts-check, zero WeakMap/draw-counters/@0x/host imports', () => {
  const expectedFiles = [
    'lockpick-form.js',
    'jigsaw-form.js',
    'scratch-form.js',
    'montage-form.js',
    'keypad-form.js',
    'roll-form.js',
    'dial-form.js',
    'qte-form.js',
    'index.js',
  ];
  assert.deepEqual(fs.readdirSync(MINIGAMES_DIR).sort(), [...expectedFiles].sort());
  for (const name of expectedFiles) {
    const source = fs.readFileSync(path.join(MINIGAMES_DIR, name), 'utf8');
    assert.ok(source.startsWith('// @ts-check'), `${name} carries // @ts-check at line 1`);
    assert.doesNotMatch(source, /new\s+WeakMap/, `${name} allocates no WeakMap`);
    assert.doesNotMatch(source, /\.draws\s*\+=/, `${name} has no .draws += counter`);
    assert.doesNotMatch(source, /\.draws\s*\+\+/, `${name} has no .draws ++ counter`);
    assert.doesNotMatch(source, /drawCount\s*(\+\+|\+=)/, `${name} has no drawCount counter`);
    assert.doesNotMatch(source, /@0x[0-9a-fA-F]+/, `${name} has no @0x JSDoc tag`);
    assert.doesNotMatch(source, /(?:from|import\s*\()\s*['"][^'"]*host\//, `${name} never imports host/`);
  }
});

const GOLDEN_SCENARIOS = [
  {
    scenario: 'ingame_minigames_qte',
    forms: [36],
    frameTicks: [45],
    maxDiagnostics: 0,
    create: () => createCflUiLockPickForm(realParsedForm(36), { surface: SURFACE }),
  },
  {
    scenario: 'minigame_jigsaw_37',
    forms: [37],
    frameTicks: [45],
    maxDiagnostics: 0,
    create: () => createCflUiJigsawForm(realParsedForm(37), { surface: SURFACE }),
  },
  {
    scenario: 'minigame_scratch_38',
    forms: [38],
    frameTicks: [45],
    maxDiagnostics: 0,
    create: () => createCflUiScratchForm(realParsedForm(38), { surface: SURFACE }),
  },
  {
    scenario: 'minigame_montage_39',
    forms: [39],
    frameTicks: [45],
    maxDiagnostics: 0,
    create: () => createCflUiMontageForm(realParsedForm(39), { surface: SURFACE }),
  },
  {
    scenario: 'minigame_keypad_40',
    forms: [40],
    frameTicks: [45],
    maxDiagnostics: 0,
    create: () => createCflUiKeypadForm(realParsedForm(40), { surface: SURFACE }),
  },
  {
    scenario: 'minigame_roll_41',
    forms: [41],
    frameTicks: [45],
    maxDiagnostics: 0,
    create: () => createCflUiRollForm(realParsedForm(41), { surface: SURFACE }),
  },
  {
    scenario: 'minigame_dial_42',
    forms: [42],
    frameTicks: [45],
    maxDiagnostics: 0,
    create: () => createCflUiDialForm(realParsedForm(42), { surface: SURFACE }),
  },
  {
    scenario: 'ingame_qte_draw',
    forms: [1],
    frameTicks: [20],
    maxDiagnostics: 0,
    create: (golden) => createCflUiQteForm(realParsedForm(1), {
      surface: SURFACE,
      mode: 'idle',
      active: false,
      timerStart: golden.seed.timerStart,
    }),
  },
  {
    scenario: 'ingame_qte_all_modes',
    fixtureDir: SESSIONS_FIXTURES_DIR,
    forms: [1],
    frameTicks: [45, 50, 55, 60],
    maxDiagnostics: 0,
    create: (golden) => createCflUiQteForm(realParsedForm(1), {
      surface: SURFACE,
      mode: 'idle',
      active: false,
      timerStart: golden.seed.timerStart,
    }),
    beforeFrame: (adapter, golden, targetTick) => {
      if (targetTick === 50) {
        adapter.setState({ qteStateByte: golden.seed.qteRushByte, active: true, ringScale: 1 });
      } else if (targetTick === 55) {
        adapter.setState({ qteStateByte: golden.seed.qteTimingByte, active: true, ringScale: 1 });
      } else if (targetTick === 60) {
        adapter.setState({ qteStateByte: golden.seed.qteSlideByte, active: true, ringScale: 1, direction: 0 });
      }
    },
  },
];

for (const entry of GOLDEN_SCENARIOS) {
  test(`minigames golden parity probe: ${entry.scenario} (Form ${entry.forms.join('+')})`, (t) => {
    withFontMetrics(() => {
      const golden = loadGolden(entry.scenario, entry.fixtureDir ?? FIXTURES_DIR);
      const adapter = entry.create(golden);
      const frames = [];
      let curTick = 0;

      for (const targetTick of entry.frameTicks) {
        while (curTick < targetTick) {
          adapter.form.processTick(REAL_ASSETS.spriteSet);
          curTick += 1;
        }
        if (typeof entry.beforeFrame === 'function') {
          entry.beforeFrame(adapter, golden, targetTick);
        }
        const ops = drawOps(adapter.form);
        assertStrictSchema(ops, `${entry.scenario}@${targetTick}`);
        assertNoDuplicateTexts(ops, `${entry.scenario}@${targetTick}`);
        frames.push({ tick: targetTick, forms: [...entry.forms], ops, reqs: [] });
      }

      const expectedTexts = golden.frames.map((frame) => textSignaturesOf(frame.ops));
      const actualTexts = frames.map((frame) => textSignaturesOf(frame.ops));
      const textMatched = JSON.stringify(actualTexts) === JSON.stringify(expectedTexts);

      const webTrace = {
        format: TRACE_FORMAT,
        scenario: entry.scenario,
        viewport: [SURFACE.width, SURFACE.height],
        source: 'web-cfl-ui',
        status: 'ok',
        fontMetrics: true,
        frames,
      };

      const cmp = compareTraces(golden, webTrace, {
        strict: true,
        coordTol: 0,
        alphaTol: 0,
      });
      const s = cmp.summary;
      t.diagnostic(JSON.stringify({
        scenario: entry.scenario,
        nativeOps: s.opsNative,
        webOps: s.opsWeb,
        matchedOps: s.matchedOps,
        fieldMismatches: s.fieldMismatches,
        missingNativeOps: s.missingNativeOps,
        extraWebOps: s.extraWebOps,
        zOrderSwaps: s.zOrderSwaps,
        totalDiagnostics: s.totalDiagnostics,
        textMatched,
      }));

      if (entry.maxDiagnostics === 0) {
        assert.equal(s.totalDiagnostics, 0, `${entry.scenario} must have 0 strict diagnostics`);
        assert.equal(s.matchedOps, s.opsNative, `${entry.scenario} must match all native ops`);
      } else {
        assert.ok(
          s.totalDiagnostics <= entry.maxDiagnostics,
          `${entry.scenario} diagnostics regressed: ${s.totalDiagnostics} > ${entry.maxDiagnostics}`,
        );
      }
    });
  });
}
