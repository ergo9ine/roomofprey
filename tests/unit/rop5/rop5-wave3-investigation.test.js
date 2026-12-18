// Wave 3 Job 7 (`w3-j7`): keep the Investigation unit suite in sync with the
// stage-driven painters. The three 0x8000 hydration banks are intentionally
// empty (Form 31 / 34 / 22 own every sprite from the live state tables), so
// the coverage contract lives in the REQUIRED_SETS banks instead of a static
// rest-table plaster. Every assertion below pins the byte-proven APK data
// indices: SET_201 gauge cells 18..28 (0x12 = 201:18 depleted overlay), the
// SET_297 band 0..2, the SET_300 danger/clue art, SET_31 candle/chain/angel
// data (< 108) and the raw bitmap digits 658:0 / 1183:9 / 1183:10 / 657:0.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ROP5_FORM31_HYDRATION,
  ROP5_INQUIRY_REQUIRED_SETS,
  ROP5_FORM34_HYDRATION,
  ROP5_SUBS_REQUIRED_SETS,
  ROP5_FORM22_HYDRATION,
  ROP5_INSIGHT_REQUIRED_SETS,
  paintRoP5Inquiry,
  paintRoP5Subs,
  paintRoP5Insight,
} from '../../../src/packs/rop5/render/investigation-paint.js';
import {
  ROP5_INSIGHT_DRAG_THRESHOLD,
  createRoP5InsightView,
  createRoP5SubsView,
  roP5InsightActivate,
  roP5InsightPressUpDown,
  roP5SubsActivate,
  rop5InsightColumnTouch,
} from '../../../src/packs/rop5/ui/inquiry.js';

const PLAN = Object.freeze({ viewW: 960, viewH: 640 });

function recordingCtx() {
  const fills = [];
  const strokes = [];
  const texts = [];
  const draws = [];
  const noop = () => {};
  const ctx = {
    canvas: { width: 960, height: 640 },
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    globalAlpha: 1,
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    rotate: noop,
    setTransform: noop,
    beginPath: noop,
    rect: noop,
    clip: noop,
    moveTo: noop,
    lineTo: noop,
    closePath: noop,
    fill: noop,
    stroke: noop,
    arc: noop,
    fillRect(x, y, w, h) {
      fills.push({ x, y, w, h, style: this.fillStyle });
    },
    strokeRect(x, y, w, h) {
      strokes.push({ x, y, w, h, style: this.strokeStyle, lineWidth: this.lineWidth });
    },
    fillText(text, x, y) {
      texts.push({ text: String(text), x, y, style: this.fillStyle, font: this.font });
    },
    strokeText: noop,
    measureText(text) {
      return { width: Array.from(String(text)).length * 9 };
    },
    drawImage(...args) {
      draws.push(args);
    },
    createLinearGradient: () => ({ addColorStop: noop }),
  };
  return { ctx, fills, strokes, texts, draws };
}

/** Fake scene assets: records every (setNo, dataIdx) and raw bitmap image. */
function recordingAssets(seen) {
  return {
    spriteSet(setNo) {
      seen.push({ type: 'spriteSet', setNo });
      const datas = Array.from({ length: 512 }, () => ({ cuts: [{ frame: 0, dx: 0, dy: 0, link: 0 }] }));
      const proxied = new Proxy(datas, {
        get(target, prop, receiver) {
          if (typeof prop === 'string' && /^\d+$/.test(prop)) {
            seen.push({ type: 'data', setNo, dataIdx: Number(prop) });
          }
          return Reflect.get(target, prop, receiver);
        },
      });
      return {
        frames: [{ parts: [{ image: 0, dx: 0, dy: 0, link: 0, flip: 0 }], linkIdx: 0 }],
        links: [{ flags: 0 }],
        spriteDatas: proxied,
        datas: proxied,
      };
    },
    spriteImage: (setNo, idx) => ({ setNo, idx }),
    imageSize: () => ({ w: 8, h: 8 }),
    imageAt(setNo, imgNo) {
      seen.push({ type: 'imageAt', setNo, imgNo });
      return { w: 80, h: 120, drawable: { kind: 'image', setNo, imgNo } };
    },
    requestSet(setNo) {
      seen.push({ type: 'requestSet', setNo });
    },
    requestImage(setNo, imgNo) {
      seen.push({ type: 'requestImage', setNo, imgNo });
    },
    measure: () => 8,
  };
}

function seenData(seen, setNo) {
  return seen.filter((entry) => entry.type === 'data' && entry.setNo === setNo).map((entry) => entry.dataIdx);
}

function requestedSets(seen) {
  return new Set(seen.filter((entry) => entry.type === 'requestSet').map((entry) => entry.setNo));
}

function focusedImages(seen, setNo) {
  return [...new Set(seen
    .filter((entry) => (entry.type === 'requestImage' || entry.type === 'imageAt') && entry.setNo === setNo)
    .map((entry) => entry.imgNo))].sort((a, b) => a - b);
}

function focusedDraws(rec, setNo, imgNo) {
  return rec.draws.filter((args) => args[0]?.setNo === setNo && args[0]?.imgNo === imgNo);
}

/** Decimal glyphs cropped from a horizontal bitmap strip (`paintDigitString`). */
function digitDraws(rec, setNo, imgNo, srcStride) {
  return focusedDraws(rec, setNo, imgNo).map((args) => Math.round(args[1] / srcStride));
}

function fillCount(fills, style) {
  return fills.filter((fill) => fill.style === style).length;
}

function textList(texts) {
  return texts.map((entry) => entry.text);
}

function assertNoNavy(fills) {
  for (const fill of fills) {
    assert.notEqual(fill.style, '#162236', 'no navy wireframe fill');
    assert.ok(!String(fill.style).includes('22, 34, 54'), `wireframe fill ${fill.style}`);
  }
}

function paintLive(paint, frame) {
  const seen = [];
  const rec = recordingCtx();
  const painted = paint(rec.ctx, frame, PLAN, recordingAssets(seen));
  return { ...rec, painted, seen };
}

function paintHeadless(paint, frame) {
  const rec = recordingCtx();
  const painted = paint(rec.ctx, frame, PLAN, null);
  return { ...rec, painted };
}

const spr = (setNo, dataIdx, x = 0, y = 0) => ({
  kind: 'sprite',
  stage: 'uiForm',
  x,
  y,
  sprite: { setNo, dataIdx, cutIdx: 0 },
});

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

/* ---------------- Form 31 Inquiry (1_30.bin) ---------------- */

function inquiryStartFrame(mutate) {
  const frame = {
    screen: 'inquiry',
    formId: 31,
    body: '기본 질문 본문',
    vmView: {
      stage: 'start',
      state: 0,
      titleFrame: 10,
      timeMs: 45000,
      gauges: [7, 4],
      answers: ['양태일이다', '박윤서다', '증거를 보여줘'],
      cursor: 1,
      count: 3,
    },
    buttons: [
      { panel: 'pnlAllTouch', kind: 'alltouch', rect: { x: 0, y: 0, w: 960, h: 640 } },
    ],
    // The FormTree start page shows the title ribbon and the top-left card.
    spriteOps: [spr(201, 0, -159, 0), spr(564, 0, 409, 48)],
  };
  if (mutate) mutate(frame);
  return frame;
}

