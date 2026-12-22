// Regression coverage for native panel clips on verified CI text labels.
// Plans come from the real painters over the staged form blobs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { planRoP6CashShopMenu } from '../../../src/packs/rop6/render/cash-shop-painter.js';
import { popupPaintOps } from '../../../src/packs/rop6/render/popup-paint.js';
import { planRoP6PostboxMenu } from '../../../src/packs/rop6/render/post-box-painter.js';
import { planRoP6ShopMenu } from '../../../src/packs/rop6/render/shop-paint.js';
import { paintRop6CiOps, rop6PlanCiTextRun } from '../../../src/packs/rop6/render/play-overlay.js';
import { rop6PaintCommonPopArt } from '../../../src/packs/rop6/render/ui-art-host.js';
import { mountRoP6CashShopMenu } from '../../../src/packs/rop6/ui/cash-shop.js';
import { parseRoP6Form } from '../../../src/packs/rop6/ui/forms.js';
import { mountRoP6Popup, ROP6_POPUP_FORM_INDEX, showRoP6Popup, stepRoP6Popup } from '../../../src/packs/rop6/ui/popup.js';
import { mountRoP6PostboxMenu } from '../../../src/packs/rop6/ui/post-box.js';
import { mountRoP6ShopMenu } from '../../../src/packs/rop6/ui/shop.js';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const A6 = path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png');
const blob = (n) => new Uint8Array(fs.readFileSync(path.join(A6, `1_${n}.bin`)));
const INFO = new Uint8Array(fs.readFileSync(path.join(A6, '0.bin')));
const F26 = blob(25);
const F27 = blob(26);
const F30 = blob(29);
const F3 = blob(2);
const FORM3 = parseRoP6Form(F3, { formIndex: ROP6_POPUP_FORM_INDEX });
const POPUP_CANVAS = Object.freeze({ width: 1000, height: 600 });

function fakeCashTables() {
  const s7 = { index: 7, count: 157, stride: 4, rows: new Uint8Array(157 * 4) };
  new DataView(s7.rows.buffer).setUint32(78 * 4, 0, true);
  return { sheets: { SET_07: s7 }, pool: new TextEncoder().encode('%d개\0') };
}

function textOp(plan, name) {
  const op = plan.find((o) => o.op === 'text' && o.name === name);
  assert.ok(op, `missing text op ${name}`);
  return op;
}

function assertPanelClip(op, anchored) {
  assert.deepEqual(op.clip, anchored, `${op.name} clip stays anchored to the native panel rect`);
  assert.deepEqual(op.clip, op.rect, `${op.name} clip matches the emitted rect`);
  assert.notEqual(op.clip, op.rect, `${op.name} clip is a copy of the emitted rect`);
}

function recordingCtx(events) {
  const stack = [];
  let transform = [1, 0, 0, 1, 0, 0];
  let activeClip = null;
  let pendingRect = null;
  let restoreUnderflow = false;
  let fillStyle = '';
  let globalAlpha = 1;
  const copyClip = (clip) => (clip ? { ...clip } : null);
  return {
    get fillStyle() { return fillStyle; },
    set fillStyle(value) { fillStyle = value; },
    get globalAlpha() { return globalAlpha; },
    set globalAlpha(value) { globalAlpha = value; },
    get transform() { return [...transform]; },
    get activeClip() { return copyClip(activeClip); },
    get saveDepth() { return stack.length; },
    get restoreUnderflow() { return restoreUnderflow; },
    strokeStyle: '',
    lineWidth: 1,
    save() {
      stack.push({ transform: [...transform], clip: copyClip(activeClip), fillStyle, globalAlpha });
      events.push({ k: 'save' });
    },
    restore() {
      events.push({ k: 'restore' });
      const saved = stack.pop();
      if (!saved) {
        restoreUnderflow = true;
        return;
      }
      transform = [...saved.transform];
      activeClip = copyClip(saved.clip);
      fillStyle = saved.fillStyle;
      globalAlpha = saved.globalAlpha;
      pendingRect = null;
    },
    setTransform(a = 1, b = 0, c = 0, d = 1, e = 0, f = 0) {
      transform = [a, b, c, d, e, f];
    },
    beginPath() {
      pendingRect = null;
      events.push({ k: 'beginPath' });
    },
    rect(x, y, w, h) {
      pendingRect = { x, y, w, h };
      events.push({ k: 'rect', x, y, w, h });
    },
    clip() {
      events.push({ k: 'clip' });
      if (!pendingRect) return;
      const [a, b, c, d, e, f] = transform;
      const { x, y, w, h } = pendingRect;
      const corners = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]
        .map(([px, py]) => [a * px + c * py + e, b * px + d * py + f]);
      const xs = corners.map((p) => p[0]);
      const ys = corners.map((p) => p[1]);
      const device = {
        x: Math.trunc(Math.min(...xs)),
        y: Math.trunc(Math.min(...ys)),
        w: Math.trunc(Math.max(...xs) - Math.min(...xs)),
        h: Math.trunc(Math.max(...ys) - Math.min(...ys)),
      };
      if (!activeClip) {
        activeClip = device;
      } else {
        const nextX = Math.max(activeClip.x, device.x);
        const nextY = Math.max(activeClip.y, device.y);
        const endX = Math.min(activeClip.x + activeClip.w, device.x + device.w);
        const endY = Math.min(activeClip.y + activeClip.h, device.y + device.h);
        activeClip = { x: nextX, y: nextY, w: Math.max(0, endX - nextX), h: Math.max(0, endY - nextY) };
      }
      pendingRect = null;
    },
    fillRect() {},
    strokeRect() {},
  };
}

