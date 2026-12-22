// Focused UI regression suite for the RoP5 HUD / TalkS / BackLog / Intro fixes.
// Owned scope: hud.js, dialogue.js, backlog-form.js, text.js, intro-form.js, intro-meta.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  ROP5_HUD_CONTROLS,
  roP5HudFormOps,
  rop5HudItemIntent,
  rop5HudMapNameOverlaps,
  rop5HudMapNameRect,
  rop5HudMapNameSprite,
  rop5HudNotificationCount,
  rop5HudTouchStep,
} from '../../../src/packs/rop5/ui/hud.js';
import {
  ROP5_BACKLOG_HIGHLIGHT_COLORS,
  ROP5_CHOICE_INFO_RECT,
  ROP5_DIALOGUE_CLIP_SLACK_X,
  ROP5_DIALOGUE_CLIP_SLACK_Y,
  ROP5_HIGHLIGHT_COLORS,
  ROP5_TALK_BUTTONS,
  SELECT_THREE_WIRING,
  SELECT_TWO_WIRING,
  createRoP5TalkPressTracker,
  layoutRoP5Dialogue,
  lineColorsRoP5,
  paintRoP5Dialogue,
  rop5ChoiceInfoRect,
  rop5SelectWiringFor,
  rop5TalkButtonArt,
  rop5TalkButtonRect,
  rop5TalkPressStep,
  rop5TalkVoiceMarkOp,
} from '../../../src/packs/rop5/ui/dialogue.js';
import { CFL_UI_EVENT, drawCflUiForm } from '../../../src/packs/rop5/ui/cfl-ui/index.js';
import { createCflUiBackLogForm } from '../../../src/packs/rop5/ui/cfl-ui/ingame/index.js';
import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';
import {
  ROP5_BACKLOG_LINE_GAP,
  ROP5_BACKLOG_RULE_DY,
  createRoP5Backlog,
  roP5BacklogTouch,
  rop5BacklogWheel,
  stepRoP5Backlog,
} from '../../../src/packs/rop5/ui/backlog.js';
import { ROP5_FONT_SLOTS } from '../../../src/packs/rop5/render/typography.js';
import { paintRoP5Scene, planRoP5Scene } from '../../../src/packs/rop5/render/scene.js';
import {
  ROP5_TEXT_OUTLINE_WIDTH,
  layoutRoP5Text,
  paintRoP5Text,
} from '../../../src/packs/rop5/render/text.js';
import {
  planRoP5TalkChrome,
  rop5BuildPlayTalkOverlay,
} from '../../../src/packs/rop5/render/form-paint.js';
import { createCflUiIntroForm } from '../../../src/packs/rop5/ui/cfl-ui/forms/index.js';
import {
  ROP5_INTRO_HOVER_STYLE,
  rop5IntroHoverRect,
  rop5IntroRbbGap,
  rop5IntroRbbRect,
} from '../../../src/packs/rop5/ui/intro-meta.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..');
const SURFACE = Object.freeze({ width: 960, height: 640 });
const glyphMeasure = (bytes, pos, len) => len * 10;

function recordingCtx({ gradient = true } = {}) {
  const log = [];
  const state = { font: '', fillStyle: '#000', strokeStyle: '#000', globalAlpha: 1, lineWidth: 1 };
  const push = (kind, args) => log.push({ kind, args, ...state });
  const ctx = {
    log,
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
    save() { push('save', []); },
    restore() { push('restore', []); },
    beginPath() { push('beginPath', []); },
    rect(x, y, w, h) { push('rect', [x, y, w, h]); },
    clip() { push('clip', []); },
    fillRect(x, y, w, h) { push('fillRect', [x, y, w, h]); },
    strokeRect(x, y, w, h) { push('strokeRect', [x, y, w, h]); },
    fillText(s, x, y) { push('fillText', [s, x, y]); },
    strokeText(s, x, y) { push('strokeText', [s, x, y]); },
    measureText(s) { return { width: String(s).length * 10 }; },
  };
  if (gradient) {
    ctx.createLinearGradient = (x0, y0, x1, y1) => {
      const g = { kind: 'linear', x0, y0, x1, y1, stops: [] };
      g.addColorStop = (at, color) => { g.stops.push([at, color]); };
      log.push({ kind: 'gradient', args: [x0, y0, x1, y1], gradient: g });
      return g;
    };
  }
  return ctx;
}

// ---------------------------------------------------------------------------
// P5-UI-19: itemBut vs MapName, duplicate observe icon
// ---------------------------------------------------------------------------