function inquiryAnswerFrame(mutate) {
  const frame = {
    screen: 'inquiry',
    formId: 31,
    body: '기본 질문 본문',
    vmView: {
      stage: 'answer',
      state: 1,
      question: '범인이 누구인가?',
      timeMs: 45000,
      gauges: [7, 4],
      intu: 105,
      answers: ['양태일이다', '박윤서다', '증거를 보여줘'],
      cursor: 1,
      count: 3,
      animFrame: 0,
      stateFrame: 0,
      frame: 0,
    },
    buttons: [
      { panel: 'pnlLBut', kind: 'button', rect: { x: 0, y: 584, w: 240, h: 56 } },
      { panel: 'pnlRBut', kind: 'button', rect: { x: 720, y: 584, w: 240, h: 56 } },
      { panel: 'pnlQuestBut', kind: 'button', rect: { x: 240, y: 584, w: 480, h: 56 } },
      { panel: 'pnlInfoBut', kind: 'button', rect: { x: 0, y: 0, w: 192, h: 40 }, pressed: true },
      { panel: 'pnlIntuBut', kind: 'button', rect: { x: 768, y: 0, w: 192, h: 40 } },
      { panel: 'pnlAllTouch', kind: 'alltouch', rect: { x: 0, y: 0, w: 960, h: 584 } },
    ],
    // 201:3/5 are answer-stage panels; the caller-carried 201:4 is an
    // enter-transition appear ghost and is filtered in settled state;
    // 201:29 is OOB and must never survive the merge (SET_201 owns 0..28,
    // including the valid 201:20..24 face/prop and 201:28 cell datas).
    spriteOps: [
      spr(201, 3, -159, 399),
      spr(201, 4, -159, 399),
      spr(201, 5, 0, 0),
      spr(201, 29, 0, 0),
      spr(564, 0, 409, 48),
      spr(918, 10, 830, 319),
    ],
  };
  if (mutate) mutate(frame);
  return frame;
}

/* ---------------- Form 34 Subs (1_33.bin) ---------------- */

function subsBaseFrame(mutate) {
  const frame = {
    screen: 'subs',
    formId: 34,
    body: '자막 본문',
    vmView: {
      stage: 'intro',
      state: 1,
      phase: 'loop',
      text: '자막 본문',
      question: { text: '누가 거짓말을 했는가?' },
      clueTexts: ['단서 하나', '단서 둘', '단서 셋', '단서 넷', '단서 다섯'],
      shown: 2,
      selected: 1,
      meter: 9,
      animFrame: 20,
      stateFrame: 20,
      frame: 20,
      filmSetNo: 11,
    },
    buttons: [
      {
        panel: 'pnlClue_00', kind: 'clue', index: 0, revealed: true,
        rect: { x: 58, y: 192, w: 844, h: 76 },
      },
      {
        panel: 'pnlClue_01', kind: 'clue', index: 1, selected: true,
        rect: { x: 58, y: 276, w: 844, h: 76 },
      },
      {
        panel: 'pnlClue_02', kind: 'clue', index: 2, revealed: false,
        rect: { x: 58, y: 360, w: 844, h: 76 },
      },
      {
        panel: 'pnlClue_03', kind: 'clue', index: 3, revealed: false,
        rect: { x: 58, y: 444, w: 844, h: 76 },
      },
      {
        panel: 'pnlClue_04', kind: 'clue', index: 4, revealed: false,
        rect: { x: 58, y: 528, w: 844, h: 76 },
      },
      { panel: 'pnlInfoBut', kind: 'button', rect: { x: 912, y: 592, w: 48, h: 48 } },
      { panel: 'pnlAllTouch', kind: 'alltouch', rect: { x: 0, y: 0, w: 960, h: 192 } },
    ],
    spriteOps: [],
  };
  if (mutate) mutate(frame);
  return frame;
}

function subsIntroFrame(mutate) {
  return subsBaseFrame(mutate);
}

function subsAnswerFrame(mutate) {
  return subsBaseFrame((frame) => {
    frame.vmView.stage = 'answer';
    frame.vmView.state = 4;
    frame.vmView.meter = 7;
    frame.vmView.answerFrame = 20;
    frame.vmView.stateFrame = 20;
    frame.vmView.animFrame = 20;
    frame.vmView.frame = 20;
    frame.vmView.idx = 0;
    frame.vmView.clueImgSet = 300;
    frame.vmView.clueCount = 5;
    if (mutate) mutate(frame);
  });
}

/* ---------------- Form 22 Insight (1_21.bin) ---------------- */

const INSIGHT_CHAIN_GROUPS = Object.freeze([
  [29, 30, 31], [32, 33, 34], [35, 36, 37], [38, 39, 40],
  [41, 42, 43], [44, 45, 46], [47, 48, 49],
  [50, 51, 52], [53, 54, 55], [56, 57, 58],
  [59, 60, 61], [62, 63, 64], [65, 66, 67], [68, 69, 70],
]);

function insightSelectFrame(mutate) {
  const frame = {
    screen: 'insight',
    formId: 22,
    body: '통찰 본문',
    vmView: {
      stage: 'select',
      state: 2,
      phase: 'loop',
      text: '통찰 질문입니다',
      left: ['왼쪽 열쇠', '왼쪽 그림자', '왼쪽 발자국'],
      right: ['오른쪽 거울', '오른쪽 시계', '오른쪽 편지'],
      leftCursor: 0,
      rightCursor: 0,
      candles: 7,
      candlesMax: 10,
      intu: 3,
    },
    buttons: [
      { panel: 'pnlLUpBut', kind: 'button', rect: { x: 0, y: 192, w: 48, h: 102 } },
      { panel: 'pnlLDownBut', kind: 'button', rect: { x: 0, y: 298, w: 48, h: 102 } },
      { panel: 'pnlRUpBut', kind: 'button', rect: { x: 912, y: 192, w: 48, h: 102 } },
      { panel: 'pnlRDownBut', kind: 'button', rect: { x: 912, y: 298, w: 48, h: 102 } },
      { panel: 'pnlLeftTouch', kind: 'button', rect: { x: 48, y: 0, w: 403, h: 538 } },
      { panel: 'pnlRightTouch', kind: 'button', rect: { x: 509, y: 0, w: 403, h: 538 } },
      { panel: 'pnlPlusBut', kind: 'button', rect: { x: 0, y: 538, w: 240, h: 102 } },
      { panel: 'pnlInsightBut', kind: 'button', rect: { x: 720, y: 538, w: 120, h: 102 } },
      { panel: 'pnlInfoBut', kind: 'button', rect: { x: 840, y: 538, w: 120, h: 102 } },
      { panel: 'pnlYesBut', kind: 'button', rect: { x: 240, y: 538, w: 240, h: 102 } },
      { panel: 'pnlNoBut', kind: 'button', rect: { x: 480, y: 538, w: 240, h: 102 } },
      { panel: 'pnlAllTouch', kind: 'alltouch', rect: { x: 0, y: 0, w: 960, h: 538 } },
    ],
    // 31:108 / 31:500 are OOB (SET_31 owns 0..107) and must be filtered.
    spriteOps: [spr(31, 104), spr(31, 108), spr(31, 500), spr(564, 0)],
  };
  if (mutate) mutate(frame);
  return frame;
}