function assertPaintAppliesClip(op) {
  assert.deepEqual(rop6PlanCiTextRun(op).clip, op.clip, `${op.name} run carries the panel clip`);
  const events = [];
  paintRop6CiOps({
    ctx2d: recordingCtx(events),
    canvas: { width: 1280, height: 768 },
    ops: [op],
    hsKind: op.screen,
    paintVpfOp: () => false,
    drawText: (d) => { events.push({ k: 'text', text: d.text }); return { glyphs: 1 }; },
  });
  const clipAt = events.findIndex((e) => e.k === 'rect' && e.x === op.clip.x && e.y === op.clip.y && e.w === op.clip.w && e.h === op.clip.h);
  const textAt = events.findIndex((e) => e.k === 'text' && e.text === op.text);
  assert.ok(clipAt >= 0, `${op.name} paint opens the panel clip rect`);
  assert.ok(textAt > clipAt, `${op.name} paint draws text inside the panel clip`);
}

test('cashshop title carries the native panel clip and paint applies it', () => {
  const tables = fakeCashTables();
  const screen = mountRoP6CashShopMenu(F26, INFO, {
    tables,
    items: [{ amount: 1000, bonus: 1500, priceText: '179000', pid: 1 }],
    cash: '179000',
  });
  const plan = planRoP6CashShopMenu(screen, { tables, texts: { title: '포인트 구입하기' } });
  const title = textOp(plan, 'm_pnlTitleTextArea');
  assertPanelClip(title, { x: 237, y: 146, w: 424, h: 45 });
  assertPaintAppliesClip(title);
  const name = textOp(plan, 'm_pnlSlot0_NameText');
  assert.equal(name.text, '1000개', 'slot name reads SET_07 row 78');
  assertPanelClip(name, { x: 145, y: 228, w: 167, h: 35 });
  assert.deepEqual(name.authoredRect, name.clip, 'slot name clip stays at the authored bounds');
  assertPaintAppliesClip(name);
  const bonus = plan.find((o) => o.op === 'imageNumber' && o.name === 'm_pnlSlot0_BonusText');
  assert.ok(bonus, 'slot bonus is an imageNumber op');
  assertPanelClip(bonus, { x: 156, y: 394, w: 70, h: 24 });
  const price = textOp(plan, 'm_pnlSlot0_BuyBtnText');
  assert.equal(price.text, '179000');
  assertPanelClip(price, { x: 163, y: 448, w: 135, h: 35 });
  assert.deepEqual(price.authoredRect, price.clip, 'price clip stays at the authored bounds when the text fits');
  assertPaintAppliesClip(price);
  assert.equal(textOp(plan, 'm_sgSubScriptionNoticeBtn_Label').clip, undefined, 'custom label replacement stays unchanged');
});

test('postbox title bottom and empty carry native panel clips and paint applies the title clip', () => {
  const empty = mountRoP6PostboxMenu(F27, INFO, { list: [], cash: '0' });
  const plan = planRoP6PostboxMenu(empty, {
    texts: {
      title: '우편함',
      bottom: '우편함의 선물은 보관 기한이 지나면 자동으로 삭제됩니다.',
      empty: '우편함이 비어 있습니다.',
    },
  });
  const title = textOp(plan, 'm_pnlTitleTextArea');
  assertPanelClip(title, { x: 237, y: 146, w: 402, h: 45 });
  assertPaintAppliesClip(title);
  assertPanelClip(textOp(plan, 'm_pnlBottomTextArea'), { x: 145, y: 579, w: 970, h: 35 });
  assertPanelClip(textOp(plan, 'm_pnlEmptyTextArea'), { x: 163, y: 343, w: 934, h: 35 });

  const rowed = mountRoP6PostboxMenu(F27, INFO, { list: [{ id: 7, name: '선물', days: '1일 남음' }], cash: '0' });
  const rowedPlan = planRoP6PostboxMenu(rowed, { texts: { title: '우편함' } });
  assert.equal(textOp(rowedPlan, 'm_pnlListItem_Text').clip, undefined, 'postbox row name stays unclipped');
  assert.equal(textOp(rowedPlan, 'm_pnlListItem_Date').clip, undefined, 'postbox row date stays unclipped');
});