test('P5-UI-19: MapName ribbon/text sit strictly below the 도구 > touch panel', () => {
  const item = ROP5_HUD_CONTROLS.itemSlot;
  const placed = rop5HudMapNameRect(SURFACE);
  assert.deepEqual(placed.itemBut, { x: 0, y: -5, w: 163, h: 94 });
  assert.ok(placed.ribbon.y >= item.touchAuthored.y + item.touchAuthored.h, 'ribbon below itemBut');
  assert.ok(placed.text.y >= placed.ribbon.y + 21, 'text inside ribbon band');
  assert.equal(placed.clearOfItemBut, true);
  assert.equal(rop5HudMapNameOverlaps(placed, SURFACE), false);
  // The old y=24 placement sat over the '폐' of '폐쇄된 공사장'.
  assert.equal(rop5HudMapNameOverlaps({ ribbon: { x: 24, y: 24, w: 355, h: 43 } }, SURFACE), true);
});

test('P5-UI-19: the 2003 tutorial beat always maps to a real SET_70 ribbon frame', () => {
  for (const state of [0, 1, 2]) {
    for (const smallUi of [false, true]) {
      const sprite = rop5HudMapNameSprite(state, smallUi);
      assert.equal(sprite.setNo, 70);
      assert.equal(sprite.ribbon, true);
      assert.ok(sprite.dataIdx >= 0 && sprite.dataIdx <= 5);
    }
  }
  assert.deepEqual(rop5HudMapNameSprite(1, true), { setNo: 70, dataIdx: 1, cutIdx: 0, ribbon: true });
  assert.deepEqual(rop5HudMapNameSprite(2, false), { setNo: 70, dataIdx: 5, cutIdx: 0, ribbon: true });
});

test('P5-UI-19: both bottom corners use distinct magnifier art', () => {
  const both = roP5HudFormOps({ surface: SURFACE, observeVisible: true, talkVisible: true });
  const observe = both.find((op) => op.role === 'hud-observe');
  const talk = both.find((op) => op.role === 'hud-talk');
  assert.deepEqual(observe.sprite, { setNo: 919, dataIdx: 0, cutIdx: 0 });
  assert.deepEqual(talk.sprite, { setNo: 8, dataIdx: 0, cutIdx: 0 });
  assert.notDeepEqual(observe.sprite, talk.sprite);
  const activated = roP5HudFormOps({ surface: SURFACE, observeVisible: true, observeActive: true });
  assert.deepEqual(activated.find((op) => op.role === 'hud-observe').sprite, { setNo: 919, dataIdx: 4, cutIdx: 0 }, 'activated observe frame');
  const onlyObserve = roP5HudFormOps({ surface: SURFACE, observeVisible: true });
  assert.equal(onlyObserve.find((op) => op.role === 'hud-observe').sprite.dataIdx, 0);
});

test('P5-UI-07: empty 도구 > press is consumed and never falls through', () => {
  assert.deepEqual(rop5HudItemIntent({ itemActive: false }), { kind: 'empty', enabled: false, consumesTouch: true });
  assert.equal(rop5HudItemIntent({ itemActive: true }).kind, 'inven');
  const step = rop5HudTouchStep({ itemActive: false, closeMode: -1 }, 'press', 20, 20, SURFACE);
  assert.equal(step.control, 'itemBut');
  assert.equal(step.gate, 'no-item @0x14b838');
  assert.equal(step.verdict.type, 0, 'inert handled verdict (no form open)');
  assert.equal(step.consumed, true);
  assert.equal(step.fallthrough, false);
  const held = rop5HudTouchStep({ itemActive: false, closeMode: -1, capturedControl: step.nextCaptured }, 'release', 20, 20, SURFACE);
  assert.equal(held.verdict.type, 0);
  assert.equal(held.consumed, true);
  assert.equal(held.fallthrough, false);
});

// ---------------------------------------------------------------------------
// P5-UI-20: Pause notification dot gated on genuine unseen alerts
// ---------------------------------------------------------------------------

test('P5-UI-20: red badge requires unlocked-unseen, not merely unlocked', () => {
  assert.equal(rop5HudNotificationCount({ unlocked: 44, seen: 44 }), 0);
  assert.equal(rop5HudNotificationCount({ unlocked: 44, seen: 41 }), 3);
  const none = roP5HudFormOps({ surface: SURFACE, unreadCount: 44, notificationCount: 0 });
  assert.equal(none.some((op) => op.role === 'hud-unread'), false);
  const some = roP5HudFormOps({ surface: SURFACE, unreadCount: 44, notificationCount: 2 });
  const badge = some.find((op) => op.role === 'hud-unread');
  assert.ok(badge);
  assert.equal(badge.sprite.dataIdx, 1, '1..9 variant');
});

// ---------------------------------------------------------------------------
// P5-UI-11: pointer-down press state on TalkS controls
// ---------------------------------------------------------------------------

