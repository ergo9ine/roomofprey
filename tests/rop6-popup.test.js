/** Pack-6 CommonPop popups (gap G1): form-3 mount, kinds, taps, paint.
 *
 * Owns ONLY this file. Reads (never writes) staged blobs under public/assets6
 * and the guest bytes cited in `.analysis/rop6/audit/CA-popup.md`. Cells are
 * authored design coords (form 3 mixes a center-relative main cluster with
 * screen-absolute agree/curpoint/backdrop members — record §8); the host
 * positions the form via `origin`. Pixels are sampled numerically on a
 * software raster; a blank buffer fails by control.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseRoP6Form } from '../src/ui/rop6/forms.js';
import {
  mountRoP6Popup,
  showRoP6Popup,
  tapRoP6Popup,
  backRoP6Popup,
  stepRoP6Popup,
  closeRoP6Popup,
  visibleRoP6PopupButtons,
  rop6PopupModeButtons,
  ROP6_POPUP_BUTTONS,
  ROP6_POPUP_FORM_INDEX,
  RoP6PopupError,
} from '../src/ui/rop6/popup.js';
import {
  popupPaintOps,
  formatRoP6PopupPoint,
  ROP6_POPUP_BODY_STYLE,
  ROP6_POPUP_TITLE_STYLE,
  ROP6_POPUP_DIM_ALPHA,
} from '../src/render/rop6/popup-paint.js';
import { parseRoP6Tables, getRoP6Text, getRoP6Cell } from '../src/game/rop6/tables.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const A6 = path.join(here, '..', 'public', 'assets6');
const FORM3 = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '1_2.bin')));
const INFO = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '0.bin')));
const TABLES = parseRoP6Tables(new Uint8Array(
  fs.readFileSync(path.join(A6, 'blobs', 'xlsx.png', 'container.bin'))),
);

function mount() {
  const form = parseRoP6Form(FORM3, { formIndex: ROP6_POPUP_FORM_INDEX });
  return mountRoP6Popup(form, FORM3, INFO);
}
const resolveText = (id) => getRoP6Text(TABLES, id);

function centerOf(op) {
  return { x: op.x + (op.w >> 1), y: op.y + (op.h >> 1) };
}

function contains(outer, x, y) {
  return x >= outer.x && x < outer.x + outer.w && y >= outer.y && y < outer.y + outer.h;
}

// Compact software raster (the rop6-render.test.js shape): fillRect blends,
// fillText records, px samples. Text runs stamp a 2px box (layout geometry,
// not glyphs: rasterization belongs to the host font path).
function makeRaster(width, height) {
  const data = new Uint8ClampedArray(width * height * 4);
  data.fill(255);
  const stack = [];
  let alpha = 1;
  let fill = 'rgba(0,0,0,1)';
  const textCalls = [];
  const customCalls = [];
  function parseColor(v) {
    const m = /^rgba?\(([^)]+)\)$/.exec(v);
    if (m) {
      const p = m[1].split(',').map((x) => Number(x.trim()));
      return [p[0] | 0, p[1] | 0, p[2] | 0, Math.round((p.length > 3 ? p[3] : 1) * 255)];
    }
    const h = /^#([0-9a-f]{6})$/i.exec(v);
    if (h) { const n = parseInt(h[1], 16); return [n >> 16, (n >> 8) & 255, n & 255, 255]; }
    throw new Error(`raster color unhandled: ${v}`);
  }
  function blendAt(idx, src) {
    const sa = (src[3] / 255) * alpha;
    const da = data[idx + 3] / 255;
    const oa = sa + da * (1 - sa);
    if (oa <= 0) return;
    for (let k = 0; k < 3; k += 1) {
      data[idx + k] = Math.round((src[k] * sa + data[idx + k] * da * (1 - sa)) / oa);
    }
    data[idx + 3] = Math.round(oa * 255);
  }
  const ctx = {
    save() { stack.push({ alpha, fill }); },
    restore() { const p = stack.pop(); if (p) { alpha = p.alpha; fill = p.fill; } },
    get globalAlpha() { return alpha; },
    set globalAlpha(v) { alpha = v; },
    get fillStyle() { return fill; },
    set fillStyle(v) { fill = v; },
    fillRect(x, y, w, h) {
      const col = parseColor(fill);
      const x0 = Math.max(0, Math.floor(x)); const x1 = Math.min(width, Math.ceil(x + w));
      const y0 = Math.max(0, Math.floor(y)); const y1 = Math.min(height, Math.ceil(y + h));
      for (let py = y0; py < y1; py += 1) {
        for (let px = x0; px < x1; px += 1) blendAt((py * width + px) * 4, col);
      }
    },
    fillText(str, x, y) { textCalls.push({ str, x, y }); },
  };
  function px(x, y) {
    const i = (y * width + x) * 4;
    return [data[i], data[i + 1], data[i + 2], data[i + 3]];
  }
  function nonWhite() {
    let n = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] !== 255 || data[i + 1] !== 255 || data[i + 2] !== 255) n += 1;
    }
    return n;
  }
  function execOp(op) {
    if (op.t === 'dim') {
      ctx.save();
      ctx.fillStyle = `rgba(0,0,0,${op.alpha / 255})`;
      ctx.fillRect(op.x, op.y, op.w, op.h);
      ctx.restore();
    } else if (op.t === 'marker') {
      ctx.save();
      ctx.fillStyle = '#2e2e2e';
      ctx.fillRect(op.x, op.y, op.w, op.h);
      ctx.restore();
    } else if (op.t === 'text' || op.t === 'num') {
      ctx.fillText(op.str, op.cx, op.cy);
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,1)';
      ctx.fillRect(op.cx - (op.w >> 1), op.cy, op.w, 2);
      ctx.restore();
    } else if (op.t === 'custom') {
      customCalls.push(op);
    }
  }
  return { ctx, px, nonWhite, textCalls, customCalls, execOp };
}

test('popup: form 3 mounts 44 named cells at their blob rects', () => {
  const m = mount();
  assert.equal(Object.keys(m.cells).length, 44);
  const want = {
    _pnlBlack: [0, 0, 1281, 769, 72],
    _sgPopBack: [118, 122, 1281, 526, 140],
    _pnlTitleText: [-359, -171, 707, 45, 188],
    _pnlText: [-404, -100, 801, 200, 220],
    _sgCancel: [201, 204, 57, 59, 288],
    _sgButOk: [-126, 100, 263, 81, 372],
    _sgButYes: [-293, 100, 263, 81, 456],
    _sgButNo: [50, 100, 263, 81, 540],
    _sgRestart: [-126, -21, 263, 81, 624],
    _sgPointBox: [-127, 292, 233, 81, 708],
    _pnlPointNum: [-61, 319, 127, 24, 756],
    _sgMedalEff: [-69, 263, 130, 130, 824],
    _sgBronze: [-69, 263, 53, 63, 912],
    _sgSilver: [-69, 263, 53, 63, 960],
    _sgGold: [-69, 263, 53, 63, 1008],
    _pnlSText: [-404, -22, 801, 127, 1056],
    _pnlSQuest: [-404, -22, 801, 127, 1088],
    _sgLNAgree: [212, 425, 428, 143, 1200],
    _sgLAgree: [212, 425, 428, 143, 1248],
    _sgRNAgree: [628, 425, 428, 143, 1332],
    _sgRAgree: [628, 425, 428, 143, 1380],
    _sgAgreeShadow: [176, 359, 907, 67, 1464],
    _sgLReadBut: [211, 299, 415, 74, 1548],
    _sgRReadBut: [623, 299, 415, 74, 1632],
    _sgCurPoint: [874, 193, 206, 82, 1952],
    _pnlCurPoint: [940, 221, 106, 24, 2000],
    _sgButBuyPoint: [-358, 100, 233, 81, 2068],
    _sgButCancel: [106, 100, 233, 81, 2152],
    _sgButFreePoint: [-126, 100, 233, 81, 2236],
    _pnlTCancel: [173, 179, 111, 109, 2356],
    _pnlTOk: [-437, -105, 865, 297, 2388],
    _pnlTButYes: [-320, 89, 281, 100, 2420],
    _pnlTButNo: [25, 89, 281, 100, 2452],
    _pnlTRestart: [-188, -37, 351, 110, 2484],
  };
  for (const [name, [x, y, w, h, off]] of Object.entries(want)) {
    assert.deepEqual(
      [m.cells[name].x, m.cells[name].y, m.cells[name].w, m.cells[name].h, m.cells[name].offset],
      [x, y, w, h, off], name,
    );
  }
  // Toggle pairs are co-located (PushAgreeBut swaps visibility, not layout).
  assert.deepEqual(
    [m.cells._sgLAgree.x, m.cells._sgLAgree.y, m.cells._sgLAgree.w, m.cells._sgLAgree.h],
    [m.cells._sgLNAgree.x, m.cells._sgLNAgree.y, m.cells._sgLNAgree.w, m.cells._sgLNAgree.h],
  );
});

test('popup: every twin covers its sprite centre; _pnlTOk is the catch-all', () => {
  const m = mount();
  const pairs = [
    ['_sgButYes', '_pnlTButYes'], ['_sgButNo', '_pnlTButNo'], ['_sgRestart', '_pnlTRestart'],
    ['_sgButBuyPoint', '_pnlTButBuyPoint'], ['_sgButCancel', '_pnlTButCancel'],
    ['_sgButFreePoint', '_pnlTButFreePoint'], ['_sgCancel', '_pnlTCancel'],
    ['_sgLNAgree', '_pnlTLNAgree'], ['_sgLAgree', '_pnlTLAgree'],
    ['_sgRNAgree', '_pnlTRNAgree'], ['_sgRAgree', '_pnlTRAgree'],
    ['_sgLReadBut', '_pnlLReadBut'], ['_sgRReadBut', '_pnlRReadBut'],
  ];
  for (const [spr, twin] of pairs) {
    const c = centerOf(m.cells[spr]);
    assert.ok(contains(m.cells[twin], c.x, c.y), `${twin} covers ${spr} centre`);
  }
  // _pnlTOk swallows every mode button (binding it would misfire OK) but not X.
  for (const b of ['_sgButOk', '_sgButYes', '_sgButNo', '_sgRestart', '_sgButBuyPoint', '_sgButCancel', '_sgButFreePoint']) {
    const c = centerOf(m.cells[b]);
    assert.ok(contains(m.cells._pnlTOk, c.x, c.y), `_pnlTOk swallows ${b}`);
  }
  const x = centerOf(m.cells._sgCancel);
  assert.ok(!contains(m.cells._pnlTOk, x.x, x.y), 'X escapes the TOk catch-all');
});

test('popup: an OnlyText/OK popup shows back+X+texts+OK and taps it', () => {
  const s = showRoP6Popup({ mount: mount(), kind: 'only', text: '본문', title: '제목' });
  assert.equal(s.short, 0);
  assert.deepEqual(s.buttons, ['ok', 'cancel']);
  assert.ok(s.visible.includes('_sgPopBack'));
  assert.ok(s.visible.includes('_sgCancel'));
  assert.ok(s.visible.includes('_pnlText'));
  assert.ok(s.visible.includes('_pnlTitleText'));
  assert.ok(s.visible.includes('_sgButOk'));
  assert.ok(!s.visible.includes('_sgButYes'));
  assert.equal(s.hits.length, 2);
  const ok = s.hits.find((h) => h.button === 'ok');
  const p = centerOf(ok);
  const { intent } = tapRoP6Popup(s, p.x, p.y);
  assert.deepEqual(intent, {
    type: 'rop6-popup', kind: 'only', button: 'ok', pressed: 0, confirm: true,
  });
  assert.equal(s.phase, 'closing');
  const closed = closeRoP6Popup(s);
  assert.deepEqual(closed.intent, {
    type: 'rop6-popup-close', kind: 'only', confirm: true, pressed: 0,
  });
  assert.equal(s.phase, 'closed');
});

test('popup: Yes/No answers route pressed/confirm per PressButton', () => {
  for (const [button, pressed, confirm] of [['yes', 0, true], ['no', 1, false], ['cancel', 2, false]]) {
    const s = showRoP6Popup({ mount: mount(), kind: 'only', short: 1, text: '계속?' });
    assert.deepEqual(s.buttons, ['yes', 'no', 'cancel']);
    const hit = s.hits.find((h) => h.button === button);
    const p = centerOf(hit);
    const { intent } = tapRoP6Popup(s, p.x, p.y);
    assert.equal(intent.pressed, pressed, button);
    assert.equal(intent.confirm, confirm, button);
  }
  assert.deepEqual(ROP6_POPUP_BUTTONS.ok, { id: 0, confirm: true });
  assert.deepEqual(ROP6_POPUP_BUTTONS.butcancel, { id: 2, confirm: false });
  assert.deepEqual(rop6PopupModeButtons(9), []);
});

test('popup: point/medal/shop/restart/withdraw kinds pin their device shape', () => {
  const r = showRoP6Popup({ mount: mount(), kind: 'restart', title: '재시작?' });
  assert.equal(r.short, 2);
  assert.deepEqual(r.buttons, ['restart', 'cancel']);
  assert.ok(!r.visible.includes('_pnlSText') && !r.visible.includes('_pnlSQuest'));

  const m = showRoP6Popup({
    mount: mount(), kind: 'medal', small: '메달 획득', title: '도전', grade: 1,
  });
  assert.equal(m.short, 0);
  assert.ok(m.visible.includes('_sgMedalEff') && m.visible.includes('_sgSilver'));
  assert.ok(m.visible.includes('_pnlSText') && !m.visible.includes('_pnlSQuest'));
  const bad = showRoP6Popup({ mount: mount(), kind: 'medal', grade: 5 });
  assert.ok(!bad.visible.some((v) => v.startsWith('_sgBronze') || v.startsWith('_sgSilver') || v.startsWith('_sgGold')));
  assert.ok(bad.visible.includes('_sgMedalEff'));
  const none = showRoP6Popup({ mount: mount(), kind: 'medal' });
  assert.ok(!none.visible.includes('_sgMedalEff'));

  const p = showRoP6Popup({
    mount: mount(), kind: 'point', small: '포인트 사용', point: 500, curPoint: 1200,
  });
  assert.equal(p.short, 1);
  assert.deepEqual(p.buttons, ['yes', 'no', 'cancel']);
  assert.ok(p.visible.includes('_sgPointBox') && p.visible.includes('_pnlPointNum'));
  assert.ok(p.visible.includes('_sgCurPoint') && p.visible.includes('_pnlCurPoint'));
  assert.ok(p.visible.includes('_pnlSQuest') && p.visible.includes('_pnlSText'));

  const shop = showRoP6Popup({ mount: mount(), kind: 'shop', text: 'A', title: 'C' });
  assert.equal(shop.short, 4);
  assert.deepEqual(shop.buttons, ['buypoint', 'butcancel', 'cancel']);
  assert.ok(shop.visible.includes('_pnlText'));
  const free = showRoP6Popup({ mount: mount(), kind: 'shop', pointFree: true });
  assert.deepEqual(free.buttons, ['buypoint', 'freepoint', 'butcancel', 'cancel']);
  const fp = free.hits.find((h) => h.button === 'freepoint');
  const c = centerOf(fp);
  assert.deepEqual(tapRoP6Popup(free, c.x, c.y).intent.pressed, 4);

  const wd = showRoP6Popup({
    mount: mount(), kind: 'withdraw', title: 'T', draw: () => {},
  });
  assert.ok(wd.visible.includes('_pnlText'));
  assert.ok(!wd.visible.includes('_pnlSText'));
});

test('popup: agree toggles flip, both-on auto-closes, reads expose intents', () => {
  const s = showRoP6Popup({
    mount: mount(), kind: 'agree', title: '약관', hideCancel: true,
  });
  assert.equal(s.short, 3);
  assert.deepEqual(s.buttons, []);
  const sX = showRoP6Popup({ mount: mount(), kind: 'agree' });
  assert.deepEqual(sX.buttons, ['cancel']);
  assert.ok(s.visible.includes('_sgLNAgree') && s.visible.includes('_sgRNAgree'));
  const l = centerOf(s.hits.find((h) => h.name === '_sgLNAgree'));
  const r1 = tapRoP6Popup(s, l.x, l.y);
  assert.deepEqual(r1.intent, {
    type: 'rop6-popup-agree', side: 'l', value: true, agreed: false,
  });
  assert.ok(s.visible.includes('_sgLAgree') && !s.visible.includes('_sgLNAgree'));
  const rr = centerOf(s.hits.find((h) => h.name === '_sgRNAgree'));
  const r2 = tapRoP6Popup(s, rr.x, rr.y);
  assert.equal(r2.intent.agreed, true);
  assert.equal(s.phase, 'closing');
  assert.deepEqual(closeRoP6Popup(s).intent, {
    type: 'rop6-popup-close', kind: 'agree', confirm: true, pressed: 0,
  });
  const s2 = showRoP6Popup({ mount: mount(), kind: 'agree' });
  const rd = centerOf(s2.hits.find((h) => h.name === '_sgLReadBut'));
  assert.deepEqual(tapRoP6Popup(s2, rd.x, rd.y).intent, { type: 'rop6-popup-read', side: 'l' });
});

test('popup: host origin offsets every hit cell', () => {
  const s = showRoP6Popup({ mount: mount(), kind: 'only', text: 't', origin: { x: 640, y: 384 } });
  const ok = s.hits.find((h) => h.button === 'ok');
  assert.deepEqual([ok.x, ok.y, ok.w, ok.h], [-126 + 640, 100 + 384, 263, 81]);
  const p = centerOf(ok);
  assert.equal(tapRoP6Popup(s, p.x, p.y).intent.button, 'ok');
  const s0 = showRoP6Popup({ mount: mount(), kind: 'only', text: 't' });
  assert.deepEqual(tapRoP6Popup(s0, p.x, p.y).intent, null);
});

test('popup: textIds resolve through shipped sheets, UTF-8 clean', () => {
  const body = getRoP6Text(TABLES, 198868);
  assert.ok(body.length > 0);
  assert.equal([...body].filter((c) => c === '�').length, 0);
  const title = getRoP6Text(TABLES, getRoP6Cell(TABLES, 16, 111, 0));
  assert.ok(title.length > 0);
  const s = showRoP6Popup({
    mount: mount(), kind: 'only', textId: 198868, title, resolveText,
  });
  assert.equal(s.texts.main, body);
  assert.equal(s.texts.title, title);
  assert.equal(s.texts.small, '');
  assert.throws(
    () => showRoP6Popup({ mount: mount(), textId: 7 }),
    (e) => e instanceof RoP6PopupError && /resolveText/.test(e.message),
  );
});

test('popup: bad kinds/shorts refuse by name and never crash', () => {
  assert.throws(
    () => showRoP6Popup({ mount: mount(), kind: 'boss' }),
    (e) => e instanceof RoP6PopupError && /unknown kind/.test(e.message),
  );
  assert.throws(
    () => showRoP6Popup({ mount: mount(), short: 'x' }),
    (e) => e instanceof RoP6PopupError && /short/.test(e.message),
  );
  // Shorts past 4 show texts with no mode buttons (bhi @0x18e310), no crash.
  const s = showRoP6Popup({ mount: mount(), short: 9, text: 't' });
  assert.deepEqual(visibleRoP6PopupButtons(s), ['cancel']);
  assert.deepEqual(tapRoP6Popup(s, -2000, -2000).intent, null);
  const closed = showRoP6Popup({ mount: mount(), text: 't' });
  closed.phase = 'closed';
  assert.deepEqual(tapRoP6Popup(closed, 0, 140).intent, null);
});

test('popup: back follows OnProc_BackButton (mode map, X rule, gates)', () => {
  const agree = showRoP6Popup({ mount: mount(), kind: 'agree' });
  agree.phase = 'shown';
  assert.deepEqual(backRoP6Popup(agree), { propagate: true, intent: null });

  const opening = showRoP6Popup({ mount: mount(), text: 't' });
  assert.deepEqual(backRoP6Popup(opening), { propagate: false, intent: null });

  const withX = showRoP6Popup({ mount: mount(), short: 1, text: 't' });
  withX.phase = 'shown';
  const bx = backRoP6Popup(withX);
  assert.equal(bx.intent.button, 'cancel');
  assert.equal(bx.intent.pressed, 2);
  assert.equal(bx.intent.confirm, false);

  const noX1 = showRoP6Popup({
    mount: mount(), short: 1, text: 't', hideCancel: true,
  });
  noX1.phase = 'shown';
  assert.equal(backRoP6Popup(noX1).intent.button, 'no');
  const noX0 = showRoP6Popup({ mount: mount(), text: 't', hideCancel: true });
  noX0.phase = 'shown';
  assert.equal(backRoP6Popup(noX0).intent.button, 'ok');
  const gt4 = showRoP6Popup({ mount: mount(), short: 9, hideCancel: true });
  gt4.phase = 'shown';
  const bhi = backRoP6Popup(gt4);
  assert.equal(bhi.propagate, false);
  assert.equal(bhi.intent.type, 'rop6-popup');
  assert.equal(bhi.intent.button, null);
  assert.equal(bhi.intent.pressed, 0);
  assert.equal(bhi.intent.confirm, true);
  assert.equal(gt4.phase, 'closing');
  const noX2 = showRoP6Popup({
    mount: mount(), kind: 'restart', text: 't', hideCancel: true,
  });
  noX2.phase = 'shown';
  const b2 = backRoP6Popup(noX2);
  assert.equal(b2.intent.button, 'restart');
  assert.equal(b2.intent.pressed, 0);
  assert.equal(b2.intent.confirm, true);
});

test('popup: short>4 no-X back closes via the bhi leg (button null)', () => {
  const s = showRoP6Popup({ mount: mount(), short: 9, hideCancel: true });
  s.phase = 'shown';
  // `bhi @0x18e77e` leg `@0x18e7a6`: pressed stays [0x1f0] (fresh 0),
  // confirm = clamp(1-pressed), SetState(2) closes; no button involved.
  const out = backRoP6Popup(s);
  assert.equal(out.propagate, false);
  assert.deepEqual(out.intent, {
    type: 'rop6-popup', kind: 'only', button: null, pressed: 0,
    confirm: true, via: 'back',
  });
  assert.equal(s.phase, 'closing');
  assert.deepEqual(closeRoP6Popup(s).intent, {
    type: 'rop6-popup-close', kind: 'only', confirm: true, pressed: 0,
  });
});

test('popup: mode-2 no-X back labels restart (pair stays 0/true)', () => {
  const s = showRoP6Popup({
    mount: mount(), kind: 'restart', text: 't', hideCancel: true,
  });
  s.phase = 'shown';
  // tbb case 2 `@0x18e78a` (table byte 03, same target as case 0).
  const out = backRoP6Popup(s);
  assert.equal(out.intent.button, 'restart');
  assert.equal(out.intent.pressed, 0);
  assert.equal(out.intent.confirm, true);
  assert.equal(s.phase, 'closing');
});

test('popup: agree pre-sets are cleared like the device (@0x18e8a6)', () => {
  const s = showRoP6Popup({
    mount: mount(), kind: 'agree', agreeL: true, agreeR: true,
  });
  assert.deepEqual(s.agree, { l: false, r: false });
  assert.ok(s.visible.includes('_sgLNAgree') && s.visible.includes('_sgRNAgree'));
  assert.ok(!s.visible.includes('_sgLAgree') && !s.visible.includes('_sgRAgree'));
});

test('popup: point gates are != -1 on all four legs', () => {
  // ShowPoint `@0x18e518` / ShowCurPoint `@0x18e54e` / num `@0x18e608` /
  // SQuest `@0x18e726`: every gate is `adds #1; beq/bne` (skip iff -1).
  const neg = showRoP6Popup({
    mount: mount(), kind: 'point', small: 's', point: -2, curPoint: -2,
  });
  assert.ok(neg.visible.includes('_sgPointBox') && neg.visible.includes('_pnlPointNum'));
  assert.ok(neg.visible.includes('_sgCurPoint') && neg.visible.includes('_pnlCurPoint'));
  assert.ok(neg.visible.includes('_pnlSQuest'));
  const absent = showRoP6Popup({
    mount: mount(), kind: 'point', small: 's', point: -1, curPoint: -1,
  });
  assert.ok(!absent.visible.includes('_sgPointBox') && !absent.visible.includes('_pnlPointNum'));
  assert.ok(!absent.visible.includes('_sgCurPoint') && !absent.visible.includes('_pnlCurPoint'));
  assert.ok(!absent.visible.includes('_pnlSQuest'));
});

test('popup: fade ramps +-10 to its bounds and gates the phases', () => {
  const s = showRoP6Popup({ mount: mount(), text: 't' });
  for (let i = 0; i < 9; i += 1) stepRoP6Popup(s);
  assert.equal(s.fade, 90);
  assert.equal(s.phase, 'opening');
  stepRoP6Popup(s);
  assert.equal(s.fade, 100);
  assert.equal(s.phase, 'shown');
  const hit = s.hits.find((h) => h.button === 'ok');
  const p = centerOf(hit);
  tapRoP6Popup(s, p.x, p.y);
  for (let i = 0; i < 9; i += 1) stepRoP6Popup(s);
  assert.equal(s.fade, 10);
  assert.equal(s.phase, 'closing');
  stepRoP6Popup(s);
  assert.equal(s.phase, 'closed');
  assert.equal(closeRoP6Popup(s).intent.type, 'rop6-popup-close');
  assert.deepEqual(closeRoP6Popup(showRoP6Popup({ mount: mount() })).intent, null);
});

test('popup: paint ops carry the device styles and design geometry', () => {
  const s = showRoP6Popup({
    mount: mount(), kind: 'only', text: '본문이다', title: '제목이다',
  });
  s.phase = 'shown';
  s.fade = 100;
  const ops = popupPaintOps(s);
  const dim = ops.find((o) => o.t === 'dim');
  assert.deepEqual([dim.x, dim.y, dim.w, dim.h, dim.alpha], [0, 0, 1281, 769, ROP6_POPUP_DIM_ALPHA]);
  assert.equal(ROP6_POPUP_DIM_ALPHA, 80);
  const marks = ops.filter((o) => o.t === 'marker');
  assert.ok(marks.some((o) => o.label === '_sgPopBack shown'));
  assert.ok(marks.some((o) => o.label === '_sgButOk shown'));
  assert.ok(marks.every((o) => o.frameRefusal.startsWith('rop6-popup-sprite-frame')));
  const title = ops.find((o) => o.t === 'text' && o.panel === '_pnlTitleText');
  assert.equal(title.str, '제목이다');
  assert.equal(title.size, ROP6_POPUP_TITLE_STYLE.size);
  assert.equal(title.color, 0xffffffff);
  assert.equal(title.align, 'center');
  assert.deepEqual([title.cx, title.cy], [-359 + (707 >> 1), -171 + (45 >> 1)]);
  const body = ops.find((o) => o.t === 'text' && o.panel === '_pnlText');
  assert.equal(body.color, ROP6_POPUP_BODY_STYLE.color);
  assert.equal(body.color, 0xffaab8c8);
  // [p6-TXT] RC2-04: 18 was the DrawString ALIGN byte 0x12; every popup string
  // goes through CommonPop::DrawCenterStr (theater @0x1e041c) = font slot 1
  // (`movs r1,#1` @0x1e042e) = 28 px at the 1280 frame, centred (0x12 @0x1e044c).
  assert.equal(body.size, 28);
  assert.equal(body.slot, 1);
  assert.equal(title.slot, 1);
  assert.equal(body.deviceAlign, 0x12);
  assert.equal(body.alpha, 100);
  // Host origin offsets the main cluster (centre the design) but NOT the
  // screen-absolute members (CA S8: dim, PopBack, X stay at blob coords).
  const moved = popupPaintOps(s, s.mount.cells, { x: 640, y: 384 });
  const title2 = moved.find((o) => o.t === 'text' && o.panel === '_pnlTitleText');
  assert.deepEqual([title2.cx, title2.cy], [title.cx + 640, title.cy + 384]);
  const dim2 = moved.find((o) => o.t === 'dim');
  assert.deepEqual([dim2.x, dim2.y, dim2.w, dim2.h], [0, 0, 1281, 769]); // [p6-INT6] the dim paints screen-fixed (H-CA1)
  const back2 = moved.find((o) => o.t === 'marker' && o.label === '_sgPopBack shown');
  assert.deepEqual([back2.x, back2.y, back2.w, back2.h], [118, 122, 1281, 526]); // [p6-INT6] the back covers the centred text
  const x2 = moved.find((o) => o.t === 'marker' && o.label === '_sgCancel shown');
  assert.deepEqual([x2.x, x2.y, x2.w, x2.h], [201, 204, 57, 59]); // [p6-INT6] the X is screen-absolute (CA S8)
});

test('popup: point numbers clamp to 999999+ at 20px', () => {
  assert.equal(formatRoP6PopupPoint(500), '500');
  assert.equal(formatRoP6PopupPoint(999999), '999999');
  assert.equal(formatRoP6PopupPoint(1000000), '999999+');
  assert.equal(formatRoP6PopupPoint(Number.NaN), '');
  const s = showRoP6Popup({ mount: mount(), kind: 'point', point: 1234567, curPoint: 42 });
  const ops = popupPaintOps(s);
  const num = ops.find((o) => o.t === 'num' && o.panel === '_pnlPointNum');
  assert.equal(num.str, '999999+');
  assert.equal(num.size, 20);
  const cur = ops.find((o) => o.t === 'num' && o.panel === '_pnlCurPoint');
  assert.equal(cur.str, '42');
});

test('popup: custom-draw panels follow the instead/in-addition split', () => {
  const s = showRoP6Popup({
    mount: mount(), kind: 'small', small: '작은글', draw: () => {},
  });
  const ops = popupPaintOps(s);
  assert.ok(ops.some((o) => o.t === 'text' && o.panel === '_pnlSQuest'));
  assert.ok(!ops.some((o) => o.t === 'text' && o.panel === '_pnlSText'));
  const st = ops.find((o) => o.t === 'custom' && o.panel === '_pnlSText');
  assert.equal(st.instead, true);
  const tx = ops.find((o) => o.t === 'custom' && o.panel === '_pnlText');
  assert.equal(tx.instead, false);
});

test('popup: ops land pixels on the raster; blank input stays blank', () => {
  const body = getRoP6Text(TABLES, 198868);
  const s = showRoP6Popup({
    mount: mount(), kind: 'only', text: body, title: '제목',
  });
  s.phase = 'shown';
  s.fade = 100;
  // Design origin: screen-absolute members land (dim, back, X, No button).
  const r = makeRaster(1280, 768);
  for (const op of popupPaintOps(s)) r.execOp(op);
  assert.ok(r.nonWhite() > 900000, `dim covers the screen, got ${r.nonWhite()}`);
  const corner = r.px(5, 700);
  const expectDim = Math.round(255 * (1 - 80 / 255));
  assert.ok(Math.abs(corner[0] - expectDim) <= 1, `dim blends to ~${expectDim}, got ${corner[0]}`);
  const back = r.px(640, 400);
  assert.deepEqual([back[0], back[1], back[2]], [0x2e, 0x2e, 0x2e]);
  const xBtn = r.px(230, 230);
  assert.deepEqual([xBtn[0], xBtn[1], xBtn[2]], [0x2e, 0x2e, 0x2e]);
  assert.ok(r.textCalls.some((c) => c.str === body), 'real Korean body reached a text run');
  assert.ok(r.textCalls.some((c) => c.str === '제목'), 'title reached a text run');
  const titleRun = r.textCalls.find((c) => c.str === '제목');
  assert.deepEqual([titleRun.x, titleRun.y], [-359 + (707 >> 1), -171 + (45 >> 1)]);

  // Host origin for the main cluster puts centred buttons on screen.
  const r2 = makeRaster(1280, 768);
  for (const op of popupPaintOps(s, s.mount.cells, { x: 640, y: 384 })) r2.execOp(op);
  const okBtn = r2.px(645, 524);
  assert.deepEqual([okBtn[0], okBtn[1], okBtn[2]], [0x2e, 0x2e, 0x2e]);
  const titleRun2 = r2.textCalls.find((c) => c.str === '제목');
  assert.deepEqual([titleRun2.x, titleRun2.y], [titleRun.x + 640, titleRun.y + 384]);
  // [p6-INT6] the screen-absolute members stay put under the origin: the dim
  // still covers the screen and the back still backs the centred text.
  assert.ok(r2.nonWhite() > 900000, `dim still covers the screen under origin, got ${r2.nonWhite()}`);
  const back2px = r2.px(640, 400);
  assert.deepEqual([back2px[0], back2px[1], back2px[2]], [0x2e, 0x2e, 0x2e]);
  const xBtn2 = r2.px(230, 230);
  assert.deepEqual([xBtn2[0], xBtn2[1], xBtn2[2]], [0x2e, 0x2e, 0x2e]);

  const blank = makeRaster(1280, 768);
  assert.equal(blank.nonWhite(), 0, 'blank control: no ops, no ink');
  assert.equal(blank.textCalls.length, 0);
});

test('popup: the loop text-popup contract (SetTextPopup in, PopCloseCB out)', () => {
  // op-driven text arrives as a resolved string (SetTextPopup @0x15f344 passes
  // the caller buffer, short 0, bool 0); the close pair feeds PopCloseCB
  // (@0x15e964 clears [IngameEvent+6]).
  const s = showRoP6Popup({
    mount: mount(), kind: 'only', text: '스크립트 팝업', short: 0, hideCancel: false,
  });
  assert.deepEqual(s.buttons, ['ok', 'cancel']);
  for (let i = 0; i < 10; i += 1) stepRoP6Popup(s);
  assert.equal(s.phase, 'shown');
  const x = centerOf(s.hits.find((h) => h.button === 'ok'));
  const { intent } = tapRoP6Popup(s, x.x, x.y);
  assert.equal(intent.confirm, true);
  const { intent: pair } = closeRoP6Popup(s);
  assert.deepEqual([pair.confirm, pair.pressed], [true, 0]);
});