test('shop slot names and top guide carry native panel clips', () => {
  const mount = mountRoP6ShopMenu(F30, INFO, { tables: null, cash: '34500' });
  const screen = {
    ...mount,
    selected: 0,
    slots: [
      { idx: 0, name: '포인트 충전', desc: '', iconSet: 333, iconImg: 31 },
      { idx: 4, name: '에피소드 선택', desc: '', iconSet: 333, iconImg: 37 },
    ],
  };
  const plan = planRoP6ShopMenu(screen, { texts: { topGuide: '구입할 항목을 선택하세요.', cost: '1000' } });
  assertPanelClip(textOp(plan, 'm_pnlSlot0_Name'), { x: 470, y: 244, w: 198, h: 35 });
  assertPanelClip(textOp(plan, 'm_pnlSlot4_Name'), { x: 470, y: 442, w: 198, h: 35 });
  assertPanelClip(textOp(plan, 'm_pnlTopGuideText'), { x: 470, y: 44, w: 790, h: 35 });
  assert.deepEqual(textOp(plan, 'm_pnlNotice_Name').clip, textOp(plan, 'm_pnlNotice_Name').rect, 'existing notice clip stays unchanged');
  assert.equal(textOp(plan, 'm_pnlCostPoint').clip, undefined, 'shop cost text stays unchanged');
});

// CommonPop text paints ride the real form 3 mount and the real art painter.
function openPopupForm3() {
  return showRoP6Popup({
    mount: mountRoP6Popup(FORM3, F3, INFO),
    kind: 'only',
    text: '검수 화면입니다.',
    title: '확인',
    short: 0,
    hideCancel: false,
    origin: { x: 640, y: 384 },
  });
}

function popupPaintRig(state) {
  const events = [];
  const ctx2d = recordingCtx(events);
  const draws = [];
  const host = {
    ctx2d,
    canvas: { ...POPUP_CANVAS },
    fetchForm: (idx) => (idx === ROP6_POPUP_FORM_INDEX ? { st: 'ready', form: FORM3, bytes: F3 } : { st: 'loading' }),
    infoBytes: () => INFO,
    ensureSprite: () => ({ st: 'loading' }),
    fontReady: () => true,
    drawText: (run) => {
      draws.push({ ...run, activeClip: ctx2d.activeClip, saveDepth: ctx2d.saveDepth });
      return { glyphs: 1, box: null, text: run.text };
    },
  };
  const ops = popupPaintOps(state);
  rop6PaintCommonPopArt(host, { pop: state, ops, tick: 1000 });
  return { ops, draws, ctx2d, events };
}

function openPopupVariant(kind, extra) {
  return showRoP6Popup({
    mount: mountRoP6Popup(FORM3, F3, INFO),
    kind,
    small: '검수 화면입니다.',
    title: '확인',
    curPoint: 0,
    origin: { x: 640, y: 384 },
    ...extra,
  });
}

function popupTextOp(ops, panel) {
  const op = ops.find((o) => o.t === 'text' && o.panel === panel);
  assert.ok(op, `missing popup text op ${panel}`);
  return op;
}

function popupMarkerOp(ops, name) {
  const op = ops.find((o) => o.t === 'marker' && o.label === `${name} shown`);
  assert.ok(op, `missing popup marker op ${name}`);
  return op;
}

function popupNumOp(ops, panel) {
  const op = ops.find((o) => o.t === 'num' && o.panel === panel);
  assert.ok(op, `missing popup number op ${panel}`);
  return op;
}

function assertPopupVariantCommon(ops) {
  const cur = popupNumOp(ops, '_pnlCurPoint');
  assert.deepEqual([cur.str, cur.cx, cur.cy, cur.w, cur.h], ['0', 992, 233, 106, 24], 'current number carries its design geometry');
  const small = popupTextOp(ops, '_pnlSText');
  assert.deepEqual([small.cx, small.cy], [635, 424], 'small text carries its design centre');
}

function assertPopupTextOpClips(ops) {
  const title = popupTextOp(ops, '_pnlTitleText');
  const body = popupTextOp(ops, '_pnlText');
  assert.deepEqual(title.clip, { x: 280, y: 212, w: 706, h: 45 }, 'title op carries its panel clip');
  assert.deepEqual(body.clip, { x: 235, y: 283, w: 800, h: 200 }, 'body op carries its panel clip');
  assert.equal(title.color, 0xffffffff, 'title op keeps white ink');
  assert.equal(body.color, 0xffaab8c8, 'raw body ink stays unchanged in the op');
}