test('P5-UI-11: TalkS press tracker holds an active frame until release', () => {
  const tracker = createRoP5TalkPressTracker();
  const down = rop5TalkPressStep(tracker, 'press', 'auto');
  assert.equal(down.active, true);
  assert.equal(down.pressed, 'auto');
  assert.deepEqual(rop5TalkButtonArt('auto', down.active), ROP5_TALK_BUTTONS.auto.pressed);
  assert.deepEqual(rop5TalkButtonArt('auto', false), { setNo: 5, dataIdx: 39 });
  const pressedIdx = { auto: 42, backlog: 46, skip: 21 };
  for (const [name, dataIdx] of Object.entries(pressedIdx)) {
    assert.deepEqual(ROP5_TALK_BUTTONS[name].pressed, { setNo: 5, dataIdx }, `${name}: native SET_5 pressed`);
    assert.deepEqual(rop5TalkButtonArt(name, true), { setNo: 5, dataIdx }, `${name}: pressed art`);
  }

  assert.equal(rop5TalkPressStep(tracker, 'moved', 'backlog').active, false);
  assert.equal(rop5TalkPressStep(tracker, 'moved', 'auto').active, true);
  const up = rop5TalkPressStep(tracker, 'release', 'auto');
  assert.equal(up.released, 'auto');
  assert.equal(up.active, false);
});

// ---------------------------------------------------------------------------
// P5-UI-12 / P5-UI-23: punctuation clip slack + native flush skip anchor
// ---------------------------------------------------------------------------

test('P5-UI-12: dialogue clip has >=4px horizontal slack and stroke overhang', () => {
  const bytes = new TextEncoder().encode('끝!');
  const layout = layoutRoP5Dialogue(bytes, { maxWidth: 0, measure: glyphMeasure });
  const line = layout.lines[0];
  const ctx = recordingCtx();
  paintRoP5Dialogue(ctx, {
    bytes, layout,
    anchor: { x: 10, y: 0, align: 0 },
    font: { family: 'sans-serif', size: 16, height: 16, lineHeight: 4, measure: glyphMeasure },
    style: { fill: 0xffffffff, outline: 0xff000000 },
    clips: [line.width],
  });
  const clip = ctx.log.filter((e) => e.kind === 'rect').at(-1);
  assert.equal(ROP5_DIALOGUE_CLIP_SLACK_X, 4);
  assert.ok(clip.args[2] - line.width >= 4, `clip width slack ${clip.args[2] - line.width}`);
  assert.ok(clip.args[0] < 10, 'left stroke overhang included');
  assert.equal(clip.args[3], 20, 'row pitch unchanged (no adjacent-row overlap)');
  assert.equal(ROP5_DIALOGUE_CLIP_SLACK_Y, 0);
  const stroke = ctx.log.find((e) => e.kind === 'strokeText');
  assert.equal(stroke.lineWidth, ROP5_TEXT_OUTLINE_WIDTH, 'shared outline weight');
});

test('P5-UI-12: text.js and cfl-ui intro-form share one outline weight', () => {
  const ctx = recordingCtx();
  const plan = layoutRoP5Text(new TextEncoder().encode('AB'), 0, 0, 0,
    { height: 16, lineHeight: 4, letterSpace: 0 }, glyphMeasure);
  paintRoP5Text(ctx, plan, { family: 'sans-serif', size: 16, fill: '#fff', stroke: '#000' });
  assert.equal(ctx.log.find((e) => e.kind === 'strokeText').lineWidth, ROP5_TEXT_OUTLINE_WIDTH);

  const form44 = parseRoP5Form(
    new Uint8Array(fs.readFileSync(path.join(ROOT, 'public/assets5/blobs/gameui.png/1_43.bin'))),
    { formIndex: 43 },
  );
  const adapter = createCflUiIntroForm(form44, {
    surface: SURFACE,
    summaryText: '요약',
    animatePanels: false,
  });
  const introCtx = recordingCtx();
  drawCflUiForm(introCtx, adapter.form, {
    spriteSet: () => null, spriteImage: () => null, imageAt: () => null,
  });
  assert.equal(introCtx.log.find((e) => e.kind === 'strokeText').lineWidth, ROP5_TEXT_OUTLINE_WIDTH);
});

test('P5-UI-23: 건너뛰기 sits flush at the native right edge (960px)', () => {
  const r = rop5TalkButtonRect('skip', SURFACE);
  assert.deepEqual(r, { x: 844, y: 583, w: 116, h: 49 });
  assert.equal(r.x + r.w, 960, `right edge ${r.x + r.w}`);
});

