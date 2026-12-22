// Wave 4 Job 8: Pack 5 graphics and staging parity regression suite.
// Pins the ELF 0xAABBGGRR colour words, the cflUi repeat-mode machine,
// logo/title/route staging, cutscene/FX/camera staging, and the popup,
// collection, extra, inquiry and minigame paint contracts landed across
// Waves 1-4. Pure JS, deterministic, recording-context based.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseRoP5Tables } from '../../../src/packs/rop5/core/tables.js';
import {
  createRop5CameraSpotlight, rop5CameraSpotlightDone, rop5CameraSpotlightOn, stepRop5CameraSpotlight,
} from '../../../src/packs/rop5/core/field-state.js';
import {
  createRoP5DialLock, roP5DialPlan, roP5DialSurface, ROP5_DIAL_FORM_PLATES,
} from '../../../src/packs/rop5/core/minigames/dial.js';
import {
  ROP5_ROLL_STATE, rop5RollFormPlates,
} from '../../../src/packs/rop5/core/minigames/roll.js';
import {
  rop5ApplyScreenFxEvent, rop5CreateEffState, rop5CreateScreenFx, rop5DeleteEffSlots,
  rop5StepEffState, rop5StepMapName, rop5StepScreenFx,
} from '../../../src/packs/rop5/host/boot.js';
import { stepRoP5PlayVisualAnims } from '../../../src/packs/rop5/host/boot-play-core.js';
import { createRoP5LogoState, ROP5_LOGO_DURATIONS } from '../../../src/packs/rop5/host/logo-state.js';
import { roP5AnchoredLayout } from '../../../src/packs/rop5/core/coords.js';
import {
  planRoP5BgEffectOps, ROP5_CURSOR_SPRITE_SET, stepRoP5CursorAnim, stepRoP5DoorAnim,
} from '../../../src/packs/rop5/render/field.js';
import { ROP5_FORM_HYDRATION, ROP5_FORM_REQUIRED_SETS } from '../../../src/packs/rop5/render/form-paint.js';
import { planRoP5BigGoalOps, planRoP5Scene, planSmallGoalOps } from '../../../src/packs/rop5/render/scene.js';
import { rop5TitleVersionDrawCall } from '../../../src/packs/rop5/render/surface.js';
import {
  createRoP5Backlog, roP5BacklogGeometry, roP5BacklogView,
  ROP5_BACKLOG_APPEAR_TICKS, ROP5_BACKLOG_SPRITE_DATA, stepRoP5Backlog,
} from '../../../src/packs/rop5/ui/backlog.js';
import { CFL_UI_EVENT, drawCflUiForm } from '../../../src/packs/rop5/ui/cfl-ui/index.js';
import {
  createCflUiCollectionForm, createCflUiExtraForm, createCflUiIntroForm,
  createCflUiOptionsForm, createCflUiPopupForm, createCflUiRouteMapForm,
  createCflUiTitleForm,
} from '../../../src/packs/rop5/ui/cfl-ui/forms/index.js';
import { ROP5_FORM43_HYDRATION } from '../../../src/packs/rop5/ui/cfl-ui/forms/routemap-form.js';
import {
  createCflUiBackLogForm, createCflUiInquiryForm, createCflUiInsightForm,
  createCflUiItemInfoPopupForm, createCflUiWorldMapForm,
} from '../../../src/packs/rop5/ui/cfl-ui/ingame/index.js';
import {
  ROP5_NAME_COLORS, ROP5_NAME_CSS_COLORS, resolveRoP5NameColors,
} from '../../../src/packs/rop5/ui/dialogue.js';
import { createRop5FormTree } from '../../../src/packs/rop5/ui/form-tree.js';
import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';
import {
  createRoP5Inquiry, roP5InquiryDamage, roP5InquirySetAnswers, roP5InquiryTick,
  rop5InquiryFormView, ROP5_INQUIRY_NATIVE,
} from '../../../src/packs/rop5/ui/inquiry.js';
import {
  buildRouteNodes, offlineFreshProgress, rop5RouteScrollMetrics, routeNodeRows,
  ROP5_COLLECTION_COUNTS, ROP5_COLLECTION_TAB_KEYS,
} from '../../../src/packs/rop5/ui/screens.js';
import {
  ROP5_FORM_TITLE_B, ROP5_FORM_TITLE_S, ROP5_TITLE_BUTTON_GROUPS,
  ROP5_TITLE_SPRITE_GROUPS, ROP5_WIRING_TABLES, wiringForForm,
} from '../../../src/packs/rop5/ui/wiring.js';
import { referencePackEntry } from '../../helpers/rop5-reference-pack.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const PLAN = Object.freeze({ viewW: 960, viewH: 640 });
const srcCache = new Map();

function readSrc(rel) {
  if (!srcCache.has(rel)) srcCache.set(rel, fs.readFileSync(path.join(ROOT, rel), 'utf8'));
  return srcCache.get(rel);
}