function scaledPopupClip(clip) {
  const sx = POPUP_CANVAS.width / 1280;
  const sy = POPUP_CANVAS.height / 768;
  return {
    x: Math.trunc(clip.x * sx),
    y: Math.trunc(clip.y * sy),
    w: Math.trunc(clip.w * sx),
    h: Math.trunc(clip.h * sy),
  };
}

function assertPopupTextDraw(draws, text, style, clip) {
  const found = draws.filter((d) => d.text === text);
  assert.equal(found.length, 1, `one observed text run for ${text}`);
  const draw = found[0];
  assert.deepEqual(
    [draw.slot, draw.fill, draw.shadow, draw.align, draw.x, draw.y, draw.w],
    style,
    `${text} paints with the observed native text style`,
  );
  assert.deepEqual(draw.activeClip, scaledPopupClip(clip), `${text} paints under its scaled panel clip`);
  assert.ok(draw.saveDepth > 0, `${text} paints inside a saved clip state`);
  return draw;
}

function assertPopupPaintRestored(ctx2d) {
  assert.equal(ctx2d.saveDepth, 0, 'clip saves balance after popup paint');
  assert.equal(ctx2d.restoreUnderflow, false, 'popup paint never restores past an empty stack');
  assert.equal(ctx2d.activeClip, null, 'popup paint leaves no active clip');
  assert.deepEqual(ctx2d.transform, [1, 0, 0, 1, 0, 0], 'popup paint restores the caller transform');
}

test('commonpop title and body carry panel clips with observed ink and advancing alpha', () => {
  const state = openPopupForm3();
  assert.equal(state.ageTicks, 0, 'fresh popup starts with no age ticks');
  stepRoP6Popup(state);
  assert.equal(state.ageTicks, 1, 'one step ages the popup once');
  const first = popupPaintRig(state);
  const firstTitle = assertPopupTextDraw(
    first.draws, '확인', [1, 0xffffffff, 0xffffffff, 0x12, 633, 234, 706], { x: 280, y: 212, w: 706, h: 45 },
  );
  const firstBody = assertPopupTextDraw(
    first.draws, '검수 화면입니다.', [1, 0xffffffff, 0xffc8b8aa, 0x12, 635, 383, 800], { x: 235, y: 283, w: 800, h: 200 },
  );
  assertPopupTextOpClips(first.ops);
  assertPopupPaintRestored(first.ctx2d);

  for (let i = 0; i < 44; i += 1) stepRoP6Popup(state);
  assert.equal(state.ageTicks, 45, 'forty four more steps age the popup to forty five ticks');
  const second = popupPaintRig(state);
  const secondTitle = assertPopupTextDraw(
    second.draws, '확인', [1, 0xffffffff, 0xffffffff, 0x12, 633, 234, 706], { x: 280, y: 212, w: 706, h: 45 },
  );
  const secondBody = assertPopupTextDraw(
    second.draws, '검수 화면입니다.', [1, 0xffffffff, 0xffc8b8aa, 0x12, 635, 383, 800], { x: 235, y: 283, w: 800, h: 200 },
  );
  assertPopupTextOpClips(second.ops);
  assertPopupPaintRestored(second.ctx2d);
  assert.ok(secondTitle.alpha > firstTitle.alpha, 'title alpha advances with popup age');
  assert.ok(secondBody.alpha > firstBody.alpha, 'body alpha advances with popup age');
  assert.equal(openPopupForm3().ageTicks, 0, 'a second open starts with no age ticks');
});

test('commonpop point and medal variants carry corrected design geometry', () => {
  const pointOps = popupPaintOps(openPopupVariant('point', { point: 31500 }));
  const pointBox = popupMarkerOp(pointOps, '_sgPointBox');
  assert.deepEqual([pointBox.x, pointBox.y], [512, 291], 'point box carries its corrected design origin');
  const pointNum = popupNumOp(pointOps, '_pnlPointNum');
  assert.deepEqual(
    [pointNum.str, pointNum.cx, pointNum.cy, pointNum.w, pointNum.h, pointNum.align],
    ['31500', 641, 330, 127, 24, 'right'],
    'point number carries its corrected design geometry',
  );
  assertPopupVariantCommon(pointOps);

  const medalOps = popupPaintOps(openPopupVariant('medal', { grade: 1 }));
  for (const [name, x, y] of [['_sgMedalEff', 570, 262], ['_sgSilver', 570, 262]]) {
    const marker = popupMarkerOp(medalOps, name);
    assert.deepEqual([marker.x, marker.y], [x, y], `${name} carries its corrected design origin`);
  }
  assertPopupVariantCommon(medalOps);
});