test('P5-UI-23: TalkS/TalkB corner chrome drops the debug plates and flush-anchors skip', () => {
  for (const printForm of ['S', 'B']) {
    const ops = planRoP5TalkChrome({ printForm, smallUi: false, names: [{ side: 'L' }], surface: SURFACE });
    assert.ok(!ops.some((op) => op.role === 'talk-btn-plate'), `${printForm}: no #162236 debug plate`);
    const skip = ops.find((op) => op.role === 'talk-skip');
    const wantSkipX = rop5TalkButtonRect('skip', SURFACE).x;
    assert.equal(skip.x, wantSkipX, `${printForm}: skip anchor matches rop5TalkButtonRect`);
    assert.equal(skip.x + 116, 960, `${printForm}: skip sprite is flush with the canvas edge`);
    const box = ops.find((op) => op.role === 'talk-box' || op.role === 'talk-box-b');
    assert.ok(box, `${printForm}: native TalkBox sprite still paints`);
  }
  const na = planRoP5TalkChrome({ printForm: 'NA', surface: SURFACE });
  assert.equal(na.find((op) => op.role === 'talk-skip').x, rop5TalkButtonRect('skip', SURFACE).x);
  assert.ok(!na.some((op) => op.role === 'talk-btn-plate'));
});

test('P5-UI-11: a held TalkS control swaps to its native pressed SET_5 sprite without synthetic overlays', () => {
  const pressedIdx = { auto: 42, backlog: 46, skip: 21 };
  const missingAssets = {
    spriteSet: () => null, imageAt: () => null, spriteImage: () => null, imageSize: () => null,
  };
  for (const name of ['auto', 'backlog', 'skip']) {
    const ops = planRoP5TalkChrome({
      printForm: 'S', smallUi: false, names: [], surface: SURFACE, pressedTalkBtn: name,
    });
    const sprite = ops.find((op) => op.role === `talk-${name}`);
    assert.ok(sprite, `${name}: button sprite emitted`);
    assert.equal(sprite.kind, 'sprite');
    assert.deepEqual(sprite.sprite, { setNo: 5, dataIdx: pressedIdx[name], cutIdx: 0 },
      `${name}: native pressed SET_5 dataIdx`);
    assert.equal(ops.some((op) => String(op.role).startsWith('talk-press-')), false,
      `${name}: no synthetic talk-press op`);
    assert.equal(ops.some((op) => op.ring || op.el?.ring), false, `${name}: no synthetic ring`);
    assert.equal(ops.some((op) => op.kind === 'rect'), false, `${name}: no synthetic tint rect`);
    const ctx = recordingCtx();
    const plan = planRoP5Scene({ viewW: 960, viewH: 640, talkChrome: ops });
    paintRoP5Scene(ctx, plan, missingAssets);
    assert.equal(
      ctx.log.some((e) => e.kind === 'fillRect' || e.kind === 'strokeRect' || e.kind === 'fillText'),
      false,
      `${name}: no cyan rect/ring/Malgun-Gothic text overlay painted`,
    );
  }
  const fromView = planRoP5TalkChrome({
    printForm: 'S', smallUi: false, names: [], surface: SURFACE, view: { pressedTalkBtn: 'auto' },
  });
  assert.equal(fromView.find((op) => op.role === 'talk-auto').sprite.dataIdx, 42, 'view.pressedTalkBtn is read');
  assert.equal(fromView.some((op) => String(op.role).startsWith('talk-press-')), false,
    'view-held control emits no synthetic press op');
  const idle = planRoP5TalkChrome({ printForm: 'S', smallUi: false, names: [], surface: SURFACE });
  assert.deepEqual(idle.find((op) => op.role === 'talk-auto').sprite, { setNo: 5, dataIdx: 39, cutIdx: 0 });
  assert.deepEqual(idle.find((op) => op.role === 'talk-backlog').sprite, { setNo: 5, dataIdx: 43, cutIdx: 0 });
  assert.deepEqual(idle.find((op) => op.role === 'talk-skip').sprite, { setNo: 5, dataIdx: 18, cutIdx: 0 });
  assert.equal(idle.some((op) => String(op.role).startsWith('talk-press-')), false, 'idle chrome emits no press op');
  const bogus = planRoP5TalkChrome({ printForm: 'S', surface: SURFACE, pressedTalkBtn: 'bogus' });
  assert.deepEqual(bogus.find((op) => op.role === 'talk-auto').sprite, { setNo: 5, dataIdx: 39, cutIdx: 0 },
    'unknown control is ignored');
  assert.equal(bogus.some((op) => String(op.role).startsWith('talk-press-')), false,
    'unknown control emits no press op');
});