function assertSingleInsightPhase(data31, phaseIndex, label) {
  // [w6a-insight] Native S2: the left chain groups follow the sprite
  // phase, while the upper/lower chain groups (cusRUChain/cusRDChain)
  // always run their group[1] motion in select.
  INSIGHT_CHAIN_GROUPS.forEach((group, idx) => {
    const present = group.filter((dataIdx) => data31.includes(dataIdx));
    assert.equal(present.length, 1, `${label}: one phase only in 31:${group.join('/31:')}`);
    const expected = idx < 7 ? group[phaseIndex] : group[1];
    assert.equal(present[0], expected, `${label}: 31:${group.join('/31:')} picks 31:${expected}`);
  });
}

/* ---------------- tests ---------------- */

test('wave3-investigation 1: hydrations stay stage-driven; required sets cover every live set', () => {
  assertEmptyHydration('Form 31', ROP5_FORM31_HYDRATION);
  assertEmptyHydration('Form 34', ROP5_FORM34_HYDRATION);
  assertEmptyHydration('Form 22', ROP5_FORM22_HYDRATION);

  assert.deepEqual([...ROP5_INQUIRY_REQUIRED_SETS], [67, 201, 289, 564, 918]);
  assert.deepEqual([...ROP5_SUBS_REQUIRED_SETS], [67, 297, 300, 564]);
  assert.deepEqual([...ROP5_INSIGHT_REQUIRED_SETS], [31, 37, 67, 564]);

  for (const required of [ROP5_INQUIRY_REQUIRED_SETS, ROP5_SUBS_REQUIRED_SETS, ROP5_INSIGHT_REQUIRED_SETS]) {
    assert.ok(Object.isFrozen(required), 'required sets frozen');
    assert.ok(required.length > 0, 'required sets non-empty');
    assert.equal(new Set(required).size, required.length, 'required sets unique');
    for (const setNo of required) {
      assert.ok(Number.isInteger(setNo) && setNo > 0, 'valid required set');
    }
  }

  // Every live paint warms its full REQUIRED_SETS bank and never resolves a
  // sprite set outside that bank (the film set is dynamic from SET_24 and is
  // intentionally omitted from this probe by clearing filmSetNo).
  const coverage = [
    ['Inquiry', paintRoP5Inquiry, inquiryStartFrame(), ROP5_INQUIRY_REQUIRED_SETS],
    ['Subs', paintRoP5Subs, subsAnswerFrame((frame) => {
      delete frame.vmView.filmSetNo;
      delete frame.vmView.clueImgSet;
    }), ROP5_SUBS_REQUIRED_SETS],
    ['Insight', paintRoP5Insight, insightSelectFrame(), ROP5_INSIGHT_REQUIRED_SETS],
  ];
  for (const [label, paint, frame, required] of coverage) {
    const rec = paintLive(paint, frame);
    assert.ok(rec.painted > 0, `${label} live paint produces ops`);
    const requested = requestedSets(rec.seen);
    for (const setNo of required) {
      assert.ok(requested.has(setNo), `${label} warms SET_${setNo}`);
    }
    const paintedSets = new Set(rec.seen
      .filter((entry) => entry.type === 'spriteSet')
      .map((entry) => entry.setNo));
    // [w6a-insight] The S2 select additionally paints the SET_918
    // intuition cluster (native settled select frame), resolved by the
    // scene painter on demand rather than the prefetch bank.
    const allowed = label === 'Insight' ? [...required, 918] : required;
    for (const setNo of paintedSets) {
      assert.ok(allowed.includes(setNo), `${label} paints only declared live sets (SET_${setNo})`);
    }
  }
});

test('wave3-investigation 2: Inquiry headless start/answer fallbacks stay native-clean', () => {
  const start = paintHeadless(paintRoP5Inquiry, inquiryStartFrame());
  assert.ok(start.painted > 0, 'start fallback paints');
  assert.deepEqual(
    start.fills[0],
    { x: 0, y: 0, w: 960, h: 640, style: 'rgba(39, 23, 72, 0.5)' },
    'start title scrim is the byte-proven 0x271748 fill',
  );
  const startTexts = textList(start.texts);
  assert.ok(startTexts.includes('기본 질문 본문'), 'start body copy');
  for (const label of ['◀', '▶', '정보', '직감', '박윤서다']) {
    assert.ok(!startTexts.includes(label), `start paints no answer control ${label}`);
  }
  assertNoNavy(start.fills);

  const answer = paintHeadless(paintRoP5Inquiry, inquiryAnswerFrame());
  assert.ok(answer.painted > 0, 'answer fallback paints');
  assert.equal(fillCount(answer.fills, '#4fc3e8'), 7, 'left cyan HP cells lit (gauge 7/10)');
  assert.equal(fillCount(answer.fills, '#e5564d'), 4, 'right crimson HP cells lit (gauge 4/10)');
  assert.equal(fillCount(answer.fills, 'rgba(255,255,255,0.12)'), 9, 'unlit HP cells (3 left + 6 right)');
  const answerTexts = textList(answer.texts);
  assert.ok(answerTexts.includes('00:45'), 'countdown 00:45 for timeMs 45000');
  assert.ok(answerTexts.includes('범인이 누구인가?'), 'question banner text');
  assert.ok(answerTexts.includes('박윤서다'), 'QuestBut caption = answers[cursor]');
  for (const label of ['◀', '▶', '정보', '직감']) {
    assert.ok(answerTexts.includes(label), `Inquiry button ${label}`);
  }
  assertNoNavy(answer.fills);

  assert.equal(paintRoP5Inquiry(null, inquiryStartFrame(), PLAN, null), 0, 'null ctx paints nothing');
  assert.equal(paintRoP5Inquiry(recordingCtx().ctx, null, PLAN, null), 0, 'null frame paints nothing');
});

