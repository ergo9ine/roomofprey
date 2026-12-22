// @ts-check
/**
 * Room of Prey 5 — `cfl-ui` InGame form adapters test suite (Wave 4B Job 7).
 *
 * Covers all 13 Wave 4A + 4B InGame adapters exported from
 * `src/packs/rop5/ui/cfl-ui/ingame/index.js` over real shipped
 * `public/assets5/blobs/gameui.png/1_*.bin`, real `sprite.png` sprite sets,
 * real `containers/image.png` dims, and `ROP5_FONT_METRICS`:
 * - Barrel export & per-instance isolation across all 13 factories.
 * - Pure-draw invariants (10 draws never mutate anim/idWord/visibility/state).
 * - Release-inside (`RELEASE_IN`) keypress routing (PRESS never fires).
 * - Strict `rop5-draw-trace-v1` schema compliance & zero duplicate text ops.
 * - Rule #5 source scan over `src/packs/rop5/ui/cfl-ui/ingame/` (exact 14 files).
 * - Strict `compareTraces` (`coordTol: 0, alphaTol: 0`) assertions & ratchets
 *   against all 16 native InGame goldens (10 Wave 4A + 6 Wave 4B), emitting
 *   1 compact JSON diagnostic line each.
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
  createCflUiManager,
  drawCflUiForm,
  drawCflUiManager,
} from '../../../src/packs/rop5/ui/cfl-ui/index.js';
import {
  createCflUiBackLogForm,
  createCflUiBannerForm,
  createCflUiHudForm,
  createCflUiInquiryForm,
  createCflUiInsightForm,
  createCflUiInvenForm,
  createCflUiItemInfoPopupForm,
  createCflUiSelectForm,
  createCflUiStaffRollForm,
  createCflUiSubsForm,
  createCflUiSystemMenuForm,
  createCflUiTalkForm,
  createCflUiWorldMapForm,
} from '../../../src/packs/rop5/ui/cfl-ui/ingame/index.js';
import { compareTraces, TRACE_FORMAT } from '../../../tools/diff-harness/rop5_ui_diff.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const ASSETS5 = path.join(ROOT, 'public', 'assets5');
const FIXTURES_DIR = path.join(ROOT, 'tests', 'fixtures', 'rop5-parity-ui');
const SESSIONS_FIXTURES_DIR = path.join(ROOT, 'tests', 'fixtures', 'rop5-parity-ui-sessions');
const INGAME_DIR = path.join(ROOT, 'src', 'packs', 'rop5', 'ui', 'cfl-ui', 'ingame');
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

const SAMPLE_BACKLOG_ENTRIES = Object.freeze([
  { speaker: 0, speakerName: '양시백', voice: -1, text: '백로그 대사 테스트' },
  { speaker: 0, speakerName: '양시백', voice: -1, text: '백로그 대사 테스트' },
  { speaker: 0, speakerName: '양시백', voice: -1, text: '백로그 대사 테스트' },
  { speaker: 0, speakerName: '양시백', voice: -1, text: '백로그 대사 테스트' },
]);

const SAMPLE_WORLDMAP_ENTRIES = Object.freeze([
  { loc: 0, label: '폐쇄된 공사장', current: true },
  { loc: 1, label: '양지 태권도장' },
]);

test('ingame barrel: exports all thirteen Wave 4A + 4B adapter factories', () => {
  assert.equal(typeof createCflUiHudForm, 'function');
  assert.equal(typeof createCflUiTalkForm, 'function');
  assert.equal(typeof createCflUiSelectForm, 'function');
  assert.equal(typeof createCflUiInvenForm, 'function');
  assert.equal(typeof createCflUiBackLogForm, 'function');
  assert.equal(typeof createCflUiBannerForm, 'function');
  assert.equal(typeof createCflUiItemInfoPopupForm, 'function');
  assert.equal(typeof createCflUiWorldMapForm, 'function');
  assert.equal(typeof createCflUiSystemMenuForm, 'function');
  assert.equal(typeof createCflUiStaffRollForm, 'function');
  assert.equal(typeof createCflUiInquiryForm, 'function');
  assert.equal(typeof createCflUiInsightForm, 'function');
  assert.equal(typeof createCflUiSubsForm, 'function');
});

test('ingame per-instance isolation: all 13 factories keep state independent', () => {
  // HUD (Form 1)
  const hudA = createCflUiHudForm(realParsedForm(1), { surface: SURFACE, unreadCount: 2 });
  const hudB = createCflUiHudForm(realParsedForm(1), { surface: SURFACE, unreadCount: 15 });
  hudA.setState({ unreadCount: 120, menuVisible: false });
  hudA.setPressedPanel('item');
  assert.equal(hudA.getState().unreadCount, 120);
  assert.equal(hudA.getPressedPanel(), 'itemBut');
  assert.equal(hudB.getState().unreadCount, 15);
  assert.equal(hudB.getState().menuVisible, true);
  assert.equal(hudB.getPressedPanel(), null);

  // Talk (Forms 2, 6, 7, 25)
  const talkA = createCflUiTalkForm(realParsedForm(2), { surface: SURFACE, text: 'A', speaker: '갑' });
  const talkB = createCflUiTalkForm(realParsedForm(2), { surface: SURFACE, text: 'B', speaker: '을' });
  talkA.setDialogue({ text: 'A2', speaker: '병' });
  talkA.setState({ auto: true });
  assert.equal(talkA.getDialogue().text, 'A2');
  assert.equal(talkA.getState().auto, true);
  assert.equal(talkB.getDialogue().text, 'B');
  assert.equal(talkB.getDialogue().speaker, '을');
  assert.equal(talkB.getState().auto, false);
  assert.equal(createCflUiTalkForm(realParsedForm(6), { surface: SURFACE, text: 'B' }).form.formId, 6);
  assert.equal(createCflUiTalkForm(realParsedForm(7), { surface: SURFACE, text: 'N' }).form.formId, 7);
  assert.equal(createCflUiTalkForm(realParsedForm(25), { surface: SURFACE }).form.formId, 25);

  // Select (Forms 18, 19)
  const selA = createCflUiSelectForm(realParsedForm(18), { surface: SURFACE, choices: ['하나', '둘'], question: 'QA' });
  const selB = createCflUiSelectForm(realParsedForm(18), { surface: SURFACE, choices: ['셋', '넷'], question: 'QB' });
  selA.setChoices(['가', '나']);
  selA.setState({ question: 'QA2' });
  selA.setPressedIndex(1);
  assert.equal(selA.getChoices()[0].text, '가');
  assert.equal(selA.getState().pressedIndex, 1);
  assert.equal(selB.getChoices()[0].text, '셋');
  assert.equal(selB.getState().question, 'QB');
  assert.equal(selB.getState().pressedIndex, null);
  assert.equal(createCflUiSelectForm(realParsedForm(19), { surface: SURFACE, choices: ['1', '2', '3'] }).getState().rowCount, 3);

  // Inven (Form 3)
  const invA = createCflUiInvenForm(realParsedForm(3), { surface: SURFACE, curSelSlot: 0 });
  const invB = createCflUiInvenForm(realParsedForm(3), { surface: SURFACE, curSelSlot: 2 });
  invA.setState({ curSelSlot: 4, slideFrames: 2 });
  invA.setPressedPanel('cancel');
  assert.equal(invA.getState().curSelSlot, 4);
  assert.equal(invA.getState().pressedPanel, 'cancel');
  assert.equal(invB.getState().curSelSlot, 2);
  assert.equal(invB.getState().slideFrames, 0);
  assert.equal(invB.getState().pressedPanel, null);

  // BackLog (Form 9)
  const logA = createCflUiBackLogForm(realParsedForm(9), { surface: SURFACE, entries: [{ speaker: 0, speakerName: 'A', voice: -1, text: '1' }] });
  const logB = createCflUiBackLogForm(realParsedForm(9), { surface: SURFACE, entries: [{ speaker: 0, speakerName: 'B', voice: -1, text: '2' }] });
  logA.setEntries([...SAMPLE_BACKLOG_ENTRIES]);
  logA.setScrollOffset(-10);
  assert.equal(logA.getEntries().length, 4);
  assert.equal(logB.getEntries().length, 1);
  assert.equal(logB.getEntries()[0].text, '2');

  // Banner (Forms 26, 27)
  const banA = createCflUiBannerForm(realParsedForm(26), { surface: SURFACE, name: '장소A', subName: '부제A', phase: 'idle' });
  const banB = createCflUiBannerForm(realParsedForm(26), { surface: SURFACE, name: '장소B', subName: '부제B', phase: 'idle' });
  banA.setState({ name: '변경A', alpha: 0.5 });
  assert.equal(banA.getState().name, '변경A');
  assert.equal(banA.getState().alpha, 0.5);
  assert.equal(banB.getState().name, '장소B');
  assert.equal(banB.getState().alpha, null);
  assert.equal(createCflUiBannerForm(realParsedForm(27), { surface: SURFACE, text: '목표', phase: 'idle' }).form.formId, 27);

  // ItemInfoPopup (Forms 28, 29)
  const popA = createCflUiItemInfoPopupForm(realParsedForm(28), { surface: SURFACE, title: '아이템A', desc: '설명A', phase: 'idle' });
  const popB = createCflUiItemInfoPopupForm(realParsedForm(28), { surface: SURFACE, title: '아이템B', desc: '설명B', phase: 'idle' });
  popA.setState({ title: '수정A', showSkip: false });
  assert.equal(popA.getState().title, '수정A');
  assert.equal(popA.getState().showSkip, false);
  assert.equal(popB.getState().title, '아이템B');
  assert.equal(popB.getState().showSkip, true);
  assert.equal(createCflUiItemInfoPopupForm(realParsedForm(29), { surface: SURFACE, title: '정보', desc: '내용', phase: 'idle' }).form.formId, 29);

  // WorldMap (Form 35)
  const wmA = createCflUiWorldMapForm(realParsedForm(35), { surface: SURFACE, entries: [...SAMPLE_WORLDMAP_ENTRIES], cursor: 0 });
  const wmB = createCflUiWorldMapForm(realParsedForm(35), { surface: SURFACE, entries: [...SAMPLE_WORLDMAP_ENTRIES], cursor: 0 });
  wmA.setSelectedPin(1);
  wmA.setState({ camX: 200, showRail: true });
  assert.equal(wmA.getState().selected, 1);
  assert.equal(wmA.getState().camX, 200);
  assert.equal(wmA.getState().showRail, true);
  assert.equal(wmB.getState().selected, -1);
  assert.equal(wmB.getState().camX, 0);
  assert.equal(wmB.getState().showRail, false);

  // SystemMenu (Form 13)
  const sysA = createCflUiSystemMenuForm(realParsedForm(13), { surface: SURFACE });
  const sysB = createCflUiSystemMenuForm(realParsedForm(13), { surface: SURFACE });
  sysA.setState({ noneAppear: false, noneAppearTicks: 24 });
  sysA.setPressedReg(52);
  assert.equal(sysA.getState().noneAppear, false);
  assert.equal(sysA.getState().noneAppearTicks, 24);
  assert.equal(sysA.getPressedReg(), 6);
  assert.equal(sysB.getState().noneAppear, true);
  assert.equal(sysB.getState().noneAppearTicks, 12);
  assert.equal(sysB.getPressedReg(), null);

  // StaffRoll (Form 72)
  const srA = createCflUiStaffRollForm(realParsedForm(72), { surface: SURFACE, rows: [{ text: 'A', y: 640 }] });
  const srB = createCflUiStaffRollForm(realParsedForm(72), { surface: SURFACE, rows: [{ text: 'B', y: 640 }] });
  srA.setScrollY(120);
  srA.setState({ held: true, touchSkip: true });
  assert.equal(srA.getState().scrollY, 120);
  assert.equal(srA.getState().held, true);
  assert.equal(srA.getState().touchSkip, true);
  assert.equal(srB.getState().scrollY, 0);
  assert.equal(srB.getState().held, false);
  assert.equal(srB.getState().touchSkip, false);

  // Inquiry (Form 31)
  const inqA = createCflUiInquiryForm(realParsedForm(31), { surface: SURFACE, statement: '진술A', cursor: 0 });
  const inqB = createCflUiInquiryForm(realParsedForm(31), { surface: SURFACE, statement: '진술B', cursor: 1 });
  inqA.setState({ statement: '수정A', timerMs: 12000 });
  inqA.setPressedPanel('quest');
  assert.equal(inqA.getState().statement, '수정A');
  assert.equal(inqA.getState().timerMs, 12000);
  assert.equal(inqA.getPressedPanel(), 'pnlQuestBut');
  assert.equal(inqB.getState().statement, '진술B');
  assert.equal(inqB.getState().timerMs, null);
  assert.equal(inqB.getPressedPanel(), null);

  // Insight (Form 22)
  const insA = createCflUiInsightForm(realParsedForm(22), { surface: SURFACE, phase: 'intro', left: ['가'], right: ['나'] });
  const insB = createCflUiInsightForm(realParsedForm(22), { surface: SURFACE, phase: 'intro', left: ['다'], right: ['라'] });
  insA.setState({ phase: 'select', selectedLeft: 1, candles: 6 });
  insA.setPressedPanel('plus');
  assert.equal(insA.getState().phase, 'select');
  assert.equal(insA.getState().selectedLeft, 1);
  assert.equal(insA.getState().candles, 6);
  assert.equal(insA.getPressedPanel(), 'pnlPlusBut');
  assert.equal(insB.getState().phase, 'intro');
  assert.equal(insB.getState().selectedLeft, 0);
  assert.equal(insB.getState().candles, 10);
  assert.equal(insB.getPressedPanel(), null);

  // Subs (Form 34)
  const subA = createCflUiSubsForm(realParsedForm(34), { surface: SURFACE, title: '제목A', questions: ['Q1'] });
  const subB = createCflUiSubsForm(realParsedForm(34), { surface: SURFACE, title: '제목B', questions: ['Q2'] });
  subA.setState({ phase: 'answer', title: '변경A', selectedIdx: 1 });
  subA.setPressedPanel('info');
  assert.equal(subA.getState().phase, 'answer');
  assert.equal(subA.getState().title, '변경A');
  assert.equal(subA.getState().selectedIdx, 1);
  assert.equal(subA.getPressedPanel(), 'pnlInfoBut');
  assert.equal(subB.getState().phase, 'title');
  assert.equal(subB.getState().title, '제목B');
  assert.equal(subB.getState().selectedIdx, 0);
  assert.equal(subB.getPressedPanel(), null);
});

test('ingame pure-draw: 10 draws never mutate anim, idWord, visibility, or adapter state', () => {
  withFontMetrics(() => {
    const cases = [
      {
        label: 'hud-1',
        adapter: createCflUiHudForm(realParsedForm(1), { surface: SURFACE, unreadCount: 12 }),
        snap: (a) => a.getState(),
      },
      {
        label: 'talk-2',
        adapter: createCflUiTalkForm(realParsedForm(2), { surface: SURFACE, text: '순수 그리기 테스트', speaker: '양시백' }),
        snap: (a) => ({ state: a.getState(), dlg: a.getDialogue() }),
      },
      {
        label: 'talk-6',
        adapter: createCflUiTalkForm(realParsedForm(6), { surface: SURFACE, text: '전체 대화 순수 그리기' }),
        snap: (a) => ({ state: a.getState(), dlg: a.getDialogue() }),
      },
      {
        label: 'talk-7',
        adapter: createCflUiTalkForm(realParsedForm(7), { surface: SURFACE, text: '나레이션 순수 그리기' }),
        snap: (a) => ({ state: a.getState(), dlg: a.getDialogue() }),
      },
      {
        label: 'talk-25',
        adapter: createCflUiTalkForm(realParsedForm(25), { surface: SURFACE, showSkip: true }),
        snap: (a) => ({ state: a.getState(), dlg: a.getDialogue() }),
      },
      {
        label: 'select-18',
        adapter: createCflUiSelectForm(realParsedForm(18), {
          surface: SURFACE, choices: ['좌', '우'], question: '선택?', intuitionCount: 109,
        }),
        snap: (a) => ({ state: a.getState(), choices: a.getChoices() }),
      },
      {
        label: 'select-19',
        adapter: createCflUiSelectForm(realParsedForm(19), {
          surface: SURFACE, choices: ['일', '이', '삼'], question: '삼지선다', timerMs: 12340,
        }),
        snap: (a) => ({ state: a.getState(), choices: a.getChoices() }),
      },
      {
        label: 'inven-3',
        adapter: createCflUiInvenForm(realParsedForm(3), {
          surface: SURFACE,
          items: [{ slot: 0, itemIdx: 1, imgSet: 981, imgNo: 0, name: '열쇠', desc: '낡은 열쇠' }],
          passChars: [{ charId: 0, charSetNo: 100 }],
        }),
        snap: (a) => a.getState(),
      },
      {
        label: 'backlog-9',
        adapter: (() => {
          const log = createCflUiBackLogForm(realParsedForm(9), { surface: SURFACE, entries: [...SAMPLE_BACKLOG_ENTRIES] });
          log.form.controlByReg(14).fireEvent(CFL_UI_EVENT.SPRITE_END, {});
          return log;
        })(),
        snap: (a) => ({ state: a.getState(), offset: a.getScrollOffset() }),
      },
      {
        label: 'banner-26',
        adapter: createCflUiBannerForm(realParsedForm(26), {
          surface: SURFACE, name: '폐쇄된 공사장', subName: '서대문구 북아현동', phase: 'idle',
        }),
        snap: (a) => a.getState(),
      },
      {
        label: 'banner-27',
        adapter: createCflUiBannerForm(realParsedForm(27), {
          surface: SURFACE, text: '공사현장에서 나가라', phase: 'idle', achieved: true, showSkip: true,
        }),
        snap: (a) => a.getState(),
      },
      {
        label: 'popup-28',
        adapter: createCflUiItemInfoPopupForm(realParsedForm(28), {
          surface: SURFACE, title: 'none', desc: '없당', imgSet: 981, imgNo: 0, phase: 'idle',
        }),
        snap: (a) => a.getState(),
      },
      {
        label: 'popup-29',
        adapter: createCflUiItemInfoPopupForm(realParsedForm(29), {
          surface: SURFACE, title: '인물 정보가 컬렉션에 추가되었습니다.', desc: '양시백 - 채무',
          imgSet: 661, imgNo: 0, page: 0, phase: 'idle',
        }),
        snap: (a) => a.getState(),
      },
      {
        label: 'worldmap-35',
        adapter: createCflUiWorldMapForm(realParsedForm(35), {
          surface: SURFACE,
          entries: [...SAMPLE_WORLDMAP_ENTRIES],
          cursor: 0,
        }),
        snap: (a) => a.getState(),
      },
      {
        label: 'systemmenu-13',
        adapter: createCflUiSystemMenuForm(realParsedForm(13), { surface: SURFACE }),
        snap: (a) => a.getState(),
      },
      {
        label: 'staffroll-72',
        adapter: createCflUiStaffRollForm(realParsedForm(72), {
          surface: SURFACE,
          rows: [{ text: '\u00074[TEAM ALTAIR]\u000b\n\n', y: 640, h: 24 }],
        }),
        snap: (a) => a.getState(),
      },
      {
        label: 'inquiry-31',
        adapter: createCflUiInquiryForm(realParsedForm(31), { surface: SURFACE }),
        snap: (a) => a.getState(),
      },
      {
        label: 'insight-22',
        adapter: createCflUiInsightForm(realParsedForm(22), { surface: SURFACE }),
        snap: (a) => a.getState(),
      },
      {
        label: 'subs-34',
        adapter: createCflUiSubsForm(realParsedForm(34), { surface: SURFACE }),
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

test('ingame keypress routing: PRESS never fires; RELEASE_IN fires across all 13 adapters', () => {
  // HUD Form 1
  const hudCalls = [];
  const hud = createCflUiHudForm(realParsedForm(1), {
    surface: SURFACE,
    onItem: (e) => hudCalls.push(e.button),
    onMenu: (e) => hudCalls.push(e.button),
    onBack: (e) => hudCalls.push(e.button),
    onObserve: (e) => hudCalls.push(e.button),
    onTalk: (e) => hudCalls.push(e.button),
  });
  assert.equal(hud.form.controlByReg(87).rect.x, hud.form.controlByReg(57).rect.x + 4, 'hit target follows the shifted arrow');
  for (const reg of [85, 86, 87, 88, 90]) assert.equal(fireKey(hud.form.controlByReg(reg), PRESS), false);
  assert.deepEqual(hudCalls, []);
  for (const reg of [85, 86, 87, 88, 90]) assert.equal(fireKey(hud.form.controlByReg(reg), RELEASE_IN), true);
  assert.deepEqual(hudCalls, ['itemBut', 'menuBut', 'backBtn', 'observeBtn', 'talkBtn']);

  // Talk Forms 2 / 6 / 7 / 25
  for (const spec of [
    { formId: 2, adv: 32, skip: 56, auto: 58, backlog: 59 },
    { formId: 6, adv: 26, skip: 27, auto: 29, backlog: 30 },
    { formId: 7, adv: 8, skip: 9, auto: null, backlog: null },
    { formId: 25, adv: 10, skip: 11, auto: null, backlog: null },
  ]) {
    const hits = [];
    const talk = createCflUiTalkForm(realParsedForm(spec.formId), {
      surface: SURFACE,
      text: '대사',
      showSkip: true,
      onAdvance: () => hits.push('advance'),
      onSkip: () => hits.push('skip'),
      onAuto: () => hits.push('auto'),
      onBacklog: () => hits.push('backlog'),
    });
    assert.equal(fireKey(talk.form.controlByReg(spec.adv), PRESS), false);
    assert.equal(fireKey(talk.form.controlByReg(spec.skip), PRESS), false);
    assert.deepEqual(hits, []);
    assert.equal(fireKey(talk.form.controlByReg(spec.adv), RELEASE_IN), true);
    assert.equal(fireKey(talk.form.controlByReg(spec.skip), RELEASE_IN), true);
    if (spec.auto !== null) assert.equal(fireKey(talk.form.controlByReg(spec.auto), RELEASE_IN), true);
    if (spec.backlog !== null) assert.equal(fireKey(talk.form.controlByReg(spec.backlog), RELEASE_IN), true);
    const expected = spec.auto !== null ? ['advance', 'skip', 'auto', 'backlog'] : ['advance', 'skip'];
    assert.deepEqual(hits, expected, `Talk Form ${spec.formId} RELEASE_IN callbacks`);
  }

  // Select Forms 18 / 19
  const selHits = [];
  const sel18 = createCflUiSelectForm(realParsedForm(18), {
    surface: SURFACE,
    choices: ['하나', '둘'],
    intuitionCount: 5,
    onSelect: (idx) => selHits.push(['select', idx]),
    onIntuition: (idx) => selHits.push(['intu', idx]),
    onInfo: () => selHits.push(['info']),
  });
  assert.equal(fireKey(sel18.form.controlByReg(60), PRESS), false);
  assert.equal(fireKey(sel18.form.controlByReg(62), PRESS), false);
  assert.equal(fireKey(sel18.form.controlByReg(63), PRESS), false);
  assert.deepEqual(selHits, []);
  assert.equal(fireKey(sel18.form.controlByReg(60), RELEASE_IN), true);
  assert.equal(fireKey(sel18.form.controlByReg(61), RELEASE_IN), true);
  assert.equal(fireKey(sel18.form.controlByReg(62), RELEASE_IN), true);
  assert.equal(fireKey(sel18.form.controlByReg(64), RELEASE_IN), true);
  assert.deepEqual(selHits, [['select', 0], ['select', 1], ['info'], ['intu', 1]]);

  const sel19Hits = [];
  const sel19 = createCflUiSelectForm(realParsedForm(19), {
    surface: SURFACE,
    choices: ['하나', '둘', '셋'],
    intuitionCount: 5,
    onSelect: (idx) => sel19Hits.push(['select', idx]),
    onIntuition: (idx) => sel19Hits.push(['intu', idx]),
    onInfo: () => sel19Hits.push(['info']),
  });
  assert.equal(fireKey(sel19.form.controlByReg(79), RELEASE_IN), true);
  assert.equal(fireKey(sel19.form.controlByReg(80), RELEASE_IN), true);
  assert.equal(fireKey(sel19.form.controlByReg(83), RELEASE_IN), true);
  assert.deepEqual(sel19Hits, [['select', 2], ['info'], ['intu', 2]]);

  // Inven Form 3
  const invHits = [];
  const inv = createCflUiInvenForm(realParsedForm(3), {
    surface: SURFACE,
    items: [
      { slot: 0, itemIdx: 1, imgSet: 981, imgNo: 0, name: 'A', desc: 'DA' },
      { slot: 1, itemIdx: 2, imgSet: 981, imgNo: 0, name: 'B', desc: 'DB' },
    ],
    passChars: [{ charId: 0, charSetNo: 100 }, { charId: 1, charSetNo: 101 }],
    onPrev: (e) => invHits.push(e.action),
    onNext: (e) => invHits.push(e.action),
    onSelectItem: (e) => invHits.push(e.action),
    onUseItem: (e) => invHits.push(e.action),
    onClose: (e) => invHits.push(e.reason),
  });
  for (const reg of [20, 21, 13, 98, 69]) assert.equal(fireKey(inv.form.controlByReg(reg), PRESS), false);
  assert.deepEqual(invHits, []);
  assert.equal(fireKey(inv.form.controlByReg(21), RELEASE_IN), true);
  assert.equal(fireKey(inv.form.controlByReg(20), RELEASE_IN), true);
  assert.equal(fireKey(inv.form.controlByReg(14), RELEASE_IN), true);
  assert.equal(fireKey(inv.form.controlByReg(13), RELEASE_IN), true);
  assert.equal(fireKey(inv.form.controlByReg(69), RELEASE_IN), true);
  assert.equal(fireKey(inv.form.controlByReg(98), RELEASE_IN), true);
  assert.deepEqual(invHits, ['next', 'prev', 'select', 'use', 'pass-char', 'cancel']);

  // BackLog Form 9
  const logHits = [];
  const log = createCflUiBackLogForm(realParsedForm(9), {
    surface: SURFACE,
    entries: Array.from({ length: 12 }, (_, i) => ({
      speaker: 0, speakerName: '양시백', voice: i === 0 ? 7 : -1, text: `문장 ${i}`,
    })),
    voiceBought: true,
    onScroll: (e) => logHits.push(['scroll', e.dir]),
    onClose: (e) => logHits.push(['close', e.reason]),
    onReplayVoice: (e) => logHits.push(['voice', e.voice]),
  });
  log.form.controlByReg(14).fireEvent(CFL_UI_EVENT.SPRITE_END, {});
  log.setScrollOffset(0);
  assert.equal(fireKey(log.form.controlByReg(18), PRESS), false);
  assert.equal(fireKey(log.form.controlByReg(22), PRESS), false);
  assert.equal(fireKey(log.form.controlByReg(26), PRESS), false);
  assert.deepEqual(logHits, []);
  assert.equal(fireKey(log.form.controlByReg(22), RELEASE_IN), true);
  assert.equal(fireKey(log.form.controlByReg(18), RELEASE_IN), true);
  assert.equal(fireKey(log.form.controlByReg(26), RELEASE_IN), true);
  log.setScrollOffset(0);
  const areaRect = log.form.controlByReg(25).rect;
  assert.equal(fireKey(log.form.controlByReg(25), RELEASE_IN, { x: areaRect.x + 32, y: areaRect.y + 20 }), true);
  assert.deepEqual(logHits, [['scroll', 1], ['scroll', -1], ['close', 'back'], ['voice', 7]]);

  // Banner Forms 26 / 27
  for (const spec of [
    { formId: 26, allTouch: 13, skip: 14 },
    { formId: 27, allTouch: 19, skip: 20 },
  ]) {
    const hits = [];
    const ban = createCflUiBannerForm(realParsedForm(spec.formId), {
      surface: SURFACE, name: 'x', text: 'x', showSkip: true, onDismiss: (e) => hits.push(e.reason),
    });
    assert.equal(fireKey(ban.form.controlByReg(spec.allTouch), PRESS), false);
    assert.equal(fireKey(ban.form.controlByReg(spec.skip), PRESS), false);
    assert.deepEqual(hits, []);
    assert.equal(fireKey(ban.form.controlByReg(spec.allTouch), RELEASE_IN), true);
    assert.equal(fireKey(ban.form.controlByReg(spec.skip), RELEASE_IN), true);
    assert.deepEqual(hits, ['alltouch', 'skip'], `Banner Form ${spec.formId}`);
  }

  // ItemInfoPopup Forms 28 / 29
  for (const spec of [
    { formId: 28, allTouch: 17, skip: 18 },
    { formId: 29, allTouch: 18, skip: 19 },
  ]) {
    const hits = [];
    const pop = createCflUiItemInfoPopupForm(realParsedForm(spec.formId), {
      surface: SURFACE, title: 'x', desc: 'y', showSkip: true, onDismiss: (e) => hits.push(e.reason),
    });
    assert.equal(fireKey(pop.form.controlByReg(spec.allTouch), PRESS), false);
    assert.equal(fireKey(pop.form.controlByReg(spec.skip), PRESS), false);
    assert.deepEqual(hits, []);
    assert.equal(fireKey(pop.form.controlByReg(spec.allTouch), RELEASE_IN), true);
    assert.equal(fireKey(pop.form.controlByReg(spec.skip), RELEASE_IN), true);
    assert.deepEqual(hits, ['alltouch', 'skip'], `Popup Form ${spec.formId}`);
  }

  // WorldMap Form 35
  const wmHits = [];
  const wm = createCflUiWorldMapForm(realParsedForm(35), {
    surface: SURFACE,
    entries: [...SAMPLE_WORLDMAP_ENTRIES],
    cursor: 0,
    closeEnabled: true,
    onSelectPin: (e) => wmHits.push(['select', e.index]),
    onConfirm: (e) => wmHits.push(['confirm', e.index]),
    onClose: (e) => wmHits.push(['close', e.reason]),
  });
  assert.equal(fireKey(wm.form.controlByReg(0), PRESS, { pinIndex: 0 }), false);
  assert.equal(fireKey(wm.form.controlByReg(18), PRESS), false);
  assert.deepEqual(wmHits, []);
  assert.equal(fireKey(wm.form.controlByReg(0), RELEASE_IN, { pinIndex: 0 }), true);
  assert.equal(fireKey(wm.form.controlByReg(0), RELEASE_IN, { pinIndex: 0 }), true);
  assert.equal(fireKey(wm.form.controlByReg(18), RELEASE_IN), true);
  assert.deepEqual(wmHits, [['select', 0], ['confirm', 0], ['close', 'close']]);

  // SystemMenu Form 13
  const sysHits = [];
  const sys = createCflUiSystemMenuForm(realParsedForm(13), {
    surface: SURFACE,
    onOption: (e) => sysHits.push(e.panel),
    onHelp: (e) => sysHits.push(e.panel),
    onMainMenu: (e) => sysHits.push(e.panel),
    onClose: (e) => sysHits.push(e.panel),
  });
  for (const reg of [52, 53, 54, 55]) assert.equal(fireKey(sys.form.controlByReg(reg), PRESS), false);
  assert.deepEqual(sysHits, []);
  for (const reg of [52, 53, 54, 55]) assert.equal(fireKey(sys.form.controlByReg(reg), RELEASE_IN), true);
  assert.deepEqual(sysHits, ['OptionBtn', 'HelpBtn', 'MainMenuBtn', 'CancelBtn']);

  // StaffRoll Form 72 (skip fires strictly on RELEASE_IN; reg 4 only toggles hold-speed)
  const srHits = [];
  const sr = createCflUiStaffRollForm(realParsedForm(72), {
    surface: SURFACE,
    rows: [{ text: 'credit', y: 640, h: 24 }],
    touchSkip: true,
    onSkip: (e) => srHits.push(e.reason),
  });
  assert.equal(fireKey(sr.form.controlByReg(5), PRESS), true);
  assert.equal(sr.getState().skipPressed, true);
  assert.deepEqual(srHits, []);
  assert.equal(fireKey(sr.form.controlByReg(4), PRESS), true);
  assert.equal(sr.getState().held, true);
  assert.equal(sr.getState().speed, 10);
  assert.deepEqual(srHits, []);
  assert.equal(fireKey(sr.form.controlByReg(4), RELEASE_IN), true);
  assert.equal(sr.getState().held, false);
  assert.equal(sr.getState().speed, 5);
  assert.deepEqual(srHits, []);
  assert.equal(fireKey(sr.form.controlByReg(5), RELEASE_IN), true);
  assert.equal(sr.getState().skipPressed, false);
  assert.deepEqual(srHits, ['skip']);

  // Inquiry Form 31
  const inqHits = [];
  const inq = createCflUiInquiryForm(realParsedForm(31), {
    surface: SURFACE,
    onAllTouch: (e) => inqHits.push(e.panel),
    onPrev: (e) => inqHits.push(e.panel),
    onNext: (e) => inqHits.push(e.panel),
    onSubmit: (e) => inqHits.push(e.panel),
    onInfo: (e) => inqHits.push(e.panel),
    onIntuition: (e) => inqHits.push(e.panel),
  });
  for (const reg of [87, 88, 89, 90, 91, 92]) assert.equal(fireKey(inq.form.controlByReg(reg), PRESS), false);
  assert.deepEqual(inqHits, []);
  for (const reg of [87, 88, 89, 90, 91, 92]) assert.equal(fireKey(inq.form.controlByReg(reg), RELEASE_IN), true);
  assert.deepEqual(inqHits, ['pnlAllTouch', 'pnlLBut', 'pnlRBut', 'pnlQuestBut', 'pnlInfoBut', 'pnlIntuBut']);

  // Insight Form 22
  const insHits = [];
  const ins = createCflUiInsightForm(realParsedForm(22), {
    surface: SURFACE,
    onAllTouch: (e) => insHits.push(['all', e.panel]),
    onCombine: (e) => insHits.push(['combine', e.panel]),
    onUpLeft: (e) => insHits.push(['upL', e.panel]),
    onDownLeft: (e) => insHits.push(['dnL', e.panel]),
    onUpRight: (e) => insHits.push(['upR', e.panel]),
    onDownRight: (e) => insHits.push(['dnR', e.panel]),
    onConfirm: (e) => insHits.push(['confirm', e.panel]),
    onCancel: (e) => insHits.push(['cancel', e.panel]),
    onInfo: (e) => insHits.push(['info', e.panel]),
  });
  for (const reg of [178, 181, 182, 183, 184, 185, 186, 187, 188, 189]) {
    assert.equal(fireKey(ins.form.controlByReg(reg), PRESS), false);
  }
  assert.deepEqual(insHits, []);
  for (const reg of [178, 181, 182, 183, 184, 185, 186, 187, 188, 189]) {
    assert.equal(fireKey(ins.form.controlByReg(reg), RELEASE_IN), true);
  }
  assert.deepEqual(insHits, [
    ['all', 'pnlAllTouch'],
    ['combine', 'pnlPlusBut'],
    ['upL', 'pnlLUpBut'],
    ['dnL', 'pnlLDownBut'],
    ['upR', 'pnlRUpBut'],
    ['dnR', 'pnlRDownBut'],
    ['confirm', 'pnlYesBut'],
    ['cancel', 'pnlNoBut'],
    ['confirm', 'pnlInsightBut'],
    ['info', 'pnlInfoBut'],
  ]);

  // Subs Form 34
  const subHits = [];
  const sub = createCflUiSubsForm(realParsedForm(34), {
    surface: SURFACE,
    phase: 'answer',
    questions: ['Q0', 'Q1'],
    onSelect: (idx, e) => subHits.push(['select', idx, e.panel]),
    onAllTouch: (e) => subHits.push(['all', e.panel]),
    onInfo: (e) => subHits.push(['info', e.panel]),
    onCancel: (e) => subHits.push(['cancel', e.panel]),
  });
  for (const reg of [7, 8, 9, 10, 11, 34, 35]) assert.equal(fireKey(sub.form.controlByReg(reg), PRESS), false);
  assert.deepEqual(subHits, []);
  assert.equal(fireKey(sub.form.controlByReg(7), RELEASE_IN), true);
  assert.equal(fireKey(sub.form.controlByReg(34), RELEASE_IN), true);
  assert.equal(fireKey(sub.form.controlByReg(35), RELEASE_IN), true);
  assert.deepEqual(subHits, [
    ['select', 0, 'pnlClue_00'],
    ['all', 'pnlAllTouch'],
    ['info', 'pnlInfoBut'],
    ['cancel', 'pnlInfoBut'],
  ]);
});

test('ingame source scan (Rule #5): exact 14 files, ts-check, zero WeakMap/draw-counters/@0x/host imports', () => {
  const expectedFiles = [
    'hud-form.js',
    'talk-form.js',
    'select-form.js',
    'inven-form.js',
    'backlog-form.js',
    'banner-form.js',
    'item-info-popup-form.js',
    'worldmap-form.js',
    'systemmenu-form.js',
    'staffroll-form.js',
    'inquiry-form.js',
    'insight-form.js',
    'subs-form.js',
    'index.js',
  ];
  assert.deepEqual(fs.readdirSync(INGAME_DIR).sort(), [...expectedFiles].sort());
  for (const name of expectedFiles) {
    const source = fs.readFileSync(path.join(INGAME_DIR, name), 'utf8');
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
    scenario: 'ingame_hud_dialogue',
    forms: [1, 2, 25],
    ticks: 45,
    maxDiagnostics: 0,
    createMany: (golden) => [
      createCflUiHudForm(realParsedForm(1), { surface: SURFACE, unreadCount: 0 }),
      createCflUiTalkForm(realParsedForm(2), { surface: SURFACE, text: golden.seed.printText }),
      createCflUiTalkForm(realParsedForm(25), { surface: SURFACE }),
    ],
  },
  {
    scenario: 'ingame_talk_s_02',
    forms: [2],
    ticks: 45,
    maxDiagnostics: 0,
    createMany: (golden) => [
      createCflUiTalkForm(realParsedForm(2), { surface: SURFACE, text: golden.seed.printText }),
    ],
  },
  {
    // Verified upstream 2013 APK quirk: cEventTalkB::_pnlTalkBox__OnDraw
    // returns 0 (movs r0, #0) causing a duplicate box/text draw in the native
    // golden. All 24 genuine Form 6 ops match exactly; single-draw honesty is
    // preserved here and guarded by assertNoDuplicateTexts.
    scenario: 'ingame_talk_b_06',
    forms: [6],
    ticks: 45,
    maxDiagnostics: 33,
    createMany: (golden) => [
      createCflUiTalkForm(realParsedForm(6), { surface: SURFACE, text: golden.seed.printText }),
    ],
  },
  {
    scenario: 'ingame_talk_na_07',
    forms: [7],
    ticks: 45,
    maxDiagnostics: 0,
    createMany: (golden) => [
      createCflUiTalkForm(realParsedForm(7), { surface: SURFACE, text: golden.seed.printText }),
    ],
  },
  {
    scenario: 'ingame_select2_18',
    forms: [18],
    ticks: 45,
    maxDiagnostics: 0,
    createMany: (golden) => [
      createCflUiSelectForm(realParsedForm(18), {
        surface: SURFACE,
        choices: golden.seed.selectAnswers,
        question: '\u00076두 가지 중 하나를 선택하십시오\u000b',
        intuitionCount: golden.seed.intuition,
      }),
    ],
  },
  {
    scenario: 'ingame_select3_19',
    forms: [19],
    ticks: 45,
    maxDiagnostics: 0,
    createMany: (golden) => [
      createCflUiSelectForm(realParsedForm(19), {
        surface: SURFACE,
        choices: golden.seed.selectAnswers,
        question: '\u00076두 가지 중 하나를 선택하십시오\u000b',
        intuitionCount: golden.seed.intuition,
      }),
    ],
  },
  {
    scenario: 'ingame_inven_03',
    forms: [3],
    ticks: 45,
    maxDiagnostics: 0,
    createMany: () => [
      createCflUiInvenForm(realParsedForm(3), { surface: SURFACE }),
    ],
  },
  {
    scenario: 'ingame_backlog_09',
    forms: [9],
    ticks: 45,
    maxDiagnostics: 0,
    createMany: () => [
      createCflUiBackLogForm(realParsedForm(9), {
        surface: SURFACE,
        entries: [...SAMPLE_BACKLOG_ENTRIES],
      }),
    ],
  },
  {
    scenario: 'ingame_banners_25_26_27',
    forms: [25, 26, 27],
    ticks: 45,
    maxDiagnostics: 0,
    createMany: () => [
      createCflUiTalkForm(realParsedForm(25), { surface: SURFACE, showSkip: true }),
      createCflUiBannerForm(realParsedForm(27), {
        surface: SURFACE,
        text: '공사현장에서 나가라',
        phase: 'appear',
      }),
      createCflUiBannerForm(realParsedForm(26), {
        surface: SURFACE,
        name: '폐쇄된 공사장',
        subName: '서대문구 북아현동',
        phase: 'idle',
      }),
    ],
  },
  {
    scenario: 'ingame_item_info_popups_28_29',
    forms: [28, 29],
    ticks: 45,
    maxDiagnostics: 0,
    createMany: () => [
      createCflUiItemInfoPopupForm(realParsedForm(29), {
        surface: SURFACE,
        title: '인물 정보가 컬렉션에 추가되었습니다.',
        desc: '양시백 - 채무',
        imgSet: 661,
        imgNo: 0,
        page: 0,
        phase: 'idle',
      }),
      createCflUiItemInfoPopupForm(realParsedForm(28), {
        surface: SURFACE,
        title: 'none',
        desc: '없당',
        imgSet: 981,
        imgNo: 0,
        phase: 'idle',
      }),
    ],
  },
  {
    scenario: 'ingame_worldmap_35',
    forms: [35],
    ticks: 45,
    maxDiagnostics: 0,
    createMany: () => [
      createCflUiWorldMapForm(realParsedForm(35), {
        surface: SURFACE,
        entries: [...SAMPLE_WORLDMAP_ENTRIES],
        cursor: 0,
      }),
    ],
  },
  {
    scenario: 'ingame_system_menu_13',
    fixtureDir: SESSIONS_FIXTURES_DIR,
    forms: [13],
    frameTicks: [10, 45],
    maxDiagnostics: 0,
    createMany: () => [
      createCflUiSystemMenuForm(realParsedForm(13), { surface: SURFACE }),
    ],
  },
  {
    scenario: 'ingame_staffroll_72',
    forms: [72],
    ticks: 45,
    maxDiagnostics: 0,
    createMany: () => [
      // Native DrawStaff scrolls 15 draw frames from y=640 (-5/frame -> 565);
      // seeding y=790 lands at 565 after 45 processTick steps (790 - 45*5).
      createCflUiStaffRollForm(realParsedForm(72), {
        surface: SURFACE,
        rows: [{ text: '\u00074[TEAM ALTAIR]\u000b\n\n', y: 790, h: 24 }],
      }),
    ],
  },
  {
    scenario: 'ingame_inquiry_31',
    forms: [31],
    ticks: 45,
    maxDiagnostics: 0,
    createMany: () => [
      createCflUiInquiryForm(realParsedForm(31), { surface: SURFACE }),
    ],
  },
  {
    scenario: 'ingame_insight_22',
    forms: [22],
    ticks: 45,
    maxDiagnostics: 0,
    createMany: () => [
      createCflUiInsightForm(realParsedForm(22), { surface: SURFACE }),
    ],
  },
  {
    scenario: 'ingame_subs_34',
    forms: [34],
    ticks: 45,
    maxDiagnostics: 0,
    createMany: () => [
      createCflUiSubsForm(realParsedForm(34), { surface: SURFACE }),
    ],
  },
];

for (const entry of GOLDEN_SCENARIOS) {
  test(`ingame golden parity probe: ${entry.scenario} (Forms ${entry.forms.join('+')})`, (t) => {
    withFontMetrics(() => {
      const golden = loadGolden(entry.scenario, entry.fixtureDir ?? FIXTURES_DIR);
      const adapters = entry.createMany(golden);
      const frameTicks = entry.frameTicks ?? [entry.ticks];
      const manager = adapters.length > 1 ? createCflUiManager({ surface: SURFACE }) : null;
      if (manager) {
        for (const adapter of adapters) manager.showForm(adapter.form);
      }

      const frames = [];
      let curTick = 0;
      for (const targetTick of frameTicks) {
        while (curTick < targetTick) {
          for (const adapter of adapters) adapter.form.processTick(REAL_ASSETS.spriteSet);
          curTick += 1;
        }
        const ops = [];
        if (manager) {
          drawCflUiManager(recordingCtx(), manager, REAL_ASSETS, {
            traceSink: (op) => ops.push(op),
          });
        } else {
          drawCflUiForm(recordingCtx(), adapters[0].form, REAL_ASSETS, {
            traceSink: (op) => ops.push(op),
          });
        }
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