/** ELF 0xAABBGGRR (ABGR) word to CSS: low byte is R, then G, then B. */
function abgrToCss(word) {
  const parts = [word & 0xff, (word >>> 8) & 0xff, (word >>> 16) & 0xff];
  return `#${parts.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function recordingCtx() {
  const fills = [];
  const texts = [];
  const draws = [];
  const rects = [];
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
    globalCompositeOperation: 'source-over',
    lineJoin: '',
    lineCap: '',
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    rotate: noop,
    setTransform: noop,
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    beginPath: noop,
    rect(x, y, w, h) {
      rects.push({ x, y, w, h });
    },
    clip: noop,
    moveTo: noop,
    lineTo: noop,
    closePath: noop,
    fill: noop,
    stroke: noop,
    arc: noop,
    fillRect(x, y, w, h) {
      fills.push({ x, y, w, h, style: this.fillStyle, alpha: this.globalAlpha });
    },
    strokeRect: noop,
    fillText(text, x, y) {
      texts.push({
        kind: 'fill', text: String(text), x, y, style: this.fillStyle, font: this.font,
      });
    },
    strokeText(text, x, y) {
      texts.push({
        kind: 'stroke', text: String(text), x, y, style: this.strokeStyle, font: this.font,
      });
    },
    measureText(text) {
      return { width: Array.from(String(text)).length * 9 };
    },
    drawImage(...args) {
      draws.push({ args, alpha: this.globalAlpha });
    },
    createLinearGradient: () => ({ addColorStop: noop }),
  };
  return { ctx, fills, texts, draws, rects };
}

function recordingAssets(seen, opts = {}) {
  const imageW = opts.imageW ?? 80;
  const imageH = opts.imageH ?? 120;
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
    spriteImage: (setNo, idx) => ({ setNo, idx, w: 8, h: 8 }),
    imageSize: () => ({ w: 8, h: 8 }),
    imageAt(setNo, imgNo) {
      seen.push({ type: 'imageAt', setNo, imgNo });
      return { w: imageW, h: imageH, drawable: { setNo, imgNo } };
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
  return seen.filter((e) => e.type === 'data' && e.setNo === setNo).map((e) => e.dataIdx);
}

function textEntry(rec, text, kind) {
  return rec.texts.find((e) => e.text === text && (kind === undefined || e.kind === kind)) ?? null;
}

function formBlob(formId) {
  return new Uint8Array(fs.readFileSync(path.join(
    ROOT, 'public', 'assets5', 'blobs', 'gameui.png', `1_${formId - 1}.bin`,
  )));
}

function geometryOf(formId) {
  const form = parseRoP5Form(formBlob(formId), { formIndex: formId - 1 });
  const rects = roP5AnchoredLayout(form, 960, 640);
  return { form, layout: { rects, reg: form.regOrder.map((c) => rects.get(c)) } };
}

/* ---------------- 1. ABGR colour parity ---------------- */

test('parity-abgr: every pinned ELF word decodes to its CSS colour', () => {
  const pairs = [
    [0xffc1fff6, '#f6ffc1'], [0xff096561, '#616509'],
    [0xff33a3a8, '#a8a333'], [0xff012c2e, '#2e2c01'],
    [0xff00b4ff, '#ffb400'], [0xff000239, '#390200'],
    [0xffb2bdad, '#adbdb2'], [0xffeeefed, '#edefee'],
    [0xff004576, '#764500'], [0xff14b5e3, '#e3b514'],
    [0xff748790, '#908774'], [0xff182535, '#352518'],
    [0xff0074eb, '#eb7400'],
  ];
  for (const [word, css] of pairs) assert.equal(abgrToCss(word), css, `0x${word.toString(16)}`);
});

test('parity-options: row and ID/version texts paint ABGR colours, ID centred', () => {
  const rec = recordingCtx();
  const trace = [];
  const form = parseRoP5Form(formBlob(14), { formIndex: 13 });
  const adapter = createCflUiOptionsForm(form, {
    surface: { width: PLAN.viewW, height: PLAN.viewH },
    initialOptions: { vib: true, memberNo: '123', version: '1.0.0' },
  });
  drawCflUiForm(rec.ctx, adapter.form, null, { traceSink: (op) => trace.push(op) });
  assert.ok(trace.length > 0);
  const rowFill = textEntry(rec, '진동', 'fill');
  const rowStroke = textEntry(rec, '진동', 'stroke');
  assert.equal(rowFill.style, '#f6ffc1', 'row fill 0xffc1fff6');
  assert.equal(rowStroke.style, '#616509', 'row outline 0xff096561');
  const idFill = textEntry(rec, '카카오 회원번호 : 123', 'fill');
  const idStroke = textEntry(rec, '카카오 회원번호 : 123', 'stroke');
  assert.equal(idFill.style, '#a8a333', 'ID fill 0xff33a3a8');
  assert.equal(idStroke.style, '#2e2c01', 'ID outline 0xff012c2e');
  assert.ok(idFill.x > 400, 'IDVersionText centred in its 266..855 panel, not left pinned');
  // Native Form 14 row titles are right-aligned (align = 20 -> RIGHT|VCENTRE):
  // the 200..424 panel's right edge is x === 424, before the 448 left-arrow.
  // The painter records the left origin under this stub's metrics
  // (2 chars * 9 + 1 Slot 0 letterSpacing = 19), so x === 405 ends at 424.
  assert.equal(rowFill.x, 405, 'row title right aligned: left origin under stub metrics');
  assert.equal(rowFill.x + rec.ctx.measureText('진동').width + 1, 424, 'row title ends at x === 424, clearing the 448 arrow');
});

test('parity-mapname: upper text is gold #ffb400 on #390200 at CalcAlphaValue 10*c', () => {
  const view = {
    viewW: 960,
    viewH: 640,
    mapName: {
      active: true, name: '회색도시', subName: '사건 현장', state: 1, counter: 2, tick: 0,
    },
  };
  const plan = planRoP5Scene(view);
  const upper = plan.ops.find((op) => op.role === 'mapname-upper-text');
  assert.ok(upper, 'upper mapname text op planned');
  assert.equal(upper.fill, '#ffb400');
  assert.equal(upper.outline, '#390200');
  assert.equal(upper.alpha, 30, 'state 1 alpha (2+1)*10');
});

test('parity-title: version call paints #adbdb2 fill on #edefee outline', () => {
  const call = rop5TitleVersionDrawCall(23, { x: 10, y: 5, w: 940, h: 32 }, null);
  assert.equal(call.fill, '#adbdb2');
  assert.equal(call.outline, '#edefee');
  assert.equal(call.align, 'center');
  const form53 = parseRoP5Form(formBlob(53), { formIndex: 52 });
  const adapter = createCflUiTitleForm(form53, { surface: { width: 960, height: 640 }, versionText: call.text });
  const rec = recordingCtx();
  drawCflUiForm(rec.ctx, adapter.form, { spriteSet: () => null, spriteImage: () => null, imageAt: () => null });
  const fill = textEntry(rec, call.text, 'fill');
  assert.ok(fill, 'title version text painted via cfl-ui title-form');
  assert.equal(fill.style, '#adbdb2');
  assert.equal(textEntry(rec, call.text, 'stroke').style, '#edefee');
});

test('parity-intro44: summary renders wrapped lines in #b8b8b8 on #000000 via cfl-ui intro-form', () => {
  const form44 = parseRoP5Form(formBlob(44), { formIndex: 43 });
  const word = '가나다라마바사아자차카타파하가나다라마바사아자차카타파하';
  const summary = [word, word, word].join(' ');
  const adapter = createCflUiIntroForm(form44, {
    surface: { width: 960, height: 640 },
    summaryText: summary,
    completionPct: 0,
    animatePanels: false,
  });
  const rec = recordingCtx();
  drawCflUiForm(rec.ctx, adapter.form, { spriteSet: () => null, spriteImage: () => null, imageAt: () => null });
  const summaryFills = rec.texts.filter((e) => e.kind === 'fill' && e.style === '#b8b8b8');
  assert.ok(summaryFills.length >= 2, `wrapped summary lines painted (got ${summaryFills.length})`);
  const summaryStrokes = rec.texts.filter((e) => e.kind === 'stroke' && e.style === '#000000');
  assert.ok(summaryStrokes.length >= summaryFills.length, 'summary black outline painted');
  assert.equal(textEntry(rec, '0%', 'fill')?.style, '#ffffff', 'completion badge white fill');
});

test('parity-nametag: protagonist gold vs NPC grey from the ABGR words', () => {
  assert.equal(ROP5_NAME_COLORS.main.fill, 0xff14b5e3);
  assert.equal(ROP5_NAME_COLORS.other.fill, 0xff748790);
  assert.equal(ROP5_NAME_COLORS.other.outline, 0xff182535);
  assert.deepEqual({ ...ROP5_NAME_CSS_COLORS.main }, { fill: '#e3b514', outline: '#000000' });
  assert.deepEqual({ ...ROP5_NAME_CSS_COLORS.other }, { fill: '#908774', outline: '#352518' });
  assert.equal(resolveRoP5NameColors(1).palette, 'main');
  assert.equal(resolveRoP5NameColors(1).fill, '#e3b514');
  assert.equal(resolveRoP5NameColors(2).palette, 'other');
  assert.equal(resolveRoP5NameColors(2).outline, '#352518');
  assert.equal(resolveRoP5NameColors(101, { mainCharId: 1 }).palette, 'main', 'id mod 100 lane');
});

test('parity-worldmap: selected pin label paints #eb7400, others white', () => {
  const rec = recordingCtx();
  const trace = [];
  const form = parseRoP5Form(formBlob(35), { formIndex: 34 });
  const adapter = createCflUiWorldMapForm(form, {
    surface: { width: PLAN.viewW, height: PLAN.viewH },
    entries: [
      { panel: 'loc0', label: '선택지', x: 100, y: 100 },
      { panel: 'loc1', label: '타지역', x: 300, y: 100 },
    ],
    selected: 0,
    camX: 0,
    camY: 0,
  });
  drawCflUiForm(rec.ctx, adapter.form, null, { traceSink: (op) => trace.push(op) });
  assert.ok(trace.length > 0);
  assert.equal(textEntry(rec, '선택지', 'fill').style, '#eb7400');
  assert.equal(textEntry(rec, '타지역', 'fill').style, '#ffffff');
});

test('parity-inquiry: verdictFlash is 0xff271748 with R27 G17 B48 lanes', () => {
  assert.equal(ROP5_INQUIRY_NATIVE.verdictFlash, 0xff271748);
  const v = ROP5_INQUIRY_NATIVE.verdictFlash;
  assert.deepEqual([(v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff], [0x27, 0x17, 0x48]);
  const formView = rop5InquiryFormView(null, { flash: 9, gauges: [3, 4], stage: 'answer' });
  assert.equal(formView.backAlpha.color, 0xff271748);
  assert.deepEqual(
    [formView.backAlpha.r, formView.backAlpha.g, formView.backAlpha.b],
    [0x27, 0x17, 0x48],
  );
  assert.equal(formView.backAlpha.alpha, 9);
});

/* ---------------- 2. cflUi repeat modes ---------------- */

function treeForMode(mode) {
  const control = {
    kind: 3,
    idWord: (mode << 24) | 0x1,
    x: 0,
    y: 0,
    w: 10,
    h: 10,
    children: [],
    tail: { spriteSetId: 9, spriteIndex: 0 },
  };
  const form = {
    formId: 90,
    header: { idWord: 0, x: 0, y: 0, w: 960, h: 640 },
    children: [control],
    regOrder: [control],
  };
  const tree = createRop5FormTree(form, { surface: { width: 960, height: 640 } });
  return { tree, node: tree.nodeByReg(0), ends: [] };
}

const THREE_CUTS = {
  cuts: [{ frame: 0, duration: 0 }, { frame: 0, duration: 0 }, { frame: 0, duration: 0 }],
  cutCount: 3,
};

function stepTree(tree, node, ends, times) {
  const cuts = [];
  for (let i = 0; i < times; i += 1) {
    tree.stepAnimations(() => THREE_CUTS, null, (n, m) => ends.push([n === node, m]));
    cuts.push(node.anim.cutIdx);
  }
  return cuts;
}

test('parity-cflui: mode 0 loops continuously across wraps, no end callback', () => {
  const { tree, node, ends } = treeForMode(0);
  const cuts = stepTree(tree, node, ends, 10);
  assert.deepEqual(ends, []);
  assert.notEqual(node.anim.done, true);
  assert.ok(cuts.includes(0), 'wrapped back to cut 0');
  assert.ok(cuts.includes(2), 'reached the last cut before wrapping');
});

test('parity-cflui: mode 1 is one-shot, hides on end, fires onSpriteEnd(node, 1)', () => {
  const { tree, node, ends } = treeForMode(1);
  stepTree(tree, node, ends, 8);
  assert.deepEqual(ends, [[true, 1]]);
  assert.equal(node.anim.done, true);
  assert.equal(node.anim.cutIdx, 2, 'holds the last cut index in the anim record');
  assert.equal(node.effectiveVisible, false, 'node hidden on end');
  assert.equal(tree.collectVisibleSprites().length, 0, 'hidden node leaves no sprite op');
});

test('parity-cflui: mode 2 is one-shot, holds last cut done, fires onSpriteEnd(node, 2)', () => {
  const { tree, node, ends } = treeForMode(2);
  stepTree(tree, node, ends, 10);
  assert.deepEqual(ends, [[true, 2]], 'end fires exactly once');
  assert.equal(node.anim.done, true);
  assert.equal(node.anim.cutIdx, 2, 'held on the last cut');
  assert.equal(node.effectiveVisible, true, 'mode 2 stays visible');
});

/* ---------------- 3. Logo / Title / Route staging ---------------- */

function stepLogo(state, times) {
  let snap = state.snapshot();
  for (let i = 0; i < times; i += 1) snap = state.step();
  return snap;
}

test('parity-logo: strict-greater durations total 138 frames, fade frame 20 is 100pct', () => {
  assert.deepEqual([...ROP5_LOGO_DURATIONS], [40, 75, 20]);
  const state = createRoP5LogoState();
  let snap = stepLogo(state, 40);
  assert.deepEqual([snap.substate, snap.frame], [0, 40], 'frame 40 still renders, strict >');
  snap = state.step();
  assert.deepEqual(
    [snap.substate, snap.frame, snap.spriteFrame],
    [1, 0, 0],
    'spriteFrame resets on Substate 1 entry',
  );
  snap = stepLogo(state, 75);
  assert.deepEqual(
    [snap.substate, snap.frame, snap.spriteFrame],
    [1, 75, 75],
    'spriteFrame advances continuously through Substate 1',
  );
  snap = state.step();
  assert.deepEqual(
    [snap.substate, snap.frame, snap.spriteFrame],
    [2, 0, 76],
    'cursor carries into Substate 2 (one NextCut per drawn frame)',
  );
  snap = stepLogo(state, 20);
  assert.deepEqual(
    [snap.substate, snap.frame, snap.fadeAlphaPct, snap.spriteFrame],
    [2, 20, 100, 96],
    'frame 20 is the full black fade frame',
  );
  snap = state.step();
  assert.deepEqual([snap.substate, snap.done, snap.spriteFrame], [3, true, 0]);
  const counter = createRoP5LogoState();
  let frames = 0;
  while (!counter.snapshot().done) {
    counter.step();
    frames += 1;
  }
  assert.equal(frames, 138, '41 + 76 + 21 inclusive rendered frames');
});

test('parity-title-groups: G0..G6 regs and 776 button datas for Forms 53/54', () => {
  const groups = ROP5_TITLE_SPRITE_GROUPS;
  assert.deepEqual(
    [groups.G0.idle, groups.G0.appear, groups.G0.disappear], [0, 1, 2],
  );
  assert.deepEqual(
    [groups.G3.idle, groups.G3.appear, groups.G3.disappear], [9, 10, 11],
  );
  assert.deepEqual(
    [groups.G4.idle, groups.G4.appear, groups.G4.disappear, groups.G4.pressed],
    [13, 14, 15, 16],
  );
  assert.deepEqual(
    [groups.G5.idle, groups.G5.appear, groups.G5.disappear, groups.G5.pressed],
    [18, 19, 20, 21],
  );
  assert.deepEqual(
    [groups.G6.idle, groups.G6.appear, groups.G6.disappear], [24, 25, 26],
  );
  const big = ROP5_TITLE_BUTTON_GROUPS[ROP5_FORM_TITLE_B];
  assert.equal(big.kakao.setNo, 776);
  assert.deepEqual([...big.kakao.dataIdxs], [3, 4, 5, 6], 'Form 53 Kakao 776:3..6');
  assert.deepEqual([...big.guest.dataIdxs], [7, 8, 9, 10], 'Form 53 Guest 776:7..10');
  const small = ROP5_TITLE_BUTTON_GROUPS[ROP5_FORM_TITLE_S];
  assert.deepEqual([...small.kakao.dataIdxs], [15, 16, 17, 18], 'Form 54 Kakao 776:15..18');
  assert.deepEqual([...small.guest.dataIdxs], [19, 20, 21, 22], 'Form 54 Guest 776:19..22');
  const controls = Array.from({ length: 30 }, () => ({ kind: 8, children: [] }));
  const { wiring } = wiringForForm({ formId: 53, regOrder: controls });
  const kakao = wiring.get(controls[28]);
  assert.deepEqual(
    [kakao.idleReg, kakao.appearReg, kakao.disappearReg, kakao.pressedReg],
    [13, 14, 15, 16],
  );
  assert.deepEqual(
    kakao.pressedSprites.map((s) => [s.set, s.data]),
    [[776, 3], [776, 4], [776, 5], [776, 6]],
  );
  assert.ok(ROP5_WIRING_TABLES.has(54), 'Form 54 wiring table present');
});

function realRouteRows() {
  const tables = parseRoP5Tables(referencePackEntry('xlsx.png'));
  const completion = { '-1': 0 };
  for (let i = 0; i < 25; i += 1) completion[i] = 0;
  const route = buildRouteNodes(tables, offlineFreshProgress({ curChapter: 0, completion }));
  return routeNodeRows(route, 960, 640);
}

test('parity-route-nodes: real tables emit 26 rows, 21 playable plus 5 part dividers', () => {
  const rows = realRouteRows();
  assert.equal(rows.length, 26);
  const playable = rows.filter((r) => r.clickable === true);
  assert.equal(playable.length, 21, '16 mains plus 5 kind-3 nodes');
  const parts = rows.filter((r) => r.nodeKind === 0);
  assert.equal(parts.length, 5);
  for (const part of parts) {
    assert.equal(part.clickable, false, 'part divider never clickable');
    assert.equal(part.playable, false);
  }
  assert.deepEqual(parts.slice(0, 4).map((p) => p.partIdx), [0, 1, 2, 3], 'the four part bands');
});

test('parity-route-hydration: hidden-at-rest 1047:0 omitted from FORM43 sprites', () => {
  const pairs = ROP5_FORM43_HYDRATION.sprites.map((s) => `${s.set}:${s.data}`);
  assert.ok(!pairs.includes('1047:0'));
  assert.ok(pairs.includes('470:0'));
  assert.ok(pairs.includes('460:37'));
});

function smallRouteAdapterOpts(extra = {}) {
  const main = {
    kind: 1, row: 0, index: 0, chapter: 0, parent: null, state: 0, playable: true,
    completion: 50, numeral: '제 1막', title: '메인', partIdx: 0, faceIdx: 0,
    layout: { x: 0, y: 0 },
  };
  const rows = routeNodeRows({ nodes: [main], vector: [main] }, 960, 640);
  return {
    surface: { width: 960, height: 640 },
    nodes: rows,
    routeViewport: { x: 148, y: 62, w: 812, h: 448 },
    scrollMax: 100,
    scrollX: 0,
    ...extra,
  };
}

test('parity-route-clip: 812-wide timeline clip starts at viewport.x and extends to viewW', () => {
  const form43 = parseRoP5Form(formBlob(43), { formIndex: 42 });
  const rec = recordingCtx();
  const seen = [];
  const adapter = createCflUiRouteMapForm(form43, smallRouteAdapterOpts());
  drawCflUiForm(rec.ctx, adapter.form, recordingAssets(seen));
  assert.ok(rec.draws.length > 0);
  const clip = rec.rects.find((r) => r.x === 148 && r.y === 62);
  assert.ok(clip, 'timeline clip rect recorded');
  assert.equal(clip.x + clip.w, 960, 'right visual edge reaches the surface width');
  assert.equal(clip.x, 148, 'left edge stays at viewport.x');
});

test('parity-route-scroll: 1407 scrollbar honours scrollAlpha override at y=627', () => {
  const form43 = parseRoP5Form(formBlob(43), { formIndex: 42 });
  const rec = recordingCtx();
  const seen = [];
  const adapter = createCflUiRouteMapForm(form43, smallRouteAdapterOpts({ scrollAlpha: 37 }));
  drawCflUiForm(rec.ctx, adapter.form, recordingAssets(seen));
  const pill = rec.draws.find((d) => d.args[0]?.setNo === 1407 && d.alpha === 0.37);
  assert.ok(pill, '1407:0 pill drawn at 37 percent alpha');
  assert.equal(pill.args[2], 627, 'pill sits on the viewH-13 track line');
  const metrics = rop5RouteScrollMetrics(9, 960, 640, {
    scrollAlpha: 250, tapBurst: { nodeIndex: 2, cutIdx: 99 },
  });
  assert.equal(metrics.scrollAlpha, 100, 'scrollAlpha clamps to 100');
  assert.equal(metrics.tapBurst.cutIdx, 14, 'tap burst cut clamps to 14');
  const neg = rop5RouteScrollMetrics(9, 960, 640, {
    scrollAlpha: -5, tapBurst: { nodeIndex: 2, cutIdx: -3 },
  });
  assert.equal(neg.scrollAlpha, 0);
  assert.equal(neg.tapBurst.cutIdx, 0);
});

test('parity-route-tapburst: matching node paints the 463:57 burst sprite', () => {
  const form43 = parseRoP5Form(formBlob(43), { formIndex: 42 });
  const rec = recordingCtx();
  const seen = [];
  const adapter = createCflUiRouteMapForm(form43, smallRouteAdapterOpts({ tapBurst: { nodeIndex: 0, cutIdx: 5 } }));
  drawCflUiForm(rec.ctx, adapter.form, recordingAssets(seen));
  assert.ok(seenData(seen, 463).includes(57), '463:57 burst data resolved');
});

/* ---------------- 4. Cutscene / FX / camera staging ---------------- */

test('parity-mapname-hold: state 1 holds 43 ticks, alpha steps by 10*c', () => {
  assert.match(readSrc('src/packs/rop5/host/boot.js'), /ROP5_MAPNAME_HOLD_TICKS\s*=\s*43/);
  let mn = { active: true, name: '맵', state: 0, counter: 0, tick: 0, alpha: 0 };
  mn = rop5StepMapName(mn);
  assert.deepEqual([mn.state, mn.counter, mn.alpha], [0, 1, 20], 'appear alpha (1+1)*10');
  mn = { active: true, name: '맵', state: 1, counter: 0, tick: 0, alpha: 0 };
  for (let i = 0; i < 42; i += 1) mn = rop5StepMapName(mn);
  assert.equal(mn.state, 1, 'still holding after 42 steps');
  assert.equal(mn.counter, 42);
  mn = rop5StepMapName(mn);
  assert.equal(mn.state, 2, '43rd hold tick closes state 1');
});

test('parity-deleff: op191 deletes slots 0..2 by id while preserving fixSlots', () => {
  const effState = rop5CreateEffState();
  const fixed = { id: 7, setNo: 9, motNo: 0 };
  const slot = (id) => ({
    id, setNo: 1, motNo: 0, loop: 1, alpha: 100, cutIdx: 0, tick: 0, done: false,
  });
  effState.slots = [slot(7), slot(8), slot(7)];
  effState.fixSlots = [fixed, null, null];
  rop5DeleteEffSlots(effState, { args: [7, 0] });
  assert.deepEqual(effState.slots.map((s) => (s ? s.id : null)), [null, 8, null]);
  assert.equal(effState.fixSlots[0], fixed, 'fixed slot untouched by op191 on slots');
});

test('parity-eff-fade: a multi-cut eff sprite disables fade and snaps to opaque', () => {
  const effState = rop5CreateEffState();
  effState.slots[0] = {
    slot: 0, id: 1, setNo: 5, motNo: 0, loop: 1, x: 0, y: 0,
    fade: 10, fadeState: 1, fadeDir: 'in', fadeStep: 5, ticksLeft: 3,
    alpha: 10, cutIdx: 0, tick: 0, done: false,
  };
  const mount = { cutData: () => ({ cuts: [{ duration: 0 }, { duration: 0 }], cutCount: 2 }) };
  rop5StepEffState(effState, mount);
  assert.equal(effState.slots[0].alpha, 100);
  assert.equal(effState.slots[0].fadeState, 0, 'fade disabled for multi-cut data');
  assert.equal(effState.slots[0].fadeDir, null);
});

test('parity-smallgoal: SET_10 checkbox 8 while checking, 7 held and faded', () => {
  const toast = {
    text: '목표 달성', cleared: true, phase: 'slide', phaseTick: 0, tick: 0,
    x: 100, startX: 100, targetX: 16,
  };
  const rt = { smallGoalToasts: [toast], hudState: {} };
  for (let i = 0; i < 5; i += 1) stepRoP5PlayVisualAnims(rt);
  assert.equal(toast.phase, 'check');
  assert.equal(toast.checkboxDataIdx, 8, '10-cut checkmark animation data');
  let ops = planSmallGoalOps({ smallGoals: [toast] });
  assert.equal(ops[0].checkbox.setNo, 10);
  assert.equal(ops[0].checkboxDataIdx, 8);
  for (let i = 0; i < 10; i += 1) stepRoP5PlayVisualAnims(rt);
  assert.equal(toast.phase, 'hold');
  assert.equal(toast.checkboxDataIdx, 7, 'static checked hold data');
  assert.equal(toast.checked, true);
  ops = planSmallGoalOps({ smallGoals: [toast] });
  assert.equal(ops[0].checkboxDataIdx, 7);
  for (let i = 0; i < 45; i += 1) stepRoP5PlayVisualAnims(rt);
  assert.equal(toast.phase, 'fade');
  assert.equal(toast.checkboxDataIdx, 7, 'cleared fade state keeps the checked plate');
});

test('parity-camera: durCur 0 holds current indefinitely and reports done', () => {
  let s = createRop5CameraSpotlight();
  s = rop5CameraSpotlightOn(s, { target: 5, speed: 1, durCur: 0, durOut: 2 });
  s = stepRop5CameraSpotlight(s);
  assert.equal(s.state, 'current');
  assert.equal(rop5CameraSpotlightDone(s), true, 'current with durCur 0 polls done');
  for (let i = 0; i < 20; i += 1) s = stepRop5CameraSpotlight(s);
  assert.equal(s.state, 'current', 'zero hold duration never auto-focuses out');
});

test('parity-camera-timed: durCur above 0 waits out the hold, then idles done', () => {
  let s = createRop5CameraSpotlight();
  s = rop5CameraSpotlightOn(s, { target: 5, speed: 1, durCur: 2, durOut: 1 });
  s = stepRop5CameraSpotlight(s);
  assert.equal(s.state, 'current');
  assert.equal(rop5CameraSpotlightDone(s), false, 'timed hold is not done');
  s = stepRop5CameraSpotlight(s);
  s = stepRop5CameraSpotlight(s);
  assert.equal(s.state, 'focusOut', 'hold expiry enters focusOut');
  assert.equal(rop5CameraSpotlightDone(s), false);
  s = stepRop5CameraSpotlight(s);
  s = stepRop5CameraSpotlight(s);
  assert.deepEqual([s.state, rop5CameraSpotlightDone(s)], ['idle', true]);
});

test('parity-screenfx-plan: oldFilm SET_200, frame overlay, fire 1035:0, vignette 775:0', () => {
  const view = {
    viewW: 960,
    viewH: 640,
    slm: true,
    screenfx: {
      oldFilm: { active: true, state: 'hold', cutIdx: 2, tick: 3 },
      frame: { active: true, state: 'in', h: 18, alpha: 100 },
      fire: { active: true, cutIdx: 1 },
      vignette: { active: true, cutIdx: 0 },
    },
  };
  const plan = planRoP5Scene(view);
  const sprites = plan.ops.filter((op) => op.kind === 'sprite' && op.sprite);
  assert.ok(sprites.some((op) => op.sprite.setNo === 200 && op.sprite.dataIdx === 0), 'SET_200 hold');
  assert.ok(sprites.some((op) => op.sprite.setNo === 1035 && op.sprite.dataIdx === 0), 'fire 1035:0');
  assert.ok(sprites.some((op) => op.sprite.setNo === 775 && op.sprite.dataIdx === 0), 'vignette 775:0');
  const frameOp = plan.ops.find((op) => op.kind === 'screenfx-overlay' && op.mode === 'frame');
  assert.ok(frameOp, 'frame overlay op planned');
  assert.equal(frameOp.fx.h, 18);
});

test('parity-screenfx-step: frame grows 3px per tick to 60, oldFilm advances cuts', () => {
  let sfx = rop5CreateScreenFx();
  sfx = rop5ApplyScreenFxEvent(sfx, { name: 'EnableFrame', args: [1] });
  assert.equal(sfx.frame.h, 0);
  sfx = rop5StepScreenFx(sfx, {});
  assert.equal(sfx.frame.h, 3);
  for (let i = 0; i < 19; i += 1) sfx = rop5StepScreenFx(sfx, {});
  assert.deepEqual([sfx.frame.state, sfx.frame.h], ['hold', 60]);
  sfx = rop5ApplyScreenFxEvent(sfx, { name: 'EnableOldFilm', args: [1] });
  assert.deepEqual([sfx.oldFilm.state, sfx.oldFilm.cutIdx], ['in', 0]);
  sfx = rop5StepScreenFx(sfx, {});
  assert.equal(sfx.oldFilm.cutIdx, 1, 'oldFilm NextCut advances one cut per tick');
  sfx = rop5ApplyScreenFxEvent(sfx, { name: 'SetFireEffectEnable', args: [1], enabled: true });
  sfx = rop5ApplyScreenFxEvent(sfx, { name: 'SetVignettingEffectEnable', args: [1], enabled: true });
  sfx = rop5StepScreenFx(sfx, {});
  assert.equal(sfx.fire.cutIdx, 1);
  assert.equal(sfx.vignette.tick, 1);
});

test('parity-biggoal: band, divider and label sit at 208, 276 and 253', () => {
  const ops = planRoP5BigGoalOps({ active: true, state: 1, text: '목표' }, 960, 640);
  assert.deepEqual(ops.map((op) => [op.role, op.x, op.y]), [
    ['biggoal-bg', -159, 208],
    ['biggoal-divider', 204, 276],
    ['biggoal-label', 459, 253],
  ]);
});

test('parity-door-cursor: door SET_6 runs 8 then 7 then 9, cursor SET_69 wraps', () => {
  let door = { door: true, doorOpen: true, doorAnim: null };
  const seen = new Set();
  for (let i = 0; i < 14; i += 1) {
    door = stepRoP5DoorAnim(door);
    seen.add(door.doorAnim.dataIdx);
  }
  assert.deepEqual([...seen].sort((a, b) => a - b), [7, 8], 'appear 8 flows into loop 7');
  const closing = stepRoP5DoorAnim({ ...door, doorOpen: false });
  assert.equal(closing.doorAnim.dataIdx, 9, 'closing switch enters disappear 9');
  assert.equal(ROP5_CURSOR_SPRITE_SET, 69);
  const cuts = { cuts: Array.from({ length: 4 }, () => ({ duration: 0 })), cutCount: 4 };
  let cursor = { spriteDataIdx: 0, anim: { dataIdx: 0, cutIdx: 0, tick: 0 } };
  const seq = [];
  for (let i = 0; i < 4; i += 1) {
    cursor = stepRoP5CursorAnim(cursor, cuts);
    seq.push([cursor.cutIdx, cursor.wrapped]);
  }
  assert.deepEqual(seq, [[1, false], [2, false], [3, false], [0, true]]);
});

test('parity-bgeffect: IdentifyScoop emits panes 0..3 at the quadrant anchors', () => {
  const ops = planRoP5BgEffectOps({ identifyScoop: { mode: 1, tick: 5 } }, 960, 640, null);
  assert.deepEqual(ops.map((op) => op.sprite.dataIdx), [0, 1, 2, 3]);
  assert.deepEqual(ops.map((op) => [op.x, op.y]), [[0, 320], [960, 320], [480, 320], [480, 320]]);
  assert.deepEqual(ops.map((op) => op.sprite.cutIdx), [5, 5, 5, 5]);
});

function backlogState(records) {
  const measure = (bytes) => Array.from(bytes).length * 10;
  return createRoP5Backlog({ records, surface: { width: 960, height: 640 }, measure }).state;
}

test('parity-backlog-staging: appear datas 15:1/4/7, flush back panel, reveal at title end', () => {
  assert.deepEqual({ ...ROP5_BACKLOG_APPEAR_TICKS }, { line: 9, deco: 25, title: 13 });
  assert.equal(ROP5_BACKLOG_SPRITE_DATA.line.appear, 1);
  assert.equal(ROP5_BACKLOG_SPRITE_DATA.deco.appear, 4);
  assert.equal(ROP5_BACKLOG_SPRITE_DATA.title.appear, 7);
  assert.equal(ROP5_BACKLOG_SPRITE_DATA.title.rest, 6);
  const geom = roP5BacklogGeometry(960, 640);
  assert.equal(geom.titlePanel.y, 602);
  assert.equal(geom.titlePanel.y + geom.titlePanel.h, 640, 'back button flush, no 2px crop');
  const form9 = createCflUiBackLogForm(parseRoP5Form(formBlob(9), { formIndex: 8 }), {
    surface: { width: 960, height: 640 },
  });
  const titleRestClip = form9.form.controlByReg(13).clip;
  assert.equal(titleRestClip[1] + titleRestClip[3], 640, 'cfl-ui title sprite clip flush at 640');
  const state = backlogState([{ speaker: 1, text: '안녕' }]);
  const at0 = roP5BacklogView(state, 0);
  assert.deepEqual(at0.sprites.map((s) => s.dataIdx), [1, 4, 7], 'appear cuts at tick 0');
  for (let i = 0; i < 9; i += 1) stepRoP5Backlog(state);
  assert.equal(state.artState.line.mode, 'rest', 'line appear ends at tick 9');
  assert.equal(state.artState.title.mode, 'appear', 'title still appearing');
  for (let i = 0; i < 4; i += 1) stepRoP5Backlog(state);
  assert.equal(state.artState.title.mode, 'rest', 'title appear ends at tick 13');
  assert.equal(state.areaShown, true, 'area and back reveal with the title end');
  assert.equal(state.backShown, true);
});

test('parity-backlog-thumb: thumb animation steps at least 4px toward its target', () => {
  const records = Array.from({ length: 30 }, (_, i) => ({ speaker: 1, text: `line ${i}` }));
  const state = backlogState(records);
  assert.equal(state.scrollbarShown, true);
  state.firstLine = 3;
  state.pxPerLine = 3.33;
  state.thumbY = 0;
  state.lineChanged = true;
  stepRoP5Backlog(state);
  assert.equal(state.thumbY, 4, 'floor-4 step toward target 10, not diff>>2 equals 2');
});

/* ---------------- 5a. Popups ---------------- */

test('parity-popup-hydration: Form 28 SET_85 plus 1022, Form 29 SET_86 plus 1022', () => {
  const pairs28 = ROP5_FORM_HYDRATION[28].sprites.map((s) => `${s.set}:${s.data}`);
  assert.deepEqual(pairs28, ['85:3', '85:0', '85:6', '1022:0']);
  const pairs29 = ROP5_FORM_HYDRATION[29].sprites.map((s) => `${s.set}:${s.data}`);
  assert.deepEqual(pairs29, ['86:3', '86:0', '86:6', '1022:0']);
  assert.ok(pairs28.includes('85:3'), 'SET_85 rest band');
  assert.ok(ROP5_FORM_REQUIRED_SETS[28].includes(85) && ROP5_FORM_REQUIRED_SETS[28].includes(1022));
  assert.ok(ROP5_FORM_REQUIRED_SETS[29].includes(86) && ROP5_FORM_REQUIRED_SETS[29].includes(1022));
});

function drawItemInfoPopup(formId) {
  const adapter = createCflUiItemInfoPopupForm(parseRoP5Form(formBlob(formId), { formIndex: formId - 1 }), {
    surface: { width: PLAN.viewW, height: PLAN.viewH },
    title: '획득',
    desc: '설명 문장',
  });
  const initial = drawAdapter(adapter);
  fireSpriteEnds(adapter.form);
  const settled = drawAdapter(adapter);
  return { adapter, initial, settled };
}

test('parity-popup-info: forms 28 and 29 paint their badge triples and 1022 skip', () => {
  const a = drawItemInfoPopup(28);
  assert.ok(a.settled.trace.length > 0);
  for (const data of [4, 1, 7]) assert.ok(seenData(a.initial.seen, 85).includes(data), `appear 85:${data}`);
  assert.ok(seenData(a.initial.seen, 1022).includes(0), 'Form 28 skip starts idle 1022:0');
  for (const data of [3, 0, 6]) {
    assert.ok(seenData(a.settled.seen, 85).includes(data), `85:${data}`);
    assert.ok(a.settled.trace.some((op) => op.kind === 'sprite' && op.setNo === 85 && op.dataIdx === data));
  }
  assert.ok(seenData(a.settled.seen, 1022).includes(0));
  assert.equal(textEntry(a.settled, '획득', 'fill').style, '#ecba22');
  assert.equal(textEntry(a.settled, '설명 문장', 'fill').style, '#eb7410');

  const b = drawItemInfoPopup(29);
  assert.ok(b.settled.trace.length > 0);
  for (const data of [4, 1, 7]) assert.ok(seenData(b.initial.seen, 86).includes(data), `appear 86:${data}`);
  assert.ok(seenData(b.initial.seen, 1022).includes(2), 'Form 29 skip starts in appear 1022:2');
  for (const data of [3, 0, 6]) {
    assert.ok(seenData(b.settled.seen, 86).includes(data), `86:${data}`);
    assert.ok(b.settled.trace.some((op) => op.kind === 'sprite' && op.setNo === 86 && op.dataIdx === data));
  }
  assert.ok(seenData(b.settled.seen, 1022).includes(0));
  assert.equal(textEntry(b.settled, '획득', 'fill').style, '#eb7410');
  assert.equal(textEntry(b.settled, '설명 문장', 'fill').style, '#ecba22');
});

function popup59(opts) {
  const adapter = createCflUiPopupForm(parseRoP5Form(formBlob(59), { formIndex: 58 }), {
    surface: { width: PLAN.viewW, height: PLAN.viewH },
    ...opts,
  });
  const drawn = drawAdapter(adapter);
  return { adapter, ...drawn, datas906: [...new Set(seenData(drawn.seen, 906))] };
}

test('parity-popup59: two-button rest plates, ok single plate, notice hides plates', () => {
  // Note: `createCflUiPopupForm` hydrates `906:0/7/3` across `yesno`/`ok`/`notice`
  // modes and always keeps close X reg 4 (`906:7`) visible; it does not yet
  // expose `onlyText` close-X suppression or `CostToken` (`906:29`/`906:20`).
  assert.ok(ROP5_FORM_HYDRATION[59].sprites.some((s) => s.set === 906 && s.data === 0));
  assert.ok(ROP5_FORM_HYDRATION[59].sprites.some((s) => s.set === 906 && s.data === 7));
  assert.ok(ROP5_FORM_REQUIRED_SETS[59].includes(906));

  const two = popup59({ bodyText: '질문', mode: 'yesno' });
  const tree906 = collectControlSpriteIndices(two.adapter.form, 906);
  for (const idx of [0, 3, 7, 20, 29]) assert.ok(tree906.includes(idx), `1_58.bin carries 906:${idx}`);
  assert.ok(two.datas906.includes(0) && two.datas906.includes(7) && two.datas906.includes(3), 'card, close X, rest plates');
  assert.equal(two.adapter.form.controlByReg(9).isHidden(), false, 'left rest plate visible');
  assert.equal(two.adapter.form.controlByReg(15).isHidden(), false, 'right rest plate visible');
  assert.equal(two.adapter.form.controlByReg(21).isHidden(), true, 'center rest plate hidden in yesno');
  assert.ok(!two.datas906.includes(29) && !two.datas906.includes(20), 'no token art without a cost');
  assert.equal(textEntry(two, '예', 'fill').style, '#ffd598');
  assert.equal(textEntry(two, '아니오', 'fill').style, '#ffd598');
  assert.equal(textEntry(two, '질문', 'fill').style, '#ffffff');

  const ok = popup59({ bodyText: '공지', mode: 'ok', yesLabel: '확인' });
  assert.ok(ok.datas906.includes(0) && ok.datas906.includes(3), 'single rest plate 906:3');
  assert.equal(ok.adapter.form.controlByReg(9).isHidden(), true, 'left rest plate hidden in ok');
  assert.equal(ok.adapter.form.controlByReg(15).isHidden(), true, 'right rest plate hidden in ok');
  assert.equal(ok.adapter.form.controlByReg(21).isHidden(), false, 'center rest plate visible in ok');
  assert.equal(textEntry(ok, '확인', 'fill').style, '#98d5ff');
  assert.equal(textEntry(ok, '공지', 'fill').style, '#ffffff');

  const notice = popup59({ bodyText: '공지', mode: 'notice' });
  assert.ok(notice.datas906.includes(0) && notice.datas906.includes(7));
  assert.ok(!notice.datas906.includes(3), 'notice hides all button rest plates');
  assert.equal(textEntry(notice, '공지', 'fill').style, '#ffffff');
});

/* ---------------- 5b. Collection ---------------- */

function collectionAdapter(formId, opts = {}) {
  return createCflUiCollectionForm(parseRoP5Form(formBlob(formId), { formIndex: formId - 1 }), {
    surface: { width: PLAN.viewW, height: PLAN.viewH },
    ...opts,
  });
}

/**
 * Recorded 9-arg `drawImage` digit blits for one set/imgNo at one dest Y.
 * @param {any[]} draws recorded draws @param {number} setNo @param {number} imgNo
 * @param {number} y dest Y @returns {any[]} matching draws
 */
function digitBlits(draws, setNo, imgNo, y) {
  return draws.filter((d) => d.args.length === 9 && d.args[0]?.setNo === setNo
    && d.args[0]?.imgNo === imgNo && d.args[6] === y);
}

test('parity-collection-counts: four tabs, 550 total, no synthetic fifth profile tab', () => {
  assert.deepEqual([...ROP5_COLLECTION_TAB_KEYS], ['character', 'case', 'location', 'misc']);
  assert.equal(ROP5_COLLECTION_COUNTS.TOTAL, 550);
  const sum = ROP5_COLLECTION_COUNTS[0] + ROP5_COLLECTION_COUNTS[1]
    + ROP5_COLLECTION_COUNTS[2] + ROP5_COLLECTION_COUNTS[3];
  assert.equal(sum, 550);
  const pairs12 = ROP5_FORM_HYDRATION[12].sprites.map((s) => `${s.set}:${s.data}`);
  assert.ok(pairs12.includes('17:23') && pairs12.includes('17:15'), 'Form 12 hydration bank');
  for (const setNo of [17, 19, 21, 30, 263, 1127, 1128, 1130]) {
    assert.ok(ROP5_FORM_REQUIRED_SETS[12].includes(setNo), `Form 12 required set ${setNo}`);
  }
  const rail = collectionAdapter(58, { tabCounts: [1, 12, 100, 0], activeTab: 0 });
  const tree19 = collectControlSpriteIndices(rail.form, 19);
  assert.ok(!tree19.includes(40) && !tree19.includes(44), 'no fifth synthetic tab face in 1_57.bin');
  const { seen, trace } = drawAdapter(rail);
  assert.ok(trace.length > 0);
  const tabDatas = [...new Set(seenData(seen, 19))];
  for (const data of [16, 19, 26, 33]) {
    assert.ok(tabDatas.includes(data), `tab face 19:${data} painted`);
  }
  assert.ok(!tabDatas.includes(40) && !tabDatas.includes(44), 'no fifth synthetic tab face');
});

test('parity-collection-intro: Form 55 landing shows label and 0pct side by side', () => {
  const intro = collectionAdapter(55, { unlocked: 0, total: 550 });
  const { texts, seen, trace } = drawAdapter(intro);
  assert.ok(trace.length > 0);
  const label = textEntry({ texts }, '총 컬렉션 달성도', 'fill');
  const value = textEntry({ texts }, '0% (0/550)', 'fill');
  assert.ok(label, 'achievement label painted');
  assert.ok(value, 'zero progress counter painted');
  assert.ok(Math.abs(label.y - value.y) <= 12, 'label and counter share the landing row');
  assert.ok(value.x > label.x, 'counter sits to the right of the label');
  const idxOf = (list, setNo, dataIdx) => list.findIndex(
    (e) => e.type === 'data' && e.setNo === setNo && e.dataIdx === dataIdx,
  );
  assert.ok(idxOf(seen, 1127, 0) > idxOf(seen, 17, 15), 'intro plate paints after the 17:15 rail');
  const rail = drawAdapter(collectionAdapter(58, { tabCounts: [0, 0, 0, 0], activeTab: 0 }));
  const lastRail = rail.seen.map((e, i) => (e.type === 'data' && e.setNo === 19 ? i : -1))
    .reduce((a, b) => Math.max(a, b), -1);
  assert.ok(idxOf(rail.seen, 263, 0) > lastRail, 'close X 263:0 paints after the Form 58 tab rail');
});

test('parity-collection-char: locked slots are 276 silhouettes and the bio never leaks', () => {
  const adapter = collectionAdapter(56, {
    viewMode: '2card',
    selectedCharIndex: 0,
    characters: [
      { name: '해금인물', unlocked: true },
      { name: '???', unlocked: false },
    ],
    cards: [{
      title: '비밀제목',
      description: '비밀설명',
      job: '비밀직업',
      unlocked: false,
    }],
    notesUnlocked: 0,
    notesTotal: 1,
  });
  const { texts, seen, trace } = drawAdapter(adapter);
  const paintedText = texts.map((e) => e.text).join('|');
  assert.ok(paintedText.includes('???'), 'locked names mask as ???');
  assert.ok(paintedText.includes('??????'), 'locked note card text masks as ??????');
  assert.ok(!paintedText.includes('비밀'), 'locked title, description and bio never leak');
  assert.ok(
    seen.some((e) => e.type === 'imageAt' && e.setNo === 276 && e.imgNo === 1),
    'unselected slot uses silhouette imgSet 276',
  );
  const noteCard = trace.find((op) => op.kind === 'sprite' && op.role === 'noteCard' && op.setNo === 1128);
  assert.ok(noteCard, 'Form 56 noteCard 1128:0 trace op emitted');
  assert.deepEqual([noteCard.dataIdx, noteCard.x, noteCard.y], [0, 376, 134]);
  // Toggle lifecycle: hidden behind the bg appear leg (reg2), then the
  // 2-card fade-in 1128:6 (reg64), then idle 1128:5 (reg63). The old
  // expectation of 1128:6 at first draw skipped the bg leg entirely.
  assert.ok(!seenData(seen, 1128).includes(6), 'fade-in toggle not painted before the bg leg ends');
  assert.ok(!seenData(seen, 1128).includes(5), 'idle toggle not painted before the bg leg ends');
  adapter.form.controlByReg(2).fireEvent(CFL_UI_EVENT.SPRITE_END, {});
  const appearing = drawAdapter(adapter);
  assert.ok(seenData(appearing.seen, 1128).includes(6), 'Form 56 fade-in toggle 1128:6 painted after the bg leg');
  assert.ok(!seenData(appearing.seen, 1128).includes(5), 'idle 1128:5 not painted during fade-in');
  adapter.form.controlByReg(64).fireEvent(CFL_UI_EVENT.SPRITE_END, {});
  const settled = drawAdapter(adapter);
  assert.ok(seenData(settled.seen, 1128).includes(5), 'Form 56 settled toggle 1128:5 painted');
  assert.ok(!seenData(settled.seen, 1128).includes(6), 'fade-in 1128:6 hidden at idle');
});

test('parity-collection-other: derived folder totals keep 104 whole, four 21:6/10 arrows', () => {
  const items = Array.from({ length: 104 }, () => ({
    title: '항목', description: '설명', unlocked: true,
  }));
  const folders = [
    { title: '가폴더', unlocked: 52, total: 52 },
    { title: '나폴더', unlocked: 52, total: 52 },
  ];
  const initialAdapter = collectionAdapter(57, { activeTab: 1, folders, folderStart: 0, rows: items });
  fireSpriteEnds(initialAdapter.form);
  const { draws, seen, trace } = drawAdapter(initialAdapter);
  const counterBlits = digitBlits(draws, 18, 19, 608);
  assert.equal(digitBlits(draws, 18, 19, 609).length, 0, 'no SET18:19 blits at the old offscreen y609');
  const totalBlits = counterBlits.filter((d) => d.args[5] >= 912);
  assert.deepEqual(totalBlits.map((d) => d.args[5]), [916, 928, 940], 'list total 104 centres in its right clip');
  assert.deepEqual(
    totalBlits.map((d) => [d.args[6], d.args[7], d.args[8]]),
    [[608, 17, 22], [608, 17, 22], [608, 17, 22]],
    'list total blits render at the measured 17x22 glyph size',
  );
  assert.deepEqual(totalBlits.map((d) => Math.round(d.args[1] / 8)), [1, 0, 4], 'list total 104 never truncates to 04');
  assert.deepEqual(
    totalBlits.map((d) => [d.args[2], d.args[3], d.args[4]]),
    [[0, 8, 120], [0, 8, 120], [0, 8, 120]],
    'source crop still derives from the mock sheet width/height',
  );
  const unlockedBlits = counterBlits.filter((d) => d.args[5] < 912);
  assert.deepEqual(unlockedBlits.map((d) => d.args[5]), [859, 871, 883], 'derived list unlocked 104 centres in the left clip');
  assert.deepEqual(unlockedBlits.map((d) => Math.round(d.args[1] / 8)), [1, 0, 4]);
  const totalOp = trace.find((op) => op.kind === 'number' && op.role === 'listTotal');
  assert.deepEqual(
    [totalOp?.value, totalOp?.digits, totalOp?.align, totalOp?.leadingZero, totalOp?.box],
    [104, 2, 2, false, [974, 616, 44, 22]],
    'listTotal trace metadata and flags stay unchanged',
  );
  const arrows6 = seenData(seen, 21).filter((d) => d === 6).length;
  const arrows10 = seenData(seen, 21).filter((d) => d === 10).length;
  assert.ok(arrows6 === 0 && arrows10 >= 2, 'no UP arrows at scroll start 0, DOWN arrows paint');

  const scrolledAdapter = collectionAdapter(57, {
    activeTab: 1, folders, folderStart: 1, listPage: 1, rows: items,
  });
  fireSpriteEnds(scrolledAdapter.form);
  const scrolled = drawAdapter(scrolledAdapter);
  const scrolledArrows6 = seenData(scrolled.seen, 21).filter((d) => d === 6).length;
  const scrolledArrows10 = seenData(scrolled.seen, 21).filter((d) => d === 10).length;
  assert.ok(
    scrolledArrows6 >= 2 && scrolledArrows10 >= 2,
    'folder and list UP arrows paint when scrolled',
  );
});

test('parity-collection-digits: SET18 rows/counters/folders and SET32 badges centre on measured blits', () => {
  const items137 = Array.from({ length: 137 }, () => ({
    title: '항목', description: '설명', unlocked: true,
  }));
  const adapter57 = collectionAdapter(57, {
    activeTab: 1,
    folders: [{ title: '가폴더', unlocked: 48, total: 137 }],
    folderStart: 0,
    rows: items137,
    listUnlocked: 48,
    listTotal: 137,
  });
  fireSpriteEnds(adapter57.form);
  const draws57 = drawAdapter(adapter57).draws;
  const counters57 = digitBlits(draws57, 18, 19, 608);
  const unlocked57 = counters57.filter((d) => d.args[5] < 900);
  assert.deepEqual(unlocked57.map((d) => d.args[5]), [865, 877], 'listUnlocked 48 centres in the left clip at y608');
  assert.deepEqual(unlocked57.map((d) => Math.round(d.args[1] / 8)), [4, 8]);
  assert.deepEqual(unlocked57.map((d) => [d.args[7], d.args[8]]), [[17, 22], [17, 22]]);
  const total57 = counters57.filter((d) => d.args[5] >= 912);
  assert.deepEqual(total57.map((d) => d.args[5]), [916, 928, 940], 'listTotal 137 centres in the right clip, not offscreen');
  assert.deepEqual(total57.map((d) => Math.round(d.args[1] / 8)), [1, 3, 7]);
  assert.deepEqual(total57.map((d) => [d.args[7], d.args[8]]), [[17, 22], [17, 22], [17, 22]]);

  const rowBlits = digitBlits(draws57, 18, 19, 204);
  assert.deepEqual(
    rowBlits.map((d) => [d.args[5], d.args[6], d.args[7], d.args[8]]),
    [[423, 204, 17, 22], [435, 204, 17, 22]],
    'first Form 57 row number centres in [415,180,40,70]',
  );
  assert.deepEqual(rowBlits.map((d) => Math.round(d.args[1] / 8)), [0, 1]);

  const folderBlits = digitBlits(draws57, 18, 15, 282);
  assert.deepEqual(folderBlits.map((d) => d.args[5]), [241, 251, 273, 283, 293], 'folder counts right/left align at step 10');
  assert.deepEqual(folderBlits.map((d) => Math.round(d.args[1] / 8)), [4, 8, 1, 3, 7]);
  assert.deepEqual(
    folderBlits.map((d) => [d.args[6], d.args[7], d.args[8]]),
    [[282, 11, 15], [282, 11, 15], [282, 11, 15], [282, 11, 15], [282, 11, 15]],
  );

  const adapter56 = collectionAdapter(56, {
    viewMode: '2card',
    selectedCharIndex: 0,
    characters: [{ name: '인물', unlocked: true }],
    cards: [{ title: '제목', description: '설명', unlocked: true }],
    notesUnlocked: 12,
    notesTotal: 15,
  });
  const draws56 = drawAdapter(adapter56).draws;
  const notesBlits = digitBlits(draws56, 18, 19, 608);
  const notesUnlockedBlits = notesBlits.filter((d) => d.args[5] < 842);
  assert.deepEqual(notesUnlockedBlits.map((d) => d.args[5]), [800, 812], 'notesUnlocked 12 centres in the left clip');
  assert.deepEqual(notesUnlockedBlits.map((d) => Math.round(d.args[1] / 8)), [1, 2]);
  const notesTotalBlits = notesBlits.filter((d) => d.args[5] >= 842);
  assert.deepEqual(notesTotalBlits.map((d) => d.args[5]), [847, 859], 'notesTotal 15 centres in the right clip');
  assert.deepEqual(notesTotalBlits.map((d) => Math.round(d.args[1] / 8)), [1, 5]);

  const cardBlits = digitBlits(draws56, 18, 19, 334);
  assert.deepEqual(
    cardBlits.map((d) => [d.args[5], d.args[6], d.args[7], d.args[8]]),
    [[862, 334, 17, 22], [874, 334, 17, 22]],
    'first Form 56 card index centres in [842,325,64,40]',
  );
  assert.deepEqual(cardBlits.map((d) => Math.round(d.args[1] / 8)), [0, 1]);

  adapter56.setState({ notesUnlocked: 5, notesTotal: 9 });
  const small = drawAdapter(adapter56);
  const smallUnlocked = digitBlits(small.draws, 18, 19, 608).filter((d) => d.args[5] < 842);
  assert.deepEqual(smallUnlocked.map((d) => d.args[5]), [800, 812], 'counter below ten still paints two glyphs');
  assert.deepEqual(smallUnlocked.map((d) => Math.round(d.args[1] / 8)), [0, 5]);
  const smallOp = small.trace.find((op) => op.kind === 'number' && op.role === 'notesUnlocked');
  assert.deepEqual(
    [smallOp?.value, smallOp?.digits, smallOp?.leadingZero],
    [5, 2, false],
    'two-glyph painting preserves the leadingZero trace flag',
  );

  const rail = collectionAdapter(58, { tabCounts: [0, 48, 0, 0], activeTab: 0 });
  const badgePanel = rail.form.controlByReg(26).rect;
  const badgeBlits = digitBlits(drawAdapter(rail).draws, 32, 1, badgePanel.y);
  const badgeX = badgePanel.x + Math.floor((badgePanel.w - 18) / 2);
  assert.deepEqual(
    badgeBlits.map((d) => [d.args[5], d.args[6], d.args[7], d.args[8]]),
    [[badgeX, badgePanel.y, 11, 16], [badgeX + 9, badgePanel.y, 11, 16]],
    'SET32:1 badge 48 centres inside its panel at advance 9',
  );
  assert.deepEqual(badgeBlits.map((d) => Math.round(d.args[1] / 8)), [4, 8]);
  assert.deepEqual(
    badgeBlits.map((d) => [d.args[2], d.args[3], d.args[4]]),
    [[0, 8, 120], [0, 8, 120]],
    'badge source crop still derives from the mock sheet width/height',
  );
});

/* ---------------- 5c. Extra ---------------- */

function extraAdapter(formId, opts = {}) {
  return createCflUiExtraForm(parseRoP5Form(formBlob(formId), { formIndex: formId - 1 }), {
    surface: { width: PLAN.viewW, height: PLAN.viewH },
    ...opts,
  });
}

test('parity-extra-hydration: subform banks name 466, 467, 469 and 468 art', () => {
  const pairs48 = ROP5_FORM_HYDRATION[48].sprites.map((s) => `${s.set}:${s.data}`);
  for (const pair of ['465:0', '465:43', '465:3', '465:7', '465:11', '465:15', '470:0', '22:23']) {
    assert.ok(pairs48.includes(pair), `Form 48 sprite ${pair}`);
  }
  for (const setNo of [22, 30, 263, 465, 466, 467, 468, 469, 470, 929]) {
    assert.ok(ROP5_FORM_REQUIRED_SETS[48].includes(setNo), `Form 48 required set ${setNo}`);
  }
  const f49 = extraAdapter(49);
  const f50 = extraAdapter(50);
  const f51 = extraAdapter(51);
  const f52 = extraAdapter(52);
  assert.ok(collectControlSpriteIndices(f49.form, 466).includes(0), 'Form 49 set 466:0');
  assert.ok(collectControlSpriteIndices(f49.form, 466).includes(9), 'Form 49 set 466:9');
  assert.ok(collectControlSpriteIndices(f50.form, 467).includes(0), 'Form 50 set 467:0');
  assert.ok(collectControlSpriteIndices(f51.form, 469).includes(0), 'Form 51 set 469:0');
  assert.ok(collectControlSpriteIndices(f52.form, 468).includes(6), 'Form 52 jukebox rest 468:6');
});

test('parity-extra48: hub 465 medallions and 507 counters match the 1_47 rects', () => {
  const geometry = geometryOf(48);
  const rectOf = new Map();
  const walk = (control) => {
    if (control.kind === 3 && control.tail?.spriteSetId === 465) {
      const key = control.tail.spriteIndex;
      if (!rectOf.has(key)) rectOf.set(key, geometry.layout.rects.get(control));
    }
    for (const child of control.children ?? []) walk(child);
  };
  for (const top of geometry.form.children) walk(top);
  const adapter = extraAdapter(48, {
    categoryCounts: [[1, 2], [1, 2], [1, 2], [1, 2]],
    unreadCounts: [1, 1, 1, 1],
  });
  const { draws, seen, trace } = drawAdapter(adapter, { imageW: 110, imageH: 21 });
  assert.ok(trace.length > 0);
  const draws465 = draws
    .filter((d) => d.args[0]?.setNo === 465)
    .map((d) => [d.args[1], d.args[2]]);
  // Native Form 48 tree-walk order for SET_465 (Unicorn extra_main_48).
  const expectedDatas = [31, 34, 37, 40, 3, 7, 11, 15, 19, 22, 25, 28, 0, 43];
  const expected = expectedDatas.map((data) => {
    const r = rectOf.get(data);
    return [r.x, r.y];
  });
  assert.deepEqual(draws465.slice(0, expectedDatas.length), expected, '465 faces land on their 1_47 rects');
  assert.deepEqual(seenData(seen, 465), expectedDatas, '465 sprites drawn in native Form 48 tree-walk order');
  assert.ok(seen.some((e) => e.type === 'imageAt' && e.setNo === 507 && e.imgNo === 13));
  assert.ok(seen.some((e) => e.type === 'imageAt' && e.setNo === 507 && e.imgNo === 14));
  const firstCounter = draws.find((d) => d.args[0]?.setNo === 507 && d.args[0]?.imgNo === 13);
  assert.deepEqual([firstCounter.args[5], firstCounter.args[6]], [252, 411], 'first 507 counter box');
  const slash = draws.find((d) => d.args[0]?.setNo === 507 && d.args[0]?.imgNo === 14);
  assert.deepEqual([slash.args[1], slash.args[2]], [274, 411], '507 slash after two digits');
});

test('parity-extra-routing: Forms 49 and 50 render 466 and 467 without hub medallions', () => {
  const f49 = drawAdapter(extraAdapter(49, {
    items: [{ id: 0, title: '항목0', description: '설명 문장', unlocked: true }],
    selectedIndex: 0,
  }), { imageW: 110, imageH: 21 });
  assert.ok(seenData(f49.seen, 466).includes(0), 'Form 49 header set 466');
  assert.ok(!seenData(f49.seen, 465).includes(3), 'hub medallions not painted on Form 49');
  assert.equal(textEntry(f49, '항목0', 'fill').style, '#01c2ee', 'unlocked detail title colour');
  const rowStyles = f49.texts.filter((e) => e.kind === 'fill' && e.text === '항목0').map((e) => e.style);
  assert.ok(rowStyles.includes('#01c2ee'), 'selected list row title colour');

  const f50 = drawAdapter(extraAdapter(50, {
    items: [{ id: 0, title: '항목1', description: '설명 문장', unlocked: true }],
    selectedIndex: 0,
  }), { imageW: 110, imageH: 21 });
  assert.ok(seenData(f50.seen, 467).includes(0), 'Form 50 header set 467');
});

test('parity-extra51: list mode renders 22:14 plate and keeps 929:0 stamp hidden at (678, 0)', () => {
  // Note: `createCflUiExtraForm` currently covers Form 51 list mode only;
  // it does not yet expose an `artworkFullscreen` toggle for `512:0` / `929:0`.
  const adapter = extraAdapter(51, {
    items: [{ id: 0, title: '항목2', description: '스토리', unlocked: true }],
    selectedIndex: 0,
  });
  const list = drawAdapter(adapter, { imageW: 110, imageH: 21 });
  assert.ok(seenData(list.seen, 469).includes(0), 'Form 51 header 469:0');
  assert.ok(seenData(list.seen, 22).includes(14), 'list mode keeps its 22:14 frame plate');
  assert.ok(!seenData(list.seen, 929).includes(0), 'list mode keeps 929:0 stamp hidden');
  const stamp = adapter.form.controlByReg(85);
  assert.equal(stamp.spriteSetId, 929);
  assert.equal(stamp.spriteIndex, 0);
  assert.deepEqual([stamp.rect.x, stamp.rect.y], [678, 0], 'stamp at the native corner');
  assert.equal(stamp.isHidden(), true);
});

test('parity-extra52: jukebox keeps 468:6 rest equalizer and highlights active row while playing', () => {
  // Note: `createCflUiExtraForm` currently leaves `468:7` (reg 84) hidden on
  // `playingIndex >= 0`, reflecting active playback on row icon `23:27` and
  // `#ffffff` row title colour instead.
  const base = {
    items: [{ id: 0, title: '항목3', description: 'BGM', unlocked: true }],
    selectedIndex: 0,
  };
  const rest = drawAdapter(extraAdapter(52, { ...base, playingIndex: -1 }), { imageW: 110, imageH: 21 });
  assert.ok(seenData(rest.seen, 468).includes(6), 'idle equalizer 468:6');
  assert.ok(!seenData(rest.seen, 468).includes(7));
  assert.ok(rest.seen.some((e) => e.type === 'imageAt' && e.setNo === 23 && e.imgNo === 29));
  assert.equal(textEntry(rest, '항목3', 'fill').style, '#01c2ee');

  const playAdapter = extraAdapter(52, { ...base, playingIndex: 0 });
  const eqPlay = playAdapter.form.controlByReg(84);
  assert.equal(eqPlay.spriteSetId, 468);
  assert.equal(eqPlay.spriteIndex, 7);
  assert.equal(eqPlay.isHidden(), true);
  const play = drawAdapter(playAdapter, { imageW: 110, imageH: 21 });
  assert.ok(seenData(play.seen, 468).includes(6), 'rest equalizer 468:6 stays visible');
  assert.ok(play.seen.some((e) => e.type === 'imageAt' && e.setNo === 23 && e.imgNo === 27));
  assert.equal(textEntry(play, '항목3', 'fill').style, '#ffffff');
});