test('P5-UI-11: the play overlay forwards the held TalkS control as native pressed sprite art', () => {
  const bytes = new TextEncoder().encode('A');
  const overlay = rop5BuildPlayTalkOverlay({
    print: {
      bytes,
      layout: { lines: [{}] },
      tw: { current: 1, widths: [10], first: 0, max: 5, revealed: 10, cursorX: 0 },
      maxLines: 2,
      anchor: { x: 0, y: 0, align: 0 },
      align: 0,
    },
    printWindow: true,
    printForm: 'S',
    rawNames: [],
    choiceState: null,
    choiceOpen: false,
    choiceRows: null,
    choiceColorsOf: () => ({ fill: 0xffffffff, outline: 0xff000000 }),
    smallUi: false,
    surface: SURFACE,
    tables: null,
    playFont: { family: 'sans-serif', size: 16, height: 16, lineHeight: 4, measure: glyphMeasure },
    printStyle: { fill: 0xffffffff, outline: 0xff000000 },
    measureBytes: glyphMeasure,
    pressedTalkBtn: 'skip',
  });
  const skip = overlay.talkChrome.find((op) => op.role === 'talk-skip');
  assert.ok(skip, 'overlay carries the native skip button sprite');
  assert.deepEqual(skip.sprite, { setNo: 5, dataIdx: 21, cutIdx: 0 });
  assert.equal(skip.x, rop5TalkButtonRect('skip', SURFACE).x);
  assert.equal(skip.y, rop5TalkButtonRect('skip', SURFACE).y);
  assert.equal(overlay.talkChrome.some((op) => String(op.role).startsWith('talk-press-')), false,
    'overlay emits no synthetic press overlay');
  assert.equal(overlay.talkChrome.some((op) => op.ring || op.el?.ring || op.kind === 'rect'), false,
    'held overlay is sprite-only, no cyan tint/ring/text');
});

test('P5-UI-11: rop5TalkVoiceMarkOp emits the native Sprite 5 VoiceMark at the Form 2 TalkS anchor', () => {
  const idle = rop5TalkVoiceMarkOp(0, SURFACE);
  assert.ok(idle);
  assert.equal(idle.role, 'voice-mark');
  assert.equal(idle.kind, 'sprite');
  assert.equal(idle.x, 51);
  assert.equal(idle.y, 452);
  assert.deepEqual(idle.sprite, { setNo: 5, dataIdx: 34, cutIdx: 0 }, 'idle action 34');
  assert.equal('el' in idle, false, 'no synthetic 86x85 box');
  assert.equal('ring' in idle, false, 'no synthetic cyan ring');

  const playing = rop5TalkVoiceMarkOp(0, SURFACE, { playing: true });
  assert.deepEqual(playing.sprite, { setNo: 5, dataIdx: 35, cutIdx: 0 }, 'playing action 35');
  const pressed = rop5TalkVoiceMarkOp(0, SURFACE, { playing: true, pressed: true });
  assert.deepEqual(pressed.sprite, { setNo: 5, dataIdx: 36, cutIdx: 0 }, 'pressed action 36 wins');
  const cut = rop5TalkVoiceMarkOp(0, SURFACE, { cutIdx: 2 });
  assert.deepEqual(cut.sprite, { setNo: 5, dataIdx: 34, cutIdx: 2 });

  const small = rop5TalkVoiceMarkOp(0, { width: 800, height: 480 });
  assert.equal(small.x, 51);
  assert.equal(small.y, 312, 'small UI bottom offset 168');
  assert.equal(rop5TalkVoiceMarkOp(-1, SURFACE), null);
  assert.equal(rop5TalkVoiceMarkOp(1.5, SURFACE), null);

  const plan = planRoP5Scene({ viewW: 960, viewH: 640, talkChrome: [idle] });
  const op = plan.ops.find((entry) => entry.role === 'voice-mark');
  assert.ok(op, 'scene plan keeps the VoiceMark op');
  assert.equal(op.kind, 'sprite');
  assert.deepEqual(op.sprite, { setNo: 5, dataIdx: 34, cutIdx: 0 });
  const ctx = recordingCtx();
  paintRoP5Scene(ctx, { viewW: 960, viewH: 640, ops: [op] }, {
    spriteSet: () => null, imageAt: () => null, spriteImage: () => null, imageSize: () => null,
  });
  assert.equal(ctx.log.some((e) => e.kind === 'fillRect' || e.kind === 'strokeRect'), false,
    'never paints the synthetic cyan 86x85 wireframe');
});

// ---------------------------------------------------------------------------
// P5-UI-15: BackLog dim/bleed/fractional rows/highlight contrast
// ---------------------------------------------------------------------------

function loadBacklogForm9(entries = []) {
  const bytes = new Uint8Array(fs.readFileSync(
    path.join(ROOT, 'public', 'assets5', 'blobs', 'gameui.png', '1_8.bin'),
  ));
  const parsed = parseRoP5Form(bytes, { formIndex: 8 });
  const adapter = createCflUiBackLogForm(parsed, { surface: SURFACE, entries, measure: glyphMeasure });
  adapter.form.controlByReg(14).fireEvent(CFL_UI_EVENT.SPRITE_END, {});
  return adapter;
}