test('wave3-investigation 3: Inquiry live paints stage sprites, bitmap clock/intuition, in-bounds gauges', () => {
  const start = paintLive(paintRoP5Inquiry, inquiryStartFrame());
  assert.ok(start.painted > 0, 'start live paint produces ops');
  assert.deepEqual(
    start.fills[0],
    { x: 0, y: 0, w: 960, h: 640, style: 'rgba(39, 23, 72, 0.5)' },
    'start title scrim is the byte-proven 0x271748 fill',
  );
  const start201 = seenData(start.seen, 201);
  assert.ok(start201.includes(0), '201:0 title ribbon painted');
  // [w3f-inquiry] 201:1/201:4 are the enter-transition appear motions:
  // active in stage start/state 0 (the settled answer below never emits them).
  for (const dataIdx of [1, 4]) {
    assert.ok(start201.includes(dataIdx), `start paints appear motion 201:${dataIdx}`);
  }
  for (const dataIdx of [20, 21, 22, 23, 24]) {
    assert.ok(!start201.includes(dataIdx), `start (state 0) paints no face/prop 201:${dataIdx}`);
  }
  assert.ok(seenData(start.seen, 564).includes(0), '564:0 start card painted');
  for (const dataIdx of [6, 10, 14, 17]) {
    assert.ok(!start201.includes(dataIdx), `start does not bleed answer control 201:${dataIdx}`);
  }
  assert.ok(!start.seen.some((entry) => entry.type === 'spriteSet' && entry.setNo === 32),
    'start never resolves the SET_32 answer-row chrome');
  const startTexts = textList(start.texts);
  for (const label of ['◀', '▶', '정보', '직감', '박윤서다']) {
    assert.ok(!startTexts.includes(label), `start paints no answer control ${label}`);
  }
  for (const setNo of ROP5_INQUIRY_REQUIRED_SETS) {
    assert.ok(requestedSets(start.seen).has(setNo), `Inquiry warms SET_${setNo}`);
  }
  assert.ok(focusedImages(start.seen, 658).includes(0), 'start prefetches IMG_658:0');
  assert.ok(focusedImages(start.seen, 1183).includes(9), 'start prefetches IMG_1183:9');
  assert.ok(focusedImages(start.seen, 1183).includes(10), 'start prefetches IMG_1183:10');

  const answer = paintLive(paintRoP5Inquiry, inquiryAnswerFrame());
  assert.ok(answer.painted > 0, 'answer live paint produces ops');
  const data201 = seenData(answer.seen, 201);
  for (const dataIdx of [0, 3, 5]) {
    assert.ok(data201.includes(dataIdx), `answer paints 201:${dataIdx} stage panel`);
  }
  // Settled states never emit the appear ghosts 201:1/201:4 (even when a
  // caller spriteOp carries 201:4), and the rest QuestBut plate is
  // 201:14 — not pressed 201:17. Valid 201:20..24 face/prop ops paint
  // while the answer-stage HUD is active.
  for (const dataIdx of [1, 4, 17]) {
    assert.ok(!data201.includes(dataIdx), `settled answer never paints 201:${dataIdx}`);
  }
  for (const dataIdx of [20, 21, 22, 23, 24]) {
    assert.ok(data201.includes(dataIdx), `answer paints face/prop op 201:${dataIdx}`);
  }
  for (const dataIdx of [6, 10, 14]) {
    assert.ok(data201.includes(dataIdx), `answer paints 201:${dataIdx} control`);
  }
  assert.ok(data201.includes(18), 'gauge overlay uses 201:18 (0x12)');
  assert.ok(data201.every((dataIdx) => dataIdx >= 0 && dataIdx < 29),
    'zero OOB SET_201 data indices (>= 29 never painted)');
  assert.ok(!data201.includes(29), 'OOB 201:29 fixture is filtered');
  assert.deepEqual(seenData(answer.seen, 564).filter((dataIdx) => dataIdx === 0), [0],
    '564:0 info card paints exactly once');
  assert.ok(seenData(answer.seen, 918).includes(10), '918:10 intuition HUD painted');

  const answerTexts = textList(answer.texts);
  assert.ok(answerTexts.includes('범인이 누구인가?'), 'live question painted');
  // [w3f-inquiry] Answer-choice mode: the selected answer owns the centre
  // button cleanly — '추궁하기' is never overprinted on the same pixels.
  assert.ok(answerTexts.includes('박윤서다'), 'live answer caption painted');
  assert.ok(!answerTexts.includes('추궁하기'), 'answer-choice mode never overprints 추궁하기');

  // Pressed QuestBut swaps the rest plate 201:14 for the pressed 201:17.
  const pressed = paintLive(paintRoP5Inquiry, inquiryAnswerFrame((frame) => {
    const btn = frame.buttons.find((entry) => entry.panel === 'pnlQuestBut');
    btn.pressed = true;
  }));
  const pressed201 = seenData(pressed.seen, 201);
  assert.ok(pressed201.includes(17), 'pressed QuestBut paints 201:17');
  assert.ok(!pressed201.includes(14), 'pressed QuestBut does not paint rest plate 201:14');

  // Statement/question-press mode (no explicit answers): only '추궁하기'
  // owns the centre button (slot 0, #ffffff/#0d89b9, centred [380,392,201,28])
  // and the testimony sits in the bottom dialogue box at (120, 505).
  const statement = paintLive(paintRoP5Inquiry, inquiryAnswerFrame((frame) => {
    frame.vmView.mode = 'statement';
    frame.vmView.question = '친구와 같이 길 저쪽으로 가고 있었습니다.';
    delete frame.vmView.answers;
    delete frame.vmView.count;
    delete frame.vmView.cursor;
  }));
  const statementTexts = textList(statement.texts);
  assert.ok(statementTexts.includes('추궁하기'), 'statement mode paints 추궁하기');
  assert.ok(!statementTexts.includes('박윤서다'), 'statement mode paints no selected answer');
  const questEntry = statement.texts.find((entry) => entry.text === '추궁하기');
  assert.ok(questEntry, '추궁하기 text entry present');
  assert.equal(questEntry.style, '#ffffff', '추궁하기 fill is native #ffffff');
  assert.match(questEntry.font, /RoP5Yba/, '추궁하기 uses slot 0 (RoP5Yba), not slot 1');
  assert.equal(statement.ctx.strokeStyle, '#0d89b9', '추궁하기 outline is #0d89b9');
  assert.equal(questEntry.y, 417, '추궁하기 centred in [380, 392, 201, 28] (centre 480, 406)');
  assert.ok(Math.abs((questEntry.x + 20) - 480) < 30, '추궁하기 horizontally centred near x=480');
  const talkEntry = statement.texts.find((entry) => entry.text.startsWith('친구와 같이'));
  assert.ok(talkEntry, 'testimony text present in the dialogue box');
  assert.equal(talkEntry.x, 120, 'testimony starts at the native dialogue x=120');
  assert.equal(talkEntry.y, 534, 'testimony baseline sits in the box at y=505 (slot0 29px)');

  // Inactive HUD (zero gauges/timer/intu, no character ids): the native
  // settled trace drew only 564:0, 201:3, arrows, 201:14 and the texts.
  const idle = paintLive(paintRoP5Inquiry, inquiryAnswerFrame((frame) => {
    delete frame.vmView.gauges;
    frame.vmView.timeMs = 0;
    frame.vmView.intu = 0;
    frame.vmView.mode = 'statement';
    frame.vmView.question = '친구와 같이 길 저쪽으로 가고 있었습니다.';
    delete frame.vmView.answers;
    frame.vmView.count = 0;
    frame.vmView.cursor = 0;
    frame.spriteOps = [
      spr(564, 0, 0, 0), spr(201, 28, 0, 0), spr(201, 20, -17, 0),
      spr(201, 1, -159, -80), spr(201, 4, -159, 489), spr(918, 0, 811, 318),
    ];
  }));
  const idle201 = seenData(idle.seen, 201);
  for (const dataIdx of [0, 1, 4, 6, 17, 18, 21, 22, 23, 24]) {
    assert.ok(!idle201.includes(dataIdx), `idle HUD never paints 201:${dataIdx}`);
  }
  // Valid caller ops paint even at (0, 0): 201:28 and face/prop 201:20.
  // The right arrow 201:10 draws at count 0 (native N004), and the
  // paint-owned face/prop ops stay off while the HUD is inactive.
  for (const dataIdx of [10, 20, 28]) {
    assert.ok(idle201.includes(dataIdx), `idle HUD paints valid 201:${dataIdx}`);
  }
  assert.ok(idle201.includes(3), 'idle HUD still paints the 201:3 dialogue bar');
  assert.ok(idle201.includes(14), 'idle HUD still paints the rest plate 201:14');
  // Native Z-order: 564:0 first, then 201:3, the 201:10 arrow, then 201:14.
  const idleSeq = idle.seen.filter((entry) => entry.type === 'data')
    .map((entry) => `${entry.setNo}:${entry.dataIdx}`);
  const seqIdx = (key) => idleSeq.indexOf(key);
  assert.equal(seqIdx('564:0'), 0, '564:0 header card paints first');
  assert.ok(seqIdx('564:0') < seqIdx('201:3'), '564:0 before the 201:3 bar');
  assert.ok(seqIdx('201:3') < seqIdx('201:10'), '201:3 before the right arrow');
  assert.ok(seqIdx('201:10') < seqIdx('201:14'), 'right arrow before the quest plate');
  assert.deepEqual(seenData(idle.seen, 564).filter((dataIdx) => dataIdx === 0), [0],
    'unpositioned caller 564:0 is deduplicated to the single anchored card');
  assert.deepEqual(seenData(idle.seen, 918), [], 'intu 0 draws no 918 intuition button');
  assert.equal(focusedDraws(idle, 658, 0).length, 0, 'timeMs 0 draws no 658 timer digits');
  assert.equal(focusedDraws(idle, 1183, 9).length, 0, 'intu 0 draws no 1183 digits');
  assert.ok(textList(idle.texts).includes('추궁하기'), 'idle HUD paints 추궁하기');
  assert.ok(!textList(idle.texts).includes('박윤서다'), 'idle HUD paints no answer caption');

  assert.equal(focusedDraws(answer, 658, 0).length, 6, 'IMG_658:0 draws 00:45 as six glyphs');
  assert.equal(digitDraws(answer, 658, 0, 22).join(''), '004500', 'clock glyph digits are 00:45.00');
  assert.equal(focusedDraws(answer, 1183, 10).length, 1, 'IMG_1183:10 draws the trailing plus glyph');
  assert.equal(digitDraws(answer, 1183, 9, 20).join(''), '99', 'intu 105 clamps to 99 digits (ELF 0x1425a4)');
  const nineDraws = focusedDraws(answer, 1183, 9);
  const plusDraw = focusedDraws(answer, 1183, 10)[0];
  assert.ok(plusDraw[5] > nineDraws[1][5], 'trailing IMG_1183:10 plus sits right of the 99 digits');
  assert.equal(plusDraw[5] - nineDraws[0][5], 38, 'plus starts 38px after the 99 box');
  assert.ok(focusedImages(answer.seen, 1183).includes(9), 'requestImage 1183:9');
  assert.ok(focusedImages(answer.seen, 1183).includes(10), 'requestImage 1183:10');

  const zero = paintLive(paintRoP5Inquiry, inquiryAnswerFrame((frame) => {
    frame.vmView.intu = 0;
  }));
  assert.equal(focusedDraws(zero, 1183, 9).length, 0, 'intu 0 draws no 1183 digits');
  assert.equal(focusedDraws(zero, 1183, 10).length, 0, 'intu 0 draws no 1183 plus');
  assert.deepEqual(seenData(zero.seen, 918), [], 'intu 0 draws no 918 button (incl. caller op)');

  const twelve = paintLive(paintRoP5Inquiry, inquiryAnswerFrame((frame) => {
    frame.vmView.intu = 12;
  }));
  assert.equal(digitDraws(twelve, 1183, 9, 20).join(''), '12', 'intu 12 draws its two digits');
  assert.equal(focusedDraws(twelve, 1183, 10).length, 0, 'intu 12 draws no trailing plus');

  // 0x19..0x1c cell motions stay inside the SET_201 18..28 overlay band; a
  // raw 29 cell is OOB and must be dropped.
  const motion = paintLive(paintRoP5Inquiry, inquiryAnswerFrame((frame) => {
    const cells = new Array(20).fill(null);
    cells[0] = 0x19;
    cells[1] = 0x1a;
    cells[2] = 0x1b;
    cells[3] = 0x1c;
    cells[4] = 29;
    cells[10] = 0x12;
    cells[11] = 0x13;
    frame.vmView.gaugeCellMot = cells;
  }));
  const motion201 = seenData(motion.seen, 201);
  for (const dataIdx of [25, 26, 27, 28]) {
    assert.ok(motion201.includes(dataIdx), `gauge motion paints 201:${dataIdx}`);
  }
  assert.ok(!motion201.includes(29), 'OOB gauge cell 29 is dropped');
  assert.ok(motion201.every((dataIdx) => dataIdx >= 0 && dataIdx < 29),
    'gauge motion stays in the SET_201 18..28 band');

  const headless = paintHeadless(paintRoP5Inquiry, inquiryAnswerFrame());
  assert.ok(headless.painted > 0, 'headless fallback still paints');
  assertNoNavy(headless.fills);
});