/* ---------------- 5d. Inquiry / investigation ---------------- */

function startAnswerView(gauges) {
  const created = createRoP5Inquiry({ gauges, failScripts: { c: 11, d: 12 } });
  return roP5InquirySetAnswers(created, [1, 2, 3]);
}

function tickGauge(view, times) {
  let next = view;
  for (let i = 0; i < times; i += 1) next = roP5InquiryTick(next);
  return next;
}

test('parity-gauge: damage motions end on 0x12, heal motions end removed at -1', () => {
  assert.deepEqual([...ROP5_INQUIRY_NATIVE.gaugeMotion.damage], [0x1a, 0x19]);
  assert.deepEqual([...ROP5_INQUIRY_NATIVE.gaugeMotion.heal], [0x1c, 0x1b]);
  assert.equal(ROP5_INQUIRY_NATIVE.gaugeCellEnd[0x1a], 0x12);
  assert.equal(ROP5_INQUIRY_NATIVE.gaugeCellEnd[0x1c], -1);
  const dmg = roP5InquiryDamage(startAnswerView([5, 5]), 0, -1).view;
  assert.equal(dmg.gaugeMot.motion, 0x1a, 'side0 damage plays 201:26');
  assert.equal(dmg.gaugeMot.remain, 13);
  const dmgDone = tickGauge(dmg, 13);
  assert.equal(dmgDone.gaugeMot, null);
  assert.equal(dmgDone.gaugeCellMot[4], 0x12, 'damage cell settles on the depleted overlay');
  const heal = roP5InquiryDamage(startAnswerView([4, 4]), 1, 1).view;
  assert.equal(heal.gaugeMot.motion, 0x1b, 'side1 heal plays 201:27');
  assert.equal(heal.gaugeMot.remain, 8);
  const healDone = tickGauge(heal, 8);
  assert.equal(healDone.gaugeCellMot[14], -1, 'heal cell is removed on end');
});