test('P5-UI-15: native pnlTalkLog clip replaces the synthetic text guard and gradient masks', () => {
  const adapter = loadBacklogForm9([{ speaker: -1, voice: -1, text: '로그' }]);
  assert.deepEqual({ ...adapter.form.controlByReg(25).rect }, { x: 65, y: 23, w: 833, h: 559 });

  const ctx = recordingCtx();
  const trace = [];
  drawCflUiForm(ctx, adapter.form, {
    imageAt: () => null, spriteSet: () => null, spriteImage: () => null, imageSize: () => null,
  }, { traceSink: (op) => trace.push(op) });
  const rectOps = trace.filter((op) => op.kind === 'rect');
  assert.equal(rectOps.length, 1, 'only the native alpha=80 dim rect is emitted (no synthetic text guard)');
  assert.deepEqual(rectOps[0].box, [0, 0, 960, 640]);
  assert.equal(rectOps[0].color, '#000000');
  assert.equal(rectOps[0].alpha, 204);
  const textOps = trace.filter((op) => op.kind === 'text');
  assert.equal(textOps.length, 1);
  assert.equal(textOps[0].panel, 'pnlTalkLog');
  assert.deepEqual(textOps[0].clip, [65, 23, 833, 559]);

  const panelClipIdx = ctx.log.findIndex((e, i) => e.kind === 'clip'
    && ctx.log[i - 1]?.kind === 'rect'
    && ctx.log[i - 1].args.join(',') === '65,23,833,559');
  assert.ok(panelClipIdx >= 2, 'ctx.clip() invoked for pnlTalkLog');
  assert.equal(ctx.log[panelClipIdx - 2].kind, 'beginPath');
  const fills = ctx.log.filter((e) => e.kind === 'fillRect');
  assert.deepEqual(fills.map((e) => e.args), [[0, 0, 960, 640]], 'no synthetic dark scrim');
  assert.equal(fills[0].globalAlpha, 0.8);
  assert.equal(fills[0].fillStyle, '#000000');
  assert.equal(ctx.log.filter((e) => e.kind === 'gradient').length, 0, 'zero gradient masks');
  assert.equal(ctx.log.filter((e) => e.kind === 'strokeRect').length, 0);
});

test('P5-UI-15: Slot-0 big UI paints 50px rows at 63px pitch with +55px rule offset', () => {
  const records = ['A', 'B', 'C'].map((text) => ({ speaker: -1, voice: -1, text }));
  const { state } = createRoP5Backlog({
    records,
    surface: SURFACE,
    font: ROP5_FONT_SLOTS.slot0.big,
    measure: glyphMeasure,
  });
  assert.equal(ROP5_FONT_SLOTS.slot0.big.height, 50);
  assert.equal(ROP5_BACKLOG_LINE_GAP, 13);
  assert.equal(ROP5_BACKLOG_RULE_DY, 5);
  assert.equal(state.fontH, 50);
  assert.equal(state.lineH, 63);
  assert.equal(state.visible, 8, '559px viewport fits 8 full Slot-0 rows');
  for (let i = 0; i < 13; i += 1) stepRoP5Backlog(state);
  assert.ok(state.drawn);
  assert.deepEqual(state.drawn.rows.map((r) => r.top), [23, 86, 149], '63px row pitch from pnlTalkLog y=23');
  assert.equal(state.drawn.rules[0] - state.drawn.rows[0].top, 55, 'fontH 50 + RULE_DY 5');
  assert.deepEqual(state.drawn.rules, [78, 141, 204], 'rule pitch tracks the 63px row pitch');
  const legacy = createRoP5Backlog({
    records,
    surface: SURFACE,
    fontHeight: ROP5_FONT_SLOTS.slot0.big.size,
    measure: glyphMeasure,
  }).state;
  assert.equal(legacy.fontH, 50, 'legacy Slot-0 size 38 normalizes to render height 50');
  assert.equal(legacy.lineH, 63);
});

test('P5-UI-15: Form 9 paints Slot-0 rows on the alphabetic baseline (top+40)', () => {
  const adapter = loadBacklogForm9([
    { speaker: -1, voice: -1, text: 'A' },
    { speaker: -1, voice: -1, text: 'B' },
  ]);
  const ctx = recordingCtx();
  const baselines = [];
  const paintFillText = ctx.fillText;
  ctx.fillText = (s, x, y) => {
    baselines.push(ctx.textBaseline);
    paintFillText(s, x, y);
  };
  const trace = [];
  drawCflUiForm(ctx, adapter.form, {
    imageAt: () => null, spriteSet: () => null, spriteImage: () => null, imageSize: () => null,
  }, { traceSink: (op) => trace.push(op) });
  const fills = ctx.log.filter((e) => e.kind === 'fillText');
  assert.deepEqual(fills.map((e) => e.args[0]), ['A', 'B']);
  assert.deepEqual(fills.map((e) => e.args[2]), [63, 126], 'panel y=23 + baselineOffset 40, then 63px pitch');
  assert.deepEqual(baselines, ['alphabetic', 'alphabetic']);
  const textOps = trace.filter((op) => op.kind === 'text');
  assert.deepEqual(textOps.map((op) => op.top ?? op.box[1]), [23, 86], 'structured op tops stay at panel y / +63 pitch');
});

