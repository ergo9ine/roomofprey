// Wave 6B Job 4: migrated off retired `investigation-paint.js` onto the
// canonical `cfl-ui` Investigation adapters (`createCflUiInquiryForm` Form 31,
// `createCflUiSubsForm` Form 34, `createCflUiInsightForm` Form 22) over the
// real shipped `public/assets5/blobs/gameui.png/{1_30,1_33,1_21}.bin` blobs,
// real `sprite.png` sprite sets, real `containers/image.png` dims, and
// `ROP5_FONT_METRICS`. Hydration and required-set banks are read from
// `form-paint.js`; all `ui/inquiry.js` logic/drag/rect tests stay intact.
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  decodeFttEntry,
  findFttEntry,
  parseFttContainer,
  parseImageInfos,
  parseImageMappings,
} from '../../../src/platform/primitives/ftt-container.js';
import {
  ROP5_FORM_HYDRATION,
  ROP5_FORM_REQUIRED_SETS,
} from '../../../src/packs/rop5/render/form-paint.js';
import { parseRoP5SpriteSet } from '../../../src/packs/rop5/render/sprite.js';
import { ROP5_FONT_METRICS } from '../../../src/packs/rop5/render/font-metrics.js';
import { setRop5FontMetrics } from '../../../src/packs/rop5/render/typography.js';
import { drawCflUiForm } from '../../../src/packs/rop5/ui/cfl-ui/index.js';
import {
  createCflUiInquiryForm,
  createCflUiInsightForm,
  createCflUiSubsForm,
} from '../../../src/packs/rop5/ui/cfl-ui/ingame/index.js';
import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';
import {
  ROP5_INSIGHT_DRAG_THRESHOLD,
  createRoP5InsightView,
  createRoP5SubsView,
  roP5InsightActivate,
  roP5InsightPressUpDown,
  roP5SubsActivate,
  rop5InsightColumnTouch,
} from '../../../src/packs/rop5/ui/inquiry.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const ASSETS5 = path.join(ROOT, 'public', 'assets5');
const SURFACE = Object.freeze({ width: 960, height: 640 });
const SETTLE_TICKS = 45;
const TIMER_DIGIT_W = 22;

afterEach(() => {
  setRop5FontMetrics(null);
});

function withFontMetrics(fn) {
  try {
    setRop5FontMetrics(ROP5_FONT_METRICS);
    return fn();
  } finally {
    setRop5FontMetrics(null);
  }
}

function realParsedForm(formId) {
  const bytes = new Uint8Array(fs.readFileSync(path.join(
    ASSETS5, 'blobs', 'gameui.png', `1_${formId - 1}.bin`,
  )));
  return parseRoP5Form(bytes, { formIndex: formId - 1 });
}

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
  return new Map(sets.map((setInfo) => [setInfo.index, setInfo.images]));
}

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
    const info = imageSets.get(imgSetNo)?.[imgNo];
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

const REAL_ASSETS = createRealAssets();

function recordingCtx() {
  const fills = [];
  const texts = [];
  const strokeTexts = [];
  const draws = [];
  const noop = () => {};
  const ctx = {
    canvas: { width: 960, height: 640 },
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: '',
    lineCap: '',
    font: '',
    textAlign: '',
    textBaseline: '',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    rotate: noop,
    beginPath: noop,
    rect: noop,
    clip: noop,
    fillRect(x, y, w, h) {
      fills.push({ x, y, w, h, style: this.fillStyle, alpha: this.globalAlpha });
    },
    fillText(text, x, y) {
      texts.push({ text: String(text), x, y, style: this.fillStyle, font: this.font, alpha: this.globalAlpha });
    },
    strokeText(text, x, y) {
      strokeTexts.push({ text: String(text), x, y, style: this.strokeStyle, font: this.font, lineWidth: this.lineWidth });
    },
    measureText(text) {
      return { width: Array.from(String(text)).length * 10 };
    },
    drawImage(...args) {
      draws.push(args);
    },
  };
  return { ctx, fills, texts, strokeTexts, draws };
}