function fireSpriteEnds(form) {
  const active = [];
  for (let i = 0; i < form.regOrder.length; i += 1) {
    const ctrl = form.controlByReg(i);
    if (ctrl && ctrl.kind === 3 && !ctrl.isHidden()) active.push(ctrl);
  }
  for (const ctrl of active) {
    ctrl.fireEvent(CFL_UI_EVENT.SPRITE_END, {
      sender: ctrl, form, eventId: CFL_UI_EVENT.SPRITE_END,
    });
  }
}

function collectControlSpriteIndices(form, setNo) {
  const indices = [];
  const walk = (ctrl) => {
    if (ctrl?.kind === 3 && ctrl.spriteSetId === setNo) indices.push(ctrl.spriteIndex);
    for (const child of ctrl?.children ?? []) walk(child);
  };
  for (const root of form.roots) walk(root);
  return indices;
}

function createInquiryAdapter(intu, extra = {}) {
  return createCflUiInquiryForm(parseRoP5Form(formBlob(31), { formIndex: 30 }), {
    surface: { width: PLAN.viewW, height: PLAN.viewH },
    phase: 'answer',
    statement: '범인이 누구인가?',
    timerMs: 45000,
    gauges: [7, 4],
    intu,
    answers: ['양태일이다', '박윤서다', '증거를 보여줘'],
    cursor: 1,
    ...extra,
  });
}