test('P5-UI-15: VScrollBar thumb drag downward and rop5BacklogWheel scroll toward newer lines', () => {
  const records = Array.from({ length: 25 }, (_, i) => ({
    speaker: -1, voice: -1, text: String.fromCharCode(65 + (i % 26)),
  }));
  const { state } = createRoP5Backlog({
    records,
    surface: SURFACE,
    font: ROP5_FONT_SLOTS.slot0.big,
    measure: glyphMeasure,
  });
  assert.equal(state.scrollbarShown, true);
  assert.equal(state.total, 25);
  assert.equal(state.visible, 8);
  assert.equal(state.firstLine, 17, 'opens on the latest lines');
  assert.equal(state.thumbY, state.travel);
  for (let i = 0; i < 13; i += 1) stepRoP5Backlog(state);
  assert.equal(rop5BacklogWheel(state, -300), true, 'wheel up consumed');
  assert.equal(state.firstLine, 14, 'wheel up moves toward older lines');
  assert.ok(state.thumbY < state.travel, 'wheel up moves thumb up');
  const beforeFirst = state.firstLine;
  const beforeThumb = state.thumbY;
  const beforeOffset = state.offset;
  const body = state.geom.body;
  const x = body.x + 2;
  const y = body.y + 4;
  roP5BacklogTouch(state, { phase: 'press', x, y });
  stepRoP5Backlog(state);
  assert.equal(state.thumbCaptured, true, 'scrollbar body captures the thumb drag');
  assert.equal(state.dragMode, 'thumb');
  roP5BacklogTouch(state, { phase: 'moved', x, y: y + 55 });
  stepRoP5Backlog(state);
  assert.equal(state.firstLine, 16, 'dy > 0 advances firstLine toward newer lines');
  assert.ok(state.firstLine > beforeFirst, 'drag downward scrolls downward');
  assert.ok(state.thumbY > beforeThumb, 'thumb moves toward the bottom');
  assert.ok(state.offset < beforeOffset, 'viewport offset moves toward bottom anchor');
  assert.equal(state.thumbY, 440);
  assert.equal(rop5BacklogWheel(state, { deltaY: 1, deltaMode: 1 }), true, 'DOM line-mode wheel consumed');
  assert.equal(state.firstLine, 17);
  assert.equal(rop5BacklogWheel(state, { deltaY: 0 }), false);
  roP5BacklogTouch(state, { phase: 'release', x, y: y + 55 });
  stepRoP5Backlog(state);
  assert.equal(state.thumbCaptured, false);
  assert.equal(state.dragMode, null);
  const short = createRoP5Backlog({
    records: records.slice(0, 2),
    surface: SURFACE,
    font: ROP5_FONT_SLOTS.slot0.big,
    measure: glyphMeasure,
  }).state;
  assert.equal(rop5BacklogWheel(short, -100), false, 'hidden scrollbar rejects wheel');
});