test('wave3-investigation 4: Subs headless intro/answer fallbacks keep clues and meters native-toned', () => {
  const intro = paintHeadless(paintRoP5Subs, subsIntroFrame());
  assert.ok(intro.painted > 0, 'intro fallback paints');
  assert.deepEqual(
    intro.fills[0],
    { x: 0, y: 0, w: 960, h: 640, style: 'rgba(0, 0, 0, 0.60)' },
    'intro native black scrim',
  );
  const introTexts = textList(intro.texts);
  assert.ok(introTexts.includes('누가 거짓말을 했는가?'), 'intro question banner');
  assert.ok(introTexts.includes('단서 하나'), 'intro revealed clue 0');
  assert.ok(introTexts.includes('단서 둘'), 'intro revealed clue 1');
  assert.equal(introTexts.filter((text) => text === '미공개 단서').length, 3, 'three hidden slots');
  assert.ok(introTexts.includes('정보'), 'Info label');
  assertNoNavy(intro.fills);

  const answer = paintHeadless(paintRoP5Subs, subsAnswerFrame());
  assert.ok(answer.painted > 0, 'answer fallback paints');
  assert.equal(fillCount(answer.fills, '#45c7e8'), 7, 'meter focus cells lit (meter 7/10)');
  assert.equal(fillCount(answer.fills, 'rgba(255,255,255,0.12)'), 3, 'meter unlit cells');
  assert.equal(fillCount(answer.fills, 'rgba(16, 22, 30, 0.90)'), 2, 'two revealed obsidian-amber cards');
  assert.equal(fillCount(answer.fills, 'rgba(8, 10, 14, 0.78)'), 3, 'three hidden film slots');
  const answerTexts = textList(answer.texts);
  assert.ok(answerTexts.includes('누가 거짓말을 했는가?'), 'answer question banner');
  assert.ok(answerTexts.includes('단서 하나'), 'revealed clue 0 text');
  assert.ok(answerTexts.includes('단서 둘'), 'revealed clue 1 text');
  assert.equal(answerTexts.filter((text) => text === '미공개 단서').length, 3, 'three hidden slots');
  assert.ok(!answerTexts.includes('단서 셋'), 'hidden clue text never leaks');
  assert.ok(answerTexts.includes('정보'), 'Info button label');
  assert.ok(
    answer.strokes.some((stroke) => stroke.x === 58 && stroke.y === 276 && stroke.w === 844
      && stroke.h === 76 && stroke.style === '#ffd066' && stroke.lineWidth === 2),
    'selected clue bright gold 2px border in exact rect',
  );
  assert.ok(
    answer.fills.some((fill) => fill.x === 912 && fill.y === 592 && fill.w === 48 && fill.h === 48
      && fill.style === 'rgba(10, 14, 20, 0.88)'),
    'Info glass plate in its exact rect',
  );
  assertNoNavy(answer.fills);

  const danger = paintHeadless(paintRoP5Subs, subsAnswerFrame((frame) => {
    frame.vmView.meter = 2;
  }));
  assert.equal(fillCount(danger.fills, '#e24a4a'), 2, 'low meter lit cells turn danger crimson');
  assert.equal(fillCount(danger.fills, '#45c7e8'), 0, 'no focus cells at low meter');
  assertNoNavy(danger.fills);

  assert.equal(paintRoP5Subs(null, subsIntroFrame(), PLAN, null), 0, 'null ctx paints nothing');
  assert.equal(paintRoP5Subs(recordingCtx().ctx, null, PLAN, null), 0, 'null frame paints nothing');
});