function drawAdapter(adapter, opts = {}) {
  const rec = recordingCtx();
  const seen = [];
  const trace = [];
  drawCflUiForm(rec.ctx, adapter.form, recordingAssets(seen, opts), {
    traceSink: (op) => trace.push(op),
  });
  return { ...rec, seen, trace };
}

test('parity-intu105: intu HUD gates reg 76 and never paints raw 105 text', () => {
  // Note: `createCflUiInquiryForm` currently toggles `REGS.intuNum` (reg 76)
  // and the `intuPlate`/`intuIcon`/`intuBadge` sprites, but has no DRAW handler
  // wired on reg 76 yet to emit `IMG_1183:9` / `IMG_1183:10` bitmap digits.
  const bigAdapter = createInquiryAdapter(105);
  const big = drawAdapter(bigAdapter, { imageW: 200, imageH: 27 });
  assert.ok(big.trace.length > 0);
  assert.equal(bigAdapter.form.controlByReg(76).isHidden(), false, 'intu 105 shows reg 76 intuNum');
  assert.equal(bigAdapter.form.controlByReg(60).isHidden(), false, 'intu 105 shows intuPlate appear');
  assert.equal(bigAdapter.form.controlByReg(64).isHidden(), false, 'intu 105 shows intuIcon appear');
  assert.equal(bigAdapter.form.controlByReg(74).isHidden(), false, 'intu 105 shows intuBadge appear');
  assert.ok(!big.texts.map((e) => e.text).includes('105'), 'the raw three digit string never paints as text');
  assert.ok(!big.trace.some((op) => op.kind === 'text' && op.text.includes('105')));

  const zeroAdapter = createInquiryAdapter(0);
  const zero = drawAdapter(zeroAdapter, { imageW: 200, imageH: 27 });
  assert.equal(zeroAdapter.form.controlByReg(76).isHidden(), true, 'intu 0 hides reg 76 intuNum');
  assert.equal(zeroAdapter.form.controlByReg(60).isHidden(), true, 'intu 0 hides intuPlate');
  assert.equal(zeroAdapter.form.controlByReg(64).isHidden(), true, 'intu 0 hides intuIcon');
  assert.equal(zeroAdapter.form.controlByReg(74).isHidden(), true, 'intu 0 hides intuBadge');
  assert.equal(
    zero.trace.filter((op) => op.setNo === 1183).length, 0, 'intu 0 draws nothing from 1183',
  );
  assert.equal(
    zero.draws.filter((d) => d.args[0]?.setNo === 1183).length, 0, 'intu 0 draws nothing from 1183',
  );

  const smallAdapter = createInquiryAdapter(12);
  const small = drawAdapter(smallAdapter, { imageW: 200, imageH: 27 });
  assert.equal(smallAdapter.form.controlByReg(76).isHidden(), false, 'intu 12 shows reg 76 intuNum');
  assert.ok(!small.texts.map((e) => e.text).includes('12'), 'raw intuition count never paints as text');
  assert.ok(!small.seen.some((e) => e.type === 'imageAt' && e.setNo === 1183 && e.imgNo === 10));
  assert.equal(
    small.trace.filter((op) => op.setNo === 1183 && op.imgNo === 10).length, 0,
    'intu 12 draws no trailing plus',
  );
});