function snapshotControls(form) {
  const out = [];
  const visit = (list) => {
    for (const ctrl of list ?? []) {
      out.push({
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

function renderAdapter(adapter, ticks = SETTLE_TICKS, assets = REAL_ASSETS) {
  for (let i = 0; i < ticks; i += 1) {
    adapter.form.processTick(assets?.spriteSet ?? null);
  }
  const rec = recordingCtx();
  const ops = [];
  drawCflUiForm(rec.ctx, adapter.form, assets, { traceSink: (op) => ops.push(op) });
  return { ...rec, ops };
}

function spritePairs(ops) {
  return ops
    .filter((op) => op.kind === 'sprite')
    .map((op) => `${op.setNo}:${op.dataIdx}`);
}

function uniqueSpriteData(ops, setNo) {
  return [...new Set(ops
    .filter((op) => op.kind === 'sprite' && op.setNo === setNo)
    .map((op) => op.dataIdx))];
}

function rectOps(ops) {
  return ops.filter((op) => op.kind === 'rect');
}

function textOps(ops) {
  return ops.filter((op) => op.kind === 'text');
}

function timerDigits(ops) {
  return ops
    .filter((op) => op.kind === 'image' && op.role === 'inquiry-timer-digit' && op.setNo === 658 && op.imgNo === 0)
    .map((op) => Math.round(op.srcRect[0] / TIMER_DIGIT_W))
    .join('');
}

function assertNoNavy(fills) {
  for (const fill of fills) {
    assert.notEqual(fill.style, '#162236', 'no navy wireframe fill');
    assert.ok(!String(fill.style).includes('22, 34, 54'), `wireframe fill ${fill.style}`);
  }
}

function assertEmptyHydration(label, bank) {
  assert.ok(bank && typeof bank === 'object', `${label} hydration bank exists`);
  assert.ok(Object.isFrozen(bank), `${label} hydration frozen`);
  assert.ok(Object.isFrozen(bank.panels), `${label} panels frozen`);
  assert.ok(Object.isFrozen(bank.sprites), `${label} sprites frozen`);
  assert.ok(Object.isFrozen(bank.hideSets), `${label} hideSets frozen`);
  assert.deepEqual([...bank.panels], [], `${label} names no static panels`);
  assert.deepEqual([...bank.sprites], [], `${label} reveals no static 0x8000 sprites`);
  assert.deepEqual([...bank.hideSets], [], `${label} hides no live set`);
}

function assertMinimalCtxAndPureDraw(label, createAdapter) {
  withFontMetrics(() => {
    const adapter = createAdapter();
    for (let i = 0; i < SETTLE_TICKS; i += 1) {
      adapter.form.processTick(REAL_ASSETS.spriteSet);
    }

    // Minimal contexts and null assets must never throw.
    const minimalContexts = [
      null,
      {},
      { fillRect() {} },
      { fillText() {}, strokeText() {} },
      { drawImage() {} },
    ];
    for (const ctx of minimalContexts) {
      assert.doesNotThrow(() => {
        drawCflUiForm(ctx, adapter.form, REAL_ASSETS);
      }, `${label} minimal ctx draw`);
    }
    assert.doesNotThrow(() => {
      drawCflUiForm(recordingCtx().ctx, adapter.form, null);
    }, `${label} null assets draw`);
    assert.doesNotThrow(() => {
      drawCflUiForm(recordingCtx().ctx, null, REAL_ASSETS);
    }, `${label} null form draw`);

    // Pure draw: 10 repeated draws never mutate controls or adapter state.
    const beforeCtrls = snapshotControls(adapter.form);
    const beforeState = adapter.getState();
    for (let i = 0; i < 10; i += 1) {
      const ops = [];
      drawCflUiForm(recordingCtx().ctx, adapter.form, REAL_ASSETS, {
        traceSink: (op) => ops.push(op),
      });
      assert.ok(ops.length > 0, `${label} draw #${i + 1} emits ops`);
    }
    assert.deepEqual(snapshotControls(adapter.form), beforeCtrls, `${label} draw must not mutate anim/idWord/hidden`);
    assert.deepEqual(adapter.getState(), beforeState, `${label} draw must not mutate adapter state`);
  });
}

/* ---------------- tests ---------------- */

test('wave3-investigation 1: hydrations stay stage-driven; required sets cover every live set', () => {
  const form31Hydration = ROP5_FORM_HYDRATION[31];
  const form34Hydration = ROP5_FORM_HYDRATION[34];
  const form22Hydration = ROP5_FORM_HYDRATION[22];
  assertEmptyHydration('Form 31', form31Hydration);
  assertEmptyHydration('Form 34', form34Hydration);
  assertEmptyHydration('Form 22', form22Hydration);

  const inqRequired = ROP5_FORM_REQUIRED_SETS[31];
  const subsRequired = ROP5_FORM_REQUIRED_SETS[34];
  const insRequired = ROP5_FORM_REQUIRED_SETS[22];
  assert.deepEqual([...inqRequired], [67, 201, 289, 564, 918]);
  assert.deepEqual([...subsRequired], [67, 297, 300, 564]);
  assert.deepEqual([...insRequired], [31, 37, 67, 564]);

  for (const required of [inqRequired, subsRequired, insRequired]) {
    assert.ok(Object.isFrozen(required), 'required sets frozen');
    assert.ok(required.length > 0, 'required sets non-empty');
    assert.equal(new Set(required).size, required.length, 'required sets unique');
    for (const setNo of required) {
      assert.ok(Number.isInteger(setNo) && setNo > 0, 'valid required set');
    }
  }

  // Canonical cfl-ui draws over real blobs emit only declared sprite sets
  // (plus Subs dynamic film set 299 and Insight confirm TalkBox set 5).
  withFontMetrics(() => {
    const coverage = [
      ['Inquiry', createCflUiInquiryForm(realParsedForm(31), { surface: SURFACE, phase: 'answer', timerMs: 45000, gauges: [7, 4], intuitionCount: 12 }), [...inqRequired]],
      ['Subs', createCflUiSubsForm(realParsedForm(34), { surface: SURFACE, phase: 'answer', questions: ['단서 하나'] }), [...subsRequired, 299]],
      ['Insight', createCflUiInsightForm(realParsedForm(22), { surface: SURFACE, phase: 'intro' }), [...insRequired]],
    ];
    for (const [label, adapter, allowed] of coverage) {
      const { ops } = renderAdapter(adapter);
      assert.ok(ops.length > 0, `${label} live draw emits ops`);
      const drawnSets = new Set(ops.filter((op) => op.kind === 'sprite').map((op) => op.setNo));
      assert.ok(drawnSets.size > 0, `${label} draws at least one sprite set`);
      for (const setNo of drawnSets) {
        assert.ok(allowed.includes(setNo), `${label} draws only declared live sets (SET_${setNo})`);
      }
    }
  });
});

test('wave3-investigation 2: Inquiry minimal-ctx safety and pure draw (Form 31)', () => {
  assertMinimalCtxAndPureDraw('Inquiry', () => createCflUiInquiryForm(realParsedForm(31), {
    surface: SURFACE,
    phase: 'answer',
    timerMs: 45000,
    gauges: [7, 4],
    intuitionCount: 12,
  }));
});

test('wave3-investigation 3: Inquiry cfl-ui paints settled 10-op frame, Slot-0 38px text, timer/intuition, pressed & start', () => {
  withFontMetrics(() => {
    // Raw tick 0 shows appear legs before SPRITE_END settles them.
    const raw = renderAdapter(createCflUiInquiryForm(realParsedForm(31), { surface: SURFACE }), 0);
    assert.deepEqual(
      [...new Set(spritePairs(raw.ops))],
      ['564:1', '201:4', '201:11', '201:15'],
      'tick 0 starts on appear legs',
    );

    // Default settled answer matches the native 10-op frame in Z-order.
    const settled = renderAdapter(createCflUiInquiryForm(realParsedForm(31), { surface: SURFACE }));
    assert.equal(settled.ops.length, 10, 'settled default Inquiry emits exact 10 ops');
    assert.deepEqual(
      settled.ops.map((op) => (op.kind === 'sprite' ? `${op.setNo}:${op.dataIdx}` : `${op.kind}:${op.role}`)),
      [
        '564:0',
        '201:3', '201:3', '201:3',
        '201:10', '201:10',
        'text:inquiry-statement',
        '201:14', '201:14',
        'text:inquiry-answer-label',
      ],
      'settled Inquiry preserves native 10-op Z-order',
    );
    const settledTexts = textOps(settled.ops);
    assert.equal(settledTexts.length, 2, 'statement + quest caption emitted once each');
    const talkOp = settledTexts.find((op) => op.role === 'inquiry-statement');
    const questOp = settledTexts.find((op) => op.role === 'inquiry-answer-label');
    assert.equal(talkOp.text, '친구와 같이 길 저쪽으로 가고 있었습니다.');
    assert.equal(talkOp.fontSlot, 0);
    assert.equal(talkOp.fontSize, 38, 'statement uses big-UI Slot 0 38px');
    assert.deepEqual(talkOp.box, [120, 505, 720, 50]);
    assert.equal(talkOp.color, '#ffffff');
    assert.equal(talkOp.outlineColor, '#000000');
    assert.equal(talkOp.alpha, 255);
    assert.equal(questOp.text, '추궁하기');
    assert.equal(questOp.fontSlot, 0);
    assert.equal(questOp.fontSize, 38, 'quest caption uses big-UI Slot 0 38px');
    assert.deepEqual(questOp.box, [380, 381, 201, 50]);
    assert.equal(questOp.color, '#ffffff');
    assert.equal(questOp.outlineColor, '#0d89b9');
    assert.equal(questOp.alpha, 255);

    const questFill = settled.texts.find((entry) => entry.text === '추궁하기');
    assert.ok(questFill, 'canvas fillText paints 추궁하기');
    assert.equal(questFill.style, '#ffffff', '추궁하기 fill is native #ffffff');
    assert.match(questFill.font, /RoP5Yba/, '추궁하기 uses Slot 0 RoP5Yba');
    assert.match(questFill.font, /38px/, '추궁하기 canvas font is 38px');
    const questStroke = settled.strokeTexts.find((entry) => entry.text === '추궁하기');
    assert.equal(questStroke?.style, '#0d89b9', '추궁하기 outline is #0d89b9');
    assert.deepEqual(uniqueSpriteData(settled.ops, 918), [], 'intuition omitted when unset');
    assert.equal(timerDigits(settled.ops), '', 'timer omitted when unset');
    assertNoNavy(settled.fills);

    // Answer-choice mode with active timer, gauges, and clamped intuition.
    const answer = renderAdapter(createCflUiInquiryForm(realParsedForm(31), {
      surface: SURFACE,
      phase: 'answer',
      mode: 'answer',
      question: '범인이 누구인가?',
      answers: ['양태일이다', '박윤서다', '증거를 보여줘'],
      cursor: 1,
      count: 3,
      timerMs: 45000,
      gauges: [7, 4],
      intuitionCount: 105,
    }));
    assert.equal(answer.ops.length, 33, 'answer choice, timer, portraits, gauges and intuition');
    assert.deepEqual(answer.ops.filter((op) => op.setNo === 278).map((op) => [op.imgNo, op.flip]),
      [[0, false], [0, true], [1, false], [1, false]], 'only the opposing face is mirrored');
    const answer201 = uniqueSpriteData(answer.ops, 201);
    for (const dataIdx of [0, 18, 19, 3, 6, 10, 14]) {
      assert.ok(answer201.includes(dataIdx), `answer paints 201:${dataIdx}`);
    }
    for (const dataIdx of [1, 4, 11, 15, 17]) {
      assert.ok(!answer201.includes(dataIdx), `settled answer hides 201:${dataIdx}`);
    }
    assert.deepEqual(uniqueSpriteData(answer.ops, 564), [0], '564:0 info card settled');
    assert.deepEqual(uniqueSpriteData(answer.ops, 918), [16, 0, 10], '918 intuition cluster settled');
    assert.equal(timerDigits(answer.ops), '004500', 'SET_658:0 timer digits spell 00:45.00');
    const answerTexts = textOps(answer.ops).map((op) => op.text);
    assert.ok(answerTexts.includes('범인이 누구인가?'), 'question text painted');
    assert.ok(answerTexts.includes('박윤서다'), 'selected answer caption painted');
    assert.ok(!answerTexts.includes('추궁하기'), 'answer-choice mode never overprints 추궁하기');

    // Intuition gating: 0 hides 918, positive shows 918.
    const zeroIntu = renderAdapter(createCflUiInquiryForm(realParsedForm(31), {
      surface: SURFACE,
      intuitionCount: 0,
    }));
    assert.deepEqual(uniqueSpriteData(zeroIntu.ops, 918), [], 'intuition 0 hides 918 sprites');
    const posIntu = renderAdapter(createCflUiInquiryForm(realParsedForm(31), {
      surface: SURFACE,
      intuitionCount: 12,
    }));
    assert.deepEqual(uniqueSpriteData(posIntu.ops, 918), [16, 0, 10], 'intuition 12 paints 918 cluster');

    // Pressed QuestBut swaps rest 201:14 for pressed 201:17.
    const pressed = renderAdapter(createCflUiInquiryForm(realParsedForm(31), {
      surface: SURFACE,
      pressedPanel: 'pnlQuestBut',
    }));
    const pressed201 = uniqueSpriteData(pressed.ops, 201);
    assert.ok(pressed201.includes(17), 'pressed QuestBut paints 201:17');
    assert.ok(!pressed201.includes(14), 'pressed QuestBut hides rest 201:14');

    // Start stage: appear legs settle to 67:6/0/15 + 201:0/18/19 + Slot-0 38px start text.
    const startRaw = renderAdapter(createCflUiInquiryForm(realParsedForm(31), {
      surface: SURFACE,
      phase: 'start',
      startText: '기본 질문 본문',
      gauges: [7, 4],
      timerMs: 45000,
    }), 0);
    assert.deepEqual(
      [...new Set(spritePairs(startRaw.ops))],
      ['201:1', '201:18', '201:19', '67:7', '67:0', '67:16'],
      'start tick 0 appear legs',
    );

    const start = renderAdapter(createCflUiInquiryForm(realParsedForm(31), {
      surface: SURFACE,
      phase: 'start',
      startText: '기본 질문 본문',
      gauges: [7, 4],
      timerMs: 45000,
    }));
    assert.equal(start.ops.length, 26, 'settled start includes portraits and the opening flash');
    assert.deepEqual(rectOps(start.ops).map((op) => op.alpha), [128]);
    assert.deepEqual(uniqueSpriteData(start.ops, 67), [6, 0, 15], 'start title strip/hairline/plate settled');
    assert.deepEqual(uniqueSpriteData(start.ops, 201), [0, 18, 19], 'start top bar + gauges only');
    assert.equal(timerDigits(start.ops), '004500', 'start timer digits spell 00:45.00');
    const startTextOp = textOps(start.ops)[0];
    assert.equal(startTextOp.role, 'inquiry-start-text');
    assert.equal(startTextOp.text, '기본 질문 본문');
    assert.equal(startTextOp.fontSlot, 0);
    assert.equal(startTextOp.fontSize, 38, 'start text uses big-UI Slot 0 38px');
    assert.deepEqual(startTextOp.box, [0, 291, 960, 50]);
    assert.equal(startTextOp.color, '#ffffff');
    assert.equal(startTextOp.outlineColor, '#000000');
    assertNoNavy(start.fills);
  });
});

test('wave3-investigation 4: Subs minimal-ctx safety and pure draw (Form 34)', () => {
  assertMinimalCtxAndPureDraw('Subs', () => createCflUiSubsForm(realParsedForm(34), {
    surface: SURFACE,
    phase: 'title',
  }));
});

test('wave3-investigation 5: Subs cfl-ui paints settled 39-op title, answer/highlight/clear/fail & pressed swap', () => {
  withFontMetrics(() => {
    // Raw tick 0 emits appear legs for start strip (67:7) and plate (67:19).
    const raw = renderAdapter(createCflUiSubsForm(realParsedForm(34), { surface: SURFACE }), 0);
    assert.deepEqual(
      [...new Set(spritePairs(raw.ops))],
      ['299:0', '67:7', '67:0', '67:19'],
      'Subs tick 0 starts on appear legs',
    );

    // Default settled title matches all 39 ops of native Form 34.
    const title = renderAdapter(createCflUiSubsForm(realParsedForm(34), { surface: SURFACE }));
    assert.equal(title.ops.length, 39, 'settled default Subs title emits exact 39 ops');
    assert.deepEqual(rectOps(title.ops), [{
      kind: 'rect',
      formId: 34,
      box: [0, 0, 960, 640],
      color: '#000000',
      alpha: 153,
      blend: 'source-over',
      clip: [0, 0, 960, 640],
    }], 'title scrim is native #000000 alpha 153');
    assert.deepEqual(uniqueSpriteData(title.ops, 299), [0], 'film frame 299:0 drawn');
    assert.deepEqual(uniqueSpriteData(title.ops, 67), [6, 0, 18], 'title strip 67:6, hairline 67:0, plate 67:18');
    const plate6718 = title.ops.find((op) => op.kind === 'sprite' && op.setNo === 67 && op.dataIdx === 18);
    assert.deepEqual(plate6718?.clip, [406, 234, 149, 54], '67:18 plate clipped to native [406, 234, 149, 54]');
    const titleText = textOps(title.ops)[0];
    assert.equal(titleText.role, 'subs-title');
    assert.equal(titleText.text, '질문');
    assert.equal(titleText.fontSlot, 0);
    assert.equal(titleText.fontSize, 38, 'Subs title uses big-UI Slot 0 38px');
    assert.deepEqual(titleText.box, [0, 291, 960, 50]);
    assert.equal(titleText.color, '#ffffff');
    assert.equal(titleText.outlineColor, '#000000');
    assert.equal(titleText.alpha, 26, 'Subs title starts at native fade alpha 26');
    const titleFill = title.texts.find((entry) => entry.text === '질문');
    assert.ok(titleFill, 'canvas fillText paints 질문');
    assert.match(titleFill.font, /RoP5Yba/, 'Subs title uses RoP5Yba');
    assert.match(titleFill.font, /38px/, 'Subs title canvas font is 38px');
    assert.ok(Math.abs(titleFill.alpha - 26 / 255) < 1e-6, 'canvas alpha matches 26/255');
    assertNoNavy(title.fills);

    // Answer phase shows 297:0 band, 299:0 film, 564:0 info card, and Slot-1 question.
    const answer = renderAdapter(createCflUiSubsForm(realParsedForm(34), {
      surface: SURFACE,
      phase: 'answer',
      questions: ['단서 하나', '단서 둘'],
      selectedIdx: 1,
    }));
    assert.equal(answer.ops.length, 40, 'settled Subs answer with dimmer and film');
    assert.deepEqual(uniqueSpriteData(answer.ops, 297), [0], 'settled 297:0 band');
    assert.deepEqual(uniqueSpriteData(answer.ops, 299), [0], 'film frame 299:0');
    assert.deepEqual(uniqueSpriteData(answer.ops, 564), [0], 'info card 564:0');
    assert.deepEqual(rectOps(answer.ops).map((op) => [op.box, op.alpha]), [[[0, 0, 960, 640], 153]],
      'the native film retains the 60% dimmer during selection');
    const answerText = textOps(answer.ops)[0];
    assert.equal(answerText.role, 'subs-question');
    assert.equal(answerText.text, '단서 둘');
    assert.equal(answerText.fontSlot, 1);
    assert.equal(answerText.fontSize, 20);
    assert.deepEqual(answerText.box, [0, 586, 960, 24]);
    assert.equal(answerText.lineHeight, 24, 'Subs answer caption uses full native height 24');
    assert.equal(answerText.baselineOffset, 19, 'Slot-1 baselineOffset is 19');
    assert.equal(answerText.color, '#ffffff');
    assert.equal(answerText.outlineColor, '#000000');
    assert.equal(answerText.alpha, 255);

    // Pressed Info swaps 564:0 for 564:3.
    const pressed = renderAdapter(createCflUiSubsForm(realParsedForm(34), {
      surface: SURFACE,
      phase: 'answer',
      questions: ['단서 하나'],
      pressedPanel: 'pnlInfoBut',
    }));
    assert.deepEqual(uniqueSpriteData(pressed.ops, 564), [3], 'pressed Info swaps 564:0 -> 564:3');

    // Highlight keeps chrome without bottom caption text.
    const highlight = renderAdapter(createCflUiSubsForm(realParsedForm(34), {
      surface: SURFACE,
      phase: 'highlight',
      questions: ['단서 하나'],
    }));
    assert.equal(highlight.ops.length, 39, 'highlight retains the film and dimmer');
    assert.deepEqual(rectOps(highlight.ops).map((op) => op.alpha), [153]);
    assert.deepEqual(uniqueSpriteData(highlight.ops, 297), [0]);
    assert.deepEqual(textOps(highlight.ops), [], 'highlight suppresses answer caption text');

    // Clear / Fail banners use alpha 204 scrim and 67:9 / 67:12.
    const clear = renderAdapter(createCflUiSubsForm(realParsedForm(34), { surface: SURFACE, phase: 'clear' }));
    assert.equal(clear.ops.length, 32);
    assert.equal(rectOps(clear.ops)[0].alpha, 204, 'clear scrim alpha 204');
    assert.deepEqual(uniqueSpriteData(clear.ops, 67), [9], 'clear banner 67:9');

    const fail = renderAdapter(createCflUiSubsForm(realParsedForm(34), { surface: SURFACE, phase: 'fail' }));
    assert.equal(fail.ops.length, 32);
    assert.equal(rectOps(fail.ops)[0].alpha, 204, 'fail scrim alpha 204');
    assert.deepEqual(uniqueSpriteData(fail.ops, 67), [12], 'fail banner 67:12');

    // Reel phase stays pure during draw.
    const reel = createCflUiSubsForm(realParsedForm(34), { surface: SURFACE, phase: 'reel' });
    for (let i = 0; i < 5; i += 1) reel.form.processTick(REAL_ASSETS.spriteSet);
    const beforeReel = snapshotControls(reel.form);
    drawCflUiForm(recordingCtx().ctx, reel.form, REAL_ASSETS);
    assert.deepEqual(snapshotControls(reel.form), beforeReel, 'reel draw does not advance film anim');
  });
});

test('wave3-investigation 5b: Subs reel film draw clock resets on reel entry [w6c-subs]', () => {
  const view = createRoP5SubsView({ text: '질문', idx: 0, n: 0 });
  assert.deepEqual({ ...view.filmClock }, { draws: 0 }, 'film clock starts at zero');
  view.filmClock.draws = 7;
  const { view: reel } = roP5SubsActivate(view, { kind: 'alltouch', panel: 'pnlAllTouch' });
  assert.equal(reel.stage, 'intro-reel');
  assert.equal(reel.filmClock.draws, 0, 'reel entry resets the film draw clock');
  assert.equal(reel.filmClock, view.filmClock, 'clock object is shared through view spreads');
});

test('wave3-investigation 6: Insight minimal-ctx safety and pure draw (Form 22)', () => {
  assertMinimalCtxAndPureDraw('Insight', () => createCflUiInsightForm(realParsedForm(22), {
    surface: SURFACE,
    phase: 'intro',
  }));
});

test('wave3-investigation 7: Insight cfl-ui paints settled 57-op intro, select, confirm, verdict & candle', () => {
  withFontMetrics(() => {
    // Tick 0 shows appear legs (31:23, 67:7, 67:4) before SPRITE_END settles them.
    const raw = renderAdapter(createCflUiInsightForm(realParsedForm(22), { surface: SURFACE }), 0);
    assert.deepEqual(
      [...new Set(spritePairs(raw.ops))],
      ['31:107', '31:23', '31:106', '67:7', '67:0', '67:4'],
      'Insight tick 0 starts on appear legs',
    );

    // Default settled intro matches all 57 ops of native Form 22.
    const intro = renderAdapter(createCflUiInsightForm(realParsedForm(22), { surface: SURFACE }));
    assert.equal(intro.ops.length, 57, 'settled default Insight intro emits exact 57 ops');
    assert.deepEqual(
      rectOps(intro.ops).map((op) => ({ color: op.color, alpha: op.alpha, box: op.box })),
      [
        { color: '#331118', alpha: 255, box: [0, 0, 960, 640] },
        { color: '#000000', alpha: 204, box: [0, 0, 960, 640] },
      ],
      'intro backdrop #331118 alpha 255 + scrim #000000 alpha 204',
    );
    assert.deepEqual(uniqueSpriteData(intro.ops, 31), [107, 22, 106], 'SET_31 mosaic/topTile/slashes');
    assert.deepEqual(uniqueSpriteData(intro.ops, 67), [6, 0, 3], 'SET_67 intro strip/hairline/plate');
    const promptOp = textOps(intro.ops)[0];
    assert.equal(promptOp.role, 'insight-prompt');
    assert.equal(promptOp.text, '\u00076직감의 단서를 찾으십시오\u000b');
    assert.equal(promptOp.fontSlot, 0);
    assert.equal(promptOp.fontSize, 38, 'Insight prompt uses big-UI Slot 0 38px');
    assert.deepEqual(promptOp.box, [0, 291, 960, 50]);
    assert.equal(promptOp.color, '#ffffff');
    assert.equal(promptOp.outlineColor, '#000000');
    assert.equal(promptOp.alpha, 255);
    assert.deepEqual(promptOp.styledRuns, [{ colorIndex: 6, text: '직감의 단서를 찾으십시오' }]);
    assert.ok(intro.texts.some((entry) => /RoP5Yba/.test(entry.font) && /38px/.test(entry.font)), 'canvas prompt uses Slot 0 38px RoP5Yba');
    assertNoNavy(intro.fills);

    // Select phase renders both clue texts in native #989898/#1d1d1d Slot-0 38px.
    const select = renderAdapter(createCflUiInsightForm(realParsedForm(22), {
      surface: SURFACE,
      phase: 'select',
      left: ['왼쪽 열쇠', '왼쪽 그림자'],
      right: ['오른쪽 거울', '오른쪽 시계'],
      selectedLeft: 1,
      selectedRight: 0,
    }));
    assert.equal(select.ops.length, 262, 'selection includes both chains, portrait, counters and action label');
    assert.deepEqual(uniqueSpriteData(select.ops, 37), [1], 'player portrait');
    assert.deepEqual(select.ops.filter((op) => op.setNo === 657).map((op) => op.srcRect[0] / op.srcRect[2]),
      [0, 2, 0, 2, 0, 1, 0, 2], 'left and right clue numbers are one-based');
    assert.equal(textOps(select.ops).find((op) => op.role === 'insight-action')?.text, '통찰');
    const select31 = uniqueSpriteData(select.ops, 31);
    for (const dataIdx of [107, 22, 89, 92, 9, 25, 95, 99, 74, 106, 71, 85, 29, 47, 50, 68, 12]) {
      assert.ok(select31.includes(dataIdx), `select paints 31:${dataIdx}`);
    }
    assert.ok(select31.every((dataIdx) => dataIdx >= 0 && dataIdx < 108), 'SET_31 stays in-bounds (< 108)');
    assert.deepEqual(uniqueSpriteData(select.ops, 564), [0], 'select paints 564:0 info card');
    const [leftOp, rightOp] = textOps(select.ops);
    assert.equal(leftOp.role, 'insight-clue-left');
    assert.equal(leftOp.text, '왼쪽 그림자');
    assert.equal(leftOp.fontSlot, 0);
    assert.equal(leftOp.fontSize, 38);
    assert.deepEqual(leftOp.box, [59, 99, 335, 195]);
    assert.equal(leftOp.color, '#989898');
    assert.equal(leftOp.outlineColor, '#1d1d1d');
    assert.equal(rightOp.role, 'insight-clue-right');
    assert.equal(rightOp.text, '오른쪽 거울');
    assert.equal(rightOp.fontSlot, 0);
    assert.equal(rightOp.fontSize, 38);
    assert.deepEqual(rightOp.box, [575, 99, 335, 195]);
    assert.equal(rightOp.color, '#989898');
    assert.equal(rightOp.outlineColor, '#1d1d1d');

    // Pressed Plus swaps 31:25 for 31:28.
    const plusPressed = renderAdapter(createCflUiInsightForm(realParsedForm(22), {
      surface: SURFACE,
      phase: 'select',
      left: ['L'],
      right: ['R'],
      pressedPanel: 'pnlPlusBut',
    }));
    const plus31 = uniqueSpriteData(plusPressed.ops, 31);
    assert.ok(plus31.includes(28), 'pressed Plus paints 31:28');
    assert.ok(!plus31.includes(25), 'pressed Plus hides rest 31:25');

    // Confirm phase renders 예 / 아니오 in Slot-0 38px + TalkBox 5:29.
    const confirm = renderAdapter(createCflUiInsightForm(realParsedForm(22), {
      surface: SURFACE,
      phase: 'confirm',
    }));
    assert.equal(confirm.ops.length, 267);
    assert.deepEqual(uniqueSpriteData(confirm.ops, 37), [1], 'portrait remains visible for confirmation');
    assert.deepEqual(uniqueSpriteData(confirm.ops, 5), [29], 'confirm TalkBox 5:29');
    const [yesOp, noOp] = textOps(confirm.ops);
    assert.equal(yesOp.text, '예');
    assert.equal(yesOp.fontSize, 38);
    assert.deepEqual(yesOp.box, [314, 496, 107, 50]);
    assert.equal(noOp.text, '아니오');
    assert.equal(noOp.fontSize, 38);
    assert.deepEqual(noOp.box, [558, 496, 107, 50]);

    // Verdict bursts differentiate correct vs wrong.
    const correct = renderAdapter(createCflUiInsightForm(realParsedForm(22), {
      surface: SURFACE,
      phase: 'verdict',
      verdict: true,
    }));
    assert.equal(correct.ops.length, 60);
    assert.ok(uniqueSpriteData(correct.ops, 31).includes(16), 'correct burst 31:16');
    assert.deepEqual(uniqueSpriteData(correct.ops, 67), [10], 'correct banner 67:10');

    const wrong = renderAdapter(createCflUiInsightForm(realParsedForm(22), {
      surface: SURFACE,
      phase: 'verdict',
      verdict: false,
    }));
    assert.equal(wrong.ops.length, 59);
    assert.ok(uniqueSpriteData(wrong.ops, 31).includes(19), 'wrong burst 31:19');
    assert.deepEqual(uniqueSpriteData(wrong.ops, 67), [13], 'wrong banner 67:13');

    // Candle phase keeps #331118 backdrop and 31:107/22/106 base chrome.
    const candle = renderAdapter(createCflUiInsightForm(realParsedForm(22), {
      surface: SURFACE,
      phase: 'candle',
      candles: 7,
    }));
    assert.equal(candle.ops.length, 48);
    assert.equal(rectOps(candle.ops)[0].color, '#331118');
    assert.deepEqual(uniqueSpriteData(candle.ops, 31), [107, 22, 106]);
  });
});

test('wave3-investigation 7b: Insight title paints the full strip only with a start text [w6a-insight]', () => {
  withFontMetrics(() => {
    const withText = renderAdapter(createCflUiInsightForm(realParsedForm(22), {
      surface: SURFACE,
      phase: 'title',
      text: '단서',
    }));
    assert.deepEqual(uniqueSpriteData(withText.ops, 67), [6, 0, 3], 'title strip 67:6/0/3 painted with text');
    assert.ok(uniqueSpriteData(withText.ops, 31).includes(22), '31:22 top tile painted');
    assert.equal(textOps(withText.ops)[0]?.text, '단서', 'start text painted');
    assert.equal(textOps(withText.ops)[0]?.fontSize, 38, 'start text is Slot 0 38px');

    const bare = renderAdapter(createCflUiInsightForm(realParsedForm(22), {
      surface: SURFACE,
      phase: 'title',
      prompt: '',
    }));
    assert.equal(bare.ops.length, 48, 'bare title keeps only backdrop + base tiles');
    assert.deepEqual(uniqueSpriteData(bare.ops, 67), [], 'bare shown form paints no 67 title strip');
    assert.deepEqual(textOps(bare.ops), [], 'bare shown form paints no prompt text');
  });

  // [w6a-insight] Plus/Insight answer no tap during the select intro.
  const introView = createRoP5InsightView({
    stage: 'select', left: ['L0'], right: ['R0'],
  });
  const inView = Object.freeze({ ...introView, phase: 'in' });
  const plusTap = roP5InsightActivate(inView, { panel: 'pnlPlusBut' });
  assert.equal(plusTap.view.stage, 'select', 'Plus tap during select-in keeps select stage');
  assert.ok(!plusTap.fx.some((fx) => fx.type === 'sound'), 'Plus tap during select-in emits no sound');
});

test('wave3-investigation 8: Inquiry Form 31 native rects, clips, and hidden legacy HUD slots', () => {
  withFontMetrics(() => {
    const adapter = createCflUiInquiryForm(realParsedForm(31), {
      surface: SURFACE,
      phase: 'answer',
    });
    const { ops } = renderAdapter(adapter);

    // Settled default hides face/name/prop registers (14..19) and emits no 278/279 or OOB 201 indices.
    for (const reg of [14, 15, 16, 17, 18, 19]) {
      assert.equal(adapter.form.controlByReg(reg).isHidden(), true, `reg ${reg} stays hidden on settled Inquiry`);
    }
    assert.ok(
      ops.every((op) => !(op.kind === 'sprite' && (op.setNo === 278 || op.setNo === 279))),
      'no character face/name sprites leak into settled default frame',
    );
    assert.ok(
      uniqueSpriteData(ops, 201).every((dataIdx) => dataIdx >= 0 && dataIdx < 29),
      'all SET_201 data indices stay within 0..28',
    );

    // All clips stay inside the 960x640 surface, and quest caption centres on (480, 406).
    for (const op of ops) {
      const [cx, cy, cw, ch] = op.clip;
      assert.ok(cx >= 0 && cy >= 0 && cx + cw <= 960 && cy + ch <= 640, `clip in surface bounds: ${op.clip}`);
    }
    const questOp = textOps(ops).find((op) => op.role === 'inquiry-answer-label');
    assert.deepEqual(questOp?.box, [380, 381, 201, 50], 'quest box anchored around (480, 406)');
    assert.equal(questOp.box[1] + questOp.box[3] / 2, 406, 'quest box vertical centre = 406');
  });
});

test('m2-p5: Insight column drag anchors, thresholds at 30px, then moves the cursor', () => {
  assert.equal(ROP5_INSIGHT_DRAG_THRESHOLD, 30);
  const view = createRoP5InsightView({
    stage: 'select',
    left: ['L0', 'L1', 'L2'],
    right: ['R0', 'R1'],
  });
  // Press (type 1) only anchors the drag — no cursor movement.
  const pressed = rop5InsightColumnTouch(view, 'pnlLeftTouch', { touchType: 1, x: 100, y: 300 });
  assert.equal(pressed.view.leftCursor, 0);
  assert.deepEqual(pressed.view.columnDrag, { panel: 'pnlLeftTouch', x: 100, y: 300 });
  // Move within the threshold (delta = 300-270 = 30, not > 30): still anchored, no move.
  const small = rop5InsightColumnTouch(pressed.view, 'pnlLeftTouch', { touchType: 2, x: 100, y: 270 });
  assert.equal(small.view.leftCursor, 0);
  assert.equal(small.view.columnDrag.y, 300, 'anchor unchanged below threshold');
  // Finger up past threshold: delta 300-260=40 > 30 -> PressUpDown(L, up=1) -> cursor -1 wraps to last.
  const moved = rop5InsightColumnTouch(small.view, 'pnlLeftTouch', { touchType: 2, x: 100, y: 260 });
  assert.equal(moved.view.leftCursor, 2, 'drag up wraps the left cursor to the last entry');
  assert.equal(moved.view.columnDrag.y, 260, 'anchor re-based to the crossing point');
  assert.ok(moved.fx.some((e) => e.type === 'note' && e.kind === 'insight-column-drag-move'));
  assert.ok(moved.fx.some((e) => e.type === 'sound' && e.id === 87), 'PressUpDown sound 87');
  // Release (type 3) clears the anchor; a later move without press is inert.
  const released = rop5InsightColumnTouch(moved.view, 'pnlLeftTouch', { touchType: 3, x: 100, y: 260 });
  assert.equal(released.view.columnDrag, null);
  const orphan = rop5InsightColumnTouch(released.view, 'pnlLeftTouch', { touchType: 2, x: 100, y: 100 });
  assert.equal(orphan.view.leftCursor, 2, 'no anchor -> no move');
  // Right column drags down: cursor +1.
  const rPress = rop5InsightColumnTouch(view, 'pnlRightTouch', { touchType: 1, x: 700, y: 200 });
  const rMoved = rop5InsightColumnTouch(rPress.view, 'pnlRightTouch', { touchType: 2, x: 700, y: 260 });
  assert.equal(rMoved.view.rightCursor, 1, 'drag down moves the right cursor down');
  // The latch gates the touch handlers before MoveLRPanel (@0x17dfec cbnz).
  const latched = rop5InsightColumnTouch(
    Object.freeze({ ...view, intuLatch: true }),
    'pnlLeftTouch',
    { touchType: 1, x: 0, y: 0 },
  );
  assert.equal(latched.view.columnDrag, null);
  assert.ok(latched.fx.some((e) => e.kind === 'insight-column-drag-latched'));
  assert.equal(typeof roP5InsightPressUpDown, 'function');
});
