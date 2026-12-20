/**
 * Pack-6 UI overlay wave 1 regression suite.
 *
 * Covers the structural fixes for P6-UI-31/05 (Shop modal Z-order), P6-UI-32
 * (no destructive save/load fallback), P6-UI-07 (confirm origin), P6-UI-19
 * (single-line CashShop counters), P6-UI-27 (Form 36 tags/artwork) and
 * P6-UI-28 (Form 41 visibility filter + anchored mount), while preserving the
 * native-parity invariant P6-UI-R1 (arrows visible/disabled at count = 0).
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import {
  createRoP6EventPopup,
  mountRoP6EventPopup,
  ROP6_EVENTPOPUP_CELLS,
} from '../../../src/packs/rop6/ui/event-popup.js';
import {
  eventPopupOps,
  popupArrowsVisible,
  ROP6_EVENTPOPUP_CHROME,
  ROP6_EVENTPOPUP_SPRITE_CELLS,
  rop6EventPopupVisibleCells,
} from '../../../src/packs/rop6/render/event-popup-painter.js';
import {
  paintRop6CiOps,
  paintRop6MonoBackdrop,
  paintRop6TutorialOverlay,
  rop6BannerOverlayAllowed,
  rop6OpenSaveLoadConfirm,
  rop6PaintEventSubscreen,
  rop6PaintTalkExtraOverlayGuarded,
  rop6PlanCiTextRun,
  rop6TutorialVisibleTags,
  ROP6_SAVELOAD_CONFIRM_ORIGIN,
} from '../../../src/packs/rop6/render/play-overlay.js';
import { parseRoP6Form } from '../../../src/packs/rop6/ui/forms.js';
import { rop6UiFormElements } from '../../../src/packs/rop6/ui/binder.js';
import { mountRoP6Popup } from '../../../src/packs/rop6/ui/popup.js';
import { rop6AdjustFormTree } from '../../../src/packs/rop6/ui/summary.js';
import { rop6ContrastRatio } from '../../../src/packs/rop6/ui/menus.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const GAMEUI = path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png');
const INFO = new Uint8Array(fs.readFileSync(path.join(GAMEUI, '0.bin')));
const readBlob = (name) => new Uint8Array(fs.readFileSync(path.join(GAMEUI, name)));

function makeCtx(log) {
  return {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    save() {},
    restore() {},
    setTransform() {},
    fillRect(x, y, w, h) {
      log.push({ k: 'fill', style: this.fillStyle, x, y, w, h });
    },
    strokeRect(x, y, w, h) {
      log.push({ k: 'stroke', style: this.strokeStyle, x, y, w, h });
    },
  };
}

test('P6-UI-31: Shop modal dims/panel are painted after every base text', () => {
  const log = [];
  const ctx = makeCtx(log);
  const ops = [
    { op: 'bg', fill: '#101418' },
    { op: 'text', rect: { x: 20, y: 30, w: 140, h: 24 }, text: '포인트 충전', fill: '#ffffff' },
    { op: 'text', rect: { x: 20, y: 60, w: 140, h: 24 }, text: '에피소드패키지', fill: '#ffffff' },
    { op: 'twin', screen: 'shop', rect: { x: 10, y: 10, w: 40, h: 40 }, edge: '#7fb2d9' },
    {
      op: 'popup', screen: 'shop', kind: 'buy-confirm', title: '구매', body: '구매하시겠습니까?',
      rect: { x: 340, y: 234, w: 600, h: 300 },
    },
  ];
  const drawText = (d) => {
    log.push({ k: 'text', text: d.text, align: d.align, maxLines: d.maxLines });
    return { glyphs: 1 };
  };
  const out = paintRop6CiOps({
    ctx2d: ctx,
    canvas: { width: 1280, height: 768 },
    ops,
    hsKind: 'shop',
    paintVpfOp: () => false,
    drawText,
  });
  const dimAt = log.findIndex((e) => e.k === 'fill' && e.style === 'rgba(8,10,14,0.72)');
  assert.ok(dimAt > 0, 'modal dim must paint');
  const baseTexts = log
    .map((e, i) => (e.k === 'text' && (e.text === '포인트 충전' || e.text === '에피소드패키지') ? i : -1))
    .filter((i) => i >= 0);
  assert.equal(baseTexts.length, 2);
  for (const at of baseTexts) assert.ok(at < dimAt, 'base Shop text must never bleed over the modal');
  assert.ok(log.some((e) => e.k === 'text' && e.text === '구매'), 'modal prompt text paints');
  assert.ok(log.some((e) => e.k === 'text' && e.text === '예'), 'Yes button paints');
  assert.ok(!log.some((e) => e.k === 'stroke' && e.style === '#7fb2d9'), 'no debug twin outline over native chrome');
  assert.ok(out.ink > 0);
});

test('P6-UI-19: 6-digit and bonus counters plan a single centered line', () => {
  const six = rop6PlanCiTextRun({
    text: '179000', rect: { x: 10, y: 10, w: 60, h: 28 }, fill: '#ffffff',
  });
  assert.equal(six.singleLine, true);
  assert.equal(six.maxLines, 1);
  assert.equal(six.align, 0x12);
  assert.equal(six.x, 40);
  assert.ok(six.w >= 60, 'fit width grows past the narrow badge instead of wrapping');

  const bonus = rop6PlanCiTextRun({
    text: '+1500', rect: { x: 10, y: 40, w: 42, h: 28 }, fill: '#e04a3a',
  });
  assert.deepEqual([bonus.singleLine, bonus.maxLines, bonus.align], [true, 1, 0x12]);
  assert.ok(bonus.w >= 42);

  const link = rop6PlanCiTextRun({
    text: '자세히 보기', rect: { x: 0, y: 0, w: 110, h: 30 }, fill: '#323232',
  });
  assert.equal(link.fill, '#dce8f5', 'dark link label ink is lifted to legible chrome ink');
  assert.ok(rop6ContrastRatio(link.fill, 0xff323232) >= 4.5, 'link label clears WCAG AA');

  const calls = [];
  paintRop6CiOps({
    ctx2d: makeCtx([]),
    canvas: { width: 1280, height: 768 },
    ops: [
      { op: 'text', rect: { x: 10, y: 10, w: 64, h: 28 }, text: '179000', fill: '#ffffff' },
      { op: 'text', rect: { x: 10, y: 40, w: 42, h: 28 }, text: '+1500', fill: '#e04a3a' },
    ],
    hsKind: 'cashshop',
    paintVpfOp: () => false,
    drawText: (d) => { calls.push(d); return { glyphs: 1 }; },
  });
  assert.equal(calls.length, 2);
  assert.ok(calls.every((d) => d.maxLines === 1 && d.align === 0x12), 'flush keeps counters on one line');
});

test('P6-UI-24: Mono skip button gets an opaque dark backing and a crisp light label', () => {
  const b16 = readBlob('1_15.bin');
  const form16 = parseRoP6Form(b16, { formIndex: 15 });
  const fills = [];
  const texts = [];
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    save() {},
    restore() {},
    setTransform() {},
    fillRect(x, y, w, h) { fills.push({ style: this.fillStyle, x, y, w, h }); },
    strokeRect() {},
  };
  const host = {
    ctx2d: ctx,
    canvas: { width: 1280, height: 768 },
    fetchForm: () => ({ st: 'ready', form: form16, bytes: b16 }),
    infoBytes: () => INFO,
    blitSteady: () => 'ready',
    drawText: (d) => { texts.push(d); return { glyphs: 1 }; },
  };
  const n = paintRop6MonoBackdrop(host, { win: 0, text: 'MONO', slots: [0] }, 0);
  assert.equal(n, 1);
  const backing = fills.find((f) => f.style === 'rgba(9,12,17,0.92)');
  assert.ok(backing, 'opaque backing repaints the baked dark skip label');
  assert.deepEqual([backing.x, backing.y, backing.w, backing.h], [1194, 736, 108, 35]);
  const label = texts.find((d) => d.text === '건너뛰기');
  assert.ok(label, 'crisp skip label paints via the font lane');
  assert.equal(label.fill, 0xffeef4f8);
  assert.equal(label.align, 0x12);
  // [wave-4b] The 1272 safe-edge clamp shifts the centre from the native
  // 1298-wide cell to x=1214 (label right edge 1266 < 1272).
  assert.deepEqual([label.x, label.y], [1214, 753]);
  assert.ok(label.x + (label.w >> 1) <= 1272, 'skip label stays inside the 1272 safe edge');
});

test('P6-UI-32/P6-UI-07: confirm never calls load:direct and centers at (640,384)', () => {
  let loadCalls = 0;
  const pending = [];
  const ov = {};
  const refused = rop6OpenSaveLoadConfirm({
    ov,
    tables: null,
    play: { loadManual() { loadCalls += 1; } },
    onDataset: (k, v) => pending.push(`${k}:${v}`),
  });
  assert.equal(refused, false);
  assert.equal(loadCalls, 0, 'no destructive load without confirmation');
  assert.equal(ov.pendingSaveLoadConfirm, true);
  assert.deepEqual(pending, ['rop6SaveLoad:confirm-pending']);

  const b3 = readBlob('1_2.bin');
  const form3 = parseRoP6Form(b3, { formIndex: 2 });
  const popupMount = mountRoP6Popup(form3, b3, INFO);
  const rows = new Uint8Array(187 * 4);
  new DataView(rows.buffer).setUint32(186 * 4, 0, true);
  const tables = {
    pool: new TextEncoder().encode('최근 저장된 시점으로 돌아갑니다.\0'),
    sheets: { SET_07: { index: 7, count: 187, stride: 4, rows } },
  };
  const ov2 = { popupMount };
  const opened = [];
  const ok = rop6OpenSaveLoadConfirm({
    ov: ov2,
    tables,
    play: { loadManual() { loadCalls += 1; } },
    onDataset: (k, v) => opened.push(`${k}:${v}`),
  });
  assert.equal(ok, true);
  assert.equal(loadCalls, 0);
  assert.deepEqual(ov2.popup.origin, { x: 640, y: 384 });
  assert.deepEqual(ROP6_SAVELOAD_CONFIRM_ORIGIN, { x: 640, y: 384 });
  assert.equal(ov2.pendingSaveLoadConfirm, false);
  assert.deepEqual(opened, ['rop6SaveLoad:confirm-open']);
  assert.equal(rop6BannerOverlayAllowed({ menuOpen: true, banner: { banner: { state: 0 } } }), false);
  assert.deepEqual(rop6PaintTalkExtraOverlayGuarded(null, { menuOpen: true, formIdx: 5 }), []);
});

test('P6-UI-27: Form 36 paints the active step corner tag and no dark placeholder box', () => {
  const b36 = readBlob('1_35.bin');
  const form36 = parseRoP6Form(b36, { formIndex: 35 });
  const fills = [];
  const tags = [];
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    save() {},
    restore() {},
    setTransform() {},
    fillRect() { fills.push('fill'); },
    strokeRect() {},
  };
  const host = {
    ctx2d: ctx,
    canvas: { width: 1280, height: 768 },
    fetchForm: () => ({ st: 'ready', form: form36, bytes: b36 }),
    infoBytes: () => INFO,
    blitSteady: (slots, state, rect) => { tags.push({ ...rect }); return 'ready'; },
    ensureSprite: () => null,
    spriteSetsToParsed: () => new Map(),
    paintCtx: () => ({}),
    getImage: () => null,
  };
  const drawn = paintRop6TutorialOverlay(host, { shown: true, steps: [502, 1] }, 0);
  assert.equal(fills.length, 0, 'no dark placeholder rectangle');
  // Step 1 (502) selects only its corner tag (steps[step*2+1] leg).
  assert.deepEqual(tags.map((r) => `${r.x},${r.y}`), ['1036,0']);
  assert.equal(drawn, 1);
  assert.deepEqual(rop6TutorialVisibleTags({ shown: true }), [
    'm_sgTouchTag0', 'm_sgTouchTag1', 'm_sgTouchTag2', 'm_sgTouchTag3',
  ]);
  assert.deepEqual(
    rop6TutorialVisibleTags({ shown: true, tags: [true, false, true, false] }),
    ['m_sgTouchTag0', 'm_sgTouchTag2'],
  );
});

test('P6-UI-28/P6-UI-R1: Form 41 anchored mount, filtered painters, count=0 arrows', () => {
  const b41 = readBlob('1_40.bin');
  const rawForm = parseRoP6Form(b41, { formIndex: 40 });
  const adjusted = rop6AdjustFormTree(rawForm, b41);
  const rawElements = rop6UiFormElements(b41, INFO, rawForm);
  let rawDrifts = 0;
  for (const el of rawElements) {
    const a = adjusted.get(el.offset);
    if (a && (a.x !== el.rect.x || a.y !== el.rect.y || a.w !== el.rect.w || a.h !== el.rect.h)) rawDrifts += 1;
  }
  assert.equal(rawDrifts, 0, 'the raw form runtime rects equal the authored rects (zoom-1.0 band store)');

  const mount = mountRoP6EventPopup(b41, INFO);
  let mountDrifts = 0;
  for (const el of rawElements) {
    const a = adjusted.get(el.offset);
    const r = mount.byName.get(el.name).rect;
    if (a && (a.x !== r.x || a.y !== r.y || a.w !== r.w || a.h !== r.h)) mountDrifts += 1;
  }
  assert.equal(mountDrifts, 0, 'all cells match after rop6AdjustFormTree');
  assert.deepEqual(mount.byName.get(ROP6_EVENTPOPUP_CELLS.banner0).rect, { x: 170, y: 125, w: 928, h: 260 });

  const cells = Object.fromEntries([...mount.byName].map(([name, el]) => [name, el.rect]));
  const p0 = createRoP6EventPopup({ count: 0 });
  assert.equal(popupArrowsVisible(p0), true);
  const ops0 = eventPopupOps(p0, cells);
  const visible0 = rop6EventPopupVisibleCells(ops0);
  assert.deepEqual([...visible0].sort(), [...ROP6_EVENTPOPUP_SPRITE_CELLS].sort());
  assert.ok(visible0.includes('m_sgScrollPrevBtn'));
  assert.ok(visible0.includes('m_sgScrollNextBtn'));
  assert.ok(!visible0.some((name) => name.startsWith('m_pnlTouch_')), '0xc001 twins stay hidden');
  const prev = ops0.find((o) => o.t === 'sprite' && o.cell === 'm_sgScrollPrevBtn');
  assert.equal(prev.disabled, true, 'count=0 arrows stay visible but disabled (P6-UI-R1)');
  assert.ok(!JSON.stringify(ops0).includes('232323'), 'no #232323 stand-in rectangles');
  assert.equal(ops0.filter((o) => o.t === 'marker').length, ROP6_EVENTPOPUP_CHROME.length);

  const p2 = createRoP6EventPopup({ count: 2 });
  const visible2 = rop6EventPopupVisibleCells(eventPopupOps(p2, cells));
  assert.ok(!visible2.some((name) => name.includes('Scroll')), '1-2 banners hide the arrows natively');

  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    save() {},
    restore() {},
    setTransform() {},
    fillRect() {},
    strokeRect() {},
  };
  const blits = [];
  const host = {
    ctx2d: ctx,
    canvas: { width: 1280, height: 768 },
    fetchForm: () => ({ st: 'ready', form: rawForm, bytes: b41 }),
    infoBytes: () => INFO,
    blitSteady: (slots, state, rect) => { blits.push(`${rect.x},${rect.y}`); return 'ready'; },
  };
  rop6PaintEventSubscreen(host, { kind: 'event', popup: p0, pending: false }, { mountEventPopup: () => null, tick: 0 });
  assert.equal(blits.length, 8);
  assert.ok(blits.includes('82,342') && blits.includes('1078,342'));
  blits.length = 0;
  rop6PaintEventSubscreen(host, { kind: 'event', popup: p2, pending: false }, { mountEventPopup: () => null, tick: 0 });
  assert.equal(blits.length, 6);
  assert.ok(!blits.includes('82,342') && !blits.includes('1078,342'));
});