test('parity-oob-inquiry: SET_201 data indices stay within 0..28', () => {
  const adapter = createInquiryAdapter(3);
  const treeIndices = collectControlSpriteIndices(adapter.form, 201);
  assert.ok(treeIndices.length > 0, 'Form 31 tree contains SET_201 sprites');
  assert.ok(
    treeIndices.every((d) => d >= 0 && d <= 28),
    `no out of range 201 data in Form 31 tree: ${treeIndices.join(',')}`,
  );
  const seenIndices = [];
  const traceIndices = [];
  for (const phase of ['start', 'answer', 'verdict', 'confirm']) {
    adapter.setState({ phase });
    for (let pass = 0; pass < 2; pass += 1) {
      const res = drawAdapter(adapter);
      seenIndices.push(...seenData(res.seen, 201));
      traceIndices.push(
        ...res.trace.filter((op) => op.kind === 'sprite' && op.setNo === 201).map((op) => op.dataIdx),
      );
      if (pass === 0) fireSpriteEnds(adapter.form);
    }
  }
  assert.ok(seenIndices.length > 0 && traceIndices.length > 0, 'SET_201 sprites rendered');
  assert.ok(seenIndices.includes(3), 'settled bottom bar 201:3 rendered');
  assert.ok(seenIndices.includes(14), 'settled quest plate 201:14 rendered');
  assert.ok(seenIndices.includes(18), 'gauge cell 201:18 rendered');
  assert.ok(seenIndices.every((d) => d >= 0 && d <= 28), `no out of range 201 data in ${seenIndices.join(',')}`);
  assert.ok(traceIndices.every((d) => d >= 0 && d <= 28), `no out of range 201 trace op in ${traceIndices.join(',')}`);
});