function luminance(argb) {
  const r = (argb >>> 16) & 0xff;
  const g = (argb >>> 8) & 0xff;
  const b = argb & 0xff;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

test('P5-UI-15: BackLog highlight index 2 is brighter than the native blue', () => {
  assert.ok(luminance(ROP5_BACKLOG_HIGHLIGHT_COLORS[2]) > luminance(ROP5_HIGHLIGHT_COLORS[2]) + 40);
  const nativeCur = { fill: 0xffffffff, outline: 0xff000000 };
  const backlogCur = { fill: 0xffffffff, outline: 0xff000000 };
  lineColorsRoP5({ fill: 2, outline: 0xff }, nativeCur);
  lineColorsRoP5({ fill: 2, outline: 0xff }, backlogCur, ROP5_BACKLOG_HIGHLIGHT_COLORS);
  assert.equal(nativeCur.fill, ROP5_HIGHLIGHT_COLORS[2]);
  assert.equal(backlogCur.fill, ROP5_BACKLOG_HIGHLIGHT_COLORS[2]);
  assert.notEqual(backlogCur.fill, nativeCur.fill);

  const adapter = loadBacklogForm9([{ speaker: -1, voice: -1, text: '\u00072강조\u000b' }]);
  const ctx = recordingCtx();
  drawCflUiForm(ctx, adapter.form, {
    imageAt: () => null, spriteSet: () => null, spriteImage: () => null, imageSize: () => null,
  });
  const highlighted = ctx.log.find((e) => e.kind === 'fillText' && e.args[0] === '강조');
  assert.ok(highlighted, 'backlog-form paints tagged span');
  assert.equal(highlighted.fillStyle, '#7cc9ff', 'backlog-form uses brightened ROP5_BACKLOG_HIGHLIGHT_COLORS[2]');
});

// ---------------------------------------------------------------------------
// P5-UI-25: Intro native hover parity + RBB spacing
// ---------------------------------------------------------------------------

test('P5-UI-25: RBB1/RBB2 keep the native 29px touch-row gap', () => {
  const b1 = rop5IntroRbbRect(1, 'touch', SURFACE);
  const b2 = rop5IntroRbbRect(2, 'touch', SURFACE);
  assert.deepEqual(b1, { x: 621, y: 556, w: 339, h: 59 });
  assert.deepEqual(b2, { x: 621, y: 468, w: 339, h: 59 });
  assert.equal(rop5IntroRbbGap(SURFACE), 29);
  const hover1 = rop5IntroHoverRect(78, { x: 621, y: 534, w: 339, h: 101 }, SURFACE);
  const hover2 = rop5IntroHoverRect(80, { x: 621, y: 446, w: 339, h: 101 }, SURFACE);
  assert.deepEqual(hover1, b1);
  assert.deepEqual(hover2, b2);
  assert.ok(hover2.y + hover2.h < hover1.y, 'hover bands never overlap');
});

test('P5-UI-25: cfl-ui Intro Form 44 emits native text and no synthetic hover glow overlay', () => {
  const form44 = parseRoP5Form(
    new Uint8Array(fs.readFileSync(path.join(ROOT, 'public/assets5/blobs/gameui.png/1_43.bin'))),
    { formIndex: 43 },
  );
  const adapter = createCflUiIntroForm(form44, {
    surface: SURFACE,
    summaryText: '에피소드 요약',
    hasContinue: true,
    animatePanels: false,
  });
  const ctx = recordingCtx();
  drawCflUiForm(ctx, adapter.form, {
    spriteSet: () => null, spriteImage: () => null, imageAt: () => null,
  });
  assert.ok(ctx.log.some((e) => e.kind === 'fillText' && e.args[0] === '에피소드 요약'), 'native summary text painted');
  assert.equal(ctx.log.some((e) => e.kind === 'fillRect' && e.fillStyle === ROP5_INTRO_HOVER_STYLE.fill), false,
    'no synthetic cool hover glow');
  assert.equal(ctx.log.some((e) => e.kind === 'strokeRect'), false, 'no synthetic hover ring');
});

test('m2-p5: SelectTwo/Three wiring carries the native ev1 regs + thunks', () => {
  const ev1 = (table) => table.filter((r) => r.ev === 1).map((r) => [r.reg, r.panel, r.code]);
  assert.deepEqual(ev1(SELECT_TWO_WIRING), [
    [60, 'pnlTouchAns0', 0x102d4c],
    [61, 'pnlTouchAns1', 0x102d58],
    [62, 'pnlInfoBut', 0x102d64],
    [63, 'pnlTouch_IntuitionBtn1', 0x102d70],
    [64, 'pnlTouch_IntuitionBtn2', 0x102d7c],
  ]);
  assert.deepEqual(ev1(SELECT_THREE_WIRING), [
    [77, 'pnlTouchAns0', 0x102f0c],
    [78, 'pnlTouchAns1', 0x102f18],
    [79, 'pnlTouchAns2', 0x102f24],
    [80, 'pnlInfoBut', 0x102f30],
    [81, 'pnlTouch_IntuitionBtn1', 0x102f3c],
    [82, 'pnlTouch_IntuitionBtn2', 0x102f48],
    [83, 'pnlTouch_IntuitionBtn3', 0x102f54],
  ]);
  assert.equal(rop5SelectWiringFor(18), SELECT_TWO_WIRING);
  assert.equal(rop5SelectWiringFor(19), SELECT_THREE_WIRING);
  assert.equal(rop5SelectWiringFor(1), null);
});

test('m2-p5: native _pnlInfoBut rect is the blob rect for both select modes', () => {
  assert.deepEqual(ROP5_CHOICE_INFO_RECT, { x: 0, y: 0, w: 160, h: 80 });
  assert.equal(rop5ChoiceInfoRect(0), ROP5_CHOICE_INFO_RECT);
  assert.equal(rop5ChoiceInfoRect(1), ROP5_CHOICE_INFO_RECT);
});