test('wave3-investigation 5: Subs live paints the 297 band, 300 danger/clue art, film 11 and question', () => {
  const intro = paintLive(paintRoP5Subs, subsIntroFrame());
  assert.ok(intro.painted > 0, 'intro live paint produces ops');
  assert.deepEqual(
    intro.fills[0],
    { x: 0, y: 0, w: 960, h: 640, style: 'rgba(0, 0, 0, 0.60)' },
    'intro native black scrim',
  );
  assert.ok(seenData(intro.seen, 11).includes(0), 'IMG film counter 11:0 on intro');
  assert.ok(seenData(intro.seen, 67).includes(0), '67:0 title band on intro');
  assert.ok(seenData(intro.seen, 67).includes(6), '67:6 title chrome on intro');
  assert.ok(!seenData(intro.seen, 564).includes(0), 'no 564:0 card on the native title stage');
  assert.ok(seenData(intro.seen, 300).includes(0), '300:0 first danger stamp on intro');
  assert.deepEqual(seenData(intro.seen, 297), [], 'intro paints no settled 297 band');
  for (const setNo of ROP5_SUBS_REQUIRED_SETS) {
    assert.ok(requestedSets(intro.seen).has(setNo), `Subs warms SET_${setNo}`);
  }

  const answerFrame = subsAnswerFrame();
  assert.ok(answerFrame.buttons.some((btn) => btn.panel === 'pnlInfoBut'), 'Info touch row exists');
  const answer = paintLive(paintRoP5Subs, answerFrame);
  assert.ok(answer.painted > 0, 'answer live paint produces ops');
  assert.ok(seenData(answer.seen, 11).includes(1), 'IMG film counter 11:1 on answer');
  assert.ok(seenData(answer.seen, 297).includes(0), '297:0 settled band on answer');
  assert.deepEqual(seenData(answer.seen, 300), [4, 5, 6, 7], 'meter 7 paints danger step 2 (300:4..7)');
  assert.ok(seenData(answer.seen, 564).includes(0), '564:0 answer card');
  assert.ok(textList(answer.texts).includes('누가 거짓말을 했는가?'), 'live question painted');
  assert.deepEqual(focusedImages(answer.seen, 300), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    '5 clue slots request both raw clue images (300:0..9)');
  assert.ok(focusedDraws(answer, 300, 0).length > 0, 'raw clue art 300:0 draws');
  assert.ok(focusedDraws(answer, 300, 9).length > 0, 'raw clue art 300:9 draws');

  const anim = paintLive(paintRoP5Subs, subsAnswerFrame((frame) => {
    frame.vmView.answerFrame = 0;
    frame.vmView.stateFrame = 0;
    frame.vmView.animFrame = 0;
    frame.vmView.frame = 0;
  }));
  assert.ok(seenData(anim.seen, 297).includes(1), '297:1 overlap-in band while the answer settles');

  const highlight = paintLive(paintRoP5Subs, subsAnswerFrame((frame) => {
    frame.vmView.stage = 'highlight';
    frame.vmView.state = 5;
    frame.vmView.verdictTimer = 80;
  }));
  assert.ok(seenData(highlight.seen, 297).includes(2), '297:2 highlight band');
  assert.ok(seenData(highlight.seen, 564).includes(2), '564:2 highlight card');
  for (const rec of [answer, anim, highlight]) {
    assert.ok(seenData(rec.seen, 297).every((dataIdx) => dataIdx >= 0 && dataIdx <= 2),
      'SET_297 stays in the 0..2 band');
    assert.ok(seenData(rec.seen, 300).every((dataIdx) => dataIdx >= 0 && dataIdx < 20),
      'SET_300 stays in the 0..19 danger band');
  }

  const danger = paintLive(paintRoP5Subs, subsAnswerFrame((frame) => {
    frame.vmView.meter = 2;
    frame.vmView.subsDamage = { active: true, step: 1 };
  }));
  assert.ok(seenData(danger.seen, 300).includes(0), 'low meter danger step 1 starts at 300:0');
  assert.deepEqual(seenData(danger.seen, 300), [0, 1, 2, 3], 'low meter danger step 1 owns 300:0..3');

  const headless = paintHeadless(paintRoP5Subs, subsAnswerFrame());
  assert.ok(headless.painted > 0, 'headless fallback still paints');
  assertNoNavy(headless.fills);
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

test('wave3-investigation 6: Insight headless paints candle strip, 1/3 counters, columns and controls', () => {
  const select = paintHeadless(paintRoP5Insight, insightSelectFrame());
  assert.ok(select.painted > 0, 'select fallback paints');
  assert.deepEqual(
    select.fills[0],
    { x: 16, y: 12, w: 928, h: 52, style: 'rgba(10, 14, 20, 0.88)' },
    'candle strip is the first headless plate',
  );
  assert.equal(fillCount(select.fills, '#ffb84d'), 7, 'lit candle flames (candles 7/10)');
  assert.equal(fillCount(select.fills, 'rgba(255,255,255,0.08)'), 3, 'extinguished candle notches');
  const selectTexts = textList(select.texts);
  assert.ok(selectTexts.includes('통찰 질문입니다'), 'prompt banner text');
  assert.ok(selectTexts.includes('왼쪽 열쇠'), 'left current keyword (cursor 0)');
  assert.ok(selectTexts.includes('오른쪽 거울'), 'right current keyword (cursor 0)');
  assert.ok(selectTexts.includes('왼쪽 그림자'), 'left next keyword faded');
  assert.ok(selectTexts.includes('오른쪽 시계'), 'right next keyword faded');
  assert.equal(selectTexts.filter((text) => text === '1/3').length, 2, 'both columns counter 1/3');
  for (const label of ['▲', '▼', '+', '통찰', '예', '아니오', '정보']) {
    assert.ok(selectTexts.includes(label), `Insight button ${label}`);
  }
  assert.ok(
    select.fills.some((fill) => fill.x === 720 && fill.y === 538 && fill.w === 120 && fill.h === 102
      && fill.style === 'rgba(10, 14, 20, 0.88)'),
    'Insight button glass plate in its exact rect',
  );
  assert.ok(select.strokes.some((stroke) => stroke.style === '#d8a94e'), 'gold column/button accents');
  assertNoNavy(select.fills);

  const moved = paintHeadless(paintRoP5Insight, insightSelectFrame((frame) => {
    frame.vmView.leftCursor = 1;
    frame.vmView.rightCursor = 2;
    frame.vmView.right = [{ text: '오른쪽 거울' }, '오른쪽 시계', { label: '오른쪽 편지' }];
  }));
  const movedTexts = textList(moved.texts);
  assert.ok(movedTexts.includes('2/3'), 'left counter advances to 2/3');
  assert.ok(movedTexts.includes('3/3'), 'right counter advances to 3/3');
  assert.ok(movedTexts.includes('왼쪽 열쇠'), 'left previous keyword above current');
  assert.ok(movedTexts.includes('왼쪽 그림자'), 'left current keyword at cursor 1');
  assert.ok(movedTexts.includes('오른쪽 편지'), 'right current object keyword at cursor 2');
  assert.ok(movedTexts.includes('오른쪽 시계'), 'right previous keyword above current');
  assertNoNavy(moved.fills);

  assert.equal(paintRoP5Insight(null, insightSelectFrame(), PLAN, null), 0, 'null ctx paints nothing');
  assert.equal(paintRoP5Insight(recordingCtx().ctx, null, PLAN, null), 0, 'null frame paints nothing');
});

test('wave3-investigation 7: Insight live paints candles/chains/angel/counters in-bounds', () => {
  const select = paintLive(paintRoP5Insight, insightSelectFrame());
  assert.ok(select.painted > 0, 'select live paint produces ops');
  const data31 = seenData(select.seen, 31);
  assert.ok(data31.includes(104), '31:104 background painted');
  assert.equal(data31.filter((dataIdx) => dataIdx === 3).length, 7, '7 lit candle sprites (31:3)');
  assert.equal(data31.filter((dataIdx) => dataIdx === 7).length, 3, '3 unlit candle sprites (31:7)');
  // [w6a-insight] Native S2 angels: right angel always 31:13, left
  // angel rest 31:9 settled / appear 31:10 in select-in.
  assert.ok(data31.includes(13), 'S2 right angel 31:13');
  assert.ok(data31.includes(9), 'S2 left angel rest 31:9');
  assert.ok(!data31.includes(12) && !data31.includes(14), 'S2 never stacks the other angels');
  assertSingleInsightPhase(data31, 0, 'select phase 0');
  assert.ok(seenData(select.seen, 564).includes(0), '564:0 insight Info card painted');
  assert.ok(focusedImages(select.seen, 657).includes(0), 'requestImage 657:0 index digits');
  // [w6a-insight] Index counters are zero-padded two-digit draws
  // ("01"/"03"), as in the native settled select frame.
  assert.deepEqual(digitDraws(select, 657, 0, 12), [0, 1, 0, 3, 0, 1, 0, 3],
    'both columns draw 01/03 bitmap digits at cursor 0');
  // [w6a-insight] The intuition counter is the shared 1183 bitmap lane
  // (digits clamped to 99 with the plus glyph past 99), never slot-0 text.
  assert.deepEqual(digitDraws(select, 1183, 9, 20), [3], 'intuition counter bitmap digit = 3');
  assert.ok(focusedImages(select.seen, 1183).includes(9), 'requestImage 1183:9 intuition digits');
  assert.ok(focusedImages(select.seen, 1183).includes(10), 'requestImage 1183:10 intuition plus');
  assert.ok(!textList(select.texts).includes('3'), 'no slot-0 intuition text overprint');
  assert.ok(data31.every((dataIdx) => dataIdx >= 0 && dataIdx < 108),
    'zero OOB SET_31 data indices (< 108)');
  assert.ok(!data31.includes(108) && !data31.includes(500), 'OOB 31 fixtures are filtered');

  const phase1 = paintLive(paintRoP5Insight, insightSelectFrame((frame) => {
    frame.vmView.chainPhase = 1;
  }));
  const phase1Data = seenData(phase1.seen, 31);
  assert.ok(phase1Data.includes(13), 'phase 1 angel 31:13');
  assert.ok(!phase1Data.includes(12) && !phase1Data.includes(14), 'phase 1 angel is exclusive');
  assertSingleInsightPhase(phase1Data, 1, 'select phase 1');

  const phase2 = paintLive(paintRoP5Insight, insightSelectFrame((frame) => {
    frame.vmView.chainPhase = 2;
  }));
  const phase2Data = seenData(phase2.seen, 31);
  assert.ok(phase2Data.includes(13), 'phase 2 right angel stays 31:13 in S2');
  assert.ok(!phase2Data.includes(12) && !phase2Data.includes(14), 'phase 2 angel is exclusive');
  assertSingleInsightPhase(phase2Data, 2, 'select phase 2');

  const verdict = paintLive(paintRoP5Insight, insightSelectFrame((frame) => {
    frame.vmView.stage = 'verdict';
    frame.vmView.state = 4;
    frame.vmView.verdict = true;
    frame.vmView.phase = 'wait-tap';
  }));
  const verdictData = seenData(verdict.seen, 31);
  assert.ok(verdictData.includes(15), 'correct verdict waits on angel 31:15');
  assert.ok(verdictData.every((dataIdx) => dataIdx >= 0 && dataIdx < 108),
    'verdict burst stays in-bounds');

  const moved = paintLive(paintRoP5Insight, insightSelectFrame((frame) => {
    frame.vmView.leftCursor = 1;
    frame.vmView.rightCursor = 2;
    frame.vmView.right = [{ text: '오른쪽 거울' }, '오른쪽 시계', { label: '오른쪽 편지' }];
  }));
  assert.deepEqual(digitDraws(moved, 657, 0, 12), [0, 2, 0, 3, 0, 3, 0, 3],
    'moved cursors recount L/R counters (02/03 + 03/03)');
  const movedTexts = textList(moved.texts);
  assert.ok(movedTexts.includes('왼쪽 그림자'), 'live left current keyword at cursor 1');
  assert.ok(movedTexts.includes('오른쪽 편지'), 'live right current object keyword at cursor 2');

  const candle = paintLive(paintRoP5Insight, insightSelectFrame((frame) => {
    frame.vmView.stage = 'candle';
    frame.vmView.state = 5;
    frame.vmView.animFrame = 5;
  }));
  const candleData = seenData(candle.seen, 31);
  assert.ok(candleData.includes(6), 'extinguishing candle uses 31:6');
  assert.equal(candleData.filter((dataIdx) => dataIdx === 7).length, 2,
    'the remaining two unlit candles stay on 31:7');

  const headless = paintHeadless(paintRoP5Insight, insightSelectFrame());
  assert.ok(headless.painted > 0, 'headless fallback still paints');
  assertNoNavy(headless.fills);
});

test('wave3-investigation 7b: Insight title paints the full strip only with a start text [w6a-insight]', () => {
  const withText = paintLive(paintRoP5Insight, insightSelectFrame((frame) => {
    frame.vmView.stage = 'title';
    frame.vmView.state = 0;
    frame.vmView.text = '단서';
    frame.spriteOps = [];
  }));
  const data67 = seenData(withText.seen, 67);
  assert.ok(data67.includes(6), 'title strip 67:6 painted with text');
  assert.ok(data67.includes(0), 'title hairline 67:0 painted with text');
  assert.ok(data67.includes(3), 'title plate 67:3 painted with text');
  assert.ok(seenData(withText.seen, 31).includes(22), '31:22 top tile painted with text');
  assert.ok(textList(withText.texts).includes('단서'), 'start text painted');

  const bare = paintLive(paintRoP5Insight, insightSelectFrame((frame) => {
    frame.vmView.stage = 'title';
    frame.vmView.state = 0;
    delete frame.vmView.text;
    delete frame.body;
    frame.spriteOps = [];
  }));
  assert.deepEqual(seenData(bare.seen, 67), [], 'bare shown form paints no 67 title strip');
  assert.ok(!seenData(bare.seen, 31).includes(22), 'bare shown form paints no 31:22 top tile');

  // [w6a-insight] Plus/Insight answer no tap during the select intro.
  const introView = createRoP5InsightView({
    stage: 'select', left: ['L0'], right: ['R0'],
  });
  const inView = Object.freeze({ ...introView, phase: 'in' });
  const plusTap = roP5InsightActivate(inView, { panel: 'pnlPlusBut' });
  assert.equal(plusTap.view.stage, 'select', 'Plus tap during select-in keeps select stage');
  assert.ok(!plusTap.fx.some((fx) => fx.type === 'sound'), 'Plus tap during select-in emits no sound');
});

test('wave3-investigation 8: Inquiry character face/name rects match ELF GameEvSpInquiry', () => {
  const frame = inquiryAnswerFrame((liveFrame) => {
    liveFrame.vmView.oppImgSet = 278;
    liveFrame.vmView.mainImgSet = 279;
  });
  const seen = [];
  const rec = recordingCtx();
  const events = [];
  const baseTranslate = rec.ctx.translate;
  const baseScale = rec.ctx.scale;
  const baseDrawImage = rec.ctx.drawImage;
  rec.ctx.translate = (...args) => {
    events.push({ type: 'translate', args });
    baseTranslate(...args);
  };
  rec.ctx.scale = (...args) => {
    events.push({ type: 'scale', args });
    baseScale(...args);
  };
  rec.ctx.drawImage = (...args) => {
    events.push({ type: 'drawImage', args });
    baseDrawImage(...args);
  };
  const painted = paintRoP5Inquiry(rec.ctx, frame, PLAN, recordingAssets(seen));
  assert.ok(painted > 0, 'live paint produces ops');

  const oppFace = focusedDraws(rec, 278, 0);
  const oppName = focusedDraws(rec, 278, 1);
  const mainFace = focusedDraws(rec, 279, 0);
  const mainName = focusedDraws(rec, 279, 1);
  assert.equal(oppFace.length, 1, '278:0 drawn once');
  assert.equal(oppName.length, 1, '278:1 drawn once');
  assert.equal(mainFace.length, 1, '279:0 drawn once');
  assert.equal(mainName.length, 1, '279:1 drawn once');
  assert.deepEqual(oppFace[0].slice(5, 9), [-17, 0, 160, 72],
    '278:0 face strip at pnlLFace (-17, 0, 160, 72), unflipped');
  assert.deepEqual(oppName[0].slice(5, 9), [0, 0, 65, 140],
    '278:1 vertical name at pnlLName (0, 0, 65, 140), unflipped');
  assert.deepEqual(mainFace[0].slice(5, 9), [0, 0, 160, 72],
    '279:0 flipped face strip draws at the flipped origin');
  assert.deepEqual(mainName[0].slice(5, 9), [895, 0, 65, 140],
    '279:1 vertical name at pnlRName (895, 0, 65, 140), unflipped');

  const mainFaceIdx = events.findIndex((event) => event.type === 'drawImage'
    && event.args[0]?.setNo === 279 && event.args[0]?.imgNo === 0);
  assert.ok(mainFaceIdx >= 2, '279:0 draw event located');
  assert.deepEqual(events[mainFaceIdx - 2], { type: 'translate', args: [977, 0] },
    '279:0 flip translates to x+w (817+160)');
  assert.deepEqual(events[mainFaceIdx - 1], { type: 'scale', args: [-1, 1] },
    '279:0 is mirrored (flipX), placing it at (817, 0, 160, 72)');

  for (const [setNo, imgNo] of [[278, 0], [278, 1], [279, 1]]) {
    const idx = events.findIndex((event) => event.type === 'drawImage'
      && event.args[0]?.setNo === setNo && event.args[0]?.imgNo === imgNo);
    assert.ok(idx >= 0, `${setNo}:${imgNo} draw event located`);
    assert.notDeepEqual(events[idx - 1], { type: 'scale', args: [-1, 1] },
      `${setNo}:${imgNo} is not flipped`);
  }

  const charDraws = rec.draws.filter((args) => args[0]?.setNo === 278 || args[0]?.setNo === 279);
  assert.equal(charDraws.length, 4, 'exactly the four character images draw');
  // The valid 201:20..24 face/prop slot ops paint (HUD active) alongside
  // the 278/279 character images; the character blits themselves never
  // land in the property rects (asserted below).
  for (const dataIdx of [20, 21, 22, 23, 24]) {
    assert.ok(seenData(seen, 201).includes(dataIdx),
      `face/prop slot op 201:${dataIdx} paints`);
  }
  for (const args of charDraws) {
    assert.notDeepEqual(args.slice(5, 9), [341, 41, 96, 53],
      'nothing draws into pnlLProperty (341, 41, 96, 53)');
    assert.notDeepEqual(args.slice(5, 9), [520, 41, 96, 53],
      'nothing draws into pnlRProperty (520, 41, 96, 53)');
  }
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