test('parity-oob-insight: SET_31 data indices stay below 108', () => {
  const adapter = createCflUiInsightForm(parseRoP5Form(formBlob(22), { formIndex: 21 }), {
    surface: { width: PLAN.viewW, height: PLAN.viewH },
    phase: 'select',
    prompt: '통찰 질문입니다',
    left: ['왼쪽 열쇠', '왼쪽 그림자', '왼쪽 발자국'],
    right: ['오른쪽 거울', '오른쪽 시계', '오른쪽 편지'],
    candles: 7,
  });
  const seenIndices = [];
  const traceIndices = [];
  for (const phase of ['intro', 'select', 'confirm', 'verdict', 'candle']) {
    adapter.setState({ phase, ...(phase === 'verdict' ? { verdict: true } : {}) });
    for (let pass = 0; pass < 2; pass += 1) {
      const res = drawAdapter(adapter);
      seenIndices.push(...seenData(res.seen, 31));
      traceIndices.push(
        ...res.trace.filter((op) => op.kind === 'sprite' && op.setNo === 31).map((op) => op.dataIdx),
      );
      if (pass === 0) fireSpriteEnds(adapter.form);
    }
  }
  assert.ok(seenIndices.length > 0 && traceIndices.length > 0, 'SET_31 sprites rendered');
  assert.ok(seenIndices.includes(89) && seenIndices.includes(92), 'settled answer plates 31:89/92 rendered');
  assert.ok(seenIndices.every((d) => d >= 0 && d < 108), `no out of range 31 data in ${seenIndices.join(',')}`);
  assert.ok(traceIndices.every((d) => d >= 0 && d < 108), `no out of range 31 trace op in ${traceIndices.join(',')}`);
});

/* ---------------- 5e. Minigames ---------------- */

test('parity-dial-zorder: frame under face under ring in the Form 42 plan', () => {
  assert.deepEqual(ROP5_DIAL_FORM_PLATES.map((p) => p.role), ['dial-frame', 'dial-ring']);
  const geometry = geometryOf(42);
  const dial = createRoP5DialLock(
    { targets: [1, 2, 3], successScript: 10, cancelScript: 11 },
    { geometry, cx: 481, cy: 351, radius: 155 },
  );
  const plan = roP5DialPlan(roP5DialSurface(dial));
  const idx = (role) => plan.ops.findIndex((op) => op.role === role);
  assert.ok(idx('dial-frame') >= 0 && idx('dial-face') >= 0 && idx('dial-ring') >= 0);
  assert.ok(idx('dial-frame') < idx('dial-face'), 'frame plate under the dial face');
  assert.ok(idx('dial-face') < idx('dial-ring'), 'ring plate over the dial face');
  const frame = plan.ops[idx('dial-frame')];
  assert.deepEqual([frame.sprite.setNo, frame.sprite.dataIdx, frame.x, frame.y], [459, 24, 257, 143]);
});

function rollSurface(state, ticks) {
  const mk = (dataIdx) => ({ kind: 3, tail: { spriteSetId: 458, spriteIndex: dataIdx }, children: [] });
  const c42 = mk(42);
  const c43 = mk(43);
  const rect = { x: -159, y: 87, w: 400, h: 200 };
  const rects = new Map([[c42, rect], [c43, rect]]);
  return { state, ticks, geometry: { form: { formId: 41, children: [c42, c43] }, layout: { rects } } };
}

test('parity-roll-plates: 458:42 and 458:43 opening plates are mutually exclusive', () => {
  const datasAt = (ticks) => rop5RollFormPlates(rollSurface(ROP5_ROLL_STATE.OPENING, ticks))
    .map((op) => op.sprite.dataIdx);
  assert.ok(datasAt(0).includes(43) && !datasAt(0).includes(42), 'intro ornament shows first');
  assert.ok(datasAt(8).includes(43) && !datasAt(8).includes(42), 'still intro at tick 8');
  assert.ok(datasAt(9).includes(42) && !datasAt(9).includes(43), 'static frame after the intro');
  assert.ok(datasAt(11).includes(42) && !datasAt(11).includes(43), 'static frame at tick 11');
  const play = rop5RollFormPlates(rollSurface(ROP5_ROLL_STATE.PLAY, 0))
    .map((op) => op.sprite.dataIdx);
  assert.ok(play.includes(42) && !play.includes(43), 'play state keeps only the static frame');
});

test('parity-backlog-paint: title sprite clips flush to y=640 with no crop', () => {
  const form = parseRoP5Form(formBlob(9), { formIndex: 8 });
  const adapter = createCflUiBackLogForm(form, {
    surface: { width: 960, height: 640 },
    entries: [{ speaker: 1, voice: -1, text: '기록' }],
    measure: (bytes) => Array.from(bytes).length * 10,
  });
  adapter.form.controlByReg(14).fireEvent(CFL_UI_EVENT.SPRITE_END, {});
  const rec = recordingCtx();
  const seen = [];
  const trace = [];
  drawCflUiForm(rec.ctx, adapter.form, recordingAssets(seen), { traceSink: (op) => trace.push(op) });
  assert.ok(trace.length > 0);
  const titleClip = rec.rects.find((r) => r.x === 393 && r.y === 602);
  assert.ok(titleClip, 'title panel clip recorded at 602');
  assert.equal(titleClip.y + titleClip.h, 640, 'clip bottom flush with the surface');
  const titleOp = trace.find((op) => op.kind === 'sprite' && op.setNo === 15 && op.dataIdx === 6);
  assert.ok(titleOp, 'title rest sprite 15:6 emitted');
  assert.deepEqual(titleOp.clip, [393, 602, 175, 38]);
  assert.equal(titleOp.clip[1] + titleOp.clip[3], 640, 'trace clip bottom flush at 640');
});
